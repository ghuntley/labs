// Loads plant and rock sets (variants with LODs and materials), with procedural stand-ins.
import * as THREE from '../three.js';
import { decodeGeometry } from '../core/geo.js';
import { coverageMips } from './mips.js';
import { standIn, standInLeaf } from './standin.js';

// Generic ids resolve to the biome's own set when that is installed.
const THEMED = { desert: { boulder: 'boulder_desert', rock_slab: 'slab_desert', outcrop: 'outcrop_desert', cliff_face: 'cliff_desert', pebbles: 'pebbles_desert' }, coast: { boulder: 'boulder_coast', rock_slab: 'boulder_coast', outcrop: 'outcrop_coast', grass_tuft: 'marram' } };
for (const b of ['temperate', 'meadow', 'boreal', 'autumn', 'jungle', 'swamp', 'tundra', 'alpine', 'alien']) THEMED[b] = { grass_tuft: 'meadow_tuft' };
THEMED.mars = THEMED.wasteland = THEMED.savanna = THEMED.desert; THEMED.volcanic = THEMED.glacier = THEMED.coast;
const ALIAS = { fir: 'spruce', larch: 'spruce', scots_pine: 'pine', redwood: 'spruce', cypress: 'pine', pinyon: 'juniper', herb: 'meadow_tuft', maple: 'beech', ash: 'oak', willow: 'birch', poplar: 'birch', apple: 'oak', olive: 'juniper', acacia: 'oak',
  bracken: 'fern', poppy: 'flowers_mixed', lupin: 'flowers_mixed', reeds: 'marram', cattail: 'marram', heather: 'sage', cliff_face: 'outcrop', erratic: 'boulder', scree: 'rock_slab', kapok: 'beech', fig: 'oak' };

export function resolveId(assets, id, biome) {
  const t = THEMED[biome]?.[id];
  if (t && assets.has(t)) return t;
  if (assets.has(id)) return id;
  if (ALIAS[id] && assets.has(ALIAS[id])) return ALIAS[id];
  return id;
}

export function createModels(ctx) {
  const { assets, engine } = ctx, sets = new Map(), mats = new Map(), texs = new Map();
  const maxTex = Math.min(engine.q.tex, 2048);

  const once = (m, k, f) => { if (!m.has(k)) m.set(k, f()); return m.get(k); };

  function cutoutTex(rel, size) {
    return once(texs, rel + size, async () => {
      const px = await assets.pixels(rel, size); if (!px) return null;
      const mips = coverageMips(px.data, px.w, px.h);
      const t = new THREE.DataTexture(mips[0].data, px.w, px.h); t.mipmaps = mips; t.generateMipmaps = false;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(4, engine.q.aniso); t.needsUpdate = true;
      ctx.texBytes += px.w * px.h * 5.33; return assets.own(t);
    });
  }
  const plain = (rel, srgb, repeat = true, max = maxTex) => once(texs, rel + srgb + repeat, async () => { const t = await assets.tex(rel, { srgb, repeat, max }); if (t) ctx.texBytes += t.image.width * t.image.height * 5.33; return t; });

  function material(family, p, o) {
    const key = JSON.stringify([family, p.kind, p.tex, p.translucency, p.gain, p.tint, p.v, p.rough, p.v ? p.avg : 0, o]);
    return once(mats, key, async () => {
      const info = assets.info(p.tex) || {};
      let m;
      if (p.kind === 'leaf') {
        const size = Math.min(info.res || 1024, Math.max(512, maxTex));
        const [map, nmap] = p.tex ? await Promise.all([cutoutTex(`tex/${p.tex}_a.webp`, size), ctx.tier.foliageNormal ? plain(`tex/${p.tex}_n.webp`, false, false, 1024) : null]) : [assets.own(standInLeaf(p.leaf)), null];
        m = ctx.gfx.leafMaterial(ctx, { map: map || assets.own(standInLeaf()), nmap, translucency: p.translucency ?? 1, avg: p.avg, gain: p.gain, tint: p.tint, v: p.v, roughness: p.rough, ...o });
      } else if (p.kind === 'bark') {
        const [map, nmap] = info.id ? await Promise.all([plain(`tex/${p.tex}_a.webp`, true, true, Math.min(maxTex, 1024)), plain(`tex/${p.tex}_n.webp`, false, true, 512)]) : [solid(p.avg || [0.12, 0.1, 0.08]), null];
        m = ctx.gfx.barkMaterial(ctx, { map, nmap, avg: info.avg || p.avg, wind: o.wind, tint: p.tint });
      } else {
        const [map, nmap] = info.id ? await Promise.all([plain(`tex/${p.tex}_a.webp`, true, !!p.triplanar, Math.min(maxTex, 1024)), plain(`tex/${p.tex}_n.webp`, false, !!p.triplanar, Math.min(maxTex, 1024))]) : [solid(p.avg || [0.2, 0.19, 0.17]), null];
        m = ctx.gfx.rockMaterial(ctx, { map, nmap, triplanar: !!p.triplanar, sizeM: (info.sizeM || 4) * 1.3, avg: info.avg || p.avg, ...o });
      }
      return assets.own(m);
    });
  }
  function solid(c) { const t = new THREE.DataTexture(new Uint8Array([...c.map(v => Math.min(255, (v ** (1 / 2.2)) * 255)), 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return assets.own(t); }

  // -> { id, cls, kind, avg, impostor, variants: [{ heightM, radiusM, trunkM, lods: [[{ geometry, material, tris }]] }] }
  function load(id, o = {}) {
    return once(sets, id + JSON.stringify(o), async () => {
      const info = assets.info(id);
      let decoded = null, meta = info;
      if (info?.file) {
        const pk = await assets.pack(info.file);
        if (pk) { meta = { ...info, ...pk.meta.nature, impostor: pk.meta.impostor }; decoded = (pk.meta.variants || [{ mesh: pk.meta, ...(pk.meta.nature || {}) }]).map(v => ({ ...v, D: decodeGeometry(pk, v.mesh) })); }
      }
      if (!decoded) { const s = standIn(id); meta = s.meta; decoded = s.variants; }
      const rock = meta.kind === 'rock';
      const mo = rock ? { cover: o.cover ?? 0, coverColor: o.coverColor, strata: o.strata ?? 0 } : { small: meta.cls === 'small', card: info?.tags?.includes('rosette') || undefined, season: o.season, wind: o.wind ?? 1 };
      const variants = [];
      for (const v of decoded) {
        const D = v.D, n = D.n, A = D.attrs;
        const base = new THREE.BufferGeometry();
        base.setAttribute('position', new THREE.BufferAttribute(A.pos, 3)); base.setAttribute('normal', new THREE.BufferAttribute(A.nrm, 3));
        base.setAttribute('uv', new THREE.BufferAttribute(A.uv || new Float32Array(n * 2), 2));
        const col = new Uint8Array(n * 4);
        for (let i = 0; i < n; i++) {
          if (rock) for (let c = 0; c < 4; c++) col[i * 4 + c] = A.mask ? A.mask[i * 4 + c] : c === 3 ? 255 : 0;
          else { for (let c = 0; c < 3; c++) col[i * 4 + c] = A.col ? A.col[i * 4 + c] : 255; col[i * 4 + 3] = A.mask ? A.mask[i * 4 + 3] : 255; }
        }
        base.setAttribute('nCol', new THREE.BufferAttribute(col, 4, true));
        if (!rock) base.setAttribute('nWind', new THREE.BufferAttribute(A.wind || new Uint8Array(n * 4), 4, true));
        const b = D.bounds || [-1, 0, -1, 1, 1, 1];
        const sphere = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])).getBoundingSphere(new THREE.Sphere());
        const gm = await Promise.all(D.groups.map(g => (ctx.bridge ? material(g.material, g.params.kind ? g.params : { kind: rock ? 'rock' : 'bark', ...g.params }, g.params.kind === 'bark' ? { wind: mo.wind } : mo) : null)));
        const lods = D.lodGroups.map(lg => lg.map(([s, c], gi) => {
          if (!c) return null;
          if (o.bare && D.groups[gi].params.kind === 'leaf') return null;
          const g = new THREE.BufferGeometry(); g.attributes = { ...base.attributes };
          g.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(D.index.subarray(s, s + c)) : D.index.slice(s, s + c), 1));
          g.boundingSphere = sphere; assets.own(g);
          return { geometry: g, material: gm[gi], tris: c / 3, kind: D.groups[gi].params.kind, v2: D.groups[gi].params.v === 2 };
        }).filter(Boolean));
        variants.push({ heightM: v.heightM ?? b[4], radiusM: v.radiusM ?? Math.max(b[3], b[5]), trunkM: v.trunkM || 0, lods, D });
      }
      return { id, cls: meta.cls || 'tree', kind: meta.kind || 'plant', avg: meta.avg || [0.1, 0.1, 0.1], impostor: meta.impostor || null, variants, standIn: !info, faced: !!info?.tags?.includes('faced') };
    });
  }
  return { load, cutoutTex, resolve: (id, biome) => resolveId(assets, id, biome), clear() { sets.clear(); mats.clear(); texs.clear(); } };
}
