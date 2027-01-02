// HDR chain: ambient occlusion, contact shadows, bounced light, bloom, volumetric
// light marched through the sun's shadow map, sun shafts, depth of field, ACES grade.
import * as THREE from './three.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const HEAD = `precision highp float; varying vec2 vUv;
vec3 safe(vec3 c){ return (c.r + c.g + c.b > -1e9 && c.r + c.g + c.b < 1e9) ? c : vec3(0.); } // one bad pixel must not spread through bloom
float luma(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }\n`;
const DEPTH = `uniform sampler2D tDepth; uniform vec2 uNF; uniform vec2 uTan; uniform vec2 uOff;
float linZ(float d){ float z = d * 2. - 1.; return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
vec3 vpos(vec2 uv){ float z = linZ(texture2D(tDepth, uv).x); return vec3((uv * 2. - 1. + uOff) * uTan * z, -z); }\n`;
const U = v => ({ value: v });
const pass = (frag, uniforms, extra) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: HEAD + frag, uniforms, depthTest: false, depthWrite: false, ...extra });

export class Post {
  constructor(r, q) {
    this.r = r; this.q = q;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.cam = new THREE.Camera();
    const hdr = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { ...hdr, depthBuffer: true, samples: q.msaa });
    this.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.mips = Array.from({ length: q.bloom }, () => new THREE.WebGLRenderTarget(4, 4, hdr));
    const ldr = { depthBuffer: false };
    this.ao = q.ao ? [new THREE.WebGLRenderTarget(4, 4, ldr), new THREE.WebGLRenderTarget(4, 4, ldr)] : null;
    this.rays = q.rays ? new THREE.WebGLRenderTarget(4, 4, hdr) : null;
    this.gi = q.gi ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
    this.vol = q.vol ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
    this.out = new THREE.WebGLRenderTarget(4, 4, ldr);
    const D = { tDepth: U(this.scene.depthTexture), uNF: U(new THREE.Vector2()), uTan: U(new THREE.Vector2()), uOff: U(new THREE.Vector2()) };
    this.D = D;
    this.down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first;
      vec3 S(vec2 o){ vec3 c = texture2D(t, vUv + o * px).rgb; return first > .5 ? clamp(safe(c), 0., 60.) : c; }
      void main(){ vec3 c = S(vec2(0)) * 4. + S(vec2(-1,-1)) + S(vec2(1,-1)) + S(vec2(-1,1)) + S(vec2(1,1)); c /= 8.;
        if (first > .5) { float b = max(c.r, max(c.g, c.b)); float k = clamp(b - .8, 0., 1.); k = k * k * .5; c *= max(k, b - 1.3) / max(b, 1e-4); }
        gl_FragColor = vec4(c, 1.); }`, { t: U(null), px: U(new THREE.Vector2()), first: U(0) });
    this.up = pass(`uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 c = vec3(0.); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture2D(t, vUv + vec2(i, j) * px).rgb * float((2 - abs(i)) * (2 - abs(j)));
        gl_FragColor = vec4(c / 16., 1.); }`, { t: U(null), px: U(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true });
    const NRM = `vec3 nrmAt(vec2 uv, vec3 p, vec2 px){ vec3 r = vpos(uv + vec2(px.x, 0)) - p, l = p - vpos(uv - vec2(px.x, 0)), u = vpos(uv + vec2(0, px.y)) - p, b = p - vpos(uv - vec2(0, px.y));
      return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b)); }
      vec2 toUv(vec3 p){ return (p.xy / (-p.z * uTan) - uOff) * .5 + .5; }\n`;
    const SHADOW = `uniform sampler2D tShadow; uniform mat4 uCamW, uShadowM;
      float sunAt(vec3 x, float outside){ vec4 sc = uShadowM * vec4(x, 1.); vec3 c = sc.xyz / sc.w; vec2 e = abs(c.xy - .5) * 2.; float edge = max(e.x, e.y);
        if (edge >= 1.) return outside;
        float lit = step(c.z, dot(texture2D(tShadow, c.xy), vec4(1., 1. / 256., 1. / 65536., 1. / 16777216.) * (255. / 256.)));
        return mix(lit, outside, smoothstep(.8, 1., edge)); }\n`;
    const SH = { tShadow: U(null), uCamW: U(new THREE.Matrix4()), uShadowM: U(new THREE.Matrix4()) }; this.SH = SH;
    const AO_N = q.ao > 1 ? 12 : 6, CS_N = q.ao > 1 ? 10 : 6;
    this.ssao = pass(DEPTH + NRM + SHADOW + `uniform vec2 px; uniform vec4 uSunV;
      void main(){ float d = texture2D(tDepth, vUv).x; if (d > .9999) { gl_FragColor = vec4(1.); return; }
        vec3 p = vpos(vUv), n = nrmAt(vUv, p, px);
        float z = -p.z, rad = clamp(.5 + z * .03, .5, 3.), o = 0., j = ign(gl_FragCoord.xy), a0 = j * 6.283;
        vec2 sr = rad / (z * uTan) * .5;
        for (int i = 0; i < ${AO_N}; i++) { float f = (float(i) + .5) / ${AO_N}., a = a0 + float(i) * 2.4;
          vec3 v = vpos(vUv + vec2(cos(a), sin(a)) * sr * f) - p; float vv = dot(v, v);
          o += max(0., dot(v, n) - .02 * z * .1 - .01) / (vv + .02) * (1. - smoothstep(rad, rad * 2.5, sqrt(vv))); }
        // contact shadow: a short march toward the sun through the depth buffer
        float cs = 1.;
        if (uSunV.w > 0. && z < 40. && dot(n, uSunV.xyz) > .05) {
          float len = .4 + z * .012; vec3 s = p + n * (.02 + z * .002);
          float open = sunAt((uCamW * vec4(p + n * .08, 1.)).xyz, 1.);
          if (open > .01)
          for (int i = 0; i < ${CS_N}; i++) { float t = (float(i) + j) / ${CS_N}.; vec3 q = s + uSunV.xyz * len * t * (t * .5 + .5);
            vec2 uv = toUv(q); if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) break;
            float dz = -q.z - linZ(texture2D(tDepth, uv).x);
            if (dz > .01 + z * .002 && dz < .25 + z * .01) { cs = mix(.0, 1., t * t * .7); break; } }
          cs = mix(1., cs, uSunV.w * open * (1. - smoothstep(25., 40., z)));
        }
        gl_FragColor = vec4(clamp(1. - o * rad * ${(0.22 * 12 / AO_N).toFixed(3)}, 0., 1.), cs, 1., 1.); }`, { ...D, ...SH, px: U(new THREE.Vector2()), uSunV: U(new THREE.Vector4()) });
    this.blur = pass(DEPTH + `uniform sampler2D t; uniform vec2 px; uniform float tol;
      void main(){ float z = linZ(texture2D(tDepth, vUv).x), w = 0.; vec4 s = vec4(0.);
        for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) { vec2 uv = vUv + vec2(i, j) * px; float k = max(0., 1. - abs(linZ(texture2D(tDepth, uv).x) - z) / (z * tol + .05)); s += texture2D(t, uv) * k; w += k; }
        gl_FragColor = s / max(w, 1e-3); }`, { ...D, t: U(null), px: U(new THREE.Vector2()), tol: U(0.05) });
    // one bounce of light gathered from nearby lit surfaces
    this.gather = pass(DEPTH + NRM + `uniform sampler2D t; uniform vec2 px;
      void main(){ float d = texture2D(tDepth, vUv).x; if (d > .9999) { gl_FragColor = vec4(0.); return; }
        vec3 p = vpos(vUv), n = nrmAt(vUv, p, px); float z = -p.z, rad = 3.5, a0 = ign(gl_FragCoord.xy) * 6.283; vec2 sr = min(rad / (z * uTan) * .5, vec2(.3));
        vec3 acc = vec3(0.);
        for (int i = 0; i < 10; i++) { float f = (float(i) + .5) / 10., a = a0 + float(i) * 2.4; vec2 uv = vUv + vec2(cos(a), sin(a)) * sr * f;
          if (texture2D(tDepth, uv).x > .9999) continue;
          vec3 v = vpos(uv) - p; float l = length(v) + 1e-3; float k = max(dot(n, v / l), 0.) * (1. - smoothstep(rad * .5, rad * 1.5, l));
          acc += min(safe(texture2D(t, uv).rgb), vec3(4.)) * k; }
        gl_FragColor = vec4(acc / 10. * (1. - smoothstep(40., 80., z)), 1.); }`, { ...D, t: U(this.scene.texture), px: U(new THREE.Vector2()) });
    // volumetric light: march each view ray and gather sunlight wherever the shadow map says it reaches,
    // then add the glow of the nearest lamps, integrated along the ray
    const VN = q.vol || 1, LN = Math.min(6, q.lights || 1);
    this.volume = pass(DEPTH + SHADOW + `uniform sampler2D tNoise; uniform vec3 uSunD, uVolCol; uniform vec4 uVol; uniform vec2 uBase; uniform float uTime;
      uniform vec4 uLamp[${LN}]; uniform vec3 uLampC[${LN}];
      void main(){ vec3 vp = vpos(vUv); vec3 wp = (uCamW * vec4(vp, 1.)).xyz, ro = uCamW[3].xyz, rd = wp - ro; float L = length(rd); rd /= L;
        vec3 c = vec3(0.);
        if (uVol.x > 0.) {
          float M = min(L, uVol.y), j = ign(gl_FragCoord.xy), acc = 0., st = M / ${VN}.;
          for (int i = 0; i < ${VN}; i++) { vec3 x = ro + rd * (float(i) + j) * st;
            float h = exp(-max(x.y - uBase.x, 0.) * uVol.z);
            float dust = .6 + .8 * texture2D(tNoise, x.xz * .04 + x.y * .03 + uTime * .008).r;
            acc += sunAt(x, uVol.w) * h * dust; }
          float mu = dot(rd, uSunD), g = .55, ph = (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5);
          c = uVolCol * acc * st * uVol.x * (.35 + .08 * ph);
        }
        if (uBase.y > 0.) for (int i = 0; i < ${LN}; i++) { vec4 l = uLamp[i]; if (l.w <= 0.) continue;
          vec3 o = l.xyz - ro; float t0 = dot(o, rd), h = sqrt(max(dot(o, o) - t0 * t0, 0.) + .15);
          float I = (atan((L - t0) / h) - atan(-t0 / h)) / h, fall = 1. - smoothstep(0., min(l.w * .35, 4.), h);
          c += uLampC[i] * I * fall * fall * uBase.y * smoothstep(.5, 3., length(o)); }
        gl_FragColor = vec4(c, 1.); }`,
      { ...D, ...SH, tNoise: U(null), uSunD: U(new THREE.Vector3()), uVolCol: U(new THREE.Color()), uVol: U(new THREE.Vector4()), uBase: U(new THREE.Vector2()), uTime: U(0),
        uLamp: U(Array.from({ length: LN }, () => new THREE.Vector4())), uLampC: U(Array.from({ length: LN }, () => new THREE.Color())) });
    this.shaft = pass(DEPTH + `uniform sampler2D t; uniform vec3 sun;
      void main(){ vec2 d = (sun.xy - vUv) / 28.; vec2 uv = vUv + d * ign(gl_FragCoord.xy); vec3 c = vec3(0.); float w = 1.;
        for (int i = 0; i < 28; i++) { uv += d; float sky = step(.99999, texture2D(tDepth, uv).x); c += min(safe(texture2D(t, uv).rgb), vec3(6.)) * sky * w; w *= .95; }
        gl_FragColor = vec4(c / 14. * sun.z, 1.); }`, { ...D, t: U(this.scene.texture), sun: U(new THREE.Vector3()) });
    this.grade = {
      ...D, t: U(this.scene.texture), tBloom: U(this.mips[0]?.texture ?? null), tAO: U(this.ao?.[1].texture ?? null), tRays: U(this.rays?.texture ?? null), tGI: U(this.gi?.[1].texture ?? null), tVol: U(this.vol?.[1].texture ?? null), uGI: U(0.5), uFar: U(0),
      uExp: U(1), uBloom: U(0.06), uSat: U(1), uCon: U(1), uLift: U(new THREE.Color(0, 0, 0)), uGain: U(new THREE.Color(1, 1, 1)), uVig: U(0.35),
      uTime: U(0), uFade: U(0), uFlash: U(new THREE.Vector4()), uWarp: U(0), uFocus: U(new THREE.Vector2(10, 0)), px: U(new THREE.Vector2()), uRayCol: U(new THREE.Color(1, 1, 1)), uGrain: U(0.025),
    };
    const defs = (this.mips.length ? '#define BLOOM\n' : '') + (this.ao ? '#define AO\n' : '') + (this.rays ? '#define RAYS\n' : '') + (q.dof ? `#define DOF\n#define DOFN ${q.dof > 1 ? 14 : 8}\n` : '') + (this.gi ? '#define GI\n' : '') + (this.vol ? '#define VOL\n' : '');
    this.comp = pass(defs + DEPTH + `uniform sampler2D t, tBloom, tAO, tRays, tGI, tVol; uniform float uGI, uFar, uExp, uBloom, uSat, uCon, uVig, uTime, uFade, uWarp, uGrain;
      uniform vec3 uLift, uGain, uRayCol; uniform vec4 uFlash; uniform vec2 uFocus, px;
      vec3 aces(vec3 x){ x = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777) * x;
        x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081);
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * x, 0., 1.); }
      void main(){ vec2 uv = vUv; vec2 cc = uv - .5;
        if (uWarp > 0.) uv += cc * sin(length(cc) * 30. - uTime * 12.) * .012 * uWarp;
        vec3 c = safe(texture2D(t, uv).rgb);
        if (uWarp > 0.) { c.r = texture2D(t, uv + cc * .02 * uWarp).r; c.b = texture2D(t, uv - cc * .02 * uWarp).b; }
        #ifdef DOF
        if (uFocus.y > .01 || uFar > .01) { float z = linZ(texture2D(tDepth, uv).x), f0 = max(uFocus.x * 2.5, 14.);
          float coc = max(clamp(abs(z - uFocus.x) / uFocus.x - .25, 0., 1.5) * uFocus.y, uFar * smoothstep(f0, f0 + 70., z));
          if (coc > .05) { vec3 s = c; float w = 1.; float a0 = ign(gl_FragCoord.xy) * 6.283; float sc = clamp(1. / (px.y * 1080.), .6, 2.);
            for (int i = 0; i < DOFN; i++) { float f = sqrt((float(i) + .5) / float(DOFN)), a = a0 + float(i) * 2.4; vec2 o = uv + vec2(cos(a), sin(a)) * f * coc * px * 7. * sc;
              float zz = linZ(texture2D(tDepth, o).x); float k = zz < z ? max(clamp(abs(zz - uFocus.x) / uFocus.x - .25, 0., 1.) * step(.01, uFocus.y), smoothstep(f0, f0 + 30., zz)) : 1.; s += min(texture2D(t, o).rgb, vec3(20.)) * k; w += k; }
            c = s / w; } }
        #endif
        #ifdef GI
        { vec3 gi = texture2D(tGI, uv).rgb; float l0 = luma(c); vec3 alb = mix(vec3(1.), c / max(max(c.r, max(c.g, c.b)), 1e-3), .6);
          c += gi * alb * uGI * (.35 + .65 * (1. - smoothstep(.2, 1.5, l0))) * smoothstep(0., .03, l0); }
        #endif
        #ifdef AO
        { vec2 ao = texture2D(tAO, uv).rg; float keep = 1. - smoothstep(1.5, 4., luma(c));
          c *= mix(1., ao.r, .85 * keep) * mix(1., ao.g, .5 * keep); }
        #endif
        #ifdef VOL
        c += texture2D(tVol, uv).rgb;
        #endif
        #ifdef BLOOM
        c += texture2D(tBloom, uv).rgb * uBloom;
        #endif
        #ifdef RAYS
        c += texture2D(tRays, uv).rgb * uRayCol;
        #endif
        c = c * uExp * uGain + uLift;
        c = aces(c * 1.25);
        c = pow(c, vec3(1. / 2.2));
        float l = luma(c); c = mix(vec3(l), c, uSat); c = clamp((c - .5) * uCon + .5, 0., 1.);
        c *= 1. - uVig * smoothstep(.3, .95, length(cc * vec2(1., .85)) * 1.25);
        c = mix(c, uFlash.rgb, uFlash.a);
        c += (ign(gl_FragCoord.xy + fract(uTime) * 100.) - .5) * uGrain;
        gl_FragColor = vec4(c * (1. - uFade), 1.); }`, this.grade);
    this.fxaa = pass(`uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 m = texture2D(t, vUv).rgb; float a = luma(texture2D(t, vUv + vec2(-1,-1)*px).rgb), b = luma(texture2D(t, vUv + vec2(1,-1)*px).rgb),
        c = luma(texture2D(t, vUv + vec2(-1,1)*px).rgb), d = luma(texture2D(t, vUv + vec2(1,1)*px).rgb), l = luma(m);
        float lo = min(l, min(min(a,b),min(c,d))), hi = max(l, max(max(a,b),max(c,d)));
        if (hi - lo < max(.04, hi * .12)) { gl_FragColor = vec4(m, 1.); return; }
        vec2 dir = vec2(-((a+b)-(c+d)), (a+c)-(b+d)); float red = max((a+b+c+d) * .03125, 1./128.);
        dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -8., 8.) * px;
        vec3 A = .5 * (texture2D(t, vUv + dir * (-1./6.)).rgb + texture2D(t, vUv + dir * (1./6.)).rgb);
        vec3 B = A * .5 + .25 * (texture2D(t, vUv - dir * .5).rgb + texture2D(t, vUv + dir * .5).rgb); float lb = luma(B);
        gl_FragColor = vec4(lb < lo || lb > hi ? A : B, 1.); }`, { t: U(this.out.texture), px: U(new THREE.Vector2()) });
  }
  // Some drivers claim half-float targets and then refuse them.
  works() { const gl = this.r.getContext(); this.r.setRenderTarget(this.scene); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; this.r.setRenderTarget(null); return ok; }
  draw(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.quad, this.cam); }
  setSize(w, h) {
    this.w = w; this.h = h; this.scene.setSize(w, h); this.out.setSize(w, h);
    this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    this.ao?.forEach(m => m.setSize(w >> 1, h >> 1)); this.rays?.setSize(w >> 2, h >> 2);
    this.gi?.forEach(m => m.setSize(w >> 2, h >> 2)); const vd = this.q.vol > 20 ? 3 : 4; this.vol?.forEach(m => m.setSize(Math.ceil(w / vd), Math.ceil(h / vd))); this.vd = vd;
    this.grade.px.value.set(1 / w, 1 / h); this.fxaa.uniforms.px.value.set(1 / w, 1 / h);
  }
  soften(pair, k, tol = 0.05) { const u = this.blur.uniforms; u.t.value = pair[0].texture; u.px.value.set(k / this.w, k / this.h); u.tol.value = tol; this.draw(this.blur, pair[1]); }
  // light: { sunV, shadow, matrix, dir, col, vol, base, glow, lamps, noise, time }
  render(cam, sun, light) {
    this.D.uNF.value.set(cam.near, cam.far);
    const ty = Math.tan(cam.fov * Math.PI / 360), e = cam.projectionMatrix.elements; this.D.uTan.value.set(ty * cam.aspect, ty); this.D.uOff.value.set(e[8], e[9]);
    this.SH.tShadow.value = light.shadow || null; this.SH.uCamW.value.copy(cam.matrixWorld); this.SH.uShadowM.value.copy(light.matrix);
    if (this.ao) {
      this.ssao.uniforms.px.value.set(2 / this.w, 2 / this.h); this.ssao.uniforms.uSunV.value.copy(light.sunV);
      if (!light.shadow) this.ssao.uniforms.uSunV.value.w = 0;
      this.draw(this.ssao, this.ao[0]); this.soften(this.ao, 2);
    }
    if (this.gi) { this.gather.uniforms.px.value.set(4 / this.w, 4 / this.h); this.draw(this.gather, this.gi[0]); this.soften(this.gi, 5, 0.15); }
    if (this.vol) {
      const u = this.volume.uniforms;
      u.tNoise.value = light.noise; u.uTime.value = light.time; u.uSunD.value.copy(light.dir); u.uVolCol.value.copy(light.col);
      u.uVol.value.fromArray(light.vol); if (!light.shadow) u.uVol.value.x = 0;
      u.uBase.value.set(light.base, light.glow);
      u.uLamp.value.forEach((v, i) => { const l = light.lamps[i]; if (!l || !l.intensity) { v.w = 0; return; } v.set(l.position.x, l.position.y, l.position.z, l.distance); u.uLampC.value[i].copy(l.color).multiplyScalar(l.intensity); });
      this.draw(this.volume, this.vol[0]); this.soften(this.vol, this.vd, 0.3);
    }
    let src = this.scene;
    this.mips.forEach((m, i) => { const u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i ? 0 : 1; this.draw(this.down, m); src = m; });
    const ac = this.r.autoClear; this.r.autoClear = false;
    for (let i = this.mips.length - 1; i > 0; i--) { const u = this.up.uniforms; u.t.value = this.mips[i].texture; u.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.draw(this.up, this.mips[i - 1]); }
    this.r.autoClear = ac;
    if (this.rays) { this.shaft.uniforms.sun.value.copy(sun); this.draw(this.shaft, this.rays); }
    if (this.q.msaa) this.draw(this.comp, null);
    else { this.draw(this.comp, this.out); this.draw(this.fxaa, null); }
  }
  dispose() { for (const t of [this.scene, this.out, this.rays, ...this.mips, ...(this.ao || []), ...(this.gi || []), ...(this.vol || [])]) t?.dispose(); for (const m of [this.gather, this.volume, this.down, this.up, this.ssao, this.blur, this.shaft, this.comp, this.fxaa]) m.dispose(); }
}
