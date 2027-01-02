// Renderer, sky, image-based light and the post-processing chain.
import * as THREE from './three.js';
import { image, json, inflate } from './assets.js';
import { LIGHT, MASK } from './light.js';
import { Cascades, CASCADE, CASCADE_PARS, CLOUDS } from './cascades.js';
import { SURF_STATE } from './surface.js';
import { Temporal, TAA, SHARPEN, sharpenUniforms } from './taa.js';
import { Meter, GRADE_PARS, gradeDefaults, gradeUniforms } from './grade.js';

export const QUALITY = {
  min: { name: 'Minimal', px: 0.16e6, shadow: 0, post: false, ao: 0, bloom: false, lights: 0, decor: 0.25, tex: 256, grass: 0, fx: 0.3, crowd: 3, msaa: 0, detail: 0, pom: 0, pomRange: 0, pomShadow: 0, contact: 0, gi: 0, vol: 0, dof: 0, clutter: 0.3, bake: 0, local: 0, cascades: [], soft: 0, taa: 0 },
  low: { name: 'Low', px: 0.6e6, shadow: 1024, post: true, ao: 0, bloom: true, lights: 2, decor: 0.5, tex: 512, grass: 0.3, fx: 0.6, crowd: 5, msaa: 0, detail: 1, pom: 8, pomRange: 9, pomShadow: 0, contact: 0, gi: 0, vol: 0, dof: 8, dofCine: true, clutter: 0.5, bake: 0, local: 0, cascades: [18], soft: 0, taa: 0 },
  medium: { name: 'Medium', px: 1.3e6, shadow: 2048, post: true, ao: 8, bloom: true, lights: 4, decor: 0.8, tex: 512, grass: 0.6, fx: 0.8, crowd: 8, msaa: 2, detail: 1, pom: 12, pomRange: 14, pomShadow: 3, contact: 8, gi: 0, vol: 10, dof: 12, clutter: 0.8, bake: 1, local: 1, cascades: [9, 40], soft: 1, taa: 1 },
  high: { name: 'High', px: 2.3e6, shadow: 2048, post: true, ao: 12, bloom: true, lights: 6, decor: 1, tex: 1024, grass: 1, fx: 1, crowd: 12, msaa: 4, detail: 2, pom: 24, pomRange: 26, pomShadow: 8, contact: 12, gi: 8, vol: 16, dof: 20, clutter: 1, bake: 2, local: 1, cascades: [7, 24, 90], soft: 2, taa: 2 },
  ultra: { name: 'Ultra', px: 4.2e6, shadow: 2048, post: true, ao: 16, bloom: true, lights: 8, decor: 1.3, tex: 1024, grass: 1.5, fx: 1.3, crowd: 16, msaa: 4, detail: 2, pom: 36, pomRange: 40, pomShadow: 12, contact: 16, gi: 12, vol: 24, dof: 28, clutter: 1.3, bake: 2, local: 1, cascades: [8, 28, 120], soft: 2, taa: 2 },
};
export const TIERS = Object.keys(QUALITY);

export function autoTier(gl) {
  let r = ''; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); r = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch { /* unknown */ }
  if (/swiftshader|llvmpipe|software|basic render/i.test(r)) return 'min';
  const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
  // Safari hides its memory; iPhones and iPads start at medium and step down if they cannot keep up.
  if (mobile && /Apple/i.test(r)) return Math.max(screen.width, screen.height) >= 800 ? 'medium' : 'low';
  if (mobile) return (navigator.deviceMemory || 4) >= 6 && !/Mali-G5|Adreno \(TM\) [56]/i.test(r) ? 'medium' : 'low';
  if (/Intel/i.test(r) && !/Arc/i.test(r)) return 'medium';
  return 'high';
}

const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const NOISE = `
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float h31(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }`;

const SKY_FRAG = `
uniform sampler2D tSky, tNoise; uniform vec3 uSun, uSunCol, uTint, uHor, uZen, uGround; uniform vec4 uHaze; uniform float uRot, uExp, uTime, uMode, uStorm, uFlash, uMix, uCloud, uWarm;
varying vec3 vDir; ${NOISE}
vec3 dec(vec3 v){ v *= v; return v / max(1.0 - v, 0.03); }
float fbm(vec2 p){ return texture2D(tNoise, p).r*0.6 + texture2D(tNoise, p*2.7+0.3).g*0.3 + texture2D(tNoise, p*7.1).b*0.1; }
void main(){
  vec3 d = normalize(vDir); float c = cos(uRot), s = sin(uRot); vec3 r = vec3(c*d.x - s*d.z, d.y, s*d.x + c*d.z);
  float az = atan(r.z, r.x)/6.2831853 + 0.5, el = asin(clamp(d.y, -1.0, 1.0))/3.14159265;
  vec3 col;
  float sd = max(dot(d, uSun), 0.0);
  if (uMode < 0.5) {
    vec3 sky = dec(texture2D(tSky, vec2(az, clamp((0.5 - el)/0.5625, 0.002, 0.998))).rgb) * uExp * uTint;
    // hold back the glare around a low sun so that the clouds in it keep their shape
    if (uCloud > 0.0) { float l = dot(sky, vec3(0.3, 0.6, 0.1)); sky *= (1.0 + uCloud*0.35)/(1.0 + uCloud*l); }
    // evening colour: amber along the horizon toward the sun, rose opposite, deeper blue overhead
    if (uWarm > 0.0) {
      float toward = 0.5 + 0.5*dot(normalize(d.xz + 1e-5), normalize(uSun.xz + 1e-5)), low = exp(-max(d.y, 0.0)*4.5);
      vec3 band = mix(vec3(1.05, 0.7, 0.76), vec3(1.45, 0.72, 0.34), toward*toward);
      vec3 grade = mix(vec3(0.66, 0.72, 0.98), band, clamp(low*1.15 + pow(sd, 6.0)*0.5, 0.0, 1.0));
      sky *= mix(vec3(1.0), grade, uWarm);
      sky += uWarm*vec3(1.0, 0.45, 0.15)*(pow(sd, 12.0)*0.3 + low*toward*toward*0.08);
    }
    sky = mix(sky, uHor*1.1 + uZen*0.2, uMix);
    col = mix(sky, uGround, smoothstep(0.0, -0.12, d.y));
    col += uSunCol * (pow(sd, 8.0)*0.12 + pow(sd, 90.0)*0.4) * (1.0 - uStorm*0.8);
  } else if (uMode < 1.5) { // Shadesmar: black sky, cold far sun, streaking clouds
    col = mix(uHor, uZen, pow(clamp(d.y, 0.0, 1.0), 0.45));
    vec3 t = normalize(cross(uSun, vec3(0.0, 1.0, 0.0))), b = cross(t, uSun);
    vec2 q = vec2(dot(d, t), dot(d, b)); float a = atan(q.y, q.x), rr = acos(clamp(dot(d, uSun), -1.0, 1.0));
    vec2 sq = vec2(a/6.2831853*9.0, rr*0.25 - uTime*0.004); float st = texture2D(tNoise, sq).r*0.6 + texture2D(tNoise, sq*3.0+0.3).g*0.3 + texture2D(tNoise, sq*7.0).b*0.1;
    col += vec3(0.5, 0.55, 0.75) * smoothstep(0.55, 0.85, st) * 0.22 * smoothstep(0.0, 0.3, rr) * smoothstep(-0.05, 0.2, d.y);
    col += uSunCol * (smoothstep(0.9993, 0.9996, sd)*6.0 + pow(sd, 300.0)*0.6 + pow(sd, 16.0)*0.06);
    col = mix(col, uGround, smoothstep(0.0, -0.1, d.y));
  } else { // vision: veils of light drifting over a deep sky, with a scatter of stars
    vec2 q = d.xz/(abs(d.y)+0.3);
    float n = fbm(q*0.1 + uTime*0.008), m = fbm(q*0.22 - uTime*0.012 + n*0.6), w = fbm(q*0.5 + m*0.8 + uTime*0.01);
    float up = abs(d.y);
    col = mix(uHor, uZen, smoothstep(0.0, 0.55, up));
    float veil = smoothstep(0.45, 0.8, m)*(0.5 + w);
    col += mix(uHor, uSunCol, 0.5)*veil*0.4*smoothstep(0.02, 0.3, up);
    col += uSunCol*(pow(sd, 10.0)*0.25 + pow(sd, 80.0)*0.5 + exp(-up*14.0)*0.12);
    col *= 0.7 + 0.6*n;
    vec3 sp = floor(d*220.0); float st = h31(sp);
    col += vec3(1.0, 0.95, 0.9)*step(0.9965, st)*smoothstep(0.15, 0.5, up)*(1.0 - veil)*(0.6 + 0.4*sin(uTime*2.0 + st*900.0))*1.5;
    if (d.y < 0.0) col *= 0.7;
  }
  if (uStorm > 0.0) { // stormwall boiling on the eastern horizon
    // whole turns around the horizon, so that the clouds close without a seam
    vec2 q = vec2(az*3.0, d.y*1.2) + vec2(uTime*0.01, -uTime*0.02);
    float n = texture2D(tNoise, q).r*0.6 + texture2D(tNoise, q*3.0+0.3).g*0.3 + texture2D(tNoise, q*7.0).b*0.1;
    float wall = smoothstep(0.75, 0.1, d.y + (n-0.5)*0.9) ;
    vec3 sc = mix(uZen*0.35, uHor*0.9, n*n*1.6) + uFlash*uSunCol*(0.4+n)*2.0;
    col = mix(col, sc, clamp(wall*uStorm + uStorm*0.35, 0.0, 1.0));
    col += uFlash*uSunCol*0.25;
  }
  // the foot of the sky melts into the haze that swallows distant land
  col = mix(col, uHaze.rgb, uHaze.a*(1.0 - smoothstep(-0.005, 0.06, d.y)));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const tmpD = new THREE.Vector3();

export class Gfx {
  constructor(canvas, tier) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: /trailer|shot/.test(location.search) });
    this.canvas = canvas; this.tier = QUALITY[tier] ? tier : autoTier(r.getContext()); this.q = QUALITY[this.tier];
    this.shaderErrors = 0; r.debug.onShaderError = (gl, prog, vs, fs) => { this.shaderErrors++; console.error('Shader failed:', gl.getProgramInfoLog(prog), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)); };
    r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(55, 1, 0.15, 2400);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.scene.add(this.sun, this.sun.target); this.cascades = new Cascades(this.sun, r);
    this.hemi = new THREE.HemisphereLight(0xbfd4ff, 0x40342a, 0.3); this.scene.add(this.hemi);
    this.scene.fog = new THREE.FogExp2(0x8899aa, 0.004);
    this.lights = []; for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(0xffffff, 0, 20, 1.6); this.lights.push(l); }
    this.skyU = { tSky: { value: null }, tNoise: { value: null }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uTint: { value: new THREE.Color(1, 1, 1) }, uHor: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
      uRot: { value: 0 }, uExp: { value: 1 }, uTime: { value: 0 }, uMode: { value: 0 }, uStorm: { value: 0 }, uFlash: { value: 0 }, uMix: { value: 0 }, uCloud: { value: 0 }, uWarm: { value: 0 }, uHaze: { value: new THREE.Vector4() } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }', fragmentShader: SKY_FRAG }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.scene.add(this.sky);
    this.grade = { exposure: 1, sat: 1, contrast: 1, tint: new THREE.Color(1, 1, 1), lift: new THREE.Color(0, 0, 0), bloom: 0.5, vignette: 0.35, rays: 0.3, fade: 0, hurt: 0, flash: 0, desat: 0, glow: 0, gi: 0.5, vol: 0, volSun: 1, volShade: 0.6, volBase: 0, volFar: 60, volH: 12, volLamp: 0.004, shaft: 1, indoor: false, ...gradeDefaults() };
    this.cut = true; this.warm = /trailer|shot/.test(location.search) ? TAA.warm : 0;
    this.dof = { focus: 6, amount: 0, range: 1, near: 0, cine: false }; this.shafts = [];
    this.scale = 1; this.time = 0; this.envCache = {};
    this.hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qcam = new THREE.Camera(); this.qscene = new THREE.Scene(); this.qscene.add(this.quad);
    this.buildPost(); this.applyTier();
  }
  async init() {
    const [meta, noise] = await Promise.all([json('assets/sky/sky.json'), image('tex/noise')]);
    this.skies = meta; const t = new THREE.Texture(noise); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; this.noise = t; this.skyU.tNoise.value = t;
  }
  async skyTex(k) {
    this.skyCache ||= {};
    return (this.skyCache[k] ||= image('sky/' + k).then(img => { const t = new THREE.Texture(img); t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }));
  }
  async envTex(k, tint = [1, 1, 1], gain = 1) {
    const key = k + tint.join() + gain; if (this.envCache[key]) return this.envCache[key];
    const raw = new Uint8Array(await inflate(Uint8Array.from(atob(this.skies[k].env), c => c.charCodeAt(0)), 'deflate'));
    const W = 128, H = 64, f = new Uint16Array(W * H * 4), up = [0, 0, 0], down = [0, 0, 0]; let wu = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const s = (y * W + x) * 3, d = ((H - 1 - y) * W + x) * 4, el = (0.5 - (y + 0.5) / H) * Math.PI, w = Math.cos(el) * Math.abs(Math.sin(el));
      if (y < H / 2) wu += w;
      for (let c = 0; c < 3; c++) { const v = (raw[s + c] / 255) ** 2, e = Math.min(8, (v / Math.max(1 - v, 0.03)) * tint[c] * gain); f[d + c] = THREE.DataUtils.toHalfFloat(e); (y < H / 2 ? up : down)[c] += e * w; }
      f[d + 3] = THREE.DataUtils.toHalfFloat(1);
    }
    const t = new THREE.DataTexture(f, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.LinearSRGBColorSpace; t.needsUpdate = true;
    const rt = this.pmrem.fromEquirectangular(t); t.dispose();
    // mean radiance above and below, weighted as flat ground and a ceiling receive it
    rt.texture.userData.mean = { up: up.map(v => v / wu), down: down.map(v => v / wu) };
    return (this.envCache[key] = rt.texture);
  }
  setTier(t) { if (!QUALITY[t] || t === this.tier) return; this.tier = t; this.q = QUALITY[t]; this.scale = 1; this.applyTier(); this.resize(this.w, this.h); }
  applyTier() {
    if (!this.hdr && this.q.post) this.q = { ...this.q, post: false };
    const q = this.q; this.sun.castShadow = q.shadow > 0;
    if (q.shadow) this.cascades.setup(Math.min(q.shadow, Math.floor(this.r.capabilities.maxTextureSize / q.cascades.length)), q.cascades, q.soft);
    this.lights.forEach((l, i) => { if (i < q.lights) this.scene.add(l); else l.removeFromParent(); });
    this.disposePost(); this.onTier?.(q);
  }
  resize(w, h) {
    this.w = w; this.h = h; const dpr = Math.min(devicePixelRatio || 1, 2);
    const k = Math.min(dpr, Math.sqrt(this.q.px / (w * h))) * this.scale * (this.force || 1);
    const W = this.force ? Math.round(w * this.force) : Math.max(1, Math.round(w * k)), H = this.force ? Math.round(h * this.force) : Math.max(1, Math.round(h * k));
    this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.W = W; this.H = H;
    this.cam.clearViewOffset(); this.sx = this.sy = 0; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.disposePost();
  }
  /** Moves the centre of the picture left and up by fractions of the screen. */
  shift(x, y) {
    const c = this.cam; if (x === (this.sx || 0) && y === (this.sy || 0)) return; this.sx = x; this.sy = y;
    if (!x && !y) c.clearViewOffset(); else c.setViewOffset(1000 * c.aspect, 1000, x * 1000 * c.aspect, y * 1000, 1000 * c.aspect, 1000);
  }
  disposePost() { this.meter.dispose(); this.taa.dispose(); if (this.rt) { for (const t of [this.rt, this.rtAO, this.rtAO2, this.rtGI, this.rtGI2, this.rtVol, this.rtVol2, this.rtDof, ...this.mips]) t?.dispose(); this.rt = this.rtAO = this.rtAO2 = this.rtGI = this.rtGI2 = this.rtVol = this.rtVol2 = this.rtDof = null; } }
  buildPost() {
    const mk = (frag, u) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: `varying vec2 vUv; ${NOISE} ${frag}`, uniforms: u, depthTest: false, depthWrite: false });
    const U = v => ({ value: v });
    const DEPTH = `uniform sampler2D tDepth; uniform mat4 uProjInv, uProj; uniform float uPhase;
      vec3 vpos(vec2 uv){ float z = texture2D(tDepth, uv).x; vec4 p = uProjInv*vec4(uv*2.0-1.0, z*2.0-1.0, 1.0); return p.xyz/p.w; }
      vec2 toUv(vec3 p){ vec4 c = uProj*vec4(p, 1.0); return c.xy/c.w*0.5 + 0.5; }
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p + uPhase*5.588238, vec2(0.06711056, 0.00583715)))); }
      vec3 vnorm(vec2 uv, vec3 p, vec2 px){ vec3 r = vpos(uv+vec2(px.x,0.0))-p, l = p-vpos(uv-vec2(px.x,0.0)), t = vpos(uv+vec2(0.0,px.y))-p, b = p-vpos(uv-vec2(0.0,px.y));
        return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b)); }`;
    const DU = () => ({ uPhase: U(0), tDepth: U(null), uProjInv: U(new THREE.Matrix4()), uProj: U(new THREE.Matrix4()) });
    // r: ambient occlusion, g: contact shadow toward the sun
    this.mAO = mk(`${DEPTH} uniform vec2 uRes; uniform float uAspect; uniform vec3 uL;
      void main(){ float z = texture2D(tDepth, vUv).x; if (z >= 0.9999) { gl_FragColor = vec4(1.0); return; }
        vec3 p = vpos(vUv); vec2 px = 1.0/uRes; vec3 n = vnorm(vUv, p, px);
        float rad = 0.9, sr = min(rad*0.9/(-p.z), 0.12), occ = 0.0, j = ign(gl_FragCoord.xy), a0 = j*6.283;
        for (int i = 0; i < SAMPLES; i++) { float f = (float(i)+0.5)/float(SAMPLES), a = a0 + float(i)*2.39996;
          vec2 o = vec2(cos(a), sin(a)*uAspect)*sr*f; vec3 v = vpos(vUv+o) - p; float d = length(v);
          occ += max(dot(n, v/max(d, 1e-4)) - 0.15, 0.0) * (1.0 - smoothstep(rad*0.5, rad*2.0, d)); }
        float cs = 1.0;
        #if CONTACT > 0
        if (-p.z < 30.0 && dot(n, uL) > 0.05) {
          float len = 0.45 + (-p.z)*0.02; vec3 o = p + n*(0.02 + (-p.z)*0.002);
          for (int i = 0; i < CONTACT; i++) { float t = (float(i) + j)/float(CONTACT); vec3 q = o + uL*len*t*t + uL*0.01;
            vec2 uv = toUv(q); if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
            float dz = vpos(uv).z - q.z; if (dz > 0.01 && dz < 0.35) { cs = min(cs, t*t); break; } }
          cs = mix(cs, 1.0, smoothstep(18.0, 30.0, -p.z));
        }
        #endif
        gl_FragColor = vec4(clamp(1.0 - occ/float(SAMPLES)*2.2, 0.0, 1.0), cs, 1.0, 1.0); }`, { ...DU(), uRes: U(new THREE.Vector2()), uAspect: U(1), uL: U(new THREE.Vector3()) });
    // light bounced off nearby surfaces on screen
    this.mGI = mk(`${DEPTH} uniform sampler2D tSrc; uniform vec2 uRes; uniform float uAspect;
      void main(){ float z = texture2D(tDepth, vUv).x; if (z >= 0.9999) { gl_FragColor = vec4(0.0); return; }
        vec3 p = vpos(vUv); vec3 n = vnorm(vUv, p, 2.0/uRes); float rad = 3.0, sr = min(rad*0.8/(-p.z), 0.2), a0 = ign(gl_FragCoord.xy)*6.283; vec3 acc = vec3(0.0);
        for (int i = 0; i < GI; i++) { float f = (float(i)+0.5)/float(GI), a = a0 + float(i)*2.39996;
          vec2 uv = vUv + vec2(cos(a), sin(a)*uAspect)*sr*f; vec3 v = vpos(uv) - p; float d = length(v);
          float w = max(dot(n, v/max(d, 1e-3)), 0.0)*(1.0 - smoothstep(rad*0.4, rad*1.5, d));
          acc += min(texture2D(tSrc, uv).rgb, vec3(6.0))*w; }
        gl_FragColor = vec4(acc/float(GI), 1.0); }`, { ...DU(), tSrc: U(null), uRes: U(new THREE.Vector2()), uAspect: U(1) });
    // volumetric light: sunlight through the shadow map, window shafts and the glow around lamps
    this.mVol = mk(`${DEPTH}
      uniform highp sampler2DShadow tShadow; uniform sampler2D tNoise; uniform mat4 uCamW, uShadowM; uniform vec3 uSunW, uSunC; uniform vec4 uVol; uniform float uTime, uHasShadow, uIndoor, uShade;
      uniform vec4 uLP[8]; uniform vec3 uLC[8]; uniform vec4 uSA[6]; uniform vec4 uSB[6]; uniform vec3 uSC[6];
      ${MASK}
      ${CASCADE_PARS}
      ${CLOUDS}
      float shade(vec3 w){ if (uHasShadow < 0.5) return 1.0; vec3 c = (uShadowM*vec4(w, 1.0)).xyz;
        float l = cascTap(tShadow, c);
        if (l < 0.0) return 1.0 - uIndoor;
        if (uIndoor > 0.5) return l;
        // Outdoors the sky fills in shadowed air, and shadows melt away before the edge of the map.
        int last = int(uCascN.x) - 1; vec2 e = abs((c.xy - uCasc[last].xy)/uCasc[last].z);
        return mix(1.0, l, uShade*(1.0 - smoothstep(0.6, 0.98, max(e.x, e.y)))); }
      float lit(vec3 w){ if (uMask.w >= 0.0) { float k = sunThrough(w, uSunW, 0.12); return k <= 0.001 ? 0.0 : k*shade(w); } return shade(w)*cloudOver(w); }
      void main(){
        vec3 p = vpos(vUv); float dist = length(p); vec3 dv = p/dist;
        vec3 ro = uCamW[3].xyz, rd = normalize(mat3(uCamW)*dv);
        float far = min(dist, uVol.y), j = ign(gl_FragCoord.xy), acc = 0.0, tr = 1.0;
        float mu = dot(rd, uSunW), g = 0.55, ph = (1.0 - g*g)/pow(1.0 + g*g - 2.0*g*mu, 1.5);
        ph = min(mix(1.0, ph, 0.6), 3.0);
        float prev = 0.0;
        for (int i = 0; i < VOL; i++) {
          float f = (float(i) + 1.0)/float(VOL), t1 = far*f*f, t = mix(prev, t1, j), seg = t1 - prev; prev = t1;
          vec3 w = ro + rd*t;
          float nz = texture2D(tNoise, w.xz*0.03 + vec2(w.y*0.05, uTime*0.01)).r;
          float den = uVol.x*exp(-max(w.y, 0.0)/uVol.z)*(0.5 + nz)*smoothstep(2.0, 14.0, t + uIndoor*20.0);
          acc += lit(w)*den*seg*tr; tr *= exp(-den*seg);
        }
        vec3 col = uSunC*acc*ph*0.12;
        // shafts through windows
        for (int k = 0; k < 6; k++) { if (uSA[k].w <= 0.0) break;
          vec3 a = uSA[k].xyz, b = uSB[k].xyz - a; float L = length(b); b /= L;
          // closest approach between the view ray and the shaft axis
          vec3 w0 = ro - a; float bb = dot(rd, b), dd = dot(rd, w0), ee = dot(b, w0), den = max(1.0 - bb*bb, 1e-3);
          float s = clamp((ee - bb*dd)/den, 0.0, L); float t = clamp(s*bb - dd, 0.0, dist); s = clamp(dot(ro + rd*t - a, b), 0.0, L);
          vec3 q = ro + rd*t; float r = mix(uSA[k].w, uSB[k].w, s/L), d = length(q - (a + b*s));
          float core = max(1.0 - d/r, 0.0); core *= core;
          float nz = texture2D(tNoise, vec2(q.z*0.35 + q.x*0.2, s*0.04 - uTime*0.02)).g;
          col += uSC[k]*core*r*(1.0 - s/L)*smoothstep(0.0, 0.6, s)*(0.5 + nz)*min(1.0/sqrt(den), 3.0)*smoothstep(0.5, 3.0, t);
        }
        // in-scattering around lamps, integrated in closed form
        for (int k = 0; k < 8; k++) { if (uLP[k].w <= 0.0) continue;
          vec3 l = uLP[k].xyz - ro; float t = dot(l, rd), h = max(length(l - rd*t), 0.8);
          float I = (atan((dist - t)/h) - atan(-t/h))/h;
          col += uLC[k]*I*uVol.w*(1.0 - smoothstep(1.0, min(uLP[k].w*0.5, 8.0), h)); }
        gl_FragColor = vec4(min(col, vec3(8.0)), 1.0); }`,
    { ...DU(), ...CASCADE, tShadow: U(null), tNoise: U(null), uCamW: U(new THREE.Matrix4()), uShadowM: U(new THREE.Matrix4()), uSunW: U(new THREE.Vector3()), uSunC: U(new THREE.Color()), uVol: U(new THREE.Vector4()), uTime: U(0), uHasShadow: U(0), uIndoor: U(0), uShade: U(0.6), uMask: LIGHT.uMask, uHole: LIGHT.uHole, uBars: LIGHT.uBars,
      uLP: U(Array.from({ length: 8 }, () => new THREE.Vector4())), uLC: U(Array.from({ length: 8 }, () => new THREE.Color())), uSA: U(Array.from({ length: 6 }, () => new THREE.Vector4())), uSB: U(Array.from({ length: 6 }, () => new THREE.Vector4())), uSC: U(Array.from({ length: 6 }, () => new THREE.Color())) });
    // depth of field. uF: focus distance, aperture, sharp range, near-field strength
    const COC = `uniform vec4 uF; uniform vec2 uNF;
      float lin(vec2 uv){ float z = texture2D(tDepth, uv).x*2.0 - 1.0; return 2.0*uNF.x*uNF.y/(uNF.y + uNF.x - z*(uNF.y - uNF.x)); }
      float coc(float d){ float o = d - uF.x; o = sign(o)*max(abs(o) - uF.z, 0.0); float c = o/max(d, 0.1)*uF.y; return c < 0.0 ? max(c*uF.w, -1.0) : min(c, 1.0); }`;
    this.mDof = mk(`uniform sampler2D tDepth, tSrc; uniform vec2 uPx; ${COC}
      void main(){ float d0 = lin(vUv), c0 = coc(d0); vec3 acc = texture2D(tSrc, vUv).rgb; float wsum = 1.0, cover = abs(c0); float a0 = h21(gl_FragCoord.xy)*6.283;
        for (int i = 0; i < TAPS; i++) { float f = sqrt((float(i)+0.5)/float(TAPS)), a = a0 + float(i)*2.39996; vec2 uv = vUv + vec2(cos(a), sin(a))*f*uPx;
          float d = lin(uv), c = coc(d); float r = d > d0 ? min(abs(c), abs(c0)*1.5 + 0.05) : abs(c);
          float w = smoothstep(f - 0.15, f + 0.05, r); vec3 s = min(texture2D(tSrc, uv).rgb, vec3(12.0));
          acc += s*w; wsum += w; if (c < 0.0) cover = max(cover, -c*w*0.8); }
        gl_FragColor = vec4(acc/wsum, cover); }`, { tDepth: U(null), tSrc: U(null), uPx: U(new THREE.Vector2()), uF: U(new THREE.Vector4()), uNF: U(new THREE.Vector2()) });
    this.mBlur = mk(`uniform sampler2D tSrc; uniform vec2 uDir; void main(){ vec4 c = texture2D(tSrc, vUv)*0.4; c += (texture2D(tSrc, vUv+uDir)+texture2D(tSrc, vUv-uDir))*0.2; c += (texture2D(tSrc, vUv+uDir*2.2)+texture2D(tSrc, vUv-uDir*2.2))*0.1; gl_FragColor = c; }`, { tSrc: U(null), uDir: U(new THREE.Vector2()) });
    this.mDown = mk(`uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst; void main(){
      vec3 c = texture2D(tSrc, vUv).rgb*0.5 + (texture2D(tSrc, vUv+uPx*vec2(1,1)).rgb + texture2D(tSrc, vUv+uPx*vec2(-1,1)).rgb + texture2D(tSrc, vUv+uPx*vec2(1,-1)).rgb + texture2D(tSrc, vUv+uPx*vec2(-1,-1)).rgb)*0.125;
      if (uFirst > 0.5) { c = min(c, vec3(40.0)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.9, 2.2, l); }
      gl_FragColor = vec4(c, 1.0); }`, { tSrc: U(null), uPx: U(new THREE.Vector2()), uFirst: U(0) });
    this.mUp = mk(`uniform sampler2D tSrc; uniform vec2 uPx; void main(){ vec3 c = vec3(0.0);
      for (int i=-1;i<=1;i++) for (int j=-1;j<=1;j++) c += texture2D(tSrc, vUv+uPx*vec2(i,j)).rgb * (i==0&&j==0?4.0:(i==0||j==0?2.0:1.0));
      gl_FragColor = vec4(c/16.0, 1.0); }`, { tSrc: U(null), uPx: U(new THREE.Vector2()) });
    this.mUp.blending = THREE.AdditiveBlending; this.mUp.transparent = true;
    this.mRays = mk(`uniform sampler2D tDepth; uniform vec2 uSunUv; uniform vec3 uCol; void main(){ vec2 d = (uSunUv - vUv)/24.0; vec2 uv = vUv + d*h21(gl_FragCoord.xy); float acc = 0.0, w = 1.0;
      for (int i=0;i<24;i++){ uv += d; float s = step(0.99999, texture2D(tDepth, uv).x); acc += s*w*smoothstep(0.5, 0.0, length((uv-uSunUv)*vec2(1.6,1.0))); w *= 0.95; }
      gl_FragColor = vec4(uCol*acc/12.0, 1.0); }`, { tDepth: U(null), uSunUv: U(new THREE.Vector2()), uCol: U(new THREE.Color()) });
    this.mRays.blending = THREE.AdditiveBlending; this.mRays.transparent = true;
    this.meter = new Meter(this); this.taa = new Temporal(this);
    this.mFinal = mk(`uniform float uAsp; ${GRADE_PARS} ${SHARPEN} uniform sampler2D tSrc, tBloom, tAO, tGI, tVol, tDof, tDepth; uniform vec4 uPost; ${COC} uniform float uExp, uBloom, uSat, uCon, uVig, uTime, uFade, uHurt, uFlash, uAO, uFxaa, uGlow; uniform vec3 uTint, uLift; uniform vec2 uPx;
      float lum(vec3 c){ return dot(c, vec3(0.299,0.587,0.114)); }
      void main(){
        vec3 c = uSharp.w > 0.5 ? resolved(tSrc, vUv, uPx) : texture2D(tSrc, vUv).rgb;
        if (uFxaa > 0.5) { vec3 a = texture2D(tSrc, vUv+vec2(uPx.x,0)).rgb, b = texture2D(tSrc, vUv-vec2(uPx.x,0)).rgb, d = texture2D(tSrc, vUv+vec2(0,uPx.y)).rgb, e = texture2D(tSrc, vUv-vec2(0,uPx.y)).rgb;
          float l = lum(c), la = lum(a), lb = lum(b), ld = lum(d), le = lum(e); float mx = max(max(la,lb),max(max(ld,le),l)), mn = min(min(la,lb),min(min(ld,le),l));
          if (mx-mn > mx*0.2) c = mix(c, (a+b+d+e)*0.25, 0.55); }
        if (uAO > 0.5) { vec2 ao = texture2D(tAO, vUv).rg; float keep = 1.0-smoothstep(1.5, 4.0, lum(c));
          c *= mix(1.0, ao.r, 0.85*keep)*mix(1.0, ao.g, uPost.x*keep); }
        if (uPost.y > 0.0 && uSharp.w < 0.5) c += texture2D(tGI, vUv).rgb*uPost.y*(0.35 + 0.65*clamp(c/max(lum(c), 0.05)*0.5, 0.0, 1.5))*clamp(0.25 + lum(c)*2.0, 0.0, 1.0);
        if (uPost.w > 0.0) { vec4 b = texture2D(tDof, vUv); float k = max(abs(coc(lin(vUv))), b.a*0.85); c = mix(c, b.rgb, smoothstep(0.05, 0.4, k)); }
        if (uPost.z > 0.0 && uSharp.w < 0.5) c += texture2D(tVol, vUv).rgb*uPost.z;
        c += texture2D(tBloom, vUv).rgb*uBloom;
        c = expose(c, vUv, uExp, uAsp)*uTint;
        c = toDisplay(aces(c));
        c = finish(c, uSat, uCon); float l = lum(c); c += uLift*(1.0-l);
        vec2 q = vUv-0.5; float v = length(q*vec2(1.0,0.85));
        c *= 1.0 - uVig*smoothstep(0.3, 0.85, v);
        c = mix(c, vec3(0.55,0.02,0.02), uHurt*smoothstep(0.25,0.75,v));
        c += vec3(0.5,0.7,1.0)*uGlow*smoothstep(0.35,0.9,v)*0.35;
        c += uFlash; c += (h21(gl_FragCoord.xy+fract(uTime)*100.0)-0.5)/128.0;
        gl_FragColor = vec4(max(c,0.0)*(1.0-uFade), 1.0); }`,
    { ...gradeUniforms(), ...sharpenUniforms(), uAsp: U(1.7), tSrc: U(null), tBloom: U(null), tAO: U(null), tGI: U(null), tVol: U(null), tDof: U(null), tDepth: U(null), uPost: U(new THREE.Vector4()), uF: U(new THREE.Vector4()), uNF: U(new THREE.Vector2()), uExp: U(1), uBloom: U(0.5), uSat: U(1), uCon: U(1), uVig: U(0.3), uTime: U(0), uFade: U(0), uHurt: U(0), uFlash: U(0), uAO: U(0), uFxaa: U(0), uGlow: U(0), uTint: U(new THREE.Color()), uLift: U(new THREE.Color()), uPx: U(new THREE.Vector2()) });
    // a comparison sampler must always be bound to a depth texture that compares
    this.noShadow = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType); this.noShadow.compareFunction = THREE.LessEqualCompare;
  }
  ensurePost() {
    if (this.rt) return; const { W, H, q } = this;
    const hdr = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: q.msaa, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
    this.mips = []; let w = W >> 1, h = H >> 1; for (let i = 0; i < 5; i++) { this.mips.push(new THREE.WebGLRenderTarget(Math.max(w, 1), Math.max(h, 1), hdr)); w >>= 1; h >>= 1; }
    const half = (k, o) => new THREE.WebGLRenderTarget(Math.max(1, W >> k), Math.max(1, H >> k), o), def = (m, d) => { m.defines = d; m.needsUpdate = true; };
    if (q.ao) { this.rtAO = half(1, { depthBuffer: false }); this.rtAO2 = half(1, { depthBuffer: false }); def(this.mAO, { SAMPLES: q.ao, CONTACT: q.contact }); }
    if (q.gi) { this.rtGI = half(2, hdr); this.rtGI2 = half(2, hdr); def(this.mGI, { GI: q.gi }); }
    if (q.vol) { const k = q.vol > 12 ? 1 : 2; this.rtVol = half(k, hdr); this.rtVol2 = half(k, hdr); def(this.mVol, { VOL: q.vol }); }
    if (q.dof) { this.rtDof = half(1, hdr); def(this.mDof, { TAPS: q.dof }); }
  }
  /** What the meter last saw: { avg, gain }. Stalls the GPU; for tools only. */
  metered() { return this.meter.chain ? this.meter.read() : null; }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.qscene, this.qcam); }
  blur(a, b, k = 1) { const u = this.mBlur.uniforms; u.tSrc.value = a.texture; u.uDir.value.set(k / a.width, 0); this.pass(this.mBlur, b); u.tSrc.value = b.texture; u.uDir.value.set(0, k / a.height); this.pass(this.mBlur, a); return a.texture; }
  depthU(m) { const u = m.uniforms; u.uPhase.value = this.q.taa ? this.taa.frame : 0; u.tDepth.value = this.rt.depthTexture; u.uProjInv.value.copy(this.cam.projectionMatrixInverse); u.uProj.value.copy(this.cam.projectionMatrix); return u; }
  followSun(focus) {
    const d = this.skyU.uSun.value, L = this.lightDir || d;
    const f = this.cascades.focus.set(focus.x, focus.y || 0, focus.z); this.cascades.dir.copy(L).normalize();
    this.sun.target.position.copy(f); this.sun.position.copy(f).addScaledVector(L, 60);
  }
  render(dt) {
    this.time += dt; this.skyU.uTime.value = this.time; { const f = this.scene.fog.color; this.skyU.uHaze.value.set(f.r, f.g, f.b, this.skyU.uHaze.value.w); } this.sky.position.copy(this.cam.position);
    const g = this.grade, r = this.r;
    if (!this.q.post) { r.toneMappingExposure = g.exposure * 1.1; r.setRenderTarget(null); r.render(this.scene, this.cam); return; }
    this.ensurePost(); r.toneMappingExposure = 1;
    // a jump of the camera is a cut: whatever carries over between frames starts afresh
    { const p = this.cam.position, d = this.cam.getWorldDirection(tmpD); this.lastP ||= p.clone(); this.lastD ||= d.clone();
      if (p.distanceToSquared(this.lastP) > 9 || d.dot(this.lastD) < 0.8) this.cut = true; this.lastP.copy(p); this.lastD.copy(d); }
    this.cascades.movers = this.hideForCapture; const taa = this.q.taa > 0;
    // captures settle the history at once after a cut
    if (taa && this.cut && this.warm && !this.warming) { this.warming = true; for (let i = 0; i < this.warm; i++) this.render(0); this.warming = false; this.held = true; }
    if (taa) this.taa.begin(this.cut);
    LIGHT.uTaaPhase.value = taa ? this.taa.frame : 0; this.cascades.tick(SURF_STATE.time.value, LIGHT.uTaaPhase.value);
    r.shadowMap.autoUpdate = !(taa && this.taa.n > 0 && (this.warming || this.held)); this.held = false;
    r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.shadowMap.autoUpdate = true;
    const F = this.mFinal.uniforms;
    const q = this.q, L = this.lightDir || this.skyU.uSun.value, post = F.uPost.value.set(0, 0, 0, 0);
    if (q.ao) {
      const u = this.depthU(this.mAO); u.uRes.value.set(this.W, this.H); u.uAspect.value = this.cam.aspect; u.uL.value.copy(L).transformDirection(this.cam.matrixWorldInverse);
      this.pass(this.mAO, this.rtAO); F.tAO.value = this.blur(this.rtAO, this.rtAO2); post.x = q.contact ? Math.min(0.55, this.sun.intensity * 0.22) : 0;
    }
    if (q.gi) {
      const u = this.depthU(this.mGI); u.uRes.value.set(this.W, this.H); u.uAspect.value = this.cam.aspect; u.tSrc.value = this.rt.texture;
      this.pass(this.mGI, this.rtGI); F.tGI.value = this.blur(this.rtGI, this.rtGI2, 1.5); post.y = g.gi;
    }
    if (q.vol && g.vol > 0) {
      const u = this.depthU(this.mVol), sm = this.sun.castShadow && this.sun.shadow.map?.depthTexture;
      u.tShadow.value = sm || this.noShadow; u.uHasShadow.value = sm ? 1 : 0; u.uShadowM.value.copy(this.cascades.matrix); u.uCamW.value.copy(this.cam.matrixWorld);
      u.tNoise.value = this.noise; u.uSunW.value.copy(L); u.uSunC.value.copy(this.sun.color).multiplyScalar((g.volBase || this.sun.intensity) * g.volSun); u.uShade.value = g.volShade; u.uVol.value.set(g.vol, g.volFar, g.volH, g.volLamp); u.uTime.value = this.time; u.uIndoor.value = g.indoor ? 1 : 0;
      for (let i = 0; i < 8; i++) { const l = this.lights[i], on = i < q.lights && l.intensity > 0; u.uLP.value[i].set(l.position.x, l.position.y, l.position.z, on ? l.distance : 0); if (on) u.uLC.value[i].copy(l.color).multiplyScalar(l.intensity); }
      const sh = (this.shafts || []).map(s => [Math.hypot(s.a.x - this.cam.position.x, s.a.z - this.cam.position.z), s]).sort((x, y) => x[0] - y[0]);
      for (let i = 0; i < 6; i++) { const s = sh[i]?.[1]; if (!s) { u.uSA.value[i].w = 0; break; } u.uSA.value[i].set(s.a.x, s.a.y, s.a.z, s.r0); u.uSB.value[i].set(s.b.x, s.b.y, s.b.z, s.r1); u.uSC.value[i].copy(s.color).multiplyScalar(s.k * g.shaft); }
      this.pass(this.mVol, this.rtVol); F.tVol.value = this.blur(this.rtVol, this.rtVol2, 1.2); post.z = 1;
    }
    let img = this.rt; F.uAO.value = q.ao ? 1 : 0; F.uSharp.value.w = 0;
    if (taa) {
      this.taa.end(); img = this.taa.run(F, dt); F.uAO.value = 0;
      if (this.warming) { this.cut = false; this.snapped = true; return; }
    }
    const D = this.dof;
    if (q.dof && D.amount > 0.01 && (!q.dofCine || D.cine)) {
      const u = this.mDof.uniforms, R = (this.H / 720) * 9;
      u.tDepth.value = F.tDepth.value = this.rt.depthTexture; u.tSrc.value = img.texture; u.uPx.value.set(R / this.W, R / this.H);
      u.uF.value.set(D.focus, D.amount, D.range, D.near); u.uNF.value.set(this.cam.near, this.cam.far); F.uF.value.copy(u.uF.value); F.uNF.value.copy(u.uNF.value);
      this.pass(this.mDof, this.rtDof); F.tDof.value = this.rtDof.texture; post.w = 1;
    }
    this.meter.run(this.rt, dt, this.cut || this.snapped, F); this.cut = this.snapped = false; F.uAsp.value = this.W / this.H;
    let src = img;
    this.mips.forEach((m, i) => { const u = this.mDown.uniforms; u.tSrc.value = src.texture; u.uPx.value.set(1 / src.width, 1 / src.height); u.uFirst.value = i ? 0 : 1; this.pass(this.mDown, m); src = m; });
    r.autoClear = false;
    if (g.rays > 0 && this.q.ao) {
      const s = this.skyU.uSun.value.clone().multiplyScalar(1000).add(this.cam.position).project(this.cam);
      const vis = s.z < 1 ? Math.max(0, 1 - Math.max(Math.abs(s.x), Math.abs(s.y)) * 0.7) : 0;
      if (vis > 0) { const u = this.mRays.uniforms; u.tDepth.value = this.rt.depthTexture; u.uSunUv.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5); u.uCol.value.copy(this.skyU.uSunCol.value).multiplyScalar(g.rays * vis); this.pass(this.mRays, this.mips[1]); }
    }
    for (let i = this.mips.length - 1; i > 0; i--) { const u = this.mUp.uniforms; u.tSrc.value = this.mips[i].texture; u.uPx.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.pass(this.mUp, this.mips[i - 1]); }
    r.autoClear = true;
    F.tSrc.value = img.texture; F.tBloom.value = this.mips[0].texture; F.uExp.value = g.exposure; F.uBloom.value = g.bloom * 0.3; F.uSat.value = g.sat * (1 - g.desat); F.uCon.value = g.contrast;
    F.uVig.value = g.vignette; F.uTime.value = this.time; F.uFade.value = g.fade; F.uHurt.value = g.hurt; F.uFlash.value = g.flash; F.uGlow.value = g.glow; F.uTint.value.copy(g.tint); F.uLift.value.copy(g.lift);
    F.uPx.value.set(1 / this.W, 1 / this.H); F.uFxaa.value = this.q.msaa || taa ? 0 : 1;
    this.pass(this.mFinal, null);
  }
}
