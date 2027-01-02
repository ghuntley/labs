// Staging and camera helpers shared by every realm. Pure simulation: no DOM, no three.js.
import { FEEL } from './tune.js';
import { clamp, mix, mix3, flat, dist, heading, offset, along, sub, unit, ahead, follow3, spline, pathLength, alongPath, angle } from '../../../engine/math.js';
import { CHAPTERS } from '../../../engine/chapters.js';

export { FEEL };
export { clamp, mix, mix3, flat, dist, heading, offset, along, sub, unit, ahead, follow3, spline, pathLength, alongPath, angle };

// ------------------------------------------------------------------ chapters
// scene(id, title, [t0, t1], 'set' | 'set/variant', play, extra)
export function scene(id, title, film, where, play, o = {}) {
  const [set, variant] = where.split('/');
  return { id, title, film, set, ...(variant ? { variant } : {}), play, ...o };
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
export function meet(g, a, b, gap = 2.4) { const p = rel(g, a, 0, gap, 'back'); b.place(p); face(a, b); return b; }
// Seated and lying actors are pinned so furniture colliders cannot lift them.
function pin(a, at, seat, clip) { a.halt(); a.turn(null); if (a.mode === 'walk') a.data.pinned = true; a.mode = 'fixed'; if (at != null) a.place(at); a.data.seat = seat; a.pose(clip); return a; }
export function sit(a, at, seat = 0.5, clip = 'sit') { return pin(a, at, seat, clip); }
export function lie(a, at, seat = 0, clip = 'lie') { pin(a, at, seat, clip); if (clip === 'sleep') a.emote('sleep'); return a; }
export function stand(a, at) { a.halt(); a.pose(null); delete a.data.seat; if (a.data.pinned || (a.mode === 'fixed' && !a.mount && a.g?.player === a)) { delete a.data.pinned; a.mode = 'walk'; } if (a.face === 'sleep') a.emote('neutral'); if (at) a.place(at); return a; }
export function fixed(g, who, at, o = {}) { return g.add(who, at, { mode: 'fixed', ...o }); }
export function pal(g, who, o = {}) { const a = g.actor(o.id || who.split(':')[0]) || g.add(who, o.at || rel(g, g.player, o.side ?? 1.8, -1)); a.follow(g.player, { gap: o.gap ?? 1.4, side: o.side ?? 1.8 }); return a; }
// Walk with a time cap so a blocked path never stalls a scene.
export async function go(g, a, t, o = {}) {
  const max = o.max ?? 8; let done = false; const { max: _, snap, ...w } = o;
  a.turn(null);
  (o.run ? a.run(t, w) : a.walk(t, w)).then(() => { done = true; });
  await g.until(() => done, g.quick ? 0.5 : max);
  if (!done) { a.stop(); if (o.snap !== false) a.place(Array.isArray(t) && typeof t[0] !== 'number' ? t.at(-1) : t); }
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
export function drop(g, carrier, who, at) { who.attach(null); who.mode = 'walk'; who.pose(null); carrier.pose(null); who.place(at || rel(g, carrier, 1.3, 0.3)); return who; }
export function mount(rider, beast, o = {}) { return rider.attach(beast, { pose: 'ride', socket: o.socket || 'seat', ...o }); }

// ------------------------------------------------------------------ flow
export const film = (g, fn, o) => g.film(fn, o);
// A cutscene conversation.
export const chat = (g, ids, o = {}) => g.film(async () => { await o.before?.(g); await talk(g, ids, o); await o.after?.(g); }, o);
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
  if (o.on) list = list.flatMap(id => (typeof id !== 'string' ? [id] : [o.on[id], id, o.on[id + '+']].filter(Boolean)));
  if (o.turn) {
    // turn only those standing free; g.talk's own turn would twist seated actors
    list = list.flatMap(id => (typeof id !== 'string' ? [id] : [() => { const l = g.lines[id], a = l && g.speaker(l), b = l?.to && g.actor(l.to); if (a && b && a !== b) for (const [x, y] of [[a, b], [b, a]]) if (x.mode === 'walk' && !x.goal && !x.act?.hold) x.turn(y); }, id]));
    return g.talk(list, { ...o, turn: false });
  }
  return g.talk(list, o);
}
// Background conversation. Returns { done(), stop() }.
export function banter(g, spec, o = {}) {
  const list = ids(g, spec), st = { over: false, i: 0, stopped: false };
  g.also(async () => {
    if (o.delay) await g.wait(o.delay);
    for (; st.i < list.length && !st.stopped; st.i++) {
      const id = list[st.i];
      if (typeof id === 'number') { await g.wait(id); continue; }
      if (typeof id === 'function') { await id(g); continue; }
      await g.until(() => !g.line || st.stopped);
      if (st.stopped) break;
      await o.on?.[id]?.(g);
      await g.say(id, { gap: g.quick ? 0 : o.gap ?? 0.35 });
      await o.on?.[id + '+']?.(g);
    }
    st.over = true;
  });
  return { get done() { return st.over; }, stop() { st.stopped = true; st.over = true; }, wait: (max = 60) => g.until(() => st.over, max), rest: () => list.slice(st.i + (g.line ? 1 : 0)) };
}
// Finish whatever background chatter is left, as a short cutscene if much remains.
export async function finish(g, b, o = {}) {
  if (!b || b.done) return;
  const rest = b.rest();
  if (rest.length > (o.over ?? 2)) { b.stop(); await g.until(() => !g.line, 12); await chat(g, rest, o); }
  else await b.wait(o.max ?? 20);
}
// Say one line without blocking, queued behind any current line.
export function quip(g, id, o = {}) {
  const Q = (g._quips && g._quips.gen === g.gen) ? g._quips : (g._quips = { gen: g.gen, list: [], busy: false });
  if (o.now) return g.say(id, { ...o, wait: false });
  if (Q.list.length > 2) Q.list.shift();
  Q.list.push([id, o]);
  if (!Q.busy) { Q.busy = true; g.also(async () => { while (Q.list.length) { await g.until(() => !g.line); const [i, p] = Q.list.shift(); await g.say(i, { gap: 0.2, ...p }); } Q.busy = false; }); }
}
// Hand out the lines of a group one at a time.
export function deck(g, spec) { const list = ids(g, spec); let i = 0; const next = o => { if (i < list.length) quip(g, list[i++], o); }; next.say = o => (i < list.length ? g.say(list[i++], o) : g.wait(0)); next.left = () => list.slice(i); return next; }
// Walk and talk: lines are spread over the path and the remainder plays on arrival.
export async function walkTalk(g, path, spec, o = {}) {
  const pals = (o.with || []).map(w => g.actor(w)).filter(Boolean), list = spec ? ids(g, spec) : [];
  const was = g.sys.walkOnly; if (o.walk !== false) g.sys.walkOnly = true;
  pals.forEach((a, i) => { if (!(o.lead && i === 0)) a.follow(g.player, { gap: 1.2, side: (i % 2 ? -1 : 1) * (o.side ?? 1.9) }); });
  const b = list.length ? banter(g, list, o) : null;
  for (let i = 0; i < path.length; i++) {
    if (o.lead && pals[0]) pals[0].walk(path[i], { speed: o.leadSpeed || 2.6 });
    await g.reach(path[i], { text: o.text || '', r: o.r || 3, keep: true, hint: o.hint });
    await o.each?.(g, i);
  }
  g.ui.goal = '';
  for (const a of pals) a.follow(null);
  g.sys.walkOnly = was;
  if (b && o.finish !== false) {
    for (const a of pals) { if (a.distTo(g.player) > 5) a.place(rel(g, g.player, 1.8, 0.8)); a.turn(g.player); }
    await finish(g, b, o); unface(pals);
  }
  return b;
}
// Fade to another set.
export async function cut(g, where, o = {}) {
  const [set, variant] = where.split('/');
  await g.fadeOut(o.fade ?? FEEL.cutFadeSec);
  await g.go(set, { variant: variant || '', light: o.light, amb: o.amb, keep: o.keep, fade: o.fadeIn ?? 0.5 });
}
export async function dip(g, fn, d = 0.3) { await g.fadeOut(d); await fn?.(g); g.fadeIn(d); }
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
// Choice among voiced replies: choose(g, ask, [['label', 'line.1', 'reply'], ...])
export function choose(g, ask, opts, o = {}) {
  return g.choose(opts.map(([text, line, then, value], i) => ({ text, line: line || undefined, value: value ?? i, then: then ? (typeof then === 'function' ? then : () => talk(g, then, o.talk || {})) : undefined })), { ask, ...o });
}
// Try options until the right one; wrong ones are used up. opts: [[label, line, reply, right]]
export async function persuade(g, ask, opts, o = {}) {
  let left = opts.map((x, i) => ({ x, i })), tries = 0;
  for (;;) {
    const auto = left.findIndex(e => e.x[3]);
    const pick = await g.choose(left.map(e => ({ text: e.x[0], line: e.x[1] || undefined, value: e.i, then: e.x[2] ? (typeof e.x[2] === 'function' ? e.x[2] : () => talk(g, e.x[2], o.talk || {})) : undefined })), { ask, auto: Math.max(0, auto) });
    const e = left.find(e => e.i === pick); tries++;
    if (e.x[3]) { g.score(Math.max(40, 200 - tries * 50)); return tries; }
    left = left.filter(x => x !== e); o.wrong?.(g, tries);
    if (!left.length) return tries;
  }
}
export const press = (g, label, o = {}) => g.prompt({ label, ...o });
export const mash = (g, label, o = {}) => g.prompt({ kind: 'mash', label, ...o });
export const hold = (g, label, o = {}) => g.prompt({ kind: 'hold', label, ...o });
export const timing = (g, label, o = {}) => g.prompt({ kind: 'timing', label, ...o });
// A prompt staged from a fixed camera, returning to the follow camera after.
export async function staged(g, cam, fn) {
  const keep = { ...g.cam.opts }, was = g.control, yaw = g.cam.yaw;
  g.control = 'none'; if (g.player) g.player.speed = 0;
  if (cam) typeof cam === 'function' ? cam(g) : g.cam.shot({ blend: 0.5, ...cam });
  const r = await fn(g);
  if (g.control === 'none') g.control = was === 'none' ? 'walk' : was;
  if (cam && !g.cine) g.cam.follow({ ...keep, yaw: keep.yaw ?? yaw, blend: FEEL.camBlendSec });
  return r;
}

// ------------------------------------------------------------------ camera
// Establishing move between two points.
export const reveal = (g, from, to, at, dur = FEEL.revealSec, o = {}) => g.cam.shot({ from, at, to: { from: to, at: o.at2 || at, fov: o.fov2 }, dur, fov: o.fov ?? 45, blur: 0.15, ...o });
// Camera placed relative to an actor: side angle in radians from its facing.
export function camOn(g, a, o = {}) {
  a = g.actor(a); const h = a.h * a.size, d = o.d ?? h * 2.6, yaw = (o.abs ?? a.yaw) + (o.ang ?? 0.6);
  const at = o.at || [a.pos[0], a.pos[1] + (o.look ?? h * 0.65), a.pos[2]];
  let from = offset([at[0], a.pos[1], at[2]], yaw, 0, o.up ?? h * 0.8, d);
  from = safeCam(g, at, from);
  return g.cam.shot({ from, at, fov: o.fov ?? 40, dur: o.dur, blend: o.blend, to: o.push ? { from: mix3(from, at, o.push) } : o.to, track: o.track ? a : undefined, blur: o.blur });
}
export function safeCam(g, at, from) {
  const d = sub(from, at), l = Math.hypot(...d); if (l < 0.01) return from;
  const hit = g.world.ray(at, unit(d), l, true); let p = hit ? along(at, unit(d), Math.max(0.5, hit.t - 0.25)) : [...from];
  const gy = g.world.base(p[0], p[2]); if (gy !== null && p[1] < gy + 0.3) p[1] = gy + 0.3;
  return p;
}
// Frame a group of actors from a given world yaw (direction from subject to camera).
export function camGroup(g, list, o = {}) {
  const A = list.map(a => g.actor(a)).filter(Boolean); if (!A.length) return g.wait(0);
  const c = [0, 0, 0]; for (const a of A) { c[0] += a.pos[0] / A.length; c[1] += (a.pos[1] + a.h * 0.6) / A.length; c[2] += a.pos[2] / A.length; }
  let r = 1.5; for (const a of A) r = Math.max(r, flat(a.pos, c) + a.h * 0.6);
  const fov = o.fov ?? 42, k = Math.min(1.6, Math.max(0.6, g.aspect)), d = (o.d ?? r / Math.tan(fov / 114.6) / k * 1.05) * (o.zoom ?? 1);
  const from = safeCam(g, c, offset(c, o.yaw ?? A[0].yaw + 0.5, 0, o.up ?? d * 0.18, d));
  return g.cam.shot({ from, at: c, fov, dur: o.dur, blend: o.blend, to: o.push ? { from: mix3(from, c, o.push) } : undefined, blur: 0.25 });
}
// Smooth chase camera behind an actor for scripted movement.
export function chase(g, a, o = {}) {
  let init = false;
  return g.cam.drive((c, dt, rdt) => {
    const want = a.at(o.side ?? 0, o.up ?? a.h * 1.3, -(o.back ?? a.h * 3)), look = a.at(0, o.look ?? a.h * 0.7, o.ahead ?? 2);
    c.pos = init && rdt ? follow3(c.pos, want, o.rate ?? 5, rdt) : want; c.look = init && rdt ? follow3(c.look, look, 10, rdt) : look; c.fov = o.fov ?? 55; c.roll = 0; init = true;
  }, { blend: o.blend ?? 0.4 });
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
  g.sound('transform', { at: a }); g.fx('transform', { at: a, up: a.h * 0.5, scale: o.scale ?? 1 });
  const e = g.emit('magic_swirl', { actor: a, up: a.h * 0.5 });
  a.fx('magic', 1); a.play('transform', { dur: o.dur ?? 2.6 }); g.grade({ glow: 0.6 });
  await g.wait((o.dur ?? 2.6) / 2);
  g.flash(0.5); g.fx('magic_burst', { at: a, up: a.h * 0.5 }); a.wear(costume);
  await g.wait((o.dur ?? 2.6) / 2);
  e.stop(); a.fx('magic', 0); g.grade({ glow: 0 });
}
export function breathe(g, dragon, to, dur = 1.6, o = {}) {
  dragon.play('fire_breath', { dur: Math.max(dur, 1.2) });
  g.sound('fire_breath', { at: dragon });
  const target = Array.isArray(to) ? to : g.pos(to);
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
export async function stepTo(g, at, o = {}) { const p = g.player; if (p.distTo(at) > 0.3) await go(g, p, at, { max: o.max ?? 3, ...o }); const s = g.spot(at); if (s.yaw !== undefined) p.turn(s.yaw); if (o.face) p.turn(g.pos(o.face)); }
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
