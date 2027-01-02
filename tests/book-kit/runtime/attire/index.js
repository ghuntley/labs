// attire: hair, clothing, armour and their secondary motion. See README.md.
import * as THREE from '../three.js';
import { registerMaterial } from '../core/engine.js';
import { BONES } from '../core/rig.js';
import { rng } from '../core/util.js';
import { CATALOG, extendCatalog } from './catalog.js';
import { FABRICS, HAIR_COLORS, WEAVE_IDS } from './fabrics.js';
import { normalize, colorOf, fabricOf, isMinor, modestColor, modestFabric, coversBody, MODEST_LIMITS, MODEST_BASE, STATES } from './recipe.js';
import { TUNING, TIERS } from './tuning.js';
import { decode, octDecode } from './pack.js';
import { makePalette, writeSlot, weaveArray, PATTERNS } from './material.js';
import { makeDecals, normDecal, EMBLEMS } from './decal.js';
import { coverGeometry, coverColors, coverSafe } from './cover.js';
import * as hair from './hair.js';

export { CATALOG, FABRICS, HAIR_COLORS, TUNING, PATTERNS, EMBLEMS, normalize, isMinor };
const slotOf = id => CATALOG[id]?.slot;
const HARD = ['metal', 'paint', 'hard', 'glow'];
const ORDER = { base: 0, feet: 1, bottom: 2, full: 3, top: 3, hands: 4, armour: 5, outer: 6, gear: 7, acc: 7, jewel: 8, face: 9, head: 10 };
const layerOf = M => Math.max(0, ...(M.items || []).map(i => ORDER[slotOf(i.id)] ?? 5));

const STATE_SLOT = { wear: ['A', 'x'], dirt: ['A', 'y'], fray: ['A', 'z'], wet: ['A', 'w'], snow: ['B', 'x'], damage: ['B', 'y'], frost: ['B', 'x'] };

export async function install(engine, options = {}) {
  if (engine.services.attire) return engine.services.attire;
  const base = options.base ?? 'attire/';
  const T = { ...TUNING, ...(options.tuning || {}) };
  let tier = TIERS[engine.q.name] || TIERS.high;
  const gl = engine.backend === 'gl' ? await import('./gl/index.js') : null;

  // ------------------------------------------------------------ shared resources
  let manifest = null, shared = null;
  const assets = new Map(), looks = new Set();
  const path = p => (p.startsWith('./') ? p.slice(2) : /^(\/|https?:|blob:|data:)/.test(p) ? p : base + p);
  async function getManifest() {
    if (!manifest) {
      // garments in index.bin, grooms in hair.bin
      const one = f => engine.assets.pack(path(f)).then(p => p.meta, () => ({ items: {} }));
      manifest = Promise.all([one('index.bin'), one('hair.bin')]).then(([a, h]) => { extendCatalog(h.catalog); extendCatalog(hair.CATALOG || hair.catalog); return { ...a, hair: h, items: { ...a.items, ...h.items } }; });
    }
    return manifest;
  }
  async function getShared() {
    if (!shared) shared = (async () => {
      const man = await getManifest(), s = { weave: null, marks: null, index: {}, bytes: 0 };
      if (tier.weave && gl && man.weaves !== false) {
        try {
          const ids = man.weaves || WEAVE_IDS;
          const [w, marks] = await Promise.all([weaveArray(engine, man.tiles ? id => path(man.tiles + id + '.webp') : path(man.weave || 'shared/weave.webp'), ids, tier.weave, man.weaves), engine.assets.texture(path('shared/marks.webp'), { srgb: false, max: Math.min(1024, tier.tex) })]);
          Object.assign(s, { weave: w.texture, index: w.index, marks, bytes: w.bytes });
        } catch (e) { console.warn('attire: shared textures missing', e.message); }
      }
      return s;
    })();
    return shared;
  }
  let sharedNow = { weave: null, marks: null, index: {} };

  // ------------------------------------------------------------ materials
  const layerFor = f => sharedNow.index[fabricOf(f).weave] ?? sharedNow.index.twill ?? sharedNow.index.plain ?? 0;
  function clothMat(o) {
    const entries = o.entries.map(e => ({ ...e, layer: layerFor(e.fabric) }));
    const avg = entries[0] ? colorOf(entries[0].color ?? fabricOf(entries[0].fabric).hex) : [0.5, 0.5, 0.5];
    if (!gl) {
      const f = fabricOf(entries[0]?.fabric);
      const m = engine.material('standard', { ...(o.extra || {}), color: new THREE.Color(...avg), roughness: f.rough, metalness: f.metal, map: o.map || null, normalMap: o.normalMap || null, ...(o.bake ? { bake: o.bake } : {}) });
      m.side = THREE.DoubleSide; if (o.vertexColors) m.vertexColors = true; m.userData.kit ||= { set() {}, setLight() {} };
      const st = {}; Object.assign(m.userData.kit, { entries, set(n, v) { st[n] = v; }, get: n => st[n] ?? 0, setEntry(i, patch) { Object.assign(entries[i], patch); if (!i && patch.color) m.color?.setRGB(...patch.color); } });
      return m;
    }
    const pal = makePalette(entries);
    const m = gl.clothMaterial(engine, { ...o, palette: pal, weave: sharedNow.weave, marks: sharedNow.marks, detail: T.clothDetail });
    const kit = m.userData.kit, U = kit.uniforms || m.uniforms || {}, inner = kit.set?.bind(kit);
    const st = {};
    kit.uniforms = U;
    kit.set = (n, v) => {
      const s = STATE_SLOT[n];
      if (!s) {
        if (gl.fxSet(U, n, v, colorOf, gain(o))) { st[n] = v; return kit; }
        return n === 'bakeIntensity' || n === 'bakeScale' ? inner?.(n, v) : kit;
      }
      v = Math.min(1, Math.max(0, +v || 0));
      if (o.modest && MODEST_LIMITS[n] != null) v = Math.min(v, MODEST_LIMITS[n]);
      st[n] = v; const u = U['uState' + s[0]]; if (u) u.value[s[1]] = v;
    };
    kit.get = n => st[n] ?? 0;
    kit.entries = entries;
    kit.setEntry = (i, patch) => { Object.assign(entries[i], patch); entries[i].layer = layerFor(entries[i].fabric); writeSlot(pal.image.data, i, entries[i]); pal.needsUpdate = true; };
    m.addEventListener('dispose', () => pal.dispose());
    m.userData.avg = avg; m.userData.attire = true;
    for (const s of STATES) if (o[s] != null) kit.set(s, o[s]);
    return m;
  }
  registerMaterial(engine.backend, 'cloth', p => {
    if (p.attire) return clothMat(p.attire);
    const side = p.side === 'front' ? THREE.FrontSide : p.side === 'back' ? THREE.BackSide : typeof p.side === 'number' ? p.side : undefined;
    // a painted or vertex-coloured mesh keeps its own colours
    const painted = !!(p.map || p.vertexColors), extra = {};
    for (const k of ['roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'emissive', 'emissiveIntensity', 'alphaMap', 'alphaTest', 'transparent', 'opacity', 'depthWrite', 'normalScale']) if (p[k] != null) extra[k] = p[k];
    if (p.ormMap?.isTexture) { extra.roughnessMap ||= p.ormMap; extra.metalnessMap ||= p.ormMap; extra.aoMap ||= p.ormMap; }
    if (extra.roughnessMap || extra.metalnessMap) { if (p.roughness != null) extra.roughness = p.roughness; if (p.metalness != null) extra.metalness = p.metalness; }
    if (p.normalK && !extra.normalScale) extra.normalScale = [p.normalK, -p.normalK];
    if (Array.isArray(extra.emissive)) extra.emissive = new THREE.Color(...extra.emissive);
    const m = clothMat({ entries: [{ fabric: p.fabric || 'cotton', color: p.color ?? p.hex ?? (painted ? [1, 1, 1] : undefined), rough: p.roughness, metal: p.metalness, wear: p.wear ?? 0, scale: p.scale, detail: p.detail, pattern: p.pattern, glow: p.glow }],
      map: p.map, normalMap: p.normalMap, uvm: p.uvm || 1, side, extra, vmask: !!p.mask, bake: p.bake, cutaway: p.cutaway, vertexColors: !!p.vertexColors, character: p.character ?? false, attireOwned: !!p.character });
    if (p.avg) m.userData.avg = colorOf(p.avg);
    for (const s of STATES) if (s !== 'wear' && p[s] != null) m.userData.kit.set(s, p[s]);
    return m;
  });

  const gain = o => ({ flash: T.flashGain * (o.attireOwned ? 1 : (engine.comfort?.flash ?? 1)), glow: T.glowGain, aura: T.glowGain, glitch: o.attireOwned ? 1 : (engine.comfort?.flash ?? 1) });

  // ------------------------------------------------------------ loading
  function loadAsset(file) {
    if (!assets.has(file)) assets.set(file, (async () => {
      const pk = await engine.assets.pack(path(file)), M = pk.meta;
      const a = { file, meta: M, pk, refs: 0 };
      if (M.type === 'wear') {
        const dir = file.slice(0, file.lastIndexOf('/') + 1);
        const tex = k => engine.assets.texture(path(M.rel ? dir + M.maps[k] : M.maps[k]), { srgb: false, repeat: false, max: k === 'm' ? Math.max(256, tier.tex / 2) : tier.tex });
        const [n, s, m] = await Promise.all(['n', 's', 'm'].map(tex));
        a.maps = { n, s, m };
        Object.assign(a, { pos: decode(pk, 'pos'), nrm: octDecode(decode(pk, 'nrm')), uv: decode(pk, 'uv'), j: pk.arrays.j, w: pk.arrays.w, aux: pk.arrays.aux, idx: decode(pk, 'idx') });
      } else if (api._loadHair) await api._loadHair(a);
      return a;
    })().catch(e => { assets.delete(file); throw e; }));
    return assets.get(file);
  }

  /** Which asset files realise a normalised recipe. */
  async function resolve(R, who) {
    const man = await getManifest(), items = man.items || {}, sex = who.sex;
    const fileOf = id => { const e = items[id]; if (!e) return null; return typeof e === 'string' ? e : ((who.minor && ((who.age < 11 && e.c) || e.t)) || e[sex] || e.file || e.m || e.f || e.t || e.c); };
    const out = [], missing = [];
    const want = R.items.map(i => i.id);
    const whole = R.outfit && items[R.outfit];
    let rest = want;
    if (whole) {
      const has = whole.items || CATALOG[R.outfit]?.items || [];
      out.push({ file: fileOf(R.outfit), only: new Set(want) }); rest = want.filter(i => !has.includes(i));
    }
    for (const id of rest) { if (id === MODEST_BASE) continue; const f = fileOf(id); if (f) out.push({ file: f }); else missing.push(id); }
    for (const g of [R.hair, R.beard]) if (g) { const f = fileOf(g.style); if (f) out.push({ file: f, groom: g }); else missing.push(g.style); }
    return { list: out, missing };
  }

  const whoOf = fig => { const m = fig.meta || {}; return { minor: isMinor(fig), age: +(m.age ?? fig.age ?? 30), skin: m.skin, hair: m.hair, sex: m.sex === 'f' || m.sexK < 0.5 ? 'f' : 'm' }; };

  // ------------------------------------------------------------ building
  async function wearPart(look, a, only, last) {
    const fig = look.figure, M = a.meta, R = look.recipe, rand = rng(R.seed + ':' + M.id);
    const byId = Object.fromEntries(R.items.map(i => [i.id, i]));
    const entries = M.palette.map(p => {
      const it = byId[p.item] || { colors: {}, fabrics: {}, state: R.state }, e = { ...p };
      const locked = p.item === MODEST_BASE;
      let c = it.colors[p.name] ?? (p.fixed ? null : R.palette[p.name]) ?? p.color;
      let c2 = it.colors[p.name2 || 'thread'] ?? (p.name2 ? R.palette[p.name2] : null) ?? p.color2;
      if (it.fabrics[p.name]) { e.fabric = it.fabrics[p.name]; delete e.rough; if (!it.colors[p.name] && !R.palette[p.name]) c = null; }
      c = colorOf(c ?? fabricOf(e.fabric).hex);
      if (R.minor) {
        if (coversBody(p.item) || locked) { if (!['metal', 'paint', 'hard', 'glow'].includes(fabricOf(e.fabric).cls)) { e.fabric = modestFabric(e.fabric); if (p.name === 'main' || locked) c = modestColor(c, R.skin, R.seed); } }
        e.locked = true;
        for (const s in MODEST_LIMITS) if (e[s] != null) e[s] = Math.min(e[s], MODEST_LIMITS[s]);
      }
      if (p.name === 'main') e.pattern = it.pattern ?? (coversBody(p.item) && !HARD.includes(fabricOf(e.fabric).cls) ? R.pattern : null) ?? p.pattern;
      else if (it.pattern?.slots?.[p.name]) e.pattern = it.pattern.slots[p.name];
      const k = 1 + (rand() - 0.5) * 2 * R.vary;
      e.color = c.map(v => v * k); e.color2 = c2;
      for (const s of ['wear', 'dirt', 'damage', 'fray']) if (it.state[s] != null) e[s] = s === 'wear' ? Math.max(it.state[s], 0) : it.state[s];
      return e;
    });
    // slots cut from the same cloth as another follow its colour, fabric and print
    entries.forEach(e => {
      const m = e.like && entries.find(q => q.item === e.item && q.name === e.like); if (!m) return;
      const it = byId[e.item] || { colors: {}, fabrics: {} };
      if (!it.colors[e.name] && !R.palette[e.name]) { e.color = m.color; e.pattern = m.pattern; } else delete e.like;
      if (e.like && it.fabrics[e.like] && !it.fabrics[e.name]) { e.fabric = m.fabric; delete e.rough; }
    });
    let pos = api._fit(look, a);
    const ids = M.items.map(i => i.id), worn = id => (!only || only.has(id)) && (!R.minor || CATALOG[id]?.minor);
    // outgrown sleeves and hems
    const short = {};
    ids.forEach((id, i) => {
      const o = byId[id]?.opts?.outgrown, v = Math.min(1, Math.max(0, o === true ? 1 : +o || 0)), s = slotOf(id);
      if (!v || M.sims?.some(q => q.item === id) || !['top', 'outer', 'full', 'bottom'].includes(s)) return;
      if (!Object.keys(short).length) pos = { ...pos, pos: Float32Array.from(pos.pos) };
      short[id] = v; api._shorten(pos.pos, fig.joints, api._verts(a)[i], v, s !== 'bottom', s === 'bottom' || s === 'full');
    });
    // decals
    let decals = null, aux = a.aux;
    const want = [];
    ids.forEach((id, i) => { if (worn(id)) for (const d of [...(M.items[i].decals || []), ...(byId[id]?.decals || [])]) want.push({ d: normDecal(d), item: i, verts: api._verts(a)[i] }); });
    if (last && R.decals?.length) {
      const all = ids.flatMap((id, i) => (worn(id) ? [...api._verts(a)[i]] : []));
      for (const d of R.decals) { const q = normDecal(d), i = ids.indexOf(q.item); want.push(i >= 0 ? { d: q, item: i, verts: api._verts(a)[i] } : { d: q, item: -1, verts: all }); }
    }
    if (want.length && gl && (typeof OffscreenCanvas !== 'undefined' || typeof document !== 'undefined')) {
      decals = await makeDecals(engine, fig, pos.pos, a.nrm, want.filter(w => w.d), p => p);
      if (decals) { aux = Uint8Array.from(a.aux); api._verts(a).forEach((vs, i) => { for (const v of vs) aux[v * 4 + 3] = i; }); }
    }
    const mat = clothMat({ entries, maps: a.maps, uvm: M.uvm, seed: rand() * 10, tears: !R.minor, modest: R.minor, attireOwned: !!fig.cast, decals, figure: fig });
    if (decals) mat.addEventListener('dispose', () => decals.texture.dispose());
    for (const s of ['wet', 'snow']) {
      const v = Math.max(-1, ...ids.map(id => byId[id]?.state[s] ?? R.state[s] ?? -1));
      if (v >= 0) mat.userData.kit.set(s, v);
    }

    // skeleton: body bones, then this asset's simulated bones
    const bones = [], inv = [], J = fig.joints, nb = BONES.length;
    const bodyBones = fig.skeleton?.bones || fig.bones;
    for (let i = 0; i < M.nb; i++) {
      if (i < nb) { bones.push(fig.bones[i]); inv.push(new THREE.Matrix4().makeTranslation(-J[i * 3], -J[i * 3 + 1], -J[i * 3 + 2])); continue; }
      // helper bones are matched by name; a figure without them uses the canonical owner
      const [name, owner] = M.extra?.[i - nb] || [bodyBones[i]?.name, 0], b = name && fig.bone?.(name);
      if (b && fig.bindOf) { bones.push(b); inv.push(new THREE.Matrix4().makeTranslation(fig.bindOf(name).negate())); }
      else { bones.push(fig.bones[owner]); inv.push(inv[owner].clone()); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(a.nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(a.j, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(a.w, 4, true));
    g.setAttribute('aAux', new THREE.BufferAttribute(aux, 4, true));
    const part = { kind: 'wear', asset: a, mat, geo: g, hidden: new Set(), lod: -1, items: ids, short, entries };
    if (only) part.items.forEach(id => { if (!only.has(id) && id !== MODEST_BASE) part.hidden.add(id); });
    if (R.minor) part.items.forEach(id => { if (!CATALOG[id]?.minor) part.hidden.add(id); });
    part.sim = M.sims && api._motion ? api._motion(look, part, M, bones, inv, pos) : null;
    if (M.sims && !part.sim) for (const s of M.sims) for (let i = 0; i < s.rows * s.cols; i++) { bones.push(fig.bones[0]); inv.push(inv[0]); }
    const mesh = new THREE.SkinnedMesh(g, mat);
    mesh.name = 'attire:' + M.id; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    mesh.userData.kit = { character: true, dynamic: true };
    if (mat.userData.depth) mesh.customDepthMaterial = mat.userData.depth;
    mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
    part.mesh = mesh;
    part.refresh = lod => {
      const L = M.lods[Math.min(lod, M.lods.length - 1)]; let n = 0;
      L.forEach(([, c], i) => { if (!part.hidden.has(part.items[i])) n += c; });
      const idx = new a.idx.constructor(n); let o = 0;
      L.forEach(([s, c], i) => { if (!part.hidden.has(part.items[i])) { idx.set(a.idx.subarray(s, s + c), o); o += c; } });
      g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, n); part.lod = lod; part.tris = n / 3;
      mesh.visible = n > 0;
    };
    return part;
  }

  let serial = 0;
  function mount(fig, part, hide) {
    const name = part.mesh.name;
    if (fig.cast && fig.addPart) {
      const name2 = fig.parts?.[name] ? name + '#' + (++serial) : name; part.name = name2;
      fig.addPart({ name: name2, slot: part.kind === 'wear' ? 'attire' : part.kind, object: part.mesh, hide: hide?.length ? hide : undefined, owns: false, rebind: false, locked: !!part.locked });
      part.unmount = () => { const q = fig.parts?.[name2]; if (q) q.locked = false; fig.removePart?.(name2); };
    }
    else { fig.root.add(part.mesh); if (hide?.length) fig.hide?.(hide, true); part.unmount = () => { part.mesh.removeFromParent(); if (hide?.length) fig.hide?.(hide, false); }; }
  }

  const hasOwnCover = fig => !!fig.locked?.length;
  // Colours the base layer of a minor takes from what is worn over it.
  function dressCover(look) {
    const fig = look.figure, R = look.recipe; if (!R.minor) return;
    const c = coverColors(look.parts.filter(p => !p.base), slotOf);
    if (c) for (const k of ['top', 'bottom']) if (c[k]) c[k] = coverSafe(modestColor(colorOf(c[k]), R.skin, R.seed));
    look.cover = c;
    if (hasOwnCover(fig)) { fig.coverColor?.(c); return; }
    const b = fig._attireBase; if (!b) return;
    const fb = R.items.find(i => i.id === MODEST_BASE)?.colors.main || [0.05, 0.07, 0.1], kit = b.mat.userData.kit;
    kit.setEntry?.(0, { color: c?.top || fb, fabric: modestFabric(c?.fabric || 'jersey') });
    kit.setEntry?.(1, { color: c?.bottom || c?.top || fb.map(v => v * 0.6), fabric: modestFabric(c?.fabric || 'jersey') });
  }
  function baseLayer(fig, look) {
    if (fig._attireBase) return fig._attireBase;
    const g = coverGeometry(fig, look.wearer.body);
    const mat = clothMat({ entries: [0, 1].map(() => ({ item: MODEST_BASE, name: 'main', fabric: 'jersey', color: [0.05, 0.07, 0.1], wear: 0, locked: true })), aux: true, uvm: 1, modest: true, figure: fig });
    mat.transparent = false; mat.opacity = 1; mat.side = THREE.DoubleSide;
    const mesh = new THREE.SkinnedMesh(g, mat); mesh.name = 'attire:' + MODEST_BASE; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
    const bones = fig.skeleton?.bones || fig.bones, inv = fig.skeleton?.boneInverses || bones.map((b, i) => new THREE.Matrix4().makeTranslation(-fig.joints[i * 3], -fig.joints[i * 3 + 1], -fig.joints[i * 3 + 2]));
    mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4()); fig.root.add(mesh);
    const p = { kind: 'wear', base: true, locked: true, mat, geo: g, mesh, items: [MODEST_BASE], hidden: new Set(), lod: 0, tris: g.index.count / 3, refresh(l) { p.lod = l; }, unmount() {} };
    return (fig._attireBase = p);
  }

  function makeLook(fig, R) {
    const look = { figure: fig, recipe: R, refused: R.refused, missing: [], parts: [], meshes: [], hidden: [], hidesHair: false, wind: null, gravity: null, lod: null, state: {}, open: 0,
      carrier: null, inertia: null, floor: undefined, cover: null, covers: false };
    const each = f => look.parts.forEach(f);
    const mats = p => p.mats || [p.mat];
    const safe = (id, c) => (R.minor && coversBody(id) ? modestColor(c, R.skin, R.seed) : c);
    const entriesOf = (p, fn) => {
      const kit = p.mat.userData.kit; if (p.kind !== 'wear' || p.base || !kit.entries) return;
      const done = kit.entries.map(fn);
      kit.entries.forEach((e, i) => {
        let patch = done[i];
        if (!patch && e.like) { const j = kit.entries.findIndex(q => q.item === e.item && q.name === e.like); if (j >= 0 && done[j]) { patch = { ...done[j] }; delete patch.color2; } }
        else if (patch && e.like) delete e.like;
        if (patch) kit.setEntry(i, patch);
      });
    };
    Object.assign(look, {
      set(n, v) {
        if (n === 'flash' && !fig.cast) v = v * (engine.comfort?.flash ?? 1);
        if (R.minor && MODEST_LIMITS[n] != null) v = Math.min(v, MODEST_LIMITS[n]);
        if (R.minor && n === 'open') v = 0;
        // a minor's clothing fades only together with the whole figure
        if (R.minor && (n === 'fade' || n === 'dissolve' || n === 'hologram' || n === 'shimmer')) {
          const whole = (fig.state?.[n] ?? 0) || (n === 'hologram' ? fig.state?.shimmer ?? 0 : 0);
          if (whole !== v) v = whole;
        }
        look.state[n] = v; if (n === 'open') { look.open = v; return look; }
        each(p => mats(p).forEach(m => m.userData.kit?.set(n, v))); return look;
      },
      get: n => look.state[n] ?? 0,
      setColor(id, slot, c) {
        if (c === undefined) { c = slot; slot = 'main'; }
        c = colorOf(c); if (!c) return look;
        each(p => {
          if (p.kind === 'wear') entriesOf(p, e => ((e.item === id || id === '*' || slotOf(e.item) === id) && e.name === slot ? { color: safe(e.item, c) } : null));
          else if (p.id === id || p.kind === id) p.setColor?.(c, slot);
        });
        dressCover(look); return look;
      },
      /** Dyes one slot across every garment of the look, as recipe `colors` does. dye({ main, trim }) sets several. */
      dye(slot, c) {
        const all = typeof slot === 'object' ? slot : { [slot]: c };
        for (const [k, v] of Object.entries(all)) {
          const col = colorOf(v); if (!col) continue; R.palette[k] = col;
          each(p => entriesOf(p, e => (e.name === k && !e.fixed ? { color: safe(e.item, col) } : e.name2 === k || (k === 'thread' && !e.name2) ? { color2: col } : null)));
        }
        dressCover(look); return look;
      },
      setPattern(id, pattern) { each(p => entriesOf(p, e => ((e.item === id || id === '*') && e.name === 'main' ? { pattern: R.minor && typeof pattern === 'object' ? { ...pattern, color: safe(e.item, colorOf(pattern.color ?? pattern.hex)), hex: undefined, color2: safe(e.item, colorOf(pattern.color2 ?? pattern.hex2)), hex2: undefined, colors: undefined } : pattern } : null))); return look; },
      show(id, on = true) {
        each(p => {
          if (p.kind !== 'wear') { if (p.id === id || p.kind === id) p.mesh.visible = on; return; }
          if (p.base) return;
          for (const it of p.items) if (it === id || slotOf(it) === id) {
            if (it === MODEST_BASE || (R.minor && (!on ? coversBody(it) : !CATALOG[it]?.minor))) continue;
            on ? p.hidden.delete(it) : p.hidden.add(it);
          }
          p.refresh(p.lod);
        });
        look.recover?.(); return look;
      },
      setWind(v) { look.wind = v == null ? null : new THREE.Vector3(...(v.isVector3 ? v.toArray() : typeof v === 'number' ? [v, 0, 0] : v)); return look; },
      setGravity(g) { look.gravity = g; return look; },
      /** Riding something fast: cloth ignores most of the travel and the floor under the figure. */
      setCarrier(on, inertia) { look.carrier = on || null; look.inertia = inertia ?? null; return look; },
      setInertia(k) { look.inertia = k ?? null; return look; },
      setFloor(f) { look.floor = f; return look; },
      setLod(n) { if (!(fig.cast && fig.fixedLod == null && n === fig.lod)) look.lod = n; applyLod(look); return look; },
      setLight(s) {
        look.light = s;
        // cast lights the whole figure through one shared slot where the backend has them
        if (fig._lit) { if (!look.ownLight) return look; s = null; }
        look.ownLight = !!s; each(p => mats(p).forEach(m => m.userData.kit?.setLight?.(s))); return look;
      },
      reset() { each(p => p.sim?.reset()); return look; },
      dispose() {
        if (look.dead) return; look.dead = true;
        offs.forEach(f => f());
        if (look.covered && !fig.disposed) fig.hideSkin(null);
        if (!look.replaced && !fig.disposed) {
          if (look.hidBase) fig.showPart?.('base', true);
          if (look.hidHair) fig.showPart?.('hair', true);
          if (look.hidShoes) fig.showPart?.('shoes', true);
          if (R.minor && look.cover) fig.coverColor?.(null);
        }
        // the modest base layer of a minor outlives its look
        each(p => { if (!p.base) drop(p); else for (const k in look.state) if (typeof look.state[k] === 'number') p.mat.userData.kit?.set(k, 0); });
        looks.delete(look); if (fig.attire === look) fig.attire = null;
      },
    });
    const offs = [fig.on('post', dt => { for (const p of look.parts) p.sim?.update(dt); }, 10), fig.on('apply', dt => {
      if (fig.light && !fig.cast) look.setLight(fig.light);
    else if (fig.cast && fig.sample) look.ownLight = true;
      applyLod(look);
      const b = fig._attireBase; if (b) { b.mesh.visible = true; b.mat.visible = true; if (b.mesh.parent !== fig.root) fig.root.add(b.mesh); }
      for (const p of look.parts) p.apply?.(dt);
    }, 10)];
    return look;
  }
  function drop(p) { p.unmount?.(); p.dispose?.(); p.sim?.dispose(); p.geo?.dispose(); (p.mats || [p.mat]).forEach(m => m.dispose()); p.mesh.skeleton?.dispose(); if (p.asset) p.asset.refs--; }

  const _v = new THREE.Vector3();
  function applyLod(look) {
    let l = look.lod;
    if (l == null) {
      if (look.figure.meta?.lodAuto === false || look.followFigure || look.figure.cast) l = look.figure.lod;
      else {
        const cam = engine.camera; _v.setFromMatrixPosition(look.figure.root.matrixWorld);
        const d = _v.distanceTo(cam.position) * ((cam.fov || 50) / 50);
        l = d > T.lod2M ? 2 : d > T.lod1M ? 1 : 0;
      }
      l = Math.max(l, tier.lod);
    }
    l = Math.min(2, l);
    for (const p of look.parts) if (p.lod !== l) p.refresh(l);
  }

  async function dress(fig, recipe, opts = {}) {
    const who = whoOf(fig); if (opts.minor) who.minor = true;
    const R = normalize(recipe, who); R.skin = who.skin ? colorOf(who.skin) : null;
    const ticket = fig._attireTicket = (fig._attireTicket || 0) + 1;
    sharedNow = await getShared();
    // cast names a fitted look from the asset root
    const fitted = opts.fitted && (fig.cast && !/^(\/|https?:|blob:|data:|\.\/)/.test(opts.fitted) ? './' + opts.fitted : opts.fitted);
    const files = opts.files || (fitted ? [fitted] : null);
    const { list, missing } = files ? { list: files.map(f => (typeof f === 'string' ? { file: f } : f)), missing: [] } : await resolve(R, who);
    const loaded = []; let given = null, pad = opts.pad;
    await Promise.all(list.map(async (e, i) => {
      try {
        const a = await loadAsset(e.file);
        if (a.meta.type === 'look') {
          // a look built offline: its own files beside it, shared items from the wardrobe, and the body's cage
          const dir = e.file.slice(0, e.file.lastIndexOf('/') + 1), L = a.meta;
          given = api._cage(a.pk) || given; pad ??= L.pad;
          const own = await Promise.all((L.files || []).map(async f => ({ file: dir + f, a: await loadAsset(dir + f), fitted: true })));
          const r = await resolve({ ...R, ...(L.shared ? {} : { items: [], outfit: null }), ...(L.grooms === false ? { hair: null, beard: null } : {}) }, who);
          missing.push(...r.missing);
          const more = (await Promise.all(r.list.map(async x => { try { return { ...x, a: await loadAsset(x.file) }; } catch (err) { missing.push(x.file); return null; } }))).filter(Boolean);
          loaded[i] = [...own, ...more];
        } else loaded[i] = [{ ...e, a }];
      } catch (err) { console.warn('attire:', err.message); missing.push(e.file); }
    }));
    if (fitted && !opts.files && !loaded[0]) {
      // the fitted look is unavailable: wear the shared garments of the same recipe
      const r = await resolve(R, who); missing.push(...r.missing);
      loaded[0] = (await Promise.all(r.list.map(async x => { try { return { ...x, a: await loadAsset(x.file) }; } catch (err) { missing.push(x.file); return null; } }))).filter(Boolean);
    }
    if (fig.disposed || ticket !== fig._attireTicket) return fig.attire || null;
    const all = loaded.flat().filter(Boolean);
    const look = makeLook(fig, R); look.wearer = api._wearer(fig, given); look.missing = missing; look.lod = opts.lod ?? null;
    // over a minor's loose fixed clothing, shared garments stand off a little
    look.pad = pad ?? (R.minor && hasOwnCover(fig) && !fig.locked.some(p => p.data?.under) ? T.coverPadM * (fig.height / 1.8) : 0);
    if (missing.length && !options.quiet) console.warn('attire: not installed:', missing.join(', '));
    const hide = new Set();
    // innermost first, so that separately shipped garments stack as they would in one outfit
    const wears = all.filter(e => e.a.meta.type === 'wear').sort((x, y) => (x.a.meta.items.length > 1 ? -1 : layerOf(x.a.meta)) - (y.a.meta.items.length > 1 ? -1 : layerOf(y.a.meta)));
    let lastCover = wears.length - 1;
    wears.forEach((e, i) => { if (e.a.meta.items.some(it => coversBody(it.id) && (!e.only || e.only.has(it.id)))) lastCover = i; });
    for (const [i, e] of wears.entries()) {
      const M = e.a.meta;
      const p = await wearPart(look, e.a, e.only, i === lastCover); e.a.refs++; look.parts.push(p);
      if (!e.a.pk.arrays.cover || !look.wearer.cage) (M.hide || []).forEach(r => hide.add(r));
      for (const it of M.items) if (it.hidesHair && !p.hidden.has(it.id)) look.hidesHair = it.hidesHair;
    }
    // cords shipped on their own ride on whatever skirt the look has
    const sims = look.parts.map(p => p.sim).filter(Boolean);
    for (const s of sims) s.adopt?.(sims);
    for (const e of all) {
      if (e.a.meta.type === 'wear' || !api._hairPart) continue;
      const g = e.groom || (e.a.meta.type === 'beard' ? R.beard : R.hair) || normalize({ hair: e.a.meta.id }, who).hair;
      if (R.minor && (e.a.meta.type === 'beard' || !g || CATALOG[e.a.meta.style || e.a.meta.id]?.minor === false)) continue;
      if (look.hidesHair === true && e.a.meta.type === 'hair') continue;
      const p = await api._hairPart(look, e.a, g); if (p) { e.a.refs++; look.parts.push(p); for (const m of p.mats || [p.mat]) gl?.fxAdopt(m?.userData?.kit?.uniforms, fig); }
    }
    if (fig.disposed || ticket !== fig._attireTicket) { look.replaced = true; look.dispose(); return fig.attire || null; }
    const prev = fig.attire; if (prev) { prev.replaced = true; prev.dispose(); }
    look.covers = look.parts.some(p => p.kind === 'wear' && p.items.some(id => !p.hidden.has(id) && coversBody(id)));
    if (R.minor && !hasOwnCover(fig)) look.parts.unshift(baseLayer(fig, look));
    look.hidden = [...hide];
    look.recover = () => { if (fig.hideSkin) { const m = api._cover(look); if (m || look.covered) fig.hideSkin(m ? { mask: m } : null); look.covered = !!m; } };
    look.recover();
    let first = true;
    for (const p of look.parts) { if (!p.base) { mount(fig, p, first && p.kind === 'wear' ? look.hidden : []); if (p.kind === 'wear') first = false; } look.meshes.push(p.mesh); }
    fig.attire = look; looks.add(look);
    dressCover(look);
    fig.root.updateMatrixWorld(true); applyLod(look);
    if (fig.light && !fig.cast) look.setLight(fig.light);
    if (fig.cast) {
      for (const k in fig.state || {}) {
        if (fig._forward) { fig._fwdSoft = false; fig._forward(k, fig.state[k], look); } else look.set(k === 'frost' ? 'snow' : k, fig.state[k]);
      }
      if (fig.parts?.hair?.data?.standIn && fig.showPart) {
        if (look.hidesHair) { if (!fig.parts.hair.off || prev?.hidHair) { fig.showPart('hair', false); look.hidHair = true; } }
        else if (prev?.hidHair && !R.hair) fig.showPart('hair', true);
      }
      if (fig.parts?.shoes?.data?.standIn && fig.showPart) {
        const shod = look.parts.some(p => p.kind === 'wear' && p.items.some(id => !p.hidden.has(id) && (slotOf(id) === 'feet' || CATALOG[id]?.shod)));
        if (shod) { fig.showPart('shoes', false); look.hidShoes = true; }
        else { if (prev?.hidShoes) fig.showPart('shoes', true); Promise.resolve().then(() => fig.ready).then(() => { if (fig.attire === look) fig.showPart('shoes', true); }); }
      }
      // cast's stand-in clothing stays on unless something covers the body
      if (!R.minor && fig.parts?.base && fig.showPart) {
        if (look.covers) { fig.showPart('base', false); look.hidBase = true; }
        else { if (prev?.hidBase) fig.showPart('base', true); Promise.resolve().then(() => fig.ready).then(() => { if (fig.attire === look && !look.covers) fig.showPart('base', true); }); }
      }
    }
    look.ready = Promise.resolve(look);
    look.reset();
    return look;
  }

  const api = {
    tuning: T, engine, base, path, tier: () => tier, gl, gain, clothMat, loadAsset, mount, extendCatalog,
    wind: options.wind ? new THREE.Vector3(...options.wind) : null, gravity: options.gravity ?? null,
    async load(ids) {
      sharedNow = await getShared();
      const jobs = [];
      for (const id of [].concat(ids)) {
        const man = await getManifest(), e = man.items?.[id];
        if (e && typeof e === 'object' && !e.items) { for (const k of ['file', 'm', 'f']) if (e[k]) jobs.push(loadAsset(e[k])); continue; }
        if (typeof e === 'string') { jobs.push(loadAsset(e)); continue; }
        if (typeof id === 'string' && id.endsWith('.bin')) { jobs.push(loadAsset(id)); continue; }
        for (const sex of ['m', 'f']) for (const x of (await resolve(normalize(id), { sex })).list) jobs.push(loadAsset(x.file));
      }
      await Promise.all(jobs);
    },
    list(q) { return Object.values(CATALOG).filter(e => !q || (typeof q === 'function' ? q(e) : e.kind === q || e.tags.includes(q) || e.setting === q || e.slot === q)).map(e => e.id); },
    info(id) { const c = CATALOG[id], e = api.manifest?.items?.[id]; return c && e && typeof e === 'object' ? { ...c, slots: e.slots, fabrics: e.fabrics, tris: e.tris, bytes: e.bytes, installed: true } : c || null; },
    has: id => !!api.manifest?.items?.[id],
    dress,
    /** Dresses a figure built offline. cast calls this and then dress() itself, so there it only waits. */
    attach(fig, meta) {
      if (!meta) return null;
      if (fig.attire) return fig.attire;
      if (fig.cast && fig.dressed) return Promise.resolve().then(() => fig.ready).then(() => fig.attire || null);
      const files = meta.files || (meta.file ? [meta.file] : null);
      const p = dress(fig, meta.recipe || meta, files ? { files, lod: meta.lod } : {});
      fig.attireReady = p; return p;
    },
    setWind(v) { api.wind = v == null ? null : new THREE.Vector3(...(v.isVector3 ? v.toArray() : v)); },
    setGravity(g) { api.gravity = g; },
    setFloor(f) { api.floor = f; },
    setTier(q) { tier = TIERS[q.name] || tier; for (const l of looks) applyLod(l); },
    async trim(keep = () => false) {
      for (const [f, j] of assets) { const a = await j.catch(() => null); if (a && a.refs <= 0 && !keep(a.meta.id)) { assets.delete(f); for (const t of Object.values(a.maps || {})) t?.dispose?.(); } }
    },
    stats() { let tris = 0, calls = 0, bones = 0; for (const l of looks) for (const p of l.parts) { tris += p.tris || 0; calls += p.calls || 1; bones += p.sim?.count || 0; } return { looks: looks.size, tris, calls, simNodes: bones, assets: assets.size }; },
    dispose() { for (const l of [...looks]) { l.replaced = true; l.dispose(); } api.trim(); sharedNow.weave?.dispose(); engine.remove(api); delete engine.services.attire; },
  };
  api.manifest = await getManifest();
  await (await import('./plugins.js')).default(api);
  engine.add(api); engine.services.attire = api;
  const cast = engine.services.cast;
  if (cast?.figures && !cast.dress) for (const f of cast.figures.values ? cast.figures.values() : cast.figures) if (f.meta?.attire && !f.attire) api.attach(f, f.meta.attire);
  return api;
}
