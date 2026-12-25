// Единый набор правил четырёхголосия. Один и тот же код используют решатель (через веса) и валидатор (через тексты).
import { ChordDef } from './chords';
import { Pitch, VOICE_NAMES, mod12 } from './pitch';

export interface Son {
  m: number[];
  p: Pitch[];
  chord: ChordDef | null;
  /** голоса, где стоит неаккордовый звук (исключаются из проверок) */
  nct?: boolean[];
}

export type Severity = 'error' | 'warn' | 'info';

export type Code =
  | 'rangeOut' | 'rangeEdge' | 'cross' | 'spaceSA' | 'spaceAT' | 'spaceTB'
  | 'noThird' | 'noFifth' | 'noSeventh' | 'noFifth7' | 'noNinePart'
  | 'dblLT' | 'dblChrom' | 'dblSeventh' | 'dblOther7' | 'dblThird' | 'dblBass6' | 'dbl64' | 'ninePos' | 'unknown'
  | 'par5' | 'par8' | 'hid5' | 'hid8' | 'crossRel' | 'overlap'
  | 'ltUnres' | 'sevUnres' | 'nineUnres' | 'lowUnres' | 'k64NoD' | 'k64Res' | 'devNoRes'
  | 'augLeap' | 'tritone' | 'tritoneBass' | 'leap7' | 'leapBig' | 'innerLeap' | 'bassSecond' | 'revProg'
  | 'badEnd' | 'badStart' | 'topic' | 'rhythm';

interface Info {
  sev: Severity;
  w: number;
  text: (v: number[], extra?: string) => string;
}

const V = (i: number) => VOICE_NAMES[i].toLowerCase();
const pair = (v: number[]) => `${V(v[0])} и ${V(v[1])}`;

export const RANGES: { comfy: [number, number]; hard: [number, number]; text: string }[] = [
  { comfy: [60, 79], hard: [57, 81], text: 'c¹–g²' },
  { comfy: [55, 74], hard: [53, 77], text: 'g–d²' },
  { comfy: [48, 67], hard: [45, 69], text: 'c–g¹' },
  { comfy: [41, 62], hard: [38, 64], text: 'F–d¹' },
];

export const ISSUES: Record<Code, Info> = {
  rangeOut: { sev: 'error', w: 100, text: (v) => `Партия голоса «${V(v[0])}» выходит за пределы тесситуры (${RANGES[v[0]].text}).` },
  rangeEdge: { sev: 'warn', w: 1.5, text: (v) => `Голос «${V(v[0])}» вышел на границу тесситуры (удобный диапазон ${RANGES[v[0]].text}).` },
  cross: { sev: 'error', w: 100, text: (v) => `Перекрещивание голосов: ${pair(v)} совпали или поменялись местами.` },
  spaceSA: { sev: 'error', w: 100, text: () => 'Расстояние между сопрано и альтом больше октавы.' },
  spaceAT: { sev: 'error', w: 100, text: () => 'Расстояние между альтом и тенором больше октавы.' },
  spaceTB: { sev: 'warn', w: 4, text: () => 'Слишком большое расстояние между тенором и басом (более двух октав).' },
  noThird: { sev: 'error', w: 100, text: () => 'В аккорде пропущена терция.' },
  noFifth: { sev: 'warn', w: 5, text: () => 'В трезвучии пропущена квинта (допустимо только в заключительной тонике и после полного D7).' },
  noSeventh: { sev: 'error', w: 100, text: () => 'В септаккорде пропущена септима.' },
  noFifth7: { sev: 'error', w: 100, text: () => 'Неполный септаккорд допускается только для D7 в основном виде (с удвоенной примой).' },
  noNinePart: { sev: 'error', w: 100, text: () => 'В нонаккорде (4 голоса) должны быть прима, терция, септима и нона; квинта опускается.' },
  dblLT: { sev: 'error', w: 100, text: (v) => `Удвоен вводный тон (голоса ${pair(v)}).` },
  dblChrom: { sev: 'error', w: 100, text: (v) => `Удвоен альтерированный (хроматический) звук (голоса ${pair(v)}).` },
  dblSeventh: { sev: 'error', w: 100, text: (v) => `Удвоена септима аккорда (голоса ${pair(v)}).` },
  dblOther7: { sev: 'error', w: 100, text: () => 'В септаккорде допустимо удвоение только примы (в неполном D7).' },
  dblThird: { sev: 'warn', w: 3, text: () => 'Удвоение терции мажорного трезвучия нежелательно — удваивайте приму или квинту.' },
  dblBass6: { sev: 'warn', w: 3, text: () => 'В секстаккорде главного трезвучия лучше удваивать приму или квинту, а не бас.' },
  dbl64: { sev: 'warn', w: 4, text: () => 'В квартсекстаккорде следует удваивать бас (квинту аккорда).' },
  ninePos: { sev: 'error', w: 100, text: () => 'Нона должна находиться не ближе чем на ноне от баса.' },
  unknown: { sev: 'warn', w: 100, text: () => 'Не удалось определить аккорд: проверьте звуки, тональность и наличие терции.' },
  par5: { sev: 'error', w: 100, text: (v) => `Параллельные квинты между голосами ${pair(v)}.` },
  par8: { sev: 'error', w: 100, text: (v) => `Параллельные октавы/унисоны между голосами ${pair(v)}.` },
  hid5: { sev: 'error', w: 100, text: (v) => `Скрытые квинты между крайними голосами (${pair(v)}; сопрано идёт скачком).` },
  hid8: { sev: 'error', w: 100, text: (v) => `Скрытые октавы между крайними голосами (${pair(v)}; сопрано идёт скачком).` },
  crossRel: { sev: 'warn', w: 5, text: (v) => `Переченье: хроматическое изменение одной ступени в разных голосах (${pair(v)}).` },
  overlap: { sev: 'warn', w: 4, text: (v) => `Перекрытие голосов ${pair(v)}: голос заходит за предыдущую позицию соседа.` },
  ltUnres: { sev: 'error', w: 100, text: (v) => `Вводный тон в голосе «${V(v[0])}» не разрешён в тонику (внутренние голоса могут идти на терцию вниз).` },
  sevUnres: { sev: 'error', w: 100, text: (v) => `Септима аккорда в голосе «${V(v[0])}» не разрешена вниз на секунду.` },
  nineUnres: { sev: 'error', w: 100, text: (v) => `Нона в голосе «${V(v[0])}» не разрешена вниз на секунду.` },
  lowUnres: { sev: 'warn', w: 8, text: (v) => `Пониженная ступень в голосе «${V(v[0])}» должна разрешаться вниз.` },
  k64NoD: { sev: 'error', w: 100, text: () => 'Каденционный квартсекстаккорд должен разрешаться в D (T64 → D, бас остаётся).' },
  k64Res: { sev: 'error', w: 100, text: (v) => `В K64 звуки сексты и кварты (голос «${V(v[0])}») разрешаются вниз на секунду.` },
  devNoRes: { sev: 'warn', w: 100, text: () => 'Отклонение не доведено: побочная доминанта должна разрешиться в свою цель.' },
  augLeap: { sev: 'error', w: 100, text: (v, e) => `Ход на ${e ?? 'увеличенный/уменьшённый интервал'} в голосе «${V(v[0])}».` },
  tritone: { sev: 'error', w: 100, text: (v) => `Скачок на тритон в голосе «${V(v[0])}».` },
  tritoneBass: { sev: 'warn', w: 6, text: () => 'Тритоновый скачок в басу (допустим лишь как исключение).' },
  leap7: { sev: 'error', w: 100, text: (v) => `Скачок на септиму в голосе «${V(v[0])}».` },
  leapBig: { sev: 'error', w: 100, text: (v) => `Скачок шире октавы в голосе «${V(v[0])}».` },
  innerLeap: { sev: 'warn', w: 2, text: (v) => `Широкий скачок в среднем голосе «${V(v[0])}»; средние голоса должны двигаться плавно.` },
  bassSecond: { sev: 'warn', w: 6, text: () => 'При ходе баса на секунду (аккорды без общих звуков) верхние голоса идут в противоположном направлении.' },
  revProg: { sev: 'warn', w: 0, text: () => 'Обратное движение функций D → S не рекомендуется.' },
  badEnd: { sev: 'warn', w: 0, text: () => 'Последний аккорд должен быть тоникой в основном виде.' },
  badStart: { sev: 'info', w: 0, text: () => 'Первый аккорд обычно — тоника в основном виде.' },
  topic: { sev: 'info', w: 0, text: (_v, e) => `Аккорд ${e ?? ''} изучается в более поздней теме курса.` },
  rhythm: { sev: 'error', w: 0, text: (_v, e) => e ?? 'Ритмическая ошибка.' },
};

export type Emit = (code: Code, voices: number[], extra?: string) => void;

export interface ChordCtx {
  last?: boolean;
  /** для решателя: голоса с фиксированной (заданной) высотой не проверяются на тесситуру */
  skipRange?: boolean[];
}

const active = (s: Son, i: number) => !(s.nct && s.nct[i]);

export function checkChord(s: Son, emit: Emit, ctx: ChordCtx = {}): void {
  const { m } = s;
  for (let i = 0; i < 4; i++) {
    if (!active(s, i) || ctx.skipRange?.[i]) continue;
    const r = RANGES[i];
    if (m[i] < r.hard[0] || m[i] > r.hard[1]) emit('rangeOut', [i]);
    else if (m[i] < r.comfy[0] || m[i] > r.comfy[1]) emit('rangeEdge', [i]);
  }
  for (let i = 0; i < 3; i++) {
    if (!active(s, i) || !active(s, i + 1)) continue;
    if (m[i] <= m[i + 1]) emit('cross', [i, i + 1]);
  }
  if (active(s, 0) && active(s, 1) && m[0] - m[1] > 12) emit('spaceSA', [0, 1]);
  if (active(s, 1) && active(s, 2) && m[1] - m[2] > 12) emit('spaceAT', [1, 2]);
  if (active(s, 2) && active(s, 3) && m[2] - m[3] > 24) emit('spaceTB', [2, 3]);

  const c = s.chord;
  if (!c) {
    emit('unknown', []);
    return;
  }
  const counts = [0, 0, 0, 0, 0];
  const holders: number[][] = [[], [], [], [], []];
  for (let i = 0; i < 4; i++) {
    if (!active(s, i)) continue;
    const pc = mod12(m[i]);
    const tone = c.tones.find((t) => t.pc === pc);
    if (!tone) continue;
    counts[tone.role]++;
    holders[tone.role].push(i);
  }
  // при неаккордовом звуке в одном из голосов полнота и удвоения проверяются на основной вертикали группы
  if (s.nct && s.nct.some(Boolean)) return;
  const hasRole = (r: number) => c.tones.some((t) => t.role === r);
  if (hasRole(1) && counts[1] === 0) emit('noThird', []);

  if (c.kind === 'ninth') {
    if (counts[0] === 0 || counts[3] === 0 || counts[4] === 0) emit('noNinePart', []);
    if (counts[2] > 0) emit('noNinePart', []);
    if (holders[4].length) {
      const v = holders[4][0];
      if (m[v] - m[3] < 13 && v !== 3) emit('ninePos', [v]);
    }
  } else if (c.kind === 'seventh') {
    if (counts[3] === 0) emit('noSeventh', []);
    if (counts[2] === 0 && !(c.incompleteOK && c.inv === 0 && counts[0] >= 2)) emit('noFifth7', []);
  } else if (counts[2] === 0 && !ctx.last) {
    emit('noFifth', []);
  }

  for (const tone of c.tones) {
    const n = counts[tone.role];
    if (n < 2) continue;
    const v = holders[tone.role].slice(0, 2);
    if (tone.pc === c.ltPc) emit('dblLT', v);
    else if (tone.noDouble) emit('dblChrom', v);
    if (c.kind === 'seventh' || c.kind === 'ninth') {
      if (tone.role === 3) emit('dblSeventh', v);
      else if (tone.role !== 0) emit('dblOther7', v);
      else if (c.kind === 'ninth') emit('dblOther7', v);
    } else {
      if (c.inv === 0 && tone.role === 1 && c.quality === 'M') emit('dblThird', v);
      if (c.inv === 1 && tone.role === 1 && c.quality === 'M' && c.func !== 'D' && c.func !== 'X') emit('dblBass6', v);
      if (c.inv === 2 && tone.role !== 2) emit('dbl64', v);
    }
  }
}

/** Качество интервала: 'A' | 'd' | 'ok' по написанию. */
export function intervalQuality(a: Pitch, b: Pitch): { bad: boolean; name: string } {
  let lo = a;
  let hi = b;
  const ma = a.d * 100; // сравнение по d, затем по альтерации (достаточно для диатонического порядка)
  const mb = b.d * 100;
  if (mb < ma || (mb === ma && b.a < a.a)) {
    lo = b;
    hi = a;
  }
  const steps = hi.d - lo.d;
  const semis = midiDiff(lo, hi);
  const oct = Math.floor(steps / 7);
  const n7 = steps % 7;
  const s7 = semis - 12 * oct;
  const perfect = [0, 3, 4].includes(n7);
  const base = [0, 2, 4, 5, 7, 9, 11][n7];
  const diff = s7 - base;
  const names = ['приму', 'секунду', 'терцию', 'кварту', 'квинту', 'сексту', 'септиму'];
  if (perfect) {
    if (diff === 0) return { bad: false, name: '' };
    return { bad: true, name: `${diff > 0 ? 'увеличенную' : 'уменьшённую'} ${names[n7]}` };
  }
  if (diff === 0 || diff === -1) return { bad: false, name: '' };
  return { bad: true, name: `${diff > 0 ? 'увеличенную' : 'уменьшённую'} ${names[n7]}` };
}

function midiDiff(lo: Pitch, hi: Pitch): number {
  const L = [0, 2, 4, 5, 7, 9, 11];
  const m = (p: Pitch) => 12 * Math.floor(p.d / 7) + L[((p.d % 7) + 7) % 7] + p.a;
  return m(hi) - m(lo);
}

export interface TransCtx {
  /** решатель сам учитывает функциональную логику */
  noProg?: boolean;
}

export function checkTransition(a: Son, b: Son, emit: Emit, ctx: TransCtx = {}): void {
  // мелодические ходы
  for (let i = 0; i < 4; i++) {
    const ok = active(a, i) && active(b, i);
    const dm = b.m[i] - a.m[i];
    const ad = Math.abs(dm);
    if (ad === 0) continue;
    const dd = Math.abs(b.p[i].d - a.p[i].d);
    if (dd > 0 && ad > 0) {
      const q = intervalQuality(a.p[i], b.p[i]);
      if (q.bad) {
        const isTritone = ad === 6 && (dd === 3 || dd === 4);
        if (isTritone) emit(i === 3 ? 'tritoneBass' : 'tritone', [i]);
        else emit('augLeap', [i], q.name);
        // не продолжаем: интервал уже отмечен
        continue;
      }
    }
    if (ad > 12) emit('leapBig', [i]);
    else if (ad === 10 || ad === 11) emit('leap7', [i]);
    else if ((i === 1 || i === 2) && ad > 7 && ok) emit('innerLeap', [i]);
  }
  // перекрытие
  for (let i = 0; i < 3; i++) {
    if (!active(a, i) || !active(b, i) || !active(a, i + 1) || !active(b, i + 1)) continue;
    if (b.m[i + 1] > a.m[i] || b.m[i] < a.m[i + 1]) emit('overlap', [i, i + 1]);
  }
  // параллелизмы
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      if (!active(a, i) || !active(b, i) || !active(a, j) || !active(b, j)) continue;
      const di = b.m[i] - a.m[i];
      const dj = b.m[j] - a.m[j];
      if (di === 0 || dj === 0 || Math.sign(di) !== Math.sign(dj)) continue;
      const ia = mod12(a.m[i] - a.m[j]);
      const ib = mod12(b.m[i] - b.m[j]);
      if (ia === ib && ia === 7) emit('par5', [i, j]);
      else if (ia === ib && ia === 0) emit('par8', [i, j]);
      else if (i === 0 && j === 3 && Math.abs(di) > 2) {
        if (ib === 7) emit('hid5', [i, j]);
        else if (ib === 0) emit('hid8', [i, j]);
      }
    }
  }
  // переченье
  for (let i = 0; i < 4; i++) {
    if (!active(a, i)) continue;
    const pa = a.p[i];
    const la = ((pa.d % 7) + 7) % 7;
    for (let j = 0; j < 4; j++) {
      if (i === j || !active(b, j)) continue;
      const pb = b.p[j];
      if ((((pb.d % 7) + 7) % 7) !== la || pb.a === pa.a) continue;
      // исключаем: тот же голос j уже имел эту альтерацию; или голос i сам хроматически изменился
      const pja = a.p[j];
      if ((((pja.d % 7) + 7) % 7) === la && pja.a === pb.a) continue;
      const pib = b.p[i];
      if ((((pib.d % 7) + 7) % 7) === la && pib.a === pb.a) continue;
      emit('crossRel', [i, j]);
    }
  }
  // ход баса на секунду
  const ca = a.chord;
  const cb = b.chord;
  if (ca && cb && ca.inv === 0 && cb.inv === 0 && ca.kind !== 'k64' && cb.kind !== 'k64' && active(a, 3) && active(b, 3)) {
    const bd = b.m[3] - a.m[3];
    if (Math.abs(bd) >= 1 && Math.abs(bd) <= 2) {
      const sa = new Set(ca.tones.map((t) => t.pc));
      const common = cb.tones.some((t) => sa.has(t.pc));
      const deceptive = ca.func === 'D' && cb.func === 'T';
      if (!common && !deceptive) {
        for (let v = 0; v < 3; v++) {
          if (active(a, v) && active(b, v) && Math.sign(b.m[v] - a.m[v]) === Math.sign(bd)) {
            emit('bassSecond', [v, 3]);
            break;
          }
        }
      }
    }
  }
  if (!ca) return;
  // разрешение вводного тона
  if (ca.ltPc >= 0) {
    for (let v = 0; v < 4; v++) {
      if (!active(a, v) || mod12(a.m[v]) !== ca.ltPc) continue;
      const delta = b.m[v] - a.m[v];
      const step = b.p[v].d - a.p[v].d;
      let ok = false;
      if (cb && delta === 0 && cb.ltPc === ca.ltPc) ok = true;
      else if (delta === 1 && step === 1) ok = true;
      else if ((v === 1 || v === 2) && (delta === -3 || delta === -4) && step === -2 && cb && cb.func !== 'D') ok = true;
      else if (!cb) ok = true;
      if (!ok && active(b, v)) emit('ltUnres', [v]);
      break;
    }
  }
  // разрешение септимы / ноны
  const downStep = (v: number) => {
    const d = b.m[v] - a.m[v];
    return (d === -1 || d === -2) && b.p[v].d - a.p[v].d === -1;
  };
  if (ca.sevPc >= 0) {
    for (let v = 0; v < 4; v++) {
      if (!active(a, v) || mod12(a.m[v]) !== ca.sevPc) continue;
      let ok = downStep(v);
      if (!ok && cb && b.m[v] === a.m[v] && ((cb.kind === 'seventh' && cb.rootPc === ca.rootPc) || cb.sevPc === ca.sevPc)) ok = true;
      if (!ok && !cb) ok = true;
      if (!ok && active(b, v)) emit('sevUnres', [v]);
      break;
    }
  }
  if (ca.ninePc >= 0) {
    for (let v = 0; v < 4; v++) {
      if (!active(a, v) || mod12(a.m[v]) !== ca.ninePc) continue;
      if (!downStep(v) && cb && active(b, v)) emit('nineUnres', [v]);
      break;
    }
  }
  if (ca.lowPc >= 0) {
    for (let v = 0; v < 4; v++) {
      if (!active(a, v) || mod12(a.m[v]) !== ca.lowPc) continue;
      const d = b.m[v] - a.m[v];
      if (!(d <= -1 && d >= -4) && cb && active(b, v)) emit('lowUnres', [v]);
      break;
    }
  }
  if (ca.kind === 'k64') {
    if (cb && !(cb.func === 'D' && cb.inv === 0 && cb.kind !== 'k64' && cb.keyId === ca.keyId)) emit('k64NoD', []);
    for (let v = 0; v < 3; v++) {
      if (!active(a, v) || !active(b, v)) continue;
      const tone = ca.tones.find((t) => t.pc === mod12(a.m[v]));
      if (!tone || tone.role === 2) continue;
      const d = b.m[v] - a.m[v];
      if (!(d === -1 || d === -2)) emit('k64Res', [v]);
    }
  }
  if (ca.resolveRootPc >= 0 && cb && cb.rootPc !== ca.resolveRootPc) emit('devNoRes', []);
  if (!ctx.noProg && cb && ca.func === 'D' && cb.func === 'S' && ca.kind !== 'k64') emit('revProg', []);
}

/** Текст сообщения для код/голоса. */
export function issueText(code: Code, voices: number[], extra?: string): string {
  return ISSUES[code].text(voices, extra);
}
