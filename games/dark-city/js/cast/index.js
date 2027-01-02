// Characters of Dark City. See README.md.
import * as THREE from '../vendor/three.js';
import { CAST } from '../core/vocab.js';
import { hash } from '../core/util.js';
import { Kit, Atlas } from './kit.js';
import { Anims } from '../perform/anim.js';
import { Figure } from './figure.js';
import { outfit, hairGeometry, headGeometry, setLod, fitGroom } from './build.js';
import { strandGeometry } from './strands.js';
import { clothMaterial, headMaterial, hairMaterial, figureUniforms, shared } from './shade.js';
import { createCrowd } from './crowd.js';
import { disposeHeld } from '../perform/held.js';
import { TUNE } from './tuning.js';

export { TUNE };

export async function createCast(R, opts = {}) {
  const kit = await new Kit(R).init(), level = kit.level;
  const anims = new Anims(kit);
  let atlas = null, weave = null;
  if (level > 0) {
    const max = R.renderer.capabilities?.maxTextureSize || 4096;
    atlas = new Atlas(R, Math.min(max, [0, 2048, 2048, 4096, 4096][level]));
    weave = await kit.shared('weave.webp', { max: level < 2 ? 512 : 1024 });
  }
  const assets = new Map(), live = new Set();
  const usable = (p) => (p?.held && !/R\.box\(0\.05, 0\.05, 0\.25/.test(String(p.held)) ? p : { held: () => null }); // placeholder boxes are no use in a hand
  let propsP = opts.props ? Promise.resolve(usable(opts.props)) : null, tick = 0, clock = 0, clockBy = null;

  const cast = {
    R, kit, anims, atlas, weave, live, count: 0, lodK: TUNE.lodScale[level], lodBudget: TUNE.lodBudget[level], thrifty: level === 1,
    props() {
      if (opts.props === false || level === 0 && !propsP) return null;
      return (propsP ||= import('../props/index.js').then((m) => (/R\.box\(0\.05, 0\.05, 0\.25/.test(String(m.createProps)) ? { held: () => null } : m.createProps(R).then((p) => (cast.ownProps = p)))).catch(() => ({ held: () => null })));
    },
    clock(f, dt) { if (!clockBy || clockBy.dead || !clockBy.root.parent) clockBy = f; if (clockBy === f) clock += dt; return clock; },
    // Whether this figure is among the few that may be drawn in full: the nearest, those in view and whoever speaks.
    affords(f) {
      if (cast.lodBudget >= live.size) return true;
      let n = 0;
      for (const o of live) if (o !== f && o.rank < f.rank && o.root.visible && o.root.parent && ++n >= cast.lodBudget) return false;
      return true;
    },
    // The nearest few figures in close view wear real strands.
    stranded: new Set(), strandMax: TUNE.strandMax[level] || 0,
    mayStrand(f) {
      if (cast.stranded.has(f)) return true;
      let far = null; for (const o of cast.stranded) { if (!o.root.visible || !o.root.parent) o.strand(false); else if (!far || o.strandD > far.strandD) far = o; }
      if (cast.stranded.size < cast.strandMax) return true;
      if (far && f.strandD < far.strandD * 0.8) { far.strand(false); return true; }
      return false;
    },
    release(f) { live.delete(f); f.asset.refs--; f.asset.t = ++tick; },
    load, spawn,
  };

  const resolve = (id) => {
    if (kit.cast[id]) return id;
    const base = String(id).split('_')[0]; if (kit.cast[base]) return base;
    const alt = /^(hand|book|wall|quick|sleep|stranger)/.test(id) ? 'stranger' : /^(emma|kate|may|waitress|woman|stray2|anna)$/.test(CAST[id]?.[1] || '') || /^(victim|sylvia|girl|jane)/.test(id) ? 'woman' : 'man';
    if (kit.cast[alt]) return alt;
    const ids = Object.keys(kit.cast); return ids[hash(String(id)) % ids.length];
  };

  // Everything one kind of person needs, shared by all who look alike.
  function load(id, { hero = false, crowd = false } = {}) {
    const key = resolve(id), def = kit.cast[key], hi = !crowd && (hero || !!def.hero) && level > 0, ck = `${key}|${hi ? 1 : 0}|${crowd ? 1 : 0}`;
    let p = assets.get(ck);
    if (p) { if (p.done) p.done.t = ++tick; return p; }
    p = (async () => {
      const cap = crowd ? [0, 128, 256, 256, 512][level] : hi ? [0, 512, 512, 1024, 1024][level] : [0, 256, 512, 512, 1024][level];
      const items = def.wear.filter(([w]) => kit.wearInfo[w]);
      // the first garment is the one that shows; the rest make do with less when the atlas is small or filling
      const size = (w, i) => { let c = Math.min(cap, kit.wearInfo[w].res); if (atlas && atlas.size <= 2048 && !crowd) { if (i > 0 || (!hi && atlas.fill() > 0.45)) c = Math.min(c, 256); } else if (atlas && !crowd && i > 0 && atlas.fill() > 0.6) c = Math.min(c, 256); return c; };
      if (atlas && atlas.fill() > 0.6) evict();
      const [face, hair, ...parts] = await Promise.all([
        kit.face(def.face, hi), def.hair && kit.hair[def.hair[0]] ? kit.hairGeo(def.hair[0]) : null,
        ...items.map(async ([w, cols]) => { const [g, slot] = await Promise.all([kit.wear(w), atlas ? atlas.acquire(w, size(w, items.findIndex((q) => q[0] === w))) : null]); return { g, cols, slot }; }),
      ]);
      atlas?.flush();
      const { geo, hem } = outfit(kit, parts, def, face, !!atlas);
      const hat = parts.find((q) => q.g.meta.hat)?.g.meta.hat;
      const neck = parts.some((q) => q.g.meta.neck);
      const a = { key: ck, lens: parts.find((q) => q.g.meta.lens)?.g.meta.lens || null, neck, hat: !!hat, id: key, def, face, fr: face.meta.fr, height: def.h || CAST[key]?.[2] || 1.75, geo, hem, hair: hair ? hairGeometry(hair, face, hat) : null, hairTex: hair?.tex || null, groom: hair?.groom || null, refs: 0, t: ++tick,
        slots: parts.filter((q) => q.slot).map((q) => q.g.id), deps: ['face:' + def.face, ...items.map(([w]) => 'wear:' + w), ...(hair ? ['hair:' + hair.id] : [])] };
      if (a.groom && !crowd && TUNE.strands[level] && a.hairTex) a.strands = () => {
        if (!a.strandGeo) { const { pos, keep } = fitGroom(a.groom, face, hat); a.strandGeo = strandGeometry(a.groom, pos, Math.round(TUNE.strands[level] * a.groom.count / 12000), kit.B.head, keep); }
        return a.strandGeo;
      };
      if (a.strands && def.hero) a.strands(); // grown while loading, so that the first close-up does not stall
      if (crowd) {
        a.shared = true; a.U = figureUniforms(); a.headGeo = headGeometry(face, face.head, neck);
        a.mats = { cloth: clothMaterial(R, kit, atlas, weave, a.U), head: headMaterial(R, face, weave, a.U, { alien: def.alien }), hair: a.hair && hairMaterial(R, a.hairTex, new THREE.Color('#' + def.hair[1]), a.U, false, false, a.groom) };
        for (const g of [a.geo, a.headGeo, a.hair]) if (g) setLod(g, level < 4 ? 1 : 0);
      }
      p.done = a; return a;
    })();
    p.catch(() => assets.delete(ck));
    assets.set(ck, p); return p;
  }
  function spawn(id, a, o) { cast.count++; const f = new Figure(cast, id, a, o); a.refs++; live.add(f); return f; }
  function free(a) {
    a.geo.dispose(); a.hair?.dispose(); a.strandGeo?.dispose(); a.headGeo?.dispose(); if (a.mats) for (const k in a.mats) a.mats[k]?.dispose();
    for (const s of a.slots) atlas.release(s); assets.delete(a.key);
  }

  // Lets go of idle characters so that their share of the atlas can be reused.
  function evict() { for (const p of [...assets.values()]) if (p.done && p.done.refs <= 0 && !p.done.wanted && !p.done.held) free(p.done); }

  const api = {
    async preload(ids = []) {
      // the stage does not trim; let go of whoever the last scenes left behind
      const idle = [...assets.values()].filter((p) => p.done && p.done.refs <= 0 && !p.done.held).sort((a, b) => b.done.t - a.done.t);
      if (idle.length > [8, 3, 4, 8, 12][level]) api.trim([].concat(ids, idle.slice(0, [8, 2, 3, 6, 10][level]).map((p) => p.done.id)));
      for (const p of assets.values()) if (p.done) p.done.wanted = false;
      await Promise.all([].concat(ids).map((id) => load(id).then((a) => { a.wanted = true; }).catch((e) => console.warn(`cast: ${id}: ${e.message}`)))); },
    async create(id, o = {}) { const a = await load(id, { hero: !!o.hero }); a.wanted = false; if (o.hero) { const twin = assets.get(`${a.id}|0|0`)?.done; if (twin) twin.wanted = false; } return spawn(id, a, o); },
    crowd: (n, o = {}) => createCrowd(cast, n, o),
    // The parts figures are made of, for whoever draws people in numbers. See README.md.
    kit, anims, spawn,
    // What is asked for from outside stays until it is given back.
    load: (id, o) => load(id, o).then((a) => { a.held = (a.held || 0) + 1; return a; }),
    unload(a) { if (a?.held > 0) a.held--; },
    // Frees whatever is not in use and not listed.
    trim(keep = []) {
      const K = new Set([].concat(keep || []).map(resolve)), need = new Set();
      for (const p of assets.values()) { const a = p.done; if (!a) continue; if (a.refs <= 0 && !a.held && !K.has(a.id)) free(a); else a.deps.forEach((d) => need.add(d)); }
      if ([...assets.values()].some((p) => !p.done)) return;
      for (const k of [...kit.cache.keys()]) if (/^(face|wear|hair):/.test(k) && !need.has(k)) kit.drop(k);
    },
    has: (id) => !!kit.cast[id],
    ids: () => Object.keys(kit.cast),
    // Lets held things come from an existing prop library.
    useProps(p) { propsP = Promise.resolve(usable(p)); },
    // rim and fill light on every figure: { rim: [r,g,b] | colour, fill, glow }
    light(o = {}) { for (const [k, u] of [['rim', 'uCRim'], ['fill', 'uCFill'], ['glow', 'uCGlow']]) if (o[k] != null) Array.isArray(o[k]) ? shared[u].value.setRGB(...o[k]) : shared[u].value.set(o[k]); },
    dispose() {
      for (const f of [...live]) f.dispose();
      for (const p of assets.values()) if (p.done) free(p.done);
      assets.clear(); kit.dispose(); atlas?.dispose(); cast.ownProps?.dispose?.(); disposeHeld();
    },
  };
  return api;
}
