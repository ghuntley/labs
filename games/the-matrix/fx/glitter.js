// A bursting shell of pulverised glass: tens of thousands of glinting specks moved on the GPU.
// Specks are instanced quads, so their size never depends on a device's point-sprite limits.
import * as THREE from '../vendor/three.module.min.js';
import { PREMUL, fxFlags, useGrab, shared } from './batch.js';
import { OUT_GLSL } from './grab.js';
import { LIGHT_GLSL } from './light.js';
import { makeRng, clamp } from './util.js';

const VS = /* glsl */`
attribute vec4 aDir; attribute vec4 aRnd;
uniform vec3 uC; uniform vec3 uN; uniform vec4 uA; uniform vec4 uB; uniform float uPx; uniform vec3 uHot; uniform vec3 uTint; uniform float uGain;
varying vec4 vCol; varying vec2 vQ;
${LIGHT_GLSL}
void main() {
  // uA: age, radius, life, drag     uB: heat, gravity, size, flatten
  float t = uA.x - aRnd.w * 0.12, R = uA.y;
  float tt = max(t, 0.0);
  float reach = R * aDir.w;
  float ex = 1.0 - exp(-uA.w * tt);
  vec3 d = aDir.xyz;
  // flatten against the wall it burst from
  float dn = dot(d, uN);
  vec3 off = (d - uN * dn * uB.w) * reach * (0.12 + 0.88 * ex);
  // slow churn
  off += vec3(sin(aRnd.x * 40.0 + tt * 0.9), cos(aRnd.y * 31.0 + tt * 0.7), sin(aRnd.z * 23.0 + tt * 0.8)) * R * 0.04 * tt;
  off.y -= uB.y * tt * tt * (0.4 + aRnd.z);
  vec3 p = uC + off;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float z = max(-mv.z, 0.1);
  float big = step(0.96, aRnd.y);
  float s = uB.z * (0.45 + aRnd.x * aRnd.x * 1.2 + big * 0.8);
  float px = s / (uPx * z);
  // fewer specks on lighter tiers are drawn a little larger and brighter
  float wpx = clamp(px * uGain, 1.5, 6.0);
  mv.xy += position.xy * 0.5 * wpx * uPx * z; vQ = position.xy;
  gl_Position = projectionMatrix * mv;
  float cov = clamp(px / 1.5, 0.35, 1.0) * min(uGain, 1.6);
  float life = uA.z * (0.35 + 0.65 * aRnd.z * aRnd.z);
  float fade = (1.0 - smoothstep(life * 0.35, life, tt)) * step(0.0, t) * smoothstep(0.0, 0.06, tt);
  // tumbling facets flash
  float tw = max(0.5 + 0.5 * sin(tt * (5.0 + aRnd.x * 13.0) + aRnd.y * 90.0), 0.0); tw *= tw * tw; tw *= tw;
  vec3 L = uSkyCol * 1.1 + uSunCol * 0.9;
  L = max(L, vec3(0.25) * uExposure);
  vec3 c = uTint * L * (0.55 + 0.9 * aRnd.x) + uTint * (uSunCol + uSkyCol + 0.3 * uExposure) * tw * (1.2 + big * 2.5);
  // lit from inside by the fire
  float inner = 1.0 - smoothstep(0.3, 1.25, aDir.w);
  c += uHot * uB.x * inner * inner * (0.5 + aRnd.y);
  float fog = fxFogAt(p);
  vCol = vec4(c, min(fade * cov, 1.0) * (1.0 - fog * 0.7) * smoothstep(0.5, 3.0, z));
  if (vCol.a < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FS = /* glsl */`
varying vec4 vCol; varying vec2 vQ;
${OUT_GLSL}
void main() {
  float m = clamp(1.0 - dot(vQ, vQ), 0.0, 1.0);
  float a = vCol.a * m;
  if (a < 0.01) discard;
  gl_FragColor = vec4(fxOut(vCol.rgb) * a, a * 0.55);
}`;

// Seed data is shared by every shell of one fx system and freed with it.
function seeds(ctx, n) {
  if (ctx.glitterSeeds && ctx.glitterSeeds.n >= n) return ctx.glitterSeeds;
  const r = makeRng(77), D = new Float32Array(n * 4), Q = new Float32Array(n * 4);
  // clumps give the shell its torn, cloudy structure
  const clumps = Array.from({ length: 46 }, () => ({ d: r.dir(), s: r.range(0.15, 0.45), k: r.range(0.8, 1.15) }));
  for (let i = 0; i < n; i++) {
    let d, k;
    if (r() < 0.7) { const c = r.pick(clumps), j = r.dir(); d = [c.d[0] + j[0] * c.s * r(), c.d[1] + j[1] * c.s * r(), c.d[2] + j[2] * c.s * r()]; k = c.k; }
    else { d = r.dir(); k = 1; }
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    const shell = r() < 0.75 ? 0.78 + 0.3 * (r() + r()) * 0.5 + 0.1 * r() : 0.25 + 0.7 * Math.sqrt(r());
    D.set([d[0] / l, d[1] / l, d[2] / l, shell * k], i * 4); Q.set([r(), r(), r(), r()], i * 4);
  }
  return (ctx.glitterSeeds = { n, D, Q });
}
function geometry(ctx, n) {
  const S = seeds(ctx, Math.max(n, 12000)), g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aDir', new THREE.InstancedBufferAttribute(S.D, 4)); g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(S.Q, 4));
  g.instanceCount = n; return g;
}

// o: {life, heat, drag, gravity, count, color}
export function glitterShell(ctx, c, R, n, o = {}) {
  if (!ctx.on('particles')) return null;
  const full = 26000 * (o.amount || 1), count = Math.round(clamp(full * ctx.qp, 4000, 36000));
  const geo = geometry(ctx, count);
  const life = o.life || 4.5, N = n || [0, 0, 1];
  const U = { ...shared(ctx), uPx: ctx.uPx, uC: { value: new THREE.Vector3(...c) }, uN: { value: new THREE.Vector3(...N) },
    uA: { value: new THREE.Vector4(0, R, life, o.drag || 2.6) }, uB: { value: new THREE.Vector4(0, o.gravity ?? R * 0.012, R * 0.0036, n ? 0.45 : 0) },
    uGain: { value: clamp(Math.sqrt(full / count), 0.9, 2) }, uHot: { value: new THREE.Vector3(1, 0.4, 0.1) }, uTint: { value: new THREE.Vector3(...(o.color || [0.82, 1.0, 0.98])) } };
  const mat = new THREE.ShaderMaterial({ ...PREMUL, vertexShader: VS, fragmentShader: FS, uniforms: U });
  const pts = fxFlags(new THREE.Mesh(geo, mat)); pts.frustumCulled = false; pts.renderOrder = 12; pts.name = 'fx:glitter';
  useGrab(ctx, pts, false, false);
  ctx.group.add(pts);
  const h = { object: pts, t: 0, heat: o.heat ?? 0,
    update(dt) {
      h.t += dt; U.uA.value.x = h.t;
      const L = ctx.light, ramp = L.ramp?.[14] || [1, 0.3, 0.05], E = L.fireExp || L.exposure;
      const lag = o.lag || 0, u = h.t - lag;
      U.uB.value.x = u > 0 ? h.heat * Math.min(1, u * 6) * Math.exp(-u * 1.1) : 0;
      U.uHot.value.set(ramp[0] * E, ramp[1] * E, ramp[2] * E + ramp[0] * E * 0.02);
      if (h.t > life + 0.2) h.dispose();
    },
    dispose() { if (h.dead) return; h.dead = true; pts.removeFromParent(); geo.dispose(); mat.dispose(); ctx.untrack(h); } };
  return ctx.track(h, false);
}
