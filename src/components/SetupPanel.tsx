import { Config, TASK_LABELS } from '../state';
import { modulationKeys } from '../theory/chords';
import { ALL_KEYS, TIME_SIGS, getKey } from '../theory/pitch';
import { TOPICS } from '../theory/topics';
import { Ending, TaskType } from '../theory/solver';
import { Field, selectCls } from './ui';

interface Props {
  config: Config;
  onChange: (c: Config) => void;
  mode: 'solve' | 'teach';
}

const ENDINGS: { v: Ending; l: string }[] = [
  { v: 'auto', l: 'Автоматически (полная или плагальная)' },
  { v: 'authentic', l: 'Полная каденция (D → T)' },
  { v: 'plagal', l: 'Плагальная каденция (S → T)' },
  { v: 'half', l: 'Полукаденция (окончание на D)' },
];

export default function SetupPanel({ config, onChange, mode }: Props) {
  const set = <K extends keyof Config>(k: K, v: Config[K]) => onChange({ ...config, [k]: v });
  const key = getKey(config.keyId);
  const mods = modulationKeys(key, config.topic);
  const topic = TOPICS.find((t) => t.n === config.topic);
  const majors = ALL_KEYS.filter((k) => k.mode === 'major');
  const minors = ALL_KEYS.filter((k) => k.mode === 'minor');

  return (
    <div className="w-full min-w-0 space-y-4">
      {mode === 'solve' && (
        <Field label="Тип задачи">
          <select className={selectCls} value={config.task} onChange={(e) => set('task', e.target.value as TaskType)}>
            {(Object.keys(TASK_LABELS) as TaskType[]).map((t) => (
              <option key={t} value={t}>{TASK_LABELS[t]}</option>
            ))}
          </select>
        </Field>
      )}
      <div className="grid w-full min-w-0 grid-cols-2 gap-3">
        <Field label="Тональность" className="col-span-2">
          <select
            className={selectCls}
            value={config.keyId}
            onChange={(e) => onChange({ ...config, keyId: e.target.value, endKeyId: '' })}
          >
            <optgroup label="Мажор">
              {majors.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
            </optgroup>
            <optgroup label="Минор">
              {minors.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
            </optgroup>
          </select>
        </Field>
        <Field label="Размер">
          <select className={selectCls} value={config.timeId} onChange={(e) => set('timeId', e.target.value)}>
            {TIME_SIGS.map((t) => <option key={t.id} value={t.id}>{t.id}</option>)}
          </select>
        </Field>
        <Field label="Число тактов">
          <input
            type="number"
            min={1}
            max={32}
            value={config.bars}
            onChange={(e) => set('bars', Math.max(1, Math.min(32, Number(e.target.value) || 1)))}
            className={selectCls}
          />
        </Field>
      </div>
      <Field label="Текущая тема курса (используются средства этой и предыдущих тем)">
        <select
          className={selectCls}
          value={config.topic}
          onChange={(e) => onChange({ ...config, topic: Number(e.target.value), endKeyId: '' })}
        >
          {TOPICS.map((t) => (
            <option key={t.n} value={t.n}>{t.n}. {t.title}</option>
          ))}
        </select>
        {topic && <p className="mt-1.5 text-[12px] leading-snug text-muted">{topic.means}</p>}
      </Field>
      {mode === 'solve' && config.task !== 'figured' && (
        <>
          <Field label="Окончание">
            <select className={selectCls} value={config.ending} onChange={(e) => set('ending', e.target.value as Ending)}>
              {ENDINGS.map((e) => <option key={e.v} value={e.v}>{e.l}</option>)}
            </select>
          </Field>
          {mods.length > 0 && (
            <Field label="Модуляция: заканчивать в тональности">
              <select className={selectCls} value={config.endKeyId} onChange={(e) => set('endKeyId', e.target.value)}>
                <option value="">Без модуляции (основная тональность)</option>
                {mods.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
              </select>
            </Field>
          )}
        </>
      )}
    </div>
  );
}
