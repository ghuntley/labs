// Shapes and materials of the bowling view: pins, balls, the oiled lane and its mirror.
import * as THREE from '../gfx/three.js';
import { patch, extend, matQuality } from '../gfx/materials.js';
import { canvasTex } from '../app/kit.js';
import { LANE, SPEC, PROFILE, SPOTS } from './lane.js';
import { mulberry } from '../core/world.js';

const f = v => v.toFixed(4);

// ---------------------------------------------------------------- pins
export function pinGeometry(seg = 20, rows = 28) {
  // smooth the regulation profile
  const P = PROFILE.map(([h, r]) => new THREE.Vector3(r, h, 0)), curve = new THREE.SplineCurve(P.map(p => new THREE.Vector2(p.x, p.y)));
  const pts = [new THREE.Vector2(0, 0.004), new THREE.Vector2(PROFILE[0][1] * 0.8, 0.004), new THREE.Vector2(PROFILE[0][1], 0)];
  for (let i = 1; i <= rows; i++) { const p = curve.getPoint(i / rows); pts.push(new THREE.Vector2(Math.max(0, p.x), Math.min(SPEC.pinH, p.y))); }
  pts[pts.length - 1].set(0, SPEC.pinH);
  const g = new THREE.LatheGeometry(pts, seg), pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setY(i, pos.getY(i) / SPEC.pinH);
  g.translate(0, -SPEC.pinCg, 0);
  return g;
}

export function pinTexture(size = 512) {
  return canvasTex(size, size, (x, W, H) => {
    const Y = h => H * (1 - h / SPEC.pinH), r = mulberry(11);
    x.fillStyle = '#f3efe6'; x.fillRect(0, 0, W, H);
    // scuffs around the belly
    for (let i = 0; i < 90; i++) {
      const cx = r() * W, cy = Y(0.06 + r() * 0.14), l = 4 + r() * 26;
      x.strokeStyle = `rgba(90,80,70,${0.04 + r() * 0.1})`; x.lineWidth = 1 + r() * 2.5; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + l, cy + (r() - 0.5) * 8); x.stroke();
    }
    const red = '#c4161c';
    // two bands and a crown of points between them
    x.fillStyle = red;
    x.fillRect(0, Y(0.292), W, Y(0.284) - Y(0.292)); x.fillRect(0, Y(0.232), W, Y(0.224) - Y(0.232));
    const n = 10, w = W / n;
    for (let i = 0; i < n; i++) {
      const a = i * w;
      x.beginPath(); x.moveTo(a, Y(0.238)); x.lineTo(a + w, Y(0.238)); x.lineTo(a + w, Y(0.25)); x.lineTo(a + w * 0.82, Y(0.272)); x.lineTo(a + w * 0.68, Y(0.256));
      x.lineTo(a + w * 0.5, Y(0.278)); x.lineTo(a + w * 0.32, Y(0.256)); x.lineTo(a + w * 0.18, Y(0.272)); x.lineTo(a, Y(0.25)); x.fill();
    }
    // maker's mark on the belly
    for (const c of [0.25, 0.75]) {
      const cx = c * W, cy = Y(0.125), s = W * 0.07;
      x.fillStyle = red; x.beginPath();
      for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, q = i % 2 ? s * 0.35 : i % 4 ? s * 0.7 : s * 1.1; x.lineTo(cx + Math.cos(a) * q * 0.8, cy + Math.sin(a) * q); }
      x.fill(); x.fillStyle = '#f3efe6'; x.beginPath(); x.arc(cx, cy, s * 0.2, 0, 7); x.fill();
    }
    // base ring
    const g = x.createLinearGradient(0, Y(0.03), 0, H); g.addColorStop(0, 'rgba(60,50,40,0)'); g.addColorStop(0.6, 'rgba(60,50,40,.25)'); g.addColorStop(0.62, '#1c1a18'); g.addColorStop(1, '#1c1a18');
    x.fillStyle = g; x.fillRect(0, Y(0.03), W, H - Y(0.03));
  });
}

// Extra light that the deck lamps throw on whatever stands under them. uDeck: (strength, ...) in world terms.
const DECKLIGHT = `
uniform vec4 uDeck; uniform vec3 uDeckCol;
vec3 deckLight(vec3 P, vec3 N){
  if (uDeck.x <= 0.0) return vec3(0.0);
  float k = smoothstep(uDeck.y + 2.5, uDeck.y - 0.3, P.z) * uDeck.x;
  vec3 L = normalize(vec3(0.0, 0.75, 0.66));
  return uDeckCol * k * (0.35 + 0.65 * max(dot(N, L), 0.0));
}`;
export const deckU = { uDeck: { value: new THREE.Vector4(0, -17.7, 0, 0) }, uDeckCol: { value: new THREE.Color(1, 0.95, 0.88) }, uLift: { value: 0 } };

export function pinMaterial(map) {
  if (matQuality.level === 0) return patch(new THREE.MeshLambertMaterial({ map }), { key: 'bpin', bake: false, vol: true, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.35;' });
  const m = matQuality.level >= 2 ? new THREE.MeshPhysicalMaterial({ map, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.12 }) : new THREE.MeshStandardMaterial({ map, roughness: 0.3 });
  return patch(m, { key: 'bpin', bake: false, vol: true, uniforms: deckU, fhead: DECKLIGHT + 'uniform float uLift;',
    pre: 'gE += deckLight(vWPos, inverseTransformDirection(normal, viewMatrix)) + vec3(uLift);' });
}

// ---------------------------------------------------------------- balls
const NOISE3 = `
float bh(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bh(i), bh(i + vec3(1,0,0)), f.x), mix(bh(i + vec3(0,1,0)), bh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(bh(i + vec3(0,0,1)), bh(i + vec3(1,0,1)), f.x), mix(bh(i + vec3(0,1,1)), bh(i + vec3(1,1,1)), f.x), f.y), f.z); }
float bf(vec3 p){ return bn(p) * 0.55 + bn(p * 2.03 + 7.1) * 0.3 + bn(p * 4.1 + 3.3) * 0.15; }
`;

export function ballMaterial(color) {
  const c = new THREE.Color(color), hsl = {}; c.getHSL(hsl);
  const c2 = new THREE.Color().setHSL((hsl.h + 0.06) % 1, Math.min(1, hsl.s * 1.1), Math.min(0.8, hsl.l * 1.7 + 0.12));
  const c3 = new THREE.Color().setHSL(hsl.h, hsl.s, hsl.l * 0.3);
  if (matQuality.level === 0) return patch(new THREE.MeshLambertMaterial({ color: c }), { key: 'bball0', bake: false, vol: true });
  const m = matQuality.level >= 2 ? new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.18, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.04 }) : new THREE.MeshStandardMaterial({ color: c, roughness: 0.15, metalness: 0.1 });
  const U = { ...deckU, uC2: { value: c2 }, uC3: { value: c3 }, uSeed: { value: hsl.h * 37 + hsl.l * 11 } };
  patch(m, { key: 'bball', bake: false, vol: true, uniforms: U, vhead: 'varying vec3 vO;', vert: 'vO = position;',
    fhead: DECKLIGHT + NOISE3 + 'uniform float uLift; uniform vec3 uC2; uniform vec3 uC3; uniform float uSeed; varying vec3 vO; float hole = 0.0;',
    frag: `{ vec3 d = normalize(vO); vec3 p = d * 1.6 + uSeed;
      vec3 q = vec3(bf(p), bf(p + 5.2), bf(p + 9.7));
      float s = bf(p * 1.3 + q * 2.6);
      float band = 0.5 + 0.5 * sin(s * 16.0 + q.x * 5.0);
      vec3 col = mix(uC3, diffuseColor.rgb, smoothstep(0.25, 0.6, s));
      col = mix(col, uC2, smoothstep(0.55, 1.0, band) * 0.75);
      col += uC2 * pow(band, 12.0) * 0.5;
      // finger and thumb holes
      float h1 = length(d - normalize(vec3(0.16, 0.3, 1.0))), h2 = length(d - normalize(vec3(-0.16, 0.3, 1.0))), h3 = length(d - normalize(vec3(0.0, -0.42, 1.0)));
      float hd = min(min(h1, h2) / 0.105, h3 / 0.125);
      hole = 1.0 - smoothstep(0.92, 1.05, hd);
      float rim = (1.0 - smoothstep(1.0, 1.3, hd)) * (1.0 - hole);
      diffuseColor.rgb = mix(col * (1.0 + rim * 0.4), vec3(0.01), hole); }`,
    pre: 'gE += deckLight(vWPos, inverseTransformDirection(normal, viewMatrix)) + vec3(uLift); gAO *= 1.0 - hole * 0.95;',
    light: 'reflectedLight.directSpecular *= 1.0 - hole; reflectedLight.indirectSpecular *= 1.0 - hole;' });
  return m;
}

// ---------------------------------------------------------------- the mirror in the floor
export class Mirror {
  constructor(view, scale = 0.5) {
    this.v = view; this.scale = scale; this.cam = new THREE.PerspectiveCamera(); this.mat = new THREE.Matrix4();
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.hide = []; this.y = 0;
  }
  render() {
    const v = this.v, cam = v.cam, mc = this.cam, y = this.y;
    const w = Math.max(64, Math.round(v.W * this.scale)), h = Math.max(64, Math.round(v.H * this.scale));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    cam.updateMatrixWorld();
    const p = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
    if (p.y <= y + 0.01) return false;
    const R = new THREE.Matrix4().extractRotation(cam.matrixWorld);
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(R).add(p), up = new THREE.Vector3(0, 1, 0).applyMatrix4(R);
    const fl = q => { q.y = 2 * y - q.y; return q; };
    mc.position.copy(fl(p.clone())); mc.up.set(up.x, -up.y, up.z); mc.lookAt(fl(look));
    mc.near = cam.near; mc.far = 120; mc.updateMatrixWorld();
    mc.projectionMatrix.copy(cam.projectionMatrix);
    this.mat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse);
    // clip everything beneath the floor
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + 0.002).applyMatrix4(mc.matrixWorldInverse);
    const c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = mc.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
    const off = [...this.hide, v.contacts.mesh, v.fx.alpha.mesh, ...v.fx.objs].filter(o => o.visible);
    off.forEach(o => (o.visible = false));
    const r = v.r, prev = r.getRenderTarget(), sh = r.shadowMap.autoUpdate, tm = r.toneMapping;
    r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this.rt); r.clear(); r.render(v.scene, mc);
    r.setRenderTarget(prev); r.shadowMap.autoUpdate = sh; r.toneMapping = tm;
    off.forEach(o => (o.visible = true));
    return true;
  }
  dispose() { this.rt.dispose(); }
}

// ---------------------------------------------------------------- the lane
// Geometry attribute aLane: (x across the lane, distance down it, lane index, 1 on the approach).
export function laneMaterial({ map, mirror }) {
  const simple = matQuality.level === 0;
  const m = simple ? new THREE.MeshLambertMaterial({ map }) : new THREE.MeshStandardMaterial({ map, roughness: 0.3 });
  const U = { ...deckU, tMirror: { value: mirror ? mirror.rt.texture : null }, uMirror: { value: mirror ? mirror.mat : new THREE.Matrix4() }, uGloss: { value: 1 }, uFoul: { value: new THREE.Vector2(99, 0) }, uDark: { value: new THREE.Vector2(99, -99) }, uTint: { value: new THREE.Color(0.8, 0.78, 0.76) } };
  m.userData.u = U;
  const spots = SPOTS.map(([x, d]) => `vec2(${f(x)}, ${f(d)})`).join(',');
  const head = `
varying vec4 vLane; uniform sampler2D tMirror; uniform mat4 uMirror; uniform float uGloss; uniform vec2 uFoul; uniform vec2 uDark; uniform vec3 uTint;
${DECKLIGHT}
float lh(float n){ return fract(sin(n * 91.345) * 47453.5453); }
float ink = 0.0; float oil = 0.0; float gl = 1.0; vec2 wob = vec2(0.0);
float band(float v, float c, float w, float aa){ return 1.0 - smoothstep(w - aa, w + aa, abs(v - c)); }
`;
  const frag = `{
  float x = vLane.x, d = vLane.y, li = vLane.z; bool app = vLane.w > 0.5;
  vec2 aa = max(fwidth(vLane.xy), vec2(0.0004));
  float bi = floor((x + ${f(SPEC.half)}) / ${f(SPEC.board)});
  float off = lh(li + 3.0);
  vec3 wood = texture2D(map, vec2((x + ${f(SPEC.half)}) / ${f(LANE.width)}, d / 2.4 + off)).rgb;
  // each board its own tone, broken at staggered joints
  float seg = floor(d / 1.7 + lh(bi + li * 7.0) * 5.0);
  float tone = lh(bi * 1.37 + seg * 3.1 + li * 11.0);
  float fade = 1.0 - smoothstep(0.006, 0.03, aa.x);
  wood *= mix(1.0, 0.94 + 0.12 * tone, fade);
  if (!app) {
    // pine between the maple heads and the deck
    float pine = smoothstep(4.9, 5.3, d + (lh(bi + li) - 0.5) * 0.5) * (1.0 - smoothstep(17.3, 17.5, d + (lh(bi * 3.0) - 0.5) * 0.3));
    wood = mix(wood, wood * vec3(1.0, 0.92, 0.8) * mix(1.0, 0.95 + 0.1 * tone, fade), pine);
    // ball track wear
    float tq = (x - 0.22 + d * 0.008) / 0.09; float trk = exp(-tq * tq) * (1.0 - smoothstep(6.0, 14.0, d));
    wood *= 1.0 - trk * 0.07;
  }
  float b = (${f(SPEC.half)} - x) / ${f(SPEC.board)}; // boards from the right edge
  float k = floor((b - 2.5) / 5.0); float bc = k * 5.0 + 5.0; float bx = (b - bc) * ${f(SPEC.board)};
  float inb = step(4.0, bc) * step(bc, 36.0);
  float mark = 0.0;
  if (!app) {
    // arrows
    float ad = ${f(SPEC.arrows)} - abs(k - 3.0) * 0.3; float t = (d - ad) / 0.16;
    float aw = 0.016 * (1.0 - t);
    mark = inb * step(0.0, t) * step(t, 1.0) * (1.0 - smoothstep(aw - aa.x, aw + aa.x, abs(bx)));
    // guide dots
    float db = min(b, 39.0 - b); float dd = 9.0;
    dd = min(dd, abs(db - 3.0)); dd = min(dd, abs(db - 5.0)); dd = min(dd, abs(db - 8.0)); dd = min(dd, abs(db - 11.0)); dd = min(dd, abs(db - 14.0));
    mark = max(mark, 1.0 - smoothstep(0.011, 0.011 + aa.x + aa.y, length(vec2(dd * ${f(SPEC.board)}, d - ${f(SPEC.dots)}))));
    // range finders
    mark = max(mark, band(abs(b - 19.5), 10.0, 0.5, 0.3) * band(d, 11.5, 0.45, aa.y) * 0.8);
    // foul line
    float fl = band(d, 0.012, 0.012, aa.y);
    wood = mix(wood, vec3(0.25, 0.02, 0.015), fl);
    if (d > ${f(LANE.length - 0.1)}) {
      const vec2 S[10] = vec2[10](${spots});
      for (int i = 0; i < 10; i++) mark = max(mark, (1.0 - smoothstep(0.026, 0.03, length(vec2(x, d) - S[i]))) * 0.5);
    }
    float edge = clamp((abs(x) / ${f(SPEC.half)} - 0.45) / 0.45, 0.0, 1.0);
    oil = 1.0 - smoothstep(${f(SPEC.oil - 2.4)} - edge * 1.2, ${f(SPEC.oil + 0.6)} - edge * 1.2, d);
    oil *= 1.0 - edge * 0.3;
    gl = mix(0.8, 1.15, oil);
  } else {
    float r1 = length(vec2(bx, d + 3.66)), r2 = length(vec2(bx, d + 4.5)), r3 = length(vec2(bx, d + 0.08));
    mark = inb * (1.0 - smoothstep(0.011, 0.011 + aa.x + aa.y, min(min(r1, r2), r3)));
    mark = max(mark, band(abs(x), ${f(LANE.pitch / 2)}, 0.012, aa.x) * 0.6);
    gl = 0.55;
  }
  ink = mark;
  wood = mix(wood, vec3(0.07, 0.03, 0.02), mark * 0.92);
  vec3 nz = texture2D(uNoise, vec2(x * 1.3 + li, d * 0.21)).rgb;
  wob = (nz.rg - 0.5) * vec2(0.0012, 0.004);
  if (li >= uDark.x && li <= uDark.y) wood *= 0.8;
  diffuseColor.rgb = wood * uTint;
}`;
  patch(m, { key: 'blane' + (mirror ? 'm' : ''), bake: false, vol: true, uniforms: U,
    vhead: 'attribute vec4 aLane; varying vec4 vLane;', vert: 'vLane = aLane;', fhead: head, frag,
    pre: `gE += deckLight(vWPos, vec3(0.0, 1.0, 0.0)) * 0.8; if (vLane.z >= uDark.x && vLane.z <= uDark.y && vLane.w < 0.5) gE *= 0.35;`,
    light: `
    ${mirror ? `{ vec4 mc = uMirror * vec4(vWPos, 1.0); vec2 mu = mc.xy / mc.w + wob;
      float nv = saturate(dot(normal, normalize(vViewPosition)));
      float F = 0.05 + 0.95 * pow(1.0 - nv, 4.0);
      float lod = mix(1.4, 0.5, oil) + (vLane.w > 0.5 ? 2.0 : 0.0);
      vec3 R = textureLod(tMirror, mu, lod).rgb * 0.5 + textureLod(tMirror, mu + vec2(0.0, 0.008), lod + 1.0).rgb * 0.25 + textureLod(tMirror, mu - vec2(0.0, 0.008), lod + 1.0).rgb * 0.25;
      R = min(R, vec3(10.0));
      float amt = clamp(F * 1.3 + 0.05, 0.0, 0.8) * gl * uGloss * (1.0 - ink * 0.3);
      reflectedLight.indirectSpecular = R * amt; reflectedLight.directSpecular *= 0.3;
      reflectedLight.indirectDiffuse *= 1.0 - amt * 0.6; }` : simple ? '' : 'reflectedLight.indirectSpecular *= gl * 1.6;'}
    if (abs(vLane.z - uFoul.x) < 0.5) { float fd = abs(vLane.y - 0.012); reflectedLight.indirectDiffuse += vec3(3.0, 0.1, 0.05) * uFoul.y * ((1.0 - smoothstep(0.012, 0.03, fd)) * 1.6 + (1.0 - smoothstep(0.0, 0.3, fd)) * 0.25); }` });
  if (!simple) extend(m, s => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.28, 0.12, oil);'); });
  return m;
}

// Quads for lanes. list of { x0, x1, d0, d1, cx, i, app } in a frame where lane x maps to X(cx + x) and d to Z(d).
export function laneGeometry(list, X, Z, y = 0, step = 1.5) {
  const pos = [], nor = [], uv = [], al = [], idx = [];
  for (const q of list) {
    const n = Math.max(1, Math.ceil((q.d1 - q.d0) / step)), nx = Math.max(1, Math.ceil((q.x1 - q.x0) / 0.6)), o = pos.length / 3;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= nx; i++) {
      const x = q.x0 + (q.x1 - q.x0) * i / nx, d = q.d0 + (q.d1 - q.d0) * j / n;
      pos.push(X(q.cx + x), y, Z(d)); nor.push(0, 1, 0); uv.push(x, d); al.push(x, d, q.i, q.app ? 1 : 0);
    }
    const flip = (X(1) - X(0)) * (Z(1) - Z(0)) > 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < nx; i++) {
      const a = o + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, e = c + 1;
      if (flip) idx.push(a, c, b, b, c, e); else idx.push(a, b, c, b, e, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aLane', new THREE.Float32BufferAttribute(al, 4)); g.setIndex(idx);
  return g;
}

// Soft dark pools under pins and balls.
export function blobs(max) {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const k = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aK', k);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'attribute float aK; varying vec2 vU; varying float vK; void main(){ vU = uv * 2.0 - 1.0; vK = aK; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vU; varying float vK; void main(){ float r = length(vU); float a = 1.0 - smoothstep(0.1, 1.0, r); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * vK); }' });
  const mesh = new THREE.InstancedMesh(g, m, max); mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 2; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  return { mesh, begin() { mesh.count = 0; },
    add(x, y, z, w, l, ry, a) { if (mesh.count >= max) return; mesh.setMatrixAt(mesh.count, M.compose(P.set(x, y + 0.003, z), Q.setFromAxisAngle(Y, ry), S.set(w, 1, l))); k.array[mesh.count++] = a; },
    end() { mesh.instanceMatrix.needsUpdate = k.needsUpdate = true; } };
}
