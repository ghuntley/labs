// Sky environment and local reflection probes, prefiltered for roughness into one atlas.
// Slot 0 is the sky; the others hold probes captured from the scene or supplied as panoramas.
import * as THREE from '../../three.gl.js';
import { G, ENV_LEVELS, PROBE_BASE, PROBE_TEXELS, MAX_PROBES } from './glsl.js';
import { Pass, target, targetBytes } from './pass.js';
import { makePano, projectSH } from '../../core/hdri.js';
import { luminance } from '../../core/lighting.js';

const EQ = `
vec3 eqDir(vec2 uv){ float phi = (uv.x - 0.5) * 6.2831853, th = (uv.y - 0.5) * 3.14159265; return vec3(cos(phi) * cos(th), sin(th), sin(phi) * cos(th)); }
vec2 eqUv(vec3 d){ return vec2(atan(d.z, d.x + 1e-7) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5); }
`;
// Source panorama (mipmapped equirect) -> one GGX-filtered level.
const FILTER = EQ + `
uniform sampler2D tSrc; uniform vec4 uRect; uniform float uRough, uSrcW, uGain; uniform vec3 uTint;
float radInv(uint b){ b = (b << 16u) | (b >> 16u); b = ((b & 0x55555555u) << 1u) | ((b & 0xAAAAAAAAu) >> 1u); b = ((b & 0x33333333u) << 2u) | ((b & 0xCCCCCCCCu) >> 2u); b = ((b & 0x0F0F0F0Fu) << 4u) | ((b & 0xF0F0F0F0u) >> 4u); b = ((b & 0x00FF00FFu) << 8u) | ((b & 0xFF00FF00u) >> 8u); return float(b) * 2.3283064365386963e-10; }
void main(){
  vec2 uv = (vUv - uRect.xy) / uRect.zw; uv = vec2(fract(uv.x), clamp(uv.y, 0.0, 1.0));
  vec3 N = eqDir(uv);
  float baseLod = max(log2(uSrcW / uRect.z * 0.0 + 1.0), 0.0);
  if (uRough <= 0.0) { gl_FragColor = vec4(textureLod(tSrc, uv, 0.0).rgb * uGain * uTint, 1.0); return; }
  float a = uRough * uRough;
  vec3 up = abs(N.y) < 0.999 ? vec3(0, 1, 0) : vec3(1, 0, 0), T = normalize(cross(up, N)), B = cross(N, T);
  vec3 acc = vec3(0.0); float wsum = 0.0;
  float saTexel = 4.0 * 3.14159265 / (uSrcW * uSrcW * 0.5);
  for (int i = 0; i < SAMPLES; i++) {
    vec2 Xi = vec2((float(i) + 0.5) / float(SAMPLES), radInv(uint(i)));
    float phi = 6.2831853 * Xi.x, ct = sqrt((1.0 - Xi.y) / (1.0 + (a * a - 1.0) * Xi.y)), st = sqrt(1.0 - ct * ct);
    vec3 H = T * (cos(phi) * st) + B * (sin(phi) * st) + N * ct;
    vec3 L = reflect(-N, H); float nl = dot(N, L);
    if (nl > 0.0) {
      float d = (ct * a * a - ct) * ct + 1.0, D = a * a / (3.14159265 * d * d);
      float lod = 0.5 * log2((1.0 / (float(SAMPLES) * D * 0.25 + 1e-4)) / saTexel) + 1.0;
      acc += min(textureLod(tSrc, eqUv(L), max(lod, 0.0)).rgb, vec3(200.0)) * nl; wsum += nl;
    }
  }
  gl_FragColor = vec4(acc / max(wsum, 1e-4) * uGain * uTint, 1.0);
}`.replace('float baseLod = max(log2(uSrcW / uRect.z * 0.0 + 1.0), 0.0);', '');
const FROM_CUBE = EQ + `uniform samplerCube tCube; void main(){ vec3 c = textureLod(tCube, eqDir(vUv), 0.0).rgb; if (any(isnan(c))) c = vec3(0.0); gl_FragColor = vec4(min(c, vec3(200.0)), 1.0); }`;
const COPY = EQ + `uniform sampler2D tSrc; uniform float uFlip, uRot; void main(){ vec2 uv = vec2(fract(vUv.x + uRot), uFlip > 0.5 ? 1.0 - vUv.y : vUv.y); gl_FragColor = vec4(min(textureLod(tSrc, uv, 0.0).rgb, vec3(2000.0)), 1.0); }`;

export function panoTexture(p) {
  const n = p.width * p.height, d = new Uint16Array(n * 4), h = THREE.DataUtils.toHalfFloat, one = h(1);
  for (let j = 0; j < p.height; j++) for (let i = 0; i < p.width; i++) {
    const s = (j * p.width + i) * 3, o = ((p.height - 1 - j) * p.width + i) * 4;
    d[o] = h(Math.min(p.rgb[s], 60000)); d[o + 1] = h(Math.min(p.rgb[s + 1], 60000)); d[o + 2] = h(Math.min(p.rgb[s + 2], 60000)); d[o + 3] = one;
  }
  const t = new THREE.DataTexture(d, p.width, p.height, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export function atlasLayout(W) {
  const H = W / 2, L = [[0, 0, W, H]];
  let w = W / 2, x = W, y = 0;
  L.push([x, y, w, w / 2]); y = w / 2;
  for (let i = 2; i < ENV_LEVELS; i++) { w = Math.max(16, w / 2); if (x + w > W * 1.5) { x = W; y += w; } L.push([x, y, w, w / 2]); x += w; }
  return { L, W: W * 1.5, H };
}

export function createProbes(renderer, ctx) {
  const P = { list: [], atlas: null, sky: null, skyRef: 0.3, intensity: 1, rotation: 0, normalize: 1, max: 0 };
  let filter, fromCube, copy, cube, cubeCam, src, small, layout, W = 0;

  function ensure(width, max) {
    if (width === W && max === P.max && P.atlas) return;
    release(); W = width; P.max = Math.min(max, MAX_PROBES);
    if (!W) { ctx.U.kitEnvTex.value = ctx.blank.black; return; }
    layout = atlasLayout(W);
    P.atlas = target(layout.W, layout.H * (P.max + 1), { name: 'env' });
    const L = ctx.U.kitEnvL.value;
    layout.L.forEach(([x, y, w, h], i) => { const g = 1; L.set([(x + g) / layout.W, (y + g) / P.atlas.height, (w - 2 * g) / layout.W, (h - 2 * g) / P.atlas.height], i * 4); });
    filter ||= new Pass(FILTER, { tSrc: null, uRect: new THREE.Vector4(), uRough: 0, uSrcW: 256, uGain: 1, uTint: new THREE.Vector3(1, 1, 1) }, { defines: { SAMPLES: 48 }, name: 'kit:envfilter' });
    fromCube ||= new Pass(FROM_CUBE, { tCube: null }); copy ||= new Pass(COPY, { tSrc: null, uFlip: 0, uRot: 0 });
    src = target(W, W / 2, { mips: true, wrap: THREE.RepeatWrapping, name: 'envsrc' });
    small = target(32, 16, { type: THREE.FloatType, name: 'envsmall' });
    ctx.U.kitEnvTex.value = P.atlas.texture;
    for (const p of P.list) p.ready = false;
    P.skyDirty = true;
  }
  function release() { P.atlas?.dispose(); src?.dispose(); small?.dispose(); cube?.dispose(); P.atlas = src = small = cube = null; }

  function write(slot, tex, gain = 1, tint = [1, 1, 1]) {
    const prev = renderer.getRenderTarget();
    filter.set('tSrc', tex).set('uSrcW', tex.image?.width || W).set('uGain', gain); filter.u.uTint.value.fromArray(tint);
    layout.L.forEach(([x, y, w, h], i) => {
      filter.u.uRect.value.set(1 / w, 1 / h, (w - 2) / w, (h - 2) / h);
      filter.set('uRough', i / (ENV_LEVELS - 1));
      filter.render(renderer, P.atlas, [x, y + slot * layout.H, w, h]);
    });
    renderer.setRenderTarget(prev);
  }
  function toSrc(tex, rot = 0) {
    const prev = renderer.getRenderTarget();
    if (tex.isCubeTexture || tex.isWebGLCubeRenderTarget || tex.mapping === THREE.CubeReflectionMapping || tex.mapping === THREE.CubeRefractionMapping) fromCube.set('tCube', tex.isRenderTarget ? tex.texture : tex).render(renderer, src);
    else copy.set('tSrc', tex).set('uFlip', tex.userData?.kitTopDown || (tex.flipY === false && !tex.isDataTexture && !tex.isRenderTargetTexture) ? 1 : 0).set('uRot', rot / (2 * Math.PI)).render(renderer, src);
    renderer.setRenderTarget(prev);
    return src.texture;
  }
  // Reads the current source back at 32x16 for harmonics and normalisation.
  function readSrc() {
    const prev = renderer.getRenderTarget();
    filter.set('tSrc', src.texture).set('uSrcW', W).set('uGain', 1).set('uRough', 0.25); filter.u.uTint.value.set(1, 1, 1); filter.u.uRect.value.set(0, 0, 1, 1);
    filter.render(renderer, small);
    const buf = new Float32Array(32 * 16 * 4); renderer.readRenderTargetPixels(small, 0, 0, 32, 16, buf);
    renderer.setRenderTarget(prev);
    const p = makePano(32, 16);
    for (let j = 0; j < 16; j++) for (let i = 0; i < 32; i++) for (let c = 0; c < 3; c++) p.rgb[((15 - j) * 32 + i) * 3 + c] = buf[(j * 32 + i) * 4 + c];
    return p;
  }
  const refOf = sh => luminance(sh[0], sh[1], sh[2]) / Math.PI;

  Object.assign(P, {
    configure: ensure,
    // Reads any equirect or cube texture into a small CPU panorama.
    measure(tex) { if (!P.atlas) return null; toSrc(tex); return readSrc(); },
    setSky({ pano, texture, gain = 1, tint = [1, 1, 1], sh }) {
      P.sky?.tex?.dispose();
      P.sky = { pano, texture, gain, tint, tex: pano && P.atlas ? panoTexture(pano) : null };
      if (sh) P.skyRef = refOf(sh);
      P.skyDirty = true; P.flushSky();
    },
    flushSky() {
      if (!P.atlas || !P.sky || !P.skyDirty) return; P.skyDirty = false;
      const s = P.sky;
      if (s.pano) { s.tex ||= panoTexture(s.pano); write(0, s.tex, s.gain, s.tint); } else if (s.texture) write(0, toSrc(s.texture), s.gain, s.tint);
    },
    add(desc, owner) {
      const p = { ...desc, owner, ready: false, slot: -1, ref: 0.2, enabled: true, refresh() { p.ready = false; }, remove() { const i = P.list.indexOf(p); if (i >= 0) P.list.splice(i, 1); for (const q of P.list) q.ready = false; } };
      p.dispose = p.remove; P.list.push(p); return p;
    },
    clear(owner) { P.list = owner === undefined ? [] : P.list.filter(p => p.owner !== owner); for (const q of P.list) q.ready = false; },
    pending: () => !!P.atlas && P.list.length > 0 && P.live().some((p, i) => !p.ready || p.slot !== i + 1),
    // draw(cubeCamera) renders the scene for capture.
    capture(draw, limit = 99) {
      if (!P.atlas) return 0; let n = 0;
      const live = P.live();
      live.forEach((p, i) => {
        if (p.slot !== i + 1) { p.slot = i + 1; p.ready = false; }
        if (p.ready || n >= limit) return; n++;
        if (p.data) { const t = panoTexture(p.data); write(p.slot, t); t.dispose(); p.sh = projectSH(p.data); }
        else if (p.texture) { write(p.slot, toSrc(p.texture)); p.sh = projectSH(readSrc()); }
        else {
          if (!cube) { cube = new THREE.WebGLCubeRenderTarget(Math.max(32, W / 2), { type: THREE.HalfFloatType, generateMipmaps: false }); cubeCam = new THREE.CubeCamera(0.05, 500, cube); }
          cubeCam.position.fromArray(p.pos); cubeCam.updateMatrixWorld(true);
          draw(cubeCam, p);
          write(p.slot, toSrc(cube.texture)); p.sh = projectSH(readSrc());
        }
        p.ref = refOf(p.sh); p.ready = true;
      });
      return n;
    },
    live() {
      const vol = p => (p.box ? (p.box[3] - p.box[0]) * (p.box[4] - p.box[1]) * (p.box[5] - p.box[2]) : 1e9);
      return P.list.filter(p => p.enabled).sort((a, b) => b.priority - a.priority || vol(a) - vol(b)).slice(0, P.max);
    },
    upload(refAt) {
      let n = 0;
      if (P.atlas) for (const p of P.live()) {
        if (!p.ready) continue;
        const o = PROBE_BASE + n * PROBE_TEXELS, b = p.box || [p.pos[0] - p.radius, p.pos[1] - p.radius, p.pos[2] - p.radius, p.pos[0] + p.radius, p.pos[1] + p.radius, p.pos[2] + p.radius];
        const ref = (refAt && refAt(p.pos)) || p.ref;
        ctx.put(o, p.pos[0], p.pos[1], p.pos[2], p.slot);
        ctx.put(o + 1, b[0], b[1], b[2], p.blend);
        ctx.put(o + 2, b[3], b[4], b[5], p.project ? 1 : 0);
        ctx.put(o + 3, p.intensity * P.intensity, ref, p.box ? 0 : 1, p.radius);
        n++;
      }
      ctx.set(G.ENV, P.intensity, n, P.rotation, ENV_LEVELS - 1);
      ctx.set(G.ENV2, P.atlas ? layout.H / P.atlas.height : 1, P.normalize, P.skyRef, P.atlas ? 1 : 0);
      if (n || P.lastN) ctx.dirty = true; P.lastN = n;
    },
    bytes: () => targetBytes(P.atlas) + targetBytes(src) + targetBytes(cube),
    reset() { const w = W, m = P.max; P.atlas = src = small = cube = null; W = -1; if (P.sky) P.sky.tex = null; ensure(w, m); },
    dispose() { release(); P.sky?.tex?.dispose(); filter?.dispose(); fromCube?.dispose(); copy?.dispose(); },
  });
  return P;
}
