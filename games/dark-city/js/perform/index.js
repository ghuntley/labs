// Performance: body motion, contact, expression and speech. See README.md.
import * as assets from '../core/assets.js';
import { Motion } from './motion.js';
import { Face } from './face.js';
import { Contact, readTouch } from './contact.js';
import { Limbs } from './limbs.js';
import { Body } from './body.js';
import { Aim } from './aim.js';
import { Music, castBand } from './music.js';
import { Fit } from './fit.js';
import { Feet } from './feet.js';
import { Pair } from './pair.js';
import { TUNE as T } from './tuning.js';
import { Surfaces } from './surface.js';
import { loadSpeech, trackOf } from './speech.js';
import { Director } from './direct.js';

export const loadAnims = () => assets.bytes('perform/anims.bin').then(assets.unpack).then(decodeAnims);

// Gives a Figure class its movement and expression.
export function mixin(F) {
  for (const M of [Motion, Face, Contact, Limbs, Body, Aim, Music, Fit, Pair, Feet]) for (const k of Object.getOwnPropertyNames(M.prototype)) if (k !== 'constructor') Object.defineProperty(F.prototype, k, Object.getOwnPropertyDescriptor(M.prototype, k));
}

export function decodeAnims(a) {
  const nt = a.tracks.length, total = a.v.root.length / 3, rot = new Float32Array(total * nt * 4), root = new Float32Array(total * 3), grip = new Float32Array(total * 2);
  const Q = a.v.rot, Rt = a.v.root, G = a.v.grip;
  for (const name in a.clips) {
    const c = a.clips[name]; c.name = name; c.dur = (c.loop ? c.n : Math.max(1, c.n - 1)) / c.fps;
    for (let b = 0; b < nt; b++) for (let k = 0; k < 4; k++) {
      let v = 0; const o = c.s * nt * 4 + (b * 4 + k) * c.n;
      for (let f = 0; f < c.n; f++) { v += Q[o + f]; rot[((c.s + f) * nt + b) * 4 + k] = v / 2047; }
    }
    for (let k = 0; k < 3; k++) { let v = 0; for (let f = 0; f < c.n; f++) { v += Rt[(c.s + f) * 3 + k]; root[(c.s + f) * 3 + k] = v / 4000; } }
  }
  for (let i = 0; i < grip.length; i++) grip[i] = G[i] / 255;
  return { clips: a.clips, alias: a.alias || {}, takes: a.takes || {}, rot, root, grip, nt, hip: a.hip, seat: a.seat };
}

export { readTouch };

// Speech and acting for a whole scene, driven by the stage.
export async function createPerform(R, { cast } = {}) {
  const level = R.q?.level ?? 2;
  let ctx = null, world = null, extras = []; const dir = new Director(R), fits = level > 0 || !!R.speech;
  const surfaces = () => (world ||= ctx?.root ? new Surfaces(ctx.root, [ctx.stage?.cityView?.root], ctx.stage?.cityView?.furniture) : null);
  const api = {
    // Before a scene is built. info: { chapter, scene, set, game, models }
    async load(info) { if (level > 0 || R.speech) await loadSpeech(info?.chapter); },
    // Once the set and its figures stand. ctx is the stage's context (see js/view/stage.js).
    async attach(c) {
      ctx = c; world = null; dir.reset(); castBand(c.root, c.kit?.marks); extras = [];
      // bodies placed by the set itself are fitted too
      if (fits && c.root) c.root.traverse(o => { const f = o.userData.figure; if (f?.asset?.shared && f.cur?.seat) extras.push(f); });
      if (fits && T.autoFit && c.stage?.figs) {
        // measure bodies while the scene loads, so that sitting down later costs no frame
        const t0 = performance.now(), all = [...c.stage.figs.values()].map(r => r.fig).filter(f => f?.asset && !f.asset.shared).sort((a, b) => !!b.hero - !!a.hero);
        for (const f of all) { if (f.asset.proxy) continue; if (performance.now() - t0 > T.measureMs) break; try { void f.proxy; } catch { break; } }
        for (const r of c.stage.figs.values()) if (r.fig?.cur) { r.fig.world = surfaces(); r.fig.update(0, r.fig.state); }
        // after the set's own hooks, which may draw a body elsewhere than it stands
        const st = c.stage, late = () => { if (ctx !== c) return; for (const r of st.figs.values()) { const f = r.fig; if (f?.seatfit && f.root.visible) try { f.fitDrawn(); } catch (e) { st.fault?.('perform', e); } } };
        if (Array.isArray(st.extra)) st.extra.push(late); else if (Array.isArray(st.hooks)) st.hooks.push({ update: late });
      }
    },
    // Per figure per frame, before fig.update(dt, s). May change `s`. info: { a, g, fig, stage }
    drive(dt, s, info) {
      const f = info.fig; if (!f) return;
      f.stage = info.stage;
      if (ctx && (!f.world || f.world !== world) && (s.touch != null || (fits && T.autoFit && (f.dist < T.fitM || s.subject || f.hero)))) f.world = surfaces();
      dir.drive(dt, s, info);
    },
    // Per frame, after every figure has moved.
    update(dt, g, stage) {
      if (extras.length) for (const f of extras) if (!f.world && !f.dead && f.dist < T.fitM * 0.6) f.world = surfaces();
      if (world) world.budget = T.fitsPerFrame;
    },
    // The prepared performance of a voiced line, once its chapter is loaded.
    track: key => trackOf(key),
    loadSpeech,
    // The surfaces bodies are fitted to. Call rescan() after changing the set.
    surfaces, rescan() { world?.scan(); },
    clear() { ctx = null; world = null; extras = []; dir.reset(); },
    dispose() { ctx = null; world = null; extras = []; },
  };
  return api;
}
