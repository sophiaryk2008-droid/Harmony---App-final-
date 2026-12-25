// Быстрый текстовый ввод нот: "e5/4 d5/4 c5/2", "f#4/8*", "g2/4:65", "bb3/2." и т.д.
import { KeyDef, LETTER_NAMES, NoteEntry, Pitch, midi, pitchName } from './pitch';

export interface ParseResult {
  notes: NoteEntry[];
  errors: string[];
}

const RE = /^([a-g])((?:#|b)*)(\d)?(?:\/(\d{1,2})(\.{0,2}))?$/i;

export function durToken(dur: number): string {
  const table: [number, string][] = [
    [6, '1.'], [4, '1'], [3, '2.'], [2, '2'], [1.5, '4.'], [1, '4'], [0.75, '8.'], [0.5, '8'], [0.25, '16'],
  ];
  const f = table.find(([d]) => Math.abs(d - dur) < 1e-9);
  return f ? f[1] : String(dur);
}

export const DURATIONS: { dur: number; label: string; token: string }[] = [
  { dur: 4, label: '𝅝', token: '1' },
  { dur: 3, label: '𝅗𝅥.', token: '2.' },
  { dur: 2, label: '𝅗𝅥', token: '2' },
  { dur: 1.5, label: '♩.', token: '4.' },
  { dur: 1, label: '♩', token: '4' },
  { dur: 0.5, label: '♪', token: '8' },
];

export function formatNotes(notes: NoteEntry[]): string {
  return notes
    .map((n) => {
      const acc = n.p.a > 0 ? '#'.repeat(n.p.a) : 'b'.repeat(-n.p.a);
      const oct = Math.floor(n.p.d / 7);
      const L = LETTER_NAMES[((n.p.d % 7) + 7) % 7].toLowerCase();
      return `${L}${acc}${oct}/${durToken(n.dur)}${n.nct ? '*' : ''}${n.fig ? ':' + n.fig : ''}`;
    })
    .join(' ');
}

function durFromToken(den: number, dots: number): number | null {
  if (![1, 2, 4, 8, 16].includes(den)) return null;
  let d = 4 / den;
  let add = d / 2;
  for (let i = 0; i < dots; i++) {
    d += add;
    add /= 2;
  }
  return d;
}

/**
 * @param defOct октава по умолчанию (если не указана и нет предыдущей ноты)
 * @param durs  длительности, наследуемые, если токен без явной длительности (для нижних голосов в «Педагоге»)
 */
export function parseNotes(text: string, key: KeyDef, defOct: number, durs?: number[]): ParseResult {
  void key;
  const notes: NoteEntry[] = [];
  const errors: string[] = [];
  const tokens = text
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .split(/[\s,;|]+/)
    .filter((t) => t.length > 0);
  let prevDur = 1;
  let prev: Pitch | null = null;
  for (const raw of tokens) {
    let tok = raw;
    const nct = tok.includes('*');
    tok = tok.replace(/\*/g, '');
    let fig: string | undefined;
    const ci = tok.indexOf(':');
    if (ci >= 0) {
      fig = tok.slice(ci + 1).replace(/\//g, '');
      tok = tok.slice(0, ci);
      if (fig === '') fig = undefined;
    }
    const m = RE.exec(tok);
    if (!m) {
      errors.push(`Не удалось разобрать «${raw}». Формат: нота[#|b][октава][/длительность][*] — например e5/4, f#4/8*, bb3/2.`);
      continue;
    }
    const letter = LETTER_NAMES.indexOf(m[1].toUpperCase());
    const accStr = m[2];
    const alter = accStr.split('').reduce((s, c) => s + (c === '#' ? 1 : -1), 0);
    let oct: number;
    if (m[3] !== undefined) oct = parseInt(m[3], 10);
    else if (prev) {
      // ближайшая к предыдущей ноте октава
      let best = defOct;
      let bd = 1e9;
      for (let o = 0; o <= 8; o++) {
        const dist = Math.abs(o * 7 + letter - prev.d);
        if (dist < bd) {
          bd = dist;
          best = o;
        }
      }
      oct = best;
    } else oct = defOct;
    let dur: number;
    if (m[4] !== undefined) {
      const d = durFromToken(parseInt(m[4], 10), m[5].length);
      if (d === null) {
        errors.push(`Недопустимая длительность в «${raw}» (используйте 1, 2, 4, 8, 16 с точками).`);
        continue;
      }
      dur = d;
    } else if (durs && durs[notes.length] !== undefined) dur = durs[notes.length];
    else dur = prevDur;
    const p: Pitch = { d: oct * 7 + letter, a: alter };
    notes.push({ p, dur, nct, fig });
    prevDur = dur;
    prev = p;
  }
  return { notes, errors };
}

export function describeNote(n: NoteEntry): string {
  return `${pitchName(n.p)} (${midi(n.p)})`;
}
