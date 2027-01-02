// Custom texture sets, and stand-ins for glass and emissive surfaces.
import * as THREE from '../../three.gl.js';
import { rgb } from '../params.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FS = `
varying vec2 vUv;
uniform sampler2D tN, tO, tR, tM, tA, tH;
uniform vec4 has, k;   // has: normal, orm, rough, metal | k: ao, height, roughness, metalness
uniform float flip, mode, metalOut;
void main(){
  vec2 uv = vUv;
  vec3 orm = has.y > 0.5 ? texture2D(tO, uv).rgb : vec3(1.0, k.z, k.w);
  float ao = k.x > 0.5 ? texture2D(tA, uv).r : orm.r;
  float ro = has.z > 0.5 ? texture2D(tR, uv).g : orm.g;
  float me = has.w > 0.5 ? texture2D(tM, uv).b : orm.b;
  if (has.y > 0.5 || has.z > 0.5) ro *= k.z;
  if (has.y > 0.5 || has.w > 0.5) me *= k.w;
  if (mode < 0.5) {
    vec2 n = has.x > 0.5 ? texture2D(tN, uv).xy * 2.0 - 1.0 : vec2(0.0);
    n.y *= flip;
    gl_FragColor = vec4(n * 0.5 + 0.5, ro, 1.0);
  } else {
    float h = k.y > 0.5 ? texture2D(tH, uv).r : 0.5;
    gl_FragColor = vec4(h, ao, me * metalOut, 1.0);
  }
}`;

let quad = null;
const white = () => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; };

// Repacks glTF-style maps into the kit layout on the GPU.
export function repack(engine, p, info) {
  const r = engine.renderer, out = { a: p.map || white(), own: [] };
  if (!p.map) out.own.push(out.a);
  const src = [p.normalMap, p.ormMap, p.roughnessMap, p.metalnessMap, p.aoMap, p.heightMap || p.displacementMap];
  const any = src.find(t => t?.isTexture) || p.map;
  const flipped = !!any?.flipY;
  // Our lookups assume v runs down the image; with v running up, the green axis of the normal turns over.
  if (!r?.isWebGLRenderer) { out.dispose = () => out.own.forEach(t => t.dispose()); return out; }
  if (!quad) {
    const U = {}; for (const n of ['tN', 'tO', 'tR', 'tM', 'tA', 'tH']) U[n] = { value: null };
    Object.assign(U, { has: { value: new THREE.Vector4() }, k: { value: new THREE.Vector4() }, flip: { value: 1 }, mode: { value: 0 }, metalOut: { value: 1 } });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U, depthTest: false, depthWrite: false }));
    m.frustumCulled = false; m.material.userData.kitSkip = true;
    quad = { m, U, cam: new THREE.Camera(), blank: white() };
  }
  const { U } = quad, has = src.map(t => (t?.isTexture ? 1 : 0));
  ['tN', 'tO', 'tR', 'tM', 'tA', 'tH'].forEach((n, i) => { U[n].value = has[i] ? src[i] : quad.blank; });
  U.has.value.set(has[0], has[1], has[2], has[3]);
  U.k.value.set(has[4], has[5], p.roughness ?? p.rough ?? (has[1] || has[2] ? 1 : 0.6), p.metalness ?? p.metal ?? (has[1] || has[3] ? 1 : 0));
  U.flip.value = flipped ? -1 : 1; U.metalOut.value = info.aux === 'metal' ? 1 : 0;
  const img = any?.image, cap = 2048;
  const w = Math.min(cap, img?.width || 4), h = Math.min(cap, img?.height || 4);
  const prev = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
  ['n', 'h'].forEach((key, i) => {
    const rt = new THREE.WebGLRenderTarget(w, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false });
    rt.texture.anisotropy = 4;
    U.mode.value = i;
    r.setRenderTarget(rt); r.render(quad.m, quad.cam);
    out[key] = rt.texture; out.own.push(rt);
  });
  r.setRenderTarget(prev); r.autoClear = ac;
  out.dispose = () => out.own.forEach(t => t.dispose());
  return out;
}

const handle = (m, kit) => { Object.defineProperty(m.userData, 'kit', { value: { setLight() { return kit; }, setBake() { return kit; }, dispose: () => m.dispose(), ...kit }, enumerable: false, configurable: true, writable: true }); return m; };
const lit = (ctx, params) => (typeof ctx.engine.impl?.lit === 'function' ? ctx.engine.impl.lit(params, {}) : new THREE.MeshStandardMaterial(params));

export function glass(ctx, sh, ad, p) {
  const c = rgb(p.tint ?? p.color, [0.9, 0.95, 0.95]), inside = !!p.interior;
  const rough = p.rough ?? p.roughness ?? (p.frost ? 0.1 + p.frost * 0.5 : 0.05);
  const m = lit(ctx, { color: new THREE.Color(...(inside ? c.map(v => v * 0.15) : c)), roughness: rough, metalness: inside ? 0.6 : 0.3,
    transparent: !inside, opacity: inside ? 1 : p.opacity ?? 0.2, depthWrite: inside, side: p.side === 'double' ? THREE.DoubleSide : THREE.FrontSide });
  const prev = m.userData.kit || {};
  return handle(m, { ...prev, set(n, v) { if (n === 'opacity') m.opacity = v; else if (n === 'rough') m.roughness = v; else if (n === 'tint') m.color.setRGB(...rgb(v)); else prev.set?.(n, v); return m.userData.kit; },
    get: n => (n === 'rough' ? m.roughness : n in p ? p[n] : m[n]) });
}

export function emissive(ctx, sh, ad, p, lamps) {
  let c = rgb(typeof p.color === 'number' && p.color < 64 ? [1, 1, 1] : p.color ?? p.emissive), k = p.intensity ?? p.emissiveIntensity ?? 3;
  const map = p.map || p.emissiveMap || null, side = p.side === 'double' ? THREE.DoubleSide : THREE.FrontSide;
  // vertex-coloured signs are drawn unlit, since three.js multiplies vertex colours into albedo only
  const m = p.vertexColors ? new THREE.MeshBasicMaterial({ vertexColors: true, map, side })
    : lit(ctx, { color: new THREE.Color(0, 0, 0), emissive: new THREE.Color(...c), emissiveIntensity: k, emissiveMap: map, roughness: 0.4, metalness: 0, side });
  const prev = m.userData.kit || {};
  const sync = () => {
    const g = k * (ctx.g?.emissive ?? 1);
    if (m.isMeshBasicMaterial) m.color.setRGB(c[0] * g, c[1] * g, c[2] * g); else { m.emissive.setRGB(...c); m.emissiveIntensity = g; }
    m.userData.emit = c.map(v => v * k);
  };
  sync();
  if (lamps) { lamps.add(sync); m.addEventListener('dispose', () => lamps.delete(sync)); }
  return handle(m, { ...prev, set(n, v) { if (n === 'intensity' || n === 'emissiveIntensity') k = v; else if (n === 'color' || n === 'emissive') c = rgb(v); else prev.set?.(n, v); sync(); return m.userData.kit; },
    get: n => (n === 'intensity' ? k : n === 'color' ? c : p[n]) });
}
