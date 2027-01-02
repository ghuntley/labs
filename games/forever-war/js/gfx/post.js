// HDR chain: ambient occlusion with contact shadows and bounced light,
// volumetric light, bloom, light shafts, depth of field, ACES and grade.
import * as THREE from './three.js';
import { noiseTexture } from './materials.js';

export const LAMPS = 6;

const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = `precision highp float; varying vec2 vUv;
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
const DEPTH = `uniform sampler2D tDepth; uniform vec2 uNF; uniform vec2 uTan;
float linZ(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
vec3 vpos(vec2 uv){ float z = linZ(texture2D(tDepth, uv).x); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
`;
const U = v => ({ value: v });
const pass = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: HEAD + frag, uniforms, depthTest: false, depthWrite: false, ...extra });

export const LOOK = { exp: 1, bloom: 0.05, sat: 1, con: 1.05, tint: [1, 1, 1], lift: [0, 0, 0], gain: [1, 1, 1], vig: 0.35, grain: 0.025, rays: 0.5, ao: 1, thr: 1.2, gi: 1, vol: 1 };

export class Post {
  constructor(r, q) {
    this.r = r; this.q = q;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.cam = new THREE.Camera();
    const hdr = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { ...hdr, depthBuffer: true, samples: q.msaa });
    this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.mips = Array.from({ length: q.bloom }, () => new THREE.WebGLRenderTarget(4, 4, hdr));
    this.aoRT = q.ao ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
    this.volRT = q.vol ? [new THREE.WebGLRenderTarget(4, 4, hdr), new THREE.WebGLRenderTarget(4, 4, hdr)] : null;
    this.rayRT = q.rays ? new THREE.WebGLRenderTarget(4, 4, hdr) : null;
    const C = this.C = { tDepth: U(this.rt.depthTexture), uNF: U(new THREE.Vector2(0.1, 1000)), uTan: U(new THREE.Vector2(1, 1)) };

    this.down = pass(`uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst, uThr;
      vec3 S(float x, float y){ vec3 c = texture2D(tSrc, vUv + vec2(x, y) * uPx).rgb; if (uFirst > 0.5) { c = (c.r == c.r && c.g == c.g && c.b == c.b) ? clamp(c, 0.0, 60.0) : vec3(0.0); } return c; }
      void main(){
        vec3 c = S(0.,0.) * 0.25 + (S(-1.,-1.) + S(1.,-1.) + S(-1.,1.) + S(1.,1.)) * 0.125 + (S(-2.,0.) + S(2.,0.) + S(0.,-2.) + S(0.,2.)) * 0.0625;
        if (uFirst > 0.5) { float b = max(c.r, max(c.g, c.b)); float k = clamp(b - uThr + 0.5, 0.0, 1.0); k = k * k * 0.5; c *= max(k, b - uThr) / max(b, 1e-4) + 0.04; }
        gl_FragColor = vec4(c, 1.0);
      }`, { tSrc: U(null), uPx: U(new THREE.Vector2()), uFirst: U(0), uThr: U(1) });
    this.up = pass(`uniform sampler2D tSrc; uniform vec2 uPx;
      void main(){ vec2 p = uPx; vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
        c += (texture2D(tSrc, vUv + vec2(p.x, 0)).rgb + texture2D(tSrc, vUv - vec2(p.x, 0)).rgb + texture2D(tSrc, vUv + vec2(0, p.y)).rgb + texture2D(tSrc, vUv - vec2(0, p.y)).rgb) * 2.0;
        c += texture2D(tSrc, vUv + p).rgb + texture2D(tSrc, vUv - p).rgb + texture2D(tSrc, vUv + vec2(p.x, -p.y)).rgb + texture2D(tSrc, vUv + vec2(-p.x, p.y)).rgb;
        gl_FragColor = vec4(c / 16.0, 1.0); }`, { tSrc: U(null), uPx: U(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true });

    if (q.ao) {
      // One gather serves three ends: occlusion, light bounced off nearby surfaces, and short contact shadows.
      const cs = q.contact || 0;
      this.ao = pass(DEPTH + `uniform vec2 uPx; uniform sampler2D tSrc; uniform vec3 uL; uniform float uCs;
        void main(){
          float d = texture2D(tDepth, vUv).x; if (d > 0.99999) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
          vec3 p = vpos(vUv); float z = -p.z; if (z > 120.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
          vec3 r = vpos(vUv + vec2(uPx.x, 0)) - p, l = p - vpos(vUv - vec2(uPx.x, 0)), u = vpos(vUv + vec2(0, uPx.y)) - p, b = p - vpos(vUv - vec2(0, uPx.y));
          vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
          float rad = clamp(z * 0.07, 0.06, 3.0); vec2 sr = rad / (z * uTan) * 0.5; sr = min(sr, vec2(0.12));
          float j = ign(gl_FragCoord.xy), a0 = j * 6.283, occ = 0.0; vec3 gi = vec3(0.0);
          for (int i = 0; i < ${q.ao}; i++) { float t = (float(i) + 0.5) / ${q.ao}.0; float a = a0 + float(i) * 2.4; vec2 dir = vec2(cos(a), sin(a));
            vec3 s = vpos(vUv + dir * sr * t) - p; float L = length(s);
            occ += max(dot(n, s) / max(L, 1e-4) - 0.12, 0.0) * (1.0 - smoothstep(rad * 0.6, rad * 1.6, L));
            ${q.gi ? `if (i % 2 == 0) { vec2 o = vUv + dir.yx * vec2(1.0, -1.0) * min(sr * 3.0, vec2(0.2)) * (0.3 + t); vec3 g = vpos(o) - p; float G = length(g), R2 = rad * 4.0;
              float w = max(dot(n, g) / max(G, 1e-4), 0.0) * (1.0 - smoothstep(R2 * 0.5, R2 * 1.5, G));
              vec3 gc = texture2D(tSrc, o).rgb; gi += (gc.r == gc.r ? clamp(gc, 0.0, 4.0) : vec3(0.0)) * w; }` : ''} }
          float ao = mix(clamp(1.0 - occ / ${q.ao}.0 * 2.4, 0.0, 1.0), 1.0, smoothstep(60.0, 120.0, z));
          ${cs ? `if (uCs > 0.0 && z < 40.0 && dot(n, uL) > 0.05) {
            float len = clamp(z * 0.035, 0.12, 0.6), hit = 0.0; vec3 o = p + n * (0.01 + z * 0.002);
            for (int i = 0; i < ${cs}; i++) { float t = (float(i) + j) / ${cs}.0; vec3 s = o + uL * len * (t * t * 0.6 + t * 0.4);
              vec2 suv = s.xy / (-s.z * uTan) * 0.5 + 0.5; float dz = -s.z - linZ(texture2D(tDepth, suv).x);
              if (dz > 0.004 + z * 0.0015 && dz < 0.08 + len * 0.5) { hit = 1.0 - t * 0.6; break; } }
            ao *= 1.0 - hit * uCs * (1.0 - smoothstep(25.0, 40.0, z));
          }` : ''}
          gl_FragColor = vec4(gi / ${(Math.ceil(q.ao / 2)).toFixed(1)} * (1.0 - smoothstep(50.0, 100.0, z)), ao);
        }`, { ...C, uPx: U(new THREE.Vector2()), tSrc: U(this.rt.texture), uL: U(new THREE.Vector3(0, 1, 0)), uCs: U(0) });
      this.aoBlur = pass(DEPTH + `uniform sampler2D tSrc; uniform vec2 uPx;
        void main(){ float z = linZ(texture2D(tDepth, vUv).x), w = 0.0; vec4 s = vec4(0.0);
          for (int i = -${q.ao > 4 ? 2 : 1}; i <= ${q.ao > 4 ? 2 : 1}; i++) for (int j = -${q.ao > 4 ? 2 : 1}; j <= ${q.ao > 4 ? 2 : 1}; j++) { vec2 uv = vUv + vec2(i, j) * uPx; float k = exp(-abs(linZ(texture2D(tDepth, uv).x) - z) / (z * 0.03 + 1e-3)); s += texture2D(tSrc, uv) * k; w += k; }
          gl_FragColor = s / max(w, 1e-4); }`, { ...C, tSrc: U(null), uPx: U(new THREE.Vector2()) });
    }
    if (q.vol) {
      // Volumetric light: march each view ray through the air, asking the shadow
      // map whether the key light reaches each step, then gather the glow of
      // lamps and the shafts that fall from ceiling fittings.
      const steps = q.vol, march = steps > 4;
      this.vol = pass(DEPTH + `uniform sampler2D tShadow, tNoise; uniform mat4 uShadowM, uCamW; uniform vec3 uL, uLCol; uniform vec4 uAir; // density, reach, base height, falloff
        uniform vec4 uLamp[${LAMPS}]; uniform vec3 uLampC[${LAMPS}]; uniform vec4 uLampS[${LAMPS}]; // x, y half extents, z kind (0 glow, 1 shaft), w reach
        uniform float uHasShadow, uTime;
        float lit(vec3 w){ if (uHasShadow < 0.5) return 1.0; vec4 c = uShadowM * vec4(w, 1.0); c.xyz /= c.w;
          vec2 e = min(c.xy, 1.0 - c.xy); float inside = smoothstep(0.0, 0.08, min(e.x, e.y));
          if (inside <= 0.0 || c.z > 1.0) return 1.0;
          return mix(1.0, step(c.z - 0.002, dot(texture2D(tShadow, c.xy), vec4(0.99609375, 0.99609375 / 256.0, 0.99609375 / 65536.0, 1.0 / 16777216.0))), inside); }
        void main(){
          vec3 v = vpos(vUv); float dist = length(v); vec3 ro = uCamW[3].xyz, rd = normalize(mat3(uCamW) * v);
          float j = ign(gl_FragCoord.xy); vec3 c = vec3(0.0);
          ${march ? `if (uAir.x > 0.0) {
            float len = min(dist, uAir.y), ds = len / ${steps}.0;
            float mu = dot(rd, uL), g = 0.55, ph = min((1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5), 6.0) * 0.3 + 0.12;
            float acc = 0.0, T = 1.0;
            for (int i = 0; i < ${steps}; i++) {
              vec3 w = ro + rd * (float(i) + j) * ds; float den = uAir.x * exp(-max(w.y - uAir.z, 0.0) * uAir.w);
              acc += lit(w) * den * ds * T; T *= exp(-den * ds);
            }
            c = uLCol * acc * ph;
          }` : ''}
          for (int i = 0; i < ${LAMPS}; i++) {
            if (uLamp[i].w <= 0.0) continue;
            vec3 L = uLamp[i].xyz; vec4 S = uLampS[i];
            if (S.z < 0.5) { // closed-form in-scattering around a point light, 1 at its heart
              vec3 q = ro - L; float b = dot(rd, q), h2 = max(dot(q, q) - b * b, 0.0), core = S.w * 0.1, h = sqrt(h2 + core * core);
              float s = (atan((min(dist, 300.0) + b) / h) - atan(b / h)) * core / (3.14159 * h);
              float win = clamp(1.0 - h2 / (S.w * S.w), 0.0, 1.0);
              c += uLampC[i] * s * s * 1.6 * win * win * uLamp[i].w;
            } else { // a shaft spreading downward from a fitting
              float drop = S.w, spread = drop * 0.45; vec2 ext = S.xy + spread;
              vec3 lo = vec3(L.x - ext.x, L.y - drop, L.z - ext.y), hi = vec3(L.x + ext.x, L.y, L.z + ext.y);
              vec3 inv = 1.0 / (rd + (1.0 - step(1e-5, abs(rd))) * 1e-5);
              vec3 t0 = (lo - ro) * inv, t1 = (hi - ro) * inv, tn = min(t0, t1), tf = max(t0, t1);
              float a = max(max(tn.x, tn.y), max(tn.z, 0.0)), z = min(min(tf.x, tf.y), min(tf.z, dist));
              if (z <= a) continue;
              const int N = ${march ? 6 : 4};
              float ds = (z - a) / float(N), acc = 0.0;
              for (int k = 0; k < N; k++) {
                vec3 p = ro + rd * (a + (float(k) + j) * ds) - L; float down = -p.y, f = down / drop;
                vec2 o = max(abs(p.xz) - S.xy * 0.8, 0.0) / (0.12 + down * 0.45);
                float m = clamp(1.0 - dot(o, o), 0.0, 1.0);
                float dust = 0.6 + 0.8 * texture2D(tNoise, (p.xz + L.xz) * 0.35 + vec2(uTime * 0.01, down * 0.05)).g;
                acc += m * m * (1.0 - f) * (1.0 - f * 0.5) * dust / (1.0 + down * 0.6);
              }
              c += uLampC[i] * acc * ds * uLamp[i].w;
            }
          }
          gl_FragColor = vec4(min(c, vec3(4.0)), 1.0);
        }`, { ...C, tShadow: U(null), tNoise: U(noiseTexture()), uTime: U(0), uShadowM: U(new THREE.Matrix4()), uCamW: U(new THREE.Matrix4()), uL: U(new THREE.Vector3()), uLCol: U(new THREE.Color()), uAir: U(new THREE.Vector4()), uHasShadow: U(0),
        uLamp: U(Array.from({ length: LAMPS }, () => new THREE.Vector4())), uLampC: U(Array.from({ length: LAMPS }, () => new THREE.Color())), uLampS: U(Array.from({ length: LAMPS }, () => new THREE.Vector4())) });
      this.volBlur = pass(`uniform sampler2D tSrc; uniform vec2 uPx;
        void main(){ vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, i == 0 || i == 2 ? -1.0 : 1.0); c += texture2D(tSrc, vUv + o * uPx).rgb; } gl_FragColor = vec4(c * 0.25, 1.0); }`,
        { tSrc: U(null), uPx: U(new THREE.Vector2()) });
    }
    if (q.rays) this.rays = pass(DEPTH + `uniform sampler2D tSrc; uniform vec3 uSun; uniform float uAsp;
      void main(){ vec2 dl = (uSun.xy - vUv) / ${q.rays}.0 * 0.85; vec2 uv = vUv + dl * ign(gl_FragCoord.xy); vec3 acc = vec3(0); float w = 1.0;
        for (int i = 0; i < ${q.rays}; i++) { float sky = step(0.99999, texture2D(tDepth, uv).x); vec2 dd = (uv - uSun.xy) * vec2(uAsp, 1.0);
          acc += min(texture2D(tSrc, uv).rgb, 8.0) * sky * exp(-dot(dd, dd) * 10.0) * w; w *= 0.95; uv += dl; }
        gl_FragColor = vec4(acc / ${q.rays}.0 * uSun.z, 1.0); }`, { ...C, tSrc: U(this.rt.texture), uSun: U(new THREE.Vector3()), uAsp: U(1) });

    this.u = {
      ...C, tSrc: U(this.rt.texture), tBloom: U(this.mips[0]?.texture || null), tAO: U(this.aoRT?.[1].texture || null), tRays: U(this.rayRT?.texture || null), tVol: U(this.volRT?.[1].texture || null), uVol: U(0), uGi: U(0), uFar: U(new THREE.Vector2(100, 0)),
      uExp: U(1), uBloom: U(0.05), uAO: U(1), uRays: U(0), uSat: U(1), uCon: U(1), uTint: U(new THREE.Vector3(1, 1, 1)), uLift: U(new THREE.Vector3()), uGain: U(new THREE.Vector3(1, 1, 1)),
      uVig: U(0.3), uGrain: U(0.02), uTime: U(0), uPx: U(new THREE.Vector2()), uAsp: U(1),
      uHurt: U(0), uFlash: U(new THREE.Vector4(1, 1, 1, 0)), uFade: U(0), uFx: U(new THREE.Vector4()), uDof: U(new THREE.Vector2(10, 0)), uCA: U(0.0015), uBlur: U(0),
    };
    this.final = pass(DEPTH + `
      uniform sampler2D tSrc, tBloom, tAO, tRays, tVol; uniform float uVol, uGi; uniform vec2 uFar; uniform float uExp, uBloom, uAO, uRays, uSat, uCon, uVig, uGrain, uTime, uAsp, uHurt, uFade, uCA, uBlur;
      uniform vec3 uTint, uLift, uGain; uniform vec2 uPx, uDof; uniform vec4 uFlash, uFx; // uFx: x night vision, y stasis, z frenzy, w warp
      vec3 aces(vec3 x){ const mat3 i = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
        const mat3 o = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07367, -0.07367, -0.00605, 1.07602);
        x = i * x; x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081); return clamp(o * x, 0.0, 1.0); }
      float coc(vec2 uv){ float z = linZ(texture2D(tDepth, uv).x);
        // in play only the far distance softens, so nothing the player aims at blurs
        return uDof.y > 0.0 ? clamp(abs(z - uDof.x) / uDof.x * uDof.y - 0.15, 0.0, 1.0) : smoothstep(uFar.x, uFar.x * 3.0, z) * uFar.y; }
      void main(){
        vec2 uv = vUv, cc = uv - 0.5; float r2 = dot(cc, cc);
        if (uFx.z > 0.0) uv += cc * sin(uTime * 3.0 + r2 * 20.0) * 0.006 * uFx.z;
        vec3 c;
        float ca = uCA * (1.0 + uFx.z * 4.0 + uFx.w * 4.0);
        c.r = texture2D(tSrc, uv - cc * ca * 2.0).r; c.g = texture2D(tSrc, uv).g; c.b = texture2D(tSrc, uv + cc * ca * 2.0).b;
        ${q.msaa ? '' : `// light edge smoothing
        { vec3 n = texture2D(tSrc, uv + vec2(0, uPx.y)).rgb, s = texture2D(tSrc, uv - vec2(0, uPx.y)).rgb, e = texture2D(tSrc, uv + vec2(uPx.x, 0)).rgb, w = texture2D(tSrc, uv - vec2(uPx.x, 0)).rgb;
          float lc = luma(c), l1 = luma(n), l2 = luma(s), l3 = luma(e), l4 = luma(w); float mx = max(lc, max(max(l1, l2), max(l3, l4))), mn = min(lc, min(min(l1, l2), min(l3, l4)));
          c = mix(c, (n + s + e + w) * 0.25, clamp((mx - mn) / (mx + 0.05) - 0.2, 0.0, 0.6)); }`}
        if (uDof.y > 0.0 || uBlur > 0.0 || uFar.y > 0.0) {
          float k = max(uDof.y > 0.0 || uFar.y > 0.0 ? coc(uv) : 0.0, uBlur);
          if (k > 0.02) { vec3 acc = c; float wsum = 1.0; float a0 = ign(gl_FragCoord.xy) * 6.283;
            const int TAPS = ${q.ao >= 12 ? 16 : 8};
            for (int i = 0; i < TAPS; i++) { float t = sqrt((float(i) + 0.5) / float(TAPS)), a = a0 + float(i) * 2.4; vec2 o = uv + vec2(cos(a), sin(a) * uAsp) * t * k * 0.008;
              float w = uBlur > 0.0 ? 1.0 : coc(o) + 0.05; acc += min(texture2D(tSrc, o).rgb, 20.0) * w; wsum += w; }
            c = acc / wsum; }
        }
        if (uFx.w > 0.0) { vec3 acc = c; float j = ign(gl_FragCoord.xy); for (int i = 0; i < 11; i++) acc += texture2D(tSrc, uv - cc * (float(i) + j) * 0.0075 * uFx.w).rgb; c = acc / 12.0; }
        ${q.ao ? `{ c = clamp(c, 0.0, 1000.0); vec4 o = texture2D(tAO, uv); float keep = 1.0 - smoothstep(1.5, 4.0, luma(c));
          vec3 alb = clamp(c / (luma(c) + 0.05), 0.0, 2.0) * 0.3 + 0.03; // a guess at the surface colour
          c = c * mix(1.0, o.a, uAO * keep) + o.rgb * alb * uGi * keep; }` : ''}
        ${q.vol ? 'c += texture2D(tVol, uv).rgb * uVol;' : ''}
        c += texture2D(tBloom, uv).rgb * uBloom;
        ${q.rays ? 'c += texture2D(tRays, uv).rgb * uRays;' : ''}
        c *= uExp * uTint;
        c = aces(c * 1.25);
        float L = luma(c);
        c = mix(vec3(L), c, uSat);
        c = c * uGain + uLift * (1.0 - c);
        c = clamp((c - 0.18) * uCon + 0.18, 0.0, 1.0);
        if (uFx.x > 0.0) { float g = luma(c); c = mix(c, vec3(0.55, 0.95, 0.7) * pow(g, 0.8) * 1.2, uFx.x); }
        if (uFx.y > 0.0) { float g = luma(c); c = mix(c, vec3(g) * vec3(0.92, 0.97, 1.05), uFx.y); }
        if (uFx.z > 0.0) c = mix(c, c * vec3(1.25, 0.75, 0.65), uFx.z * (0.4 + r2 * 1.5));
        float v = smoothstep(0.85, 0.15, length(cc * vec2(1.0, 0.85)) * 1.25);
        c *= mix(1.0, v, uVig);
        c = mix(c, vec3(0.45, 0.02, 0.01), uHurt * smoothstep(0.1, 0.5, r2 * 1.6));
        c = mix(c, uFlash.rgb, uFlash.a);
        c *= 1.0 - uFade;
        c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
        float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime * 7.0) * 100.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        c += n * (uGrain + uFx.x * 0.08) * (1.0 - uFade);
        gl_FragColor = vec4(c, 1.0);
      }`, this.u);
  }
  setSize(w, h) {
    this.w = w; this.h = h; this.rt.setSize(w, h);
    let mw = w >> 1, mh = h >> 1;
    for (const m of this.mips) { m.setSize(Math.max(2, mw), Math.max(2, mh)); mw >>= 1; mh >>= 1; }
    this.aoRT?.forEach(t => t.setSize(w >> 1, h >> 1)); this.rayRT?.setSize(w >> 2, h >> 2); this.volRT?.forEach(t => t.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2)));
    this.u.uPx.value.set(1 / w, 1 / h); this.u.uAsp.value = w / h;
  }
  draw(mat, target) { this.tri.material = mat; this.r.setRenderTarget(target); this.r.render(this.tri, this.cam); }
  setLook(l) {
    const L = this.look = { ...LOOK, ...l }, u = this.u;
    u.uExp.value = L.exp; u.uBloom.value = L.bloom; u.uSat.value = L.sat; u.uCon.value = L.con; u.uVig.value = L.vig; u.uGrain.value = L.grain; u.uAO.value = L.ao;
    u.uTint.value.fromArray(L.tint); u.uLift.value.fromArray(L.lift); u.uGain.value.fromArray(L.gain);
  }
  // air: { L (world dir to key light), col, shadow, air: [density, reach, base, falloff], lamps: [{ p, c, k, reach, shaft, w, d }], contact }
  render(scene, cam, sun, time, air) {
    const r = this.r, L = this.look || LOOK;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam);
    this.C.uNF.value.set(cam.near, cam.far);
    const ty = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2); this.C.uTan.value.set(ty * cam.aspect, ty);
    r.autoClear = false;
    if (this.aoRT) {
      const A = this.ao.uniforms; A.uPx.value.set(2 / this.w, 2 / this.h);
      A.uCs.value = air ? air.contact : 0; if (air) A.uL.value.copy(air.L).transformDirection(cam.matrixWorldInverse);
      this.u.uGi.value = (L.gi ?? 1) * 0.7;
      this.draw(this.ao, this.aoRT[0]);
      this.aoBlur.uniforms.tSrc.value = this.aoRT[0].texture; this.aoBlur.uniforms.uPx.value.set(2 / this.w, 2 / this.h); this.draw(this.aoBlur, this.aoRT[1]);
    }
    let src = this.rt;
    this.mips.forEach((m, i) => { const u = this.down.uniforms; u.tSrc.value = src.texture; u.uPx.value.set(1 / src.width, 1 / src.height); u.uFirst.value = i ? 0 : 1; u.uThr.value = L.thr / L.exp; this.draw(this.down, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) { const u = this.up.uniforms; u.tSrc.value = this.mips[i].texture; u.uPx.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.draw(this.up, this.mips[i - 1]); }
    this.u.uVol.value = 0;
    if (this.volRT && air && L.vol > 0 && ((air.air[0] > 0 && this.q.vol > 4) || air.lamps.length)) {
      const V = this.vol.uniforms, sh = air.shadow?.map;
      V.tShadow.value = sh ? sh.texture : null; V.uHasShadow.value = sh ? 1 : 0; if (sh) V.uShadowM.value.copy(air.shadow.matrix);
      V.uCamW.value.copy(cam.matrixWorld); V.uL.value.copy(air.L); V.uLCol.value.copy(air.col); V.uAir.value.fromArray(air.air); V.uTime.value = time;
      for (let i = 0; i < LAMPS; i++) {
        const l = air.lamps[i];
        if (!l) { V.uLamp.value[i].w = 0; continue; }
        V.uLamp.value[i].set(l.p.x, l.p.y, l.p.z, l.k); V.uLampC.value[i].set(l.c); V.uLampS.value[i].set(l.w || 0, l.d || 0, l.shaft ? 1 : 0, l.reach);
      }
      this.draw(this.vol, this.volRT[0]);
      this.volBlur.uniforms.tSrc.value = this.volRT[0].texture; this.volBlur.uniforms.uPx.value.set(4 / this.w, 4 / this.h); this.draw(this.volBlur, this.volRT[1]);
      this.u.uVol.value = L.vol;
    }
    this.u.uRays.value = 0;
    if (this.rayRT && sun && L.rays > 0 && sun.k > 0) {
      this.rays.uniforms.uSun.value.set(sun.x, sun.y, sun.k); this.rays.uniforms.uAsp.value = this.w / this.h; this.draw(this.rays, this.rayRT); this.u.uRays.value = L.rays * (this.u.uVol.value > 0 && air.air[0] > 0 ? 0.7 : 1);
    }
    this.u.uTime.value = time;
    this.draw(this.final, null);
    r.autoClear = true;
  }
  dispose() { [this.rt, ...this.mips, ...(this.aoRT || []), ...(this.volRT || []), this.rayRT].forEach(t => t?.dispose()); [this.down, this.up, this.ao, this.aoBlur, this.vol, this.volBlur, this.rays, this.final].forEach(m => m?.dispose()); }
}
