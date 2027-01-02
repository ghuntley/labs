// The Nebuchadnezzar from outside.
import * as THREE from '../vendor/three.module.min.js';
import { loadModel, loadMaps, loadDetail, shared, opts, wire, damp, clamp, asShadow, plain, smooth } from './kit.js';
import { machineMaterial, chan, tickMat, updateEnv } from './material.js';
import { halos } from './fx.js';
import { discharge, noiseTex, SURGE } from './discharge.js';
import { hullTop } from './hull.js';
import { TUNE, budgetFor } from './tuning.js';
import { hash } from './chain.js';

const BLUE = [0.03, 0.42, 1.0];
// pad, coil, lamp, white, red, cabin
const COLS = [BLUE, [0.25, 0.5, 1.0], [1.0, 0.2, 0.03], [0.75, 0.88, 1.0], [1.0, 0.03, 0.01], [1.0, 0.62, 0.36]];
const GAINS = [TUNE.padGain, 4, 3, 5, 7, 2.0];

// Close-up plating. The baked atlas holds the broad weathering of a 40 m hull; seams, rivets and
// scratches come from a tiling layer projected in hull space onto the surfaces marked in aux.z.
const PLATING = {
  fpars: 'uniform sampler2D uDetC; uniform sampler2D uDetO; uniform vec3 uDetK;\n',
  fsurf: /* glsl */`
    vec3 dO = vec3(0.5, 0.0, 0.0), dD = vec3(0.0);
    {
      vec3 gp = vOP * uDetK.x; gp.z += floor(vAux.z * 4.0) * 0.25;
      vec3 w = abs(normalize(vON)); w *= w; w *= w; w *= w; w /= w.x + w.y + w.z;
      vec3 dx = dFdx(gp), dy = dFdy(gp);
      float f = uDetK.y * (1.0 - smoothstep(uDetK.z * 0.5, uDetK.z, length(vViewPosition))) * step(mKind, 0.5) * step(0.5, vAux.w);
      f *= smoothstep(0.4, 0.75, max(w.x, max(w.y, w.z)));
      if (f > 0.01) {
        bool sx = w.x > w.y && w.x > w.z, sy = !sx && w.y > w.z;
        vec2 um = sx ? gp.zy : sy ? gp.zx + 0.37 : gp.xy + 0.71;
        vec2 ax = sx ? dx.zy : sy ? dx.zx : dx.xy, ay = sx ? dy.zy : sy ? dy.zx : dy.xy;
        vec3 c = textureGrad(uDetC, um, ax, ay).rgb; dO = mix(dO, textureGrad(uDetO, um, ax, ay).rgb, f);
        vec2 sl = (c.xy - 0.5) * f;
        dD = sx ? vec3(0.0, sl.y, sl.x) : sy ? vec3(sl.y, 0.0, sl.x) : vec3(sl.x, sl.y, 0.0);
        diffuseColor.rgb *= max(0.2, 1.0 + (c.b - 0.5) * 1.4 * f) * (1.0 - dO.b * 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26, 0.27, 0.29), dO.g * 0.25);
      }
    }`,
  form: `roughnessFactor = clamp(roughnessFactor + (dO.r - 0.5) * 0.6 + dO.b * 0.15 - dO.g * 0.15, 0.08, 1.0);
    metalnessFactor = mix(metalnessFactor * (1.0 - dO.b * 0.4), 1.0, dO.g * 0.6); mAO *= 1.0 - dO.b * 0.35;\n`,
  fnormal: 'normal = normalize(normal + mB * dD * 1.1);\n',
};

const EXT = {
  vpars: 'varying vec3 vOP; varying vec3 vON; varying vec3 vOX; varying vec3 vOY;\n',
  vmain: 'vOP = position; vON = normal; vOX = normalMatrix * vec3(1.0, 0.0, 0.0); vOY = normalMatrix * vec3(0.0, 1.0, 0.0);\n',
  fpars: /* glsl */`varying vec3 vOP; varying vec3 vON; varying vec3 vOX; varying vec3 vOY; uniform vec4 uPow; uniform sampler2D uNoise;
${SURGE}
float mBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
// The flight deck behind the glass, traced in hull space: a lit room with consoles and two seats.
vec3 mCabin(vec3 ro, vec3 rd, vec3 e) {
  vec3 lo = vec3(-2.3, 1.2, 11.0), hi = vec3(2.3, 3.3, 16.5);
  vec3 inv = 1.0 / (rd + 1e-5);
  vec3 tf = max((lo - ro) * inv, (hi - ro) * inv);
  float t = max(min(min(tf.x, tf.y), tf.z), 0.0);
  vec3 p = ro + rd * t;
  vec3 cool = vec3(0.25, 0.6, 1.0) * e.r, warm = e;
  // light pools under two overhead lamps and spills from the consoles
  float pool = exp(-length(p - vec3(0.9, 2.6, 14.2)) * 1.1) + exp(-length(p - vec3(-0.9, 2.6, 14.2)) * 1.1);
  vec3 c = warm * (0.12 + 1.3 * pool);
  vec2 uv = t == tf.x ? p.zy : t == tf.y ? p.xz : p.xy;
  vec2 cell = floor(uv * vec2(2.2, 3.0)), cf = fract(uv * vec2(2.2, 3.0)) - 0.5;
  float hsh = mHash(cell.x * 7.0 + cell.y * 13.0);
  c *= 0.7 + 0.3 * step(0.04, 0.5 - max(abs(cf.x), abs(cf.y)));
  if (t != tf.y) {
    float scr = step(mBox(cf, vec2(0.36, 0.28)), 0.0) * step(0.7, hsh) * step(p.y, 2.7);
    c += mix(cool, warm, step(0.85, hsh)) * scr * (0.6 + 0.4 * step(0.5, fract(cf.y * 8.0))) * 0.5;
  } else if (rd.y > 0.0) c += warm * step(mBox(cf, vec2(0.3, 0.08)), 0.0) * step(0.6, hsh) * 1.5;
  else c *= 0.4;
  c *= 1.0 / (1.0 + t * 0.25);
  // seats and pilots in silhouette
  float ts = (14.3 - ro.z) * inv.z;
  if (ts > 0.0 && ts < t) {
    vec3 q = ro + rd * ts; vec2 s2 = vec2(abs(q.x) - 0.85, q.y);
    float seat = min(mBox(s2 - vec2(0.0, 1.9), vec2(0.3, 0.45)) - 0.08, length(s2 - vec2(0.0, 2.5)) - 0.14);
    c = mix(c, warm * 0.03 + cool * 0.05 * smoothstep(-0.06, 0.0, seat), smoothstep(0.02, -0.02, seat));
  }
  // the dashboard just inside the glass
  float td = (15.3 - ro.z) * inv.z;
  if (td > 0.0 && td < t) {
    vec3 q = ro + rd * td;
    if (q.y < 2.15) { vec2 g2 = floor(q.xy * vec2(14.0, 20.0)), f2 = fract(q.xy * vec2(14.0, 20.0)) - 0.5; float l = step(0.8, mHash(g2.x + g2.y * 31.0)) * step(length(f2), 0.3); c = warm * 0.05 + mix(cool, vec3(1.0, 0.3, 0.1) * e.r, step(0.92, mHash(g2.x * 3.0 + g2.y))) * l * 0.8; }
  }
  return c;
}
`,
  fsurf: 'mat3 mB; { vec3 ox = normalize(vOX), oy = normalize(vOY); mB = mat3(ox, oy, cross(ox, oy)); }\n',
  femit: /* glsl */`{
    float c = floor(vAux.y + 0.5);
    if (mKind > 1.5 && mKind < 2.5) {
      if (c < 0.5) {
        // current surges around each emitter and crackles along it
        float sg = mSurge(vOP, uLook.x);
        vec4 n = texture2D(uNoise, vOP.zy * 0.35 + vOP.x * 0.2 + vec2(uLook.x * 0.6, -uLook.x * 0.9));
        float face = saturate(dot(normal, normalize(vViewPosition)));
        float fil = pow(n.a, 5.0);
        float k = (0.45 + 1.2 * sg) * (0.6 + 0.8 * n.g) + fil * 0.8;
        totalEmissiveRadiance *= k * (0.55 + 0.7 * face) * (0.9 + 0.2 * mHash(floor(uLook.x * 16.0) + vAux.z * 50.0));
        totalEmissiveRadiance += vec3(0.6, 0.9, 1.0) * totalEmissiveRadiance.b * 0.6 * sg * pow(face, 2.0) * step(0.9, vAux.w);
      } else if (c < 1.5) {
        totalEmissiveRadiance *= 0.6 + 0.8 * (0.5 + 0.5 * sin(vOP.z * 1.2 - uLook.x * 14.0 + vOP.y * 6.0));
      } else if (c > 4.5) {
        vec3 V = normalize(vViewPosition); float face = saturate(dot(normal, V));
        vec3 e = totalEmissiveRadiance;
        float fr = 0.04 + 0.96 * pow(1.0 - face, 5.0);
        vec3 inside = vAux.w > 0.6 ? mCabin(vOP, transpose(mB) * -V, e) : e * (0.5 + vMUv.x);
        float rimd = min(min(vMUv.x, 1.0 - vMUv.x), min(vMUv.y, 1.0 - vMUv.y));
        vec3 Rw = inverseTransformDirection(reflect(-V, normal), viewMatrix);
        totalEmissiveRadiance = inside * (1.0 - fr) * (0.5 + 0.5 * smoothstep(0.0, 0.2, rimd)) + mSurround(Rw, 0.1) * fr * 2.0;
      }
    }
  }`,
  flight: /* glsl */`{
    if (mKind > 1.5 && mKind < 2.5) { reflectedLight.directSpecular *= 0.15; reflectedLight.indirectSpecular *= 0.15; }
    // pads wash the nearby hull in blue, in step with their surges
    if (mKind < 0.5) {
      float side = smoothstep(1.5, 5.0, abs(vOP.x)) * smoothstep(-17.0, -12.0, vOP.z) * smoothstep(13.0, 7.0, vOP.z);
      vec3 n = normalize(vON); float out_ = saturate(dot(n, normalize(vec3(vOP.x, vOP.y * 0.5 - 1.0, 0.0) + 1e-3)) * 0.6 + 0.5);
      float pulse = 0.5 + 0.7 * mSurge(vOP, uLook.x) + uPow.z * (0.5 + 0.5 * sin(vOP.z * 0.3 + uLook.x * 3.0));
      vec3 alb = material.diffuseColor + material.specularColor * 0.6;
      reflectedLight.indirectDiffuse += vec3(0.06, 0.45, 1.0) * uPow.x * pulse * side * out_ * mAO * alb * uMisc.x;
      float top = exp(-length(vOP - vec3(0.0, 5.0, -1.0)) * 0.35);
      reflectedLight.indirectDiffuse += vec3(0.3, 0.55, 1.0) * uPow.y * top * mAO * alb * uMisc.x;
      float aft = smoothstep(-10.0, -20.0, vOP.z) * saturate(0.5 - n.z);
      reflectedLight.indirectDiffuse += vec3(0.1, 0.5, 1.0) * uPow.w * aft * mAO * alb * uMisc.x;
    }
  }`,
};

/** Paths for long bolts: between neighbouring pads on each flank, and from pads onto the hull. */
function links(pads, scales, emp) {
  const out = [], rim = (i, toward) => {
    const q = pads[i], r = 1.7 * (scales[i] || 1), d = new THREE.Vector3(q[3], q[4], q[5]), t = new THREE.Vector3().subVectors(toward, new THREE.Vector3(q[0], q[1], q[2]));
    t.addScaledVector(d, -t.dot(d)).normalize();
    return [q[0] + t.x * r + d.x * 0.8, q[1] + t.y * r + d.y * 0.8, q[2] + t.z * r + d.z * 0.8];
  };
  const at = i => new THREE.Vector3(pads[i][0], pads[i][1], pads[i][2]);
  for (let i = 0; i < pads.length; i++) {
    const q = pads[i], n = new THREE.Vector3(q[3], q[4] + 0.3, q[5]).normalize().toArray();
    for (const j of [i + 2, i + 4]) if (j < pads.length) out.push([...rim(i, at(j)), ...rim(j, at(i)), ...n, 0]);
    if (i % 4 === 1) {
      const z = q[2] + (i % 2 ? 5 : -4), x = Math.sign(q[0]) * 1.5, y = hullTop(x, z), h = new THREE.Vector3(x, y === -Infinity ? 3 : y + 0.2, z);
      out.push([...rim(i, h), h.x, h.y, h.z, ...new THREE.Vector3(q[3], 0.5, 0).normalize().toArray(), 0]);
    }
    if (i % 4 < 2 && i > 3 && i < 12) out.push([emp[0], emp[1] + 0.5, emp[2], ...rim(i, new THREE.Vector3(...emp)), 0, 1, 0, 1]);
  }
  return out;
}

export async function neb(V, p) {
  const o = opts(p), R = V.R, B = budgetFor(R.q), level = o.lod ? Math.max(1, B.level) : B.level;
  const [M, maps, det] = await Promise.all([loadModel(R, 'neb'), level === 2 ? loadMaps(R, 'neb_far', { needN: true }) : loadMaps(R, 'neb'), level === 2 ? null : loadDetail(R, 'plating')]);
  const name = ['hull', 'hull_1', 'far'][level];
  const G = await shared('neb:' + name, () => { const g = plain(M.parts[name]), s = level === 0 ? plain(M.parts.far) : null; return { g, s, dispose() { g.dispose(); s?.dispose(); } }; });
  const root = new THREE.Group(); root.name = 'neb';
  const body = new THREE.Group(); root.add(body);
  const y0 = o.origin === 'base' ? 6 : 0; body.position.y = y0;
  if (o.scale) body.scale.setScalar(o.scale);
  const pads = M.meta.pads || [], scales = M.meta.scales || [], marks = M.meta.marks || {};

  const uPow = { value: new THREE.Vector4() };
  const ext = { ...EXT }; if (det) for (const k in PLATING) ext[k] = (ext[k] || '') + PLATING[k];
  const X = level === 2 ? {} : { key: det ? 'neb-plated' : 'neb', ext, uniforms: { uPow, uNoise: { value: noiseTex() }, ...(det ? { uDetC: { value: det.c }, uDetO: { value: det.o }, uDetK: { value: new THREE.Vector3(0.3, 1, 80) }} : {}) } };
  const mat = machineMaterial({ name: 'neb', maps, channels: COLS.map((c, i) => c.map(v => v * GAINS[i])), flicker: 0.08, rim: 0.7, glint: 0.9, wear: 0.3, tint: [0.8, 0.8, 0.82], surf: [0.9, 0], ...X });
  const hull = new THREE.Mesh(G.g, mat); hull.name = 'hull'; hull.receiveShadow = true; hull.userData.noGI = true; hull.userData.fxSurface = 'neb';
  body.add(hull);
  if (R.q.shadows) { if (G.s) body.add(asShadow(new THREE.Mesh(G.s))); else hull.castShadow = true; }

  // glows
  const emp = marks.emp || [0, 5.4, -1];
  const src = pads.map((q, i) => [q[0] + q[3] * 0.3, q[1] + q[4] * 0.3, q[2] + q[5] * 0.3, q[3], q[4], q[5], 2.0 * (scales[i] || 1), 0]);
  src.push([emp[0], emp[1] - 0.6, emp[2], 0, 1, 0, 1.8, 1]);
  src.push([0, 0, -21, 0, 0, -1, 5, 2]);
  const L = links(pads, scales, emp);
  const wake = [[0, 0.1, -20.5, 9], [2.6, 1, -19, 8], [-2.6, 1, -19, 8], [2.4, -1.4, -17.5, 7], [-2.5, -1.5, -17.5, 7], [0, 1.5, -22, 10], [1.5, -1, -23, 10], [-1.5, 0.5, -23, 10], [0, -1.5, -22, 8], [4.5, 1, -13, 8], [-4.5, 1, -13, 8], [3.5, -3, -11, 7], [-3.5, -3, -11, 7]];
  const fx = level === 2 ? null : discharge(src, { arcs: Math.ceil(B.arcs / 3), steps: level ? 6 : 12, seg: B.detail ? 20 : 10, color: [0.06, 0.5, 1.0],
    links: B.detail ? L : L.filter((_, i) => i % 3 === 0), forks: B.detail ? 3 : 1, wake: B.detail ? wake : wake.slice(0, 6) });
  if (fx) body.add(fx.group);
  const list = (ch, k = 1) => (M.meta.lamps || []).filter(l => ch.includes(l[4])).map(l => [l[0], l[1], l[2], l[3] * k, ...COLS[l[4]]]);
  const padGlow = halos([...pads.map((q, i) => [q[0] + q[3] * 1.2, q[1] + q[4] * 1.2, q[2] + q[5] * 1.2, 5.5 * (scales[i] || 1), ...BLUE]), ...list([0])], { k: 0 });
  const lampGlow = halos(list([2], 0.8), { k: 0 }), whiteGlow = halos(list([3]), { k: 0 }), redGlow = halos(list([4]), { k: 0 });
  const chargeGlow = halos([[...emp, 12, 0.4, 0.65, 1], [0, 3.8, -8, 5, 0.3, 0.5, 1], [0, 3.8, 4, 5, 0.3, 0.5, 1]], { k: 0 });
  const wakeGlow = halos([[0, 0, -23, 14, 0.1, 0.5, 1.0]], { k: 0 });
  const glows = [padGlow, whiteGlow, lampGlow, redGlow, chargeGlow, wakeGlow]; body.add(...glows);

  // a few lights so the pads light the hull and whatever crawls on it
  const lights = [];
  if (B.lights && R.addLight) {
    const spots = B.lights >= 3 ? [[8, 0, -6], [-8, 0, -6], [0, -8, 4]] : B.lights === 2 ? [[8, -1, -2], [-8, -1, -2]] : [[0, -8, -2]];
    for (const s of spots) lights.push(R.addLight({ parent: body, pos: s, color: new THREE.Color(0.15, 0.5, 1), intensity: 0, range: 22, radius: 3, volumetric: 0.3, bounce: 0, priority: 2, fxShare: 0 }));
  }

  const st = { power: 1, charge: 0, hover: o.hover ?? 1, lights: 1 };
  let pw = 1, ch = 0, t = (o.seed ?? 3) * 1.7, fly = 0, seen = 0;
  const last = new THREE.Vector3(), here = new THREE.Vector3(), vel = new THREE.Vector3(), qi = new THREE.Quaternion();
  const glow = (m, k) => { m.material.uniforms.uK.value = k; m.material.uniforms.uT.value = t; m.visible = k > 0.005; };
  const tick = (dt, snap) => {
    updateEnv(R);
    // How fast the ship flies, for the wake astern. A jump is a cut and says nothing.
    if (snap) { fly = 0; seen = 0; }
    if (dt > 0 && root.parent) {
      root.getWorldPosition(here); vel.subVectors(here, last).divideScalar(dt); last.copy(here);
      const sp = vel.length();
      if (seen++ > 0 && sp < 150) {
        const want = smooth(TUNE.wakeFromMps, TUNE.wakeFullMps, sp); fly = seen < 4 ? want : damp(fly, want, TUNE.wakePerSec, dt);
        if (fx) { if (sp > 1 && want > 0) fx.U.uWind.value.copy(vel).applyQuaternion(qi.copy(root.quaternion).invert()).multiplyScalar(-1 / sp); else if (fly < 0.05) fx.U.uWind.value.set(0, 0, -1); }
      }
    }
    t += dt; pw = snap ? st.power : damp(pw, st.power, TUNE.powerPerSec, dt); ch = snap ? st.charge : damp(ch, st.charge, TUNE.chargePerSec, dt);
    const flash = V.settings?.flash ?? 1;
    const fl = 1 - flash * (0.08 - 0.08 * Math.sin(t * 23) * Math.sin(t * 7.1)) + flash * (hash(Math.floor(t * 12)) > 0.92 ? 0.12 : 0);
    const live = clamp((pw - 0.08) / 0.6);
    chan(mat, 0, 0.004 + pw * fl); chan(mat, 1, 0.04 + ch * (1.5 + Math.sin(t * 40) * 0.5 * flash));
    chan(mat, 2, 0.25 + 0.75 * Math.max(pw, 0.5 * st.lights)); chan(mat, 3, pw * st.lights);
    const blink = (t % 1.6) < 0.25 ? 1.5 : 0.15; chan(mat, 4, blink); chan(mat, 5, 0.5 + 0.5 * pw);
    tickMat(mat, t);
    const surge = hash(Math.floor(t * 7)) > 0.7 ? hash(Math.floor(t * 20)) * flash * live : 0;
    const wk = fly * pw * live * fl;
    uPow.value.set(pw * fl * 1.2, ch * 4, surge, wk * 2);
    fx?.set(t, pw * live * fl, ch, flash, wk);
    glow(wakeGlow, (fx ? 0.25 : 0.5) * wk);
    glow(padGlow, (fx ? 0.16 : 0.5) * pw * fl); glow(whiteGlow, 0.15 * pw * st.lights); glow(lampGlow, 0.4 * (0.25 + 0.75 * Math.max(pw, 0.5 * st.lights)));
    glow(redGlow, 0.5 * blink); glow(chargeGlow, 0.6 * ch * (1 + 0.3 * Math.sin(t * 31) * flash));
    for (const [i, l] of lights.entries()) { l.intensity = TUNE.padLight * pw * fl * (1 + 0.6 * surge * hash(i + Math.floor(t * 7))) * (o.scale || 1) ** 2; l.visible = pw > 0.02; }
    body.position.y = y0 + Math.sin(t * 0.7) * 0.25 * st.hover * pw; body.rotation.z = Math.sin(t * 0.45) * 0.008 * st.hover * pw;
  };
  wire(V, root, st, tick, o, () => { mat.dispose(); fx?.dispose(); for (const g of glows) { g.geometry.dispose(); g.material.dispose(); } for (const l of lights) l.remove(); });
  root.userData.marks = marks; root.userData.pads = pads; root.userData.body = body;
  return root;
}
