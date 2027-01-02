// Directing helpers shared by the act's scenes. Pure simulation.
import { clamp, lerp, mix, offset, yawTo, flatDist, damp, dampAngle, smooth, dist, sub, norm, cross, dot } from '../../../core/math.js';
import { build, eyes as guessEyes, fitting, twoShot, vantage } from '../../../core/director.js';
import { viewFov } from '../../../core/layout.js';
import { T } from './tuning.js';
import { route } from './geo.js';
export { clamp, lerp, mix, offset, yawTo, flatDist, damp, dampAngle, smooth, T, vantage };
// Where the eyes are. Someone carried in the arms reclines, head to the carrier's left.
export const eyes = (a, B) => (a.mount && a.pose === 'carried' ? a.at(-a.height * 0.22, a.height * 0.52, a.height * 0.07) : guessEyes(a, B));

export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;
export const P = (g, t) => [...g.locate(t).pos];
export const at = (g, t, dx = 0, dz = 0, yaw, dy = 0) => { const w = g.locate(t), p = [w.pos[0] + dx, w.pos[1] + dy, w.pos[2] + dz]; if (yaw !== undefined || w.yaw !== undefined) p.push(yaw ?? w.yaw); return p; };
export const up = (p, y) => [p[0], p[1] + y, p[2]];
export const ids = (g, group, a = 1, b = 99) => g.group(group).slice(a - 1, b);

// An act model as a temporary prop.
export const prop = (g, id, model, where, o = {}) => g.addProp(id, { model: 'arr-' + model, at: where, ...o });

export const say = (g, id, o) => g.say(id, { gap: g.quick ? 0 : 0.2, ...o });
export const bark = (g, id, o) => { if (!g.line) g.say(id, { wait: false, ...o }); };
export const chat = (g, list, o = {}) => g.chatter(list, { look: false, ...o });

// Queued background banter that never cuts itself off.
export function banter(g) {
  const q = []; let busy = false;
  const run = async () => { busy = true; while (q.length) { await g.until(() => !g.line, 8); const it = q.shift(); if (typeof it === 'function') await it(g); else await g.talk(it, { cam: false, look: false }); } busy = false; };
  const f = list => { q.push(Array.isArray(list) || typeof list === 'function' ? list : list.includes('.') ? [list] : list); if (!busy) { busy = true; g.side(run); } return f; };
  f.idle = () => !busy; f.done = (max = 12) => g.until(() => !busy, max); f.clear = () => { q.length = 0; };
  return f;
}

// Field of view that keeps `width` metres in frame at `dist` metres, widening on narrow screens.
export function fit(g, fov, width, dist) {
  const a = g.aspect || 16 / 9, need = (2 * Math.atan(width / 2 / dist / a) * 180) / Math.PI;
  return need <= viewFov(fov, a) ? fov : Math.min(90, (fov * need) / viewFov(fov, a));
}
export const narrow = g => (g.aspect || 16 / 9) < 1;
export const frame = (g, a, kind = 'medium', o = {}) => g.cam.frame(a, kind, o);
export const two = (g, a, b, o = {}) => twoShot(g, a, b, o);

const RAD = Math.PI / 180;
// An authored angle from `pos` onto one or more faces. The lens opens as far as the faces need and the view settles onto them.
// o: { fov, size (frame height in metres), zoom, drop (share of the frame below the eyes), push, dur, blend, to, blur, roll, kind }
export function aim(g, who, pos, o = {}) {
  const list = [].concat(who).map(w => g.actor(w)).filter(a => a && a.visible && !a.gone);
  if (!list.length) return g.cam.shot({ pos, look: o.look || g.cam.look, fov: o.fov || 40 });
  const B = list.map(a => build(a)), E = list.map((a, i) => eyes(a, B[i]));
  const mid = [0, 1, 2].map(i => (Math.min(...E.map(e => e[i])) + Math.max(...E.map(e => e[i]))) / 2);
  const d = Math.max(0.2, dist(pos, mid)), fov0 = o.fov || 40, asp = g.aspect || 16 / 9;
  const across = (Math.tan((viewFov(fov0, asp) * RAD) / 2) / Math.tan((fov0 * RAD) / 2)) * asp;
  const face = Math.max(...B.map(b => b.face)), crown = Math.max(...B.map(b => b.crown || 0));
  let size = o.size ?? 2 * d * Math.tan((fov0 * RAD) / 2), look;
  if (list.length === 1) {
    const b = B[0];
    size = Math.max(size * (o.zoom ?? 1), b.face * 1.75 + crown, (b.face * 1.6) / across);
    const drop = o.drop ?? clamp(0.2 - (crown / size) * 0.5, 0.08, 0.2);
    look = up(mid, -size * drop);
  } else {
    const f = norm(sub(mid, pos)), r = norm(cross(f, [0, 1, 0]));
    const xs = E.map(e => dot(sub(e, mid), r)), ys = E.map(e => e[1]);
    const w = Math.max(...xs) - Math.min(...xs) + face * 2.4, h = Math.max(...ys) - Math.min(...ys) + face * 3 + crown;
    size = Math.max(size * (o.zoom ?? 1), h, w / across);
    look = up(mid, -size * (o.drop ?? 0.14));
    // Keep the highest head inside the letterbox.
    look[1] = Math.max(look[1], Math.max(...ys) + crown * 0.5 - size * 0.26);
  }
  const fov = clamp((2 * Math.atan(size / 2 / d)) / RAD, 14, 80), k = o.push ?? (o.dur ? 0.05 : 0);
  const to = o.to ? { pos: o.to } : k ? { pos: mix(pos, look, k) } : undefined;
  const kind = o.kind || (list.length > 1 ? 'two' : size < face * 2.4 ? 'close' : 'medium');
  const F = fitting(list, kind);
  list.forEach((a, i) => { if (a.mount && a.pose === 'carried') { const e = sub(E[i], a.pos); F.list[i].at = () => [a.pos[0] + e[0], a.pos[1] + e[1], a.pos[2] + e[2]]; } });
  const r = g.cam.shot({ pos, look, fov, to, dur: o.dur, blend: o.blend, ease: o.ease || 'linear', roll: o.roll, blur: o.blur ?? (list.length > 1 ? 0.35 : 0.5), subject: list[0], fit: F });
  // Drift along with a subject that moves during the shot.
  if (o.drift !== false) {
    const s = g.cam.shotState, anchor = () => [0, 1, 2].map(i => list.reduce((t, a) => t + a.pos[i], 0) / list.length);
    s.drift = { a: list[0], anchor, a0: anchor(), cur: [0, 0, 0], max: 6, A: { pos: [...s.A.pos], look: [...s.A.look] }, B: { pos: [...s.B.pos], look: [...s.B.look] } };
  }
  return r;
}
// Whether an authored angle is a single on `a`.
const single = (g, a, s) => {
  if (!a || s.keep || s.fit) return false;
  if (!Array.isArray(s.look)) return g.actor(s.look) === a;
  const e = eyes(a), d = dist(s.pos, s.look), size = 2 * d * Math.tan(((s.fov || 40) * RAD) / 2);
  return size < a.height * 1.4 && dist(e, s.look) < Math.max(0.5, a.height * 0.4);
};
// Speak one line on a chosen framing.
export async function line(g, id, kind = 'medium', o = {}) {
  const l = g.lineDef(id), a = g.speaker(l, o);
  if (a && kind) frame(g, a, kind, { dur: g.lineDur(l) + 0.4, push: 0.05, ...o });
  return say(g, id, o);
}
// g.talk with the same care over blocked angles.
export async function chatOver(g, list, o = {}) {
  if (typeof list === 'string') list = g.group(list);
  const cast = [...new Set(list.map(i => g.speaker(g.lineDef(i))).filter(Boolean))], shots = o.shots || ['medium', 'ots', 'close', 'two'];
  let prev = null;
  for (let n = 0; n < list.length; n++) {
    const l = g.lineDef(list[n]), a = g.speaker(l);
    const b = (l.to && g.actor(l.to)) || (prev && prev !== a ? prev : cast.find(c => c !== a)) || (a !== g.player ? g.player : null);
    if (a && b) { a.lookAt(b); b.lookAt(a); }
    if (a) frame(g, a, shots[n % shots.length], { from: b, side: o.side ?? 1, dur: g.lineDur(l) + 0.5, push: 0.06 });
    await say(g, list[n]); prev = a;
  }
}
// Conversation with a fixed set of authored angles: map who -> () => shot, or a list cycled.
export async function converse(g, list, angles, o = {}) {
  if (typeof list === 'string') list = g.group(list);
  let n = 0; const prev = {};
  for (const id of list) {
    if (typeof id === 'function') { await id(g); continue; }
    if (typeof id === 'number') { await g.wait(id); continue; }
    const l = g.lineDef(id), a = g.speaker(l), dur = g.lineDur(l) + 0.4;
    const f = angles[id] || angles[l.actor || l.who] || angles['*'];
    const pick = Array.isArray(f) ? f[(prev[l.who] = (prev[l.who] ?? -1) + 1) % f.length] : f;
    if (o.look !== false && a) { const b = g.actor(l.to) || g.actor(o.from?.[a.id]); if (b) a.lookAt(b); }
    if (typeof pick === 'function') pick(a, dur, n);
    else if (pick && pick.pos && (pick.on || single(g, a, pick))) aim(g, pick.on || a, pick.pos, { ...pick, to: pick.to?.pos, dur });
    else if (pick && pick.pos) g.cam.shot({ fov: 40, dur, ease: 'linear', ...pick, ...(pick.fit ? { fov: fit(g, pick.fov || 40, pick.fit, Math.hypot(...g.cam.point(pick.look).map((v, i) => v - pick.pos[i]))) } : {}), to: pick.to || { pos: mix(pick.pos, g.cam.point(pick.look), 0.05) } });
    else if (a) frame(g, a, typeof pick === 'string' ? pick : 'medium', { dur, push: 0.05, side: o.side ?? 1, from: o.from?.[a.id] });
    n++; await say(g, id, o.gap !== undefined ? { gap: o.gap } : {});
  }
}

export function sit(a, where, seat = 0.5, pose = 'sit') { if (where) a.place(where); a.data.seat = seat; a.idle(pose); return a; }
export function stand(a, where) { delete a.data.seat; a.idle('idle'); a.stopMove(); if (where) a.place(where); return a; }
// The animator holds whoever rides the `carry` socket.
export function cradle(sh, fi) { fi.ride(sh, 'carry', { pose: 'carried' }); }
// Play a move and run `fn` as it lands.
export function act(a, name, fn, o = {}) {
  const m = a.g.moveInfo(name), dur = o.dur || m.dur, k = o.hitAt ?? (m.hits?.[0] !== undefined ? m.hits[0] / m.dur : 0.5);
  const p = a.play(name, { ...o, dur }); a.g.after(dur * k, fn); return p;
}
// Layer an upper-body pose over a seat, or clear it.
export const over = (a, pose) => { if (pose) a.play(pose, { loop: true, upper: true }); else a.stopMove(); return a; };
export function face(a, b) { a.turn(b, true); b.turn(a, true); }
export function hover(a, amp = 0.12, rate = 1.6) {
  a.mode = 'fly'; let base = a.pos[1], last = base, t = a.uid;
  return a.g.every(dt => { if (a.gone || a.trip || a.mode !== 'fly') { base = last = a.pos[1]; return; } if (Math.abs(a.pos[1] - last) > 1e-6) base = a.pos[1]; t += dt; a.pos[1] = last = base + Math.sin(t * rate) * amp; });
}
// Move an actor smoothly in a straight line regardless of mode.
export function glide(g, a, to, dur, o = {}) {
  const p0 = [...a.pos], p1 = P(g, to), mode = a.mode; a.halt(); a.mode = 'fixed';
  if (o.face !== false && flatDist(p0, p1) > 0.2) a.yaw = yawTo(p0, p1);
  if (o.speed) a.speed = o.speed;
  return g.tween(dur, u => { a.pos = mix(p0, p1, u); if (o.speed) a.speed = o.speed; }, o.ease || 'inOut').then(() => { a.speed = 0; a.mode = o.mode || mode; });
}
export async function cut(g, fn, d = 0.35) { await g.fadeOut(d); await fn(); await g.fadeIn(d); }
export const door = (g, id, open = 1, dur = 0.6) => { const p = g.prop(id); p.data.manual = true; g.sound(open ? 'door_open' : 'door_close', { at: p.pos }); return p.to({ state: open }, dur); };
export const shut = (g, id) => { const p = g.prop(id); p.data.manual = true; p.set({ state: 0 }); return p; };
export const opened = (g, id) => { const p = g.prop(id); p.data.manual = true; p.set({ state: 1 }); return p; };

export function poof(g, where, o = {}) { g.fx(o.fx || 'poof', { at: where, scale: o.scale || 1, color: o.color }); g.sound(o.sound || 'poof', { at: where }); }
export function appear(g, thing, o = {}) {
  thing.show(true); g.fx(o.fx || 'conjure', thing.to ? { pos: up(thing.pos, 1), color: o.color } : { actor: thing, color: o.color }); g.sound(o.sound || 'magic', { at: thing.pos });
  if (thing.to) { thing.set({ scale: 0.05 }); return thing.to({ scale: o.scale || 1 }, 0.5, 'back'); }
  return g.wait(0.3);
}
export async function vanish(g, thing, o = {}) {
  g.fx(o.fx || 'dispel', { pos: up(thing.pos, 1), color: o.color }); g.sound(o.sound || 'poof', { at: thing.pos });
  if (thing.to) await thing.to({ scale: 0.05 }, 0.3, 'in'); else await g.wait(0.2);
  thing.show(false); if (thing.to) thing.set({ scale: 1 });
}
// The bolt leaves the tip of the wand as the cast lands.
export async function zap(g, from, to, o = {}) {
  const cast = !Array.isArray(from); if (cast) { from.play('cast', { dur: 0.6, hitAt: 0.3 }); await g.wait(0.18); }
  g.sound('wand', { at: cast ? from.pos : from }); g.fx(o.fx || 'wand_bolt', { ...(cast ? { actor: from } : { pos: from }), to: to.chest || up(to.pos || to, 1), color: o.color });
  return g.wait(o.wait ?? 0.45);
}

// Optional secret.
export const secret = (g, where, label, name, lines, fn) => g.extras({ s: { at: where, label, secret: name, run: async g => { await fn?.(g); if (lines) await g.talk(lines.includes('.') ? [lines] : lines, { cam: false }); } } });
export function coinArc(g, c, r, n, a0 = 0, a1 = Math.PI * 2, o) { const p = P(g, c); g.coins(Array.from({ length: n }, (_, i) => { const a = lerp(a0, a1, n > 1 ? i / (a1 - a0 >= 6.28 ? n : n - 1) : 0); return [p[0] + Math.sin(a) * r, p[2] + Math.cos(a) * r]; }), o); }
export function coinPath(g, pts, per = 4, o) { for (let i = 1; i < pts.length; i++) g.coinLine(pts[i - 1], pts[i], per, o); }

// A crowd drawn by the view. Returns a handle whose `mood` and `show` fields the view follows.
export function crowd(g, id, n, o) {
  const h = g.addProp('crowd_' + id, { kind: 'crowd', model: 'arr-crowd', pos: [0, o.y || 0, 0], size: [0.1, 0.1, 0.1], data: { n, mood: 'idle', ...o } });
  return h;
}

// Vehicles with fixed seats [r,u,f].
export const SEATS = {
  onion: { size: [2.8, 3.4, 3.6], seats: { driver: [0, 1.5, 1.9], a: [0.5, 1.05, -0.4], b: [-0.5, 1.05, -0.4], back: [0, 1.5, -2.1] } },
  fairy: { size: [2.6, 3.2, 5], seats: { driver: [0, 1.5, 2.05], a: [0.45, 1.3, -1.35], b: [-0.45, 1.3, -1.35], c: [0, 1.3, 0.75] } },
};
export function vehicle(g, id, kind, where, o = {}) {
  const v = prop(g, id, kind, where, { size: SEATS[kind].size, seats: SEATS[kind].seats, ...o });
  v.team = [];
  if (kind === 'onion' && o.horses !== false) {
    for (const s of [-0.6, 0.6]) { const h = g.spawn(`${id}_h${s}`, 'horse:white', v.at(s, 0, 4.2), { mode: 'fixed', solid: false }); v.team.push(h); }
    if (o.driver !== false) v.driver = g.spawn(o.driverId || 'dwarf', 'dwarf:driver', v.pos).ride(v, 'driver', { pose: 'sit_drive' });
    g.every(() => { v.team.forEach((h, i) => { h.pos = v.at(i ? 0.6 : -0.6, 0, 4.2); if (o.ground !== false) { const gr = g.world.ground(h.pos[0], h.pos[1] + 2, h.pos[2]); if (gr && Math.abs(gr.y - v.pos[1]) < 2.5) h.pos[1] = gr.y; } h.yaw = v.yaw; h.speed = v.speed; h.visible = v.visible; }); });
  }
  return v;
}
// Donkey rides the rear perch of the onion, looking back down the road.
export const perch = (d, v) => d.ride(v, 'back', { pose: 'sit_floor', yaw: Math.PI });
// Smooth travel along a list of points.
export async function travel(g, v, pts, speed = 8, o = {}) {
  const R = route([[...v.pos], ...pts.map(p => P(g, p))], 1);
  const dur = o.dur || R.len / speed; let last = 0;
  await g.tween(dur, (u, raw) => { const d = u * R.len; v.pos = R.at(d); v.yaw = v.rot[1] = R.yaw(d); v.speed = raw < 1 ? R.len / dur : 0; last = d; }, o.ease || 'linear');
  v.speed = 0; v.sync(); return last;
}

// Pick one of several lines; remembers the choice.
export async function pick(g, group, o = {}) {
  const list = g.group(group);
  if (o.frame !== false && g.cine) { const a = g.speaker(g.lineDef(list[0])); if (a) frame(g, a, o.frame || 'medium', { from: o.from, side: o.side ?? 1 }); }
  return g.choose(list.map((l, i) => ({ line: l, value: i })), { prompt: o.prompt || '', key: o.key || group, limit: o.limit });
}

export const diff = g => T.easyMul[g.difficulty] ?? 1;
export const lenient = g => T.windowMul[g.difficulty] ?? 1;
export const sfx = (g, name, o = {}) => g.sound(name, { rate: 0.94 + g.rand() * 0.12, ...o });

// Cutscenes hand the camera back to the follow rig. While the hero has no free control the last shot is kept,
// so the prompt or minigame that follows plays in the same framing.
function keepShots(g) {
  if (g.keptShots) return; g.keptShots = true;
  const cine = g.cinema.bind(g), ctl = g.setControl.bind(g); let held = null;
  g.cinema = (fn, o = {}) => {
    if (!g.chapter?.keepShots) return cine(fn, o);
    const opts = { ...g.cam.opts }; held = null;
    return cine(fn, { blend: o.blend, get keepCamera() { if (o.keepCamera === undefined && g.control === 'none') held = { gen: g.gen, opts }; return o.keepCamera ?? !!held; } });
  };
  g.setControl = mode => { ctl(mode); if (held && mode === 'free') { if (held.gen === g.gen && !g.cine && g.cam.mode !== 'follow') g.cam.follow({ ...held.opts, blend: 0.6 }); held = null; } };
}
export const chapter = def => ({ ...def, keepShots: true, scenes: def.scenes.map(s => ({ ...s, run: g => {
  keepShots(g);
  // Core keeps lighting and ambience when the next scene reuses a stage; start each scene from the stage defaults.
  const d = g.stageDef || {}, lit = d.lighting || 'neutral', amb = d.ambience || 'none';
  if (g.lighting !== lit || Object.keys(g.lightOver || {}).length) g.light(lit);
  if (g.ambId !== amb) g.ambience(amb);
  g.hook('reset');
  return s.run(g);
} })) });
// npc(g, ref, where, o) or npc(g, id, ref, where, o); safe with bare mark names.
export function npc(g, a, b, c, d) {
  if (typeof c === 'string' || Array.isArray(c) || (c && c.pos)) return g.spawn(a, b, c, d || {});
  return g.spawn(a.split(':')[0], a, b, c || {});
}

// The warm late-afternoon light of the kingdom.
export const GOLDEN = { sun: { color: '#ffd09a', intensity: 3.6 }, sky: { top: '#3f6cb8', mid: '#8aa4d0', horizon: '#f6d0a8', glow: '#ffc080', cloudColor: '#ffe0c0', cloudShade: '#9a90b0' },
  ambient: { color: '#b8b8d8', intensity: 0.55 }, fog: { color: '#e8c8b0', density: 0.0016 }, vol: 0.6 };
export const golden = g => g.light('golden', GOLDEN);
