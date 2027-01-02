// Planting, flowers and dressing shared by the wedding garden and the patio.
// Models come from tests/the-hangover/homecoming/garden_models.py, textures from garden_art.py.
import { THREE, PI, TAU, geo, cellOf } from '../../afternoon/view/kit.js';
import { houseFront } from './common.js';

export const ART = 'assets/homecoming/garden/';
const c8 = i => cellOf(2048, 1024, (i % 4) * 512, (i >> 2) * 512, 512, 512, 2);
export const PLANT = { hydrangea: 0, box: 1, roses: 2, agapanthus: 3, fern: 4, rosebush: 5, grass: 6, cover: 7 };
export const TALL = { cypress: 0, yew: 1, paradise: 2, camellia: 3 };
const c12 = i => cellOf(2048, 1536, (i % 4) * 512, (i >> 2) * 512, 512, 512, 2);
export const BLOOM = { ball: 0, swag: 1, mound: 2, cascade: 3, roses: 4, peony: 5, orchid: 6, hydrangea: 7, garland: 8, column: 9, spray: 10, loose: 11 };

const _p = new THREE.Vector3(), _n = new THREE.Vector3();
// Collects cut-out cards in world space for one material and adds them as a single mesh.
class Cards {
  constructor(k) { this.k = k; this.P = []; this.N = []; this.U = []; this.C = []; this.I = []; }
  // A card centred on c, spanning `right` and `up` (half extents). nrm(p) gives the shading normal.
  quad(cell, c, right, up, nrm, lo = 1, hi = lo, flip = false) {
    const b = this.P.length / 3; let [u0, v0, u1, v1] = cell; if (flip) [u0, u1] = [u1, u0];
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [c[0] + right[0] * i + up[0] * j, c[1] + right[1] * i + up[1] * j, c[2] + right[2] * i + up[2] * j], n = nrm(p, i, j), s = j < 0 ? lo : hi, M = this.k.M;
      _p.set(...p).applyMatrix4(M); _n.set(...n).transformDirection(M);
      this.P.push(_p.x, _p.y, _p.z); this.N.push(_n.x, _n.y, _n.z); this.U.push(i < 0 ? u0 : u1, j < 0 ? v0 : v1);
      if (Array.isArray(s)) this.C.push(...s); else this.C.push(s, s, s);
    }
    this.I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  flush(k, mat, cast) {
    if (!this.P.length) return;
    const g = geo(this.P, this.N, this.U, this.I); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    if (cast) k.add(g, mat); else k.flat(() => k.add(g, mat));
    this.P = []; this.N = []; this.U = []; this.C = []; this.I = [];
  }
}

// o: { leaf, flora, silk (tints), glow (lanterns), lift (self light on foliage), wood (backdrop gain), woodTint }
export async function grove(k, o = {}) {
  if (!(await k.pack('assets/homecoming/garden.glb'))) return null;
  const r = k.rand, hi = k.detail >= 3, max = hi ? 2048 : 1024;
  const leafy = (f, o2 = {}) => k.leaves(ART + f, { vc: true, max, color: o.leaf, lift: o.lift, sway: hi ? 0.6 : 0, treat: { scatter: 0.45, trans: 0.5, scatterColor: '#c8d870' }, ...o2 });
  const [leaf, plant, tall, trees, flora, silk, paper, cush, wood0, wood1, bed, interior, pom] = await Promise.all([
    leafy('leaves.webp'), leafy('plants.webp', { sway: hi ? 0.3 : 0 }), leafy('tall.webp', { max: 1280, sway: 0 }), leafy('trees.webp', { max: 1280, sway: 0, lift: o.woodLift ?? o.lift }),
    k.leaves(ART + 'flora.webp', { vc: true, max, color: o.flora || '#f0e8dc', lift: o.floraLift, rough: 0.7, treat: { scatter: 0.5, trans: 0.4, scatterColor: '#ffe8d0' } }),
    k.pbr(ART + 'silk', { kind: 'cloth', wear: 0, dirt: 0, side: THREE.DoubleSide, vertexColors: true, color: new THREE.Color(o.silk || '#fff8f0'), bump: 0.8, treat: { scatter: 0.8, trans: 0.9, scatterColor: '#ffe4cc', imperfections: 0.1 } }),
    k.tex(ART + 'lantern.webp'),
    k.pbr(ART + 'cushion', { kind: 'cloth', wear: 0, dirt: 0.1, vertexColors: true, tile: 0.7 }),
    leafy('wood0.webp', { sway: 0, lift: o.woodLift ?? o.lift, color: o.woodTint || o.leaf }), leafy('wood1.webp', { sway: 0, lift: o.woodLift ?? o.lift, color: o.woodTint || o.leaf }),
    leafy('bed.webp', { sway: 0 }), k.tex(ART + 'interior.webp', { repeat: false }),
    k.pbr(ART + 'pomander', { kind: 'none', vertexColors: true, color: new THREE.Color(o.flora || '#f0e8dc'), bump: 1.5, treat: { scatter: 0.6, trans: 0.3, scatterColor: '#ffe8d0' } }),
  ]);
  for (const m of [wood0, wood1, bed]) if (m.map) { const t = m.map.clone(); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; k.own.push(t); m.map = t; if (m.emissiveMap) m.emissiveMap = t; }
  const lamp = k.custom({ map: paper, emissiveMap: paper, emissive: new THREE.Color(o.glowColor || '#ffd8a8'), emissiveIntensity: o.glow ?? 2, color: new THREE.Color('#a89880'), roughness: 0.9 }, false);
  lamp.userData.noShadow = true;
  if (o.floraLift && pom.map) { pom.emissive = new THREE.Color(1, 1, 1); pom.emissiveMap = pom.map; pom.emissiveIntensity = o.floraLift; }
  const swap = { leaf, flora, silk, paper: lamp, cush, pom };
  const sets = new Map(), many = new Map();
  const cards = (mat, cast = false) => { const key = mat.uuid + cast; let c = sets.get(key); if (!c) sets.set(key, c = { c: new Cards(k), mat, cast }); return c.c; };

  const G = {
    swap, leaf, flora, silk, lamp, plant, hi,
    // Place one model with the shared skins.
    put(name, x = 0, y = 0, z = 0, ry = 0, s = 1, more, cheap) { return k.model(k.pick(name, cheap ?? !hi), x, y, z, ry, s, more ? { ...swap, ...more } : swap); },
    // Queue one of many copies.
    add(name, x, y, z, ry = 0, s = 1, o2 = {}) {
      const n = k.pick(name, o2.cheap ?? !hi), key = n + (o2.cast === false ? '!' : '');
      let e = many.get(key); if (!e) many.set(key, e = { n, list: [], cast: o2.cast !== false }); e.list.push([x, y, z, ry, s, o2.tint]);
    },
    tree(name, x, z, s = 1, o2 = {}) { G.add(name, x, 0, z, o2.ry ?? r() * TAU, s, o2); },
    // A plant of crossed cards standing on the ground.
    shrub(kind, x, z, w = 1.6, o2 = {}) {
      const i = PLANT[kind] ?? kind, c = cards(plant, o2.cast ?? hi), n = o2.n || (k.lo ? 2 : 3), a0 = r() * PI, s = o2.shade ?? r.range(0.85, 1.05), y = o2.y || 0;
      for (let j = 0; j < n; j++) {
        const a = a0 + j / n * PI, dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2, t = (j % 2 ? 0.12 : -0.12) * w;
        c.quad(c8(i), [x, y + w / 2 - 0.04, z], [dx, 0, dz], [-Math.sin(a) * t, w / 2, Math.cos(a) * t], (p, i2, j2) => [(p[0] - x) / w, 0.5 + j2 * 0.3, (p[2] - z) / w], s * 0.55, s, j % 2 === 1);
      }
    },
    tall(kind, x, z, h = 5, o2 = {}) {
      const i = TALL[kind] ?? kind, c = cards(tall, o2.cast ?? hi), cell = cellOf(1280, 640, i * 320, 0, 320, 640, 2), a0 = r() * PI, s = o2.shade ?? r.range(0.85, 1), w = h / 2;
      for (let j = 0; j < 3; j++) { const a = a0 + j / 3 * PI; c.quad(cell, [x, (o2.y || 0) + h / 2 - 0.05, z], [Math.cos(a) * w / 2, 0, Math.sin(a) * w / 2], [0, h / 2, 0], (p, i2, j2) => [(p[0] - x) / w * 1.5, 0.4 + j2 * 0.2, (p[2] - z) / w * 1.5], s * 0.6, s, j === 1); }
    },
    // A distant tree drawn from a photograph.
    farTree(x, z, h = 12, o2 = {}) {
      const i = o2.i ?? (r() < 0.5 ? 0 : 1), c = cards(trees, false), cell = cellOf(1280, 640, i * 640, 0, 640, 640, 2), a0 = o2.ry ?? r() * PI, s = o2.shade ?? r.range(0.8, 1);
      for (let j = 0; j < 2; j++) { const a = a0 + j * PI / 2; c.quad(cell, [x, h / 2 - 0.2, z], [Math.cos(a) * h / 2, 0, -Math.sin(a) * h / 2], [0, h / 2, 0], (p, i2, j2) => [(p[0] - x) / h, 0.6 + j2 * 0.3, (p[2] - z) / h], s * 0.6, s, j === 1); }
    },
    // A cluster of blooms.
    bloom(kind, x, y, z, w = 0.5, o2 = {}) {
      const i = BLOOM[kind] ?? kind, c = cards(flora, false), n = o2.n || (k.lo ? 2 : 3), a0 = o2.ry ?? r() * PI, s = o2.shade ?? 1, h = o2.h || w;
      for (let j = 0; j < n; j++) {
        const a = a0 + j / n * PI, t = o2.tilt ?? (j % 2 ? 0.2 : -0.2);
        c.quad(c12(i), [x, y, z], [Math.cos(a) * w / 2, 0, -Math.sin(a) * w / 2], [Math.sin(a) * t * h / 2, h / 2, Math.cos(a) * t * h / 2], (p, i2, j2) => [(p[0] - x) / w + Math.sin(a) * 0.4, 0.5 + j2 * 0.4, (p[2] - z) / w + Math.cos(a) * 0.4], s * 0.75, s, j % 2 === 1);
      }
    },
    // One flat spray facing along `ry`.
    spray(kind, x, y, z, w, ry = 0, o2 = {}) {
      const i = BLOOM[kind] ?? kind, h = o2.h || w, sp = o2.spin || 0, cs = Math.cos(sp), sn = Math.sin(sp), rx = Math.cos(ry), rz = -Math.sin(ry), fx = Math.sin(ry), fz = Math.cos(ry);
      cards(o2.leaf ? leaf : flora, false).quad(o2.leaf ? c8(i) : c12(i), [x, y, z], [rx * cs * w / 2, sn * w / 2, rz * cs * w / 2], [-rx * sn * h / 2, cs * h / 2, -rz * sn * h / 2], (p, a, b) => [fx + (p[0] - x) / w, 0.4 + b * 0.4, fz + (p[2] - z) / w], 0.8, 1, o2.flip);
    },
    // A run of planting or woodland along a polyline of [x, z]. which: 'bed' | 0 | 1
    run(which, pts, h, o2 = {}) {
      const mat = which === 'bed' ? bed : which ? wood1 : wood0, aspect = which === 'bed' ? 2.63 : 1.98, y0 = o2.y ?? -0.1, s = o2.shade ?? 1;
      const P = [], N = [], U = [], C = [], I = []; let d = o2.u ?? r() * 3;
      const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal'), L = curve.getLength(), n = Math.max(2, Math.ceil(L / (o2.step || 4)));
      const S = curve.getSpacedPoints(n);
      S.forEach((p, i) => {
        const t = curve.getTangentAt(i / n), nx = -t.z * (o2.side || 1), nz = t.x * (o2.side || 1), hh = h * (o2.vary ? o2.vary(i / n, p) : 1), u = (d + L * i / n) / (h * aspect);
        P.push(p.x, y0, p.z, p.x - nx * (o2.lean || 0), y0 + hh, p.z - nz * (o2.lean || 0)); N.push(nx * 0.8, 0.6, nz * 0.8, nx * 0.6, 0.8, nz * 0.6); U.push(u, 0.005, u, 0.995);
        const lo = s * (o2.foot ?? 0.7); C.push(lo, lo, lo, s, s, s);
        if (i) { const q = i * 2; I.push(q - 2, q, q - 1, q, q + 1, q - 1); }
      });
      const g = geo(P, N, U, I); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      if (o2.cast) k.add(g, mat); else k.flat(() => k.add(g, mat));
    },
    // Scatter plants along a line.
    border(a, b, kinds, o2 = {}) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), gap = (o2.gap || 1.1) * (k.lo ? 1.6 : 1), n = Math.max(1, Math.round(L / gap)), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
      for (let i = 0; i <= n; i++) {
        const t = (i + r.range(-0.3, 0.3)) / n, off = r.range(-1, 1) * (o2.depth ?? 0.4);
        G.shrub(r.pick(kinds), a[0] + (b[0] - a[0]) * t + nx * off, a[1] + (b[1] - a[1]) * t + nz * off, r.range(o2.min || 1.2, o2.max || 1.9), o2);
      }
    },
    lantern(x, y, z, s = 1, hang = 0) {
      G.add('lantern', x, y, z, r() * 6, s, { cast: false, cheap: !hi || o.cheapLamps });
      if (hang && !k.lo) k.flat(() => k.rod('rubber', [x, y + 0.18 * s, z], [x, y + hang, z], 0.004, 3));
    },
    // A string of small bulbs.
    festoon(a, b, sag = 0.5, gap = 0.6, mat = k.glow('#ffc070', 6)) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(2, Math.round(L / (k.lo ? gap * 1.6 : gap)));
      const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * t * (1 - t) * sag, a[2] + (b[2] - a[2]) * t];
      k.flat(() => {
        const seg = 8; for (let i = 0; i < seg; i++) k.rod('rubber', at(i / seg), at((i + 1) / seg), 0.007, 3);
        for (let i = 1; i < n; i++) { const p = at(i / n); k.ball(mat, p[0], p[1] - 0.07, p[2], 0.035, [1, 1.3, 1], 6); }
      });
    },
    // A lit room seen through glass.
    room(glow = 1, color = '#ffffff') {
      const m = k.custom({ map: interior, emissiveMap: interior, emissive: new THREE.Color(color), emissiveIntensity: glow, color: new THREE.Color(0.08, 0.08, 0.08), roughness: 0.08, metalness: 0 }, false);
      m.userData.noShadow = true; return m;
    },
    // The garden front of the house, with real planting along it.
    house(x, z, w, o2 = {}) {
      const glass = G.room(o2.glow ?? 0.5), dim = G.room((o2.glow ?? 0.5) * 0.4);
      k.at(x, 0, z, PI, () => houseFront(k, w, { ...o2, glass, dim, plant: (u, i) => {
        if (i % 2) G.tall('yew', u, 1.0, 2.6, { cast: false }); else G.shrub('box', u, 1.0, 1.7, { cast: false });
      }, lamp: u => G.put('sconce', u, 2.4, 0, 0, 1.6) }));
    },
    flush() {
      for (const { c, mat, cast } of sets.values()) c.flush(k, mat, cast);
      for (const { n, list, cast } of many.values()) k.instances(n, list, swap, { cast });
      many.clear();
    },
  };
  return G;
}
