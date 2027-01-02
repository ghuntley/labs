// Self-contained light effects for the quest sets: flames, drifting motes, halos and shapes formed from smoke.
import * as THREE from '../../../vendor/three.module.min.js';
import { rng } from '../../../core/math.js';

const NOISE = `float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p){ return vn(p) * .5 + vn(p * 2.03 + 7.) * .3 + vn(p * 4.1 + 3.) * .2; }`;
const BILL = `vec3 rt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vec3 upv = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);`;
function quads(n, attrs) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [k, [a, s]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, s));
  g.instanceCount = n; return g;
}
function own(S, geo, mat, order = 6) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; S.trash.push(geo, mat); S.root.add(m); S.tick(() => { if (mat.uniforms.uT) mat.uniforms.uT.value = S.t; }); return m; }
const col = c => new THREE.Color(c);

// Many flames in one draw. list: [[x,y,z,size]]
export function flames(S, list, o = {}) {
  const per = o.per || 3, n = list.length * per, a = new Float32Array(n * 4), b = new Float32Array(n * 4), r = rng(3);
  list.forEach(([x, y, z, s = 1], i) => { for (let k = 0; k < per; k++) { const j = (i * per + k) * 4, q = k ? 0.25 * s : 0, an = k * 2.4; a.set([x + Math.cos(an) * q, y, z + Math.sin(an) * q, s * (k ? 0.7 : 1)], j); b.set([r() * 10, r(), 0, 0], j); } });
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uK: { value: 1 }, uA: { value: col(o.hot || '#ffd890') }, uB: { value: col(o.col || '#ff5a14') }, uI: { value: o.k || 2.2 } },
    vertexShader: `attribute vec4 aP, aS; uniform float uK; varying vec2 vU; varying float vS; void main(){ vU = position.xy; vS = aS.x; ${BILL}
      vec3 c = (modelMatrix * vec4(aP.xyz, 1.)).xyz; float s = aP.w * uK; vec3 side = normalize(vec3(rt.x, 0., rt.z));
      vec3 w = c + side * position.x * .55 * s + vec3(0., (position.y * .5 + .5) * 1.5 * s - .05 * s, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `uniform float uT, uI; uniform vec3 uA, uB; varying vec2 vU; varying float vS; ${NOISE}
      void main(){ float y = vU.y * .5 + .5; vec2 p = vec2(vU.x * 1.6 + vS, y * 2.2 - uT * 2.6); float n = fb(p);
        float x = vU.x + (n - .5) * 1.1 * y; float w = (1. - y) * .85 * smoothstep(0., .18, y) + .05;
        float f = smoothstep(0., .5, 1. - abs(x) / max(w, .01)) * smoothstep(1., .35, y + (n - .5) * .9);
        vec3 c = mix(uB, uA, smoothstep(.3, 1., f) * (1. - y * .6)); gl_FragColor = vec4(c * f * uI, 1.); }` });
  const m = own(S, quads(n, { aP: [a, 4], aS: [b, 4] }), mat); m.level = k => { mat.uniforms.uK.value = Math.max(0.001, k); m.visible = k > 0.01; }; m.tint = (hot, c) => { mat.uniforms.uA.value.set(hot); mat.uniforms.uB.value.set(c); };
  return m;
}

// Soft halos. list: [[x,y,z,r,color]]
export function halos(S, list, o = {}) {
  const n = list.length, a = new Float32Array(n * 4), b = new Float32Array(n * 3);
  list.forEach(([x, y, z, r, c], i) => { a.set([x, y, z, r], i * 4); const q = col(c || o.col || '#ffa850'); b.set([q.r, q.g, q.b], i * 3); });
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uI: { value: o.k || 0.5 } },
    vertexShader: `attribute vec4 aP; attribute vec3 aC; uniform float uT; varying vec2 vU; varying vec3 vC; void main(){ vU = position.xy; vC = aC * (.9 + .1 * sin(uT * 7. + aP.x * 3.)); ${BILL}
      vec3 c = (modelMatrix * vec4(aP.xyz, 1.)).xyz; c += normalize(cameraPosition - c) * min(aP.w * .5, .6); gl_Position = projectionMatrix * viewMatrix * vec4(c + (rt * position.x + upv * position.y) * aP.w, 1.); }`,
    fragmentShader: `uniform float uI; varying vec2 vU; varying vec3 vC; void main(){ float d = max(0., 1. - length(vU)); gl_FragColor = vec4(vC * d * d * d * uI, 1.); }` });
  const m = own(S, quads(n, { aP: [a, 4], aC: [b, 3] }), mat); m.level = k => { mat.uniforms.uI.value = k; m.visible = k > 0.005; }; return m;
}

// Drifting particles in a box: embers, fireflies, dust, leaves, snow, magic. o: {center, size, n, col, col2, r, vel, sway, add, leaf, twinkle}
export function motes(S, o) {
  const n = Math.max(8, Math.round((o.n || 100) * Math.max(0.25, S.q.particles ?? 1))), a = new Float32Array(n * 4), r = rng(o.seed || 9);
  for (let i = 0; i < n * 4; i++) a[i] = r();
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: o.add === false ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uC: { value: new THREE.Vector3(...o.center) }, uS: { value: new THREE.Vector3(...o.size) }, uV: { value: new THREE.Vector3(...(o.vel || [0, 0.5, 0])) }, uA: { value: col(o.col || '#ffb050') }, uB: { value: col(o.col2 || o.col || '#ff7020') }, uP: { value: new THREE.Vector4(o.r || 0.04, o.sway ?? 0.3, o.k || 1.5, o.twinkle ?? 1) } },
    vertexShader: `attribute vec4 aR; uniform float uT; uniform vec3 uC, uS, uV, uA, uB; uniform vec4 uP; varying vec2 vU; varying vec3 vC; varying float vA;
      void main(){ vU = position.xy; ${BILL} float sp = .6 + aR.w * .8; vec3 q = fract(aR.xyz + uV * uT * sp / uS);
        vec3 c = uC + (q - .5) * uS + vec3(sin(uT * .9 + aR.w * 40.), sin(uT * .7 + aR.x * 30.) * .5, cos(uT * .8 + aR.y * 40.)) * uP.y;
        vec3 e = smoothstep(0., .15, q) * smoothstep(1., .85, q); vA = min(e.x, min(e.y, e.z)) * mix(1., .5 + .5 * sin(uT * 3. * sp + aR.z * 50.), uP.w);
        vC = mix(uA, uB, aR.w) * uP.z; vec2 p = position.xy; float s = uP.x * (.5 + aR.x);
        ${o.leaf ? 'float an = uT * 2. * sp + aR.y * 9.; p = mat2(cos(an), sin(an), -sin(an), cos(an)) * (p * vec2(1., .3 + .5 * abs(sin(an * .7))));' : ''}
        gl_Position = projectionMatrix * viewMatrix * vec4(c + (rt * p.x + upv * p.y) * s, 1.); }`,
    fragmentShader: `varying vec2 vU; varying vec3 vC; varying float vA; void main(){ float d = max(0., 1. - length(vU)); ${o.add === false ? `gl_FragColor = vec4(vC, ${o.leaf ? 'smoothstep(0., .3, d)' : 'd * d'} * vA * ${(o.alpha || 0.8).toFixed(2)});` : 'gl_FragColor = vec4(vC * d * d * vA, 1.);'} }` });
  const m = own(S, quads(n, { aR: [a, 4] }), mat); m.u = mat.uniforms; return m;
}

// A column of soft smoke.
export function smoke(S, pos, o = {}) {
  const n = Math.round((o.n || 24) * Math.max(0.4, S.q.particles ?? 1)), a = new Float32Array(n * 4), r = rng(4);
  for (let i = 0; i < n; i++) a.set([i / n, r(), r(), r()], i * 4);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Vector3(...pos) }, uCol: { value: col(o.col || '#8a8490') }, uP: { value: new THREE.Vector4(o.h || 6, o.r || 0.8, o.alpha || 0.25, o.speed || 0.12) } },
    vertexShader: `attribute vec4 aR; uniform float uT; uniform vec3 uC; uniform vec4 uP; varying vec2 vU; varying float vA; varying float vS;
      void main(){ vU = position.xy; vS = aR.y * 10.; ${BILL} float t = fract(aR.x + uT * uP.w); vA = smoothstep(0., .15, t) * smoothstep(1., .5, t) * uP.z;
        vec3 c = uC + vec3(sin(t * 5. + aR.y * 6.) * t * uP.y + t * t * 1.5, t * uP.x, cos(t * 4. + aR.z * 6.) * t * uP.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(c + (rt * position.x + upv * position.y) * uP.y * (.4 + t * 1.3), 1.); }`,
    fragmentShader: `uniform vec3 uCol; uniform float uT; varying vec2 vU; varying float vA; varying float vS; ${NOISE} void main(){ float d = max(0., 1. - length(vU)); gl_FragColor = vec4(uCol, d * d * fb(vU * 1.5 + vS + uT * .1) * 1.6 * vA); }` });
  const m = own(S, quads(n, { aR: [a, 4] }), mat, 5); m.u = mat.uniforms; return m;
}

// ------------------------------------------------------------------ shapes drawn in smoke
// Each painter draws a white silhouette in a 256 box.
const E = (c, x, y, rx, ry, a = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.fill(); };
const Pg = (c, ...p) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); };
const Ln = (c, w, ...p) => { c.lineWidth = w; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
const cut = (c, f) => { c.globalCompositeOperation = 'destination-out'; f(); c.globalCompositeOperation = 'source-over'; };
const bird = (c, x, y, s, d = 1, wing = 0) => { c.save(); c.translate(x, y); c.scale(s * d, s); E(c, 0, 0, 40, 28, -0.2); E(c, 34, -26, 20, 19); Pg(c, 50, -32, 74, -24, 50, -18); Pg(c, -30, -6, -78, -22, -70, 4, -30, 14); if (wing) { Pg(c, -10, -10, -40, -90 * wing, 10, -70 * wing, 20, -10); } cut(c, () => E(c, 40, -30, 4.5, 4.5)); c.restore(); };
const nest = c => { c.beginPath(); c.ellipse(128, 170, 100, 60, 0, 0, Math.PI); c.fill(); cut(c, () => { for (let i = 0; i < 6; i++) Ln(c, 5, 50 + i * 28, 180, 80 + i * 22, 215); }); };
export const SHAPES = {
  waffle(c) { E(c, 128, 140, 105, 80); cut(c, () => { for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) c.fillRect(128 + i * 36 - 11, 140 + j * 38 - 12, 22, 24); }); E(c, 128, 62, 40, 22); E(c, 128, 40, 22, 16); E(c, 128, 20, 10, 10); },
  pram(c) { c.beginPath(); c.ellipse(128, 120, 90, 70, 0, 0, Math.PI); c.fill(); c.beginPath(); c.moveTo(120, 116); c.arc(120, 116, 88, Math.PI, Math.PI * 1.5); c.fill(); cut(c, () => { Ln(c, 5, 120, 116, 60, 50); Ln(c, 5, 120, 116, 95, 32); }); Ln(c, 10, 210, 125, 235, 80, 250, 80); Ln(c, 9, 90, 180, 170, 220); Ln(c, 9, 170, 180, 90, 220); for (const x of [80, 180]) { c.lineWidth = 10; c.beginPath(); c.arc(x, 222, 24, 0, 7); c.stroke(); } },
  unicorn(c) { E(c, 115, 140, 62, 34); Ln(c, 34, 155, 130, 185, 80); E(c, 205, 78, 32, 18, 0.5); Pg(c, 185, 62, 200, 66, 222, 8); for (const [x, d] of [[70, -14], [90, 6], [140, -6], [160, 22]]) Ln(c, 14, x, 160, x + d, 225); Ln(c, 16, 58, 130, 28, 150, 22, 195); Pg(c, 150, 110, 170, 60, 185, 55, 150, 70, 140, 100); cut(c, () => E(c, 200, 74, 4, 4)); },
  nest(c) { nest(c); bird(c, 95, 130, 1.25, 1); bird(c, 180, 152, 0.7, -1); },
  bird(c) { bird(c, 128, 150, 1.5, 1, 1); },
  chick(c) { c.save(); c.translate(128, 128); c.rotate(0.5); E(c, 0, 10, 55, 50); E(c, 0, -45, 38, 34); Pg(c, -12, -40, 12, -40, 0, -18); Pg(c, -45, 0, -110, -50, -95, 10, -50, 30); Pg(c, 45, 0, 110, -50, 95, 10, 50, 30); cut(c, () => { E(c, -15, -52, 7, 9); E(c, 15, -52, 7, 9); }); Ln(c, 7, -20, 55, -28, 90); Ln(c, 7, 20, 55, 28, 90); c.restore(); },
  empty(c) { nest(c); bird(c, 128, 145, 0.9, 1); },
  face(c) { E(c, 128, 105, 62, 75); Pg(c, 70, 120, 186, 120, 170, 200, 128, 250, 86, 200); E(c, 62, 110, 12, 20); E(c, 194, 110, 12, 20); cut(c, () => { for (const x of [102, 154]) { c.lineWidth = 7; c.beginPath(); c.arc(x, 100, 20, 0, 7); c.stroke(); E(c, x, 100, 6, 6); } Ln(c, 6, 80, 72, 120, 78); Ln(c, 6, 136, 78, 176, 72); E(c, 128, 165, 22, 12); Ln(c, 5, 128, 105, 120, 135, 134, 138); }); },
  crown(c) { Pg(c, 40, 200, 25, 80, 85, 130, 128, 50, 171, 130, 231, 80, 216, 200); for (const [x, y] of [[25, 75], [128, 45], [231, 75]]) E(c, x, y, 14, 14); cut(c, () => { c.fillRect(40, 170, 180, 8); E(c, 128, 145, 12, 12); }); },
  heart(c) { c.beginPath(); c.moveTo(128, 220); c.bezierCurveTo(-20, 120, 60, 10, 128, 80); c.bezierCurveTo(196, 10, 276, 120, 128, 220); c.fill(); },
  star(c) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 50 : 115; c.lineTo(128 + Math.cos(a) * r, 132 + Math.sin(a) * r); } c.fill(); },
  spiral(c) { c.lineWidth = 16; c.beginPath(); for (let i = 0; i < 80; i++) { const a = i * 0.22, r = 8 + i * 1.3; c.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } c.stroke(); },
};
const samples = {};
function sample(name, n) {
  const key = name + n; if (samples[key]) return samples[key];
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d', { willReadFrequently: true }); c.fillStyle = c.strokeStyle = '#fff'; c.lineCap = c.lineJoin = 'round';
  (SHAPES[name] || SHAPES.spiral)(c); const d = c.getImageData(0, 0, 256, 256).data, pts = [];
  for (let y = 0; y < 256; y += 2) for (let x = 0; x < 256; x += 2) if (d[(y * 256 + x) * 4 + 3] > 128) pts.push([x / 128 - 1, 1 - y / 128]);
  const r = rng(name.length * 13), out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const p = pts[Math.floor(r() * pts.length)] || [0, 0]; out[i * 2] = p[0] + (r() - 0.5) * 0.015; out[i * 2 + 1] = p[1] + (r() - 0.5) * 0.015; }
  return (samples[key] = out);
}

// A cloud of glowing smoke that gathers into shapes. Drive with set({shape, form 0..1, pos, size, alpha, col}).
export function vision(S, o = {}) {
  const n = Math.round(900 * Math.max(0.35, S.q.particles ?? 1)), P = new Float32Array(n * 3), R = new Float32Array(n * 4), r = rng(21);
  for (let i = 0; i < n * 4; i++) R[i] = r();
  const geo = quads(n, { aP: [P, 3], aR: [R, 4] });
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uCol: { value: col(o.col || '#5ab0ff') }, uP: { value: new THREE.Vector3(0.1, 0, 0.12) } },
    vertexShader: `attribute vec3 aP; attribute vec4 aR; uniform vec3 uP; uniform float uT; varying vec2 vU; varying float vA; varying float vS; void main(){ vU = position.xy; vS = aR.x * 20.; ${BILL}
      vA = uP.y * (.5 + aR.y * .7); gl_Position = projectionMatrix * viewMatrix * vec4(aP + (rt * position.x + upv * position.y) * uP.x * (.6 + aR.z * .8), 1.); }`,
    fragmentShader: `uniform vec3 uCol; uniform float uT; varying vec2 vU; varying float vA; varying float vS; ${NOISE} void main(){ float d = max(0., 1. - length(vU)); gl_FragColor = vec4(uCol * d * d * (.4 + vn(vU * 2. + vS + uT * .8)) * vA, 1.); }` });
  const m = own(S, geo, mat, 7), st = { shape: 'spiral', form: 0, pos: [0, 0, 0], size: 1.5, alpha: 0, from: null };
  let first = true; const right = new THREE.Vector3();
  S.tick(dt => {
    m.visible = st.alpha > 0.01; if (!m.visible) { first = true; return; }
    const T = sample(st.shape, n), cam = S.R.camera; right.setFromMatrixColumn(cam.matrixWorld, 0); right.y = 0; right.normalize();
    const f = st.form, k = first ? 1 : 1 - Math.exp(-(dt || 0.016) * (3 + f * 6)), t = S.t, src = st.from || [st.pos[0], st.pos[1] - 2.5, st.pos[2]]; first = false;
    for (let i = 0; i < n; i++) {
      const a = R[i * 4], b = R[i * 4 + 1], c = R[i * 4 + 2], d = R[i * 4 + 3], fi = Math.min(1, Math.max(0, f * 1.4 - d * 0.4));
      const ang = a * 6.283 + t * (0.4 + b * 0.5), rad = st.size * (0.3 + c * 0.9), h = (b + t * 0.08) % 1;
      const cx = src[0] + (st.pos[0] - src[0]) * Math.min(1, h * 2) + Math.cos(ang) * rad * h, cy = src[1] + (st.pos[1] - src[1] + st.size) * h, cz = src[2] + (st.pos[2] - src[2]) * Math.min(1, h * 2) + Math.sin(ang) * rad * h;
      const w = 0.03 * st.size, tx = T[i * 2] * st.size + Math.sin(t * 1.3 + a * 20) * w, ty = T[i * 2 + 1] * st.size + Math.cos(t * 1.1 + b * 20) * w, tz = (c - 0.5) * 0.25 * st.size;
      const gx = st.pos[0] + right.x * tx - right.z * tz, gy = st.pos[1] + ty, gz = st.pos[2] + right.z * tx + right.x * tz;
      P[i * 3] += (cx + (gx - cx) * fi - P[i * 3]) * k; P[i * 3 + 1] += (cy + (gy - cy) * fi - P[i * 3 + 1]) * k; P[i * 3 + 2] += (cz + (gz - cz) * fi - P[i * 3 + 2]) * k;
    }
    geo.attributes.aP.needsUpdate = true;
    mat.uniforms.uP.value.set(st.size * (0.2 - f * 0.1), st.alpha * (0.1 + f * 0.06) * (900 / n) ** 0.5, 0);
  });
  return { set(p) { Object.assign(st, p); if (p.col) mat.uniforms.uCol.value.set(p.col); }, st, mesh: m };
}

// A swirling column of magic.
export function vortex(S, pos, o = {}) {
  const geo = new THREE.CylinderGeometry(o.r1 || 1.2, o.r0 || 2, o.h || 8, 32, 8, true).translate(0, (o.h || 8) / 2, 0);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uI: { value: 0 }, uA: { value: col(o.col || '#b080ff') }, uB: { value: col(o.col2 || '#60e0ff') } },
    vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vF = abs(dot(normalize(mat3(modelMatrix) * normal), normalize(cameraPosition - w.xyz))); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT, uI; uniform vec3 uA, uB; varying vec2 vU; varying float vF; ${NOISE} void main(){ float a = vU.x * 6.2832; vec2 p = vec2(cos(a + vU.y * 6. - uT * 3.), sin(a + vU.y * 6. - uT * 3.)) * 1.5 + vU.y * 3. - uT;
      float n = fb(p * 1.5); float k = smoothstep(.4, .8, n) * smoothstep(0., .1, vU.y) * smoothstep(1., .5, vU.y) * vF; gl_FragColor = vec4(mix(uA, uB, n) * k * uI * 2., 1.); }` });
  const m = own(S, geo, mat, 7); m.position.fromArray(pos); m.visible = false; m.level = k => { mat.uniforms.uI.value = k; m.visible = k > 0.01; }; return m;
}
