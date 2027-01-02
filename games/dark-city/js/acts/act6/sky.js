// What looks like a field of stars and a blue nebula, and is the city seen from straight above.
import * as THREE from '../../vendor/three.js';
import { smooth } from '../../core/util.js';
import { fbm } from '../act3/geo.js';
import { L, upright } from './reel.js';
import { T } from './tuning.js';
import { shader, sprites, noise, U } from './kit.js';

export const look = ['void', { sky: 'none', fog: 0, fogMax: 0, fogCol: [0, 0, 0], sunI: 0, haze: 0, vol: 0, exp: 1.3, bloom: 0.3, sat: 1.1, con: 1.1, tint: [1, 1, 1], shadow: [1, 1, 1.05], mid: [1, 1, 1], high: [1.03, 1, 0.97], lift: [0, 0, 0], vig: 0.7, grain: 0.02, toe: 0, olive: 0, knee: 0.3, ao: 0 }];

const NEB = { x: -40, z: -T.starsDriftM / 2 - 30, y: 260, w: 620, d: 260 };

export function build(P) {
  const { D, r } = P, half = L.skyHalf;
  const dens = [0.35, 0.6, 1, 1.3, 1.5][D.lv];

  // ---- the ground: blocks barely darker or lighter than the streets between them
  const gu = { uK: U(0), tN: U(noise(D)) };
  P.mesh(new THREE.PlaneGeometry(half * 2, half * 2).rotateX(-Math.PI / 2), shader(D, {
    uniforms: gu,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uK; uniform sampler2D tN; varying vec2 vP;
      float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){
        vec2 q = mat2(0.96, 0.28, -0.28, 0.96) * vP / vec2(70.0, 46.0), id = floor(q), c = fract(q);
        float st = 1.0 - smoothstep(0.04, 0.12, min(min(c.x, 1.0 - c.x) * 1.5, min(c.y, 1.0 - c.y)));
        float roof = h2(floor(q * vec2(4.0, 2.0)));
        float n = texture2D(tN, vP * 0.0011).r;
        vec3 col = vec3(0.0022, 0.0024, 0.0028) * (0.3 + roof) * (1.0 - st) * (0.4 + n) + vec3(0.008, 0.0045, 0.002) * st * smoothstep(0.45, 0.85, n);
        gl_FragColor = vec4(col * uK + vec3(0.0006), 1.0); OUT; }`,
  }));

  // ---- lamps
  const A = [], C = [], M = [];
  const warm = () => { const k = r(); return k < 0.55 ? [1, 0.62, 0.3] : k < 0.8 ? [1, 0.8, 0.55] : k < 0.9 ? [1, 0.42, 0.18] : k < 0.96 ? [0.75, 0.85, 1] : [1, 0.2, 0.12]; };
  const lamp = (x, y, z, s, b, c = warm(), order = 0, vx = 0, vz = 0) => { A.push(x, y, z, s); C.push(c[0] * b, c[1] * b, c[2] * b, r() * 100); M.push(order, vx, vz); };
  const reach = 1150; // lamps fill what any screen can see; the ground runs on beyond
  const busy = (x, z) => 0.55 + fbm(x / 260, z / 260, 3, 3);
  const ca = Math.cos(0.284), sa = Math.sin(0.284);
  // the grid, matching the ground
  const G = (u, v) => [u * ca + v * sa, -u * sa + v * ca];
  for (let i = -22; i <= 22; i++) for (let j = -34; j <= 34; j++) {
    const [x, z] = G(i * 70, j * 46);
    if (Math.abs(x) > reach || Math.abs(z) > reach) continue;
    const b = busy(x, z);
    if (r() < 0.4 * b * dens + 0.05) lamp(x, 6, z, 2.2, 0.8 + r() * 1.4, warm(), 0.3);
    // along the block
    for (let k = 0; k < 5 * dens; k++) {
      if (r() > b) continue;
      const along = r() < 0.6, f = r(), [px, pz] = along ? G((i + f) * 70, j * 46 + (r() < 0.5 ? -4 : 4)) : G(i * 70 + (r() < 0.5 ? -4 : 4), (j + f) * 46);
      lamp(px, 5, pz, 1.3, 0.4 + r() * r() * 1.6, warm(), 0.6);
    }
    // windows and roofs inside it
    for (let k = 0; k < 5 * dens; k++) { if (r() > b * 0.8) continue; const [px, pz] = G((i + r()) * 70, (j + r()) * 46); lamp(px, r.range(10, 60), pz, 1.1, 0.25 + r() * r() * 1.2, warm(), 0); }
  }
  // avenues cutting across, and a few bright knots where they meet
  for (let a = 0; a < 5; a++) {
    const an = r() * 3.14, ox = r.range(-500, 500), oz = r.range(-500, 500), dx = Math.cos(an), dz = Math.sin(an);
    for (let s = -1400; s < 1400; s += 9 / dens) {
      const x = ox + dx * s + Math.sin(s / 200) * 30, z = oz + dz * s; if (Math.abs(x) > reach || Math.abs(z) > reach || r() < 0.75 - busy(x, z) * 0.6) continue;
      lamp(x + r.range(-7, 7), 7, z + r.range(-7, 7), 1.6, 0.4 + r() * r() * 1.8, warm(), 0.8);
      if (r() < 0.12) { const dir = r() < 0.5 ? 1 : -1; lamp(x - dz * 3 * dir, 2, z + dx * 3 * dir, 1.4, 2.2, dir > 0 ? [1, 0.9, 0.7] : [1, 0.25, 0.1], 1, dx * dir * T.trafficMps, dz * dir * T.trafficMps); }
    }
  }
  for (let a = 0; a < 160; a++) {
    const x = r.range(-reach, reach), z = r.range(-reach, reach), an = r() * 3.14, n = 4 + Math.floor(r() * 8), c = warm();
    for (let k = 0; k < n; k++) lamp(x + Math.cos(an) * k * 7 + r.range(-6, 6), r.range(5, 30), z + Math.sin(an) * k * 7 + r.range(-6, 6), r.range(2.5, 5.5), r.range(0.25, 0.8), c, 0.2);
  }
  // a dusting of blue sparks in the nebula
  for (let i = 0; i < 900 * dens; i++) {
    const u = r() * 2 - 1, v = (r() + r() + r() - 1.5) * 0.6; if (Math.abs(u) > 0.95) continue;
    lamp(NEB.x + u * NEB.w * 0.5, NEB.y + r.range(-30, 30), NEB.z + v * NEB.d * 0.5 - u * 40, r.range(0.4, 1), r.range(0.6, 2.4), r() < 0.7 ? [0.5, 0.75, 1] : [1, 0.9, 0.8], -1);
  }
  const lu = { uClock: D.clock, uK: U(0), uTw: U(0), uNeb: U(1), uPx: U(0.0022) };
  P.mesh(sprites(A.length / 4, { pa: [4, A], pc: [4, C], pm: [3, M] }), shader(D, {
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: lu,
    vertexShader: `uniform float uClock, uK, uTw, uNeb, uPx; attribute vec4 pa, pc; attribute vec3 pm; varying vec2 vQ; varying vec3 vC;
      void main(){ vec3 p = pa.xyz + vec3(pm.y, 0.0, pm.z) * uClock; vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z, r = max(pa.w * 2.2, d * uPx * 2.0);
        float tw = 1.0 - uTw * (0.5 + 0.5 * sin(uClock * ${(T.twinkleHz * 6.283).toFixed(2)} * (0.6 + fract(pc.w) ) + pc.w));
        float k = pm.x < 0.0 ? uNeb : mix(0.75 - pm.x * 0.45, 1.0 + pm.x * 0.3, uK);
        vC = pc.rgb * k * tw * clamp(pa.w * 2.2 / r * 1.3, 0.35, 1.0); vQ = position.xy;
        mv.xy += position.xy * r; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'varying vec2 vQ; varying vec3 vC; void main(){ float r = dot(vQ, vQ); if (r > 1.0) discard; gl_FragColor = vec4(vC * (exp(-r * 14.0) * 1.4 + exp(-r * 3.5) * 0.12), 1.0); OUT; }',
  }), { always: true, order: 2 });

  // ---- the nebula: ragged blue vapour hanging between the eye and the streets
  const nu = { uClock: D.clock, tN: U(noise(D)), uK: U(1) };
  const neb = P.group([NEB.x, NEB.y, NEB.z]);
  for (let i = 0; i < (D.lo ? 1 : 2); i++) {
    const m = shader(D, {
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { ...nu, uL: U(i) },
      vertexShader: 'varying vec2 vQ; void main(){ vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tN; uniform float uClock, uK, uL; varying vec2 vQ;
        void main(){ vec2 q = vQ * vec2(1.1, 0.5) + uL * 0.37 + vec2(uClock * 0.004, 0.0);
          vec2 w = texture2D(tN, q * 0.7).rg - 0.5;
          float a = texture2D(tN, q + w * 0.35).r, b = texture2D(tN, q * 2.3 + w * 0.5).b, c = texture2D(tN, q * 3.1 - w * 0.3).g;
          float band = 1.0 - length(vec2(vQ.x * 1.02, (vQ.y - vQ.x * 0.25 + w.x * 0.5) * 1.25));
          float body = smoothstep(0.5, 1.0, a * 0.9 + band * 0.6 - 0.2 + (c - 0.5) * 0.6);
          float fil = smoothstep(0.5, 0.95, b * 0.7 + c * 0.4) * body;
          vec3 col = vec3(0.005, 0.04, 0.3) * body * 0.7 + vec3(0.02, 0.14, 0.7) * fil * 0.7 + vec3(0.15, 0.4, 1.0) * pow(fil, 3.0) * 0.5;
          col *= smoothstep(1.0, 0.8, max(abs(vQ.x), abs(vQ.y)));
          gl_FragColor = vec4(col * uK * (uL > 0.5 ? 0.5 : 1.0), 1.0); OUT; }`,
    });
    P.mesh(new THREE.PlaneGeometry(NEB.w, NEB.d * 1.3).rotateX(-Math.PI / 2), m, { parent: neb, at: [0, i * -40, 0], order: 1, always: true });
  }

  // ---- cloud rising to meet the eye at the end
  const cu = { uClock: D.clock, tN: U(noise(D)), uK: U(0), uC: U(new THREE.Vector3(0.05, 0.065, 0.062)) };
  const cloud = P.mesh(new THREE.PlaneGeometry(2, 2), shader(D, {
    transparent: true, depthWrite: false, depthTest: false, uniforms: cu,
    vertexShader: 'varying vec2 vQ; void main(){ vQ = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tN; uniform float uClock, uK; uniform vec3 uC; varying vec2 vQ;
      void main(){ vec2 q = vQ * vec2(0.6, 0.4) * (1.4 - uK * 0.6) + vec2(0.2, uClock * 0.05);
        float n = texture2D(tN, q).r * 0.65 + texture2D(tN, q * 2.1).g * 0.35;
        float edge = n + (0.3 - vQ.y * 0.5) * 0.5;
        float a = smoothstep(1.25 - uK * 1.5, 1.6 - uK * 1.5, edge);
        gl_FragColor = vec4(uC * (0.6 + 0.8 * n), a); OUT; }`,
  }), { always: true, order: 10 });

  P.tick((t, u) => {
    const k = u / T.starsSec, up = upright();
    gu.uK.value = smooth((k - 0.25) / 0.6);
    lu.uK.value = smooth((k - 0.1) / 0.6);
    lu.uTw.value = T.on.twinkle ? T.twinkleDepth * (1 - k) * (D.R.settings?.flash ?? 1) : 0;
    lu.uPx.value = D.min ? 0.004 : D.lo ? 0.0028 : 0.0022;
    // held upright, the band runs up the screen
    neb.rotation.y = up > 0.5 ? Math.PI / 2 : 0;
    neb.position.z = NEB.z + (up > 0.5 ? -60 : 0);
    nu.uK.value = (D.min ? 1.3 : 1) * (1 - smooth((k - 0.55) / 0.35));
    lu.uNeb.value = up > 0.5 ? 0 : nu.uK.value;
    cu.uK.value = smooth((k - 0.8) / 0.2);
    cloud.visible = cu.uK.value > 0;
  });
}
