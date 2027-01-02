// attire: hair, clothing, armour and their secondary motion. See README.md.
import * as THREE from '../three.js';
import { registerMaterial } from '../core/engine.js';
import { BONES } from '../core/rig.js';
import { rng } from '../core/util.js';
import { CATALOG } from './catalog.js';
import { FABRICS, HAIR_COLORS, WEAVE_IDS } from './fabrics.js';
import { normalize, colorOf, fabricOf, isMinor, modestColor, modestFabric, coversBody, MODEST_LIMITS, MODEST_BASE, STATES } from './recipe.js';
import { TUNING, TIERS } from './tuning.js';
import { decode, octDecode } from './pack.js';
import { makePalette, writeSlot, weaveArray } from './material.js';

export { CATALOG, FABRICS, HAIR_COLORS, TUNING, normalize, isMinor };

const STATE_SLOT = { wear: ['A', 'x'], dirt: ['A', 'y'], fray: ['A', 'z'], wet: ['A', 'w'], snow: ['B', 'x'], damage: ['B', 'y'], fade: ['B', 'z'], dissolve: ['B', 'z'], flash: ['B', 'w'], frost: ['B', 'x'] };

export async function install(engine, options = {}) {
  if (engine.services.attire) return engine.services.attire;
  const base = options.base ?? 'attire/';
  const T = { ...TUNING, ...(options.tuning || {}) };
  let tier = TIERS[engine.q.name] || TIERS.high;
  const gl = engine.backend === 'gl' ? await import('./gl/index.js') : null;

  // ------------------------------------------------------------ shared resources
  let manifest = null, shared = null;
  const assets = new Map(), looks = new Set();
  const path = p => (/^(\/|https?:|blob:)/.test(p) ? p : base + p);
  async function getManifest() {
    if (!manifest) {
      // garments in index.bin, grooms in hair.bin
      const one = f => engine.assets.pack(path(f)).then(p => p.meta, () => ({ items: {} }));
      manifest = Promise.all([one('index.bin'), one('hair.bin')]).then(([a, h]) => ({ ...a, hair: h, items: { ...a.items, ...h.items } }));
    }
    return manifest;
  }
  async function getShared() {
    if (!shared) shared = (async () => {
      const man = await getManifest(), s = { weave: null, marks: null, index: {}, bytes: 0 };
      if (tier.weave && gl) {
        try {
          const ids = man.weaves || WEAVE_IDS;
          const [w, marks] = await Promise.all([weaveArray(engine, path('shared/weave.webp'), ids, tier.weave), engine.assets.texture(path('shared/marks.webp'), { srgb: false, max: Math.min(1024, tier.tex) })]);
          Object.assign(s, { weave: w.texture, index: w.index, marks, bytes: w.bytes });
        } catch (e) { console.warn('attire: shared textures missing', e.message); }
      }
      return s;
    })();
    return shared;
  }
  let sharedNow = { weave: null, marks: null, index: {} };

  // ------------------------------------------------------------ materials
  function clothMat(o) {
    const entries = o.entries.map(e => ({ ...e, layer: sharedNow.index[fabricOf(e.fabric).weave] ?? 0 }));
    const avg = entries[0] ? colorOf(entries[0].color ?? fabricOf(entries[0].fabric).hex) : [0.5, 0.5, 0.5];
    if (!gl) {
      const f = fabricOf(entries[0]?.fabric);
      const m = engine.material('standard', { color: new THREE.Color(...avg), roughness: f.rough, metalness: f.metal, map: o.map || null, normalMap: o.normalMap || null });
      m.side = THREE.DoubleSide; if (o.vertexColors) m.vertexColors = true; m.userData.kit ||= { set() {}, setLight() {} }; return m;
    }
    const pal = makePalette(entries);
    const m = gl.clothMaterial(engine, { ...o, palette: pal, weave: sharedNow.weave, marks: sharedNow.marks, detail: T.clothDetail });
    const kit = m.userData.kit, U = kit.uniforms || m.uniforms || {}, inner = kit.set?.bind(kit);
    const st = {};
    kit.uniforms = U;
    kit.set = (n, v) => {
      if (n === 'flashColor') { U.uFlash?.value.setRGB(...colorOf(v)); return; }
      const s = STATE_SLOT[n]; if (!s) return n === 'bakeIntensity' || n === 'bakeScale' ? inner?.(n, v) : kit;
      v = Math.min(1, Math.max(0, +v || 0));
      if (o.modest && MODEST_LIMITS[n] != null) v = Math.min(v, MODEST_LIMITS[n]);
      if (n === 'flash') v *= T.flashGain * (o.attireOwned ? 1 : (engine.comfort?.flash ?? 1));
      st[n] = v; const u = U['uState' + s[0]]; if (u) u.value[s[1]] = v;
    };
    kit.get = n => st[n] ?? 0;
    kit.entries = entries;
    kit.setEntry = (i, patch) => { Object.assign(entries[i], patch); entries[i].layer = sharedNow.index[fabricOf(entries[i].fabric).weave] ?? 0; writeSlot(pal.image.data, i, entries[i]); pal.needsUpdate = true; };
    m.addEventListener('dispose', () => pal.dispose());
    m.userData.avg = avg; m.userData.attire = true;
    for (const s of STATES) if (o[s] != null) kit.set(s, o[s]);
    return m;
  }
  registerMaterial(engine.backend, 'cloth', p => {
    if (p.attire) return clothMat(p.attire);
    const side = p.side === 'front' ? THREE.FrontSide : p.side === 'back' ? THREE.BackSide : typeof p.side === 'number' ? p.side : undefined;
    const m = clothMat({ entries: [{ fabric: p.fabric || 'cotton', color: p.color ?? p.hex, rough: p.roughness, metal: p.metalness, wear: p.wear ?? 0, scale: p.scale }],
      map: p.map, normalMap: p.normalMap, uvm: p.uvm || 1, side, vmask: !!p.mask, bake: p.bake, vertexColors: !!p.vertexColors, character: p.character ?? false });
    if (p.avg) m.userData.avg = colorOf(p.avg);
    for (const s of STATES) if (s !== 'wear' && p[s] != null) m.userData.kit.set(s, p[s]);
    return m;
  });

  const gain = o => ({ flash: T.flashGain * (o.attireOwned ? 1 : (engine.comfort?.flash ?? 1)), glow: T.glowGain, aura: T.glowGain });

  // ------------------------------------------------------------ loading
  function loadAsset(file) {
    if (!assets.has(file)) assets.set(file, (async () => {
      const pk = await engine.assets.pack(path(file)), M = pk.meta;
      const a = { file, meta: M, pk, refs: 0 };
      if (M.type === 'wear') {
        const tex = k => engine.assets.texture(path(M.maps[k]), { srgb: false, repeat: false, max: k === 'm' ? Math.max(256, tier.tex / 2) : tier.tex });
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
    const fileOf = id => { const e = items[id]; if (!e) return null; return (typeof e === 'string' ? e : (e[sex] || e.file || e.m || e.f)); };
    const out = [], missing = [];
    const want = R.items.map(i => i.id);
    const whole = R.outfit && items[R.outfit];
    let rest = want;
    if (whole) {
      const has = whole.items || CATALOG[R.outfit]?.items || [];
      out.push({ file: fileOf(R.outfit), only: new Set(want) }); rest = want.filter(i => !has.includes(i));
    }
    for (const id of rest) { const f = fileOf(id); if (f) out.push({ file: f }); else if (id !== MODEST_BASE) missing.push(id); }
    for (const g of [R.hair, R.beard]) if (g) { const f = fileOf(g.style); if (f) out.push({ file: f, groom: g }); else missing.push(g.style); }
    return { list: out, missing };
  }

  const whoOf = fig => { const m = fig.meta || {}; return { minor: isMinor(fig), skin: m.skin, hair: m.hair, sex: m.sex === 'f' || m.sexK < 0.5 ? 'f' : 'm' }; };

  // ------------------------------------------------------------ building
  function wearPart(look, a, only) {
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
      const k = 1 + (rand() - 0.5) * 2 * R.vary;
      e.color = c.map(v => v * k); e.color2 = c2;
      for (const s of ['wear', 'dirt', 'damage', 'fray']) if (it.state[s] != null) e[s] = s === 'wear' ? Math.max(it.state[s], 0) : it.state[s];
      return e;
    });
    const mat = clothMat({ entries, maps: a.maps, uvm: M.uvm, seed: rand() * 10, tears: !R.minor, modest: R.minor, attireOwned: !!fig.cast });
    for (const s of ['wet', 'snow']) if (R.state[s] != null) mat.userData.kit.set(s, R.state[s]);

    // skeleton: body bones, then this asset's simulated bones
    const pos = api._fit(look, a);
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
    g.setAttribute('aAux', new THREE.BufferAttribute(a.aux, 4, true));
    const part = { kind: 'wear', asset: a, mat, geo: g, hidden: new Set(), lod: -1, items: M.items.map(i => i.id) };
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
    if (fig.addPart) {
      const name2 = fig.parts?.[name] ? name + '#' + (++serial) : name; part.name = name2;
      fig.addPart({ name: name2, slot: part.kind === 'wear' ? 'attire' : part.kind, object: part.mesh, hide: hide?.length ? hide : undefined, owns: false, rebind: false, locked: !!part.locked });
      part.unmount = () => { const q = fig.parts?.[name2]; if (q) q.locked = false; fig.removePart?.(name2); };
    }
    else { fig.root.add(part.mesh); if (hide?.length) fig.hide?.(hide, true); part.unmount = () => { part.mesh.removeFromParent(); if (hide?.length) fig.hide?.(hide, false); }; }
  }

  function makeLook(fig, R) {
    const look = { figure: fig, recipe: R, refused: R.refused, missing: [], parts: [], meshes: [], hidden: [], hidesHair: false, wind: null, gravity: null, lod: null, state: {}, open: 0 };
    const each = f => look.parts.forEach(f);
    Object.assign(look, {
      set(n, v) {
        if (n === 'flash' && !fig.cast) v = v * (engine.comfort?.flash ?? 1);
        if (R.minor && MODEST_LIMITS[n] != null) v = Math.min(v, MODEST_LIMITS[n]);
        if (R.minor && n === 'open') v = 0;
        look.state[n] = v; if (n === 'open') { look.open = v; return look; }
        each(p => p.mats ? p.mats.forEach(m => m.userData.kit?.set(n, v)) : p.mat.userData.kit?.set(n, v)); return look;
      },
      setColor(id, slot, c) {
        if (c === undefined) { c = slot; slot = 'main'; }
        c = colorOf(c);
        if (R.minor && coversBody(id)) c = modestColor(c, R.skin, R.seed);
        each(p => {
          if (p.kind === 'wear') p.mat.userData.kit.entries?.forEach((e, i) => { if ((e.item === id || id === '*') && e.name === slot && e.item !== MODEST_BASE) p.mat.userData.kit.setEntry(i, { color: c }); });
          else if (p.id === id || p.kind === id) p.setColor?.(c, slot);
        });
        return look;
      },
      show(id, on = true) {
        each(p => {
          if (p.kind !== 'wear') { if (p.id === id || p.kind === id) p.mesh.visible = on; return; }
          for (const it of p.items) if (it === id || CATALOG[it]?.slot === id) {
            if (it === MODEST_BASE || (R.minor && (!on ? coversBody(it) : !CATALOG[it]?.minor))) continue;
            on ? p.hidden.delete(it) : p.hidden.add(it);
          }
          p.refresh(p.lod);
        });
        look.recover?.(); return look;
      },
      setWind(v) { look.wind = v == null ? null : new THREE.Vector3(...(v.isVector3 ? v.toArray() : typeof v === 'number' ? [v, 0, 0] : v)); return look; },
      setGravity(g) { look.gravity = g; return look; },
      setLod(n) { if (!(fig.cast && fig.fixedLod == null && n === fig.lod)) look.lod = n; applyLod(look); return look; },
      setLight(s) { look.light = s; each(p => (p.mats || [p.mat]).forEach(m => m.userData.kit?.setLight?.(s))); return look; },
      reset() { each(p => p.sim?.reset()); return look; },
      dispose() {
        if (look.dead) return; look.dead = true;
        offs.forEach(f => f());
        if (look.covered && !fig.disposed) fig.hideSkin(null);
        each(p => {
          // the modest base layer of a minor outlives its look
          if (R.minor && p.kind === 'wear' && p.items.includes(MODEST_BASE) && !look.replaced) { p.items.forEach(i => i !== MODEST_BASE && p.hidden.add(i)); p.refresh(p.lod); fig._attireBase = p; return; }
          drop(p);
        });
        looks.delete(look); if (fig.attire === look) fig.attire = null;
      },
    });
    const offs = [fig.on('post', dt => { for (const p of look.parts) p.sim?.update(dt); }, 10), fig.on('apply', dt => {
      if (fig.light && !fig.cast) look.setLight(fig.light);
      applyLod(look);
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
    const files = opts.files || (opts.fitted ? [opts.fitted] : null);
    const { list, missing } = files ? { list: files.map(f => (typeof f === 'string' ? { file: f } : f)), missing: [] } : await resolve(R, who);
    const loaded = [];
    await Promise.all(list.map(async (e, i) => {
      try {
        const a = await loadAsset(e.file);
        if (a.meta.type === 'look') {
          const dir = e.file.slice(0, e.file.lastIndexOf('/') + 1);
          loaded[i] = await Promise.all(a.meta.files.map(async f => ({ file: dir + f, a: await loadAsset(dir + f), fitted: true })));
        } else loaded[i] = [{ ...e, a }];
      } catch (err) { console.warn('attire:', err.message); missing.push(e.file); }
    }));
    if (fig.disposed || ticket !== fig._attireTicket) return fig.attire || null;
    const all = loaded.flat().filter(Boolean);
    if (fig.attire) { fig.attire.replaced = true; fig.attire.dispose(); }
    const look = makeLook(fig, R); look.wearer = api._wearer(fig); look.missing = missing; look.lod = opts.lod ?? null;
    if (missing.length && !options.quiet) console.warn('attire: not installed:', missing.join(', '));
    const hide = new Set();
    for (const e of all) {
      const M = e.a.meta;
      if (M.type === 'wear') {
        const p = wearPart(look, e.a, e.only); e.a.refs++; look.parts.push(p);
        if (R.minor && p.items.includes(MODEST_BASE)) p.locked = true;
        if (!e.a.pk.arrays.cover || !look.wearer.cage) (M.hide || []).forEach(r => hide.add(r));
        for (const it of M.items) if (it.hidesHair && !p.hidden.has(it.id)) look.hidesHair = it.hidesHair;
      }
    }
    for (const e of all) {
      if (e.a.meta.type === 'wear' || !api._hairPart) continue;
      const g = e.groom || (e.a.meta.type === 'beard' ? R.beard : R.hair) || normalize({ hair: e.a.meta.id }, who).hair;
      if (R.minor && e.a.meta.type === 'beard') continue;
      if (look.hidesHair === true && e.a.meta.type === 'hair') continue;
      const p = await api._hairPart(look, e.a, g); if (p) { e.a.refs++; look.parts.push(p); }
    }
    look.hidden = [...hide];
    look.recover = () => { if (fig.hideSkin) { const m = api._cover(look); if (m || look.covered) fig.hideSkin(m ? { mask: m } : null); look.covered = !!m; } };
    look.recover();
    let first = true;
    for (const p of look.parts) { mount(fig, p, first && p.kind === 'wear' ? look.hidden : []); if (p.kind === 'wear') first = false; look.meshes.push(p.mesh); }
    if (fig._attireBase && look.parts.some(p => p.items?.includes(MODEST_BASE))) { drop(fig._attireBase); fig._attireBase = null; }
    fig.attire = look; looks.add(look);
    fig.root.updateMatrixWorld(true); applyLod(look);
    if (fig.light && !fig.cast) look.setLight(fig.light);
    // cast hides its own stand-in layer only when it did the dressing
    if (!R.minor && fig.parts?.base && fig.showPart && look.parts.some(p => p.kind === 'wear' && p.items.some(coversBody))) fig.showPart('base', false);
    look.ready = Promise.resolve(look);
    look.reset();
    return look;
  }

  const api = {
    tuning: T, engine, base, path, tier: () => tier, gl, gain, clothMat, loadAsset, mount,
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
    info: id => CATALOG[id] || null,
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
