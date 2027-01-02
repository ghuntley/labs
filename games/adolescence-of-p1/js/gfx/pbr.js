// Physically based surfaces for the worlds inside the machine.
// A procedural `surf()` fills in albedo, roughness, metalness, a bent normal and emission;
// three.js then lights it with its standard BRDF, environment map and shadows.
import * as THREE from './three.js';
import { LITE, NOISE, U } from './materials.js';
import { G, BUDGET } from './relief.js';

const HEAD = `varying vec3 vW; varying vec3 vL; varying vec3 vN; varying vec3 vS; varying vec2 vU;
struct Surf { vec3 alb; float rough; float metal; vec3 emit; vec3 n; float occ; float sss; };
uniform sampler2D uWear, uWear2; uniform vec3 uSunDir, uSunCol, uBounce; uniform vec4 uEdgeRim; uniform float uPomOn;
Surf blank(){ Surf s; s.alb = vec3(0.5); s.rough = 0.5; s.metal = 0.0; s.emit = vec3(0.0); s.n = vec3(0.0,1.0,0.0); s.occ = 1.0; s.sss = 0.0; return s; }`;

// Parallax occlusion mapping over a procedural height field `float field(vec2 p)` in 0..1.
// `march` returns the point hit and how deep (0 at the top, 1 at the floor). slope = sideways travel per unit of depth.
export const marcher = () => {
  const n = LITE.on ? 0 : Math.min(BUDGET.pom[1], 20), m = LITE.on ? 0 : Math.min(BUDGET.shadow, 8);
  if (!n) return `vec3 march(vec2 p, vec2 slope, float k){ return vec3(p, 1.0-field(p)); } float shade(vec3 h, vec2 slope){ return 1.0; }`;
  return `vec3 march(vec2 p, vec2 slope, float k){
    if (k*uPomOn < 0.02) return vec3(p, 1.0-field(p));
    float steps = floor(mix(${Math.max(3, BUDGET.pom[0])}.0, ${n}.0, k)); float dd = 1.0/steps; vec2 st = slope*dd;
    float d = 0.0, f = 1.0-field(p), pf = f; vec2 q = p;
    for (int i=0;i<${n};i++){ if (d >= f) break; pf = f - d; q += st; d += dd; f = 1.0-field(q); }
    if (d <= 0.0) return vec3(p, 0.0);
    float a = d - f; float t = clamp(a/max(a+pf, 1e-4), 0.0, 1.0);
    return vec3(q - st*t, min(d - dd*t, 1.0)); }
  float shade(vec3 h, vec2 slope){ ${m ? `float o = 0.0; for (int i=1;i<=${m};i++){ float f = float(i)/${m + 1}.0; float up = h.z*f; o = max(o, ((h.z-up) - (1.0-field(h.xy+slope*up)))*(1.0-f)); } return 1.0-clamp(o*4.0,0.0,1.0);` : 'return 1.0;'} }`;
};
const VARY = `varying vec3 vW; varying vec3 vL; varying vec3 vN; varying vec3 vS; varying vec2 vU;`;
const FILL = `{ mat4 pm = modelMatrix;
#ifdef USE_INSTANCING
  pm = modelMatrix*instanceMatrix;
#endif
  vS = vec3(length(pm[0].xyz),length(pm[1].xyz),length(pm[2].xyz)); vL = position; vN = normal; vU = uv; vW = (pm*vec4(position,1.0)).xyz; }`;

// key names the program; glsl defines `Surf surf()`.
export function procPbr(key, glsl, uniforms) {
  const body = `${HEAD}\n${NOISE}\n${glsl}`;
  uniforms = { ...uniforms, uWear: G.uWear, uWear2: G.uWear2, uSunDir: G.uSunDir, uSunCol: G.uSunCol, uBounce: G.uBounce, uEdgeRim: G.uEdgeRim, uPomOn: G.uPomOn };
  let m;
  if (LITE.on) {
    m = new THREE.ShaderMaterial({ uniforms, vertexShader: `${VARY} void main(){ ${FILL} gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.0); }`,
      fragmentShader: `${body} void main(){ Surf s = surf(); gl_FragColor = vec4(s.emit + s.alb*(0.12+0.25*max(s.n.y,0.0)), 1.0); }` });
  } else {
    m = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.5 });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VARY}`).replace('#include <project_vertex>', `#include <project_vertex>\n${FILL}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${body}`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nSurf sf = surf(); diffuseColor.rgb = sf.alb; roughnessFactor = sf.rough; metalnessFactor = sf.metal;`)
        .replace('#include <normal_fragment_maps>', `normal = normalize((viewMatrix*vec4(sf.n,0.0)).xyz);`)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = sf.emit;`)
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\nirradiance += uBounce*(0.6-0.4*sf.n.y);`)
        .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= sf.occ; reflectedLight.indirectSpecular *= sf.occ; reflectedLight.directDiffuse *= sf.occ; reflectedLight.directSpecular *= sf.occ;`)
        .replace('#include <opaque_fragment>', `{ vec3 V = normalize(cameraPosition-vW); float fr = pow(1.0-clamp(dot(sf.n,V),0.0,1.0),4.0);
          outgoingLight += uEdgeRim.rgb*uEdgeRim.a*fr*(0.2+sf.alb*2.0);
          outgoingLight += sf.alb*sf.sss*(uSunCol*(0.3+pow(clamp(dot(-V,uSunDir),0.0,1.0),3.0)) + sf.emit); }
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'p1-' + key + BUDGET.pom[1];
  }
  m.uniforms = uniforms;
  return m;
}

// A box with chamfered edges, so that its outline and highlights are not razor sharp.
export function bevelBox(w, h, d, c = Math.min(w, h, d) * 0.08) {
  const S = [w / 2, h / 2, d / 2], P = [], N = [];
  const tri = (a, b, e) => {
    const u = a.p.map((v, i) => b.p[i] - v), v = a.p.map((x, i) => e.p[i] - x), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const out = [0, 1, 2].reduce((s, i) => s + n[i] * (a.n[i] + b.n[i] + e.n[i]), 0) > 0;
    for (const q of out ? [a, b, e] : [a, e, b]) { P.push(...q.p); N.push(...q.n); }
  };
  const quad = (a, b, e, f) => { tri(a, b, e); tri(a, e, f); };
  // corner vertex of signs sg lying on the face of axis ax
  const V = (sg, ax) => ({ p: [0, 1, 2].map(i => sg[i] * (i === ax ? S[i] : S[i] - c)), n: [0, 1, 2].map(i => (i === ax ? sg[i] : 0)) });
  const sg = (ax, s, i, a, j, b) => { const o = [0, 0, 0]; o[ax] = s; o[i] = a; o[j] = b; return o; };
  for (let ax = 0; ax < 3; ax++) {
    const i = (ax + 1) % 3, j = (ax + 2) % 3;
    for (const s of [-1, 1]) {
      quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => V(sg(ax, s, i, a, j, b), ax)));
      for (const t of [-1, 1]) quad(V(sg(ax, s, i, t, j, -1), ax), V(sg(ax, s, i, t, j, 1), ax), V(sg(ax, s, i, t, j, 1), i), V(sg(ax, s, i, t, j, -1), i));
    }
  }
  for (let k = 0; k < 8; k++) { const s = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1]; tri(V(s, 0), V(s, 1), V(s, 2)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeBoundingSphere();
  return g;
}

// A plain lit solid that also glows. `set(color, k)` changes both.
export function solid(color = '#ffffff', k = 1, { rough = 0.3, metal = 0.6, flat = false } = {}) {
  const m = LITE.on ? new THREE.MeshBasicMaterial({ fog: false }) : new THREE.MeshStandardMaterial({ roughness: rough, metalness: metal, flatShading: flat });
  if (!LITE.on) finish(m, 0);
  m.set = (c, g = k) => { if (LITE.on) m.color.set(c).multiplyScalar(g); else { m.color.set(c); m.emissive.set(c).multiplyScalar(g * 0.7); } return m; };
  return m.set(color, k);
}
// The same for instanced meshes, whose glow follows each instance's colour.
export function solidMany({ rough = 0.3, metal = 0.5, glow = 0.8, flat = false } = {}) {
  if (LITE.on) return new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(glow * 1.3), fog: false });
  const m = new THREE.MeshStandardMaterial({ roughness: rough, metalness: metal, flatShading: flat });
  return finish(m, glow);
}
// Smudged gloss, a rim of light, and light scattering through the body.
function finish(m, glow) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uEdgeRim: G.uEdgeRim, uWear: G.uWear, uNoise: U.uNoise });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform vec4 uEdgeRim; uniform sampler2D uWear;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n{ vec3 w = texture2D(uWear, vO.xy*0.9+vO.z*0.6).rgb; roughnessFactor = clamp(roughnessFactor+(w.r-0.5)*0.2+w.g*0.2, 0.05, 1.0); }')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb*${glow.toFixed(2)};`)
      .replace('#include <opaque_fragment>', `{ float nv = clamp(dot(normal, normalize(vViewPosition)),0.0,1.0); float fr = pow(1.0-nv,3.0);
        outgoingLight += (uEdgeRim.rgb*uEdgeRim.a + diffuseColor.rgb*0.3)*fr + totalEmissiveRadiance*nv*nv*0.25; }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'p1-solid' + glow;
  return m;
}
