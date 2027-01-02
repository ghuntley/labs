// Background crowds. See README.md.
import * as THREE from '../vendor/three.module.min.js';
import { assets as shared } from '../app/assets.js';
import { TUNE, tierOf } from './tuning.js';
import { Library } from './library.js';
import { CrowdRenderer } from './render.js';
import { Crowd, facesFor } from './crowd.js';
import { PropLayer, PROPS } from './props.js';
import { GroundLayer } from './ground.js';
import { Impostors } from './impostor.js';
import { KINDS, kindOf, roster, lin } from './kinds.js';
import { CLIPS, known } from './anim.js';
import { PEOPLE, HEADS } from './manifest.js';
import { SET_KINDS, adapter } from './compat.js';
import { fill } from './fill.js';

// Options only the newer interface knows; passing any of them opts out of first-release compatibility.
const NEW = ['v2', 'people', 'areas', 'spots', 'list', 'each', 'density', 'avoid', 'props', 'rain', 'umbrella', 'blocks', 'clear', 'gaze', 'wander', 'bodies', 'idle', 'gait', 'phase', 'backlight', 'manual', 'sex', 'light', 'wet', 'groups', 'pause', 'ground', 'collide', 'accept', 'glance', 'grounding', 'size', 'turns', 'lens', 'far', 'detail', 'builds', 'fill', 'heads', 'faces', 'space', 'carriage'];
const kindsOf = def => {
  if (!def) return [];
  const d = def.crowds ?? def.env?.crowds ?? def.env?.crowd;
  if (d === false) return [];
  if (d) return [].concat(d).map(k => kindOf(typeof k === 'string' ? { kind: k } : k));
  return SET_KINDS[def.id] || [];
};

export async function createCrowds(R, cast, V) {
  const flag = new URLSearchParams(globalThis.location?.search || '').get('crowd');
  if (flag === '0' || flag === 'legacy') return {};
  const tier = tierOf(R.q);
  const lib = new Library(R, R.assets || V?.assets || shared, tier);
  let cr = null, off = null, dtAcc = 0, cuts = -1, pendingCut = true;
  const crowds = new Set(), fillers = new Set(), lastCam = new THREE.Vector3();
  const sys = { R, V, lib, tier, driven: !!V, actors: [], hero: null, compat: null, explicit: false, setId: '', made: 0, share: 0, back: null, wet: 0,
    drop: C => crowds.delete(C),
    salt: () => (!sys.explicit && sys.compat?.cast ? sys.made * 101 : 0) };

  function renderer() {
    if (cr) return cr;
    cr = new CrowdRenderer(R, lib, tier); cr.sync = !!R.capture;
    if (R.renderer) {
      cr.impostors = new Impostors(R, lib, tier, cr);
      cr.ground = new GroundLayer(tier);
      cr.extras.push(cr.ground, new PropLayer(R, tier, lib), cr.impostors);
    }
    off = R.onBeforeRender?.((r, s, cam) => {
      if (sys.broken) return;
      try { frame(cam); } catch (e) { sys.broken = true; console.error('crowd:', e); V?.faults?.push('crowd' + (e?.message || e)); try { cr.clear(); } catch {} }
    });
    return cr;
  }
  function frame(cam) {
    if (!crowds.size) { if (cr.stats.drawn || cr.stats.casters) cr.clear(); return; }
    const jump = lastCam.distanceToSquared(cam.position) > 9; lastCam.copy(cam.position);
    let back = sys.back, wet = sys.wet;
    for (const C of crowds) if ((C.o.backlight || C.o.wet !== undefined || C.o.rain) && C.live()) { back ||= C.o.backlight; wet = Math.max(wet, C.o.wet ?? (C.o.rain ? 0.6 : 0)); }
    cr.U.cLook.value.x = wet;
    if (back) {
      if (cr.backOf !== back) { cr.backOf = back; cr.backC = lin(back.color || '#ffffff'); }
      const c = cr.backC, e = 0.5 / Math.max(R.steadyExposure || 1, 0.05);
      cr.U.cBack.value.set(c[0] * e, c[1] * e, c[2] * e, back.strength ?? 1); cr.U.cBackDir.value.fromArray(back.dir || [0, 0.5, -1]).normalize();
    } else cr.U.cBack.value.w = 0;
    cr.draw(crowds, cam, dtAcc, pendingCut || jump);
    dtAcc = 0; pendingCut = false;
  }
  const setNow = () => (V?.key ? V.key.split('/')[0] : V?.g?.setId || '');

  function make(n, o = {}, explicit = false) {
    if (!n && o.list) n = o.list.length;
    if (!n && o.spots) n = o.spots.length;
    if (!(n > 0)) return emptyCrowd();
    const id = setNow();
    if (id !== sys.setId) { sys.setId = id; sys.compat = adapter(id, sys); sys.made = 0; }
    sys.explicit = explicit || NEW.some(k => o[k] !== undefined);
    const opts = !sys.explicit && sys.compat?.opts ? sys.compat.opts(o) : o;
    renderer();
    const C = new Crowd(sys, n, opts); sys.made++; sys.explicit = false;
    crowds.add(C);
    return C;
  }
  function load(kinds, o = {}) {
    const ids = [], heads = [], t = sys.share ? { ...tier, heads: Math.ceil(tier.heads * 0.7) } : tier;
    for (const k of [].concat(kinds)) {
      if (PEOPLE[k]) { ids.push(k); heads.push(k); continue; }
      const kind = kindOf({ kind: k }), cast = roster(kind, o.bodies ?? (sys.share || tier.bodies));
      ids.push(...cast.map(c => c[0])); heads.push(...facesFor({ kind }, t, cast, 999));
    }
    return lib.load(ids, heads);
  }

  return {
    version: 2, kinds: Object.keys(KINDS), clips: CLIPS, props: Object.keys(PROPS), people: PEOPLE, heads: HEADS, tune: TUNE, tier,
    has: known,
    /** Reached through V.cast.crowd(n, o). */
    make: (n, o = {}) => make(n, o, false),
    /** The same, always with the newer defaults. */
    create: (n, o = {}) => make(n, o, true),
    load,
    backlight(b) { sys.back = b || null; },
    wet(k) { sys.wet = k || 0; },
    get list() { return [...crowds]; },
    stats: () => ({ ...(cr?.stats || {}), crowds: crowds.size, bodies: lib.bodies.size, heads: lib.heads.size, texMB: +(lib.bytes / 1048576).toFixed(1), tier: tier.name }),

    async preload(ch, sets) {
      const kinds = new Set();
      for (const d of sets || []) for (const k of kindsOf(d)) kinds.add(k);
      for (const k of [].concat(ch?.crowds || [])) kinds.add(kindOf({ kind: k }));
      // several kinds in one chapter share the allowance
      sys.share = kinds.size > 1 ? Math.ceil(tier.bodies * 0.7) : 0;
      if (!kinds.size) return;
      renderer();
      await load([...kinds]);
    },
    async apply(ctx) {
      const mine = [...crowds].filter(C => inside(C.object, ctx.root)), own = [];
      // People are added here only where a set asks for them in env.crowd.
      const decl = ctx.def?.env?.crowd;
      if (decl && typeof decl === 'object') for (const d of [].concat(decl)) if (d.n || d.spots || d.list) { const C = make(d.n || 0, d, true); ctx.root.add(C.object); own.push(C); if (C.ready) mine.push(C); }
      // Sets still on the first-release path, and crowds that ask with `fill`, get extra people on desktop tiers.
      let extra = [];
      if (tier.fill && flag !== 'nofill') {
        try { extra = fill(ctx, mine.filter(C => (C.legacy && C.compat) || C.o.fill), (n, o) => make(n, o, true), tier.fill); } catch (e) { console.warn('crowd fill', e); }
        for (const f of extra) { fillers.add(f); own.push(f.C); mine.push(f.C); }
      }
      if (!mine.length) return null;
      let timer;
      await Promise.race([Promise.allSettled(mine.map(C => C.ready)), new Promise(r => { timer = setTimeout(r, R.capture ? 60000 : 15000); })]);
      clearTimeout(timer);
      for (const C of mine) { C.bind(); if (C.bound) C.step(0); }
      prepare(mine);
      if (cr.ground) cr.ground.k = ctx.def?.env?.interior ? 0.45 : 0.55;
      pendingCut = true;
      return own.length ? { dispose() { for (const f of extra) { fillers.delete(f); f.dispose?.(); } for (const C of own) C.dispose(); } } : null;
    },
    event(e) { if (e.type === 'beatReset') pendingCut = true; },
    update(dt, rdt, g) {
      if (!crowds.size) return;
      if (g.cam && g.cam.cuts !== cuts) { cuts = g.cam.cuts; pendingCut = true; }
      const A = sys.actors; A.length = 0;
      for (const a of g.actors.values()) if (a.visible && !a.data?.extra && a.pos) A.push([a.pos[0], a.pos[1], a.pos[2], a === g.player ? TUNE.actorGapM : TUNE.actorGapM * 0.9]);
      if (g.player) { const h = sys.hero ||= Object.assign([0, 0, 0], { eye: [0, 0, 0] }), p = g.player.pos; h[0] = h.eye[0] = p[0]; h[1] = p[1]; h.eye[1] = p[1] + 1.6; h[2] = h.eye[2] = p[2]; } else sys.hero = null;
      for (const f of fillers) {
        const host = f.C.object.parent?.parent; if (!host || !inside(host, R.scene)) continue;
        try { const camera = V?.camera || R.camera; f.update(dt, g, camera?.position, rdt, camera); } catch (e) { fillers.delete(f); f.C.dispose(); f.dispose?.(); console.error('crowd:', e); }
      }
      for (const C of crowds) {
        if (!C.live()) { C.owed = 0; continue; }
        C.compat?.frame?.(C, g);
        C.tick(dt);
      }
      dtAcc += dt;
    },
    clear() {
      // Crowds belong to their sets, which may be stashed and come back; their owners dispose of them.
      cr?.clear(); sys.back = null; sys.wet = 0;
      sys.setId = ''; sys.compat = null; pendingCut = true;
    },
    trim() {
      fillers.clear(); for (const C of [...crowds]) C.dispose();
      sys.broken = false; cr?.reset(); lib.trim(0);
    },
    async settle() {
      await lib.settle();
      await Promise.allSettled([...crowds].map(C => C.ready));
      if (cr) { for (const C of crowds) if (C.bound) C.step(0); prepare([...crowds]); }
    },
    /** Gather draw lists without a renderer hook, for tools and tests. */
    frame(cam = R.camera, dt = 0) { dtAcc += dt; if (cr) frame(cam); },
    get debug() { return { sys, lib, cr, crowds }; },
    dispose() { for (const C of [...crowds]) C.dispose(); off?.(); cr?.dispose(); lib.dispose(); },
  };

  function prepare(list) {
    if (!cr) return;
    for (const C of list) {
      for (const id of C.hids) { const h = lib.heads.get(id); if (h?.ok) cr.geo.add(h); }
      const seen = new Set();
      for (const p of C.people) if (!seen.has(p.id) && p.body?.ok && p.hd?.ok) { seen.add(p.id); cr.geo.add(p.body); cr.impostors?.ready(p); }
    }
    cr.impostors?.bake();
  }
}

function inside(o, root) { for (; o; o = o.parent) if (o === root) return true; return false; }
function emptyCrowd() {
  const object = new THREE.Group(); object.name = 'crowd';
  const api = { object, count: 0, speed: 1, frozen: false, v2: true, ready: Promise.resolve(), set() {}, update() {}, anim() {}, show() {}, get() {}, each() {}, near: () => [], info() {}, dispose() { object.removeFromParent(); } };
  for (const k of ['edit', 'look', 'gaze', 'panic', 'calm', 'clear', 'sightline', 'avoid', 'density', 'light']) api[k] = () => api;
  return api;
}
