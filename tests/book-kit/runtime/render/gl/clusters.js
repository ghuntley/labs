// Packs the active lights and a world-space cluster grid into the shared data texture.
// A world grid serves the main view, reflections, probe captures and volumetrics alike.
import { G, LIGHT_TEXELS, CLUSTER_BASE, MAX_LIGHTS } from './glsl.js';
import { TUNE } from '../tuning.js';
import { luminance } from '../../core/lighting.js';

const TYPE = { point: 1, spot: 2, area: 3, tube: 5 };

export function createClusters(ctx) {
  let cells = [], stamp = 0;
  const C = {
    list: [], index: new Map(),
    // shadowOf(light) -> { tile, cube } | null
    build(lights, eye, f, shadowOf = () => null) {
      const n = Math.min(lights.length, MAX_LIGHTS, f.maxLights);
      C.list = lights.slice(0, n); C.index.clear();
      const per = Math.min(f.perCell, 16), texels = Math.ceil(per / 4);
      for (let i = 0; i < n; i++) {
        const l = C.list[i], d = l.desc, o = i * LIGHT_TEXELS, sh = shadowOf(l), k = l.power * (l.fade ?? 1);
        C.index.set(l, i);
        const flags = TYPE[l.type] | (l.baked ? 8 : 0) | (d.only === 'chars' ? 16 : 0) | (d.only === 'world' ? 32 : 0) | (sh?.cube ? 64 : 0) | (l.isFlash ? 128 : 0);
        ctx.put(o, l.world.x, l.world.y, l.world.z, l.range);
        ctx.put(o + 1, l.color.r * k, l.color.g * k, l.color.b * k, flags);
        ctx.put(o + 2, l.worldDir.x, l.worldDir.y, l.worldDir.z, l.type === 'spot' ? l.cosOuter : -2);
        ctx.put(o + 3, l.type === 'spot' ? l.cosInner : 1, l.radius, l.specular, sh ? sh.tile + 1 : 0);
        ctx.put(o + 4, d.decay, l.diffuse, l.volumetric, 0);
        const h = l.type === 'tube' ? d.length / 2 : 0;
        ctx.put(o + 5, d.axis[0] * h, d.axis[1] * h, d.axis[2] * h, 0);
      }
      ctx.dirty = true;
      if (n <= per) { ctx.set(G.LIGHTS, n, CLUSTER_BASE, 1, per); return C.list; }
      const [nx, ny, nz] = f.grid;
      // bounds of all lights, limited around the eye
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], e = [eye.x, eye.y, eye.z];
      const reach = C.list.map(l => l.range + (l.type === 'tube' ? l.desc.length / 2 : 0));
      C.list.forEach((l, i) => { const p = l.world.toArray(); for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - reach[i]); hi[a] = Math.max(hi[a], p[a] + reach[i]); } });
      const lim = TUNE.clusterMaxExtentM / 2;
      for (let a = 0; a < 3; a++) { lo[a] = Math.max(lo[a], e[a] - lim); hi[a] = Math.min(hi[a], e[a] + lim); if (hi[a] <= lo[a]) hi[a] = lo[a] + 1; }
      // one cubic cell size; quantised so cells do not swim
      let cell = Math.max(TUNE.clusterCellMinM, (hi[0] - lo[0]) / nx, (hi[1] - lo[1]) / ny, (hi[2] - lo[2]) / nz);
      cell = Math.pow(2, Math.ceil(Math.log2(cell) * 2) / 2);
      const dims = [nx, ny, nz], org = [0, 1, 2].map(a => Math.floor(((lo[a] + hi[a]) / 2 - (dims[a] * cell) / 2) / cell) * cell);
      const total = nx * ny * nz;
      if (cells.length !== total) cells = Array.from({ length: total }, () => ({ s: 0, l: [] }));
      stamp++;
      const weight = C.list.map(l => l.power * luminance(l.color.r, l.color.g, l.color.b) * l.priority);
      for (let i = 0; i < n; i++) {
        const l = C.list[i], r = reach[i], p = [l.world.x, l.world.y, l.world.z];
        const a0 = p.map((v, a) => Math.max(0, Math.floor((v - r - org[a]) / cell))), a1 = p.map((v, a) => Math.min(dims[a] - 1, Math.floor((v + r - org[a]) / cell)));
        const spot = l.type === 'spot' || l.type === 'area', cosO = l.type === 'spot' ? l.cosOuter : 0, sinO = Math.sqrt(Math.max(0, 1 - cosO * cosO)), cr = cell * 0.866;
        for (let y = a0[1]; y <= a1[1]; y++) for (let z = a0[2]; z <= a1[2]; z++) for (let x = a0[0]; x <= a1[0]; x++) {
          const cx = org[0] + (x + 0.5) * cell - p[0], cy = org[1] + (y + 0.5) * cell - p[1], cz = org[2] + (z + 0.5) * cell - p[2];
          const qx = Math.max(Math.abs(cx) - cell / 2, 0), qy = Math.max(Math.abs(cy) - cell / 2, 0), qz = Math.max(Math.abs(cz) - cell / 2, 0), d2 = qx * qx + qy * qy + qz * qz;
          if (d2 > r * r) continue;
          if (spot) {
            const along = cx * l.worldDir.x + cy * l.worldDir.y + cz * l.worldDir.z;
            const perp = Math.sqrt(Math.max(0, cx * cx + cy * cy + cz * cz - along * along));
            if (cosO * perp - along * sinO > cr || along < -cr) continue;
          }
          const c = cells[x + nx * (z + nz * y)];
          if (c.s !== stamp) { c.s = stamp; c.l.length = 0; }
          c.l.push(i, weight[i] / (d2 + cell * cell * 0.25));
        }
      }
      const D = ctx.data; D.fill(0, CLUSTER_BASE * 4, (CLUSTER_BASE + total * texels) * 4);
      for (let c = 0; c < total; c++) {
        const q = cells[c]; if (q.s !== stamp) continue;
        const L = q.l, m = L.length / 2, o = (CLUSTER_BASE + c * texels) * 4;
        if (m <= per) { for (let i = 0; i < m; i++) D[o + i] = L[i * 2] + 1; continue; }
        const idx = Array.from({ length: m }, (_, i) => i).sort((a, b) => L[b * 2 + 1] - L[a * 2 + 1]);
        for (let i = 0; i < per; i++) D[o + i] = L[idx[i] * 2] + 1;
      }
      ctx.set(G.GRID, org[0], org[1], org[2], cell); ctx.set(G.GRIDN, nx, ny, nz, texels); ctx.set(G.LIGHTS, n, CLUSTER_BASE, 0, per);
      return C.list;
    },
  };
  return C;
}
