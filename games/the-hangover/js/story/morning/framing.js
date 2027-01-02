// Composes the gameplay camera each time control comes back to the player.
// A scene may set `cam: { dist, height, shoulder, fov, pitch, yaw, toward, off, keep, lock, hold, by }`:
//   lock    never swing away from that direction (corridors)
//   toward  a mark, id or point the view should face; `off` turns away from it so the subject sits off centre
//   keep    use that direction every time control returns, not only the first
//   hold    a fixed shot [from, look, fov] used while the player only has to press a button where they stand
//   by      { placeId: {...} } for scenes that visit more than one place
import { TUNE } from '../../core/tuning.js';
import { flat, headingTo, offset, along, clamp } from '../../core/math.js';
import { FEEL } from './tuning.js';

// Default framing by kind of place: lower and a little wider than the engine's, with the player off centre.
const OUT = { dist: 3.7, height: 1.5, shoulder: 0.6, fov: 52, pitch: -0.1 };
const IN = { dist: 3.0, height: 1.5, shoulder: 0.55, fov: 54, pitch: -0.12 };
const LENS = ['dist', 'height', 'shoulder', 'fov'];

const specFor = (g, spec) => { const s = spec || {}; const b = s.by?.[g.placeId]; return b ? { ...s, ...b } : s; };
const lensFor = (g, s) => ({ ...(g.placeDef?.indoor ? IN : OUT), ...s });

// Where the chase camera would sit for a given yaw, and how far back it gets.
export function chaseSpot(g, a, yaw, L) {
  const pitch = L.pitch ?? -0.16, cp = Math.cos(pitch), H = (L.height ?? TUNE.camHeightM) * clamp(a.height / 1.8, 0.7, 1.1);
  const f = [Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp], r = [-Math.cos(yaw), 0, Math.sin(yaw)];
  let piv = [a.pos[0], a.pos[1] + H, a.pos[2]];
  const sh = (L.shoulder ?? TUNE.camShoulderM) * ((g.aspect || 1.78) < 1 ? 0.3 : 1);
  if (sh) { const dir = sh > 0 ? r : r.map(v => -v), hit = g.world.ray(piv, dir, Math.abs(sh) + 0.2); piv = along(piv, dir, hit ? Math.max(0, hit.t - 0.2) : Math.abs(sh)); }
  const D = L.dist ?? TUNE.camDistM, back = f.map(v => -v), hit = g.world.ray(piv, back, D + 0.25), d = hit ? Math.max(0.35, hit.t - 0.25) : D;
  return { pos: along(piv, back, d), d, D };
}

// How poor a gameplay view is: squeezed by walls, or with someone between the lens and the player.
export function chaseCost(g, a, yaw, L, skip) {
  const { pos, d, D } = chaseSpot(g, a, yaw, L);
  const need = Math.min(D, FEEL.frameRoomM);
  let cost = (d < D - 0.01 ? 1.5 * (1 - d / D) : 0) + (d < need ? 6 * (1 - d / need) : 0);
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  // staring into a wall
  const ahead = g.world.ray([a.pos[0], a.pos[1] + 1.6, a.pos[2]], [fx, 0, fz], 3);
  if (ahead && ahead.t < 1.5) cost += (1.5 - ahead.t) * 0.8;
  const ex = a.pos[0] - pos[0], ez = a.pos[2] - pos[2], el = Math.hypot(ex, ez) || 1, ux = ex / el, uz = ez / el;
  for (const o of g.actors.values()) {
    if (o === a || o.gone || !o.visible || o.ride || o.creature || skip?.(o)) continue;
    if (o.eye[1] - o.pos[1] < 0.9) continue;
    const rx = o.pos[0] - pos[0], rz = o.pos[2] - pos[2], t = rx * ux + rz * uz, off = Math.abs(rx * uz - rz * ux);
    if (Math.hypot(rx, rz) < 1.0) cost += 4;
    else if (t > 0 && t < el + 0.2) { const w = 0.45 + 0.35 * t; if (off < 0.5) cost += 4; else if (off < w) cost += 2 * (1 - (off - 0.5) / (w - 0.5 + 1e-3)) + 0.5; }
  }
  return cost;
}

// The clearest direction near the one wanted.
export function chaseYaw(g, a, want, L, o = {}) {
  const first = chaseCost(g, a, want, L, o.skip);
  if (first < 0.6) return want;
  let best = want, low = first;
  for (const k of o.turns || [0.3, 0.6, 0.9, 1.3, 1.8, 2.4]) for (const s of [1, -1]) {
    const y = want + k * s, c = chaseCost(g, a, y, L, o.skip) + k * (o.stick ?? 0.9);
    if (c < low) { low = c; best = y; }
  }
  return best;
}

const goals = g => (g.ui.pins || []).filter(p => p.at != null && !p.photo && !p.found);
function goalYaw(g, a) {
  let best = null, bd = Infinity;
  for (const p of goals(g)) {
    if (p.extra) continue;
    const w = g.where(p.at); if (w.body === a) continue;
    const d = flat(a.pos, w.pos); if (d > 0.6 && d < bd) { bd = d; best = w.pos; }
  }
  return best && headingTo(a.pos, best);
}

// Does someone stand between this lens and the player?
function between(pos, a, o) {
  const ex = a.pos[0] - pos[0], ez = a.pos[2] - pos[2], el = Math.hypot(ex, ez) || 1, rx = o.pos[0] - pos[0], rz = o.pos[2] - pos[2];
  const t = (rx * ex + rz * ez) / el, off = Math.abs(rx * ez - rz * ex) / el;
  return Math.hypot(rx, rz) < 1.2 || (t > -0.3 && t < el + 0.3 && off < 0.6 + 0.4 * Math.max(0, t));
}
// Stand trailing friends beside the player, clear of the lens.
function flank(g, a, yaw, L, pals) {
  const { pos } = chaseSpot(g, a, yaw, L), taken = [];
  const fx = Math.sin(yaw), fz = Math.cos(yaw), half = Math.tan((L.fov ?? 52) * Math.PI / 360) * Math.max(0.8, g.aspect || 1.78);
  const inView = q => { const rx = q[0] - pos[0], rz = q[2] - pos[2]; return Math.abs(rx * fz - rz * fx) + 0.3 < (rx * fx + rz * fz) * half * FEEL.flankEdge; };
  pals.forEach((p, i) => {
    const side = (L.shoulder ?? 0.5) >= 0 ? (i % 2 ? 1 : -1) : (i % 2 ? -1 : 1);
    const tries = [[side * 1.3, 0.5], [-side * 1.5, 0.9], [side * 1.2, 1.6], [side * 2.0, 0.2], [-side * 1.2, 2.0], [side * 0.8, 2.6], [-side * 0.6, 3.2], [side * 0.5, 1.8]];
    // spots inside the frame first, so nobody is sliced by its edge
    for (const [x, z, strict] of [...tries.map(t => [...t, true]), ...tries]) {
      const q = offset(a.pos, yaw, x * (1 + (i >> 1) * 0.4), 0, z + (i >> 1) * 0.8);
      if (strict && !inView(q)) continue;
      if (g.world.blocked(q[0], q[1], q[2], 0.35) || !g.world.sees([a.pos[0], a.pos[1] + 1, a.pos[2]], [q[0], q[1] + 1, q[2]])) continue;
      if (flat(q, pos) < 2 || taken.some(t => flat(t, q) < 0.9) || [...g.actors.values()].some(o => o !== p && o !== a && o.visible && !o.ride && flat(o.pos, q) < 0.7)) continue;
      taken.push(q); p.place([...q, yaw]);
      if (p.leader) p.leader.wait = 1.5; // hold the spot for a moment before drifting back
      return;
    }
  });
}

export function framing(g, spec) {
  const cam = g.cam; if (!cam || !FEEL.on.framing) return;
  const chase = cam.chase0 ||= cam.chase.bind(cam), update = cam.update0 ||= cam.update.bind(cam);
  let pending = null, used = new Set(), held = null;
  const fresh = new Set(); // friends placed by K.crew without a mark of their own
  g.flank = list => { for (const p of list) fresh.add(p); };

  const resolve = () => {
    const P = pending; pending = null;
    const a = g.me; if (!P || cam.mode !== 'chase' || !a || cam.subject || a.ride) return;
    const s = specFor(g, spec), L = { ...lensFor(g, s), ...cam.opts, pitch: P.pitch ?? s.pitch ?? lensFor(g, s).pitch };
    const key = g.placeId, first = !used.has(key);
    if (g.cine) return;
    used.add(key);
    const still = !goals(g).length;
    if (s.hold && still && g.jobs.some(j => j.kind === 'use')) {
      const [from, look, fov] = s.hold;
      cam.shot({ from, at: look, fov: fov || 45, blur: 0.2 });
      held = { opts: { ...cam.opts }, shot: cam.shotNow, at: [...a.pos] };
      return;
    }
    let want = P.yaw, authored = P.yaw !== undefined;
    if (!authored && (first || s.keep) && (s.yaw !== undefined || s.toward !== undefined)) {
      want = s.yaw ?? headingTo(a.pos, g.where(s.toward).pos) + (s.off || 0); authored = true;
    }
    if (want === undefined) { const y = goalYaw(g, a); want = y === null ? a.heading : y + (s.off ?? FEEL.frameOffRad); }
    // On a cut, trailing friends step out of the foreground.
    const pals = g.party.filter(p => p !== a && p.leader?.a === a && !p.fixed && p.visible && !p.gone);
    const b = cam.blend;
    const yaw = authored && s.lock ? want : chaseYaw(g, a, want, L, { skip: o => pals.includes(o), ...(authored ? { turns: [0.25, 0.5, 0.8], stick: 2 } : {}) });
    const spot = chaseSpot(g, a, yaw, L).pos;
    const moving = pals.filter(p => fresh.has(p) || between(spot, a, p));
    const cut = !b || flat(b.from.pos, spot) >= FEEL.frameSweepM || moving.length > 0;
    if (moving.length) flank(g, a, yaw, L, moving);
    fresh.clear();
    cam.yaw = yaw; cam.pitch = L.pitch; cam.pivot = null; cam.cur = null;
    cam.blend = null; update(0);
    // a long sweep would drag the lens through the cast: cut instead
    if (!cut) { cam.blend = b; cam.pos = [...b.from.pos]; cam.look = [...b.from.look]; cam.fov = b.from.fov; }
    else if (b) cam.cuts++;
  };

  cam.chase = (o = {}) => {
    const a = g.me;
    if (o.target || !a || a.ride || o.fixedYaw !== undefined) { pending = null; return chase(o); }
    const s = specFor(g, spec), L = lensFor(g, s), opts = { ...o };
    for (const k of LENS) if (opts[k] === undefined) opts[k] = L[k];
    const placed = cam.mode !== 'chase' || !cam.pivot || o.snap || o.yaw !== undefined;
    held = null;
    const r = chase(opts);
    if (placed) pending = { yaw: o.yaw, pitch: o.pitch, blend: o.blend || 0 };
    return r;
  };
  cam.update = dt => {
    // wait a step so that the goal set after the cutscene is known
    if (pending && dt > 0) resolve();
    if (held && cam.shotNow !== held.shot) held = null;
    else if (held && !g.cine && g.me && (goals(g).length || flat(g.me.pos, held.at) > 0.8)) cam.chase({ ...held.opts, blend: FEEL.frameBlendSec });
    return update(dt);
  };

  // Followers who wander into the lens drop out of sight until they have passed.
  g.view(V => (dt, g) => {
    const c = g.cam, on = c.mode === 'chase' && !c.subject && g.me;
    for (const p of g.party) {
      if (p === g.me || !p.visible) continue;
      const f = V.figs.get(p); if (!f) continue;
      let hide = false;
      if (on) {
        const ex = g.me.pos[0] - c.pos[0], ez = g.me.pos[2] - c.pos[2], el = Math.hypot(ex, ez) || 1;
        const rx = p.pos[0] - c.pos[0], rz = p.pos[2] - c.pos[2], t = (rx * ex + rz * ez) / el, off = Math.abs(rx * ez - rz * ex) / el, m = f.tucked ? 0.25 : 0;
        hide = Math.hypot(rx, rz) < FEEL.tuckNearM + m || (t > 0 && t < el - 0.3 && off < FEEL.tuckWideM + m);
      }
      if (hide && (g.ui.pins || []).some(q => q.at === p || q.at === p.id)) hide = false;
      f.tucked = hide;
      if (hide) { f.fig.root.visible = false; for (const [o, q] of V.figs) if (o.ride?.host === p) q.fig.root.visible = false; }
    }
  });
}
