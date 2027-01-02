// Directing helpers shared by the act's scenes. Pure simulation.
import { clamp, lerp, mix, offset, yawTo, flatDist, damp, dampAngle, smooth } from '../../../core/math.js';
import { viewFov } from '../../../core/layout.js';
import { T } from './tuning.js';
import { route } from './geo.js';
export { clamp, lerp, mix, offset, yawTo, flatDist, damp, dampAngle, smooth, T };

export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;
export const P = (g, t) => [...g.locate(t).pos];
export const at = (g, t, dx = 0, dz = 0, yaw, dy = 0) => { const w = g.locate(t), p = [w.pos[0] + dx, w.pos[1] + dy, w.pos[2] + dz]; if (yaw !== undefined || w.yaw !== undefined) p.push(yaw ?? w.yaw); return p; };
export const up = (p, y) => [p[0], p[1] + y, p[2]];
export const ids = (g, group, a = 1, b = 99) => g.group(group).slice(a - 1, b);

// An act model as a temporary prop.
export const prop = (g, id, model, where, o = {}) => g.addProp(id, { model: 'arr-' + model, at: where, ...o });
// A shared fx model.
export const fxProp = (g, id, model, where, o = {}) => g.addProp(id, { model, at: where, ...o });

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

// Camera shorthand. shot(g, pos, look, {to, dur, fov})
export const shot = (g, pos, look, o = {}) => g.cam.shot({ pos, look, fov: 42, ...o });
export const push = (g, pos, look, dur = 3, k = 0.15, o = {}) => g.cam.shot({ pos, look, fov: 42, dur, ease: 'linear', to: { pos: mix(pos, g.cam.point(look), k) }, ...o });
// Field of view that keeps `width` metres in frame at `dist` metres, widening on narrow screens.
export function fit(g, fov, width, dist) {
  const a = g.aspect || 16 / 9, need = (2 * Math.atan(width / 2 / dist / a) * 180) / Math.PI;
  return need <= viewFov(fov, a) ? fov : Math.min(90, (fov * need) / viewFov(fov, a));
}
export const narrow = g => (g.aspect || 16 / 9) < 1;
// A shot placed relative to an actor: r right, u up, f forward.
export const rel = (g, a, r, u, f, o = {}) => g.cam.shot({ pos: a.at(r, u, f), look: a, fov: 40, ...o });
// How badly walls and other actors spoil the view from pos to a's eyes. 0 is clear.
function blocked(g, a, pos, skip) {
  const e = a.eye, d = [e[0] - pos[0], e[1] - pos[1], e[2] - pos[2]], L = Math.hypot(...d) || 1;
  let cost = g.world.ray(e, d.map(v => -v / L), L + 0.25, 'cam') ? 3 : 0;
  for (const b of g.actors.values()) {
    if (b === a || b === skip || !b.visible || b.mount?.on === a || a.mount?.on === b) continue;
    const be = b.eye, quad = b.rig === 'quad', r = Math.max(0.3, b.radius * (quad ? 1.2 : 1.6)), top = be[1] + b.height * 0.15;
    const pts = quad ? [be, b.pos] : [be]; let worst = 0;
    for (let i = 0; i < 20; i++) {
      const u = i / 20, x = pos[0] + d[0] * u, y = pos[1] + d[1] * u, z = pos[2] + d[2] * u;
      if (y < b.pos[1] - 0.2 || y > top) continue;
      // Near the lens a bystander fills the frame even when off the centre line.
      const reach = r + (1 - u) * 0.35;
      for (const q of pts) { const gap = Math.hypot(x - q[0], z - q[2]); if (gap < reach) worst = Math.max(worst, (1 - gap / reach) * (2 - u)); }
    }
    cost += worst;
  }
  return cost;
}
const DIST = { ecu: 0.6, close: 1.15, medium: 2.3, full: 4.6, wide: 9, low: 2.8, high: 3.8 };
// g.cam.frame, swinging round the subject to the clearest angle.
export function frame(g, a, kind = 'medium', o = {}) {
  const b = o.from ? g.actor(o.from) : null, eye = a.eye, yaw = b ? yawTo(a.pos, b.pos) : a.yaw;
  const k = clamp(a.frameScale || a.data.frame || (a.rig === 'quad' ? a.height / 1.5 : a.height / 1.8), 0.22, 30);
  const side = o.side ?? 1;
  if ((kind === 'ots' || kind === 'two') && b) {
    const span = Math.max(Math.hypot(...eye.map((v, i) => v - b.eye[i])), a.height * 0.6, b.height * 0.6);
    const ots = kind === 'ots' && Math.abs(b.eye[1] - eye[1]) < 1.2;
    const at = s => {
      if (ots) { const kb = clamp(b.height / 1.8, 0.4, 20), p = offset(b.pos, yawTo(b.pos, a.pos), Math.max(0.55 * kb, b.radius + 0.3) * s, 0, -1.3 * kb); p[1] = b.eye[1] + 0.1 * kb; return p; }
      return offset(mix(eye, b.eye, 0.5), yaw + (Math.PI / 2) * s, 0, 0.1 * k, Math.max(1.2, span * 1.9));
    };
    for (const s of [side, -side]) if (!blocked(g, a, at(s), ots ? b : null)) return g.cam.frame(a, kind, { ...o, side: s });
    kind = 'medium';
  } else if (kind === 'ots' || kind === 'two') kind = 'medium';
  const dist = (DIST[kind] || 2.3) * k * (o.zoom ?? 1), base = o.angle ?? 0.45 * side, lift = kind === 'low' ? -0.9 : kind === 'high' ? 1.8 : 0;
  let best = base, low = Infinity;
  [base, -base, base + 0.35 * side, -base - 0.35 * side, 0.2 * side, -0.2 * side, 1.1 * side, -1.1 * side].forEach((an, i) => {
    if (low === 0) return; const c = blocked(g, a, offset(eye, yaw + an, 0, lift * k, dist)); const v = c ? c + i * 0.05 : 0;
    if (v < low) { low = v; best = an; }
  });
  return g.cam.frame(a, kind, best === base ? o : { ...o, angle: best });
}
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
    if (typeof pick === 'function') pick(a, dur, n);
    else if (pick && pick.pos) g.cam.shot({ fov: 40, dur, ease: 'linear', ...pick, ...(pick.fit ? { fov: fit(g, pick.fov || 40, pick.fit, Math.hypot(...g.cam.point(pick.look).map((v, i) => v - pick.pos[i]))) } : {}), to: pick.to || { pos: mix(pick.pos, g.cam.point(pick.look), 0.05) } });
    else if (a) frame(g, a, typeof pick === 'string' ? pick : 'medium', { dur, push: 0.05, side: o.side ?? 1, from: o.from?.[a.id] });
    if (o.look !== false && a) { const b = g.actor(l.to) || g.actor(o.from?.[a.id]); if (b) a.lookAt(b); }
    n++; await say(g, id, o.gap !== undefined ? { gap: o.gap } : {});
  }
}

export function sit(a, where, seat = 0.5, pose = 'sit') { if (where) a.place(where); a.data.seat = seat; a.idle(pose); return a; }
export function stand(a, where) { delete a.data.seat; a.idle('idle'); a.stopMove(); if (where) a.place(where); return a; }
// Carry someone in the arms. Until the animation module describes the carried pose, seat the rider sideways instead.
export function cradle(sh, fi) {
  if (Object.keys(sh.g.env.moves || {}).length) fi.ride(sh, 'carry', { pose: 'carried' });
  else fi.ride(sh, [0.3, 0.5, 0.75], { pose: 'sit', yaw: -1.4 });
  sh.play('carry_person', { loop: true, upper: true });
}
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
  thing.show(true); g.fx(o.fx || 'conjure', { pos: up(thing.pos, 1), color: o.color }); g.sound(o.sound || 'magic', { at: thing.pos });
  if (thing.to) { thing.set({ scale: 0.05 }); return thing.to({ scale: o.scale || 1 }, 0.5, 'back'); }
  return g.wait(0.3);
}
export async function vanish(g, thing, o = {}) {
  g.fx(o.fx || 'dispel', { pos: up(thing.pos, 1), color: o.color }); g.sound(o.sound || 'poof', { at: thing.pos });
  if (thing.to) await thing.to({ scale: 0.05 }, 0.3, 'in'); else await g.wait(0.2);
  thing.show(false); if (thing.to) thing.set({ scale: 1 });
}
export function zap(g, from, to, o = {}) { from.play?.('cast'); g.sound('wand', { at: from.pos }); g.fx(o.fx || 'wand_bolt', { pos: from.chest ? up(from.chest, 0.4) : from, to: to.chest || up(to.pos || to, 1), color: o.color }); return g.wait(o.wait ?? 0.5); }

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
  onion: { size: [2.8, 3.4, 3.6], seats: { driver: [0, 1.5, 1.9], a: [0.5, 1.05, -0.4], b: [-0.5, 1.05, -0.4], back: [0, 1.5, -1.95] } },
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
