// Hand-painted look: brush-stroke textures generated at load, and one lit
// material with wrapped diffuse, coloured rim light, glow and wind.
import * as THREE from 'three';
import { rng } from '../realm.js';

export const U = {
  uTime: { value: 0 },
  uBrush: { value: null },
  uRim: { value: new THREE.Color(1.0, 0.45, 0.4) },
  uRimDir: { value: new THREE.Vector3(0, 0.5, -1).normalize() },
  uFogSun: { value: new THREE.Color(0.9, 0.3, 0.25) },
  uSunDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() },
  uFogH: { value: new THREE.Vector2(0, 0.02) },
  uHero: { value: new THREE.Vector3() },
  uCut: { value: 0 },
};

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// Tileable strokes. R: broad dabs, G: fine grain, B: vertical streaks.
function brushTexture() {
  const S = 256, R = rng(77);
  const layers = [0, 1, 2].map((L) => {
    const c = canvas(S), x = c.getContext('2d');
    x.fillStyle = '#808080'; x.fillRect(0, 0, S, S);
    const n = [420, 1400, 500][L];
    for (let i = 0; i < n; i++) {
      const px = R() * S, py = R() * S, v = Math.floor(70 + R() * 120);
      const len = [26, 7, 40][L] * (0.5 + R()), wid = [11, 4, 5][L] * (0.5 + R());
      const a = L === 2 ? Math.PI / 2 + (R() - 0.5) * 0.25 : (R() - 0.5) * 1.6 + 0.6;
      x.fillStyle = `rgba(${v},${v},${v},${L === 1 ? 0.35 : 0.4})`;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        if (px + ox < -50 || px + ox > S + 50 || py + oy < -50 || py + oy > S + 50) continue;
        x.beginPath(); x.ellipse(px + ox, py + oy, len / 2, wid / 2, a, 0, 7); x.fill();
      }
    }
    return x.getImageData(0, 0, S, S).data;
  });
  const d = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) { d[i * 4] = layers[0][i * 4]; d[i * 4 + 1] = layers[1][i * 4]; d[i * 4 + 2] = layers[2][i * 4]; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export function initPaint() {
  if (U.uBrush.value) return;
  U.uBrush.value = brushTexture();
  // Soft wrapped light with a gentle painted terminator.
  THREE.ShaderChunk.lights_lambert_pars_fragment = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
    'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
    'float nl = dot( geometryNormal, directLight.direction );\n float dotNL = mix(saturate(nl), smoothstep(-0.25, 0.75, nl), 0.65);');
  // The same grade as post.js, for the preset that draws straight to the canvas.
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',
    `vec3 CustomToneMapping( vec3 color ) { vec3 x = color * toneMappingExposure; vec3 c = clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
      float l = dot(c, vec3(.299,.587,.114)); return max(mix(vec3(l), c, 1.05) + vec3(.02,0.,.03)*(1.-l), 0.); }`);
}

const VERT_PARS = `attribute vec2 fx; varying vec2 vFx; varying vec3 vW; varying vec3 vO; varying vec3 vON; uniform float uTime; uniform vec3 uHero;`;
const FOG = `
#ifdef USE_FOG
  vec3 fv = vW - cameraPosition; float fd = length(fv); fv /= max(fd, 1e-3);
  float fogFactor = 1.0 - exp(-fogDensity * fogDensity * fd * fd);
  float hf = exp(-max(vW.y - uFogH.x, 0.0) * 0.12) * uFogH.y * smoothstep(8.0, 90.0, fd);
  fogFactor = clamp(fogFactor + hf, 0.0, 1.0);
  float sg = pow(max(dot(fv, uSunDir), 0.0), 5.0);
  outgoingLight = mix(outgoingLight, mix(fogColor, uFogSun, sg * 0.75), fogFactor);
#endif`;

// kind: 'world' | 'char' | 'ground' | 'leaf'
export function painted(kind = 'world', extra = {}) {
  const { cheap, ...params } = extra;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, ...params });
  const own = { uFlash: { value: new THREE.Color(0, 0, 0) }, uTint: { value: new THREE.Color(1, 1, 1) }, uFade: { value: 1 } };
  mat.userData.u = own;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, own);
    const wind = kind === 'char' ? '' : `
      float ph = uTime * 1.6 + transformed.x * 0.21 + transformed.z * 0.17;
      transformed.x += (sin(ph) + 0.4 * sin(ph * 2.3)) * fx.y * 0.16;
      transformed.z += cos(ph * 0.8) * fx.y * 0.11;
      ${kind === 'grass' ? `vec2 away = transformed.xz - uHero.xz; float ad = length(away);
      transformed.xz += away / max(ad, 0.01) * fx.y * 0.5 * (1.0 - smoothstep(0.3, 1.8, ad));` : ''}`;
    sh.vertexShader = VERT_PARS + '\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vFx = fx; vO = position; vON = normal; ${wind}`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>\n vW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    const tex = kind === 'char'
      ? `vec3 bw = abs(vON) + 0.001; bw /= bw.x + bw.y + bw.z; vec3 q = vO * 1.3;
         float br = texture2D(uBrush, q.zy).r * bw.x + texture2D(uBrush, q.xz).r * bw.y + texture2D(uBrush, q.xy).r * bw.z;
         diffuseColor.rgb *= uTint * (0.72 + br * 0.56);`
      : kind === 'ground'
      ? `float b1 = texture2D(uBrush, vW.xz * 0.11).r, b2 = texture2D(uBrush, vW.xz * 0.023).r, b3 = texture2D(uBrush, vW.xz * 0.45).g;
         float b4 = texture2D(uBrush, vec2(vW.x + vW.z, vW.y) * 0.08).b;
         float steep = vFx.x;
         float br = mix(b1 * 0.5 + b2 * 0.3 + b3 * 0.2, b4, steep);
         diffuseColor.rgb *= 0.55 + br * 0.95;
         // cobbles where marked
         ${extra.cheap ? `if (vFx.y > 0.01) { vec2 cq = vW.xz * 1.4 + (b1 - 0.5); cq.x += mod(floor(cq.y), 2.0) * 0.5; vec2 cf = abs(fract(cq) - 0.5); diffuseColor.rgb *= mix(1.0, 0.72 + 0.36 * smoothstep(0.5, 0.38, max(cf.x, cf.y)), vFx.y); }` : `if (vFx.y > 0.01) { vec2 cq = vW.xz * 1.5 + (vec2(b1, b2) - 0.5) * 1.2; vec2 ci = floor(cq), cf = fract(cq); float d1 = 9.0, d2 = 9.0, hs = 0.0;
           for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)); vec2 cc = ci + o;
             vec2 rn = fract(sin(vec2(dot(cc, vec2(127.1, 311.7)), dot(cc, vec2(269.5, 183.3)))) * 43758.5453);
             float dd = length(o + 0.15 + rn * 0.7 - cf); if (dd < d1) { d2 = d1; d1 = dd; hs = rn.x; } else if (dd < d2) d2 = dd; }
           float edge = smoothstep(0.02, 0.22, d2 - d1);
           diffuseColor.rgb *= mix(1.0, mix(0.62, 0.92 + hs * 0.3 + (0.5 - d1) * 0.3, edge), vFx.y * 0.85); }`}`
      : kind === 'grass' ? `diffuseColor.rgb *= 1.0;`
      : cheap ? `diffuseColor.rgb *= 0.7 + texture2D(uBrush, (vW.xz + vW.y * 0.6) * 0.16).r * 0.6;`
      : `vec3 bw = pow(abs(vON), vec3(3.0)) + 0.001; bw /= bw.x + bw.y + bw.z; vec3 q = vW * 0.16;
         vec3 bt = texture2D(uBrush, q.zy).rgb * bw.x + texture2D(uBrush, q.xz).rgb * bw.y + texture2D(uBrush, q.xy).rgb * bw.z;
         float fine = texture2D(uBrush, (vW.xz + vW.y * 0.7) * 0.7).g;
         diffuseColor.rgb *= (0.62 + bt.r * 0.62 + (bt.b - 0.5) * 0.35 * (1.0 - bw.y)) * (0.85 + fine * 0.3);`;
    const glow = kind === 'ground' || kind === 'grass' ? '' : `totalEmissiveRadiance += diffuseColor.rgb * vFx.x * 0.62 * (0.9 + 0.1 * sin(uTime * 3.0 + vW.x));`;
    const rim = kind === 'char'
      ? `float fr = 1.0 - saturate(dot(normal, geometryViewDir));
         vec3 wn = inverseTransformDirection(normal, viewMatrix);
         float back = saturate(dot(wn, uRimDir) * 0.6 + 0.5);
         outgoingLight += uRim * smoothstep(0.45, 0.85, fr) * back * (0.35 + diffuseColor.rgb) * 0.9;
         // soft key from over the viewer's shoulder keeps silhouettes readable in shade
         float key = saturate(dot(normal, normalize(vec3(-0.45, 0.55, 0.7))) * 0.7 + 0.3);
         outgoingLight += diffuseColor.rgb * (0.10 + key * 0.36) * vec3(1.0, 0.93, 0.9);
         outgoingLight += uFlash * (0.35 + fr);`
      : kind === 'world' && !cheap ? `{ float fr = 1.0 - saturate(dot(normal, geometryViewDir)); vec3 wn = inverseTransformDirection(normal, viewMatrix);
         outgoingLight += uRim * fr * fr * fr * saturate(dot(wn, uRimDir)) * 0.25 * diffuseColor.rgb; }` : '';
    sh.fragmentShader = `varying vec2 vFx; varying vec3 vW; varying vec3 vO; varying vec3 vON;
      uniform sampler2D uBrush; uniform float uTime; uniform vec3 uRim; uniform vec3 uRimDir; uniform vec3 uFogSun; uniform vec3 uSunDir; uniform vec2 uFogH;
      uniform vec3 uFlash; uniform vec3 uTint; uniform float uFade; uniform vec3 uHero; uniform float uCut;\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n${kind === 'world' ? `if (uCut > 0.5 && vW.y > uHero.y + 1.0) {
        // Screen-door the foliage standing between the lens and the hero.
        vec3 ax = uHero + vec3(0.0, 1.4, 0.0) - cameraPosition; float L = length(ax); ax /= L; vec3 rel = vW - cameraPosition; float al = dot(rel, ax);
        if (al < L - 1.0) { float rr = length(rel - ax * al); float keep = smoothstep(1.2, 3.2 + al * 0.12, rr) ;
          keep = min(keep, smoothstep(1.5, 4.0, length(rel)));
          if (keep < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > keep * 0.85 + 0.15) discard; } }` : ''}${kind === 'char' ? 'if (uFade < 0.99 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898,78.233))) * 43758.5453) > uFade) discard;' : ''}\n${tex}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}`)
      .replace('#include <opaque_fragment>', `${rim}\n${FOG}\n#include <opaque_fragment>`)
      .replace('#include <fog_fragment>', '');
  };
  mat.customProgramCacheKey = () => 'painted-' + kind + (cheap ? 'c' : '');
  return mat;
}

// ------------------------------------------------------------ sprites
export function radialTex(stops, S = 64) {
  const c = canvas(S), x = c.getContext('2d'), g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  for (const [o, col] of stops) g.addColorStop(o, col);
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function canvasTex(w, h, draw) {
  const c = canvas(w, h); draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
