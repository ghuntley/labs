// Staging helpers shared by the late chapters. Pure: runs headless.
import { clamp, damp, wrap, dist2 } from '../../core/world.js';
import { lerp, EASE, grade } from '../../core/sim.js';
import { hasProp } from '../../core/ext.js';
import { TEMPO } from '../../core/cues.js';
import { K } from './tuning.js';

export { clamp, damp, wrap, dist2, lerp, EASE, grade };
export const PI = Math.PI;

const isGen = x => x && typeof x.next === 'function' && typeof x[Symbol.iterator] === 'function';
export const run = (g, f, ...a) => { if (!f) return; const r = f(g, ...a); if (isGen(r)) g.spawn(r); return r; };

// ------------------------------------------------------------------ directed conversation
// talk(g, 'block', { 0: 'cam', 2: ['cam', fn], 3: fn, 4: '!close walter', end: fn, cueName: fn, by: { walter: 'cam' } })
// Numbers count the spoken lines of the block. A string names a camera, '!shot who' uses the automatic framer,
// an object is a camera, a function acts (and may return a generator to wait for).
function compile(g, id, plan = {}, bg = false) {
  const B = g.block(id), o = {}, out = [];
  for (const k in plan) if (typeof plan[k] === 'function' && !/^\d+$|^end$/.test(k)) o[k] = plan[k];
  if (plan.cams) o.cams = plan.cams; if (plan.free) o.free = true; if (plan.keepCam) o.keepCam = true;
  let n = 0, carry = [], cur = null;
  const add = (list, spec, key) => {
    for (const s of [].concat(spec)) {
      if (s == null) continue;
      if (typeof s === 'string' && s[0] === '!') {
        const [shot, ...args] = s.slice(1).split(' ');
        if (g.cam || cur) { const c = `_${key}a`; o[c] = g => { g.camera(null); }; list.push({ k: 'do', id: c }); cur = null; }
        list.push({ k: 'cam', shot, args });
      } else if (typeof s === 'function' && !s.isCam) { const c = `_${key}_${list.length}`; o[c] = g => { const r = s(g); return isGen(r) || (r && r.pts && 'done' in r) || r?.wait ? r : undefined; }; list.push({ k: 'do', id: c }); }
      else { const c = `_${key}c`; cur = s; o[c] = g => { g.camera(typeof s === 'string' ? (plan.cams?.[s] || s) : s); s.reset?.(); }; list.push({ k: 'do', id: c }); }
    }
  };
  for (let i = 0; i < B.length; i++) {
    const e = B[i];
    if (e.k !== 'say') { out.push(e); continue; }
    let spec = plan[n];
    if (spec === undefined && plan.by && plan.by[e.who] !== undefined) spec = plan.by[e.who];
    const list = carry; carry = [];
    if (spec !== undefined) add(list, spec, n);
    if (list.length) {
      if (e.how === 'cut' || e.how === 'over') {
        // keep the interruption joined to the line before it: act without breaking the pair
        const fns = list.filter(x => x.k === 'do').map(x => o[x.id]), prev = [...out].reverse().find(x => x.k === 'say');
        const c = `_late${n}`;
        o[c] = g => {
          if (g.ff || bg) { for (const f of fns) run(g, f); return; }
          const at = prev ? g.length(prev) * (e.how === 'cut' ? 0.7 : 0.85) : 0;
          g.spawn((function* () { let t = 0; while (t < at && !g.ff && g.dlg?.line !== e && g.talking) { t += g.dt; yield; } for (const f of fns) run(g, f); })());
        };
        const j = out.lastIndexOf(prev); out.splice(j < 0 ? out.length : j, 0, { k: 'do', id: c });
      } else out.push(...list);
    }
    out.push(e); n++;
  }
  if (plan.end) { const list = []; add(list, plan.end, 'end'); out.push(...list); }
  return { B: out, o };
}
export function* talk(g, id, plan) {
  const { B, o } = compile(g, id, plan);
  const gen = g.talk(B, o);
  // remember which block is playing, for previews and tests
  const r = yield (function* () { const it = gen; let v = it.next(); if (g.talking) g.talking.id = id; while (!v.done) { const x = yield v.value; v = it.next(x); } return v.value; })();
  return r;
}
export function say(g, id, plan = {}, o = {}) { const c = compile(g, id, plan, true); return g.say(c.B, { ...c.o, ...o }); }
// A choice whose replies are directed like talk(). opts: [[block, q, plan, label], ...]
export function* pick(g, opts, o = {}) {
  const i = yield g.choose(opts.map(([b, q, , label, text]) => ({ text: text || g.block(b).find(e => e.k === 'say').text, q, label })), o);
  const [b, , plan] = opts[i]; yield talk(g, b, plan || {});
  return i;
}
// Waits for background speech to finish.
export const hush = (g, max = 30) => g.till(() => !g.speaking, max);
// Makes a tween something a cue waits for.
export const wait = t => Object.assign(t, { wait: true });

// ------------------------------------------------------------------ places and cameras
export const P = (g, at) => g.pos(at);
export const mid = (g, a, b, t = 0.5) => { a = g.pos(a); b = g.pos(b); return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), ry: a.ry }; };
export const toward = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
// A place `d` metres from `a` toward `b`, facing `a` (or `b` with back).
export function near(g, a, b, d = 1, side = 0) {
  a = g.pos(a); b = g.pos(b); const r = toward(a, b), p = g.rel({ ...a, ry: r }, side, d, PI); return g.w.free(p);
}
export const facing = (g, at, to) => { const p = g.pos(at); return { ...p, ry: toward(p, g.pos(to)) }; };
export const spot = (g, at, dx = 0, dz = 0, dry = 0) => g.w.free(g.rel(at, dx, dz, dry));

export function headY(a) {
  if (!a?.b) return 1.2;
  const n = a.anim || '';
  if (/^(lie|fall)/.test(n)) return 0.3 + a.dy;
  if (/^(bath|recline|lounge|float)/.test(n)) return 0.85 + a.dy;
  if (/^(sitGround|sitBed)/.test(n)) return 0.9 + a.dy;
  if (/^kneel/.test(n)) return 1.2 + a.dy;
  if (/^crouch/.test(n)) return 1.05 + a.dy;
  if (/^(sit|slump|drive)/.test(n)) return 1.25 + a.dy;
  return 1.62 * (a.scale || 1) + a.dy;
}
const head = (g, S, who) => {
  const a = g.who(who); if (!a) { const p = g.pos(who); return [p.x, p.y + 1.2, p.z]; }
  const h = S?.figs?.[a.id]; if (h && h.posed && !a.hidden) return [h.head.x, h.head.y, h.head.z];
  return [a.x, a.y + headY(a), a.z];
};
// Keeps a camera inside the room: pulls it toward its subject until the line is clear.
function safe(g, at, pos, minH = 1.4) {
  const dx = pos[0] - at[0], dz = pos[2] - at[2], L = Math.hypot(dx, dz); if (L < 0.05) return pos;
  const r = Math.max(0.5, g.w.ray(at[0], at[2], dx / L, dz / L, L + 0.25, minH) - 0.25), k = Math.min(1, r / L);
  const y = at[1] + (pos[1] - at[1]) * k;
  return [at[0] + dx * k, g.w.indoor ? Math.min(y, g.w.ceil - 0.12) : y, at[2] + dz * k];
}
// Marks a function as a camera so that talk() can tell it from an action.
export const shot = (f, reset) => Object.assign(f, { isCam: true, reset });
// Finds a clear place for the camera around a subject. On screen it tests the real geometry.
function orbit(g, S, at, base, d, h, offs, keep, free) {
  if (!free && S?.around) {
    const r = S.around(new S.THREE.Vector3(...at), base + offs[0], d, h, { keep: keep.filter(Boolean), offs: offs.map(o => o - offs[0]) });
    return { off: [r.p.x - at[0], r.p.y - at[1], r.p.z - at[2]], k: Math.min(1, r.r / d) };
  }
  let pos = null, best = -1;
  for (const off of offs) {
    const r = base + off, q = [at[0] + Math.sin(r) * d, at[1] + h, at[2] + Math.cos(r) * d];
    if (free) { pos = q; break; }
    const s = safe(g, at, q), L = Math.hypot(s[0] - at[0], s[2] - at[2]);
    if (L > best + 0.05) { best = L; pos = s; }
    if (L > d * 0.8) break;
  }
  return { off: [pos[0] - at[0], pos[1] - at[1], pos[2] - at[2]], k: Math.min(1, Math.hypot(pos[0] - at[0], pos[2] - at[2]) / d) };
}
const settle = (at, o, push, u, fov, e) => {
  const L = Math.hypot(...o.off) || 1, m = Math.max(0.5, 1 - push * u / L);
  return { pos: [at[0] + o.off[0] * m, at[1] + o.off[1] * m, at[2] + o.off[2] * m], at, fov: clamp(fov * (1 / Math.max(o.k, 0.3)) ** e, 15, 78) };
};
// A shot of one person, safe in shared sets. a: angle off their facing (or off the line to `from`).
export function single(who, { a = 0.45, d = 1.8, h = 0, fov = 36, from, push = 0.08, sec = 6, dof = 0.6, drop = 0.12, roll = 0, free = false } = {}) {
  let o = null, t = 0, at0 = null;
  return shot((dt, g, S) => {
    const p = g.who(who), hd = head(g, S, who);
    if (!o || !S) {
      const f = from && g.pos(from); let base = f && p ? toward(p.b, f) : p ? p.ry : g.pos(who).ry;
      if (f && p && p.seated) base = p.ry + clamp(wrap(base - p.ry), -1.1, 1.1);
      at0 = hd.slice();
      o = orbit(g, S, [hd[0], hd[1] - drop, hd[2]], base, d, h, [a, a + 0.3, a - 0.25, -a, a + 0.7, -a - 0.5, 0, a + 1.2], [p], free);
    }
    t += dt; for (let i = 0; i < 3; i++) at0[i] = damp(at0[i], hd[i], 3, dt);
    return { ...settle([at0[0], at0[1] - drop, at0[2]], o, push, EASE.inOut(clamp(t / sec, 0, 1)), fov, 0.8), dof, roll };
  }, () => { o = null; t = 0; });
}
// A two-shot from the side of the line between a and b.
export function pair(a, b, { side = 1, a: off = 0, d = 2.4, h = 0.05, fov = 42, dof = 0.35, drop = 0.2, push = 0.15, sec = 8, free = false } = {}) {
  let t = 0, m0 = null, o = null;
  return shot((dt, g, S) => {
    const A = head(g, S, a), B = head(g, S, b), m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - drop, (A[2] + B[2]) / 2];
    if (!o || !S) {
      const gap = Math.hypot(B[0] - A[0], B[2] - A[2]); m0 = m;
      o = orbit(g, S, m, Math.atan2(B[0] - A[0], B[2] - A[2]) + side * PI / 2 + off, d + gap * 0.8, h, [0, 0.4, -0.4, 0.8, -0.8, PI, PI + 0.5, PI - 0.5], [g.who(a), g.who(b)], free);
    }
    t += dt; for (let i = 0; i < 3; i++) m0[i] = damp(m0[i], m[i], 3, dt);
    return { ...settle(m0.slice(), o, push, EASE.inOut(clamp(t / sec, 0, 1)), fov, 0.7), dof };
  }, () => { o = null; t = 0; });
}
// A soft key light that rides beside whatever camera is live, so faces read in the dark.
export function key(g, i = 0.22, c = '#ffd8b0', o = {}) {
  const L = g.effect('key', 'light', [0, 2, 0], { c, i, r: o.r || 7, kind: 'fill' });
  g.vars.key = { i, side: o.side ?? 0.8, up: o.up ?? 0.6, dist: o.dist || 2 };
  return L;
}
// A fixed camera given in the frame of an anchor: [left, up, ahead] for the eye and the target.
export function rel(g, at, eye, look, o = {}) {
  const p = g.pos(at), c = { pos: g.up(p, ...eye), at: g.up(p, ...look), fov: 45, ...o };
  if (o.to) c.to = g.up(p, ...o.to); if (o.at2) c.at2 = g.up(p, ...o.at2);
  if (o.safe) { c.pos = safe(g, c.at, c.pos); if (c.to) c.to = safe(g, c.at, c.to); }
  return c;
}
export const cam = (pos, at, fov = 45, o = {}) => ({ pos, at, fov, ...o });
// A named camera of the set, pushed in a little.
export function named(g, n, o = {}) {
  const c = { ...g.camNamed(n), ...o };
  if (o.push && Array.isArray(c.pos) && Array.isArray(c.at)) { c.to = c.pos.map((v, i) => lerp(v, c.at[i], o.push)); c.sec ||= 8; }
  return c;
}
// Follows something from a fixed offset in its own frame.
export const ride = (id, eye, look, fov = 50, o = {}) => shot((dt, g) => {
  const p = g.props[id] || g.who(id) || g.me; return { pos: g.up(p, ...eye), at: g.up(p, ...look), fov, ...o };
});
// A slow handheld drift around a fixed camera.
export function drift(c, amp = 0.04, rate = 0.5) {
  let t = 0;
  return shot((dt, g) => { t += dt; const C = typeof c === 'string' ? g.camNamed(c) : c; return { ...C, pos: [C.pos[0] + Math.sin(t * rate) * amp, C.pos[1] + Math.sin(t * rate * 1.3 + 1) * amp * 0.6, C.pos[2] + Math.cos(t * rate * 0.7) * amp] }; });
}
// A camera that swims: for the woozy and the dreaming.
export function swim(c, amt = () => 1) {
  let t = 0;
  return shot((dt, g, S) => {
    t += dt; const k = (typeof amt === 'function' ? amt(g) : amt) * (S ? Math.max(0.25, S.opts.motion) : 1);
    const C = typeof c === 'function' ? c(dt, g, S) : typeof c === 'string' ? g.camNamed(c) : c;
    return { ...C, pos: [C.pos[0] + Math.sin(t * 0.9) * 0.12 * k, C.pos[1] + Math.sin(t * 1.3) * 0.07 * k, C.pos[2]], fov: (C.fov || 45) * (1 + Math.sin(t * 0.7) * 0.08 * k), roll: (C.roll || 0) + Math.sin(t * 0.8) * 0.12 * k };
  });
}

// ------------------------------------------------------------------ acting
export const act = (who, anim, sec = 1.4) => g => { g.who(who)?.act(anim, sec); };
export const pose = (who, anim) => g => { g.who(who)?.pose(anim); };
export const look = (who, at) => g => { g.who(who)?.look(at); };
export const turn = (who, at) => g => { g.who(who)?.face(at); };
export const sfx = (n, v = 1, r = 1) => g => { g.sfx(n, v, r); };
export const sip = who => g => { g.who(who)?.act('drink', 1.3); g.after(0.6, () => g.sfx('sip', 0.5)); };
export const go = (who, to, o) => g => { g.who(who)?.walk(to, o); };
export const beat = sec => function* () { yield sec; };
// A loop that runs for the life of the scene.
export function forever(g, body) { return g.spawn((function* () { for (;;) { while (g.ff) yield () => !g.ff; yield body(g); if (!g.ff) yield; } })(), true); }
// Background life: now and then one of these people does something small.
export function idle(g, ids, anims = ['drink', 'nod', 'shrug'], every = 5) {
  return forever(g, function* () { yield every * (0.6 + g.rand() * 0.8); const a = g.who(ids[Math.floor(g.rand() * ids.length)]); if (a && !a.hidden && !a.once && !a.walker) a.act(anims[Math.floor(g.rand() * anims.length)], 1.3); });
}
// Someone strolling back and forth.
export function stroll(g, id, pts, o = {}) {
  const a = g.a(id); let i = 0; return forever(g, function* () { yield a.walk(pts[i++ % pts.length], { speed: o.speed || 1.2, direct: true }); yield (o.pause ?? 2) * (0.5 + g.rand()); });
}
export const extra = (model, at, anim = 'idle', o = {}) => [at, anim, { model, extra: true, ...o }];
// Keeps a prop in step with a person or another prop.
export function attach(g, prop, to, dx = 0, dy = 0, dz = 0, dry = 0) {
  const p = typeof prop === 'string' ? g.p(prop) : prop;
  const f = () => { const q = g.pos(to), [x, y, z] = g.up(q, dx, dy, dz); p.x = x; p.y = y; p.z = z; p.ry = q.ry + dry; };
  f(); return g.tick(f);
}
// A continuous sound that outlives games (which clear the loops).
export function bed(g, name, v = 0.5, r = 1) {
  const B = (g.state.beds ||= {}); B[name] = { v, r };
  if (!g.state.bedOn) { g.state.bedOn = true; g.tick(() => { for (const k in B) if (B[k].v > 0) g.loops[k] = B[k]; else delete g.loops[k]; }); }
  g.loop(name, v, r); return B[name];
}
export const own = (name, fallback) => (hasProp(name) ? name : fallback);
export function* fadeOut(g, sec = 0.8) { yield g.fade(1, sec); }
export function fadeIn(g, sec = 1) { g.fadeV = 1; return g.fade(0, sec); }
// A cut under black.
export function* cutaway(g, fn, sec = 0.35) { yield g.fade(1, sec); fn(); g.jumped = true; yield g.fade(0, sec); }

// Cabin scenes: tell the set how fast the road goes by.
export function driving(g, speed, road = 'city', o = {}) { g.vars.drive = { ...g.vars.drive, speed, road, ...o }; bed(g, 'engine', speed ? 0.25 : 0, 0.8 + speed / 40); }

// ------------------------------------------------------------------ custom games
export const help = (keys, touch, pad) => ({ keys, touch, pad: pad || keys });
export const HELP = {
  tap: v => help(`Space to ${v}`, `Tap to ${v}`, `A to ${v}`),
  hold: v => help(`Hold Space to ${v}`, `Hold to ${v}`, `Hold A to ${v}`),
  lr: v => help(`A / D to ${v}`, `Drag left or right to ${v}`, `Stick to ${v}`),
};
// Wraps a custom game with scoring. def.update may call G.hit(q, label) and G.miss(label).
export function game(g, def) {
  const G = { hits: 0, misses: 0, perfect: 0, mode: 'tap', ...def };
  G.hit = (q = 1, label) => { G.hits++; if (q === 2) G.perfect++; g.judge(q, label); return q; };
  G.miss = label => { G.misses++; g.judge(0, label || 'Missed'); return 0; };
  G.result = (x = {}) => ({ hits: G.hits, misses: G.misses, perfect: G.perfect, q: G.hits ? (G.hits + G.perfect) / (2 * (G.hits + G.misses)) : 0, ...x });
  const sk = def.skip; G.skip = g => ({ hits: 1, misses: 0, perfect: 0, q: 0.5, skipped: true, ...(typeof sk === 'function' ? sk(g, G) : sk || {}) });
  const st = def.start, up = def.update, en = def.end;
  G.start = g => st?.(g, G); G.update = (dt, inp, g) => up(dt, inp, g, G); G.end = (g, r) => en?.(g, r, G);
  const au = def.auto; G.auto = g => au(g, G) || {};
  return g.play(G);
}
// Beats elapsed on the music, falling back to the scene clock.
export function metronome(g, track = g.music) {
  const spb = 60 / (TEMPO[track] || 100), M = { spb, t: 0, beat: 0 };
  const at = g.h?.beat?.(); if (at != null) M.t = at;
  g.tick(dt => {
    M.t += dt; const now = g.h?.beat?.();
    if (now != null && g.music === track) { let e = ((now - M.t) % spb + spb * 1.5) % spb - spb / 2; M.t += Math.abs(e) > 0.2 ? e : e * Math.min(1, dt * 4); }
    M.beat = M.t / spb;
  });
  M.beat = M.t / spb; return M;
}
// A press that arrives a little early still counts.
export class Late { constructor(ms = K.bufferMs) { this.ms = ms; this.at = -1e9; } press(t) { this.at = t; } take(t) { if ((t - this.at) * 1000 <= this.ms) { this.at = -1e9; return true; } return false; } }

// Draws a row of pips and a bar for custom tracks.
export const bar = (x, X, Y, W, H, c, r = 5) => { x.fillStyle = c; x.beginPath(); if (x.roundRect) x.roundRect(X, Y, Math.max(0, W), H, r); else x.rect(X, Y, Math.max(0, W), H); x.fill(); };
export const dot = (x, X, Y, R, c) => { x.fillStyle = c; x.beginPath(); x.arc(X, Y, Math.max(0, R), 0, 7); x.fill(); };

// A side panel painted on a canvas. `key` changes whenever it should repaint.
export const panel = (key, title, draw, o = {}) => ({ kind: 'draw', key, title, wide: o.wide, draw(el) { const c = document.createElement('canvas'); c.width = o.w || 480; c.height = o.h || 320; draw(c.getContext('2d'), c.width, c.height); el.append(c); if (o.text) { const t = document.createElement('div'); t.textContent = o.text; el.append(t); } } });

// Hold your nerve, or any short reaction: one prompt with a window. Returns 2, 1 or 0.
export function react(g, label, o = {}) {
  const win = (o.sec || K.reactSec) * g.window;
  return game(g, {
    kind: 'react', mode: 'tap', buttons: { act: o.verb || label }, goal: o.goal, cam: o.cam, help: HELP.tap(label.toLowerCase()), points: 0,
    start(g) { g.hud.prompt = label; },
    update(dt, inp, g, G) {
      o.each?.(dt, g, G); g.hud.track = { kind: 'bar', label, v: 1 - G.t / win };
      if (inp.press && G.t > 0.1) { G.hit(G.t < win * 0.5 ? 2 : 1, o.good); return G.result({ ok: true }); }
      if (G.t > win) { if (g.assist) { G.hit(1, o.good); return G.result({ ok: true }); } G.miss(o.bad || 'Too slow'); return G.result({ ok: false }); }
    },
    auto: (g, G) => ({ press: G.t > 0.3 }), skip: { ok: true },
  });
}

// g.explore that counts every discovery's line as offered, found or not.
export function roam(g, items, o) { for (const it of items) { if (it.say) g.block(it.say); if (it.line) g.block(it.line); } return g.explore(items, o); }

// A close shot of someone riding in the cabin, framed the way the set's own cameras are.
export function seatCam(who, close = false) {
  let c = null;
  return shot((dt, g, S) => {
    if (c && S) return c;
    const a = g.who(who), d = g.pos('driver'), h = head(g, S, who);
    const fx = Math.sin(d.ry), fz = Math.cos(d.ry), lx = fz, lz = -fx; // forward and left
    const along = (a.x - d.x) * fx + (a.z - d.z) * fz, side = (a.x - d.x) * lx + (a.z - d.z) * lz; // side: 0 driver, negative passenger
    const mid = -0.42, rear = along < -0.6, caged = g.tags.has('squad') || g.tags.has('taxi');
    const ha = (h[0] - d.x) * fx + (h[2] - d.z) * fz; // where the head is along the car; a partition stands 0.5 m behind the driver
    const ahead = rear ? (caged ? Math.max(0.35, -0.6 - ha) : 1.2) : 1.7, lat = rear ? mid - (side - mid) * (caged ? 0.7 : 0.45) : side * 0.5 + mid * 0.5 + (side - mid) * -0.28;
    const ox = lx * (lat - side) + fx * ahead, oz = lz * (lat - side) + fz * ahead;
    c = { pos: [h[0] + ox, h[1] + (rear && caged ? 0.1 : 0.04), h[2] + oz], at: [h[0], h[1] - 0.1, h[2]], fov: rear ? (caged ? (close ? 50 : 62) : close ? 34 : 42) : close ? 20 : 27, dof: 0.5 };
    return c;
  }, () => { c = null; });
}
