// Ready-made beats built on the staging kit and the toys.
import * as S from './stage.js';
import * as T from './toys.js';

const { rel, G, P, camOn, staged, go, quip, impact, burst } = S;

// Walk up to something, use it, then play an activity from a fixed camera.
// act(g, at, 'Brush teeth', g => scrub(g, {...}), { text, pose, anim, stand, face, cam, ang, d })
export async function act(g, at, label, fn, o = {}) {
  const p = g.player;
  if (label) await g.use(at, label, { text: o.text, r: o.r, anim: o.tap, hint: o.hint });
  if (o.stand) await S.stepTo(g, o.stand, { max: 2.5 });
  const target = o.face ?? at;
  if (target != null && p.distTo(target) > 0.2) p.turn(g.pos(target));
  await o.before?.(g);
  const was = p.stance; if (o.pose) p.pose(o.pose); if (o.anim) p.play(o.anim);
  const cam = o.cam === false ? null : o.cam || (() => camOn(g, p, { ang: o.ang ?? 0.9, d: o.d ?? p.h * 2.8, up: o.up ?? p.h * 0.85, blend: 0.5, fov: 45 }));
  const r = await staged(g, cam, fn);
  if (o.pose) p.stance = was;
  p.turn(null);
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
  f.rest = () => { const r = list.slice(i); i = list.length; return r.length ? S.talk(g, r, { cam: o.cam }) : g.wait(0); };
  f.flush = () => { while (i < list.length) quip(g, list[i++]); };
  return f;
}
// Wait for queued quips to finish.
export async function heard(g, max = 10) { await g.wait(0.05); await g.until(() => !g.line && !(g._quips?.gen === g.gen && g._quips.busy), g.quick ? 2 : max); }

// Creep along a path while a watcher glances back.
export async function sneakUp(g, path, watcher, o = {}) {
  const p = g.player, w = g.actor(watcher), y0 = w?.yaw ?? 0;
  await go(g, p, path[0], { max: 3 });
  const tr = S.track(g, p, path); const was = p.stance; p.pose(o.pose || 'sneak');
  const r = await staged(g, o.cam || (() => S.chase(g, p, { side: 1.2, up: p.h * 1.4, back: p.h * 3.2, ahead: 5 })), () => T.creep(g, {
    ...o, onUpdate: (s, g, dt) => { tr(s.p, dt); o.onUpdate?.(s, g, dt); },
    onPhase: (g, ph, s) => { if (w) { if (ph === 'free') { w.turn(y0); w.look(null); } else { w.look(p); if (ph === 'watch') w.turn(p); } } o.onPhase?.(g, ph, s); },
  }));
  tr.end(); p.stance = was; if (w) { w.turn(y0); w.look(null); }
  return r;
}

// Dodge in three lanes while travelling a path.
export async function dodgeRun(g, path, o = {}) {
  const p = o.actor || g.player, tr = S.track(g, p, path, { flat: o.flat }), was = p.stance, lane = o.lane ?? 1.6;
  p.pose(o.pose || 'run');
  const r = await staged(g, o.cam || (() => S.chase(g, p, { back: o.back ?? p.h * 3.4, up: o.up ?? p.h * 1.8, ahead: 6 })), () => T.evade(g, {
    ...o, onUpdate: (s, g, dt) => { s.u = Math.min(1, (s.u || 0) + dt / ((o.count || 8) * (o.gap || 1.3) + 1.5)); tr(s.u, dt, s.x * lane); o.onUpdate?.(s, g, dt); },
    onWarn: (g, st, s) => { const at = p.at(st.lane * lane - s.x * lane, 0, o.ahead ?? 4); st.pos = at; g.fx(o.warnFx || 'dust', { pos: at, scale: 1.5 }); o.onWarn?.(g, st, s); },
    onHit: (g, st, s) => { g.fx(o.fx || 'hit', { pos: p.chest }); o.onHit?.(g, st, s); },
    onDodge: (g, st, s) => { g.fx(o.fx || 'dust', { pos: p.at((st.lane - s.x) * lane, 0.5, 0.5), scale: 1.4 }); o.onDodge?.(g, st, s); },
  }));
  tr.end(); p.stance = was; return r;
}

// Balance while moving along a path.
export async function balanceOn(g, path, o = {}) {
  const p = o.actor || g.player; await go(g, p, path[0], { max: 3 });
  const tr = S.track(g, p, path, { flat: o.flat }), was = p.stance; p.pose(o.pose || 'balance');
  const r = await staged(g, o.cam || (() => S.chase(g, p, { back: p.h * 3.5, up: p.h * 1.6, ahead: 5 })), () => g.games.balance({ dur: 8, ...o, onUpdate: (s, g, dt) => { tr(s.p, dt, s.x * 0.3); p.roll = -s.x * 0.25; o.onUpdate?.(s, g, dt); } }));
  tr(1); tr.end(); p.roll = 0; p.stance = was; return r;
}

// Catch things in the world, sliding sideways from where the hero stands.
export async function catchHere(g, model, o = {}) {
  const p = g.player, c = [...p.pos], yaw = p.yaw, span = o.span ?? 3, pool = [];
  p.mode = 'fixed';
  const r = await staged(g, () => g.cam.shot({ from: S.offset(c, yaw, 0, p.h * 1.6, span * 2.4 + 3), at: S.offset(c, yaw, 0, p.h * 1.3, 0), fov: 50, blend: 0.5 }), () => T.catcher(g, {
    ...o, world: !!model, onUpdate: (s, g, dt) => {
      const q = S.offset(c, yaw, -s.x * span, 0, 0); p.speed = Math.hypot(q[0] - p.pos[0], q[2] - p.pos[2]) / Math.max(dt, 1e-3); p.pos = q;
      if (model) { s.items.forEach((it, i) => { const pr = pool[i] ||= S.prop(g, 'fall' + i, model, c, o.size || [0.4, 0.4, 0.4]); pr.visible = true; pr.pos = S.offset(c, yaw, -it.x * span, p.h * 0.6 + it.y * (o.drop ?? 5), 0.3); pr.rot[1] += dt * 4; }); for (let i = s.items.length; i < pool.length; i++) pool[i].visible = false; }
      o.onUpdate?.(s, g, dt);
    } }));
  pool.forEach(pr => g.removeProp(pr)); p.mode = 'walk'; p.speed = 0; return r;
}

// Throw at targets from where the hero stands.
export function throwAt(g, targets, o = {}) {
  const p = g.player, c = targets.map(t => g.pos(Array.isArray(t) || typeof t === "string" || t.who ? t : t.at)).reduce((a, b) => a.map((v, i) => v + b[i] / targets.length), [0, 0, 0]);
  p.turn(c, true);
  const spread = Math.max(...targets.map(t => S.dist(g.pos(Array.isArray(t) || typeof t === "string" || t.who ? t : t.at), c)));
  const cam = o.cam || { from: S.safeCam(g, p.eye, p.at(1.2, p.h * 1.3 + spread * 0.2, -3 - spread * 0.5)), at: c, fov: 55 };
  return g.games.aim({ targets, cam, ...o });
}

// A brawl with foes arriving in a ring around a centre.
export function brawl(g, text, centre, waves, o = {}) {
  const r = o.r ?? 8;
  const W = waves.map((w, i) => ({ text: w.text || text, start: w.start, end: w.end, foes: Object.entries(w.foes || w).filter(([k]) => typeof (w.foes || w)[k] === 'number').map(([type, n], k) => ({ type, n, at: S.around(g, centre, r, n, i + k * 1.3), hp: w.hp || o.hp })) }));
  return g.brawl({ text, waves: W, ...o });
}

// Sing or dance along while lines play.
export async function perform(g, spec, o = {}) {
  const list = S.ids(g, spec), len = list.reduce((a, id) => a + g.lengthOf(g.lines[id]) + 0.3, 0), bpm = o.bpm || 120;
  const b = S.banter(g, list, { gap: 0.25, on: o.on });
  const r = await g.games.rhythm({ bpm, beats: Math.max(8, Math.min(o.max || 40, Math.floor(len * bpm / 60))), actions: ['hit', 'use', 'jump'], labels: { hit: 'Step', use: 'Clap', jump: 'Hop' }, sound: 'drum', ...o });
  await b.wait(o.tail ?? 30); return r;
}

// Two actors kiss.
export async function kiss(g, a, b, o = {}) {
  S.face(a, b); const m = S.mid(g, a, b), d = o.gap ?? 0.9, yaw = S.heading(a.pos, b.pos);
  a.place(S.offset(m, yaw, 0, 0, -d / 2), yaw); b.place(S.offset(m, yaw, 0, 0, d / 2), yaw + Math.PI);
  a.emote('love'); b.emote('love'); a.play('kiss'); b.play('kiss');
  await g.wait(0.9); g.sound('kiss'); g.fx('sparkle', { pos: S.mix3(a.eye, b.eye, 0.5) }); await g.wait(o.hold ?? 1.4);
}

// Enter through a door prop.
export async function enter(g, a, door, to) { await S.swing(g, door, 1, 0.5); await go(g, a, to, { max: 4, direct: true }); }

// Little reactions.
export const react = (a, face, clip) => { a.emote(face); if (clip) return a.play(clip); };
export function poof(g, at, sound = 'poof') { burst(g, 'poof', at, sound); }
export function say(g, id, o) { return g.say(id, o); }
export const all = (list, fn) => Promise.all(list.map(fn));
// Place a pair facing each other across a mark.
export function pair(g, a, b, at, gap = 2.6) { a.place(rel(g, at, -gap / 2, 0)); b.place(rel(g, at, gap / 2, 0)); S.face(a, b); }
// Bring companions close if they lag.
export function regroup(g, ...list) { list.flat().forEach((a, i) => { if (a && a.distTo(g.player) > 6) a.place(rel(g, g.player, i % 2 ? -1.8 : 1.8, 0.5)); }); }
// Conversation where the hero and a partner step together first.
export async function converse(g, other, spec, o = {}) {
  const p = g.player, b = g.actor(other);
  if (b) { b.follow(null); b.stop(); if (b.mode === 'walk' && b.distTo(p) > (o.gap ?? 3) + 1.5) { if (b.distTo(p) > 12) b.place(rel(g, p, 0.8, o.gap ?? 2.8)); else await go(g, b, G(g, S.mix3(p.pos, b.pos, (o.gap ?? 2.8) / b.distTo(p))), { max: 3, run: true }); } if (b.mode === 'walk') S.face(p, b, false); }
  await S.chat(g, spec, { turn: true, ...o });
  if (b) S.unface(p, b);
}
