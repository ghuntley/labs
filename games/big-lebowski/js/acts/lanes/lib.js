// Staging for the chapters at Starlite Lanes: cameras, directed conversation, blocking and background life.
// Pure: all of it runs headless.
import { clamp, damp, wrap, dist2, dampAngle } from '../../core/world.js';
import { lerp, EASE } from '../../core/sim.js';
import { LaneRun, BALLS } from '../../bowl/runner.js';
import { laneX } from '../../bowl/lane.js';
import { K } from './tuning.js';

export { clamp, damp, wrap, dist2, dampAngle, lerp, EASE, K, BALLS, laneX };
export const PI = Math.PI, N = PI, S = 0, E = PI / 2, W = -PI / 2;
const isGen = x => x && typeof x.next === 'function' && typeof x[Symbol.iterator] === 'function';
export const go = (g, f, ...a) => { if (!f) return; const r = f(g, ...a); return isGen(r) ? g.spawn(r) : r; };
const mix3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];

// ------------------------------------------------------------------ places
export const toward = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
// [x, z, ry] looking at (tx, tz)
export const at = (x, z, tx, tz) => [x, z, Math.atan2(tx - x, tz - z)];
export const facing = (g, p, to) => { const a = g.pos(p); return { ...a, ry: toward(a, g.pos(to)) }; };
export const air = (x, y, z, ry = 0) => [x, y, z, ry];

// The horseshoe bench around a scoring table. u runs -1 (west wing) .. 0 (back) .. 1 (east wing).
// `lean` turns the sitter toward the lanes; `to` = [x, z] turns them to a point.
export function bench(u, { cx = 0.85, lean = 0.35, to, turn = 0 } = {}) {
  const BC = 7.5, BR = 1.32, L = BR * PI / 2, tot = L + 1.1; let d = u * tot; const sg = d >= 0 ? 1 : -1; d = Math.abs(d);
  let x, z, nx, nz;
  if (d <= L) { const a = d / BR; x = sg * BR * Math.sin(a); z = BC + BR * Math.cos(a); nx = -sg * Math.sin(a); nz = -Math.cos(a); }
  else { x = sg * BR; z = BC - (d - L); nx = -sg; nz = 0; }
  x += cx;
  const ry = to ? Math.atan2(to[0] - x, to[1] - z) : Math.atan2(nx * (1 - lean), nz * (1 - lean) - lean);
  return [x, z, ry + turn];
}
// A spot on the scoring table and on the bar.
export const onTable = (dx, dz, ry = 0, cx = 0.85) => [cx + dx, 0.762, 6.7 + dz, ry];
export const onBar = (x, dz = 0, ry = 0) => [x, 1.07, 13.62 + dz, ry];
export const onReturn = (i = 0, cx = 0.85) => [cx, 0.5, 3.52 - i * 0.225, 0];

// ------------------------------------------------------------------ cameras
const HEADS = [[/^(lie|fall)/, 0.25], [/^sitGround/, 0.85], [/^kneel/, 1.15], [/^crouch/, 1.0], [/^(sitStool|sitHunch|sitDespair|sitTurned)/, 1.55], [/^sitSlouch/, 1.15], [/^(sit|slump|drive)/, 1.25]];
export function head(g, who, St) {
  if (Array.isArray(who) && typeof who[0] === 'number') return who.length === 3 ? who : [who[0], 1.2, who[1]];
  const a = g.who(who);
  if (!a) { const p = g.pos(who); return [p.x, p.y + (g.props[who] ? 0.1 : 1.2), p.z]; }
  if (a.animal) return [a.x, a.y + a.dy + 0.22 * a.scale, a.z];
  const F = St?.figs?.[a.id];
  if (F?.posed && !a.hidden && !a.jumped) return [F.head.x, F.head.y, F.head.z];
  return [a.x, a.y + a.dy + (HEADS.find(([r]) => r.test(a.anim))?.[1] ?? 1.65) * (a.scale || 1), a.z];
}
const aspectOf = (g, St) => St?.v?.cam?.aspect || g.aspect || 16 / 9;
const fovFor = (size, d) => 2 * Math.atan(size / 2 / Math.max(d, 0.1)) * 180 / PI;
// Vertical fov that shows `h` metres tall and at least `w` wide at distance d.
export const fitFov = (h, w, d, A) => clamp(Math.max(fovFor(h, d), fovFor(w / A, d)), 12, 88);
const mark = f => Object.assign(f, { isCam: true, keepFov: true });
export const isCam = c => !!(c && (c.isCam || (typeof c === 'object' && !Array.isArray(c) && (c.pos || c.on || c.chase))));

// A fixed camera, optionally moving. o: { to, at2, sec, push, dof, w (metres to keep in frame), tall: another camera for portrait }
export function cam(pos, look, fov = 45, o = {}) {
  let t = 0, n = -1;
  const to = o.to || (o.push ? mix3(pos, look, o.push) : null);
  const f = mark((dt, g, St) => {
    const A = aspectOf(g, St);
    if (o.tall && A < 1) return o.tall(dt, g, St);
    if (n !== g.camN) { n = g.camN; t = 0; } t += dt;
    const u = o.sec || to || o.at2 ? (o.linear ? clamp(t / (o.sec || 6), 0, 1) : EASE.inOut(clamp(t / (o.sec || 6), 0, 1))) : 0;
    const p = to ? mix3(pos, to, u) : pos, l = o.at2 ? mix3(look, o.at2, u) : look;
    let v = Array.isArray(fov) ? lerp(fov[0], fov[1], u) : fov;
    if (o.w) v = clamp(Math.max(v, fovFor(o.w / A, Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]))), 10, 88);
    else if (A < 1) v = Math.min(85, v * 1.3);
    return { pos: p, at: l, fov: v, dof: o.dof ?? 0.3, roll: o.roll || 0, k: o.k || 0 };
  });
  f.bars = o.bars; f.keep = o.keep; f.subject = o.subject; f.pos0 = pos; f.at0 = look;
  return f;
}
export const named = (g, n, o = {}) => { const c = g.camNamed(n); return cam(c.pos, c.at, o.fov || c.fov || 45, { dof: c.dof, ...o }); };

// Frames one or more people.
// o.eye [x,y,z]: stand there. Otherwise orbit: o.yaw (world bearing from subject to eye) or o.a (off their facing, or off the line to o.from),
// o.d metres away, o.h above the eyes. o.size: metres of height in frame (or o.fov). o.drop lowers the aim; o.side shifts it sideways.
// o.push creeps in over o.sec; o.follow tracks movement; o.orbit swings the bearing by that many radians over o.sec.
export function shot(who, o = {}) {
  const list = Array.isArray(who) && typeof who[0] !== 'number' ? who : [who];
  let st = null, n = -1;
  const centre = (g, St) => {
    const H = list.map(w => head(g, w, St)), c = [0, 0, 0];
    for (const h of H) for (let i = 0; i < 3; i++) c[i] += h[i] / H.length;
    return { H, c };
  };
  const f = mark((dt, g, St) => {
    const A = aspectOf(g, St);
    if (A < 1 && list.length > 1 && o.solo !== false) {
      // on a tall screen favour whoever is speaking
      const sp = g.state.speaker || g.dlg?.who || g.cueS?.who, pick = (o.solo && g.who(o.solo)) || list.map(w => g.who(w)).find(a => a && a === sp) || g.who(list[0]);
      if (pick && (!st || st.solo !== pick || n !== g.camN || (St && !st.real))) {
        st = { solo: pick, t: 0, real: !!St, inner: shot(pick.id, { eye: o.eye, yaw: o.yaw, a: o.a, d: o.d, h: o.h, size: o.soloSize || 1.0, drop: 0.18, dof: o.dof, follow: o.follow, push: o.push, sec: o.sec }) };
        n = g.camN; if (St) St.snap = true;
      }
      if (pick) { f.subject = pick; return st.inner(dt, g, St); }
    }
    const a0 = g.who(list[0]);
    if (!st || st.solo || n !== g.camN || (St && !st.real) || (a0 && !o.follow && Math.hypot(a0.x - st.x, a0.z - st.z) > 1.5)) {
      if (a0 && St && a0.faceTo !== undefined && !a0.walker && !a0.seated) St.turn(a0, a0.faceTo);
      const { H, c } = centre(g, St);
      let bear = o.yaw;
      if (bear === undefined) {
        let base = a0 ? a0.ry : 0;
        if (o.from) { const q = head(g, o.from, St), to = Math.atan2(q[0] - c[0], q[2] - c[2]); base = a0 && (a0.seated || a0.fixed) ? a0.ry + clamp(wrap(to - a0.ry), -1.1, 1.1) : to; }
        else if (list.length > 1) base = Math.atan2(H[1][0] - H[0][0], H[1][2] - H[0][2]) + PI / 2 * (o.flip || 1);
        bear = base + (o.a ?? (list.length > 1 ? 0 : 0.4));
      }
      const d = o.d || (list.length > 1 ? 3 : 2);
      let eye = o.eye ? o.eye.slice() : [c[0] + Math.sin(bear) * d, c[1] + (o.h ?? 0.03), c[2] + Math.cos(bear) * d];
      if (o.y !== undefined) eye[1] = o.y;
      if (!o.eye && !o.free) eye = clearEye(g, c, eye);
      const dx = c[0] - eye[0], dz = c[2] - eye[2], L = Math.hypot(dx, dz) || 1, rx = -dz / L, rz = dx / L;
      let span = 0; for (const h of H) span = Math.max(span, Math.abs((h[0] - c[0]) * rx + (h[2] - c[2]) * rz) * 2);
      const size = o.size || (list.length > 1 ? 1.5 : 0.95), drop = o.drop ?? size * 0.2, side = o.side || 0;
      st = { real: !!St, t: 0, eye, c, bear, d: L, rx, rz, off: [rx * side, -drop, rz * side], size, w: o.w ?? (list.length > 1 ? span + 0.9 : size * 0.75), x: a0?.x, z: a0?.z, dy: eye[1] - c[1] };
      n = g.camN;
      f.subject = list.length === 1 && o.clear !== false ? a0 : null;
    }
    st.t += dt;
    if (St && o.lock !== true) {
      const { c } = centre(g, St), k = 1 - Math.exp(-(o.follow ? 5 : 2.2) * dt);
      if (o.follow) { const mx = (c[0] - st.c[0]) * k, mz = (c[2] - st.c[2]) * k; st.c[0] += mx; st.c[2] += mz; if (!o.eye) { st.eye[0] += mx; st.eye[2] += mz; } st.c[1] += (c[1] - st.c[1]) * k * 0.5; }
      else if (list.length === 1 && !(a0 && /^(lie|fall)/.test(a0.anim))) for (let i = 0; i < 3; i++) st.c[i] += (c[i] - st.c[i]) * k;
    }
    const motion = St ? St.opts.motion ?? 1 : 1;
    const look = [st.c[0] + st.off[0], st.c[1] + st.off[1], st.c[2] + st.off[2]];
    let eye = st.eye;
    const u = EASE.inOut(clamp(st.t / (o.sec || 7), 0, 1));
    if (o.orbit) { const b = st.bear + o.orbit * u * motion; eye = [st.c[0] + Math.sin(b) * st.d, st.eye[1], st.c[2] + Math.cos(b) * st.d]; }
    if (o.to) eye = mix3(eye, o.to, u);
    const push = (o.push ? o.push * u : Math.min(st.t, 10) * 0.004) * motion;
    const D = Math.hypot(look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]);
    const fov = o.fov ? (A < 1 ? Math.min(85, o.fov * 1.3) : o.fov) : fitFov(st.size, st.w, D, A);
    return { pos: mix3(eye, look, push), at: look, fov, dof: o.dof ?? (list.length > 1 ? 0.35 : 0.6), roll: o.roll || 0, k: o.k || 0 };
  });
  f.bars = o.bars; f.keep = o.keep;
  return f;
}
function clearEye(g, c, eye) {
  const dx = eye[0] - c[0], dz = eye[2] - c[2], L = Math.hypot(dx, dz); if (L < 0.1) return eye;
  const r = Math.max(0.6, g.w.ray(c[0], c[2], dx / L, dz / L, L + 0.2, 2) - 0.2), k = Math.min(1, r / L), p = mix3(c, eye, k);
  if (g.w.indoor) p[1] = Math.min(p[1], g.w.ceil - 0.2); else p[1] = Math.max(p[1], g.w.height(p[0], p[2]) + 0.25);
  return p;
}
// A camera that rides with someone: eye and aim in their frame [left, up, ahead], or in world offsets with o.world.
export function track(who, eye, look, fov = 45, o = {}) {
  let c = null, n = -1;
  const f = mark((dt, g, St) => {
    const a = g.who(who) || g.props[who] || g.me, ry = o.yaw ?? (o.world ? 0 : a.ry), cs = Math.cos(ry), sn = Math.sin(ry);
    const P = v => [a.x + v[0] * cs + v[2] * sn, a.y + v[1], a.z - v[0] * sn + v[2] * cs];
    const p = P(eye), l = P(look);
    if (!c || n !== g.camN) { c = { p, l }; n = g.camN; } else { const k = 1 - Math.exp(-(o.k || 4) * dt); c.p = mix3(c.p, p, k); c.l = mix3(c.l, l, k); }
    const A = aspectOf(g, St), D = Math.hypot(c.p[0] - c.l[0], c.p[1] - c.l[1], c.p[2] - c.l[2]);
    return { pos: c.p, at: c.l, fov: o.w ? clamp(Math.max(fov, fovFor(o.w / A, D)), 10, 88) : A < 1 ? Math.min(85, fov * 1.3) : fov, dof: o.dof ?? 0.3 };
  });
  f.bars = o.bars; f.keep = o.keep;
  return f;
}
export const live = (fn, o = {}) => Object.assign(mark(fn), o);
export function cut(g, c) { if (c === undefined) return; if (typeof c === 'function' && !c.isCam) c = c(g); if (c !== g.cam || c?.again) g.camera(c); }

// Coverage for a group. spec: { wide: cam, <role>: cam | [cams], <role>!: close cam }.
// Returns a chooser that opens wide, favours singles on strong lines and never holds one angle too long.
const STRONG = /angry|furious|outraged|shout|menace|whisper|incredulous|deadpan|grief|scheming|fear|tender|solemn|smug|cold/;
export function cover(spec, o = {}) {
  let last = null, run = 0, count = 0; const turn = {};
  const pickOne = (k, v) => { if (!Array.isArray(v)) return v; turn[k] = ((turn[k] ?? -1) + 1) % v.length; return v[turn[k]]; };
  const C = (g, e) => {
    const role = e.who, one = spec[role] || spec[e.role], tight = spec[role + '!'];
    let c;
    const strong = STRONG.test(e.mood) || e.how === 'cue' || e.how === 'cut';
    if (!one) c = spec.wide;
    else if (count === 0 && spec.wide && !o.noOpen) c = spec.wide;
    else if (strong && tight) c = pickOne(role + '!', tight);
    else if (spec.wide && !strong && (e.how === 'over' || e.how === 'quick' || (run >= (o.every || 3)))) c = spec.wide;
    else c = pickOne(role, one);
    count++; if (c === spec.wide) run = 0; else run++;
    last = c; return c;
  };
  return Object.assign(C, spec, { reset() { count = 0; run = 0; return C; }, get last() { return last; } });
}

// ------------------------------------------------------------------ directed conversation
// talk(g, 'block', { 0: step | [steps], cover: C, <cue>: fn, keep, end })
// Numbers count spoken lines. A step is a camera, the name of one, or an action. Actions that return a generator
// run alongside unless wrapped in wait().
export const wait = f => Object.assign(g => f(g), { waits: true });
function plan(g, id, P, bg) {
  const src = g.block(id), o = {}, out = []; let n = 0, k = 0, chain = null;
  if (P.free) o.free = true;
  const step = s => {
    if (typeof s === 'string') return () => cut(g, s === 'auto' ? null : P.cover?.[s] ? [].concat(P.cover[s])[0] : s);
    if (isCam(s)) return () => cut(g, s);
    return () => { const r = s(g); if (s.waits) return r; if (isGen(r)) g.spawn(r); };
  };
  for (const key in P) {
    if (/^(\d+|end|cover|each|free|release)$/.test(key)) continue;
    const v = P[key];
    if (typeof v === 'function' && !isCam(v)) o[key] = v;
    else if (v) { const fns = [].concat(v).map(step); o[key] = () => { let hold; for (const f of fns) { const r = f(); if (r) hold = r; } return hold; }; }
  }
  for (const e of src) {
    if (e.k !== 'say') { out.push(e); continue; }
    const list = [].concat(P[n] ?? []).filter(Boolean), i = n++;
    const own = list.some(s => typeof s === 'string' || isCam(s));
    const fns = list.map(step), key = `_${k++}`;
    o[key] = () => {
      g.state.lineN = (g.state.lineN || 0) + 1; g.state.speaker = g.who(e.who) || g.who(e.role);
      let hold;
      for (const f of fns) { const r = f(); if (r) hold = r; }
      if (!own && P.cover) cut(g, typeof P.cover === 'function' ? P.cover(g, e, i) : [].concat(P.cover[e.who] || P.cover.wide)[0]);
      if (P.each) P.each(g, e, i);
      return hold;
    };
    const prev = out[out.length - 1];
    if (!bg && (e.how === 'cut' || e.how === 'over') && prev?.k === 'say') {
      // an interruption has to follow its line directly, so its step waits alongside
      const run = o[key];
      if (!chain) {
        const C = chain = { list: [], max: g.length(prev) + 3 };
        o[key] = () => {
          if (g.ff) { for (const c of C.list) c.run(); return; }
          g.spawn((function* () {
            let t = 0;
            for (const c of C.list) {
              while (g.dlg?.line !== c.e && g.talking && t < C.max && !g.ff && !g.skipTalk) { t += g.dt; yield; }
              c.run();
            }
          })());
        };
        out.splice(out.length - 1, 0, { k: 'do', id: key });
      }
      chain.list.push({ e, run }); chain.max += g.length(e) + 1;
      out.push(e);
    } else { chain = null; out.push({ k: 'do', id: key }, e); }
  }
  if (P.end) { o._end = () => { for (const s of [].concat(P.end)) { const r = step(s)(); if (r) return r; } }; out.push({ k: 'do', id: '_end' }); }
  return { B: out, o };
}
export function* talk(g, id, P = {}) {
  const { B, o } = plan(g, id, P, false), it = g.talk(B, o);
  let v = it.next(); if (g.talking && typeof id === 'string') g.talking.id = id;
  while (!v.done) { const x = yield v.value; v = it.next(x); }
  g.state.lineN = (g.state.lineN || 0) + 1; g.state.speaker = null;
  if (P.release) g.camera(null);
  return v.value;
}
export function say(g, id, P = {}, o = {}) { const c = plan(g, id, P, true); return g.say(c.B, { ...c.o, ...o }); }
// Spoken lines i..j of a block, with whatever leads into them.
export function part(g, id, i, j = 999) {
  const out = []; let n = -1;
  for (const e of g.block(id)) { if (e.k === 'say') n++; const at2 = e.k === 'say' ? n : n + 1; if (at2 >= i && at2 < j) out.push(e); }
  return out;
}
export const lengthOf = (g, id) => g.block(id).reduce((s, e) => s + (e.k === 'say' ? g.length(e) + 0.3 : e.sec || 0), 0);
export const heard = (g, max = 30) => g.till(() => !g.speaking, max);
// A choice between replies: [[block, q, plan, label, text], ...]
export function* choose(g, opts, o = {}) {
  const i = yield g.choose(opts.map(([b, q, , label, text]) => ({ text: text || g.block(b).find(e => e.k === 'say').text, q, label })), o);
  const [b, , P] = opts[i];
  if (b) yield talk(g, b, { cover: o.cover, ...P });
  return i;
}

// ------------------------------------------------------------------ acting
const dur = { drink: 1.6, nod: 1, yes: 1, no: 1.1, headshake: 1.1, point: 1.2, fist: 1, hit: 0.8, punch: 0.8, flinch: 0.9, pick: 0.9, kick: 1, jump: 1, swing: 1.2, slap: 0.9, shove: 0.9, toss: 0.9, tip: 1.2, recoil: 1.2, duck: 1.2, spin: 1.2 };
export const act = (who, a, sec) => g => { g.who(who)?.act(a, sec || dur[a] || 1.35); };
export const pose = (who, a) => g => { const p = g.who(who); if (p) p.anim = a; };
export const over = (who, a) => g => { g.who(who)?.overlay(a); };
export const look = (who, to) => g => { for (const w of [].concat(who)) g.who(w)?.look(to); };
export const face = (who, to, now) => g => { g.who(who)?.face(to, now); };
export const feel = (who, m) => g => { g.who(who)?.feel(m); };
export const hold = (who, p) => g => { g.who(who)?.hold(p); };
export const sfx = (n, v = 0.8, r = 1) => g => g.sfx(n, v, r);
export const music = m => g => g.setMusic(m);
export const walk = (who, to, o) => g => { g.who(who)?.walk(to, o); };
export const sip = who => g => { g.who(who)?.act('drink', 1.6); g.after(0.7, () => g.sfx('sip', 0.45)); };
export const both = (...fs) => g => { for (const f of fs) go(g, f); };
// `sec` into the line (or a share of it when negative), dropped if the talk has moved on. `sure` runs it regardless.
export const after = (sec, f, sure) => g => {
  if (g.ff || g.skipTalk) { if (sure) go(g, f); return; }
  const n = g.state.lineN, alive = () => n === g.state.lineN && (g.talking || g.speaking);
  g.spawn((function* () {
    yield; if (g.cueS?.kind === 'cue') yield g.till(() => g.cueS?.kind !== 'cue' || !alive(), 4);
    const s = g.dlg || g.bg; yield sec < 0 ? (s?.dur || 2) * -sec : sec;
    if (sure || (alive() && !g.ff)) { if (isCam(f) || typeof f === 'string') cut(g, f); else go(g, f); }
  })());
};
export const sure = (sec, f) => after(sec, f, true);

// ------------------------------------------------------------------ blocking
export function forever(g, body) { return g.spawn((function* () { for (;;) { while (g.ff) yield () => !g.ff; yield body(g); if (!g.ff) yield; } })(), true); }
export const extra = (model, where, anim = 'idle', o = {}) => [where, anim, { model, extra: true, ...o }];
export function fadeIn(g, sec = 0.8) { if (g.ff) { g.fadeV = 0; return; } g.fadeV = 1; return g.fade(0, sec); }
export function* fadeOut(g, sec = 0.8) { yield g.fade(1, sec); }
// A quick dip to black that hides a rearrangement.
export function* dip(g, fn, sec = 0.25) { yield g.fade(1, sec); fn(); g.jumped = true; yield g.fade(0, sec); }
// Sits someone down where they are headed.
export function seat(a, where, anim = 'sit') { a.ride = null; a.once = null; return a.sit(where, anim); }
// Gets someone up onto a spot.
export function rise(a, where, anim = 'idle') { a.ride = null; a.once = null; a.over = null; return a.place(where, anim); }
// Walks to a seat and sits.
export const toSeat = (a, where, anim = 'sit', o = {}) => a.walk(where, { then: anim, ...o });
// Keeps a prop in someone's frame.
export function attach(g, id, to, dx = 0, dy = 0, dz = 0, dry = 0) {
  const p = g.p(id), f = () => { const q = g.pos(to), [x, y, z] = g.up(q, dx, dy, dz); Object.assign(p, { x, y, z, ry: q.ry + dry }); };
  f(); return g.tick(f);
}
// Walks beside the player at an offset while they roam.
export function beside(g, who, dx, dz, o = {}) {
  const a = g.a(who); let on = true;
  const stop = g.tick(dt => {
    if (!on || a.walker) return;
    const m = g.me.b, ry = o.yaw ?? m.ry, c = Math.cos(ry), s = Math.sin(ry);
    const tx = m.x + dx * c + dz * s, tz = m.z - dx * s + dz * c, d = Math.hypot(tx - a.x, tz - a.z);
    if (d > 12) { a.place([tx, tz, ry], 'idle'); return; }
    if (d > 0.35 || (a.b.speed > 0.2 && d > 0.12)) { if (a.seated) a.anim = 'idle'; a.faceTo = undefined; a.b.move(g.w, (tx - a.x) / d, (tz - a.z) / d, clamp(d * 2.2, 0.6, o.max || 3.2), dt, !!o.ghost); }
    else { a.b.move(g.w, 0, 0, 1.5, dt, true); if (!m.speed) a.b.face(m.x, m.z, dt, 3); }
  });
  return () => { on = false; stop(); a.b.vx = a.b.vz = a.b.speed = 0; };
}
// A looping sound that outlives games.
export function bed(g, name, v = 0.4, r = 1) {
  const B = (g.state.beds ||= {}); B[name] = { v, r };
  if (!g.state.bedOn) { g.state.bedOn = true; g.tick(() => { for (const k in B) if (B[k].v > 0) g.loops[k] = B[k]; else delete g.loops[k]; }); }
  g.loop(name, v, r); return B[name];
}
// A sound repeated until stopped.
export function every(g, sec, fn, first = 0) { let t = first; return g.tick(dt => { if ((t -= dt) <= 0) { t = sec; fn(g); } }); }
// A soft light on whoever the camera is on (gfx/common.js).
export function key(g, i = 0.15, c = '#ffd8b0', o = {}) { g.vars.key = i ? { i, c, ...o } : null; }
// Eases the grade.
export const grade = (g, to, sec = 2) => g.tween(g.grade, to, sec);

// g.explore that counts every offered line and can stage each.
export function roam(g, items, o = {}) {
  for (const it of items) {
    if (it.say) g.block(it.say);
    if (it.line) {
      g.block(it.line); const d = it.do;
      it.do = function* (g, x) {
        const c0 = g.cam; let r = it.pre?.(g); if (isGen(r)) yield r;
        yield talk(g, it.line, typeof it.plan === 'function' ? it.plan(g) : it.plan || {});
        r = d?.(g, x); if (isGen(r)) yield r;
        if (it.opt) g.camera(c0);
      };
    }
  }
  return g.explore(items, o);
}

// ------------------------------------------------------------------ life in the alley
const CROWD = ['bowler', 'bowler2', 'bowler3', 'bowler4', 'patron', 'patron2', 'man', 'woman2', 'man2', 'woman'];
// Background people for a scene's cast. lanes: lane numbers with a bowler; seats: anchors with someone sitting.
export function crowd({ lanes = [], seats = [], stand = [], seed = 0 } = {}) {
  const c = {}; let i = seed;
  const m = () => CROWD[i++ % CROWD.length];
  for (const l of lanes) c[`bg${l}`] = extra(m(), [laneX(l), 3.6, PI], 'idle');
  seats.forEach((s, j) => { c[`sit${j}`] = extra(m(), s, /^bar/.test(s) ? 'sitStool' : ['sit', 'sitTalk', 'sit', 'sitSlouch', 'sitForward'][j % 5], j % 3 === 1 ? { hold: 'beer' } : {}); });
  stand.forEach(([w, anim], j) => { c[`st${j}`] = extra(m(), w, anim || 'idle'); });
  return c;
}
export function liven(g, o = {}) {
  let j = 0;
  for (const id in g.cast) {
    const a = g.cast[id]; if (!a.extra) continue;
    if (id.startsWith('bg')) {
      const lane = +id.slice(2), d0 = (o.delay ?? 0.5) + j++ * 2.3;
      forever(g, function* () {
        yield d0 * (a.bowled ? 0 : 1) + 1 + g.rand() * 4; a.bowled = true;
        if (g.vars.hush || a.hidden) { yield 2; return; }
        yield g.bowl({ who: id, lane, cpu: 0.7, bg: true, rolls: 1, vol: o.vol ?? 0.16 });
      });
    } else if (id.startsWith('sit')) {
      forever(g, function* () {
        yield 3 + g.rand() * 7; if (g.vars.hush || a.hidden || a.once) return;
        a.act(a.held ? 'drink' : ['nod', 'laughOnce', 'clap', 'shrug', 'point'][Math.floor(g.rand() * 5)], 1.5);
      });
    }
  }
}
// Everyone in the background reacts.
export function gasp(g, anim = 'gasp', to) {
  for (const id in g.cast) { const a = g.cast[id]; if (!a.extra || a.hidden || id.startsWith('bg')) continue; a.act(anim, 1.2); if (to) a.look(to); }
}
// Leaves a rack standing on a lane, or clears it with [].
export function rack(g, lane, pins) {
  const r = new LaneRun(g, { lane, who: null }); r.setRack(pins); r.st.phase = 'idle'; r.st.bg = true; return r;
}
export function unrack(g, lane) { g.state.lanes?.[`bowl${lane}`]?.run.dispose(); }
// One delivery by someone else, watched.
export const watch = (g, who, o = {}) => g.bowl({ who, cpu: 0.8, rolls: 1, back: false, ...o });

// A delivery staged by hand for inserts. Returns a handle:
//   const R = staged(g, { lane, who, force, ball, style });
//   R.ready(); yield R.approach(rate, until); yield R.roll(rate, until); R.seek(t); R.done();
export function staged(g, o = {}) {
  const who = o.who ? g.a(o.who) : null;
  const run = new LaneRun(g, { lane: o.lane || 0, who, ball: o.ball, style: o.style || 'steady', vol: o.vol ?? 0.8, foul: !!o.foul });
  run.cpu = true; run.setRack(o.pins || [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  run.prepare(o.launch || { x: 0.2, a: 0, v: 8, rev: 300, rot: 40 }, o.force ?? 'strike'); run.work(1e9);
  const R = {
    run, st: run.st, out: run.out, hit: run.out.hitT,
    P: (x, y, d) => run.P(x, d, y),
    ready() { run.ready(run.out.launch.x); return R; },
    *approach(rate = 1, until = 1.5) {
      if (run.st.phase !== 'approach') { if (run.st.phase !== 'ready') R.ready(); run.deliver({ rate, foul: !!o.foul }); }
      run.rate = rate;
      while (run.st.phase === 'approach' && run.t < until && !g.ff) { run.tick(g.dt); yield; }
      if (g.ff && run.st.phase === 'approach' && until >= 1.5) run.release();
    },
    seek(t) { if (run.st.phase !== 'roll' && run.st.phase !== 'settled') { if (!run.released) { run.t = 1.5; run.release(); } } run.st.phase = 'roll'; run.pt = clamp(t, 0, run.out.dur); run.endT = run.out.dur; run.ev = run.out.events.findIndex(e => e.t > run.pt); if (run.ev < 0) run.ev = run.out.events.length; run.pose(run.pt); return R; },
    *roll(rate = 1, until = 99) {
      if (!run.released) R.seek(0);
      run.endT = run.out.dur; run.st.phase = 'roll';
      while (run.pt < Math.min(until, run.out.dur) && !g.ff) { run.tick(g.dt, typeof rate === 'function' ? rate(run.pt - R.hit) : rate); yield; }
      run.loop(0);
    },
    // a camera in lane space: fn(R, t) -> { pos: [x, y, d], at: [x, y, d], fov, dof, w }
    cam(fn) {
      let t = 0, n = -1;
      return live((dt, g, St) => {
        if (n !== g.camN) { n = g.camN; t = 0; } t += dt;
        const c = fn(R, t, run.st.ball), A = aspectOf(g, St), pos = run.P(c.pos[0], c.pos[2], c.pos[1]), look = run.P(c.at[0], c.at[2], c.at[1]);
        const D = Math.hypot(pos[0] - look[0], pos[1] - look[1], pos[2] - look[2]);
        return { pos, at: look, fov: c.w ? clamp(Math.max(c.fov || 40, fovFor(c.w / A, D)), 10, 88) : (c.fov || 40) * (A < 1 ? 1.3 : 1), dof: c.dof ?? 0.4, k: c.k || 0, roll: c.roll || 0 };
      });
    },
    done() { run.dispose(); },
  };
  return R;
}

// A decision made inside a custom game, remembered across resumes like a choice.
// `play(def)` is a generator returning an index; `blocks` are the replies it may lead to.
export function* decide(g, blocks, play) {
  for (const b of blocks) if (b) g.block(b);
  const n = g.pickN++;
  let i = g.picks[n];
  if (!g.ff || i === undefined) i = yield play(g.forced !== undefined ? g.forced : 0);
  g.picks[n] = i; return i;
}

// Walk and talk under the player's own control. Companions keep pace; the pace fits the talk.
// o: { with: [[id, dx, dz]], plan, goal, r }
export function* amble(g, to, block, o = {}) {
  const p = g.pos(to), yaw = toward(g.me, p);
  const stops = (o.with || []).map(([id, dx, dz]) => beside(g, id, dx, dz, { yaw, max: 2.8 }));
  const voice = block ? say(g, block, o.plan || {}) : { done: true };
  const len = block ? lengthOf(g, block) : 5, base = g.w.indoor ? 1.6 : 1.9, mul = o.mul || clamp(dist2(g.me, p) / Math.max(4, len) / base, 0.6, 1);
  g.camera(null); g.me.face(yaw, true); g.camYaw = yaw;
  yield g.go(p, o.goal || 'Keep walking', { r: o.r || 1.8, mul, each: o.each });
  if (!voice.done && !o.cutShort) yield g.till(() => voice.done, o.linger ?? 25);
  for (const s of stops) s();
}
