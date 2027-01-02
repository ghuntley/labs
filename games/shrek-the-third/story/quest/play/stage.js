// Staging shared by the finale chapters: shackles, gates, the theatre's machinery and the two crowds on stage.
import * as Q from './lib.js';
import { TRAP, TOWER, HOUSE, BIG } from '../sets/theatre.js';

export const at = (x, z, yaw = 0, y = 0) => [x, y, z, yaw];

// Shackle an actor to the floor. Returns a function that frees them.
export function shackle(g, a, o = {}) {
  a.pose(o.base || 'idle'); a.effect('chained', 1); a.leader = null;
  const R = o.r || 1.5, links = [];
  for (const s of [-1, 1]) {
    const foot = a.at(s * R, 0, o.f ?? 0.2);
    links.push(Q.rope(g, Q.up(foot, 0.1), a.id, { chain: true, bs: s > 0 ? 'handR' : 'handL', bo: [s * 0.5, a.height * 0.5, 0.3], sag: 0.5, w: 0.03 }));
    links.push(Q.thing(g, 'anchor', foot));
  }
  return () => { for (const l of links) l.remove(); a.effect('chained', 0); a.pose('idle'); g.sfx('chain'); g.fx('sparks', { pos: a.chest, scale: 1.5 }); g.fx('clang', { pos: a.chest }); };
}

// Swing a gate or door prop open and clear its collider.
export function open(g, id, o = {}) { g.world.enable(o.col || id, false); g.sfx(o.sfx || 'gate', { at: id }); return g.prop(id).to({ state: o.to ?? 1 }, o.dur ?? 1); }
export function opened(g, ...ids) { for (const id of ids) { g.world.enable(id, false); g.prop(id).state = 1; } }
export function shut(g, id, o = {}) { g.world.enable(o.col || id, true); g.sfx(o.sfx || 'door_slam', { at: id }); return g.prop(id).to({ state: 0 }, o.dur ?? 0.4); }

// Theatre machinery.
export const crowd = (g, mood, sfx, vol = 0.6) => { Q.ctl(g, { crowd: mood }); if (sfx) g.sfx(sfx, { vol }); };
export const spot = (g, t, col) => Q.ctl(g, { spot: t?.id || t || null, spotCol: col });
export const spot2 = (g, t, col) => Q.ctl(g, { spot2: t?.id || t || null, spot2Col: col });
export const curtain = (g, v, dur = 2.5) => { g.sfx('curtain'); return g.prop('curtain').to({ state: v }, dur); };
export const flat = (g, kind, x, z, yaw = 0, s = 1, o = {}) => g.addProp(o.id || `flat${kind}${++g.seq}`, { kind: 'flat', model: 'q', pos: [x, o.y || 0, z], yaw, size: [3 * s, 2.5 * s, 0.3], data: { make: 'flat_' + kind, s }, ...o });
// Raise an actor through the trapdoor.
export async function rise(g, a, o = {}) {
  const t = g.prop('trap'); g.sfx('trapdoor'); t.to({ state: 1 }, 0.4);
  a.show(true); Q.hold(a, [TRAP[0], -2.6, TRAP[1], o.yaw || 0]);
  if (o.fx !== false) { g.fx('smoke_puff', { pos: [TRAP[0], 0.5, TRAP[1]], scale: 3 }); g.fx('flame_puff', { pos: [TRAP[0], 0.3, TRAP[1]], scale: 2 }); }
  await g.tween(o.dur || 1.6, u => { a.pos[1] = -2.6 * (1 - u); }, Q.easeOut);
  a.mode = 'ground'; t.to({ state: 0 }, 0.5);
}
export const towerAt = (f, y = 0, r = 0) => Q.local([TOWER[0], 0, TOWER[1]], TOWER[2], r, y, f);
export const houseAt = (f, y = 0, r = 0) => Q.local([HOUSE[0], 0, HOUSE[1]], HOUSE[2], r, y, f);
export const SILL = 5.2 * BIG;
// Put Rapunzel in her window.
export function inTower(g, cast = 'rapunzel') { const a = Q.hold(g.spawn('rapunzel', cast, 'window')); return a; }

// A loose arc of actors around a point, facing it.
export function arc(g, prefix, cast, c, r, n, from, to, o = {}) {
  return Array.from({ length: n }, (_, i) => { const a = from + (to - from) * (n > 1 ? i / (n - 1) : 0.5), rr = r + (i % 2) * (o.stagger ?? 1.2), x = c[0] + Math.sin(a) * rr, z = c[2] + Math.cos(a) * rr; const { stagger: _s, ...rest } = o; return g.spawn(`${prefix}${i + 1}`, cast[i % cast.length], [x, c[1], z, a + Math.PI], { seed: i + 3, ...rest }); });
}
export const VILLAINS = ['knight:evil', 'pirate:deckhand', 'witch:hag', 'pirate:burly', 'knight:evil', 'dwarf:evil', 'pirate:pegleg', 'witch:crone'];
export const LADIES = ['lillian:battle', 'snow:battle', 'cinderella:battle', 'beauty:battle', 'doris:battle'];
export const CRITTERS = ['pinocchio', 'gingy', 'wolf', 'pig:horst', 'pig:dieter', 'pig:heimie'];
// Spawn a named group: 'snow:battle' -> id 'snow', 'pig:horst' -> 'horst'.
export function group(g, list, spots, o = {}) {
  const out = {};
  list.forEach((c, i) => { const [b, k] = c.split(':'), id = b === 'pig' ? k : b; out[id] = g.spawn(id, c, spots[i % spots.length], o); });
  out.all = Object.values(out); return out;
}
// Spots in a row or loose cluster behind a point.
export const cluster = (c, n, yaw = 0, gap = 1.6, per = 4) => Array.from({ length: n }, (_, i) => { const row = Math.floor(i / per), k = i % per, m = Math.min(per, n - row * per); return [...Q.local(c, yaw, (k - (m - 1) / 2) * gap + (row % 2) * gap * 0.4, 0, -row * gap), yaw]; });
