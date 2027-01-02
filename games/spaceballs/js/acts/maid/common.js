// Shared blocking for the last act.
import { bridge, cab, cabin, planet } from '../../core/blocking.js';
import { v3, vadd } from '../../core/util.js';

// Mega Maid looming over Druidia, her nozzle above the open hatch in the air shield.
export function orbit(g, o = {}) {
  const maid = g.ship('maid', 'megamaid', [0, 0, 0], { st: { morph: 1, vacuum: 1, bag: 0.5, ...o.st } });
  const n = maid.mark('nozzle'), D = g.models.druidia, hd = D.hatchDir || [0, 1, 0], R = 1000 * (D.shieldR || 1);
  const ground = v3(n.x, n.y - 260, n.z);
  const world = planet(g, 'druidia', [n.x, ground.y - R, n.z], { pitch: -Math.atan2(-hd[2], hd[1]), st: { shield: 1, open: o.open ?? 1, air: o.air ?? 1 } });
  const own = 'glow' in maid.st; // the built model draws its own column of air
  const out = { world, maid, ground, flow: null };
  out.suck = () => { out.stop(); if (!own) out.flow = g.emitter('vortex', ground, { to: maid.mark('nozzle'), scale: 60 }); maid.set({ vacuum: 1, sw: 0 }); return out.flow; };
  out.blow = () => { out.stop(); if (!own) out.flow = g.emitter('blow', maid.mark('nozzle'), { to: ground, scale: 60 }); maid.set({ vacuum: 1, sw: 1 }); return out.flow; };
  out.stop = () => { out.flow?.stop(); out.flow = null; };
  if (o.flow === 'blow') out.blow(); else if (o.flow !== null && o.flow !== false) out.suck();
  return out;
}
// A wide view of the maid at work.
export const wide = (g, maid, o = {}) => g.shipShot(maid, { a: -0.5, a2: -0.35, d: 1.75, d2: o.d ? o.d * 0.92 : 1.6, h: 0.1, look: [0.08, -0.1, 0.1], dur: 6, wait: 0, ...o });

// The three villains in a loose arc, open toward the window.
export function huddle(g, { skroob, helmet, sandurz }, z = 8) {
  skroob.place([1.3, 0, z]); helmet.place([0, 0, z - 0.6]); sandurz.place([-1.3, 0, z]);
  for (const a of [skroob, helmet, sandurz]) a.face([0, z + 1.2], true);
}
// The villains on Mega Maid's bridge.
export function command(g, o = {}) {
  const B = bridge(g, { skroob: true, cap: true, ...o });
  huddle(g, B);
  g.outside('world', 'druidia', 2600, { y: -0.25 });
  return B;
}
export const MAID = { stage: { variant: 'maid' } };

// All four in the cab, the passengers staggered in the aisle so both show between the seats.
export function crew(g, o = {}) {
  const C = cab(g, { back: true, ...o }); C.cover = cabin(g);
  C.vespa.place([0.36, 0, 2.2, -0.15]); C.dot.place([-0.38, 0, 1.95, 0.15]);
  return C;
}

// The oversized switch on the vacuum's handle, framed for close-ups. Its face looks along +z.
export function bigSwitch(maid, g, sw = 0) {
  const m = maid.mark('switch'), c = vadd(m, v3(35, 3, 12));
  maid.set({ sw, glow: 0 });
  const p = { x: c.x, y: c.y, z: c.z, thing: maid };
  p.set = (k, v) => maid.set(k, v); p.tween = (st, d, e) => maid.tween(st, d, e);
  p.view = (o = {}) => { const k = 4.6, at = v3(c.x + (o.dx || 0), c.y + (o.dy || 0), c.z), off = v3((o.x ?? -14) * k, (o.y ?? 10) * k, (o.z ?? 30) * k); return g.cam.shot({ pos: vadd(at, off), at, fov: 40, to: { pos: vadd(at, off, 0.85) }, dur: o.dur || 6 }); };
  return p;
}

// Trees torn from, or dropped back into, the valley.
export async function woods(g, up) {
  await g.stage('valley');
  const w = g.prop('woods'); w.set('lift', up ? 0 : 1);
  g.cam.shot('peak', { to: { pos: [0, 130, 190] }, dur: 3 });
  const peak = g.mark('peak'), sky = vadd(peak, v3(0, 600, 0));
  const e = up ? g.emitter('vortex', peak, { to: sky, scale: 50 }) : g.emitter('blow', sky, { to: peak, scale: 50 });
  g.sfx(up ? 'vacuum' : 'blow'); g.fx('snow', { at: peak, scale: 60 });
  await g.wait(2.2); e.stop();
  g.cam.shot('woods');
  const f = up ? g.emitter('vortex', [0, 0, 70], { to: [0, 400, 70], scale: 25 }) : g.emitter('blow', [0, 300, 70], { to: [0, 0, 70], scale: 25 });
  g.sfx('wind'); await w.tween({ lift: up ? 1 : 0 }, 2.6, up ? 'in' : 'out');
  if (!up) { g.sfx('thud'); g.fx('dust', { at: [0, 2, 70], scale: 15 }); }
  f.stop(); await g.wait(0.4);
}

// King Roland in his study.
export async function study(g) {
  await g.stage('throne', { variant: 'study' });
  return g.spawn('roland', 'roland', 'king', { held: 'photo' });
}

// Eagle 5 hovering in the ear canal with its ladder down.
export const hover = (g, st = {}) => g.ship('eagle', 'eagle5', [0, 6.5, -8], { st: { thrust: 0.4, hatch: 1, ladder: 1, ...st } });
