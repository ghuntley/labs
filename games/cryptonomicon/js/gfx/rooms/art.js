// Pictures from the interior atlases: paintings, carpets, maps, papers, screens and panels.
// Each page loads the first time a set uses it, and pages left unused are released.
import * as THREE from '../three.js';
import { patch, imageTex, quality, track } from '../materials.js';
import { light, glf } from '../lighting.js';
import { loadImage, forget } from '../assets.js';
import { T } from '../../../core/tuning.js';
import { ATLAS } from './atlas.js';
import { budget } from './budget.js';

const pages = new Map(); let gen = 0;
const flat = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
let BLANK, ROUGH;
const live = () => typeof document !== 'undefined';

export const has = n => n in ATLAS;
export const aspect = n => ATLAS[n]?.[5] ?? 1;

function page(name) {
  const px = budget().atlas, key = name + px;
  let p = pages.get(key);
  if (!p) {
    BLANK ||= flat(110, 100, 90); ROUGH ||= flat(160, 160, 160);
    p = { name, px, c: { value: BLANK }, r: { value: ROUGH }, mats: {}, used: gen };
    pages.set(key, p);
    if (live()) {
      const base = `ext/rooms/${name}`;
      p.job = track(Promise.all([loadImage(`${base}.webp`, px), loadImage(`${base}_r.webp`, 512)]).then(([c, r]) => {
        forget(`${base}.webp`); forget(`${base}_r.webp`);
        if (p.dead) return;
        p.c.value = imageTex(c, { repeat: false }); p.r.value = imageTex(r, { srgb: false, repeat: false });
      }).catch(e => { pages.delete(key); throw e; }));
    }
  }
  p.used = gen;
  return p;
}
export const preload = (...names) => names.forEach(page);
// Called as each set starts: drop pages that have sat idle.
export function sweep() {
  gen++;
  const idle = [...pages.entries()].filter(([, p]) => p.used < gen - 1).sort((a, b) => a[1].used - b[1].used);
  while (pages.size > budget().keep && idle.length) {
    const [k, p] = idle.shift(); p.dead = true; pages.delete(k);
    for (const u of [p.c, p.r]) if (u.value !== BLANK && u.value !== ROUGH) u.value.dispose();
    for (const m of Object.values(p.mats)) m.dispose();
  }
}

// mode: 'lit' | 'glow' (screens, glass) | 'led' (only saturated bright texels shine)
function material(p, mode) {
  if (p.mats[mode]) return p.mats[mode];
  const lite = !!quality().lite, cloth = p.name === 'weave';
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
  const gain = lite ? T.artGlowK * 0.6 : T.artGlowK;
  p.mats[mode] = patch(m, `roomsArt${mode}${cloth ? 'c' : ''}${lite ? 'l' : ''}`, sh => {
    sh.uniforms.tArt = p.c; sh.uniforms.tArtR = p.r;
    sh.vertexShader = 'varying vec2 vArt; varying vec3 vArtW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvArt = uv; vArtW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform sampler2D tArt, tArtR, tWear, uNoise; varying vec2 vArt; varying vec3 vArtW;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `vec3 art = texture2D(tArt, vArt).rgb; float artR = texture2D(tArtR, vArt).r;
        vec2 wp = vec2(vArtW.x + vArtW.z, vArtW.y + vArtW.z * 0.7);
        vec3 wr = texture2D(tWear, wp * 0.9).rgb;
        ${cloth ? 'float fib = texture2D(uNoise, wp * 7.0).b; art *= 0.86 + 0.28 * fib; art *= 0.92 + 0.16 * texture2D(uNoise, wp * 0.35).g;' : `art *= ${glf(T.artAlbedoK)};`}
        diffuseColor.rgb *= art;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(artR + (wr.r - 0.5) * 0.25 + wr.g * 0.15, 0.08, 1.0);')
      .replace('#include <emissivemap_fragment>', mode === 'glow' ? `totalEmissiveRadiance += diffuseColor.rgb * ${glf(gain)}; diffuseColor.rgb *= 0.15;`
        : mode === 'led' ? `{ float hi = max(art.r, max(art.g, art.b)), lo = min(art.r, min(art.g, art.b)); totalEmissiveRadiance += art * smoothstep(0.08, 0.35, hi - lo) * smoothstep(0.12, 0.5, hi) * ${glf(gain * 3.0)}; }` : '')
      .replace('#include <normal_fragment_maps>', lite || mode === 'glow' ? '' : `{ // brushwork, weave and creases read from the picture itself
        vec2 e = vec2(1.5 / 2048.0, 0.0);
        float h0 = dot(art, vec3(0.33)), hx = dot(texture2D(tArt, vArt + e.xy).rgb, vec3(0.33)) - h0, hy = dot(texture2D(tArt, vArt + e.yx).rgb, vec3(0.33)) - h0;
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 ux = dFdx(vArt), uy = dFdy(vArt);
        vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = sign(dot(px, r1));
        vec3 tu = (r1 * ux.x + r2 * uy.x) * det, tv = (r1 * ux.y + r2 * uy.y) * det;
        if (dot(tu, tu) > 0.0 && dot(tv, tv) > 0.0) normal = normalize(normal - (normalize(tu) * hx + normalize(tv) * hy) * ${cloth ? '1.2' : '0.5'}); }`);
    light(sh, { lean: lite, matte: cloth ? '0.8' : '' });
  });
  return m;
}

// A grid laid in the current frame of batch b. f(s, t) -> [x, y, z] with s right and t up in 0..1.
// o.sub: [s0, t0, s1, t1] part of the picture (t down). o.turn: quarter turns. o.mode, o.k, o.color.
export function sheet(b, name, f, nu = 1, nv = 1, o = {}) {
  const A = ATLAS[name]; if (!A) { console.warn('missing art', name); return; }
  const [pg, u0, v0, u1, v1] = A, sub = o.sub || [0, 0, 1, 1];
  const g = b.grp(material(page(pg), o.mode || 'lit'), 'x'), M = b.M, base = g.count;
  const col = new THREE.Color(o.color ?? 0xffffff).multiplyScalar(o.k ?? 1), e = 0.01;
  const V = (s, t) => new THREE.Vector3(...f(s, t));
  let flatN = null;
  if (nu === 1 && nv === 1 && !o.smooth) { const a = V(0, 0); flatN = V(1, 0).sub(a).cross(V(0, 1).sub(a)).normalize().transformDirection(M); }
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const s = i / nu, t = j / nv, p = V(s, t);
    let n = flatN;
    if (!n) { const du = V(Math.min(1, s + e), t).sub(V(Math.max(0, s - e), t)), dv = V(s, Math.min(1, t + e)).sub(V(s, Math.max(0, t - e))); n = du.cross(dv).normalize().transformDirection(M); }
    p.applyMatrix4(M);
    let a = s, c = 1 - t;
    if (o.uv) [a, c] = o.uv(s, t);
    if (o.turn === 1) [a, c] = [c, 1 - a]; else if (o.turn === 2) [a, c] = [1 - a, 1 - c]; else if (o.turn === 3) [a, c] = [1 - c, a];
    if (o.flip) a = 1 - a;
    a = sub[0] + (sub[2] - sub[0]) * a; c = sub[1] + (sub[3] - sub[1]) * c;
    const sh = o.shade ? o.shade(s, t) : 1;
    g.p.push(p.x, p.y, p.z); g.n.push(n.x, n.y, n.z); g.uv.push(u0 + (u1 - u0) * a, v0 + (v1 - v0) * c); g.c.push(col.r * sh, col.g * sh, col.b * sh);
    if (i < nu && j < nv) { const q = base + j * (nu + 1) + i; g.i.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); }
  }
  g.count += (nu + 1) * (nv + 1);
}
// Upright picture facing +z, centred on x, base at y.
export const pic = (b, name, w, h, x = 0, y = 0, z = 0, o = {}) => sheet(b, name, (s, t) => [x + (s - 0.5) * w, y + t * h, z], 1, 1, o);
// Picture lying flat, its top toward -z.
export const lay = (b, name, w, d, x = 0, y = 0, z = 0, o = {}) => sheet(b, name, (s, t) => [x + (s - 0.5) * w, y, z + (0.5 - t) * d], 1, 1, o);
// Round picture facing +z.
const sq = (s, t) => { const a = (s - 0.5) * 2, c = (t - 0.5) * 2; return [a * Math.sqrt(1 - c * c / 2), c * Math.sqrt(1 - a * a / 2)]; };
export const disc = (b, name, r, x, y, z, o = {}) => sheet(b, name, (s, t) => { const [a, c] = sq(s, t); return [x + a * r, y + c * r, z]; }, 6, 6, { ...o, uv: (s, t) => { const [a, c] = sq(s, t); return [0.5 + a / 2, 0.5 - c / 2]; } });
