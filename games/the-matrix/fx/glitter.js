// A bursting shell of pulverised glass: tens of thousands of glinting specks moved on the GPU.
// Specks are instanced quads, so their size never depends on a device's point-sprite limits.
import * as THREE from '../vendor/three.module.min.js';
import { PREMUL, fxFlags, useGrab, shared } from './batch.js';
import { OUT_GLSL } from './grab.js';
import { LIGHT_GLSL } from './light.js';
import { makeRng, clamp } from './util.js';

const VS = /* glsl */`
attribute vec4 aDir; attribute vec4 aRnd;
uniform vec3 uC; uniform vec3 uN; uniform vec4 uA; uniform vec4 uB; uniform float uPx; uniform vec3 uHot; uniform vec3 uCold; uniform vec3 uTint; uniform float uGain;
uniform vec4 uE; // cold glow, exposure scale, streak, storm around a fire
varying vec4 vCol; varying vec2 vQ;
${LIGHT_GLSL}
void main() {
  // uA: age, radius, life, drag     uB: heat, gravity, size, flatten
  float t = uA.x - aRnd.w * 0.1, R = uA.y;
  float tt = max(t, 0.0);
  float reach = R * aDir.w;
  float ex = 1.0 - exp(-uA.w * tt);
  vec3 d = aDir.xyz;
  // flatten against the wall it burst from
  float dn = dot(d, uN);
  vec3 dir = d - uN * dn * uB.w;
  vec3 off = dir * reach * (0.1 + 0.9 * ex + 0.05 * tt);
  // slow churn, shared by neighbours so clumps hold together
  vec3 w = d * 5.0;
  off += vec3(sin(w.y + tt * 0.9), cos(w.z * 1.3 + tt * 0.7), sin(w.x * 1.1 + tt * 0.8)) * R * 0.07 * min(tt, 2.5);
  off += (aRnd.xyz - 0.5) * R * 0.08 * tt;
  off.y -= uB.y * tt * tt * (0.4 + aRnd.z);
  vec3 p = uC + off;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float z = max(-mv.z, 0.1);
  float big = step(0.975, aRnd.y);
  float s = uB.z * (0.4 + aRnd.x * aRnd.x * 1.3 + big * 1.6);
  float px = s / (uPx * z);
  // fewer specks on lighter tiers are drawn a little larger and brighter
  float wpx = clamp(px * uGain, 1.6, 7.0);
  // fast specks smear along their path while the shell is still racing outward
  vec2 sv = (mat3(viewMatrix) * dir).xy; float sl = length(sv);
  vec2 ax = sl > 1e-3 ? sv / sl : vec2(1.0, 0.0);
  float speed = reach * uA.w * (1.0 - ex) / (uPx * z);
  float stretch = 1.0 + min(speed * 0.005 * uE.z, 2.0) * sl;
  vec2 q = position.xy;
  mv.xy += (ax * q.x * stretch + vec2(-ax.y, ax.x) * q.y) * 0.5 * wpx * uPx * z; vQ = q;
  gl_Position = projectionMatrix * mv;
  float cov = clamp(px / 1.6, 0.3, 1.0) * min(uGain, 1.6) / sqrt(stretch);
  float life = uA.z * mix(0.4 + 0.6 * aRnd.z * aRnd.z, 0.55 + 0.45 * aRnd.z, uE.w);
  float fade = (1.0 - smoothstep(life * 0.45, life, tt)) * step(0.0, t) * smoothstep(0.0, 0.05, tt);
  // tumbling facets flash
  float tw = max(0.5 + 0.5 * sin(tt * (5.0 + aRnd.x * 13.0) + aRnd.y * 90.0), 0.0); tw *= tw * tw; tw *= tw;
  vec3 L = uSkyCol * 1.1 + uSunCol * 0.9;
  L = max(L, vec3(0.35) * uE.y);
  float rim = smoothstep(0.35, 1.0, aDir.w);
  vec3 c = uTint * L * (0.3 + 0.9 * aRnd.x * aRnd.x + 0.2 * uE.w) * (0.4 + 0.8 * rim) + uTint * (L + 0.3 * uE.y) * tw * (1.2 + big * 3.0);
  // lit from inside, first by the cold flash and then by the fire
  float inner = 1.0 - smoothstep(0.2, 1.3, aDir.w);
  c += uCold * uE.x * (0.1 + inner * 0.6) * (0.3 + aRnd.y);
  c += uHot * uB.x * (0.15 + inner * inner + 0.25 * inner) * (0.4 + aRnd.y * 0.8);
  float fog = fxFogAt(p);
  vCol = vec4(c, min(fade * cov, 1.0) * (1.0 - fog * 0.5) * smoothstep(0.5, 3.0, z));
  if (vCol.a < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FS = /* glsl */`
varying vec4 vCol; varying vec2 vQ;
${OUT_GLSL}
void main() {
  float m = clamp(1.0 - dot(vQ, vQ), 0.0, 1.0);
  float a = vCol.a * m;
  if (a < 0.01) discard;
  gl_FragColor = vec4(fxOut(vCol.rgb) * a, a * 0.5);
}`;

// Seed data is shared by every shell of one fx system and freed with it.
function seeds(ctx, n) {
  if (ctx.glitterSeeds && ctx.glitterSeeds.n >= n) return ctx.glitterSeeds;
  const r = makeRng(77), D = new Float32Array(n * 4), Q = new Float32Array(n * 4);
  // clumps give the shell its torn, cloudy structure
  const clumps = Array.from({ length: 60 }, (_, i) => ({ d: r.dir(), s: i < 14 ? r.range(0.3, 0.5) : r.range(0.08, 0.3), k: i < 14 ? r.range(0.85, 1.1) : r.range(0.7, 1.3), w: r() }));
  for (let i = 0; i < n; i++) {
    let d, k; const pick = r();
    if (pick < 0.8) { const c = pick < 0.45 ? clumps[r.int(14)] : r.pick(clumps), j = r.dir(), m = c.s * (r() + r()) * 0.7; d = [c.d[0] + j[0] * m, c.d[1] + j[1] * m, c.d[2] + j[2] * m]; k = c.k; }
    else { d = r.dir(); k = 1; }
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    const shell = r() < 0.7 ? 0.72 + 0.36 * (r() + r()) * 0.5 + 0.12 * r() * r() : 0.2 + 0.75 * Math.sqrt(r());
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
  const rich = ctx.detail >= 3 && !ctx.q?.handheld, full = (rich ? 60000 : 26000) * (o.amount || 1), count = Math.round(clamp(full * ctx.qp, 4000, rich ? 80000 : 36000));
  const geo = geometry(ctx, count);
  const life = o.life || 4.5, N = n || [0, 0, 1];
  const U = { ...shared(ctx), uPx: ctx.uPx, uC: { value: new THREE.Vector3(...c) }, uN: { value: new THREE.Vector3(...N) },
    uA: { value: new THREE.Vector4(0, R, life, o.drag || 2.6) }, uB: { value: new THREE.Vector4(0, o.gravity ?? R * 0.012, R * (rich ? 0.0026 : 0.0038), n ? 0.45 : 0) }, uE: { value: new THREE.Vector4(0, 1, 1, 0) }, uCold: { value: new THREE.Vector3() },
    uGain: { value: clamp(Math.sqrt(full / count), 0.9, 2) }, uHot: { value: new THREE.Vector3(1, 0.4, 0.1) }, uTint: { value: new THREE.Vector3(...(o.color || [0.82, 1.0, 0.98])) } };
  const mat = new THREE.ShaderMaterial({ ...PREMUL, vertexShader: VS, fragmentShader: FS, uniforms: U });
  const pts = fxFlags(new THREE.Mesh(geo, mat)); pts.frustumCulled = false; pts.renderOrder = 12; pts.name = 'fx:glitter';
  useGrab(ctx, pts, false, false);
  ctx.group.add(pts);
  const h = { object: pts, t: 0, heat: o.heat ?? 0,
    update(dt) {
      h.t += dt; U.uA.value.x = h.t;
      const L = ctx.light, E = L.fireExp || L.exposure;
      const lag = o.lag || 0, u = h.t - lag;
      U.uB.value.x = u > 0 ? h.heat * Math.min(1, u * 6) * Math.exp(-Math.max(u - 0.6, 0) * 1.0) : 0;
      const w = Math.exp(-Math.max(u, 0) * 1.5);
      U.uHot.value.set(1.5 * E, (0.6 + 0.6 * w) * E, (0.15 + 0.5 * w) * E);
      U.uCold.value.set(0.15 * E, 0.8 * E, 0.9 * E);
      U.uE.value.set(h.heat > 0 ? Math.min(1, h.t * 8) * (1 - clamp(u / 0.25)) * 0.9 : 0, E, 1, h.heat > 0 ? 1 : 0);
      if (h.t > life + 0.2) h.dispose();
    },
    dispose() { if (h.dead) return; h.dead = true; pts.removeFromParent(); geo.dispose(); mat.dispose(); ctx.untrack(h); } };
  return ctx.track(h, false);
}
