// Shared blocking for the last act.
import { bridge, cab, cabin, planet } from '../../core/blocking.js';
import { v3, vadd } from '../../core/util.js';

// Mega Maid looming over Druidia.
export function orbit(g, o = {}) {
  const world = planet(g, 'druidia', [-150, -1650, 250], { st: { shield: 1, open: 1, air: o.air ?? 1 } });
  const maid = g.ship('maid', 'megamaid', [0, 0, 0], { st: { morph: 1, vacuum: 1, bag: 0.5, ...o.st } });
  const ground = v3(maid.mark('nozzle').x, -640, maid.mark('nozzle').z + 60);
  const out = { world, maid, ground, flow: null };
  out.suck = () => { out.stop(); out.flow = g.emitter('vortex', ground, { to: maid.mark('nozzle'), scale: 60 }); maid.set({ vacuum: 1, sw: 0 }); return out.flow; };
  out.blow = () => { out.stop(); out.flow = g.emitter('blow', maid.mark('nozzle'), { to: ground, scale: 60 }); maid.set({ vacuum: 1, sw: 1 }); return out.flow; };
  out.stop = () => { out.flow?.stop(); out.flow = null; };
  if (o.flow === 'blow') out.blow(); else if (o.flow !== null && o.flow !== false) out.suck();
  return out;
}
// A wide view of the maid at work.
export const wide = (g, maid, o = {}) => g.shipShot(maid, { a: -0.5, a2: -0.35, d: 1.7, d2: 1.55, h: 0.05, look: [-0.08, -0.1, 0.1], dur: 6, wait: 0, ...o });

// The villains on Mega Maid's bridge.
export function command(g, o = {}) {
  const B = bridge(g, { skroob: true, cap: true, ...o });
  g.outside('world', 'druidia', 2600, { y: -0.25 });
  return B;
}
export const MAID = { stage: { variant: 'maid' } };

// All four in the cab.
export function crew(g, o = {}) { const C = cab(g, { back: true, ...o }); C.cover = cabin(g); return C; }

// The oversized switch on the vacuum, staged apart for close-ups.
export function bigSwitch(g, sw = 0) {
  const p = g.prop('bigswitch', { model: 'bigswitch', at: [0, 3000, 0], st: { sw, glow: 0 } });
  p.view = (o = {}) => g.cam.shot({ pos: vadd(p, v3(o.x ?? 14, o.y ?? 10, o.z ?? 30)), at: vadd(p, v3(0, 0, 0)), fov: 40, to: { pos: vadd(p, v3((o.x ?? 14) * 0.8, (o.y ?? 10) * 0.8, (o.z ?? 30) * 0.85)) }, dur: o.dur || 6 });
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
