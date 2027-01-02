// What the effects need to know about the renderer around them: the light in the
// scene, its fog, and a copy of the picture already drawn.
import * as THREE from '../vendor/three.js';
import { clamp, damp } from './util.js';

// Rough ambient radiance and daylight for each look, used when the scene's own lights say little.
// [r, g, b, daylight 0..1]
const LOOK_LIGHT = {
  night: [0.07, 0.085, 0.1, 0], rain: [0.08, 0.09, 0.1, 0], midnight: [0.06, 0.08, 0.11, 0], alley: [0.06, 0.07, 0.07, 0],
  interior: [0.14, 0.12, 0.09, 0], dim: [0.07, 0.07, 0.065, 0], warm: [0.2, 0.14, 0.08, 0], club: [0.12, 0.08, 0.06, 0],
  office: [0.14, 0.13, 0.1, 0], bath: [0.12, 0.16, 0.14, 0], lab: [0.08, 0.12, 0.13, 0], underworld: [0.04, 0.1, 0.13, 0],
  subway: [0.1, 0.1, 0.08, 0], aquarium: [0.06, 0.12, 0.14, 0], memory: [0.6, 0.52, 0.42, 1], flashback: [0.3, 0.28, 0.25, 0.4],
  dawn: [0.5, 0.42, 0.38, 0.8], day: [0.55, 0.62, 0.72, 1], space: [0.05, 0.06, 0.09, 0], void: [0.04, 0.04, 0.05, 0],
  rooftop: [0.07, 0.085, 0.11, 0], dream: [0.2, 0.2, 0.24, 0.3],
};

export const MAX_LIGHTS = 6;
const U = value => ({ value });
const lum = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

function findShared(shared, names) {
  if (!shared) return null;
  for (const n of names) { const u = shared[n]; if (u && typeof u === 'object' && 'value' in u) return u; }
  return null;
}
const rgbOf = v => (v?.isColor ? [v.r, v.g, v.b] : v?.isVector3 || v?.isVector4 ? [v.x, v.y, v.z] : typeof v === 'number' ? [v, v, v] : null);

// ---------------------------------------------------------------- fog
const STD_FOG = new Set(['fogColor', 'fogDensity', 'fogNear', 'fogFar']);
function fogLink(R) {
  const C = THREE.ShaderChunk;
  const src = [C.fog_pars_vertex, C.fog_vertex, C.fog_pars_fragment, C.fog_fragment].join('\n');
  const extra = [];
  for (const m of src.matchAll(/uniform\s+(?:(?:highp|mediump|lowp)\s+)?\w+\s+([^;]+);/g))
    for (const n of m[1].split(',')) { const k = n.trim().replace(/\[.*$/, ''); if (!STD_FOG.has(k)) extra.push(k); }
  if (!extra.length) return { ok: true, u: {} };
  const pool = {};
  for (const lib of ['basic', 'standard', 'physical']) for (const k of extra) if (THREE.ShaderLib[lib]?.uniforms[k]) pool[k] = THREE.ShaderLib[lib].uniforms[k];
  for (const k of extra) if (R.shared?.[k] && 'value' in R.shared[k]) pool[k] = R.shared[k];
  if (extra.some(k => !pool[k])) {
    // ask the renderer what it would bind for one of its own materials
    try {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
      R.scene.add(mesh); R.adopt?.(mesh); mesh.removeFromParent();
      const m = mesh.material, lib = m.isMeshStandardMaterial ? THREE.ShaderLib.physical : THREE.ShaderLib.basic;
      const sh = { uniforms: THREE.UniformsUtils.clone(lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, defines: {} };
      m.onBeforeCompile?.(sh, R.renderer);
      for (const k of extra) if (sh.uniforms[k]) pool[k] = sh.uniforms[k];
      mesh.geometry.dispose();
    } catch { /* fall through to our own fog */ }
  }
  return { ok: extra.every(k => pool[k]), u: pool };
}

// ---------------------------------------------------------------- shaders
export const GLSL_COMMON = /* glsl */`
uniform float fxTime, fxGlow, fxAspect;
uniform vec3 fxAmb, fxSunCol, fxSunDir;
uniform vec4 fxFog;      // rgb, density (own fog)
uniform vec2 fxFogRange;
uniform vec4 fxLP[${MAX_LIGHTS}];
uniform vec3 fxLC[${MAX_LIGHTS}];
uniform sampler2D fxNoise;
`;
export const GLSL_LIGHT = /* glsl */`
vec3 fxLocal(vec3 p, out vec3 dir) {
  vec3 acc = vec3(0.0); dir = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    vec4 L = fxLP[i];
    if (L.w <= 0.0) continue;
    vec3 d = L.xyz - p; float d2 = dot(d, d);
    float w = clamp(1.0 - d2 * d2 / (L.w * L.w * L.w * L.w), 0.0, 1.0);
    vec3 c = fxLC[i] * (w * w / (d2 + 0.6));
    acc += c; dir += d * inversesqrt(d2 + 1e-4) * (c.r + c.g + c.b);
  }
  return acc;
}
`;
export const GLSL_DEPTH = /* glsl */`
uniform sampler2D fxScene, fxDepth;
uniform vec4 fxGrab;     // 1/w, 1/h, colour valid, depth valid
uniform vec4 fxClip;     // near, far, proj[0], proj[5]
float fxLin(float d) { float z = d * 2.0 - 1.0; return 2.0 * fxClip.x * fxClip.y / (fxClip.y + fxClip.x - z * (fxClip.y - fxClip.x)); }
float fxSceneZ(vec2 uv) { return fxLin(texture2D(fxDepth, uv).x); }
`;

export class Env {
  constructor(R, tex, T) {
    this.R = R; this.T = T; this.tex = tex;
    this.level = R.q?.level ?? 2;
    this.fog = fogLink(R);
    this.u = {
      fxTime: U(0), fxGlow: U(1), fxAspect: U(1.7),
      fxAmb: U(new THREE.Vector3(0.1, 0.1, 0.1)), fxSunCol: U(new THREE.Vector3()), fxSunDir: U(new THREE.Vector3(0.3, 0.9, 0.3).normalize()),
      fxFog: U(new THREE.Vector4(0, 0, 0, 0)), fxFogRange: U(new THREE.Vector2(0, 0)),
      fxLP: U(Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4())), fxLC: U(Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3())),
      fxNoise: U(tex.noise), fxSmoke: U(tex.smoke), fxFire: U(tex.fire), fxWater: U(tex.water), fxDetail: U(tex.detail),
      fxScene: U(null), fxDepth: U(null), fxGrab: U(new THREE.Vector4(1, 1, 0, 0)), fxClip: U(new THREE.Vector4(0.1, 1000, 1, 1)),
      fxLdr: U(0),
    };
    this.amb = [0.1, 0.1, 0.1]; this.sun = [0, 0, 0]; this.day = 0; this.exposure = 1;
    this.lights = []; this.own = []; this.scanT = -1; this.fresh = true;
    this.override = null; this.look = null;
    this.grab = new Grab(this);
    this.mats = new Set();
  }

  // A custom material wired to the shared uniforms, the renderer's fog and its tone mapping.
  // `blend`: 'alpha' | 'add' | 'premul' | 'none' | 'raw'
  material({ vs, fs, u = {}, blend = 'alpha', fog = true, side = THREE.FrontSide, depthTest = true, depthWrite = false, defines = {}, name = 'fx' }) {
    const useFog = fog && this.fog.ok;
    const uniforms = { ...this.u, ...u };
    if (useFog) Object.assign(uniforms, THREE.UniformsUtils.clone(THREE.UniformsLib.fog), this.fog.u);
    const add = blend === 'add', premul = blend === 'premul';
    const fogV = useFog ? '#include <fog_pars_vertex>\n' : 'varying vec3 vFxFogW;\n';
    const fogVc = useFog ? '\n#include <fog_vertex>\n' : 'vFxFogW = mvPosition.xyz;\n';
    const fogF = useFog ? '#include <fog_pars_fragment>\n' : 'varying vec3 vFxFogW;\n';
    // Fog is measured by running the renderer's own chunk on black and on white.
    const fogC = !fog ? '' : useFog ? `
#ifdef USE_FOG
{ vec4 fxKeep = gl_FragColor; vec3 fxF0, fxF1;
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
{
#include <fog_fragment>
}
  fxF0 = gl_FragColor.rgb; gl_FragColor = vec4(1.0);
{
#include <fog_fragment>
}
  fxF1 = clamp(gl_FragColor.rgb - fxF0, 0.0, 1.0);
  gl_FragColor = vec4(fxKeep.rgb * fxF1${add ? '' : premul ? ' + fxF0 * fxKeep.a' : ' + fxF0'}, fxKeep.a); }
#endif
` : `
{ float fxD = length(vFxFogW);
  float fxF = fxFogRange.y > 0.0 ? smoothstep(fxFogRange.x, fxFogRange.y, fxD) : 1.0 - exp(-fxFog.w * fxD);
  gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - fxF)${add ? '' : premul ? ' + fxFog.rgb * fxF * gl_FragColor.a' : ' + fxFog.rgb * fxF'}; }
`;
    const out = blend === 'raw' ? '' : `
#include <tonemapping_fragment>
#include <colorspace_fragment>
${fogC}`;
    const m = new THREE.ShaderMaterial({
      name, uniforms, defines, side, depthTest, depthWrite, fog: useFog, transparent: blend !== 'none',
      vertexShader: `#include <common>\n${GLSL_COMMON}\n${fog ? fogV : ''}\n${vs.replace('/*FOG*/', fog ? fogVc : '')}`,
      fragmentShader: `#include <common>\n${GLSL_COMMON}\n${fog ? fogF : ''}\n${fs.replace('/*OUT*/', out)}`,
    });
    if (add) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; }
    else if (premul) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; }
    else if (blend === 'alpha' || blend === 'raw') { m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; }
    if (side === THREE.DoubleSide) m.forceSinglePass = true;
    this.mats.add(m);
    return m;
  }

  lookName() {
    const R = this.R;
    if (this.look) return this.look;
    for (const v of [R.lookName, R.look, R.look?.id, R.look?.name, R.currentLook, R.set?.look, R.setDef?.look, R.def?.look]) if (typeof v === 'string' && LOOK_LIGHT[v]) return v;
    return null;
  }
  get interior() { const R = this.R; return !!(this.override?.interior ?? R.interior ?? R.set?.interior ?? R.setDef?.interior ?? false); }

  scan() {
    this.lights.length = 0;
    this.R.scene.traverseVisible(o => { if (o.isLight) this.lights.push(o); });
  }

  update(dt, cam) {
    const R = this.R, u = this.u;
    this.scanT -= dt;
    if (this.scanT <= 0 || this.fresh) { this.scan(); this.scanT = 0.5; }
    const look = LOOK_LIGHT[this.lookName()];
    const amb = [0, 0, 0]; let sun = [0, 0, 0], sunI = 0, haveAmb = false;
    const cp = cam.position, cand = this._cand || (this._cand = []); cand.length = 0;
    for (const l of this.lights) {
      if (!l.parent || l.intensity <= 0 || !l.visible) continue;
      const c = l.color, I = l.intensity;
      if (l.isAmbientLight) { amb[0] += c.r * I / Math.PI; amb[1] += c.g * I / Math.PI; amb[2] += c.b * I / Math.PI; haveAmb = true; }
      else if (l.isHemisphereLight) { const g = l.groundColor, k = I / Math.PI; amb[0] += (c.r * 0.7 + g.r * 0.3) * k; amb[1] += (c.g * 0.7 + g.g * 0.3) * k; amb[2] += (c.b * 0.7 + g.b * 0.3) * k; haveAmb = true; }
      else if (l.isDirectionalLight) {
        if (I > sunI) {
          sunI = I; sun = [c.r * I / Math.PI, c.g * I / Math.PI, c.b * I / Math.PI];
          const e = l.matrixWorld.elements, t = l.target.matrixWorld.elements;
          u.fxSunDir.value.set(e[12] - t[12], e[13] - t[13], e[14] - t[14]).normalize();
        }
      } else if (l.isPointLight || l.isSpotLight) {
        if (l.userData.fxOwn) continue;
        const e = l.matrixWorld.elements, d2 = (e[12] - cp.x) ** 2 + (e[13] - cp.y) ** 2 + (e[14] - cp.z) ** 2;
        if (d2 < 3600) cand.push({ x: e[12], y: e[13], z: e[14], r: l.distance || 20, c: [c.r * I, c.g * I, c.b * I], w: I / (d2 + 4) });
      }
    }
    // what the renderer shares, when it does
    const S = R.shared;
    const sd = rgbOf(findShared(S, ['uSunDir', 'sunDir', 'uKeyDir', 'uLightDir'])?.value);
    const sc = rgbOf(findShared(S, ['uSunCol', 'uSunColor', 'sunColor', 'uKeyCol', 'uKeyColor'])?.value);
    if (sd && Math.hypot(...sd) > 0.1) u.fxSunDir.value.set(...sd).normalize();
    if (sc && !sunI) { sun = sc.map(v => v / Math.PI); sunI = lum(sc); }
    const sa = rgbOf(findShared(S, ['uAmbient', 'uAmbCol', 'uAmbColor', 'uSkyAmb', 'uAmbientColor', 'ambient'])?.value);
    if (sa) { amb[0] = sa[0]; amb[1] = sa[1]; amb[2] = sa[2]; haveAmb = true; }

    const fog = R.scene.fog;
    let fogL = 0;
    if (fog) {
      const fc = [fog.color.r, fog.color.g, fog.color.b]; fogL = lum(fc);
      u.fxFog.value.set(fc[0], fc[1], fc[2], fog.isFogExp2 ? fog.density : 0);
      u.fxFogRange.value.set(fog.near || 0, fog.isFog ? fog.far : 0);
    } else { u.fxFog.value.w = 0; u.fxFogRange.value.set(0, 0); }

    const interior = this.interior;
    if (interior) sun = sun.map(v => v * 0.25);
    let day = look ? look[3] : clamp((lum(sun) - 0.35) / 0.5, 0, 1) * (interior ? 0 : 1);
    if (!look && fog && !interior && fogL < 0.08 && fog.density !== 0) day = Math.min(day, 0.2);
    if (!haveAmb || lum(amb) < 0.01) {
      const p = look || (day > 0.5 ? LOOK_LIGHT.day : interior ? LOOK_LIGHT.interior : LOOK_LIGHT.night);
      const envK = R.scene.environment ? clamp(R.scene.environmentIntensity ?? 1, 0.3, 2) : 1;
      for (let i = 0; i < 3; i++) amb[i] = Math.max(amb[i], p[i] * (look ? 1 : envK));
      if (fog && !interior && fogL > 0.01) for (let i = 0; i < 3; i++) amb[i] = amb[i] * 0.6 + [fog.color.r, fog.color.g, fog.color.b][i] * 0.6;
    } else if (!look && day < 0.5 && !interior) {
      // a plainly lit night scene: keep smoke from glowing like noon
      for (let i = 0; i < 3; i++) amb[i] *= 0.6;
      sun = sun.map(v => v * 0.6);
    }
    const o = this.override;
    if (o?.ambient) for (let i = 0; i < 3; i++) amb[i] = o.ambient[i];
    if (o?.sun) sun = o.sun.slice();
    if (o?.sunDir) u.fxSunDir.value.set(...o.sunDir).normalize();
    if (o?.daylight !== undefined) day = o.daylight;

    let ex = findShared(S, ['uExposure', 'exposure', 'uExp'])?.value ?? R.exposure ?? 1;
    if (typeof ex !== 'number' || !(ex > 0)) ex = 1;
    if (!this.grab.hdr && R.renderer) ex = R.renderer.toneMappingExposure || 1;
    ex = clamp(o?.exposure ?? ex, 0.25, 4);

    const k = this.fresh ? 1e3 : 4;
    for (let i = 0; i < 3; i++) { this.amb[i] = damp(this.amb[i], amb[i], k, dt); this.sun[i] = damp(this.sun[i], sun[i], k, dt); }
    this.day = damp(this.day, day, k, dt); this.exposure = damp(this.exposure, ex, k, dt);
    if (dt > 0 || !this.fresh) this.fresh = false;
    const g = this.T.litGain;
    u.fxAmb.value.set(this.amb[0] * g, this.amb[1] * g, this.amb[2] * g);
    u.fxSunCol.value.set(this.sun[0] * g, this.sun[1] * g, this.sun[2] * g);
    // emissive things hold their apparent strength against exposure, and push harder by day
    u.fxGlow.value = this.T.glowGain / Math.sqrt(this.exposure) * (1 + this.day * 0.6) * (o?.glow ?? 1);

    for (const l of this.own) if (l.i > 0.01) cand.push({ x: l.p[0], y: l.p[1], z: l.p[2], r: l.r, c: [l.c[0] * l.i, l.c[1] * l.i, l.c[2] * l.i], w: 1e6 + l.i });
    cand.sort((a, b) => b.w - a.w);
    const n = this.level === 0 ? 2 : this.level === 1 ? 4 : MAX_LIGHTS;
    for (let i = 0; i < MAX_LIGHTS; i++) {
      const l = i < n ? cand[i] : null;
      if (l) { u.fxLP.value[i].set(l.x, l.y, l.z, Math.max(0.5, l.r)); u.fxLC.value[i].set(l.c[0] * 0.25, l.c[1] * 0.25, l.c[2] * 0.25); }
      else u.fxLP.value[i].w = 0;
    }
    const e = cam.projectionMatrix.elements;
    u.fxClip.value.set(cam.near, cam.far, e[0], e[5]);
    u.fxAspect.value = e[5] / e[0];
  }

  dispose() { this.grab.dispose(); for (const m of this.mats) m.dispose(); this.mats.clear(); }
}

// ---------------------------------------------------------------- copy of the frame
// A sentinel drawn just before the first effect that needs it copies colour and depth
// out of whatever target the renderer is drawing into.
class Grab {
  constructor(env) {
    this.env = env; this.rt = null; this.frame = -1; this.key = ''; this.okColor = false; this.okDepth = false;
    this.want = false; this.wantDepth = false; this.hdr = !!env.R.q?.post; this.camera = null; this.failed = false;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
    const m = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(0.0); }',
      transparent: true, depthTest: false, depthWrite: false, colorWrite: false });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1000; this.mesh.name = 'fxGrab';
    this.mesh.userData.fx = true; this.mesh.raycast = () => {};
    this.mesh.onBeforeRender = (r, s, c) => this.run(r, s, c);
  }

  setup(r, target, w, h) {
    this.free();
    let type = THREE.UnsignedByteType, format = THREE.RGBAFormat, dtype = THREE.UnsignedIntType, stencil = false, depth = this.wantDepth;
    if (target) {
      const t = target.texture; type = t.type; format = t.format;
      if (target.textures?.length > 1 || t.isCubeTexture || target.isWebGLCubeRenderTarget) return;
      if (type === THREE.FloatType || (type !== THREE.HalfFloatType && type !== THREE.UnsignedByteType)) type = THREE.HalfFloatType;
      if (format !== THREE.RGBAFormat) format = THREE.RGBAFormat;
      if (!target.depthBuffer) depth = false;
      stencil = !!target.stencilBuffer;
      if (target.depthTexture) dtype = target.depthTexture.type;
      if (stencil) dtype = THREE.UnsignedInt248Type;
    } else {
      depth = false; // the canvas rarely shares a depth format that can be copied
    }
    if (type === THREE.HalfFloatType && !(r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'))) return;
    const make = withDepth => {
      const o = { type, format, depthBuffer: withDepth, stencilBuffer: withDepth && stencil, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
      if (withDepth) { o.depthTexture = new THREE.DepthTexture(w, h, dtype); if (stencil) o.depthTexture.format = THREE.DepthStencilFormat; }
      if (target?.texture.internalFormat) o.internalFormat = target.texture.internalFormat;
      return new THREE.WebGLRenderTarget(w, h, o);
    };
    this.rt = make(depth);
    this.hasDepth = depth; this.checked = false;
    this.hdr = !!target && type !== THREE.UnsignedByteType;
  }

  run(r, scene, cam) {
    const u = this.env.u;
    if (cam !== this.camera || scene.overrideMaterial || !this.want || this.failed) { u.fxGrab.value.z = u.fxGrab.value.w = 0; return; }
    const f = r.info.render.frame;
    if (f === this.frame) return;
    this.frame = f;
    const gl = r.getContext(), target = r.getRenderTarget();
    const w = target ? target.width : gl.drawingBufferWidth, h = target ? target.height : gl.drawingBufferHeight;
    const key = `${w}x${h}:${target ? target.texture.type + ':' + target.samples + ':' + (target.depthTexture?.type || 0) + target.stencilBuffer : 'c'}:${this.wantDepth}`;
    if (key !== this.key) { this.key = key; try { this.setup(r, target, w, h); } catch { this.rt = null; } }
    if (!this.rt) { u.fxGrab.value.z = u.fxGrab.value.w = 0; return; }
    let src = null;
    if (target) {
      const p = r.properties.get(target);
      src = p.__webglMultisampledFramebuffer || p.__webglFramebuffer;
      if (!src || Array.isArray(src)) { u.fxGrab.value.z = u.fxGrab.value.w = 0; return; }
    }
    r.initRenderTarget(this.rt);
    const dst = r.properties.get(this.rt).__webglFramebuffer;
    const st = r.state, sc = gl.isEnabled(gl.SCISSOR_TEST);
    if (sc) gl.disable(gl.SCISSOR_TEST);
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, src); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst);
    if (!this.checked) {
      this.checked = true;
      for (let i = 0; i < 8 && gl.getError() !== gl.NO_ERROR; i++);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      this.okColor = gl.getError() === gl.NO_ERROR;
      this.okDepth = false;
      if (this.hasDepth) { gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); this.okDepth = gl.getError() === gl.NO_ERROR; }
    } else {
      const mask = (this.okColor ? gl.COLOR_BUFFER_BIT : 0) | (this.okDepth ? gl.DEPTH_BUFFER_BIT : 0);
      if (mask) gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, mask, gl.NEAREST);
    }
    st.bindFramebuffer(gl.FRAMEBUFFER, src);
    if (sc) gl.enable(gl.SCISSOR_TEST);
    u.fxScene.value = this.rt.texture; u.fxDepth.value = this.okDepth ? this.rt.depthTexture : null;
    u.fxGrab.value.set(1 / w, 1 / h, this.okColor ? 1 : 0, this.okDepth ? 1 : 0);
    u.fxLdr.value = target ? 0 : 1;
    const e = cam.projectionMatrix.elements; u.fxClip.value.set(cam.near, cam.far, e[0], e[5]);
  }

  free() { if (this.rt) { this.rt.depthTexture?.dispose(); this.rt.dispose(); this.rt = null; } this.env.u.fxScene.value = this.env.u.fxDepth.value = null; this.okColor = this.okDepth = false; }
  dispose() { this.free(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
