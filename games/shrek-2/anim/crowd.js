// Bakes captured motion onto any biped skeleton, for crowds and other instanced figures.
import { Body } from './body.js';
import { Pose } from './pose.js';
import { Gait, GAITS } from './gait.js';
import { styleOf } from './style.js';
import { clip, play, BANK } from './motion.js';
import { LIB } from './moves.js';
import { sample } from './clip.js';
import { periodOf } from './perform.js';

// Names of the captured clips, optionally those starting with `prefix` ('g_', 'idle_', 'talk_', 'dance_' ...).
export const clips = (prefix = '') => Object.keys(BANK.clips).filter(n => n.startsWith(prefix));

// Sample a clip or a move on `fig` (anything with rig 'biped', bones, rest, height and optionally body).
// name: a clip name, 'walk' | 'run' | 'sprint', or a looping move. o: { frames, style, speed }.
// Returns { dur, loop, speed, bones: [names], frames: [{ hips: [x,y,z], q: Float32Array (x,y,z,w per bone) }] } or null.
export function bake(fig, name, o = {}) {
  const B = new Body(fig), st = styleOf(o.style || fig.id || 'townsman', fig.look || ''), P = new Pose(B), n = o.frames || 24;
  const bones = B.S.list.filter(j => !j.skip), frames = [];
  const grab = () => { B.solve(P.v); const q = new Float32Array(bones.length * 4); bones.forEach((j, i) => j.l.toArray(q, i * 4)); frames.push({ hips: B.S.list[0].p.toArray(), q }); };
  const c = clip(name);
  if (name === 'walk' || name === 'run' || name === 'sprint' || c?.gait) {
    const g = new Gait(B, st), sp = o.speed || { walk: 1.6, run: 4.5, sprint: 8 }[name] || (c.speed * B.leg);
    g.advance(0, sp, GAITS.walk); if (c?.gait) { g.ca = g.cb = c; g.cw = 0; }
    for (let i = 0; i < n; i++) { g.ph = i / n; P.rest(); g.apply(P, 0, 1, GAITS.walk, true); grab(); }
    return { dur: g.cycle, loop: true, speed: sp, bones: bones.map(j => j.n), frames };
  }
  if (c) { for (let i = 0; i < n; i++) { P.rest(); play(P, c, (c.dur * i) / (c.loop ? n : n - 1), 1, c.upper ? UPPER : undefined); grab(); } return { dur: c.dur, loop: !!c.loop, speed: 0, bones: bones.map(j => j.n), frames }; }
  const D = LIB[name]; if (!D) return null;
  const ctx = { B, st, a: { data: {}, pos: [0, 0, 0], held: {} }, life: { t: 0, talk: 0, raw: 0, vy: 0 }, me: { gait: { ph: 0 } }, seed: 3 + (o.v || 0), bps: 2, layer: 'base', side: 1, v: o.v || 0, held: {}, seat: Math.min(0.48, B.H * 0.27), mountW: 0.16 * B.H, speed: 0, since: 10, pose: name };
  const period = D.kind === 'loop' ? periodOf(D, ctx) : 0, dur = o.dur || period || D.info.dur;
  for (let i = 0; i < n; i++) { const u = i / (D.kind === 'loop' ? n : n - 1); ctx.t = u * dur; ctx.beat = u * dur * 2; P.rest(); sample(D, P, u * dur, u, ctx); grab(); }
  return { dur, loop: D.kind === 'loop', speed: 0, bones: bones.map(j => j.n), frames };
}
const UPPER = { upper: true };
