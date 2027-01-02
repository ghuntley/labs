// The Strangers' model of the city: dark towers standing on a lit table grooved in a spiral.
import * as THREE from '../vendor/three.js';
import { rng, clamp, damp, smooth } from '../core/util.js';
import { Massing } from './massing.js';
import { Models } from './models.js';
import { NOISE, OUT, ownNoise, pinBounds, U, C, V4 } from './vistakit.js';

export const MODEL_RADIUS = 2;
const FACE = 1.9, TOP = 0.12, PITCH = 0.3; // metres between turns of the spiral

const FACE_FS = /* glsl */`
uniform float uT, uOn, uGapOn; uniform vec3 uCol, uGapC, uMarkC; uniform vec4 uGap, uMark; uniform vec3 uPulse;
${NOISE}
varying vec2 vP;
void main(){
  float r = length(vP), a = atan(vP.x, vP.y) / 6.2831853;
  float v = r / ${PITCH} - a;
  float f = fract(v), aa = fwidth(v) * 1.2;
  // the groove of the spiral, and finer rings between
  float groove = 1.0 - smoothstep(0.0, aa + 0.02, abs(f - 0.5) - 0.06);
  float fine = 0.5 + 0.5 * cos(v * 6.2831853 * 6.0);
  float fineK = 1.0 - smoothstep(0.03, 0.08, aa);
  // sector lines
  float sec = abs(fract(a * 12.0 + 0.5) - 0.5) * r * 0.5236;
  float sector = (1.0 - smoothstep(0.004, 0.012, sec)) * step(0.3, r);
  float n = vn3(vP * 0.6).r;
  float lane = sin(f * 3.14159);
  float glow = (0.3 + 0.45 * lane) * (1.0 + 0.3 * (fine - 0.5) * fineK) * (0.7 + 0.6 * n);
  glow *= 1.0 - groove * 0.85; glow *= 1.0 - sector * 0.6;
  glow *= 0.65 + 0.5 * (1.0 - r / ${FACE});
  // a slow current running out along the spiral
  float run = pow(0.5 + 0.5 * sin(v * 1.7 - uT * 0.8), 6.0);
  vec3 col = uCol * glow * (1.0 + run * 0.5);
  col += uCol * (1.0 - smoothstep(0.0, 0.25, r)) * 0.8;
  col *= (1.0 - smoothstep(${(FACE - 0.12).toFixed(2)}, ${FACE}, r)) * 0.7 + 0.3;
  // the avenue that was never built
  vec2 pa = vP - uGap.xy, ba = uGap.zw - uGap.xy; float along = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); float gd = length(pa - ba * along);
  float gap = (1.0 - smoothstep(0.10, 0.16, gd)) * uGapOn;
  float hatch = step(0.5, fract((vP.x + vP.y) * 18.0));
  float rim = (1.0 - smoothstep(0.0, 0.015, abs(gd - 0.13))) * uGapOn;
  col = mix(col, uGapC * (0.03 + 0.06 * hatch), gap) + uGapC * rim * (0.25 + 0.15 * sin(uT * 3.0));
  if (uMark.w > 0.0) { float md = length(vP - uMark.xz); col += uMarkC * (1.0 - smoothstep(0.0, uMark.w * 1.3, md)) * 0.8 + uMarkC * (1.0 - smoothstep(0.0, 0.02, abs(md - uMark.w * fract(uT * 0.7)))) * (1.0 - fract(uT * 0.7)); }
  if (uPulse.z > 0.0) col += uCol * exp(-abs(r - uPulse.x) * 12.0) * uPulse.z;
  gl_FragColor = vec4(col * uOn + vec3(0.01), 1.0);
${OUT}}`;

export async function createTableModel(R, o = {}) {
  const level = R.q?.level ?? 2, r = rng(o.seed ?? 88), own = [];
  const keep = x => { own.push(x); return x; };
  const lib = await Models.use(R);
  let P = null; try { P = await lib.load('vistas'); } catch (e) { console.warn('city: vista models unavailable', e); }
  const root = new THREE.Group(); root.name = 'vista:model';
  const body = new THREE.Group(); root.add(body);
  const radius = o.radius ?? MODEL_RADIUS; body.scale.setScalar(radius / MODEL_RADIUS);
  const col = new THREE.Color(o.color ?? 0x58c8e8);

  const proxy = new THREE.Mesh(keep(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3))), keep(new THREE.MeshBasicMaterial({ visible: false })));
  proxy.name = 'bounds'; root.add(proxy);
  const tname = level >= 2 ? 'table' : 'table_lo';
  if (P?.models[tname]) { const ob = lib.object(P, tname, { still: true }); body.add(ob.root); }

  // the missing avenue runs out through one quarter
  const ga = o.gapAngle ?? 0.9, gap = [Math.sin(ga) * 0.75, Math.cos(ga) * 0.75, Math.sin(ga + 0.25) * 1.7, Math.cos(ga + 0.25) * 1.7];
  const u = { uT: U(0), uOn: U(1), uGapOn: U(1), uCol: U(col.clone().multiplyScalar(0.75)), uGapC: C(0.9, 0.4, 0.2), uMarkC: C(1.0, 0.8, 0.4), uGap: V4(...gap), uMark: V4(), uPulse: U(new THREE.Vector3()), tN: U(lib.T.textured ? lib.T.noise : keep(ownNoise())) };
  const face = new THREE.Mesh(keep(new THREE.CircleGeometry(FACE, 96).rotateX(-Math.PI / 2)), keep(new THREE.ShaderMaterial({ uniforms: u, fragmentShader: FACE_FS,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }' })));
  face.position.y = TOP; face.name = 'face'; body.add(face);

  // towers gathered in districts along the turns of the spiral
  const S = 0.004, max = [120, 200, 280, 360, 420][level] ?? 280;
  const M = keep(new Massing(max, { scale: S })), M8 = keep(new Massing(30, { sides: 8, scale: S, share: M }));
  const tints = [0x1c2024, 0x24282c, 0x181b1e, 0x2c3034];
  const taken = [];
  const free = (x, z, w) => Math.hypot(x, z) + w < FACE - 0.08 && !taken.some(t => Math.hypot(t[0] - x, t[1] - z) < (t[2] + w) * 0.62);
  const put = (x, z, w, h, yaw) => {
    if (!free(x, z, w)) return; taken.push([x, z, w]);
    const t = { x, y: TOP, z, w, d: w * r.range(0.75, 1.25), h, yaw, tint: r.pick(tints), lit: r() < 0.25 ? 0.05 : 0, seed: r() * 90, phase: r(), tiers: h > 0.22 ? r.int(2, 4) : r() < 0.3 ? 2 : 1, setback: r.range(0.15, 0.28) };
    if (h > 0.3 && r() < 0.35) { t.cap = h * r.range(0.15, 0.3); t.capInset = 0.8; }
    if (r() < 0.08) { t.d = t.w; M8.add(t); } else M.add(t);
  };
  put(0, 0, 0.2, 0.7, 0.3);
  for (let i = 0; i < 14; i++) { const a = i * 2.4, d = 0.16 + i * 0.02; put(Math.sin(a) * d, Math.cos(a) * d, r.range(0.08, 0.13), r.range(0.25, 0.55), a); }
  const turns = (FACE - 0.15) / PITCH;
  for (let v = 1.6; v < turns && M.n < max; v += (0.3 + r() * 0.6) / (v * PITCH * 6.283)) {
    const ang = (v - Math.floor(v)) * Math.PI * 2, rad = v * PITCH, k = 1 - rad / FACE;
    const n = r.int(3, 7), tall = (0.13 + k * 0.42) * r.range(0.6, 1.5);
    for (let i = 0; i < n * 2; i++) {
      const a2 = ang + r.range(-0.22, 0.22) / rad, r2 = rad + r.range(-0.07, 0.07), w = r.range(0.06, 0.13);
      put(Math.sin(a2) * r2, Math.cos(a2) * r2, w, Math.max(0.05, tall * r.range(0.3, 1.15)), a2 + (r() < 0.2 ? 0.4 : 0));
    }
  }
  for (const m of [M, M8]) { m.commit(); body.add(m.mesh); }
  const mu = M.u; mu.uFlat.value = 1; mu.uFogD.value = 0; mu.uFogMax.value = 0;
  mu.uAmb.value.setRGB(0.3, 0.36, 0.42); mu.uKeyC.value.setRGB(1.2, 1.3, 1.5); mu.uKeyD.value.set(0.3, 1, 0.4).normalize();
  mu.uWinC.value.setRGB(0.5, 0.9, 1.0).multiplyScalar(0.8);
  mu.uRim.value.set(col.r, col.g, col.b, 0.22); mu.uGap.value.set(...gap);

  let light = null;
  if (o.light !== false && level >= 1) try { light = R.light({ type: 'point', pos: [0, 0.7, 0], color: col.getHex(), intensity: 4, range: 5, parent: body, bounce: false }); } catch {}
  pinBounds(root, radius, 0, radius * 0.4);
  (o.parent || R.world).add(root);

  const S0 = { on: 1, gap: o.gap ?? 1, chaos: 0.15, grow: 1, mark: 0, t: 0, pulse: -1 };
  const cur = { on: 1, gap: S0.gap, grow: 1 };
  const markAt = new THREE.Vector3(0, 0, 0), wp = new THREE.Vector3(); let markR = 0.3, first = true;

  const api = {
    root, kind: 'model', radius, state: S0,
    // set({ on, gap, chaos, grow, mark, markAt: [x, z] | markX, markZ, size, pulse })
    set(p = {}) {
      for (const k of ['on', 'gap', 'chaos', 'grow', 'mark']) if (p[k] !== undefined) S0[k] = clamp(+p[k] || 0, 0, 1);
      if (p.breach !== undefined && p.gap === undefined) S0.gap = clamp(+p.breach || 0, 0, 1);
      if (p.markAt) { markAt.set(p.markAt[0], 0, p.markAt[p.markAt.length - 1]); if (p.mark === undefined) S0.mark = 1; }
      if (p.markX !== undefined) markAt.x = +p.markX; if (p.markZ !== undefined) markAt.z = +p.markZ;
      if (p.size !== undefined) markR = +p.size;
      if (p.pulse !== undefined) { const on = +p.pulse > 0.5; if (on && !S0.armed) S0.pulse = 0; S0.armed = on; }
      return api;
    },
    // Sends a ring of light and a swell of towers outward.
    pulse() { S0.pulse = 0; },
    update(dt = 0) {
      S0.t += dt; const k = first || dt === 0 ? 1e3 : 4; first = false;
      for (const q in cur) cur[q] = damp(cur[q], S0[q], k, Math.max(dt, 1e-3));
      const mo = R.settings?.motion ?? 1;
      u.uT.value = mu.uT.value = S0.t; u.uOn.value = cur.on; u.uGapOn.value = cur.gap;
      mu.uGapK.value.set(0.16, cur.gap); mu.uGrow.value = cur.grow;
      mu.uChurn.value = S0.chaos * mo; mu.uChurnT.value += dt * (1 + S0.chaos * 3);
      mu.uBounce.value.copy(col).multiplyScalar(4 * cur.on); mu.uRim.value.w = 0.22 * cur.on;
      if (S0.pulse >= 0) { S0.pulse += dt * 1.2; if (S0.pulse > 2.6) S0.pulse = -1; }
      const pk = S0.pulse >= 0 ? 1 - smooth(S0.pulse / 2.6) : 0;
      u.uPulse.value.set(S0.pulse, 0, pk); mu.uWave.value.set(0, 0, S0.pulse, pk * 0.5);
      u.uMark.value.set(markAt.x, 0, markAt.z, S0.mark > 0 ? markR : 0);
      wp.set(markAt.x, TOP + 0.1, markAt.z); body.localToWorld(wp);
      mu.uMark.value.set(wp.x, wp.y, wp.z, S0.mark > 0 ? markR * 1.2 * body.matrixWorld.getMaxScaleOnAxis() : 0);
      mu.uMarkC.value.setRGB(0.8 * S0.mark, 0.55 * S0.mark, 0.2 * S0.mark);
      if (light && light._k !== cur.on) { light._k = cur.on; light.set({ intensity: 4 * cur.on }); }
    },
    dispose() { light?.remove(); root.removeFromParent(); for (const x of own) x.dispose(); Models.release(R); },
  };
  if (o.init) api.set(o.init);
  api.update(0);
  return api;
}
