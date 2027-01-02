// Scenery seen through the windows of interiors. Self-shaded, so it keeps its own daylight whatever the room's lighting.
import * as THREE from '../gfx/three.js';
import { SU, tier } from '../fleet/surf.js';
import { fbm, rng, smooth, clamp } from '../core/util.js';
import { NOISE, warpTunnel } from './fx.js';

const C = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);

// kind: sand, grass, rock. o: { y, size, amp, flat, sun, amb, fog, dens, a, b, dir }
export function land(o = {}) {
  const n = tier().detail ? 110 : 60, size = o.size || 1400, y0 = o.y ?? -0.6, amp = o.amp ?? 18, flat = o.flat ?? 12, seed = o.seed || 5;
  const H = o.height || ((x, z) => {
    const d = Math.hypot(x, z), k = smooth(clamp((d - flat) / 45, 0, 1));
    let h;
    if (o.kind === 'grass') h = (fbm(x * 0.006, z * 0.006, seed, 4) - 0.4) * amp + smooth(clamp((d - 300) / 600, 0, 1)) * fbm(x * 0.003, z * 0.003, seed + 9, 4) * amp * 6;
    else { const w = fbm(x * 0.01, z * 0.01, seed, 3) * 6, r = 1 - Math.abs(Math.sin(x * 0.035 + z * 0.02 + w)); h = (r * r * 0.8 + fbm(x * 0.02, z * 0.02, seed + 3, 3) * 0.5) * amp * (0.8 + d / 250); }
    return y0 + h * k;
  });
  const P = new Float32Array((n + 1) * (n + 1) * 3), I = [];
  const ax = i => { const t = i / n * 2 - 1; return Math.sign(t) * Math.abs(t) ** 2.2 * size; };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = ax(i), z = ax(j), k = (j * (n + 1) + i) * 3; P[k] = x; P[k + 1] = H(x, z); P[k + 2] = z; if (i < n && j < n) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({
    uniforms: { uA: { value: C(o.a ?? 0xd8a870) }, uB: { value: C(o.b ?? 0xb88050) }, uSun: { value: C(o.sun ?? 0xfff0d8, o.power ?? 1.6) }, uAmb: { value: C(o.amb ?? 0x8090b0, o.ambK ?? 0.5) }, uFog: { value: C(o.fog ?? 0xc8c0b8) }, uD: { value: new THREE.Vector3(...(o.dir || [-0.6, 0.5, 0.4])).normalize() }, uK: { value: new THREE.Vector2(o.dens ?? 0.0018, o.kind === 'grass' ? 1 : 0) } },
    vertexShader: 'varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uA, uB, uSun, uAmb, uFog, uD; uniform vec2 uK; varying vec3 vP, vN; ${NOISE}
      void main(){ float d = length(vP); vec3 n = normalize(vN);
        float f = fb(vP.xz * .05), f2 = vn(vP.xz * 1.3);
        vec3 c = mix(uA, uB, smoothstep(.3, .7, f)) * (.9 + .2 * f2);
        if (uK.y < .5) { float r = sin((vP.x + vP.z * .6) * 7. + f * 30.) * (1. - smoothstep(8., 40., d)) * smoothstep(.3, .6, f); n = normalize(n + vec3(r * .07, 0., r * .05)); }
        else c *= .8 + .4 * vn(vP.xz * .4);
        vec3 l = c * (uSun * max(dot(n, uD), 0.) + uAmb * (.6 + .4 * n.y));
        gl_FragColor = vec4(mix(l, uFog, 1. - exp(-d * uK.x)), 1.); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.userData.height = H; mesh.frustumCulled = false;
  return mesh;
}

// A ring of towers with lit windows.
export function skyline(o = {}) {
  const r = rng(o.seed || 11), n = o.n || (tier().detail ? 160 : 80), P = [], N = [], S = [], I = [];
  const r0 = o.r0 ?? 120, r1 = o.r1 ?? 600, y0 = o.y ?? -150;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = r0 + (r1 - r0) * r() ** 0.7, x = Math.sin(a) * d, z = Math.cos(a) * d, w = r.range(10, 30), h = r.range(60, o.tall || 320) * (0.6 + d / r1), s = r();
    for (let t = 0; t < (s > 0.6 ? 2 : 1); t++) {
      const ww = w * (t ? 0.6 : 1), ya = t ? y0 + h : y0, yb = t ? y0 + h * 1.25 : y0 + h;
      for (let f = 0; f < 4; f++) {
        const q = a + f * Math.PI / 2 + 0.4, nx = Math.sin(q), nz = Math.cos(q), tx = nz, tz = -nx, b = P.length / 3;
        for (const [u, v] of [[-1, ya], [1, ya], [1, yb], [-1, yb]]) { P.push(x + nx * ww + tx * ww * u, v, z + nz * ww + tz * ww * u); N.push(nx, 0, nz); S.push(u * ww, v, s); }
        I.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 3)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { sTime: SU.sTime, uFog: { value: C(o.fog ?? 0x2a1838) }, uWall: { value: C(o.wall ?? 0x14121c) }, uL1: { value: C(o.l1 ?? 0xffc070) }, uL2: { value: C(o.l2 ?? 0x60c0ff) }, uK: { value: new THREE.Vector3(o.dens ?? 0.002, o.glow ?? 1.6, y0) } },
    vertexShader: 'attribute vec3 aS; varying vec3 vS, vP, vN; void main(){ vS = aS; vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uFog, uWall, uL1, uL2, uK; uniform float sTime; varying vec3 vS, vP, vN; ${NOISE}
      void main(){ vec2 q = vS.xy / vec2(3., 4.); vec2 id = floor(q) + floor(vS.z * 97.) + floor(vN.xz * 3.); vec2 f = fract(q);
        float h = h21(id), win = step(.2, f.x) * step(f.x, .8) * step(.25, f.y) * step(f.y, .75);
        float d = length(vP.xz), far = smoothstep(200., 700., d);
        vec3 lc = mix(uL1, uL2, step(.7, fract(vS.z * 7.)));
        float on = step(.62, h) * (.5 + h21(id + 3.));
        vec3 c = uWall * (.7 + .5 * vN.x) + lc * mix(win * on, .18, far) * uK.y;
        c += lc * step(.985, fract(vS.y / 60. + vS.z)) * 2. * step(.5, vS.z);
        float fog = clamp(1. - exp(-d * uK.x) + smoothstep(uK.z + 120., uK.z, vP.y) * .6, 0., 1.);
        gl_FragColor = vec4(mix(c, uFog, fog), 1.); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
}

// Motes of dust drifting past, which sells motion in space.
export function motes(n = 300, box = 120, speed = 6, color = 0xaabbdd) {
  const r = rng(3), P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = r();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uC: { value: C(color) }, uS: { value: new THREE.Vector3(box, speed, 1) } },
    vertexShader: `uniform float uT; uniform vec3 uS; varying float vA; void main(){ vec3 p = position; p.z = fract(p.z - uT / uS.x); vec3 w = (p - .5) * uS.x;
      vA = smoothstep(0., .15, p.z) * smoothstep(1., .7, p.z) * smoothstep(4., 12., length(w.xy)) * uS.z * (.3 + fract(position.x * 91.));
      vec4 mv = modelViewMatrix * vec4(w, 1.); gl_PointSize = clamp(60. / -mv.z, 1., 4.); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(uC * vA * smoothstep(.5, 0., d), 1.); }',
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; return pts;
}

// The inside of a colossal ear canal, rushing past.
export function canal(r = 14, len = 400) {
  const g = new THREE.CylinderGeometry(r, r, len, 40, 60, true); g.rotateX(Math.PI / 2); g.translate(0, 0, len * 0.4);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { uT: { value: 0 } },
    vertexShader: `uniform float uT; varying vec3 vP; varying float vW; void main(){ vec3 p = position; float a = atan(p.y, p.x), z = p.z + uT;
      float w = sin(z * .35) * .06 + sin(a * 5. + z * .1) * .05 + sin(z * .07 + a * 2.) * .1; p.xy *= 1. + w; p.x += sin(p.z * .012) * p.z * .08; vW = w; vP = vec3(position.xy, z);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); vP = vec3(a, z, position.z); }`,
    fragmentShader: `varying vec3 vP; varying float vW; ${NOISE}
      void main(){ vec2 q = vec2(cos(vP.x), sin(vP.x)) * 3.; float f = fb(q + vP.y * .08), rib = .5 + .5 * sin(vP.y * .35);
        vec3 c = mix(vec3(.35, .08, .07), vec3(.75, .35, .25), f) * (.4 + .8 * rib);
        float lamp = smoothstep(.96, 1., sin(vP.y * .2)) * step(.6, sin(vP.x * 4.));
        c += vec3(3., 1.6, .8) * lamp;
        float d = max(vP.z, 0.); c *= 1.4 / (1. + d * .03);
        gl_FragColor = vec4(mix(c, vec3(.25, .05, .04), smoothstep(40., 300., d)), 1.); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
}

const LOOKS = {
  desert: { a: 0xd8a878, b: 0xc08a5c, sun: 0xfff0d8, power: 1.5, amb: 0x90a0c0, ambK: 0.55, fog: 0xc8c4c0, win: 0xffe8c8, winK: 1.6, dir: [-0.8, 0.35, 0.3], amp: 14, flat: 10 },
  night: { a: 0xa89080, b: 0x806858, sun: 0x8098e0, power: 0.25, amb: 0x405080, ambK: 0.15, fog: 0x0c1020, win: 0x6080ff, winK: 0.5 },
  dusk: { a: 0xc89070, b: 0xa06850, sun: 0xff9060, power: 0.9, amb: 0x7060a0, ambK: 0.4, fog: 0x806070, dir: [-0.8, 0.2, 0.5], win: 0xff9060, winK: 1.2 },
  day: { kind: 'grass', a: 0x5a7a30, b: 0x3a5a28, sun: 0xfff4e0, power: 1.5, amb: 0x90a8d0, ambK: 0.6, fog: 0xb0c4d8, amp: 30, win: 0xe8f0ff, winK: 1.6 },
};

// Dress the view outside. Returns { set(warp, plaid, dt), win, winK, dispose }.
export function outside(B, kind = 'space', o = {}) {
  const root = new THREE.Group(); B.root.add(root);
  const out = { root, win: new THREE.Color(0x8aa8ff), winK: 1, moving: false };
  let mo = null, tun = null, cn = null;
  if (LOOKS[kind]) { const L = LOOKS[kind]; root.add(land({ ...L, ...o })); out.win.set(L.win); out.winK = L.winK; }
  else if (kind === 'city') { root.add(skyline({ y: -60, r0: 80, r1: 700, tall: 260, ...o })); root.add(land({ y: -60, amp: 0, a: 0x201c28, b: 0x181420, power: 0.2, ambK: 0.3, fog: 0x2a1838 })); out.win.set(0xc080ff); }
  else if (kind === 'canal') { cn = canal(); cn.position.y = 1; root.add(cn); out.win.set(0xff8060); out.winK = 1.3; }
  else {
    out.moving = true;
    if (tier().maps) { mo = motes(tier().detail ? 400 : 150, 160, 8); root.add(mo); }
    tun = warpTunnel(o.r || 60, o.len || 600); tun.position.y = 1.5; root.add(tun);
  }
  let t = 0;
  out.set = (warp, plaid, dt) => {
    t += dt;
    if (kind === 'hyper') warp = Math.max(warp, 1);
    if (mo) { mo.material.uniforms.uT.value += dt * 8; mo.visible = warp < 0.5; }
    if (tun) tun.userData.set(warp, plaid);
    if (cn) cn.material.uniforms.uT.value = t * 40;
  };
  out.dispose = () => root.traverse(c => { c.geometry?.dispose(); c.material?.dispose(); });
  return out;
}
