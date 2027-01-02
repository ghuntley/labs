// Where tumbleweeds roll. They belong to the background: each crossing is laid out well beyond the
// camera and clear of everyone in the scene, and a weed steers round or gives way if someone comes near.
import { PT } from './tuning.js';

const WIND = [0.94, 0.33];

// People, creatures and vehicles a weed must keep away from, as [x, z, clearance].
export function crowd(g, out = []) {
  out.length = 0;
  if (!g) return out;
  for (const set of [g.actors, g.guests]) if (set) for (const a of set.values()) if (a.visible !== false && !a.gone && a.pos) out.push([a.pos[0], a.pos[2], PT.weedClearM]);
  if (g.things) for (const t of g.things.values()) if (t.vehicle && t.visible !== false && !t.gone && t.pos) out.push([t.pos[0], t.pos[2], PT.weedClearM + (t.size?.[2] || 4) / 2]);
  return out;
}

// Distance from a point to the stretch of a lane between s0 and s1.
function gap(w, x, z, s0, s1) {
  const px = x - w.cx, pz = z - w.cz, s = Math.max(s0, Math.min(s1, px * w.dx + pz * w.dz));
  return Math.hypot(px - w.dx * s, pz - w.dz * s);
}

// How far the nearest obstacle intrudes on a lane; <= 0 means clear.
export function intrusion(w, cam, people, s0 = -w.span / 2, s1 = w.span / 2) {
  const k = w.room ?? 1;
  let worst = PT.weedCamClearM * k - gap(w, cam[0], cam[2], s0, s1);
  for (const p of people) worst = Math.max(worst, p[2] * k - gap(w, p[0], p[1], s0, s1));
  return worst;
}

// Lays out a new crossing. cam = [x,y,z], fwd = [x,z] view direction, home = [x,z] for a placed emitter.
export function lane(w, cam, fwd, people, rnd, home = null) {
  let fx = fwd[0], fz = fwd[1]; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
  // downwind, but turned across the view so that it crosses the picture
  let dx = WIND[0], dz = WIND[1];
  if (!home) {
    const along = dx * fx + dz * fz, across = -dx * fz + dz * fx, a = Math.max(-0.25, Math.min(0.25, along + (rnd() - 0.5) * 0.2));
    const b = (across < 0 ? -1 : 1) * Math.sqrt(1 - a * a);
    dx = fx * a - fz * b; dz = fz * a + fx * b;
  }
  // start beyond whoever stands in front of the camera
  let from = PT.weedNearM;
  for (const p of people) {
    const px = p[0] - cam[0], pz = p[1] - cam[2], ahead = px * fx + pz * fz;
    if (ahead > 0 && ahead < PT.weedStageM && Math.abs(px * fz - pz * fx) < ahead + 8) from = Math.max(from, ahead + p[2] + 2);
  }
  let best = null, bs = Infinity;
  for (let i = 0; i < 14; i++) {
    let cx, cz;
    if (home) {
      const o = (rnd() * 2 - 1) * (10 + i * 3); cx = home[0] - dz * o; cz = home[1] + dx * o;
    } else {
      const d = from + rnd() * PT.weedSpreadM + Math.max(0, i - 4) * 5, side = (rnd() * 2 - 1) * 5;
      cx = cam[0] + fx * d - fz * side; cz = cam[2] + fz * d + fx * side;
    }
    const c = { cx, cz, dx, dz, span: w.span, room: home ? 0.5 : 1 }, s = intrusion(c, cam, people);
    if (s < bs) { bs = s; best = c; }
    if (s <= 0) break;
  }
  Object.assign(w, best, { off: 0, ok: bs <= 0 });
  return w;
}

export function spot(w, out = [0, 0]) {
  const s = (w.u - 0.5) * w.span;
  out[0] = w.cx + w.dx * s - w.dz * w.off; out[1] = w.cz + w.dz * s + w.dx * w.off;
  return out;
}

function start(w, cam, fwd, people, rnd, home) {
  lane(w, cam, fwd, people, rnd, home); w.away = 0; w.gone = !w.ok; w.k = w.ok ? 1 : 0; w.wait = 1;
}

// Advances one weed. Returns how visible it should be, 0..1.
export function roll(w, dt, cam, fwd, people, rnd, home = null) {
  const lc = w.lastCam, cut = !!lc && (w.cut || Math.hypot(cam[0] - lc[0], cam[2] - lc[1]) > 4);
  w.lastCam = lc || [0, 0]; w.lastCam[0] = cam[0]; w.lastCam[1] = cam[2]; w.cut = false;
  if (w.cx === undefined) start(w, cam, fwd, people, rnd, home);
  if (w.gone && w.k <= 0) { // nowhere clear to roll; look again shortly
    if ((w.wait -= dt) > 0) return 0;
    w.u = 0; start(w, cam, fwd, people, rnd, home);
    if (w.gone) return 0;
  }
  w.u += w.v * dt / w.span;
  if (w.u > 1) { w.u = 0; start(w, cam, fwd, people, rnd, home); if (w.gone) return 0; }
  const at = w.at ||= [0, 0];
  const near = () => {
    const [x, z] = spot(w, at); let m = Math.hypot(x - cam[0], z - cam[2]) / PT.weedCamClearM;
    for (const p of people) m = Math.min(m, Math.hypot(x - p[0], z - p[1]) / p[2]);
    return m / w.room;
  };
  let m = near();
  const lost = !home && Math.hypot(w.cx - cam[0], w.cz - cam[2]) > PT.weedNearM + PT.weedSpreadM + PT.weedStageM + 40;
  // a weed that has left the picture moves back into it: at once on a cut, otherwise after a while
  let behind = false;
  if (!home) {
    const ox = at[0] - cam[0], oz = at[1] - cam[2], cos = (ox * fwd[0] + oz * fwd[1]) / (Math.hypot(ox, oz) || 1);
    const leaving = (w.cx - cam[0]) * fwd[0] + (w.cz - cam[2]) * fwd[1] < PT.weedCamClearM * 0.7;
    w.away = cos < 0.6 && (leaving || w.u > 0.5) ? (w.away || 0) + dt : 0;
    behind = (cut && cos < 0.6) || w.away > 3;
  }
  if ((cut && (m < 1 || intrusion(w, cam, people, (w.u - 0.5) * w.span) > 0)) || behind || lost) {
    if (behind || lost) w.u = cut ? 0.25 + rnd() * 0.3 : 0;
    start(w, cam, fwd, people, rnd, home); if (w.gone) return 0; m = near();
  }
  // steer round anyone ahead
  const [x, z] = spot(w, at); let push = 0;
  const dodge = (px, pz, r) => {
    r = r * w.room + 2;
    const ox = px - x, oz = pz - z, ahead = ox * w.dx + oz * w.dz, side = -ox * w.dz + oz * w.dx;
    if (ahead < -1 || ahead > 14 || Math.abs(side) > r) return;
    push -= (side >= 0 ? 1 : -1) * (r - Math.abs(side));
  };
  for (const p of people) dodge(p[0], p[1], p[2]);
  dodge(cam[0], cam[2], PT.weedCamClearM);
  if (push) w.off += Math.max(-1, Math.min(1, push)) * w.v * 0.8 * dt;
  if (m < 0.7) w.gone = true;
  if (w.gone) w.k = Math.max(0, w.k - dt * 2.5);
  return Math.max(0, Math.min(1, w.k, w.u * 10, (1 - w.u) * 10));
}
