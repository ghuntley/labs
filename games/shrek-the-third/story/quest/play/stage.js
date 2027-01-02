// Staging shared by the finale chapters: shackles, gates, the theatre's machinery and the two crowds on stage.
import * as Q from './lib.js';
import { KEY, TRAP, TOWER, HOUSE, BIG, TK, FALL, CLAM, GROUND, CATWALK } from '../sets/theatre.js';

export const at = (x, z, yaw = 0, y = 0) => [x, y, z, yaw];

// Shackle an actor to the floor. Returns a function that frees them.
export function shackle(g, a, o = {}) {
  a.pose(o.base || 'idle'); a.effect('chained', 1); a.leader = null;
  const R = o.r || 1.5, links = [];
  for (const s of [-1, 1]) {
    if (o.posts) {
      const foot = a.at(s * R, 0, o.f ?? -0.3), yaw = Q.yawTo(foot, a.pos);
      links.push(Q.thing(g, 'stake', [...foot, yaw]));
      links.push(Q.rope(g, Q.local(foot, yaw, 0, 2.3, 0.3), a.id, { chain: true, bs: s > 0 ? 'handR' : 'handL', bo: [s * 0.9, a.height * 0.8, 0], sag: 0.25, w: 0.035, col: '#4a4a50' }));
      continue;
    }
    if (o.loop) continue;
    const foot = a.at(s * R, 0, o.f ?? 0.2);
    links.push(Q.rope(g, Q.up(foot, 0.12), a.id, { chain: true, bs: s > 0 ? 'handR' : 'handL', bo: [s * 0.5, a.height * 0.5, 0.3], sag: o.sag ?? 0.5, w: o.w || 0.03, col: '#6a6a70' }));
    links.push(Q.thing(g, 'anchor', [...foot, s], { data: { hero: 'anchor' } }));
  }
  if (o.loop) { // both wrists hang from one ring between the feet, so the irons fall in a U before the legs
    const foot = a.at(0, 0, o.f ?? 0.45);
    for (const s of [-1, 1]) links.push(Q.rope(g, Q.up(foot, 0.14), a.id, { chain: true, bs: s > 0 ? 'handR' : 'handL', bo: [s * 0.5, a.height * 0.5, 0.3], sag: o.sag ?? 0.5, w: o.w || 0.04, col: '#7a7a80' }));
    links.push(Q.thing(g, 'anchor', [...foot, 0.4], { data: { hero: 'anchor' } }));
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
export const gallery = (g, t, col) => Q.ctl(g, { gallery: t?.id || t || null, galleryCol: col });
export const FLATS = { waves: [9, 3], tree: [4, 6], dunes: [8, 4], deer: [2, 2], hills: [12, 4], rocks: [8, 8], griffin: [2.6, 2.6], cactus: [1.4, 1.75], sun: [5, 5], wave: [2.2, 1.75] };
export const flat = (g, kind, x, z, yaw = 0, s = 1, o = {}) => { const { y = 0, flip, ...rest } = o, [w, h] = FLATS[kind]; return g.addProp(o.id || `flat${kind}${++g.seq}`, { kind: 'flat', model: 'q', pos: [x, y, z], yaw, size: [w * s, h * s, 0.3], data: { make: 'flat_' + kind, s, flip }, ...rest }); };
// House lights down (0..1) for a darker stage.
export function dim(g, v, dur = 1) { Q.ctl(g, { dim: v }); g.look('stage-night', v ? { sun: { intensity: Q.lerp(KEY.intensity, 0.3, v) }, ambient: Q.lerp(KEY.ambient, 0.55, v) } : {}, dur); g.grade({ exposure: -0.35 * v, vignette: 0.15 * v }, !dur); }
export const arena = (g, on = true) => g.world.enable('arena', on);
export const horde = (g, mood) => Q.ctl(g, { horde: mood || null });
// Cheer, laugh or gasp from the house, settling back afterwards.
export function house(g, mood, sfx, sec = 2.5, vol = 0.6) { crowd(g, mood, sfx, vol); const c = Q.ctl(g), n = c.moodN = (c.moodN || 0) + 1; g.after(sec, () => { if (c.moodN === n) c.crowd = 'sit'; }); }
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
export const SILL = 5.23 * TK;
// Put Rapunzel in her window.
export function inTower(g, cast = 'rapunzel:queen') { return Q.hold(g.spawn('rapunzel', cast, 'window')); }
// Shot on whoever stands in the tower window.
export const windowShot = (d = 4.5, side = 0.6, fov = 38) => [towerAt(1.6 + d, SILL + 0.6, side), towerAt(1.6, SILL + 0.6), { fov, aperture: 0.4 }];
export const BRAID = towerAt(2.05, SILL + 0.1, 0.55);
export const braid = g => Q.thing(g, 'braid', BRAID, { yaw: TOWER[2], v: { len: SILL - 0.1 }, id: 'braid' });
export const GAL = (z, yaw = Q.E, dx = 0) => [CATWALK.x + dx, CATWALK.y, z, yaw];
export const floor = (x, z, yaw = 0) => [x, GROUND, z, yaw];
// Shrek chained beside the trapdoor, irons running from his wrists to the boards.
export const MARK = at(1.5, 0.5, -0.5);
export const IRONS = { loop: true, f: 0.5, base: 'idle', sag: 0.35, w: 0.042 };
export function prisoner(g, p = MARK, o = {}) {
  const a = o.npc ? g.spawn('shrek', 'shrek:chained', p) : g.hero('shrek:chained', p, { control: 'none' });
  a.unchain = shackle(g, a, { ...IRONS, ...o }); return a;
}
// Cherubs dangling on ropes. Returns {all, set(y)}.
export function cherubs(g, y = 7, spots = [[-3, -3], [3.5, -4], [-0.5, -6.5]]) {
  const st = { y };
  const all = spots.map(([x, z], i) => { const c = Q.hold(g.spawn('cherub' + i, 'dwarf:cherub', [x, y, z], { solid: false }), null, i % 2 ? 'hang' : 'struggle'); c.rope = Q.rope(g, [x, 20, z], c.id, { bo: [0, 1.1, 0], sag: 0 }); return c; });
  const tick = () => all.forEach((c, i) => { if (c.removed || c.data.free) return; const t = g.time * 1.3 + i * 2.1; c.pos = [spots[i][0] + Math.sin(t) * 1.1, st.y + i * 0.7 + Math.abs(Math.cos(t)) * 0.6, spots[i][1]]; c.yaw = Math.sin(t * 0.7) * 0.6; });
  tick(); g.every(tick);
  return { all, st, to: (v, d = 2) => { const a = st.y; return g.tween(d, u => { st.y = Q.lerp(a, v, u); }); } };
}
// Dronkeys circling overhead.
export function dronkeys(g, c = [0, 9, 0], r = 7, n = 3) {
  const l = Array.from({ length: n }, (_, i) => g.spawn('dk' + i, 'dronkey:' + ['coco', 'peanut', 'bananas'][i % 3], c, { mode: 'fixed', base: 'fly', solid: false, scale: 1.4 }));
  const tick = () => l.forEach((d, i) => { const t = g.time * 0.6 + i * 2.1; d.pos = [c[0] + Math.sin(t) * r, c[1] + Math.sin(t * 2.3) * 0.8 + i * 0.5, c[2] + Math.cos(t) * r * 0.6]; d.yaw = Math.atan2(Math.cos(t), -Math.sin(t) * 0.6); });
  tick(); g.every(tick); return l;
}
export const dragon = (g, p, o = {}) => Q.hold(g.spawn('dragon', p, { scale: 0.75, solid: false, ...o }));
// Wide view of the stage from the house.
export const wide = (o = {}) => [[o.x || 0, o.y || 4.5, o.z || 20], o.look || [0, 3.5, -1], { fov: o.fov || 50, aperture: 0, ...o.o }];
export const audience = (x = 4) => [[x * 0.4, 1.6, 6.5], [x, -0.3, 20], { fov: 45, aperture: 0.1 }];
// Where the fallen tower's window ends up.
export const fallenAt = (d, side = 0, y = 0) => Q.local([TOWER[0], 0, TOWER[1]], FALL, side, y, d);
export function fallen(g) { g.prop('tower').state = 1; g.world.enable('tower', false); g.world.enable('fallen', true); }
export { CLAM, TRAP, TOWER, HOUSE, GROUND, CATWALK, BIG, TK, FALL };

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
