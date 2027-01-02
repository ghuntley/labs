// Staging helpers shared by the chapters of `leith` and `mates`.
import { clamp, damp, dist2, wrap } from '../../core/world.js';
import { Talk } from '../../play/talk.js';
export { clamp, damp, dist2, wrap };
export const PI = Math.PI;
export const lerp = (a, b, u) => a + (b - a) * u;

// Feel and pacing for the bespoke moments in these acts.
export const N = {
  chasePace: 0.82, chaseRoadPace: 0.92, chaseCutSec: 2.2, chaseCutEverySec: 7, chaseLeadM: 13, chaseFirstM: 20, chaseRush: 0.35, chaseCarrySec: 6, coldFeetSec: 2.4,
  chaseCamIn: 0.3, chaseCamDropM: -0.5, chaseCamFovDeg: -4, chaseLaneM: 2.7, chaseShake: 0.5,
  underpassDark: 0.5, underpassLift: 0.8,
  trafficMps: 9, trafficSpanM: 160,
  chatterMinSec: 6, chatterMaxSec: 11,
  choiceSec: 8,
  // keeping a hundred worries at bay
  worrySec: 22, worryEverySec: 1.0, worrySpeed: 0.42, worryZone: 0.2, worryCoolSec: 0.15, worryShutSec: 0.7,
  // the goalkeeper's one save
  saveShots: 3, saveFlightSec: 1.1, saveReachM: 1.0, saveMps: 5.5,
  // bracing in the wall
  braceSec: 2.2,
  // laying out supplies, one press at a time
  layGapSec: 0.6, layHoldSec: 2.5, layDropSec: 0.28, layDropM: 0.5,
  // the dive through the bowl
  plungeSec: 2.4, reachSec: 9, reachGain: 0.05, reachSlipPerSec: 0.12, reachLurchEverySec: 2.2,
  swimPace: 0.5,
  // the desperate runs along Leith Walk
  dashMps: 4.8, dashLongMps: 6.6, dashCrampEverySec: 6.5, dashSlack: 1.6, dashPadSec: 5,
  // scanning the park through binoculars
  scanFovDeg: 16, scanTurnRadPerSec: 0.55, scanLockSec: 0.7, scanLockRad: 0.07, scanNeed: 3,
  // Rex bolts
  boltMps: 6.5, leadM: 1.7,
  // Spud's runaway patter
  patterSec: 8, patterTap: 0.07, patterRisePerSec: 0.42, patterDrainPerSec: 0.3, patterZone: 0.42, patterDrift: 0.14, patterCutSec: 2.8, patterGraceSec: 7, patterWordSec: 0.6, patterWordWidth: 0.2, patterBarkGapSec: 0.8,
  // the tightrope of an interview
  ropeKeen: 0.45, ropeZone: 0.4, ropeChoiceSec: 14,
  // the falling glass
  glassFallSec: 3.2,
  // composed coverage
  coverPush: 0.05, coverPushSec: 9, coverDof: 0.8, coverShake: 0.12, coverLead: 0.28, coverEye: 0.32,
};

// A choice between lettered lines: ask(g, 'Well?', 'bond') offers bondA, bondB, bondC and plays bondAr and so on.
export function* ask(g, q, key, letters = 'ABC', o = {}) {
  const L = [...letters], has = k => !!g.ch.lines[k];
  const opts = L.map((c, n) => ({ say: key + c, text: o.text?.[n], flag: o.flags?.[n] }));
  if (o.cover) {
    if (o.hold) g.cam(o.hold);
    const i = yield g.choose(q, opts.map(c => ({ text: c.text || g.lines(c.say)[0].text, flag: c.flag })), { ...o, cam: false });
    yield cover(g, [key + L[i], ...(has(key + L[i] + 'r') ? [key + L[i] + 'r'] : [])], o.cover, { keep: o.keep, on: o.on?.[i] });
    return i;
  }
  const i = yield g.choose(q, opts, o);
  const r = key + L[i] + 'r';
  if (has(r)) yield g.say(r, o.cam !== undefined ? { cam: o.cam } : {});
  return i;
}
// The same lines as a round for the `talk` game.
export const round = (g, ask_, key, vals, o = {}) => ({ ask: ask_, q: o.q, limit: o.limit, opts: [...(o.letters || 'ABC')].slice(0, vals.length).map((c, i) => ({ say: key + c, v: vals[i], reply: o.reply?.[i] ?? (g.ch.lines[key + c + 'r'] ? key + c + 'r' : undefined), flag: o.flags?.[i] })) });

export const dur = (g, ref) => g.lines(ref).reduce((s, l) => s + g.durOf(l) + 0.35, 0);
// Wait for whatever is being said over the action.
export const quiet = (g, max = 60) => g.until(() => !g.voice && !g.voiceQ.length, max);

// Occasional chatter while something plays. Returns a handle with cancel().
export function chatter(g, refs, min = N.chatterMinSec, max = N.chatterMaxSec) {
  return g.fork(function* () { for (;;) { yield min + g.rand() * (max - min); g.bark(refs); } });
}

// ---- cameras
const FORM_HEAD = { dragged: [0.65, 0.35], sprawl: [-0.68, 0.25], lounge: [-0.66, 0.3], press: [-0.68, 0.25], bonnet: [0.55, 0.55] };
// Where someone's head really is, allowing for lying poses.
export function headOf(g, who) {
  const p = g.who(who); if (!p) return g.point(who);
  if (p.form && FORM_HEAD[p.form]) { const [f, h] = FORM_HEAD[p.form]; return { x: p.x + Math.sin(p.ry) * f, y: p.y + p.dy + h, z: p.z + Math.cos(p.ry) * f }; }
  const a = p.anim, [f, h] = /fall/.test(a) ? [-1.1, 0.25] : a === 'lieFront' ? [0.47, 0.55] : /lie|sleep|sprawl/.test(a) ? [-0.68, 0.25] : /recline|bonnet/.test(a) ? [-0.28, 0.9] : /sitGround/.test(a) ? [0.15, 0.88] : /kneelUp/.test(a) ? [0, 1.25] : /kneel|crouch/.test(a) ? [0.3, 1.0] : /sit|slump|drive/.test(a) ? [0, 1.3] : [0, 1.62];
  return { x: p.x + Math.sin(p.ry) * f, y: p.y + p.dy + h * p.scale, z: p.z + Math.cos(p.ry) * f };
}
// A fixed shot on someone from `a` radians round from their facing.
export function on(g, who, { a = 0.5, d = 2, h = 0, ly = -0.15, fov = 40, abs = false, ...o } = {}) {
  const p = g.who(who), c = headOf(g, who), ang = (abs || !p ? 0 : p.ry) + a;
  return g.shot([c.x + Math.sin(ang) * d, c.y + h, c.z + Math.cos(ang) * d], [c.x, c.y + ly, c.z], { fov, ...o });
}
export const camOn = (g, who, { a = 0.5, d = 2, h = 0, ly = -0.15, fov = 40, abs = false, ...o } = {}) => {
  const p = g.who(who), c = headOf(g, who), ang = (abs || !p ? 0 : p.ry) + a, w = g.w;
  let y = c.y + h;
  if (w.indoor) {
    const r = Math.max(0.6, Math.min(d, w.ray(c.x, c.z, Math.sin(ang), Math.cos(ang), d + 0.25, 1.7) - 0.25));
    if (r < d) { fov = Math.min(80, fov * Math.pow(d / r, 0.7)); d = r; }
    y = clamp(y, 0.15, w.ceil - 0.15);
  }
  return { mode: 'shot', pos: [c.x + Math.sin(ang) * d, y, c.z + Math.cos(ang) * d], at: [c.x, c.y + ly, c.z], fov, ...o };
};
// A shot the stage finds for itself, clear of walls and bystanders.
export const fr = (who, kind = 'mid', side, o = {}) => ({ mode: 'frame', on: who, kind, side, ...o });
// Over `from`'s shoulder onto `who`.
export function ots(g, from, who, { side = 1, back = 0.7, off = 0.38, h = 0.05, fov = 36, ...o } = {}) {
  const A = headOf(g, from), B = headOf(g, who), L = Math.hypot(B.x - A.x, B.z - A.z) || 1, fx = (B.x - A.x) / L, fz = (B.z - A.z) / L;
  return { mode: 'shot', pos: [A.x - fx * back - fz * off * side, A.y + h, A.z - fz * back + fx * off * side], at: [B.x, B.y - 0.1, B.z], fov, ...o };
}
// Coverage by speaker: cover(g, 'block', { begbie: cam, renton: [cam, cam], vo: cam, '*': cam }).
// `o.at` overrides single lines by index; `o.on` runs alongside.
export function* cover(g, ref, map, o = {}) {
  const n = {}, on_ = {}; let last = null;
  g.lines(ref).forEach((l, i) => {
    const k = l.vo ? 'vo' : l.who;
    on_[i] = () => {
      o.on?.[i]?.();
      let c = o.at?.[i] ?? map[k] ?? map['*'];
      if (Array.isArray(c)) { n[k] = (n[k] ?? -1) + 1; c = c[n[k] % c.length]; }
      if (typeof c === 'function') c = c();
      if (c && c !== last) { g.cam(c); last = c; }
    };
  });
  yield g.say(ref, { cam: false, on: on_, gap: o.gap });
  if (!o.keep) g.autoCam();
}
export const camAt = (pos, at, fov = 45, o = {}) => ({ mode: 'shot', pos, at, fov, ...o });

// A camera riding with someone: `a` round from their facing (0 is in front), easing round as they turn.
export function ride(g, who, { a = 0, d = 3, h = 1.5, ly = 1.3, fov = 50, side = 0, sway = 0.03, ahead = 0, spin = 0, k = 0, abs = false } = {}) {
  let t = 0, base = null;
  return g.cam({ mode: 'fn', fn: dt => {
    const p = g.who(who) || g.me; t += dt;
    if (base === null) base = abs ? 0 : p.ry; else if (!abs) base += wrap(p.ry - base) * (1 - Math.exp(-3 * dt));
    const ang = base + a + spin * t, s = Math.sin(t * 9) * sway, c = Math.cos(t * 7.3) * sway;
    const fx = Math.sin(base) * ahead, fz = Math.cos(base) * ahead;
    return { pos: [p.x + Math.sin(ang) * d + Math.cos(ang) * side + c, p.y + h + s, p.z + Math.cos(ang) * d - Math.sin(ang) * side], at: [p.x + fx, p.y + ly, p.z + fz], fov, k };
  } });
}
// Slow orbit round a point.
export function orbit(g, c, { r = 4, h = 1.6, a = 0, speed = 0.1, fov = 45, ly = 0 } = {}) {
  const p = g.point(c); let t = 0;
  return g.cam({ mode: 'fn', fn: dt => { t += dt; const q = a + t * speed; return { pos: [p.x + Math.sin(q) * r, p.y + h, p.z + Math.cos(q) * r], at: [p.x, p.y + ly, p.z], fov }; } });
}
// Lines spoken over a held shot, then back to the automatic camera.
export function* over(g, ref, cam, o = {}) {
  if (cam) g.cam(cam);
  yield g.say(ref, { cam: false, ...o });
  if (!o.keep) g.autoCam();
}
// Lines with a shot chosen per line: cuts(g, 'block', [cam0, cam1, ...]).
export function* cuts(g, ref, cams, o = {}) {
  const on_ = {};
  g.lines(ref).forEach((_, i) => { const c = cams[i] ?? (o.cycle ? cams[i % cams.length] : null); on_[i] = () => { if (typeof c === 'function') { const r = c(); if (r && r.mode) g.cam(r); } else if (c) g.cam(c); o.on?.[i]?.(); }; });
  yield g.say(ref, { cam: false, on: on_, gap: o.gap });
  if (!o.keep) g.autoCam();
}

// The `talk` game, shot with hand-picked coverage: { cover: map, hold: cam, onRound(i), onPick(i, opt, G) }.
export class Parley extends Talk {
  static id = 'talk';
  start() { this.o = { ...this.o, cam: this.o.hold || { mode: 'auto' } }; super.start(); }
  advance() {
    const o = this.o, g = this.g; this.i++;
    const r = o.rounds[this.i];
    if (!r) { this.i--; return super.advance(); }
    let best = 0, bs = -9; r.opts.forEach((c, i) => { const s = this.rope ? -Math.abs(this.v + c.v) : c.v; if (s > bs) { bs = s; best = i; } });
    const self = this, say = (ref, x = {}) => o.cover ? cover(g, ref, o.cover, { keep: true, ...x }) : g.say(ref);
    const task = this.task = this.own(g.fork((function* () {
      if (r.pre) yield r.pre(g);
      o.onRound?.(self.i, self);
      if (r.ask) yield say(r.ask, { at: r.at, on: r.on });
      if (r.hold || o.hold) g.cam(r.hold || o.hold);
      const i = yield g.choose(r.q || o.q || '', r.opts.map(c => ({ text: c.text || g.lines(c.say)[0].text, flag: c.flag })), { limit: r.limit ?? o.limit, best, fallback: r.fallback ?? (best + 1) % r.opts.length, cam: o.cover ? false : undefined });
      const c = r.opts[i]; self.v = clamp(self.v + c.v, self.rope ? -1 : 0, 1); self.show();
      if (c.say) yield say(c.say);
      const good = self.rope ? Math.abs(self.v) <= (o.zone || 0.5) : c.v > 0; if (!o.mute) g.sfx(good ? 'good' : 'bad', 0.6); o.onPick?.(self.i, c, self, i);
      if (c.reply) yield say(c.reply);
      if (self.rope && Math.abs(self.v) >= 1) return self.lose(o.why || 'You fell off the tightrope');
      self.advance();
    })()));
    task.remove = () => task.cancel();
  }
}

// g.tasks for staged encounters: while one plays out, nothing else can be started and the counter stays hidden.
export function* roam(g, goal, list, o = {}) {
  const W = g.tasks(goal, list.map(it => ({ ...it, say: undefined, run: function* (g, x) {
    const R = g.roam, items = g.items, c = g.counter, order = g.order;
    g.roam = null; g.items = []; g.counter = null; g.goal(''); g.cam({ mode: 'auto' });
    if (it.say) yield g.say(it.say);
    if (it.run) yield it.run(g, x);
    g.roam = R; g.items = items; g.counter = c; g.order = order; g.goal(goal);
    g.cam({ mode: 'follow', ...(o.cam || {}) });
  } })), o);
  return yield W;
}

// Narration that survives a retry: lines already heard in this scene are skipped.
export function narrate(G, ref, on = {}) {
  const g = G.g; g.hush();
  const all = g.lines(ref), heard = (g.flags['heard:' + g.sc.id + ':' + all[0]?.id] ||= new Set()), rest = all.filter(l => !heard.has(l.id)), cb = {};
  rest.forEach((l, i) => { cb[i] = () => { heard.add(l.id); on[all.indexOf(l)]?.(G); }; });
  G.own({ remove: () => { if (!G.result) g.hush(); } });
  return g.over(rest, { on: cb });
}
// A pose that tips someone about their hips: `tilt` > 0 leans them forward.
export function tip(p, x, y, z, ry, tilt, hip = 0.95) {
  const up = Math.cos(tilt) * hip, fw = Math.sin(tilt) * hip;
  p.b.free = true; p.lockPose = true; p.tilt = tilt; p.b.ry = ry;
  p.b.x = x - Math.sin(ry) * fw; p.b.y = y - up; p.b.z = z - Math.cos(ry) * fw;
}
export function untip(p, at, anim = 'idle') { p.b.free = false; p.lockPose = false; p.tilt = 0; p.roll = 0; p.dy = 0; p.place(at, anim); return p; }

// Put someone into one of the hand-made shapes in forms.js (call forms(g) first).
export function shape(p, form, at, anim) { if (at) p.place(at); p.form = form || null; if (anim) p.pose(anim); return p; }
// The true height of an outdoor anchor, which g.pos() drops.
export const raised = (g, k) => { const v = g.w.L.a[k]; return { x: v[0], y: v[1], z: v[2], ry: v[3] }; };
// A camera point given from the ground at (x, z).
export const up = (g, x, h, z) => [x, g.w.height(x, z) + h, z];
// Coverage for two people facing each other, keeping to one side of the line between them.
export function pair(g, a, b, { side = 1, d = 1.4, a: ang = 0.5, fov = 38, h = 0, ly = -0.12 } = {}) {
  const A = g.who(a), B = g.who(b);
  const one = (p, s) => [camOn(g, p, { a: ang * s, d, h, ly, fov }), camOn(g, p, { a: ang * 0.75 * s, d: d * 0.8, h: h - 0.05, ly: ly * 0.6, fov: fov - 4 })];
  return { [A.who]: one(A, side), [B.who]: one(B, -side) };
}
// A side-on shot of two people.
export function twoShot(g, a, b, { side = 1, d = 3, h = 0, fov = 45, turn = 0, ly = -0.3, ...o } = {}) {
  const A = headOf(g, a), B = headOf(g, b), c = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, z: (A.z + B.z) / 2 };
  const ang = Math.atan2(B.x - A.x, B.z - A.z) + side * PI / 2 + turn, w = g.w;
  if (w.indoor) { const r = Math.max(0.8, Math.min(d, w.ray(c.x, c.z, Math.sin(ang), Math.cos(ang), d + 0.25, 1.7) - 0.25)); if (r < d) { fov = Math.min(80, fov * Math.pow(d / r, 0.7)); d = r; } }
  return camAt([c.x + Math.sin(ang) * d, c.y + h, c.z + Math.cos(ang) * d], [c.x, c.y + ly, c.z], fov, o);
}

// ---- blocking
export const cast = (g, ...ids) => ids.map(i => g.who(i));
export function face(a, b, snap = true) { a.face(b, snap); b.face(a, snap); }
// Put the player in front of someone, both facing.
export function meet(g, who, d = 1.3) { const p = g.who(who); const q = g.w.free(g.near(p, d)); g.me.place(q); g.me.face(p, true); return p; }
export function place(g, map) { for (const id in map) { const v = map[id], p = g.who(id); if (Array.isArray(v) && typeof v[1] === 'string') p.place(v[0], v[1]); else p.place(v); p.show(); } }
// Walk the player a few steps under direction.
export const step = (g, to, o = {}) => g.me.walk(to, o);

// Cars passing along a straight lane.
export function traffic(g, { x, z0, z1, dir = -1, n = 3, models = ['hatch2', 'cab', 'saloon', 'hatch', 'estate'], speed = N.trafficMps, alongX = false } = {}) {
  const len = Math.abs(z1 - z0), lo = Math.min(z0, z1), cars = [];
  for (let i = 0; i < n; i++) { const u = (i + g.rand() * 0.4) / n * len; const p = g.prop(models[i % models.length], alongX ? [lo + u, x] : [x, lo + u], { ry: alongX ? (dir > 0 ? PI / 2 : -PI / 2) : dir > 0 ? 0 : PI }); p.v = speed; cars.push({ p, u }); }
  const h = g.every(dt => { for (const c of cars) { c.u = (c.u + dir * speed * dt + len) % len; if (alongX) c.p.x = lo + c.u; else c.p.z = lo + c.u; } });
  return { cars, remove() { h.remove(); cars.forEach(c => c.p.remove()); } };
}
// Drive a prop along points.
export function* drive(g, p, pts, speed = 8) {
  for (const [x, z] of pts) {
    const d = Math.hypot(x - p.x, z - p.z); if (d < 0.01) continue;
    p.ry = Math.atan2(x - p.x, z - p.z); p.v = speed; yield g.glide(p, { x, z, ry: p.ry }, d / speed, { ease: 'linear' });
  }
  p.v = 0;
}
// Passers-by walking up and down a strip.
export function passers(g, n, [x0, z0, x1, z1], models = ['man', 'woman', 'man3', 'woman2', 'oldman', 'woman3', 'oldwoman']) {
  const out = []; const cap = Math.round(n * (g.crowdK ?? 1));
  for (let i = 0; i < cap; i++) {
    const x = lerp(x0, x1, g.rand()), z = lerp(z0, z1, g.rand()), z2 = g.rand() < 0.5 ? z0 : z1;
    if (g.w.blocked(x, z, 0.3)) continue;
    const p = g.add(`w${g.n++}`, models[i % models.length], [x, z, z2 > z ? 0 : PI], { extra: true });
    p.patrol([[x, z2], [x, z2 === z0 ? z1 : z0]], 1.1 + g.rand() * 0.5); out.push(p);
  }
  return out;
}

// A hard cut: no fade.
export function snap(g, fn) { fn(); g.camN++; }
export function* end(g, sec = 0.8) { yield g.fade(1, sec); }
export const pickOne = (g, L) => L[Math.floor(g.rand() * L.length) % L.length];

// ---- drawing helpers (browser only)
export function dispose(kit) { kit.root.traverse(o => { if (o.isMesh && !o.userData.m) { o.geometry?.dispose(); const m = o.material; if (m) { m.map?.dispose(); m.dispose?.(); } } }); }
// A flat card of text that always faces the camera.
export function label(kit, text, { w = 1, h = 0.3, fg = '#ffffff', bg = 'rgba(0,0,0,0)', font = 'bold', px = 256, edge = null } = {}) {
  const s = kit.screen(w, h, px); const c = s.ctx, W = s.canvas.width, H = s.canvas.height;
  c.fillStyle = bg; c.fillRect(0, 0, W, H); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  let f = H * 0.6; c.font = `${font} ${f}px Arial, sans-serif`; const m = c.measureText(text).width; if (m > W * 0.92) { f *= W * 0.92 / m; c.font = `${font} ${f}px Arial, sans-serif`; }
  if (edge) { c.lineJoin = 'round'; c.lineWidth = f * 0.22; c.strokeStyle = edge; c.strokeText(text, W / 2, H / 2); }
  c.fillText(text, W / 2, H / 2); s.tex.needsUpdate = true; s.mesh.material.transparent = true; s.mesh.material.depthWrite = false; s.mesh.material.side = 2; s.mesh.renderOrder = 8;
  return s;
}

// ---- framing from the body as it is drawn
// Where each pose really carries the head: [forward, up].
const HEADS = { lie: [-0.69, 0.22], sprawl: [-0.69, 0.23], lieSide: [-0.67, 0.37], sleep: [-0.66, 0.37], lieFront: [0.47, 0.57], recline: [-0.28, 0.91], sitGround: [0.13, 0.89],
  sit: [-0.05, 1.35], sitTable: [0.1, 1.32], sitTalk: [0.09, 1.29], sitThink: [0.27, 1.25], slump: [0.09, 1.25], kneel: [0.37, 0.93], kneelUp: [0.03, 1.27], crouch: [0.28, 1.01], lean: [0.29, 1.47], cower: [0.36, 1.13] };
function guessHead(p) {
  const [f, h] = (p.form && FORM_HEAD[p.form]) || HEADS[p.anim] || (/^sit|^drive/.test(p.anim) ? HEADS.sit : [0, 1.66]);
  return { x: p.x + Math.sin(p.ry) * f, y: p.y + p.dy + h * p.scale, z: p.z + Math.cos(p.ry) * f };
}
// Keeps framed shots locked to the heads of the people they were composed on.
function lens(g) {
  if (g.lensOn?.sc === g.sc && g.draws.includes(g.lensOn)) return;
  g.lensOn = g.gfx(kit => {
    const v = new kit.THREE.Vector3(); let seen = -1, lastL = null;
    const real = p => { const f = kit.figure(p.id); if (!f?.bonePos || p.animal) return guessHead(p); f.bonePos('head', v); return { x: v.x, y: v.y + 0.08, z: v.z }; };
    return { update(dt) {
      const C = g.camState?.lens ? g.camState : g.camState?.sub?.(), L = C?.lens; if (!L) return;
      const fresh = seen !== g.camN || L !== lastL; seen = g.camN; lastL = L;
      const now = L.who.map(real);
      if (fresh || !L.cur) L.cur = now; else L.cur = L.cur.map((c, i) => ({ x: damp(c.x, now[i].x, L.k, dt), y: damp(c.y, now[i].y, L.k, dt), z: damp(c.z, now[i].z, L.k, dt) }));
      L.lay(L.cur);
      if (L.hide) for (const id of L.hide) { const f = kit.figure(id); if (f) f.root.visible = false; }
      if (L.clear) for (const id in g.cast) {
        const p = g.cast[id]; if (p.hidden || L.who.includes(p)) continue;
        const fx = C.at[0] - C.pos[0], fz = C.at[2] - C.pos[2], n = Math.hypot(fx, fz) || 1, h = real(p), px = h.x - C.pos[0], pz = h.z - C.pos[2];
        const t = (px * fx + pz * fz) / n, off = Math.abs(px * fz - pz * fx) / n;
        if (t > -0.5 && t < n - 0.35 + L.deep && off < 0.3 + Math.max(0, t) * L.clear && h.y > C.pos[1] - 0.9) { const f = kit.figure(id); if (f) f.root.visible = false; }
      }
    } };
  });
  g.lensOn.sc = g.sc;
}
export function framed(g, who, lay, { push = 0.06, dur = 10, dof = 0.5, k = 2.5, clear = 0.55, roll, blend, hide, alone = false, handheld, rig, focus, pull, dead } = {}) {
  lens(g);
  const C = { mode: 'shot', pos: [0, 0, 0], at: [0, 0, 0], to: [0, 0, 0], atTo: [0, 0, 0], fov: 40, dur, dof, roll, blend, handheld, rig, focus: focus ?? (who.length === 1 ? who[0] : undefined), pull, dead };
  C.lens = { who, k, clear, deep: alone ? 1.2 : 0, hide: hide && hide.map(h => g.who(h)?.id || h), lay: H => { const r = lay(H); for (let i = 0; i < 3; i++) { C.pos[i] = r.pos[i]; C.at[i] = C.atTo[i] = r.at[i]; C.to[i] = r.pos[i] + (r.at[i] - r.pos[i]) * push; } C.fov = C.fovTo = r.fov; } };
  C.lens.lay(who.map(guessHead));
  return C;
}
// Pulls a camera in from walls, widening the lens to keep the framing.
export function fit(g, c, ang, d, fov, free) {
  const w = g.w; if (!w.indoor || free) return [d, fov];
  const r = Math.max(0.5, Math.min(d, w.ray(c.x, c.z, Math.sin(ang), Math.cos(ang), d + 0.25, 1.7) - 0.25));
  return r < d ? [r, Math.min(85, fov * Math.pow(d / r, 0.8))] : [d, fov];
}
export const roof = (g, y, c) => g.w.indoor ? clamp(y, 0.15, g.w.ceil - 0.15) : Math.max(y, g.w.height(c.x, c.z) + 0.15);
// A single on someone, `a` round from their facing (or from the world's +Z with `abs`, or from a fixed `from` point).
// `size` is the height of the frame in metres at the subject; the eyes sit a little above the middle.
// Anyone else standing between the lens and the subject is left out of the shot unless `clear` is 0; `alone` leaves out neighbours too.
// A game's own camera can use one of these shots by giving `sub: () => shot` alongside its `fn`.
export function single(g, who, { a = 0.4, d = 1.5, h = 0, size = 0.95, abs = false, from = null, side = 0, drop = 0.16, free = false, ...o } = {}) {
  const p = g.who(who), ang0 = (abs ? 0 : p.ry) + a;
  return framed(g, [p], ([c]) => {
    let ang = ang0, D = d, y = c.y + h;
    if (from) { ang = Math.atan2(from[0] - c.x, from[2] - c.z); D = Math.hypot(from[0] - c.x, from[2] - c.z); y = from[1]; }
    let fov = 2 * Math.atan(size / 2 / D) * 180 / PI;
    [D, fov] = fit(g, c, ang, D, fov, free || from);
    const sx = Math.cos(ang) * side, sz = -Math.sin(ang) * side;
    return { pos: [c.x + Math.sin(ang) * D, roof(g, y, c), c.z + Math.cos(ang) * D], at: [c.x + sx, c.y - size * drop, c.z + sz], fov };
  }, o);
}
// Several people in one frame, seen from bearing `a` (world) or from a fixed point.
export function group(g, list, { a = 0, d = 3, h = 0, from = null, pad = 0.7, min = 1.2, drop = 0.2, free = false, clear = 0, ...o } = {}) {
  const who = list.map(w => g.who(w));
  return framed(g, who, H => {
    const c = { x: 0, y: 0, z: 0 }; for (const q of H) { c.x += q.x / H.length; c.y += q.y / H.length; c.z += q.z / H.length; }
    let ang = a, D = d, y = c.y + h;
    if (from) { ang = Math.atan2(from[0] - c.x, from[2] - c.z); D = Math.hypot(from[0] - c.x, from[2] - c.z); y = from[1]; }
    let wide = 0, tall = 0;
    for (const q of H) { wide = Math.max(wide, Math.abs((q.x - c.x) * Math.cos(ang) - (q.z - c.z) * Math.sin(ang))); tall = Math.max(tall, Math.abs(q.y - c.y)); }
    const size = Math.max(min, (wide * 2 + pad * 2) / 1.78, tall * 2 + pad * 1.4);
    let fov = 2 * Math.atan(size / 2 / D) * 180 / PI;
    [D, fov] = fit(g, c, ang, D, fov, free || from);
    return { pos: [c.x + Math.sin(ang) * D, roof(g, y, c), c.z + Math.cos(ang) * D], at: [c.x, c.y - size * drop, c.z], fov };
  }, { dof: 0.3, clear, ...o });
}
// Two sizes of single for each of several people: singles(g, { begbie: 0.4, spud: -0.4 }).
export function singles(g, map, o = {}) {
  const out = {};
  for (const id in map) { const v = map[id], x = typeof v === 'number' ? { ...o, a: v } : { ...o, ...v }; out[g.who(id).who] = [single(g, id, x), single(g, id, { ...x, a: (x.a ?? 0.4) * 0.7, size: (x.size || 0.95) * 0.72 })]; }
  return out;
}
