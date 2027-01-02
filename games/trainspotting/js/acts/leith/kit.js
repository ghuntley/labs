// Staging helpers shared by the chapters of `leith` and `mates`.
import { clamp, damp, dist2, wrap } from '../../core/world.js';
export { clamp, damp, dist2, wrap };
export const PI = Math.PI;
export const lerp = (a, b, u) => a + (b - a) * u;

// Feel and pacing for the bespoke moments in these acts.
export const N = {
  chasePace: 0.82, chaseCutSec: 2.4, chaseLeadM: 13,
  trafficMps: 9, trafficSpanM: 160,
  chatterMinSec: 6, chatterMaxSec: 11,
  choiceSec: 8,
  // keeping a hundred worries at bay
  worrySec: 16, worryEverySec: 0.9, worrySpeed: 0.42, worryZone: 0.22, worryCoolSec: 0.18, worryMax: 8,
  // the goalkeeper's one save
  saveShots: 3, saveFlightSec: 1.1, saveReachM: 1.0, saveMps: 5.5,
  // bracing in the wall
  braceSec: 2.2,
  // the dive through the bowl
  plungeSec: 2.6,
  // Spud's runaway patter
  patterSec: 14, patterGain: 0.11, patterDrainPerSec: 0.16, patterLo: 0.35, patterHi: 0.8,
  // the falling glass
  glassFallSec: 3.2,
  // prising out a car stereo
  pryN: 4,
};

// A choice between lettered lines: ask(g, 'Well?', 'bond') offers bondA, bondB, bondC and plays bondAr and so on.
export function* ask(g, q, key, letters = 'ABC', o = {}) {
  const L = [...letters], has = k => !!g.ch.lines[k];
  const i = yield g.choose(q, L.map((c, n) => ({ say: key + c, text: o.text?.[n], flag: o.flags?.[n] })), o);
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
// Where someone's head really is, allowing for lying poses.
export function headOf(g, who) {
  const p = g.who(who); if (!p) return g.point(who);
  const a = p.anim, [f, h] = /fall/.test(a) ? [-1.1, 0.25] : /lie|sleep|sprawl/.test(a) ? [-0.68, 0.25] : /recline|bonnet/.test(a) ? [-0.28, 0.9] : /sitGround/.test(a) ? [0.15, 0.88] : /kneel|crouch/.test(a) ? [0.3, 1.0] : /sit|slump|drive/.test(a) ? [0, 1.3] : [0, 1.62];
  return { x: p.x + Math.sin(p.ry) * f, y: p.y + p.dy + h * p.scale, z: p.z + Math.cos(p.ry) * f };
}
// A fixed shot on someone from `a` radians round from their facing.
export function on(g, who, { a = 0.5, d = 2, h = 0, ly = -0.15, fov = 40, abs = false, ...o } = {}) {
  const p = g.who(who), c = headOf(g, who), ang = (abs || !p ? 0 : p.ry) + a;
  return g.shot([c.x + Math.sin(ang) * d, c.y + h, c.z + Math.cos(ang) * d], [c.x, c.y + ly, c.z], { fov, ...o });
}
export const camOn = (g, who, { a = 0.5, d = 2, h = 0, ly = -0.15, fov = 40, abs = false, ...o } = {}) => {
  const p = g.who(who), c = headOf(g, who), ang = (abs || !p ? 0 : p.ry) + a;
  return { mode: 'shot', pos: [c.x + Math.sin(ang) * d, c.y + h, c.z + Math.cos(ang) * d], at: [c.x, c.y + ly, c.z], fov, ...o };
};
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
  g.lines(ref).forEach((_, i) => { const c = cams[i] ?? (o.cycle ? cams[i % cams.length] : null); on_[i] = () => { if (typeof c === 'function') c(); else if (c) g.cam(c); o.on?.[i]?.(); }; });
  yield g.say(ref, { cam: false, on: on_, gap: o.gap });
  if (!o.keep) g.autoCam();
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
export function traffic(g, { x, z0, z1, dir = -1, n = 3, models = ['n_hatch', 'n_cab', 'n_saloon', 'n_hatch2', 'n_estate'], speed = N.trafficMps, alongX = false } = {}) {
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
export function label(kit, text, { w = 1, h = 0.3, fg = '#ffffff', bg = 'rgba(0,0,0,0)', font = 'bold', px = 256 } = {}) {
  const s = kit.screen(w, h, px); const c = s.ctx, W = s.canvas.width, H = s.canvas.height;
  c.fillStyle = bg; c.fillRect(0, 0, W, H); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  let f = H * 0.6; c.font = `${font} ${f}px Arial, sans-serif`; const m = c.measureText(text).width; if (m > W * 0.92) { f *= W * 0.92 / m; c.font = `${font} ${f}px Arial, sans-serif`; }
  c.fillText(text, W / 2, H / 2); s.tex.needsUpdate = true; s.mesh.material.transparent = true; s.mesh.material.depthWrite = false; s.mesh.material.side = 2; s.mesh.renderOrder = 8;
  return s;
}
