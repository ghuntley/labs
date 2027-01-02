// A Sentinel searching outside the cockpit glass. While one is there, the lamps the set aims at it
// give way to a cold key and rim, lit murk hangs behind it so its outline reads, and a searchlight
// carried on it leaves from its sensor dish as a faint haze.
import * as THREE from '../vendor/three.module.min.js';
import { ENV } from './material.js';
import { TUNE } from './tuning.js';
import { rng } from './chain.js';
import { clamp, damp } from './kit.js';

export const WINDOWS = { 'neb-cockpit': { glass: 2.0, eye: [0.3, 1.5, 1.4] } };

let noise = null;
function noiseTex() {
  if (noise) return noise;
  const N = 128, r = rng(11), D = new Uint8Array(N * N * 4);
  for (let c = 0; c < 3; c++) {
    const acc = new Float32Array(N * N); let amp = 0.5, tot = 0;
    for (let cells = 4; cells <= 32; cells *= 2, amp *= 0.55) {
      const L = Float32Array.from({ length: cells * cells }, r); tot += amp;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x / N * cells, v = y / N * cells, i = u | 0, j = v | 0; let fu = u - i, fv = v - j; fu = fu * fu * (3 - 2 * fu); fv = fv * fv * (3 - 2 * fv);
        const i1 = (i + 1) % cells, j1 = (j + 1) % cells, at = (a, b) => L[b * cells + a];
        acc[y * N + x] += amp * ((at(i, j) * (1 - fu) + at(i1, j) * fu) * (1 - fv) + (at(i, j1) * (1 - fu) + at(i1, j1) * fu) * fv);
      }
    }
    for (let q = 0; q < N * N; q++) D[q * 4 + c] = clamp((acc[q] / tot - 0.5) * 2.2 + 0.5) * 255;
  }
  for (let q = 0; q < N * N; q++) D[q * 4 + 3] = 255;
  noise = new THREE.DataTexture(D, N, N); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.magFilter = THREE.LinearFilter; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.generateMipmaps = true; noise.needsUpdate = true;
  return noise;
}

/** A sheet of drifting, backlit murk that faces the camera. */
function murk(layers) {
  const U = { uN: { value: noiseTex() }, uT: { value: 0 }, uK: { value: 0 }, uExpo: ENV.uExpo, uCol: { value: new THREE.Color(...TUNE.murkColor) }, uOff: { value: new THREE.Vector2() } };
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.NormalBlending, premultipliedAlpha: true,
    vertexShader: 'varying vec2 vQ; varying vec3 vW; void main(){ vQ = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      uniform sampler2D uN; uniform float uT, uK, uExpo; uniform vec3 uCol; uniform vec2 uOff; varying vec2 vQ; varying vec3 vW;
      void main() {
        vec2 p = vW.xy * 0.022 + uOff;
        vec2 w = texture2D(uN, p * 0.7 + vec2(uT * 0.004, 0.0)).rg - 0.5;
        float n = texture2D(uN, p + w * 0.35 + vec2(uT * 0.006, uT * 0.002)).r;
        ${layers > 1 ? 'n = n * 0.65 + 0.35 * texture2D(uN, p * 2.3 - w * 0.5 - vec2(uT * 0.01, 0.0)).g;' : ''}
        // the light comes from low on one side
        vec2 c = vQ - vec2(0.12, -0.16);
        float pool = exp(-dot(c, c) * 7.0);
        float edge = smoothstep(1.0, 0.45, length(vQ));
        float d = smoothstep(0.25, 0.8, n);
        vec3 col = uCol * (0.12 + 1.5 * pool * (0.35 + 1.1 * d) + 0.15 * d) * uExpo;
        float a = edge * uK * (0.55 + 0.4 * d);
        gl_FragColor = vec4(col * a, a);
      }`,
  });
  m.userData.atmosphere = false;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  mesh.renderOrder = -5; mesh.frustumCulled = false; mesh.visible = false; mesh.name = 'murk';
  Object.assign(mesh.userData, { noAO: true, noGI: true, reactive: false });
  return mesh;
}

/** Per-set hook. `list` holds the live Sentinels. */
export function windowStage(ctx, S, list) {
  const W = WINDOWS[ctx.def.id]; if (!W) return null;
  const { V, R, root } = ctx, T = S?.S;
  const sheet = (R.q.detail ?? 2) > 0 ? murk((R.q.detail ?? 2) > 1 ? 2 : 1) : null;
  if (sheet) root.add(sheet);
  const p = new THREE.Vector3(), d = new THREE.Vector3(); let k = 0, t = 0, last = null;
  const lamps = (T?.lights || []).filter(e => e.force && e.fixed && e.l?.color);
  const glows = root.children.filter(o => o.isSprite && o.scale.x >= 6 && o.material.color.r > o.material.color.g * 3);
  return {
    update(dt, rdt, g) {
      let s = null; for (const m of list) if (m.home === root && m.root?.parent && m.root.visible && m.staged) { s = m; break; }
      t += dt;
      k = s ? (k === 0 && s.fresh ? 1 : damp(k, 1, 4, dt)) : damp(k, 0, 3, dt);
      if (s) { s.fresh = false; s.root.userData.body.getWorldPosition(p); last = s; }
      if (k < 0.01) { k = 0; if (sheet) sheet.visible = false; return; }
      if (sheet) {
        d.subVectors(p, R.camera.position).normalize();
        sheet.visible = true; sheet.position.copy(p).addScaledVector(d, 16); sheet.lookAt(R.camera.position); sheet.scale.setScalar(34);
        sheet.material.uniforms.uK.value = k * TUNE.murkGain; sheet.material.uniforms.uT.value = t;
      }
      if (!s) return;
      // The set's own tracking lamps were tuned for a paler machine.
      for (const e of lamps) {
        const c = e.l.color, red = c.r > c.b * 2;
        e.set(e.k * (red ? TUNE.windowRed : TUNE.windowRim));
        if (!red) e.move(p.x - 3, p.y + 5, p.z + 5); else e.move(p.x, p.y - 0.5, p.z - 2);
      }
      for (const o of glows) o.visible = false;
      for (const [id, e] of g.emitters || []) {
        if (e.name !== 'searchlight' || !Array.isArray(e.o.pos)) continue;
        const h = V.emitters?.get(id); if (!h || !last) continue;
        const o = e.o, r = s.root.position;
        if (Math.hypot(o.pos[0] - r.x, o.pos[1] - r.y, o.pos[2] - r.z) > 3) continue;
        const from = s.dish(d);
        h.set({ pos: [from.x, from.y, from.z], intensity: (o.intensity ?? 1) * TUNE.windowBeam, angle: Math.max(o.angle || 0.1, 0.16), radius: 0.6, scale: 0.3 });
      }
    },
    dispose() { if (sheet) { sheet.geometry.dispose(); sheet.material.dispose(); sheet.removeFromParent(); } },
  };
}
