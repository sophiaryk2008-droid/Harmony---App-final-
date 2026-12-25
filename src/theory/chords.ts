// Каталог аккордов: функции, обращения, отклонения, неаполитанский секстаккорд, модуляционные наборы.
import { ALL_KEYS, KeyDef, MAJOR_SCALE, MINOR_NAT, mod12, scalePcs, spellAlter, tonicPc } from './pitch';

export type Func = 'T' | 'S' | 'D' | 'X';
export type ChordKind = 'triad' | 'seventh' | 'ninth' | 'k64' | 'p64' | 'a64';

export interface ChordTone {
  pc: number;
  letter: number;
  alter: number;
  /** 0 — прима, 1 — терция, 2 — квинта, 3 — септима, 4 — нона */
  role: number;
  noDouble: boolean;
}

export interface ChordDef {
  id: string;
  label: string;
  keyId: string;
  inMain: boolean;
  func: Func;
  kind: ChordKind;
  inv: number;
  tones: ChordTone[];
  rootPc: number;
  bassPc: number;
  ltPc: number;
  sevPc: number;
  ninePc: number;
  lowPc: number;
  resolveRootPc: number;
  minTopic: number;
  complexity: number;
  rarity: number;
  incompleteOK: boolean;
  quality: string;
  tonicPc: number;
  mainTonicPc: number;
}

export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

const Q: Record<string, number[]> = {
  M: [0, 4, 7],
  m: [0, 3, 7],
  dim: [0, 3, 6],
  d7: [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  hd7: [0, 3, 6, 10],
  dd7: [0, 3, 6, 9],
  d9maj: [0, 4, 7, 10, 14],
  d9min: [0, 4, 7, 10, 13],
};

interface Spec {
  label: string;
  func: Func;
  kind: ChordKind;
  rootLetter: number;
  rootPc: number;
  q: string;
  inv: number;
  roles?: number[];
  minTopic: number;
  complexity: number;
  rarity: number;
  ltPc?: number;
  lowPc?: number;
  resolveRootPc?: number;
  incompleteOK?: boolean;
  keyId: string;
  inMain: boolean;
}

function makeChord(main: KeyDef, s: Spec, tonic: number): ChordDef | null {
  const offs = Q[s.q];
  const roles = s.roles ?? offs.map((_, i) => i);
  const mainScale = scalePcs(main);
  const ltPc = s.ltPc ?? -1;
  const tones: ChordTone[] = [];
  for (const r of roles) {
    const letter = (s.rootLetter + 2 * r) % 7;
    const pc = mod12(s.rootPc + offs[r]);
    const alter = spellAlter(letter, pc);
    if (Math.abs(alter) > 2) return null;
    tones.push({ pc, letter, alter, role: r, noDouble: pc === ltPc || !mainScale.has(pc) });
  }
  const bass = tones.find((t) => t.role === s.inv);
  if (!bass) return null;
  const sev = tones.find((t) => t.role === 3);
  const nine = tones.find((t) => t.role === 4);
  return {
    id: `${s.keyId}|${s.label}`,
    label: s.label,
    keyId: s.keyId,
    inMain: s.inMain,
    func: s.func,
    kind: s.kind,
    inv: s.inv,
    tones,
    rootPc: mod12(s.rootPc),
    bassPc: bass.pc,
    ltPc,
    sevPc: sev ? sev.pc : -1,
    ninePc: nine ? nine.pc : -1,
    lowPc: s.lowPc ?? -1,
    resolveRootPc: s.resolveRootPc ?? -1,
    minTopic: s.minTopic,
    complexity: s.complexity,
    rarity: s.rarity,
    incompleteOK: !!s.incompleteOK,
    quality: s.q,
    tonicPc: tonic,
    mainTonicPc: tonicPc(main),
  };
}

const TRI_SUF = ['', '6', '64'];
const SEV_SUF = ['7', '65', '43', '2'];

type Adder = (
  base: string,
  func: Func,
  deg: number,
  semi: number,
  q: string,
  inv: number,
  topic: number,
  cx: number,
  extra?: Partial<Spec>,
) => void;

function adder(main: KeyDef, ctx: KeyDef, inMain: boolean, out: ChordDef[]): Adder {
  const t = tonicPc(ctx);
  return (base, func, deg, semi, q, inv, topic, cx, extra = {}) => {
    const n = Q[q].length;
    const suf = n === 3 ? TRI_SUF[inv] : n === 4 ? SEV_SUF[inv] : '9';
    const label = extra.label ?? base + suf;
    const kind: ChordKind = extra.kind ?? (n === 3 ? 'triad' : n === 4 ? 'seventh' : 'ninth');
    const c = makeChord(
      main,
      {
        label,
        func,
        kind,
        rootLetter: (ctx.tonicLetter + deg + 70) % 7,
        rootPc: mod12(t + semi),
        q,
        inv,
        minTopic: topic,
        complexity: cx,
        rarity: 0,
        keyId: ctx.id,
        inMain,
        ...extra,
      } as Spec,
      t,
    );
    if (c) out.push(c);
  };
}

function mainChords(main: KeyDef, out: ChordDef[]) {
  const maj = main.mode === 'major';
  const add = adder(main, main, true, out);
  const t = tonicPc(main);
  const lt = mod12(t + 11);
  const third = maj ? 'M' : 'm';

  // главные трезвучия
  add('T', 'T', 0, 0, third, 0, 1, 0);
  add('T', 'T', 0, 0, third, 1, 3, 0.7);
  add('K', 'D', 0, 0, third, 2, 4, 1.0, { kind: 'k64', label: 'K64' });
  add('S', 'S', 3, 5, third, 0, 1, 0.1);
  add('S', 'S', 3, 5, third, 1, 3, 0.7);
  add('S', 'S', 3, 5, third, 2, 5, 1.0, { kind: 'a64', label: 'S64' });
  add('D', 'D', 4, 7, 'M', 0, 1, 0, { ltPc: lt });
  add('D', 'D', 4, 7, 'M', 1, 3, 0.7, { ltPc: lt });
  add('D', 'D', 4, 7, 'M', 2, 5, 1.0, { ltPc: lt, kind: 'p64', label: 'D64' });
  // D7 и обращения
  add('D', 'D', 4, 7, 'd7', 0, 6, 0.6, { ltPc: lt, incompleteOK: true });
  for (let i = 1; i < 4; i++) add('D', 'D', 4, 7, 'd7', i, 7, 0.9, { ltPc: lt });
  // II ступень
  if (maj) {
    add('II', 'S', 1, 2, 'm', 0, 8, 0.8);
    add('II', 'S', 1, 2, 'm', 1, 8, 0.5);
    for (let i = 0; i < 4; i++) add('II', 'S', 1, 2, 'm7', i, 11, 1.0);
  } else {
    add('II', 'S', 1, 2, 'dim', 1, 8, 0.6);
    for (let i = 0; i < 4; i++) add('II', 'S', 1, 2, 'hd7', i, 11, 1.0);
  }
  // VI, III, VII
  add('VI', 'T', 5, maj ? 9 : 8, maj ? 'm' : 'M', 0, 9, 0.9);
  add('VI', 'T', 5, maj ? 9 : 8, maj ? 'm' : 'M', 1, 9, 1.0);
  add('III', 'T', 2, maj ? 4 : 3, maj ? 'm' : 'M', 0, 10, 1.3);
  add('III', 'T', 2, maj ? 4 : 3, maj ? 'm' : 'M', 1, 10, 1.4);
  add('VII', 'D', 6, 11, 'dim', 1, 10, 1.2, { ltPc: lt });
  if (!maj) {
    add('VIIн', 'D', 6, 10, 'M', 0, 10, 1.3);
    add('VIIн', 'D', 6, 10, 'M', 1, 10, 1.4);
  }
  // VII7
  for (let i = 0; i < 4; i++) add('VII', 'D', 6, 11, maj ? 'hd7' : 'dd7', i, 12, 1.2, { ltPc: lt });
  // D9
  add('D', 'D', 4, 7, maj ? 'd9maj' : 'd9min', 0, 13, 1.8, { ltPc: lt, roles: [0, 1, 3, 4] });
  // двойная доминанта
  const ddLt = mod12(t + 6);
  const dd = (base: string, q: string, inv: number, topic: number, cx: number) =>
    add(base, 'X', 1, 2, q, inv, topic, cx, { ltPc: ddLt, resolveRootPc: mod12(t + 7), rarity: 1.2 });
  dd('DD', 'M', 0, 16, 1.4);
  dd('DD', 'M', 1, 16, 1.5);
  dd('DD', 'd7', 0, 16, 1.6);
  for (let i = 1; i < 4; i++) dd('DD', 'd7', i, 17, 1.8);
  // неаполитанский секстаккорд
  add('N', 'S', 1, 1, 'M', 1, 19, 1.5, { label: 'N6', lowPc: mod12(t + 1), rarity: 1.5 });
  // отклонения
  const targets: [number, number, string][] = maj
    ? [[1, 2, 'm'], [2, 4, 'm'], [3, 5, 'M'], [5, 9, 'm']]
    : [[2, 3, 'M'], [3, 5, 'm'], [5, 8, 'M'], [6, 10, 'M']];
  const allT: [number, number, string][] = [...targets, [4, 7, 'M']];
  for (const [tdeg, tsemi] of targets) {
    const dRoot = mod12(t + tsemi + 7);
    const tRoot = mod12(t + tsemi);
    const lab = `→${ROMAN[tdeg]}`;
    const ex = { ltPc: mod12(dRoot + 4), resolveRootPc: tRoot, rarity: 2.0 };
    for (let i = 0; i < 2; i++) add('D', 'X', (tdeg + 4) % 7, tsemi + 7, 'M', i, 18, 2.0, { ...ex, label: `D${TRI_SUF[i]}${lab}` });
    add('D', 'X', (tdeg + 4) % 7, tsemi + 7, 'd7', 0, 18, 2.0, { ...ex, label: `D7${lab}`, incompleteOK: true });
    for (let i = 1; i < 4; i++) add('D', 'X', (tdeg + 4) % 7, tsemi + 7, 'd7', i, 18, 2.2, { ...ex, label: `D${SEV_SUF[i]}${lab}` });
  }
  // вводные септаккорды к целям
  for (const [tdeg, tsemi] of allT) {
    const tRoot = mod12(t + tsemi);
    const rootSemi = tsemi - 1;
    const ex = { ltPc: mod12(t + rootSemi), resolveRootPc: tRoot, rarity: 2.2 };
    for (let i = 0; i < 4; i++) {
      add('VII', 'X', (tdeg + 6) % 7, rootSemi, 'dd7', i, 20, 2.2, { ...ex, label: `VII${SEV_SUF[i]}→${ROMAN[tdeg]}` });
    }
  }
}

function modChords(main: KeyDef, ctx: KeyDef, topic: number, out: ChordDef[]) {
  const maj = ctx.mode === 'major';
  const add = adder(main, ctx, false, out);
  const t = tonicPc(ctx);
  const lt = mod12(t + 11);
  const third = maj ? 'M' : 'm';
  const k = (s: string) => `${s}(${ctx.short})`;
  const R = 2.5;
  add('T', 'T', 0, 0, third, 0, topic, 0.2, { label: k('T'), rarity: R });
  add('T', 'T', 0, 0, third, 1, topic, 0.9, { label: k('T6'), rarity: R });
  add('S', 'S', 3, 5, third, 0, topic, 0.3, { label: k('S'), rarity: R });
  add('S', 'S', 3, 5, third, 1, topic, 0.9, { label: k('S6'), rarity: R });
  add('D', 'D', 4, 7, 'M', 0, topic, 0.2, { ltPc: lt, label: k('D'), rarity: R });
  add('D', 'D', 4, 7, 'M', 1, topic, 0.9, { ltPc: lt, label: k('D6'), rarity: R });
  add('K', 'D', 0, 0, third, 2, topic, 1.2, { kind: 'k64', label: k('K64'), rarity: R });
  add('D', 'D', 4, 7, 'd7', 0, topic, 0.8, { ltPc: lt, incompleteOK: true, label: k('D7'), rarity: R });
  for (let i = 1; i < 4; i++) add('D', 'D', 4, 7, 'd7', i, topic, 1.1, { ltPc: lt, label: k('D' + SEV_SUF[i]), rarity: R });
  if (maj) add('II', 'S', 1, 2, 'm', 1, topic, 0.9, { label: k('II6'), rarity: R });
  else add('II', 'S', 1, 2, 'dim', 1, topic, 0.9, { label: k('II6'), rarity: R });
  add('VII', 'D', 6, 11, maj ? 'hd7' : 'dd7', 1, topic, 1.4, { ltPc: lt, label: k('VII65'), rarity: R });
}

/** Тональности, доступные для модуляции в данной теме. */
export function modulationKeys(main: KeyDef, topic: number): KeyDef[] {
  if (topic < 21) return [];
  return ALL_KEYS.filter((k) => {
    if (k.id === main.id) return false;
    if (Math.abs(k.sig) >= 7) return false;
    const diff = Math.abs(k.sig - main.sig);
    if (topic === 21) return (k.mode === main.mode && diff === 1) || (k.mode !== main.mode && diff === 0);
    if (topic === 22) return diff <= 1;
    if (topic === 23) return diff <= 2;
    return diff <= 4;
  });
}

const cache = new Map<string, ChordDef[]>();

/** Каталог аккордов, доступных в теме topic (включая все предыдущие). */
export function buildCatalog(main: KeyDef, topic: number, endKeyId?: string): ChordDef[] {
  const ck = `${main.id}|${topic}|${endKeyId ?? ''}`;
  const hit = cache.get(ck);
  if (hit) return hit;
  const all: ChordDef[] = [];
  mainChords(main, all);
  const keys = modulationKeys(main, topic);
  if (endKeyId && !keys.some((k) => k.id === endKeyId)) {
    const ek = ALL_KEYS.find((k) => k.id === endKeyId);
    if (ek && ek.id !== main.id) keys.push(ek);
  }
  for (const k of keys) modChords(main, k, Math.max(21, topic >= 24 ? 24 : topic), all);
  // удаляем дубликаты по содержанию; главная тональность и лёгкие аккорды — в приоритете
  const best = new Map<string, ChordDef>();
  for (const c of all) {
    if (c.minTopic > topic) continue;
    const sig = `${c.bassPc}:${c.tones.map((x) => x.pc).sort((a, b) => a - b).join(',')}:${c.kind}:${c.resolveRootPc}`;
    const protectedKey = endKeyId && c.keyId === endKeyId && !c.inMain;
    const key = protectedKey ? sig + ':' + c.keyId : sig;
    const prev = best.get(key);
    const score = (x: ChordDef) => (x.inMain ? 0 : 100) + x.minTopic + x.rarity * 3;
    if (!prev || score(c) < score(prev)) best.set(key, c);
  }
  const res = [...best.values()];
  cache.set(ck, res);
  return res;
}

/** Идентификация аккорда по звукам голосов (S,A,T,B; null — звук не учитывается). */
export function identifyChord(
  cat: ChordDef[],
  pcs: (number | null)[],
): { chord: ChordDef; missing: number[] } | null {
  const used = pcs.filter((x): x is number => x !== null);
  if (used.length === 0) return null;
  const bass = pcs[3];
  let best: { chord: ChordDef; missing: number[] } | null = null;
  let bestScore = Infinity;
  for (const c of cat) {
    if (bass !== null && bass !== c.bassPc) continue;
    const set = new Set(c.tones.map((x) => x.pc));
    if (!used.every((u) => set.has(u))) continue;
    const present = new Set(used);
    const missing = c.tones.filter((x) => !present.has(x.pc)).map((x) => x.role);
    let sc = missing.length * 6 + (c.inMain ? 0 : 3) + c.complexity + c.rarity;
    if (missing.includes(1)) sc += 10;
    if (c.kind === 'seventh' || c.kind === 'ninth') {
      // септаккорд без септимы — это уже трезвучие; не выбираем его без необходимости
      if (missing.includes(3)) sc += 4;
    }
    if (sc < bestScore) {
      bestScore = sc;
      best = { chord: c, missing };
    }
  }
  return best;
}

export { MAJOR_SCALE, MINOR_NAT };

/** Аккорд, построенный по цифровке, которого нет в каталоге. */
export function adhocChord(
  main: KeyDef,
  tones: { letter: number; pc: number; role: number }[],
  inv: number,
  label: string,
): ChordDef {
  const t = tonicPc(main);
  const root = tones.find((x) => x.role === 0) ?? tones[0];
  const rd = (root.letter - main.tonicLetter + 7) % 7;
  const func: Func = [0, 2, 5].includes(rd) ? 'T' : [1, 3].includes(rd) ? 'S' : 'D';
  const lt = mod12(t + 11);
  const hasLt = func === 'D' && tones.some((x) => x.pc === lt);
  const scale = scalePcs(main);
  const ct: ChordTone[] = tones.map((x) => ({
    pc: x.pc,
    letter: x.letter,
    alter: spellAlter(x.letter, x.pc),
    role: x.role,
    noDouble: (hasLt && x.pc === lt) || !scale.has(x.pc),
  }));
  const bass = ct.find((x) => x.role === inv) ?? ct[0];
  const sev = ct.find((x) => x.role === 3);
  const nine = ct.find((x) => x.role === 4);
  const quality = (() => {
    const set = new Set(ct.map((x) => mod12(x.pc - root.pc)));
    if (set.has(3) && set.has(7)) return 'm';
    if (set.has(4) && set.has(7)) return 'M';
    return 'dim';
  })();
  return {
    id: `${main.id}|adhoc|${label}|${bass.pc}`,
    label,
    keyId: main.id,
    inMain: true,
    func,
    kind: ct.length === 3 ? 'triad' : ct.length === 4 ? 'seventh' : 'ninth',
    inv,
    tones: ct,
    rootPc: mod12(root.pc),
    bassPc: bass.pc,
    ltPc: hasLt ? lt : -1,
    sevPc: sev ? sev.pc : -1,
    ninePc: nine ? nine.pc : -1,
    lowPc: -1,
    resolveRootPc: -1,
    minTopic: 0,
    complexity: 1,
    rarity: 0,
    incompleteOK: ct.length === 4 && func === 'D' && inv === 0,
    quality,
    tonicPc: t,
    mainTonicPc: t,
  };
}
