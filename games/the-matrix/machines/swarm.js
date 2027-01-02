// The swarm: hundreds of instanced Sentinels that follow the scripted ones.
import * as THREE from '../vendor/three.module.min.js';
import { Flock, STRIDE, pack, makePath, SEWER } from './flock.js';
import { shoalAssets, Shoal, Glints } from './shoal.js';
import { tickMat, updateEnv } from './material.js';
import { TUNE, budgetFor } from './tuning.js';
import { clamp, damp } from './kit.js';
import { gpuFlock } from './gpu.js';

const DEFAULTS = { count: undefined, density: 1, mode: 'auto', target: null, path: null, radius: 26, spread: 15, length: 110, speed: 30, eyes: 1, clear: TUNE.swarmClearM, avoid: null, kill: false, pos: null, scale: 1, follow: true, focus: undefined };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _f = new THREE.Frustum(), _s = new THREE.Sphere(), _up = new THREE.Vector3(0, 1, 0), _o = new THREE.Vector3(), _t = new THREE.Vector3();

/** Controls for this beat, from wherever the author put them. `false` turns the swarm off. */
export function controls(g) {
  if (!g) return null;
  if (g.swarm !== undefined && g.swarm !== null) return g.swarm;
  if (g.fin && g.fin.gen === g.gen && g.fin.swarm !== undefined) return g.fin.swarm;
  for (const p of g.props.values()) { const c = p.data?.swarm; if (c && typeof c === 'object') return c; }
  return null;
}

export function createSwarm(V, o = {}) {
  const R = V.R, B = budgetFor(R.q), home = V.root || V.scene;
  const cfg = { ...DEFAULTS, ...o };
  const n = Math.max(1, Math.min(2000, Math.round(cfg.count ? (B.level === 0 ? cfg.count : Math.min(cfg.count, B.swarm * 1.5)) : B.swarm)));
  const inSewer = (V.g?.setId || '') === 'sewer';
  const F = new Flock(n, { seed: cfg.seed ?? 11, bounds: cfg.bounds !== undefined ? cfg.bounds : inSewer ? SEWER : null, floor: inSewer ? -20 : (typeof V.g?.setDef?.floor === 'number' ? V.g.setDef.floor : -Infinity) });
  const time = { value: 0 }, group = new THREE.Group(); group.name = 'swarm'; group.userData.dress = 'skip'; group.userData.noGI = true;
  let shoals = null, glints = null, gpu = null, dead = false, lastC = null, wasKill = false, pathSrc = null, shown = 0, subject = null, lastCam = [1e9, 0, 0], step = 0, jumped = false, wasJump = false;
  const order = new Float32Array(n), idx = Array.from({ length: n }, (_, i) => i);
  const track = new Map();

  const ready = shoalAssets(R).then(A => {
    if (dead) return;
    shoals = B.lod.map((cap, i) => new Shoal(A, i, Math.max(1, Math.min(cap, n)), { time }));
    for (const s of shoals) group.add(s.mesh);
    glints = new Glints(n + B.impostor, true); group.add(glints.mesh);
    eyes = new Glints(n, false); eyes.U.uK.value = 0.7; group.add(eyes.mesh);
    home.add(group); draw();
  }).catch(e => console.error('machines: swarm', e));
  let eyes = null;
  if (cfg.gpu !== false && B.level < 2) gpuFlock(F, { capture: R.capture }).then(g => { if (dead) g?.dispose(); else gpu = g; });

  // Extra distant machines that only ever show as glints, trailing the body of the swarm.
  const extra = Array.from({ length: B.impostor }, (_, i) => [((i * 0.618) % 1), ((i * 0.7548) % 1) * 6.283, Math.sqrt((i * 0.5698) % 1)]);

  function leaders(dt) {
    const out = [], g = V.g; let total = 0, fallen = 0, arrived = 0, goal = null;
    if (!g || cfg.follow === false) return { out, total, fallen, arrived, goal };
    for (const p of g.props.values()) {
      if (p.model !== 'sentinel' || !p.visible || p.data?.swarm === false) continue;
      total++;
      if (p.data?.mode === 'dead') { fallen++; continue; }
      let T = track.get(p); const [x, y, z] = p.pos;
      if (!T) track.set(p, T = { p: [x, y, z], v: [0, 0, 0] });
      if (dt > 0) {
        const dx = x - T.p[0], dy = y - T.p[1], dz = z - T.p[2];
        if (Math.hypot(dx, dy, dz) < TUNE.swarmSnapM) { const k = 1 - Math.exp(-6 * dt); T.v[0] += (dx / dt - T.v[0]) * k; T.v[1] += (dy / dt - T.v[1]) * k; T.v[2] += (dz / dt - T.v[2]) * k; if (p.sq?.vel && !T.seen) T.v = [...p.sq.vel]; }
        T.seen = true; T.p = [x, y, z];
      }
      const yaw = p.rot?.[1] ?? p.yaw ?? 0, pit = p.rot?.[0] || 0;
      if (p.data?.mode === 'open' || p.data?.mode === 'attack' || p.data?.mode === 'crawl') arrived++;
      if (p.sq?.look && p.sq.to) goal = goal || p.sq.look;
      out.push({ p: T.p, v: T.v, d: [Math.sin(yaw) * Math.cos(pit), -Math.sin(pit), Math.cos(yaw) * Math.cos(pit)], w: typeof p.data?.swarm === 'number' ? p.data.swarm : 1, to: p.sq?.to, mode: p.data?.mode, hero: !p.data?.lod, id: p });
    }
    return { out, total, fallen, arrived, goal };
  }

  function shipPos() { for (const p of V.g?.props.values() || []) if (p.model === 'neb' && p.visible) return p.pos; return null; }

  function direct(dt) {
    const L = leaders(dt), Fm = F.F;
    Fm.radius = cfg.radius; Fm.spread = cfg.spread; Fm.length = cfg.length; Fm.speed = cfg.speed; Fm.mode = cfg.mode;
    if (cfg.path !== pathSrc) { pathSrc = cfg.path; Fm.path = makePath(cfg.path); }
    F.clear = cfg.clear; R.camera.getWorldPosition(_o); F.cam = [_o.x, _o.y, _o.z];
    const ship = shipPos();
    F.avoid = [...(cfg.avoid || [])]; if (ship) for (const z of [-10, 0, 10]) F.avoid.push([ship[0], ship[1], ship[2] + z, 9]);
    // A detailed machine held close to the lens is the subject: the swarm stays out of its way.
    R.camera.getWorldDirection(_t);
    let sub = null, best = TUNE.swarmSightM;
    if (cfg.focus === undefined) for (const l of L.out) {
      if (!l.hero) continue;
      // swimming inside the pack it is one of many
      if ((l.mode || 'swim') === 'swim') { let near = 0; for (const m of L.out) if (m !== l && Math.hypot(m.p[0] - l.p[0], m.p[1] - l.p[1], m.p[2] - l.p[2]) < 20) near++; if (near > 1) continue; }
      const dx = l.p[0] - _o.x, dy = l.p[1] - _o.y, dz = l.p[2] - _o.z, d = Math.hypot(dx, dy, dz);
      if (d < best && (dx * _t.x + dy * _t.y + dz * _t.z) / (d || 1) > 0.8) { best = d; sub = l; }
    }
    const cut = Math.hypot(_o.x - lastCam[0], _o.y - lastCam[1], _o.z - lastCam[2]) > 8 + 80 * dt; lastCam = F.cam;
    F.sight = Array.isArray(cfg.focus) ? [cfg.focus[0], cfg.focus[1], cfg.focus[2], cfg.focus[3] ?? 7] : sub ? [sub.p[0], sub.p[1], sub.p[2], 7 + best * 0.15] : null;
    const fresh = !!F.sight && (cut || (sub && sub.id !== subject)); subject = sub?.id || null;
    // the main body: ignore stragglers far from the median
    let ls = L.out;
    if (ls.length > 3) {
      const med = [0, 1, 2].map(i => ls.map(l => l.p[i]).sort((a, b) => a - b)[ls.length >> 1]);
      const near = ls.filter(l => Math.hypot(l.p[0] - med[0], l.p[1] - med[1], l.p[2] - med[2]) < 130); if (near.length) ls = near;
      // one that waits ahead of the travelling pack does not drag it forward
      if (ls.length > 4 && ls.some(l => l.hero) && ls.some(l => !l.hero)) {
        const rest = ls.filter(l => !l.hero), Q = pack(rest);
        ls = ls.filter(l => !l.hero || (l.p[0] - Q.c[0]) * Q.d[0] + (l.p[1] - Q.c[1]) * Q.d[1] + (l.p[2] - Q.c[2]) * Q.d[2] < Q.front + 8);
      }
    }
    let snap = !F.placed;
    if (ls.length) {
      const P = pack(ls);
      const c = [P.c[0] + P.d[0] * Math.min(P.front, 60), P.c[1] + P.d[1] * Math.min(P.front, 60), P.c[2] + P.d[2] * Math.min(P.front, 60)];
      if (lastC && Math.hypot(P.c[0] - lastC[0], P.c[1] - lastC[1], P.c[2] - lastC[2]) > TUNE.swarmSnapM) snap = true;
      lastC = P.c;
      if (snap) { Fm.c = c; Fm.d = P.d; Fm.v = P.v; }
      else {
        const k = 1 - Math.exp(-5 * dt);
        for (let i = 0; i < 3; i++) { Fm.c[i] += (c[i] + Fm.v[i] * 0.2 - Fm.c[i]) * k; Fm.v[i] += (P.v[i] - Fm.v[i]) * k; Fm.d[i] += (P.d[i] - Fm.d[i]) * k * 0.5; }
        const l = Math.hypot(...Fm.d) || 1; Fm.d = Fm.d.map(v => v / l);
      }
      if (cfg.length === DEFAULTS.length) Fm.length = clamp(P.extent * 1.3 + 40, 60, 180);
      F.leaders = ls.map(l => l.p);
      const tgt = cfg.target || L.goal || ship || P.c; Fm.target = tgt;
      let want = 0;
      if (cfg.mode === 'orbit' || cfg.mode === 'hold') want = 1;
      else if (cfg.mode === 'auto') {
        const d = Math.hypot(P.c[0] - tgt[0], P.c[1] - tgt[1], P.c[2] - tgt[2]);
        const settled = ls.filter(l => l.mode !== 'swim' || (l.to && Math.hypot(l.to[0] - l.p[0], l.to[1] - l.p[1], l.to[2] - l.p[2]) < 16)).length / ls.length;
        want = cfg.target ? 1 : clamp(Math.max(settled * 1.5, 1 - (d - 30) / 50));
      }
      Fm.gather = snap ? want : damp(Fm.gather, want, 1.2, dt);
    } else if (!L.total || cfg.pos) {
      F.leaders = [];
      const c = cfg.pos || cfg.target || [0, 0, 0];
      if (lastC && Math.hypot(c[0] - lastC[0], c[1] - lastC[1], c[2] - lastC[2]) > TUNE.swarmSnapM) snap = true;
      if (lastC && dt > 0 && !snap) { const v = [0, 1, 2].map(i => (c[i] - lastC[i]) / dt), sp = Math.hypot(...v); for (let i = 0; i < 3; i++) Fm.v[i] = damp(Fm.v[i], v[i], 5, dt); if (sp > 2) Fm.d = v.map(x => x / sp); }
      lastC = [...c]; Fm.c = [...c]; Fm.target = cfg.target || c;
      const want = cfg.mode === 'follow' || cfg.mode === 'stream' ? 0 : cfg.mode === 'auto' ? (Math.hypot(...Fm.v) > 5 ? 0 : 1) : 1;
      Fm.gather = snap ? want : damp(Fm.gather, want, 1.5, dt);
    }
    jumped = snap || fresh;
    if (snap) { F.place(); gpu?.reset(); } else if (fresh) { F.part(); gpu?.reset(); }
    // death
    if (cfg.kill && !wasKill) api.kill(Array.isArray(cfg.kill) ? cfg.kill : Fm.target, { delay: 0 });
    if (!cfg.kill && wasKill) { F.revive(); F.place(); gpu?.reset(); }
    wasKill = !!cfg.kill;
    if (!F.killed && L.total && L.fallen > L.total / 2) api.kill(Fm.target, { delay: 0 });
  }

  function draw() {
    if (!shoals || !F.placed) return;
    const cam = R.camera; cam.updateMatrixWorld(); _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _f.setFromProjectionMatrix(_m);
    const s = F.s, cp = cam.position, count = Math.round(n * clamp(cfg.density));
    let m = 0;
    for (let i = 0; i < count; i++) {
      const o = i * STRIDE; _s.center.set(s[o] - s[o + 6] * 3, s[o + 1] - s[o + 7] * 3, s[o + 2] - s[o + 8] * 3); _s.radius = 7;
      if (!_f.intersectsSphere(_s)) continue;
      order[i] = Math.hypot(s[o] - cp.x, s[o + 1] - cp.y, s[o + 2] - cp.z); idx[m++] = i;
    }
    const vis = idx.slice(0, m).sort((a, b) => order[a] - order[b]);
    const lim = [TUNE.lodNearM, TUNE.lodMidM, TUNE.lodFarM], used = [0, 0, 0], gather = F.F.gather;
    shown = m; const back = jumped ? 0 : step;
    for (const i of vis) {
      const o = i * STRIDE, d = order[i], sd = s[o + 11], life = s[o + 10], sc = cfg.scale * (0.8 + 0.4 * sd);
      const glow = life * cfg.eyes * (life < 1 && life > 0.6 ? 2.5 : 1);
      let L = d < lim[0] ? 0 : d < lim[1] ? 1 : d < lim[2] ? 2 : 3;
      while (L < 3 && (used[L] >= B.lod[L] || used[L] >= shoals[L].cap)) L++;
      if (L === 3) { glints.push(s[o], s[o + 1], s[o + 2], sc, s[o + 6], s[o + 7], s[o + 8], glow * 1.5); continue; }
      used[L]++;
      _o.set(0, 0, 0); _t.set(s[o + 6], s[o + 7], s[o + 8]); _m.lookAt(_t, _o, _up); _q.setFromRotationMatrix(_m);
      const sp = Math.hypot(s[o + 3], s[o + 4], s[o + 5]);
      const open = gather * (sd > 0.8 ? 0.6 : 0.05) * clamp(1.2 - sp / 20), att = gather * (sd < 0.1 ? 0.6 : 0);
      shoals[L].push(s[o], s[o + 1], s[o + 2], sc, _q.x, _q.y, _q.z, _q.w, sd * 50, open, 1 - life, glow, Math.sin(time.value * 0.7 + sd * 9) * 0.12, 0, att, sp < 0.5 && life < 1 ? 0 : 1, -s[o + 3] * back, -s[o + 4] * back, -s[o + 5] * back);
      if (glow > 0.01) eyes.push(s[o], s[o + 1], s[o + 2], sc * 0.8, s[o + 6], s[o + 7], s[o + 8], glow * clamp((d - 20) / 60, 0.15, 1));
    }
    // the far tail of the river
    const Fm = F.F;
    if (!F.killed && Fm.gather < 0.5 && cfg.density > 0 && Fm.mode !== 'stream') for (const [u, a, q] of extra) {
      const along = Fm.length * (0.7 + u * 1.8), r = Fm.spread * (0.6 + q);
      let x = Fm.c[0] - Fm.d[0] * along + Math.cos(a + u * 4) * r, y = Fm.c[1] + Math.sin(a + u * 4) * r * 0.7, z = Fm.c[2] - Fm.d[2] * along;
      if (F.bounds) [x, y, z] = F.inside(x, y, z, 3);
      _s.center.set(x, y, z); _s.radius = 5; if (Math.hypot(x - cp.x, y - cp.y, z - cp.z) < 60 || !_f.intersectsSphere(_s)) continue;
      glints.push(x, y, z, cfg.scale, Fm.d[0], Fm.d[1], Fm.d[2], cfg.eyes * 1.2);
    }
    for (const S of shoals) { tickMat(S.mat, time.value); S.flush(); }
    const fog = R.fxLight?.fog; if (fog) glints.U.uBody.value.setRGB(fog[0] * 0.25, fog[1] * 0.25, fog[2] * 0.25);
    glints.U.uTime.value = time.value; glints.flush(); eyes.flush();
  }

  const api = {
    object: group, flock: F, config: cfg, ready,
    get count() { return n; }, get visible() { return shown; }, get backend() { return gpu?.ok ? 'webgpu' : 'cpu'; },
    set(c) { if (c) for (const k in c) if (c[k] !== undefined && k !== 'count') cfg[k] = c[k]; return api; },
    kill(at, k) { F.kill(at || F.F.target, k); return api; },
    revive() { F.revive(); wasKill = false; return api; },
    update(dt) {
      if (dead) return; updateEnv(R);
      direct(dt); time.value += dt; if (dt > 0) step = dt; else if (!jumped) jumped = wasJump; wasJump = jumped;
      if (dt > 0 && !(gpu?.ok && gpu.step(dt))) { const k = Math.ceil(dt / 0.05); for (let i = 0; i < k; i++) F.step(dt / k); }
      draw();
    },
    async settle() { await ready; await gpu?.pending; draw(); },
    dispose() { if (dead) return; dead = true; gpu?.dispose(); shoals?.forEach(s => s.dispose()); glints?.dispose(); eyes?.dispose(); group.removeFromParent(); },
  };
  return api;
}

/** `swarm` as a prop model: leads a swarm from the prop's position. */
export async function swarmModel(V, p) {
  const o = { ...(p?.data || {}), ...(p || {}) }, root = new THREE.Group(); root.name = 'swarm-anchor';
  const S = createSwarm(V, { ...(p?.data || p || {}), follow: o.follow ?? false, pos: o.pos ? [...o.pos] : [0, 0, 0] });
  await S.ready;
  root.userData = { machine: true, swarm: S, state: S.config, body: root, set: c => { S.set(c); return root; },
    update: (dt, c, pr) => { S.set(c); S.config.pos = pr ? [...pr.pos] : root.getWorldPosition(_o).toArray(); S.object.visible = root.visible; S.update(dt); },
    dispose: () => S.dispose() };
  V.R.onDispose?.(S.dispose); V.machines?.adopt?.(S);
  return root;
}
