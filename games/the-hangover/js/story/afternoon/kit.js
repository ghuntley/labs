// Staging helpers shared by the afternoon and homecoming acts. Pure simulation.
import { K } from './tuning.js';
import { clamp, mix, mixV, flat, headingTo, offset, wrapAngle, toward, follow, hash } from '../../core/math.js';

export { K, clamp, mix, flat, headingTo, offset, toward, follow };
export const PI = Math.PI;
export const N = PI, S = 0, E = PI / 2, W = -PI / 2;

// ---------------------------------------------------------------- wardrobe through the story
// rough: afternoon. hurt: after the tiger. night2: after the satchel is taken. heist: casino to the roof.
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
export const lookOf = (who, era) => `${who}:${ERA[era].look[who] || ERA[era].base}`;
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
export function idle(g, list) {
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
export const up = (g, t, y = 1.5) => { const p = g.where(t).pos; return [p[0], p[1] + y, p[2]]; };
export const facing = (g, t, to) => { const p = g.where(t).pos; return [p[0], p[1], p[2], headingTo(p, g.where(to).pos)]; };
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
// Bring the others into a loose arc beside the player.
export async function huddle(g, focus, o = {}) {
  const me = g.me; if (!me || !K.on.gather) return;
  const f = g.where(focus ?? me.at(0, 0, 1.5)).pos;
  if (flat(me.pos, f) > 0.3) me.turn(f, true);
  const h = headingTo(me.pos, f), moves = [];
  g.party.filter(a => a !== me && !a.fixed && !a.stay).forEach((a, i) => {
    const side = i % 2 ? -1 : 1, r = (o.r ?? K.gatherM) * (1 + (i >> 1) * 0.7);
    const p = g.world.free(offset(me.pos, h, side * r, 0, -0.2 - (i >> 1) * 0.6)), d = flat(a.pos, p);
    a.stop();
    if (o.snap || g.quick || d > K.gatherSnapM) { a.place(p); a.turn(f, true); }
    else if (d > 0.5) moves.push(a.go([...p, headingTo(p, f)], { speed: 2.8, limit: 2 }));
    else a.turn(f);
  });
  if (moves.length) await g.race(g.all(moves), g.wait(1.4));
}
export function lead(g, a, cam) { a = body(g, a); a.stay = false; if (!g.party.includes(a)) g.party.push(a); if (g.me !== a) g.become(a, cam || { blend: 0.4 }); g.hold(false); return a; }
export function solo(g, a, cam) { a = body(g, a); for (const p of [...g.party]) if (p !== a) g.leave(p); a.stay = false; g.become(a, cam || { snap: true }); return a; }

// ---------------------------------------------------------------- camera
export function cam(g, from, at, o = {}) {
  const L = Array.isArray(at) ? at : g.cam.point(at), push = K.on.pushIn ? o.push ?? 0.07 : 0;
  return g.cam.shot({ from, at: L, fov: o.fov ?? 42, sec: o.sec ?? 6, blur: o.blur ?? 0.2, ease: o.ease || 'linear', blend: o.blend, track: o.track, to: o.to ? { from: o.to, at: o.at2 || L, fov: o.fov2 } : push ? { from: mixV(from, L, push) } : undefined });
}
export const wait = (g, s) => g.wait(g.quick ? Math.min(s, 0.03) : s);
export async function establish(g, from, at, to, o = {}) {
  await g.cam.shot({ from, at, fov: o.fov ?? 48, sec: g.quick ? 0.03 : o.sec ?? K.establishSec, blur: 0.05, ease: 'inOut', to: { from: to || mixV(from, at, 0.15), at: o.at2 || at, fov: o.fov2 ?? o.fov ?? 48 } });
}
export const frame = (g, a, kind = 'medium', o = {}) => g.cam.frame(a, kind, { sec: 4, ...o });
export async function beat(g, a, face, o = {}) {
  a = body(g, a); if (!a) return;
  if (face) a.emote(face, 0.9);
  if (o.clip) a.play(o.clip, { upper: o.upper });
  if (g.cine && o.cam !== false) g.cam.frame(a, o.cam || 'close', { sec: 2, side: o.side ?? 1, with: o.with, angle: o.angle });
  await wait(g, o.sec ?? K.beatSec);
  if (!o.keep) a.emote('neutral');
}

// ---------------------------------------------------------------- dialogue
export const L = (g, ...parts) => parts.flat(3).filter(p => p !== null && p !== undefined && p !== false && p !== '').flatMap(p => (typeof p === 'string' && !g.lines[p] ? g.group(p) : [p]));
// Speak with coverage. Wraps a cutscene when not already in one.
export function talk(g, parts, o = {}) {
  const l = L(g, parts);
  if (g.cine) return g.talk(l, o);
  return g.cut(async () => { if (o.focus !== undefined) await huddle(g, o.focus); await g.talk(l, o); }, o);
}
export const over = (g, parts, o = {}) => g.talk(L(g, parts), { cam: false, ...o });
export const bg = (g, parts, o) => g.chatter(L(g, parts).filter(x => typeof x === 'string'), o);
export const bark = (g, id) => { if (!g.line) g.say(id, { wait: false }); };
export const quiet = (g, limit = 10) => g.until(() => !g.line, g.quick ? 0.5 : limit);
// Run fn inside a cutscene, reusing the current one.
export const cut = (g, fn, o) => (g.cine ? fn(g) : g.cut(fn, o));

// opts: [[line, then?, { need, good, text, value }]]
export async function ask(g, title, opts, o = {}) {
  const list = opts.map((c, i) => { const [line, then, x = {}] = Array.isArray(c) ? c : [c]; return { line, then, value: i, ...x }; });
  const best = Math.max(0, list.findIndex(c => c.good));
  const i = await g.choose(list.map((c, i) => ({ line: c.line || undefined, text: c.text, need: c.need, tag: c.tag, value: i })), { title, limit: o.limit ? o.limit * (g.easy ? K.easyScale : 1) : 0, auto: best, timeout: best });
  const c = list[i];
  if (o.key) g.memo[o.key] = c.value;
  if (c.good) { g.points(K.choicePts, 'choice'); g.sound('good'); }
  if (typeof c.then === 'function') await c.then(g); else if (c.then) await g.talk(L(g, c.then), o.talk || {});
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
export async function still(g, fn) { const had = g.control; g.hold(true); const r = await fn(g); if (had) g.hold(false); return r; }
export function hit(g, pos, o = {}) {
  g.sound(o.sound || 'thud', { pos }); g.shake(o.shake ?? K.shakeLight); g.hitStop(o.stop ?? K.hitStopSec);
  g.effect(o.fx || 'hit', { pos, scale: o.scale || 1 });
}
export const slowmo = (g, k = 0.35, s = 0.6) => { if (K.on.slowmo && !g.quick) g.slow(k, s); };
// One blow landing on someone.
export async function strike(g, a, b, o = {}) {
  a.turn(b, true); a.play(o.clip || 'punch');
  await wait(g, o.at ?? 0.3);
  hit(g, b.chest, { sound: o.sound || 'punch', shake: o.shake ?? 0.5 });
  if (o.slow) slowmo(g);
  const p = b.play(o.react || 'knockdown');
  if (/knock|fall|collapse/.test(o.react || 'knockdown')) g.after(0.6, () => g.sound('body_fall', { at: b }));
  if (o.wait !== false) await p;
}
export function down(a, t) { if (t) a.place(t); a.stop(); a.rest(); a.setPose('down'); return a; }
export async function getUp(g, a) { a.setPose('idle'); await a.play('get_up', { sec: g.quick ? 0.05 : 1.4 }); }

// ---------------------------------------------------------------- props
export const item = (g, id, what, pos, o = {}) => g.thing(id, { model: 'aft-item', at: pos, size: [0.2, 0.15, 0.2], solid: false, data: { item: what, scale: o.scale || 1, lie: o.lie ?? true, tilt: o.tilt || 0 } });
export const prop = (g, id, kind, pos, size = [0.5, 0.5, 0.5], o = {}) => g.thing(id, { model: 'aft-prop', at: pos, size, solid: !!o.solid, ...o, data: { kind, ...(o.data || {}) } });
export async function take(g, a, t, what, hand = 'R') {
  await a.play(!t || t.pos[1] < 0.5 ? 'pickup' : 'take', { sec: g.quick ? 0.05 : 0.8 });
  t?.hide(); g.sound('grab', { vol: 0.5 }); if (what) a.hold(what, hand);
}
export async function give(g, a, b, what) {
  a.hold(what); a.play('give'); b.play('take'); await wait(g, 0.6); a.hold(null); b.hold(what); g.sound('grab', { vol: 0.4 }); await wait(g, 0.4);
}
export function door(g, id, open = 1, sec = 0.7) {
  const t = g.things.get(id); g.sound(open ? 'door_open' : sec < 0.35 ? 'door_slam' : 'door_close', t ? { at: t } : {});
  return t ? t.tween({ open }, sec, open ? 'out' : 'inOut') : g.now(true);
}
export function toss(g, t, to, sec = 0.8, arc = 1.2) { g.sound('whoosh', { vol: 0.6 }); return t.glide(to, sec, { arc, ease: 'linear' }); }

// ---------------------------------------------------------------- vehicles
export function car(g, id, model, at, state, o = {}) { return g.car(id, model, mark(g, at), { ...(state ? { state } : {}), ...o }); }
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
    if (c.pos[2] < -len + 150) { c.pos[2] += len - 500; c.jumps++; g.cam.cuts++; for (const a of g.actors.values()) if (a.ride) a.jumps++; st.onWrap?.(len - 500); }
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
const MOUNT = {
  hood: { rel: [0, 1.45, 3.6], relAt: [0, 1.1, -0.3], fov: 34 },
  side: { rel: [4.2, 1.3, 0.4], relAt: [0, 1.0, -0.3], fov: 38 },
  left: { rel: [-4.2, 1.3, 0.4], relAt: [0, 1.0, -0.3], fov: 38 },
  low: { rel: [1.6, 0.6, 5.5], relAt: [0, 0.8, 0], fov: 40 },
  chase: { rel: [0.8, 2.2, -6.5], relAt: [0, 1, 4], fov: 50 },
  wide: { rel: [7, 2.5, 9], relAt: [0, 0.8, 0], fov: 40 },
};
export function mount(g, c, kind = 'hood', o = {}) { const m = { ...MOUNT[kind], ...o }; return g.cam.shot({ mount: c, rel: m.rel, relAt: m.relAt, fov: m.fov, blur: 0.3 }); }
export async function carTalk(g, c, parts, o = {}) {
  let n = o.n || 0;
  for (const id of L(g, parts)) {
    if (typeof id !== 'string') { await g.talk([id], { cam: false }); continue; }
    const a = g.speaker(g.lineOf(id)), s = a?.ride?.host === c ? a.ride.off : null;
    if (!g.skipping) {
      if (!s || n % 4 === 3) mount(g, c, ['hood', 'side', 'low'][n % 3]);
      else if (s[2] < -0.5) mount(g, c, 'hood', { rel: [s[0] * 0.5, 1.7, 1.5], relAt: [s[0], 1.2, s[2]], fov: 34 });
      else mount(g, c, 'hood', { rel: [-s[0] * 0.4, 1.4, 2.1], relAt: [s[0], 1.2, s[2]], fov: 32 });
    }
    n++; await g.say(id, { gap: 0.2 });
  }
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
    kind: 'nerve', stick: false, labels: { use: o.label || 'Hold on' }, state: { v: 0.6, sum: 0, kick: 0 },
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
