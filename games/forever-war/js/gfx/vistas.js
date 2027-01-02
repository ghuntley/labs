// Painted depth for flat surfaces: windows, screens and pictures indoors,
// and a sea of cloud far below a floating city.
import * as THREE from './three.js';
import { G, FOG_GLSL } from './materials.js';

const U = v => ({ value: v });
const C = (c, k = 1) => new THREE.Color(c ?? 0xffffff).multiplyScalar(k);
const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

export const PANE = { stars: 0, day: 1, night: 2, screen: 3, art: 4, jungle: 5, shop: 6 };

// Every pane of a scene in one draw. Views beyond the glass follow the eye.
export function paneMesh(list, own) {
  const pos = [], uv = [], info = [], col = [], idx = [];
  list.forEach((g, i) => {
    const r = g.r || 0, cs = Math.cos(r), sn = Math.sin(r), c = C(g.c, g.k2 ?? 1);
    for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
      pos.push(g.x + a * g.w * cs, g.y + b * g.h, g.z - a * g.w * sn); uv.push(a + 0.5, b + 0.5);
      info.push(PANE[g.kind] ?? 0, g.seed ?? (i * 0.618) % 1, g.w, g.h); col.push(c.r, c.g, c.b);
    }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('info', new THREE.Float32BufferAttribute(info, 4)); geo.setAttribute('tint', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: G.uTime, tNoise: G.tNoise },
    vertexShader: 'attribute vec4 info; attribute vec3 tint; varying vec2 vUv; varying vec4 vI; varying vec3 vT, vW; void main(){ vUv = uv; vI = info; vT = tint; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime; uniform sampler2D tNoise; varying vec2 vUv; varying vec4 vI; varying vec3 vT, vW;
      float hs(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float nz(vec2 p){ return texture2D(tNoise, p).r; }
      float ng(vec2 p){ return texture2D(tNoise, p).g; }
      float box(vec2 p, vec2 lo, vec2 hi){ vec2 a = step(lo, p) * step(p, hi); return a.x * a.y; }
      void main(){
        float k = floor(vI.x + 0.5), s = vI.y; vec2 uv = vUv, m = uv * vI.zw; vec3 d = normalize(vW - cameraPosition);
        vec2 far = vec2(atan(d.z, d.x) * 0.9549, d.y * 1.2); vec3 c;
        if (k < 0.5) {
          c = vec3(0.002, 0.003, 0.006) + vec3(0.05, 0.07, 0.13) * pow(nz(far * 0.5), 4.0) + vec3(0.08, 0.04, 0.07) * pow(ng(far * 0.5 + 0.3), 5.0);
          for (int i = 0; i < 2; i++) { vec2 q = far * (i == 0 ? 70.0 : 130.0), id = floor(q) + float(i) * 17.0, f = fract(q) - 0.5; float h = hs(id);
            c += step(0.95, h) * smoothstep(0.28, 0.0, length(f + (vec2(hs(id + 1.0), hs(id + 2.0)) - 0.5) * 0.4)) * (h - 0.94) * (i == 0 ? 40.0 : 14.0) * mix(vec3(1.0, 0.8, 0.6), vec3(0.7, 0.85, 1.0), hs(id + 3.0)); }
          c *= vT;
        } else if (k < 1.5 || k == 5.0) {
          float y = d.y; c = mix(vec3(1.0, 0.97, 0.92), vec3(0.42, 0.62, 1.0), smoothstep(0.0, 0.6, y));
          c = mix(c, vec3(1.15), smoothstep(0.5, 0.8, nz(far * vec2(0.5, 1.5))) * 0.6);
          if (k > 4.5) {
            // layers of soft foliage, hazier with distance
            c = mix(vec3(0.75, 0.9, 0.8), vec3(0.95, 1.0, 0.95), smoothstep(-0.2, 0.6, y));
            for (int i = 0; i < 4; i++) { float L = float(i) / 3.0; vec2 q = far * (1.5 + L * 2.5) + L * 7.3;
              float n = nz(q) * 0.6 + ng(q * 3.1) * 0.28 + nz(q * 9.0) * 0.12;
              float cov = smoothstep(0.47, 0.56, n + (0.25 - abs(y - 0.15)) * -0.5 + L * 0.02 - 0.04 + (i == 0 ? 0.12 : 0.0));
              float lit = clamp((n - nz(q + vec2(0.0, 0.03)) * 0.6 - 0.2) * 5.0 + 0.5, 0.0, 1.0);
              vec3 g = mix(vec3(0.45, 0.62, 0.5), mix(vec3(0.03, 0.08, 0.03), vec3(0.16, 0.3, 0.08), lit), 0.25 + L * 0.75);
              c = mix(c, g, cov); }
          } else c = mix(c, vec3(0.3, 0.32, 0.3) * (0.7 + 0.5 * nz(far * 3.0)), smoothstep(0.01, -0.01, y - nz(vec2(far.x * 2.0, 0.1)) * 0.12));
          c *= vT;
        } else if (k < 2.5) {
          float x = far.x * 16.0, id = floor(x), top = hs(vec2(id, 3.0)) * 0.4 - 0.08;
          c = mix(vec3(0.3, 0.2, 0.2), vec3(0.03, 0.04, 0.1), smoothstep(-0.1, 0.5, d.y));
          if (d.y < top) { vec2 w = vec2(x * 6.0, d.y * 110.0), wi = floor(w), wf = fract(w);
            c = vec3(0.015, 0.016, 0.025) + mix(vec3(1.0, 0.7, 0.4), vec3(0.6, 0.8, 1.0), hs(wi + 5.0)) * step(0.7, hs(wi)) * box(wf, vec2(0.2, 0.3), vec2(0.8, 0.8)) * 0.9; }
          c *= vT;
        } else if (k < 3.5) {
          vec2 g = fract(m * 5.0); c = vT * 0.035 + vT * 0.06 * max(step(0.94, g.x), step(0.94, g.y));
          float mode = floor(fract(s * 7.13) * 3.0), ar = vI.z / vI.w;
          vec2 q = (uv - vec2(0.66, 0.5)) * vec2(ar, 1.0);
          if (mode < 0.5) { float w = 0.5 + 0.22 * sin(uv.x * 14.0 + uTime * 1.5 + s * 9.0) * sin(uv.x * 3.0 + s * 5.0); c += vT * smoothstep(0.025, 0.0, abs(uv.y - w)) * step(0.36, uv.x); }
          else if (mode < 1.5) { float b = floor(uv.x * 20.0), h = 0.2 + 0.6 * hs(vec2(b, s * 50.0)) * (0.85 + 0.15 * sin(uTime + b)); c += vT * 0.55 * step(uv.y, h) * step(0.3, fract(uv.x * 20.0)) * step(0.12, uv.y) * step(0.36, uv.x); }
          else { float r = length(q), a = atan(q.y, q.x), in2 = step(r, 0.42); c += vT * 0.45 * smoothstep(0.08, 0.0, abs(fract(r * 7.0) - 0.5)) * in2; c += vT * 0.6 * pow(fract((a - uTime) / 6.2832), 6.0) * in2; }
          float row = floor(uv.y * 16.0); c += vT * 0.55 * box(uv, vec2(0.05, 0.1), vec2(0.1 + 0.2 * hs(vec2(row, floor(s * 90.0))), 0.9)) * step(0.45, fract(uv.y * 16.0));
          c *= 0.9 + 0.1 * sin(m.y * 220.0);
        } else if (k < 4.5) {
          vec2 q = uv * vec2(vI.z / vI.w, 1.0) * 0.3 + s * 3.1; float n = nz(q), n2 = ng(q * 2.3);
          vec3 a = 0.5 + 0.5 * cos(6.2832 * (s * 1.7 + vec3(0.0, 0.33, 0.67)));
          float hz = 0.3 + 0.35 * nz(vec2(q.x * 0.8, s));
          vec3 sky = mix(vec3(0.85, 0.68, 0.48), a * 0.5 + 0.15, smoothstep(0.3, 1.0, uv.y)) * (0.75 + 0.5 * n);
          vec3 land = mix(vec3(0.08, 0.07, 0.06), a * 0.35 + 0.05, n2) * (0.6 + uv.y);
          c = mix(land, sky, smoothstep(hz - 0.015, hz + 0.015, uv.y)) * vT * (0.5 + 0.5 * smoothstep(0.85, 0.2, length(uv - 0.5)));
        } else {
          vec2 q = vec2(m.x + (d.x + d.z) * 0.2, m.y * 1.6); float sh = fract(q.y), it = hs(floor(vec2(q.x * 4.0, q.y)) + floor(s * 40.0));
          c = vT * (0.35 + 0.5 * uv.y) * (0.7 + 0.4 * nz(m * 0.2 + s));
          c *= mix(vec3(1.0), (0.2 + 0.7 * it) * mix(vec3(1.0), 0.6 + 0.6 * cos(6.2832 * (it * 3.0 + vec3(0.0, 0.33, 0.67))), 0.5), step(sh, 0.25 + 0.55 * it) * step(0.15, it) * step(0.1, fract(q.x * 4.0)));
          c *= 0.35 + 0.65 * step(0.07, sh);
          c += vT * smoothstep(0.88, 1.0, uv.y);
        }
        if (k < 2.5 || k > 4.5) { vec2 e = min(m, vI.zw - m); c *= 0.55 + 0.45 * smoothstep(0.0, 0.12, min(e.x, e.y)); c += vec3(0.02, 0.025, 0.03) * smoothstep(0.4, 0.8, nz(m * 0.25 + far)); }
        gl_FragColor = vec4(c, 1.0);${OUT}
      }` });
  own.push(geo, m); return new THREE.Mesh(geo, m);
}

// A deck of cloud far below, with sea showing through the gaps.
export function cloudSea(g, own) {
  const geo = new THREE.CircleGeometry(g.rad || 2800, 48); geo.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({ fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: G.uTime, tNoise: G.tNoise, uFogA: G.uFogA, uFogSun: G.uFogSun, uFogSunCol: G.uFogSunCol,
    uCover: U(g.cover ?? 0.5), uLit: U(C(g.lit ?? 0xfff0e0, g.k2 ?? 1.6)), uShade: U(C(g.shade ?? 0x8090a8)), uSea: U(C(g.sea ?? 0x0c3448)) },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uCover; uniform sampler2D tNoise; uniform vec3 uLit, uShade, uSea; varying vec3 vW;
      #include <fog_pars_fragment>
      ${FOG_GLSL}
      float cl(vec2 p){ return texture2D(tNoise, p).r * 0.55 + texture2D(tNoise, p * 2.7 + 0.3).g * 0.3 + texture2D(tNoise, p * 7.3 + 0.6).b * 0.15; }
      void main(){
        vec2 p = vW.xz * 0.0007 + vec2(uTime * 0.0015, 0.0); float n = cl(p), n2 = cl(p + normalize(uFogSun.xz + 1e-4) * 0.01);
        float a = smoothstep(1.0 - uCover - 0.1, 1.0 - uCover + 0.12, n), l = clamp(0.55 + (n - n2) * 10.0, 0.0, 1.0);
        vec3 V = normalize(cameraPosition - vW); float fr = pow(1.0 - max(V.y, 0.0), 4.0);
        vec3 sea = mix(uSea * (0.8 + 0.4 * texture2D(tNoise, vW.xz * 0.004).g), uShade, fr * 0.6);
        sea += uLit * pow(max(dot(reflect(-V, vec3(0.0, 1.0, 0.0)), uFogSun), 0.0), 40.0) * (0.3 + texture2D(tNoise, vW.xz * 0.03 + uTime * 0.01).b);
        vec3 c = mix(sea, mix(uShade, uLit, l) * (0.75 + 0.5 * n), a);
        #ifdef USE_FOG
        c = fwFog(c, vW, fogColor, fogDensity * 0.6);
        #endif
        gl_FragColor = vec4(c, 1.0);${OUT}
      }` });
  own.push(geo, m); return new THREE.Mesh(geo, m);
}
