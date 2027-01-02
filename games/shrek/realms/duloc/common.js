// Beats shared by the DuLoc chapters.
import { clamp, clearShot, crowd, evade, flat, go, heading, mix3, offset, prop, safeCam, sit, staged, swing } from '../swamp/kit/index.js';

export const DULOC = {
  crawlSpeed: 0.45, dunkDepthM: 0.16, tableLiftM: 0.55,
  kegSlideM: 7, barrelMps: 10, barrelHits: 6,
  ratMps: 3, flightMps: 26, tossHeightM: 3.4, tossGravity: 10, tossHang: 0.12, tossChargePerSec: 0.9, tossWaitSec: 4,
  dragonInChurchM: 6.5, sundownSec: 4, spellSec: 11, spellMaxSec: 20, spellRiseM: 3.2, spellSpin: 3.2,
};

export const mood = (g, m, id) => g.cue('crowd', { id, mood: m });
export const at = (x, z, yaw) => (yaw === undefined ? [x, 0, z] : [x, 0, z, yaw]);
export const cam = clearShot;

// A cue card held up for the crowd.
export function cueCard(g, a, texts) {
  const c = prop(g, 'card' + g.seq++, 'k_card', a.at(0, a.h + 0.1, 0.3), [1.5, 0.7, 0.05], { data: { texts }, visible: false });
  // The lettered card sits in both hands; the standard hand prop carries no words.
  const put = () => { c.pos = a.at(0, a.h + 0.05, 0.3); c.rot[1] = a.yaw; if (c.visible) a.reach = { handL: a.at(-0.3, a.h + 0.08, 0.3), handR: a.at(0.3, a.h + 0.08, 0.3) }; };
  g.every(put);
  c.say = (i, sound) => { c.visible = true; c.state = i; a.pose('hold_up'); put(); if (sound) g.sound(sound); };
  c.hide = () => { c.visible = false; a.pose(null); a.reach = {}; };
  return c;
}

// Dragon, driven by script.
export function dragon(g, where, o = {}) { const D = g.add('dragon', where, { mode: 'fixed', solid: false, ...o }); if (o.look) D.look(o.look); return D; }
export function fly(g, D, to, o = {}) {
  const p = g.pos(to), a = [...D.pos], d = flat(a, p), dur = o.dur ?? Math.max(0.5, d / (o.speed || 12));
  D.turn(null); if (o.pose !== null) D.pose(o.pose || 'fly');
  const y0 = D.yaw, y1 = o.yaw ?? (d > 0.5 ? heading(a, p) : y0), dy = Math.atan2(Math.sin(y1 - y0), Math.cos(y1 - y0));
  return g.tween(dur, u => { D.pos = mix3(a, p, u); if (o.arc) D.pos[1] += Math.sin(u * Math.PI) * o.arc; D.yaw = y0 + dy * Math.min(1, u * 3); }, o.ease || 'inOut');
}
export function loom(g, D, a, gap = 3.5, up = 1.6) {
  const H = { gap, up }; D.look(a); D.data.wings = 0.1;
  const put = () => { const e = a.eye; D.data.head = offset(e, heading(e, D.pos), 0, H.up, H.gap + 1); };
  put(); const stop = g.every(put);
  H.stop = () => { stop(); delete D.data.head; delete D.data.wings; };
  return H;
}

// Keep a tiny hero on a tabletop.
export const pen = (g, a, [x0, z0, x1, z1]) => g.every(() => { if (a.mode === 'walk') { a.pos[0] = clamp(a.pos[0], x0, x1); a.pos[2] = clamp(a.pos[2], z0, z1); } });

// Two-shot from a chosen side, sized to fit both.
export function twoShot(g, a, b, o = {}) {
  const A = a.eye, B = b.eye, m = mix3(A, B, o.k ?? 0.5), span = Math.max(1, Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]));
  const yaw = o.yaw ?? heading(A, B) + (o.side ?? 1) * 1.57, d = o.d ?? span * 1.3 + 1.5;
  m[1] -= o.drop ?? 0.3;
  return g.cam.shot({ from: safeCam(g, m, offset(m, yaw, 0, o.up ?? 0.3, d)), at: m, fov: o.fov ?? 45, blend: o.blend ?? 0, on: [a, b], blur: 0.3 });
}

// A simple one-off shape in the world.
export const shape = (g, kind, where, size, data = {}, o = {}) => prop(g, 'shape' + g.seq++, 'k_shape', where, size, { ...o, data: { shape: kind, ...data } });
// Toss a prop from one point to another and remove it on landing.
export function toss(g, model, from, to, o = {}) {
  const p = prop(g, 'toss' + g.seq++, model, from, o.size || [0.2, 0.2, 0.2], { scale: o.scale || 1, data: o.data || {} });
  return g.arc(p, to, o.dur ?? 0.6, { height: o.h ?? 1 }).then(() => { if (!o.keep) g.removeProp(p); return p; });
}

// Sidestep telegraphed strikes without travelling. `strike(g, pos, st)` shows the blow; `onWarn` gets `st.pos`.
export async function sidestep(g, o = {}) {
  const p = g.player, c = o.at ? g.pos(o.at) : [...p.pos], yaw = o.yaw ?? p.yaw, lane = o.lane ?? 1.4, mode = p.mode;
  const spot = l => offset(c, yaw, l * lane, 0, 0), marks = [];
  p.stop(); p.turn(null); p.yaw = yaw; p.mode = 'fixed';
  const r = await staged(g, o.cam || (() => cam(g, safeCam(g, p.chest, offset(c, yaw, 0, p.h * 1.3, -p.h * 2.6)), offset(c, yaw, 0, p.h * 0.7, 1.5), 52, { blend: 0.4 })), () => evade(g, {
    ...o, world: true,
    onMove: (g, l, s) => { p.play(o.move || 'dodge', { dur: 0.4 }); o.onMove?.(g, l, s); },
    onUpdate: (s, g, dt) => { p.pos = spot(s.x); for (const st of s.strikes) if (st.mark) { st.mark.state = clamp(st.t); st.mark.visible = st.t < 1; } o.onUpdate?.(s, g, dt); },
    onWarn: (g, st, s) => { st.pos = spot(st.lane); st.mark = prop(g, 'warn' + g.seq++, 'k_warn', st.pos, [lane * 0.9, 0.1, lane], { data: { color: o.color || '#ff5a28' } }); marks.push(st.mark); o.onWarn?.(g, st, s); },
    onHit: (g, st, s) => { p.play('hit', { dur: 0.4 }); o.strike?.(g, st.pos, st); o.onHit?.(g, st, s); },
    onDodge: (g, st, s) => { o.strike?.(g, st.pos, st); o.onDodge?.(g, st, s); },
  }));
  for (const m of marks) g.removeProp(m);
  p.mode = mode; return r;
}

// The windmill camp.
export const MILL = { fire: [2, 12, 2], spit: [2, 13.1, 2], seat: 0.62, castle: [60, 60, -420], inside: [-6.2, 12, -2.4] };
export const spit = g => prop(g, 'spit', 'dl_spit', MILL.spit, [2.8, 0.3, 0.3]);
export const onLog = (a, seat) => sit(a, seat, MILL.seat, 'sit');
export const vista = (g, dur = 3) => g.cam.shot({ from: [10, 17, 4], at: [20, 18, -100], to: { from: [11, 18, -2], at: [50, 40, -350] }, fov: 45, dur, blur: 0.05 });
// Someone goes in through the mill door.
export async function goInside(g, a) {
  await go(g, a, 'door', { max: 5, speed: 2.6 });
  await swing(g, 'door', 1, 0.5);
  await go(g, a, MILL.inside, { max: 1.5, direct: true });
  a.show(false); await swing(g, 'door', 0, 0.4);
}
export async function comeOut(g, a, to = 'door') {
  a.place(MILL.inside); a.show(true);
  await swing(g, 'door', 1, 0.5);
  await go(g, a, to, { max: 3, direct: true });
  swing(g, 'door', 0, 0.5);
}
// A sunflower in someone's hand. Dropping it leaves one on the ground.
export function heldFlower(g, a) {
  a.hold('sunflower');
  return {
    drop() { a.hold(null); const p = a.at(0.4, a.h * 0.5, 0.6), f = prop(g, 'held' + g.seq++, 'dl_sunflower', p, [0.3, 0.7, 0.3]); return f.to({ pos: [p[0], a.pos[1] + 0.05, p[2]], rot: [1.5, a.yaw, 0] }, 0.5, 'in'); },
    gone() { a.hold(null); },
  };
}

// The wedding party at the altar. `groom` picks Farquaad's costume.
export function wedding(g, o = {}) {
  const hero = (who, where, x) => (o.hero === who.split(':')[0] ? g.hero(who, where, x) : g.add(who, where, x));
  const f = hero(o.bride || 'fiona:bride', o.f || 'bride'), q = g.add(o.groom || 'farquaad:groom', o.q || 'groom'), b = g.add('bishop', 'bishop', { held: { handR: 'book' } });
  const cr = g.add('crier', 'crier'), th = g.add('thelonius', 'brute');
  const card = cueCard(g, cr, ['REVERENT\nSILENCE', 'APPLAUSE', 'LAUGH', 'AWW']);
  // A few guests in the front pews who react up close.
  const guests = o.guests === false ? [] : crowd(g, ['villager:townsman', 'villagerf:townswoman', 'villagerf:fan', 'villager:townsman'], o.guests || [[-3.4, 0, -9.2, Math.PI], [3.4, 0, -9.2, Math.PI], [-4.6, 0, -9.4, Math.PI], [4.6, 0, -9.4, Math.PI]], { prefix: 'guest', solid: false });
  if (o.bouquet) f.hold('bouquet', 'handL');
  return { f, q, b, cr, th, card, guests };
}
// Raise a card and have the congregation obey.
export function cue(g, W, i) {
  const [m, snd, clip] = [['sit', null, null], ['cheer', 'applause', 'clap'], ['cheer', 'laugh_crowd', 'laugh'], ['idle', 'aww', 'swoon']][i];
  W.card.say(i, snd); mood(g, m, 'guests');
  for (const a of W.guests) { a.pose(clip === 'clap' || clip === 'swoon' ? clip : null); if (clip === 'laugh') a.play('laugh'); }
  g.after(3, () => { W.card.hide(); for (const a of W.guests) a.pose(null); if (i) mood(g, 'sit', 'guests'); });
}
export const cardShot = (g, W) => g.cam.shot({ from: W.cr.at(0.6, 2.0, 3.6), at: W.cr.at(0, 1.9, 0), fov: 42 });
