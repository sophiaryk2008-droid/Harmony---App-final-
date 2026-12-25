import { useMemo, useState } from 'react';
import { marksFromIssues } from '../lib/convert';
import { addHistory } from '../lib/history';
import { exportPdf } from '../lib/pdf';
import { Config } from '../state';
import { formatNotes, parseNotes } from '../theory/input';
import { NoteEntry, Score, getKey } from '../theory/pitch';
import { Issue, validateScore } from '../theory/validator';
import { topicTitle } from '../theory/topics';
import IssueList from './IssueList';
import NoteEditor, { linesToScore } from './NoteEditor';
import PlayerBar from './PlayerBar';
import ScoreView from './ScoreView';
import SetupPanel from './SetupPanel';
import { Btn, Card, CardHeader, Icon } from './ui';

export interface TeacherInit {
  config: Config;
  rows: string[];
}

interface Props {
  dark: boolean;
  config: Config;
  setConfig: (c: Config) => void;
  init?: TeacherInit;
  onSaved: () => void;
}

const SAMPLE = {
  keyId: 'C',
  timeId: '4/4',
  rows: ['e5/2 f5/2 e5/2 d5/2 c5/1', 'g4/2 a4/2 g4/2 g4/2 g4/1', 'c4/2 c4/2 c4/2 b3/2 e4/1', 'c3/2 f3/2 c3/2 g2/2 c3/1'],
};

export default function TeacherView({ dark, config, setConfig, init, onSaved }: Props) {
  const voices = [0, 1, 2, 3];
  const [lines, setLines] = useState<NoteEntry[][]>(() => {
    if (!init) return [[], [], [], []];
    const k = getKey(init.config.keyId);
    const s = parseNotes(init.rows[0] ?? '', k, 5);
    const durs = s.notes.map((n) => n.dur);
    return [s.notes, ...[1, 2, 3].map((i) => parseNotes(init.rows[i] ?? '', k, [0, 4, 3, 2][i], durs).notes)];
  });
  const [res, setRes] = useState<{ score: Score; issues: Issue[] } | null>(null);
  const [err, setErr] = useState('');
  const [focus, setFocus] = useState<Issue | null>(null);
  const [playCol, setPlayCol] = useState<number | null>(null);
  const [note, setNote] = useState('');

  const loadSample = () => {
    const k = getKey(SAMPLE.keyId);
    const s = parseNotes(SAMPLE.rows[0], k, 5);
    const durs = s.notes.map((n) => n.dur);
    setConfig({ ...config, keyId: SAMPLE.keyId, timeId: SAMPLE.timeId, bars: 3, topic: 8 });
    setLines([s.notes, ...[1, 2, 3].map((i) => parseNotes(SAMPLE.rows[i], k, [0, 4, 3, 2][i], durs).notes)]);
    setRes(null);
  };

  const check = () => {
    setErr('');
    setNote('');
    setFocus(null);
    const lens = lines.map((l) => l.length);
    if (lens[0] === 0) return setErr('Введите хотя бы партию сопрано и остальные голоса.');
    if (lens.some((n) => n !== lens[0])) return setErr(`Во всех четырёх голосах должно быть одинаковое число нот (сейчас S:${lens[0]}, A:${lens[1]}, T:${lens[2]}, B:${lens[3]}).`);
    const { score, error } = linesToScore(lines, voices, config.keyId, config.timeId);
    if (!score) return setErr(error ?? 'Ошибка ритма.');
    const v = validateScore(score, { topic: config.topic });
    let prev = '';
    score.columns.forEach((c, i) => {
      const ch = v.chords[i];
      const l = ch ? (ch.inMain ? ch.label : ch.label.replace(/\(.*\)$/, '')) : '?';
      if (l !== prev) c.label = l;
      prev = l;
    });
    setRes({ score, issues: v.issues });
    addHistory({
      mode: 'teach',
      title: `Проверка · ${getKey(config.keyId).name}`,
      config,
      rows: lines.map((l) => formatNotes(l)),
      scores: [{ name: 'Проверка', score }],
    });
    onSaved();
  };

  const marks = useMemo(() => (res ? marksFromIssues(res.issues) : []), [res]);
  const errs = res ? res.issues.filter((i) => i.severity === 'error').length : 0;

  return (
    <div className="grid w-full min-w-0 max-w-full grid-cols-1 gap-4 split:h-full split:min-h-0 split:grid-cols-[minmax(0,42fr)_minmax(0,58fr)] split:grid-rows-[minmax(0,1fr)] split:gap-3">
      {/* Левая колонка: условия, ввод нот, кнопка */}
      <div className="min-w-0 max-w-full space-y-4 split:h-full split:overflow-y-auto split:overscroll-contain split:pb-6 split:pr-1">
        <Card>
          <CardHeader title="Условия" hint="Тональность и тема нужны для распознавания аккордов и подсказок." />
          <div className="px-4 pb-5 sm:px-5">
            <SetupPanel config={config} onChange={setConfig} mode="teach" />
          </div>
        </Card>
        <Card>
          <CardHeader
            title="Ваше решение (S · A · T · B)"
            hint="Введите все четыре голоса. Звёздочкой отметьте неаккордовые звуки — они не проверяются как аккордовые."
            right={<Btn size="sm" onClick={loadSample}>Пример с ошибками</Btn>}
          />
          <div className="px-4 pb-5 sm:px-5">
            <NoteEditor keyId={config.keyId} timeId={config.timeId} bars={config.bars} lines={lines} onChange={setLines} voices={voices} dark={dark} />
            {err && <p className="mt-4 text-[13px] text-danger">{err}</p>}
            <Btn variant="primary" className="mt-5 w-full" onClick={check}>Проверить решение</Btn>
          </div>
        </Card>
      </div>

      {/* Правая колонка: результаты */}
      <div className="min-w-0 max-w-full space-y-4 split:h-full split:overflow-y-auto split:overscroll-contain split:pb-6 split:pr-1">
        {!res && (
          <Card className="px-4 py-10 text-center sm:px-6 sm:py-14">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Icon name="book" className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-semibold">Режим «Педагог»</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
              Параллельные и скрытые квинты и октавы, перекрещивание и перекрытие голосов, тесситура, удвоения, неразрешённые вводные тоны и септимы,
              переченье и запрещённые скачки — каждая ошибка подсвечивается на нотах с пояснением.
            </p>
          </Card>
        )}
        {res && (
          <Card className="fade-up">
            <div className="min-w-0 space-y-4 px-4 py-5 sm:px-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-semibold">{errs === 0 ? 'Ошибок голосоведения нет' : `Найдено ошибок: ${errs}`}</h3>
              </div>
              <div className="w-full min-w-0 rounded-lg border border-line bg-surface p-2 sm:p-3">
                <ScoreView
                  score={res.score}
                  dark={dark}
                  marks={marks}
                  focusCol={focus?.col ?? null}
                  playingCol={playCol}
                  onColClick={(c) => setFocus(res.issues.find((i) => i.col === c && i.severity !== 'info') ?? null)}
                />
              </div>
              <PlayerBar score={res.score} onColumn={setPlayCol} />
              <div className="flex flex-wrap gap-2">
                <Btn
                  size="sm"
                  onClick={async () => {
                    const r = await exportPdf(res.score, 'Гармония — проверка решения', [`Тема ${config.topic}: ${topicTitle(config.topic)}`, `Замечаний: ${res.issues.filter((i) => i.severity !== 'info').length}`]);
                    setNote(r.message);
                  }}
                >
                  <Icon name="pdf" className="h-4 w-4" /> Сохранить PDF
                </Btn>
              </div>
              {note && <p className="text-[13px] text-muted">{note}</p>}
              <IssueList issues={res.issues} focusId={focus?.id ?? null} onFocus={setFocus} okText="Отлично! Решение соответствует правилам голосоведения." />
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
