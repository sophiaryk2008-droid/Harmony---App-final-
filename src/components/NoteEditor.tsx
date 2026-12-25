import { useMemo, useState } from 'react';
import { playNotePreview } from '../audio/piano';
import { DURATIONS, formatNotes, parseNotes } from '../theory/input';
import {
  Column, NoteEntry, Pitch, Score, VOICE_NAMES, VOICE_SHORT, getKey, getTime, keySigAlter, measureLayout, midi, pitchNear,
  pitchPretty, spellMidi,
} from '../theory/pitch';
import { cn } from '../utils/cn';
import Piano from './Piano';
import ScoreView from './ScoreView';
import { Btn, Segmented } from './ui';

/** Собирает партитуру из строк ввода (каждая строка — свой голос). */
export function linesToScore(lines: NoteEntry[][], voices: number[], keyId: string, timeId: string): { score: Score | null; error?: string } {
  const n = Math.max(0, ...lines.map((l) => l.length));
  const time = getTime(timeId);
  const durs: number[] = [];
  for (let i = 0; i < n; i++) {
    const src = lines.find((l) => l[i]);
    durs.push(src ? src[i].dur : 1);
  }
  const lay = measureLayout(durs, time);
  if (lay.error) return { score: null, error: lay.error };
  const columns: Column[] = [];
  for (let i = 0; i < n; i++) {
    const notes: (Pitch | null)[] = [null, null, null, null];
    const nct = [false, false, false, false];
    lines.forEach((l, r) => {
      const e = l[i];
      if (e) {
        notes[voices[r]] = e.p;
        nct[voices[r]] = e.nct;
      }
    });
    columns.push({ dur: durs[i], notes, hold: [false, false, false, false], nct, pos: lay.pos[i], measure: lay.measure[i] });
  }
  return { score: { keyId, timeId, columns } };
}

interface Props {
  keyId: string;
  timeId: string;
  bars: number;
  lines: NoteEntry[][];
  onChange: (l: NoteEntry[][]) => void;
  voices: number[];
  figured?: boolean;
  dark: boolean;
}

type Tab = 'keys' | 'staff' | 'text';
type Acc = 'auto' | '#' | 'b' | 'n';

const FIGS: { label: string; v: string }[] = [
  { label: '5/3', v: '' }, { label: '6', v: '6' }, { label: '6/4', v: '64' }, { label: '7', v: '7' },
  { label: '6/5', v: '65' }, { label: '4/3', v: '43' }, { label: '2', v: '2' }, { label: '♯', v: '#' }, { label: '♯6', v: '#6' }, { label: '♭', v: 'b' },
];

const DEF_OCT = [5, 4, 3, 2];

export default function NoteEditor({ keyId, timeId, bars, lines, onChange, voices, figured, dark }: Props) {
  const key = getKey(keyId);
  const time = getTime(timeId);
  const [tab, setTab] = useState<Tab>('keys');
  const [active, setActive] = useState(0);
  const [dur, setDur] = useState(1);
  const [acc, setAcc] = useState<Acc>('auto');
  const [sel, setSel] = useState<number | null>(null);
  const [nextNct, setNextNct] = useState(false);
  const [figPending, setFigPending] = useState('');
  const [msg, setMsg] = useState('');
  const [draft, setDraft] = useState<string | null>(null);
  const [parseErr, setParseErr] = useState<string[]>([]);

  const row = lines[active] ?? [];
  const voice = voices[active] ?? 0;
  const { score, error } = useMemo(() => linesToScore(lines, voices, keyId, timeId), [lines, voices, keyId, timeId]);
  const total0 = (lines[0] ?? []).reduce((s, n) => s + n.dur, 0);
  const filledBars = Math.floor(total0 / time.len + 1e-9);

  const setRow = (r: number, notes: NoteEntry[]) => {
    const next = lines.map((l, i) => (i === r ? notes : l));
    onChange(next);
  };

  const addNote = (p: Pitch) => {
    setMsg('');
    const idx = row.length;
    let d = dur;
    if (active > 0 && lines[0][idx]) d = lines[0][idx].dur;
    else if (active > 0 && lines[0].length > 0 && idx >= lines[0].length) {
      setMsg('Эта партия не может быть длиннее сопрано.');
      return;
    }
    if (active === 0 || !lines[0][idx]) {
      const total = row.reduce((s, n) => s + n.dur, 0);
      const pos = total % time.len;
      if (pos + d > time.len + 1e-9) {
        setMsg(`Длительность не помещается в такт: до тактовой черты осталось ${time.len - pos} ч.`);
        return;
      }
      if (total + d > bars * time.len + 1e-9) {
        setMsg(`Заполнены все ${bars} тактов. Увеличьте число тактов в настройках.`);
        return;
      }
    }
    const entry: NoteEntry = { p, dur: d, nct: nextNct, fig: figured && figPending ? figPending : undefined };
    setRow(active, [...row, entry]);
    setNextNct(false);
    setFigPending('');
    playNotePreview(midi(p));
  };

  const onPiano = (m: number) => {
    const pc = ((m % 12) + 12) % 12;
    const black = [1, 3, 6, 8, 10].includes(pc);
    let p: Pitch;
    const L = [0, 2, 4, 5, 7, 9, 11];
    if (black && acc === '#') p = pitchNear(L.indexOf(pc - 1), pc, m);
    else if (black && acc === 'b') p = pitchNear(L.indexOf(pc + 1), pc, m);
    else p = spellMidi(m, key);
    addNote(p);
  };

  const onStaff = (_clef: 'treble' | 'bass', d: number) => {
    const letter = ((d % 7) + 7) % 7;
    const a = acc === 'auto' ? keySigAlter(key, letter) : acc === '#' ? 1 : acc === 'b' ? -1 : 0;
    addNote({ d, a });
  };

  const patchSel = (patch: Partial<NoteEntry> | null) => {
    if (sel === null) return;
    if (patch === null) {
      setRow(active, row.filter((_, i) => i !== sel));
      setSel(null);
    } else setRow(active, row.map((n, i) => (i === sel ? { ...n, ...patch } : n)));
  };

  const textValue = draft ?? formatNotes(row);

  const onText = (v: string) => {
    setDraft(v);
    const durs = active > 0 ? lines[0].map((n) => n.dur) : undefined;
    const res = parseNotes(v, key, DEF_OCT[voice] ?? 4, durs);
    setParseErr(res.errors);
    setRow(active, res.notes);
  };

  return (
    <div className="w-full min-w-0 max-w-full space-y-4">
      {lines.length > 1 && (
        <Segmented
          value={String(active)}
          onChange={(v) => {
            setActive(Number(v));
            setSel(null);
            setDraft(null);
            setParseErr([]);
          }}
          options={lines.map((l, i) => ({ value: String(i), label: `${VOICE_SHORT[voices[i]]} · ${l.length}` }))}
        />
      )}
      <div className="w-full min-w-0 rounded-lg border border-line bg-surface p-2 sm:p-3">
        {score ? (
          <ScoreView
            score={score}
            dark={dark}
            showLabels={false}
            onStaffClick={tab === 'staff' ? onStaff : undefined}
          />
        ) : (
          <p className="py-6 text-center text-sm text-danger">{error}</p>
        )}
        {lines.every((l) => l.length === 0) && (
          <p className="pb-2 text-center text-[13px] text-muted">Нот пока нет — введите их клавиатурой, кликом по нотоносцу или текстом.</p>
        )}
      </div>

      <Segmented<Tab>
        value={tab}
        onChange={(t) => {
          setTab(t);
          setDraft(null);
        }}
        options={[
          { value: 'keys', label: 'Клавиатура' },
          { value: 'staff', label: 'Нотоносец' },
          { value: 'text', label: 'Текст' },
        ]}
      />

      {tab !== 'text' && (
        <div className="w-full min-w-0 space-y-3">
          <div className="flex w-full min-w-0 flex-wrap items-center gap-2">
            <div className="flex max-w-full flex-wrap gap-1 rounded-lg bg-subtle p-0.5">
              {DURATIONS.map((d) => (
                <button
                  key={d.token}
                  onClick={() => setDur(d.dur)}
                  title={`длительность 1/${d.token}`}
                  className={cn(
                    'min-h-[40px] min-w-10 rounded-md px-2 text-lg leading-none',
                    dur === d.dur ? 'bg-surface text-accent shadow-sm ring-1 ring-line' : 'text-muted hover:text-fg',
                  )}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <div className="flex max-w-full flex-wrap gap-1 rounded-lg bg-subtle p-0.5">
              {(['auto', '#', 'b', 'n'] as Acc[]).map((a) => (
                <button
                  key={a}
                  onClick={() => setAcc(a)}
                  className={cn(
                    'min-h-[40px] min-w-10 rounded-md px-2 text-sm',
                    acc === a ? 'bg-surface text-accent shadow-sm ring-1 ring-line' : 'text-muted hover:text-fg',
                  )}
                >
                  {a === 'auto' ? 'авто' : a === '#' ? '♯' : a === 'b' ? '♭' : '♮'}
                </button>
              ))}
            </div>
            <Btn
              size="sm"
              variant={nextNct || (sel !== null && row[sel]?.nct) ? 'soft' : 'ghost'}
              onClick={() => (sel !== null ? patchSel({ nct: !row[sel].nct }) : setNextNct(!nextNct))}
              title="Неаккордовый звук (проходящий, вспомогательный, задержание, предъём)"
            >
              * неаккордовый
            </Btn>
            <Btn size="sm" onClick={() => { setRow(active, row.slice(0, -1)); setSel(null); }} disabled={row.length === 0}>⌫</Btn>
            <Btn size="sm" variant="danger" onClick={() => { setRow(active, []); setSel(null); }} disabled={row.length === 0}>Очистить</Btn>
          </div>
          {figured && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[12px] font-medium text-muted">Цифровка:</span>
              {FIGS.map((f) => {
                const cur = sel !== null ? row[sel]?.fig ?? '' : figPending;
                return (
                  <button
                    key={f.label}
                    onClick={() => (sel !== null ? patchSel({ fig: f.v || undefined }) : setFigPending(f.v))}
                    className={cn('min-h-[40px] min-w-10 rounded-md border px-2 text-[13px]', cur === f.v ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-fg')}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          )}
          {tab === 'keys' && <Piano onKey={onPiano} focusMidi={[72, 64, 55, 43][voice] ?? 60} />}
          {tab === 'staff' && <p className="text-[13px] text-muted">Кликните по нотоносцу — нота добавится в конец выбранной партии. Альтерации задаются переключателем ♯ ♭ ♮ (по умолчанию — знаки при ключе).</p>}
        </div>
      )}

      {tab === 'text' && (
        <div className="space-y-2">
          <textarea
            value={textValue}
            onFocus={() => setDraft(formatNotes(row))}
            onBlur={() => setDraft(null)}
            onChange={(e) => onText(e.target.value)}
            spellCheck={false}
            rows={4}
            placeholder="e5/4 d5/4 c5/2 f#4/8* ..."
            className="w-full resize-y rounded-lg border border-line bg-surface p-3 font-mono text-[13px] leading-relaxed outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
          <p className="text-[12px] leading-relaxed text-muted">
            Формат: <code className="rounded bg-subtle px-1">нота[#|b][октава]/длительность[*]</code> — например <code className="rounded bg-subtle px-1">e5/4</code>,{' '}
            <code className="rounded bg-subtle px-1">bb3/2.</code>, <code className="rounded bg-subtle px-1">d5/8*</code> (звёздочка — неаккордовый звук)
            {figured && <>, цифровка после двоеточия: <code className="rounded bg-subtle px-1">g2/4:65</code>, <code className="rounded bg-subtle px-1">e3/4:#6</code></>}.
            Длительности: 1, 2, 4, 8, 16, точка — удлинение. Октава «c4» — до первой октавы.
          </p>
          {parseErr.map((e, i) => (
            <p key={i} className="text-[13px] text-danger">{e}</p>
          ))}
        </div>
      )}

      {msg && <p className="text-[13px] text-warn">{msg}</p>}

      {row.length > 0 && (
        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px] text-muted">
            <span>{VOICE_NAMES[voice]}: {row.length} нот</span>
            <span>Тактов заполнено: {filledBars} из {bars}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {row.map((n, i) => (
              <button
                key={i}
                onClick={() => setSel(sel === i ? null : i)}
                className={cn(
                  'min-h-[40px] rounded-md border px-2.5 py-1 font-mono text-[12px]',
                  sel === i ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface text-fg hover:bg-subtle',
                )}
              >
                {pitchPretty(n.p)}
                <span className="text-muted"> {DURATIONS.find((d) => d.dur === n.dur)?.token ?? n.dur}</span>
                {n.nct && <span className="text-warn"> *</span>}
                {n.fig && <span className="text-accent"> {n.fig}</span>}
              </button>
            ))}
          </div>
          {sel !== null && (
            <div className="mt-2 flex flex-wrap gap-2">
              <Btn size="sm" variant="danger" onClick={() => patchSel(null)}>Удалить ноту</Btn>
              <Btn size="sm" onClick={() => setSel(null)}>Готово</Btn>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
