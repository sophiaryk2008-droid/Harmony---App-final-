import type { Ending, TaskType } from './theory/solver';

export interface Config {
  task: TaskType;
  keyId: string;
  timeId: string;
  bars: number;
  topic: number;
  ending: Ending;
  endKeyId: string;
}

export const DEFAULT_CONFIG: Config = {
  task: 'melody',
  keyId: 'C',
  timeId: '4/4',
  bars: 4,
  topic: 8,
  ending: 'auto',
  endKeyId: '',
};

export const TASK_LABELS: Record<TaskType, string> = {
  melody: 'Гармонизация мелодии (сопрано)',
  bass: 'Гармонизация баса',
  figured: 'Бас с цифровкой',
};

export const DEMO: Record<TaskType, { keyId: string; timeId: string; text: string; bars: number }> = {
  melody: { keyId: 'C', timeId: '4/4', bars: 5, text: 'e5/4 d5/4 c5/4 d5/4 e5/4 f5/4 g5/2 f5/4 d5/4 e5/4 d5/4 c5/2 d5/2 c5/1' },
  bass: { keyId: 'G', timeId: '4/4', bars: 4, text: 'g2/2 e3/2 c3/2 d3/2 b2/2 c3/2 d3/2 g2/2' },
  figured: { keyId: 'a', timeId: '4/4', bars: 4, text: 'a2/2 d3/2 e3/2:7 a2/2 f2/2 d3/2:6 e3/2:64 e3/2:7 a2/1' },
};
