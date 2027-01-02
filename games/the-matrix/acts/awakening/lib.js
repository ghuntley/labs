// Shared staging helpers for act 1. Pure simulation code.
import { A } from './tuning.js';
import { clamp, damp, dist2, lerp, local, mix3, yawTo, wrap, dampAngle } from '../../core/util.js';
export { A, clamp, damp, dist2, lerp, local, mix3, yawTo, wrap, dampAngle };

// Per-beat state shared with set views. Views only read it.
export function begin(g, o = {}) { g.awk = { gen: g.gen, ...o }; return g.awk; }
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

// Hero with a camera suited to interiors.
export function hero(g, cast, at, o = {}) {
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
export const npc = (g, id, cast, at, o = {}) => { const a = anchored(g.spawn(id, cast, mark(g, at), o)); if (o.base && /^(sit|lie|dead|down)/.test(o.base)) a.mode = 'fixed'; return a; };

// Shot from an actor-relative offset. eye height aware.
export function shotOn(g, a, [r, u, f], o = {}) {
  const e = a.eye, base = [a.pos[0], o.abs ? a.pos[1] : e[1], a.pos[2]];
  const pos = local(base, a.yaw, r, u, f), look = local(base, a.yaw, ...(o.look || [0, -0.05, 0]));
  const to = o.to ? { pos: local(base, a.yaw, ...o.to) } : o.push ? { pos: mix3(pos, look, o.push) } : undefined;
  return g.cam.shot({ pos, look, fov: o.fov ?? 35, dur: o.dur ?? 0, to, roll: o.roll, aperture: lens(o.aperture ?? 0.6, dist3(pos, look)), linear: true, blend: o.blend });
}
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// Depth of field gets extreme at close range, so stop down as the subject nears.
export const lens = (ap, d) => ap * clamp(d / 3, 0.12, 1);
export const shot = (g, pos, look, o = {}) => g.cam.shot({ pos, look, fov: 40, ...o, aperture: Array.isArray(pos) && Array.isArray(look) ? lens(o.aperture ?? 0.5, dist3(pos, look)) : o.aperture });

// Directed coverage. cover: { who: (actor, other, i) => void } or a shot kind.
export async function cover(g, ids, map = {}, o = {}) {
  if (typeof ids === 'string') ids = group(g, ids);
  let i = 0;
  for (const id of ids) {
    if (typeof id === 'function') { await id(g); continue; }
    if (typeof id === 'number') { await hold(g, id); continue; }
    const l = g.lineDef(id), a = l.vo ? null : g.speaker(l, {});
    const key = l.actor || l.who, c = map[id] || map[key] || map['*'];
    const other = o.pair ? o.pair.find(p => p !== a) : null;
    if (a && other && o.look !== false) { a.look(other); other.look(a); }
    const dur = g.lineDur(l) + 0.4;
    if (typeof c === 'function') c(a, other, i, dur, g);
    else if (Array.isArray(c)) { const k = c[i % c.length]; typeof k === 'function' ? k(a, other, i, dur, g) : a && g.cam.frame(a, k, { from: other, side: o.side ?? 1, dur, push: 0.05 }); }
    else if (c && a) g.cam.frame(a, c, { from: other, side: o.side ?? 1, dur, push: 0.05 });
    else if (!c && a && o.auto !== false) g.cam.frame(a, ['ots', 'close', 'medium'][i % 3], { from: other, side: o.side ?? 1, dur, push: 0.05 });
    await g.say(id, { gap: g.quick ? 0 : o.gap ?? 0.22 });
    i++;
  }
}
export const group = (g, p) => Object.keys(g.lines).filter(k => k.startsWith(p + '.'));
export const range = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${p}.${a + i}`);
// Background chatter that never blocks play.
export function chatter(g, ids, o = {}) { g.bg(async () => { for (const id of typeof ids === 'string' ? group(g, ids) : ids) { if (typeof id === 'number') await hold(g, id); else { if (o.polite) await g.until(() => !g.line); await g.say(id, { gap: 0.2 }); } } }); }
export const bark = (g, id) => { if (!g.line) g.say(id, { wait: false }); };

// A choice between spoken replies. opts: [[lineId, value], ...]
export function reply(g, opts, o = {}) {
  return g.choose(opts.map(([line, value, text]) => (g.lines[line] ? { line, value, text } : { text: line, value })), o);
}

// Walk somewhere while optional things can be examined on the way.
// extras: { key: { at, label, line, text, fn, r } }
export async function explore(g, goal, extras = {}) {
  const left = { ...extras }; let visited = 0;
  const auto = g.auto && !g.quick ? Object.keys(left).slice(0, goal.autoExtras ?? 1) : [];
  for (;;) {
    const map = {};
    for (const k of auto) if (left[k]) map[k] = left[k];
    map.__goal = { at: goal.at, label: goal.label, r: goal.r };
    for (const k in left) map[k] = left[k];
    const k = await g.interactAny(map, { text: goal.text, r: goal.r ?? 1.8 });
    if (k === '__goal') return visited;
    const e = left[k]; delete left[k]; visited++;
    g.stats.secrets++; g.score(A.secretScore, 'secret');
    if (e.text) g.toast(e.text, 4);
    if (e.fn) await e.fn(g);
    if (e.line) { if (e.block) await g.talk(e.line, { cam: false }); else chatter(g, e.line); }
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
export function camSet(g, pos, look, fov = 40, roll = 0) { const c = g.cam; if (c.mode !== 'custom' || !c.awkSet) { c.drive(() => {}); c.awkSet = c.custom; } else if (c.custom !== c.awkSet) { c.drive(() => {}); c.awkSet = c.custom; } c.pos = pos; c.look = look; c.fov = fov; c.roll = roll; c.aperture = lens(0.4, dist3(pos, look)); }
