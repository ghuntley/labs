// Coverage inside a video call: callers fill the screen, and the picture tightens as the call heats up.
import { headOf, fitHeads } from './camera.js';
import { clamp, lerp } from './util.js';

// Metres of height in the picture for a 1.8 m figure, and where the eyes sit.
const SIZES = { medium: [1.15, 0.38], mcu: [0.88, 0.32], close: [0.68, 0.26] };
const FOV = 30, T30 = Math.tan(FOV * Math.PI / 360);
const HOT = new Set(['outrage', 'panic', 'surprise', 'anger', 'manic', 'menace', 'plead', 'fear']);

// One caller, nearly square on, as a caller faces their own camera.
export function feedSingle(a, kind = 'mcu', o = {}) {
  const { e, k, top } = headOf(a), big = a.def?.wide > 1.5;
  let [span, up] = SIZES[kind] || SIZES.mcu;
  span *= (o.size || 1) * (big ? 1.75 : k * (a.def?.wide > 1.2 ? 1.1 : 1));
  if (big) up = 0.3;
  const crown = (top || 0) + 0.08, over = (1 - up) * span / 2;
  if (top && over < crown) { span += crown - over; up = 1 - 2 * crown / span; }
  const yaw = (o.yaw ?? 0) + (o.angle || 0), d = span / (2 * T30), y = e.y - up * span / 2;
  // `x` slides the caller across the picture, -1..1
  const sh = -(o.x || 0) * span * 0.8, cx = e.x + Math.cos(yaw) * sh, cz = e.z - Math.sin(yaw) * sh;
  return { pos: [cx + Math.sin(yaw) * d, e.y - 0.03, cz + Math.cos(yaw) * d], at: [cx, y, cz], fov: FOV, on: a, eye: e };
}

// Everyone on the call.
export function feedGroup(list, o = {}) {
  const H = list.map(a => { const h = headOf(a); return a.def?.wide > 1.5 ? { ...h, k: h.k * 1.7, top: 0.5 } : h; }), n = H.length;
  const c = { x: H.reduce((s, h) => s + h.e.x, 0) / n, y: H.reduce((s, h) => s + h.e.y, 0) / n, z: H.reduce((s, h) => s + h.e.z, 0) / n };
  const opts = { side: 0.55, above: 0.34, below: 0.6, min: 1.1, spare: 0.3 }, asp = o.asp || 1.6;
  let d = 3, r;
  for (let i = 0; i < 5; i++) { r = fitHeads({ x: c.x, y: c.y, z: c.z + d }, H, asp, opts); d = clamp(d * r.t / T30, 1.2, 4.6); }
  const pos = { x: c.x, y: c.y, z: c.z + d }; r = fitHeads(pos, H, asp, opts);
  return { pos: [pos.x, pos.y, pos.z], at: [r.at.x, r.at.y, r.at.z], fov: clamp(2 * Math.atan(r.t) * 180 / Math.PI, 20, 60) };
}

// Choose the picture for a line spoken on the call.
export function feedCover(F, a, L, pre, dur) {
  if (!a.isActor) return;
  const n = F.n = (F.n || 0) + 1;
  if (F.held && F.held === a && !pre && F.t < 1.5) return;
  const all = Object.values(F.actors).filter(b => b.visible && !b.gone);
  const hot = L.k >= 3 || HOT.has(L.mood), beat = pre || L.beat;
  let cam;
  if (F.o.frame) cam = F.o.frame(a, L, n, beat);
  if (!cam) {
    if (all.length > 1) F.m = (F.m || 0) + 1;
    if (all.length > 1 && !beat && (F.m % 3 === 1 || (F.group && F.t < 1.5))) cam = { ...feedGroup(all), group: true };
    else cam = feedSingle(a, beat ? 'close' : n === 1 ? 'medium' : hot ? (n % 2 ? 'close' : 'mcu') : ['mcu', 'medium', 'mcu', 'close'][n % 4], { angle: n % 2 ? 0.06 : -0.06 });
  }
  F.cam = cam; F.held = a; F.group = !!cam.group; F.t = 0;
  F.push = { from: cam.pos.slice(), k: beat ? 0.1 : dur > 3 ? 0.07 : 0.03, dur: Math.max(3, dur) };
}

// Creep in while a line runs.
export function feedStep(F, dt) {
  F.t = (F.t || 0) + dt;
  const P = F.push; if (!P) return;
  const u = clamp(F.t / P.dur, 0, 1), k = P.k * (1 - (1 - u) * (1 - u)), c = F.cam;
  c.pos = [lerp(P.from[0], c.at[0], k), lerp(P.from[1], c.at[1], k), lerp(P.from[2], c.at[2], k)];
}
