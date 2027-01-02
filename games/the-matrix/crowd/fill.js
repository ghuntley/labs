// Extra people beside the crowds that three sets make the first-release way. They follow those sets'
// lanes, clearings and alarms, take no part in play, and exist only while the set still uses that path.
import { rng, weighted } from './kinds.js';
import { inZone, outOfZone } from './sim.js';
import { ease } from './tuning.js';

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = a => a - Math.round(a / TAU) * TAU;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const tv = g => (g?.tv && g.tv.gen === g.gen ? g.tv.v : null);
const fin = g => (g?.fin && g.fin.gen === g.gen ? g.fin : null);
const _o = [0, 0], _p = [0, 0, 0];
// What an extra crowd takes over from the one it joins.
const inherit = h => Object.fromEntries(['shadow', 'coat', 'colors', 'idle', 'props', 'light', 'backlight', 'lens', 'gait'].filter(k => h.o[k] !== undefined).map(k => [k, h.o[k]]));

/** The line from a staged camera to what it looks at, or null. */
function sightOf(g, cam, w, reach = 10) {
  const c = g.cam; if (!c || c.mode === 'follow' || !c.look || !cam) return null;
  const d = Math.hypot(c.look[0] - cam.x, c.look[2] - cam.z);
  if (cam.y - (c.look[1] - 1.5) > 3.2 || d > reach || d < 0.2) return null;
  return [cam.x, cam.z, c.look[0], c.look[2], w];
}
const nearCam = (cam, x, y, z, r) => cam && cam.y - y < 2.6 && (x - cam.x) ** 2 + (z - cam.z) ** 2 < r * r;

// Neighbours on a coarse grid, so that extras keep out of each other and of the crowd they join.
class Near {
  constructor() { this.m = new Map(); this.pool = []; this.n = 0; this.out = []; }
  clear() { for (const l of this.m.values()) l.length = 0; this.n = 0; }
  put(x, z, vx, vz, who) {
    const e = this.pool[this.n] ||= {}; this.n++; e.x = x; e.z = z; e.vx = vx; e.vz = vz; e.who = who;
    const k = (Math.floor(x / 2) + 2048) * 4096 + Math.floor(z / 2) + 2048, l = this.m.get(k); if (l) l.push(e); else this.m.set(k, [e]);
  }
  hosts(list) {
    for (const C of list) for (const p of C.people) {
      if (!p.placed || !p.shown || p.y < -400) continue;
      const v = p.anim?.gait ? p.anim.speed * p.s : 0; this.put(p.x, p.z, Math.sin(p.yaw) * v, Math.cos(p.yaw) * v, p);
    }
  }
  at(x, z, r = 1.6) {
    const o = this.out; o.length = 0;
    for (let i = Math.floor((x - r) / 2); i <= Math.floor((x + r) / 2); i++) for (let j = Math.floor((z - r) / 2); j <= Math.floor((z + r) / 2); j++) {
      const l = this.m.get((i + 2048) * 4096 + j + 2048); if (l) for (let q = 0; q < l.length; q++) o.push(l[q]);
    }
    return o;
  }
}
const _j = { side: 0, pace: 1, push: 0 };
/** How a walker at (x, z) heading (fx, fz) should give way. side > 0 is toward (-fz, fx). */
function jostle(N, w, x, z, fx, fz, v, mate) {
  let side = 0, pace = 1, push = 0;
  const L = N.at(x + fx * 0.5, z + fz * 0.5);
  for (let i = 0; i < L.length; i++) {
    const e = L[i]; if (e.who === w || (mate && e.who === mate)) continue;
    const dx = e.x - x, dz = e.z - z, al = dx * fx + dz * fz; if (al < -0.5 || al > 2.2) continue;
    const sd = -dx * fz + dz * fx, as = Math.abs(sd); if (as > 0.75) continue;
    const ov = e.vx * fx + e.vz * fz, sg = as < 0.06 ? 1 : sd > 0 ? -1 : 1;
    if (Math.abs(al) < 0.5 && as < 0.5) { const d = Math.hypot(al, sd) || 0.01; if (d < 0.5) push += sg * (0.5 - d); }
    if (al < 0) continue;
    const closing = v - ov; if (closing < 0.08 && al > 0.7) continue;
    const k = (1 - al / 2.2) * (1 - as / 0.75);
    side += sg * k;
    if (as < 0.45 && al < 1.1) pace = Math.min(pace, clamp(ov > 0.2 ? ov / Math.max(v, 0.1) * (al < 0.7 ? 0.8 : 1) : 0.45 + al * 0.4, 0.35, 1));
  }
  _j.side = side; _j.pace = pace; _j.push = push; return _j;
}

// ------------------------------------------------------------------ training street
// The pavement runs along Z between x = -8 and 8; most people walk toward -Z. A colonnade stands
// beyond x = 8 and the fountain wall beyond x = -8, with a gap at z = -20 and 20.
const BENCH = [-70, -45, -5, 45, 70];
const onPave = (x, z) => {
  if (x < -7.6 || x > 7.6 || z < -110 || z > 82) return false;
  if (Math.abs(x + 6.5) < 0.6 && Math.abs(Math.abs(z) - 20) < 0.6) return false;
  if (x > 6.2) for (const b of BENCH) if (z > b - 1.5 && z < b + 2.4) return false;
  return true;
};
// Ground a backing walker may stand on: the pavement, the colonnade bays and the gaps in the wall.
const onGround = (x, z) => {
  if (onPave(x, z)) return true;
  if (z < -110 || z > 82) return false;
  if (x > 7.6 && x < 10.4) { const m = (((z + 120) % 40) + 40) % 40 - 2, q = ((m % 6) + 6) % 6; return (x > 9.6 && x < 10.4 ? Math.abs(q - 3) < 1.6 : Math.abs(q - 3) < 1.9); }
  if (x < -7.6 && x > -10.6) return Math.abs(Math.abs(z) - 20) < 3.4;
  return false;
};

function street(ctx, host, make, k, hosts = [host]) {
  const N = new Near();
  const r = rng(311), nb = Math.round(300 * k), nr = Math.round(110 * k), n = nb + nr, SPAN = 26, L = SPAN * 2, EDGE = 7.3;
  const C = make(n, { ...inherit(host), kind: 'business', seed: 311, anim: 'walk', density: 1, lens: 0.9 });
  const W = [];
  // Streams of walkers, each with its own pace, so neighbours keep their spacing.
  const cols = 16, rows = Math.ceil(nb / cols), streams = Array.from({ length: cols }, (_, i) => ({ x: -7.1 + i * 14.2 / (cols - 1), v: r.range(1.25, 1.7), dir: [3, 8, 12].includes(i) ? 1 : -1, ph: r() * TAU }));
  for (let i = 0; i < n; i++) {
    const s = streams[i % cols], prev = W[i - cols], res = i >= nb;
    let u = (Math.floor(i / cols) + r()) / rows; u += Math.sin(u * TAU * 2 + s.ph) * 0.012;
    const pair = !res && prev && !prev.pair && r() < 0.12;
    const w = { home: pair ? clamp(prev.home + (prev.home > 0 ? -0.65 : 0.65), -EDGE, EDGE) : clamp(s.x + r.range(-0.45, 0.45), -EDGE, EDGE), z: pair ? prev.z + r.range(-0.25, 0.25) : res ? r() * L : (u % 1) * L - SPAN,
      v: pair ? prev.v : s.v * r.range(0.98, 1.02), dir: s.dir, k: r(), side: 0, x: 0, yaw: 0, pair, off: false, sway: r.range(0, 0.15), sw: r.range(0.3, 0.7), res, back: false, jump: false };
    if (pair) { w.mate = prev; prev.mate = w; }
    w.dodge = 0; w.pace = 1;
    if (res) w.home = r.range(-EDGE, EDGE);
    w.x = w.home; w.dir0 = w.dir; w.z0 = w.z; w.home0 = w.home; w.v0 = w.v; W.push(w);
  }
  W.forEach((w, i) => { w.p = C.people[i]; });
  for (const w of W) if (w.pair && w.p && w.mate.p) { w.p.mate = w.mate.p; w.mate.p.mate = w.p; w.p.talks = w.k < 0.5; w.mate.p.talks = !w.p.talks; }
  let of = null, t = 0, cuts = -1, lastX = 0, lastZ = 0, lastA = 0, staged = null;
  const avoid = [];
  const clampX = x => clamp(x, -7.6, 7.6);

  const grid = () => {
    const taken = new Map(), key = (x, z) => Math.floor(x) * 4096 + Math.floor(z);
    return {
      put(x, z) { const kk = key(x, z); (taken.get(kk) || taken.set(kk, []).get(kk)).push(x, z); },
      busy(x, z, a = 0.6, b = 0.7) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = taken.get(key(x + i, z + j)); if (l) for (let m = 0; m < l.length; m += 2) if (Math.abs(l[m] - x) < a && Math.abs(l[m + 1] - z) < b) return true; } return false; },
    };
  };

  function pack(c) {
    const M = c.crowd, mid = (M.z0 + M.z1) / 2, half = (M.z1 - M.z0) / 2 + 16, q = rng(77), G = grid();
    for (const p of M.list || []) G.put(p.x, p.z);
    for (const w of W) {
      w.off = true; w.back = false;
      for (let i = 0; i < 16; i++) {
        const x = q.range(-7.5, 7.5), u = q.range(-1, 1), z = mid + Math.sign(u) * Math.abs(u) ** 1.3 * half;
        if (!onPave(x, z) || c.open.some(o => inZone(o, x, z, 0.1 + q() * 0.4)) || G.busy(x, z)) continue;
        w.x = x; w.z = z; w.dir = q() < 0.8 ? -1 : 1; w.yaw = q.range(-0.3, 0.3); w.off = false; G.put(x, z); break;
      }
    }
  }

  // What a staged camera frames: where it stands, which way it looks and how far off its subject is.
  function view(g, cam, camera) {
    const c = g.cam; if (!c || c.mode === 'follow' || !c.look || !cam || cam.y > 3.4) return null;
    let fx = c.look[0] - cam.x, fz = c.look[2] - cam.z; const d = Math.hypot(fx, fz); if (d < 0.3 || d > 24) return null;
    fx /= d; fz /= d;
    const fov = (camera?.fov || c.fov || 40) * PI / 360, half = Math.tan(fov) * Math.max(1, camera?.aspect || 1.78);
    return { x: cam.x, z: cam.z, fx, fz, d, half, lx: c.look[0], lz: c.look[2] };
  }
  // The corridor kept open for a shot, cut short behind its subject so the crowd closes in there.
  function corridor(c, V, g) {
    const Z = c.clear;
    if (!V) return Z || null;
    if (!Z) return V.d < 10 ? [V.x, V.z, V.lx, V.lz, 0.6] : null;
    let [x0, z0, x1, z1, w] = Z;
    if ((x1 - V.x) * V.fx + (z1 - V.z) * V.fz < (x0 - V.x) * V.fx + (z0 - V.z) * V.fz) [x0, z0, x1, z1] = [x1, z1, x0, z0];
    const a0 = (x0 - V.x) * V.fx + (z0 - V.z) * V.fz, a1 = (x1 - V.x) * V.fx + (z1 - V.z) * V.fz;
    let end = V.d + 0.3;
    for (const a of g.actors.values()) if (a.visible && a.pos && !a.data?.extra && inZone(Z, a.pos[0], a.pos[2], 0.3)) end = Math.max(end, (a.pos[0] - V.x) * V.fx + (a.pos[2] - V.z) * V.fz + 0.3);
    if (a1 > end && a1 - a0 > 0.5) { const f = clamp((end - a0) / (a1 - a0), 0.05, 1); x1 = x0 + (x1 - x0) * f; z1 = z0 + (z1 - z0) * f; }
    return [x0, z0, x1, z1, Math.min(w, V.d > 8 ? w : 0.75)];
  }

  // Like extras on a film set, a reserve gathers behind the subject of each staged shot.
  function stage(V, g, c, M) {
    const q = rng(Math.floor(V.x * 7.3 + V.z * 13.1 + V.fx * 100) + 5000), G = grid();
    const Z = corridor(c, V, g);
    const cast = [...g.actors.values()].filter(a => a.visible && a.pos);
    for (const p of M.list || []) G.put(p.x, p.z);
    for (let i = 0; i < nb; i++) G.put(W[i].x, W[i].z);
    // keep the ground between the cast free
    const near = V.d > 8 ? Math.max(4, V.d - 9) : V.d + 0.9;
    const deep = V.d > 8 ? 26 : 15, toward = V.fz > 0 ? -1 : 1, along = Math.abs(V.fz);
    const keep = cast.filter(a => !a.data?.extra).map(a => [a.pos[0], a.pos[2], 0.95]);
    for (const a of cast) if (!a.data?.extra && Math.hypot(a.pos[0] - V.x, a.pos[2] - V.z) < V.d + 5) keep.push([V.x, V.z, a.pos[0], a.pos[2], 0.55]);
    // the nearest places go to different people, so twins rarely stand side by side
    const seen = new Map(), order = [];
    for (let i = nb; i < n; i++) { const id = C.people[i].head || C.people[i].id, c2 = seen.get(id) || 0; seen.set(id, c2 + 1); order.push([c2 + q() * 0.9, i]); }
    order.sort((a, b) => a[0] - b[0]);
    for (let s = 0; s < nr; s++) {
      const w = W[order[s][1]]; w.off = true; w.back = true; w.jump = true; w.side = 0; w.yaw = 0;
      for (let j = 0; j < 14; j++) {
        const u = (s + q()) / nr, dist = near + deep * u ** 1.5;
        // a little wider than the frame, for cameras that swing
        const lat = q.range(-1, 1) * (dist * V.half * 1.25 + 0.8);
        const x = V.x + V.fx * dist - V.fz * lat, z = V.z + V.fz * dist + V.fx * lat;
        if (!onGround(x, z) || (Z && inZone(Z, x, z, 0.1 + q() * 0.3)) || keep.some(o => inZone(o, x, z, q() * 0.3)) || G.busy(x, z, 0.55, 0.6)) continue;
        if (cast.some(a => Math.abs(a.pos[0] - x) < 0.6 && Math.abs(a.pos[2] - z) < 0.6)) continue;
        w.x = w.home = x; w.z = z; w.off = false; G.put(x, z);
        // most walk with the current; in close shots looking across it, both ways
        w.dir = V.d > 8 ? (q() < 0.9 ? -1 : 1) : along > 0.6 && toward < 0 ? (q() < 0.85 ? -1 : 1) : (q() < 0.6 ? -1 : 1);
        w.v = q.range(1.15, 1.5); w.still = Math.abs(x) > 7.6;
        break;
      }
    }
  }
  function unstage(cz) {
    for (let i = nb; i < n; i++) { const w = W[i]; w.back = false; w.still = false; w.off = false; w.home = w.x = w.home0; w.dir = w.dir0; w.v = w.v0; w.z = cz + 4 + w.z0 * 0.75; w.side = 0; w.jump = true; }
  }

  function flow(dt, cz, snap, play) {
    const e = snap ? 1 : ease(4, dt);
    const busy = dt > 0 && !snap;
    if (busy) { N.clear(); N.hosts(hosts); for (const w of W) if (!w.off) N.put(w.x, w.z, 0, w.still ? 0 : w.dir * w.v * w.pace, w); }
    for (const w of W) {
      if (w.back && w.off) continue;
      let fresh = snap || w.jump;
      if (fresh) { w.dodge = 0; w.pace = 1; }
      else if (busy && !w.still && !w.off) {
        const J = jostle(N, w, w.x, w.z, 0, w.dir, w.v, w.mate), sx = -w.dir; // side axis in x
        const lim = w.back ? 0.5 : 0.7;
        w.dodge = clamp(w.dodge + (J.side * 1.6 + J.push * 6) * sx * dt, -lim, lim) * (1 - ease(0.35, dt));
        w.pace += (J.pace - w.pace) * ease(J.pace < w.pace ? 6 : 2, dt);
        if (w.mate && w.pair) { w.pace = w.mate.pace; w.dodge += (w.mate.dodge - w.dodge) * ease(3, dt); }
      }
      if (!w.still) w.z += w.dir * w.v * w.pace * dt;
      if (!w.back && (w.z < cz - SPAN || w.z > cz + SPAN + (w.res ? 20 : 0))) { w.z = cz - SPAN + ((((w.z - cz + SPAN) % L) + L) % L); fresh = true; }
      let want = w.home + Math.sin(t * w.sw + w.k * 40) * w.sway, near = false;
      if (w.dodge) want = w.back ? want + w.dodge : clamp(want + w.dodge, -EDGE - 0.1, EDGE + 0.1);
      for (const a of avoid) {
        const dz = (w.z - a[1]) * -w.dir, g = a[2]; // dz > 0: the actor is ahead
        const lead = g + (play ? 2.6 : 1.4), tail = g * 0.6 + (play ? 1.2 : 0.6), reach = dz > 0 ? lead : tail, ad = Math.abs(dz);
        if (ad > reach) continue;
        const dx = want - a[0]; if (Math.abs(dx) >= g) continue;
        near = true; if (!w.side || fresh) w.side = Math.abs(a[0]) > 5 ? -Math.sign(a[0]) : dx >= 0 ? 1 : -1;
        const hold = g * 0.6, s = ad < hold ? 1 : 1 - smooth((ad - hold) / Math.max(0.1, reach - hold));
        want += (a[0] + w.side * (g + w.k * 0.4) - want) * s;
      }
      if (!near) w.side = 0;
      if (want > 6.2) for (const b of BENCH) { const dz = Math.max(b - 1.4 - w.z, w.z - b - 2.3, 0); if (dz < 2) want = Math.min(want, 6.2 + dz); }
      const x0 = w.x; w.x = w.x + (want - w.x) * (fresh ? 1 : e); if (!w.still) w.x = clampX(w.x);
      if (fresh) w.yaw = 0; else if (dt > 0) w.yaw += (clamp((w.x - x0) / dt * 0.3 * w.dir, -0.4, 0.4) - w.yaw) * ease(6, dt);
    }
  }

  return {
    C,
    update(dt, g, cam, rdt, camera) {
      const c = tv(g), M = c?.crowd;
      C.object.visible = !!M; if (!M || !C.bound) return;
      const frozen = !!M.frozen, cz = g.player ? g.player.pos[2] : cam ? cam.z : 0;
      const snap = of !== M, tableau = frozen && !!c.open;
      if (snap) { of = M; t = 0; staged = null; for (const w of W) { w.off = false; w.back = w.still = false; w.dir = w.dir0; w.v = w.v0; w.side = 0; w.home = w.x = w.home0; w.z = cz + w.z0; } if (tableau) pack(c); else unstage(cz); }
      avoid.length = 0;
      const play = !g.cine && g.cam?.mode === 'follow';
      for (const a of g.actors.values()) {
        if (!a.visible || !a.pos) continue;
        // In play the walkers that count are the set's own; these keep clear of the player.
        avoid.push([a.pos[0], a.pos[2], a === g.player ? (play ? 1.7 : 0.85) : a.data?.extra ? 0.55 : play ? 1.0 : 0.8]);
      }
      if (play && g.player) {
        // leave the way to the guide readable
        for (const a of g.actors.values()) if (a !== g.player && a.visible && !a.data?.extra && Math.abs(a.pos[2] - g.player.pos[2]) < 12) {
          for (let i = 1; i < 4; i++) avoid.push([g.player.pos[0] + (a.pos[0] - g.player.pos[0]) * i / 4, g.player.pos[2] + (a.pos[2] - g.player.pos[2]) * i / 4, 0.8]);
        }
      }
      const V = view(g, cam, camera), ang = V ? Math.atan2(V.fx, V.fz) : 0;
      let cut = g.cam?.cuts !== cuts || snap; cuts = g.cam?.cuts;
      if (cam) { if (Math.hypot(cam.x - lastX, cam.z - lastZ) > 2.5 || (V && staged && Math.abs(wrap(ang - lastA)) > 1.2)) cut = true; lastX = cam.x; lastZ = cam.z; lastA = ang; }
      if (!frozen || (snap && !c.open)) { t += frozen ? 0 : dt; flow(frozen ? 0 : dt, cz, snap, play); }
      if (!tableau && !frozen && (cut || (!!V !== !!staged && g.cam?.mode === 'follow'))) {
        if (V) { stage(V, g, c, M); flow(0, cz, false, play); staged = V; }
        else if (staged) { unstage(cz); flow(0, cz, false, play); staged = null; }
      }
      const Z = corridor(c, V, g);
      C.hold = false;
      for (let i = 0; i < n; i++) {
        const w = W[i], p = C.people[i];
        let x = w.x, z = w.z, on = !w.off;
        if (on && Z && outOfZone(Z, x, z, 0.1 + w.k * 0.45, _o, w.k < 0.5 ? 1 : -1)) { x = clamp(_o[0], -7.7, 7.7); z = _o[1]; }
        if (on && nearCam(cam, x, 0, z, play ? 1.2 : 0.95)) on = false;
        if (on !== p.shown) C.show(i, on);
        if (!on) { w.jump = false; continue; }
        _p[0] = x; _p[1] = 0; _p[2] = z;
        if (snap || w.jump || (cut && Math.abs(x - p.x) > 0.4)) p.jump = true;
        w.jump = false;
        const clip = w.still ? 'idle' : 'walk';
        if (p.clip !== clip) C.anim(i, clip, { vary: true });
        C.set(i, _p, (w.dir < 0 ? PI : 0) + w.yaw + (w.still ? w.k * 6 : 0));
        if (p.anim && p.jump) { p.anim.moving = !w.still; p.anim.speed = p.anim.hint = w.still ? 0 : w.v / p.s; }
      }
      // a frozen tableau is posed once, mid-stride
      if (frozen && snap) { C.step(0); }
      C.hold = frozen;
    },
  };
}

// ------------------------------------------------------------------ market and avenue
/** Walkable floor of a hall, read from the set's colliders. */
function floorMap(def, x0, z0, x1, z1, cell = 0.25) {
  const nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell), D = new Float32Array(nx * nz).fill(9);
  const boxes = [];
  for (const c of def?.colliders || []) {
    let b;
    if (c.box) { const [x, y, z, sx, sy, sz] = c.box, q = Math.abs(Math.sin(c.yaw || 0)) > 0.7, hx = (q ? sz : sx) / 2, hz = (q ? sx : sz) / 2; if (y + sy / 2 < 0.4 || y - sy / 2 > 1.6) continue; b = [x - hx, z - hz, x + hx, z + hz]; }
    else if (c.min && c.max) { if (c.max[1] < 0.4 || c.min[1] > 1.6) continue; b = [c.min[0], c.min[2], c.max[0], c.max[2]]; }
    else continue;
    if (b[2] > x0 - 2 && b[0] < x1 + 2 && b[3] > z0 - 2 && b[1] < z1 + 2) boxes.push(b);
  }
  for (const p of Object.values(def?.props || {})) if (p.pos && p.size) boxes.push([p.pos[0] - p.size[0] / 2, p.pos[2] - p.size[0] / 2, p.pos[0] + p.size[0] / 2, p.pos[2] + p.size[0] / 2]);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell; let d = Math.min(x - x0, x1 - x, z - z0, z1 - z, 9);
    for (const b of boxes) { const dx = Math.max(b[0] - x, 0, x - b[2]), dz = Math.max(b[1] - z, 0, z - b[3]); if (dx < d && dz < d) d = Math.min(d, Math.hypot(dx, dz)); }
    D[j * nx + i] = d;
  }
  const at = (x, z) => { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : D[j * nx + i]; };
  return {
    at, free: (x, z, pad = 0.3) => at(x, z) >= pad,
    line(ax, az, bx, bz, pad = 0.3) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4); for (let i = 1; i <= n; i++) if (at(ax + (bx - ax) * i / n, az + (bz - az) * i / n) < pad) return false; return true; },
    /** Move w by (dx, dz), sliding along whatever is in the way. */
    move(w, dx, dz, pad = 0.25) {
      const here = at(w.x, w.z), ok = (x, z) => { const d = at(x, z); return d >= pad || d > here; };
      if (ok(w.x + dx, w.z + dz)) { w.x += dx; w.z += dz; return true; }
      if (dx && ok(w.x + dx, w.z)) { w.x += dx; return false; }
      if (dz && ok(w.x, w.z + dz)) { w.z += dz; return false; }
      return false;
    },
  };
}

/** A flow of walkers along straight lanes, roamers crossing open floor, and people standing at fixed spots. */
function flowFill(C, lanes, spots, o) {
  const r = rng(o.seed || 5), W = [], F0 = o.floor;
  for (const s of spots) W.push({ x: s.x, y: s.y, z: s.z, hx: s.x, hz: s.z, yaw: s.yaw, yaw0: s.yaw, clip: s.clip, k: r(), still: true, lim: s.lim });
  for (const L of lanes) {
    const dx = L.b[0] - L.a[0], dz = L.b[2] - L.a[2], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    for (let i = 0; i < L.n; i++) {
      const dir = r() < (L.dir ?? 0.5) ? 1 : -1;
      // keep to one side by direction, loosely
      const lat = clamp((dir * 0.35 + r.range(-0.8, 0.8)) * L.w / 2, -L.w / 2, L.w / 2);
      const w = { L, len, ux, uz, s: (i + r() * 0.8) / L.n * len, lat, home: lat, dir, v: r.range(0.95, 1.45) * (L.pace || 1), k: r(), y: L.a[1], x: 0, z: 0, yaw: Math.atan2(ux * dir, uz * dir), side: 0, dodge: 0, pace: 1 };
      const m = W[W.length - 1];
      if (L.pairs && m?.L === L && !m.mate && r() < L.pairs) {
        Object.assign(w, { dir: m.dir, v: m.v, s: clamp(m.s - 0.1 * m.dir, 0, len), yaw: m.yaw, mate: m, follows: true });
        w.lat = w.home = m.home + (m.home > 0 ? -0.62 : 0.62); m.mate = w;
      }
      W.push(w);
    }
  }
  const spot = (A, pad = 0.45) => { for (let i = 0; i < 30; i++) { const x = r.range(A.box[0], A.box[2]), z = r.range(A.box[1], A.box[3]); if (F0.free(x, z, pad)) return [x, z]; } return [(A.box[0] + A.box[2]) / 2, (A.box[1] + A.box[3]) / 2]; };
  const goal = w => {
    for (let i = 0; i < 12; i++) { const [x, z] = spot(w.A); if (Math.hypot(x - w.x, z - w.z) > 3.5 && F0.line(w.x, w.z, x, z, 0.3)) { w.gx = x; w.gz = z; return; } }
    [w.gx, w.gz] = spot(w.A);
  };
  for (const A of o.areas || []) for (let i = 0; i < A.n; i++) {
    let [x, z] = spot(A); for (let j = 0; j < 6 && W.some(q => Math.abs(q.x - x) < 0.7 && Math.abs(q.z - z) < 0.7); j++) [x, z] = spot(A);
    const w = { A, x, z, y: A.y, v: r.range(0.9, 1.4), k: r(), vx: 0, vz: 0, wait: 0, yaw: 0, stuck: 0 };
    goal(w); w.yaw = Math.atan2(w.gx - x, w.gz - z); w.vx = Math.sin(w.yaw) * w.v; w.vz = Math.cos(w.yaw) * w.v; W.push(w);
  }
  W.forEach((w, i) => { if (w.follows) { const a = C.people[i], b = C.people[i - 1]; a.mate = b; b.mate = a; a.talks = w.k < 0.5; b.talks = !a.talks; } });
  const at = w => { w.x = w.L.a[0] + w.ux * w.s - w.uz * w.lat; w.z = w.L.a[2] + w.uz * w.s + w.ux * w.lat; };
  for (const w of W) if (w.L) at(w);
  let of = null, lastClear = null, cuts = -1, alarm = 0;
  const avoid = [];
  const setClip = (i, w, clip) => { if (w.now !== clip) { w.now = clip; C.anim(i, clip, { vary: clip === 'idle' }); } };
  const N = new Near();

  function roam(i, w, dt, snap, clear) {
    const sp = w.v * (1 + alarm * 1.9);
    let dx = w.gx - w.x, dz = w.gz - w.z; const d = Math.hypot(dx, dz) || 1e-3; dx /= d; dz /= d;
    if (d < 0.5 || w.stuck > 1.5) { w.stuck = 0; goal(w); if (!alarm && r() < 0.18) w.wait = r.range(2, 6); }
    if (alarm > 0.2) w.wait = 0;
    let want = w.wait > 0 ? 0 : sp; if (w.wait > 0) w.wait -= dt;
    let sx = dx * want, sz = dz * want;
    const nb = N.at(w.x, w.z, 1.5);
    for (let j = 0; j < nb.length; j++) {
      const q = nb[j]; if (q.who === w) continue;
      const ox = w.x - q.x, oz = w.z - q.z, m = Math.hypot(ox, oz) || 0.01; if (m > 1.5) continue;
      if (m < 1.0) { const f = (1 - m) * 2.6; sx += ox / m * f; sz += oz / m * f; }
      // step around whoever is ahead
      const ahead = -(ox * dx + oz * dz);
      if (ahead > 0 && want > 0) { const sd = -ox * dz + oz * dx; if (Math.abs(sd) < 0.6) { const f = (1 - ahead / 1.5) * 1.6 * (sd >= 0 ? 1 : -1); sx += dz * f; sz -= dx * f; } }
    }
    for (const a of avoid) {
      const ox = w.x - a[0], oz = w.z - a[1]; if (Math.abs(ox) > 4 || Math.abs(oz) > 4) continue;
      const m = Math.hypot(ox, oz) || 0.01, R = a[2] + 1.0; if (m > R) continue;
      const f = (1 - m / R) * 5, s = (ox * dz - oz * dx) >= 0 ? 1 : -1;
      sx += ox / m * f + dz * s * f * 0.5; sz += oz / m * f - dx * s * f * 0.5;
      if (snap && m < a[2]) F0.move(w, ox / m * (a[2] - m), oz / m * (a[2] - m));
      if (w.wait > 0 && m < a[2] + 0.3) w.wait = 0;
    }
    if (clear && clear.length < 5) { const ox = w.x - clear[0], oz = w.z - clear[1], m = Math.hypot(ox, oz) || 0.01; if (m < clear[2] + 1.5) { sx += ox / m * 4; sz += oz / m * 4; } }
    const e = ease(alarm > 0.5 ? 5 : 3.5, dt);
    w.vx += (sx - w.vx) * e; w.vz += (sz - w.vz) * e;
    if (dt > 0 && !F0.move(w, w.vx * dt, w.vz * dt)) w.stuck += dt; else w.stuck = Math.max(0, w.stuck - dt * 0.5);
    // bodies do not overlap
    for (let j = 0; j < nb.length; j++) {
      const q = nb[j]; if (q.who === w) continue;
      const ox = w.x - q.x, oz = w.z - q.z; if (Math.abs(ox) > 0.5 || Math.abs(oz) > 0.5) continue;
      const m = Math.hypot(ox, oz); if (m >= 0.5) continue;
      const d = (0.5 - m) * (q.who.A ? 0.5 : 1) * (snap ? 1 : Math.min(1, dt * 12)), ux = m > 1e-3 ? ox / m : Math.cos(w.k * 6), uz = m > 1e-3 ? oz / m : Math.sin(w.k * 6);
      F0.move(w, ux * d, uz * d, 0.2);
    }
    for (const a of avoid) {
      if (a[2] < 0.8) continue; const ox = w.x - a[0], oz = w.z - a[1], m = Math.hypot(ox, oz) || 0.01, R = Math.min(0.8, a[2]);
      if (m < R) F0.move(w, ox / m * (R - m), oz / m * (R - m), 0.15);
    }
    const v = Math.hypot(w.vx, w.vz);
    if (v > 0.3) w.yaw += clamp(wrap(Math.atan2(w.vx, w.vz) - w.yaw), -4 * dt, 4 * dt);
    setClip(i, w, alarm > 0.6 ? 'flee' : alarm > 0.2 ? 'hurry' : w.wait > 0 ? 'idle' : 'walk');
    return v;
  }

  return {
    C, W,
    update(dt, g, cam) {
      const F = fin(g) || {};
      const fresh = F !== of; if (fresh) { of = F; lastClear = null; }
      const clear = F.clear || null, lvl = F.panic || 0;
      const snap = fresh || (clear && clear !== lastClear); lastClear = clear;
      const cut = g.cam?.cuts !== cuts || fresh; cuts = g.cam?.cuts;
      const sight = sightOf(g, cam, 0.7, 12);
      // in play, keep the view of the player open without emptying the foreground
      const follow = F0 && cam && g.player && g.cam?.mode === 'follow' ? [cam.x, cam.z, g.player.pos[0], g.player.pos[2], lvl > 0.5 ? 0.9 : 0.55] : null;
      const lens = (o.lens ?? 1.2) + (follow && lvl > 0.5 ? 0.6 : 0);
      alarm = lvl;
      avoid.length = 0;
      for (const a of g.actors.values()) if (a.visible && a.pos) avoid.push([a.pos[0], a.pos[2], a === g.player ? o.gap : a.data?.ped || a.data?.extra ? 0.6 : o.other ?? 1.3]);
      // people in flight run around the camera
      if (follow && lvl > 0.5 && cam.y - g.player.pos[1] < 3) avoid.push([cam.x, cam.z, 1.5]);
      N.clear(); if (o.hosts) N.hosts(o.hosts);
      for (const w of W) { if (w.out) continue; if (w.L) { const v = w.v * w.pace * (1 + alarm * 1.9) * w.dir; N.put(w.x, w.z, w.ux * v, w.uz * v, w); } else N.put(w.x, w.z, w.vx || 0, w.vz || 0, w); }
      for (let i = 0; i < W.length; i++) {
        const w = W[i], p = C.people[i];
        let on = true;
        if (w.still) {
          let tx = w.hx, tz = w.hz;
          for (const a of avoid) if (Math.abs(a[0] - tx) < 3 && Math.abs(a[1] - tz) < 3 && outOfZone([a[0], a[1], a[2] * 0.8], tx, tz, 0, _o, w.k < 0.5 ? 1 : -1)) { tx = _o[0]; tz = _o[1]; }
          if (w.lim) tx = clamp(tx, w.lim[0], w.lim[1]);
          else if (F0 && !F0.free(tx, tz, 0.2)) { tx = w.hx; tz = w.hz; }
          const e = snap ? 1 : ease(6, dt);
          w.x += (tx - w.x) * e; w.z += (tz - w.z) * e;
          setClip(i, w, alarm > 0.6 ? (w.k < 0.5 ? 'cower' : 'nervous') : alarm > 0.2 && w.k < 0.6 ? 'nervous' : w.clip);
          p.alpha = 1;
        } else if (w.A) {
          const v = roam(i, w, dt, snap, clear); p.alpha = 1;
          if (p.anim && (fresh || p.jump) && v > 0.3) { p.anim.moving = true; p.anim.speed = p.anim.hint = v / p.s; }
        } else {
          const L = w.L, lim = L.lim ?? L.w / 2 + 0.5;
          const bx = L.a[0] + w.ux * w.s - w.uz * w.home, bz = L.a[2] + w.uz * w.s + w.ux * w.home;
          let want = w.home, near = false;
          for (const a of avoid) {
            const dx = bx - a[0], dz = bz - a[1]; if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue;
            const al = Math.abs(dx * w.ux + dz * w.uz), sd = -dx * w.uz + dz * w.ux, g2 = a[2], lead = o.lead ?? 3;
            if (al > g2 + lead || Math.abs(sd) > g2) continue;
            const cl = w.home - sd; // lateral position of the actor
            let side = sd >= 0 ? 1 : -1;
            if (Math.abs(cl + side * g2) > lim + 0.2 && Math.abs(cl - side * g2) < Math.abs(cl + side * g2)) side = -side;
            if (!w.side) w.side = side; near = true;
            const s = al < 1.0 ? 1 : 1 - smooth((al - 1.0) / (g2 + lead - 1.0));
            want += (clamp(cl + w.side * (g2 + w.k * 0.25), -lim, lim) - want) * s;
          }
          if (!near) w.side = 0;
          const top = w.v * (1 + alarm * 1.9);
          if (snap || p.jump) { w.dodge = 0; w.pace = 1; }
          else if (dt > 0 && !w.out) {
            const J = jostle(N, w, w.x, w.z, w.ux * w.dir, w.uz * w.dir, top, w.mate);
            w.dodge = clamp(w.dodge + (J.side * 1.8 + J.push * 6) * w.dir * dt, -0.8, 0.8) * (1 - ease(0.4, dt));
            w.pace += (J.pace - w.pace) * ease(J.pace < w.pace ? 6 : 2, dt);
            if (w.follows && w.mate.dir === w.dir && Math.abs(w.mate.s - w.s) < 2) w.pace = clamp(w.mate.pace + ((w.mate.s - w.s) * w.dir - 0.1) * 0.5, 0.3, 1.3);
          }
          if (Math.abs(w.home + w.dodge) > lim) w.dodge = clamp(w.home + w.dodge, -lim, lim) - w.home;
          want = near ? want + w.dodge * 0.3 : clamp(want + w.dodge, -lim, lim);
          const m = snap ? 9 : (2.2 + alarm * 2) * dt; w.lat += clamp(want - w.lat, -m, m);
          // nobody walks through the cast
          for (const a of avoid) {
            if (a[2] < 0.8) continue;
            const dx = w.x - a[0], dz = w.z - a[1]; if (Math.abs(dx) > 1 || Math.abs(dz) > 1) continue;
            const al = dx * w.ux + dz * w.uz, sd = -dx * w.uz + dz * w.ux, R = 0.75;
            if (Math.abs(al) < R) { const need = Math.sqrt(R * R - al * al); if (Math.abs(sd) < need) w.lat = clamp(w.lat - sd + (w.side || (sd >= 0 ? 1 : -1)) * need, -lim - 0.15, lim + 0.15); }
          }
          const sp = top * w.pace;
          w.s += sp * w.dir * dt;
          // turn back at the edge of a clearing
          if (clear && !w.out && !snap && inZone(clear, L.a[0] + w.ux * (w.s + w.dir * 0.6), L.a[2] + w.uz * (w.s + w.dir * 0.6), 0.4) && ((clear[0] - w.x) * w.ux + (clear[1] - w.z) * w.uz) * w.dir > 0) w.dir = -w.dir;
          if (L.wrap) { if (w.s > w.len || w.s < 0) { w.s = ((w.s % w.len) + w.len) % w.len; p.jump = true; } }
          else if (w.s > w.len) { w.s = w.len; w.dir = -1; } else if (w.s < 0) { w.s = 0; w.dir = 1; }
          at(w);
          const ty = Math.atan2(w.ux * w.dir, w.uz * w.dir);
          w.yaw = fresh ? ty : w.yaw + clamp(wrap(ty - w.yaw), -4 * dt, 4 * dt);
          p.alpha = L.wrap ? clamp(Math.min(w.s, w.len - w.s) / 1.5, 0, 1) : 1;
          setClip(i, w, alarm > 0.6 ? 'flee' : alarm > 0.2 ? 'hurry' : 'walk');
          if (p.anim && (fresh || p.jump)) { p.anim.moving = true; p.anim.speed = p.anim.hint = sp / p.s; }
        }
        // clearings and sightlines: whoever stands inside when they open sits out
        if (clear && inZone(clear, w.x, w.z, 0.3 + w.k * 0.8)) { if (snap || w.still || w.out || inZone(clear, w.x, w.z, -0.5)) w.out = true; }
        else if (w.out && (!clear || !inZone(clear, w.x, w.z, 1.5))) w.out = false;
        if (cut) w.hid = !!sight && inZone(sight, w.x, w.z, 0.3);
        else if (sight && !w.hid && inZone(sight, w.x, w.z, 0)) w.hid = true;
        if (!sight) w.hid = false;
        const block = follow && inZone(follow, w.x, w.z, 0) && Math.hypot(w.x - follow[2], w.z - follow[3]) > 0.9;
        const gone = w.out || w.hid || block ? 0 : 1;
        w.vis = cut || snap || w.vis === undefined ? gone : clamp(w.vis + (gone ? 3 : -5) * dt, 0, 1);
        p.alpha *= w.vis;
        if (w.vis <= 0 || nearCam(cam, w.x, w.y, w.z, lens)) on = false;
        if (on !== p.shown) C.show(i, on);
        _p[0] = w.x; _p[1] = w.y; _p[2] = w.z;
        C.set(i, _p, w.yaw);
      }
    },
  };
}

function market(ctx, host, make, k, hosts = [host]) {
  const Y = 0.12, r = rng(58), spots = [], cols = ctx.def?.colliders || [];
  const floor = floorMap(ctx.def, 3, -96, 17, -26);
  const taken = host.people.filter(p => p.placed && p.y > -400).map(p => [p.x, p.z]);
  const free = (x, z, d = 0.55) => !taken.some(t => Math.abs(t[0] - x) < d && Math.abs(t[1] - z) < d);
  const BROWSE = { browse: 6, idle: 1.5, look: 1, think: 1, talk: 1 };
  const N = v => Math.round(v * k);
  // shoppers in front of every stall
  for (const c of cols) {
    if (!c.box || c.tag !== 'cover' || c.box[2] > -26 || c.box[0] > 18) continue;
    const [cx, , cz, sx, , sz] = c.box, yaw = c.yaw || 0, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const m = Math.round(r.range(1.2, 3.2) * k);
    for (let i = 0; i < m; i++) {
      const u = (m === 1 ? r.range(-0.3, 0.3) : (i / (m - 1) - 0.5) * 0.7 + r.range(-0.06, 0.06)) * sx, d = sz / 2 + r.range(0.4, 0.62);
      const x = cx + fx * d + fz * u, z = cz + fz * d - fx * u;
      if (!free(x, z)) continue;
      taken.push([x, z]);
      const mid = x < 10 ? 6.75 : 13.25;
      spots.push({ x, y: Y, z, yaw: yaw + PI + r.range(-0.45, 0.45), clip: weighted(r, BROWSE), lim: [mid - 1.0, mid + 1.0] });
    }
  }
  // the open squares at either end and the crossing between the aisles
  const open = [[6.0, -40.0, 14.0, -26.6], [6.2, -58.2, 13.8, -51.0], [6.2, -95.4, 14.2, -72.6]];
  const put = (x, z, yaw, clip) => { taken.push([x, z]); spots.push({ x, y: Y, z, yaw, clip }); };
  // shoppers at the ends of the middle rows and at the fruit crates
  for (const [x, z, yaw] of [[8.9, -39.9, PI], [10.9, -39.9, PI], [11.6, -40.0, PI], [9.2, -51.3, 0], [10.8, -51.3, 0], [9.4, -57.9, PI], [11, -57.9, PI], [9, -72.9, 0], [10.9, -72.9, 0],
    [10.9, -37.5, -PI / 2], [10, -38.4, 0], [10.9, -75, -PI / 2], [9.1, -75.2, PI / 2]]) if (r() < 0.85 * Math.min(1, k + 0.2) && free(x, z)) put(x, z, yaw + r.range(-0.3, 0.3), weighted(r, BROWSE));
  // small groups talking, scattered over the open floor
  const groups = [N(5), N(2), N(9)];
  open.forEach((b, j) => {
    for (let g = 0, tries = 0; g < groups[j] && tries < 200; tries++) {
      const gx = r.range(b[0] + 0.8, b[2] - 0.8), gz = r.range(b[1] + 0.8, b[3] - 0.8);
      if (!floor.free(gx, gz, 1.0) || !free(gx, gz, 2.2)) continue;
      // leave the way in from the passage open
      if (j === 0 && Math.abs(gx - 10) < 1.3 && gz > -32) continue;
      g++;
      const m = r() < 0.6 ? 2 : 3, a0 = r() * TAU;
      for (let i = 0; i < m; i++) { const a = a0 + i / m * TAU; put(gx + Math.sin(a) * 0.5, gz + Math.cos(a) * 0.5, a + PI, i ? (r() < 0.3 ? 'laugh' : 'listen') : 'talk'); }
    }
  });
  const lanes = [{ a: [6.75, Y, -28], b: [6.75, Y, -94], w: 1.4, lim: 1.0, n: N(62), pairs: 0.12 }, { a: [13.25, Y, -28], b: [13.25, Y, -93], w: 1.4, lim: 1.0, n: N(62), pairs: 0.12 }];
  const areas = [{ box: open[0], y: Y, n: N(40) }, { box: open[1], y: Y, n: N(12) }, { box: open[2], y: Y, n: N(50) }];
  const n = spots.length + [...lanes, ...areas].reduce((s, l) => s + l.n, 0);
  const C = make(n, { kind: 'market', seed: 58, shadow: host.shadow, lens: 0.8, light: host.o.light });
  return flowFill(C, lanes, spots, { seed: 9, gap: 1.05, other: 1.1, lead: 1.8, lens: 0.85, floor, areas, hosts });
}

function avenue(ctx, host, make, k, hosts = [host]) {
  const Y = 0.12, N = v => Math.round(v * k);
  const lanes = [
    { a: [-70, Y, 9.6], b: [60, Y, 9.6], w: 2.6, lim: 1.7, n: N(70), wrap: true }, { a: [-70, Y, -9.8], b: [60, Y, -9.8], w: 2.6, lim: 1.6, n: N(70), wrap: true },
    { a: [-40, Y, 9.6], b: [20, Y, 9.6], w: 2.4, lim: 1.7, n: N(24) },
  ];
  const n = lanes.reduce((s, l) => s + l.n, 0);
  const C = make(n, { kind: 'city', seed: 81, shadow: host.shadow, lens: 1.0 });
  for (const l of lanes) l.pairs = 0.2;
  return flowFill(C, lanes, [], { seed: 12, gap: 1.7, hosts });
}

// ------------------------------------------------------------------ club
// The club fills the back of its floor with plain figures. Real dancers take their places and move
// as the set moves them. A few more stand in the gaps between dancers the set already placed.
function club(ctx, host, make, k) {
  let fm = null;
  ctx.root.traverse(o => { if (!fm && o.isInstancedMesh && o.userData?.list && o.userData.put && o.geometry?.attributes?.part && o.geometry.attributes.seed) fm = o; });
  const LY = ctx.def?.layout; if (!LY?.floor) return null;
  const r = rng(404), [mx, mz] = LY.meet;
  const D = fm ? fm.userData.list.map(p => ({ x: p.x, z: p.z, yaw: p.yaw, k: p.k ?? r() })) : [];
  const own = [...host.people.filter(p => p.placed).map(p => [p.x, p.z]), ...D.map(d => [d.x, d.z])], taken = own.slice();
  const solid = (ctx.def.colliders || []).map(c => c.box ? [c.box[0] - c.box[3] / 2, c.box[2] - c.box[5] / 2, c.box[0] + c.box[3] / 2, c.box[2] + c.box[5] / 2, c.box[1] + c.box[4] / 2] : c.min ? [c.min[0], c.min[2], c.max[0], c.max[2], c.max[1]] : c.cyl ? [c.cyl[0] - c.cyl[3], c.cyl[2] - c.cyl[3], c.cyl[0] + c.cyl[3], c.cyl[2] + c.cyl[3], c.cyl[1] + c.cyl[4]] : null).filter(b => b && b[4] > 0.3);
  const posts = [...(LY.pillars || []), ...(LY.posts || [])];
  const want = D.length + Math.round(70 * k);
  for (let i = 0; i < 3000 && D.length < want && own.length; i++) {
    const a = own[Math.floor(r() * own.length)], an = r() * TAU, x = a[0] + Math.sin(an) * 0.62, z = a[1] + Math.cos(an) * 0.62;
    if (Math.hypot(x - mx, z - mz) < 3 || posts.some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.9) || (LY.cages || []).some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.4)) continue;
    if (solid.some(b => x > b[0] - 0.3 && x < b[2] + 0.3 && z > b[1] - 0.3 && z < b[3] + 0.3)) continue;
    if (taken.some(t => Math.hypot(t[0] - x, t[1] - z) < 0.55)) continue;
    // only inside the crowd: dancers on every side
    let quad = 0; for (const t of own) { const dx = t[0] - x, dz = t[1] - z; if (dx * dx + dz * dz < 2.6) quad |= 1 << ((dx > 0 ? 1 : 0) + (dz > 0 ? 2 : 0)); }
    if (quad !== 15) continue;
    taken.push([x, z]); D.push({ x, z, yaw: r() < 0.65 ? PI + r.range(-1, 1) : r() * TAU, k: r() });
  }
  if (!D.length) return null;
  const C = make(D.length, { ...inherit(host), kind: 'club', anim: 'dance', seed: 404, shadow: false, density: 1 });
  D.forEach((d, i) => { d.ox = d.oz = 0; C.anim(i, d.k > 0.93 ? 'dance2' : 'dance'); C.set(i, [d.x, 0, d.z], d.yaw); });
  if (fm) { fm.visible = false; fm.layers.disableAll(); }
  const push = []; let cuts = -1;
  return {
    C,
    update(dt, g, cam, rdt) {
      if (fm) fm.visible = false;
      const st = g.awk && g.awk.gen === g.gen ? g.awk : null, e = st?.energy ?? 1;
      C.speed = 0.7 + 0.3 * e;
      push.length = 0;
      if (cam) push.push([cam.x, cam.z, g.cam?.mode === 'follow' ? 1.1 : 1.5]);
      for (const a of g.actors.values()) if (a.visible && a.pos && (a === g.player || a.id === 'trinity')) push.push([a.pos[0], a.pos[2], 0.95]);
      const cut = g.cam?.cuts !== cuts; cuts = g.cam?.cuts;
      const f = cut ? 1 : ease(8, rdt || dt || 1);
      for (let i = 0; i < D.length; i++) {
        const d = D[i]; let ox = 0, oz = 0;
        for (const [ax, az, R] of push) { const dx = d.x - ax, dz = d.z - az; if (Math.abs(dx) > R || Math.abs(dz) > R) continue; const l = Math.hypot(dx, dz); if (l < R && l > 1e-3) { ox += dx / l * (R - l); oz += dz / l * (R - l); } }
        if (ox || oz || d.ox || d.oz) {
          d.ox += (ox - d.ox) * f; d.oz += (oz - d.oz) * f;
          if (!ox && !oz && Math.abs(d.ox) + Math.abs(d.oz) < 1e-3) d.ox = d.oz = 0;
          if (cut) C.people[i].jump = true;
          _p[0] = d.x + d.ox; _p[1] = 0; _p[2] = d.z + d.oz; C.set(i, _p, d.yaw);
        }
      }
    },
    dispose() { if (fm) { fm.visible = true; fm.layers.enable(0); } },
  };
}

/** Build the extra crowds for a set. hosts: its first-release crowds. Returns [{C, update, dispose?}]. */
export function fill(ctx, hosts, make, k) {
  if (!(k > 0) || !hosts.length) return [];
  const id = ctx.def?.id, out = [];
  const add = (host, fn) => { if (!host) return; const f = fn(ctx, host, make, k, hosts); if (f) { host.object.add(f.C.object); f.C.filler = true; if (id !== 'awk-club') f.C.o.space ??= true; out.push(f); } };
  if (id === 'tr-street') add(hosts.find(h => h.compat?.cast || h.o.fill), street);
  else if (id === 'fin-street') { add(hosts.find(h => h.kind === 'market'), market); add(hosts.find(h => h.kind === 'city'), avenue); }
  else if (id === 'awk-club') add(hosts.find(h => h.kind === 'club'), club);
  return out;
}
