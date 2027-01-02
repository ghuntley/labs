// The Sentinel: a skinned body with grabber arms, simulated tentacles and a cutting laser.
import * as THREE from '../vendor/three.module.min.js';
import { loadModel, loadMaps, loadDetail, shared, RigBuilder, Rig, tube, aim, ik, Spring3, opts, wire, damp, clamp, smooth, lerp, asShadow } from './kit.js';
import { machineMaterial, chan, tickMat, updateEnv, detailExt, ENV } from './material.js';
import { halos, laser } from './fx.js';
import { Chains, MODES, lash, hash } from './chain.js';
import { TUNE, budgetFor } from './tuning.js';
import { shoalAssets, Shoal, Glints, RED } from './shoal.js';
import { hullTop } from './hull.js';
import { WINDOWS } from './window.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
// shoulder, side, kind (0 grabber, 1 sensor dish, 2 lower grabber)
const ARMS = [[1.05, -0.45, 0.15, 0], [-1.05, -0.45, 0.15, 0], [-0.81, -0.66, -0.5, 1], [0.81, -0.66, -0.5, 2]];
const DISH = -1; // the side the sensor dish hangs on
const L1 = 1.4, L2 = 1.4, FINGERS = 3;

// Link silhouette: [t, radius] within one link.
const LINKS = { 1: [[0, 1]], 2: [[0.25, 1.0, 0.3], [0.95, 0.78, -0.4]], 3: [[0.05, 0.8, 0.0], [0.24, 1.0, 0.4], [0.76, 0.98, -0.4]] };

function layout(M, B, reach = 1) {
  const roots = M.meta.roots, n = Math.min(B.arms, roots.length), arms = [];
  for (let i = 0; i < n; i++) {
    const r = roots[Math.floor(i * roots.length / n)], inner = r[6] < 1, h = hash(i * 3.1 + 0.5), h2 = hash(i * 1.7 + 9);
    const kind = inner ? (i % 3 === 0 ? 'tipfeel' : 'tipspike') : i % 2 ? 'tipclaw' : i % 4 ? 'tipfeel' : 'tipspike';
    const len = TUNE.lengthM * reach * (inner ? 1.0 + 0.35 * h : 0.7 + 0.4 * h);
    arms.push({ root: r.slice(0, 3), dir: r.slice(3, 6), len, radius: TUNE.radiusM * r[6] * (0.9 + 0.25 * h2) * (n < 14 ? 1.1 : 1), inner, kind });
  }
  return arms;
}
const taper = (r, kind) => u => r * (1.1 - 0.2 * u - (kind === 'tipclaw' ? 0.2 : 0.45) * u * u * u);

function build(M, B, level, reach = 1) {
  const sfx = level ? '_1' : '', P = n => M.parts[n + sfx] || M.parts[n];
  // The full model casts its shadow from the reduced one, on the same bones.
  const rb = new RigBuilder(), tb = new RigBuilder(), sb = level ? null : new RigBuilder();
  const part = (n, b, m) => { sb?.part(M.parts[n + '_1'], b, m); return rb.part(P(n), b, m); };
  const head = rb.bone(); part('head', head);
  const arms = ARMS.map(([x, y, z, kind]) => {
    const s = kind ? 0.85 : 1, S = new THREE.Matrix4().makeScale(s, s, s), T = new THREE.Matrix4().makeScale(s * 1.2, s * 1.2, s);
    const a = { sh: V3(x, y, z), side: Math.sign(x), kind, s, up: part('upper', rb.bone(), T), fo: part('fore', rb.bone(), T), wr: rb.bone(), f: [] };
    if (kind === 1) part('dish', a.wr);
    else {
      part('wrist', a.wr, S);
      for (let i = 0; i < FINGERS; i++) a.f.push([part('finger0', rb.bone(), S), part('finger1', rb.bone(), S)]);
    }
    return a;
  });
  const tents = layout(M, B, reach);
  for (const [i, t] of tents.entries()) {
    t.bone = rb.bone(B.nodes); t.tip = rb.bone();
    const rad = taper(t.radius, t.kind), end = rad(1);
    rb.part(P(t.kind), t.tip, new THREE.Matrix4().makeScale(end / 0.1, end / 0.1, end / 0.1));
    const links = Math.round(t.len / (t.radius * (B.rings > 2 ? TUNE.linkPitch : B.rings > 1 ? 1.25 : 2.5)));
    tb.raw(tube({ len: t.len, nodes: B.nodes, bone: t.bone, sides: B.sides, radius: rad, links, profile: LINKS[B.rings], tile: B.rings > 1 ? 4 : 2, twist: i, aux: [48 + 2, Math.floor(hash(i) * 255), t.inner ? 60 : i % 3 === 1 ? 40 : 127, 255] }));
    sb?.raw(tube({ len: t.len, nodes: B.nodes, bone: t.bone, sides: 4, radius: rad, links: B.nodes }));
  }
  tb.bones = rb.bones; if (sb) sb.bones = rb.bones;
  const body = rb.build(), tent = tb.build(), shade = sb?.build();
  return { body, tent, shade, head, arms, tents, bones: rb.bones, dispose() { body.dispose(); tent.dispose(); shade?.dispose(); } };
}

// Where each wrist goes, per pose, for the right-hand side: [x, y, z] and the elbow's pole.
function wristGoal(a, mode, t, i, out, pole) {
  const s = a.side, w = Math.sin(t * 1.3 + i * 1.9), w2 = Math.sin(t * 2.1 + i * 0.7), lo = a.kind ? 1 : 0;
  let grip = 0.4;
  switch (mode) {
    case 0: out.set(1.25 + lo * 0.1, -1.0 - lo * 0.4 + w * 0.08, -1.9 - lo * 0.5); pole.set(0.6, -1, 0.2); grip = 0.15; break;
    // hanging under the body like a mantis, claws forward
    case 1: out.set(1.5 + lo * 0.3, -1.9 - lo * 0.5 + w * 0.12, 1.5 - lo * 0.9 + w2 * 0.1); pole.set(1, 0.5 - lo * 0.5, -0.3); grip = 0.7 + w2 * 0.15; break;
    case 2: { const L = lash(t + i * 0.61, TUNE.lashPeriodSec * (0.9 + i * 0.13)), e = L * 0.5 + 0.5;
      out.set(lerp(2.3, 0.7, e) + lo * 0.2, lerp(0.9, -0.5, e) - lo * 0.9, lerp(0.2, 2.9, e) - lo * 0.6); pole.set(1, 0.8 - lo, -0.5); grip = 1 - smooth(0.6, 1, e) * 0.9; break; }
    case 3: { const ph = t * 1.6 + i * 1.7, st = Math.max(0, Math.sin(ph));
      out.set(1.6 + lo * 0.4, -2.5 + st * 0.3, 0.9 - lo * 1.8 + Math.cos(ph) * 0.25); pole.set(1, 0.6, 0); grip = 0.6; break; }
    default: out.set(2.2, -0.9, 0.6 - lo); pole.set(1, 0.1, 0); grip = 0.3;
  }
  out.x *= s; pole.x *= s; return grip;
}

// Searching: the dish held out ahead on its side, the grabbers probing low.
function scanGoal(a, t, out, pole) {
  const w = Math.sin(t * 0.7 + a.i * 1.9), w2 = Math.sin(t * 1.1 + a.i * 0.7);
  if (a.kind === 1) { out.set(2.4 + w * 0.1, -0.4 + w2 * 0.12, 1.4); pole.set(0.6, -1, -0.5); }
  else if (a.side === DISH) { out.set(1.0, -1.9 + w * 0.15, 1.5 + w2 * 0.2); pole.set(0.8, -0.2, -0.8); }
  else if (a.kind === 0) { out.set(1.2 + w * 0.15, -2.0, 1.3 + w2 * 0.25); pole.set(0.7, 0.2, -0.8); }
  else { out.set(1.3, -1.6 + w * 0.15, -1.6); pole.set(0.8, -0.5, -0.5); }
  out.x *= a.side; pole.x *= a.side; return 0.6 + w2 * 0.25;
}

const live = new Set();
export const sentinels = live;

export async function sentinel(V, p) {
  const o = opts(p), R = V.R, B = budgetFor(R.q);
  const seed = o.seed ?? (live.size * 3.7 + 1);
  // Count the detailed machines of this set, including those still loading.
  let heroes = 0; for (const s of live) if (s.level < 2 && s.home === V.root && (s.root ? s.root.parent || !s.seen : true)) heroes++;
  // The cheap version, unless it is one of the few a scene shows up close.
  let level = B.level;
  if (o.lod) level = heroes < B.heroes && o.lod === 1 && (o.scale ?? 1) < 1 ? 1 : 2;
  else if (level === 0 && heroes >= B.heroes) level = 1;
  else if (level === 1 && heroes > B.heroes + 1) level = 2;
  if (o.hero) level = Math.min(B.level, 1);
  if (level === 2) return cheap(V, o, B, seed);
  const me = { root: null, level, home: V.root, seen: false }; live.add(me);
  try { return await hero(V, o, B, seed, level, me); } catch (e) { live.delete(me); throw e; }
}

function frameOf(V, root, o) {
  const body = new THREE.Group(); root.add(body); body.scale.setScalar(o.scale || 1); root.name = 'sentinel';
  const tip = new THREE.Object3D(); tip.name = 'laserTip'; body.add(tip);
  root.userData.body = body; root.userData.laserTip = tip;
  return { body, tip };
}

// Surface under a world point: the ship's hull or the set's floor.
function groundFn(V) {
  const inv = new THREE.Matrix4(), v = V3(); let ship = null;
  const f = (x, y, z) => {
    if (!ship) return -Infinity;
    v.set(x, y, z).applyMatrix4(inv); const h = hullTop(v.x, v.z);
    if (h === -Infinity || h > v.y + 1) return -Infinity;
    return v.set(v.x, h, v.z).applyMatrix4(ship.matrixWorld).y;
  };
  f.sync = () => {
    ship = null;
    for (const e of V.props?.values() || []) if (e.pr.model === 'neb' && e.obj.visible) { ship = e.obj.userData.body || e.obj; break; }
    if (ship) { ship.updateWorldMatrix(true, false); inv.copy(ship.matrixWorld).invert(); }
  };
  return f;
}
function floorOf(V) {
  const d = V.g?.setDef; if (!d) return -Infinity;
  if (d.id === 'neb-cockpit') return -Infinity; // seen outside the glass
  return typeof d.floor === 'number' ? d.floor : d.floor === undefined ? 0 : -Infinity;
}

async function hero(V, o, B, seed, level, me) {
  const R = V.R, BB = level && B.level === 0 ? { ...B, arms: 12, sides: 6, rings: 1, nodes: 14 } : B;
  const [M, maps, tmaps, det] = await Promise.all([loadModel(R, 'sentinel'), loadMaps(R, 'sentinel'), loadMaps(R, 'tent_a', { repeat: true }), loadDetail(R)]);
  const indoor = (o.scale || 1) < 0.8, reach = o.length ?? (indoor ? TUNE.indoorLength : 1);
  const G = await shared(`sentinel:${level}:${BB.arms}:${BB.nodes}:${reach}`, () => build(M, BB, level, reach));
  const root = new THREE.Group(), { body, tip } = frameOf(V, root, o), scale = o.scale || 1;
  const chans = [RED.map(c => c * TUNE.eyeGain), [1, 0.05, 0.3].map(c => c * 3), RED.map(c => c * TUNE.tentGain), RED.map(c => c * TUNE.eyeGain)];
  const mat = machineMaterial({ name: 'sentinel', maps, channels: chans, flicker: 0.12, tint: [0.9, 0.9, 0.92], ...detailExt(level ? null : det, 1.6, 1, 14) });
  const tmat = machineMaterial({ name: 'tentacle', maps: tmaps, channels: chans, flicker: 0.1, wave: 0.6, tint: [0.85, 0.85, 0.88], rim: TUNE.rimGain * 0.6 });
  const rig = new Rig(G.bones);
  const bm = rig.mesh(G.body, mat, 12, [0, 0, -2]), tm = rig.mesh(G.tent, tmat, 12, [0, 0, -2]);
  bm.name = 'head'; tm.name = 'tentacles'; body.add(bm, tm);
  if (B.shadow && R.q.shadows) {
    if (G.shade) {
      body.add(asShadow(rig.mesh(G.shade, mat, 12, [0, 0, -2])));
    } else bm.castShadow = true;
  }
  const halo = halos(M.meta.eyes.filter(e => e[3] > 0.05).map(e => [e[0] + e[4] * 0.1, e[1] + e[5] * 0.1, e[2] + e[6] * 0.1, e[3] * 3.6, RED[0], RED[1], RED[2], e[4], e[5], e[6]]), { k: TUNE.haloGain, min: 0.006 });
  body.add(halo);

  const C = new Chains(G.tents, BB.nodes, seed), ground = groundFn(V); C.ground = ground;
  const win = WINDOWS[V.g?.setId] || null;
  if (win) { C.wall = win.glass + 1.2; C.keep = 1.3; }
  const eye = V3(...(win?.eye || [0, 0, 0])), wpos = V3(), wdir = V3(), dishAt = V3(), qi = new THREE.Quaternion();
  let scan = 0, turn = 0, pull = 0;
  const loc = new Float32Array(BB.nodes * 3);
  const arms = G.arms.map((a, i) => ({ ...a, i, sp: new Spring3(TUNE.armSpringHz * (0.85 + 0.3 * hash(i + seed)), TUNE.armDamping), grip: 0.4 }));
  const lp = V3(...(M.meta.marks.laser || [0, -1.6, 0.4]));
  let beam = null;
  const st = { mode: 'swim', speed: 1, eyes: 1, laser: 0, reach: 1.2, target: null, scan: null };
  const w = [1, 0, 0, 0, 0]; let ey = 1, t = seed * 1.37, shock = 0, wasDead = false, lz = 0;
  Object.assign(me, { root, st, C, staged: false, fresh: true, dish: out => body.localToWorld(out.copy(dishAt)) });
  const goal = V3(), pole = V3(), g2 = V3(), p2 = V3(), mid = V3(), end = V3(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4(), m4 = new THREE.Matrix4();
  const a3 = V3(), b3 = V3(), n3 = V3(), tl = V3(), q = new THREE.Quaternion();

  const tick = (dt, snap, prop) => {
    if (root.parent) me.seen = true;
    if (!root.visible && !snap) { if (beam) { beam.set(false); } C.ready = false; me.fresh = true; return; }
    if (!C.ready && root.parent) snap = true;
    updateEnv(R);
    const mi = Math.max(0, MODES.indexOf(st.mode)), dead = mi === 4;
    const k = snap ? 1 : 1 - Math.exp(-(dead ? TUNE.blendDeadPerSec : TUNE.blendPerSec) * dt);
    for (let i = 0; i < 5; i++) w[i] += ((i === mi ? 1 : 0) - w[i]) * k;
    t += dt * (0.5 + 0.5 * clamp(st.speed, 0, 2.5));
    if (dead && !wasDead && !snap) shock = 1; wasDead = dead; shock = snap ? 0 : Math.max(0, shock - dt * 1.8);

    // body: breathing, banking into turns, a lunge with each attack
    const alive = 1 - w[4];
    body.position.set(0, Math.sin(t * 1.3) * TUNE.bobM * alive * scale, 0);
    q.copy(root.quaternion).invert(); a3.set(C.vel[0], C.vel[1], C.vel[2]).applyQuaternion(q);
    const lunge = w[2] * lash(t, TUNE.lashPeriodSec) * 0.12;
    body.position.z = lunge * scale;
    // crawlers hold their bodies nearly level however steeply they were aimed
    b3.set(0, 0, 1).applyQuaternion(root.quaternion); const level = Math.asin(clamp(b3.y, -1, 1)) * TUNE.crawlLevel * w[3];
    body.rotation.set(level + clamp(-a3.y * 0.01, -TUNE.leanRad, TUNE.leanRad) * alive + Math.sin(t * 0.9) * 0.02 * alive + lunge * 0.3, Math.sin(t * 0.7 + 1) * 0.03 * alive, clamp(-a3.x * 0.02, -0.25, 0.25) * alive + Math.sin(t * 1.1) * 0.015 * alive);

    // searching: outside a window unless told otherwise
    const auto = st.scan == null && !!win; me.staged = auto;
    let wantScan = st.scan == null ? (auto ? 1 : 0) : clamp(+st.scan || 0), wantTurn = 0, wantPull = 0;
    if (auto) {
      wdir.subVectors(eye, root.position); const d = wdir.length() || 1; wdir.divideScalar(d);
      const facing = b3.dot(wdir);
      wantScan = smooth(-0.2, 0.5, facing) * smooth(30, 14, d);
      // turn the head aside so the flank and the dish show; square up when alarmed
      wantTurn = DISH * TUNE.scanTurnRad * wantScan * (1 - 0.6 * w[1]) * (1 + 0.15 * Math.sin(t * 0.5));
      // come close enough to the glass to fill the view, whatever lens watches
      const fov = (V.g?.cam?.fov || 55) * Math.PI / 180, near = Math.max(TUNE.scanNearM, 2.5 * scale / (TUNE.scanFill * 2 * Math.tan(fov / 2)));
      const over = Math.max(0, d - near); wantPull = 0.85 * over * over / (over + 0.6) * (1 - smooth(4, 14, over)) * wantScan;
    }
    const ks = snap ? 1 : 1 - Math.exp(-TUNE.scanPerSec * dt);
    scan += (wantScan - scan) * ks; turn += (wantTurn - turn) * ks; pull += (wantPull - pull) * (snap ? 1 : 1 - Math.exp(-3 * dt));
    C.scan = scan;
    if (auto && (Math.abs(turn) > 1e-3 || pull > 1e-3)) {
      qi.copy(root.quaternion).invert();
      // shift aside so head and dish share the frame
      wpos.copy(wdir).multiplyScalar(pull); wpos.x += wdir.z * -DISH * 0.9 * scan; wpos.z -= wdir.x * -DISH * 0.9 * scan; wpos.y += 0.1 * scan;
      body.position.add(wpos.applyQuaternion(qi));
      // yaw about the world's up
      q.setFromAxisAngle(UP, turn); body.quaternion.premultiply(q.premultiply(qi).multiply(root.quaternion));
    }

    // light
    const want = dead ? 0 : st.eyes; ey = snap ? want : damp(ey, want, dead ? TUNE.eyesDiePerSec : TUNE.eyesPerSec, dt);
    const sput = dead && ey > 0.02 ? (hash(Math.floor(t * 24)) > 0.4 ? 1 : 0.2) : 1;
    const fl = ey * sput * (0.93 + 0.07 * Math.sin(t * 9));
    lz = snap ? st.laser : damp(lz, dead ? 0 : st.laser, 12, dt);
    chan(mat, 0, fl * (indoor ? 1.2 : 1)); chan(mat, 1, fl * (0.25 + lz * 2)); chan(mat, 3, fl * (0.3 + scan)); chan(tmat, 2, fl);
    for (const m of [mat, tmat]) { tickMat(m, t); m.userData.U.uMisc.value.z = shock * (V.settings?.flash ?? 1); }
    halo.material.uniforms.uK.value = TUNE.haloGain * fl * (indoor ? 2.4 : 1) * (1 + 0.5 * scan); halo.material.uniforms.uT.value = t; halo.visible = fl > 0.01;

    if (!root.parent && !snap) return;
    root.updateWorldMatrix(true, false); body.updateMatrixWorld(true);
    if (win) {
      // a cold key from high on the side the head turns to
      wpos.set(DISH * 0.55, 0.75, 0.35).normalize();
      for (const m of [mat, tmat]) {
        const U = m.userData.U, e = ENV.uExpo.value * TUNE.scanLight * (m === tmat ? 0.4 : 1);
        U.uRig.value.set(auto ? 1 : 0, 0.5, 0.9, 0); U.uRigD.value.set(wpos.x, wpos.y, wpos.z, 0.35); U.uRigC.value.setRGB(0.4 * e, 0.8 * e, 1.0 * e);
      }
    } else if (indoor) {
      // targets inside the ship must read against the clutter
      for (const m of [mat, tmat]) {
        const U = m.userData.U, e = ENV.uExpo.value * TUNE.indoorLight * (m === tmat ? 0.5 : 1) * (0.25 + 0.75 * alive);
        U.uRig.value.set(1, 1, 0, 0); U.uRigD.value.set(-0.45, 0.75, 0.5, 0.6); U.uRigC.value.setRGB(0.6 * e, 0.8 * e, 1.0 * e);
      }
    }

    // tentacles
    ground.sync(); C.floor = floorOf(V); C.cam = R.camera.position; C.speed = st.speed; C.reach = st.target || prop?.sq?.look || null;
    if (mi === 2 && C.reach && !st.target && Math.hypot(C.reach[0] - root.position.x, C.reach[1] - root.position.y, C.reach[2] - root.position.z) > 12 * scale) C.reach = null;
    C.setMode(MODES[mi], snap);
    if (snap) { if (root.parent) C.reset(body.matrixWorld.elements); else { C.reset(body.matrixWorld.elements); C.ready = false; } }
    else C.update(dt, body.matrixWorld.elements);
    for (let i = 0; i < G.tents.length; i++) {
      const T = G.tents[i]; C.local(i, loc); rig.path(T.bone, loc, BB.nodes, [T.dir[0], T.dir[1], 0.3]);
      rig.m.copyWithin(T.tip * 16, (T.bone + BB.nodes - 1) * 16, (T.bone + BB.nodes) * 16);
    }

    // grabbers
    if (C.reach) body.worldToLocal(tl.fromArray(C.reach));
    for (const a of arms) {
      goal.set(0, 0, 0); pole.set(0, 0, 0); let grip = 0, tot = 0;
      for (let m = 0; m < 5; m++) { if (w[m] < 0.01) continue; grip += wristGoal(a, m, t, a.i, g2, p2) * w[m]; goal.addScaledVector(g2, w[m]); pole.addScaledVector(p2, w[m]); tot += w[m]; }
      goal.divideScalar(tot); grip /= tot;
      // the dish stays folded away until the machine searches
      const sk = a.kind === 1 ? Math.max(scan, 0) * alive : scan * w[0];
      if (a.kind === 1) { grip = wristGoal(a, dead ? 4 : 0, t, a.i, goal, pole); }
      if (sk > 0.01) { const g = scanGoal(a, t, g2, p2); goal.lerp(g2, sk); pole.lerp(p2, sk); grip = lerp(grip, g, sk); }
      if (C.reach && w[2] > 0.05) { g2.subVectors(tl, a.sh); const d = g2.length(); if (d < 6) goal.lerp(g2.multiplyScalar(Math.min(d, 2.6) / d).add(a.sh), 0.35 * w[2] * Math.max(0, lash(t + a.i * 0.61))); }
      if (snap) { a.sp.snap(goal); a.grip = grip; } else if (dt > 0) { a.sp.step(goal, dt); a.grip = damp(a.grip, grip, 10, dt); }
      const l1 = L1 * a.s, l2 = L2 * a.s;
      ik(a.sh, a.sp.x, l1, l2, pole, mid, end);
      rig.set(a.up, aim(m1, a.sh, mid, pole)); rig.set(a.fo, aim(m2, mid, end, pole));
      // the wrist turns in toward the line of sight
      a3.subVectors(end, mid).normalize(); b3.set(-a.side * 0.5, -0.2, 1).normalize(); a3.lerp(b3, 0.5 * (w[1] + w[2])).normalize();
      if (a.kind === 1) {
        if (auto) body.worldToLocal(b3.copy(eye)).sub(end).normalize(); else b3.set(0, 0, 1);
        b3.x += Math.sin(t * 0.8) * 0.25; b3.y += Math.sin(t * 0.6) * 0.15; a3.lerp(b3.normalize(), 0.9 * sk).normalize();
        dishAt.copy(end).addScaledVector(a3, 0.4);
      }
      aim(m3, end, b3.add(end), UP, a.kind === 1 ? lerp(0.45, 1.2, smooth(0, 1, sk)) : 1); if (a.kind === 1) m3.multiply(m4.makeRotationZ(t * 0.5));
      rig.set(a.wr, m3);
      a.f.forEach(([f0, f1], j) => {
        const open = a.grip + Math.sin(t * 3 + j * 2 + a.i) * 0.06;
        m1.makeRotationZ(j * Math.PI * 2 / FINGERS + 0.5).premultiply(m3);
        const fs = a.s;
        m1.multiply(m4.makeTranslation(0, 0.12 * fs, 0.2 * fs)).multiply(m4.makeRotationX(0.35 - open * 1.0));
        rig.set(f0, m1);
        m2.multiplyMatrices(m1, m4.makeTranslation(0, 0.03 * fs, 0.36 * fs)).multiply(m4.makeRotationX(0.9 - open * 1.1));
        rig.set(f1, m2);
      });
    }

    // laser
    const on = lz > 0.02 && ey > 0.1;
    a3.copy(lp).applyMatrix4(body.matrixWorld);
    if (st.target) b3.fromArray(st.target);
    else {
      b3.set(lp.x + Math.sin(t * 1.5) * 0.12 * st.reach, lp.y - st.reach, lp.z + Math.cos(t * 1.1) * 0.1).applyMatrix4(body.matrixWorld);
      // meet the hull when it is near where the beam was meant to end, cutting mostly downward
      n3.set(b3.x - a3.x, 0, b3.z - a3.z).multiplyScalar(0.5).add(a3);
      const gy = ground(n3.x, a3.y, n3.z); if (gy > -Infinity && Math.abs(gy - b3.y) < 3 * scale && gy < a3.y) b3.set(n3.x, gy + 0.05, n3.z);
    }
    tip.position.copy(body.worldToLocal(n3.copy(b3)));
    if (on && !beam) { beam = laser(R, B.sparks); (V.root || root.parent || root).add(beam.mesh); }
    if (beam) { n3.subVectors(a3, b3).normalize().lerp(UP, 0.6).normalize(); beam.set(on && root.visible, a3, b3, n3, t, Math.min(1, lz), scale * TUNE.laserScale); }
  };
  wire(V, root, st, tick, o, () => { live.delete(me); rig.dispose(); mat.dispose(); tmat.dispose(); halo.geometry.dispose(); halo.material.dispose(); beam?.dispose(); });
  return root;
}

// ------------------------------------------------------------------ the cheap version
// All cheap Sentinels of a set share one instanced draw.
const pools = new Map();
function poolFor(V, A, indoor) {
  const home = V.root || V.scene, key = indoor ? 'in' : 'out';
  let set = pools.get(home); if (!set) pools.set(home, set = {});
  if (set[key]) return set[key];
  const P = { home, list: new Set(), time: { value: 0 }, stamp: -1 };
  P.shoal = new Shoal(A, budgetFor(V.R.q).level && !indoor ? 1 : (V.R.q.detail ?? 2) === 0 ? 1 : 0, 64, { time: P.time, len: indoor ? TUNE.indoorLength : 1 }); home.add(P.shoal.mesh);
  if (indoor) {
    P.eyes = new Glints(64, false); P.eyes.U.uK.value = 1.0; home.add(P.eyes.mesh);
    const U = P.shoal.mat.userData.U; U.uRig.value.set(1, 1, 0, 0); U.uRigD.value.set(-0.45, 0.75, 0.5, 0.5);
  }
  P.flush = () => {
    if (!home.parent) return;
    for (const s of P.list) s.emit(P.shoal);
    if (indoor) { const e = ENV.uExpo.value * TUNE.indoorLight * 0.8; P.shoal.mat.userData.U.uRigC.value.setRGB(0.6 * e, 0.8 * e, e); }
    P.shoal.flush(); P.eyes?.flush();
  };
  P.off = V.R.onBeforeRender?.(() => P.flush());
  P.dispose = () => { P.off?.(); P.shoal.dispose(); P.eyes?.dispose(); delete set[key]; };
  V.R.onDispose?.(P.dispose); set[key] = P;
  return P;
}

async function cheap(V, o, B, seed) {
  const R = V.R, A = await shoalAssets(R), root = new THREE.Group(), { body, tip } = frameOf(V, root, o), scale = o.scale || 1;
  const st = { mode: 'swim', speed: 1, eyes: 1, laser: 0, reach: 1.2, target: null, scan: null };
  const lp = V3(...(A.M.meta.marks.laser || [0, -1.6, 0.4]));
  let open = 0, att = 0, dead = 0, ey = 1, t = seed, beam = null;
  const pos = V3(), q = new THREE.Quaternion(), sc = V3(), a3 = V3(), b3 = V3();
  const P = poolFor(V, A, scale < 0.8);
  const me = { root, level: 2, st, emit(S) {
    if (!root.parent || !root.visible) return;
    body.updateWorldMatrix(true, false); body.matrixWorld.decompose(pos, q, sc);
    S.push(pos.x, pos.y, pos.z, sc.x, q.x, q.y, q.z, q.w, seed, open, dead, ey, 0, 0, att, dead > 0.5 ? 0 : 1);
    if (P.eyes && ey > 0.01) { a3.set(0, 0, 1).applyQuaternion(q); P.eyes.push(pos.x, pos.y, pos.z, sc.x * 0.7, a3.x, a3.y, a3.z, ey); }
  } };
  P.list.add(me); live.add(me);
  const tick = (dt, snap) => {
    updateEnv(R);
    const k = snap ? 1 : 1 - Math.exp(-TUNE.blendPerSec * dt), m = st.mode;
    open += ((m === 'open' || m === 'crawl' ? 1 : 0) - open) * k; att += ((m === 'attack' ? 1 : 0) - att) * k; dead += ((m === 'dead' ? 1 : 0) - dead) * k;
    const want = m === 'dead' ? 0 : st.eyes; ey = snap ? want : damp(ey, want, m === 'dead' ? TUNE.eyesDiePerSec : TUNE.eyesPerSec, dt);
    t += dt; if (P.stamp !== V.g?.time || !V.g) { P.stamp = V.g?.time; P.time.value += dt; tickMat(P.shoal.mat, P.time.value); }
    tip.position.set(lp.x, lp.y - st.reach, lp.z);
    const on = st.laser > 0.01 && ey > 0.1 && root.visible;
    if (on && !beam) { beam = laser(R, Math.min(16, B.sparks)); (V.root || root).add(beam.mesh); }
    if (beam) { body.updateWorldMatrix(true, false); a3.copy(lp).applyMatrix4(body.matrixWorld); if (st.target) b3.fromArray(st.target); else b3.copy(tip.position).applyMatrix4(body.matrixWorld); beam.set(on, a3, b3, UP, t, st.laser, scale); }
    if (!R.onBeforeRender) P.flush();
  };
  wire(V, root, st, tick, o, () => { P.list.delete(me); live.delete(me); beam?.dispose(); });
  return root;
}
