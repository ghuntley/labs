// Procedural dressing per theme: small props gathered along walls and in corners, plus decals.
import * as THREE from '../vendor/three.module.min.js';
import { colDist, regionBox, regionDist } from './field.js';

// Extra planting when a set names an outdoor theme without a biome. [kind, per 100 m², options]
export const THEME_PLANTS = {
  swamp: [['reeds', 20], ['cattail', 10], ['lilypads', 6], ['fern', 3, { clump: .6 }], ['tall_grass', 6, { clump: .6, variant: 0 }], ['mushrooms', .5], ['twigs', .6]],
  forest: [['fern', 5, { clump: .6 }], ['mushrooms', .5], ['fallen_leaves', 3], ['twigs', .8], ['pebbles', .8], ['rocks', .3, { moss: .5 }]],
  meadow: [['flowers', 5, { clump: .6 }], ['dandelions', 2, { clump: .6 }], ['clover', 3], ['tall_grass', 3, { clump: .65 }], ['pebbles', .5]],
  village: [['tall_grass', 2, { clump: .65 }], ['flowers', 1.5, { clump: .7 }], ['pebbles', .8]],
  camp: [['pebbles', 1], ['twigs', 1], ['tall_grass', 2, { clump: .65 }]],
};

// items: [id, weight, scale]. wall: share placed against walls. per: items per 100 m².
// decals / walls: [kind, weight, size]
export const THEMES = {
  swamp: { per: .5, wall: .5, max: 14, items: [['driftwood', 3], ['pot', 1], ['firewood', .6], ['stump_axe', .4]], float: 'lily_debris', decals: [['mud_splat', 2, 1.6], ['puddle', 2, 2.2], ['moss', 1, 2]] },
  forest: { per: .6, wall: .5, max: 16, items: [['pinecones', 4], ['driftwood', .5]], decals: [['leaves', 3, 2.4], ['moss', 1, 2]] },
  meadow: { per: .1, wall: .5, max: 6, items: [['pinecones', 1]], decals: [['petals', 1, 1.6]] },
  village: { per: 2.5, wall: .95, max: 30, items: [['barrels', 2], ['crates', 2], ['sacks', 2], ['firewood', 2], ['veg_crate', 2], ['basket', 2], ['pot', 2], ['tools', 1.5], ['wheel', 1], ['trough', .7], ['planks', 1], ['stump_axe', .7], ['straw_pile', 1], ['flowerpot', 1]], decals: [['straw', 2, 2], ['puddle', 1, 2], ['mud_splat', 1, 1.4], ['footprints', 1, 2.4]], walls: [['grime', 2, 3], ['wanted', 1, .9], ['poster', 1, 1]] },
  cottage: { per: 18, wall: .95, max: 20, items: [['pot', 3], ['jug', 2], ['basket', 2], ['firewood', 1.5], ['broom', 1], ['books', 1.5], ['bottles', 1.5], ['dishes', 1], ['sacks', .7], ['candles', 1]], center: ['rug'], decals: [['stain', 1, 1], ['straw', .5, 1.4]], walls: [['soot', 1, 2], ['cobweb', 1, 1.2]] },
  duloc: { per: 1.2, wall: .9, max: 24, items: [['topiary', 3], ['flowerpot', 4], ['bollard', 2], ['urn', 1], ['crates', .5], ['veg_crate', .6]], decals: [['petals', 1, 1.8]], walls: [['crest', 2, 1.8], ['poster', 2, 1.1]] },
  dungeon: { per: 10, wall: .9, max: 28, items: [['rubble', 3], ['bone', 3], ['skull', 1.5], ['shackles', 2], ['straw_pile', 2], ['broken_planks', 1.5], ['shards', 2], ['pot', 1], ['candles', 1]], decals: [['stain', 2, 1.6], ['crack', 2, 2], ['straw', 2, 1.8], ['puddle', 1, 1.8]], walls: [['grime', 3, 3], ['crack', 2, 2], ['cobweb', 2, 1.4], ['soot', 1, 2.2]] },
  castle: { per: 5, wall: .95, max: 22, items: [['urn', 2], ['amphora', 2], ['candelabra', 2], ['books', 1], ['scrolls', 1], ['goblet', .7], ['shield', .7], ['cushion', .7]], decals: [['crack', 1, 1.8]], walls: [['crest', 2, 2], ['grime', 1, 3]] },
  cathedral: { per: 2, wall: .95, max: 16, items: [['candelabra', 4], ['urn', 3], ['candles', 3]], decals: [['petals', 3, 2.2]], walls: [] },
  camp: { per: 3, wall: .5, max: 20, items: [['bedroll', 3], ['firewood', 2], ['cookpot', 1], ['stump_axe', 1], ['sacks', 1.5], ['pot', 2], ['rope_coil', 1], ['crates', .7], ['spear', .7]], decals: [['scorch', 1, 2], ['footprints', 2, 2.4], ['straw', 1, 1.8]] },
  windmill: { per: 10, wall: .9, max: 18, items: [['sacks', 4], ['gear', 1.5], ['millstone', 1], ['rope_coil', 1.5], ['tools', 1.5], ['planks', 1], ['straw_pile', 1.5], ['broom', 1], ['basket', 1]], decals: [['straw', 3, 2], ['stain', 1, 1.4]], walls: [['cobweb', 3, 1.4], ['grime', 1, 3]] },
  lair: { per: 6, wall: .6, max: 40, items: [['bone', 5], ['skull', 3], ['coins', 3], ['big_bones', .8], ['helmet', 2], ['shield', 2], ['sword', 2], ['spear', 1.5], ['goblet', 1.5], ['rubble', 3], ['blocks', 1.5], ['column_fallen', .5], ['shackles', 1]], decals: [['scorch', 3, 4], ['crack', 2, 3], ['cracks_glow', .7, 3.5]], walls: [['soot', 3, 4], ['crack', 2, 3]] },
};

const pick = (r, list) => { let t = r() * list.reduce((s, e) => s + e[1], 0); for (const e of list) if ((t -= e[1]) <= 0) return e; return list[0]; };

// Finds spots for dressing. Pure apart from `sizeOf(id) -> [w, h, d]`.
export function layout({ theme, nat = {}, field, world, play, r, k = 1, q = 1, interior, sizeOf }) {
  const T = { ...(THEMES[theme] || {}), ...(nat.dress || {}) };
  const out = { items: [], decals: [] };
  for (const e of nat.items || []) { const p = e.at || e.pos; out.items.push({ id: e.id || e.model, x: p[0], y: p.length > 2 ? p[1] : field.height(p[0], p[1]), z: p[p.length === 2 ? 1 : 2], yaw: e.yaw ?? p[3] ?? 0, s: e.scale || 1 }); }
  if (!T.items) return out;
  const zones = nat.zones || (nat.area ? [{ area: nat.area }] : [{ area: play }]);
  const cols = (world?.list || []).filter(c => !c.off && !c.src.ghost && c.tag !== 'ceiling' && c.k !== 'ramp' && !String(c.id).startsWith('prop:'));
  const walls = cols.filter(c => c.y1 - c.y0 > 1.2 && c.reach < 200);
  const floorAt = (x, z, from) => {
    if (field.T) { const h = field.height(x, z), g = world?.ground(x, h, z, .3); return g && !g.col ? h : g && g.y - h < .1 ? g.y : null; }
    const g = world ? world.ground(x, from ?? (field.floor ?? 0) + .5, z, .5) : { y: field.floor };
    return g ? g.y : null;
  };
  const taken = [];
  const clear = (x, z, rad, y) => {
    if (!field.free(x, z, rad * .8, { markGap: interior ? 1 : 1.8, pathGap: .5, colGap: -.05, ignoreColliders: !field.T })) return false;
    if (!field.T) for (const c of cols) if (c.y1 > y + .25 && c.y0 < y + 1.5 && colDist(c, x, z) < rad * .8 - .05) return false;
    if (field.T && (field.depth(x, z) > -.1 || field.slope(x, z) > .2)) return false;
    return taken.every(t => Math.hypot(t[0] - x, t[1] - z) > t[2] + rad + .2);
  };
  // a point just off one face of a collider
  const beside = (c, off) => {
    if (c.k === 'cyl') { const a = r() * 6.283, nx = Math.sin(a), nz = Math.cos(a); return { x: c.x + nx * (c.r + off), z: c.z + nz * (c.r + off), nx, nz, len: 0 }; }
    const alongX = r() * (c.hx + c.hz) < c.hx, sg = r() < .5 ? -1 : 1, u = r() * 2 - 1;
    const lx = alongX ? u * c.hx : sg * (c.hx + off), lz = alongX ? sg * (c.hz + off) : u * c.hz, mx = alongX ? 0 : sg, mz = alongX ? sg : 0;
    return { x: c.x + lx * c.c + lz * c.s, z: c.z - lx * c.s + lz * c.c, nx: mx * c.c + mz * c.s, nz: -mx * c.s + mz * c.c, len: 2 * (alongX ? c.hx : c.hz) };
  };
  for (const Z of zones) {
    const box = regionBox(Z, play), area = (box[2] - box[0]) * (box[3] - box[1]), kk = k * (Z.density ?? 1);
    const TT = Z.theme ? { ...T, ...THEMES[Z.theme] } : T, items = Z.items ? Z.items.map(i => (Array.isArray(i) ? i : [i, 1])) : TT.items;
    const n = Math.min(Math.round((TT.max || 20) * Math.max(1, kk)), Math.round(area / 100 * TT.per * kk * Math.max(.5, Math.min(1.2, q))));
    const near = walls.filter(c => c.x + c.reach > box[0] && c.x - c.reach < box[2] && c.z + c.reach > box[1] && c.z - c.reach < box[3]);
    const inside = (x, z) => regionDist(Z, x, z) <= 0;
    for (let i = 0, tries = n * 8; i < n && tries-- > 0 && items.length;) {
      const [id, , sc = 1] = pick(r, items), size = sizeOf(id); if (!size) continue;
      const s = sc * r.range(.9, 1.1), rad = Math.max(size[0], size[2]) * .5 * s;
      let x, z, yaw = r() * 6.283, from = Z.y;
      if (near.length && r() < TT.wall) {
        const c = r.pick(near), b = beside(c, size[2] * .5 * s + .08); x = b.x; z = b.z; yaw = Math.atan2(b.nx, b.nz) + r.range(-.25, .25); from = Math.max(c.y0, Z.y ?? -1e9) + .3;
        if (!field.T && Z.y === undefined) from = Math.max(c.y0, field.floor ?? c.y0) + .3;
      } else { x = r.range(box[0], box[2]); z = r.range(box[1], box[3]); }
      if (!inside(x, z)) continue;
      const y = floorAt(x, z, from); if (y === null || !clear(x, z, rad, y)) continue;
      taken.push([x, z, rad]); out.items.push({ id, x, y, z, yaw, s }); i++;
    }
    if (TT.center && interior && area < 200) {
      const x = (box[0] + box[2]) / 2, z = (box[1] + box[3]) / 2, y = floorAt(x, z, Z.y);
      if (y !== null && !cols.some(c => c.y1 > y + .25 && c.y0 < y + 1 && colDist(c, x, z) < 1.5)) out.items.push({ id: r.pick(TT.center), x, y, z, yaw: 0, s: 1 });
    }
    if (TT.decals?.length && nat.stains !== false) {
      const nd = Math.min(24, Math.round(Math.max(2, area / 100 * Math.max(TT.per, .4)) * kk * .8));
      for (let i = 0; i < nd; i++) {
        const [kind, , size] = pick(r, TT.decals), x = r.range(box[0], box[2]), z = r.range(box[1], box[3]), y = floorAt(x, z, Z.y);
        if (y === null || !inside(x, z) || (field.T && field.depth(x, z) > -.1)) continue;
        if (cols.some(c => c.y1 > y + .25 && c.y0 < y + 1 && colDist(c, x, z) < size * .4)) continue;
        out.decals.push({ kind, pos: [x, y, z], size: size * r.range(.7, 1.3), opacity: r.range(.6, 1) });
      }
    }
    if (TT.walls?.length && near.length && nat.stains !== false) {
      const nw = Math.min(16, Math.round(n * .6));
      for (let i = 0, tries = nw * 6; i < nw && tries-- > 0;) {
        const [kind, , size] = pick(r, TT.walls), c = r.pick(near), b = beside(c, 0);
        if (b.len < size * 1.3 || !inside(b.x + b.nx * .5, b.z + b.nz * .5)) continue;
        const y0 = floorAt(b.x + b.nx * .5, b.z + b.nz * .5, Math.max(c.y0, field.floor ?? 0) + .3); if (y0 === null) continue;
        const top = c.y1 - y0; if (top < 2.2) continue;
        const h = kind === 'cobweb' ? Math.min(top, 4) - size / 2 : kind === 'grime' ? size * .45 : kind === 'crest' ? Math.min(top - 1, 3) : kind === 'poster' || kind === 'wanted' ? 1.7 : r.range(1.5, Math.min(top - .5, 3));
        if (out.decals.some(d => d.n && Math.hypot(d.pos[0] - b.x, d.pos[2] - b.z) < size)) continue;
        out.decals.push({ kind, pos: [b.x, y0 + h, b.z], n: [b.nx, 0, b.nz], size: Math.min(size, top), lift: .03, drape: false }); i++;
      }
    }
  }
  if (T.float && field.waters.length) {
    for (let i = 0, tries = 400; i < 14 * k && tries--;) {
      const x = r.range(play[0], play[2]), z = r.range(play[1], play[3]), d = field.depth(x, z);
      if (d > .3 && d < 2) { out.items.push({ id: T.float, x, y: field.height(x, z) + d - .01, z, yaw: r() * 6.283, s: r.range(.8, 1.5) }); i++; }
    }
  }
  return out;
}

// Bakes placed models into one static mesh per material.
export function merge(props, items, pack = 'clutter') {
  const by = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3();
  for (const it of items) {
    const G = props.geometry(pack, it.id) || props.geometry('props', it.id); if (!G) continue;
    m4.compose(v.set(it.x, it.y, it.z), q.setFromAxisAngle(up, it.yaw), s.setScalar(it.s));
    for (const p of G.parts) {
      if (p.grp) continue;
      let B = by.get(p.mat); if (!B) by.set(p.mat, B = { list: [], nv: 0, ni: 0 });
      B.list.push([p.d, m4.elements.slice()]); B.nv += p.d.pos.length / 3; B.ni += p.d.index.length;
    }
  }
  const root = new THREE.Group(); root.name = 'clutter';
  for (const [mat, B] of by) {
    const P = new Float32Array(B.nv * 3), N = new Float32Array(B.nv * 3), C = new Float32Array(B.nv * 3), UV = new Float32Array(B.nv * 2), W = new Uint8Array(B.nv * 4), I = new Uint32Array(B.ni);
    let o = 0, oi = 0;
    for (const [d, e] of B.list) {
      const n = d.pos.length / 3, k = 1 / Math.hypot(e[0], e[1], e[2]);
      for (let i = 0; i < n; i++) {
        const a = i * 3, b = (o + i) * 3, x = d.pos[a], y = d.pos[a + 1], z = d.pos[a + 2], nx = d.nrm[a], ny = d.nrm[a + 1], nz = d.nrm[a + 2];
        P[b] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[b + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[b + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        N[b] = (e[0] * nx + e[4] * ny + e[8] * nz) * k; N[b + 1] = (e[1] * nx + e[5] * ny + e[9] * nz) * k; N[b + 2] = (e[2] * nx + e[6] * ny + e[10] * nz) * k;
      }
      C.set(d.col, o * 3); UV.set(d.uv, o * 2); W.set(d.wind, o * 4);
      for (let i = 0; i < d.index.length; i++) I[oi + i] = d.index[i] + o;
      o += n; oi += d.index.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('aWind', new THREE.BufferAttribute(W, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, props.material(mat)); m.castShadow = !/glow|glass/.test(mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.noGi = true; root.add(m);
  }
  return root;
}

export function createClutter(R, { props, decals }) {
  return {
    async build(c) {
      if (!THEMES[c.theme] && !c.nat.items && !c.nat.dress) return null;
      await props.load('clutter');
      if (c.nat.items?.length || c.nat.dress || c.nat.zones) await props.load('props');
      const L = layout({ ...c, q: R.q.density, sizeOf: id => (props.geometry('clutter', id) || props.geometry('props', id))?.size });
      const root = merge(props, L.items);
      if (R.q.level < 2) root.children.forEach(m => (m.castShadow = false));
      const d = L.decals.length ? await decals.batch(L.decals, c.field) : null; if (d) root.add(d);
      root.userData.layout = L;
      root.userData.dispose = () => { root.traverse(m => m.geometry?.dispose()); };
      return root;
    },
  };
}
