// Полифонический «пианино»-синтезатор на чистом Web Audio API (без внешних зависимостей, работает офлайн).
import { Score, midi } from '../theory/pitch';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let wave: PeriodicWave | null = null;

function ensure(): AudioContext {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(comp);
    comp.connect(ctx.destination);
    const n = 14;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let k = 1; k < n; k++) imag[k] = 1 / Math.pow(k, 1.45) * (k % 2 === 0 ? 0.85 : 1);
    wave = ctx.createPeriodicWave(real, imag);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

const freq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function strike(c: AudioContext, m: number, when: number, dur: number, vel = 0.9) {
  const f = freq(m);
  const out = master as GainNode;
  const env = c.createGain();
  const filt = c.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.value = Math.min(9000, 1400 + f * 5);
  filt.Q.value = 0.4;
  const osc = c.createOscillator();
  osc.setPeriodicWave(wave as PeriodicWave);
  osc.frequency.value = f;
  const osc2 = c.createOscillator();
  osc2.type = 'triangle';
  osc2.frequency.value = f * 2.0009;
  const g2 = c.createGain();
  g2.gain.value = 0.12;
  osc.connect(env);
  osc2.connect(g2);
  g2.connect(env);
  env.connect(filt);
  filt.connect(out);
  const peak = 0.34 * vel * (m < 48 ? 1.1 : m > 80 ? 0.8 : 1);
  const decay = Math.max(0.5, 3.2 - (m - 40) * 0.03);
  const end = when + Math.max(0.12, dur);
  env.gain.setValueAtTime(0.0001, when);
  env.gain.linearRampToValueAtTime(peak, when + 0.006);
  env.gain.setTargetAtTime(peak * 0.35, when + 0.02, decay * 0.18);
  env.gain.setTargetAtTime(0.0001, end, 0.09);
  osc.start(when);
  osc2.start(when);
  osc.stop(end + 0.6);
  osc2.stop(end + 0.6);
}

export function playNotePreview(m: number) {
  const c = ensure();
  strike(c, m, c.currentTime + 0.01, 0.7);
}

export interface PlayHandle {
  stop: () => void;
}

export interface PlayOptions {
  bpm: number;
  voices: boolean[];
  onColumn: (i: number | null) => void;
  onEnd: () => void;
}

export function playScore(score: Score, o: PlayOptions): PlayHandle {
  const c = ensure();
  const spb = 60 / o.bpm;
  const t0 = c.currentTime + 0.15;
  const starts: number[] = [];
  let acc = 0;
  for (const col of score.columns) {
    starts.push(acc);
    acc += col.dur;
  }
  // склеиваем продолжающиеся звуки
  for (let v = 0; v < 4; v++) {
    if (!o.voices[v]) continue;
    let i = 0;
    while (i < score.columns.length) {
      const p = score.columns[i].notes[v];
      if (!p) {
        i++;
        continue;
      }
      let j = i + 1;
      let dur = score.columns[i].dur;
      while (j < score.columns.length && score.columns[j].hold[v] && score.columns[j].notes[v] && midi(score.columns[j].notes[v]!) === midi(p)) {
        dur += score.columns[j].dur;
        j++;
      }
      strike(c, midi(p), t0 + starts[i] * spb, dur * spb * 0.97, v === 0 ? 1 : 0.8);
      i = j;
    }
  }
  const timers: number[] = [];
  score.columns.forEach((_, i) => {
    timers.push(window.setTimeout(() => o.onColumn(i), (0.15 + starts[i] * spb) * 1000));
  });
  timers.push(
    window.setTimeout(() => {
      o.onColumn(null);
      o.onEnd();
    }, (0.15 + acc * spb + 0.8) * 1000),
  );
  return {
    stop: () => {
      timers.forEach((t) => window.clearTimeout(t));
      o.onColumn(null);
      if (master && ctx) {
        // мгновенно глушим всё звучащее: пересоздаём мастер-шину
        const old = master;
        old.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 4;
        const nm = ctx.createGain();
        nm.gain.value = 0.5;
        nm.connect(comp);
        comp.connect(ctx.destination);
        master = nm;
      }
      o.onEnd();
    },
  };
}
