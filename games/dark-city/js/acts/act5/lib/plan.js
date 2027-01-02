// Laying out streets and collision. Runs without a renderer.
import { solid } from '../../../core/world.js';
export { N, S, E, W } from '../../../sets/common.js';

export const KERB = 0.14;
const MIX = ['tenement', 'tenement', 'brownstone', 'deco', 'victorian', 'warehouse', 'office', 'hotel'];
export const WORDS = ['BAR', 'DRUGS', 'FOOD', 'ROOMS', 'CAFE', 'LOANS', 'TAILOR', 'DINER', 'BOOKS', 'SHOES', 'HOTEL', 'BANK', 'CIGARS', 'LAUNDRY', 'PAWN', 'HATS'];

export const block = (k, x, y, z, w, h, d, o = {}) => k.world.add(solid(x, y, z, w, h, d, { cam: h > 1.5 && Math.max(w, d) > 0.8, ...o }));
export const span = (k, x0, y0, z0, x1, y1, z1, o) => block(k, (x0 + x1) / 2, Math.min(y0, y1), (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), o);
export const floor = (k, x0, z0, x1, z1, y = KERB) => span(k, x0, Math.min(0, y - 0.3), z0, x1, y, z1, { cam: false });
// A thing that only carries a value for the view.
export const dial = (k, name, v = 0, o = {}) => k.thing(name, { at: [0, -50, 0], v, ...o });

// A frame on a front: origin (x, z), facing yaw. Maps local (u, out) to world [x, z].
export function frame(x, z, yaw, y = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const f = (u, out = 0) => [x + u * c + out * s, z - u * s + out * c];
  f.p = (u, h, out = 0) => { const [a, b] = f(u, out); return [a, y + h, b]; };
  f.box = (k, u, h, out, w, hh, d, o = {}) => { const [a, b] = f(u, out); return block(k, a, y + h, b, w, hh, d, { yaw, ...o }); };
  f.mark = (k, name, u, out, turn = 0, h = 0) => { const [a, b] = f(u, out); return k.mark(name, a, b, yaw + turn, y + h); };
  Object.assign(f, { x, z, yaw, y });
  return f;
}

// A row of buildings with fronts on the line x = at (along z) or z = at (along x), looking toward `face` (+1/-1).
// lots: [[from, to, props | null]] reserved stretches; null leaves a gap.
export function row(B, r, { along = 'z', at, from, to, face, lots = [], low = 14, high = 40, styles = MIX, depth = [14, 20], width = [10, 18], signs = 0.35, lit = [0.2, 0.45], extra = {}, tag = 's', gap = 0.2 }) {
  const put = (a, b, p = {}) => {
    const d = p.d || r.range(...depth), c = (a + b) / 2, off = at - face * (d / 2 + (p.back || 0));
    const o = { id: `${tag}${B.length}`, w: b - a, h: Math.round(r.range(low, high) / 3.4) * 3.4, style: r.pick(styles), seed: r.int(1, 1e6), lit: r.range(...lit), sign: r() < signs ? r.pick(WORDS) : '', ...extra, ...p, d };
    delete o.back;
    if (along === 'z') Object.assign(o, { x: off, z: c, yaw: face * Math.PI / 2 }); else Object.assign(o, { x: c, z: off, yaw: face > 0 ? 0 : Math.PI });
    B.push(o); return o;
  };
  const fill = (a, b) => { let z = a; while (b - z > 3) { let w = Math.min(b - z, r.range(...width)); if (b - z - w < width[0] * 0.7) w = b - z; put(z, z + w); z += w + gap; } };
  let z = from;
  for (const [a, b, p] of [...lots].sort((p, q) => p[0] - q[0])) { fill(z, a); if (p) put(a, b, { fixed: true, sign: '', ...p }); z = b; }
  fill(z, to);
  return B;
}

// Drives a handful of background buildings through slow changes, for streets at midnight.
// list: [[id, [states...]], ...]. Returns a tick for a thing.
export function churn(list, o = {}) {
  return (th, dt, g) => {
    if (th.v <= 0 && !o.always) return;
    const c = g.city; let st = th.st;
    if (!st) st = th.st = list.map(([id, S], i) => ({ b: c.get(id), S, i: 0, wait: (o.first ?? 1) + i * (o.stagger ?? 2.5) })).filter(m => m.b);
    let busy = st.filter(m => m.b.anim).length;
    for (const m of st) {
      if (m.b.anim || (m.wait -= dt) > 0 || busy >= (o.busy || 2)) continue;
      const to = m.S[m.i++ % m.S.length], tgt = typeof to === 'function' ? to(m.b) : to;
      c.to(m.b, tgt, (o.dur || 8) * g.rand.range(0.8, 1.2), { ease: 'grind' }); m.wait = (o.rest || 5) * g.rand.range(0.6, 1.4); busy++;
    }
  };
}

// Street furniture handed to the city to draw in batches, with collision where people walk.
const FOOT = { lamp: [0.4, 0.4], signal: [0.4, 0.4], hydrant: [0.4, 0.4], mailbox: [0.55, 0.55], trash: [0.6, 0.6], ashcan: [0.6, 0.6], bench: [1.8, 0.6], phoneBooth: [1, 1], newsstand: [2.6, 1.6],
  subwayEntrance: [2.4, 4], callbox: [0.3, 0.3], bollard: [0.3, 0.3], crates: [1.8, 0.9], barrel: [0.6, 0.6], cart: [2.2, 1.2], clock: [0.5, 0.5], hoarding: [3, 0.2], fence: [2, 0.1] };
export const LAMP_AT = [[4.3, 0.75], [4.55, 0], [4.7, 0]];
export function fittings(k) {
  const list = [], lamps = [];
  const put = (kind, x, z, yaw = 0, o = {}) => {
    const { solid: hard = true, ...rest } = o, y = o.y ?? KERB, [w, d] = FOOT[kind] || [0.5, 0.5];
    const p = { kind, x, z, yaw, y, seed: 0.1 + ((list.length * 0.618) % 0.85), ...rest }; list.push(p);
    if (hard) block(k, x, y, z, w, kind === 'phoneBooth' || kind === 'newsstand' ? 2.4 : 1.2, d, { yaw, cam: kind === 'newsstand' });
    if (kind === 'lamp') { const [h, f] = LAMP_AT[o.variant ?? 0]; lamps.push({ x: x + Math.sin(yaw) * f, y: y + h, z: z + Math.cos(yaw) * f, p }); }
    return p;
  };
  put.list = list; put.lamps = lamps;
  put.lamp = (x, z, yaw, o) => put('lamp', x, z, yaw, o);
  return put;
}
// A building of the city whose street storey is left for us to build. Returns the frame of its front.
export function host(B, id, x, z, yaw, w, d, h, o = {}) {
  const G = o.G || 4.6, f = frame(x, z, yaw, KERB), [cx, cz] = f(0, -d / 2);
  const { arch = {}, G: _, ...rest } = o;
  B.push({ id, x: cx, z: cz, yaw, w, d, h, style: 'tenement', seed: 77, lit: 0.3, fixed: true, solid: false, hero: true, exposed: [true, false, false, false], ...rest,
    arch: { base: 'none', ground: G, skew: 0, escape: false, oriel: false, blade: false, tiers: 'none', ...arch } });
  return Object.assign(f, { w, d, h, G, top: G - KERB });
}
// Collision for a host. With `room` [u0, u1, depth, height] the front is a thin wall that keeps people out
// while cameras may stand in the room behind it.
export function walls(k, f, room) {
  if (!room) return f.box(k, 0, -f.y, -f.d / 2, f.w, f.h, f.d, { cam: true });
  const [u0, u1, d, h] = room, hw = f.w / 2, o = { cam: true };
  f.box(k, 0, -f.y, -(d + f.d) / 2, f.w, f.h, f.d - d, o);
  f.box(k, (u0 - hw) / 2, -f.y, -d / 2, u0 + hw, f.h, d, o); f.box(k, (u1 + hw) / 2, -f.y, -d / 2, hw - u1, f.h, d, o);
  f.box(k, (u0 + u1) / 2, h, -d / 2, u1 - u0, f.h - h, d, { cam: true, walk: false });
  f.box(k, (u0 + u1) / 2, -f.y, -0.1, u1 - u0, h + f.y, 0.2, { cam: false, see: true });
}
// A parked car with someone at the wheel. Returns the mark of the driver's seat.
export function driven(k, name, kind, x, z, yaw, o = {}) {
  k.car(kind, x, z, yaw, { lights: true, clearGlass: true, beam: false, ...o });
  const f = frame(x, z, yaw), [sx, sz] = f(0.4, 0.1);
  k.mark(name, sx, sz, yaw, 0.13); return name;
}
