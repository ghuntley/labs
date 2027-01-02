// Keeps a one-on-one fight on open floor. Sustained pressure drives the pair into walls and posts,
// so blows bend toward open space, the pair turns and drifts back during exchanges, and a cornered
// opponent circles or vaults out. spec.ring: false | {at, r} | [x0, z0, x1, z1].
import { clamp, dist2, wrap, yawTo } from '../core/util.js';
import { TUNE } from './tuning.js';
import { live, dirTo, safeMove, safeGround } from './body.js';

const R = TUNE.ring;

// Distance from (x, z) to the nearest obstacle a standing body would meet.
export function clearance(g, x, y, z, max = R.probeM) {
  const w = g.world; let best = max;
  for (const c of w.near(x, z, max)) {
    if (!c.walk || c.type === 'ramp' || c.y1 <= y + TUNE.move.stepUpM || c.y0 >= y + 1.7) continue;
    let d;
    if (c.type === 'cyl') d = Math.hypot(x - c.x, z - c.z) - c.r;
    else { const lx = (x - c.x) * c.cos - (z - c.z) * c.sin, lz = (x - c.x) * c.sin + (z - c.z) * c.cos; d = Math.hypot(Math.max(0, Math.abs(lx) - c.hx), Math.max(0, Math.abs(lz) - c.hz)); }
    if (d < best) best = Math.max(0, d);
  }
  if (w.floor === null || w.floor < y - 0.5) {
    for (let s = 0.5; s < best; s += 0.5) for (let i = 0; i < 8; i++) {
      const an = i * Math.PI / 4, gr = w.ground(x + Math.sin(an) * s, y + 0.2, z + Math.cos(an) * s, 0.3);
      if (!gr || y - gr.y > 0.6) { best = Math.min(best, s - 0.25); break; }
    }
  }
  return best;
}

// A sampled map of open floor around the place the duel began.
function survey(g, at, o = {}) {
  const S = R.cellM, N = Math.ceil(R.surveyM / S), W = 2 * N + 1, y = at[1], box = o.box;
  const grid = new Float32Array(W * W).fill(-1), seen = new Uint8Array(W * W);
  const pos = (i, j) => [at[0] + (i - N) * S, y, at[2] + (j - N) * S];
  const measure = (x, z) => {
    let d = clearance(g, x, y, z);
    if (box) d = Math.max(0, Math.min(d, x - box[0], box[2] - x, z - box[1], box[3] - z));
    return d;
  };
  // flood outward so floor behind walls is ignored
  const q = [[N, N]]; seen[N * W + N] = 1; let tight = false;
  while (q.length) {
    const [i, j] = q.pop(), p = pos(i, j), d = measure(p[0], p[2]);
    grid[j * W + i] = d; if (d < R.probeM - 0.01) tight = true;
    if (d < 0.3 && !(i === N && j === N)) continue;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= W || v >= W || seen[v * W + u]) continue;
      seen[v * W + u] = 1; q.push([u, v]);
    }
  }
  const at_ = (x, z) => {
    const fi = (x - at[0]) / S + N, fj = (z - at[2]) / S + N, i = Math.floor(fi), j = Math.floor(fj);
    if (i < 0 || j < 0 || i >= W - 1 || j >= W - 1) return -1;
    const a = grid[j * W + i], b = grid[j * W + i + 1], c = grid[(j + 1) * W + i], d = grid[(j + 1) * W + i + 1];
    if (a < 0 || b < 0 || c < 0 || d < 0) return Math.max(a, b, c, d);
    const u = fi - i, v = fj - j; return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };
  // home: the roomiest reachable spot, preferring to stay where the duel was staged
  let home = [...at], room = Math.max(0, at_(at[0], at[2])), bs = Math.min(room, R.roomyM);
  if (!o.fixed) for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const d = grid[j * W + i]; if (d <= 0.3) continue;
    const p = pos(i, j), far = dist2(p, at); if (far > R.homeSearchM) continue;
    const s = Math.min(d, R.roomyM) - far * R.homeStayW;
    // stay in the same room: a corridor duel is not dragged through a doorway
    if (s > bs + 1e-3 && (far < 1 || g.world.clear([at[0], y + 1, at[2]], [p[0], y + 1, p[2]], 'walk'))) { bs = s; home = p; room = d; }
  }
  return { home, room, tight, at: at_, origin: [...at], box, r: o.r ?? clamp(room * R.radiusFrac, R.minRadiusM, R.maxRadiusM), want: Math.min(R.wantM, room * 0.8), fixed: !!o.fixed };
}

function parse(g, spec) {
  const s = spec.ring; if (!s || s === true) return {};
  if (Array.isArray(s) && s.length === 4) return { box: s, at: [(s[0] + s[2]) / 2, g.player.pos[1], (s[1] + s[3]) / 2] };
  if (Array.isArray(s) || typeof s === 'string') return { at: g.where(s).pos, fixed: true };
  return { at: s.at ? g.where(s.at).pos : null, r: s.r, box: s.box, fixed: !!s.at };
}

const eligible = e => live(e) && e.f && !e.f.puppet && !e.f.hero && !e.f.anchored && !e.f.passive && !e.f.def.hold && !e.f.def.turret && e.f.def.style !== 'gun' && e.mode === 'ground' && e.f.arch?.role !== 'chaser' && e.f.arch?.role !== 'gunner';

// The ring in force for this fight, or null.
export function ringOf(c) { const r = c.ring; return r && r.on && live(r.e) && live(r.h) ? r : null; }

export function updateRing(c, dt) {
  const g = c.g, enc = c.enc, h = g.player, spec = enc?.spec;
  if (!enc || !TUNE.on.ring || spec.ring === false || !live(h) || !h.f?.hero || g.cine || !g.free) { if (c.ring) c.ring.on = false; return; }
  let r = c.ring;
  if (!r || r.enc !== enc || (r.check -= dt) <= 0) {
    const foes = c.foes(h), e = foes.length === 1 && eligible(foes[0]) && c.isDuel(h) ? foes[0] : null;
    if (!e) { if (r) { r.on = false; r.check = 0.3; if (r.enc !== enc) c.ring = null; } return; }
    if (!r || r.enc !== enc || r.e !== e) {
      const o = parse(g, spec), mid = o.at || [(h.pos[0] + e.pos[0]) / 2, h.pos[1], (h.pos[2] + e.pos[2]) / 2];
      const gr = g.world.ground(mid[0], mid[1] + 0.5, mid[2], 0.6);
      const at = gr && !g.world.collide([mid[0], gr.y, mid[2]], 0.3) ? [mid[0], gr.y, mid[2]] : [...h.pos];
      r = c.ring = { ...survey(g, at, o), enc, e, h, o, turn: 0, turnT: 0, cornered: 0, escapeT: 0, slamT: 0, on: false, check: 0 };
      r.idle = !r.tight && !spec.ring;
    }
    r.check = 0.3; r.on = !r.idle && Math.abs(h.pos[1] - r.home[1]) < 1.5 && h.mode === 'ground' && !h.goal && !e.goal;
  }
  if (!r.on) return;
  const e = r.e, d = dist2(h.pos, e.pos);
  r.escapeT -= dt; r.slamT -= dt;
  if (d > R.engageM || d < 0.2) { r.cornered = 0; return; }
  const mid = [(h.pos[0] + e.pos[0]) / 2, r.home[1], (h.pos[2] + e.pos[2]) / 2];
  const far = dist2(mid, r.home);
  // a player who deliberately leaves the surveyed floor takes the fight with them
  if (!r.fixed && !r.box && (r.at(mid[0], mid[2]) < 0 || far > R.surveyM * 0.9) && h.grounded) { Object.assign(r, survey(g, [...h.pos], r.o)); r.idle = !r.tight; return; }

  const hs = h.f.state, es = e.f.state;
  const busy = hs === 'attack' || hs === 'hurt' || es === 'attack' || es === 'windup' || es === 'hurt' || es === 'broken' || es === 'held';
  const free = a => a.grounded && !a.f.mv?.o.path && !a.f.mv?.lifted && !a.f.mv?.pair && !['down', 'getup', 'air', 'grabbed', 'grabbing', 'leap', 'vault', 'absorb', 'matrix', 'cine', 'stopping', 'dive'].includes(a.f.state);
  const back = roomBehind(r, e, h), hback = roomBehind(r, h, e);
  r.cornered = back < R.cornerM ? r.cornered + dt : Math.max(0, r.cornered - dt * 2);
  if (!busy || !free(h) || !free(e)) return;
  if (h.f.stop > 0 || e.f.stop > 0) return;

  // turn the pair so that neither fighter has their back to an obstacle
  const axis = yawTo(h.pos, e.pos);
  if ((r.turnT -= dt) <= 0) {
    r.turnT = 0.25;
    const now = score(r, mid, axis, d);
    let best = axis, bs = now;
    for (let i = 1; i <= 8; i++) for (const s of [1, -1]) { const an = axis + s * i * 0.35, v = score(r, mid, an, d) - i * 0.04; if (v > bs) { bs = v; best = an; } }
    r.turn = bs - now > 0.25 ? wrap(best - axis) : 0;
  }
  let dx = 0, dz = 0;
  if (far > r.r) { const k = Math.min(R.driftMps, (far - r.r) * R.driftK) * dt / far; dx = (r.home[0] - mid[0]) * k; dz = (r.home[2] - mid[2]) * k; }
  else if (Math.min(back, hback) < r.want && far > 0.3) { const k = R.driftMps * 0.6 * dt / far; dx = (r.home[0] - mid[0]) * k; dz = (r.home[2] - mid[2]) * k; }
  const step = clamp(r.turn, -R.turnRadPerSec * dt, R.turnRadPerSec * dt); r.turn -= step;
  if (!step && !dx && !dz) return;
  const half = d / 2, an = axis + step, ux = Math.sin(an) * half, uz = Math.cos(an) * half;
  const hp = [mid[0] + dx - ux, h.pos[1], mid[2] + dz - uz], ep = [mid[0] + dx + ux, e.pos[1], mid[2] + dz + uz];
  if (r.at(hp[0], hp[2]) < 0.25 || r.at(ep[0], ep[2]) < 0.25) { r.turn = 0; return; }
  safeMove(g, h, hp[0] - h.pos[0], hp[2] - h.pos[2]); safeMove(g, e, ep[0] - e.pos[0], ep[2] - e.pos[2]);
}

const room = (r, x, z) => Math.max(0, r.at(x, z));
// Open floor behind fighter `a`, measured away from `b`.
function roomBehind(r, a, b) {
  const d = dirTo(b.pos, a.pos); let s = 0;
  for (let k = 0.5; k <= R.probeM; k += 0.5) { if (room(r, a.pos[0] + d[0] * k, a.pos[2] + d[2] * k) < 0.35) break; s = k; }
  return s;
}
// How good a placement is: open floor around and behind both fighters, near home.
function score(r, mid, an, d) {
  const ux = Math.sin(an), uz = Math.cos(an), half = d / 2;
  const side = s => { const x = mid[0] + ux * half * s, z = mid[2] + uz * half * s; return Math.min(r.want, room(r, x, z)) + Math.min(r.want, room(r, x + ux * 1.5 * s, z + uz * 1.5 * s)) * 0.7; };
  return Math.min(side(1), side(-1)) + (side(1) + side(-1)) * 0.25;
}
// Value of standing at p.
export function spotValue(r, p) { return Math.min(r.want * 1.3, room(r, p[0], p[2])) - Math.max(0, dist2(p, r.home) - r.r) * R.strayW; }

// Bend knockback on `a` away from obstacles and back toward open floor. Mutates a.f.kv.
export function shapeKnock(c, a, m = {}) {
  const r = ringOf(c); if (!r || (a !== r.e && a !== r.h)) return;
  const kv = a.f.kv, k = Math.hypot(kv[0], kv[2]); if (k < 0.05) return;
  // the occasional crushing blow may still put someone through a wall
  if (m.breaks && a === r.e && r.slamT <= 0 && k >= TUNE.melee.wallSlamMinMps && m.react !== 'heavy') {
    const hit = c.g.world.raycast([a.pos[0], a.pos[1] + 1, a.pos[2]], [kv[0] / k, 0, kv[2] / k], TUNE.melee.wallSlamM, 'walk');
    if (hit && hit.col && !hit.col.src?.clip) { r.slamT = R.slamGapSec; return; }
  }
  const travel = Math.max(0.8, k > TUNE.melee.knockFastMps ? (k - TUNE.melee.knockFastMps) / TUNE.melee.knockFastDecayK + 0.7 : k / TUNE.melee.knockDecayK);
  const y0 = Math.atan2(kv[0], kv[2]), val = an => spotValue(r, [a.pos[0] + Math.sin(an) * travel, 0, a.pos[2] + Math.cos(an) * travel]);
  const v0 = val(y0); let best = y0, bs = v0;
  for (const o of [0.5, -0.5, 1, -1, 1.5, -1.5]) { const v = val(y0 + o) - Math.abs(o) * 0.3; if (v > bs + 0.05) { bs = v; best = y0 + o; } }
  const here = spotValue(r, a.pos), loss = clamp((here - val(best)) / 1.5, 0, 1);
  const s = k * (1 - loss * (1 - R.knockMinMul));
  kv[0] = Math.sin(best) * s; kv[2] = Math.cos(best) * s;
}

// Share of an authored step back that keeps `a` on open floor.
export function rootScale(c, a, d, travel) {
  const r = ringOf(c); if (!r || (a !== r.e && a !== r.h) || travel <= 0) return 1;
  const there = spotValue(r, [a.pos[0] + d[0] * Math.max(0.8, travel), 0, a.pos[2] + d[2] * Math.max(0.8, travel)]);
  return 1 - clamp((spotValue(r, a.pos) - there) / 1.5, 0, 1) * (1 - R.knockMinMul);
}

// Of several ways to step aside, the one that ends on the best floor. `bias` favours the first.
export function bestWay(c, a, ways, dist = 1.8, bias = 0.4) {
  const r = ringOf(c); if (!r || (a !== r.e && a !== r.h)) return ways[0];
  let best = ways[0], bs = -Infinity;
  ways.forEach((d, i) => {
    const v = spotValue(r, [a.pos[0] + d[0] * dist, 0, a.pos[2] + d[2] * dist]) + Math.min(0.5, room(r, a.pos[0] + d[0] * dist * 0.5, a.pos[2] + d[2] * dist * 0.5)) + (i ? 0 : bias);
    if (v > bs) { bs = v; best = d; }
  });
  return best;
}

// Where a waiting duelist should stand around `t`.
export function ringSpotFor(c, a, t, rad, fallback) {
  const r = ringOf(c); if (!r || a !== r.e) return fallback;
  const cur = yawTo(t.pos, a.pos), at = an => [t.pos[0] + Math.sin(an) * rad, t.pos[1], t.pos[2] + Math.cos(an) * rad];
  const val = an => { const p = at(an), q = [t.pos[0] + Math.sin(an) * (rad + 1.5), 0, t.pos[2] + Math.cos(an) * (rad + 1.5)]; return spotValue(r, p) + Math.min(r.want, room(r, q[0], q[2])) * 0.6; };
  const f0 = yawTo(t.pos, fallback); let best = f0, bs = val(f0) + 0.5;
  for (let i = 1; i <= 6; i++) for (const s of [1, -1]) { const an = cur + s * i * 0.5, v = val(an) - i * 0.12; if (v > bs) { bs = v; best = an; } }
  if (best === f0) return fallback;
  // walk around the opponent rather than through them
  const p = at(cur + clamp(wrap(best - cur), -1.1, 1.1)), gr = safeGround(c.g, p[0], p[1], p[2]);
  return gr && room(r, p[0], p[2]) > 0.35 ? [p[0], gr.y, p[2]] : fallback;
}

// A landing spot past the opponent when `a` has been pinned too long.
export function escapeSpot(c, a, t) {
  const r = ringOf(c); if (!r || a !== r.e || r.cornered < R.escapeSec || r.escapeT > 0 || !a.grounded) return null;
  const g = c.g, y0 = yawTo(a.pos, t.pos); let best = null, bs = spotValue(r, a.pos) + 1;
  for (const o of [0, 0.6, -0.6, 1.2, -1.2]) for (const k of [2.2, 3.2]) {
    const p = [t.pos[0] + Math.sin(y0 + o) * k, t.pos[1], t.pos[2] + Math.cos(y0 + o) * k], v = spotValue(r, p) - Math.abs(o) * 0.2;
    if (v <= bs || room(r, p[0], p[2]) < 0.6) continue;
    const gr = safeGround(g, p[0], p[1], p[2]); if (!gr) continue; p[1] = gr.y;
    if (g.world.ceiling(p[0], p[1] + 0.5, p[2]) < p[1] + 3.2 || !g.world.clear([a.pos[0], a.pos[1] + 1.2, a.pos[2]], [p[0], p[1] + 1.2, p[2]], 'walk')) continue;
    bs = v; best = p;
  }
  r.escapeT = R.escapeGapSec; r.cornered = 0;
  return best;
}
