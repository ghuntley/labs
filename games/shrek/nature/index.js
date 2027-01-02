// Terrain, plants, water, dressing and shared props. See README.md.
import * as THREE from '../vendor/three.module.min.js';
import { terrainOf } from '../engine/terrain.js';
import { random, hash, clamp } from '../engine/math.js';
import { TUNE } from './tune.js';
import { Field, regionBox, regionDist, regionMask, fbm, smooth, roamDistance } from './field.js';
import { buildTerrain, buildBackdrop, groundOf, trimArrays, GROUNDS, splat } from './terrain.js';
import { createFoliage, F } from './foliage.js';
import { createFlora, Grove, place, occupancy, infoOf, kindOf, KINDS } from './flora.js';
import { Grass } from './grass.js';
import { createWater } from './water.js';
import { BIOMES, biomeOf, guessBiome, normNature, plotsOf } from './biomes.js';
import { createDecals } from './decals.js';
import { createProps } from './props.js';
import { createClutter, THEME_PLANTS } from './clutter.js';

export { TUNE, BIOMES, GROUNDS, KINDS };

const RES = [96, 160, 224, 288, 320];
const asRegion = a => (Array.isArray(a) ? (a.length === 3 ? { disc: a } : { area: a }) : a);

export async function createNature(R) {
  const foliage = createFoliage(R), flora = createFlora(R, foliage), water = createWater(R);
  const decals = createDecals(R), props = createProps(R, { flora, decals });
  const clutter = createClutter(R, { props, decals, flora });
  let cur = null;                 // the dressed set
  const loose = new Set();        // groves and terrain made by direct calls

  const density = () => R.q.density;
  const fieldFor = world => (cur && (!world || cur.field.world === world) ? cur.field : (() => { const f = new Field(world, world?.def || {}, { res: 128 }); f.occupy(normNature(world?.def?.nature).avoid || []); return f; })());

  function plantInto(grove, spec, field, o = {}) {
    const k = kindOf(spec.kind);
    if (!k) { console.warn(`nature: unknown plant ${spec.kind}`); return []; }
    const items = place(spec, field, { density: density(), ...o });
    grove.add(k, items, spec);
    return items;
  }
  function shadeUnder(field, k, items) {
    const I = infoOf(k); if (I.cls !== 'tree' && !(I.cls === 'rock' && I.r > 1)) return;
    const V = flora.variants(k), M = V?.[0]?.[0], cr = M ? Math.min(9, (M.hi[0] - M.lo[0]) * .4) : 4;
    for (const it of items) {
      if (I.cls === 'tree') field.stamp(field.shade, it.x, it.z, Math.max(1.5, cr * it.s), .8, 1);
      field.stamp(field.block, it.x, it.z, (M?.r || I.r) * it.s * 1.3 + .2, 1, .5);
    }
  }

  const N = {
    tune: TUNE, flora, water: spec => water.make(spec, cur?.field), kinds: KINDS,
    get field() { return cur?.field || null; },
    async preload(ch) { if (ch?.sets?.length) foliage.load().catch(() => {}); },

    // Ground mesh for def.terrain. Returns a group that fills in once textures load.
    terrain(def, o = {}) {
      const d = def.terrain ? def : { terrain: def }, T = terrainOf(d.terrain);
      const field = new Field({ terrain: T, def: d, list: [], near: () => [] }, d, { res: RES[R.q.level] }); field.occupy();
      const g = new THREE.Group(); g.name = 'terrain';
      g.userData.ready = buildTerrain(R, field, groundOf({ ...d, nature: { ...normNature(d.nature), ...(o.ground ? { ground: o.ground } : {}) } }, biomeOf(d) || BIOMES[guessBiome(d)]), o).then(t => { g.add(t); g.userData.dispose = () => { t.userData.dispose(); loose.delete(g); }; return g; });
      loose.add(g); return g;
    },
    // One plant or rock. o: { scale, seed, variant, yaw, tint, moss, lod }
    plant: (kind, o = {}) => flora.single(kind, o),
    // Many plants. spec: { kind, area | ring | disc | path | poly | points, count, density, scale, avoid, seed, ... }
    scatter(spec, world) {
      const field = fieldFor(world || cur?.field.world), grove = new Grove(R, flora), k = kindOf(spec.kind);
      const go = () => { plantInto(grove, spec, field, { box: [-30, -30, 30, 30] }); grove.build(); grove.update(0, R.camera, true); };
      if (k && flora.has(k)) go(); else if (k) grove.root.userData.ready = flora.need([k]).then(go);
      grove.root.userData.dispose = () => { grove.dispose(); loose.delete(grove); };
      loose.add(grove); return grove.root;
    },
    ripple: (pos, k = 1) => water.ripple(pos, k),
    waterAt: (x, z) => water.levelAt(x, z)?.y ?? null,
    waterKind: (x, z) => water.levelAt(x, z)?.body.spec.kind ?? null,
    decal: (kind, pos, normal = [0, 1, 0], o = {}) => decals.make(kind, pos, normal, o, cur?.field),
    // Shared prop, origin at base centre. Returns null for unknown ids.
    prop: (id, p = {}) => props.make(id, p),

    async dress(ctx, built = {}) {
      const { def, root, g } = ctx, world = ctx.world || g?.world, fx = ctx.fx;
      const out = new THREE.Group(); out.name = 'nature'; root.add(out);
      R.world = world; R.fx = fx || R.fx;
      const handles = [], disposers = [];
      if (def.nature === false) {
        cur = null;
        const waters = built.water !== false ? (def.water || []).filter(w => w.kind !== 'lava').map(w => water.make(w, null)) : [];
        waters.forEach(w => out.add(w));
        if (fx && built.water !== false) for (const w of def.water || []) if (w.kind === 'lava') handles.push(fx.lava(w));
        return { root: out, update() {}, dispose() { handles.forEach(h => h.remove()); waters.forEach(w => w.userData.dispose()); out.removeFromParent(); } };
      }
      const nat = normNature(def.nature), lvl = R.q.level, seed = nat.seed ?? (hash(def.id || 'set') % 9973);
      const r = random(seed + 11), B = biomeOf(def), T = world?.terrain;
      const interior = !!(def.env?.interior ?? R.look?.interior);
      const waters = (def.water || []).filter(w => w.kind !== 'lava');
      const field = new Field(world, { ...def, nature: nat }, { res: T ? RES[lvl] : Math.min(160, RES[lvl]), water: def.water || [] });
      field.occupy(nat.avoid || []);
      for (const p of Object.values(def.props || {})) if (p?.pos && p.visible !== false) { const s = p.size || [1, 1, 1]; field.stamp(field.block, p.pos[0], p.pos[p.pos.length === 2 ? 1 : 2], Math.max(s[0], s[2]) * .6, 1, .3); field.keep.push([p.pos[0], p.pos[p.pos.length === 2 ? 1 : 2]]); }
      const grove = new Grove(R, flora);
      cur = { field, grove, def, grass: null };

      // ---- layout
      const b = def.bounds || world?.bounds || [-50, -10, -50, 50, 30, 50];
      const play = [Math.max(b[0], field.x0), Math.max(b[2], field.z0), Math.min(b[3], field.x0 + field.w), Math.min(b[5], field.z0 + field.d)];
      const whole = [field.x0, field.z0, field.x0 + field.w, field.z0 + field.d];
      const grow = (bx, m) => [Math.max(whole[0], bx[0] - m), Math.max(whole[1], bx[1] - m), Math.min(whole[2], bx[2] + m), Math.min(whole[3], bx[3] + m)];
      const dens = nat.density ?? 1;
      const specs = [], explicit = [...(nat.plants || []), ...(nat.scatter || [])];
      const G = groundOf({ ...def, nature: nat }, B || (T && (!def.terrain.surface || def.terrain.surface === 'grass') ? BIOMES[guessBiome(def)] : null));

      // centre of play: authored, else the middle of the marks
      let centre = nat.center || nat.centre;
      if (!centre) centre = field.keep.length ? [field.keep.reduce((s, k) => s + k[0], 0) / field.keep.length, field.keep.reduce((s, k) => s + k[1], 0) / field.keep.length] : [(play[0] + play[2]) / 2, (play[1] + play[3]) / 2];
      const clearR = nat.clear ?? B?.clear ?? 0;
      const clearings = (nat.clearings || []).map(asRegion);
      const inClearing = (x, z, pad = 0) => clearings.some(c => regionDist(c, x, z) < pad);

      let plots = [];
      if (B || nat.crops) {
        const reach = nat.reach ?? 55;
        const fb = [Math.max(play[0], centre[0] - reach), Math.max(play[1], centre[1] - reach), Math.min(play[2], centre[0] + reach), Math.min(play[3], centre[1] + reach)];
        plots = plotsOf(B, nat, fb, r);
        for (const p of plots) if (p.soil !== false) G.paint.push({ ...p, i: soilLayer(G), edge: 1.2, rough: .4 });
      }
      const inPlot = (x, z, pad = 0) => plots.some(p => regionDist(p, x, z) < pad);
      const theme = nat.theme === undefined ? B?.theme : nat.theme;

      if (B) {
        const tk = (nat.trees === false ? 0 : nat.trees ?? 1) * dens, pk = (nat.cover === false ? 0 : nat.cover ?? 1) * dens;
        const skip = new Set(nat.skip || []);
        const treeBox = grow(play, 20), plantBox = grow(play, 6);
        const open = (x, z) => { const d = Math.hypot(x - centre[0], z - centre[1]) + fbm(x / 20, z / 20, seed, 2) * clearR * .6; return d > clearR && !inClearing(x, z, 2) && !inPlot(x, z, 3); };
        if (tk > 0) B.trees.forEach(([kind, per, x], i) => { if (!skip.has(kind)) specs.push({ kind, area: treeBox, density: per / infoOf(kind).per * tk, seed: seed + i, where: open, tint: infoOf(kind).cls === 'tree' ? B.tint : undefined, markGap: 4, ...x }); });
        // Woodland closes in beyond the ground people walk on. Sets that open a view keep it.
        const belt = nat.belt ?? (nat.backdrop?.open !== undefined || nat.backdrop === false ? 0 : 1);
        if (B.belt && belt && tk > 0 && T) {
          const roam = roamDistance(field, clearings, centre, clearR), from = TUNE.beltFromM, to = from + TUNE.beltDepthM;
          const fenced = (world?.list || []).some(c => c.src?.ghost);
          const inBelt = (x, z) => { const d = roam(x, z); return d > from && d < to && (fenced || x < play[0] || x > play[2] || z < play[1] || z > play[3] || d > from * 1.6) && !inPlot(x, z, 3); };
          const box = grow(play, to); let hit = 0, tot = 0;
          for (let x = box[0]; x < box[2]; x += 6) for (let z = box[1]; z < box[3]; z += 6) { tot++; if (inBelt(x, z)) hit++; }
          const share = hit / Math.max(1, tot);
          B.belt.forEach(([kind, per, x], i) => {
            if (skip.has(kind)) return; const I = infoOf(kind), tree = I.cls === 'tree';
            if (!tree && pk <= 0) return;
            specs.push({ kind, area: box, density: per / I.per * share * belt * Math.min(1.2, tree ? Math.max(.6, tk) : 1), seed: seed + 400 + i, where: inBelt, slope: .5, markGap: 8, _max: tree ? 160 : 260, ...(tree ? { tint: B.tint } : { range: 1.6, shadow: false }), ...x });
          });
        }
        if (pk > 0) B.plants.forEach(([kind, per, x], i) => {
          if (skip.has(kind)) return; const I = infoOf(kind), big = I.cls === 'bush' || I.r > 1;
          specs.push({ kind, area: plantBox, density: per / I.per * pk, seed: seed + 50 + i, where: (px, pz) => !inPlot(px, pz, .5) && !(big && inClearing(px, pz)), ...(B.tint && I.cls === 'bush' ? { tint: B.tint } : {}), ...x });
        });
      } else if (theme && THEME_PLANTS[theme] && nat.clutter !== false && TUNE.on.clutter) {
        THEME_PLANTS[theme].forEach(([kind, per, x], i) => specs.push({ kind, area: grow(play, 4), density: per / infoOf(kind).per * dens * (nat.clutter ?? 1), seed: seed + 90 + i, ...x }));
      }
      for (const [i, p] of plots.entries()) specs.push({ ...p, density: (p.density ?? 1) * dens, seed: seed + 200 + i, where: (x, z) => !inClearing(x, z), pathGap: .8, markGap: 2.5, _max: Math.round([1500, 4000, 8000, 14000, 20000][lvl] / Math.sqrt(plots.length)) });
      // authored crops paint their own soil
      for (const s of explicit) if (infoOf(s.kind)?.cls === 'crop' && !s.points && s.soil !== false && (s.area || s.disc || s.poly || s.ring)) G.paint.push({ area: s.area, disc: s.disc, poly: s.poly, ring: s.ring, i: soilLayer(G), edge: 1.2, rough: .4 });

      // stones break the surface of streams
      if (T && nat.clutter !== false) for (const [i, w] of waters.entries()) if (w.path && w.stones !== false && (w.kind === 'stream' || w.stones)) {
        specs.push({ kind: 'rocks', path: w.path, width: (w.width || 4) * .8, density: 1.2 * (w.stones || 1), wade: 9, slope: 1, scale: [.8, 1.4], seed: seed + 300 + i, moss: .2, _max: 80 });
        specs.push({ kind: 'pebbles', path: w.path, width: (w.width || 4), density: 3, anywhere: true, scale: [1.5, 3], seed: seed + 320 + i, _max: 150 });
      }

      // `grass` over a region drives the blade grass instead of card tufts
      const grassZones = explicit.filter(s => s.kind === 'grass' && !s.points && !s.tufts);
      const all = [...explicit.filter(s => !grassZones.includes(s)), ...specs];

      const backSpec = nat.backdrop ?? (T && built.terrain !== false && !interior ? B?.backdrop || BIOMES[guessBiome(def)].backdrop : false);
      const farKinds = backSpec && TUNE.on.backdrop ? (backSpec.trees === 0 || backSpec.trees === false ? [] : nat.far || B?.far || BIOMES[guessBiome(def)].far) : [];
      const wantWater = built.water !== false && waters.length;
      await Promise.all([all.length || farKinds.length ? flora.need([...all.map(s => s.kind), ...farKinds]) : null, wantWater ? water.ready() : null]);

      const taken = occupancy(12);
      const placed = [];
      for (const s of all) {
        const k = kindOf(s.kind); if (!k) { console.warn(`nature: unknown plant ${s.kind}`); continue; }
        const items = plantInto(grove, s, field, { taken, box: play, max: s._max || s.max || (infoOf(k).cls === 'crop' ? 12000 : 4000), density: density() * (explicit.includes(s) ? dens : 1) });
        shadeUnder(field, k, items); placed.push([k, items]);
      }

      // ---- ground
      if (T && built.terrain !== false) {
        R.groundLib = G.layers[0];
        const t = await buildTerrain(R, field, G, { seed, shadows: nat.terrainShadows }); out.add(t); disposers.push(t.userData.dispose);
      } else if (T) splat(field, G, seed);

      // ---- backdrop and distant treeline
      if (backSpec && TUNE.on.backdrop) {
        const bd = buildBackdrop(R, field, backSpec === true ? 'hills' : backSpec, { seed, edge: T ? undefined : field.floor }); out.add(bd.mesh); disposers.push(bd.mesh.userData.dispose);
        cur.backdrop = bd;
        const tk = typeof bd.spec.trees === 'number' ? bd.spec.trees : 1;
        if (farKinds.length && tk > 0 && nat.far !== false) {
          // distant woodland is drawn as whole stands; lone trees only dot the nearer edge
          const kinds = [...new Set(farKinds.map(k => GROVE[kindOf(k)] || kindOf(k)).filter(Boolean))], lone = farKinds.map(kindOf).filter(k => GROVE[k]);
          const rocky = !lone.length && kinds[0] === 'spire';
          const n = Math.round([50, 110, 170, 240, 320][lvl] * tk * (rocky ? .3 : 1)), lists = new Map();
          const cx = field.x0 + field.w / 2, cz = field.z0 + field.d / 2;
          for (let i = 0, tries = n * 6; i < n && tries--; ) {
            const a = r() * 6.283, sx = Math.sin(a), sz = Math.cos(a), k0 = 1 / Math.max(Math.abs(sx) / (field.w / 2), Math.abs(sz) / (field.d / 2)), out = 6 + r() ** 1.7 * 420, d = k0 + out;
            const x = cx + sx * d, z = cz + sz * d;
            if (!rocky && r() > bd.wood(x, z) * 1.2 + (tk > 1.2 ? .3 : 0)) continue;
            const single = lone.length && out < 60 && r() < .5;
            const k = single ? lone[Math.floor(r() * lone.length)] : kinds[Math.floor(r() * kinds.length)];
            const s = rocky ? r.range(1.5, 3.5) * (1 + out / 300) : single ? r.range(.9, 1.4) : r.range(.7, 1.2) * (1 + out / 500) * (k === 'grove_fir' && lone.includes('redwood') ? 1.5 : 1);
            const y = Math.min(bd.height(x, z), bd.height(x + 6 * s, z), bd.height(x - 6 * s, z), bd.height(x, z + 6 * s), bd.height(x, z - 6 * s));
            if (!lists.has(k)) lists.set(k, []);
            lists.get(k).push({ x, y: y - .5, z, yaw: r() * 6.283, s, sy: single || rocky ? 1 : r.range(.85, 1.15), v: Math.floor(r() * 9), t: r() }); i++;
          }
          for (const [k, l] of lists) grove.add(k, l, { lod: 2, shadow: false, far: true, tint: B?.tint, ...(k === 'spire' && B?.id === 'waste' ? { mat: 'cliff', rockTint: '#8a8688' } : {}) });
        }
      }
      grove.build(); grove.fillAll(); out.add(grove.root);

      // ---- grass
      const gs = nat.grass;
      if (gs !== false && (T || gs) && lvl >= 1) {
        const base = B ? B.grass : BIOMES[guessBiome(def)].grass;
        let o = gs === true || gs === undefined ? (base && (B || T) ? { ...base } : null) : typeof gs === 'number' ? { ...(base || BIOMES.meadow.grass), density: gs } : { ...(base || BIOMES.meadow.grass), ...gs };
        if (!o && grassZones.length) o = { ...BIOMES.meadow.grass };
        if (o) {
          if (!field.grass || o.everywhere) { field.grass = Float32Array.from(field.block, (v, i) => (1 - v) * smooth(.05, -.15, field.wet[i]) * smooth(-.3, .5, field.path[i])); }
          if (grassZones.length && gs === undefined && !B) {
            const z0 = grassZones;
            field.each(whole, 0, (c, x, z) => { let m = 0; for (const s of z0) m = Math.max(m, regionMask(s, x, z, 3) * (s.density ?? 1)); field.grass[c] *= Math.min(1, m * 1.2); });
          } else if (o.area || o.disc || o.poly || o.ring || o.zones) {
            const zs = o.zones || [o];
            field.each(whole, 0, (c, x, z) => { let m = 0; for (const s of zs) m = Math.max(m, regionMask(s, x, z, 2)); field.grass[c] *= m; });
          }
          for (const c of clearings) if (c.mow !== false) field.each(regionBox(c, whole), 2, (i, x, z) => { field.grass[i] *= 1 - (c.mow ?? .5) * regionMask(c, x, z, 2); });
          o.density = (o.density ?? 1) * Math.min(1.5, dens);
          cur.grass = new Grass(R, field, o); out.add(cur.grass.root);
        }
      }

      // ---- water
      if (wantWater) for (const w of waters) {
        const m = water.make(w, field); out.add(m);
        if (m.userData.foot && fx && w.mist !== false) handles.push(fx.emit('waterfall_mist', { pos: m.userData.foot, size: [w.width || 4, 2, 2], keep: true }));
        if (w.kind === 'mud' && fx && w.bubbles !== false && lvl >= 1) { const bx = regionBox(w, [-5, -5, 5, 5]); handles.push(fx.emit('bubbles', { pos: [(bx[0] + bx[2]) / 2, w.y ?? 0, (bx[1] + bx[3]) / 2], size: [Math.min(8, (bx[2] - bx[0]) * .6), .1, Math.min(8, (bx[3] - bx[1]) * .6)], color: '#5a4028', keep: true })); }
      }
      if (fx) for (const w of def.water || []) if (w.kind === 'lava' && built.water !== false) handles.push(fx.lava(w));

      // ---- decals and clutter
      const dlist = [...(nat.decals || [])];
      if (B?.decals && nat.clutter !== false) for (const [kind, per] of B.decals) {
        const n = Math.min(60, Math.round((play[2] - play[0]) * (play[3] - play[1]) / 100 * per * dens));
        for (let i = 0; i < n; i++) { const x = r.range(play[0], play[2]), z = r.range(play[1], play[3]); if (field.free(x, z, 1)) dlist.push({ kind, pos: [x, field.height(x, z), z], size: r.range(2, 5) }); }
      }
      if (dlist.length && TUNE.on.decals) { const d = await decals.batch(dlist, field); out.add(d); disposers.push(d.userData.dispose); }
      if ((theme || nat.items || nat.zones || nat.dress) && nat.clutter !== false && TUNE.on.clutter && (lvl >= 1 || nat.items)) {
        try {
          const c = await clutter.build({ theme, def, nat, field, world, root, play, r, k: dens * (typeof nat.clutter === 'number' ? nat.clutter : 1), interior, biome: !!B });
          if (c) { out.add(c); disposers.push(c.userData.dispose); }
        } catch (e) { console.warn('nature: clutter', e); }
      }

      // ---- atmosphere
      let amb = [], ambNight = null;
      const shafts = [];
      const atmos = nat.fx ?? nat.ambience ?? (B && TUNE.on.ambience ? B.fx : null);
      const setAmb = night => {
        for (const h of amb) h.stop(); amb = []; ambNight = night;
        if (!fx || !atmos || lvl < 1) return;
        const list = Array.isArray(atmos) ? atmos : atmos[night ? 'night' : 'day'] || [];
        for (const e of list) { const o = typeof e === 'string' ? { fx: e, follow: true } : e; handles.push(amb[amb.push(fx.emit(o.fx || o.name, { keep: true, ...o })) - 1]); }
      };
      const isNight = () => (R.look?.stars || 0) > .3;
      setAmb(isNight());
      const ns = nat.shafts ?? B?.shafts ?? 0;
      if (ns && lvl >= 1 && !interior) {
        const spots = Array.isArray(ns) ? ns : [];
        if (!Array.isArray(ns)) for (let i = 0, t = 60; spots.length < ns && t--; ) {
          const a = r() * 6.283, d = r.range(6, 32), x = centre[0] + Math.sin(a) * d, z = centre[1] + Math.cos(a) * d;
          if (field.at(field.block, x, z) < .3 && spots.every(s => Math.hypot(s[0] - x, s[2] - z) > 9)) spots.push([x, field.height(x, z), z]);
        }
        for (const s of spots) { const p = s.length === 2 ? [s[0], field.height(s[0], s[1]), s[1]] : s; shafts.push({ to: p, h: R.addShaft({ from: p, to: p, r: r.range(1.2, 2.6), r1: 0, intensity: 0, noise: .8 }), k: r.range(.5, 1), len: B?.shaftH || 13 }); }
        for (const s of shafts) s.h.shaft.r1 = s.h.shaft.r0 * 1.3;
      }
      const aimShafts = () => {
        const L = R.look; if (!L) return; const d = R.lightDir, k = clamp(L.sunI / 3, 0, 1.2) * (isNight() ? .5 : 1);
        for (const s of shafts) { const S = s.h.shaft, len = s.len / Math.max(.35, d.y); S.b.set(s.to[0], s.to[1] - .5, s.to[2]); S.a.copy(S.b).addScaledVector(d, len); S.base = s.k * k * .7; }
      };
      aimShafts();
      F.fTint.value.set(nat.tint || '#ffffff');

      const me = cur;
      return {
        root: out, field, grove, placed,
        update(dt) {
          grove.update(dt, R.camera);
          if (me.grass) { const p = R.camera.position, jump = !me.gp || me.gp.distanceToSquared(p) > 400; (me.gp ||= new THREE.Vector3()).copy(p); me.grass.update(R.camera, jump); }
          if (shafts.length) aimShafts();
          if (atmos && !Array.isArray(atmos) && isNight() !== ambNight) setAmb(isNight());
        },
        dispose() {
          for (const h of handles) h?.remove ? h.remove() : h?.stop?.();
          for (const s of shafts) s.h.remove();
          for (const d of disposers) d?.();
          grove.dispose(); me.grass?.dispose(); water.clear(); props.clear?.();
          F.fTint.value.set(1, 1, 1); for (const v of F.fBend.value) v.w = 0; F.fSee.value.w = 0;
          out.removeFromParent(); if (cur === me) cur = null;
        },
      };
    },

    update(dt, g) {
      if (g) R.g = g;
      for (const l of loose) if (l instanceof Grove) { if (l.root.parent) l.update(dt, R.camera); else if (l.seen) l.root.userData.dispose(); l.seen ||= !!l.root.parent; }
      water.update(dt, g); props.update?.(dt, g); decals.update?.(dt);
      if (!g || !cur) return;
      const cam = R.camera.position, B = F.fBend.value;
      if (TUNE.on.bend) {
        const near = [];
        for (const a of g.actors.values()) { if (!a.visible || a.gone || a.mode === 'fly') continue; const d = (a.pos[0] - cam.x) ** 2 + (a.pos[2] - cam.z) ** 2; if (d < 1600) near.push([d, a]); }
        near.sort((a, b) => a[0] - b[0]);
        for (let i = 0; i < B.length; i++) { const a = near[i]?.[1]; if (a) B[i].set(a.pos[0], a.pos[1], a.pos[2], a.r * (a.size || 1) + TUNE.bendRadiusM * .6); else B[i].w = 0; }
      }
      // keep the hero readable through foliage while the follow camera is in use
      const p = g.player, on = TUNE.on.seeThrough && p && p.visible && g.cam?.mode === 'follow' && !g.cine && !R.capture;
      if (on) F.fSee.value.set(p.pos[0], p.pos[1] + p.h * .6, p.pos[2], TUNE.seeThroughRadiusM * clamp(p.h / 1.8, .4, 1.5)); else F.fSee.value.w = 0;
    },
    trim() {
      for (const l of [...loose]) l instanceof Grove ? l.root.userData.dispose() : l.userData.dispose?.();
      loose.clear(); trimArrays(); flora.trim(); props.trim?.(); decals.trim?.();
    },
  };
  R.nature = N;
  return N;
}

const GROVE = { oak: 'grove', elm: 'grove', sycamore: 'grove', birch: 'grove', pine: 'grove_fir', redwood: 'grove_fir', cypress: 'grove_fir', swamp_tree: 'grove_marsh', willow: 'grove_marsh' };

function soilLayer(G) {
  let i = G.layers.indexOf('dirt');
  if (i < 0) { i = Math.min(G.layers.length, 7); G.layers[i] = 'dirt'; G.tint[i] = '#e8c0b0'; }
  return i;
}
