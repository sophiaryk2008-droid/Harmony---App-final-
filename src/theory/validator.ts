// Режим «Педагог»: проверка четырёхголосной партитуры по правилам российской школы гармонии.
import { ChordDef, buildCatalog, identifyChord } from './chords';
import { ISSUES, Code, Severity, Son, checkChord, checkTransition, issueText } from './rules';
import { Pitch, Score, getKey, midi, mod12, getTime } from './pitch';

export interface Issue {
  id: number;
  col: number;
  measure: number;
  beat: number;
  voices: number[];
  severity: Severity;
  code: Code;
  text: string;
}

export interface ValidateOptions {
  topic?: number;
  chords?: (ChordDef | null)[];
}

export interface ValidateResult {
  issues: Issue[];
  chords: (ChordDef | null)[];
}

export function validateScore(score: Score, opts: ValidateOptions = {}): ValidateResult {
  const key = getKey(score.keyId);
  const time = getTime(score.timeId);
  const cat = buildCatalog(key, 24);
  const issues: Issue[] = [];
  const chords: (ChordDef | null)[] = [];
  const sons: (Son | null)[] = [];
  let uid = 1;

  const push = (col: number, code: Code, voices: number[], extra?: string) => {
    const c = score.columns[col];
    issues.push({
      id: uid++,
      col,
      measure: c.measure,
      beat: Math.floor(c.pos / time.beat + 1e-6) + 1,
      voices,
      severity: ISSUES[code].sev,
      code,
      text: issueText(code, voices, extra),
    });
  };

  const n = score.columns.length;
  for (let i = 0; i < n; i++) {
    const c = score.columns[i];
    if (c.notes.some((x) => x === null)) {
      push(i, 'rhythm', [], 'Не заполнены все четыре голоса в этой вертикали.');
      sons.push(null);
      chords.push(null);
      continue;
    }
    const p = c.notes as Pitch[];
    const m = p.map(midi);
    const nct = c.nct.slice(0, 4);
    let chord: ChordDef | null = null;
    if (opts.chords) chord = opts.chords[i] ?? null;
    else {
      const pcs = m.map((x, v) => (nct[v] ? null : mod12(x)));
      const idr = identifyChord(cat, pcs);
      chord = idr ? idr.chord : null;
    }
    chords.push(chord);
    sons.push({ m, p, chord, nct });
  }

  for (let i = 0; i < n; i++) {
    const s = sons[i];
    if (!s) continue;
    checkChord(s, (code, voices, extra) => push(i, code, voices, extra), { last: i === n - 1 });
    if (i > 0 && sons[i - 1]) {
      checkTransition(sons[i - 1] as Son, s, (code, voices, extra) => push(i, code, voices, extra));
    }
    const ch = s.chord;
    if (ch && opts.topic && ch.minTopic > opts.topic) push(i, 'topic', [], ch.label);
  }
  // начало и конец
  const first = chords[0];
  if (first && !(first.func === 'T' && first.inv === 0 && first.kind === 'triad')) push(0, 'badStart', []);
  const last = chords[n - 1];
  if (n > 0 && last && !(last.func === 'T' && last.inv === 0 && last.kind === 'triad')) push(n - 1, 'badEnd', []);

  // удаляем повторы одинаковых сообщений в одной колонке
  const seen = new Set<string>();
  const uniq = issues.filter((it) => {
    const k = `${it.col}|${it.code}|${it.voices.join(',')}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  uniq.sort((a, b) => a.col - b.col);
  return { issues: uniq, chords };
}
