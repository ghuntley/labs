// Staging helpers shared by the act 3 chapters.
import { TUNE } from './tuning.js';
import { approach, clamp, damp, dampAngle, dist, dist2, local, madd, mix3, norm, sub, turnTo, wrap, yawTo } from '../../core/util.js';
import { heard, frame, settle, eyeOf, talk, arc, fitTall, isTall, halfWide, openTo } from './director.js';

export { TUNE, heard, frame, talk, eyeOf, arc, isTall, halfWide, openTo };
export const CREW = ['neo', 'morpheus', 'trinity', 'cypher', 'apoc', 'switch', 'mouse'];
// Costumes inside the Matrix before and after the coats are shed, and aboard the ship.
export const COAT = { neo: 'neo:black', morpheus: 'morpheus:coat', trinity: 'trinity:dress', cypher: 'cypher:coat', apoc: 'apoc:coat', switch: 'switch:white', mouse: 'mouse:coat' };
export const SHED = { ...COAT, morpheus: 'morpheus:suit', trinity: 'trinity:assault' };
export const SHIP = Object.fromEntries([...CREW, 'tank', 'dozer'].map(c => [c, c + ':ship']));
export const castOf = (table, ids = Object.keys(table)) => ids.map(i => table[i]);

export const CAM_IN = { dist: TUNE.interiorCamDistM, shoulder: TUNE.interiorCamShoulderM };
const dress = (cast, o) => (cast.startsWith('neo') && o.glasses === undefined ? { ...o, glasses: false } : o);

/** Seconds, shortened under test. */
export const sec = (g, s) => (g.quick ? Math.min(s, 0.3) : s);
export const pause = (g, s) => g.wait(sec(g, s));
/** Forgiveness multiplier: >1 on story difficulty and after repeated failures. */
export function ease(g) {
  let k = TUNE.ease[g.difficulty] ?? 1;
  if (TUNE.on.adaptive && g.difficulty < 2) k *= 1 + Math.min(0.3, (g.btrFails?.[g.beat] || 0) * 0.1);
  return k;
}
export function fail(g, why) { (g.btrFails ||= {})[g.beat] = (g.btrFails[g.beat] || 0) + 1; return g.fail(why); }

export function hero(g, cast, at, o = {}) {
  const inside = g.setDef?.env?.interior;
  const a = g.hero(cast, at, dress(cast, { cam: inside ? CAM_IN : {}, ...o }));
  if (cast.startsWith('neo') && o.glasses === undefined) a.glasses = false;
  return a;
}
export function npc(g, id, cast, at, o = {}) { return g.spawn(id, cast, at, dress(cast, o)); }
/** Spawn several crew members from a costume table: {id: anchor}. */
export function crew(g, table, spots, o = {}) { const out = {}; for (const id in spots) out[id] = npc(g, id, table[id], spots[id], { team: 'hero', ...o, data: { ...(o.data || {}) } }); return out; }

/** A named spot. An anchor wins over an actor of the same name. */
const spot = (g, at) => (typeof at === 'string' && g.actors.has(at) && g.setDef?.anchors?.[at]) || at;
/** Put an actor in a seated or lying pose. */
export function seat(a, at, pose = 'sit', h) {
  a.place(spot(a.g, at)); a.mode = 'fixed'; a.solid = false; a.stopAnim(); a.pose(pose);
  if (h !== undefined) a.data.seat = h; else delete a.data.seat;
  unbend(a);
  return a;
}
/** Bend the torso forward by `rad` (the animator has no lean, so an unarmed aim does it). */
export function bend(a, rad) {
  const k = a.height / 1.8, kneel = a.base === 'kneel', ride = a.base === 'ride', th = rad * 0.6;
  const hip = kneel ? 0.66 * k : ride ? (a.data.seat ?? 0.8) + 0.15 : 1.0 * k, len = (kneel ? 0.62 : 0.66) * k, f0 = kneel ? 0.1 : ride ? 0.2 : 0.05;
  a.aim = { yaw: 0, pitch: -rad, w: 1, rel: true }; a.data.bend = [hip + len * Math.cos(th + 0.1), f0 + len * Math.sin(th + 0.1) * 0.8]; a.data.gestures = false; a.data.fidget = false;
  return a;
}
export function unbend(a) { if (a.data.bend) { delete a.data.bend; delete a.data.gestures; delete a.data.fidget; a.aim = null; } return a; }
export const hasClip = (g, c, alt) => (g.env.clips?.[c] ? c : alt);
export function stand(a, at, pose = 'idle') { unbend(a); a.stopAnim(); a.pose(pose); delete a.data.seat; a.mode = 'ground'; a.solid = true; if (at) a.place(spot(a.g, at)); return a; }
export async function sitDown(g, a, at, pose = 'sit', h) {
  const w = g.where(spot(g, at)); await walk(g, a, local(w.pos, w.yaw ?? a.yaw, 0, 0, 0.6)); a.turn(w.yaw ?? a.yaw);
  a.mode = 'fixed'; a.anim(pose === 'kneel' ? 'kneel_down' : 'sit_down', { hold: true });
  g.leap(a, w.pos, 0.8, { face: false, stay: true });
  await pause(g, 0.9); seat(a, at, pose, h);
}
export async function standUp(g, a, to) {
  a.stopAnim(); a.pose('idle'); delete a.data.seat; a.anim('stand_up');
  const p = to ? g.where(to).pos : a.at(0, 0, 0.45);
  g.leap(a, p, 0.8, { face: false, stay: true });
  await pause(g, 0.9); stand(a); a.place(p);
}
/** Walk that always arrives. */
export function walk(g, a, to, o = {}) {
  if (a.removed) return g.promise(() => {});
  const legs = Array.isArray(to) && (Array.isArray(to[0]) || typeof to[0] === 'string') ? to : [to];
  if (g.quick && !o.keep) { a.place(legs[legs.length - 1], o.yaw); return g.wait(0.05); }
  let d = 0, p = a.pos; for (const l of legs) { const q = g.where(l).pos; d += dist(p, q); p = q; }
  return a.go(to, { timeout: d / (o.speed || (o.run ? 5 : 1.5)) * 1.8 + 4, ...o });
}
export const run = (g, a, to, o = {}) => walk(g, a, to, { ...o, run: true });
export const face = (a, b) => { a.turn(b); b.turn(a); };
export const off = (g, t, r = 0, u = 0, f = 0) => { const w = g.where(t); return [...local(w.pos, w.yaw || 0, r, u, f), w.yaw || 0]; };
export const up = (p, y) => [p[0], p[1] + y, p[2]];
export const has = (g, name) => !!g.setDef?.anchors?.[name];

// ---------------------------------------------------------------- direction
/** Skippable cutscene. A hero taken over during the scene keeps its own follow camera. */
export async function scene(g, fn, o = {}) {
  const before = g.player, opts = g.cam.followOpts;
  let after = null;
  await g.scene(async () => { await fn(g); after = g.cam.followOpts; }, { blend: o.blend ?? TUNE.sceneBlendSec, keepCamera: o.keepCamera });
  g.cam.handheld = 0;
  if (!o.keepCamera && g.player && (g.player !== before || after !== opts || o.cam)) g.cam.follow({ ...(o.cam || after || {}), snap: true });
}
/**
 * Adapt a fixed composition to a narrow screen. `tall` overrides any of its fields there;
 * `fit` keeps a width in metres, or a list of subjects, inside the frame.
 */
function fitted(g, pos, look, o) {
  const { fit, tall, ...rest } = o;
  if (!isTall(g) || (!fit && !tall)) return [pos, look, rest];
  const { pos: P = pos, look: L = look, ...more } = tall || {};
  const out = { ...rest, ...more };
  if (tall?.pos && rest.to && !tall.to) delete out.to;
  if (!fit) return [P, L, out];
  const f0 = out.fov || 40, f = fitTall(g, P, L, f0, fit);
  if (out.to) out.to = { ...out.to, ...(out.to.fov ? { fov: out.to.fov * f.fov / f0 } : {}), ...(out.to.look ? { look: fitTall(g, out.to.pos || P, out.to.look, f0, fit).look } : {}) };
  return [P, f.look, { ...out, fov: f.fov }];
}
export const shot = (g, pos, look, o = {}) => { [pos, look, o] = fitted(g, pos, look, o); return g.cam.shot({ pos, look, fov: 40, ...o, dur: o.dur ? sec(g, o.dur) : 0 }); };
/**
 * Ground point `d` metres along a level view from `pos` toward `yaw`, where a subject appears at `sx`
 * across the frame (-1 left edge, 1 right edge) on any screen.
 */
export function mark(g, pos, yaw, fov, d, sx, y = 0) { const p = local(pos, yaw, sx * halfWide(g, fov) * d, 0, d); p[1] = y; return p; }
/** Shot that drifts toward its subject while the scene continues. */
export function drift(g, pos, look, o = {}) {
  [pos, look, o] = fitted(g, pos, look, o);
  const L = Array.isArray(look) ? look.slice(0, 3) : g.cam.pt(look);
  const to = o.to || { pos: mix3(pos, L, o.push ?? 0.12) };
  return g.cam.shot({ pos, look, fov: 40, linear: true, ...o, to, dur: o.dur || 6 });
}
/** Pull focus to another distance within the current shot. */
export function rack(g, to, s = 0.8) { const f0 = g.cam.focus; return g.tween(sec(g, s), u => { g.cam.focusOverride = f0 + (to - f0) * u; }); }
/** Hand-placed shot that steps aside when a wall or bystander is in the way. */
export function aim(g, pos, look, o = {}) {
  const { skip, spread, ...rest } = o;
  if (rest.tall && isTall(g)) { const { pos: P = pos, look: L = look, ...more } = rest.tall; pos = P; look = L; Object.assign(rest, more); delete rest.tall; }
  const s = settle(g, pos, look, { skip, spread, fov: rest.fov }); return drift(g, s.pos, s.look, { ...rest, fov: s.fov });
}
/** Shot placed in an actor's frame, aimed at the eyes. */
export function around(g, a, r, u, f, o = {}) {
  const e = eyeOf(a), yaw = o.yaw ?? a.yaw;
  const { yaw: _y, dy = -0.1, ...rest } = o;
  return aim(g, local(e, yaw, r, u, f), up(e, dy), { fov: 36, skip: [a], ...rest });
}
/** Choice offered inside a cutscene: ends any skip so the answer is heard. */
export async function ask(g, opts, o = {}) {
  if (g.skipping) { g.skipping = false; g.post.fade = 0.5; g.fadeIn(0.25); }
  const list = opts.map(c => (typeof c === 'string' ? { line: c, value: c } : c));
  const prev = g.ctrl; if (!g.cine) g.control('none');
  const v = await g.choose(list.map(c => ({ text: c.text || g.lineDef(c.line).text, value: c.value })), { limit: o.limit, prompt: o.prompt, key: o.key, auto: o.auto, timeout: o.timeout });
  if (!g.cine) g.control(prev);
  const c = list.find(c => c.value === v);
  if (c?.line && o.say !== false) { o.cover?.(c.line); await say(g, c.line, o.sayOpts); }
  return v;
}
export async function say(g, id, o = {}) {
  if (g.line && o.wait !== false) await heard(g);
  return g.say(id, { gap: g.quick ? 0 : 0.2, ...o });
}
/** Speak lines; speakers absent from the set (or lying in a jack chair) are heard over the phone. */
export async function call(g, ids, o = {}) {
  for (const id of [].concat(ids)) {
    if (typeof id === 'function') { await id(g); continue; }
    if (typeof id === 'number') { await pause(g, id); continue; }
    const l = g.lineDef(id), a = g.speaker(l, {});
    const here = a && a.visible && !a.data.jacked;
    if (o.cover) o.cover(id, here ? a : null, l);
    await say(g, id, here ? { to: o.to } : { radio: true, vo: true });
  }
}
export const radio = (g, id, o = {}) => say(g, id, { radio: true, vo: true, ...o });
export const group = (g, p) => Object.keys(g.lines).filter(k => k.startsWith(p + '.'));
/** Background chatter that stops when `stop()` is called. */
export function chatter(g, ids, o = {}) {
  let on = true;
  g.bg(async () => { for (const id of ids) { if (!on) return; if (typeof id === 'number') await pause(g, id); else await say(g, id, o); } });
  return () => { on = false; };
}
/** Hard cut to another set. */
export async function cut(g, set, o = {}) {
  g.cam.handheld = 0;
  if (o.fade) await g.fadeOut(sec(g, o.fade), o.color);
  await g.stage(set, { fadeIn: o.fade ? sec(g, o.fadeIn ?? 0.4) : 0.01, ...o });
  fresh(g);
}
// Shared sets, lit toward the act 3 footage: less fill and bounce, deeper shadows, and room for the
// per-shot key in view/rig.js. Narrow exposure ranges keep dark corners dark.
const MOOD = {
  'neb-core': { fill: { key: 0.1, rim: 0.3, color: '#e8ecec', rimColor: '#70c8d0' }, key: 0.05, ev: [1.3, 2.7], charLimit: 1.6, practical: 0.6, ambient: { intensity: 0.18, fill: 0.12 }, gi: 0.45, vignette: 0.5, fxShare: 0.3,
    grade: { contrast: 1.22, balance: [0.96, 1.05, 1.0], skin: 0.7, warm: 0, sat: 0.9, teal: 0.9 } },
  lafayette: { vol: { density: 0.005, lights: 0.4 }, fog: { density: 0.002 }, key: 0.065, ev: [-1, 2], charLimit: 1.4, practical: 0.8, fill: { key: 0.08, rim: 0.3 }, ambient: { intensity: 0.2, fill: 0.1 }, gi: 0.5, vignette: 0.5, fxShare: 0.2,
    grade: { contrast: 1.2, teal: 1, strength: 0.8, balance: [0.88, 1.05, 0.98] } },
};
/** Reset per-beat prop data, which survives beat boundaries on the same set. */
export function fresh(g) {
  for (const p of g.props.values()) if (!p.temp) p.data = { ...(g.setDef.props[p.id]?.data || {}) };
  g.btr = {};
  if (!g.setId.startsWith('btr-')) { kit(g, 'btr_guest', 'guest', [0, 0, 0, 0]); const m = MOOD[g.setId]; if (m && g.setDef.view) g.look(g.lookId, m); }
  else if (g.lookOver && Object.keys(g.lookOver).length) g.look(g.setDef.look);
  return g.btr;
}
/** Light the current shot its own way (fields in view/rig.js); `false` leaves it to the room. */
export function lit(g, o) { (g.btr ||= {}).shot = o == null ? null : { cut: g.cam.cuts, o }; }
/** Define a chapter, resetting shared state at the start of every beat. */
export function chapter(def) {
  return { ...def, beats: def.beats.map(b => ({ ...b, async run(g) { fresh(g); await b.run(g); if (g.line) await heard(g); } })) };
}

// ---------------------------------------------------------------- feel
export function sfx(g, name, o = {}) { g.sfx(name, { rate: 1 + g.rand.range(-TUNE.pitchJitter, TUNE.pitchJitter), ...o }); }
export function impact(g, heavy = false, pos) {
  if (TUNE.on.hitStop) g.freeze(heavy ? TUNE.hitStopHeavySec : TUNE.hitStopLightSec);
  g.shake(heavy ? TUNE.shakeHeavy : TUNE.shakeLight);
  if (pos) g.fx(heavy ? 'hit_heavy' : 'hit', { pos });
}
export function slow(g, s = TUNE.slowmoSec, k = TUNE.slowmoScale) { if (TUNE.on.slowmo && !g.quick && !g.skipping) { g.slowmo(k, s, { now: true }); g.sfx('slow_in'); } }
export function glitch(g, k = 0.8, kind) { g.grade({ glitch: k, aberration: k * 0.6 }, true); g.grade({ glitch: 0, aberration: 0 }); g.fx('glitch', { intensity: k, dur: 0.4, kind }); g.sfx('glitch'); }
/** A short tip shown now, unless hints are off. Call after the objective is set. */
export function tip(g, text, s = 6) { if (g.opts.hints !== false) g.hint(text, s); }
export function caption(g, text, s = 2.5) { g.ui.caption = text; g.after(s, () => { if (g.ui.caption === text) g.ui.caption = ''; }); }
export function award(g, n, text) { g.score(n, text); if (text) g.toast(`${text}  +${n}`); g.sfx('objective', { vol: 0.6 }); }
export function secret(g, key, text) { const k = 'btr_' + key; if (!g.carry[k]) { g.carry[k] = true; } g.stats.secrets++; award(g, TUNE.scoreSecret, text); }
export function ring(g, at, every = 2.4, name = 'phone_ring') {
  let t = 0; caption(g, '[phone ringing]');
  return g.every(dt => { if ((t -= dt) <= 0) { t = every; g.sfx(name, { at }); } });
}
/** Scripted gunshot. */
export function fire(g, a, to, o = {}) {
  const from = a.at(0.15, a.eye[1] - a.pos[1] - 0.2, 0.6), dir = norm(sub(to, from));
  g.fx('muzzle', { pos: from, dir, weapon: o.weapon || 'pistol' }); g.fx('tracer', { pos: from, to });
  g.fx('impact', { pos: to, normal: dir.map(v => -v), surface: o.surface || 'plaster' });
  sfx(g, o.sfx || 'pistol', { pos: from, vol: o.vol ?? 0.8 });
  if (o.anim !== false) a.anim(o.anim || 'pistol_fire', { upper: true });
}
export function collapse(g, a, clip = 'collapse') { a.look(null); a.turn(null); a.stop(); a.pose('idle'); a.hold(null); sfx(g, 'body_fall', { pos: a.pos }); return a.anim(clip, { hold: true }); }

/** Nearby characters glance at the player. */
export function notice(g, list, r = TUNE.noticeRadiusM) {
  if (!TUNE.on.idleLife) return () => {};
  let t = 0;
  return g.every(dt => {
    if ((t -= dt) > 0 || !g.player) return; t = 0.4;
    for (const a of list) {
      if (a.removed || a === g.player || a.speaking) continue;
      const near = g.free && a.distTo(g.player) < r && Math.abs(wrap(yawTo(a.pos, g.player.pos) - a.yaw)) < 1.9;
      if (near && !a.lookAt) { a.look(g.player); a.data.glanced = true; } else if (!near && a.data.glanced) { a.look(null); a.data.glanced = false; }
    }
  });
}

// ---------------------------------------------------------------- exploration
/**
 * Main interaction plus optional ones. opts: {key: {at, label, run}}. Resolves when the main one is used.
 * main: {at, label, text, reach}
 */
export async function explore(g, main, opts, o = {}) {
  const left = { ...opts };
  let n = 0;
  for (;;) {
    const keys = Object.keys(left);
    const map = { main: { at: main.at, label: main.label, r: main.r } };
    for (const k of keys) map[k] = { at: left[k].at, label: left[k].label, r: left[k].r };
    const auto = n < (o.auto ?? 1) && keys.length ? keys[0] : 'main';
    const k = await g.interactAny(map, { text: main.text, auto, r: o.r });
    if (k === 'main') return n;
    const it = left[k]; delete left[k]; n++;
    g.player.turn(it.look || it.at);
    await it.run(g);
    g.player.turn(null);
  }
}
/** Optional interaction available alongside another objective. */
export function optional(g, at, label, fn, o = {}) {
  let done = false, shown = false;
  const m = { target: at, label: o.mark ?? label };
  if (o.mark !== false) g.ui.markers.push(m);
  const stop = g.every(() => {
    if (done || !g.player) return;
    const near = g.free && g.player.distTo(at) < (o.r ?? 1.8) && Math.abs(g.player.pos[1] - g.where(at).pos[1]) < 2;
    if (near && (!g.ui.prompt || shown)) {
      g.ui.prompt = { action: 'interact', label }; shown = true;
      if (g.input.consume('interact')) { end(); g.sfx('ui_ok'); g.bg(() => fn(g)); }
    } else if (shown) { shown = false; if (g.ui.prompt?.label === label) g.ui.prompt = null; }
  });
  const end = () => { done = true; stop(); g.ui.markers = g.ui.markers.filter(x => x !== m); if (shown && g.ui.prompt?.label === label) g.ui.prompt = null; };
  return end;
}
/** Lead the player along a route: the guide waits when the player falls behind. */
export async function lead(g, a, route, text, o = {}) {
  g.objective(text, a, { hint: o.hint });
  for (const wp of route) {
    await walk(g, a, wp, { speed: o.speed || 1.8, run: o.run });
    if (a.distTo(g.player) > (o.gap || 6)) {
      a.turn(g.player); a.look(g.player);
      await g.task(() => a.distTo(g.player) < (o.gap || 6) * 0.6, { kind: 'reach', bot: (i, t) => g.botWalk(a, t) });
      a.turn(null); a.look(null);
    }
  }
  await g.reach(a, { text, r: o.r || 2.6 });
}

/**
 * Chase camera: swings in behind the runner toward the current marker whenever the player leaves the
 * camera alone. Layers over whatever assist combat installed.
 */
export function chaseCam(g) {
  const prev = g.cam.assist; let idle = 9;
  g.cam.assist = (cam, a, rdt) => {
    prev?.(cam, a, rdt);
    if (!rdt || !g.free) return;
    const i = g.input; idle = Math.abs(i.lookX) + Math.abs(i.lookY) > 1e-4 ? 0 : idle + rdt;
    if (idle < TUNE.chaseCamIdleSec || a.speed < 2) return;
    const m = g.ui.marker?.target, to = m != null ? g.where(m).pos : null;
    let want = a.yaw;
    if (to && dist2(a.pos, to) > 3) { const y = yawTo(a.pos, to); if (Math.abs(wrap(y - a.yaw)) < 1.2) want = a.yaw + wrap(y - a.yaw) * 0.6; }
    if (Math.abs(wrap(want - cam.yaw)) > 2.4 && !g.auto) return;   // running back toward the lens
    cam.yaw = dampAngle(cam.yaw, want, g.auto ? TUNE.chaseCamRate * 1.8 : TUNE.chaseCamRate, rdt);
  };
  return () => { g.cam.assist = prev; };
}

/**
 * A pack running behind a leader along the leader's own trail. Each runner keeps a lane and a gap and
 * matches the leader's pace, so nobody sprints up and stops dead. `pack` is [[actor, gap, lane], ...].
 * Returns the release.
 */
export function runWith(g, lead, pack) {
  const K = TUNE, W = g.world, trail = [];
  let total = 0, pace = 0, prev = [...lead.pos];
  let low = lead.pos[1];
  const floorAt = p => { const gr = W.ground(p[0], low, p[2], 0.4); if (gr) low = gr.y; return low; };
  const drop = p => { const l = trail[trail.length - 1]; if (l) total += dist2(l, p); trail.push([p[0], floorAt(p), p[2], total]); if (trail.length > 120) trail.shift(); };
  // Lay the trail out behind the leader to begin with.
  for (let d = 8; d > 0; d--) { const p = lead.at(0, 0, -d); if (W.walkable(p, lead.pos, 0.25)) drop(p); }
  drop(lead.pos);
  const along = s => {
    const head = [lead.pos[0], floorAt(lead.pos), lead.pos[2]], last = trail[trail.length - 1], end = total + dist2(last, head);
    let b = [...head, end];
    for (let i = trail.length - 1; i >= 0; i--) {
      const a = trail[i];
      if (a[3] <= s) { const u = b[3] > a[3] ? (s - a[3]) / (b[3] - a[3]) : 0; return mix3(a, b, u); }
      b = a;
    }
    return trail[0].slice(0, 3);
  };
  // Lanes close in around walls and anything low that cannot be vaulted.
  const open = (a, b) => W.clear([a[0], a[1] + 1.3, a[2]], [b[0], b[1] + 1.3, b[2]], 'walk') && [0.5, 1].every(u => { const h = W.collide(mix3(a, b, u), 0.25); return !h || h.col.tag === 'vault'; });
  const R = pack.map(([a, gap, lane]) => { a.follow(null); a.faceTarget = null; return { a, gap, lane, off: lane, s: total - dist2(a.pos, lead.pos), v: 0, rest: true, hop: 0 }; });
  const stop = g.every(dt => {
    if (!dt) return;
    const moved = dist2(prev, lead.pos); prev = [...lead.pos];
    pace = damp(pace, moved < 1 ? moved / dt : 0, 6, dt);
    if (dist2(trail[trail.length - 1], lead.pos) > 0.5) drop(lead.pos);
    const end = total + dist2(trail[trail.length - 1], lead.pos);
    for (const r of R) {
      const a = r.a; if (a.removed) continue;
      // Progress along the trail: the nearest point ahead.
      const s0 = r.s; for (let s = s0, best = dist2(along(s), a.pos); s < Math.min(end, s0 + 3); s += 0.25) { const d = dist2(along(s), a.pos); if (d < best) { best = d; r.s = s; } }
      const behind = end - r.s, err = behind - r.gap;
      if (behind > 30) { a.place(along(end - r.gap)); r.s = end - r.gap; r.v = 0; continue; }
      if (r.rest && (err > K.packWakeM || (pace > 2 && err > -0.3))) r.rest = false;
      else if (!r.rest && pace < 1 && err < K.packRestM * 0.3 && r.v < 1.2) r.rest = true;
      const want = r.rest ? 0 : clamp(pace + err * K.packCatchUpPerSec + (pace < 1 ? 0.6 : 0), 0, K.packMaxMps);
      r.v = approach(r.v, want, K.packAccelMps2 * dt);
      // Aim a little ahead on the trail, out in this runner's lane where there is room.
      const s = Math.min(end, r.s + 1.2 + r.v * 0.25), c = along(s), c2 = along(s - 1), yaw = dist2(c, c2) > 0.1 ? yawTo(c2, c) : a.yaw;
      const side = local(c, yaw, r.lane, 0, 0), room = open(c, side) && open(a.pos, side);
      r.off = damp(r.off, room ? r.lane : 0, 3, dt);
      const to = local(c, yaw, r.off, 0, 0);
      let dx = to[0] - a.pos[0], dz = to[2] - a.pos[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      for (const o of [lead, ...R.map(q => q.a)]) {
        if (o === a) continue; const d = dist2(o.pos, a.pos);
        if (d < K.packApartM && d > 1e-3) { const k = (K.packApartM - d) / K.packApartM * 2.5; dx += (a.pos[0] - o.pos[0]) / d * k; dz += (a.pos[2] - o.pos[2]) / d * k; }
      }
      const n = Math.hypot(dx, dz) || 1; dx /= n; dz /= n;
      if (r.v > 0.05) {
        a.yaw = turnTo(a.yaw, Math.atan2(dx, dz), 9 * dt);
        a.pos[0] += dx * r.v * dt; a.pos[2] += dz * r.v * dt;
        // Hop over the barriers the leader vaulted; slide along anything taller.
        const hit = W.collide(a.pos, 0.28, 1.8, 1.3);
        if (!hit && !r.hop && r.v > 2) { const ahead = a.at(0, 0, 0.7), h = W.collide(ahead, 0.2); if (h?.col.tag === 'vault') { r.hop = 1.2; a.anim('vault', { dur: 0.6 }); } }
      } else a.yaw = turnTo(a.yaw, yawTo(a.pos, lead.pos), 4 * dt);
      r.hop = Math.max(0, r.hop - dt);
      a.pos[1] = damp(a.pos[1], along(r.s)[1], 12, dt);
      a.speed = r.v; a.moveDir = [Math.sin(a.yaw), 0, Math.cos(a.yaw)]; a.vel = [a.moveDir[0] * r.v, 0, a.moveDir[2] * r.v];
    }
  });
  for (const r of R) r.a.ctrl = () => true;
  return () => { stop(); for (const r of R) { r.a.ctrl = null; r.a.stop(); r.a.vel = [0, 0, 0]; } };
}

// ---------------------------------------------------------------- the ship's main deck
const CH = [[1.8, 3.12, 0.524], [3.6, 0, 1.571], [1.8, -3.12, 2.618], [-1.8, -3.12, 3.665], [-3.6, 0, 4.712], [-1.8, 3.12, 5.76], [0, 4.1, 0]];
const SIDE = [1, -1, 1, -1, 1, -1, 1];
export const chairOf = id => CREW.indexOf(id);
export const chair = (g, i) => (has(g, 'chair' + i) ? g.anchor('chair' + i) : [CH[i][0], 0, CH[i][1], CH[i][2]]);
const chairSpot = (g, i, l, f) => { const c = chair(g, i), p = local(c, c[3], -l, 0, f); return [...p, yawTo(p, local(c, c[3], 0, 0, f * 0.6))]; };
export const beside = (g, i) => (has(g, 'beside' + i) ? g.anchor('beside' + i) : chairSpot(g, i, SIDE[i] * 1.15, 0.5));
export const head = (g, i) => (has(g, 'head' + i) ? g.anchor('head' + i) : i === 6 ? [-0.85, 0, 3.75, 1.75] : i === 0 ? [2.45, 0, 2.3, -1.0] : i === 5 ? [-2.45, 0, 2.3, 1.0] : chairSpot(g, i, SIDE[i], -0.55));
export const deckAt = (g, name) => (has(g, name) ? g.anchor(name) : { body: [-2.9, 0, -6.3, 1.2], stash: [-6.9, 0, 5.3, -2.4], stash2: [6.9, 0, -5.3, 0.75] }[name]);
/** Point in a chair's frame: r right, u up, f toward the feet. */
export const inChair = (g, i, r, u, f) => { const c = chair(g, i); return local(c, c[3], r, u, f); };
/** Side (+1 right / -1 left) of chair i on which its head spot lies. */
export const headSide = (g, i) => { const c = chair(g, i), h = head(g, i); return (h[0] - c[0]) * -Math.cos(c[3]) + (h[2] - c[2]) * Math.sin(c[3]) > 0 ? 1 : -1; };

export function kit(g, id, kind, at, o = {}) { return g.addProp(id, { kind, model: 'btr-kit', at, size: [0.5, 0.5, 0.5], ...o, data: { kind, ...(o.data || {}) } }); }
/**
 * Populate the deck. o.in: ids lying in chairs; o.dead: ids dead in chairs; o.tank: false to omit.
 */
export function deck(g, o = {}) {
  if (!g.props.has('chair6')) kit(g, 'btr_chair6', 'jackchair', chair(g, 6), { size: [0.8, 0.8, 1.9] });
  const A = {};
  for (const id of o.in || CREW) {
    const a = A[id] = npc(g, id, SHIP[id], chair(g, chairOf(id)), { mode: 'fixed', base: 'lie_chair', solid: false, team: 'hero', data: { jacked: true, gestures: false } });
    a.emote('sleep');
    if (o.dead?.includes(id)) { a.effect('blood', 0.5); a.data.dead = true; }
  }
  if (o.tank !== false) A.tank = npc(g, 'tank', 'tank:ship', 'operator', { base: 'type', team: 'hero' });
  return A;
}
/** Tank seen from the monitors, nearly frontal as in the film. */
export function tankShot(g, A, o = {}) {
  const e = A.tank ? eyeOf(A.tank) : [0, 1.62, -5.75], { side = 1, fov = 34, ...rest } = o;
  const pos = [e[0] + side * 0.45, e[1] + 0.08, Math.max(-6.6, e[2] - 0.9)];
  return drift(g, pos, up(e, -0.1), { push: 0.08, ...rest, fov: Math.min(60, Math.max(36, fov * 1.3)) });
}
/** Over Tank's back onto the monitors. */
export const consoleShot = (g, o = {}) => drift(g, [0.5, 1.95, -3.7], [0, 1.6, -6.8], { fov: 50, aperture: 0.2, ...o });
/** Close on a body in chair i. */
export function bodyShot(g, i, o = {}) { const s = -headSide(g, i); return aim(g, inChair(g, i, s * (o.r ?? 0.8), o.u ?? 1.6, o.f ?? 0.4), inChair(g, i, 0, 1.02, -0.62), { fov: 38, ...o }); }
/** Profile two-shot of someone leaning over chair i. */
export function leanShot(g, i, o = {}) { const s = -headSide(g, i); return aim(g, inChair(g, i, s * 1.25, 1.35, 0.6), inChair(g, i, -s * 0.4, 1.25, -0.6), { fov: 44, skip: [...g.actors.values()], fit: 1.0, ...o }); }
/** Stand beside the head of chair i, close enough to reach the jack. */
export function atJack(g, a, i) {
  const s = headSide(g, i), p = inChair(g, i, s * 0.62, 0, -0.72), jack = inChair(g, i, 0, 0.95, -0.8);
  unbend(a); a.place(p, yawTo(p, jack)); a.ik = { handR: jack }; return jack;
}
/** Kneel at the head of chair i with one's face beside the occupant's. */
export function whisper(g, a, i, o = {}) {
  const s = headSide(g, i), p = inChair(g, i, s * (o.r ?? 0.5), 0, o.f ?? -0.5), to = inChair(g, i, 0, 1.05, -0.68);
  seat(a, [...p, yawTo(p, to)], 'kneel'); bend(a, o.rad ?? 0.5); a.ik = {};
  return a;
}
/** Two-shot of a whisperer and the occupant, from beyond the occupant's far shoulder. */
export function whisperShot(g, a, i, o = {}) {
  const s = -headSide(g, i), m = mix3(inChair(g, i, 0, 1.0, -0.66), up(eyeOf(a), -0.06), 0.5);
  const { r = 0.65, u = 1.48, f = 0.25, ...rest } = o;
  return aim(g, inChair(g, i, s * r, u, f), m, { fov: 30, aperture: 0.7, skip: [...g.actors.values()], spread: 0.5, fit: 0.6, ...rest });
}

// ---------------------------------------------------------------- Lafayette 1313
/** A standing spot near `p` that is clear of the shared set's furniture. */
export function clearSpot(g, p, r = 0.32) {
  const ok = q => !g.world.collide([...q], r) && g.world.ground(q[0], q[1], q[2]);
  if (ok(p)) return p;
  for (let d = 0.3; d < 3; d += 0.3) for (let k = 0; k < 12; k++) { const q = [p[0] + Math.sin(k / 12 * 6.283) * d, p[1], p[2] + Math.cos(k / 12 * 6.283) * d, p[3] || 0]; if (ok(q)) return q; }
  return p;
}
export const spots = (g, list) => list.map(p => clearSpot(g, p));


/** The hard line in room 1313, set out in the open so the crew can gather behind it. */
export function hardline(g) {
  g.props.get('phone')?.show(false);
  // Clear the middle of the room so the crew can line up against the windows, as in the film.
  for (const id of ['chair_a', 'chair_b', 'table1313', 'water']) g.props.get(id)?.show(false);
  g.props.get('curtains')?.set({ state: 0.85 }); g.btr.bare = true;
  const p = clearSpot(g, [0, 0, 0.2, 0], 0.5);
  kit(g, 'btr_table', 'phonetable', [p[0], 0, p[2], 0], { size: [0.9, 0.78, 0.6], solid: true });
  return kit(g, 'btr_phone', 'rotary', [p[0], 0.78, p[2], 0], { size: [0.25, 0.15, 0.22] });
}
/** Make sure a just-killed or downed hero can act again. */
export function revive(g, a) { if (!a.alive) { if (g.combat?.revive) g.combat.revive(a, 1); a.alive = true; a.hp = a.maxHp; } a.stopAnim(); a.ragdoll = null; a.effect('flash', 0); return a; }

/**
 * A fight that cannot be won. Foes keep arriving until time runs out or the player falls.
 * o: {sec, spots, foe, max, every, text, music, update}
 */
export async function lastStand(g, o) {
  const p = g.player, total = g.quick ? 2 : o.sec;
  let n = 0, next = 0, down = false;
  const spawn = enc => { const def = { ...o.foe(n), at: o.spots[n % o.spots.length], id: (o.prefix || 'foe') + n }; n++; const f = enc.spawn ? enc.spawn(def) : g.combat.spawnFoe(def, 20 + n); if (!enc.list.includes(f)) enc.list.push(f); return f; };
  const off = g.on('kill', e => { if (e.target === p) down = true; });
  const first = Array.from({ length: o.first || 2 }, (_, i) => ({ ...o.foe(i), at: o.spots[i % o.spots.length], id: i === 0 && o.firstId ? o.firstId : `${o.prefix || 'foe'}s${i}` }));
  n = first.length;
  await g.fight({
    text: o.text, music: o.music, weapon: o.weapon, ammo: 999, infiniteAmmo: true, hp: o.hp, noFail: true, foes: first, drops: false, allies: o.allies, ...(o.spec || {}),
    until: (g, enc) => down || !p.alive || enc.t >= total,
    update: (g, enc, dt) => {
      g.meter(o.meter || 'Holding on', 1 - enc.t / total);
      next -= dt;
      if (!g.quick && next <= 0 && g.combat.enemies.length < (o.max || 4)) { spawn(enc); next = o.every || 2.5; }
      o.update?.(enc, dt, enc.t / total);
    },
  });
  off(); g.meter(null);
  return { down, t: total };
}
