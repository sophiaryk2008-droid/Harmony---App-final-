// Базовые типы: высота звука, тональность, размер, партитура.

export type Mode = 'major' | 'minor';

/** d — диатоническая позиция (C0 = 0, C4 = 28), a — альтерация (-2..2). */
export interface Pitch {
  d: number;
  a: number;
}

export const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
export const LETTER_NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const RU_LETTERS = ['До', 'Ре', 'Ми', 'Фа', 'Соль', 'Ля', 'Си'];

export const mod12 = (n: number) => ((n % 12) + 12) % 12;

export function midi(p: Pitch): number {
  return 12 * (Math.floor(p.d / 7) + 1) + LETTER_PC[((p.d % 7) + 7) % 7] + p.a;
}
export const letterOf = (p: Pitch) => ((p.d % 7) + 7) % 7;
export const pcOf = (p: Pitch) => mod12(midi(p));

/** Альтерация, нужная, чтобы буква letter звучала как pc. */
export function spellAlter(letter: number, pc: number): number {
  let a = mod12(pc) - LETTER_PC[letter];
  while (a > 6) a -= 12;
  while (a < -6) a += 12;
  return a;
}

export function pitchName(p: Pitch): string {
  const acc = p.a > 0 ? '#'.repeat(p.a) : 'b'.repeat(-p.a);
  return `${LETTER_NAMES[letterOf(p)].toLowerCase()}${acc}${Math.floor(p.d / 7)}`;
}
export function pitchPretty(p: Pitch): string {
  const acc = p.a > 0 ? '♯'.repeat(p.a) : '♭'.repeat(-p.a);
  return `${LETTER_NAMES[letterOf(p)]}${acc}${Math.floor(p.d / 7)}`;
}

// ───────────────────────── Тональности ─────────────────────────

export interface KeyDef {
  id: string;
  tonicLetter: number;
  tonicAlter: number;
  mode: Mode;
  /** число знаков при ключе: + диезы, - бемоли */
  sig: number;
  name: string;
  short: string;
}

function accName(a: number) {
  return a > 0 ? '-диез' : a < 0 ? '-бемоль' : '';
}

function mkKey(letter: number, alter: number, mode: Mode, sig: number): KeyDef {
  const L = LETTER_NAMES[letter];
  const acc = alter > 0 ? '#' : alter < 0 ? 'b' : '';
  const id = `${L}${acc}${mode === 'minor' ? 'm' : ''}`;
  const ruName = `${RU_LETTERS[letter]}${accName(alter)} ${mode === 'major' ? 'мажор' : 'минор'}`;
  const shortName = `${mode === 'major' ? L : L.toLowerCase()}${alter > 0 ? '♯' : alter < 0 ? '♭' : ''}`;
  return { id, tonicLetter: letter, tonicAlter: alter, mode, sig, name: ruName, short: shortName };
}

const MAJORS: [number, number, number][] = [
  [0, 0, 0], [4, 0, 1], [1, 0, 2], [5, 0, 3], [2, 0, 4], [6, 0, 5], [3, 1, 6], [0, 1, 7],
  [3, 0, -1], [6, -1, -2], [2, -1, -3], [5, -1, -4], [1, -1, -5], [4, -1, -6], [0, -1, -7],
];
const MINORS: [number, number, number][] = [
  [5, 0, 0], [2, 0, 1], [6, 0, 2], [3, 1, 3], [0, 1, 4], [4, 1, 5], [1, 1, 6], [5, 1, 7],
  [1, 0, -1], [4, 0, -2], [0, 0, -3], [3, 0, -4], [6, -1, -5], [2, -1, -6], [5, -1, -7],
];

export const ALL_KEYS: KeyDef[] = [
  ...MAJORS.map(([l, a, s]) => mkKey(l, a, 'major', s)),
  ...MINORS.map(([l, a, s]) => mkKey(l, a, 'minor', s)),
];

export function getKey(id: string): KeyDef {
  const k = ALL_KEYS.find((x) => x.id === id);
  if (!k) throw new Error('Неизвестная тональность ' + id);
  return k;
}

export const tonicPc = (k: KeyDef) => mod12(LETTER_PC[k.tonicLetter] + k.tonicAlter);

export const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
export const MINOR_NAT = [0, 2, 3, 5, 7, 8, 10];
export const MINOR_HARM = [0, 2, 3, 5, 7, 8, 11];

/** Ступени тональности (мажор — натуральный, минор — гармонический) как набор pc. */
export function scalePcs(k: KeyDef): Set<number> {
  const t = tonicPc(k);
  const sc = k.mode === 'major' ? MAJOR_SCALE : MINOR_HARM;
  const s = new Set(sc.map((x) => mod12(t + x)));
  if (k.mode === 'minor') s.add(mod12(t + 9)); // мелодический минор (повышенная VI)
  return s;
}

/** Альтерация по умолчанию для буквы согласно знакам при ключе. */
export function keySigAlter(k: KeyDef, letter: number): number {
  const sharps = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
  const flats = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
  const name = LETTER_NAMES[letter];
  if (k.sig > 0) return sharps.slice(0, k.sig).includes(name) ? 1 : 0;
  if (k.sig < 0) return flats.slice(0, -k.sig).includes(name) ? -1 : 0;
  return 0;
}

/** Написание звука MIDI-высоты в данной тональности (для ввода с клавиатуры). */
export function spellMidi(m: number, k: KeyDef): Pitch {
  const pc = mod12(m);
  const oct = Math.floor(m / 12) - 1;
  const t = tonicPc(k);
  const sc = k.mode === 'major' ? MAJOR_SCALE : MINOR_HARM;
  const all = k.mode === 'major' ? MAJOR_SCALE : [...MINOR_HARM, 9];
  for (const off of all) {
    if (mod12(t + off) === pc) {
      const deg = sc.indexOf(off) >= 0 ? sc.indexOf(off) : 5;
      const letter = (k.tonicLetter + deg) % 7;
      return finishPitch(letter, pc, m);
    }
  }
  // хроматический звук: диез в диезных, бемоль в бемольных тональностях
  const preferSharp = k.sig >= 0;
  const cands: [number, number][] = [];
  for (let l = 0; l < 7; l++) {
    const a = spellAlter(l, pc);
    if (Math.abs(a) <= 1) cands.push([l, a]);
  }
  const pick = cands.find(([, a]) => (preferSharp ? a >= 0 : a <= 0)) ?? cands[0];
  void oct;
  return finishPitch(pick[0], pc, m);
}

function finishPitch(letter: number, pc: number, m: number): Pitch {
  const a = spellAlter(letter, pc);
  // подбираем октаву так, чтобы midi совпал
  for (let o = 0; o <= 9; o++) {
    const p = { d: o * 7 + letter, a };
    if (midi(p) === m) return p;
  }
  return { d: Math.floor(m / 12 - 1) * 7 + letter, a };
}

/** Высота с данной буквой и pc, ближайшая к target (MIDI). */
export function pitchNear(letter: number, pc: number, target: number): Pitch {
  const a = spellAlter(letter, pc);
  let best: Pitch = { d: letter, a };
  let bd = 1e9;
  for (let o = 0; o <= 9; o++) {
    const p = { d: o * 7 + letter, a };
    const dist = Math.abs(midi(p) - target);
    if (dist < bd) {
      bd = dist;
      best = p;
    }
  }
  return best;
}

// ───────────────────────── Размеры ─────────────────────────

export interface TimeSig {
  id: string;
  num: number;
  den: number;
  /** длина такта в четвертях */
  len: number;
  /** длина счётной доли в четвертях */
  beat: number;
}

function ts(num: number, den: number): TimeSig {
  const len = (num * 4) / den;
  const compound = den === 8 && num % 3 === 0 && num > 3;
  const beat = compound ? 1.5 : den === 8 ? 0.5 : 4 / den;
  return { id: `${num}/${den}`, num, den, len, beat };
}

export const TIME_SIGS: TimeSig[] = [ts(2, 4), ts(3, 4), ts(4, 4), ts(2, 2), ts(3, 2), ts(6, 8), ts(9, 8), ts(12, 8), ts(3, 8)];
export const getTime = (id: string) => TIME_SIGS.find((t) => t.id === id) ?? TIME_SIGS[2];

/**
 * Метрический вес позиции: 2 — сильная доля (начало такта), 1.5 — вторая сильная (3-я доля 4/4, середина 2/2),
 * 1 — вторая счётная доля составного размера, 0.5 — слабая доля простого размера, 0 — слабая часть доли.
 */
export function beatStrength(t: TimeSig, pos: number): number {
  const eps = 1e-6;
  if (pos < eps) return 2;
  const onBeat = Math.abs(pos / t.beat - Math.round(pos / t.beat)) < eps;
  if (!onBeat) return 0;
  if ((t.id === '4/4' || t.id === '2/2') && Math.abs(pos - 2) < eps) return 1.5;
  if (t.id === '12/8' && Math.abs(pos - 3) < eps) return 1.5;
  return t.beat === 1.5 ? 1 : 0.5;
}

// ───────────────────────── Партитура ─────────────────────────

/** Нота входной строки. */
export interface NoteEntry {
  p: Pitch;
  dur: number;
  nct: boolean;
  fig?: string;
}

export interface Column {
  dur: number;
  /** S, A, T, B */
  notes: (Pitch | null)[];
  /** голос продолжает звучать из предыдущей колонки (затакт лиги) */
  hold: boolean[];
  /** неаккордовый звук (индекс голоса, где он стоит) */
  nct: boolean[];
  /** функциональное обозначение под басом */
  label?: string;
  /** позиция внутри такта, в четвертях */
  pos: number;
  measure: number;
}

export interface Score {
  keyId: string;
  timeId: string;
  columns: Column[];
}

export const VOICE_NAMES = ['Сопрано', 'Альт', 'Тенор', 'Бас'];
export const VOICE_SHORT = ['S', 'A', 'T', 'B'];

/** Разбивка длительностей по тактам. Возвращает позиции/номера тактов либо ошибку. */
export function measureLayout(durs: number[], t: TimeSig): { pos: number[]; measure: number[]; error?: string; fullBars: number; rest: number } {
  const pos: number[] = [];
  const measure: number[] = [];
  let acc = 0;
  let m = 0;
  let error: string | undefined;
  for (let i = 0; i < durs.length; i++) {
    pos.push(acc);
    measure.push(m);
    acc += durs[i];
    if (acc > t.len + 1e-9 && !error) {
      error = `Нота №${i + 1} пересекает тактовую черту (размер ${t.id}).`;
    }
    if (Math.abs(acc - t.len) < 1e-9) {
      acc = 0;
      m++;
    }
  }
  return { pos, measure, error, fullBars: m, rest: acc };
}
