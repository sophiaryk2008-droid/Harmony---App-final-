import { HistoryItem } from '../lib/history';
import { Btn, Card, Icon } from './ui';

interface Props {
  items: HistoryItem[];
  onOpen: (h: HistoryItem) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

export default function HistoryView({ items, onOpen, onRemove, onClear }: Props) {
  if (items.length === 0) {
    return (
      <Card className="mx-auto max-w-xl px-4 py-10 sm:px-6 sm:py-14 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <Icon name="clock" className="h-6 w-6" />
        </div>
        <h3 className="text-lg font-semibold">История пуста</h3>
        <p className="mt-2 text-sm text-muted">Решённые задачи и проверки сохраняются здесь локально — на устройстве, без регистрации.</p>
      </Card>
    );
  }
  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">Записей: {items.length} · хранятся только на этом устройстве</p>
        <Btn size="sm" variant="danger" onClick={onClear}>Очистить</Btn>
      </div>
      {items.map((h) => (
        <Card key={h.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1 basis-48">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-accent">
                {h.mode === 'solve' ? 'Решатель' : 'Педагог'}
              </span>
              <span className="truncate text-sm font-medium">{h.title}</span>
            </div>
            <p className="mt-1 text-[12px] text-muted">
              {new Date(h.ts).toLocaleString('ru-RU')} · тема {h.config.topic} · {h.config.timeId}
            </p>
          </div>
          <Btn size="sm" variant="soft" onClick={() => onOpen(h)}>Открыть</Btn>
          <Btn size="sm" variant="danger" onClick={() => onRemove(h.id)} aria-label="Удалить"><Icon name="trash" className="h-4 w-4" /></Btn>
        </Card>
      ))}
    </div>
  );
}
