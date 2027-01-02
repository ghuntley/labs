// Cameras for a delivery. Positions are worked out in lane space.
import { LANE } from './lane.js';

const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, u) => a + (b - a) * u;
const sm = u => { u = cl(u, 0, 1); return u * u * (3 - 2 * u); };
const D = LANE.length;

// Vertical field of view that keeps `w` metres visible across at distance `d`.
export function fit(fov, aspect, w, d) {
  const need = 2 * Math.atan(w / 2 / d / aspect) * 180 / Math.PI;
  return cl(Math.max(fov, need), 10, 100);
}

// The side of a lane away from its ball return: returns sit between even and odd lanes.
export const openSide = run => (run.st.lane === null || run.st.lane === undefined ? 1 : Math.abs(run.st.lane) % 2 ? 1 : -1);

export function rig(run, g, o = {}) {
  const C = { shot: 'aim', t: 0, side: 1, n: 0, cur: null };
  const set = (shot, extra) => { if (C.shot !== shot || extra) { C.shot = shot; C.t = 0; C.cut = true; Object.assign(C, extra || {}); } };
  C.set = set;
  const cam = (dt, _g, stage) => {
    C.t += dt;
    const A = stage?.v?.cam?.aspect || g.aspect || 16 / 9, tall = A < 1, b = run.st.ball, k = run.k;
    const bx = run.relX ?? 0;
    let pos, at, fov = 50, dof = 0, sm8 = 0;
    // on a giant lane the bowler is tiny; frame the bowler in human units
    const H = k === 1 ? 1 : 1 / k;
    const body = (run.stanceD ?? -3.2);
    if (typeof C.shot === 'function') {
      // a scene's own angle: fn({ t, u, bx, body, ball, phase, A, tall, run }) -> { pos, at, fov, dof, k } in lane space [x, y, d]
      const r = C.shot({ t: C.t, u: run.t || 0, pt: run.pt || 0, hit: run.out ? run.out.hitT : -1, bx, body, ball: b, phase: run.st.phase, A, tall, run, fit: (f, w, d) => fit(f, A, w, d) });
      ({ pos, at } = r); fov = r.fov || 45; dof = r.dof || 0; sm8 = r.k || 0;
    } else switch (C.shot) {
      case 'aim': {
        const back = tall ? 3.4 : 2.5;
        pos = [bx * 0.6 + (tall ? 0.15 : 0.55) * H, (tall ? 2.5 : 1.95) * (k === 1 ? 1 : Math.max(H, 0.35)), body - back * H];
        at = [bx * 0.25, tall ? -0.6 : 0.1, tall ? 7 : 9];
        fov = fit(tall ? 60 : 46, A, 2.2, 9); sm8 = 10; break;
      }
      case 'watch': {
        pos = [bx + 1.0 * C.side, 1.5, body - 2.6]; at = [bx * 0.5, 0.7, 6]; fov = fit(48, A, 2.4, 6); sm8 = 6; break;
      }
      case 'side': { // high and wide, taking in the neighbouring lanes
        pos = [bx - 1.3, 2.5, -5.6]; at = [bx + 0.3, 0.4, 6]; fov = fit(50, A, 3.5, 8); sm8 = 4; break;
      }
      case 'approach': {
        const u = sm(run.t / 1.6);
        pos = [bx * 0.6 + (tall ? 0.15 : 0.6) * H, mix(tall ? 2.5 : 1.95, tall ? 1.9 : 1.35, u) * (k === 1 ? 1 : Math.max(H, 0.35)), body - (tall ? 3.4 : 2.5) * H + u * 1.6 * H];
        at = [bx * 0.25, 0.1, 9]; fov = fit(tall ? 60 : 46, A, 2.2, 9); sm8 = 8; break;
      }
      case 'follow': {
        const d = Math.max(b.d, 0), u = cl(d / D, 0, 1);
        const gap = mix(2.2, 3.4, u) * (tall ? 1.25 : 1);
        // never back into the bowler at the line
        pos = [b.x * 0.7 + 0.12, mix(0.6, 0.42, sm(u * 2)), Math.max(0.6, Math.min(d - gap, D - 4.2))];
        at = [b.x * 0.4, 0.12, Math.max(d + 5, 8)]; if (at[2] > D + 0.5) at[2] = D + 0.5;
        fov = fit(mix(50, 40, u), A, 1.5, Math.max(3, at[2] - pos[2])); sm8 = C.t < 0.05 ? 0 : 14; break;
      }
      case 'deck': {
        const u = sm(C.t / 3);
        pos = [0.18 * C.side, mix(0.62, 0.7, u), D - mix(3.3, 3.0, u) - (tall ? 0.8 : 0)];
        at = [0, 0.16, D + 0.45]; fov = fit(30, A, 1.75, D + 0.3 - pos[2]); dof = 0.25; break;
      }
      case 'replay': {
        const u = sm(C.t / 3.2), v = C.n % 3;
        if (v === 0) { pos = [mix(0.62, 0.5, u) * C.side, 0.16, D - 1.5]; at = [0, 0.2, D + 0.4]; fov = fit(42, A, 1.5, 1.9); }
        else if (v === 1) { pos = [-0.55 * C.side, mix(1.25, 1.05, u), D - 1.3]; at = [0, 0.1, D + 0.45]; fov = fit(44, A, 1.6, 2.0); }
        else { pos = [0.0, 0.3, D + 1.55]; at = [0, 0.2, D - 0.6]; fov = fit(58, A, 1.5, 1.6); }
        dof = 0.35; break;
      }
      // showcase angles
      case 'hero': { // low, in front of the bowler, looking back up the approach
        const u = sm(C.t / 4); pos = [bx + mix(0.9, 0.6, u), 0.55, mix(2.6, 2.0, u)]; at = [bx - 0.25, 1.05, mix(body, -0.6, sm((run.t || 0) / 1.6) * (run.st.phase === 'ready' ? 0 : 1))]; fov = fit(40, A, 1.8, 4); dof = 0.5; break;
      }
      case 'face': {
        const u = sm(C.t / 3); pos = [bx + mix(0.75, 0.55, u), 1.5, body + 1.25]; at = [bx - 0.28, 1.42, body + 0.1]; fov = fit(34, A, 0.9, 1.5); dof = 0.7; break;
      }
      case 'feet': {
        const d = mix(body, -0.6, cl((run.t || 0) / 1.5, 0, 1)), sd = openSide(run); pos = [bx - 0.28 + 0.95 * sd, 0.22, d + 0.9]; at = [bx - 0.25, 0.3, d]; fov = fit(46, A, 1.2, 1.3); dof = 0.4; sm8 = 8; break;
      }
      case 'foul': {
        // along the line from the side of the sliding foot, so the toe reads against it
        const u = sm(C.t / 2.5), fx = bx - 0.34;
        pos = [fx - mix(2.0, 1.8, u), 0.62, 0.35]; at = [fx, 0.22, -0.05]; fov = fit(36, A, 1.3, 1.9); dof = 0.4; break;
      }
      case 'low': { // ahead of the ball, looking back at it
        const d = Math.max(0, b.d); pos = [b.x * 0.8 - 0.25, 0.16, d + 1.5]; at = [b.x, 0.14, d]; fov = fit(40, A, 0.9, 1.5); dof = 0.5; break;
      }
      case 'behind': { // over the bowler's shoulder from the settee
        pos = [bx - 0.3, 1.75, body - 1.3]; at = [bx, 0.6, 12]; fov = fit(38, A, 1.6, 8); dof = 0.3; break;
      }
      case 'react': {
        pos = [bx + 0.5 * C.side, 1.35, 2.4]; at = [bx - 0.28, 1.25, -0.6]; fov = fit(40, A, 1.6, 3); dof = 0.5; break;
      }
      case 'pit': { // from behind the pins, looking back up the lane
        pos = [0.3 * C.side, 0.32, D + 1.5]; at = [0, 0.22, D - 1]; fov = fit(55, A, 1.5, 1.6); dof = 0.3; break;
      }
      case 'front': { // low on the lane, facing the bowler
        const d = mix(body, -0.6, cl((run.t || 0) / 1.5, 0, 1)); pos = [bx + 0.35 * C.side, 0.5, 3.2]; at = [bx - 0.28, 0.95, d]; fov = fit(42, A, 2.2, 3.2 - d); dof = 0.35; sm8 = 6; break;
      }
      case 'profile': { // alongside the approach
        const d = mix(body, -0.6, cl((run.t || 0) / 1.5, 0, 1)); pos = [bx + 3.2 * openSide(run) * C.side, 0.9, d + 0.6]; at = [bx - 0.28, 0.9, d + 0.3]; fov = fit(42, A, 2.4, 3.4); dof = 0.4; sm8 = 8; break;
      }
      case 'track': { // beside the ball, low over the next lane
        const d = Math.max(0, Math.min(b.d, D - 1)); pos = [b.x + 1.5 * C.side, 0.22, d + 0.5]; at = [b.x, 0.12, d + 0.3]; fov = fit(38, A, 1.2, 1.5); dof = 0.5; break;
      }
      case 'overhead': {
        const d = Math.max(0, Math.min(b.d, D - 2)); pos = [b.x * 0.5, 2.8, d - 1.2]; at = [b.x * 0.5, 0, d + 1.5]; fov = fit(50, A, 2.4, 3.5); break;
      }
      default: pos = [0, 2, -6]; at = [0, 0, 10];
    }
    if (o.adjust) ({ pos, at, fov } = o.adjust(C.shot, { pos, at, fov }, C) || { pos, at, fov });
    const out = { pos: run.P(pos[0], pos[2], pos[1]), at: run.P(at[0], at[2], at[1]), fov, dof, k: C.cut ? 0 : sm8 };
    if (C.cut && stage) stage.snap = true;
    C.cut = false;
    return out;
  };
  cam.keepFov = true; cam.rig = C;
  return cam;
}
