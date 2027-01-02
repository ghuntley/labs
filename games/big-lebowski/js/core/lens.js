// Composed coverage for conversations. Shots are described the way a camera crew would: how much of the
// person is in frame and with which lens. The distance follows, and when a wall is in the way the lens
// widens so that the framing holds. Pure: runs headless, and uses the real heads and geometry on screen.
//
//   import { single, over, group, coverage } from '../../core/lens.js';
//   g.camera(single('walter', 'mcu', { from: 'me', a: 0.4 }));
//   g.camera(over('me', 'walter'));                       // over the Dude's shoulder onto Walter
//   g.camera(group(['me', 'walter', 'donny'], 'ms'));
//   const C = coverage(g, 'me', 'walter');  g.camera(C.on('walter', 'cu'));  g.camera(C.two());
//
// Every shot is a camera function that the talk() helpers of all three acts accept.
import { clamp, wrap } from './world.js';
import { T } from './tuning.js';
import { VOCAB } from './vocab.js';

const PI = Math.PI, ease = t => t * t * (3 - 2 * t);
// size: metres of height in frame at the subject; eye: where the eyes sit, 0 top .. 1 bottom; mm: lens; dof.
export const SIZES = {
  ecu: { size: 0.22, eye: 0.45, mm: 85, dof: 1 },    // eyes and mouth
  bcu: { size: 0.34, eye: 0.41, mm: 85, dof: 0.95 }, // forehead to chin
  cu: { size: 0.48, eye: 0.37, mm: 75, dof: 0.85 },  // head and a little neck
  mcu: { size: 0.68, eye: 0.33, mm: 65, dof: 0.75 }, // chest up
  ms: { size: 1.0, eye: 0.3, mm: 50, dof: 0.6 },    // waist up
  mws: { size: 1.45, eye: 0.28, mm: 40, dof: 0.45 }, // knees up
  ws: { size: 2.4, eye: 0.27, mm: 32, dof: 0.3 },    // full figure
  vws: { size: 4, eye: 0.4, mm: 28, dof: 0.15 },     // figure in its place
};
// Vertical field of view in degrees of a lens on a 16:9 frame cut from Super 35 (24.9 mm wide).
export const fovOf = mm => 2 * Math.atan(24.9 * 9 / 16 / 2 / mm) * 180 / PI;
export const fovFor = (size, d) => 2 * Math.atan(size / 2 / Math.max(d, 0.05)) * 180 / PI;
export const distFor = (size, fov) => size / 2 / Math.tan(fov * PI / 360);
export const sizeOf = s => (typeof s === 'number' ? { ...nearestSize(s), size: s } : SIZES[s] || SIZES.mcu);
function nearestSize(m) { let b = SIZES.mcu; for (const k in SIZES) if (Math.abs(Math.log(SIZES[k].size / m)) < Math.abs(Math.log(b.size / m))) b = SIZES[k]; return b; }

const HEAD = [[/^(lie|fall)/, 0.3], [/^(fly|glide|swim|sling)/, 0.6], [/^bath/, 0.8], [/^(recline|float)/, 0.9], [/^lounge/, 1.1], [/^(sitGround|sitBed)/, 0.9], [/^kneel/, 1.15], [/^crouch/, 1.0], [/^sitStool/, 1.6], [/^(sit|slump|drive)/, 1.28], [/^dangle/, 2.0]];
const lying = a => !!a && /^(lie|fall)/.test(a.anim);
const guess = n => { const k = VOCAB.moves[n]; return (k && HEAD.find(([r]) => r.test(k))) || HEAD.find(([r]) => r.test(n)); };
// Where someone's eyes are.
export function headAt(g, who, S) {
  if (Array.isArray(who) && who.length === 3) return who.slice();
  const a = g.who(typeof who === 'string' ? who.replace('$', '') : who);
  if (!a) { const p = g.pos(who); return [p.x, p.y + (g.props[who] ? 0.1 : 1.2), p.z]; }
  if (a.animal) return [a.x, a.y + a.dy + 0.25 * a.scale, a.z];
  const F = S?.figs?.[a.id];
  if (F?.posed && !a.hidden && !a.jumped) return [F.head.x, F.head.y, F.head.z];
  return [a.x, a.y + a.dy + (guess(a.anim)?.[1] ?? 1.65) * (a.scale || 1), a.z];
}
const person = (g, w) => (w && !Array.isArray(w) ? g.who(typeof w === 'string' ? w.replace('$', '') : w) : null);
const aspect = (g, S) => S?.v?.cam?.aspect || g.aspect || 16 / 9;
const flat = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);
const bearing = (p, q) => Math.atan2(q[0] - p[0], q[2] - p[2]);
const mix = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u];

// A clear place for the camera around `at`.
function place(g, S, at, bear, d, lift, keep, o, offs) {
  const w = g.w;
  if (!o.free && S?.around) {
    const r = S.around(new S.THREE.Vector3(at[0], at[1], at[2]), bear, d, lift, { keep: keep.filter(Boolean), offs, face: o.anySide ? undefined : o.face });
    return [r.p.x, r.p.y, r.p.z];
  }
  let best = null, bs = -1e9;
  for (const off of offs) {
    const a = bear + off, dx = Math.sin(a), dz = Math.cos(a);
    const r = o.free ? d : Math.max(0.4, Math.min(d, w.ray(at[0], at[2], dx, dz, d + 0.3, 1.3) - 0.25)), s = r / d - Math.abs(off) * 0.25;
    if (s > bs) { bs = s; best = [at[0] + dx * r, at[1] + lift * r / d, at[2] + dz * r]; }
    if (s > 0.95) break;
  }
  best[1] = w.indoor ? Math.min(best[1], w.ceil - 0.15) : Math.max(best[1], w.height(best[0], best[2]) + 0.3);
  return best;
}
// Keeps a given camera position on the subject's side of any wall.
function inside(g, S, at, pos, o) {
  if (o.free) return pos;
  const d = flat(at, pos); if (d < 0.05) return pos;
  if (S?.reach) { const r = S.reach(at, pos); return r < d ? mix(at, pos, Math.max(0.3, r - 0.2) / d) : pos; }
  const r = g.w.ray(at[0], at[2], (pos[0] - at[0]) / d, (pos[2] - at[2]) / d, d + 0.2, 1.3) - 0.2;
  return r < d ? mix(at, pos, Math.max(0.3, r) / d) : pos;
}

function mark(f, o) {
  return Object.assign(f, { cam: true, isCam: true, keepFov: true, lens: true, bars: o.bars, keep: o.keep, glide: o.glide, light: o.light, subject: null });
}
// The way a person is looking for the purpose of filming them.
function facing(g, S, a, H, from) {
  if (!from) {
    // without a named partner, go by where the head is turned
    const L = a && S?.figs?.[a.id]?.f?.look;
    return L && Math.hypot(L.x - H[0], L.z - H[2]) > 0.3 ? a.ry + clamp(wrap(Math.atan2(L.x - H[0], L.z - H[2]) - a.ry), -1.2, 1.2) : a ? a.ry : 0;
  }
  const to = bearing(H, headAt(g, from, S));
  return a && (a.seated || a.fixed) ? a.ry + clamp(wrap(to - a.ry), -1.1, 1.1) : to;
}
function square(g, S, a, from, o) {
  if (!a || a.walker || a.seated) return;
  const turn = r => { if (S?.turn) S.turn(a, r); else a.face(r, true); };
  if (a.faceTo !== undefined) turn(a.faceTo);
  const q = person(g, from);
  if (q && q !== a && o.turn !== false && !a.fixed && /^(idle|idle2|listen|arms|clasped|hips|pockets|slouch|talk)/.test(a.anim)) {
    const to = Math.atan2(q.x - a.x, q.z - a.z); if (Math.abs(wrap(to - a.ry)) > 0.8) turn(to);
  }
}

// Shared tail of every shot: follow, push in, compose and fit the frame.
function frame(st, dt, g, S, o, H) {
  st.t += dt;
  const motion = S ? S.opts?.motion ?? 1 : 1, A = aspect(g, S);
  if (H && !o.lock) {
    // an operator lets small movements pass and follows larger ones
    const dx = H[0] - st.c[0], dy = H[1] - st.c[1], dz = H[2] - st.c[2], off = Math.hypot(dx, dy, dz);
    const k = 1 - Math.exp(-(o.follow ? 5 : off > st.size * 0.12 ? 2.6 : 0.5) * dt);
    st.c[0] += dx * k; st.c[1] += dy * k; st.c[2] += dz * k;
    if (o.follow && !o.eye) { st.eye[0] += dx * k; st.eye[2] += dz * k; }
  }
  const u = ease(clamp(st.t / (o.sec || 7), 0, 1));
  let eye = st.eye;
  if (o.orbit && !o.eye) { const b = st.bear + o.orbit * u * motion, d = flat(st.eye, st.c0); eye = [st.c[0] + Math.sin(b) * d, st.eye[1], st.c[2] + Math.cos(b) * d]; }
  const push = (o.push !== undefined ? o.push * u : Math.min(st.t, 10) * T.lensCreepPerSec) * motion;
  eye = mix(eye, st.c, push);
  if (o.hand) { const k = o.hand * motion, t = st.t; eye = [eye[0] + Math.sin(t * 1.1) * k, eye[1] + Math.sin(t * 1.7 + 1) * k * 0.7, eye[2] + Math.cos(t * 0.8) * k]; }
  const D = Math.hypot(eye[0] - st.c[0], eye[1] - st.c[1], eye[2] - st.c[2]);
  // the framing is fixed by the distance the shot began at, so that a push tightens it
  const D0 = st.d0, size = Array.isArray(o.zoom) ? st.size * (1 + (o.zoom[1] / o.zoom[0] - 1) * u) : st.size;
  const tall = A < 1 ? size * 1.25 : size;
  const fov = clamp(Math.max(fovFor(tall, D0), fovFor((st.w || size * 0.8) / A, D0)), 8, 85);
  const H1 = 2 * D * Math.tan(fov * PI / 360), W1 = H1 * A;
  const fx = st.c[0] - eye[0], fz = st.c[2] - eye[2], L = Math.hypot(fx, fz) || 1, rx = -fz / L, rz = fx / L;
  const x = (A < 1 ? 0 : (o.x ?? st.x)) * W1, y = (0.5 - (o.y ?? st.y)) * H1;
  const at = [st.c[0] - rx * x, st.c[1] - y, st.c[2] - rz * x];
  return { pos: eye, at, fov, dof: o.dof ?? st.dof, roll: o.roll || 0, k: o.k || 0, focus: D, subject: st.subject, light: o.light };
}

// One person. size: a key of SIZES or metres. o: { from, a (radians off the eyeline), yaw (world bearing to the camera),
// eye [x,y,z], mm, d, h (camera above the eyes), x (-0.5..0.5 across the frame), y (0..1 down), push, sec, orbit, follow,
// hand, lock, free, dof, roll, light, zoom: [1, 0.8] }
export function single(who, size = 'mcu', o = {}) {
  if (typeof size === 'object') { o = size; size = o.size || 'mcu'; }
  const Z = sizeOf(size); let st = null, n = -1;
  const f = mark((dt, g, S) => {
    const a = person(g, who);
    if (!st || n !== g.camN || (S && !st.real) || (a && !o.follow && !o.eye && Math.hypot(a.x - st.ax, a.z - st.az) > 1.2)) {
      square(g, S, a, o.from, o);
      const H = headAt(g, who, S), base = facing(g, S, a, H, o.from), ang = o.a ?? (o.from ? 0.4 : 0.3), sg = ang < 0 ? -1 : 1;
      const bear = o.yaw ?? base + ang, m = Z.size * (a?.scale || 1);
      const d = o.d || clamp(distFor(m, fovOf(o.mm || Z.mm)), 0.7, o.maxD || 6);
      const lift = o.h ?? (lying(a) ? d * 0.6 : 0);
      let eye;
      if (o.eye) eye = inside(g, S, H, o.eye.slice(), o);
      else {
        const P = { ...o, face: o.yaw === undefined ? base : undefined }, offs = [0, 0.25, -0.2, 0.5, -0.4, 0.8, -2 * Math.abs(ang), 1.2].map(v => v * sg);
        eye = place(g, S, H, bear, d, lift, [a], P, offs);
        // rather than swing round to a profile, step in front of whoever is in the way and widen the lens
        const off = e => Math.abs(wrap(bearing(H, e) - bear));
        for (const k of [0.7, 0.5]) {
          if (off(eye) < 0.6 || d * k < 0.8) break;
          const e2 = place(g, S, H, bear, d * k, lift * k, [a], P, offs.slice(0, 5));
          if (off(e2) < off(eye) - 0.3) eye = e2;
        }
      }
      // leave room on the side the face looks toward
      const look = wrap(base - bearing(H, eye)), room = clamp(Math.sin(look) * 0.3, -T.lensLeadRoom, T.lensLeadRoom);
      st = { real: !!S, t: 0, c: H.slice(), c0: H, eye, bear: bearing(H, eye), d0: Math.hypot(eye[0] - H[0], eye[1] - H[1], eye[2] - H[2]), size: m, x: -room, y: lying(a) ? 0.5 : Z.eye, dof: Z.dof, subject: a, ax: a?.x, az: a?.z };
      n = g.camN; f.subject = o.clear === false ? null : a;
    }
    return frame(st, dt, g, S, o, lying(a) ? null : headAt(g, who, S));
  }, o);
  f.reset = () => { st = null; };
  return f;
}

// Over `near`'s shoulder onto `far`. o.side: 1 puts `near` on the left of the frame, -1 on the right.
export function over(near, far, size = 'mcu', o = {}) {
  if (typeof size === 'object') { o = size; size = o.size || 'mcu'; }
  const Z = sizeOf(size); let st = null, n = -1;
  const f = mark((dt, g, S) => {
    const a = person(g, near), b = person(g, far);
    if (!st || n !== g.camN || (S && !st.real)) {
      square(g, S, b, a, o); square(g, S, a, b, o);
      const P = headAt(g, near, S), H = headAt(g, far, S), L = flat(P, H) || 1, dx = (H[0] - P[0]) / L, dz = (H[2] - P[2]) / L, s = o.side || 1;
      const rx = -dz, rz = dx, back = o.back ?? clamp(distFor(Z.size, fovOf(o.mm || Z.mm)) - L, 0.7, 1.6);
      // stand off the line far enough that the near head fills only the edge of the frame
      const edge = Math.tan(fovOf(o.mm || Z.mm) * PI / 360) * Math.min(aspect(g, S), 1.8) * 0.85;
      const lat = (o.lat ?? clamp(0.16 + edge * back * (L + back) / L * 0.8, 0.4, 0.9)) * s;
      const eye = inside(g, S, H, [P[0] - dx * back + rx * lat, P[1] + (o.h ?? 0.04), P[2] - dz * back + rz * lat], o);
      st = { real: !!S, t: 0, c: H.slice(), c0: H, eye, bear: bearing(H, eye), d0: Math.hypot(eye[0] - H[0], eye[1] - H[1], eye[2] - H[2]), size: Z.size, x: 0.14 * s, y: Z.eye, dof: Z.dof, subject: b };
      n = g.camN; f.subject = b; f.keepIn = a;
    }
    return frame(st, dt, g, S, o, headAt(g, far, S));
  }, o);
  f.reset = () => { st = null; };
  return f;
}

// Several people in one frame. o: { side, a, yaw, eye, mm, d, h, margin, solo (who to favour on a tall screen) } and those of single().
export function group(list, size = 'ms', o = {}) {
  if (typeof size === 'object') { o = size; size = o.size || 'ms'; }
  const Z = sizeOf(size); let st = null, n = -1, solo = null;
  const centre = (g, S) => { const H = list.map(w => headAt(g, w, S)), c = [0, 0, 0]; for (const h of H) for (let i = 0; i < 3; i++) c[i] += h[i] / H.length; return { H, c }; };
  const f = mark((dt, g, S) => {
    const A = aspect(g, S), ppl = list.map(w => person(g, w));
    if (A < 1 && list.length > 1 && o.solo !== false) {
      const sp = g.dlg?.who || g.cueS?.who, pick = person(g, o.solo) || (ppl.includes(sp) ? sp : null) || (solo && n === g.camN ? solo.who : ppl[0]);
      if (pick) {
        if (!solo || solo.who !== pick || n !== g.camN) { solo = { who: pick, f: single(pick, Math.min(Z.size, 1.1), { eye: o.eye, yaw: o.yaw, a: o.a, h: o.h, dof: o.dof, light: o.light, free: o.free, from: ppl.find(p => p && p !== pick) }) }; n = g.camN; if (S) S.snap = true; }
        const r = solo.f(dt, g, S); f.subject = pick; return r;
      }
    }
    if (!st || n !== g.camN || (S && !st.real)) {
      const { H, c } = centre(g, S);
      let bear = o.yaw, seen = 0;
      if (bear === undefined && o.side !== undefined && H.length > 1 && !o.strict) {
        // favour the side from which more faces show
        const ax = bearing(H[0], H[H.length - 1]);
        for (const p of ppl) if (p) seen += Math.cos(wrap(p.ry - (ax + o.side * 1.4)));
      }
      if (bear === undefined) {
        // side by side people are filmed from the front; people facing each other from the side
        let fx = 0, fz = 0; for (const p of ppl) if (p) { fx += Math.sin(p.ry); fz += Math.cos(p.ry); }
        const axis = H.length > 1 ? bearing(H[0], H[H.length - 1]) : 0, together = Math.hypot(fx, fz) / Math.max(1, ppl.length);
        bear = (together > 0.6 && o.side === undefined ? Math.atan2(fx, fz) : axis + (o.side || 1) * (seen < -0.8 ? -1.4 : 1.4)) + (o.a || 0);
      }
      const span = b => { const rx = Math.cos(b), rz = -Math.sin(b); let lo = 0, hi = 0, y0 = 1e9, y1 = -1e9; for (const h of H) { const s = (h[0] - c[0]) * rx + (h[2] - c[2]) * rz; lo = Math.min(lo, s); hi = Math.max(hi, s); y0 = Math.min(y0, h[1]); y1 = Math.max(y1, h[1]); } return { w: hi - lo + (o.margin ?? 0.8), h: y1 - y0 }; };
      const sp = span(bear), need = Math.max(Z.size, sp.w / Math.max(A, 1.3), sp.h + 0.6);
      const d = o.d || clamp(distFor(need, fovOf(o.mm || Math.min(Z.mm, 50))), 1.2, o.maxD || 9);
      const eye = o.eye ? inside(g, S, c, o.eye.slice(), o) : place(g, S, c, bear, d, o.h ?? 0.05, ppl, o, [0, 0.3, -0.3, 0.6, -0.6, 1, -1, PI]);
      const b2 = bearing(c, eye), s2 = span(b2);
      st = { real: !!S, t: 0, c: c.slice(), c0: c, eye, bear: b2, d0: Math.hypot(eye[0] - c[0], eye[1] - c[1], eye[2] - c[2]), size: Math.max(Z.size, s2.h + 0.6), w: s2.w, x: 0, y: Z.eye, dof: Math.min(Z.dof, 0.45), subject: ppl.find(Boolean) || null };
      n = g.camN; f.subject = null; f.group = ppl.filter(Boolean);
    }
    return frame(st, dt, g, S, o, o.follow ? centre(g, S).c : null);
  }, o);
  f.reset = () => { st = null; solo = null; };
  return f;
}

// Which side of the line from A to B has more room for cameras.
export function openSide(g, A, B) {
  const a = g.pos(A), b = g.pos(B), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, ax = Math.atan2(b.x - a.x, b.z - a.z);
  // faces turned toward one side count for a good deal
  const room = s => { let r = 0; for (const k of [0.6, 1.57, 2.5]) { const t = ax + s * k; r += g.w.ray(mx, mz, Math.sin(t), Math.cos(t), 5, 1.0); } for (const p of [a, b]) r += 6 * Math.cos(wrap((p.ry || 0) - (ax + s * 1.57))); return r; };
  return room(-1) > room(1) + 0.5 ? -1 : 1;
}

// Coverage of a conversation between A and B that stays on one side of the line between them.
// With side 1, A is on the right of the frame looking left and B on the left looking right.
export function coverage(g, A, B, o = {}) {
  const a = g.a(A), b = g.a(B), s = o.side || openSide(g, a, b), base = { light: o.light, free: o.free, h: o.h, mm: o.mm, push: o.push, hand: o.hand, dof: o.dof, bars: o.bars };
  for (const k in base) if (base[k] === undefined) delete base[k];
  const cache = new Map(), memo = (k, x, make) => { if (x) return make({ ...base, ...x }); if (!cache.has(k)) cache.set(k, make(base)); return cache.get(k); };
  const pair = who => (g.who(who) === a ? [a, b, 1] : [b, a, -1]);
  const C = {
    side: s,
    on(who, size = o.size || 'mcu', x) { const [p, q, k] = pair(who); return memo(`on${k}${size}`, x, y => single(p, size, { from: q, a: s * k * (o.a ?? 0.4), ...y })); },
    over(who, size = 'mcu', x) { const [p, q, k] = pair(who); return memo(`ov${k}${size}`, x, y => over(q, p, size, { side: s * k, ...y })); },
    two(size = 'ms', x) { return memo(`two${size}`, x, y => group([a, b], size, { side: s, strict: true, ...y })); },
    wide(x) { return C.two('ws', x); },
    // A chooser for a run of lines: opens on both, favours singles, tightens on strong lines.
    pick(l, i = 0) {
      const p = g.who(l.who) || g.who(l.role); if (p !== a && p !== b) return C.two();
      if (i === 0 && o.open !== false) return C.two();
      if (/angry|furious|outraged|shout|menace|whisper|grief|deadpan|scheming|incredulous|pain/.test(l.mood)) return C.on(p, 'cu');
      return i % 4 === 3 ? C.over(p) : C.on(p);
    },
  };
  C.by = { [a.role]: C.on(a), [b.role]: C.on(b), [a.id]: C.on(a), [b.id]: C.on(b) };
  return C;
}
