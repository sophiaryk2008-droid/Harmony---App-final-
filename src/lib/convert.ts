import { Mark } from '../render/score';
import { NoteEntry, Score } from '../theory/pitch';
import { Issue } from '../theory/validator';

/** Партитура → четыре строки ввода (S, A, T, B). */
export function scoreToLines(score: Score): NoteEntry[][] {
  return [0, 1, 2, 3].map((v) =>
    score.columns
      .filter((c) => c.notes[v])
      .map((c) => ({ p: c.notes[v]!, dur: c.dur, nct: c.nct[v] })),
  );
}

export function marksFromIssues(issues: Issue[]): Mark[] {
  const res: Mark[] = [];
  for (const i of issues) {
    if (i.severity === 'info') continue;
    const voices = i.voices.length ? i.voices : [3];
    for (const v of voices) res.push({ col: i.col, voice: v, level: i.severity === 'error' ? 'error' : 'warn' });
  }
  return res;
}
