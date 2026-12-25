// Рендер двухстрочной акколады (скрипичный + басовый ключи) с функциями под басом.
// Функция работает с любым контекстом VexFlow (SVG для экрана, Canvas для PDF).
import {
  Accidental, Beam, Dot, Formatter, GhostNote, Stave, StaveConnector, StaveNote, StaveTie, Voice,
} from 'vexflow';
import { Column, LETTER_NAMES, Pitch, Score, getKey, getTime, keySigAlter } from '../theory/pitch';

export interface Theme {
  fg: string;
  muted: string;
  accent: string;
  error: string;
  warn: string;
}

export const LIGHT_THEME: Theme = { fg: '#1f1f1e', muted: '#8a8984', accent: '#4f5bd5', error: '#d6336c', warn: '#d9822b' };
export const DARK_THEME: Theme = { fg: '#e8e8ea', muted: '#8b8b92', accent: '#8a95f0', error: '#ff6b8b', warn: '#f2a65a' };

export interface Mark {
  col: number;
  voice: number;
  level: 'error' | 'warn';
}

export interface ColInfo {
  x: number;
  sys: number;
}
export interface StaveInfo {
  clef: 'treble' | 'bass';
  topLineY: number;
  x0: number;
  x1: number;
  sys: number;
}
export interface RenderInfo {
  width: number;
  height: number;
  systems: { y0: number; y1: number }[];
  cols: ColInfo[];
  staves: StaveInfo[];
}

interface Plan {
  systems: number[][];
  widths: number[];
  height: number;
  measures: number[][];
}

const SYS_H = 262;
const TOP = 28;
const MARGIN = 8;

function measuresOf(score: Score): number[][] {
  const res: number[][] = [];
  score.columns.forEach((c, i) => {
    (res[c.measure] ??= []).push(i);
  });
  return res.filter(Boolean);
}

export function planScore(score: Score, width: number): Plan {
  const key = getKey(score.keyId);
  const measures = measuresOf(score);
  const avail = Math.max(240, width - 2 * MARGIN);
  const est = measures.map((cols) => {
    let w = 34;
    for (const ci of cols) {
      const c = score.columns[ci];
      w += 30 + Math.min(c.dur, 2) * 9;
      if (c.notes.some((p) => p && p.a !== 0)) w += 8;
    }
    return Math.max(96, w);
  });
  const lead = 58 + Math.abs(key.sig) * 10;
  const systems: number[][] = [];
  let cur: number[] = [];
  let curW = 0;
  est.forEach((w, mi) => {
    const extra = cur.length === 0 ? lead + (systems.length === 0 ? 30 : 0) : 0;
    if (cur.length > 0 && curW + w + extra > avail) {
      systems.push(cur);
      cur = [];
      curW = 0;
    }
    const ex = cur.length === 0 ? lead + (systems.length === 0 ? 30 : 0) : 0;
    cur.push(mi);
    curW += w + ex;
  });
  if (cur.length) systems.push(cur);
  const widths: number[] = new Array(measures.length).fill(0);
  systems.forEach((sys, si) => {
    const total = sys.reduce((s, mi, k) => s + est[mi] + (k === 0 ? lead + (si === 0 ? 30 : 0) : 0), 0);
    let scale = avail / total;
    if (si === systems.length - 1) scale = Math.min(scale, 1.35);
    sys.forEach((mi, k) => {
      widths[mi] = (est[mi] + (k === 0 ? lead + (si === 0 ? 30 : 0) : 0)) * scale;
    });
  });
  return { systems, widths, height: systems.length * SYS_H + TOP, measures };
}

const DUR: Record<string, string> = {
  '6': 'wd', '4': 'w', '3': 'hd', '2': 'h', '1.5': 'qd', '1': 'q', '0.75': '8d', '0.5': '8', '0.25': '16',
};

function vfKey(p: Pitch): string {
  const letter = LETTER_NAMES[((p.d % 7) + 7) % 7].toLowerCase();
  const acc = p.a > 0 ? '#'.repeat(p.a) : 'b'.repeat(-p.a);
  return `${letter}${acc}/${Math.floor(p.d / 7)}`;
}

export function vexKeySpec(keyId: string): string {
  return keyId;
}

export interface DrawOptions {
  score: Score;
  width: number;
  theme: Theme;
  marks?: Mark[];
  showLabels?: boolean;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function drawScore(ctx: any, o: DrawOptions): RenderInfo {
  const { score, theme } = o;
  const time = getTime(score.timeId);
  const plan = planScore(score, o.width);
  const cols: ColInfo[] = new Array(score.columns.length);
  const staves: StaveInfo[] = [];
  const systems: { y0: number; y1: number }[] = [];
  const markMap = new Map<string, 'error' | 'warn'>();
  for (const m of o.marks ?? []) {
    const k = `${m.col}:${m.voice}`;
    if (markMap.get(k) !== 'error') markMap.set(k, m.level);
  }
  const keySpec = vexKeySpec(score.keyId);
  const style = (c: string) => ({ fillStyle: c, strokeStyle: c });
  const colorOf = (ci: number, v: number): string => {
    const lv = markMap.get(`${ci}:${v}`);
    return lv === 'error' ? theme.error : lv === 'warn' ? theme.warn : theme.fg;
  };

  const lead = 0;
  void lead;
  plan.systems.forEach((sys, si) => {
    const yTop = TOP + si * SYS_H;
    const yT = yTop + 22;
    const yB = yT + 98;
    systems.push({ y0: yTop - 6, y1: yTop + SYS_H - 36 });
    let x = MARGIN;
    let firstT: Stave | null = null;
    let firstB: Stave | null = null;
    sys.forEach((mi, k) => {
      const w = plan.widths[mi];
      const colsIdx = plan.measures[mi];
      const st = new Stave(x, yT, w);
      const sb = new Stave(x, yB, w);
      if (k === 0) {
        st.addClef('treble').addKeySignature(keySpec);
        sb.addClef('bass').addKeySignature(keySpec);
        if (si === 0) {
          st.addTimeSignature(time.id);
          sb.addTimeSignature(time.id);
        }
      }
      const isLast = mi === plan.measures.length - 1;
      const nsx = Math.max(st.getNoteStartX(), sb.getNoteStartX());
      st.setNoteStartX(nsx);
      sb.setNoteStartX(nsx);
      if (isLast) {
        st.setEndBarType(3);
        sb.setEndBarType(3);
      }
      ctx.setFillStyle(theme.fg);
      ctx.setStrokeStyle(theme.fg);
      st.setContext(ctx).draw();
      sb.setContext(ctx).draw();
      if (k === 0) {
        firstT = st;
        firstB = sb;
        staves.push({ clef: 'treble', topLineY: st.getYForLine(0), x0: nsx, x1: x + w, sys: si });
        staves.push({ clef: 'bass', topLineY: sb.getYForLine(0), x0: nsx, x1: x + w, sys: si });
      } else {
        staves.push({ clef: 'treble', topLineY: st.getYForLine(0), x0: st.getNoteStartX(), x1: x + w, sys: si });
        staves.push({ clef: 'bass', topLineY: sb.getYForLine(0), x0: sb.getNoteStartX(), x1: x + w, sys: si });
      }
      const conRight = new StaveConnector(st, sb);
      conRight.setType(isLast ? 'boldDoubleRight' : 'singleRight');
      conRight.setContext(ctx).draw();

      // голоса
      const notesByVoice: any[][] = [[], [], [], []];
      colsIdx.forEach((ci) => {
        const c: Column = score.columns[ci];
        for (let v = 0; v < 4; v++) {
          const p = c.notes[v];
          const dur = DUR[String(c.dur)] ?? 'q';
          if (!p) {
            notesByVoice[v].push(new GhostNote({ duration: dur }));
            continue;
          }
          const clef = v < 2 ? 'treble' : 'bass';
          const stem = v % 2 === 0 ? 1 : -1;
          const note = new StaveNote({ keys: [vfKey(p)], duration: dur, clef, stemDirection: stem });
          if (dur.includes('d')) Dot.buildAndAttach([note], { all: true });
          const col = colorOf(ci, v);
          note.setStyle(style(col));
          notesByVoice[v].push(note);
        }
      });
      const beatsNum = Math.max(1, time.len);
      const voices = notesByVoice.map((ns) => new Voice({ numBeats: beatsNum, beatValue: 4 } as any).setMode(Voice.Mode.SOFT).addTickables(ns));
      try {
        Accidental.applyAccidentals([voices[0], voices[1]], keySpec);
        Accidental.applyAccidentals([voices[2], voices[3]], keySpec);
      } catch {
        /* ignore */
      }
      const f = new Formatter();
      f.joinVoices([voices[0], voices[1]]);
      f.joinVoices([voices[2], voices[3]]);
      const noteW = Math.max(40, st.getNoteEndX() - st.getNoteStartX() - 14);
      f.format(voices, noteW);
      ctx.setFillStyle(theme.fg);
      ctx.setStrokeStyle(theme.fg);
      voices[0].draw(ctx, st);
      voices[1].draw(ctx, st);
      voices[2].draw(ctx, sb);
      voices[3].draw(ctx, sb);
      // группировка восьмых
      for (let v = 0; v < 4; v++) {
        try {
          const real = notesByVoice[v].filter((n) => n instanceof StaveNote);
          if (real.length === notesByVoice[v].length) {
            const beams = Beam.generateBeams(real, { maintainStemDirections: true } as any);
            beams.forEach((b: any) => b.setContext(ctx).draw());
          }
        } catch {
          /* ignore */
        }
      }
      // лиги для продолжающихся звуков
      colsIdx.forEach((ci, idx) => {
        if (idx === 0) return;
        const c = score.columns[ci];
        for (let v = 0; v < 4; v++) {
          if (!c.hold[v]) continue;
          const a = notesByVoice[v][idx - 1];
          const b = notesByVoice[v][idx];
          if (a instanceof StaveNote && b instanceof StaveNote) {
            try {
              new StaveTie({ firstNote: a, lastNote: b, firstIndexes: [0], lastIndexes: [0] } as any)
                .setContext(ctx)
                .draw();
            } catch {
              /* ignore */
            }
          }
        }
      });
      // позиции колонок, подписи
      colsIdx.forEach((ci, idx) => {
        const ref: any = notesByVoice[3][idx];
        let cx = 0;
        try {
          cx = ref.getAbsoluteX();
        } catch {
          cx = x + nsx - x + idx * 30;
        }
        cols[ci] = { x: cx, sys: si };
        const c = score.columns[ci];
        const lblY = sb.getBottomLineY() + 36;
        if (o.showLabels !== false && c.label) {
          ctx.setFillStyle(theme.accent);
          ctx.setFont('Segoe UI, Roboto, Helvetica, Arial, sans-serif', 13, 'bold');
          ctx.fillText(c.label, cx - c.label.length * 3.4, lblY);
        }
        if (c.nct.some(Boolean)) {
          ctx.setFillStyle(theme.muted);
          ctx.setFont('Segoe UI, Roboto, Helvetica, Arial, sans-serif', 14, 'bold');
          ctx.fillText('*', cx - 2, yT - 12);
        }
      });
      if (k === 0) {
        ctx.setFillStyle(theme.muted);
        ctx.setFont('Segoe UI, Roboto, Helvetica, Arial, sans-serif', 10, 'normal');
        ctx.fillText(String(score.columns[colsIdx[0]].measure + 1), x + 2, yT - 12);
      } else {
        ctx.setFillStyle(theme.muted);
        ctx.setFont('Segoe UI, Roboto, Helvetica, Arial, sans-serif', 10, 'normal');
        ctx.fillText(String(score.columns[colsIdx[0]].measure + 1), x + 4, yT - 12);
      }
      x += w;
    });
    if (firstT && firstB) {
      ctx.setFillStyle(theme.fg);
      ctx.setStrokeStyle(theme.fg);
      new StaveConnector(firstT, firstB).setType('brace').setContext(ctx).draw();
      new StaveConnector(firstT, firstB).setType('singleLeft').setContext(ctx).draw();
    }
  });
  return { width: o.width, height: plan.height, systems, cols, staves };
}

/** Вертикальная позиция → диатоническая позиция d. */
export function pitchFromY(clef: 'treble' | 'bass', topLineY: number, y: number): number {
  const topD = clef === 'treble' ? 5 * 7 + 3 : 3 * 7 + 5; // F5 / A3
  const steps = Math.round((y - topLineY) / 5);
  return topD - steps;
}

export { keySigAlter };
