import { useEffect, useMemo, useRef, useState } from 'react';
import { exportPdf } from '../lib/pdf';
import { marksFromIssues } from '../lib/convert';
import { addHistory } from '../lib/history';
import { formatNotes, parseNotes } from '../theory/input';
import { NoteEntry, getKey } from '../theory/pitch';
import { SolveResult, solve } from '../theory/solver';
import { Config, DEMO, TASK_LABELS } from '../state';
import { topicTitle } from '../theory/topics';
import { Issue } from '../theory/validator';
import { cn } from '../utils/cn';
import IssueList from './IssueList';
import NoteEditor from './NoteEditor';
import PlayerBar from './PlayerBar';
import ScoreView from './ScoreView';
import SetupPanel from './SetupPanel';
import { Btn, Card, CardHeader, Icon, Spinner } from './ui';

export interface SolverInit {
  config: Config;
  rows: string[];
}

interface Props {
  dark: boolean;
  config: Config;
  setConfig: (c: Config) => void;
  init?: SolverInit;
  onToTeacher: (config: Config, rows: string[]) => void;
  onSaved: () => void;
}

export default function SolverView({ dark, config, setConfig, init, onToTeacher, onSaved }: Props) {
  const key = getKey(config.keyId);
  const [line, setLine] = useState<NoteEntry[]>(() => (init ? parseNotes(init.rows[0] ?? '', getKey(init.config.keyId), 4).notes : []));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SolveResult | null>(null);
  const [vi, setVi] = useState(0);
  const [focus, setFocus] = useState<Issue | null>(null);
  const [playCol, setPlayCol] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const resultsRef = useRef<HTMLDivElement>(null);

  const voiceIdx = config.task === 'melody' ? 0 : 3;
  const lines = useMemo(() => [line], [line]);
  const voices = useMemo(() => [voiceIdx], [voiceIdx]);

  const change = (c: Config) => {
    if (c.task !== config.task) {
      setLine([]);
      setResult(null);
    }
    setConfig(c);
  };

  const loadDemo = () => {
    const d = DEMO[config.task];
    const c = { ...config, keyId: d.keyId, timeId: d.timeId, bars: d.bars, endKeyId: '' };
    setConfig(c);
    setLine(parseNotes(d.text, getKey(d.keyId), config.task === 'melody' ? 5 : 3).notes);
    setResult(null);
  };

  const run = async () => {
    setBusy(true);
    setResult(null);
    setFocus(null);
    setNote('');
    await new Promise((r) => setTimeout(r, 30));
    try {
      const r = await solve({
        task: config.task,
        keyId: config.keyId,
        timeId: config.timeId,
        notes: line,
        topic: config.topic,
        ending: config.ending,
        endKeyId: config.endKeyId || undefined,
      });
      setResult(r);
      setVi(0);
      if (!r.error && r.variants.length) {
        addHistory({
          mode: 'solve',
          title: `${TASK_LABELS[config.task]} · ${key.name}`,
          config,
          rows: [formatNotes(line)],
          scores: r.variants.map((v) => ({ name: v.name, score: v.score })),
        });
        onSaved();
      }
    } catch (e) {
      setResult({ variants: [], warnings: [], error: 'Внутренняя ошибка решателя: ' + (e instanceof Error ? e.message : String(e)) });
    }
    setBusy(false);
  };

  // В портретном (одноколоночном) режиме результат находится ниже — прокручиваем к нему
  useEffect(() => {
    if (!result && !busy) return;
    const split = window.matchMedia?.('(min-width: 32.5rem) and (orientation: landscape), (min-width: 48rem)').matches;
    if (!split) resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [result, busy]);

  const v = result && !result.error ? result.variants[vi] : null;
  const marks = useMemo(() => (v ? marksFromIssues(v.issues) : []), [v]);

  const doPdf = async () => {
    if (!v) return;
    const r = await exportPdf(v.score, `Гармония — ${TASK_LABELS[config.task]}`, [
      `Тема ${config.topic}: ${topicTitle(config.topic)}`,
      v.name,
      'Функции: ' + v.chords.join('  '),
    ]);
    setNote(r.message);
  };

  const toTeacher = () => {
    if (!v) return;
    const rows = [0, 1, 2, 3].map((vv) => formatNotes(v.score.columns.filter((c) => c.notes[vv]).map((c) => ({ p: c.notes[vv]!, dur: c.dur, nct: c.nct[vv] }))));
    onToTeacher(config, rows);
  };

  return (
    <div className="grid w-full min-w-0 max-w-full grid-cols-1 gap-4 split:h-full split:min-h-0 split:grid-cols-[minmax(0,42fr)_minmax(0,58fr)] split:grid-rows-[minmax(0,1fr)] split:gap-3">
      {/* Левая колонка: условия, ввод нот, кнопка */}
      <div className="min-w-0 max-w-full space-y-4 split:h-full split:overflow-y-auto split:overscroll-contain split:pb-6 split:pr-1">
        <Card>
          <CardHeader title="Условия задачи" />
          <div className="px-4 pb-5 sm:px-5">
            <SetupPanel config={config} onChange={change} mode="solve" />
          </div>
        </Card>
        <Card>
          <CardHeader
            title={config.task === 'melody' ? 'Мелодия (сопрано)' : config.task === 'bass' ? 'Бас' : 'Бас с цифровкой'}
            right={<Btn size="sm" onClick={loadDemo}>Пример</Btn>}
          />
          <div className="px-4 pb-5 sm:px-5">
            <NoteEditor
              keyId={config.keyId}
              timeId={config.timeId}
              bars={config.bars}
              lines={lines}
              onChange={(l) => setLine(l[0])}
              voices={voices}
              figured={config.task === 'figured'}
              dark={dark}
            />
            <Btn variant="primary" className="mt-5 w-full" onClick={run} disabled={busy || line.length === 0}>
              {busy ? <><Spinner /> Подбираю гармонию…</> : 'Решить задачу'}
            </Btn>
          </div>
        </Card>
      </div>

      {/* Правая колонка: результаты */}
      <div ref={resultsRef} className="min-w-0 scroll-mt-16 max-w-full space-y-4 split:h-full split:overflow-y-auto split:overscroll-contain split:pb-6 split:pr-1">
        {!result && !busy && (
          <Card className="px-4 py-10 text-center sm:px-6 sm:py-14">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Icon name="music" className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-semibold">Три варианта четырёхголосия</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
              Выберите тип задачи и тему курса, введите мелодию или бас — решатель построит гармонизацию по правилам российской школы и подпишет функции:
              T, S, D, T6, D65, K64…
            </p>
          </Card>
        )}
        {busy && (
          <Card className="flex items-center justify-center gap-3 px-6 py-16 text-muted">
            <Spinner /> Перебор расположений и динамическое программирование…
          </Card>
        )}
        {result?.error && (
          <Card className="border-danger/40 px-5 py-4">
            <div className="flex gap-2.5 text-sm text-danger"><Icon name="alert" /> <span>{result.error}</span></div>
          </Card>
        )}
        {result && !result.error && v && (
          <Card className="fade-up">
            <div className="flex flex-wrap gap-1 border-b border-line px-3 pt-3">
              {result.variants.map((x, i) => (
                <button
                  key={x.id}
                  onClick={() => { setVi(i); setFocus(null); }}
                  className={cn(
                    'min-h-[40px] rounded-t-lg border-b-2 px-3 pb-2 pt-1.5 text-[13px] font-medium',
                    vi === i ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg',
                  )}
                >
                  Вариант {x.id}
                </button>
              ))}
            </div>
            <div className="min-w-0 space-y-4 px-4 py-5 sm:px-5">
              <div className="min-w-0 break-words">
                <h3 className="font-semibold">{v.name.replace(/^Вариант \d · /, '')}</h3>
                <p className="mt-0.5 text-[13px] text-muted">{v.desc}</p>
                {v.duplicateOf && (
                  <p className="mt-1.5 text-[13px] text-warn">Совпадает с вариантом {v.duplicateOf}: в рамках выбранной темы иных удачных решений нет.</p>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {v.chords.map((c, i) => (
                  <span key={i} className="rounded-md bg-accent-soft px-2 py-1 font-mono text-[12px] font-semibold text-accent">{c}</span>
                ))}
              </div>
              <div className="w-full min-w-0 rounded-lg border border-line bg-surface p-2 sm:p-3">
                <ScoreView
                  score={v.score}
                  dark={dark}
                  marks={marks}
                  focusCol={focus?.col ?? null}
                  playingCol={playCol}
                  onColClick={(c) => setFocus(v.issues.find((i) => i.col === c) ?? null)}
                />
              </div>
              <PlayerBar score={v.score} onColumn={setPlayCol} />
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" onClick={doPdf}><Icon name="pdf" className="h-4 w-4" /> Сохранить PDF</Btn>
                <Btn size="sm" onClick={toTeacher}><Icon name="book" className="h-4 w-4" /> Проверить в «Педагоге»</Btn>
              </div>
              {note && <p className="text-[13px] text-muted">{note}</p>}
              {result.warnings.map((w, i) => <p key={i} className="text-[13px] text-warn">{w}</p>)}
              <div>
                <h4 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Самопроверка решения</h4>
                <IssueList issues={v.issues} focusId={focus?.id ?? null} onFocus={setFocus} okText="Решение прошло проверку: нарушений правил голосоведения нет." />
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
