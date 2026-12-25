// Решатель: гармонизация мелодии / баса, реализация цифрованного баса.
// Метод: для каждой «группы» (аккорд + неаккордовые звуки) перебираются все допустимые расположения четырёх голосов,
// затем динамическое программирование (Витерби) выбирает цепочку с минимальным суммарным штрафом.
import { ChordDef, ChordTone, adhocChord, buildCatalog, ROMAN } from './chords';
import { Emit, ISSUES, Son, checkChord, checkTransition } from './rules';
import { Issue, validateScore } from './validator';
import {
  Column, KeyDef, MAJOR_SCALE, MINOR_HARM, LETTER_PC, NoteEntry, Pitch, Score, beatStrength, getKey, getTime,
  letterOf, measureLayout, midi, mod12, pcOf, tonicPc,
} from './pitch';

export type TaskType = 'melody' | 'bass' | 'figured';
export type Ending = 'auto' | 'authentic' | 'plagal' | 'half';

export interface SolveInput {
  task: TaskType;
  keyId: string;
  timeId: string;
  notes: NoteEntry[];
  topic: number;
  ending: Ending;
  endKeyId?: string;
}

export interface Variant {
  id: number;
  name: string;
  desc: string;
  score: Score;
  issues: Issue[];
  chords: string[];
  cost: number;
  duplicateOf?: number;
}

export interface SolveResult {
  variants: Variant[];
  warnings: string[];
  error?: string;
}

interface Group {
  cols: number[];
  main: number;
  strength: number;
}

interface St {
  chord: ChordDef;
  son: Son;
  local: number;
  dir: number;
  complete7: boolean;
  noFifth: boolean;
}

interface Profile {
  name: string;
  desc: string;
  motion: number;
  cx: number;
  rar: number;
  contrary: number;
}

const PROFILES: Profile[] = [
  { name: 'Вариант 1 · Простой, плавный', desc: 'Главные функции, минимальные перемещения голосов, основные виды аккордов.', motion: 1.3, cx: 1.2, rar: 1.7, contrary: 0 },
  { name: 'Вариант 2 · Сбалансированный', desc: 'Баланс плавности и разнообразия: обращения, септаккорды, побочные ступени.', motion: 1.0, cx: 0.5, rar: 1.1, contrary: 0.2 },
  { name: 'Вариант 3 · Выразительный', desc: 'Более яркая гармония: больше обращений и аккордов тем курса, противоположное движение крайних голосов.', motion: 0.75, cx: -0.3, rar: 0.5, contrary: 0.6 },
];

const yieldUI = () => new Promise<void>((r) => setTimeout(r, 0));

// ───────────────────────── группы ─────────────────────────

function buildGroups(notes: NoteEntry[], strengthOf: (i: number) => number): Group[] {
  const groups: Group[] = [];
  let pending: number[] = [];
  const n = notes.length;
  for (let i = 0; i < n; i++) {
    if (!notes[i].nct) {
      groups.push({ cols: [...pending, i], main: i, strength: strengthOf(i) });
      pending = [];
      continue;
    }
    const prev = groups[groups.length - 1];
    const next = notes[i + 1];
    const suspension =
      i > 0 && !!next && !next.nct && midi(notes[i].p) === midi(notes[i - 1].p) &&
      Math.abs(midi(next.p) - midi(notes[i].p)) <= 2 && strengthOf(i) >= strengthOf(i + 1);
    if (!prev || suspension || pending.length > 0) pending.push(i);
    else prev.cols.push(i);
  }
  if (pending.length) {
    const prev = groups[groups.length - 1];
    if (prev) prev.cols.push(...pending);
    else {
      const m = pending[pending.length - 1];
      groups.push({ cols: pending, main: m, strength: strengthOf(m) });
    }
  }
  return groups;
}

// ───────────────────────── цифровка ─────────────────────────

interface Fig {
  digits: string;
  accs: { acc: number; n: number | null }[];
}

function parseFigure(fig: string | undefined): Fig {
  const items = (fig ?? '').match(/[#bn]?\d|[#bn]/g) ?? [];
  let digits = '';
  const accs: Fig['accs'] = [];
  for (const it of items) {
    if (/^\d$/.test(it)) digits += it;
    else {
      const acc = it[0] === '#' ? 1 : it[0] === 'b' ? -1 : 0;
      if (it.length === 2) {
        digits += it[1];
        accs.push({ acc, n: parseInt(it[1], 10) });
      } else accs.push({ acc, n: null });
    }
  }
  return { digits, accs };
}

function figureKind(digits: string): { kind: 'triad' | 'seventh' | 'ninth'; inv: number } | null {
  const tbl: Record<string, { kind: 'triad' | 'seventh' | 'ninth'; inv: number }> = {
    '': { kind: 'triad', inv: 0 }, '5': { kind: 'triad', inv: 0 }, '53': { kind: 'triad', inv: 0 },
    '6': { kind: 'triad', inv: 1 }, '63': { kind: 'triad', inv: 1 }, '64': { kind: 'triad', inv: 2 },
    '7': { kind: 'seventh', inv: 0 }, '753': { kind: 'seventh', inv: 0 }, '75': { kind: 'seventh', inv: 0 },
    '65': { kind: 'seventh', inv: 1 }, '653': { kind: 'seventh', inv: 1 },
    '43': { kind: 'seventh', inv: 2 }, '643': { kind: 'seventh', inv: 2 },
    '2': { kind: 'seventh', inv: 3 }, '42': { kind: 'seventh', inv: 3 }, '642': { kind: 'seventh', inv: 3 },
    '9': { kind: 'ninth', inv: 0 }, '97': { kind: 'ninth', inv: 0 },
  };
  return tbl[digits] ?? null;
}

function chordFromFigure(entry: NoteEntry, key: KeyDef, cat: ChordDef[]): ChordDef | string {
  const fig = parseFigure(entry.fig);
  const fk = figureKind(fig.digits);
  if (!fk) return `Не распознана цифровка «${entry.fig}».`;
  const bass = entry.p;
  const bd = (letterOf(bass) - key.tonicLetter + 7) % 7;
  const sc = key.mode === 'major' ? MAJOR_SCALE : MINOR_HARM;
  const t = tonicPc(key);
  const roles = fk.kind === 'ninth' ? [0, 1, 3, 4] : fk.kind === 'seventh' ? [0, 1, 2, 3] : [0, 1, 2];
  const invRole = fk.inv;
  const rootDeg = (bd - 2 * invRole + 14) % 7;
  const tones = roles.map((r) => {
    const deg = (rootDeg + 2 * r) % 7;
    const letter = (key.tonicLetter + deg) % 7;
    let pc = mod12(t + sc[deg]);
    let L = letter;
    if (r === invRole) {
      pc = pcOf(bass);
      L = letterOf(bass);
    }
    return { letter: L, pc, role: r, deg };
  });
  for (const a of fig.accs) {
    const want = a.n === null ? 3 : ((a.n - 1) % 7) + 1;
    const tone = tones.find((x) => ((x.deg - bd + 7) % 7) + 1 === want);
    if (!tone) continue;
    if (a.acc === 0) tone.pc = LETTER_PC[tone.letter];
    else tone.pc = mod12(tone.pc + a.acc);
  }
  const pcs = tones.map((x) => x.pc).sort((x, y) => x - y).join(',');
  const bassPc = pcOf(bass);
  const found = cat.find((c) => c.bassPc === bassPc && c.tones.map((x) => x.pc).sort((x, y) => x - y).join(',') === pcs && c.kind !== 'p64' && c.kind !== 'a64');
  if (found) return found;
  const base = ROMAN[rootDeg];
  const suf = fk.kind === 'seventh' ? ['7', '65', '43', '2'][fk.inv] : fk.kind === 'ninth' ? '9' : ['', '6', '64'][fk.inv];
  return adhocChord(key, tones.map((x) => ({ letter: x.letter, pc: x.pc, role: x.role })), fk.inv, base + suf);
}

// ───────────────────────── расположения ─────────────────────────

interface Cand {
  p: Pitch;
  m: number;
}

function toneCands(tones: ChordTone[], lo: number, hi: number): Cand[] {
  const out: Cand[] = [];
  for (const t of tones) {
    for (let o = 0; o <= 9; o++) {
      const p = { d: o * 7 + t.letter, a: t.alter };
      const m = midi(p);
      if (m >= lo && m <= hi) out.push({ p, m });
    }
  }
  return out.sort((a, b) => b.m - a.m);
}

function genStates(chord: ChordDef, fixedS: Pitch | null, fixedB: Pitch | null, last: boolean): St[] {
  if (fixedS && !chord.tones.some((t) => t.pc === pcOf(fixedS))) return [];
  if (fixedB && pcOf(fixedB) !== chord.bassPc) return [];
  const sList: Cand[] = fixedS ? [{ p: fixedS, m: midi(fixedS) }] : toneCands(chord.tones, 60, 81);
  const aList = toneCands(chord.tones, 53, 77);
  const tList = toneCands(chord.tones, 45, 69);
  const bList: Cand[] = fixedB
    ? [{ p: fixedB, m: midi(fixedB) }]
    : toneCands(chord.tones.filter((t) => t.role === chord.inv), 38, 64);
  const skipRange = [!!fixedS, false, false, !!fixedB];
  const roleOf: number[] = new Array(12).fill(-1);
  for (const t of chord.tones) roleOf[t.pc] = t.role;
  const res: St[] = [];
  let acc = 0;
  const emit: Emit = (code) => {
    acc += ISSUES[code].w;
  };
  const isTriadLike = chord.kind !== 'seventh' && chord.kind !== 'ninth';
  for (const s of sList) {
    for (const a of aList) {
      if (a.m >= s.m || s.m - a.m > 12) continue;
      for (const t of tList) {
        if (t.m >= a.m || a.m - t.m > 12) continue;
        for (const b of bList) {
          if (b.m >= t.m || t.m - b.m > 24) continue;
          const son: Son = { m: [s.m, a.m, t.m, b.m], p: [s.p, a.p, t.p, b.p], chord };
          acc = 0;
          checkChord(son, emit, { last, skipRange });
          if (acc >= 100) continue;
          const cnt = [0, 0, 0, 0, 0];
          for (let v = 0; v < 4; v++) {
            const r = roleOf[mod12(son.m[v])];
            if (r >= 0) cnt[r]++;
          }
          let local = acc;
          if (isTriadLike) {
            if (chord.inv === 0) {
              if (cnt[2] >= 2) local += 1.2;
              if (cnt[1] >= 2) local += 1.0;
              if (cnt[0] >= 3) local += 2.0;
            } else if (chord.inv === 1) {
              if (cnt[0] >= 2) local += 0.3;
              if (cnt[2] >= 2) local += 0.5;
              if (cnt[1] >= 2 && chord.quality !== 'M') local += 0.1;
            }
          } else if (cnt[2] === 0) local += 1.0;
          const gap = t.m - b.m;
          if (gap > 19) local += 0.25 * (gap - 19);
          local += Math.abs(a.m - 65) * 0.03 + Math.abs(t.m - 57) * 0.03;
          if (!fixedB) local += Math.abs(b.m - 50) * 0.03;
          if (!fixedS) local += Math.abs(s.m - 70) * 0.03;
          res.push({ chord, son, local, dir: 0, complete7: chord.kind === 'seventh' && cnt[2] > 0, noFifth: isTriadLike && cnt[2] === 0 });
        }
      }
    }
  }
  return res;
}

function capStates(all: St[], maxTotal: number, perChord: number): St[] {
  all.sort((x, y) => x.local - y.local);
  const per = new Map<string, number>();
  const out: St[] = [];
  for (const s of all) {
    const c = per.get(s.chord.id) ?? 0;
    if (c >= perChord) continue;
    per.set(s.chord.id, c + 1);
    out.push(s);
    if (out.length >= maxTotal) break;
  }
  return out;
}

// ───────────────────────── функциональная логика ─────────────────────────

function relRoot(c: ChordDef) {
  return mod12(c.rootPc - c.tonicPc);
}

function progCost(a: ChordDef, b: ChordDef, topic: number): number {
  if (a.keyId !== b.keyId) return a.inMain ? 2.2 : 1.2;
  if (a.kind === 'k64') return b.func === 'D' && b.inv === 0 && b.kind !== 'k64' ? 0 : 100;
  if (a.resolveRootPc >= 0) {
    if (b.rootPc !== a.resolveRootPc) return 100;
    if (b.kind === 'k64' || b.kind === 'p64' || b.kind === 'a64') return 100;
    return b.kind === 'seventh' ? 1.2 : 0;
  }
  if (b.kind === 'k64') {
    if (a.func === 'D') return 100;
    return a.func === 'S' ? 0 : 0.4;
  }
  if (b.kind === 'p64' || b.kind === 'a64') return 0.6;
  if (a.kind === 'p64' || a.kind === 'a64') return 0.2;
  if (b.resolveRootPc >= 0) return a.func === 'D' ? 3 : a.func === 'S' ? 0.2 : 0.5;
  const fa = a.func;
  const fb = b.func;
  let c = 0;
  const sameRoot = a.rootPc === b.rootPc;
  if (fa === 'T') {
    if (fb === 'T') {
      if (sameRoot) c = a.id === b.id ? 2.0 : 0.7;
      else if (relRoot(a) === 4 || relRoot(a) === 3) c = 0.9; // III → VI
      else c = 1.0;
    } else if (fb === 'S') c = 0;
    else c = 0.5;
  } else if (fa === 'S') {
    if (fb === 'S') c = sameRoot ? (a.id === b.id ? 2.0 : 0.7) : 0.5;
    else if (fb === 'T') c = 0.9;
    else c = 0;
  } else {
    // D
    if (fb === 'D') c = sameRoot ? (a.id === b.id ? 1.8 : 0.6) : 1.0;
    else if (fb === 'T') {
      const r = relRoot(b);
      if (r === 0) c = b.inv === 0 ? 0 : 0.8;
      else if (r === 8 || r === 9) c = a.inv === 0 ? 0.7 : 1.8;
      else c = 5;
    } else c = b.label === 'N6' ? 7 : topic >= 15 ? 3.2 : 7;
  }
  if (a.label === 'N6' && fb === 'T') c += 2.5;
  if (fa !== 'D' && mod12(b.rootPc - a.rootPc) === 5 && !sameRoot) c -= topic >= 15 ? 0.8 : 0.3;
  return c;
}

interface Ctx {
  key: KeyDef;
  endKey: KeyDef;
  ending: Ending;
  topic: number;
  sFree: boolean;
  bFree: boolean;
  task: TaskType;
  G: number;
}

const avoidKey = (s: St, ctx: Ctx) => (ctx.task === 'figured' ? s.chord.id + ':' + s.son.m.join('.') : s.chord.id);

function chordCost(st: St, g: number, grp: Group, ctx: Ctx, prof: Profile, avoid: Map<string, number>[]): number {
  const c = st.chord;
  let cost = c.complexity * prof.cx + c.rarity * prof.rar;
  cost += avoid[g]?.get(avoidKey(st, ctx)) ?? 0;
  if (c.kind === 'k64' && grp.strength < 1) cost += 5;
  if ((c.kind === 'p64' || c.kind === 'a64') && grp.strength >= 1.5) cost += 3;
  if (ctx.task === 'figured') return cost;
  const first = g === 0;
  const last = g === ctx.G - 1;
  const pen = g === ctx.G - 2;
  const endK = ctx.endKey;
  if (first) {
    if (c.keyId !== ctx.key.id) cost += 100;
    else if (c.func === 'T' && c.kind === 'triad' && c.inv === 0 && c.rootPc === tonicPc(ctx.key)) cost += 0;
    else if (c.func === 'T' && c.kind === 'triad' && c.inv === 1 && c.rootPc === tonicPc(ctx.key)) cost += 1.2;
    else if (c.kind === 'k64' || c.kind === 'p64' || c.kind === 'a64') cost += 100;
    else cost += 5;
  }
  if (last) {
    if (ctx.ending === 'half') {
      if (!(c.func === 'D' && c.inv === 0 && c.kind !== 'k64' && c.kind !== 'p64' && c.keyId === ctx.key.id)) cost += 100;
    } else if (!(c.func === 'T' && c.kind === 'triad' && c.inv === 0 && c.keyId === endK.id && c.rootPc === tonicPc(endK))) cost += 100;
  }
  if (pen && !last) {
    if (ctx.ending === 'half') {
      if (c.func === 'D' && c.inv === 0 && c.kind === 'triad' && c.keyId === ctx.key.id) cost += 1.5;
    } else {
      const sameKey = c.keyId === endK.id;
      const isD = c.func === 'D' && c.kind !== 'k64' && c.kind !== 'p64' && c.kind !== 'a64' && sameKey;
      const isS = c.func === 'S' && sameKey && c.label !== 'N6';
      if (ctx.ending === 'plagal') {
        if (isS) cost += 0;
        else if (isD) cost += 3;
        else cost += 100;
      } else if (isD) cost += c.inv === 0 ? 0 : 0.6;
      else if (isS && ctx.ending === 'auto') cost += c.rootPc === tonicPc(endK) + 5 || c.rootPc === mod12(tonicPc(endK) + 5) ? 1.5 : 2.4;
      else if (c.label === 'N6' && ctx.ending === 'auto') cost += 3;
      else cost += 100;
    }
  }
  return cost;
}

// ───────────────────────── ДП ─────────────────────────

function runDP(groups: Group[], states: St[][], ctx: Ctx, prof: Profile, avoid: Map<string, number>[]): St[] | null {
  const G = groups.length;
  const costs: Float64Array[] = [];
  const backs: Int32Array[] = [];
  let acc = 0;
  const emit: Emit = (code) => {
    acc += ISSUES[code].w;
  };
  const trans = (a: St, b: St, gb: Group): number => {
    acc = 0;
    checkTransition(a.son, b.son, emit, { noProg: true });
    const am = a.son.m;
    const bm = b.son.m;
    // подвижность голосов
    for (let v = 1; v < 3; v++) {
      const d = Math.abs(bm[v] - am[v]);
      acc += prof.motion * 0.35 * d;
      if (d > 4) acc += 0.6 * (d - 4);
    }
    if (ctx.bFree) {
      const d = Math.abs(bm[3] - am[3]);
      acc += prof.motion * 0.12 * d;
      if (d > 7) acc += 0.4 * (d - 7);
    }
    if (ctx.sFree) {
      const d = Math.abs(bm[0] - am[0]);
      if (d === 0) acc += 0.3;
      else if (d <= 2) acc += 0.15 * d;
      else acc += 0.5 * d + (d > 5 ? 2 : 0);
    }
    const ds = bm[0] - am[0];
    const db = bm[3] - am[3];
    if (ds !== 0 && db !== 0) {
      if (Math.sign(ds) !== Math.sign(db)) acc -= prof.contrary * 0.4;
      else acc += prof.contrary * 0.2;
    }
    // общий звук удерживается в том же голосе (для аккордов в пределах одной функциональной связи)
    if (a.chord.keyId === b.chord.keyId && a.chord.rootPc !== b.chord.rootPc) {
      const bset = new Set(b.chord.tones.map((t) => t.pc));
      for (let v = 1; v < 3; v++) {
        if (bset.has(mod12(am[v])) && bm[v] !== am[v] && !bm.includes(am[v])) acc += 0.7;
      }
    }
    // неполная тоника после полного D7 допустима
    if (a.complete7 && b.noFifth && b.chord.func === 'T') acc -= 3;
    // квартсекстаккорды
    const ac = a.chord;
    const bc = b.chord;
    if (ac.kind === 'k64' && bm[3] !== am[3]) acc += 100;
    if (bc.kind === 'p64') {
      const dir = Math.sign(bm[3] - am[3]);
      const okPrev = ac.keyId === bc.keyId && ac.rootPc === ac.tonicPc && ac.kind === 'triad' && ac.func === 'T';
      if (!okPrev || dir !== b.dir || Math.abs(bm[3] - am[3]) > 2) acc += 100;
    }
    if (ac.kind === 'p64') {
      const okNext = bc.func === 'T' && bc.kind === 'triad' && bc.rootPc === bc.tonicPc && bc.keyId === ac.keyId;
      if (!okNext || Math.sign(bm[3] - am[3]) !== a.dir || Math.abs(bm[3] - am[3]) > 2) acc += 100;
    }
    if (bc.kind === 'a64' || ac.kind === 'a64') {
      const other = bc.kind === 'a64' ? ac : bc;
      const okOther = other.func === 'T' && other.kind === 'triad' && other.rootPc === other.tonicPc && other.keyId === (bc.kind === 'a64' ? bc : ac).keyId;
      if (!okOther || bm[3] !== am[3]) acc += 100;
      for (let v = 0; v < 3; v++) if (Math.abs(bm[v] - am[v]) > 2) acc += 100;
    }
    acc += progCost(ac, bc, ctx.topic);
    // плагальный/фригийский оборот в миноре
    if (ctx.topic >= 14 && ctx.key.mode === 'minor' && ac.label === 'S6' && bc.label === 'D' && bm[3] - am[3] === -1) acc -= 1.0;
    void gb;
    return acc;
  };

  for (let g = 0; g < G; g++) {
    const cur = states[g];
    const c = new Float64Array(cur.length);
    const bk = new Int32Array(cur.length);
    if (g === 0) {
      for (let j = 0; j < cur.length; j++) {
        c[j] = cur[j].local + chordCost(cur[j], g, groups[g], ctx, prof, avoid) + startSoprano(cur[j], ctx);
        bk[j] = -1;
      }
    } else {
      const prev = states[g - 1];
      const pc = costs[g - 1];
      for (let j = 0; j < cur.length; j++) {
        let best = Infinity;
        let bi = 0;
        const sj = cur[j];
        for (let i = 0; i < prev.length; i++) {
          if (pc[i] >= best) continue;
          const v = pc[i] + trans(prev[i], sj, groups[g]);
          if (v < best) {
            best = v;
            bi = i;
          }
        }
        c[j] = best + sj.local + chordCost(sj, g, groups[g], ctx, prof, avoid) + (g === G - 1 ? endSoprano(sj, ctx) : 0);
        bk[j] = bi;
      }
    }
    costs.push(c);
    backs.push(bk);
  }
  let bj = 0;
  let bv = Infinity;
  const lastC = costs[G - 1];
  for (let j = 0; j < lastC.length; j++) {
    if (lastC[j] < bv) {
      bv = lastC[j];
      bj = j;
    }
  }
  if (!isFinite(bv)) return null;
  const path: St[] = new Array(G);
  let j = bj;
  for (let g = G - 1; g >= 0; g--) {
    path[g] = states[g][j];
    j = backs[g][j];
  }
  (path as St[] & { cost?: number }).cost = bv;
  return path;
}

function startSoprano(s: St, ctx: Ctx): number {
  if (!ctx.sFree) return 0;
  const rel = mod12(s.son.m[0] - tonicPc(ctx.key));
  const third = ctx.key.mode === 'major' ? 4 : 3;
  if (rel === 0 || rel === 7) return 0;
  if (rel === third) return 0.4;
  return 1.5;
}

function endSoprano(s: St, ctx: Ctx): number {
  if (!ctx.sFree || ctx.ending === 'half') return 0;
  const rel = mod12(s.son.m[0] - tonicPc(ctx.endKey));
  const third = ctx.endKey.mode === 'major' ? 4 : 3;
  if (rel === 0) return 0;
  if (rel === third) return 0.8;
  return 1.6;
}

// ───────────────────────── сборка результата ─────────────────────────

function displayLabel(chord: ChordDef): string {
  return chord.inMain ? chord.label : chord.label.replace(/\(.*\)$/, '');
}

function assemble(
  input: SolveInput, key: KeyDef, groups: Group[], path: St[], layout: { pos: number[]; measure: number[] },
): { score: Score; chordsPerCol: ChordDef[]; labels: string[] } {
  const n = input.notes.length;
  const cols: Column[] = new Array(n);
  const chordsPerCol: ChordDef[] = new Array(n);
  const labels: string[] = [];
  let prevKey = key.id;
  groups.forEach((g, gi) => {
    const st = path[gi];
    g.cols.forEach((ci, k) => {
      const entry = input.notes[ci];
      const notes: (Pitch | null)[] = [st.son.p[0], st.son.p[1], st.son.p[2], st.son.p[3]];
      const hold = [false, false, false, false];
      const nct = [false, false, false, false];
      const given = input.task === 'melody' ? 0 : 3;
      notes[given] = entry.p;
      nct[given] = entry.nct;
      for (let v = 0; v < 4; v++) if (v !== given && k > 0) hold[v] = true;
      let label: string | undefined;
      if (k === 0) {
        label = displayLabel(st.chord);
        if (st.chord.keyId !== prevKey) {
          const kk = getKey(st.chord.keyId);
          label = `${kk.short}: ${label}`;
          prevKey = st.chord.keyId;
        }
        labels.push(label);
      }
      cols[ci] = { dur: entry.dur, notes, hold, nct, label, pos: layout.pos[ci], measure: layout.measure[ci] };
      chordsPerCol[ci] = st.chord;
    });
  });
  return { score: { keyId: key.id, timeId: input.timeId, columns: cols }, chordsPerCol, labels };
}

export async function solve(input: SolveInput): Promise<SolveResult> {
  const warnings: string[] = [];
  const fail = (error: string): SolveResult => ({ variants: [], warnings, error });
  const key = getKey(input.keyId);
  const time = getTime(input.timeId);
  const notes = input.notes;
  if (notes.length === 0) return fail('Введите хотя бы одну ноту.');
  const layout = measureLayout(notes.map((x) => x.dur), time);
  if (layout.error) return fail(layout.error);
  if (layout.rest > 1e-9) warnings.push('Последний такт неполный: сумма длительностей не кратна размеру.');
  const strengthOf = (i: number) => (i < notes.length ? beatStrength(time, layout.pos[i]) : 0);
  if (notes[0].nct) warnings.push('Первая нота не может быть неаккордовой — пометка * проигнорирована.');
  const norm = notes.map((x, i) => (i === 0 ? { ...x, nct: false } : x));
  const work: SolveInput = { ...input, notes: norm };
  if (norm[norm.length - 1].nct) {
    warnings.push('Последняя нота не может быть неаккордовой — пометка * проигнорирована.');
    norm[norm.length - 1] = { ...norm[norm.length - 1], nct: false };
  }
  const groups = buildGroups(norm, strengthOf);
  const cat = buildCatalog(key, input.task === 'figured' ? 24 : input.topic, input.endKeyId);
  const full = buildCatalog(key, 24);
  const endKey = input.endKeyId ? getKey(input.endKeyId) : key;
  const G = groups.length;

  const states: St[][] = [];
  for (let g = 0; g < G; g++) {
    const grp = groups[g];
    const entry = norm[grp.main];
    const fixedS = input.task === 'melody' ? entry.p : null;
    const fixedB = input.task === 'melody' ? null : entry.p;
    let chords: ChordDef[];
    if (input.task === 'figured') {
      const r = chordFromFigure(entry, key, full);
      if (typeof r === 'string') return fail(`Нота №${grp.main + 1}: ${r}`);
      chords = [r];
      if (r.minTopic > input.topic) warnings.push(`Аккорд ${r.label} (нота №${grp.main + 1}) относится к более поздней теме курса.`);
    } else if (input.task === 'melody') {
      const pc = pcOf(entry.p);
      chords = cat.filter((c) => c.tones.some((t) => t.pc === pc));
    } else {
      const pc = pcOf(entry.p);
      chords = cat.filter((c) => c.bassPc === pc);
    }
    let all: St[] = [];
    for (const c of chords) all = all.concat(genStates(c, fixedS, fixedB, g === G - 1));
    if (all.length === 0) {
      return fail(
        `К ноте №${grp.main + 1} не найдено подходящих аккордов в рамках темы №${input.topic}. ` +
          'Отметьте звук как неаккордовый (*), проверьте тональность и написание или выберите более позднюю тему.',
      );
    }
    const capped = input.task === 'figured' ? capStates(all, 300, 300) : capStates(all, 230, 10);
    const withDir: St[] = [];
    for (const s of capped) {
      if (s.chord.kind === 'p64') {
        withDir.push({ ...s, dir: 1 }, { ...s, dir: -1 });
      } else withDir.push(s);
    }
    states.push(withDir);
  }

  const ctx: Ctx = {
    key, endKey, ending: input.ending, topic: input.topic,
    sFree: input.task !== 'melody', bFree: input.task === 'melody', task: input.task, G,
  };
  void work;

  const variants: Variant[] = [];
  const avoid: Map<string, number>[] = Array.from({ length: G }, () => new Map());
  const signatures: string[] = [];
  for (let pi = 0; pi < PROFILES.length; pi++) {
    await yieldUI();
    const prof = PROFILES[pi];
    let path = runDP(groups, states, ctx, prof, avoid);
    for (let attempt = 0; attempt < 3 && path; attempt++) {
      const sg = path.map((s) => s.chord.id + ':' + s.son.m.join('.')).join('|');
      if (!signatures.includes(sg)) break;
      path.forEach((s, g) => {
        const m = avoid[g];
        const k = avoidKey(s, ctx);
        m.set(k, (m.get(k) ?? 0) + 2.5);
      });
      path = runDP(groups, states, ctx, prof, avoid);
    }
    if (!path) return fail('Не удалось построить решение для заданных условий.');
    const { score, chordsPerCol, labels } = assemble(input, key, groups, path, layout);
    const res = validateScore(score, { topic: input.topic, chords: chordsPerCol });
    const sig = path.map((s) => s.chord.id + ':' + s.son.m.join('.')).join('|');
    const dup = signatures.indexOf(sig);
    signatures.push(sig);
    variants.push({
      id: pi + 1,
      name: prof.name,
      desc: prof.desc,
      score,
      issues: res.issues,
      chords: labels,
      cost: (path as St[] & { cost?: number }).cost ?? 0,
      duplicateOf: dup >= 0 ? dup + 1 : undefined,
    });
    // штраф за повтор аккордов предыдущих вариантов — чтобы следующий вариант отличался
    path.forEach((s, g) => {
      const m = avoid[g];
      const k = avoidKey(s, ctx);
      m.set(k, (m.get(k) ?? 0) + 1.3);
    });
  }
  if (variants.every((v) => v.issues.some((i) => i.severity === 'error'))) {
    warnings.push('Для данной мелодии/баса в рамках выбранной темы не удалось полностью избежать нарушений — они подсвечены в решении.');
  }
  return { variants, warnings };
}
