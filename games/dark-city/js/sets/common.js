// Building blocks shared by the sets.
import { rng } from '../core/util.js';

export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2; // facings
export const def = (id, o, build) => ({ id, ...o, build });

// A window on a wall. (x, z) on the wall plane, yaw facing into the room.
export function win(k, x, z, yaw, o = {}) {
  const w = o.w || 1.2, h = o.h || 1.7, y = (o.y ?? k.y) + (o.sill ?? 0.9), nx = Math.sin(yaw), nz = Math.cos(yaw);
  const at = d => [x + nx * d, z + nz * d];
  let [px, pz] = at(0.11);
  k.picture(o.view || 'window', px, y + h / 2, pz, w, h, yaw, { lit: o.lit ?? 0.8 });
  [px, pz] = at(0.14);
  const f = o.frame || 'woodDark';
  k.box(px, y - 0.06, pz, w + 0.16, 0.08, 0.14, f, { yaw, solid: false });
  k.box(px, y + h, pz, w + 0.12, 0.07, 0.08, f, { yaw, solid: false });
  for (const s of [-1, 1]) k.box(px + nz * s * w / 2, y, pz - nx * s * w / 2, 0.07, h, 0.08, f, { yaw, solid: false });
  k.box(px, y + h / 2, pz, w, 0.04, 0.05, f, { yaw, solid: false });
  k.box(px, y, pz, 0.04, h, 0.05, f, { yaw, solid: false });
  if (o.blinds) for (let i = 0; i < 9; i++) { const [bx, bz] = at(0.2); k.box(bx, y + h - 0.12 - i * (h * (o.blinds === true ? 0.6 : o.blinds)) / 9, bz, w, 0.015, 0.06, 'woodPainted', { yaw, rx: 0.5, solid: false, color: 0xb8ad90 }); }
  if (o.curtains) for (const s of [-1, 1]) { const [cx, cz] = at(0.24); k.box(cx + nz * s * (w / 2 + 0.1), y - 0.5, cz - nx * s * (w / 2 + 0.1), 0.4, h + 0.8, 0.1, 'curtain', { yaw, solid: false, color: o.curtains === true ? 0x5a2a24 : o.curtains }); }
  if (o.shaft !== false) {
    const [sx, sz] = at(0.2), [tx, tz] = at(4);
    k.shaft([sx, y + h * 0.6, sz], [nx * 0.85, -0.5, nz * 0.85], { length: 5, radius: w * 0.6, color: o.light || 0x9fb4c8, intensity: 0.35, shape: 'rect' });
    if (o.cast) k.light(sx + nx * 0.3, y + h, sz + nz * 0.3, { target: [tx, k.y, tz], color: o.light || 0x8fa8c0, intensity: o.cast === true ? 25 : o.cast, range: 12, angle: 0.6, shadow: true });
  }
}
// A closed door drawn on a wall.
export function fakeDoor(k, x, z, yaw, o = {}) {
  const nx = Math.sin(yaw), nz = Math.cos(yaw);
  k.prop(o.id || 'door', x + nx * 0.14, z + nz * 0.14, yaw, { variant: o.variant, color: o.color, y: o.y });
  if (o.label) k.sign(o.label, x + nx * 0.22, (o.y ?? k.y) + 1.75, z + nz * 0.22, yaw, { h: 0.14, fg: '#c8a860', bg: null, font: 'serif' });
}
// A picture hung on a wall.
export function hang(k, kind, x, y, z, yaw, w = 0.6, h = 0.75, o = {}) {
  const nx = Math.sin(yaw), nz = Math.cos(yaw);
  if (o.frame !== false) k.box(x + nx * 0.12, y - h / 2 - 0.04, z + nz * 0.12, w + 0.08, h + 0.08, 0.04, o.frame || 'woodDark', { yaw, solid: false });
  k.picture(kind, x + nx * 0.145, y, z + nz * 0.145, w, h, yaw, o);
}
export function wear(k, x0, z0, x1, z1, n = 6, kinds = ['stain', 'grime', 'scuff']) {
  const r = k.rand;
  for (let i = 0; i < n; i++) k.decal(r.pick(kinds), r.range(x0, x1), k.y + 0.005, r.range(z0, z1), r.range(0.6, 1.8), { rot: r() * 6 });
}
// Chairs around a table; returns seat marks.
export function seats(k, name, x, z, n, rad = 0.85, o = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (o.a0 || 0) + i / n * Math.PI * 2, px = x + Math.sin(a) * rad, pz = z + Math.cos(a) * rad;
    k.prop(o.chair || 'chair', px, pz, a + Math.PI, { solid: false, variant: o.variant });
    k.mark(`${name}${i}`, px, pz, a + Math.PI); out.push(`${name}${i}`);
  }
  return out;
}
export function seat(k, name, x, z, yaw, chair = 'chair', o = {}) { if (chair) k.prop(chair, x, z, yaw, { solid: false, ...o }); return k.mark(name, x, z, yaw); }
// A covered body.
export function body(k, name, x, z, yaw = 0, o = {}) {
  return k.thing(name, { at: [x, k.y, z], yaw, lift: 0.3, size: 0.9, ...o }, t => { t.prop('sheet', 0, 0, 0, { y: 0 }); });
}
export function held(k, name, id, x, y, z, yaw = 0, o = {}) {
  return k.thing(name, { at: [x, y, z], yaw, lift: 0.05, size: 0.25, ...o }, t => t.draw(async c => { const m = await c.props.held(id, { frame: o.air || y > 1.4 ? 'axis' : 'rest', variant: o.variant }); if (m) { m.rotation.x = o.rx ?? 0; if (o.s) m.scale.setScalar(o.s); c.root.add(m); } }));
}
export function card(k, name, kind, x, y, z, w = 0.3, h = 0.2, yaw = 0, o = {}) {
  return k.thing(name, { at: [x, y, z], yaw, lift: 0.05, size: Math.max(w, h), ...o }, t => t.picture(kind, 0, 0.01, 0, w, h, 0, { rx: -Math.PI / 2, px: 512, lit: o.lit }));
}
export function vehicleThing(k, name, kind, x, z, yaw = 0, o = {}) {
  const [w, h, d] = { bus: [2.5, 3, 10], truck: [2.3, 2.8, 6.5], train: [3, 3.6, 16], boat: [1.4, 0.6, 3.6], ferry: [10, 8, 40] }[kind] || [1.9, 1.6, 4.8];
  return k.thing(name, { at: [x, o.y ?? k.y, z], yaw, solid: o.ghost ? undefined : [w, h, d], lift: h * 0.6, size: d / 2, ...o }, t => { const c = { y: 0, color: o.color }; for (const f of ['variant', 'color2', 'seed', 'text', 'labels', 'cabin', 'beacon', 'beam', 'shadow', 'clearGlass', 'swell']) if (o[f] !== undefined) c[f] = o[f]; return t.car(kind, 0, 0, 0, c); });
}
// Riders' roots sit 0.45 m below the seat, as for any seated pose.
export const SEATS = { drive: [0.4, 0.08, 0.1], pass: [-0.4, 0.08, 0.1], back: [0.4, 0.08, -0.9], back2: [-0.4, 0.08, -0.9] };

// ---------------------------------------------------------------- streets
// A street running along z, centred on x = 0. Buildings line both sides.
// o.gaps: [[side (-1|1), z, width]] left open for alleys. o.hero: { id: [side, z, width, props] }
export function street(k, o = {}) {
  const len = o.len || 120, half = o.half || 7, walk = o.walk ?? 3.5, r = rng(o.seed || 5), z0 = (o.z0 ?? -len / 2), z1 = z0 + len;
  const B = [...(o.buildings || [])], face = half + walk;
  const styles = o.styles || ['tenement', 'tenement', 'brownstone', 'deco', 'victorian', 'warehouse', 'office', 'hotel'];
  const signs = ['BAR', 'DRUGS', 'FOOD', 'ROOMS', 'CAFE', 'LOANS', 'TAILOR', 'DINER', 'BOOKS', 'SHOES', 'HOTEL', 'BANK'];
  for (const side of o.sides || [-1, 1]) {
    const holes = [...(o.gaps || []).filter(g => g[0] === side).map(g => [g[1] - g[2] / 2, g[1] + g[2] / 2, null]),
      ...Object.entries(o.hero || {}).filter(([, h]) => h[0] === side).map(([id, h]) => [h[1] - h[2] / 2, h[1] + h[2] / 2, [id, h[3] || {}]])].sort((a, b) => a[0] - b[0]);
    const fill = (a, b) => {
      let z = a;
      while (b - z > 3) {
        let w = Math.min(b - z, r.range(11, 20)); if (b - z - w < 8) w = b - z;
        const d = r.range(14, 22), h = Math.round(r.range(o.low || 14, o.high || 45) / 3.4) * 3.4;
        B.push({ id: `s${side > 0 ? 'e' : 'w'}${Math.round(z)}`, x: side * (face + d / 2), z: z + w / 2, w, d, h, yaw: side > 0 ? W : E, style: r.pick(styles), seed: r.int(1, 1e6), lit: r.range(0.2, 0.5), sign: r() < 0.45 ? r.pick(signs) : '' });
        z += w + (o.space ?? 0.3);
      }
    };
    let z = z0 - 20;
    for (const [a, b, hero] of holes) {
      fill(z, a);
      if (hero) { const [id, p] = hero, d = p.d || 16; B.push({ id, x: side * (face + d / 2 + (p.back || 0)), z: (a + b) / 2, w: b - a, d, h: 24, yaw: side > 0 ? W : E, style: 'tenement', seed: r.int(1, 1e6), lit: 0.4, fixed: true, ...p }); }
      z = b;
    }
    fill(z, o.stop ?? z1 + 20);
    // pavement
    if (walk > 0) {
      const pz1 = o.stop ?? z1 + 20;
      k.box(side * (half + walk / 2), 0, (z0 - 20 + pz1) / 2, walk, 0.14, pz1 - z0 + 20, o.pave || 'paving', { solid: true, cam: false });
      for (let zz = z0 + 6; zz < z1; zz += o.lampGap || 18) {
        const lx = side * (half + 0.5), lz = zz + (side > 0 ? 9 : 0);
        if (holes.some(([a, b, h]) => !h && lz > a - 1 && lz < b + 1)) continue;
        k.street('lamp', lx, lz, side > 0 ? W : E, { y: 0.14 });
        k.light(lx - side * 0.8, 4.6, lz, { color: o.lampColor || 0xffb870, intensity: 60, range: 18 });
      }
    }
  }
  // backdrop rows
  if (o.back !== false) for (const side of [-1, 1]) for (let zz = z0 - 40; zz < z1 + 40; zz += 34) B.push({ x: side * (face + 45 + r() * 20), z: zz, w: 26, d: 26, h: r.range(40, 110), style: r.pick(['deco', 'gothic', 'office', 'spire']), seed: r.int(1, 1e6), solid: false, lit: 0.3 });
  if (o.ends !== false) for (const [zz, yaw] of [[z0 - 30, S], [z1 + 30, N]]) for (let i = -1; i <= 1; i++) B.push({ x: i * 26, z: zz + (yaw ? 10 : -10), w: 24, d: 20, h: r.range(30, 70), yaw, style: r.pick(styles), seed: r.int(1, 1e6), lit: 0.35 });
  for (let i = 0; i < (o.cars ?? 5); i++) { const side = i % 2 ? 1 : -1, zz = z0 + 10 + (i + r() * 0.5) * (len - 20) / (o.cars ?? 5); if (!(o.noCars || []).some(([a, b]) => zz > a && zz < b)) k.car(r() < 0.25 ? 'cab' : 'sedan', side * (half - 1.3), zz, side > 0 ? S : N); }
  for (let i = 0; i < 10; i++) k.decal(r.pick(['puddle', 'puddle', 'oil', 'manhole', 'crack']), r.range(-half, half), 0.01, r.range(z0, z1), r.range(1, 3.5));
  k.area(o.x0 ?? -face - (o.deep || 0), z0, o.x1 ?? face + (o.deep || 0), z1);
  k.bounds = [-face - 20, 0, z0, face + 20, 60, z1];
  return k.city({ seed: o.seed || 5, buildings: B, view: { streets: false, traffic: o.traffic ?? false, ...(o.view || {}) } });
}
// Ground for open exteriors without a city.
export function ground(k, size = 400, mat = 'asphalt', y = 0) { k.box(0, y - 0.5, 0, size, 0.5, size, mat, { solid: false }); k.world.ground = y; }

// ---------------------------------------------------------------- custom drawing
// A slowly turning or drifting group, for machinery.
export const spinner = (axis, speed, make) => async c => { const g = await make(c); if (g && !g.parent) c.root.add(g); return { update: dt => { if (!c.game.frozen || c.always) c.root.rotation[axis] += speed * dt; } }; };
