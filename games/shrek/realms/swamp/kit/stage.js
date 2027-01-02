// Staging and camera helpers shared by every realm. Pure simulation: no DOM, no three.js.
import { FEEL } from './tune.js';
import { clamp, mix, mix3, flat, dist, heading, offset, along, sub, unit, ahead, follow3, spline, pathLength, alongPath, angle, follow, toSegment } from '../../../engine/math.js';
import { project } from '../../../engine/layout.js';
import { CHAPTERS } from '../../../engine/chapters.js';
import { FACES } from '../../../engine/vocab.js';

export { FEEL };
export { clamp, mix, mix3, flat, dist, heading, offset, along, sub, unit, ahead, follow3, spline, pathLength, alongPath, angle, follow };

// ------------------------------------------------------------------ chapters
// scene(id, title, [t0, t1], 'set' | 'set/variant', play, extra)
export function scene(id, title, film, where, play, o = {}) {
  const [set, variant] = where.split('/');
  return { id, title, film, set, ...(variant ? { variant } : {}), ...o, play: async g => { botArrives(g); await play(g); await settleTalk(g); } };
}
// The guided walk stops short of a use target, sometimes outside the autopilot's own reach. Let it press there.
function botArrives(g) {
  if (Object.hasOwn(g, 'use')) return;
  const use = g.use;
  g.use = function (at, label, o = {}) {
    const r = use.call(this, at, label, o), j = this.jobs.findLast(j => j.kind === 'use');
    if (j?.bot) { const bot = j.bot; j.bot = (i, j) => { if (j.on && j.t > 0.2 && this.cam.stroll?.arrived()) i.tap(o.action || 'use'); else bot(i, j); }; }
    return r;
  };
}
// chapter(id, lines, cast, scenes, { sets, ... })
export function chapter(id, lines, cast, scenes, o = {}) {
  const sets = [...new Set([...scenes.map(s => s.set), ...(o.sets || [])])];
  const c = typeof cast === 'string' ? cast.split(/[\s,]+/).filter(Boolean) : cast;
  return { id, lines, sets, cast: c, scenes, ...o, sets, cast: c };
}
export const chapterInfo = id => CHAPTERS.find(c => c.id === id);

// ------------------------------------------------------------------ places
export const P = (g, t, dx = 0, dy = 0, dz = 0) => { const p = g.pos(t); return [p[0] + dx, p[1] + dy, p[2] + dz]; };
// Ground point offset in world XZ from t.
export const G = (g, t, dx = 0, dz = 0, yaw) => { const p = g.pos(t), q = ground(g, p[0] + dx, p[2] + dz, p[1]); return yaw === undefined ? q : [...q, yaw]; };
export function ground(g, x, z, near) {
  const y = near === undefined ? (g.world.terrain ? g.world.terrain.height(x, z) : g.world.floor ?? 0) : near;
  const gr = g.world.ground(x, y, z, 1.2);
  return [x, gr ? gr.y : y, z];
}
// Ground point in an actor's or mark's frame.
export function rel(g, t, right, fwd, face) {
  const s = g.spot(t), yaw = s.yaw || 0, p = offset(s.pos, yaw, right, 0, fwd), q = ground(g, p[0], p[2], p[1]);
  return [...q, face === 'back' ? yaw + Math.PI : face === 'to' ? heading(q, s.pos) : typeof face === 'number' ? yaw + face : yaw];
}
export const mid = (g, a, b, k = 0.5) => mix3(g.pos(a), g.pos(b), k);
export const ring = (c, r, n, a0 = 0, arc = Math.PI * 2) => Array.from({ length: n }, (_, i) => { const a = a0 + arc * (arc >= 6.28 ? i / n : n > 1 ? i / (n - 1) : 0.5); return [c[0] + Math.sin(a) * r, c[c.length - 1] + Math.cos(a) * r]; });
// Points around a centre, facing it.
export const around = (g, c, r, n, a0 = 0, arc) => { const p = g.pos(c); return ring(p, r, n, a0, arc).map(([x, z]) => { const q = ground(g, x, z, p[1]); return [...q, heading(q, p)]; }); };

// ------------------------------------------------------------------ cast
// Several actors: crowd(g, ['villager', 'villager:farmer'], spots, o)
export function crowd(g, who, spots, o = {}) {
  const list = Array.isArray(who) ? who : [who];
  return spots.map((s, i) => {
    const w = list[i % list.length], held = o.held && (Array.isArray(o.held) ? o.held[i % o.held.length] : o.held);
    const pose = Array.isArray(o.pose) ? o.pose[i % o.pose.length] : o.pose;
    const a = g.add(w, s, { id: o.ids?.[i] || `${o.prefix || w.split(':')[0]}_${i}`, seed: (o.seed || 11) + i * 7, ...(pose ? { pose } : {}), ...(held ? { held: { handR: held } } : {}), ...(o.solid === false ? { solid: false } : {}), ...(o.mode ? { mode: o.mode } : {}), ...(o.data ? { data: o.data } : {}) });
    if (o.face) a.turn(o.face, true);
    if (o.emote) a.emote(o.emote, 0.8);
    return a;
  });
}
export const each = (list, fn) => { for (const [i, a] of list.entries()) if (a && !a.gone) fn(a, i); return list; };
export function face(a, b, now = true) { a.turn(b, now); b.turn(a, now); }
export function unface(...list) { for (const a of list.flat()) if (a) { a.turn(null); a.look(null); } }
// Put b in front of a, facing each other.
export function meet(g, a, b, gap = 2.4) { const p = freeSpot(g, a, gap); warp(g, b, p); face(a, b); return b; }
// A clear standing spot `gap` from an actor, preferring the direction given (radians off its facing).
export function freeSpot(g, a, gap = 2.4, off = 0) {
  const yaw = facingOf(a);
  for (const k of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.5, -2.5, 3.14]) {
    const q = offset(a.pos, yaw + off + k, 0, 0, gap), gr = g.world.ground(q[0], a.pos[1], q[2], 1);
    if (!gr || Math.abs(gr.y - a.pos[1]) > 1.2) continue;
    q[1] = gr.y; if (g.world.push([...q], 0.4) || !g.world.clear([a.pos[0], a.pos[1] + 1, a.pos[2]], [q[0], q[1] + 1, q[2]])) continue;
    return [...q, heading(q, a.pos)];
  }
  return rel(g, a, 0, gap, 'back');
}
// The way an actor is turning to face.
export const facingOf = a => (a.facing === null || a.facing === undefined ? a.yaw : typeof a.facing === 'number' ? a.facing : heading(a.pos, a.g.spot(a.facing).pos));
export function inView(g, p) { const [x, y, z] = project(g, p, 160, 90); return z > 0 && x > -8 && x < 168 && y > -8 && y < 98; }
// Whether a move made right now would be seen.
const exposed = g => FEEL.on.coverWarps && g.sceneT > 0.15 && g.post.fade < 0.5 && !g.skipping;
// Hide a rearrangement behind a hard camera cut on the same frame.
export function cover(g, a, o = {}) {
  if (!exposed(g)) return;
  a = a || g.player; if (!a) return;
  g._warped = g.clock;
  if (g.cine || g.control !== 'walk') { const keep = g.cam.back, was = g.cam.lit?.light; g.cam.frame(a, o.kind || 'medium', { light: o.light ?? was, subject: o.subject, zoom: o.zoom }); if (keep) g.cam.back = keep; }
  else g.cam.follow({ ...g.cam.opts, yaw: g.cam.mode === 'follow' ? g.cam.yaw : undefined, snap: true, blend: 0 });
}
// Move an actor without the audience seeing it jump.
export function warp(g, a, at, yaw) {
  const to = g.pos(at), seen = exposed(g) && a.visible && dist(a.pos, to) > 0.8 && (inView(g, a.pos) || inView(g, to) || inView(g, a.chest));
  a.place(at, yaw); if (seen) cover(g, a === g.player || g.cine ? a : g.player); return a;
}
// Walk b up to a and face each other. Long distances are covered by a cut.
export async function approach(g, a, b, gap = 2.6, o = {}) {
  b.follow(null); b.stop();
  const d = b.distTo(a);
  if (b.mode === 'walk' && d > gap + 1) {
    const to = freeSpot(g, a, gap, angle(heading(a.pos, b.pos) - facingOf(a)));
    if (d > (o.far ?? 16)) warp(g, b, to); else await go(g, b, to, { max: o.max ?? 4, run: d > 6, speed: d > 6 ? undefined : 2.6 * b.pace });
  }
  if (b.mode === 'walk') b.turn(a, !!o.now);
  if (a.mode === 'walk' && o.both !== false) a.turn(b, !!o.now);
  return b;
}
// Bring someone on stage on foot. `from` defaults to a point behind `at`, away from the hero.
export function arrive(g, who, at, o = {}) {
  const to = g.spot(at), p = g.player, y0 = p ? heading(p.pos, to.pos) : (to.yaw || 0) + Math.PI, far = o.far ?? 14;
  const from = (k, d) => { const q = along(to.pos, ahead(y0 + k), d); return ground(g, q[0], q[2], to.pos[1]); };
  let back = o.from ? g.pos(o.from) : from(0, far);
  if (!g.actor(who) && inView(g, back)) back = [0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.14].map(k => from(k, far)).find(q => !inView(g, [q[0], q[1] + 1, q[2]]) && !inView(g, q) && g.world.walkable(q, to.pos, 0.4)) || back;
  const a = g.actor(who) || g.add(who, [...back, heading(back, to.pos)], o.add || {});
  a.show(true); a.turn(null);
  const w = a.go(at, { run: o.run, speed: o.speed || (o.run ? undefined : 2.4 * a.pace), max: o.max ?? 12 });
  a.arrived = w.then(() => { if (!a.gone && o.face !== false && (o.face || g.player) && a !== g.player) a.turn(o.face || g.player); return a; });
  return a;
}
// Seated and lying actors are pinned so furniture colliders cannot lift them.
function pin(a, at, seat, clip) { a.halt(); a.turn(null); if (a.mode === 'walk') a.data.pinned = true; a.mode = 'fixed'; if (at != null) warp(a.g, a, at); a.data.seat = seat; a.pose(clip); return a; }
export function sit(a, at, seat = 0.5, clip = 'sit') { return pin(a, at, seat, clip); }
export function lie(a, at, seat = 0, clip = 'lie') { pin(a, at, seat, clip); if (clip === 'sleep') a.emote('sleep'); return a; }
export function stand(a, at) { a.halt(); a.pose(null); delete a.data.seat; if (a.data.pinned || (a.mode === 'fixed' && !a.mount && a.g?.player === a)) { delete a.data.pinned; a.mode = 'walk'; } if (a.face === 'sleep') a.emote('neutral'); if (at) warp(a.g, a, at); return a; }
export function fixed(g, who, at, o = {}) { return g.add(who, at, { mode: 'fixed', ...o }); }
export function pal(g, who, o = {}) { let a = g.actor(o.id || who.split(':')[0]); if (!a) { a = g.add(who, o.at || freeSpot(g, g.player, Math.hypot(o.side ?? 1.8, 1), 2.0)); if (!o.at) { a.yaw = g.player.yaw; cover(g); } } a.follow(g.player, { gap: o.gap ?? 1.4, side: o.side ?? 1.8 }); return a; }
// Walk with a time cap so a blocked path never stalls a scene.
export async function go(g, a, t, o = {}) {
  const max = o.max ?? 8; let done = false; const { max: _, snap, ...w } = o;
  a.turn(null);
  (o.run ? a.run(t, w) : a.walk(t, w)).then(() => { done = true; });
  await g.until(() => done, g.quick ? 0.5 : max);
  if (!done) { a.stop(); if (o.snap !== false) warp(g, a, Array.isArray(t) && typeof t[0] !== 'number' ? t.at(-1) : t); }
  return a;
}
export const run = (g, a, t, o = {}) => go(g, a, t, { ...o, run: true });
// Send actors running away from a point and remove them.
export function scatter(g, list, from, o = {}) {
  const c = g.pos(from);
  each(list, (a, i) => {
    a.turn(null); a.look(null); a.halt(); a.pose(o.pose || null); a.emote('fear');
    const yaw = o.yaw ?? heading(c, a.pos) + (i % 3 - 1) * 0.35, to = o.to ? G(g, o.to, (i % 4) - 1.5, (i >> 2)) : along(a.pos, ahead(yaw), o.far || 30);
    g.after((o.delay ?? 0.08) * i, () => { if (a.gone) return; a.run(to, { speed: (o.speed || 6.5) * (0.9 + (i % 4) * 0.07), direct: o.direct ?? true }).then(() => { if (!o.keep) a.remove(); }); });
  });
}
export function cheer(g, list, o = {}) { each(list, (a, i) => { a.pose(i % 3 === 2 ? 'clap' : 'cheer'); a.emote('grin'); }); if (o.sound !== false) g.sound(o.sound || 'cheer'); }
export function gasp(g, list, at) { each(list, (a, i) => { if (at) { a.turn(at); a.look(at); } a.emote('shock'); if (i % 2 === 0) a.play('gasp'); }); g.sound('gasp_crowd'); }
// Gentle background life: occasional gestures.
export function idle(g, list, clips = ['look_around', 'scratch', 'shrug', 'nod', 'yawn', 'laugh']) {
  if (!FEEL.on.idleLife) return () => {};
  let t = 1.5;
  return g.every(dt => { if ((t -= dt) > 0) return; t = g.rand.range(1.2, 3); const a = g.rand.pick(list); if (a && !a.gone && !a.act && !a.line && !a.goal && a !== g.player) a.play(g.rand.pick(clips)); });
}
// Carry someone over the shoulder or in the arms.
export function shoulder(carrier, who, o = {}) {
  const h = carrier.h;
  who.halt(); who.turn(null);
  if (who.info.rig === 'biped' && !o.at) { who.attach(carrier, { at: [0.14 * h, h * 0.78, 0], socket: 'shoulder', ...(o.pose ? { pose: o.pose } : {}), yaw: o.yaw ?? 0 }); carrier.pose(o.hold || 'carry_shoulder'); }
  else { who.attach(carrier, { at: o.at || [0.3 * h, h * 0.38, 0.05], pose: o.pose || 'carried', yaw: o.yaw ?? 0 }); carrier.pose(o.hold || 'carry'); }
  return who;
}
export function drop(g, carrier, who, at) { who.attach(null); who.mode = 'walk'; who.pose(null); carrier.pose(null); who.place(at || rel(g, carrier, 1.3, 0.3)); who.play('land'); return who; }
export function mount(rider, beast, o = {}) { return rider.attach(beast, { pose: 'ride', socket: o.socket || 'seat', ...o }); }

// ------------------------------------------------------------------ flow
export const film = async (g, fn, o) => { await settleTalk(g); return o?.light === undefined ? g.film(fn, o) : litFor(g, o.light, () => g.film(fn, o)); };
// Light every shot taken while fn runs, unless the shot names its own.
export async function litFor(g, light, fn) { const C = g.cam, was = C.sceneLight, gen = g.gen; C.sceneLight = light; const r = await fn(g); if (gen === g.gen && C.sceneLight === light) C.sceneLight = was; return r; }
// A cutscene conversation.
export const chat = async (g, ids, o = {}) => { await settleTalk(g); return film(g, async () => { await o.before?.(g); await talk(g, ids, o); await o.after?.(g); }, o); };
// Let any conversation still running in the background finish before the next one starts.
export async function settleTalk(g) { const b = g._spill; if (b && b.gen === g.gen && !b.done) { g._spill = null; await b.wait(15); } g._spill = null; }
// Line ids 'group' or 'group:2-5' or 'group:3-' or 'group.4'.
export function ids(g, spec) {
  if (Array.isArray(spec)) return spec.flatMap(s => (typeof s === 'string' ? ids(g, s) : [s]));
  if (spec.includes('.') ) return [spec];
  const [grp, r] = spec.split(':'), all = g.group(grp); if (!r) return all;
  const [a, b] = r.split('-'); return all.slice((+a || 1) - 1, r.includes('-') ? (b ? +b : undefined) : +a);
}
// talk with beats: { 'group.3': fn } runs before that line; { 'group.3+': fn } after.
export function talk(g, spec, o = {}) {
  let list = ids(g, spec);
  // A turn begun in a beat is finished before the shot that follows it.
  const settled = f => async g => { await f(g); if (g.cine) settleTurns(g); };
  // o.cams: { 'group.3': (g, speaker, listener, line, i) => shot } covers single lines, or one function covers them all.
  // o.tight scales the distance of the automatic coverage (0.8 is closer).
  if (o.cams || o.tight) {
    const C = g.cam, on = { ...o.on }, L0 = o.light, every = typeof o.cams === 'function' ? o.cams : null;
    const said = list.filter(id => typeof id === 'string' && g.lines[id]), people = [...new Set(said.map(id => g.speaker(g.lines[id])).filter(Boolean))];
    said.forEach((id, i) => {
      const c = every || o.cams?.[id]; if (!c) return;
      const f = on[id];
      on[id] = async g => {
        await f?.(g);
        if (g.skipping || (every && o.cam === false)) return;
        const l = { id, ...g.lines[id] }, a = g.speaker(l), prev = i ? g.speaker(g.lines[said[i - 1]]) : null;
        let b = (l.to && g.actor(l.to)) || (prev !== a && prev) || people.find(p => p !== a) || (a !== g.player ? g.player : null);
        if (b === a || b?.gone) b = null;
        if (o.turn && a && b) for (const [x, y] of [[a, b], [b, a]]) if (x.mode === 'walk' && !x.goal && !x.act?.hold) x.turn(y, !!g.cine);
        if (g.cine) settleTurns(g);
        if (a && b && o.look !== false) { a.look(b); b.look(a); }
        const was = C.takes, back = C.back;
        if (typeof c === 'string') C.frame(a, c, { with: b, dur: g.lengthOf(l) + 0.4, zoom: o.tight }); else c(g, a, b, l, i);
        if (C.takes === was) return;
        if (back && !g.cine) C.back = back;
        const L = l.light ?? L0; if (L !== undefined && C.lit && C.lit.light === undefined) C.light(L);
      };
    });
    o = { ...o, on };
    if (o.tight) {
      const T = C.tightened = { k: o.tight, gen: g.gen }, frame = Object.getPrototypeOf(C).frame;
      C.frame = function (who, kind, x = {}) { const t = C.tightened; return frame.call(this, who, kind, t && t.gen === g.gen && x.zoom === undefined && 'axis' in x ? { ...x, zoom: t.k } : x); };
      return talk(g, list, { ...o, tight: 0, cams: null }).finally(() => { if (C.tightened === T) { delete C.frame; delete C.tightened; } });
    }
  }
  if (o.on) list = list.flatMap(id => (typeof id !== 'string' ? [id] : [o.on[id] && settled(o.on[id]), id, o.on[id + '+']].filter(Boolean)));
  if (o.turn) {
    // turn only those standing free; g.talk's own turn would twist seated actors
    list = list.flatMap(id => (typeof id !== 'string' ? [id] : [() => { const l = g.lines[id], a = l && g.speaker(l), b = l?.to && g.actor(l.to); if (a && b && a !== b) for (const [x, y] of [[a, b], [b, a]]) if (x.mode === 'walk' && !x.goal && !x.act?.hold) x.turn(y, g.cine && o.cam !== false); }, id]));
    return g.talk(list, { ...o, turn: false });
  }
  return g.talk(list, o);
}
// Seconds a run of lines takes to say.
export const talkLen = (g, spec, gap = 0.3) => (spec ? ids(g, spec) : []).reduce((t, id) => t + (typeof id === 'number' ? id : typeof id === 'string' && g.lines[id] ? g.lengthOf({ id, ...g.lines[id] }) + gap : 0), 0);
// Background conversation. Returns { done, left, p, stop(), wait(), rest() }.
// o.hold() true pauses before the next line. o.each(g, id, i) runs before every line.
export function banter(g, spec, o = {}) {
  const list = ids(g, spec), gap = o.gap ?? 0.35, lens = list.map(id => talkLen(g, [id], gap)), len = lens.reduce((a, b) => a + b, 0);
  const st = { over: false, i: 0, stopped: false, said: 0, cur: null }, before = g._spill?.gen === g.gen ? g._spill : null; g._spill = null;
  g.also(async () => {
    if (before) await before.wait(15);
    if (o.delay) await g.wait(o.delay);
    for (; st.i < list.length && !st.stopped; st.i++) {
      const id = list[st.i];
      if (o.hold && !st.free && o.hold(st.i, id)) await g.until(() => st.stopped || st.free || !o.hold(st.i, id));
      if (st.stopped) break;
      if (typeof id === 'number') { await g.wait(id); st.said += id; continue; }
      if (typeof id === 'function') { await id(g); continue; }
      await g.until(() => !g.line || st.stopped);
      if (st.stopped) break;
      o.each?.(g, id, st.i);
      await o.on?.[id]?.(g);
      const w = g.say(id, { gap: g.quick ? 0 : gap }); st.cur = g.line;
      await w; st.cur = null; st.said += lens[st.i];
      await o.on?.[id + '+']?.(g);
    }
    st.over = true;
  });
  const left = () => (st.over ? 0 : Math.max(0, len - st.said - (st.cur ? st.cur.t : 0)));
  return { gen: g.gen, len, get done() { return st.over; }, get left() { return left(); }, get p() { return len ? 1 - left() / len : 1; }, get i() { return st.i; }, n: list.length,
    free() { st.free = true; }, stop() { st.stopped = true; st.over = true; }, wait: (max = 60) => g.until(() => st.over, max), rest: () => list.slice(st.i + (st.cur ? 1 : 0)) };
}
// Finish whatever background chatter is left. A little plays out where everyone stands; a lot becomes a cutscene.
// `spill: true` lets it carry on over whatever the player does next; the next conversation, choice or cut waits for it.
export async function finish(g, b, o = {}) {
  if (!b || b.done) return;
  if (o.spill) { b.free(); g._spill = b; return; }
  // The engine frames leftover talk in a two-shot while the hero is free to move.
  const live = g.free && g.player?.mode === 'walk' && (g.cam.mode === 'follow' || g.cam.back) && g.cam.opts.stroll !== false && !g.cam.opts.watch;
  if (b.left > (o.tail ?? (live ? FEEL.tailInPlaySec : FEEL.tailSec)) && !g.quick) { const rest = b.rest(); b.stop(); await g.until(() => !g.line, 12); if (rest.length) await chat(g, rest, { turn: true, on: o.on, shots: o.shots, cams: o.cams, tight: o.tight, light: o.light }); }
  else { if (live) g.ui.mark = null; await b.wait(o.max ?? 20); }
}
// Say one line without blocking, queued behind any current line.
export function quip(g, id, o = {}) {
  const Q = (g._quips && g._quips.gen === g.gen) ? g._quips : (g._quips = { gen: g.gen, list: [], busy: false });
  if (o.now) return g.say(id, { ...o, wait: false });
  Q.list.push([id, o]);
  if (!Q.busy) { Q.busy = true; g.also(async () => { while (Q.list.length) { await g.until(() => !g.line); const [i, p] = Q.list.shift(); await g.say(i, { gap: 0.2, ...p }); } Q.busy = false; }); }
}
// Hand out the lines of a group one at a time.
export function deck(g, spec) { const list = ids(g, spec); let i = 0; const next = o => { if (i < list.length) quip(g, list[i++], o); }; next.say = o => (i < list.length ? g.say(list[i++], o) : g.wait(0)); next.left = () => list.slice(i); return next; }
// Fade to another set.
export async function cut(g, where, o = {}) {
  const [set, variant] = where.split('/');
  await settleTalk(g);
  await g.fadeOut(o.fade ?? FEEL.cutFadeSec);
  await g.go(set, { variant: variant || '', light: o.light, amb: o.amb, keep: o.keep, fade: o.fadeIn ?? 0.5 });
}
export async function dip(g, fn, d = 0.3) { await g.fadeOut(d); await fn?.(g); if (g.cam.mode === 'follow' && g.player) g.cam.follow({ ...g.cam.opts, snap: true, blend: 0 }); g.fadeIn(d); }
export const beat = (g, s = FEEL.beatSec) => g.wait(g.quick ? Math.min(s, 0.05) : s);
// Optional gag: an interaction that plays a line group or a function.
export function gag(g, at, label, what, o = {}) {
  return g.extra(at, label, async () => {
    if (o.sound) g.sound(o.sound, { at }); if (o.fx) g.fx(o.fx, { at, up: o.up ?? 1 });
    if (o.anim) g.player?.play(o.anim);
    g.score(o.score ?? 25);
    if (typeof what === 'function') await what(g);
    else if (what) { const b = banter(g, what, o); await b.wait(30); }
    if (o.toast) g.toast(o.toast, 3.5);
  }, o);
}
// A wordless reaction: { me: 'grin laugh', them: 'shock gasp', who, sound, fx, flag, toast, score, hold, do }.
// A string shorthand 'grin laugh / shock gasp' gives the hero's and the partner's face and gesture.
const GESTURE = s => { const [a, b] = String(s || '').trim().split(/\s+/); return a && (FACESET.has(a) ? [a, b || (/^(laugh|roar|sleep)$/.test(a) ? a : null)] : [null, a]); };
const FACESET = new Set(FACES);
export async function reaction(g, r, o = {}) {
  if (!r) return;
  if (typeof r === 'string') { const [me, them, sound] = r.split('/').map(s => s.trim()); r = { me, them, sound }; }
  const me = g.actor(r.by || o.by) || g.player, them = g.actor(r.who || o.with) || nearest(g, me);
  const touched = [];
  for (const [a, s] of [[me, r.me], [them, r.them]]) {
    const q = s && a && GESTURE(s); if (!q) continue;
    if (q[0]) { touched.push([a, a.face]); a.emote(q[0]); }
    if (q[1]) a.play(q[1]);
  }
  if (r.sound) g.sound(r.sound);
  if (r.fx) g.fx(r.fx, { pos: (r.on === 'me' ? me : them || me).eye });
  if (r.flag) remember(g, ...(Array.isArray(r.flag) ? r.flag : [r.flag, true]));
  if (r.score) g.score(r.score);
  if (r.toast) g.toast(r.toast, 3);
  if (r.do) await r.do(g);
  await beat(g, r.hold ?? FEEL.reactSec);
  for (const [a, f] of touched) if (!r.keep) a.emote(f);
}
function nearest(g, a) { let best = null, d = 12; if (a) for (const b of g.actors.values()) if (b !== a && b.visible && b.h > 0.5 && !b.mount) { const k = b.distTo(a); if (k < d) { d = k; best = b; } } return best; }
// One option: [label, line, then, value] or { text, line, then, react, value, ...reaction fields }.
function option(g, x, i, o) {
  const c = Array.isArray(x) ? { text: x[0], line: x[1], then: x[2], value: x[3], react: x[4] } : { ...x };
  const R = c.react || (c.me || c.them || c.sound || c.flag || c.toast || c.fx ? c : null);
  // A long reply gets cutscene coverage of its own.
  const then = c.then && (typeof c.then === 'function' ? c.then : () => (!g.cine && talkLen(g, c.then) > FEEL.tailSec ? g.film(() => talk(g, c.then, o.talk || {})) : talk(g, c.then, o.talk || {})));
  const key = o.flag || (R && `${g.chapter.id}.${o.id || g.scene.id}`);
  if (!R) return { text: c.text, line: c.line || undefined, value: c.value ?? i, then: then || undefined };
  return { text: c.text, value: c.value ?? i, then: async () => {
    remember(g, key, c.value ?? i);
    const r = reaction(g, R, o);
    if (c.line) { await g.wait(g.quick ? 0 : 0.25); const say = () => talk(g, c.line, { cam: g.cine || !!g.cam.back, shots: ['medium'], ...(o.talk || {}) }); await (!g.cine && talkLen(g, c.line) > FEEL.tailSec ? g.film(say) : say()); }
    await r; if (then) await then(g);
  } };
}
// Choice with consequences: choose(g, ask, [['label', 'line.1', 'reply'], { text, me: 'grin laugh', them: 'shock gasp', sound, flag }])
export async function choose(g, ask, opts, o = {}) {
  await settleTalk(g);
  const { with: _w, by: _b, talk: _t, flag: _f, id: _i, light, ...rest } = o;
  if (light !== undefined) return litFor(g, light, () => g.choose(opts.map((x, i) => option(g, x, i, o)), { ask, ...rest }));
  return g.choose(opts.map((x, i) => option(g, x, i, o)), { ask, ...rest });
}
// Try options until the right one; wrong ones are used up. opts: [[label, line, reply, right, react]] or { ..., right }
export async function persuade(g, ask, opts, o = {}) {
  await settleTalk(g);
  let left = opts.map((x, i) => { const c = Array.isArray(x) ? { text: x[0], line: x[1], then: x[2], right: x[3], react: x[4] } : x; return { c, i, opt: option(g, { ...c, value: i }, i, o) }; }), tries = 0;
  for (;;) {
    const auto = left.findIndex(e => e.c.right);
    const ask1 = () => g.choose(left.map(e => e.opt), { ask, auto: Math.max(0, auto) }), pick = await (o.light !== undefined ? litFor(g, o.light, ask1) : ask1());
    const e = left.find(e => e.i === pick); tries++;
    if (e.c.right) { g.score(Math.max(40, 200 - tries * 50)); return tries; }
    left = left.filter(x => x !== e); await o.wrong?.(g, tries);
    if (!left.length) return tries;
  }
}
export const press = (g, label, o = {}) => g.prompt({ label, ...o });
export const mash = (g, label, o = {}) => g.prompt({ kind: 'mash', label, ...o });
export const hold = (g, label, o = {}) => g.prompt({ kind: 'hold', label, ...o });
export const timing = (g, label, o = {}) => g.prompt({ kind: 'timing', label, ...o });
// A prompt staged from a fixed camera, returning to the follow camera after.
// A camera for staged(), lit as `o.light` and `o.subject` ask.
export const litCam = (cam, o) => (!cam || !o || (o.light === undefined && o.subject === undefined) ? cam : g => {
  typeof cam === 'function' ? cam(g) : g.cam.shot({ blend: g._warped === g.clock ? 0 : 0.5, ...cam });
  g.cam.light?.(o.light !== undefined ? o.light : g.cam.lit?.light, o.subject);
});
export async function staged(g, cam, fn, o) {
  const keep = { ...g.cam.opts }, was = g.control, yaw = g.cam.yaw;
  g.control = 'none'; if (g.player) g.player.speed = 0;
  cam = litCam(cam, o);
  if (cam) typeof cam === 'function' ? cam(g) : g.cam.shot({ blend: g._warped === g.clock ? 0 : 0.5, ...cam });
  const r = await fn(g);
  if (g.control === 'none') g.control = was === 'none' ? 'walk' : was;
  if (cam && !g.cine) g.cam.follow({ ...keep, yaw: keep.yaw ?? yaw, blend: FEEL.camBlendSec });
  return r;
}

// ------------------------------------------------------------------ camera
// Per-shot light options every camera helper passes on to the engine.
const lit = o => (o.light === undefined && o.subject === undefined ? {} : { light: o.light, subject: o.subject });
// Establishing move between two points.
export const reveal = (g, from, to, at, dur = FEEL.revealSec, o = {}) => g.cam.shot({ from, at, to: { from: to, at: o.at2 || at, fov: o.fov2 }, dur, fov: o.fov ?? 45, blur: 0.15, ...o });
// How blocked a view is: 0 clear. `also` are further points that should be visible.
function blocked(g, a, at, from, fov, also = []) {
  let cost = g.cam.judge(a, null, 'medium', from, at, fov, {}).cost;
  const gy = g.world.base(from[0], from[2]); if (gy !== null && from[1] < gy + 0.25) cost += 1;
  // keep a little air around the lens
  for (const k of [1, -1]) { const s = offset(from, heading(from, at), 0.35 * k, 0, 0); if (!g.world.clear(at, s, true)) cost += 0.3; }
  cost += (g.world.veiled?.(at, from) || 0) * 0.6;
  for (const q of also) if (!g.world.clear(from, q, true)) cost += 0.6;
  return cost;
}
// Try angles around a subject and return the clearest placement.
export function vantage(g, a, at, base, d, up, fov, o = {}) {
  const tries = o.tries || [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, 3.14];
  let best = null;
  for (const k of tries) {
    const from = offset([at[0], o.y ?? at[1], at[2]], base + k, 0, up, d);
    const cost = blocked(g, a, at, from, fov, o.also) + Math.abs(k) * 0.12;
    if (!best || cost < best.cost) best = { from, cost, k };
    if (cost < 0.25) break;
  }
  return best.from;
}
// Camera placed relative to an actor: `ang` in radians from the way it is facing (or turning to face).
// Blocked views swing round to a clear angle unless `fixed`.
export function camOn(g, a, o = {}) {
  a = g.actor(a); if (g.cine) settleTurns(g, [a]); const h = a.h * a.size, d = (o.d ?? h * FEEL.beatCamDist) * (o.zoom ?? 1), yaw = (o.abs ?? facingOf(a)) + (o.ang ?? 0.6), fov = o.fov ?? 40;
  let at = o.at ? g.pos(o.at) : [a.pos[0], a.pos[1] + (o.look ?? (o.d ? h * 0.65 : Math.max(h * 0.6, a.eye[1] - a.pos[1] - a.headSize * 0.9))), a.pos[2]];
  // A tighter lens aims nearer the face.
  if (o.zoom < 1 && !o.at && o.look === undefined) at = [at[0], mix(a.eye[1] - a.headSize * 0.3, at[1], clamp((o.zoom - 0.4) / 0.6)), at[2]];
  const up = o.up ?? (o.d ? h * 0.8 : at[1] - a.pos[1] + h * 0.08 * (o.zoom ?? 1));
  let from = o.fixed ? offset([at[0], a.pos[1], at[2]], yaw, 0, up, d) : vantage(g, a, at, yaw, d, up, fov, { y: a.pos[1], also: o.also });
  from = safeCam(g, at, from);
  return g.cam.shot({ from, at, fov, dur: o.dur, blend: g._warped === g.clock ? 0 : o.blend, to: o.push ? { from: mix3(from, at, o.push) } : o.to, track: o.track ? a : undefined, blur: o.blur, on: o.at ? undefined : a, ...lit(o) });
}
// Frame an activity: the hero and whatever they are working on, close enough to read hands and faces.
// { on: point being worked, with: actor, ang, d, kind, zoom }
export function camWork(g, a, o = {}) {
  a = g.actor(a); const h = a.h * a.size, yaw = o.abs ?? facingOf(a), b = o.with && g.actor(o.with), blend = g._warped === g.clock ? 0 : o.blend ?? 0.5;
  const fov = o.fov ?? FEEL.actCamFov;
  // `d` asks for a distance; cover() thinks in zoom.
  const take = (list, c) => {
    c = { ...c, ...lit(o), ...(o.body ? { body: o.body } : {}) };
    const V = g.cam.fit(list, { fov, ...c });
    if (o.d && V) { const k = o.d / Math.max(0.5, dist(V.pos, V.look)); return g.cam.cover(list, { fov, ...c, zoom: (c.zoom ?? 1) * k, blend, blur: 0.3 }); }
    return g.cam.cover(list, { fov, ...c, blend, blur: 0.3 });
  };
  if (b && !o.on) {
    const side = (o.ang ?? 1) < 0 ? -1 : 1, axis = heading(a.pos, b.pos);
    const off = o.kind && o.kind !== 'two' ? 2.5 : 1.25;
    return take([a, b], { yaw: axis + side * off, zoom: o.zoom ?? 1, body: o.kind === 'full' ? 6 : 3 });
  }
  const eye = a.eye, chest = [a.pos[0], a.pos[1] + (eye[1] - a.pos[1]) * 0.78, a.pos[2]];
  const work = o.on ? g.pos(o.on) : offset(chest, yaw, 0, -h * 0.08, h * 0.3);
  const low = work[1] < chest[1] - h * 0.2;
  return take([a, work, ...(b ? [b] : [])], { yaw: yaw + (o.ang ?? FEEL.actCamAngle), zoom: (o.zoom ?? 1) * 1.1, r: h * 0.12, body: 2.6,
    lift: o.up !== undefined ? clamp((a.pos[1] + o.up - chest[1]) / (h * 1.6), -0.3, 0.8) : low ? 0.3 : 0.1 });
}
// Close insert on a thing in the world. `yaw` points from the thing toward the camera.
export function camThing(g, at, o = {}) {
  const c = g.pos(at), d = (o.d ?? 1.6) * (o.zoom ?? 1), fov = o.fov ?? 40, yaw = o.yaw ?? (g.player ? heading(c, g.player.pos) : 0), el = o.el ?? 0.5;
  let from = null;
  for (const k of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 2, -2]) { const f = offset(c, yaw + (o.ang || 0) + k, 0, Math.sin(el) * d, Math.cos(el) * d); if (g.world.clear(c, f, true)) { from = f; break; } }
  return g.cam.shot({ from: from || safeCam(g, c, offset(c, yaw, 0, Math.sin(el) * d, Math.cos(el) * d)), at: c, fov, blend: o.blend ?? 0.4, focus: d, blur: 0.2, ...lit(o) });
}
export function safeCam(g, at, from) {
  const d = sub(from, at), l = Math.hypot(...d); if (l < 0.01) return from;
  const hit = g.world.ray(at, unit(d), l, true); let p = hit ? along(at, unit(d), Math.max(0.5, hit.t - 0.25)) : [...from];
  const gy = g.world.base(p[0], p[2]); if (gy !== null && p[1] < gy + 0.3) p[1] = gy + 0.3;
  return p;
}
// A hand-placed shot that swings aside when scenery, a fire or a bystander gets in the way.
// `fixed: true` keeps it exactly where it was put. Subjects are `on`, or whoever stands near `look`.
export function clearShot(g, from, look, fov = 45, o = {}) {
  const { fixed: pin_, ...rest } = o;
  if (pin_ || !Array.isArray(from) || !Array.isArray(look)) return g.cam.shot({ from, at: look, fov, ...rest });
  const W = g.world, d = flat(from, look);
  if (d < 0.3 || d > 40) return g.cam.shot({ from, at: look, fov, ...rest });
  const who = [].concat(o.on || []).filter(a => a?.eye);
  const cast = who.length ? who : [...g.actors.values()].filter(a => a.visible && flat(a.pos, look) < 2.2);
  const eyes = cast.length ? cast.slice(0, 3).map(a => a.eye) : [look];
  const sight = cast.length ? [...eyes, look] : eyes;
  const fires = [...g.emitters.values()].filter(e => /^(campfire|fire)$/.test(e.name) && e.o.pos && !e.o.actor).map(e => e.o.pos);
  const cost = p => {
    let c = 0;
    for (const e of eyes) {
      if (!W.clear(e, p, true)) c += 1.5;
      c += (W.veiled?.(e, p) || 0) * 0.8;
    }
    for (const f of fires) if (sight.some(e => { const q = toSegment(f[0], f[2], e, p); return q.t > 0.05 && q.d < 0.7 && mix(e[1], p[1], q.t) < f[1] + 1.6; })) c += 0.8;
    if (who.length && g.cam.crowd) c += g.cam.crowd(p, look, fov, a => who.includes(a) || who.some(w => w.mount?.on === a)) * 0.8;
    const gy = W.base(p[0], p[2]); if (gy !== null && p[1] < gy + 0.25) c += 1;
    return c;
  };
  let best = from, low = cost(from);
  if (low > 0.3) {
    const yaw = heading(look, from);
    for (const [k, s, lift] of [[0.3, 1, 0], [-0.3, 1, 0], [0.6, 1, 0], [-0.6, 1, 0], [0, 0.7, 0], [0, 1, 0.8], [1, 0.9, 0], [-1, 0.9, 0], [0.5, 0.7, 0.4], [-0.5, 0.7, 0.4]]) {
      const p = offset([look[0], from[1], look[2]], yaw + k, 0, lift, d * s), c = cost(p) + Math.abs(k) * 0.25 + (1 - s) * 0.4 + lift * 0.2;
      if (c < low - 0.1) { low = c; best = p; }
      if (low < 0.4) break;
    }
  }
  if (best !== from && rest.to?.from) rest.to = { ...rest.to, from: mix3(best, look, clamp(1 - flat(rest.to.from, look) / d, -0.5, 0.8)) };
  return g.cam.shot({ from: best, at: look, fov, ...rest });
}
// Frame a group of actors from a given world yaw (direction from subject to camera).
export function camGroup(g, list, o = {}) {
  const A = list.map(a => g.actor(a)).filter(Boolean); if (!A.length) return g.wait(0);
  const c = { yaw: o.yaw ?? facingOf(A[0]) + 0.5, fov: o.fov ?? 42, zoom: o.zoom ?? 1, body: o.body ?? 4, lift: o.lift ?? 0.15, ...lit(o) };
  if (o.d || o.up !== undefined) { const V = g.cam.fit(A, c), d0 = Math.max(0.5, dist(V.pos, V.look)); if (o.d) c.zoom *= o.d / d0; if (o.up !== undefined) c.lift = o.up / (o.d || d0); }
  return g.cam.cover(A, { ...c, dur: o.dur, push: o.push, blend: g._warped === g.clock ? 0 : o.blend, blur: 0.25 });
}
// Finish any turn in progress, so a shot taken now sees the face it expects.
export function settleTurns(g, list) { for (const a of list || g.actors.values()) if (a && a.facing !== null && a.facing !== undefined && !a.goal && a.speed < 0.5) a.turn(facingOf(a), true); }
// Smooth chase camera close behind an actor's shoulder for scripted movement.
export function chase(g, a, o = {}) {
  let init = false;
  return g.cam.drive((c, dt, rdt) => {
    const yaw = o.yaw ?? a.yaw, want = safeCam(g, a.chest, offset(a.pos, yaw, o.side ?? a.h * FEEL.chaseCamSide, o.up ?? a.h * FEEL.chaseCamUp, -(o.back ?? a.h * FEEL.chaseCamBack) * (o.zoom ?? 1))), look = offset(a.pos, yaw, 0, o.look ?? a.h * 0.75, o.ahead ?? a.h * FEEL.chaseCamAhead);
    c.pos = init && rdt ? follow3(c.pos, want, o.rate ?? 5, rdt) : want; c.look = init && rdt ? follow3(c.look, look, 10, rdt) : look; c.fov = o.fov ?? 48; c.roll = 0; init = true;
  }, { blend: o.blend ?? 0.4, ...lit(o) });
}
export const back = (g, o = {}) => g.cam.follow({ blend: FEEL.camBlendSec, ...o });

// ------------------------------------------------------------------ action beats
export function impact(g, at, o = {}) {
  const pos = g.pos(at), k = o.k ?? 1;
  g.sound(o.sound || 'thud', { pos, vol: o.vol });
  if (FEEL.on.dust && o.fx !== null) g.fx(o.fx || 'dust', { pos, scale: (o.scale ?? 1) * k, dir: o.dir });
  if (FEEL.on.shake) g.shake((o.shake ?? FEEL.shakeSmall) * k);
  if (FEEL.on.hitStop && o.stop) g.hitstop(o.stop === true ? FEEL.hitStopSec : o.stop);
}
export async function roar(g, a, o = {}) {
  a.emote('roar'); const p = a.play('roar', { dur: o.dur ?? 2 });
  await g.wait(0.35);
  g.sound(o.sound || 'roar', { at: a }); g.fx('roar_wave', { pos: a.at(0, a.h * 0.85, 0.6), dir: ahead(a.yaw), actor: a, scale: o.scale ?? 1.4 });
  g.shake(o.shake ?? FEEL.shakeBig); o.then?.(g);
  await p; a.emote(o.after || 'neutral');
}
export async function hop(g, a, to, o = {}) {
  a.play(o.clip || 'jump', { dur: o.dur ?? 0.7 }); g.sound(o.sound || 'jump', { at: a, vol: 0.7 });
  await g.arc(a, to, o.dur ?? 0.7, { height: o.h ?? 1.2, stay: o.stay, walk: !o.stay, turn: o.turn, spin: o.spin });
  if (!o.quiet) impact(g, a, { sound: o.land || 'land', fx: o.fx || 'land', shake: o.shake ?? 0.15 });
}
export async function fling(g, a, to, o = {}) {
  a.halt(); a.play(o.clip || 'launched', { dur: o.dur ?? 1 }); g.sound('whoosh_big', { at: a });
  await g.arc(a, to, o.dur ?? 1, { height: o.h ?? 2.5, turn: false, spin: o.spin, stay: o.stay, walk: !o.stay });
  impact(g, a, { sound: 'crash_body', fx: o.fx || 'land', scale: 1.8, shake: o.shake ?? FEEL.shakeMedium });
  if (o.down !== false) { a.play('knockdown', { hold: true, from: 0.7 }); g.fx('stars', { pos: a.eye }); }
}
export async function bonk(g, a, b, clip = 'punch', o = {}) {
  a.turn(b, true); const c = g.clip(clip); a.play(clip);
  await g.wait(c.hit);
  impact(g, b.chest, { sound: o.sound || 'bonk', fx: o.fx || 'bonk', stop: true, shake: 0.3 });
  if (o.down) { b.play('knockdown', { hold: true }); g.fx('stars', { pos: b.eye }); } else b.play(o.react || 'hit_big');
  await g.wait(o.after ?? 0.4);
}
// Move an actor or prop along a spline.
export function glide(g, who, pts, dur, o = {}) {
  const isA = !!who.who, mode = who.mode, P3 = pts.map(p => g.pos(p));
  if (isA) { who.stop(); who.mode = 'fixed'; if (o.pose) who.pose(o.pose); }
  return g.tween(dur, u => {
    const p = spline(P3, u), q = spline(P3, Math.min(1, u + 0.02)), r = u > 0.98 ? spline(P3, u - 0.02) : p;
    who.pos = p;
    if (o.turn !== false && flat(r, q) > 1e-4) { const y = heading(r, q); if (isA) who.yaw = y; else who.rot[1] = y; }
    o.each?.(u, p);
  }, o.ease || 'inOut').then(v => { if (isA) { who.mode = o.stay ? 'fixed' : o.mode || mode; if (o.pose && !o.keepPose) who.pose(null); } else who.sync(); return v; });
}
export async function transform(g, a, costume, o = {}) {
  const kind = o.kind || (/ogre/.test(costume) ? 'sunset' : 'sunrise');
  g.sound('transform', { at: a }); g.fx('transform', { at: a, up: a.h * 0.5, scale: o.scale ?? 1, kind, dur: o.dur ?? 2.6 });
  a.fx('magic', 1); a.play('transform', { dur: o.dur ?? 2.6 }); g.grade({ glow: 0.6 });
  await g.wait((o.dur ?? 2.6) / 2);
  g.flash(0.5); g.fx('magic_burst', { at: a, up: a.h * 0.5 }); a.wear(costume);
  await g.wait((o.dur ?? 2.6) / 2);
  a.fx('magic', 0); g.grade({ glow: 0 });
}
export function breathe(g, dragon, to, dur = 1.6, o = {}) {
  dragon.play('fire_breath', { dur: Math.max(dur, 1.2) });
  g.sound('fire_breath', { at: dragon });
  const target = g.pos(to); if (o.look !== false) dragon.look(target);
  const e = g.emit('dragon_fire', { actor: dragon, socket: 'mouth', up: dragon.h * 0.85, pos: dragon.eye, to: target, dir: unit(sub(target, dragon.eye)), scale: o.scale ?? 1 });
  g.after(dur * 0.4, () => { g.fx('fire_burst', { pos: target, scale: 1.5 }); g.shake(0.3); });
  return g.wait(dur).then(() => e.stop());
}
export function burst(g, fx, at, sound, o = {}) { g.fx(fx, { at, up: o.up ?? 0.8, scale: o.scale ?? 1, color: o.color }); if (sound) g.sound(sound, { at, vol: o.vol, rate: o.rate }); }
// Temporary prop.
export const prop = (g, id, model, at, size = [0.6, 0.6, 0.6], o = {}) => g.addProp(id, { model, at, size, ...o });
// Swing a hinged prop open or shut through its state.
export function swing(g, id, to = 1, dur = 0.6, sound) { const p = g.prop(id); if (sound !== null) g.sound(sound || (to ? 'door_open' : 'door_close'), { at: p }); return p.to({ state: to }, dur, 'out'); }
// Keep a prop attached to an actor.
export function carryProp(g, p, a, at = [0, 1.2, 0.6]) { return g.every(() => { p.pos = a.at(...at); p.rot[1] = a.yaw; }); }
// Run fn once when the player comes near.
export function when(g, at, r, fn) { const stop = g.every(() => { if (g.player && g.near(at, r)) { stop(); g.also(fn); } }); return stop; }
// Remember a small choice across chapters.
export const remember = (g, k, v) => { g.memory[k] = v; return v; };

// A camera shot given relative to a place: shot(g, at, [dx,dy,dz], [lx,ly,lz]).
export const shot = (g, at, from, look = [0, 1.2, 0], o = {}) => { const p = g.pos(at), f = [p[0] + from[0], p[1] + from[1], p[2] + from[2]], l = [p[0] + look[0], p[1] + look[1], p[2] + look[2]]; return g.cam.shot({ from: f, at: l, fov: 42, blur: 0.3, ...(o.push ? { to: { from: mix3(f, l, o.push) }, dur: o.dur || 4 } : {}), ...o }); };
// Walk the hero to a spot and lock in for a staged activity.
export async function stepTo(g, at, o = {}) { const p = g.player; if (p.distTo(at) > 0.3) await go(g, p, at, { max: o.max ?? 3, ...o }); const s = g.spot(at); if (s.yaw !== undefined) p.turn(s.yaw, true); if (o.face) p.turn(g.pos(o.face), true); }
// Make the hero perform a looping pose during an activity.
export async function doing(g, pose, fn) { const p = g.player, was = p.stance; p.pose(pose); const r = await fn(g); p.stance = was; return r; }
// Let the player trigger something with the signature roar or the use button.
export function roarAt(g, at, label, o = {}) {
  let hit = false; const r = o.r ?? 5;
  const off = g.on('roar', () => { if (at == null || g.near(at, r + 2)) hit = true; });
  g.hint(o.hint || '{roar} to roar', 5);
  return g.race(g.use(at, label, { r, ...o }), g.until(() => hit)).then(() => { off(); for (const j of [...g.jobs]) if (j.kind === 'use') g.endJob(j, true); });
}
// Drive an actor along a path by progress 0..1 (for creep, balance and similar toys).
export function track(g, a, path, o = {}) {
  const P3 = path.map(p => g.pos(p)), L = pathLength(P3), mode = a.mode; let last = 0; a.stop(); a.turn(null); a.mode = 'fixed';
  const f = (u, dt = 1 / 60, side = 0) => {
    const d = clamp(u) * L, q = alongPath(P3, d), p = offset(q.pos, q.yaw, side, 0, 0);
    p[1] = (o.flat ? p[1] : ground(g, p[0], p[2], q.pos[1])[1]) + (o.up || 0);
    a.speed = Math.abs(d - last) / Math.max(dt, 1e-3); last = d; a.pos = p; if (o.turn !== false) a.yaw = q.yaw + (o.yaw || 0);
  };
  f.end = () => { a.speed = 0; a.mode = mode; };
  f(0); return f;
}
// Opening title for a chapter.
export function open(g, music) { const c = chapterInfo(g.chapter.id); if (music) g.music(music); if (c && !g.quick) g.title(c.title, `Chapter ${CHAPTERS.indexOf(c) + 1}`, 3.5); }
// Drive the set's rope bridge (look.bridge): bridge(g, 'sway', 1) | ('burn', u, { speed, collapse }) | ('drop', u) | ('reset').
export function bridge(g, cmd, u, o) { g.cue('bridge', { cmd, u, o }); }
// A rope or chain between two points; move it by writing p.pos and p.data.to.
export const tether = (g, id, from, to, o = {}) => g.addProp(id, { model: 'k_rope', at: to, size: [0.1, 1, 0.1], data: { to: g.pos(from), kind: 'rope', ...o } });
