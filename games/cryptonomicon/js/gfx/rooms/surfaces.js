// Scanned interior surfaces. Each one borrows the engine's surface shader, so relief,
// wear and lighting stay the same, and swaps in maps of its own that load on first use.
import * as THREE from '../three.js';
import { surf, imageTex, quality, track } from '../materials.js';
import { loadImage, forget } from '../assets.js';
import { T } from '../../../core/tuning.js';
import { SURFS } from './surfs.js';
import { budget } from './budget.js';

const lum = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
const flat = (r, g, b, srgb) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
let FLATN, FLATH;
const maps = new Map(), specs = new Map(); let gen = 0;

// A surface spec for the batch. o.color tints, o.alb sets the mean reflectance,
// o.scale the metres per repeat; the rest goes to the engine's surface options.
export function F(name, o = {}) {
  const key = name + JSON.stringify(o);
  if (specs.has(key)) return specs.get(key);
  const s = SURFS[name]; if (!s) throw new Error(`no surface ${name}`);
  const c = new THREE.Color(o.color ?? 0xffffff), alb = o.alb ?? lum(s.avg);
  // the engine reads this spec for bounced light; the batch reads `room`
  const spec = [s.kind, { color: o.color ?? 0xffffff, alb: alb / Math.max(lum([c.r, c.g, c.b]), 1e-3), desat: o.color !== undefined ? 1 : 0 }];
  spec.room = { name, o, key, scale: o.scale || s.scale };
  specs.set(key, spec);
  return spec;
}

function load(name) {
  const px = budget().surf, key = name + px;
  let t = maps.get(key);
  if (!t) {
    FLATN ||= flat(128, 128, 200); FLATH ||= flat(255, 255, 128);
    const s = SURFS[name], toS = v => Math.round(255 * Math.pow(v, 1 / 2.2));
    t = { c: flat(...s.avg.map(toS), true), n: FLATN, h: { value: FLATH }, mats: new Map(), used: gen };
    maps.set(key, t);
    if (typeof document !== 'undefined') {
      const base = `ext/rooms/mat/${name}`, files = [`${base}.webp`, `${base}_n.webp`, `${base}_h.webp`];
      track(Promise.all(files.map((f, i) => loadImage(f, i ? Math.max(128, px / 2) : px))).then(([c, n, h]) => {
        files.forEach(forget);
        if (t.dead) return;
        t.c.dispose(); t.c = imageTex(c); t.n = imageTex(n, { srgb: false }); t.h.value = imageTex(h, { srgb: false });
        for (const m of t.mats.values()) { m.map = t.c; m.normalMap = t.n; }
      }).catch(e => { maps.delete(key); throw e; }));
    }
  }
  t.used = gen;
  return t;
}
export const preload = names => names.forEach(load);
export function sweepSurfaces() {
  gen++;
  const idle = [...maps.entries()].filter(([, t]) => t.used < gen - 1).sort((a, b) => a[1].used - b[1].used);
  while (maps.size > budget().keep * 2 && idle.length) {
    const [k, t] = idle.shift(); t.dead = true; maps.delete(k);
    t.c.dispose(); if (t.n !== FLATN) { t.n.dispose(); t.h.value.dispose(); }
    for (const m of t.mats.values()) m.dispose();
  }
}

export function surfaceMat({ name, o, key }) {
  const t = load(name), q = quality(), k = `${key}|${q.pom}|${q.detail}|${q.lite ? 1 : 0}`;
  if (t.mats.has(k)) return t.mats.get(k);
  const s = SURFS[name], metal = o.metal ?? s.metal ?? 0;
  const base = surf(s.kind, { relief: o.relief ?? s.depth, seam: o.seam ?? 0, metal, grime: o.grime ?? 0.03, macro: o.macro ?? 0.08, desat: o.desat ?? 0, age: o.age ?? 0.3, wear: o.wear ?? 0.4, rough: o.rough ?? 1, bump: o.bump ?? 1, side: o.side });
  const m = base.clone();
  const c = new THREE.Color(o.color ?? 0xffffff);
  if (o.alb) c.multiplyScalar(o.alb / Math.max(lum(s.avg) * lum([c.r, c.g, c.b]), 1e-3));
  if (o.gain) c.multiplyScalar(o.gain);
  m.color.copy(c); m.map = t.c; m.normalMap = t.n; m.roughness = o.rough ?? 1; m.metalness = metal;
  m.userData.surf = { ...base.userData.surf, room: name };
  const matte = o.matte ?? s.matte;
  m.onBeforeCompile = (sh, r) => {
    base.onBeforeCompile(sh, r);
    sh.uniforms.tRelief = t.h;
    sh.uniforms.uFin = { value: new THREE.Vector2(matte ?? sh.uniforms.uFin.value.x, 0) };
    const a = sh.uniforms.uAge.value.clone(); a.w *= o.scuff ?? T.surfScuffK; sh.uniforms.uAge = { value: a };
  };
  m.customProgramCacheKey = base.customProgramCacheKey;
  t.mats.set(k, m);
  return m;
}

// Lets a batch take these specs wherever it takes the engine's.
export function adopt(b) {
  if (b.adopted) return b;
  b.adopted = true;
  const piece = b.piece.bind(b), proj = b.proj.bind(b), cyl = b.cyl.bind(b), prism = b.prism.bind(b), add = b.add.bind(b);
  const sc = mat => mat.room.scale;
  b.piece = (mat, o, M, ao) => {
    if (!mat?.room) return piece(mat, o, M, ao);
    const P = piece(surfaceMat(mat.room), o.scale ? o : { ...o, scale: sc(mat) }, M, ao);
    P.mat = mat; P.asp = SURFS[mat.room.name].asp; return P;
  };
  b.proj = (P, v, n, out) => { proj(P, v, n, out); if (P.asp) out[1] *= P.asp; return out; };
  b.cyl = (mat, r, h, x, y, z, o = {}) => (mat?.room ? cyl(surfaceMat(mat.room), r, h, x, y, z, { scale: sc(mat), ...o }) : cyl(mat, r, h, x, y, z, o));
  b.prism = (mat, pts, d, x, y, z, o = {}) => (mat?.room ? prism(surfaceMat(mat.room), pts, d, x, y, z, { scale: sc(mat), ...o }) : prism(mat, pts, d, x, y, z, o));
  b.add = (geo, mat, o = {}, shape) => {
    if (mat?.room && o.uv === 'keep' && o.metres) { const k = 1 / sc(mat); o = { ...o, rep: [k, k * (SURFS[mat.room.name].asp || 1)] }; }
    return add(geo, mat, o, shape);
  };
  return b;
}
