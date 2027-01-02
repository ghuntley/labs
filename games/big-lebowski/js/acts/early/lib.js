// Staging helpers for the early chapters. Pure: everything here runs headless.
import { clamp, damp, wrap, dist2, dampAngle } from '../../core/world.js';
import { lerp, EASE, grade } from '../../core/sim.js';
import { K } from './tuning.js';

export { clamp, damp, wrap, dist2, dampAngle, lerp, EASE, grade, K };
export const PI = Math.PI;
const isGen = x => x && typeof x.next === 'function' && typeof x[Symbol.iterator] === 'function';
export const fire = (g, f, ...a) => { if (!f) return; const r = f(g, ...a); if (isGen(r)) return g.spawn(r); return r; };

// ------------------------------------------------------------------ cameras
// A camera function that talk() recognises.
export const shot = f => Object.assign(f, { cam: true });
export const cam = (pos, at, fov = 45, o = {}) => ({ pos, at, fov, ...o });
// A camera in the frame of a place: eye and target as [left, up, ahead].
export function rel(g, at, eye, look, fov = 45, o = {}) {
  const p = g.pos(at), c = { pos: g.up(p, ...eye), at: g.up(p, ...look), fov, ...o };
  if (o.to) c.to = g.up(p, ...o.to); if (o.at2) c.at2 = g.up(p, ...o.at2);
  return c;
}
// A named camera, optionally creeping toward its subject.
export function view(g, name, push = 0, sec = 8, o = {}) {
  const c = { ...g.camNamed(name), ...o };
  if (push) { c.to = c.pos.map((v, i) => lerp(v, c.at[i], push)); c.sec = sec; }
  return c;
}
export const pushIn = (c, k = 0.15, sec = 6) => ({ ...c, to: c.pos.map((v, i) => lerp(v, c.at[i], k)), sec });

const HEAD = [[/^(lie|fall)/, 0.3], [/^(fly|glide|swim|sling)/, 0.6], [/^bath/, 0.8], [/^(recline|float)/, 0.9], [/^lounge/, 1.1], [/^sitGround/, 0.9], [/^kneel/, 1.1], [/^crouch/, 1.0], [/^sitStool/, 1.6], [/^(sit|slump|drive)/, 1.28], [/^dangle/, 2.0]];
export function headOf(g, who, S) {
  const a = g.who(who);
  if (!a) { const p = g.pos(who); return [p.x, p.y + 1.2, p.z]; }
  const F = S?.figs?.[a.id];
  if (F?.posed && !a.hidden && !a.jumped) return [F.head.x, F.head.y, F.head.z];
  const h = HEAD.find(([r]) => r.test(a.anim))?.[1] ?? 1.68;
  return [a.x, a.y + a.dy + h * (a.scale || 1), a.z];
}
function clear(g, at, pos) {
  const dx = pos[0] - at[0], dz = pos[2] - at[2], L = Math.hypot(dx, dz); if (L < 0.05) return pos;
  const r = Math.max(0.5, g.w.ray(at[0], at[2], dx / L, dz / L, L + 0.25, 1.4) - 0.25), k = Math.min(1, r / L);
  return [at[0] + dx * k, g.w.indoor ? Math.min(lerp(at[1], pos[1], k), g.w.ceil - 0.15) : lerp(at[1], pos[1], k), at[2] + dz * k];
}
function place(g, S, at, bear, d, h, keep, free) {
  const offs = [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, -1.1, 1.1];
  if (free) return [at[0] + Math.sin(bear) * d, at[1] + h, at[2] + Math.cos(bear) * d];
  if (S?.around) { const r = S.around(new S.THREE.Vector3(...at), bear, d, h, { keep: keep.filter(Boolean), offs }); return [r.p.x, r.p.y, r.p.z]; }
  return clear(g, at, [at[0] + Math.sin(bear) * d, at[1] + h, at[2] + Math.cos(bear) * d]);
}
// One person, seen from `a` radians off the line to `from` (or off their facing).
// o: { from, a, d, h, fov, drop, push, free, dof, side }
export function one(who, o = {}) {
  let c = null, t = 0;
  const f0 = shot((dt, g, S) => {
    t += dt;
    const a = g.who(who);
    if (!c || (S && !c.real) || (a && Math.hypot(a.x - c.x, a.z - c.z) > (o.follow ? 1e9 : 1.2))) {
      if (a && S && a.faceTo !== undefined && !a.walker && !a.seated) S.turn(a, a.faceTo);
      if (a && o.from && o.turn !== false && !a.seated && !a.fixed && !a.walker && /^(idle|listen|arms|clasped|hips|pockets|slouch|talk)/.test(a.anim)) {
        const q = g.who(o.from); if (q && q !== a) { const to = Math.atan2(q.x - a.x, q.z - a.z); if (Math.abs(wrap(to - a.ry)) > 0.7) { if (S) S.turn(a, to); else a.face(to, true); } }
      }
      const H = headOf(g, who, S), f = o.from && (g.who(o.from) || g.pos(o.from));
      let bear = a ? a.ry : g.pos(who).ry;
      if (f) { const to = Math.atan2(f.x - H[0], f.z - H[2]); bear = a && (a.seated || a.fixed) ? a.ry + clamp(wrap(to - a.ry), -1.1, 1.1) : to; }
      if (o.bear !== undefined) bear = o.bear;
      const lying = a && /^(lie|fall)/.test(a.anim);
      const d = o.d || 1.9, pos = place(g, S, H, bear + (o.a ?? 0.45), d, o.h ?? (lying ? 1.0 : 0.05), [a], o.free);
      const got = Math.hypot(pos[0] - H[0], pos[2] - H[2]);
      c = { real: !!S, pos, at: [H[0], H[1] - (o.drop ?? (lying ? 0 : 0.12)), H[2]], fov: Math.min(70, (o.fov || 34) * Math.max(1, d / Math.max(got, 0.6)) ** 0.8), x: a?.x, z: a?.z }; t = 0;
      f0.subject = a;
    }
    if (a && S && !/^(lie|fall)/.test(a.anim) && o.track !== false) {
      const H = headOf(g, who, S), k = 1 - Math.exp(-(o.follow ? 6 : 2.5) * dt);
      if (o.follow) { const dx = (H[0] - c.at[0]) * k, dz = (H[2] - c.at[2]) * k; c.pos[0] += dx; c.pos[2] += dz; c.at[0] += dx; c.at[2] += dz; }
      else for (let i = 0; i < 3; i++) c.at[i] += (H[i] - (i === 1 ? (o.drop ?? 0.12) : 0) - c.at[i]) * k;
    }
    const u = o.push ? EASE.inOut(clamp(t / (o.sec || 6), 0, 1)) * o.push : Math.min(t, 8) * 0.006;
    return { pos: c.pos.map((v, i) => lerp(v, c.at[i], u)), at: c.at, fov: c.fov, dof: o.dof ?? 0.6 };
  });
  return f0;
}
// Two people in one frame. o: { side, d, h, fov, a, drop }
export function two(A, B, o = {}) {
  let c = null, t = 0;
  return shot((dt, g, S) => {
    t += dt;
    if (!c || (S && !c.real)) {
      const p = headOf(g, A, S), q = headOf(g, B, S), m = p.map((v, i) => (v + q[i]) / 2), gap = Math.hypot(p[0] - q[0], p[2] - q[2]);
      const bear = o.bear ?? Math.atan2(q[0] - p[0], q[2] - p[2]) + (o.side || 1) * (o.a ?? 1.35), d = (o.d || 1.7) + gap * 0.75;
      const pos = place(g, S, m, bear, d, o.h ?? 0.05, [g.who(A), g.who(B)], o.free), got = Math.hypot(pos[0] - m[0], pos[2] - m[2]);
      c = { real: !!S, pos, at: [m[0], m[1] - (o.drop ?? 0.25), m[2]], fov: clamp((o.fov || 42) * Math.max(1, d / Math.max(got, 0.8)) ** 0.8, 30, 72) }; t = 0;
    }
    const u = o.push ? EASE.inOut(clamp(t / (o.sec || 6), 0, 1)) * o.push : 0;
    return { pos: c.pos.map((v, i) => lerp(v, c.at[i], u)), at: c.at, fov: c.fov, dof: o.dof ?? 0.35 };
  });
}
// Over A's shoulder onto B.
export function over(A, B, o = {}) {
  let c = null;
  return shot((dt, g, S) => {
    if (!c || (S && !c.real)) {
      const p = headOf(g, A, S), q = headOf(g, B, S), L = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, dx = (q[0] - p[0]) / L, dz = (q[2] - p[2]) / L, s = (o.side || 1) * 0.45, back = o.back ?? 0.9;
      c = { real: !!S, pos: clear(g, q, [p[0] - dx * back - dz * s, p[1] + (o.h ?? 0.08), p[2] - dz * back + dx * s]), at: [q[0], q[1] - 0.1, q[2]] };
    }
    return { pos: c.pos, at: c.at, fov: o.fov || 38, dof: 0.6 };
  });
}
// Which side of the line from A to B has more room for a camera.
export function openSide(g, A, B) {
  const a = g.pos(A), b = g.pos(B), m = mid(g, a, b), room = s => { let r = 0; for (const k of [0.7, 1.57, 2.4]) { const t = m.ry + s * k; r += g.w.ray(m.x, m.z, Math.sin(t), Math.cos(t), 4, 1.0); } return r; };
  return room(-1) > room(1) + 0.5 ? -1 : 1;
}
// Coverage for a conversation between A and B that keeps both on their own side of the screen.
// Returns { by, A(o), B(o), W(o), ca, cb } where A/B frame one of them and W both.
export function cover(g, A, B, o = {}) {
  const a = g.who(A), b = g.who(B), s = o.side || openSide(g, a, b), sw = o.swing ?? 0.5, d = o.d || 1.9, base = { h: o.h, fov: o.fov, free: o.free, dof: o.dof };
  const fa = (x = {}) => one(A, { from: B, a: s * sw, d, ...base, ...o.A, ...x }), fb = (x = {}) => one(B, { from: A, a: -s * sw, d, ...base, ...o.B, ...x });
  const W = (x = {}) => two(A, B, { side: s, ...o.W, ...x });
  const ca = fa(), cb = fb(), w = W();
  const role = p => (p.isMe ? p.role : p.id);
  return { by: { [role(a)]: ca, [role(b)]: cb, [a.role]: ca, [b.role]: cb }, A: fa, B: fb, W, ca, cb, w, ta: fa({ d: d * 0.75, fov: 30 }), tb: fb({ d: d * 0.75, fov: 30 }) };
}
// Rides along in something's own frame.
export const ride = (id, eye, look, fov = 50, o = {}) => shot((dt, g) => { const p = g.props[id] || g.who(id) || g.me; return { pos: g.up(p, ...eye), at: g.up(p, ...look), fov, ...o }; });
// A touch of handheld life on a fixed camera.
export function handheld(c, amp = 0.03) {
  let t = 0;
  return shot((dt, g, S) => {
    t += dt; const C = typeof c === 'function' ? c(dt, g, S) : typeof c === 'string' ? g.camNamed(c) : c, k = amp * (S ? S.opts.motion : 1);
    return { ...C, pos: [C.pos[0] + Math.sin(t * 0.9) * k, C.pos[1] + Math.sin(t * 1.3 + 1) * k * 0.7, C.pos[2] + Math.cos(t * 0.7) * k] };
  });
}

// ------------------------------------------------------------------ directed talk
// talk(g, 'block', { 0: camOrAction, 2: [cam, action], by: { walter: cam }, cue: fn, end: fn, keep })
// Numbers count spoken lines. Strings name cameras ('!close x' uses the automatic framer); functions act.
const isCam = s => typeof s === 'string' || s?.cam || (s && typeof s === 'object' && (s.pos || s.on || s.chase));
function direct(g, id, plan, bg) {
  const src = g.block(id), o = {}, out = []; let n = 0, k = 0;
  for (const key in plan) if (typeof plan[key] === 'function' && !plan[key].cam && !/^(\d+|end)$/.test(key)) o[key] = plan[key];
  if (plan.free) o.free = true;
  o._n = g => { g.state.lineN = (g.state.lineN || 0) + 1; };
  const steps = spec => [].concat(spec ?? []).filter(Boolean).map(s => {
    const key = `_${k++}`;
    if (typeof s === 'string' && s[0] === '!') { const [sh, ...args] = s.slice(1).split(' '); o[key] = g => { if (g.cam) g.camera(null); if (sh === 'auto') g.frame(null); else g.frame(sh, ...args); }; }
    else if (isCam(s)) o[key] = g => { if (g.cam !== s) g.camera(s); };
    else o[key] = g => { const r = s(g); return isGen(r) || r?.wait ? r : undefined; };
    return { k: 'do', id: key };
  });
  for (const e of src) {
    if (e.k !== 'say') { out.push(e); continue; }
    const mine = plan[n], dflt = plan.by?.[e.who] ?? plan.by?.['*'];
    const list = [].concat(mine ?? []);
    if (dflt && !list.some(isCam)) list.unshift(dflt);
    const st = [{ k: 'do', id: '_n' }, ...steps(list)];
    if (st.length && !bg && (e.how === 'cut' || e.how === 'over') && out[out.length - 1]?.k === 'say') {
      // an interruption must follow its line directly, so its staging waits alongside
      const prev = out.pop(), key = `_${k++}`;
      o[key] = g => {
        const go = () => { for (const s of st) fire(g, o[s.id]); };
        if (g.ff) return go();
        void g.spawn((function* () { let t = 0; const max = g.length(prev) + 1.5; while (g.dlg?.line !== e && g.talking && t < max && !g.ff && !g.skipTalk) { t += g.dt; yield; } go(); })());
      };
      out.push({ k: 'do', id: key }, prev, e);
    } else out.push(...st, e);
    n++;
  }
  if (plan.end) out.push(...steps(plan.end));
  return { B: out, o };
}
export function* talk(g, id, plan = {}) {
  const { B, o } = direct(g, id, plan, false);
  const r = yield* g.talk(B, o);
  g.state.lineN = (g.state.lineN || 0) + 1;
  if (!plan.keep && (plan.by || Object.values(plan).some(s => [].concat(s).some(isCam)))) g.camera(null);
  return r;
}
export function say(g, id, plan = {}, o = {}) { const c = direct(g, id, plan, true); return g.say(c.B, { ...c.o, ...o }); }
// Lines i..j of a block, for splitting a long exchange around play.
export function part(g, id, i, j = 99) {
  const out = []; let n = -1;
  for (const e of g.block(id)) { if (e.k === 'say') n++; const at = e.k === 'say' ? n : n + 1; if (at >= i && at < j) out.push(e); }
  return out;
}
// pick(g, [['block', 2, plan], ['other', 1, plan]], { who })
export function* pick(g, opts, o = {}) {
  const i = yield g.choose(opts.map(([b, q, , label]) => ({ text: g.block(b).find(e => e.k === 'say').text, q, label })), o);
  yield talk(g, opts[i][0], opts[i][2] || {});
  return i;
}
export const heard = (g, max = 40) => g.till(() => !g.speaking, max);
export const hold = t => (t && typeof t === 'object' ? Object.assign(t, { wait: true }) : t);
export const pause = sec => function* () { yield sec; };

// ------------------------------------------------------------------ acting
export const act = (who, a, sec = 1.3) => g => { g.who(who)?.act(a, sec); };
export const pose = (who, a) => g => { g.who(who)?.pose(a); };
export const look = (who, at) => g => { g.who(who)?.look(at); };
export const turn = (who, at) => g => { g.who(who)?.face(typeof at === 'string' && g.who(at) ? g.who(at) : at); };
export const sfx = (n, v = 0.8, r = 1) => g => g.sfx(n, v, r);
export const walk = (who, to, o) => g => { g.who(who)?.walk(to, o); };
export const sip = who => g => { g.who(who)?.act('drink', 1.5); g.after(0.6, () => g.sfx('sip', 0.5)); };
export const music = m => g => g.setMusic(m);
export const feel = (who, m) => g => { g.who(who)?.feel(m); };

export const toward = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const mid = (g, a, b, t = 0.5) => { a = g.pos(a); b = g.pos(b); return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), ry: toward(a, b) }; };
export const spot = (g, at, dx = 0, dz = 0, dry = 0) => g.w.free(g.rel(at, dx, dz, dry));
export const facing = (g, at, to) => { const p = g.pos(at); return { ...p, ry: toward(p, g.pos(to)) }; };
// A free place `d` from `a` on the way to `b`, looking back at `a`.
export function near(g, a, b, d = 1, side = 0) { a = g.pos(a); b = g.pos(b); return g.w.free(g.rel({ ...a, ry: toward(a, b) }, side, d, PI)); }
export const extra = (model, at, anim = 'idle', o = {}) => [at, anim, { model, extra: true, ...o }];

export function forever(g, body) { return g.spawn((function* () { for (;;) { while (g.ff) yield () => !g.ff; yield body(g); if (!g.ff) yield; } })(), true); }
export function fidget(g, ids, anims = ['nod', 'shrug', 'drink'], every = 5) {
  return forever(g, function* () { yield every * (0.6 + g.rand() * 0.8); const a = g.who(ids[Math.floor(g.rand() * ids.length)]); if (a && !a.hidden && !a.once && !a.walker) a.act(anims[Math.floor(g.rand() * anims.length)]); });
}
export function stroll(g, id, pts, o = {}) { const a = g.a(id); let i = 0; return forever(g, function* () { yield a.walk(pts[i++ % pts.length], { speed: o.speed || 1.1, direct: true }); yield (o.pause ?? 2) * (0.5 + g.rand()); }); }
export function attach(g, prop, to, dx = 0, dy = 0, dz = 0, dry = 0) {
  const p = typeof prop === 'string' ? g.p(prop) : prop;
  const f = () => { const q = g.pos(to), [x, y, z] = g.up(q, dx, dy, dz); Object.assign(p, { x, y, z, ry: q.ry + dry }); };
  f(); return g.tick(f);
}
// Rolls someone in a wheelchair along a list of places.
export function* roll(g, who, pts, speed = 1.4, face) {
  const a = g.who(who), n = a.rolls = (a.rolls || 0) + 1, live = () => a.rolls === n; // a later roll, or bumping a.rolls, takes over
  const turn = (sec, r0, r1) => g.over(sec, u => { if (live()) a.b.ry = lerp(r0, r1, u); });
  for (const q of [].concat(Array.isArray(pts) && typeof pts[0] !== 'number' ? pts : [pts])) {
    if (!live()) return;
    const p = g.pos(q), d = dist2(a, p); if (d < 0.05) continue;
    const r0 = a.ry, r1 = r0 + wrap(toward(a, p) - r0);
    yield turn(Math.min(0.5, Math.abs(r1 - r0) * 0.3), r0, r1);
    if (!live()) return;
    const b = a.b, x0 = b.x, y0 = b.y, z0 = b.z; a.walker = null; a.faceTo = undefined;
    yield g.over(d / speed, u => { if (live()) { b.x = lerp(x0, p.x, u); b.y = lerp(y0, p.y, u); b.z = lerp(z0, p.z, u); } }, 'inOut');
  }
  if (live() && face !== undefined) { const r0 = a.ry, r1 = r0 + wrap((typeof face === 'number' ? face : toward(a, g.pos(face))) - r0); yield turn(0.5, r0, r1); }
}

// A looping sound that survives the end of a game.
export function bed(g, name, v = 0.4, r = 1) {
  const B = (g.state.beds ||= {}); B[name] = { v, r };
  if (!g.state.bedOn) { g.state.bedOn = true; g.tick(() => { for (const k in B) if (B[k].v > 0) g.loops[k] = B[k]; else delete g.loops[k]; }); }
  g.loop(name, v, r); return B[name];
}
export function fadeIn(g, sec = 0.8) { g.fadeV = 1; return g.fade(0, sec); }
export function* fadeOut(g, sec = 0.7) { yield g.fade(1, sec); }
export function* cut(g, fn, sec = 0.3) { yield g.fade(1, sec); fn(); g.jumped = true; yield g.fade(0, sec); }
export function driving(g, speed, road = 'city', o = {}) { g.vars.drive = { ...g.vars.drive, speed, road, ...o }; bed(g, 'engine', speed ? 0.22 : 0, 0.8 + speed / 40); return g.vars.drive; }
export const lengthOf = (g, id) => g.block(id).reduce((s, e) => s + (e.k === 'say' ? g.length(e) + 0.3 : e.sec || 0), 0);
// Sets a person's animator parameters: glasses, wet, paint, seat, steer.
export const setv = (who, o) => g => { const a = g.who(who); if (a) Object.assign(a.v, o); };
// Runs f `sec` into the current line, unless the conversation has moved on by then.
export const later = (sec, f, always) => g => {
  if (g.ff || g.skipTalk) { if (always) fire(g, f); return; }
  const n = g.state.lineN, live = () => n === g.state.lineN && (g.talking || g.speaking);
  g.spawn((function* () {
    yield; if (g.cueS && !always) yield g.till(() => !g.cueS || !live(), 4);
    yield sec; if (always || (live() && !g.ff)) fire(g, f);
  })());
};
export const aside = f => g => { fire(g, f); };
// A soft key light that follows the camera's subject (see gfx/common.js).
export function key(g, i = K.keyLight, c = '#ffd8b0', o = {}) { g.vars.key = { i, c, ...o }; }
// g.explore, counting every offered line.
export function roam(g, items, o) {
  for (const it of items) {
    if (it.say) g.block(it.say);
    if (it.line) {
      g.block(it.line); const d = it.do;
      it.do = function* (g, x) {
        let r = it.pre?.(g); if (isGen(r)) yield r;
        yield talk(g, it.line, typeof it.plan === 'function' ? it.plan(g) : it.plan || {});
        r = d?.(g, x); if (isGen(r)) yield r;
      };
    }
  }
  return g.explore(items, o);
}

// ------------------------------------------------------------------ custom games
export const help = (keys, touch, pad) => ({ keys, touch, pad: pad || keys });
export const HELP = {
  tap: v => help(`Space to ${v}`, `Tap to ${v}`, `A to ${v}`),
  hold: v => help(`Hold Space to ${v}`, `Hold to ${v}`, `Hold A to ${v}`),
  lr: v => help(`A / D to ${v}`, `Drag left or right to ${v}`, `Stick to ${v}`),
};
// Wraps a custom game with scoring: G.hit(q, label), G.miss(label), G.result(extra).
export function game(g, def) {
  const G = { hits: 0, misses: 0, perfect: 0, mode: 'tap', ...def };
  G.hit = (q = 1, label) => { G.hits++; if (q === 2) G.perfect++; return g.judge(q, label); };
  G.miss = label => { G.misses++; return g.judge(0, label || 'Missed'); };
  G.result = (x = {}) => ({ hits: G.hits, misses: G.misses, perfect: G.perfect, q: G.hits ? (G.hits + G.perfect) / (2 * (G.hits + G.misses)) : 0, ...x });
  G.start = g => def.start?.(g, G); G.update = (dt, inp, g) => def.update(dt, inp, g, G); G.end = (g, r) => def.end?.(g, r, G);
  G.auto = g => def.auto(g, G) || {};
  G.skip = g => ({ hits: 1, misses: 0, perfect: 0, q: 0.5, skipped: true, ...(typeof def.skip === 'function' ? def.skip(g, G) : def.skip || {}) });
  return g.play(G);
}
// Remembers a press made slightly early.
export class Buffer { constructor(ms = K.bufferMs) { this.s = ms / 1000; this.t = -1; } press() { this.t = this.s; } step(dt) { this.t -= dt; } take() { if (this.t > 0) { this.t = -1; return true; } return false; } }

export const bar = (x, X, Y, W, H, c, r = 5) => { x.fillStyle = c; x.beginPath(); if (x.roundRect) x.roundRect(X, Y, Math.max(0, W), Math.max(0, H), r); else x.rect(X, Y, Math.max(0, W), Math.max(0, H)); x.fill(); };
export const dot = (x, X, Y, R, c) => { x.fillStyle = c; x.beginPath(); x.arc(X, Y, Math.max(0, R), 0, 7); x.fill(); };
// A side panel painted on a canvas; repainted when `key` changes.
export const panel = (key, title, draw, o = {}) => ({ kind: 'draw', key, title, wide: o.wide, draw(el) {
  const c = document.createElement('canvas'); c.width = o.w || 480; c.height = o.h || 320; draw(c.getContext('2d'), c.width, c.height); el.append(c);
  if (o.text) { const t = document.createElement('div'); t.textContent = o.text; el.append(t); }
} });

// One quick reaction. Resolves to { ok }.
export function react(g, label, o = {}) {
  const win = (o.sec || K.reactSec) * g.window;
  return game(g, {
    kind: 'react', mode: 'tap', buttons: { act: o.verb || label }, goal: o.goal, cam: o.cam, help: HELP.tap((o.verb || label).toLowerCase()), points: 0,
    start(g) { g.hud.prompt = label; },
    update(dt, inp, g, G) {
      o.each?.(dt, g, G); g.hud.track = { kind: 'bar', label, v: 1 - G.t / win };
      if ((inp.press && G.t > 0.08) || (G.t > win && g.assist)) { G.hit(G.t < win * 0.55 ? 2 : 1, o.good); return G.result({ ok: true }); }
      if (G.t > win) { G.miss(o.bad || 'Too slow'); return G.result({ ok: false }); }
    },
    auto: (g, G) => ({ press: G.t > 0.3 }), skip: { ok: true },
  });
}

// Choose among a few things laid out in the world or on a panel. o: { n, start, onMove(i), check(i) -> true | label, tries, draw, label }
export function select(g, o) {
  return game(g, {
    kind: o.kind || 'select', mode: 'move', buttons: { act: o.verb || 'Choose' }, goal: o.goal, cam: o.cam, help: help(`A / D to look, Space to ${(o.verb || 'choose').toLowerCase()}`, `Swipe to look, tap ${o.verb || 'Choose'}`, `Stick to look, A to ${(o.verb || 'choose').toLowerCase()}`),
    start(g, G) { G.i = o.start || 0; G.tries = 0; G.out = new Set(); o.onMove?.(G.i, G); },
    update(dt, inp, g, G) {
      const d = inp.dir === 'left' || inp.dir === 'up' ? -1 : inp.dir === 'right' || inp.dir === 'down' ? 1 : 0;
      if (d) { G.i = (G.i + d + o.n) % o.n; g.sfx(o.sfx || 'tick', 0.5); o.onMove?.(G.i, G); }
      o.each?.(dt, g, G);
      g.hud.track = { label: o.label?.(G.i) || '', draw: (c, w, h, C) => {
        if (o.draw) return o.draw(c, w, h, C, G);
        const cw = w / o.n; for (let i = 0; i < o.n; i++) { bar(c, i * cw + 4, h * 0.3, cw - 8, h * 0.4, G.out.has(i) ? C.rust : i === G.i ? C.mustard : C.dim); if (i === G.i) dot(c, i * cw + cw / 2, h / 2, h * 0.12, '#1c0f08'); }
      } };
      if (inp.press && G.t > 0.25) {
        const r = o.check ? o.check(G.i, G) : true;
        if (r === true) { G.hit(G.tries ? 1 : 2, o.good); return G.result({ i: G.i }); }
        G.tries++; G.out.add(G.i); G.miss(typeof r === 'string' ? r : 'Not that one'); o.onWrong?.(G.i, G);
        if (o.answer !== undefined && G.tries >= (o.tries || K.clueTries)) { G.i = o.answer; o.onMove?.(G.i, G); }
      }
    },
    auto(g, G) {
      if (G.t < 0.6) return {};
      const want = o.answer ?? 0; if (G.i === want) return { press: true };
      const s = Math.floor(G.t * 4); if (s === G.l) return {}; G.l = s; return { dir: 'right' };
    },
    skip: { i: o.answer ?? 0 },
  });
}

// Mixing a White Russian into the tumbler prop `id`.
export function* pour(g, id, o = {}) {
  const t = g.p(id), who = g.who(o.who || 'me'), B = ['bottle_v', 'bottle_k', 'carton'], C = ['#dfe8ee', '#3a2014', '#f0e6d0'], M = ['#b8c4c8', '#3a2014', '#c8a888'];
  // stand so that the pouring hand is over the glass
  if (o.stand !== false) { const ry = o.ry ?? who.ry, c = Math.cos(ry), s = Math.sin(ry), dx = -0.16, dz = 0.5; who.place({ x: t.x - (dx * c + dz * s), y: who.y, z: t.z - (-dx * s + dz * c), ry }); }
  who.pose('pour').hold(null); t.ry = who.ry; Object.assign(t.data, { fill: 0, color: M[0], from: 0, tilt: 0 });
  let last = 0;
  const F = { x: t.x, y: t.y, z: t.z, ry: who.ry }, sd = o.side ?? -1;
  const eye = o.cam || rel(g, F, [sd * 0.75, 0.3, 0.05], [0, 0.02, -0.08], 44, { dof: 0.5 });
  const r = yield g.mix({ goal: o.goal || 'Mix a White Russian', cam: eye, each: o.each,
    onFill(g, v, i) { t.data.fill = v; t.data.pour = v > last + 1e-5 ? C[i] : null; t.data.from = Math.min(i, 2); t.data.tilt = damp(t.data.tilt, t.data.pour ? 1 : 0, 12, g.dt); last = v; t.data.color = i === 2 ? (v > 0.65 ? M[2] : '#7a5a40') : M[Math.min(i, 2)]; },
    onPart(g, i) { t.data.tilt = 0; g.sfx('clink', 0.4); } });
  Object.assign(t.data, { fill: 0.85, color: M[2], pour: null, from: -1 });
  t.hide(); who.pose('idle').hold('drink'); g.sfx('ice', 0.6);
  return r;
}
export const BAR = ['bottle_v', 'bottle_k', 'carton', 'drink'];

// Keep your cool while someone holds forth. o: { goal, label, verb, good, ok, onJab(g, i), every, cam }
export function endure(g, block, plan = {}, o = {}) {
  const len = lengthOf(g, block);
  return game(g, {
    kind: 'endure', mode: 'hold', cam: o.cam, buttons: { act: o.verb || 'Breathe' }, goal: o.goal || 'Keep your cool', help: HELP.hold(o.how || 'keep your cool'),
    start(g, G) { G.v = 0.6; G.sum = 0; G.next = 1.2; G.kick = 0; G.n = 0; G.t0 = say(g, block, plan, { now: true }); },
    update(dt, inp, g, G) {
      const br = 0.5 + 0.5 * Math.sin(G.t * 2.2);
      if ((G.next -= dt) < 0) {
        G.next = (o.every || 2) + g.rand() * 1.2; G.v -= (inp.held ? K.coolJabHeld : K.coolJab) / g.ease; G.kick = 1; g.sfx('jab', 0.4, 0.8 + g.rand() * 0.3);
        if (!inp.held) g.me.act('flinch', 0.8); o.onJab?.(g, G.n++);
      }
      G.kick = Math.max(0, G.kick - dt * 2.5);
      G.v = clamp(G.v + (inp.held ? K.coolGainPerSec * (0.6 + br * 0.6) : -K.coolDrainPerSec) * dt, 0, 1); G.sum += G.v * dt;
      g.me.tilt[1] = (1 - G.v) * 0.05 * Math.sin(G.t * 7);
      g.hud.track = { kind: 'bar', label: o.label || 'Composure', v: G.v, calm: true, breath: br, kick: G.kick };
      if (G.t0.done || G.t > len + 6) { const a = G.sum / Math.max(G.t, 0.1); g.chill((a - 0.5) * 0.5); G.hit(a > 0.65 ? 2 : 1, a > 0.65 ? o.good || 'Unflappable' : o.ok || 'A little rattled'); return G.result(); }
    },
    auto: (g, G) => ({ held: G.v < 0.85 }),
    skip(g) { say(g, block, plan); },
    end(g) { g.me.tilt[1] = 0; },
  });
}

// Hold to do something that takes a moment; letting go pauses it. o: { verb, goal, sec, onFill(g, v), sfx, loop }
export function holdFor(g, o = {}) {
  return game(g, {
    kind: o.kind || 'hold', mode: 'hold', cam: o.cam, buttons: { act: o.verb || 'Hold' }, goal: o.goal, help: HELP.hold((o.verb || 'go on').toLowerCase()),
    start(g, G) { G.v = 0; G.k = 0; },
    update(dt, inp, g, G) {
      if (inp.held || inp.press) { G.v = Math.min(1, G.v + (inp.held ? dt / (o.sec || 1.5) : 0.08) * g.ease); if (o.sfx && (G.k -= dt) <= 0) { G.k = 0.35; g.sfx(o.sfx, 0.5); } }
      if (o.loop) g.loop(o.loop, inp.held ? 0.5 : 0);
      o.onFill?.(g, G.v, !!inp.held); o.each?.(dt, g, G);
      g.hud.track = { kind: 'bar', label: o.label || o.verb, v: G.v };
      if (G.v >= 1) { G.hit(1, o.good || 'Done'); return G.result(); }
    },
    auto: () => ({ held: true }),
    end(g) { o.onFill?.(g, 1, false); },
  });
}

// Late at night in the bungalow: lamplight and blue windows, deeper than the stock preset.
export const LATE = { ins: { bake: [0.35, 0.45, 0.85], bakeI: 0.35, lampI: 0.75, lamp: [1.0, 0.62, 0.34], amb: 0.06, sun: 0, exp: 1.05, con: 1.12, lampsOn: 1, shade: [0, 0.004, 0.02] } };
