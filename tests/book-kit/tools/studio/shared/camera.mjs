// Camera descriptions -> poses. Pure maths shared by the page runtime and the tests.
// Pose: { pos:[x,y,z], look:[x,y,z], fov, roll (degrees), focus (metres), dof (0..1) }.
// Actor: { id, pos, yaw (radians, 0 faces +z), head, forward, height }.

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
export const rad = d => (d * Math.PI) / 180;
export const dirOf = yaw => [Math.sin(yaw), 0, Math.cos(yaw)];
export const yawOf = d => Math.atan2(d[0], d[2]);

export const EASE = {
  linear: t => clamp(t),
  smooth: t => { t = clamp(t); return t * t * (3 - 2 * t); },
  smoother: t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); },
  in: t => { t = clamp(t); return t * t; },
  out: t => { t = clamp(t); return 1 - (1 - t) * (1 - t); },
  inout: t => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; },
  // Keeps moving through the cut: mostly linear with soft ends.
  glide: t => { t = clamp(t); return 0.5 * t + 0.5 * t * t * (3 - 2 * t); },
};
export const ease = (name, t) => (EASE[name] || EASE.smooth)(t);

// A value that may be animated: 3, [3, 5] or { keys: [[t, v], ...] }.
export function anim(v, u, d, t = 0) {
  if (v === undefined || v === null) return d;
  if (typeof v === 'number') return v;
  if (Array.isArray(v)) return v.length === 1 ? v[0] : sampleEven(v, u);
  if (!Array.isArray(v) && v.keys) return sampleKeys(v.keys, t, v.ease);
  return d;
}
export function animV(v, u, d, t = 0) {
  if (!v) return d;
  if (!Array.isArray(v) && v.keys) return sampleKeys(v.keys, t, v.ease);
  if (Array.isArray(v[0])) return v.length === 1 ? v[0] : sampleEven(v, u);
  return v;
}
function sampleEven(v, u) { const x = clamp(u) * (v.length - 1), i = Math.min(v.length - 2, Math.floor(x)); return mix(v[i], v[i + 1], x - i); }
export function sampleKeys(keys, t, e = 'linear') {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [t0, a] = keys[i - 1], [t1, b] = keys[i]; return mix(a, b, ease(e, (t - t0) / (t1 - t0 || 1))); }
  return keys[keys.length - 1][1];
}

// Centripetal Catmull-Rom through points, so paths do not loop or overshoot.
export function spline(P, u) {
  const n = P.length;
  if (n === 1) return P[0];
  if (n === 2) return mix(P[0], P[1], clamp(u));
  const x = clamp(u) * (n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i;
  const p1 = P[i], p2 = P[i + 1], p0 = P[i - 1] || add(p1, sub(p1, p2)), p3 = P[i + 2] || add(p2, sub(p2, p1));
  const k = (a, b) => Math.max(1e-4, Math.sqrt(dist(a, b)));
  const t0 = 0, t1 = k(p0, p1), t2 = t1 + k(p1, p2), t3 = t2 + k(p2, p3), t = lerp(t1, t2, f);
  const A1 = mix(p0, p1, (t - t0) / (t1 - t0)), A2 = mix(p1, p2, (t - t1) / (t2 - t1)), A3 = mix(p2, p3, (t - t2) / (t3 - t2));
  return mix(mix(A1, A2, (t - t0) / (t2 - t0)), mix(A2, A3, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1));
}

// Smooth deterministic noise in -1..1 for handheld drift.
export function noise(t, seed = 0) {
  return (Math.sin(t * 1.13 + seed * 1.7) * 0.5 + Math.sin(t * 2.31 + seed * 3.1 + 1) * 0.3 + Math.sin(t * 4.07 + seed * 5.3 + 2) * 0.2);
}

// Visible height in metres at the subject and how far below the eyes the frame centres, for a 1.75 m adult.
export const FRAMES = { eyes: [0.16, 0], face: [0.42, 0.02], close: [0.55, 0.07], bust: [0.75, 0.17], waist: [1.15, 0.36], body: [2.2, 0.75] };

export function complete(a) {
  if (!a) return a;
  const height = a.height || 1.75;
  const head = a.head || add(a.pos, [0, height * 0.93, 0]);
  let yaw = a.yaw;
  if (yaw === undefined) yaw = a.forward ? yawOf(a.forward) : 0;
  return { ...a, height, head, yaw, forward: a.forward || dirOf(yaw) };
}

export function pickActor(actors, who, from) {
  if (!actors?.length) return null;
  if (who && typeof who === 'object' && !Array.isArray(who)) return who;
  if (typeof who === 'number') return actors[who] || null;
  const w = String(who ?? 'hero');
  const exact = actors.find(a => String(a.id) === w) || actors.find(a => String(a.id).toLowerCase() === w.toLowerCase() || String(a.name || '').toLowerCase() === w.toLowerCase());
  if (exact) return exact;
  const hero = actors.find(a => a.hero) || actors[0];
  const near = list => { const o = from || hero.pos; return [...list].sort((a, b) => dist(a.pos, o) - dist(b.pos, o))[0] || null; };
  if (/^(hero|player|me|p)$/.test(w)) return hero;
  if (w === 'speaker') return actors.find(a => a.speaking) || hero;
  if (w === 'foe') return near(actors.filter(a => a.foe && a !== hero)) || near(actors.filter(a => a !== hero));
  if (w === 'nearest' || w === 'other') return near(actors.filter(a => a !== hero));
  if (/^#\d+$/.test(w)) return actors[+w.slice(1)] || null;
  return actors.find(a => String(a.id).toLowerCase().includes(w.toLowerCase())) || null;
}

export const isGameCam = c => !c || c === 'game';

// makeCamera(spec, { dur, aspect, actor(who), game(), clamp(from, to), ctx }) -> (t) => pose
export function makeCamera(spec, env = {}) {
  const dur = spec?.dur || env.dur || 3, aspect = env.aspect || 16 / 9;
  const mem = {};
  const E = spec?.ease || 'smooth';
  const safe = (from, to) => (spec.free || !env.clamp ? to : env.clamp(from, to) || to);
  const actor = who => {
    if (Array.isArray(who)) return complete({ id: 'point', pos: who, yaw: 0, head: who, height: 1.75, point: true });
    // Stick with the actor first chosen for roles like 'speaker'.
    const key = 'id:' + who;
    let a = mem[key] !== undefined ? env.actor?.(mem[key]) : null;
    if (!a) { a = env.actor?.(who); if (a) mem[key] = a.id; }
    if (!a) { if (mem['last:' + who]) return mem['last:' + who]; throw new Error(`camera: no actor "${who}"${env.names ? ` (have ${env.names().join(', ') || 'none'})` : ''}`); }
    return (mem['last:' + who] = complete(a));
  };
  // Smooths jitter without trailing behind a moving subject: the filter carries the subject's
  // velocity forward, so a galloping horse stays where it was framed.
  const follow = (key, v, t, rate, carry = true) => {
    const o = mem[key];
    if (!rate) return v;
    if (!o || dist(o.raw, v) > 8) { mem[key] = { v, raw: v, vel: [0, 0, 0], t, n: 0 }; return v; }
    const dt = t - o.t; if (dt <= 0) return o.v;
    if (carry) {
      const inst = mul(sub(v, o.raw), 1 / dt);
      o.vel = o.n++ ? mix(o.vel, inst, 1 - Math.exp(-10 * dt)) : inst;
      // Only sustained travel is carried; sway and steps stay smoothed.
      const sp = len(o.vel), k = clamp((sp - 0.8) / 2.5);
      if (o.n === 1 && k > 0) o.v = v; else o.v = add(o.v, mul(o.vel, dt * k));
    }
    o.v = mix(o.v, v, 1 - Math.exp(-rate * dt)); o.raw = v; o.t = t; return o.v;
  };
  const hold = (key, v) => (key in mem ? mem[key] : (mem[key] = v));

  const evalSpec = (s, t, u) => {
    const A = (k, d) => anim(s[k], u, d, t), V = (k, d) => animV(s[k], u, d, t);
    let pos, look, fov = A('fov', 45), focus, dof = A('dof', 0);
    if (s.path) {
      const K = s.path, n = K.length;
      let x = u;
      if (K.every(k => k.t !== undefined) && n > 1) {
        // Remap time so each key lands on its own t.
        const tt = s.ease ? lerp(K[0].t, K[n - 1].t, u) : t;
        let i = 0; while (i < n - 2 && tt > K[i + 1].t) i++;
        x = (i + clamp((tt - K[i].t) / (K[i + 1].t - K[i].t || 1))) / (n - 1);
      }
      const curve = s.curve || (n > 2 ? 'spline' : 'linear');
      const along = P => (curve === 'spline' ? spline(P, x) : P.length === 1 ? P[0] : sampleEven(P, x));
      pos = along(K.map(k => k.pos));
      if (s.target !== undefined) { const a = actor(s.target); look = add(a.point ? a.pos : a.head, V('offset', [0, a.point ? 0 : -0.2, 0])); }
      else look = K[0].look ? along(K.map(k => k.look || K[0].look)) : V('look', add(pos, [0, 0, -1]));
      const sc = (k, d) => { const vals = K.map(q => q[k]); if (vals.every(v => v === undefined)) return d; let last = vals.find(v => v !== undefined); const f = vals.map(v => (last = v ?? last)); return f.length === 1 ? f[0] : sampleEven(f, x); };
      fov = sc('fov', fov); focus = sc('focus', undefined); dof = sc('dof', dof);
      const roll = sc('roll', undefined);
      if (roll !== undefined) return { pos, look, fov, roll, focus, dof };
    } else if (s.face !== undefined) {
      const a = actor(s.face === true ? 'speaker' : s.face);
      const k = clamp(a.height / 1.75, 0.6, 1.6), [fh, drop] = FRAMES[s.frame || 'face'] || FRAMES.face;
      fov = A('fov', 30);
      const scale = s.frame === 'body' || s.frame === 'waist' ? a.height / 1.75 : Math.max(0.85, Math.min(1.15, k));
      // In portrait keep enough width for the shoulders.
      const vis = fh * scale * (aspect < 1 ? Math.max(1, 0.75 / aspect) : 1);
      const d = A('dist', vis / 2 / Math.tan(rad(fov) / 2));
      const head = s.follow === false ? hold('h', a.head) : follow('f', a.head, t, s.damping ?? 6);
      let base = s.track ? yawOf(a.forward) : hold('y', yawOf(a.forward));
      if (s.abs) base = 0;
      if (s.toward !== undefined) { const o = actor(s.toward); base = hold('ty', yawOf(sub(o.head, a.head))); }
      const yaw = base + rad(A('angle', 20)), pitch = rad(A('pitch', 0));
      const dir = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
      look = add(head, [0, -A('drop', drop * scale), 0]);
      // shift moves the subject sideways in frame, as a fraction of frame width.
      const shift = A('shift', 0) * 2 * d * Math.tan(rad(fov) / 2) * aspect;
      const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
      look = add(look, mul(right, -shift));
      pos = add(look, mul(dir, d));
      const c = safe(head, pos);
      if (dist(c, pos) > 0.01) { const d2 = Math.max(0.25, dist(c, look)); fov = Math.min(80, (2 * Math.atan((Math.tan(rad(fov) / 2) * d) / d2) * 180) / Math.PI); pos = c; }
      focus = dist(pos, head); dof = A('dof', 0.5);
    } else if (s.orbit !== undefined) {
      const a = actor(s.orbit === true ? 'hero' : s.orbit);
      const c = s.follow === false ? hold('c', a.pos) : follow('c', a.pos, t, s.damping ?? 8);
      let base = s.abs || a.point ? 0 : s.track ? a.yaw : hold('y', a.yaw);
      if (s.track && !s.abs) { const prev = mem.ty ?? base; let dd = base - prev; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); const dt = Math.max(0, t - (mem.tt ?? t)); base = mem.ty = prev + dd * (1 - Math.exp(-(s.turn ?? 2) * dt)); mem.tt = t; }
      const yaw = base + rad(A('angle', 30) + (s.spin || 0) * t), d = A('dist', 4);
      const dir = dirOf(yaw), right = [Math.cos(yaw), 0, -Math.sin(yaw)];
      // Heights are measured from the ground under a standing figure. When the root sits elsewhere
      // (in a saddle, at the hips) or the subject rides, shift them with the head.
      const lift = a.point ? 0 : hold('lift', (() => { const off = a.head[1] - a.pos[1] - a.height * 0.93; return a.mounted || Math.abs(off) > a.height * 0.3 ? off : 0; })());
      look = add(c, [0, A('lookHeight', a.point ? 0 : a.height * 0.72) + (s.raw ? 0 : lift), 0]);
      if (s.lead) look = add(look, mul(dirOf(a.yaw), A('lead', 0)));
      pos = add(add(c, mul(dir, d)), [0, A('height', a.point ? 1 : 1.6) + (s.raw ? 0 : lift), 0]);
      const side = mul(right, A('side', 0)); pos = add(pos, side); look = add(look, side);
      pos = safe(look, pos);
    } else if (s.two) {
      const a = actor(s.two[0]), b = actor(s.two[1]);
      const pa = follow('a', a.head, t, s.damping ?? 5), pb = follow('b', b.head, t, s.damping ?? 5);
      const c = mix(pa, pb, A('bias', 0.5)), sep = Math.hypot(pb[0] - pa[0], pb[2] - pa[2]);
      let ax = yawOf(sub(pb, pa));
      if (mem.ax === undefined) mem.ax = ax;
      else if (s.track !== false) { let dd = ax - mem.ax; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); if (Math.abs(dd) > 1.6) dd -= Math.sign(dd) * Math.PI; const dt = Math.max(0, t - (mem.tt ?? t)); mem.ax += dd * (1 - Math.exp(-(s.turn ?? 1) * dt)); }
      mem.tt = t; ax = mem.ax;
      fov = A('fov', 40);
      const hf = Math.atan(Math.tan(rad(fov) / 2) * aspect);
      const tall = Math.max(a.height, b.height), wide = s.frame === 'close' ? 0.75 : s.frame === 'wide' ? 1.35 : 1;
      const want = Math.max(3, (sep / 2 + 1.2) / Math.tan(hf), (tall * 0.68) / Math.tan(rad(fov) / 2)) * wide;
      const d = A('dist', follow('d', [want, 0, 0], t, 2.5, false)[0]);
      const at = side => { const y = ax + side * (Math.PI / 2 - rad(A('angle', 0))); return add(add(c, mul(dirOf(y), d)), [0, A('height', -0.1), 0]); };
      if (mem.side === undefined) mem.side = s.side || (dist(c, safe(c, at(1))) >= dist(c, safe(c, at(-1))) - 0.05 ? 1 : -1);
      look = add(c, [0, -A('drop', tall * (s.frame === 'close' ? 0.25 : 0.36)), 0]);
      pos = safe(look, at(mem.side));
    } else if (s.over) {
      // Over the shoulder of a, looking at b.
      const a = actor(s.over[0]), b = actor(s.over[1]);
      const pa = follow('a', a.head, t, 5), pb = follow('b', b.head, t, 5);
      const f = norm([pb[0] - pa[0], 0, pb[2] - pa[2]]), r = mul([-f[2], 0, f[0]], s.side || 1);
      fov = A('fov', 35);
      pos = safe(pb, add(add(add(pa, mul(f, -A('dist', 0.9))), mul(r, A('shoulder', 0.4))), [0, A('height', 0.05), 0]));
      look = add(pb, [0, -A('drop', 0.1), 0]); focus = dist(pos, pb); dof = A('dof', 0.4);
    } else if (s.game) {
      const g = s.follow ? env.game() : hold('g', env.game());
      if (!g) throw new Error('camera: the game camera is unknown');
      const f = norm(sub(g.look, g.pos)), r = norm(cross(f, [0, 1, 0])), up = cross(r, f);
      const o = V('offset', [0, 0, 0]), w = add(add(mul(r, o[0]), mul(up, o[1])), mul(f, o[2]));
      // `push` is a share of the distance to the subject, never more than `reach` metres in all.
      const reach = Math.min(dist(g.pos, g.look), s.reach ?? 12);
      pos = add(add(g.pos, mul(f, A('push', 0) * reach + A('dolly', 0))), w); look = add(g.look, V('lookOffset', [0, 0, 0]));
      if (s.pan || s.tilt) {
        const L = dist(pos, look), y = yawOf(sub(look, pos)) - rad(A('pan', 0)), p = Math.asin(clamp(norm(sub(look, pos))[1], -1, 1)) + rad(A('tilt', 0));
        look = add(pos, mul([Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)], L));
      }
      fov = A('fov', g.fov) / A('zoom', 1);
    } else if (s.pos) {
      pos = V('pos');
      if (s.target !== undefined) { const a = actor(s.target); look = add(follow('t', a.point ? a.pos : a.head, t, s.damping ?? 6), V('offset', [0, 0, 0])); }
      else look = V('look');
      if (!look) throw new Error('camera needs look or target');
      if (s.rel !== undefined) {
        // pos and look given in an actor's own frame.
        const a = actor(s.rel), c = s.follow === false ? hold('c', a.pos) : follow('c', a.pos, t, s.damping ?? 8), y = s.track ? a.yaw : hold('y', a.yaw);
        const W = v => add(c, [v[0] * Math.cos(y) + v[2] * Math.sin(y), v[1], -v[0] * Math.sin(y) + v[2] * Math.cos(y)]);
        pos = W(pos); if (s.target === undefined) look = W(look);
      }
    } else throw new Error(`camera: unrecognised description ${JSON.stringify(s).slice(0, 200)}`);
    return { pos, look, fov, roll: A('roll', 0), focus, dof };
  };

  return t => {
    const tt = Math.max(0, t), u = ease(E, tt / dur);
    let p;
    if (typeof spec === 'function') p = { roll: 0, dof: 0, fov: 45, ...spec(t, env.ctx, u) };
    else {
      p = evalSpec(spec, tt, u);
      if (spec.aperture !== undefined || spec.fstop !== undefined) p.aperture = anim(spec.aperture ?? spec.fstop, u, undefined, tt);
      if (spec.focus !== undefined) p.focus = typeof spec.focus === 'string' ? dist(p.pos, actor(spec.focus).head) : anim(spec.focus, u, undefined, tt);
      if (spec.shake) {
        const k = anim(spec.shake, u, 0, tt), L = dist(p.pos, p.look), f = spec.shakeHz || 1;
        p.look = add(p.look, [noise(t * f, 1) * k * L * 0.02, noise(t * f, 2) * k * L * 0.015, noise(t * f, 3) * k * L * 0.02]);
        p.roll += noise(t * f * 0.7, 4) * k * 0.6;
      }
    }
    p.pos = toArr(p.pos); p.look = toArr(p.look);
    if (p.focus === undefined || p.focus === null) p.focus = dist(p.pos, p.look);
    if (![...p.pos, ...p.look, p.fov].every(Number.isFinite)) throw new Error(`camera produced a non-finite pose at t=${t}`);
    return p;
  };
}
export const toArr = v => (Array.isArray(v) ? v : v && v.x !== undefined ? [v.x, v.y, v.z] : Array.from(v));

// Speed over clip time: 1, [1, 0.3], [[t, k], ...] or (t) => k.
export function makeSpeed(s, dur = 3, e = 'smooth') {
  if (s === undefined || s === null) return () => 1;
  if (typeof s === 'number') return () => s;
  if (typeof s === 'function') return t => Math.max(0, +s(t, clamp(t / dur)) || 0);
  if (!Array.isArray(s) && s.keys) return t => Math.max(0, sampleKeys(s.keys, t, s.ease || e));
  if (Array.isArray(s[0])) return t => Math.max(0, sampleKeys(s, t, e));
  return t => Math.max(0, sampleEven(s, ease(e, t / dur)));
}
// Game seconds elapsed at the start of each of n frames (plus one past the end).
export function timeMap(speed, n, fps) {
  const m = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) m[i + 1] = m[i] + speed((i + 0.5) / fps) / fps;
  return m;
}
export function clipTime(map, g, fps) {
  let lo = 0, hi = map.length - 1;
  if (g <= 0) return g;
  if (g >= map[hi]) return hi / fps + (g - map[hi]);
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (map[mid] <= g) lo = mid; else hi = mid; }
  return (lo + (g - map[lo]) / (map[hi] - map[lo] || 1)) / fps;
}
