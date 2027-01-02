import * as THREE from '../../../vendor/three.module.min.js';
import { stage } from '../view/set.js';
import { texMaterial } from '../view/kit.js';
import { crowd, crowdLod } from '../view/crowd.js';
import { trimFigures } from '../view/lod.js';
import { lanes, ground, BLOCKS, BOOTH, KERB } from '../lib/city-crowd.js';
import { cityPlan, bakeShade, inset, PITCH, N, SUN, SUN_ROOF } from '../lib/city-plan.js';
import { rng } from '../../../core/util.js';

const SCALE = { fac1: 14, fac2: 24, fac3: 14, fac4: 12, far1: 14, far3: 14, far4: 12, asphalt: 8, pave: 6, plant: 6, trim: 8, tank: 4, sprawl: 640 };
const WARM = [[1, 0.97, 0.92], [1.02, 0.95, 0.86], [0.94, 0.96, 0.97], [1.04, 0.96, 0.9], [0.95, 0.97, 0.93]];

// Accumulates prisms into one geometry per material.
function batch() {
  const B = {};
  const get = m => (B[m] ||= { p: [], n: [], u: [], c: [], i: [] });
  const vert = (b, x, y, z, nx, ny, nz, u, v, t, h) => { b.p.push(x, y, z); b.n.push(nx, ny, nz); b.u.push(u, v); b.c.push(t * h[0], t * h[1], t * h[2]); };
  const W = [1, 1, 1];
  return {
    B,
    top(m, x0, z0, x1, z1, y, t = 1) {
      const b = get(m), o = b.p.length / 3, s = SCALE[m] || 10;
      for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]) vert(b, x, y, z, 0, 1, 0, x / s, z / s, t, W);
      b.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
    },
    walls(m, poly, y0, y1, t, t0 = t, hue = W, round = null, inward = false) {
      const b = get(m), s = SCALE[m] || 10; let u = Math.abs(poly[0][0] * 7.3 + poly[0][1] * 3.1) % 50;
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], c = poly[(k + 1) % poly.length], ex = c[0] - a[0], ez = c[1] - a[1], l = Math.hypot(ex, ez); if (l < 0.01) continue;
        let nx = ez / l, nz = -ex / l; if (inward) { nx = -nx; nz = -nz; }
        const na = round ? [(a[0] - round[0]) / round[2], (a[1] - round[1]) / round[2]] : [nx, nz], nc = round ? [(c[0] - round[0]) / round[2], (c[1] - round[1]) / round[2]] : [nx, nz];
        const o = b.p.length / 3, u0 = u / s, u1 = (u + l) / s;
        vert(b, c[0], y0, c[1], nc[0], 0, nc[1], u1, -y0 / s, t0, hue); vert(b, a[0], y0, a[1], na[0], 0, na[1], u0, -y0 / s, t0, hue);
        vert(b, a[0], y1, a[1], na[0], 0, na[1], u0, -y1 / s, t, hue); vert(b, c[0], y1, c[1], nc[0], 0, nc[1], u1, -y1 / s, t, hue);
        if (inward) b.i.push(o, o + 2, o + 1, o, o + 3, o + 2); else b.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
        u += l;
      }
    },
    // roof mapped onto one tile of the atlas, aligned with the longest edge
    cap(m, poly, y, t, hue = W, tile = -1) {
      const b = get(m), o = b.p.length / 3;
      let ax = 1, az = 0, best = 0;
      for (let k = 0; k < poly.length; k++) { const a = poly[k], c = poly[(k + 1) % poly.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > best) { best = l; ax = (c[0] - a[0]) / l; az = (c[1] - a[1]) / l; } }
      const L = poly.map(([x, z]) => [x * ax + z * az, -x * az + z * ax]);
      let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; for (const [u, v] of L) { u0 = Math.min(u0, u); v0 = Math.min(v0, v); u1 = Math.max(u1, u); v1 = Math.max(v1, v); }
      const s = SCALE[m] || 10, tu = (tile % 4) / 4, tv = Math.floor(tile / 4) / 4, e = 0.004;
      poly.forEach(([x, z], k) => {
        const [u, v] = L[k];
        if (tile >= 0) vert(b, x, y, z, 0, 1, 0, tu + e + ((u - u0) / (u1 - u0)) * (0.25 - 2 * e), tv + e + ((v - v0) / (v1 - v0)) * (0.25 - 2 * e), t, hue);
        else vert(b, x, y, z, 0, 1, 0, u / s, v / s, t, hue);
      });
      for (let k = 1; k < poly.length - 1; k++) b.i.push(o, o + k + 1, o + k);
    },
    prism(m, poly, y0, y1, t, t0 = t, hue = W, round = null) { this.walls(m, poly, y0, y1, t, t0, hue, round); this.cap(m, poly, y1, t * 1.1, hue); },
    // parapet around a roof
    rim(poly, y, t, hue, round) {
      const inner = inset(poly, 0.5), outer = inset(poly, -0.25); if (!inner || !outer || inner.length !== outer.length) return;
      const h = y + 1.1; poly = outer;
      this.walls('trim', poly, y - 0.8, h, t, t, hue, round && [round[0], round[1], round[2] + 0.25]); this.walls('trim', inner, y, h, t * 0.7, t * 0.7, hue, null, true);
      const b = get('trim');
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], c = poly[(k + 1) % poly.length], d = inner[(k + 1) % poly.length], f = inner[k], o = b.p.length / 3;
        for (const [x, z] of [a, f, d, c]) vert(b, x, h, z, 0, 1, 0, x / 8, z / 8, t * 1.3, hue);
        b.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
    },
  };
}

// Scale the sun by cSun. The renderer carries this statement over to its own sun.
export const sunless = chunk => chunk.replace('getDirectionalLightInfo( directionalLight, directLight );', '$& directLight.color *= cSun;');

// Apply the baked city shade to a lit material, so towers cast long shadows on every quality tier.
function shader(bake) {
  const tex = new THREE.DataTexture(bake.data, bake.n, bake.n, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const U = { cityShade: { value: tex }, cityBox: { value: new THREE.Vector4(bake.ext, 1 / (2 * bake.ext), (2 * bake.ext) / bake.n, 1) } };
  const done = new Map();
  const apply = src => {
    if (!src?.isMeshStandardMaterial || src.transparent) return src;
    if (done.has(src)) return done.get(src);
    const m = src.clone(), leaf = src.userData?.tex === 'leaves'; m.userData = { ...src.userData };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D cityShade; uniform vec4 cityBox;')
        .replace('#include <lights_fragment_begin>', `
vec3 cW = cameraPosition + transpose(mat3(viewMatrix)) * (-vViewPosition);
vec3 cN = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
vec2 cUv = (cW.xz + cN.xz * cityBox.z * 1.3 + cityBox.x) * cityBox.y;
vec3 cS = texture2D(cityShade, cUv).rgb;
float cIn = step(max(abs(cUv.x - 0.5), abs(cUv.y - 0.5)), 0.5);
float cSun = mix(1.0, 0.12 + 0.88 * smoothstep(-1.2, 1.8, cW.y - cS.r * 320.0 + 1.6), cIn * cityBox.w);
float cAo = mix(1.0, clamp(1.0 - max(cS.g * 160.0 - cW.y, 0.0) / 60.0, 0.5, 1.0) * clamp(1.0 - max(cS.b * 160.0 - cW.y, 0.0) / 25.0, 0.65, 1.0), cIn);
` + sunless(THREE.ShaderChunk.lights_fragment_begin))
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
reflectedLight.indirectDiffuse *= cAo;
#if defined( USE_ENVMAP ) && defined( STANDARD )
reflectedLight.indirectSpecular *= cAo * cAo;
#endif` + (leaf ? `
// leaves scatter light through the crown and have next to no sheen
reflectedLight.directSpecular *= 0.15; reflectedLight.indirectSpecular *= 0.3;
reflectedLight.indirectDiffuse *= 1.2 + 0.3 * cSun;` : ''));
    };
    m.customProgramCacheKey = () => (leaf ? 'fin-city-leaf' : 'fin-city-shade');
    done.set(src, m); return m;
  };
  return { apply, U, dispose() { tex.dispose(); for (const m of done.values()) m.dispose(); } };
}

export async function build(ctx) {
  const { R, root, q, variant } = ctx, sun = variant === 'roof' ? SUN_ROOF : SUN;
  const S = await stage(ctx, 'city', {
    env: { env: 0.3, hemi: 0.9, sky: 0xd0dce0, ground: 0x504a40, fog: [0xb8bcb4, 0.0007], sun: { dir: sun, color: 0xfff0d8, intensity: 3.4, at: [0, 0, 0], r: 90 } },
    sky: { top: 0x6c88a4, hor: 0xd0d0c4, low: 0x8a8880, sun, cloud: 0.6 },
  });
  const plan = cityPlan(), E = PITCH * N, G = batch(), r = rng(5);
  const shade = shader(bakeShade(plan, sun, q.detail > 1 ? 1024 : 640));
  S.M.root.traverse(n => { if (n.isMesh && !Array.isArray(n.material) && !n.material.userData?.mx && !n.material.name.startsWith('glow_')) n.material = shade.apply(n.material); });
  // foliage is shaded by its own normals; shadow maps on the cards only muddy it
  S.M.node('leaves')?.traverse(n => { if (n.isMesh) n.receiveShadow = false; });

  const glass = S.M.glow.glass_glass; if (glass) glass.opacity = 0.08;
  const detail = q.detail > 0;
  for (const m of plan) {
    const y0 = m.b[1], y1 = m.b[4], hue = WARM[(m.roof + Math.floor(m.rt * 10)) % WARM.length];
    if (m.deco) { if (detail || m.b[3] - m.b[0] > 6) G.prism(m.mat, m.poly, y0, y1, m.tone, m.tone * 0.8, WARM[0], m.round); continue; }
    G.walls(m.mat, m.poly, y0, y1, m.tone, m.top ? m.tone * 0.9 : m.tone * 0.6, hue, m.round);
    G.cap('roofs', m.poly, y1, m.rt, hue, m.roof);
    if (!m.far && detail) {
      G.rim(m.poly, y1, m.tone * 0.95, hue, m.round);
      if (!m.top) { const o = inset(m.poly, -0.3); if (o) G.walls('trim', o, 0, 5, m.tone * 0.45, m.tone * 0.35, hue, m.round && [m.round[0], m.round[1], m.round[2] + 0.3]); }
      if (m.tall && !m.round) { const o = inset(m.poly, -0.35); if (o) for (let y = y0 + 24; y < y1 - 8; y += 28) G.walls('trim', o, y, y + 1.2, m.tone, m.tone, hue); }
    }
  }
  // streets and pavements
  G.top('asphalt', -E, -E, E, E, -0.05, 0.8);
  for (const [x0, z0, x1, z1] of plan.blocks) G.top('pave', x0 - 2.5, z0 - 2.5, x1 + 2.5, z1 + 2.5, 0.1, 0.8);
  // outer sprawl so the horizon is never empty
  const F = 3600;
  G.top('sprawl', -F, -F, F, -E, -0.1); G.top('sprawl', -F, E, F, F, -0.1); G.top('sprawl', -F, -E, -E, E, -0.1); G.top('sprawl', E, -E, F, E, -0.1);
  const far = q.detail > 1 ? 700 : 260;
  for (let i = 0; i < far; i++) {
    const x = r.range(-2200, 2200), z = r.range(-2200, 2200), s = r.range(20, 50), d = r.range(20, 50);
    if (Math.abs(x) < E + 40 && Math.abs(z) < E + 40) continue;
    const poly = [[x - s / 2, z - d / 2], [x + s / 2, z - d / 2], [x + s / 2, z + d / 2], [x - s / 2, z + d / 2]], h = r() < 0.04 ? r.range(70, 130) : r.range(10, 40);
    G.walls(r.pick(['far1', 'far3', 'far4']), poly, 0, h, r.range(0.7, 1.1), 0.5, r.pick(WARM)); G.cap('roofs', poly, h, r.range(0.7, 1.2), r.pick(WARM), r.int(0, 15));
  }
  // The sprawl on the horizon keeps flat facades. Relief is marched only on the higher tiers, where
  // it reaches far enough to show on towers flown past.
  const MAT = {
    plant: ['conc', { color: '#c8c0b4', whole: 1 }], trim: ['conc', { color: '#d8ccb8', whole: 1 }], tank: ['wood', { color: '#c0a080' }],
    roofs: ['roofs', { rough: 0.92, clamp: true, gain: 1.25 }], sprawl: ['sprawl', { rough: 0.95, gain: 0.7 }],
    fac2: ['fac2', { color: '#c8c4b8' }],
    far1: ['fac1', { maps: 'co' }], far3: ['fac3', { maps: 'co' }], far4: ['fac4', { maps: 'co' }],
  };
  const march = q.detail >= 3 && !q.handheld;
  await Promise.all(Object.entries(G.B).map(async ([m, b]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i);
    const [name, ex] = MAT[m] || [m, {}];
    const mesh = new THREE.Mesh(g, shade.apply(S.M.hold(await texMaterial(R, name, ex, true))));
    if (!march || !name.startsWith('fac')) mesh.userData.pom = false;
    if (m.startsWith('far')) mesh.userData.finish = false;
    mesh.castShadow = false; mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; root.add(mesh);
  }));

  // moving traffic on the avenues
  const cars = [], n = Math.round(220 * Math.max(0.3, q.crowd ?? 1)), cols = [0x5a6064, 0x6a2a24, 0x2a3a4a, 0x8a8478, 0xc8a020, 0x202224, 0xb0b0a8];
  for (let i = 0; i < n; i++) {
    const ax = r() < 0.5, k = ax ? 4 : 3, dir = r() < 0.5 ? 1 : -1, main = r() < 0.5;
    // traffic on the two central avenues turns around before the modelled crossing
    const side = r() < 0.5 ? -1 : 1, lo = main ? (side > 0 ? 100 : -E) : -E, hi = main ? (side > 0 ? E : -100) : E;
    cars.push({ ax, st: (main ? 0 : k * PITCH) + dir * r.pick([2.5, 6.5]), dir, s: r.range(lo, hi), lo, hi, v: r.range(8, 15) });
  }
  const prism = (pts, w) => { const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))); const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(w / 2, 0, 0); return g; };
  const body = prism([[-2.3, 0.25], [2.3, 0.25], [2.3, 0.75], [2.0, 0.95], [-2.1, 1.0], [-2.3, 0.8]], 1.8), cab = prism([[-1.5, 0.98], [1.1, 0.95], [0.5, 1.45], [-1.0, 1.45]], 1.5);
  const fleet = [new THREE.InstancedMesh(body, shade.apply(new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0 })), n), new THREE.InstancedMesh(cab, shade.apply(new THREE.MeshStandardMaterial({ color: 0x1a2024, roughness: 0.2 })), n)];
  for (const f of fleet) f.material.userData.finish = false;
  cars.forEach((_, i) => fleet[0].setColorAt(i, new THREE.Color(cols[i % cols.length])));
  for (const f of fleet) { f.frustumCulled = false; root.add(f); }
  const m4 = new THREE.Matrix4();

  // Pedestrians gather around the booth. Only those in view are drawn, and the nearest few in full.
  const lod = crowdLod(q), full = !!ctx.V.cast?.crowd;
  const C = variant === 'roof' ? null : crowd(lanes(), { cast: ctx.V.cast, kind: 'business', density: full ? [0.4, 0.55, 0.8, 1, 1.15][q.detail] ?? 0.8 : 0.4, bags: 0.2, shadow: q.detail > 1,
    cam: R.camera, lod: { ...lod, near: lod.near * 1.4, budget: Math.round(lod.budget * 1.6), mid: lod.mid * 1.3, far: 230, reps: lod.reps + 2, tris: [520, 120], shade: 18 },
    flow: true, blocks: BLOCKS, ground, lens: 1.1, coats: [0x24282c, 0x3a3c40, 0x2e3440, 0x4a443c, 0x1c1c20, 0x6a6458, 0x5a2e2a] });
  const trim = trimFigures(ctx.V, q);
  if (C) root.add(C.object);

  const sd = new THREE.Vector3(...sun).normalize(), tgt = new THREE.Vector3();
  // where the cord leaves the payphone, on the back wall of the booth
  const cordEnd = new THREE.Vector3(BOOTH[0] + 0.32, KERB + 1.15, BOOTH[1] + 0.2);
  return S.view({
    dispose() { C?.dispose(); shade.dispose(); },
    update(dt, rdt, g, F) {
      cars.forEach((c, i) => {
        c.s += c.v * c.dir * dt; if (c.s > c.hi) c.s = c.lo; if (c.s < c.lo) c.s = c.hi;
        if (c.ax) m4.makeRotationY(c.dir * Math.PI / 2).setPosition(c.s, 0, c.st); else m4.makeRotationY(c.dir > 0 ? 0 : Math.PI).setPosition(c.st, 0, c.s);
        for (const f of fleet) f.setMatrixAt(i, m4);
      });
      for (const f of fleet) f.instanceMatrix.needsUpdate = true;
      const held = g.player && ctx.V.figs?.get(g.player)?.held?.handR;
      if (held?.id === 'handset' && held.obj) held.obj.userData.cordEnd = cordEnd;
      const cam = R.camera.position;
      if (C) {
        const grp = F.throng || null, clr = F.clear || null;
        if (grp !== C.group || (clr && F.snapClear !== C.snapped)) C.snap = true;
        C.snapped = F.snapClear; C.group = grp; C.wedge = F.wedge || null; C.gaze = F.gawk || null; C.clear = clr; C.object.visible = cam.y < 220 && !F.noCrowd;
        if (C.object.visible) C.update(dt, g.player && !clr ? [g.player.pos] : null);
        trim(g);
      }
      // keep the stand-in sun's shadow frustum around the action
      const s = S.env?.sun;
      if (s) { tgt.set(Math.round(cam.x / 4) * 4, 0, Math.round(cam.z / 4) * 4); s.target.position.copy(tgt); s.position.copy(tgt).addScaledVector(sd, 180); }
    },
  });
}
