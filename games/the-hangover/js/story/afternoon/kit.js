// Staging helpers shared by the afternoon and homecoming acts. Pure simulation.
import { K } from './tuning.js';
import { frame, mount, rider, roam, lock, relight, axis, eyeOf, lying, cover, onScreen, dolly, setup, hold as shoot } from './lens.js';
import { clamp, mix, mixV, flat, headingTo, offset, wrapAngle, toward, follow, hash, sub } from '../../core/math.js';

export { K, clamp, mix, follow };
const PI = Math.PI;
export const N = PI, S = 0, E = PI / 2, W = -PI / 2;

// ---------------------------------------------------------------- wardrobe through the story
// rough: afternoon. hurt: after the tiger. robbed: after the satchel is taken. heist: casino to the roof.
// found: with Doug. tux: the wedding. lost: the night nobody remembers.
const ERA = {
  rough: { look: {}, marks: { alan: ['satchel'], stu: ['tooth'] }, base: 'rough' },
  hurt: { look: { phil: 'scratched' }, marks: { alan: ['satchel'], stu: ['tooth'] }, base: 'rough' },
  robbed: { look: { phil: 'scratched' }, marks: { stu: ['tooth'] }, base: 'rough' },
  heist: { look: { phil: 'scratched' }, marks: { stu: ['tooth'] }, base: 'gambler' },
  dawn: { look: { phil: 'scratched' }, marks: { stu: ['tooth'], phil: ['shades', 'dirt'] }, base: 'gambler' },
  found: { look: { phil: 'scratched', doug: 'sunburnt' }, marks: { stu: ['tooth'] }, base: 'gambler' },
  tux: { look: {}, marks: { stu: ['tooth'] }, base: 'tux' },
  lost: { look: {}, marks: { alan: ['satchel'] }, base: 'night' },
};
const lookOf = (who, era) => `${who}:${ERA[era].look[who] || ERA[era].base}`;
export const castOf = (era, ...who) => (who.length ? who : ['phil', 'stu', 'alan']).map(w => lookOf(w, era));
const dress = (a, era, extra = []) => { for (const m of [...(ERA[era].marks[a.who] || []), ...extra]) a.mark(m, 1); return a; };

export function pal(g, who, at, era = 'rough', o = {}) { return dress(g.add(who, lookOf(who, era), at, o), era, o.marks); }
// The lead and friends. Returns { me, all, phil, stu, alan, doug }.
export function crew(g, names, at, era = 'rough', o = {}) {
  const me = g.pack(names.map(n => lookOf(n, era)), at, o), out = { me, all: [] };
  for (const n of names) { out[n] = dress(g.find(n), era, o.marks); out.all.push(out[n]); }
  if (o.still) hold(out.all.slice(1));
  if (K.on.idle) idle(g, out.all);
  return out;
}
export function npc(g, id, who, at, o = {}) { return g.add(id, who, at, { seed: (hash(id + g.chapter.id) % 9000) + 7, ...o }); }
export function baby(g, host) { const b = g.actors.get('baby') || g.add('baby', host.pos); b.carriedBy(host); return b; }

const FIDGET = { phil: ['check_watch', 'look_around', 'rub_head'], stu: ['adjust_glasses', 'sigh', 'look_around'], alan: ['sniff', 'look_around', 'think'], doug: ['rub_head', 'sigh'] };
function idle(g, list) {
  const t = list.map(() => g.rand.range(K.idleMinSec, K.idleMaxSec));
  return g.every(dt => list.forEach((a, i) => {
    if ((t[i] -= dt) > 0) return; t[i] = g.rand.range(K.idleMinSec, K.idleMaxSec);
    if (a.gone || a === g.me || a.act || a.line || a.speed > 0.1 || a.fixed || g.cine || g.ui.game || !/^idle/.test(a.pose)) return;
    a.play(g.rand.pick(FIDGET[a.who] || ['look_around']), { upper: true });
  }));
}

// ---------------------------------------------------------------- blocking
const body = (g, a) => g.find(a);
// A layout mark, even when a body shares its name (g.where prefers bodies).
export const mark = (g, t) => (typeof t === 'string' && g.placeDef.marks?.[t]) || (Array.isArray(t) && t.length && typeof t[0] !== 'number' ? t.map(p => mark(g, p)) : t);
export const P = (g, t, dx = 0, dz = 0, h) => { const w = g.where(mark(g, t)); return [w.pos[0] + dx, w.pos[1], w.pos[2] + dz, h ?? w.heading ?? 0]; };
export function hold(...list) { for (const a of list.flat()) { a.stay = true; a.stop(); } }
export function release(g, ...list) { for (const a of list.flat()) a.stay = false; g.regroup(); }
export function put(g, map, to) {
  for (const [id, t] of Object.entries(map)) { const a = body(g, id); if (!a) continue; if (a.fixed && !a.ride) a.stand(); a.stop(); a.rest(); a.place(mark(g, t)); if (to !== undefined) a.turn(to, true); }
}
export function go(g, map, o = {}) {
  return g.all(Object.entries(map).map(([id, to]) => {
    const a = body(g, id); if (!a) return null;
    const t = mark(g, to);
    if (g.quick || o.snap) { a.stop(); a.place(Array.isArray(t) && Array.isArray(t[0]) ? t[t.length - 1] : t); return null; }
    return a.go(t, { speed: o.speed || K.walkMps, limit: o.limit || 6, direct: o.direct });
  }));
}
export function look(list, t, snap) { for (const a of list) if (a && a !== t) a.turn(t, snap); }
export function sit(a, t, pose = 'sit', seat = 0.45) { a.stop(); return a.sit(mark(a.g, t), { pose, seat }); }
export function stand(g, a, t) { const p = mark(g, t) ?? g.world.free(a.at(0, 0, 0.8)); a.stand(Array.isArray(p) && p.length === 3 ? [...p, a.heading] : p); return a; }
export function lead(g, a, cam) { a = body(g, a); a.stay = false; if (!g.party.includes(a)) g.party.push(a); if (g.me !== a) g.become(a, cam || { blend: 0.4 }); else if (cam) g.cam.chase(cam); g.hold(false); return a; }
// Hand the camera back to the director after a kept shot.
export const free = g => g.cam.chase({ blend: 0.5 });
// Bring two people face to face for a hug, kiss, handshake or high five.
export async function pair(g, a, b, clip = 'hug', o = {}) {
  const gap = o.gap ?? { hug: 0.6, kiss: 0.55, handshake: 0.95, high_five: 0.95 }[clip] ?? 0.9;
  const h = headingTo(b.pos, a.pos), p = g.world.free(offset(b.pos, h, 0, 0, gap), 0.2);
  if (flat(p, a.pos) > 0.15) { if (o.snap || g.quick || flat(p, a.pos) > 4) a.place(p); else await a.walk(p, { limit: 1.5, near: 0.08 }); }
  a.turn(b, true); b.turn(a, true);
  if (o.cam !== false && g.cine) frame(g, a, 'two', { with: b, force: true, side: o.side, yaw: o.yaw, low: 1.0 });
  const one = a.play(clip, { with: b, ...(o.sec ? { sec: o.sec } : {}) }); if (!o.solo) b.play(o.other || clip, { with: a, ...(o.sec ? { sec: o.sec } : {}) });
  await (o.wait !== undefined ? wait(g, o.wait) : one);
}
export function solo(g, a, cam) { a = body(g, a); for (const p of [...g.party]) if (p !== a) g.leave(p); a.stay = false; g.become(a, cam || { snap: true }); return a; }

// ---------------------------------------------------------------- camera
export function cam(g, from, at, o = {}) {
  const L = Array.isArray(at) ? at : g.cam.point(at), push = K.on.pushIn ? o.push ?? 0.07 : 0;
  const subject = o.subject ?? (!Array.isArray(at) && g.find(at, true)?.eye ? at : o.track);
  const focus = o.focus ?? (subject && g.find(subject, true)?.pose ? Math.hypot(...sub(eyeOf(g.find(subject)), from)) : undefined);
  return g.cam.shot({ subject, light: o.light ?? g.director?.light, focus, from, at: L, fov: o.fov ?? 42, sec: o.sec ?? 6, blur: o.blur ?? ((o.fov ?? 42) < 30 ? 0.5 : 0.2), ease: o.ease || 'linear', blend: o.blend, track: o.track, trackUp: o.trackUp, to: o.to ? { from: o.to, at: o.at2 || L, fov: o.fov2 } : push ? { from: mixV(from, L, push) } : undefined });
}
export const wait = (g, s) => g.wait(g.quick ? Math.min(s, 0.03) : s);
export async function establish(g, from, at, to, o = {}) {
  await g.cam.shot({ subject: o.subject, light: o.light, focus: o.focus, from, at, fov: o.fov ?? 48, sec: g.quick ? 0.03 : o.sec ?? K.establishSec, blur: o.blur ?? 0.05, ease: 'inOut', to: { from: to || mixV(from, at, 0.15), at: o.at2 || at, fov: o.fov2 ?? o.fov ?? 48 } });
}
// ---------------------------------------------------------------- coverage (see lens.js)
export { setup, shoot, frame, mount, rider, roam, dolly, lock, relight, axis };
// Direction for single lines spoken outside cutscenes: { id: kind | { kind, ...opts } }.
export const direct = (g, by) => { if (g.director) g.director.by = by; };
// Speak with coverage while staying in play: for finds made while searching.
export async function over(g, parts, o = {}) {
  const D = g.director, l = L(g, parts);
  const on = !!D && !g.cine && !D.lock && o.cam !== false && !g.me?.ride && (D.mode || g.cam.mode === 'chase');
  if (!on) return g.talk(l, { ...o, cam: false });
  D.over = true;
  // Gather the friends who have a say, and keep everyone still while they talk.
  const cast = [...new Set(l.filter(x => typeof x === 'string').map(x => g.speaker(g.lineOf(x))).filter(Boolean))];
  const held = g.party.filter(a => a !== g.me && !a.stay && !a.fixed && !a.guest);
  for (const a of held) { a.stay = true; a.stop(); }
  const hub = cast.includes(g.me) || !cast[0] ? g.me : cast[0];
  if (hub && !hub.fixed && !g.quick && o.gather !== false) gather(g, hub, [...cast.filter(a => a !== hub), ...held.filter(a => !cast.includes(a))], held);
  await g.talk(l, { ...o, cam: false });
  D.over = false; D.idle = 0;
  for (const a of held) a.stay = false;
  g.regroup();
}
// Stand friends in a loose ring around someone, clear of each other and of walls.
export function gather(g, hub, list, movable = list, gap = 1.5) {
  const placed = [hub], free = p => !g.world.blocked(p[0], p[1], p[2], 0.35) && g.world.clearWalk(hub.pos, p, 0.15) && placed.every(a => flat(a.pos, p) > 1.1);
  for (const a of list) {
    if (a.fixed || a.ride || lying(a) || a.creature) { placed.push(a); continue; }
    const d = flat(a.pos, hub.pos);
    if (d > 1.1 && d < 3 && placed.every(b => flat(b.pos, a.pos) > 1.0)) { placed.push(a); continue; }
    if (!movable.includes(a)) { placed.push(a); continue; }
    const h0 = d > 0.2 ? headingTo(hub.pos, a.pos) : hub.heading + 1;
    for (const r of [gap, gap * 1.3, gap * 0.85]) {
      const p = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 2.6, -2.6, PI].map(t => offset(hub.pos, h0 + t, 0, 0, r)).find(free);
      if (p) { a.stop(); a.place(p, headingTo(p, hub.pos)); break; }
    }
    placed.push(a);
  }
  const other = placed[1];
  if (other && movable.includes(other) && !hub.fixed) hub.turn(other, true);
  for (const a of placed.slice(1)) if (movable.includes(a)) a.turn(hub, true);
}
export async function beat(g, a, face, o = {}) {
  a = body(g, a); if (!a) return;
  if (face) a.emote(face, 0.9);
  if (o.clip) a.play(o.clip, { upper: o.upper });
  if (g.cine && o.cam !== false) frame(g, a, o.cam || 'close', { sec: 2, side: o.side, with: o.with, angle: o.angle, light: o.light, zoom: o.zoom });
  await wait(g, o.sec ?? K.beatSec);
  if (!o.keep) a.emote('neutral');
}

// ---------------------------------------------------------------- dialogue
const L = (g, ...parts) => parts.flat(3).filter(p => p !== null && p !== undefined && p !== false && p !== '').flatMap(p => (typeof p === 'string' && !g.lines[p] ? g.group(p) : [p]));
// Speak with coverage. Wraps a cutscene when not already in one.
export function talk(g, parts, o = {}) {
  const l = L(g, parts), run = () => (o.cam === false ? g.talk(l, o) : cover(g, l, o));
  return g.cine ? run() : g.cut(run, o);
}
export const bg = (g, parts, o) => g.chatter(L(g, parts).filter(x => typeof x === 'string'), o);
export const bark = (g, id) => { if (!g.line) g.say(id, { wait: false }); };
export const quiet = (g, limit = 10) => g.until(() => !g.line, g.quick ? 0.5 : limit);

// opts: [[line, then?, { need, good, text, value }]]
export async function ask(g, title, opts, o = {}) {
  const list = opts.map((c, i) => { const [line, then, x = {}] = Array.isArray(c) ? c : [c]; return { line, then, value: i, ...x }; });
  const best = Math.max(0, list.findIndex(c => c.good));
  const first = list.find(c => c.line), who = first && g.cine && !g.skipping && o.cam !== false && g.speaker(g.lineOf(first.line));
  if (who) {
    const to = g.lineOf(first.line).to, D = g.director, b = o.with || (to && g.actors.get(to)) || (D && (D.last !== who ? D.last : D.other));
    if (who.ride) { if (who.ride.host.vehicle) rider(g, who, 'pair'); }
    else frame(g, who, o.kind || (b && b !== who && flat(b.pos, who.pos) < 3.5 ? 'two' : 'medium'), { with: b && b !== who ? b : null, lift: K.menuLift, side: o.side });
  }
  const i = await g.choose(list.map((c, i) => ({ line: c.line || undefined, text: c.text, need: c.need, tag: c.tag, value: i })), { cover: o.cover ?? o.cam !== false, title, limit: o.limit ? o.limit * (g.easy ? K.easyScale : 1) : 0, auto: best, timeout: best });
  const c = list[i];
  if (o.key) g.memo[o.key] = c.value;
  if (c.good) { g.points(K.choicePts, 'choice'); g.sound('good'); }
  if (typeof c.then === 'function') await c.then(g); else if (c.then) await (g.cine ? talk(g, c.then, o.talk || {}) : g.talk(L(g, c.then), o.talk || {}));
  return c.value;
}

// ---------------------------------------------------------------- flow
export function open(g, music, title, sub) {
  g.fx.fade = 1; g.fx.fadeColor = [0, 0, 0]; g.fadeIn(0.7);
  if (music) g.music(music, { energy: 0.4 });
  if (title) g.title(title, sub || '');
}
export async function dip(g, fn, sec = K.fadeSec) { await g.fadeOut(sec); await fn(); await g.fadeIn(sec); }
export async function travel(g, place, o = {}) { await g.fadeOut(o.sec ?? 0.35); await g.go(place, { ...o, fade: false }); }
export async function card(g, c, sec = K.cardSec) { g.card(c); await wait(g, sec); g.card(null); }
export const press = (g, label, o = {}) => g.react({ label, ...o });
export function hit(g, pos, o = {}) {
  g.sound(o.sound || 'thud', { pos }); g.shake(o.shake ?? K.shakeLight); g.hitStop(o.stop ?? K.hitStopSec);
  g.effect(o.fx || 'hit', { pos, scale: o.scale || 1, ...(o.dir ? { dir: o.dir } : {}) });
}
export const slowmo = (g, k = 0.35, s = 0.6) => { if (K.on.slowmo && !g.quick) g.slow(k, s); };
// One blow landing on someone.
const REACH = { swing: 1.25, swing_wild: 1.3, punch: 0.95, haymaker: 1.0, shove: 0.9, slap: 0.8, kick: 1.1 };
// Whether a body can lie along heading h from p.
const roomToFall = (g, p, h) => [-0.85, -0.45, 0.5, 0.95].every(f => { const q = offset(p, h, 0, 0, f); return !g.world.blocked(q[0], q[1], q[2], 0.22); });
export async function strike(g, a, b, o = {}) {
  const clip = o.clip || 'punch', react = o.react || 'knockdown', falls = /knock|fall|collapse/.test(react);
  const want = REACH[clip] || 1, gap = flat(a.pos, b.pos);
  if (o.close !== false && !a.fixed && (gap > want + 0.35 || gap < want - 0.3)) {
    const p = g.world.free(offset(b.pos, headingTo(b.pos, a.pos), 0, 0, want));
    if (gap > 3 || g.quick || g.skipping) a.place(p); else await a.go(p, { speed: 4, limit: 0.6, near: 0.1 });
  }
  a.turn(b, true);
  if (falls && !b.fixed) {
    const h0 = headingTo(b.pos, a.pos), h = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6].map(t => h0 + t).find(h => roomToFall(g, b.pos, h));
    b.turn(h ?? h0, true);
  }
  if (o.cam !== false && g.cine && !g.skipping && !g.director?.lock) frame(g, b, 'two', { with: a, force: true, low: 1.6, zoom: 1.25, side: o.side, yaw: o.yaw, push: 0.02, blur: 0.15 });
  a.play(clip, { with: b });
  await wait(g, o.at ?? g.clip(clip, a).hit ?? 0.3);
  const d = sub(b.pos, a.pos);
  hit(g, mixV(a.chest, b.chest, 0.8), { sound: o.sound || 'punch', shake: o.shake ?? K.shakeHeavy, dir: d });
  if (o.slow) slowmo(g);
  const p = b.play(react, { with: a });
  if (falls) g.after(0.6, () => { g.sound('body_fall', { at: b }); if (/dirt|grass/.test(g.placeDef.ground || '')) g.effect('dust', { pos: b.at(0, 0, -0.3), scale: 0.8 }); });
  if (o.wait !== false) await p;
}
export function down(a, t) { if (t) a.place(t); a.stop(); a.rest(); a.setPose('down'); return a; }
export async function getUp(g, a) { a.setPose('idle'); await a.play('get_up', { sec: g.quick ? 0.05 : 1.4 }); }

// ---------------------------------------------------------------- props
// A hand item put down somewhere. It rests as that kind of thing would unless `lie` says otherwise.
export const item = (g, id, what, pos, o = {}) => g.thing(id, { model: 'aft-item', at: pos, size: [0.2, 0.15, 0.2], solid: false, data: { item: what, scale: o.scale || 1, lie: o.lie, tilt: o.tilt || 0 } });
// Hold something up for the others to see.
export function show(a, what, hand = 'R') { a.hold(what, hand); a.play('show', { upper: true }); return a; }
export const prop = (g, id, kind, pos, size = [0.5, 0.5, 0.5]) => g.thing(id, { model: 'aft-prop', at: pos, size, solid: false, data: { kind } });
export async function give(g, a, b, what) {
  if (!a.fixed && !b.fixed && !lying(a) && !lying(b)) {
    if (flat(a.pos, b.pos) > 1.3) { const p = g.world.free(offset(b.pos, headingTo(b.pos, a.pos), 0, 0, 1.05)); if (g.quick) a.place(p); else await a.walk(p, { limit: 1.5, speed: 2 }); }
    a.turn(b); b.turn(a);
  }
  a.hold(what); a.play('give', { with: b }); b.play('take', { with: a }); await wait(g, 0.6); a.hold(null); b.hold(what); g.sound('grab', { vol: 0.4 }); await wait(g, 0.4);
}
export function door(g, id, open = 1, sec = 0.7) {
  const t = g.things.get(id); g.sound(open ? 'door_open' : sec < 0.35 ? 'door_slam' : 'door_close', t ? { at: t } : {});
  return t ? t.tween({ open }, sec, open ? 'out' : 'inOut') : g.now(true);
}

// ---------------------------------------------------------------- life on screen (see view/life.js)
let LIFE = null;
function life(g, what, o) {
  if (!g.keep) return;
  const gen = g.gen, place = g.placeDef;
  g.view(V => {
    const run = M => (gen === g.gen && place === g.placeDef ? M.withStage(V, g, S => M[what](V, S, what === 'extras' ? g : o, o)) : undefined);
    if (LIFE) return run(LIFE);
    let h = null, dead = false;
    V.model('aft-life').then(M => { LIFE = M; if (M && !dead) h = run(M); }).catch(e => console.warn(e));
    return { update: dt => h?.update(dt), end: () => { dead = true; h?.end(); } };
  });
}
// Loose things with weight. { what, n, pos | at: [[x,y,z,h]], vel, jit, spread, rest, knock, breakAt, life, name }
export const loose = (g, o) => { if (K.on.physics && !(g.skipping && !o.rest && !o.name)) life(g, 'loose', o); };
// Knock about, or shatter, a named set of loose things.
export const shove = (g, name, o = {}) => { if (K.on.physics) life(g, 'shove', { name, ...o }); };
export const smash = (g, thing, o = {}) => { if (K.on.physics && !g.skipping) life(g, 'smash', { thing, ...o }); else thing.hide(); };
export const scuff = (g, kind, pos, o = {}) => life(g, 'mark', { kind, pos, ...o });
// Cheap background extras for this scene. spots: [[x, z, heading, clip]]
export function extras(g, o) {
  life(g, 'extras', o);
  return { react: (clip, face) => life(g, 'react', { name: o.name, clip, face }) };
}
// Hold a phone to the ear, seated or in cuffs. Pass false to put it away.
export function call(a, on = true) {
  const g = a.g;
  if (!on) { a.hold(null); a.reach = {}; if (a.pose === 'phone') a.setPose('idle'); return a; }
  a.hold('phone');
  if (a.marks.cuffs) { const y = eyeOf(a)[1] - a.pos[1]; a.reach = { R: a.at(0.06, y - 0.2, 0.24), L: a.at(-0.01, y - 0.23, 0.25) }; }
  else if (a.fixed) { if (!a.calling) { a.calling = true; life(g, 'onCall', { who: a }); } }
  else a.setPose('phone');
  return a;
}
export function lamp(g, o) { const name = o.name || 'lamp' + (g.loopN++); life(g, 'lamp', { ...o, name }); return { stop: () => life(g, 'unlamp', { name }) }; }

// ---------------------------------------------------------------- vehicles
export function car(g, id, model, at, state, o = {}) { return g.car(id, model, mark(g, at), { ...(state ? { state } : {}), ...o }); }
// A car that only dresses the background.
export const parked = (g, id, model, at, o = {}) => car(g, id, model, at, o.state, { ...o, data: { traffic: true, ...(o.data || {}) } });
export function board(g, c, list) { list.forEach((a, i) => { if (!a) return; a = body(g, a); a.stop(); a.stay = false; if (a.ride?.socket) a.carriedBy(null); c.seat(a, i); }); return c; }
export function alight(g, c) { for (const a of g.actors.values()) if (a.ride?.host === c) c.unseat(a); }
// Seat a crew in a car on a road. Order is driver first.
export function aboard(g, names, era, o = {}) {
  const lane = g.placeDef.road?.lanes[o.lane ?? 0] ?? 0;
  const c = car(g, 'car', o.model || 'classic', o.at || [lane, 0, o.z ?? -20, N], o.state || 'clean', { lights: /night|dawn|dusk/.test(g.lookId) });
  const f = crew(g, names, c.pos, era, { swap: false, marks: o.marks });
  board(g, c, o.seats ? o.seats.map(n => n && f[n]) : f.all);
  return { ...f, car: c };
}
// Keep rolling north.
export function cruise(g, c, mps = 22) {
  c.solid = false; c.sync();
  const len = g.placeDef.road?.length || 1600, st = { mps, x: c.pos[0] };
  st.stop = g.every(dt => {
    c.speed = st.mps; c.pos[2] -= st.mps * dt; c.pos[0] = follow(c.pos[0], st.x, 2, dt); c.heading = follow(c.heading, N, 3, dt);
    if (c.pos[2] < -len + 150 && !st.towed) { c.pos[2] += len - 500; c.jumps++; g.cam.cuts++; for (const a of g.actors.values()) if (a.ride) a.jumps++; st.onWrap?.(len - 500); }
  });
  return st;
}
// Scripted drive that always ends on its last point.
export function roll(g, c, points, o = {}) {
  const list = typeof points[0] === 'number' ? [points] : points;
  const pts = [[...c.pos], ...list.map(p => [...g.where(mark(g, p)).pos])], seg = []; let total = 0;
  for (let i = 1; i < pts.length; i++) { const l = flat(pts[i - 1], pts[i]); seg.push(l); total += l; }
  const sec = g.quick ? 0.05 : o.sec || Math.max(0.1, total / (o.speed || 10)), solid = c.solid;
  c.solid = false; c.sync();
  const a = o.rolling ? 0 : 0.25, b = o.through ? 0 : 0.3, v = 1 / (1 - a / 2 - b / 2);
  const curve = u => (u < a ? v * u * u / (2 * a) : u > 1 - b ? 1 - v * (1 - u) ** 2 / (2 * b) : v * (u - a / 2));
  let prev = 0;
  return g.tween(sec, (_, raw) => {
    const d = curve(raw) * total; let s = d, i = 0;
    while (i < seg.length - 1 && s > seg[i]) s -= seg[i++];
    const A = pts[i], B = pts[i + 1], k = seg[i] ? clamp(s / seg[i]) : 1;
    c.pos = [mix(A[0], B[0], k), mix(A[1], B[1], k), mix(A[2], B[2], k)];
    if (seg[i] > 0.01) { const h = headingTo(A, B) + (o.reverse ? PI : 0), dh = wrapAngle(h - c.heading); c.heading = raw === 0 || g.skipping || g.quick ? h : c.heading + dh * Math.min(1, (g.dt || 0.016) * 6); c.steer = clamp(dh * 2, -1, 1); }
    c.speed = (o.reverse ? -1 : 1) * (d - prev) / Math.max(1e-3, g.dt || 0.016); prev = d; c.brake = !o.through && raw > 0.75;
  }, 'linear').then(() => { c.pos = [...pts[pts.length - 1]]; if (!o.through) c.speed = 0; c.steer = 0; c.brake = false; if (o.face !== undefined) c.heading = o.face; c.solid = solid; c.sync(); return true; });
}
// Talk in a moving car, cutting between the cabin and the road.
export async function carTalk(g, c, parts, o = {}) {
  let n = o.n || 0, prev = null;
  for (const id of L(g, parts)) {
    if (typeof id !== 'string') { await g.talk([id], { cam: false }); continue; }
    const l = g.lineOf(id), a = g.speaker(l), to = (l.to && g.actors.get(l.to)) || (prev !== a ? prev : null);
    if (a && to && to !== a) { if (a.pose !== 'sit_drive') a.watch(to); if (to.pose !== 'sit_drive') to.watch(a); }
    if (!g.skipping) {
      if (o.by?.[id]) mount(g, c, 'dash', o.by[id]);
      else if (!a?.ride || a.ride.socket) mount(g, c, 'hood');
      else if (a.ride.host !== c) rider(g, a);
      else if (n % 6 === 5) mount(g, c, o.out || 'door');
      else rider(g, a, n % 4 === 0 ? 'pair' : n % 7 === 3 && !/trashed|ruined|wrecked/.test(c.state) ? 'out' : 'one');
    }
    n++; await g.say(id, { gap: 0.2 });
    if (a) prev = a;
  }
  for (const a of g.actors.values()) if (a.ride?.host === c) a.watch(null);
}
// Inside a drive event: stop the car, talk in the cabin, then hand back the wheel.
export async function pullUp(g, s, c, parts, o = {}) {
  const was = g.cam.mode === 'manual' ? g.cam.custom : null;
  s.hold = true;
  await g.until(() => Math.abs(c.speed) < 3, g.quick ? 0.1 : 2.5);
  if (was) await carTalk(g, c, parts, o); else await g.talk(L(g, parts), { cam: false });
  if (was && g.cam.shotNow?.mount) g.cam.manual(was);
  s.hold = false;
}
// A puff from the tailpipe, or smoke off the tyres.
export function rev(g, c, sound = 'engine_rev') {
  g.sound(sound, { at: c }); const d = sub(c.at(0, 0, -1), c.pos);
  g.effect('exhaust', { pos: c.at(-0.5, 0.3, -c.size[2] / 2), dir: [d[0], 0.2, d[2]] });
}
export function skid(g, c, o = {}) {
  g.sound('skid', { at: c });
  for (const s of [-0.7, 0.7]) g.effect(o.dust ? 'dust' : 'skid', { pos: c.at(s, 0, -1.4), scale: o.scale || 1.2 });
}
// Dust kicked up behind a car for as long as it moves.
export function trail(g, c, o = {}) {
  let t = 0, s = 1;
  return g.every(dt => { if ((t -= dt) > 0 || Math.abs(c.speed) < 4 || c.gone) return; t = o.every || K.dustEverySec; s = -s; g.effect('dust', { pos: c.at(s * 0.7, 0.1, -1.8), scale: o.scale || 1.3 }); });
}

// ---------------------------------------------------------------- small games of our own
const ease = g => (g.easy ? K.easyScale : 1) * (1 + (g.assist || 0) * 0.4);
function finish(g, grade) { g.goal(''); g.hint(''); g.sound('good'); g.points(80 + 160 * clamp(grade), 'game'); return { won: true, grade: clamp(grade) }; }

// Keep a draining meter up for a while. Never fails.
export async function nerve(g, o = {}) {
  const sec = g.quick ? 0.3 : o.sec ?? 5, holding = g.holdToMash || g.easy;
  if (o.text) g.goal(o.text);
  g.hint(o.hint || (holding ? 'Hold {use}' : 'Keep tapping {use}'), 4);
  const r = await g.minigame({
    kind: 'nerve', who: o.who, stick: false, labels: { use: o.label || 'Hold on' }, state: { v: 0.6, sum: 0, kick: 0 },
    step(s, dt, g, inp) {
      s.v -= (o.drain ?? K.nerveDrainPerSec) / ease(g) * dt; s.kick = toward(s.kick, 0, dt * 5);
      if (inp.take('use')) { s.v += K.nervePerPress; s.kick = 1; g.sound(o.sound || 'tick', { vol: 0.4, rate: 0.9 + s.v * 0.4 }); o.onPress?.(s); }
      if (holding && inp.held.use) s.v += K.nerveHoldPerSec * dt;
      s.v = clamp(s.v); s.sum += s.v * dt; o.step?.(s, dt);
      if (s.t >= sec) return s;
    },
    bot(s, inp) { const i = Math.floor(s.t * 8); if (s.v < 0.85 && i !== s.i) { s.i = i; inp.tap('use'); } },
    draw(c, w, h, s, ui) { ui.bar('bottom', o.label || 'Hold on', s.v, { color: s.v < 0.3 ? ui.ink.hot : ui.ink.gold, text: `${Math.ceil(Math.max(0, sec - s.t))}s`, w: 340 }); },
  });
  return finish(g, r.sum / Math.max(0.01, r.t) + 0.2);
}

// Scrub through a recording to find moments. marks: [{ at 0..1, label, run }]
export async function scrub(g, o) {
  let misses = 0, u = o.from ?? 0;
  for (const [n, m] of o.marks.entries()) {
    g.goal(m.text || o.text || 'Find the moment'); g.hint('{move} left and right to scrub, {use} to stop on the moment', 6);
    const r = await g.minigame({
      kind: 'scrub', labels: { use: 'Freeze', alt: 'Hint' }, buttons: ['use', 'alt'], state: { u, grace: 0, miss: 0, idle: 0, v: 0 },
      step(s, dt, g, inp) {
        const win = K.scrubWindow * ease(g) * (1 + Math.min(1, s.miss * 0.25));
        const d = inp.x;
        s.v = follow(s.v, d, 10, dt); s.u = clamp(s.u + s.v * K.scrubRate * dt); s.idle += dt;
        if (Math.abs(d) > 0.2 && (s.tk = (s.tk || 0) - dt) <= 0) { s.tk = 0.18; g.sound('tick', { vol: 0.25, rate: 0.7 + s.u * 0.6 }); }
        if (inp.take('alt')) { s.idle = 99; g.sound('knack'); }
        o.seek(s.u, s.v);
        const near = Math.abs(s.u - m.at) <= win; s.near = near; s.win = win;
        s.grace = near ? K.scrubGraceSec : s.grace - dt;
        if (inp.take('use')) {
          if (s.grace > 0) { g.sound('camera_shutter'); g.flash(0.25); return s; }
          s.miss++; g.sound('ui_no'); g.note(s.u < m.at ? 'Later in the tape' : 'Earlier in the tape', 1.4);
        }
      },
      bot(s, inp) { if (g.quick) s.u = m.at; const d = m.at - s.u; if (Math.abs(d) < 0.02) { if (s.t > 0.2 || g.quick) inp.tap('use'); } else inp.x = clamp(d * 8, -1, 1); },
      draw(c, w, h, s, ui) {
        const b = ui.dock('bottom', Math.min(520, w * 0.9), ui.px * 3.6); ui.panel(b);
        const secs = Math.floor((o.clock ?? 0) + s.u * (o.span ?? 300)), two = v => String(v).padStart(2, '0');
        ui.font(0.9, 700); c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = ui.ink.text;
        c.fillText(`${o.label || 'CAM 2'}  ${two(Math.floor(secs / 3600) % 24)}:${two(Math.floor(secs / 60) % 60)}:${two(secs % 60)}`, b.x + 12, b.y + ui.px, b.w * 0.6);
        c.textAlign = 'right'; c.fillStyle = s.near ? ui.ink.gold : ui.ink.dim; c.fillText(s.near ? '● Now!' : `${n}/${o.marks.length}`, b.x + b.w - 12, b.y + ui.px);
        const x = b.x + 12, bw = b.w - 24, y = b.y + ui.px * 2.3, win = s.win || K.scrubWindow;
        c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(x, y - 4, bw, 8);
        for (let i = 0; i <= 20; i++) c.fillRect(x + bw * i / 20, y - 8, 1, 16);
        if (s.idle > K.scrubHintSec || s.miss > 1 || g.easy || o.reveal) { c.fillStyle = 'rgba(111,211,199,.6)'; c.fillRect(x + bw * (m.at - win), y - 7, bw * win * 2, 14); }
        c.fillStyle = s.near ? ui.ink.gold : '#fff'; c.fillRect(x + bw * s.u - 2, y - 12, 4, 24);
        // viewfinder corners
        c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 3; const q = Math.min(w, h) * 0.06, e = q * 0.6;
        for (const [cx, cy, sx, sy] of [[e, e, 1, 1], [w - e, e, -1, 1], [e, h - e, 1, -1], [w - e, h - e, -1, -1]]) { c.beginPath(); c.moveTo(cx + sx * q, cy); c.lineTo(cx, cy); c.lineTo(cx, cy + sy * q); c.stroke(); }
      },
    });
    misses += r.miss; u = m.at; o.seek(u, 0); g.goal(''); g.hint(''); g.sound('found');
    if (m.run) await m.run(g);
  }
  return finish(g, 1 - misses * 0.12);
}

// Hold position beside something moving. step(s) gets s.x in -1..1.
export async function alongside(g, o = {}) {
  const sec = g.quick ? 0.3 : o.sec ?? 6, ph = g.rand() * 9;
  g.goal(o.text || 'Hold steady'); g.hint(o.hint || 'Steer with {move} to stay alongside', 5);
  const r = await g.minigame({
    kind: 'alongside', buttons: [], tap: false, state: { x: 0.5, fill: 0, out: 0 },
    step(s, dt, g, inp) {
      const z = Math.min(0.7, K.laneZone * ease(g));
      s.x = clamp(s.x + ((Math.sin(s.t * 1.1 + ph) + 0.6 * Math.sin(s.t * 2.3 + ph)) * K.laneDriftRate + inp.x * K.laneSteerRate) * dt, -1, 1);
      s.in = Math.abs(s.x) < z; s.z = z;
      if (s.in || g.quick) s.fill += dt / sec; else s.out += dt;
      o.step?.(s, dt);
      if (s.fill >= 1) return s;
    },
    bot(s, inp) { inp.x = clamp(-s.x * 5, -1, 1); },
    draw(c, w, h, s, ui) { const z = (s.z || K.laneZone) / 2; ui.bar('bottom', o.label || 'Alongside', s.x / 2 + 0.5, { lo: 0.5 - z, hi: 0.5 + z, text: `${Math.round(clamp(s.fill) * 100)}%`, w: 360 }); },
  });
  return finish(g, 1 - r.out / (sec * 1.5));
}

// Flip through photographs rendered in-engine. list: [{ title, art }]
const pics = {};
function pic(g, path) {
  if (!path || typeof Image === 'undefined') return null;
  let im = pics[path]; if (!im) { im = pics[path] = new Image(); im.src = g.artUrl ? g.artUrl(path) : path; }
  return im.complete && im.naturalWidth ? im : null;
}
export async function slides(g, list, o = {}) {
  for (const p of list) pic(g, p.art);
  for (let i = 0; i < list.length; i++) {
    const p = list[i], tilt = ((i * 7) % 5 - 2) * 0.018;
    g.sound('camera_shutter', { vol: 0.7 }); o.onShow?.(i, p);
    if (i === 0) g.hint('{use} for the next photo', 3);
    await g.minigame({
      kind: 'slides', stick: false, labels: { use: 'Next' }, state: { i },
      step(s, dt, g, inp) { if ((s.t > K.slideMinSec && inp.take('use')) || s.t > (o.auto ?? 5)) return true; },
      bot(s, inp) { if (s.t > (g.quick ? 0 : K.slideAutoSec)) inp.tap('use'); },
      draw(c, w, h, s, ui) {
        c.fillStyle = 'rgba(8,6,5,.88)'; c.fillRect(0, 0, w, h);
        const pop = 1 + 0.05 * (g.opts.motion ?? 1) * Math.max(0, 1 - s.t * 5), pw = Math.min(w * 0.86, h * 0.62 * 1.5) * pop, ph = pw / 1.5, e = pw * 0.025;
        c.save(); c.translate(w / 2, h / 2); c.rotate(tilt);
        c.fillStyle = '#f4efe6'; c.fillRect(-pw / 2 - e, -ph / 2 - e, pw + e * 2, ph + e * 2);
        const im = pic(g, p.art);
        if (im) c.drawImage(im, -pw / 2, -ph / 2, pw, ph); else { c.fillStyle = '#3a2c22'; c.fillRect(-pw / 2, -ph / 2, pw, ph); }
        c.restore();
        ui.text('bottom', p.title, { color: ui.ink.gold });
      },
    });
  }
  g.hint('');
}

// Sweep a view across a few things in the world and pick them out. spots: [{ at, label, run, wrong }]
// from: where the camera stands. Never fails.
export async function spot(g, o) {
  const pts = o.spots.map(s => { const w = g.where(s.at); return w.body?.pose ? eyeOf(w.body) : [w.pos[0], w.pos[1] + (s.up || 0), w.pos[2]]; });
  const need = o.spots.map((s, i) => i).filter(i => !o.spots[i].wrong).slice(0, o.count || 99), got = new Set();
  const from = o.from, hs = pts.map(p => headingTo(from, p)), h0 = hs[0], rel = hs.map(h => wrapAngle(h - h0));
  const mid = h0 + (Math.min(...rel) + Math.max(...rel)) / 2, span = Math.max(0.15, (Math.max(...rel) - Math.min(...rel)) / 2 + 0.12);
  const pitch = pts.reduce((s, p) => s + (p[1] - from[1]) / Math.max(1, flat(p, from)), 0) / pts.length;
  const fov = o.fov ?? 40, half = Math.atan(Math.tan(fov * PI / 360) * (g.aspect || 1.78));
  const pan = Math.max(0.05, span - half * 0.6);
  g.goal(o.text || 'Take a look around'); g.hint(o.hint || '{move} to look around, {use} to pick something out', 6);
  let misses = 0;
  const st = { yaw: mid + pan * 0.8, x: -pan * 0.8 };
  g.cam.manual(c => { c.pos = [...from]; c.look = [from[0] + Math.sin(st.yaw) * 10, from[1] + pitch * 10, from[2] + Math.cos(st.yaw) * 10]; c.fov = fov; });
  lock(g, true);
  const screen = p => onScreen(g, p);
  while (need.some(i => !got.has(i))) {
    const r = await g.minigame({
      kind: 'spot', pointer: true, labels: { use: o.label || 'Look', alt: 'Hint' }, buttons: ['use', 'alt'], state: { idle: 0, near: -1 },
      step(s, dt, g, inp) {
        s.idle += dt;
        // x runs across the whole sweep, in radians to the right of the middle.
        st.x = clamp(st.x + inp.x * K.spotRate * dt, -span, span);
        let press = inp.take('use');
        if (inp.point) {
          const i = pts.findIndex((p, i) => { const v = screen(p); return v && !got.has(i) && Math.hypot((v[0] - inp.point.x) * (g.aspect || 1.78), v[1] - inp.point.y) < 0.3; });
          if (i >= 0) { st.x = -wrapAngle(hs[i] - mid); press = true; } else st.x = clamp(st.x + inp.point.x * half, -span, span);
        }
        if (inp.take('alt') || inp.take('clue')) { s.idle = 99; g.sound('knack'); }
        st.yaw = follow(st.yaw, mid - clamp(st.x, -pan, pan), g.quick ? 99 : 6, dt);
        let best = -1, bd = K.spotReachRad * ease(g);
        hs.forEach((h, i) => { const d = Math.abs(-wrapAngle(h - mid) - st.x); if (!got.has(i) && d < bd) { bd = d; best = i; } });
        if (best !== s.near && best >= 0) g.sound('tick', { vol: 0.4 });
        s.near = best;
        if (press) { if (best >= 0) return { i: best }; s.idle += 2; g.sound('ui_no', { vol: 0.5 }); }
      },
      bot(s, inp) {
        const i = need.find(i => !got.has(i)), d = -wrapAngle(hs[i] - mid) - st.x;
        if (g.quick) st.x += d; else if (Math.abs(d) > 0.03) { inp.x = clamp(d * 8, -1, 1); return; }
        if (s.near === i && (s.t > 0.4 || g.quick)) inp.tap('use');
      },
      draw(c, w, h, s, ui) {
        const show = s.idle > K.spotHintSec || g.easy || o.reveal;
        pts.forEach((p, i) => {
          const q = ui.project(p); if (!q || got.has(i)) return;
          if (i === s.near || (show && need.includes(i))) {
            const r = (i === s.near ? 30 : 22) + Math.sin(s.t * 5) * 3;
            c.beginPath(); c.arc(q[0], q[1], r, 0, 7); c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,.45)'; c.stroke(); c.lineWidth = 3; c.strokeStyle = i === s.near ? ui.ink.gold : ui.ink.cool; c.stroke();
          }
        });
        // the sweep along the bottom, with a tick for each thing
        const b = ui.dock('bottom', Math.min(460, w * 0.86), ui.px * 3.4); ui.panel(b);
        ui.font(0.95, 700); c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = s.near >= 0 ? ui.ink.gold : ui.ink.dim;
        c.fillText(s.near >= 0 ? o.spots[s.near].label : o.idle || 'Look around', b.x + 12, b.y + ui.px, b.w * 0.72);
        c.textAlign = 'right'; c.fillStyle = ui.ink.text; c.fillText(`${need.filter(i => got.has(i)).length}/${need.length}`, b.x + b.w - 12, b.y + ui.px);
        const x = b.x + 14, bw = b.w - 28, y = b.y + ui.px * 2.3, X = v => x + bw * (v / span / 2 + 0.5);
        c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(x, y - 3, bw, 6);
        hs.forEach((hh, i) => { if (got.has(i) || show || o.ticks !== false) { c.fillStyle = got.has(i) ? ui.ink.cool : 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(X(-wrapAngle(hh - mid)), y, 5, 0, 7); c.fill(); } });
        c.fillStyle = '#fff'; c.fillRect(X(st.x) - 2, y - 11, 4, 22);
      },
    });
    const S = o.spots[r.i];
    if (S.wrong) { misses++; g.sound('miss'); g.note(S.wrong, 1.8); continue; }
    got.add(r.i); g.sound(S.sound || 'found'); g.effect('sparkle', { pos: pts[r.i], scale: 0.5 });
    if (S.note) g.note(S.note, 2.4);
    if (S.run) { lock(g, false); await S.run(g); lock(g, true); g.cam.manual(c => { c.pos = [...from]; c.look = [from[0] + Math.sin(st.yaw) * 10, from[1] + pitch * 10, from[2] + Math.cos(st.yaw) * 10]; c.fov = fov; }); g.goal(o.text || 'Take a look around'); }
  }
  lock(g, false); free(g);
  return finish(g, 1 - misses * 0.15);
}

// Turn a dial until a blurred picture comes sharp. Never fails.
export async function focus(g, o = {}) {
  g.goal(o.text || 'Bring it into focus'); g.hint(o.hint || '{move} left and right until the picture is sharp', 5);
  const at = o.at ?? g.rand.range(0.55, 0.85), was = g.fx.blur;
  const r = await g.minigame({
    kind: 'focus', labels: { use: o.label || 'Focus' }, buttons: ['use'], state: { v: o.from ?? 0.15, hold: 0 },
    step(s, dt, g, inp) {
      s.v = clamp(s.v + inp.x * K.focusRate * dt + (inp.held.use ? Math.sign(at - s.v) * Math.min(Math.abs(at - s.v), K.focusRate * 0.6 * dt) : 0));
      if (Math.abs(inp.x) > 0.2 && (s.tk = (s.tk || 0) - dt) <= 0) { s.tk = 0.15; g.sound('tick', { vol: 0.25, rate: 0.8 + s.v * 0.5 }); }
      const d = Math.abs(s.v - at), win = K.focusWindow * ease(g) * (1 + s.t / 15);
      s.win = win; s.in = d < win;
      g.grade({ blur: s.in ? 0 : clamp(d * 2.2, 0.15, 1) * (o.blur ?? 1) }, true);
      o.step?.(s.in ? 1 : clamp(1 - d * 2), s);
      s.hold = s.in ? s.hold + dt : 0;
      if (s.hold > (g.quick ? 0 : K.focusHoldSec)) return s;
    },
    bot(s, inp) { const d = at - s.v; if (g.quick) s.v = at; else inp.x = Math.abs(d) < 0.02 ? 0 : clamp(d * 8, -1, 1); },
    draw(c, w, h, s, ui) { const win = s.win || K.focusWindow; ui.bar('bottom', o.label || 'Focus', s.v, { lo: clamp(at - win), hi: clamp(at + win), text: s.in ? 'Sharp' : '', w: 360 }); },
  });
  g.grade({ blur: was }, true);
  return finish(g, 1.2 - r.t / 12);
}
