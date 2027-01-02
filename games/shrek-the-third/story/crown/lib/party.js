// The guests at Fiona's baby shower, shared by three chapters.
import { sit, facing, line } from './kit.js';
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
  const c = g.addProp('carrier', { kind: 'c-carrier', model: 'c-carrier', pos: F.pin.pos, size: [0.3, 0.3, 0.3] });
  F.gingy.attach(F.pin, [0, 0.5, 0.3], { base: 'idle' });
  const f = () => { c.pos = F.pin.at(0, 0.33, 0.3); c.rot[1] = c.yaw = F.pin.yaw; }; f(); const stop = g.every(f);
  return () => { stop(); c.remove(); F.gingy.attach(null, null, { base: 'idle' }); F.pin.wear('plain'); };
}
// Speak with a flattering three-quarter view, turning the camera partway toward the listener.
export function tell(g, id, kind = 'medium', o = {}) {
  const l = g.lineDef(id), a = g.speaker(l), to = o.to ? g.actor(o.to) : null;
  let angle = o.angle ?? 0.3;
  if (a && to && o.angle === undefined) { let d = Math.atan2(to.pos[0] - a.pos[0], to.pos[2] - a.pos[2]) - a.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); angle = Math.max(-0.35, Math.min(0.35, d * 0.3)) || 0.2; }
  return line(g, id, kind, { ...o, angle });
}
