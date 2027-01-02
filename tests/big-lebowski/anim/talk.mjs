// Drives a figure's performance in tests the way the stage does.
import { mod } from '../cast/harness.mjs';

const Sp = await mod('core/speech.js');
export const LINE = 'I really think we should talk about what happened last night, because none of this makes any sense to me.';

export function line(mood = 'calm', text = LINE, o = {}) {
  const l = { key: o.key || `${mood}:${text}`, text, mood, note: o.note || '' }, dur = o.dur || Math.max(0.6, text.length / 15);
  const m = Sp.manner(l), tr = Sp.perform(Sp.textTrack(text, dur, m));
  return { ...l, ...m, energy: tr.energy, dur, beats: tr.beats, phrases: tr.phrases, ...o };
}
const perf = f => (f.perf ||= Sp.blankPerf());
export function run(f, sec, each, dt = 1 / 30) {
  for (let t = 0; t < sec - 1e-6; t += dt) {
    const P = perf(f); P.since += dt;
    if (P.state === 'speak') { P.t += dt; P.nextBeat = (P.line.beats.find(b => b > P.t) ?? Infinity) - P.t; }
    if (P.state === 'ready') P.t = Math.min(0, P.t + dt);
    if (P.heard) P.heard.t += dt;
    f.update(dt); each?.(f, t);
  }
}
const enter = (f, o) => { const P = perf(f); Object.assign(P, { line: null, heard: null, t: 0, since: 0, nextBeat: Infinity, ...o }); P.n++; f.talking = P.state === 'speak'; };
export const speak = (f, l, each, dt) => { enter(f, { state: 'speak', line: l, mood: l.mood, energy: l.energy }); run(f, l.dur, each, dt); };
export const prepare = (f, l, sec = 0.6) => { enter(f, { state: 'ready', line: l, t: -sec, energy: l.energy }); run(f, sec); };
export const listen = (f, l, each, toMe = true, dt) => { enter(f, { state: 'listen', heard: { who: {}, mood: l.mood, energy: l.energy, t: 0, dur: l.dur, beat: 0, key: l.key, ask: l.ask, toMe } }); run(f, l.dur, each, dt); };
export const hush = (f, sec = 1, each) => { enter(f, { state: 'idle' }); run(f, sec, each); };

/** A probe over boxes [x0, y0, z0, x1, y1, z1] in a figure's frame, standing in for a set. */
export function boxes(...B) {
  const probe = (x, y, z, dx, dy, dz, max) => {
    let best = max; const o = [x, y, z], d = [dx, dy, dz];
    for (const b of B) {
      let t0 = -1e9, t1 = 1e9;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(d[i]) < 1e-9) { if (o[i] < b[i] || o[i] > b[i + 3]) { t0 = 1e9; break; } continue; }
        let a = (b[i] - o[i]) / d[i], c = (b[i + 3] - o[i]) / d[i]; if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, c);
      }
      if (t0 <= t1 && t0 > 0 && t0 < best) best = t0;
    }
    return best;
  };
  return probe;
}
export const FLOOR = [-5, -1, -5, 5, 0, 5];
export const sofa = (h = 0.45) => [[-1, 0, -0.3, 1, h, 0.25], [-1, 0, -0.4, 1, h + 0.4, -0.26]];
export const table = (y = 0.76, z = 0.3) => [[-0.6, y - 0.04, z, 0.6, y, z + 0.8]];
/** Seats a figure among boxes. */
export function place(f, B, o = {}) { f.an.around = () => ({ probe: boxes(FLOOR, ...B), near: o.near || [], things: o.things || [] }); f.an.spot = o.spot || 'here'; f.an.seat.key = ''; }
