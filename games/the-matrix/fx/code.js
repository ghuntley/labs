// Digital rain: as a material, a live texture, a 3D volume of falling columns, or a full-screen field.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';
import { OUT_GLSL } from './grab.js';
import { PREMUL, fxFlags } from './batch.js';
import { color, vec, makeRng, clamp } from './util.js';
import { DIGIT_START } from './glyphs.js';
import { gpuCaps } from './compat.js';

// Shared GLSL. `codeRain(uv, ...)` takes uv in cells (x right, y down) and returns linear HDR colour.
export const CODE_GLSL = /* glsl */`
uniform sampler2D uGlyph;
float crH(float n) { n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
float crH2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 crTile(float id) { float row = floor((id + 0.5) / 8.0); return vec2(id - row * 8.0, row); }
vec2 crGlyph(float id, vec2 f) { vec2 t = crTile(id); return texture2D(uGlyph, (t + f) / 8.0).rg; }
vec2 crGlyphL(float id, vec2 f, float lod) { vec2 t = crTile(id); return textureLod(uGlyph, (t + f) / 8.0, lod).rg; }
// params: x speed (cells/s), y trail length (cells), z density 0..1, w period (cells)
// Returns (intensity, head, glyphMask).
vec3 crCell(vec2 cell, vec2 f, float time, vec4 P, float seed, float digits, float lod) {
  float col = cell.x + seed * 17.0;
  float inten = 0.0, head = 0.0;
  for (int i = 0; i < 2; i++) {
    float s = col * 1.37 + float(i) * 71.3;
    float on = step(crH(s + 3.1), P.z * (i == 0 ? 1.0 : 0.4));
    float sp = P.x * (0.55 + 0.9 * crH(s + 0.7));
    float len = P.y * (0.5 + 1.0 * crH(s + 5.3));
    float per = max(P.w, len + 4.0) * (1.0 + crH(s + 9.1) * 0.8);
    float hp = mod(time * sp + crH(s + 1.9) * per * 7.0, per);
    float d = mod(hp - cell.y, per);
    float tr = clamp(1.0 - d / len, 0.0, 1.0) * on;
    float isHead = step(d, 1.0) * on;
    inten = max(inten, pow(tr, 1.1) * (0.55 + 0.45 * crH(s + 2.2)));
    head = max(head, isHead * step(0.5, crH(s + 4.4)));
  }
  float ch = crH2(cell + seed);
  float rate = ch > 0.8 ? 6.0 : 0.4 + ch;
  float tick = floor(time * rate + ch * 10.0);
  float g = crH2(cell * 1.31 + tick + seed);
  float id = digits > 0.5 ? ${DIGIT_START}.0 + floor(g * 10.0) : floor(g * 64.0);
  vec2 gl = crGlyphL(id, f, lod);
  float flick = 0.65 + 0.35 * crH2(cell + floor(time * 8.0 + ch * 5.0));
  return vec3(inten * flick, head, gl.r + gl.g * 0.45);
}
vec3 crShade(vec3 c, vec3 tint, vec3 headTint) {
  float m = c.z;
  vec3 body = tint * c.x * m * (0.6 + 1.6 * c.x);
  body = mix(body, body + vec3(0.5, 0.9, 0.8) * m * 0.25, smoothstep(0.7, 1.0, c.x));
  return body + headTint * c.y * m * 3.0;
}
`;

const PLANE_VS = /* glsl */`
varying vec2 vUv; varying vec3 vW; varying vec3 vN;
void main() {
  vUv = uv;
  #ifdef SCREEN
  vW = vec3(position.xy, 0.0); vN = vec3(0.0, 0.0, 1.0); gl_Position = vec4(position.xy, 0.0, 1.0);
  #else
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
  #endif
}`;
const PLANE_FS = /* glsl */`
uniform float uT; uniform vec4 uP; uniform vec3 uTint; uniform vec3 uHead; uniform vec2 uCells; uniform vec4 uMisc; uniform vec4 uMisc2; uniform float uLod;
varying vec2 vUv; varying vec3 vW; varying vec3 vN;
${CODE_GLSL}
${OUT_GLSL}
void main() {
  // uMisc: opacity, gain, seed, digits    uMisc2: background alpha, reveal, layers, cell metres
  vec3 acc = vec3(0.0); float cover = 0.0;
  #ifdef TRIPLANAR
  vec3 an = abs(vN); vec2 base = an.y > max(an.x, an.z) ? vW.xz : an.x > an.z ? vec2(vW.z * sign(vN.x), -vW.y) : vec2(-vW.x * sign(vN.z), -vW.y);
  base /= uMisc2.w; base.x *= 1.25;
  #else
  vec2 base = vec2(vUv.x, 1.0 - vUv.y) * uCells;
  #endif
  float fw = length(fwidth(base));
  for (int l = 0; l < 3; l++) {
    if (float(l) >= uMisc2.z) break;
    float fl = float(l), sc = 1.0 + fl * 0.75;
    vec2 c = base * sc + vec2(fl * 13.7, fl * 5.1);
    vec2 cell = floor(c), f = fract(c);
    float lod = max(0.0, log2(max(fw * sc * 48.0, 1e-3))) + fl * 0.8 + uLod;
    vec4 P = uP; P.x *= 1.0 - fl * 0.2;
    vec3 r = crCell(cell, f, uT + fl * 11.0, P, uMisc.z + fl * 3.0, uMisc.w, lod);
    #ifndef TRIPLANAR
    float rv = uMisc2.y; if (rv < 1.0) { float lim = rv * (uCells.y + 20.0) - crH(cell.x + 0.5) * 20.0; r.xy *= step(cell.y, lim); }
    #endif
    float k = 1.0 / (1.0 + fl * 2.5);
    acc += crShade(r, uTint, uHead) * k; cover = max(cover, clamp(r.z * max(r.x, r.y), 0.0, 1.0) * k);
  }
  acc *= uMisc.y * uMisc.x;
  float a = clamp(max(uMisc2.x, cover * 0.85) * uMisc.x, 0.0, 1.0);
  #ifdef RAWOUT
  gl_FragColor = vec4(acc, a);
  #else
  gl_FragColor = vec4(fxOut(acc), a);
  #endif
}`;

// Volume: every instance is one vertical strip of cells that turns to face the camera about Y.
const VOLC_VS = /* glsl */`
attribute vec4 iCol; // x, y(top), z, seed
uniform vec4 uBox; uniform vec3 uBoxC; uniform float uCell; uniform float uFollow; uniform float uRows;
varying vec2 vC; varying float vSeed; varying float vFade; varying float vRows;
void main() {
  vec3 c = iCol.xyz;
  if (uFollow > 0.5) { vec2 rel = c.xz - cameraPosition.xz; rel = mod(rel + uBox.xz * 0.5, uBox.xz) - uBox.xz * 0.5; c.xz = cameraPosition.xz + rel; c.y = cameraPosition.y + uBox.y * 0.5; }
  vec3 toC = cameraPosition - c; toC.y = 0.0; float dist = length(toC); toC /= max(dist, 1e-3);
  vec3 right = vec3(toC.z, 0.0, -toC.x);
  float h = uBox.y;
  vec3 w = c + right * position.x * uCell * 0.4 - vec3(0.0, (0.5 - position.y * 0.5) * h, 0.0);
  vC = vec2(position.x * 0.5 + 0.5, (0.5 - position.y * 0.5) * h / uCell); vSeed = iCol.w; vRows = h / uCell;
  float far = uFollow > 0.5 ? uBox.x * 0.5 : 1e4;
  vFade = smoothstep(0.3, 1.5, dist) * (1.0 - smoothstep(far * 0.6, far, dist)) * (1.0 - smoothstep(uBox.w * 0.5, uBox.w, dist));
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const VOLC_FS = /* glsl */`
uniform float uT; uniform vec4 uP; uniform vec3 uTint; uniform vec3 uHead; uniform vec4 uMisc; uniform float uExposure;
varying vec2 vC; varying float vSeed; varying float vFade; varying float vRows;
${CODE_GLSL}
${OUT_GLSL}
void main() {
  vec2 cell = vec2(floor(vSeed * 997.0), floor(vC.y)), f = vec2(vC.x, fract(vC.y));
  float lod = max(0.0, log2(max(length(fwidth(vC)) * 48.0, 1e-3)));
  vec4 P = uP; P.w = max(P.w, vRows);
  vec3 r = crCell(cell, f, uT, P, uMisc.z, uMisc.w, lod);
  float e = smoothstep(0.0, 2.0, vC.y) * (1.0 - smoothstep(vRows - 2.0, vRows, vC.y));
  vec3 c = crShade(r, uTint, uHead) * uMisc.y * uMisc.x * vFade * e * uExposure;
  if (c.g + c.r + c.b < 0.003) discard;
  gl_FragColor = vec4(fxOut(c), 0.0);
}`;

// Cells across and down a full-screen field. `rows` is the count for a 16:9 frame; other shapes keep
// roughly the same glyph size relative to the frame's area, so portrait is not a handful of huge columns.
export function screenCells(rows, aspect) {
  const a = clamp(aspect || 16 / 9, 0.3, 4), r = rows * Math.sqrt((16 / 9) / a);
  return [r * a * 1.3, r];
}

export function codeRain(ctx, o = {}) {
  const mode = o.mode || (o.screen ? 'screen' : o.size && o.size.length === 3 ? 'volume' : o.texture ? 'texture' : 'plane');
  const tint = color(o.color, TUNE.codeColor);
  const st = { speed: 14, trail: 20, density: mode === 'screen' ? 0.6 : 0.75, opacity: 1, gain: 1.6, ...o };
  const U = {
    uGlyph: { value: ctx.tex.glyphs }, uT: { value: (o.seed ?? 1) * 7.31 % 100 }, uP: { value: new THREE.Vector4() },
    uTint: { value: new THREE.Vector3(...tint) }, uHead: { value: new THREE.Vector3(...color(o.headColor, [0.75, 0.85, 1.0])) },
    uCells: { value: new THREE.Vector2(40, 30) }, uMisc: { value: new THREE.Vector4(1, 1, (o.seed ?? 1) % 97, o.digits ? 1 : 0) },
    uMisc2: { value: new THREE.Vector4(0, 1, 1, 0.12) }, uLod: { value: o.blur || 0 }, uExposure: ctx.light.uniforms.uExposure,
  };
  let object, material, texture = null, target = null, quad = null, scene2 = null, cam2 = null;
  const w = o.w ?? o.width ?? (Array.isArray(o.size) ? o.size[0] : 2), h = o.h ?? o.height ?? (Array.isArray(o.size) ? o.size[1] : 1.5);

  const apply = () => {
    const rows = mode === 'volume' ? (st.size?.[1] ?? 12) / (st.cell || 0.22) : U.uCells.value.y;
    U.uP.value.set(st.speed, st.trail, st.density, st.period || Math.max(rows, st.trail * 1.5));
    U.uMisc.value.x = st.opacity; U.uMisc.value.y = st.gain * (st.intensity ?? 1); U.uMisc.value.w = st.digits ? 1 : 0;
    if (st.color != null) U.uTint.value.fromArray(color(st.color));
    U.uMisc2.value.set(st.background ?? (mode === 'screen' || mode === 'texture' ? 1 : 0), st.reveal ?? 1, st.layers ?? (mode === 'screen' ? (ctx.detail >= 2 ? 3 : 2) : 1), st.cell || 0.12);
  };

  if (mode === 'volume') {
    const size = vec(o.size) || [16, 12, 16]; st.size = size;
    const follow = o.follow ?? !o.pos, cell = o.cell || 0.22;
    const n = Math.max(8, Math.round((o.columns || clamp(size[0] * size[2] * 1.2, 40, 900)) * clamp(ctx.qp, 0.3, 1.2)));
    const r = makeRng(o.seed || 7), c = vec(o.pos) || [0, 0, 0], data = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) data.set([c[0] + r.sym(size[0] / 2), c[1] + (o.pos && o.anchor === 'base' ? size[1] : size[1] / 2), c[2] + r.sym(size[2] / 2), r()], i * 4);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iCol', new THREE.InstancedBufferAttribute(data, 4)); g.instanceCount = n;
    Object.assign(U, { uBox: { value: new THREE.Vector4(size[0], size[1], size[2], o.range || 80) }, uBoxC: { value: new THREE.Vector3(...c) }, uCell: { value: cell }, uFollow: { value: follow ? 1 : 0 }, uRows: { value: size[1] / cell } });
    material = new THREE.ShaderMaterial({ ...PREMUL, uniforms: U, vertexShader: VOLC_VS, fragmentShader: VOLC_FS, side: THREE.DoubleSide });
    object = fxFlags(new THREE.Mesh(g, material)); object.frustumCulled = false; object.renderOrder = 25;
    if (o.attach !== false) (o.parent || ctx.group).add(object);
  } else {
    const defines = {};
    if (mode === 'screen') defines.SCREEN = 1;
    if (mode === 'texture') defines.RAWOUT = 1;
    if (mode === 'surface' || o.triplanar) defines.TRIPLANAR = 1;
    const cellM = o.cell || 0.06;
    if (mode === 'screen') U.uCells.value.fromArray(screenCells(o.rows || 32, ctx.uAspect.value));
    else if (mode === 'texture') { const rows = o.rows || 32; U.uCells.value.set(o.cols || Math.round(rows * ((o.width || 512) / (o.height || 512)) * 1.3), rows); }
    else U.uCells.value.set(o.cols || Math.max(1, Math.round(w / (cellM * 0.78))), o.rows || Math.max(1, Math.round(h / cellM)));
    const opaque = o.opaque ?? false;
    material = new THREE.ShaderMaterial({ ...(opaque || mode === 'texture' ? {} : PREMUL), uniforms: U, vertexShader: PLANE_VS, fragmentShader: PLANE_FS, defines, side: o.side ?? THREE.DoubleSide });
    if (mode === 'screen') {
      material.depthTest = false; material.depthWrite = false;
      object = fxFlags(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)); object.frustumCulled = false; object.renderOrder = 1000;
      if (o.attach !== false) ctx.group.add(object);
    } else if (mode === 'texture') {
      const caps = ctx.caps || gpuCaps(ctx.R), hdr = ctx.detail >= 1 && caps.hdr, lim = Math.min(caps.maxTex, ctx.detail >= 3 ? 4096 : 2048);
      const tw = o.width || 512, th = o.height || 512, tk = Math.min(1, lim / Math.max(tw, th));
      target = new THREE.WebGLRenderTarget(Math.max(1, Math.round(tw * tk)), Math.max(1, Math.round(th * tk)), { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      if (!hdr) { target.texture.colorSpace = THREE.SRGBColorSpace; }
      target.texture.wrapS = target.texture.wrapT = THREE.RepeatWrapping; texture = target.texture;
      quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); quad.frustumCulled = false; scene2 = new THREE.Scene(); scene2.add(quad); cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      object = new THREE.Group();
    } else {
      const geo = o.geometry || new THREE.PlaneGeometry(w, h);
      object = new THREE.Mesh(geo, material); object.renderOrder = 6; object.userData.fx = true;
      if (o.pos) object.position.fromArray(vec(o.pos)); if (o.yaw) object.rotation.y = o.yaw; if (o.rot) object.rotation.set(...o.rot);
      // A bare codeRain() call is a material factory; only place it when asked.
      if (o.attach ?? !!(o.pos || o.parent)) (o.parent || ctx.group).add(object);
    }
  }
  if (mode !== 'texture') ctx.exposure?.bind(material);
  object.name = 'fx:code';
  apply();
  let acc = 1;
  const renderTex = () => {
    const R = ctx.R.renderer; if (!R || !target) return;
    const prev = R.getRenderTarget(), ac = R.autoClear, xr = R.xr?.enabled, sm = R.shadowMap.autoUpdate; if (R.xr) R.xr.enabled = false;
    const cc = R.getClearColor(_cc), ca = R.getClearAlpha();
    R.shadowMap.autoUpdate = false; R.setRenderTarget(target); R.setClearColor(0x000000, 0); R.clear(true, false, false); R.autoClear = false; R.render(scene2, cam2);
    R.setRenderTarget(prev); R.autoClear = ac; R.setClearColor(cc, ca); R.shadowMap.autoUpdate = sm; if (R.xr) R.xr.enabled = xr;
  };
  const handle = {
    object, material, texture, uniforms: U, mode,
    set(p = {}) {
      Object.assign(st, p);
      if (p.pos && mode !== 'volume') object.position.fromArray(vec(p.pos));
      if (p.visible !== undefined) object.visible = p.visible;
      apply(); return handle;
    },
    update(dt, rdt) {
      U.uT.value = (U.uT.value + (st.realtime ? rdt : dt) * (st.timeScale ?? 1)) % 3600;
      if (mode === 'screen') { const [cx, cy] = screenCells(st.rows || 32, ctx.uAspect.value); if (Math.abs(cy - U.uCells.value.y) > 1e-3 || Math.abs(cx - U.uCells.value.x) > 1e-3) { U.uCells.value.set(cx, cy); apply(); } }
      if (target && (acc += rdt) >= 1 / (st.fps || 30)) { acc = 0; renderTex(); }
    },
    dispose() {
      if (handle.dead) return; handle.dead = true; ctx.untrack(handle);
      object.removeFromParent(); object.geometry?.dispose(); quad?.geometry.dispose(); material.dispose(); target?.dispose();
    },
  };
  handle.remove = handle.stop = handle.dispose;
  renderTex();
  ctx.track(handle, o.persist ?? (mode === 'plane' || mode === 'texture' || mode === 'surface' ? (o.attach || o.pos ? undefined : true) : undefined));
  return handle;
}
const _cc = new THREE.Color();
