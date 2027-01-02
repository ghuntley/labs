// Staging helpers shared by the crown chapters. Pure simulation code.
import { clamp, lerp, dist2, mix3, local, yawTo, damp, damp3, easeOut, easeIn, backOut, linear, smooth } from '../../../core/math.js';
import { TUNE } from './tune.js';
export { clamp, lerp, dist2, mix3, local, yawTo, damp, easeOut, easeIn, backOut, linear, smooth };
export { N, S, E, W, ring } from '../../../core/kit.js';

// Chapter wrapper: derives `sets` from the beats and registers custom ids.
export function chapter(def) {
  const sets = new Set(def.sets || []); for (const b of def.beats) sets.add(b.set);
  const cast = new Set(def.cast || []); for (const l of Object.values(def.lines)) if (!l.vo) cast.add(l.who);
  for (const v of ['narrator', 'herald', 'crowd', 'heckler', 'man', 'woman', 'oldman', 'oldwoman', 'boy', 'girl', 'kid', 'guard', 'villain', 'chorus', 'instructor', 'teacher']) cast.delete(v);
  return { ...def, sets: [...sets], cast: [...cast] };
}

// ---- positions
export const P = (g, t) => [...g.where(t).pos];
export const off = (g, t, dx = 0, dy = 0, dz = 0) => { const p = g.where(t).pos; return [p[0] + dx, p[1] + dy, p[2] + dz]; };
// A mark offset in the frame of another mark: right, forward, extra yaw.
export const rel = (g, t, r = 0, f = 0, dyaw = 0, u = 0) => { const w = g.where(t), y = w.yaw || 0; return [...local(w.pos, y, r, u, f), y + dyaw]; };
export const facing = (p, to) => [p[0], p[1], p[2], yawTo(p, to)];
export const ids = (pre, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${pre}.${a + i}`);

// ---- actors
export const sit = (a, seat = 0.46, clip = 'sit') => { a.data.seat = seat; a.mode = 'fixed'; a.pose(clip); return a; };
export const lie = (a, seat = 0.5) => { a.data.seat = seat; a.mode = 'fixed'; a.pose('lie'); return a; };
export const stand = a => { delete a.data.seat; a.mode = 'ground'; a.pose('idle'); a.stopAnim(); return a; };
export const pin = a => { a.mode = 'fixed'; return a; };
export const fly = (g, id, cast, at, o = {}) => g.spawn(id, cast, at, { mode: 'fly', base: 'hover', ...o });
export function react(list, clip = 'gasp', face) { for (const a of [].concat(list)) { if (!a || a.removed) continue; if (clip) a.anim(clip, { speed: 0.9 + (a.uid % 5) * 0.05 }); if (face) a.emote(face); } }
export const lookAll = (list, t) => { for (const a of list) a?.look(t); };
export const turnAll = (list, t) => { for (const a of list) a?.turn(t); };
// Background life: occasional gestures.
export function idle(g, list, clips = ['nod', 'look_around', 'shrug', 'laugh'], every = 4) {
  let t = 1; return g.every(dt => { if ((t -= dt) > 0) return; t = every * g.rand.range(0.5, 1.3); const a = g.rand.pick(list); if (a && !a.removed && !a.act && !a.speaking) a.anim(g.rand.pick(clips)); });
}
// Wander around a centre.
export function wander(g, a, c, r = 3, o = {}) {
  const C = P(g, c); let t = g.rand() * 2;
  return g.every(dt => { if (a.removed || a.goal || (t -= dt) > 0) return; t = g.rand.range(1, o.pause ?? 4); const an = g.rand() * 6.283, d = g.rand() * r; a.go(g.world.spot([C[0] + Math.sin(an) * d, C[1], C[2] + Math.cos(an) * d], a.radius), { speed: o.speed || 1.2 }); });
}
// Circle in the air.
export function circle(g, a, c, r = 3, o = {}) {
  let an = o.phase ?? g.rand() * 6.283; const sp = o.speed || 1.2; a.mode = 'fixed';
  return g.every(dt => { if (a.removed) return; an += dt * sp; const C = typeof c === 'function' ? c() : g.where(c).pos; const to = [C[0] + Math.sin(an) * r, C[1] + (o.up ?? 2) + Math.sin(an * 2.3) * 0.3, C[2] + Math.cos(an) * r]; const nx = damp3(a.pos, to, 4, dt); if (dist2(nx, a.pos) > 1e-4) a.yaw = yawTo(a.pos, nx); a.pos = nx; });
}
export function hop(g, a, h = 0.5, dur = 0.4) { const y0 = a.pos[1], m = a.mode; a.mode = 'fixed'; return g.tween(dur, u => { a.pos[1] = y0 + h * 4 * u * (1 - u); }, linear).then(() => { a.pos[1] = y0; a.mode = m; a.boing(-0.4); }); }
export function vanish(g, a, fx = 'poof') { if (!a || a.removed) return; if (fx) g.fx(fx, { pos: a.chest, scale: Math.max(0.5, a.height * 0.6) }); a.remove(); }
// Glide an actor in a straight line regardless of collision.
export function glide(g, a, to, dur = 1, o = {}) { const p0 = [...a.pos], p1 = P(g, to), m = a.mode; a.stop(); a.mode = 'fixed'; if (o.face !== false && dist2(p0, p1) > 0.05) a.yaw = yawTo(p0, p1); if (o.speed) a.speed = o.speed; return g.tween(dur, u => { a.pos = mix3(p0, p1, u); if (o.arc) a.pos[1] += o.arc * 4 * u * (1 - u); }, o.ease || smooth).then(() => { a.speed = 0; if (!o.stay) a.mode = m; }); }
export const carry = (who, host, o = {}) => who.attach(host, o.off || [0, host.height * 0.55, 0.35 + host.radius * 0.4], { socket: o.socket === undefined ? 'carry' : o.socket, base: o.base || 'carried', yaw: o.yaw });
export const mount = (who, host, o = {}) => who.attach(host, o.off || [0, host.height * 0.72, 0], { socket: o.socket === undefined ? 'seat' : o.socket, base: o.base || 'ride', yaw: o.yaw });
export function drop(g, who, at) { who.attach(null, null, { base: 'idle' }); who.mode = 'ground'; if (at) who.place(at); else who.place(g.world.spot(who.pos, who.radius)); return who; }

// ---- props
export const prop = (g, id, kind, at, o = {}) => g.addProp(id, { kind, at, size: [0.6, 0.6, 0.6], ...o });
export const breakable = (g, id, kind, at, o = {}) => g.addProp(id, { kind, at, size: kind === 'barrel' ? [0.7, 1, 0.7] : kind === 'vase' ? [0.5, 0.8, 0.5] : [0.9, 0.9, 0.9], solid: true, breakable: true, coins: 3, cam: false, mat: kind === 'vase' ? 'glass' : 'wood', ...(kind === 'vase' ? { breakSfx: 'pottery_break' } : {}), ...o });
export const breakables = (g, list, kind = 'crate', o) => list.map((p, i) => breakable(g, `brk${g.seq}_${i}`, Array.isArray(kind) ? kind[i % kind.length] : kind, p, o));
// Keep a prop in an actor's hands.
export function holdProp(g, p, a, o = [0, 1, 0.5]) { const f = () => { p.pos = a.at(...o); p.rot[1] = p.yaw = a.yaw; }; f(); return g.every(f); }
export function wobble(g, p, k = 0.15, dur = 0.6) { const r0 = p.rot[2]; return g.tween(dur, (u, raw) => { p.rot[2] = r0 + Math.sin(raw * 25) * k * (1 - raw); }, linear); }
export function toss(g, kind, from, to, dur = 0.6, o = {}) { const p = g.addProp('toss' + ++g.seq, { kind, pos: P(g, from), size: [0.4, 0.4, 0.4], data: o.data, scale: o.scale || 1 }); return g.leap(p, to, dur, { arc: o.arc ?? 1.2, spin: o.spin ?? 1 }).then(() => { if (!o.keep) p.remove(); o.then?.(p); return p; }); }
export function pop(g, p, dur = 0.35) { const s = p.scale || 1; p.show(true); return g.tween(dur, u => { p.scale = Math.max(0.01, s * u); }, backOut); }

// ---- feedback
export function bonk(g, a, o = {}) { g.fx(o.fx || 'bonk', { pos: a.top || a }); g.sfx(o.sfx || 'bonk', { at: a }); g.shake(o.shake ?? 0.25); g.freeze(TUNE.hitStopSec); if (a.anim) { a.anim(o.clip || 'hit'); a.boing(-0.6); } }
export function thud(g, at, k = 0.5) { const p = P(g, at); g.fx('land_dust', { pos: p, scale: 1 + k * 2 }); g.sfx('thud', { pos: p }); g.shake(k); }
export function good(g, at, text) { g.sfx('prompt_hit'); if (at) g.fx('sparkle', { pos: g.actor(at)?.chest || off(g, at, 0, 1, 0) }); if (text) g.toast(text); }
export function oops(g, text) { g.sfx('prompt_miss'); if (text) g.toast(text); }

// ---- dialogue
// Queue lines in the background without cutting each other off.
function queue(g) {
  if (g._cq?.gen === g.gen) return g._cq;
  const q = g._cq = { gen: g.gen, list: [], busy: false };
  q.pump = () => { if (q.busy) return; q.busy = true; g.bg(async () => { while (q.list.length) { if (g.line) await g.until(() => !g.line); const id = q.list.shift(); if (typeof id === 'function') { await id(g); continue; } if (typeof id === 'number') { await g.wait(id); continue; } await g.say(id, { gap: g.quick ? 0 : TUNE.chatterGapSec }); } q.busy = false; }); };
  return q;
}
export function chat(g, ...items) { const q = queue(g); for (const it of items.flat()) { if (typeof it === 'string' && !g.lines[it]) q.list.push(...g.group(it)); else q.list.push(it); } q.pump(); }
export const chatting = g => !!(g._cq?.gen === g.gen && g._cq.busy) || !!g.line;
export async function hush(g, max = 30) { if (chatting(g)) await g.until(() => !chatting(g), max); }
export function shutUp(g) { if (g._cq) g._cq.list.length = 0; g.endLine(); }
// Say now if nothing is playing; otherwise skip (for incidental barks).
export function quip(g, id) { if (!chatting(g)) chat(g, id); }

// ---- camera and scenes
export const shot = (g, pos, look, o = {}) => g.cam.shot({ pos, look, fov: 45, ...o });
// A moving shot: from pos to pos2.
export const move = (g, pos, pos2, look, dur = 4, o = {}) => g.cam.shot({ pos, look, fov: 45, dur, to: { pos: pos2, look: o.look2 || look, fov: o.fov2 }, ...o });
export const frame = (g, a, kind = 'medium', o = {}) => g.cam.frame(a, kind, { dur: 4, push: 0.05, ...o });
// Speak with a chosen framing: await line(g, 'x.1', 'close', {side:-1})
export function line(g, id, kind, o = {}) {
  const l = g.lineDef(id), a = l.vo ? null : g.speaker(l), to = o.to ? g.actor(o.to) : l.to ? g.actor(l.to) : null;
  if (a && to && to !== a) { a.look(to); if (o.mutual !== false) to.look(a); if (o.turn) a.turn(to); }
  if (kind && a && !g.skipping) g.cam.frame(o.on || a, kind, { from: o.from || to, dur: g.lineDur(l) + 0.4, push: 0.05, ...o });
  return g.say(id, { gap: o.gap ?? (g.quick ? 0 : 0.2), anim: o.anim, to: o.to });
}
// Cutscene that waits for background chatter first.
export async function scene(g, fn, o) { await hush(g, o?.wait ?? 12); return g.scene(fn, o); }
export const convo = (g, list, o = {}) => scene(g, () => g.talk(list, o), o);
// Opening narration over a camera move.
export async function intro(g, id, cam, o = {}) {
  await g.scene(async () => {
    const d = g.lineDur(g.lineDef(id)) + (o.pad ?? 0.6);
    if (cam) g.cam.shot({ fov: 50, aperture: 0.1, dur: d, ...cam });
    await g.all(g.say(id), g.wait(g.quick ? 0.1 : d), o.also?.());
  });
}
// Fixed gameplay camera for a staged activity; restored by `unfix`.
export function fix(g, pos, look, o = {}) { g._camWas = g.cam.mode === 'follow' ? { ...g.cam.opts } : g._camWas || {}; const k = g.aspect < 1 ? (o.tall ?? 1.25) : 1; const L = g.cam.pt(look), p = mix3(L, pos, k); g.cam.shot({ pos: p, look, fov: o.fov || 50, blend: o.blend ?? 0.6, aperture: 0.15 }); }
export function chaseCam(g, fn, o = {}) { if (g.cam.mode === 'follow') g._camWas = { ...g.cam.opts }; let first = true; g.cam.drive((c, dt, rdt) => { const [p, l, f] = fn(c); const k = o.k || 6; if (first || !rdt) { c.pos = p; c.look = l; first = false; } else { c.pos = damp3(c.pos, p, k, rdt); c.look = damp3(c.look, l, k * 1.5, rdt); } c.fov = f || o.fov || 55; c.roll = 0; c.yaw = yawTo(c.pos, c.look); }, { blend: o.blend ?? 0.5 }); }
export function unfix(g, o = {}) { g.cam.follow({ ...(g._camWas || {}), blend: 0.6, ...o }); g._camWas = null; }

// ---- flow
export const beat = (g, s = 0.6) => g.wait(g.quick ? 0.05 : s);
// A forgiving prompt: never blocks, returns true on success.
export const tryQte = async (g, label, o = {}) => (await g.qte({ label, action: 'use', retry: false, window: 2, ...o })) !== 'miss';
export const mustQte = (g, label, o = {}) => g.qte({ label, action: 'use', window: 2.4, ...o });
// Walk somewhere, with optional chatter on the way.
export async function go(g, t, text, o = {}) { if (o.chat) chat(g, o.chat); await g.reach(t, { text, r: o.r ?? 2, hint: o.hint }); }
export async function act(g, t, label, text, o = {}) { if (o.chat) chat(g, o.chat); await g.use(t, label, { text, r: o.r, anim: o.anim, hint: o.hint }); }
// Optional flavour interaction.
export function extra(g, t, label, fn, o = {}) { return g.usable(t, label, async () => { g.score(25, 'extra'); await fn(g); }, { once: true, r: 2, ...o }); }
export function note(g, title, text, dur = 4) { const s = g.screen({ kind: 'note', title, text }); if (dur) g.after(dur, () => { if (g.ui.screen === s) g.screen(null); }); return s; }
export async function card(g, text, sub, dur = 2.5) { g.screen({ kind: 'card', text, sub }); await g.wait(g.dur(dur, 0.2)); g.screen(null); }
export function trail(g, pts, n = 4) { for (let i = 1; i < pts.length; i++) g.coinLine(pts[i - 1], pts[i], n); }
export async function end(g, d = 0.8) { await hush(g, 8); await g.fadeOut(d); }
// Change set mid-beat.
export async function cutTo(g, set, o = {}) { shutUp(g); await g.cut(set, o); }
// Choose among options; wrong picks get a reaction and the choice returns.
export async function pick(g, prompt, options, o = {}) {
  let left = [...options], tries = 0;
  for (;;) {
    const auto = Math.max(0, left.findIndex(x => x.good));
    const i = await g.choose(left.map((x, k) => ({ line: x.line, text: x.text, value: k })), { prompt, auto, limit: o.limit, timeout: o.limit ? left.length - 1 : undefined });
    const c = left[i];
    if (c.good || o.any) { g.sfx('prompt_hit'); g.score(Math.max(20, 100 - tries * 40), 'choice'); await c.then?.(g); return tries; }
    tries++; g.sfx('prompt_miss'); await c.then?.(g); if (c.reply) await g.say(c.reply);
    left = left.filter(x => x !== c);
  }
}
