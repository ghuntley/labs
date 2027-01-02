// Renderer: HDR scene target, occlusion and contact shadows, bounced and volumetric
// light, depth of field, bloom and an ACES grade. The lowest tier draws straight to the canvas.
import * as THREE from './three.js';
import { QUALITY } from './quality.js';
import { U, setQuality, initShared } from './materials.js';
import { LU, harmonics } from './lighting.js';
import { ENVS } from './manifest.js';
import { loadImage, pixels } from './assets.js';
import { VS, AO_FS, BLUR_FS, GI_FS, VOL_FS, DOWN_FS, UP_FS, RAYS_FS, DOF_FS, FINAL_FS, TAA_FS, METER_FS, ADAPT_FS } from './post.js';
import { Sun } from './sun.js';
import { captureProbe, clearProbe } from './light/probe.js';
import { STAGE } from './cast/light.js';
import { FIELD, buildField, clearField, fieldAt } from './light/field.js';
import { T as TUNE, FEEL } from '../../core/tuning.js';

const SKY_VS = 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }';
const SKY_FS = `varying vec3 vD; uniform sampler2D tSky; uniform float uRot, uInt, uSpan; uniform vec3 uTint, uHor, uSunD, uSunC; uniform float uHaze;
void main(){ vec3 d = normalize(vD); float c = cos(uRot), s = sin(uRot); vec3 r = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
  vec2 uv = vec2(atan(r.z, r.x) / 6.2831853 + 0.5, (0.5 - asin(clamp(r.y, -1.0, 1.0)) / 3.14159265) / uSpan);
  vec3 e = pow(texture2D(tSky, vec2(uv.x, clamp(uv.y, 0.002, 0.995))).rgb, vec3(2.2)); e = min(e, 0.97);
  vec3 col = e / (1.0 - e) * uInt * uTint;
  float sd = max(dot(d, uSunD), 0.0);
  col += uSunC * (pow(sd, 900.0) * 30.0 + pow(sd, 60.0) * 0.25);
  col = mix(col, uHor, uHaze * (1.0 - smoothstep(-0.02, 0.22, d.y)));
  col = mix(col, uHor, smoothstep(0.0, -0.06, d.y));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const DEFAULT_LOOK = { env: 'day', sky: 1, light: 1, sun: 3, sunCol: [1, 0.95, 0.88], sunEl: null, rot: 0, tint: [1, 1, 1], fog: 0.004, fogCol: null, fogH: 0.03, fogBase: 0, scatter: 0.3, haze: 0.5,
  exposure: 1, bloom: 0.25, thresh: 1.2, lift: [0, 0, 0], gain: [1, 1, 1], sat: 1, contrast: 1.05, vignette: 0.28, grain: 0.018, ao: 0.8, rays: 0.3, wet: 0, hemi: 0, glow: 4, bg: null, shadowR: 28, disc: 1,
  vol: null, ground: [0.16, 0.14, 0.11], indoor: false, moss: 0.3, dust: 0.3, age: 1, bounce: 1, rim: 1 };

const envCache = new Map();
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const JITTER = Array.from({ length: 8 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);
function decodeEnv(img) {
  const { data, width, height } = pixels(img), out = new Uint16Array(width * height * 4), rgb = new Float32Array(width * height * 3);
  const lut = new Uint16Array(256), lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const e = Math.min(0.97, Math.pow(i / 255, 2.2)); lin[i] = e / (1 - e); lut[i] = THREE.DataUtils.toHalfFloat(lin[i]); }
  const one = THREE.DataUtils.toHalfFloat(1);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const s = (y * width + x) * 4, d = ((height - 1 - y) * width + x) * 4, f = (y * width + x) * 3;
    out[d] = lut[data[s]]; out[d + 1] = lut[data[s + 1]]; out[d + 2] = lut[data[s + 2]]; out[d + 3] = one;
    rgb[f] = lin[data[s]]; rgb[f + 1] = lin[data[s + 1]]; rgb[f + 2] = lin[data[s + 2]];
  }
  const t = new THREE.DataTexture(out, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.LinearSRGBColorSpace; t.needsUpdate = true;
  t.userData.sh = harmonics(rgb, width, height);
  return t;
}

export class Renderer {
  constructor(canvas, tier) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.type = THREE.PCFShadowMap;
    this.shaderErrors = 0; canvas.dataset.shaders = 'ok';
    r.debug.onShaderError = (gl, prog, vs, fs) => { this.shaderErrors++; canvas.dataset.shaders = 'failed'; console.error('shader failed', gl.getProgramInfoLog(prog), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)); };
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 2500);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.sun = new Sun();
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0);
    this.scene.add(this.sun, this.hemi);
    this.lights = [];
    for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 2); l.visible = false; this.scene.add(l); this.lights.push(l); }
    this.lamps = [];
    // shadow map for the lamp that matters most near the subject
    const sp = this.spot = new THREE.SpotLight(0xffffff, 0, 20, 1.25, 0.2, 2); sp.castShadow = true; sp.visible = false;
    sp.shadow.camera.near = 0.35; sp.shadow.bias = -0.0006; sp.shadow.normalBias = 0.03; sp.shadow.radius = 4; sp.shadow.autoUpdate = false;
    this.scene.add(sp, sp.target); this.keyLamp = null; this.keyK = 0;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false,
      uniforms: { tSky: { value: null }, uRot: { value: 0 }, uInt: { value: 1 }, uSpan: { value: 0.53125 }, uTint: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunD: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() }, uHaze: { value: 0 } } }));
    this.sky.frustumCulled = false; this.sky.renderOrder = 1000; this.scene.add(this.sky);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.fx = { flash: 0, flashCol: new THREE.Color(1, 1, 1), hurt: 0, fade: 0, dof: 0, focus: 5 };
    this.lens = { k: 0, focus: 5, talk: 0, user: 1, play: 1 };
    this.look = { ...DEFAULT_LOOK }; this.focus = new THREE.Vector3(); this.time = 0; this.dyn = 1;
    this.frame = 0; this.fresh = true; this.prevVP = new THREE.Matrix4(); this.prevPos = new THREE.Vector3(); this.prevDir = new THREE.Vector3(); this.calls = 0;
    initShared();
    this.setTier(tier);
  }
  get gpu() { const gl = this.r.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; }

  setTier(tier) {
    this.tier = tier; const q = this.q = QUALITY[tier]; setQuality(q);
    this.r.shadowMap.enabled = q.shadow > 0; this.sun.castShadow = q.shadow > 0;
    if (q.shadow) this.sun.shadow.mapSize.set(q.shadow, q.shadow);
    this.lights.forEach((l, i) => l.visible = i < q.lights);
    this.spot.visible = !!q.keyShadow && FEEL.keyShadow; if (q.keyShadow) { this.spot.shadow.mapSize.set(q.keyShadow, q.keyShadow); this.spot.shadow.map?.dispose(); this.spot.shadow.map = null; this.spot.shadow.needsUpdate = true; }
    this.freeTargets();
    const mk = (fs, u = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, uniforms: { tSrc: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uProj: { value: this.proj }, uFrame: this.uFrame, ...u }, ...o });
    const v = x => ({ value: x }), V4 = () => v(new THREE.Vector4());
    this.proj ||= new THREE.Vector2(1, 1); this.uFrame ||= { value: 0 };
    this.pAO = this.pGI = this.pVol = this.pDof = this.pRays = this.pTAA = null;
    if (q.post) {
      this.pTAA = q.taa && FEEL.taa ? mk(TAA_FS, { tHist: v(null), uReproj: v(new THREE.Matrix4()), uBlend: v(0) }) : null;
      this.pMeter = mk(METER_FS); this.pAdapt = mk(ADAPT_FS, { tPrev: v(null), uAdapt: V4(), uBase: v(1) });
      this.pAO = q.ao ? mk(AO_FS, { uRad: v(0.7), uSunV: v(new THREE.Vector3()), uReach: v(0) }, { defines: { SAMPLES: q.ao, CONTACT: FEEL.contact ? q.contact : 0 } }) : null;
      this.pBlur = mk(BLUR_FS, {}, { defines: { R: q.ao > 8 ? 2 : 1 } });
      this.pGI = q.gi && FEEL.bounce ? mk(GI_FS, {}, { defines: { SAMPLES: q.gi } }) : null;
      const nl = Math.min(q.lights, 6); this.nl = nl;
      this.pVol = q.vol && FEEL.volumetric ? mk(VOL_FS, { tShadow: v(null), uShadowM: v(new THREE.Matrix4()), uCamW: v(new THREE.Matrix4()), uSunD: v(new THREE.Vector3()), uSunC: v(new THREE.Color()), uAmb: v(new THREE.Vector3()), uVol: V4(),
        uLampP: v(Array.from({ length: nl }, () => new THREE.Vector4())), uLampC: v(Array.from({ length: nl }, () => new THREE.Color())), uLampK: v(0), tNoise: U.uNoise, uHasShadow: v(0) }, { defines: { SAMPLES: q.vol, LAMPS: nl } }) : null;
      this.pDown = mk(DOWN_FS, { uFirst: v(0), uThresh: v(1) });
      this.pUp = mk(UP_FS, {}, { blending: THREE.AdditiveBlending, transparent: true });
      this.pRays = q.rays ? mk(RAYS_FS, { uSun: v(new THREE.Vector2()), uRayCol: v(new THREE.Color()) }, { defines: { SAMPLES: q.rays } }) : null;
      const lens = { uLens: V4(), uNearK: v(0) };
      this.pDof = q.dof && FEEL.dof ? mk(DOF_FS, { ...lens, uMaxR: v(8) }, { defines: { SAMPLES: q.dof } }) : null;
      this.pFinal = mk(FINAL_FS, { ...lens, tAO: v(null), tBloom: v(null), tRays: v(null), tGI: v(null), tVol: v(null), tDof: v(null), uMix: V4(), uMix2: V4(), uLift: v(new THREE.Vector3()), uGain: v(new THREE.Vector3(1, 1, 1)), uGrade: V4(), uFx: V4(), uFlashCol: v(new THREE.Color()), tAdapt: v(null), uSharp: v(new THREE.Vector2(this.pTAA ? TUNE.sharpenK : 0, !q.msaa && !this.pTAA ? 1 : 0)) });
    }
    this.w = 0;
    this.canvas.dataset.passes = q.post ? [...['ao', 'contact', 'gi', 'vol', 'dof', 'bloom'].filter(k => q[k]), 'meter', ...(FEEL.field ? ['field'] : []), ...(this.pTAA ? ['taa'] : [])].join(' ') : 'direct';
  }
  freeTargets() { for (const t of this.targets || []) t.dispose(); this.targets = []; this.rtAO = this.rtAO2 = this.rtGI = this.rtGI2 = this.rtVol = this.rtVol2 = this.rtDof = this.rtRays = null; this.fresh = this.meter = true; }

  resize(cw, ch, dpr = 1, fixed = false) {
    let s = fixed ? 1 : Math.min(dpr, 2) * Math.min(this.q.scale, 1.5) * this.dyn;
    if (!fixed && this.q.scale > 1) s = Math.min(Math.max(dpr, 1), this.q.scale) * this.dyn;
    if (!fixed && cw * ch * s * s > this.q.maxPx) s = Math.sqrt(this.q.maxPx / (cw * ch));
    const w = Math.max(16, Math.round(cw * s)), h = Math.max(16, Math.round(ch * s));
    this.camera.aspect = cw / ch; this.camera.updateProjectionMatrix();
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.r.setPixelRatio(1); this.r.setSize(w, h, false);
    this.freeTargets();
    if (!this.q.post) return;
    const T = (tw, th, o = {}) => { const t = new THREE.WebGLRenderTarget(Math.max(1, tw | 0), Math.max(1, th | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o }); this.targets.push(t); return t; };
    this.rt = T(w, h, { depthBuffer: true, samples: this.q.msaa, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    const pair = (a, b, d, o) => { this[a] = T(w / d, h / d, o); this[b] = T(w / d, h / d, o); };
    if (this.pTAA) pair('rtT0', 'rtT1', 1);
    this.rtMeter = T(32, 32, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.rtA0 = T(1, 1); this.rtA1 = T(1, 1);
    if (this.pAO) pair('rtAO', 'rtAO2', 2, { type: THREE.UnsignedByteType, format: THREE.RGFormat });
    if (this.pGI) pair('rtGI', 'rtGI2', 4);
    if (this.pVol) pair('rtVol', 'rtVol2', this.q.vol > 16 ? 2 : 4);
    if (this.pDof) this.rtDof = T(w / 2, h / 2);
    if (this.q.rays) this.rtRays = T(w / 4, h / 4);
    this.mips = []; for (let i = 0; i < this.q.bloom; i++) this.mips.push(T(w >> (i + 1), h >> (i + 1)));
  }

  async env(name) {
    if (!envCache.has(name)) envCache.set(name, (async () => {
      const E = ENVS[name];
      const [img, sky] = await Promise.all([loadImage(`env/${name}.webp`), E.sky ? loadImage(`env/${name}_s.webp`, this.q.lite ? 512 : 0) : null]);
      const src = decodeEnv(img); const rt = this.pmrem.fromEquirectangular(src); src.dispose(); const sh = src.userData.sh;
      let st = null;
      if (sky) { st = new THREE.Texture(sky); st.flipY = false; st.wrapS = THREE.RepeatWrapping; st.generateMipmaps = false; st.minFilter = THREE.LinearFilter; st.needsUpdate = true; }
      return { E, map: rt.texture, sky: st, sh };
    })().catch(e => { envCache.delete(name); throw e; }));
    return envCache.get(name);
  }

  async setLook(look) {
    const L = { ...DEFAULT_LOOK, ...look }; this.wantLook = L;
    let env = null;
    try { env = await this.env(L.env); } catch (e) { console.warn(e); }
    if (this.wantLook !== L) return;
    this.look = L; const E = ENVS[L.env]; this.fresh = this.meter = true;
    // sun direction: the probe's sun, turned by rot and optionally raised
    const rot = L.rot, c = Math.cos(rot), s = Math.sin(rot);
    const d = new THREE.Vector3(c * E.sun[0] + s * E.sun[2], E.sun[1], -s * E.sun[0] + c * E.sun[2]);
    if (L.sunDir) d.set(...L.sunDir);
    if (L.sunEl != null) { const a = Math.atan2(d.z, d.x), el = L.sunEl * Math.PI / 180; d.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)); }
    d.normalize(); this.sunDir = d;
    this.sun.color.setRGB(...L.sunCol); this.sun.intensity = L.sun;
    const lite = !!this.q.lite;
    clearProbe(); this.envMap = this.scene.environment = lite ? null : env?.map || null; this.scene.environmentIntensity = L.light;
    if (env) env.sh.forEach((c, i) => LU.uSH.value[i].set(...c)); else LU.uSH.value.forEach((c, i) => c.setScalar(i ? 0 : 0.5));
    LU.uEnvK.value = L.light;
    this.scene.environmentRotation.set(0, -rot, 0);
    const fog = new THREE.Color(...(L.fogCol || E.hor.map((v, i) => v * L.sky * L.tint[i])));
    this.scene.fog = new THREE.FogExp2(fog, L.fog * (L.under ? 1 : L.indoor ? TUNE.fogIndoorK : TUNE.fogK));
    U.uSunDir.value.copy(d); U.uSunCol.value.setRGB(...L.sunCol).multiplyScalar(L.sun * 0.3);
    U.uFogH.value.set(L.fogH, L.fogBase, L.scatter, L.fogMax ?? 1); U.uWet.value = L.wet; U.uGlow.value = L.glow;
    this.sky.visible = !!env?.sky && !L.bg;
    this.scene.background = this.sky.visible ? null : new THREE.Color(...(L.bg || [fog.r, fog.g, fog.b]));
    if (this.sky.visible) {
      const u = this.sky.material.uniforms; u.tSky.value = env.sky; u.uRot.value = rot; u.uInt.value = L.sky; u.uTint.value.setRGB(...L.tint); u.uHor.value.copy(fog);
      u.uSunD.value.copy(d); u.uSunC.value.setRGB(...L.sunCol).multiplyScalar(L.disc * Math.min(1, L.sun / 3)); u.uHaze.value = L.haze;
    }
    this.hemi.color.setRGB(...E.up.map(v => v * 2)); this.hemi.groundColor.setRGB(E.hor[0] * 0.6, E.hor[1] * 0.55, E.hor[2] * 0.5);
    this.hemi.intensity = L.hemi;
    // sunlight and skylight thrown back up off the ground, tinted by it
    const sunIn = L.indoor ? 0.25 : 1, g = L.ground, gl = Math.max(0.02, (g[0] + g[1] + g[2]) / 3), gk = Math.min(2.5, Math.max(1, 0.2 / gl));
    const inc = [0, 1, 2].map(i => L.sunCol[i] * L.sun * Math.max(d.y, 0.15) * sunIn + E.up[i] * L.light * Math.PI * 0.6);
    LU.uBounce.value.setRGB(...inc.map((v, i) => v * g[i] * gk * TUNE.bounceK * L.bounce));
    LU.uBounceDir.value.set(-d.x * 0.5, -1, -d.z * 0.5).normalize();
    // rim light takes the colour of the sky behind the subject, with some of the key
    const rim = [0, 1, 2].map(i => (E.hor[i] * L.light * 1.2 * (L.indoor ? 1 : L.tint[i]) + L.sunCol[i] * L.sun * 0.12) * L.rim);
    const rl = Math.max(...rim, 1e-3), floor = 0.35 / Math.max(L.exposure, 0.5);
    LU.uRimCol.value.setRGB(...rim.map(v => v * Math.max(1, floor / rl)));
    U.uEnv.value.set(L.indoor ? 0 : 1, L.indoor ? L.moss * 0.3 : L.moss, L.dust, L.age);
    this.r.toneMappingExposure = L.exposure * 1.12;
    const sh = LU.uSH.value[0];
    STAGE.on = true; STAGE.sun.copy(d); STAGE.sunC.setRGB(...L.sunCol).multiplyScalar(L.sun); STAGE.amb.setRGB(sh.x, sh.y, sh.z).multiplyScalar(L.light);
    STAGE.amb.r += this.hemi.color.r * L.hemi / Math.PI; STAGE.amb.g += this.hemi.color.g * L.hemi / Math.PI; STAGE.amb.b += this.hemi.color.b * L.hemi / Math.PI;
    STAGE.exposure = L.exposure * 1.12; STAGE.indoor = !!L.indoor; STAGE.lamps = this.lights.filter(l => l.visible);
  }

  // Bake the light of the set now on stage; null drops it.
  setField(S, hide) {
    if (LU.uProbeC.value.w > 0) { this.scene.environment = this.envMap || null; this.scene.environmentIntensity = this.look.light; this.scene.environmentRotation.set(0, -this.look.rot, 0); }
    clearProbe();
    if (S && FEEL.field) buildField(this, S); else clearField(); STAGE.field = FIELD.on ? fieldAt : null; this.field = FIELD.on;
    if (FIELD.on && FEEL.probe) captureProbe(this, S, hide);
  }
  // lamps: [{x,y,z,color,power,range,flicker}] ; the nearest few become real lights
  setLamps(l) { this.lamps = l || []; this.keyLamp = null; this.keyK = 0; this.keySnap = true; }
  get live() { return FIELD.spare.size ? this.lamps.filter(l => !FIELD.spare.has(l)) : this.lamps; }
  updateLights(dt = 0) {
    const n = this.q.lights, f = this.focus, live = this.live, all = this.flashes?.length ? [...this.flashes, ...live] : live;
    const near = all.length > n ? all.map(l => [l, (l.x - f.x) ** 2 + (l.z - f.z) ** 2 - (l.pri || 0)]).sort((a, b) => a[1] - b[1]).slice(0, n).map(a => a[0]) : all;
    for (let i = 0; i < n; i++) {
      const P = this.lights[i], l = near[i];
      const X = LU.uLampX.value[i];
      if (!l) { P.intensity = 0; X.set(-1, 0); continue; }
      X.set(FIELD.slot.get(l) ?? -1, FIELD.on ? l.spread || 0 : 0);
      P.userData.quiet = !!l.quiet;
      P.position.set(l.x, l.y, l.z); P.color.set(l.color ?? 0xffc890); P.distance = (l.range ?? 12) * (FIELD.on ? l.reach || 1 : 1);
      const fl = l.flicker ? 1 + l.flicker * (Math.sin(this.time * 13 + i) * 0.5 + Math.sin(this.time * 7.3 + i * 2) * 0.5) : 1;
      P.intensity = (l.power ?? 10) * fl * (FIELD.on ? l.gain || 1 : 1);
    }
    this.updateKey(near, dt);
  }
  updateKey(near, dt) {
    const K = LU.uKeySlot.value; K.set(-1, 0);
    if (!this.spot.visible) return;
    const f = this.focus; let best = null, bs = 0;
    if (FIELD.on) for (const l of near) {
      if (l.quiet || (l.spread || 0) < 0.4 || (l.range ?? 12) < 6) continue;
      const d2 = (l.x - f.x) ** 2 + (l.z - f.z) ** 2 + (l.y - f.y) ** 2, s = (l.power ?? 10) / (d2 + 4) * (l === this.keyLamp ? 1.6 : 1);
      if (d2 < (l.range ?? 12) ** 2 * 0.6 && s > bs) { bs = s; best = l; }
    }
    if (this.keyLamp && !near.includes(this.keyLamp)) { this.keyLamp = null; this.keyK = 0; }
    if (best !== this.keyLamp || !this.keyLamp) {
      this.keyK = this.keySnap || !this.keyLamp ? 0 : this.keyK - dt * 4;
      if (this.keyK <= 0) { this.keyLamp = best; this.keyK = this.keySnap && best ? 1 : 0; }
    } else if (best) this.keyK = this.keySnap ? 1 : Math.min(1, this.keyK + dt * 3);
    this.keySnap = false;
    const l = this.keyLamp, sp = this.spot; if (!l) return;
    // aim between straight down and the subject
    sp.position.set(l.x, l.y, l.z); sp.distance = (l.range ?? 12) * 1.2;
    let dx = (f.x - l.x) * 0.5, dz = (f.z - l.z) * 0.5; const dy = Math.max(1, l.y - f.y), h = Math.hypot(dx, dz), m = Math.min(1, dy * 0.8 / (h || 1));
    sp.target.position.set(l.x + dx * m + 0.01, l.y - dy, l.z + dz * m); sp.target.updateMatrixWorld();
    sp.shadow.needsUpdate = true;
    K.set(near.indexOf(l), this.keyK * TUNE.keyShadowK);
  }

  pass(mat, src, dst, clear = true) {
    mat.uniforms.tSrc.value = src?.texture || src || null;
    if (src?.width) mat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
    mat.uniforms.tDepth.value = this.rt.depthTexture; mat.uniforms.uNF.value.set(this.camera.near, this.camera.far);
    this.quad.material = mat; this.r.setRenderTarget(dst); this.r.autoClear = clear; this.r.render(this.quad, this.qcam); this.r.autoClear = true;
  }

  render(dt) {
    this.time += dt; U.uTime.value = this.time;
    const cam = this.camera, L = this.look;
    if (this.meter || this.fresh) this.keySnap = true;
    if (this.sunDir) { const R = L.shadowR; this.sun.aim(this.sunDir, this.focus, L.indoor ? R * 0.45 : Math.min(9, R * 0.4), L.indoor ? R : R * 1.5); }
    this.updateLights(dt);
    cam.updateMatrixWorld(); STAGE.cam.copy(cam.position);
    if (!this.q.post) { this.r.setRenderTarget(null); this.r.render(this.scene, cam); this.calls = this.r.info.render.calls; return; }
    // a jump of the camera starts history and metering afresh
    const dir = cam.getWorldDirection(this._d ||= new THREE.Vector3());
    if (cam.position.distanceTo(this.prevPos) > 3 + 60 * dt || dir.dot(this.prevDir) < 0.8) this.fresh = true;
    this.prevPos.copy(cam.position); this.prevDir.copy(dir);
    const vp = (this._vp ||= new THREE.Matrix4()).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frame++; let src = this.rt;
    if (this.pTAA) {
      const [jx, jy] = JITTER[this.frame % 8], P = cam.projectionMatrix.elements, ex = P[8], ey = P[9];
      P[8] += jx * 2 / this.w; P[9] += jy * 2 / this.h; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      this.r.setRenderTarget(this.rt); this.r.render(this.scene, cam); this.calls = this.r.info.render.calls;
      P[8] = ex; P[9] = ey; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const a = this.pTAA.uniforms; [this.rtT0, this.rtT1] = [this.rtT1, this.rtT0];
      a.tHist.value = this.rtT1.texture; a.uReproj.value.copy(vp).invert().premultiply(this.prevVP); a.uBlend.value = this.fresh ? 0 : 0.9;
      this.pass(this.pTAA, this.rt, this.rtT0); src = this.rtT0; this.uFrame.value = this.frame % 16;
    } else { this.uFrame.value = 0; this.r.setRenderTarget(this.rt); this.r.render(this.scene, cam); this.calls = this.r.info.render.calls; }
    this.prevVP.copy(vp);
    const exposure = L.exposure * 1.12;
    {
      this.pass(this.pMeter, this.rt, this.rtMeter); [this.rtA0, this.rtA1] = [this.rtA1, this.rtA0];
      const a = this.pAdapt.uniforms, key = L.key ?? (L.indoor ? -3.3 : -3.0);
      a.tPrev.value = this.rtA1.texture; a.uBase.value = exposure;
      a.uAdapt.value.set(key, FEEL.meter ? TUNE.meterK : 0, TUNE.meterStops, this.meter ? 1 : 1 - Math.exp(-TUNE.meterPerS * dt)); this.meter = false;
      this.pass(this.pAdapt, this.rtMeter, this.rtA0);
    }
    this.fresh = false;
    const t = Math.tan(cam.fov * Math.PI / 360); this.proj.set(t * cam.aspect, t);
    const full = m => m.uniforms.uTexel.value.set(1 / this.w, 1 / this.h);
    if (this.pAO) {
      const a = this.pAO.uniforms; full(this.pAO);
      if (this.sunDir) a.uSunV.value.copy(this.sunDir).transformDirection(cam.matrixWorldInverse);
      a.uReach.value = this.sunDir && L.sun > 0.3 ? TUNE.contactM : 0;
      this.pass(this.pAO, null, this.rtAO); this.pass(this.pBlur, this.rtAO, this.rtAO2);
    }
    if (this.pGI) { this.pass(this.pGI, src, this.rtGI); this.pass(this.pBlur, this.rtGI, this.rtGI2); }
    if (this.pVol) {
      const a = this.pVol.uniforms, sm = this.sun.shadow.map;
      a.uHasShadow.value = sm && this.sunDir ? 1 : 0; a.tShadow.value = sm?.depthTexture || null; a.uShadowM.value.copy(this.sun.shadow.matrix); a.uCamW.value.copy(cam.matrixWorld);
      if (this.sunDir) a.uSunD.value.copy(this.sunDir);
      a.uSunC.value.setRGB(...L.sunCol).multiplyScalar(L.sun);
      a.uAmb.value.set(L.indoor ? 0 : 1, 0, 0);
      const dens = L.vol ?? (L.indoor ? 0.005 : 0.001 + L.fog * 0.25 + L.rays * 0.008);
      a.uVol.value.set(dens * TUNE.volK, L.indoor ? 30 : Math.min(70, L.shadowR * 2), L.indoor ? 0.45 : 0.65, this.time);
      a.uLampK.value = (L.lampVol ?? (L.indoor ? 0.008 : L.sun < 1.5 || L.exposure > 1.25 ? 0.015 : 0.004)) * TUNE.lampVolK;
      for (let i = 0; i < this.nl; i++) {
        const P = this.lights[i], on = P.intensity > 0 && !P.userData.quiet;
        a.uLampP.value[i].set(P.position.x, P.position.y, P.position.z, on ? P.distance : 0); a.uLampC.value[i].copy(P.color).multiplyScalar(Math.min(P.intensity, 200));
      }
      this.pass(this.pVol, null, this.rtVol); this.pass(this.pBlur, this.rtVol, this.rtVol2);
    }
    // lens: a gentle falloff behind the subject in play, a shallow one in conversation
    const ln = this.lens, fx = this.fx, talk = fx.dof > 0;
    const want = (talk ? TUNE.dofTalkK * fx.dof / 0.6 : TUNE.dofPlayK * ln.play) * ln.user;
    const focus = talk ? fx.focus : Math.max(2, cam.position.distanceTo(this.focus));
    const ease = dt > 0 && ln.k > 0 ? 1 - Math.exp(-TUNE.dofPerS * dt) : 1;
    ln.k += (want - ln.k) * ease; ln.talk += ((talk ? 1 : 0) - ln.talk) * ease; ln.focus += (focus - ln.focus) * (Math.abs(focus - ln.focus) > 30 ? 1 : Math.min(1, ease * 2));
    const dof = this.pDof && ln.k > 0.02;
    if (dof) {
      const a = this.pDof.uniforms, f = ln.focus, k = ln.talk, mix = (x, y) => x + (y - x) * k;
      a.uLens.value.set(f, mix(f * 1.5 + 6, f * 0.25 + 0.4), mix(f * 8 + 40, f * 2.5 + 4), Math.min(1, ln.k));
      a.uNearK.value = mix(0.4, 0.8); a.uMaxR.value = Math.max(3, this.h / 110);
      this.pass(this.pDof, src, this.rtDof);
    }
    const img = src;
    this.mips.forEach((m, i) => { this.pDown.uniforms.uFirst.value = i ? 0 : 1; this.pDown.uniforms.uThresh.value = L.thresh / L.exposure; this.pass(this.pDown, src, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) this.pass(this.pUp, this.mips[i], this.mips[i - 1], false);
    let rays = 0;
    if (this.pRays && L.rays > 0 && this.sky.visible) {
      const p = (this._p ||= new THREE.Vector3()).copy(cam.position).addScaledVector(this.sunDir, 1000).project(cam);
      const facing = dir.dot(this.sunDir);
      if (facing > 0.1) { this.pRays.uniforms.uSun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); this.pRays.uniforms.uRayCol.value.setRGB(...L.sunCol); this.pass(this.pRays, null, this.rtRays); rays = L.rays * 0.5 * Math.min(1, (facing - 0.1) * 3); }
    }
    const u = this.pFinal.uniforms;
    u.tAO.value = this.rtAO2?.texture || null; u.tBloom.value = this.mips[0].texture; u.tRays.value = this.rtRays?.texture || null;
    u.tGI.value = this.rtGI2?.texture || null; u.tVol.value = this.rtVol2?.texture || null; u.tDof.value = this.rtDof?.texture || null;
    u.uMix.value.set(this.pAO ? L.ao : 0, L.bloom / this.mips.length * 2 * TUNE.bloomK, rays, exposure); u.tAdapt.value = this.rtA0.texture;
    u.uMix2.value.set(TUNE.contactK * Math.min(1, L.sun / 2.5) * (L.indoor ? 0.6 : 1), this.pGI ? TUNE.giK : 0, this.pVol ? 1 : 0, dof ? 1 : 0);
    u.uLift.value.set(...L.lift); u.uGain.value.set(...L.gain); u.uGrade.value.set(L.sat, 1 + (L.contrast - 1) * 0.6, L.vignette, L.grain);
    u.uFx.value.set(this.time, fx.flash, fx.hurt, fx.fade); u.uFlashCol.value.copy(fx.flashCol);
    this.pass(this.pFinal, img, null);
  }
}
