// The guests at Fiona's baby shower, shared by three chapters.
import { sit, facing, line, blocked } from './kit.js';
import { wrap, yawTo, clamp } from '../../../core/math.js';
export const LADIES = ['snow', 'cinderella', 'beauty', 'rapunzel', 'doris'];
export const PARTY_CAST = ['fiona:flowers', ...LADIES, 'gingy', 'pinocchio', 'pig:horst', 'pig:dieter', 'pig:heimie'];
export function ladies(g, spots, o = {}) {
  const L = {}; LADIES.forEach((c, i) => { if (spots[i]) L[c] = g.spawn(c, spots[i], o); });
  L.all = LADIES.map(c => L[c]).filter(Boolean); return L;
}
// Seated around the sofa in the library.
export function seated(g) {
  const L = ladies(g, ['sofa1', 'sofa2', 'sofa3', 'sofaSide', [-0.6, 0, -3.6, -0.3]]);
  for (const c of ['snow', 'cinderella', 'beauty']) sit(L[c], 0.5);
  return L;
}
export function critters(g, c, look) {
  const at = (dx, dz) => facing([c[0] + dx, 0, c[2] + dz], look || [c[0], 0, c[2] - 3]);
  const F = { pin: g.spawn('pinocchio', at(0, 0)), gingy: g.spawn('gingy', at(0.6, -0.4)), pig1: g.spawn('pig1', 'pig:horst', at(-0.9, 0.2), { name: 'Horst' }), pig2: g.spawn('pig2', 'pig:dieter', at(-1.7, 0.8)), pig3: g.spawn('pig3', 'pig:heimie', at(1.3, 0.7)) };
  F.all = Object.values(F); return F;
}
// Gingy rides in the carrier on Pinocchio's chest.
export function inCarrier(g, F) {
  F.pin.wear('carrier');
  F.gingy.attach(F.pin, [0, 0.42, 0.2], { base: 'idle', socket: 'carry' });
  return () => { F.gingy.attach(null, null, { base: 'idle' }); F.pin.wear('plain'); };
}
// Speak with a flattering three-quarter view, turning the camera partway toward the listener.
// Standing speakers turn to face a listener behind them; seated ones are covered from the front.
export function tell(g, id, kind = 'medium', o = {}) {
  const l = g.lineDef(id), a = g.speaker(l), to = o.to ? g.actor(o.to) : null;
  let angle = o.angle ?? 0.3;
  if (a && to && to !== a && o.angle === undefined) {
    let d = wrap(yawTo(a.pos, to.pos) - a.yaw);
    if (Math.abs(d) > 0.9 && a.mode === 'ground' && a.data.seat === undefined && !a.mount && !a.goal) { a.turn(a.yaw + d * 0.8, true); d *= 0.2; }
    const base = Math.abs(d) > 1.9 ? a.yaw : a.yaw + d, lean = Math.abs(d) > 1.9 ? Math.sign(d) * 0.3 : clamp(d * 0.3, -0.35, 0.35) || 0.2;
    // `cover` measures its angle from the line to the listener.
    const rel = wrap(yawTo(a.pos, to.pos) - a.yaw);
    const cands = [lean, -lean, lean + 0.4 * Math.sign(lean), -lean - 0.4 * Math.sign(lean)].map(c => wrap(base - a.yaw + c - rel));
    angle = cands[0];
    if (!g.skipping) for (const c of cands) { g.cam.frame(a, kind, { ...o, from: to, angle: c, dur: 0, push: 0 }); const s = g.cam.s?.orig?.from || g.cam.s?.from || g.cam; if (!blocked(g, s.pos, s.look, [a])) { angle = c; break; } }
  }
  return line(g, id, kind, { ...o, angle });
}
