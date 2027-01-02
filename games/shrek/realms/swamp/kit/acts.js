// Ready-made beats built on the staging kit and the toys.
import * as S from './stage.js';
import * as T from './toys.js';
import { during, onBeat } from './flow.js';
import { SONG } from './tune.js';

const { rel, G, quip, burst } = S;

// Walk up to something, use it, then play an activity from a close camera that sees the hero and the work.
// act(g, at, 'Brush teeth', g => scrub(g, {...}), { text, pose, anim, stand, face, on, with, cam, ang, d, zoom, lines })
// `on` is the point being worked. `lines` play over the activity. A set may author the shot in def.shots[mark].
export async function act(g, at, label, fn, o = {}) {
  const p = g.player;
  if (label) await g.use(at, label, { text: o.text, r: o.r, anim: o.tap, hint: o.hint });
  if (o.stand) await S.stepTo(g, o.stand, { max: 2.5 });
  const target = o.face ?? o.with ?? at;
  const partner = g.actor(o.with) || (target && g.actor(target)) || null;
  if (target != null && p.distTo(target) > 0.2 && p.mode === 'walk') p.turn(g.pos(target), true);
  else p.turn(S.facingOf(p), true);
  await o.before?.(g);
  const was = p.stance; if (o.pose) p.pose(o.pose); if (o.anim) p.play(o.anim);
  const key = [o.shot, o.stand, at].find(k => typeof k === 'string' && g.set?.shots?.[k]);
  const cam = o.cam === false ? null : o.cam || (key ? g.set.shots[key] : () => S.camWork(g, p, { on: o.on, with: partner, ang: o.ang, d: o.d, up: o.up, zoom: o.zoom, kind: o.kind, fov: o.fov, body: o.body }));
  const r = await S.staged(g, S.litCam(cam, o), o.lines ? () => during(g, o.lines, fn, { on: o.beats, parts: o.parts, light: o.light }) : fn);
  if (o.pose) p.stance = was;
  p.turn(null); p.reach = {};
  await o.after?.(g, r);
  return r;
}
// A staged activity right where the hero stands.
export const here = (g, fn, o = {}) => act(g, null, null, fn, o);

// Several activities in any order: chores(g, 'text', { key: [at, label, fn, opts] })
export function chores(g, text, list, o = {}) {
  const items = {};
  for (const [k, [at, label, fn, opt]] of Object.entries(list)) items[k] = { at, label, r: opt?.r, do: () => act(g, at, null, fn, opt) };
  return g.tasks(items, { text, ...o });
}

// Hand out lines as progress passes evenly spaced marks.
export function paced(g, spec, o = {}) {
  const list = S.ids(g, spec); let i = 0;
  const f = (p) => { while (i < list.length && p >= (o.from ?? 0.05) + i * ((o.span ?? 0.85) / list.length)) quip(g, list[i++]); };
  f.rest = () => { const r = list.slice(i); i = list.length; return r.length ? S.talk(g, r, { cam: o.cam, light: o.light, tight: o.tight, cams: o.cams }) : g.wait(0); };
  f.flush = () => { while (i < list.length) quip(g, list[i++]); };
  return f;
}
// Wait for queued quips to finish.
export async function heard(g, max = 10) { await g.wait(0.05); await g.until(() => !g.line && !(g._quips?.gen === g.gen && g._quips.busy), g.quick ? 2 : max); }

// Creep along a path while a watcher glances back.
export async function sneakUp(g, path, watcher, o = {}) {
  const p = g.player, w = g.actor(watcher), y0 = w?.yaw ?? 0;
  await S.go(g, p, path[0], { max: 3 });
  const tr = S.track(g, p, path); const was = p.stance; p.pose(o.pose || 'sneak');
  const r = await S.staged(g, S.litCam(o.cam || (() => S.chase(g, p, { side: p.h * 0.5, up: p.h * 1.0, back: p.h * 1.9, ahead: 3 })), o), () => T.creep(g, {
    ...o, onUpdate: (s, g, dt) => { tr(s.p, dt); o.onUpdate?.(s, g, dt); },
    onPhase: (g, ph, s) => { if (w) { if (ph === 'free') { w.turn(y0); w.look(null); } else { w.look(p); if (ph === 'watch') w.turn(p); } } o.onPhase?.(g, ph, s); },
    onSeen: (g, s) => { p.play('startle', { dur: 0.6 }); o.onSeen?.(g, s); },
  }));
  tr.end(); p.stance = was; if (w) { w.turn(y0); w.look(null); }
  return r;
}

// Dodge real obstacles in three lanes while travelling a path.
// o.kind: 'block' (sits in the lane), 'fall' (drops from above), 'fire' (erupts), 'roll' (comes at you). o.model overrides.
export async function dodgeRun(g, path, o = {}) {
  const p = o.actor || g.player, tr = S.track(g, p, path, { flat: o.flat }), was = p.stance, lane = o.lane ?? 1.6, kind = o.kind || (o.fx && /fire/.test(o.fx) ? 'fire' : 'block');
  const P3 = path.map(q => g.pos(q)), L = S.pathLength(P3), live = [];
  const spot = (u, l) => { const q = S.alongPath(P3, S.clamp(u) * L), c = S.offset(q.pos, q.yaw, l * lane, 0, 0); if (!o.flat) c[1] = S.ground(g, c[0], c[2], q.pos[1])[1]; return c; };
  const model = o.model || { fire: 'k_flame', fall: 'k_rock', roll: 'barrel', block: 'k_rock' }[kind], size = o.size || (kind === 'fire' ? [lane * 0.9, p.h * 1.3, lane] : [lane * 0.8, Math.min(1.6, p.h * 0.8), lane * 0.7]);
  p.pose(o.pose || 'run');
  const r = await S.staged(g, S.litCam(o.cam || (() => S.chase(g, p, { side: 0, back: o.back ?? p.h * 2.3, up: o.up ?? p.h * 1.25, ahead: 4.5 })), o), () => T.evade(g, {
    warn: 1.3, ...o, world: true,
    onUpdate: (s, g, dt) => {
      s.u = Math.min(1, (s.u || 0) + dt / s.span); tr(s.u, dt, s.x * lane); p.roll = (s.lane - s.x) * -0.3;
      for (const st of live) {
        const k = S.clamp(st.t); st.mark.state = k; st.mark.visible = k < 1;
        if (kind === 'fall') st.ob.pos = [st.pos[0], st.pos[1] + (1 - k * k) * 9, st.pos[2]];
        else if (kind === 'fire') { st.ob.state = k < 0.6 ? k * 0.3 : k < 1 ? 0.2 + (k - 0.6) * 2 : Math.max(0, 1 - (st.t - 1) * 1.2); if (k > 0.7 && !st.fire) { st.ob.visible = false; st.fire = g.emit('fire', { pos: st.pos, size: [size[0] * 0.7, size[1] * 0.8, size[0] * 0.7], light: 0.6 }); } if (st.t > 1.15) st.fire?.stop(); }
        else if (kind === 'roll') { st.ob.pos = spot(st.u + (1 - st.t) * 0.08, st.lane); st.ob.rot[0] -= dt * 10; }
      }
      o.onUpdate?.(s, g, dt);
    },
    onWarn: (g, st, s) => {
      st.u = (s.u || 0) + s.warn / s.span; st.pos = spot(st.u, st.lane);
      st.mark = S.prop(g, 'warn' + st.n, 'k_warn', st.pos, [lane, 0.1, lane], { data: { color: o.color || '#ff5a28' } });
      st.ob = S.prop(g, 'ob' + st.n, Array.isArray(model) ? model[st.n % model.length] : model, st.pos, size, { data: { ...(o.data || {}) } });
      if (kind === 'fall') st.ob.pos = [st.pos[0], st.pos[1] + 9, st.pos[2]];
      live.push(st); if (live.length > 6) { const old = live.shift(); old.fire?.stop(); g.removeProp(old.ob); g.removeProp(old.mark); }
      if (o.warnFx) g.fx(o.warnFx, { pos: st.pos, scale: 1.5 }); o.onWarn?.(g, st, s);
    },
    onHit: (g, st, s) => { g.fx(o.fx || 'hit', { pos: p.chest }); p.play('hit', { dur: 0.4 }); if (kind !== 'fire') st.ob.smash(); o.onHit?.(g, st, s); },
    onDodge: (g, st, s) => { if (kind !== 'block') g.fx(o.fx || (kind === 'fire' ? 'fire_burst' : 'dust'), { pos: st.pos, scale: 1.2 }); o.onDodge?.(g, st, s); },
  }));
  for (const st of live) { st.fire?.stop(); g.removeProp(st.ob); g.removeProp(st.mark); }
  p.roll = 0; tr.end(); p.stance = was; return r;
}

// Balance while moving along a path.
export async function balanceOn(g, path, o = {}) {
  const p = o.actor || g.player; await S.go(g, p, path[0], { max: 3 });
  const tr = S.track(g, p, path, { flat: o.flat, yaw: o.yaw }), was = p.stance; p.pose(o.pose || 'balance');
  const r = await S.staged(g, S.litCam(o.cam || (() => S.chase(g, p, { side: p.h * 0.6, back: p.h * 2, up: p.h * 1.05, ahead: 3 })), o), () => g.games.balance({ dur: 8, ...o, onUpdate: (s, g, dt) => { tr(s.p, dt, s.x * 0.3); p.roll = -s.x * 0.25; o.onUpdate?.(s, g, dt); } }));
  tr(1); tr.end(); p.roll = 0; p.stance = was; return r;
}

// Catch things in the world, sliding sideways from where the hero stands.
export async function catchHere(g, model, o = {}) {
  const p = g.player, c = [...p.pos], yaw = S.facingOf(p), span = o.span ?? 2.4, pool = [], mode = p.mode;
  model ||= 'k_heart'; p.yaw = yaw; p.mode = 'fixed';
  const r = await S.staged(g, S.litCam(o.cam || (() => g.cam.shot({ from: S.safeCam(g, p.chest, S.offset(c, yaw, 0, p.h * 1.3, span * 1.9 + 1.5)), at: S.offset(c, yaw, 0, p.h * 1.25, 0), fov: 50, blend: 0.5 })), o), () => T.catcher(g, {
    ...o, world: true, onCatch: (g, n, s) => { p.play('hop', { dur: 0.4 }); g.fx('sparkle', { pos: p.eye }); o.onCatch?.(g, n, s); }, onUpdate: (s, g, dt) => {
      const q = S.offset(c, yaw, -s.x * span, 0, 0); p.speed = Math.hypot(q[0] - p.pos[0], q[2] - p.pos[2]) / Math.max(dt, 1e-3); p.pos = q;
      s.items.forEach((it, i) => { const pr = pool[i] ||= S.prop(g, 'fall' + i, model, c, o.size || [0.4, 0.4, 0.4], { data: o.data }); pr.visible = true; pr.pos = S.offset(c, yaw, -it.x * span, p.h * 0.6 + it.y * (o.drop ?? 3.5), 0.3); pr.rot[1] += dt * 4; }); for (let i = s.items.length; i < pool.length; i++) pool[i].visible = false;
      o.onUpdate?.(s, g, dt);
    } }));
  pool.forEach(pr => g.removeProp(pr)); p.mode = mode; p.speed = 0; return r;
}

// ------------------------------------------------------------------ toys that happen in the world
const tmp = (g, model, at, size, o) => S.prop(g, 'w' + g.seq++, model, at, size, o);
// Where the hero's hands work, clear of a broad belly.
export const hands = (a, fwd = 0.32, up = 0.55) => a.at(0, a.h * up, a.h * fwd + (a.info.build === 'ogre' ? a.h * 0.1 : 0));

// Cook food in a pan at `at`. { kind: 'egg'|'fish'|'meat'|'cake', n, pan: false }
export async function fry(g, at, o = {}) {
  const c = g.pos(at), n = o.n || 3, p = g.player, yaw = S.heading(c, p.pos), s = o.size || 0.2, R = s * (n > 1 ? 1.5 : 0.9);
  const pan = o.pan === false ? null : tmp(g, 'k_pan', c, [R * 2, 0.1, R * 2], { yaw: yaw + 0.8, data: { legs: o.legs } });
  // laid out left to right as the camera sees them
  const camYaw = yaw + (o.ang ?? 1.6);
  const spots = Array.from({ length: n }, (_, i) => S.offset(c, camYaw, (n > 1 ? (i / (n - 1) - 0.5) : 0) * -R * 1.25, 0.03, (i % 2 ? 0.3 : -0.2) * R * (n > 2 ? 1 : 0)));
  const food = spots.map(q => tmp(g, 'k_food', q, [s, s, s], { yaw: camYaw, data: { kind: o.kind || 'egg' } }));
  if (o.cam !== false) S.camThing(g, c, { d: o.d ?? R * 5.5, yaw: camYaw, el: o.el ?? 0.75, zoom: o.zoom, light: o.light, subject: o.subject });
  const steam = g.emit('steam', { pos: c, scale: 0.25 });
  const r = await T.cook(g, { ...o, n, world: spots, onUpdate: (st, g, dt) => { st.items.forEach((it, i) => { const f = food[i], fin = it.side >= (st.sides || o.sides || 2); f.state = fin ? 0.75 : Math.max(it.v, it.side ? 0.4 : 0); f.data.pop = it.pop; f.data.ready = !fin && it.v >= st.lo && it.v <= st.hi; f.data.burnt = it.burnt > 0; }); o.onUpdate?.(st, g, dt); },
    onFlip: (g, i, side, ok) => { g.fx(ok ? 'smoke_puff' : 'snuff', { pos: spots[i], scale: 0.4 }); p.play('use', { dur: 0.4, upper: true }); o.onFlip?.(g, i, side, ok); } });
  steam.stop();
  const clear = () => { for (const f of [...food, pan]) if (f) g.removeProp(f); };
  if (!o.keep) clear();
  return { ...r, food, pan, clear };
}
// Pour a visible stream from `from` onto `to`. With `vessel: [w, h]` a container fills at `to`.
export async function pourIn(g, from, to, o = {}) {
  const a = g.pos(from), b = g.pos(to), color = o.color || '#5a3a20';
  const v = o.vessel ? tmp(g, 'k_vessel', b, [o.vessel[0], o.vessel[1], o.vessel[0]], { data: { color, glass: o.glass, mat: o.mat } }) : null;
  const st = tmp(g, 'k_stream', v ? [b[0], b[1] + o.vessel[1] * 0.5, b[2]] : b, [0.2, a[1] - b[1], 0.2], { data: { from: a, color, r: o.r || 0.06, pool: o.pool || 0, clear: o.clear } });
  if (v && o.cam !== false) S.camThing(g, [b[0], b[1] + o.vessel[1] * 0.6, b[2]], { d: o.vessel[1] * 4.5, ang: o.ang ?? 0.7, el: 0.45, zoom: o.zoom, light: o.light, subject: o.subject });
  const r = await T.pour(g, { ...o, world: true, onUpdate: (s, g, dt) => { st.state = s.flow; st.data.fill = Math.min(1, (s.r + s.v) / (s.rounds || 1)); if (v) { v.state = s.v; v.data.goal = s.goal; } o.onUpdate?.(s, g, dt); } });
  g.removeProp(st); if (v && !o.keep) g.removeProp(v);
  return { ...r, vessel: v };
}
// Paint strokes onto a board in the world. `at` is the bottom centre, `yaw` the way it faces; pts in 0..1.
export async function paintOn(g, at, yaw, pts, o = {}) {
  const c = g.pos(at), [w, h] = o.size || [1.1, 1];
  const b = tmp(g, 'k_paint', c, [w, h, 0.05], { yaw, data: { pts, color: o.color || '#7aa83a', fill: o.fill, face: o.face, board: o.board, bg: o.bg } });
  // u runs to the viewer's right, which is -right in the board's frame
  const world = pts.map(([u, v]) => S.offset(c, yaw, -(u - 0.5) * w, v * h, 0.02)), mid = S.offset(c, yaw, 0, h / 2, 0);
  if (o.cam !== false) g.cam.shot({ from: S.offset(mid, yaw + (o.ang ?? 0.35), 0, 0.15, Math.max(w, h) * 2.3), at: mid, fov: 42, blend: 0.4, focus: Math.max(w, h) * 2.3, light: o.light, subject: o.subject });
  const r = await T.trace(g, { sound: 'scrub', ...o, world, painted: true, reach: true, onPoint: (g, k, s) => { b.state = k + 1; g.fx('goo', { pos: world[k], scale: 0.3, color: o.color }); o.onPoint?.(g, k, s); } });
  b.state = pts.length; if (g.player) g.player.reach = {};
  return { ...r, board: b };
}
// Peel an onion held in front of the hero, layer by layer.
export async function peel(g, o = {}) {
  const p = g.player, n = o.n || 6, s = o.size || 0.4, c = o.at ? g.pos(o.at) : hands(p, 0.34, 0.7);
  const on = tmp(g, 'k_onion', c, [s, s, s], { data: { n, held: true } });
  p.reach = { handL: S.offset(c, p.yaw, -s * 0.3, -s * 0.6, -s * 0.2) };
  if (o.cam !== false) S.camThing(g, S.mix3(c, p.eye, 0.1), { d: s * 5, yaw: p.yaw, ang: o.ang ?? 0.7, el: 0.15, zoom: o.zoom, light: o.light, subject: o.subject });
  const r = await T.pluck(g, { sound: 'cloth', button: 'Peel', text: 'Peel a layer with {use} when the marker lights', ...o, n, world: c, edge: S.offset(c, p.yaw + (o.ang ?? 0.7), s * 0.6, 0, 0), body: false,
    onPluck: (g, k, st) => { on.state = k; on.rot[1] += 0.8; p.reach = { ...p.reach, handR: S.offset(c, p.yaw, s * (k % 2 ? 1.3 : 0.7), -s * 0.1, -s * 0.2) }; o.onPluck?.(g, k, st); } });
  on.state = n; p.reach = {}; if (!o.keep) g.removeProp(on);
  return { ...r, onion: on };
}
// Pluck petals from a real flower head at `at`.
export async function petals(g, at, o = {}) {
  const p = g.player, n = o.n || 9, s = o.size || 0.4, c = at ? g.pos(at) : hands(p, 0.3, 0.7), yaw = o.yaw ?? p.yaw + (o.ang ?? 0.5);
  const f = tmp(g, 'k_flower', c, [s, s, s], { yaw, data: { n, gone: [], color: o.color, center: o.center, stem: o.stem } });
  const head = [c[0], c[1] + (o.stem || 0), c[2]];
  if (!at) p.reach = { handL: [head[0], head[1] - s * 0.5, head[2]] };
  if (o.cam !== false) S.camThing(g, head, { d: s * 3.4, yaw, el: 0.1, zoom: o.zoom, light: o.light, subject: o.subject });
  const r = await T.pluck(g, { ...o, n, world: head, edge: S.offset(head, yaw, -s / 2, 0, 0), body: false, onPluck: (g, k, st, i) => { f.data.gone = [...f.data.gone, i]; g.fx('petals', { pos: head, scale: 0.4 }); o.onPluck?.(g, k, st, i); } });
  f.data.gone = Array.from({ length: n }, (_, i) => i); p.reach = {}; if (!o.keep) g.removeProp(f);
  return { ...r, flower: f };
}
// Blow up something in the hero's hands. Returns the prop.
export async function inflate(g, kind, o = {}) {
  const p = g.player, s = o.size || 0.5, c = o.at ? g.pos(o.at) : S.offset(p.eye, p.yaw, 0, -p.h * 0.12, p.h * 0.3);
  const b = tmp(g, 'k_balloon', c, [s, s, s], { yaw: p.yaw, state: 0.2, data: { kind, color: o.color } });
  let base = 0.2; const rounds = o.rounds || 2;
  if (o.cam !== false) S.camWork(g, p, { on: c, ang: o.ang ?? 1.1, zoom: o.zoom ?? 0.8, light: o.light, subject: o.subject });
  const r = await g.games.charge({ text: 'Hold {use} to blow, let go in the green', label: 'Air', button: 'Blow', sound: 'squeak', ...o, rounds, fit: false,
    onUpdate: (st, g, dt) => { b.state = S.follow(b.state, base + st.v * 0.8 / rounds, 10, dt); o.onUpdate?.(st, g, dt); },
    onRound: (g, i, q) => { base = 0.2 + 0.8 * (i + 1) / rounds; p.play('blow', { dur: 0.6 }); o.onRound?.(g, i, q); } });
  b.state = 1; return { ...r, balloon: b };
}
// Call and response with notes rising from whoever sings.
export function duet(g, caller, o = {}) {
  const A = g.actor(caller), B = g.actor(o.answer) || g.player, cols = ['#f6c945', '#a8d04a', '#7cc8ff', '#ff9a8a'];
  return T.echo(g, { ...o, onNote: (g, k, mode, s) => {
    const who = mode === 'show' ? A : B, e = who.eye, sz = Math.max(0.12, who.headSize * 0.6);
    const n = tmp(g, 'k_note', [e[0], e[1] + sz, e[2]], [sz, sz, sz], { data: { color: cols[k] } });
    n.to({ pos: [e[0] + (k - 1) * sz * 2, e[1] + sz * (4 + k * 2), e[2]] }, 1.3, 'out').then(() => g.removeProp(n));
    if (!who.act) who.play(o.clip || 'hop', { dur: 0.4 });
    o.onNote?.(g, k, mode, s);
  } });
}
// Turn a real wheel or spin a prop. `target` is a prop (state follows the angle) or a point for a new wheel.
export async function wind(g, target, o = {}) {
  const made = !target?.rot, w = made ? tmp(g, 'k_wheel', target, [o.size || 0.6, 0, 0], { yaw: g.player.yaw + Math.PI }) : target, s0 = w.state;
  const r = await T.crank(g, { ...o, world: true, onUpdate: (s, g, dt) => { if (made) w.state = s.shown; else if (o.spin) w.rot[o.spin === true ? 1 : 'xyz'.indexOf(o.spin)] = s.shown; else w.state = s0 + ((o.to ?? 1) - s0) * s.p; o.onUpdate?.(s, g, dt); } });
  if (made) g.removeProp(w); else if (!o.spin) w.state = o.to ?? 1;
  return r;
}
// Scrub something away in the world: a stain shrinks, or `prop` follows progress.
export async function wipe(g, at, o = {}) {
  const c = g.pos(at), d = o.prop || tmp(g, 'k_dust', c, [1, 0.2, 1], { data: { color: o.stain } });
  const r = await T.scrub(g, { ...o, world: true, reach: o.reach ?? (c[1] - g.player.pos[1] > 0.5 ? c : undefined), onUpdate: (s, g, dt) => { d.state = s.p; o.onUpdate?.(s, g, dt); }, onStroke: (g, n, s) => { if (n % 3 === 0) g.fx(o.fx || 'dust', { pos: c, scale: 0.6 }); o.onStroke?.(g, n, s); } });
  if (!o.prop) g.removeProp(d); return r;
}

// Throw at targets from where the hero stands.
export function throwAt(g, targets, o = {}) {
  const p = g.player, c = targets.map(t => g.pos(Array.isArray(t) || typeof t === "string" || t.who ? t : t.at)).reduce((a, b) => a.map((v, i) => v + b[i] / targets.length), [0, 0, 0]);
  p.turn(c, true);
  const spread = Math.max(...targets.map(t => S.dist(g.pos(Array.isArray(t) || typeof t === "string" || t.who ? t : t.at), c)));
  const cam = o.cam || { from: S.safeCam(g, p.eye, p.at(p.h * 0.5, p.h * 1.15 + spread * 0.15, -p.h * 1.3 - spread * 0.4)), at: c, fov: 52 };
  return g.games.aim({ targets, cam, ...o });
}

// A brawl with foes arriving in a ring around a centre. waves: [{ knight: 3 }, { foes: {...}, text, start, end, until, who, hp }]
// Newcomers come in from out of view, or from `o.from` points, or drop from above with `o.drop`.
export function brawl(g, text, centre, waves, o = {}) {
  const r = o.r ?? 8, c0 = g.pos(centre), c = S.ground(g, c0[0], c0[2], c0[1]);
  const W = waves.map((w, i) => { const F = w.foes || w; return { text: w.text || text, start: w.start, end: w.end, until: w.until, foes: Array.isArray(F) ? F : Object.entries(F).filter(([k]) => typeof F[k] === 'number' && k !== 'hp').map(([type, n], k) => ({ type, n, at: S.around(g, centre, r, n, i + k * 1.3), hp: w.hp || o.hp, ...(w.who ? { who: w.who } : {}), ...(o.foe?.[type] || {}) })) }; });
  const { foe, r: _r, hp, from, drop, ...rest } = o;
  delete g.sys.spawn; delete g.sys.reset; const spawn = g.sys.spawn, reset = g.sys.reset, done = () => { delete g.sys.spawn; delete g.sys.reset; }; let n = 0;
  g.sys.reset = function () { done(); return reset.call(this); };
  const entry = at => {
    if (from) { const p = g.pos(from[n++ % from.length]), a = n * 2.4; return S.ground(g, p[0] + Math.sin(a) * 1.2, p[2] + Math.cos(a) * 1.2, p[1]); }
    const p = g.pos(at), y0 = S.heading(c, p);
    for (const d of [r, r + 4, r + 8]) for (const k of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, 3.1]) {
      const q = S.offset(c, y0 + k, 0, 0, d), e = S.ground(g, q[0], q[2], c[1]);
      if (!S.inView(g, [e[0], e[1] + 1, e[2]]) && !g.world.push([...e], 0.5) && g.world.walkable(c, e, 0.4)) return e;
    }
    return p;
  };
  g.sys.spawn = function (d, i) {
    if (d.actor || d.type === 'ally' || d.side === 'hero') return spawn.call(this, d, i);
    const a = spawn.call(this, { ...d, at: drop ? d.at : entry(d.at) }, i);
    if (drop) { const to = [...a.pos], brain = a.brain; a.brain = null; a.place([to[0], to[1] + drop, to[2]]); a.mode = 'fixed'; g.arc(a, to, 0.6, { height: 0, walk: true, ease: 'in' }).then(() => { a.brain = brain; g.fx('dust', { pos: to }); }); }
    else if (S.inView(g, a.chest)) g.fx('dust', { pos: a.pos, scale: 2 });
    return a;
  };
  return g.brawl({ text, waves: W, ...rest }).finally(done);
}

// Sing or dance along while lines play. Notes follow the tempo of `o.music` or the cue already playing.
export async function perform(g, spec, o = {}) {
  const list = S.ids(g, spec), len = list.reduce((a, id) => a + g.lengthOf(g.lines[id]) + 0.3, 0), beat_ = onBeat(g, { bpm: 120, ...o }), sung = o.song ?? SONG[g.chapter?.id];
  // A song in another tempo carries its own accompaniment; the cue underneath keeps its own speed.
  if (sung && sung !== beat_.bpm) { if (beat_.music) g.music(beat_.music, { energy: 0.8 }); beat_.music = undefined; beat_.bpm = sung; }
  const bpm = beat_.bpm;
  const every = bpm < 90 ? 2 : 4, b = S.banter(g, list, { gap: 0.25, on: o.on });
  const who = g.actor(o.actor) || g.player, moves = o.moves || ['clap', 'hop', 'fist_pump', 'spin'];
  const r = await g.games.rhythm({ bpm, beats: Math.max(8, Math.min(o.max || 64, Math.floor((len - 1.5) * bpm / 60))), actions: ['hit', 'use', 'jump'], labels: { hit: 'Step', use: 'Clap', jump: 'Hop' }, sound: 'drum', fit: false, ...o, ...beat_,
    onBeat: (g, i, hit) => { if (who && o.moves !== false) { if (hit) { g.fx('notes', { pos: who.eye, scale: 0.6 }); if (i % every === 0 && !who.act) who.play(moves[(i / every) % moves.length], { dur: 0.8, upper: true }); } else if (!who.act) who.play('stagger', { dur: 0.5 }); } o.onBeat?.(g, i, hit); } });
  await b.wait(o.tail ?? 30); return r;
}

// Two actors kiss.
export async function kiss(g, a, b, o = {}) {
  S.face(a, b); const m = S.mid(g, a, b), d = o.gap ?? 0.9, yaw = S.heading(a.pos, b.pos);
  const A = S.offset(m, yaw, 0, 0, -d / 2), B = S.offset(m, yaw, 0, 0, d / 2);
  if (S.flat(a.pos, A) > 0.15) await Promise.all([S.go(g, a, A, { max: 2, direct: true }), S.go(g, b, B, { max: 2, direct: true })]);
  a.turn(yaw, true); b.turn(yaw + Math.PI, true);
  a.emote('love'); b.emote('love'); a.play('kiss'); b.play('kiss');
  await g.wait(0.9); g.sound('kiss'); g.fx('sparkle', { pos: S.mix3(a.eye, b.eye, 0.5) }); await g.wait(o.hold ?? 1.4);
}

// Enter through a door prop.
export async function enter(g, a, door, to) { await S.swing(g, door, 1, 0.5); await S.go(g, a, to, { max: 4, direct: true }); }

// Little reactions.
export const react = (a, face, clip) => { a.emote(face); if (clip) return a.play(clip); };
export function poof(g, at, sound = 'poof') { burst(g, 'poof', at, sound); }
export function say(g, id, o) { return g.say(id, o); }
export const all = (list, fn) => Promise.all(list.map(fn));
// Place a pair facing each other across a mark.
export function pair(g, a, b, at, gap = 2.6) { S.warp(g, a, rel(g, at, -gap / 2, 0)); S.warp(g, b, rel(g, at, gap / 2, 0)); S.face(a, b); }
// The same, on foot.
export async function gather(g, a, b, at, gap = 2.6) { await Promise.all([S.go(g, a, rel(g, at, -gap / 2, 0), { max: 4, speed: 3 }), S.go(g, b, rel(g, at, gap / 2, 0), { max: 4, speed: 3 })]); S.face(a, b, false); }
// Bring companions close if they lag.
export function regroup(g, ...list) { return Promise.all(list.flat().map(async (a, i) => { if (!a || a.distTo(g.player) <= 6) return; const to = S.freeSpot(g, g.player, 2.2, i % 2 ? -1.2 : 1.2); if (a.distTo(g.player) > 25) S.warp(g, a, to); else await S.go(g, a, to, { run: true, max: 4 }); })); }
// Conversation where the hero and a partner step together first.
export async function converse(g, other, spec, o = {}) {
  const p = g.player, b = g.actor(other);
  if (b) await S.approach(g, p, b, o.gap ?? 2.8);
  await S.chat(g, spec, { turn: true, ...o });
  if (b) S.unface(p, b);
}
