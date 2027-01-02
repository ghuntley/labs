// The Strangers assembled in their hundreds.
import * as THREE from '../vendor/three.js';
import { rng, clamp, smooth } from '../core/util.js';
import { TUNE } from './tuning.js';
import { Swarm, STRIDE, lensScale } from './batch.js';
import { crowdMaterial, contactShadows } from './material.js';

const T = TUNE.ranks, f = v => (+v).toFixed(4);

// The point most of the ranks face: least squares over their lines of sight.
export function focusOf(list) {
  let a = 0, b = 0, c = 0, x = 0, z = 0, y = 0, low = Infinity;
  for (const p of list) {
    const dx = Math.sin(p[3] || 0), dz = Math.cos(p[3] || 0), m00 = 1 - dx * dx, m01 = -dx * dz, m11 = 1 - dz * dz;
    a += m00; b += m01; c += m11; x += m00 * p[0] + m01 * p[2]; z += m01 * p[0] + m11 * p[2]; y += p[1]; low = Math.min(low, p[1]);
  }
  const det = a * c - b * b;
  if (list.length < 3 || det < 0.02 * (a + c) * (a + c)) return null;
  const fx = (c * x - b * z) / det, fz = (a * z - b * x) / det;
  // most must be looking toward it
  let ok = 0; for (const p of list) if ((fx - p[0]) * Math.sin(p[3] || 0) + (fz - p[2]) * Math.cos(p[3] || 0) > 0) ok++;
  return ok > list.length * 0.6 ? [fx, low + 1.2, fz] : null;
}

// How hemmed in each place is: [ahead, beside].
export function enclosure(list, reach = 1.8) {
  const near = cells(list, reach);
  return list.map((p, i) => {
    const fx = Math.sin(p[3] || 0), fz = Math.cos(p[3] || 0);
    let front = 0, side = 0;
    near(p, j => {
      if (j === i) return; const q = list[j], dx = q[0] - p[0], dz = q[2] - p[2], dy = q[1] - p[1], d = Math.hypot(dx, dz);
      if (d > reach || d < 1e-3 || Math.abs(dy) > 1.2) return;
      const w = 1 - d / reach, al = (dx * fx + dz * fz) / d;
      // someone ahead and lower hides less
      if (al > 0.5) front += w * al * clamp(1 + dy * 1.2, 0.2, 1.3); else if (al > -0.5) side += w;
    });
    return [clamp(front * 2.2, 0, 1), clamp(side * 1.3, 0, 1)];
  });
}

// Lays out who stands where.
export function arrange(list, P, level, o = {}) {
  const r = rng(o.seed ?? 5), keep = o.keep ?? T.keep[level], kinds = Math.min(P.figs.length, o.kinds || T.kinds[level] || 1);
  list = list.filter(p => p && Number.isFinite(p[0] + p[1] + p[2]));
  const focus = o.focus || focusOf(list), out = [], gap = spacing(list);
  list.forEach((p, i) => {
    const roll = r(), q = { seed: r() };
    if (roll > keep) return;
    const yaw0 = p[3] || 0, fx = Math.sin(yaw0), fz = Math.cos(yaw0), j = o.jitter ?? 1;
    // nobody stands quite on the mark: more play along the row than across it, and whole stretches lean together
    const drift = Math.sin(p[0] * 0.9 + p[1] * 2.3) * Math.cos(p[2] * 0.8 - p[1] * 1.7);
    const side = ((r() - 0.5) * 2 * T.jitterSide + drift * T.driftSide) * Math.min(gap[i], 1.2) * j, fore = (r() - 0.5) * 2 * T.jitterM * j;
    q.x = p[0] + fz * side + fx * fore; q.z = p[2] - fx * side + fz * fore; q.y = p[1];
    q.yaw = yaw0 + ((r() - 0.5) * 2 + (r() < 0.12 ? (r() - 0.5) * 3 : 0)) * T.jitterRad * j;
    q.fig = Math.floor(r() * kinds); const F = P.figs[q.fig];
    q.h = F.scale * (1 + (r() + r() - 1) * T.heightVar * 1.3); q.w = q.h * (1 + (r() - 0.5) * 2 * T.girthVar);
    q.ly = (r() - 0.5) * 2 * T.lookRad * (r() < 0.25 ? 1.8 : 0.6); q.lp = (r() - 0.5) * 0.14; q.far = 0;
    if (focus) {
      const dx = focus[0] - q.x, dz = focus[2] - q.z; q.far = Math.hypot(dx, dz);
      let to = Math.atan2(dx, dz) - q.yaw; to = Math.atan2(Math.sin(to), Math.cos(to));
      q.ly += clamp(to, -0.7, 0.7) * 0.85; q.lp += clamp(Math.atan2(q.y + 1.65 - focus[1], Math.max(q.far, 2)) * 0.7, -0.15, T.lookDownMax);
    }
    // light lies over the ranks in broad uneven patches
    const s = 6.283 / T.patchM, patch = 0.5 + 0.28 * Math.sin(q.x * s + q.y * 0.5 + 1.3) + 0.22 * Math.sin(q.z * s * 0.8 - q.x * s * 0.45 + q.y * 0.35);
    q.light = 1 + T.vary * ((patch - 0.5) * 1.7 + (r() - 0.5) * 0.6);
    q.delay = r(); q.key = (r() - 0.5) * 1.6; q.room = 1;
    out.push(q);
  });
  const enc = enclosure(out.map(q => [q.x, q.y, q.z, q.yaw]));
  let maxFar = 1; for (const q of out) maxFar = Math.max(maxFar, q.far);
  // the bow runs outward from the middle, nearly as one
  out.forEach((q, i) => { q.front = enc[i][0]; q.side = enc[i][1]; q.delay = focus ? 0.65 * (q.far / maxFar) + 0.35 * q.delay : q.delay; });
  return { list: out, focus };
}

function cells(list, cell) {
  const grid = new Map(), key = (i, j) => (i + 4096) * 8192 + j + 4096;
  list.forEach((p, i) => { const k = key(Math.floor(p[0] / cell), Math.floor(p[2] / cell)); let c = grid.get(k); if (!c) grid.set(k, (c = [])); c.push(i); });
  return (p, fn) => { const ci = Math.floor(p[0] / cell), cj = Math.floor(p[2] / cell); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const c = grid.get(key(ci + u, cj + v)); if (c) for (const j of c) fn(j); } };
}

// Distance from each place to its nearest neighbour.
export function spacing(list) {
  const near = cells(list, 1.5);
  return list.map((p, i) => { let d = 1.5; near(p, j => { if (j === i) return; const q = list[j]; if (Math.abs(q[1] - p[1]) < 0.4) d = Math.min(d, Math.hypot(q[0] - p[0], q[2] - p[2])); }); return d; });
}

// Reads the lamps of the room: from which side each head is lit, and how brightly compared with the rest.
export function survey(R, folk, root) {
  const lamps = (R.lights?.list || []).filter(L => L.obj && L.obj.intensity > 0 && !L.flash && !L.dynamic && !L.fill && L.obj.visible !== false && (L.obj.distance || 0) > 6);
  if (!lamps.length || !folk.length) return false;
  const inv = root ? root.matrixWorld.clone().invert() : new THREE.Matrix4(), v = new THREE.Vector3();
  const ls = lamps.map(L => { L.obj.updateWorldMatrix(true, false); v.setFromMatrixPosition(L.obj.matrixWorld); const w = v.clone(); v.applyMatrix4(inv); return { L, w, p: v.clone(), I: L.i || L.obj.intensity, r: L.obj.distance }; });
  const E = new Float32Array(folk.length), wp = new THREE.Vector3();
  folk.forEach((q, i) => {
    let e = 0, dx = 0, dz = 0; wp.set(q.x, q.y + 1.6, q.z); if (root) wp.applyMatrix4(root.matrixWorld);
    for (const l of ls) {
      const x = l.p.x - q.x, y = l.p.y - q.y - 1.6, z = l.p.z - q.z, d = Math.hypot(x, y, z); if (d > l.r * 1.3) continue;
      const k = l.I / (d * d + 4) * (1 - smooth((d - l.r * 0.6) / (l.r * 0.7)));
      e += k; const h = Math.hypot(x, z) || 1; dx += (x / h) * k; dz += (z / h) * k;
    }
    E[i] = e;
    if (e > 0 && Math.hypot(dx, dz) > e * 0.15) { let a = Math.atan2(dx, dz) - q.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); q.key = clamp(a, -1.5, 1.5) * 0.7 + q.key * 0.3; }
  });
  const sorted = Float32Array.from(E).sort(), mid = sorted[sorted.length >> 1] || 1e-3;
  folk.forEach((q, i) => { q.room = clamp(Math.sqrt((E[i] + mid * 0.1) / (mid * 1.1)), 0.6, 1.5); });
  return true;
}

function mode(P) {
  const nf = P.figs.length;
  return {
    fig: 'iC.x',
    vpars: `
uniform float uBow; uniform float uCrT; uniform float uMove; uniform vec3 uPivot[${nf}]; uniform vec2 uClip[${nf}]; uniform vec4 uEye;
float crHash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
vec2 crGaze(float seed, float k) { return vec2(crHash(seed * 91.7 + k) - 0.5, (crHash(seed * 17.3 + k * 1.7) - 0.5) * 0.4) * 2.0 * ${f(T.lookShiftRad)}; }
void crInstance(out CrI I) {
  int fig = int(iC.x + 0.5); vec2 clip = uClip[fig];
  I.pos = iA.xyz; I.yaw = iA.w; I.scl = iB.xy;
  float b = clamp(uBow * ${f(1 + T.bowSpread)} - iC.y * ${f(T.bowSpread)}, 0.0, 1.0);
  float fr = b * (clip.y - 1.0), f0 = min(floor(fr), clip.y - 2.0);
  I.f0 = int(clip.x + f0 + 0.5); I.f1 = I.f0 + 1; I.ft = fr - f0; I.still = b <= 0.0;
  I.g0 = 0; I.g1 = 0; I.gt = 0.0; I.gw = 0.0;
  // now and then a head turns, slowly, and holds
  float t = uCrT / ${f(T.lookEverySec)} + iB.w * 7.0, k = floor(t), e = smoothstep(0.0, ${f(T.lookTurnSec / T.lookEverySec)}, t - k);
  vec2 g = mix(crGaze(iB.w, k), crGaze(iB.w, k + 1.0), e) * uMove * step(0.45, fract(iB.w * 13.7));
  I.look = (iD.xy + g) * (1.0 - smoothstep(0.0, 0.6, b));
  I.pivot = uPivot[fig];
  // far off, skulls grow a touch so that they still read
  I.grow = 1.0 + ${f(T.farHead)} * smoothstep(${f(T.farHeadM[0])}, ${f(T.farHeadM[1])}, distance(iA.xyz, uEye.xyz) * uEye.w);
  float ph = uCrT * ${f(T.swayHz * 6.2832)} + iB.w * 40.0;
  I.sway = vec2(sin(ph), cos(ph * 0.73 + 1.0)) * ${f(T.swayRad)} * uMove;
}`,
    vary: `vCrI = vec4(iD.z, iD.w, iA.w, iC.z);`,
    fpars: `uniform vec3 uGlow; uniform vec4 uCrK; vec3 crFwd; float crH; float crOpen;`,
    color: `
crH = vCrL.y; crFwd = vec3(sin(vCrI.z), 0.0, cos(vCrI.z));
// bodies hemmed in by their neighbours lose the light below the shoulders
crOpen = 1.0 - vCrI.w * ${f(T.crowdShade)} * (1.0 - smoothstep(1.0, 1.7, crH));
cAO *= mix(0.6, 1.0, crOpen);
crRough = mix(max(crRough, ${f(T.leatherRough)}), crRough, cSkin);`,
    light: `L.color *= mix(0.4, 1.0, crOpen);`,
    post: `{
  vec3 N = inverseTransformDirection(normal, viewMatrix), V = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
  vec3 Ns = normalize(mix(inverseTransformDirection(nonPerturbedNormal, viewMatrix), N, 0.6));
  float var = vCrI.x, ao = cAO * crOpen, ka = vCrI.z + vCrI.w;
  vec3 alb = material.diffuseColor, kd = vec3(sin(ka), 0.0, cos(ka));
  float dist = length(vViewPosition), farK = smoothstep(12.0, 45.0, dist);
  // up from the floor before them
  vec3 Lu = normalize(crFwd * 0.85 + vec3(0.0, -0.7, 0.0) + kd * 0.25);
  float fall = 0.3 + 0.7 * exp(-max(crH - 0.2, 0.0) / ${f(T.upFallM)});
  float du = saturate((dot(N, Lu) + 0.2) / 1.2); du *= du;
  // down from overhead, on the side the room's own light comes from
  vec3 Lt = normalize(vec3(0.0, 1.0, 0.0) + kd * 0.75 + crFwd * 0.25);
  float dt = saturate((dot(N, Lt) + 0.1) / 1.1); dt = dt * dt * (1.0 + 0.6 * farK);
  float high = smoothstep(0.6, 1.65, crH);
  vec3 E = uGlow * var;
  vec3 up = E * fall * uCrK.x * 1.6, top = E * (0.2 + 0.8 * high) * uCrK.y * 1.7;
  reflectedLight.directDiffuse += alb * (up * du + top * dt) * ao;
  // the same lights glance off leather and skull
  float gl = 1.0 - material.roughness, pw = exp2(4.0 + 6.0 * gl);
  float nv = saturate(dot(Ns, V)), fres = 0.05 + 0.45 * pow(1.0 - nv, 5.0);
  float su = pow(saturate(dot(Ns, normalize(Lu + V))), pw) * saturate(dot(Ns, Lu) * 4.0), st = pow(saturate(dot(Ns, normalize(Lt + V))), pw) * saturate(dot(Ns, Lt) * 4.0);
  reflectedLight.directSpecular += (up * su + top * st) * (pw + 2.0) * 0.125 * fres * ao * uCrK.z * mix(1.0, 0.5, cSkin);
  // and the glow of the hall lies along the outline of the coats
  float edge = pow(1.0 - nv, 4.0);
  reflectedLight.indirectSpecular += E * edge * (1.0 - cSkin) * gl * 0.25 * ao * uCrK.z * (0.3 + 0.7 * high) * saturate(0.6 + 0.6 * Ns.y);
}`,
  };
}

// o: { glow, k, scene, parent, focus, seed, keep, kinds, jitter, light: { up, top, gloss } }
export function createRanks(R, P, list, o = {}) {
  const level = clamp(R.q?.level ?? 2, 1, 4), S = o.scene;
  const { list: folk, focus } = arrange(list, P, level, o);
  const u = { value: 0 }, glow = { value: new THREE.Color(o.glow ?? 0x58e6e0).multiplyScalar(o.k ?? 0.5) };
  const L = o.light || {};
  const U = {
    uBow: { value: 0 }, uCrT: { value: 0 }, uMove: { value: 1 }, uGlow: glow,
    uCrK: { value: new THREE.Vector4(T.upK * (L.up ?? 1), T.topK * (L.top ?? 1), T.gloss * (L.gloss ?? 1), 0) },
    uPivot: { value: P.figs.map(F => new THREE.Vector3(...(F.neck || [0, 1.62, 0.03]))) },
    uClip: { value: P.figs.map(F => new THREE.Vector2(F.clips.bow.s, F.clips.bow.n)) }, uEye: { value: new THREE.Vector4(0, 0, 0, 1) },
  };
  const M = mode(P), nl = P.figs[0].lods.length;
  const spec = { at: T.lodM[level], max: T.lodMax[level], tris: o.tris || T.tris[level], cost: P.figs[0].lods.map(l => l.tris), first: T.lodMax[level][0] ? 0 : 1 };
  const tierOf = l => (l < 2 ? 0 : 1);
  const sw = new Swarm(R, P, {
    n: folk.length, fig: Uint8Array.from(folk, q => q.fig), spec, fade: !!R.taa, pullFrom: T.pullFrom,
    matKey: (kind, l) => kind + tierOf(l),
    material: (kind, l, pull) => crowdMaterial(R, P, { key: 'ranks' + tierOf(l), pull, mode: M, uniforms: U, infl: l < 2 ? 3 : 2, fade: kind === 'f', cheap: l >= 2 && level < 3, alien: true, rim: T.rim, fill: T.fill }),
  });
  sw.root.name = 'ranks';
  const write = () => folk.forEach((q, i) => {
    const light = clamp(q.light * (1 + (q.room - 1) * T.roomK), 0.3, 1.8);
    sw.data.set([q.x, q.y, q.z, q.yaw, q.w, q.h, 0, q.seed, q.fig, q.delay, q.key, 0, q.ly, q.lp, light, clamp(q.front * 0.75 + q.side * 0.35, 0, 1)], i * STRIDE);
  });
  write();
  const ck = T.contact[level], shade = ck > 0 ? contactShadows(Math.min(folk.length, 400) || 1) : null;
  if (shade) sw.root.add(shade.mesh);
  (o.parent || S?.root || R.world || R.scene)?.add(sw.root);

  let time = 0, dead = false, read = 0;
  const api = {
    u, glow, root: sw.root, swarm: sw, focus, count: folk.length, light: U.uCrK.value,
    show(on) { sw.root.visible = !!on; },
    get stats() { return { ...sw.stats, count: folk.length, levels: nl }; },
    update(dt, cam = R.camera) {
      if (dead || !sw.root.visible) return;
      time += dt; U.uCrT.value = time; U.uBow.value = clamp(+u.value || 0, 0, 1);
      U.uMove.value = R.settings?.motion ?? S?.motion ?? 1;
      if (!cam) return;
      if (read < 3 && o.survey !== false) { read++; sw.root.updateWorldMatrix(true, false); if (survey(R, folk, sw.root)) { write(); read = 3; } }
      sw.update(cam, dt);
      U.uEye.value.set(sw.eye.x, sw.eye.y, sw.eye.z, lensScale(cam));
      if (shade) {
        shade.begin();
        for (let j = 0; j < sw.count; j++) {
          const q = folk[sw.order[j]], d = Math.hypot(q.x - sw.eye.x, q.y - sw.eye.y, q.z - sw.eye.z);
          if (d < T.contactM) shade.add(q.x, q.y, q.z, q.yaw, 1.0 * q.w, 0.9 * q.w, ck * (1 - smooth((d - T.contactM * 0.7) / (T.contactM * 0.3))));
        }
        shade.end();
      }
    },
    dispose() { if (dead) return; dead = true; sw.dispose(); shade?.dispose(); api.onDispose?.(); },
  };
  return api;
}
