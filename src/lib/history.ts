// Локальная история решённых задач (localStorage — работает офлайн в Tauri и в браузере).
import type { Config } from '../state';
import type { Score } from '../theory/pitch';

export interface HistoryItem {
  id: string;
  ts: number;
  mode: 'solve' | 'teach';
  title: string;
  config: Config;
  rows: string[];
  scores: { name: string; score: Score }[];
}

const KEY = 'harmony.history.v1';

export function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as HistoryItem[]) : [];
  } catch {
    return [];
  }
}

function persist(items: HistoryItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items.slice(0, 60)));
  } catch {
    try {
      localStorage.setItem(KEY, JSON.stringify(items.slice(0, 15)));
    } catch {
      /* хранилище недоступно */
    }
  }
}

export function addHistory(item: Omit<HistoryItem, 'id' | 'ts'>): HistoryItem[] {
  const all = loadHistory();
  const entry: HistoryItem = { ...item, id: Math.random().toString(36).slice(2, 10), ts: Date.now() };
  // не дублируем подряд идущие одинаковые задачи
  const filtered = all.filter((x) => !(x.mode === entry.mode && x.rows.join('|') === entry.rows.join('|') && x.config.keyId === entry.config.keyId));
  const next = [entry, ...filtered];
  persist(next);
  return next;
}

export function removeHistory(id: string): HistoryItem[] {
  const next = loadHistory().filter((x) => x.id !== id);
  persist(next);
  return next;
}

export function clearHistory(): HistoryItem[] {
  persist([]);
  return [];
}
