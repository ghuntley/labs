// Shared staging helpers for act 1. Pure simulation code.
import { A } from './tuning.js';
import { clamp, damp, dist2, lerp, local, mix3, yawTo, wrap, dampAngle } from '../../core/util.js';
import { frame, cov, ots, two, aperture, bodyPoint, live, aspectOf, tallness, fitFov, scrubShot, sweep } from './cine.js';
export { frame, cov, ots, two, aperture, bodyPoint, live, scrubShot, aspectOf, tallness, fitFov, sweep };
export { A, clamp, damp, dist2, lerp, local, mix3, yawTo, wrap, dampAngle };

// Per-beat state shared with set views. Views only read it.
export function begin(g, o = {}) {
  g.awk = { gen: g.gen, ...o };
  adapt(g);
  if (g.keepEvents) g.view(V => { let rig = V.awkRig; if (!rig) import('./view/rig.js').then(m => { rig = m.installRig(V); }); return (dt, rdt, g) => rig?.hook(dt, rdt, g); });
  return g.awk;
}
// Fixed shots recompose for narrow screens: `span` keeps that many metres across the frame at the look
// point, `tall` gives an alternative {pos, look, fov, span}. Applied in the simulation so overlays line up.
function adapt(g) {
  const c = g.cam; if (c.awkAdapt) return; c.awkAdapt = true;
  const up = c.update.bind(c);
  c.update = (dt, rdt) => {
    up(dt, rdt);
    const asp = aspectOf(g), k = tallness(asp); if (!k || c.mode === 'follow' || c.blend) return;
    const F = c.mode === 'shot' ? c.s?.awkFit : c.mode === 'custom' ? c.custom?.awkFit : null; if (!F) return;
    if (F.tall?.pos) c.pos = mix3(c.pos, F.tall.pos, k);
    if (F.tall?.look) c.look = mix3(c.look, F.tall.look, k);
    if (F.tall?.fov) c.fov = lerp(c.fov, F.tall.fov, k);
    const span = Math.max(F.tall?.span ?? F.span ?? 0, F.need || 0);
    if (span) c.fov = fitFov(c.fov, span, Math.hypot(c.pos[0] - c.look[0], c.pos[1] - c.look[1], c.pos[2] - c.look[2]), asp);
  };
}
export const fit = (g, span, tall) => { const c = g.cam, t = c.mode === 'shot' ? c.s : c.custom; if (t) { t.awkFit = { span, tall }; c.update(0, 0); } };
// Widen the current shot, keeping its composition, until `span` metres fit across the frame.
export const widen = (g, span) => { const c = g.cam, t = c.mode === 'shot' ? c.s : c.custom; if (t) { (t.awkFit ||= {}).need = span; c.update(0, 0); } };
export const q = (g, s) => (g.quick ? Math.min(s, 0.1) : s);
export const hold = (g, s) => g.wait(q(g, s));
export const diff = (g, easy, normal, hard) => [easy, normal, hard][g.difficulty] ?? normal;

// Input that works on keyboard, mouse, pad and touch.
const OK = ['interact', 'jump', 'attack'];
export const pressed = inp => { let h = false; for (const a of OK) if (inp.consume(a)) h = true; return h; };
export const held = inp => OK.some(a => inp.down[a]);

// Core resolves a name to an actor before an anchor. Several marks share a character's name, so
// movement targets in this act prefer the anchor.
export const mark = (g, t) => typeof t === 'string' ? (g.setDef?.anchors?.[t] || t) : Array.isArray(t) && typeof t[0] !== 'number' ? t.map(v => mark(g, v)) : t;
function anchored(a) {
  if (a.awkMarked) return a; a.awkMarked = true;
  const place = a.place.bind(a), go = a.go.bind(a);
  a.place = (t, yaw) => place(mark(a.g, t), yaw); a.go = (t, o) => go(mark(a.g, t), o);
  return a;
}

// In this act neither Neo nor Trinity wears sunglasses, except Trinity on her motorcycle.
const bare = (cast, o) => (/^(neo|trinity)/.test(cast) && o.glasses === undefined ? { ...o, glasses: false } : o);
// Hero with a camera suited to interiors.
export function hero(g, cast, at, o = {}) {
  o = bare(cast, o);
  const cam = o.cam || (o.outdoor ? {} : { dist: A.indoorCamDistM, shoulder: A.indoorCamShoulderM });
  g.awkCam = cam;
  return anchored(g.hero(cast, mark(g, at), { ...o, cam }));
}
export const follow = (g, o = {}) => g.cam.follow({ ...(g.awkCam || {}), blend: 0.6, ...o });
// Skippable cutscene that restores this beat's gameplay camera.
export async function scene(g, fn, o = {}) {
  await g.scene(fn, { keepCamera: true });
  if (!o.keep && g.player) follow(g, o.cam);
}

export function seat(a, at, clip = 'sit', o = {}) {
  a.place(at); a.mode = 'fixed'; a.pose(clip); if (o.seat !== undefined) a.data.seat = o.seat; return a;
}
export function stand(a, at) { a.stopAnim(); a.pose(null); a.mode = 'ground'; delete a.data.seat; a.pitch = a.roll = 0; if (at) a.place(at); return a; }
// An extra clip from the animation library when it is installed.
export const clipOr = (g, clip, alt) => (g.env.clips?.[clip] ? clip : alt);
export const npc = (g, id, cast, at, o = {}) => { const a = anchored(g.spawn(id, cast, mark(g, at), bare(cast, o))); if (o.base && /^(sit|lie|dead|down)/.test(o.base)) a.mode = 'fixed'; return a; };

// Shot from an actor-relative offset. eye height aware.
export function shotOn(g, a, [r, u, f], o = {}) {
  const e = a.eye, base = [a.pos[0], o.abs ? a.pos[1] : e[1], a.pos[2]];
  const pos = local(base, a.yaw, r, u, f), look = local(base, a.yaw, ...(o.look || [0, -0.05, 0]));
  const to = o.to ? { pos: local(base, a.yaw, ...o.to) } : o.push ? { pos: mix3(pos, look, o.push) } : undefined;
  return g.cam.shot({ pos, look, fov: o.fov ?? 35, dur: o.dur ?? 0, to, roll: o.roll, aperture: lens(o.aperture ?? 0.6, dist3(pos, look), o.fov ?? 35), linear: true, blend: o.blend });
}
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const lens = (ap, d, fov = 40) => aperture(ap, d, fov);
// Gentle depth of field for wide and travelling shots driven by hand.
export const softLens = (c, soft = A.dofWide) => { c.aperture = aperture(soft, dist3(c.pos, c.look), c.fov); };
export const shot = (g, pos, look, o = {}) => {
  const { span, tall, ...rest } = o; if (o.aperture === 'wide') o = { ...rest, aperture: A.dofWide };
  const p = g.cam.shot({ pos, look, fov: 40, ...rest, aperture: Array.isArray(pos) && Array.isArray(look) ? lens(o.aperture ?? 0.3, o.focus ?? dist3(pos, look), o.fov ?? 40) : o.aperture });
  if (span || tall) fit(g, span, tall);
  return p;
};

// Directed coverage. cover: { who: (actor, other, i) => void } or a shot kind.
export async function cover(g, ids, map = {}, o = {}) {
  if (typeof ids === 'string') ids = group(g, ids);
  if (talking(g)) await hush(g, true);
  let i = 0;
  for (const id of ids) {
    if (typeof id === 'function') { await id(g); continue; }
    if (typeof id === 'number') { await hold(g, id); continue; }
    const l = g.lineDef(id), a = l.vo ? null : g.speaker(l, {});
    const key = l.actor || l.who, c = map[id] || map[key] || map['*'];
    const other = o.pair ? o.pair.find(p => p !== a) : null;
    if (a && other && o.look !== false) { a.look(other); other.look(a); }
    const dur = g.lineDur(l) + 0.4;
    // Voice-over lines can be covered on the listener.
    if (!a && o.listen && c) { const f = Array.isArray(c) ? c[i % c.length] : c; if (typeof f === 'function') f(o.listen, null, i, dur, g); }
    else if (typeof c === 'function') c(a, other, i, dur, g);
    else {
      const k = Array.isArray(c) ? c[i % c.length] : c || (o.auto !== false ? ['ots', 'close', 'medium'][i % 3] : null);
      // Keep both singles on the same side of the line between the pair.
      const side = (o.side ?? 1) * (o.pair && a === o.pair[1] ? -1 : 1);
      if (typeof k === 'function') k(a, other, i, dur, g); else if (k && a) auto(g, a, k, other, side, dur);
    }
    await g.say(id, { gap: g.quick ? 0 : o.gap ?? 0.22 });
    i++;
  }
}
function auto(g, a, k, other, side, dur) {
  const o = { from: other || undefined, side, dur: dur + 1 };
  if (k === 'ots' && other) return frame(g, a, 'mcu', { ...o, over: other });
  if (k === 'two' && other) return frame(g, a, 'ms', { ...o, with: other });
  const K = { ecu: 'ecu', close: 'cu', medium: 'ms', full: 'fs', wide: 'ws', ots: 'mcu', two: 'ms' };
  if (k === 'low') return frame(g, a, 'ms', { ...o, el: -18, ang: 20 * side });
  if (k === 'high') return frame(g, a, 'ms', { ...o, el: 30, ang: 20 * side });
  return frame(g, a, K[k] || k, { ...o, ang: 18 * side, x: other ? -0.2 * side : 0 });
}
export const group = (g, p) => Object.keys(g.lines).filter(k => k.startsWith(p + '.'));
export const range = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${p}.${a + i}`);
// Background dialogue that runs alongside play. Every handle in a beat shares one channel and speaks in the
// order it asked, and behind any line already playing, so background lines never cut another line off.
// ids: a group prefix or a list of line ids, pauses in seconds, functions, and nested lists. A nested list
// is one exchange: once it starts, cancel() lets all of it finish.
// o: { gap, vo, actor, onLine(id, i) }
// Returns a handle that can be awaited for the whole queue:
//   await h              wait until every queued line has been spoken
//   await h.cancel()     drop what has not started and let the current line (or exchange) finish
//   h.push(...ids)       add to the queue, reopening a handle that had run dry
//   h.swap(...ids)       replace whatever has not started
//   h.left               seconds of speech still to come, from the real takes
//   h.skip()             the player deliberately moves past the current line
export function chatter(g, ids, o = {}) {
  const queue = [...(typeof ids === 'string' ? group(g, ids) : ids)], gen = g.gen;
  const ch = g.awkVoice?.gen === gen ? g.awkVoice : (g.awkVoice = { gen, live: new Set(), turn: [] });
  const gap = g.quick ? 0 : o.gap ?? 0.2;
  let finish = null, cur = null, next = null, n = 0, bound = [], held = false;
  const secs = id => Array.isArray(id) ? id.reduce((t, i) => t + secs(i), 0) : typeof id === 'number' ? q(g, id) : typeof id === 'function' || id == null ? 0 : (g.quick ? 0.15 : g.lineDur(g.lineDef(id))) + gap;
  const release = () => { const i = ch.turn.indexOf(h); if (i >= 0) ch.turn.splice(i, 1); };
  const clear = () => { queue.length = 0; if (!held) { next = null; bound = []; } };
  const h = { said: [], over: true, dropped: false, done: Promise.resolve([]),
    then(a, b) { return h.done.then(a, b); },
    push(...more) { if (h.dropped || gen !== g.gen) return h; queue.push(...more); start(); return h; },
    swap(...more) { clear(); return h.push(...more); },
    cancel() { h.dropped = true; clear(); return h.done; },
    skip() { if (cur && g.line === cur) g.endLine(); },
    get speaking() { return !!cur && g.line === cur; },
    get left() { return (h.speaking ? Math.max(0, cur.dur + gap - cur.t) : 0) + secs(next) + secs(bound) + secs(queue); },
  };
  const speak = async (id, bind) => {
    if (typeof id === 'number') { if (!held) release(); return g.until(() => h.dropped && !held, q(g, id)); }
    if (typeof id === 'function') return id(g);
    next = id;
    if (!ch.turn.includes(h)) ch.turn.push(h);
    const mine = () => ch.turn[0] === h && !g.line;
    if (!mine()) await g.until(() => mine() || next == null);
    if (next == null) { release(); return; }
    next = null; if (bind) held = true;
    h.said.push(id); o.onLine?.(id, n++);
    const p = g.say(id, { gap, ...(o.vo ? { vo: true } : {}), ...(o.actor ? { actor: o.actor } : {}) });
    cur = g.line; await p; cur = null;
  };
  const run = async () => {
    while (queue.length && gen === g.gen) {
      const id = queue.shift();
      if (!Array.isArray(id)) { await speak(id); continue; }
      bound = [...id]; held = false;
      while (bound.length) await speak(bound.shift(), true);
      held = false;
    }
    release(); h.over = true; ch.live.delete(h); finish(h.said);
  };
  // Start at once so the first line is live before the caller moves on.
  const start = () => {
    if (!h.over || !queue.length) return;
    h.over = false; h.done = g.promise(r => { finish = r; }); ch.live.add(h);
    run().catch(e => { if (gen === g.gen) g.crash(e); });
  };
  start();
  return h;
}
// A single background line with a handle.
export const aside = (g, id, o) => chatter(g, [id], o);
const talking = g => (g.awkVoice?.gen === g.gen && g.awkVoice.live.size ? g.awkVoice : null);
// An optional remark, spoken only into silence.
export const bark = (g, id, o) => (g.line || talking(g) ? null : chatter(g, [id], o));
// Wait for all background dialogue in this beat. With drop, unstarted lines are abandoned.
export async function hush(g, drop = false) {
  for (let ch = talking(g); ch; ch = talking(g)) {
    const all = [...ch.live]; if (drop) all.forEach(h => h.cancel());
    await Promise.all(all.map(h => h.done));
  }
}

// A choice between spoken replies. opts: [[lineId, value], ...]
export function reply(g, opts, o = {}) {
  if (talking(g)) return hush(g, true).then(() => reply(g, opts, o));
  // Choices sit along the bottom, so lift the speaker's face above them.
  const s = live(g), who = g.actor(o.who || (s && s.mode !== 'two' ? s.a : null));
  if (who?.visible && !o.keepCam) {
    const same = s && s.a === who && s.mode === 'one' && !s.at;
    frame(g, who, 'mcu', { ...(same ? { yaw: s.yaw * 180 / Math.PI, ang: s.ang, el: s.el, h: Math.max(0.45, Math.min(s.h, 0.8)), blend: 0.6 } : { from: o.from || s?.other || undefined, ang: 15 }), x: same ? s.x * 0.6 : -0.12, y: 0.46, dur: 8, light: s?.light, hide: s?.hide, ...(o.cam || {}) });
  }
  return g.choose(opts.map(([line, value, text]) => (g.lines[line] ? { line, value, text } : { text: line, value })), o);
}

// Walk somewhere while optional things can be examined on the way.
// extras: { key: { at, label, line, text, fn, r } }
export async function explore(g, goal, extras = {}) {
  const left = { ...extras }; let visited = 0, remark = null;
  const auto = g.auto && !g.quick ? Object.keys(left).slice(0, goal.autoExtras ?? 1) : [];
  for (;;) {
    const map = {};
    for (const k of auto) if (left[k]) map[k] = left[k];
    map.__goal = { at: goal.at, label: goal.label, r: goal.r };
    for (const k in left) map[k] = left[k];
    const k = await g.interactAny(map, { text: goal.text, r: goal.r ?? 1.8 });
    if (k === '__goal') { await remark?.cancel(); return visited; }
    const e = left[k]; delete left[k]; visited++;
    g.stats.secrets++; g.score(A.secretScore, 'secret');
    if (e.text) g.toast(e.text, 4);
    if (e.fn) await e.fn(g);
    if (e.line) { await remark?.cancel(); if (e.block) await g.talk(e.line, { cam: false }); else remark = chatter(g, e.line); }
  }
}

// Timed action that forgives: holding also works for mashing.
export async function qte(g, o) { return g.qte({ window: 2.2, ...o }); }

export async function cut(g, set, o = {}, d = 0.4) { await g.fadeOut(q(g, d)); await g.stage(set, { fadeIn: false, ...o }); }
export const reveal = (g, d = 0.5) => g.fadeIn(q(g, d));

export function impact(g, pos, k = 0.5, fx = 'hit_heavy') { g.fx(fx, { pos, scale: 0.6 + k }); g.shake(k); g.freeze(A.hitStopSec * (0.5 + k)); }
export function sfx(g, name, o = {}) { g.sfx(name, { rate: 0.94 + g.rand() * 0.12, ...o }); }
export function thunder(g, k = 1) { g.awk.bolt = (g.awk.bolt || 0) + 1; g.flash(0.25 * k); g.after(0.3, () => g.sfx('thunder', { vol: k })); }

// Keep an actor attached to a moving prop. off = [left, up, fwd] in the prop frame.
export const onProp = (p, [x, y, z]) => [p.pos[0] + x * Math.cos(p.rot[1]) + z * Math.sin(p.rot[1]), p.pos[1] + y, p.pos[2] - x * Math.sin(p.rot[1]) + z * Math.cos(p.rot[1])];
export function ride(g, p, list) {
  const put = () => { for (const [a, off, yaw = 0] of list) { a.mode = 'fixed'; a.pos = onProp(p, off); a.yaw = p.rot[1] + yaw; } };
  put(); return g.every(put);
}
// Drive a prop through points at a steady speed.
export function drive(g, p, pts, speed, o = {}) {
  const path = [[...p.pos], ...pts.map(v => [v[0], v[1] ?? 0, v[2]])];
  const seg = []; let L = 0; for (let i = 1; i < path.length; i++) { const d = dist2(path[i - 1], path[i]); seg.push(d); L += d; }
  let s = 0, v = o.from ?? speed;
  return g.task(dt => {
    const left = L - s;
    const want = o.stop && left < (o.brake || 12) ? Math.max(1.2, speed * left / (o.brake || 12)) : speed;
    v = damp(v, want, o.k || 2, dt); s = Math.min(L, s + v * dt);
    if (g.skipping || g.quick && o.quick !== false) s = L;
    let r = s, i = 0; while (i < seg.length - 1 && r > seg[i]) r -= seg[i++];
    const a = path[i], b = path[i + 1]; p.pos = mix3(a, b, seg[i] ? clamp(r / seg[i], 0, 1) : 1);
    if (seg[i] > 0.01) p.rot[1] = p.yaw = g.skipping || g.quick ? yawTo(a, b) : dampAngle(p.rot[1], yawTo(a, b), 6, dt);
    return s >= L;
  });
}
// Fire a cosmetic shot.
export function fire(g, a, to, snd = 'pistol') {
  const from = a.at(0.2, a.base.startsWith('sit') ? 1.0 : 1.4, 0.55), d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], l = Math.hypot(...d) || 1;
  g.fx('muzzle', { pos: from, dir: d.map(v => v / l), weapon: snd }); g.fx('tracer', { pos: from, to, weapon: snd }); sfx(g, snd, { pos: from });
  a.anim(a.held.handL ? 'dual_fire' : 'pistol_fire', { upper: true });
}
// Set the camera directly without counting a cut.
export function camSet(g, pos, look, fov = 40, roll = 0, span = 0) { const c = g.cam; if (c.mode !== 'custom' || !c.awkSet) { c.drive(() => {}); c.awkSet = c.custom; } else if (c.custom !== c.awkSet) { c.drive(() => {}); c.awkSet = c.custom; } c.pos = pos; c.look = look; c.fov = span ? fitFov(fov, span, dist3(pos, look), aspectOf(g)) : fov; c.roll = roll; c.aperture = lens(0.4, dist3(pos, look), fov); }

// Forward travel baked out of a clip, read from its metadata. Returns metres at clip time t.
export function travelAt(meta, t) {
  const P = meta.path; if (!P) return (meta.move || 0) * clamp(t / meta.dur, 0, 1);
  const n = P.length / 3, f = clamp(t / meta.dur, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), a = i ? P[(i - 1) * 3 + 2] : 0;
  return a + (P[i * 3 + 2] - a) * (f - i);
}
// Play a clip and carry the actor `dist` metres along its facing (negative = backward) on the clip's own curve.
export function carry(g, a, clip, dist, o = {}) {
  const meta = g.clip(clip), p = a.anim(clip, o), act = a.act, from = [...a.pos], yaw = a.yaw, total = Math.abs(travelAt(meta, meta.dur)) || 1;
  const stop = g.every(() => {
    if (a.act !== act && !act.ended) return stop();
    const u = meta.path || meta.move ? Math.abs(travelAt(meta, act.t)) / total : clamp(act.t / meta.dur, 0, 1);
    a.pos = local(from, yaw, 0, 0, dist * u); if (act.ended) stop();
  });
  return p;
}
// Both halves of a paired move when the library has them.
export function paired(g, a, b, clip, alt, o = {}) {
  const pr = g.clip(clip).pair;
  if (!pr) { if (alt) b.anim(alt); return a.anim(clip, o); }
  b.stop(); b.pos = local(a.pos, a.yaw, -(pr.x || 0), 0, pr.dist); b.yaw = a.yaw + (pr.yaw ?? Math.PI);
  const vm = g.clip(pr.clip), vo = { speed: o.dur ? g.clip(clip).dur / o.dur : o.speed || 1, hold: o.holdV };
  if (vm.travel && o.travel !== false) carry(g, b, pr.clip, vm.travel[2], vo); else b.anim(pr.clip, vo);
  return a.anim(clip, o);
}
// Scrub a one-shot clip by hand: returns set(u 0..1).
export function scrub(a, clip, o = {}) {
  a.anim(clip, { hold: true, ...o }); const act = a.act; act.speed = 0.0001; act.root = false;
  return u => { if (a.act === act) act.t = clamp(u, 0, 0.999) * act.dur; };
}
// Per-beat look override that survives sharing a set between beats.
export const mood = (g, over = {}, dur = 0) => g.look(g.setDef.look, over, dur);
// Lay staging adjustments over an actor's pose (see view/rig.js). Returns the live object.
export const bend = (a, o = {}) => (a.data.bend = { now: 1, ...o });
export const unbend = (a, now = false) => { if (!a.data.bend) return; if (now) delete a.data.bend; else Object.assign(a.data.bend, { now: 0, w: 0, rate: 5 }); };
// Hold a body still for close staging: no idle glances, fidgets or talking gestures.
export const still = (a, o = {}) => { Object.assign(a.data, { glance: false, fidget: false, gestures: false, ...o }); return a; };
// The hotel corridor and room 303 on the night of the opening. Exposure is fixed and the torches and shafts
// carry their own beams, so general haze stays off: it only dims the room.
export const HOTEL_NIGHT = { ambient: { sky: '#5a9098', ground: '#203030', intensity: 0.26, fill: 0.3 }, fog: { density: 0.008, color: '#08181a' }, vol: false, bounce: 0.6,
  fill: { key: 0.35, rim: 1.2, color: '#c0e4e8', rimColor: '#60d8e0' }, charLimit: 1.3, autoExposure: false, exposure: 0.8, grade: { teal: 1, contrast: 1.18, cool: 0.25, sat: 1.0 }, bloom: 0.1, vignette: 0.5 };
// Probe the hotel room so staging fits whatever layout finale ships.
export function roomBox(g) {
  const c = g.anchor('room_mid'), o = [c[0], 1.2, c[2]];
  const hit = (d, f) => g.world.raycast(o, d, 12, 'walk')?.t ?? f;
  return { c, e: c[0] + hit([1, 0, 0], 3), n: c[2] - hit([0, 0, -1], 3), s: c[2] + hit([0, 0, 1], 3), w: c[0] - hit([-1, 0, 0], 3) };
}
