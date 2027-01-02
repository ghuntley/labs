// Staging helpers shared by the chapters of `fall` and `london`.
import { chapter, scene as baseScene } from '../../core/script.js';
import { Game, walkTo, isSeated } from '../../core/director.js';
import { clamp, damp, dampAngle, wrap, dist2 } from '../../core/world.js';
import { Play, lerp, ring, disc, halo, freeAll, Route } from '../../play/base.js';
import { Talk } from '../../play/talk.js';
import { MODELS, EXTRAS } from '../../core/roster.js';
export { chapter, Game, Play, walkTo, isSeated, clamp, damp, dampAngle, wrap, dist2, lerp, ring, disc, halo, freeAll, Route, EXTRAS };

export const PI = Math.PI, N = PI, S = 0, E = PI / 2, W = -PI / 2;

// Props the shared games bring with them.
const CARS = ['rover', 'renault', 'citizen', 'car2', 'car3', 'van', 'van2'];
const KIT = {
  chase: ['g_crates', 'g_barrier', 'g_bins', 'g_bench', 'g_stall', 'g_aboard', 'g_trolley', 'g_keg', 'g_loot0', 'g_loot1', 'g_loot2', 'g_loot3', 'g_loot4', ...CARS],
  sneak: ['g_can'], endure: ['g_shade'], climb: ['g_hold'], keepy: ['g_ball', 'g_flatball'], cross: CARS, brawl: ['g_bottle', 'g_stool', 'g_pint'],
  wreck: ['g_lamp', 'g_vase', 'g_chair', 'g_tv', 'g_bottle', 'g_stool', 'g_phone', 'g_papers'], juggle: ['g_phone', 'g_papers'], carry: ['g_tv'],
};
const CROWD = { chase: EXTRAS, dash: EXTRAS };

// A scene whose props and late arrivals are loaded up front: any quoted name in its script is offered to the loader.
export function scene(o) {
  const src = String(o.run) + (o.also || []).map(String).join(' ');
  const words = new Set([...src.matchAll(/'([a-z0-9_]{2,23})'/g)].map(m => m[1]));
  const need = new Set(o.need || []), extra = new Set(o.extra || []);
  for (const w of words) need.add(w);
  for (const [, m] of src.matchAll(/(?:\.add\('\w+', |\.wear\(|model: )'(\w+)'/g)) if (MODELS.includes(m)) extra.add(m);
  for (const [, name] of src.matchAll(/play\('(\w+)'/g)) { for (const p of KIT[name] || []) need.add(p); for (const m of CROWD[name] || []) extra.add(m); }
  for (const name of o.games || []) for (const p of KIT[name] || []) need.add(p);
  const { also, games, ...rest } = o;
  return baseScene({ ...rest, need: [...need], extra: [...extra] });
}

// ------------------------------------------------------------ camera
export const cam = (pos, at, fov = 45, o = {}) => ({ mode: 'shot', pos, at, fov, ...o });
export const on = (who, kind = 'mid', o = {}) => ({ mode: 'frame', on: who, kind, ...o });
export const fnCam = (fn, o = {}) => ({ mode: 'fn', fn, ...o });
export function shoot(g, c) { g.cam(c); return c.dur ? g.wait(c.dur) : undefined; }
// A slow move between two framings.
export const move = (pos, to, at, dur = 6, fov = 45, o = {}) => cam(pos, at, fov, { to, dur, ...o });

// Where someone's eyes are, allowing for lying and sitting.
const HEADS = [[/lieFront/, 0.47, 0.56], [/fall/, -1.2, 0.25], [/lie|sleep|sprawl/, -0.68, 0.25], [/recline|bonnet/, -0.28, 0.9], [/sitGround/, 0.13, 0.88], [/sitThink/, 0.28, 1.24], [/sitTable/, 0.1, 1.3], [/slump/, 0.1, 1.24], [/kneelUp/, 0.02, 1.26], [/kneel/, 0.37, 0.93], [/crouch/, 0.29, 0.99], [/cower/, 0.36, 1.12], [/sneakIdle/, 0.3, 1.39], [/lean/, 0.29, 1.47], [/rail/, 0.46, 1.47], [/guard/, -0.08, 1.51], [/drive/, -0.14, 1.2], [/sit/, -0.09, 1.33]];
export function eyes(g, who) {
  const p = g.who(who), b = p.b; let f = 0, h = 1.62;
  if (p.animal) h = 0.4; else for (const [re, ff, hh] of HEADS) if (re.test(p.anim)) { f = ff; h = hh; break; }
  return [b.x + b.fx * f, b.y + p.dy + h * p.scale, b.z + b.fz * f];
}
// A fixed shot of someone from `side` radians off their facing.
export function angle(g, who, side = 0.5, dist = 2, lift = 0, fov = 40, o = {}) {
  const p = g.who(who), h = eyes(g, p), a0 = (o.abs ?? p.ry + side);
  const drop = o.drop ?? (dist > 1.6 ? 0.25 : 0.06);
  let a = a0, d = dist;
  if (o.abs === undefined) { // swing round anyone or anything in the way
    let best = -1e9;
    for (const k of [0, 0.3, -0.3, 0.6, -0.6, -2 * side, 0.9, -0.9]) {
      const t = a0 + k, dx = Math.sin(t), dz = Math.cos(t);
      const free = g.w.blocked(h[0], h[2], 0.12, 1.3) ? dist : Math.min(dist, g.w.ray(h[0], h[2], dx, dz, dist + 0.25, 1.3) - 0.25);
      let s = free / dist * 2 - Math.abs(k) * 0.6;
      for (const id in g.cast) {
        const q = g.cast[id]; if (q === p || q.hidden || q.animal) continue;
        const px = q.x - h[0], pz = q.z - h[2], u = px * dx + pz * dz, off = Math.abs(px * dz - pz * dx);
        if (u > 0.1 && u < free + 0.4 && off < 0.45) s -= 3;
      }
      if (s > best) { best = s; a = t; d = Math.max(0.7, free); }
      if (s > 1.9) break;
    }
  }
  return cam([h[0] + Math.sin(a) * d, h[1] + lift, h[2] + Math.cos(a) * d], [h[0], h[1] - drop, h[2]], fov + (dist - d) * 12, { dof: dist < 2 ? 0.7 : 0.4, push: 0.06, ...o });
}
// Over the shoulder of `from` onto `to`.
export function ots(g, from, to, side = 1, fov = 38, o = {}) {
  const a = eyes(g, from), b = eyes(g, to), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l, back = o.back ?? 0.9, off = (o.off ?? 0.5) * side;
  return cam([a[0] - fx * back - fz * off, a[1] + (o.lift ?? 0.08), a[2] - fz * back + fx * off], [b[0], b[1] - 0.12, b[2]], fov, { dof: 0.6, push: 0.05, ...o });
}
// A camera that keeps station on someone: [right, up, ahead] for the eye and the aim.
export function track(g, who, off, aim = [0, 1.4, 0], fov = 50, o = {}) {
  const p = g.who(who); let ry = o.ry ?? p.ry;
  return fnCam(dt => {
    if (o.ry === undefined) ry = dampAngle(ry, p.ry, o.turn || 3, dt);
    const s = Math.sin(ry), c = Math.cos(ry), at = ([r, u, f]) => [p.x - c * r + s * f, p.y + p.dy * (o.dy ?? 1) + u, p.z + s * r + c * f];
    return { pos: at(off), at: at(aim), fov, k: o.k || 0, roll: o.roll || 0 };
  }, o);
}

// ------------------------------------------------------------ speech
// Dialogue with a chosen camera per speaker: cover(g, 'block', { sheriff: camA, renton: camB, 2: camC, '*': camD }, { 1: fn })
export function cover(g, ref, cams, hooks = {}, o = {}) {
  const L = g.lines(ref), hooksOut = {};
  L.forEach((l, i) => {
    hooksOut[i] = () => {
      const who = l.vo ? 'vo' : l.who, by = g.speaker(l);
      let c = cams[l.id] ?? cams[i] ?? (by && cams[by.id]) ?? cams[who] ?? cams['*'];
      if (typeof c === 'function') c = c(g, l, i);
      if (c && c !== g.camState) g.cam(c); else if (c === null) g.autoCam();
      hooks[i]?.(g, l);
    };
  });
  return Object.getPrototypeOf(g).say.call(g, ref, { ...o, on: hooksOut });
}
// Rotates through a list of cameras, one per call.
export function cycle(...list) { let i = 0; return (g, l, n) => { const c = list[i++ % list.length]; return typeof c === 'function' ? c(g, l, n) : c; }; }

const has = (g, id) => !!g.ch.lines[id];
// A plain choice among spoken answers. Replies named `<id>r` follow on their own. Earns nothing.
export function* ask(g, q, ids, o = {}) {
  const opts = ids.map(id => (typeof id === 'string' ? { say: id } : id));
  const i = yield g.choose(q, opts, o);
  const r = opts[i].reply ?? (opts[i].say && has(g, opts[i].say + 'r') ? opts[i].say + 'r' : null);
  o.onPick?.(i);
  if (r) yield g.say(r, { cam: o.cam });
  return i;
}
// Builds a round for the talk game: round(g, 'q1', [0.3, -0.2, 0], order?) from q1, q1a, q1ar...
export function round(g, id, vs, o = {}) {
  const opts = vs.map((v, i) => { const k = id + (o.sep || '') + (o.keys ? o.keys[i] : 'abcdef'[i]); return { say: k, v, reply: has(g, k + 'r') ? k + 'r' : has(g, k + 'R') ? k + 'R' : undefined }; });
  const turn = o.turn ?? [...id].reduce((n, c) => n + c.charCodeAt(0), 0) % opts.length;
  return { ask: o.ask ?? (has(g, id) ? id : undefined), q: o.q, limit: o.limit, opts: opts.slice(turn).concat(opts.slice(0, turn)) };
}

// The shared talk game, keeping a seated pose and covering each speaker with a chosen camera.
export class Parley extends Talk {
  static seated = true;
  start() {
    const g = this.g, o = this.o;
    if (o.cover) {
      const choose = g.choose; this.restore = () => { delete g.say; delete g.choose; delete g.sfx; };
      g.say = (ref, so = {}) => cover(g, ref, o.cover, so.on || {}, { gap: so.gap });
      g.choose = (q, opts, co = {}) => { const c = typeof o.cover.ask === 'function' ? o.cover.ask(g) : o.cover.ask; if (c) g.cam(c); return choose.call(g, q, opts, { ...co, cam: false }); };
      this.o = { ...o, cam: g.camState.mode === 'follow' ? (typeof o.cover['*'] === 'function' ? o.cover['*'](g) : o.cover['*']) || { mode: 'auto' } : g.camState };
    }
    if (o.quiet) { // no chime for a good answer
      const sfx = g.sfx, undo = this.restore; this.restore = () => { undo?.(); delete g.sfx; };
      g.sfx = (name, v, r) => (name === 'good' || name === 'bad' ? sfx.call(g, 'tick', 0.3) : sfx.call(g, name, v, r));
    }
    super.start();
  }
  stop() { this.restore?.(); }
}
Parley.id = 'parley';
export const parley = (g, o) => g.play(Parley, o);

// A single press to carry the story on, for moments with no challenge in them.
class Press extends Game {
  static seated = true;
  start() { this.controls = { move: false, act: this.o.verb || 'Go on' }; this.prompt = this.o.verb || 'Go on'; if (this.o.cam) this.g.cam(this.o.cam); this.v = 0; if (this.o.goal) this.g.goal(this.o.goal); }
  update(dt, inp) {
    if (this.o.hold) { this.v = clamp(this.v + (inp.held ? dt / this.o.hold : -dt), 0, 1); this.g.show({ k: 'power', v: this.v, lo: 0.98, hi: 1, label: this.o.label || 'Hold' }); this.o.onFill?.(this.v); if (this.v >= 1) this.done(); }
    else if (inp.act && this.t > 0.25) this.done();
    if (this.o.limit && this.t > this.o.limit) this.done();
  }
  done() { if (this.o.sfx) this.g.sfx(this.o.sfx); this.win(1); }
  pilot() { return this.o.hold ? { held: true } : { act: this.t > 0.5 }; }
}
Press.id = 'press';
export const press = (g, verb, o = {}) => g.play(Press, { verb, weight: 0, cam: g.camState.mode === 'follow' ? undefined : g.camState, ...o });

// Walk up to things without scoring for it.
export function errand(g, goal, list, o = {}) {
  const w = g.tasks(goal, list, o); g.award = () => {};
  const poll = w.poll; w.poll = dt => { const r = poll(dt); if (r) delete g.award; return r; };
  return w;
}

// ------------------------------------------------------------ movement
export const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
export const at = (x, z, tx, tz) => [x, z, face(x, z, tx, tz)];
// Keeps a prop or person fixed to someone else.
export function attach(g, thing, who, [r, u, f] = [0, 0, 0], turn = 0) {
  const p = g.who(who), isP = !!thing.b;
  const set = () => {
    const b = p.b, x = b.x - b.fz * r + b.fx * f, z = b.z + b.fx * r + b.fz * f;
    if (isP) { const t = thing.b; t.x = x; t.z = z; t.y = b.y + u; t.ry = b.ry + turn; t.speed = b.speed; t.vx = b.vx; t.vz = b.vz; }
    else { thing.x = x; thing.y = b.y + p.dy + u; thing.z = z; thing.ry = b.ry + turn; }
  };
  set(); return g.every(set);
}
// Slides someone in a straight line, whatever pose they hold.
export function slide(g, who, to, sec, how = 'inOut') {
  const p = g.who(who), a = g.pos(p), b = g.pos(to);
  return g.tween(sec, u => { p.b.x = lerp(a.x, b.x, u); p.b.z = lerp(a.z, b.z, u); p.b.y = lerp(a.y, b.y, u); }, how);
}
// Drives a vehicle prop along a list of points.
export function drive(g, P, pts, speed, o = {}) {
  const R = new Route(pts.map(q => g.pos(q))); let s = 0, v = o.from ?? speed;
  const put = () => { const q = R.at(s); P.x = q.x; P.z = q.z; P.y = g.w.height(q.x, q.z); P.ry = R.dir(s, 2.5).ry; P.v = v; };
  put();
  const h = g.every(dt => {
    const left = R.len - s; v = o.stop ? Math.min(speed, Math.max(0.8, left * 0.9)) : damp(v, speed, 1.5, dt);
    s = Math.min(R.len, s + v * dt); put();
    if (s >= R.len) { P.v = 0; h.remove(); if (o.gone) P.remove(); }
  });
  return g.until(() => s >= R.len);
}
// Things tumbling out of someone's coat.
export function spill(g, who, models, o = {}) {
  const p = g.who(who), out = [];
  models.forEach((m, i) => {
    const a = p.ry + (g.rand() - 0.5) * 2.2, d = 0.4 + g.rand() * 0.9, P = g.prop(m, { x: p.x + p.b.fx * 0.2, y: p.y + 1.1, z: p.z + p.b.fz * 0.2 }, { hidden: true });
    out.push(P);
    g.after(i * (o.gap ?? 0.07), () => { P.hidden = false; g.glide(P, { x: p.x + Math.sin(a) * d, y: p.y + 0.005 * i, z: p.z + Math.cos(a) * d, ry: g.rand() * 6 }, 0.45, { arc: 0.15, ease: 'in' }); g.after(0.4, () => g.sfx(o.sfx || 'thud', 0.5, 1.2 + g.rand() * 0.5)); });
  });
  return out;
}
// Seats background people on a list of anchors.
export function seatAll(g, anchors, models, anims = ['sit', 'sit', 'sitThink'], o = {}) {
  const cap = Math.max(1, Math.round(anchors.length * Math.max(0.5, g.crowdK ?? 1)));
  return anchors.slice(0, cap).map((a, i) => g.add(`x${g.n++}`, models[i % models.length], a, { anim: anims[i % anims.length], extra: true, fixed: true, ...o }));
}
// Waits for narration already under way, within reason.
export const quiet = (g, max = 12) => g.until(() => !g.voice && !g.voiceQ.length, max);
export function* out(g, sec = 0.6) { yield g.fade(1, sec); }
export function black(g) { g.fade(1, 0); }
// Everyone named looks at something.
export function allLook(g, ids, to) { for (const id of ids) { const p = g.who(id); if (p && p !== g.who(to)) p.look(to); } }

// Coverage for people sitting round a table.
export function table(g, seats, o = {}) {
  const P = seats.map(s => g.pos(s)), x = P.reduce((n, p) => n + p.x, 0) / P.length, z = P.reduce((n, p) => n + p.z, 0) / P.length, y = P[0].y;
  const T = { x, z, y };
  T.on = (who, k = 0.35, fov = 32) => {
    const p = g.who(who), h = eyes(g, p), dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, b = Math.min(0.6, l * 0.6);
    return cam([x - ux * b - uz * k, h[1] + 0.02, z - uz * b + ux * k], [h[0], h[1] - 0.1, h[2]], fov * Math.min(1.3, 1.6 / (l + b)), { dof: 0.8, push: 0.06 });
  };
  const a = o.from ?? 2.2, d = o.dist ?? 3.4;
  let best = a, bs = -1;
  for (const k of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, 3.14]) { const r = g.w.ray(x, z, Math.sin(a + k), Math.cos(a + k), d + 0.3, 1.3) - Math.abs(k) * 0.2; if (r > bs) { bs = r; best = a + k; } if (o.from !== undefined) break; }
  const R = o.from !== undefined ? d : Math.min(d, g.w.ray(x, z, Math.sin(best), Math.cos(best), d + 0.3, 1.3) - 0.3);
  T.wide = cam([x + Math.sin(best) * R, y + (o.up ?? 1.9), z + Math.cos(best) * R], [x, y + 1.0, z], o.fov ?? 50, { push: 0.06, dof: 0.3 });
  T.cams = (more = {}) => { const c = { '*': T.wide }; for (const id in g.cast) { const p = g.cast[id]; if (!p.extra && dist2(p, T) < 2.5) c[p.who] = T.on(p); } return { ...c, ...more }; };
  T.say = (ref, more, hooks) => cover(g, ref, T.cams(more), hooks);
  T.choose = (ids, co = {}) => { g.cam(T.on(g.me)); return ask(g, co.q || '', ids, { cam: false, ...co, onPick: i => { const r = g.ch.lines[ids[i] + 'r']; const by = r && g.speaker(r[0]); if (by) g.cam(dist2(by, T) < 2.5 ? T.on(by) : T.wide); co.onPick?.(i); } }); };
  return T;
}
// A plain choice between two people, cutting to whoever answers.
export function reply(g, ids, o = {}) {
  const shotOf = p => (o.cams?.[p.who] && (typeof o.cams[p.who] === 'function' ? o.cams[p.who](g) : o.cams[p.who])) || angle(g, p, p === g.me ? -0.5 : 0.5, 1.6, 0.05, 36);
  g.cam(shotOf(g.me));
  return ask(g, o.q || '', ids, { cam: false, limit: o.limit, best: o.best, fallback: o.fallback, onPick: i => { const r = g.ch.lines[ids[i] + 'r']; const by = r && g.speaker(r[0]); if (by) g.cam(shotOf(by)); o.onPick?.(i); } });
}
