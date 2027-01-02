// Body animation for kit figures. See README.md.
import * as assets from '../core/assets.js';
import { makePose } from '../core/rig.js';
import { TUNE, TIERS } from './tuning.js';
import { Library } from './library.js';
import { trimDecoded, decoded } from './clip.js';
import { Pose, Skel, driveTwist } from './skeleton.js';
import { Hands } from './hands.js';
import { Animator } from './animator.js';
import { socket } from './props.js';
import { Bridge, autoMap, PRESETS } from './bridge.js';
import { bakeCrowd, createCrowd, crowdProp, CROWD_GLSL } from './crowd.js';

export { TUNE, TIERS, Library, Animator, Pose, Skel, PRESETS, CROWD_GLSL, crowdProp, autoMap };
export { HAND_POSES } from './hands.js';
export { KINDS as PROP_KINDS } from './props.js';
export { POSTURES } from './style.js';

const _p = new Pose();
const skels = new WeakMap();
function rigOf(figure) {
  if (figure.anim) return figure.anim;
  let r = skels.get(figure);
  if (!r) { const sk = new Skel(figure.joints); r = { sk, hands: new Hands(sk) }; skels.set(figure, r); }
  return r;
}

export async function install(engine, options = {}) {
  const lib = options.library || new Library();
  let fid = null, tick = 0;
  const sys = {
    engine, lib, tuning: TUNE, options, animators: new Set(), bridges: new Set(), crowds: new Set(),
    tier: TIERS[engine.q?.name] || TIERS.high, ground: options.ground || null, onStep: options.onStep || null,
    fidgets: () => (fid ||= lib.list('fidget').filter(n => !n.endsWith('_f') || !lib.get(n.slice(0, -2))).map(n => n.replace(/_f$/, ''))),

    async load(paths) {
      for (const p of [].concat(paths)) {
        try { lib.addPack(typeof p === 'string' ? await assets.pack(p) : p); }
        catch (e) { if (options.strict) throw e; console.warn('anim: could not load', p, e.message); }
      }
      fid = null; return sys;
    },
    addClip(def) { fid = null; return lib.add(def); },
    has: n => !!lib.get(n) || !!lib.exact(n),
    info(n) { const r = lib.find(n); return r ? { name: r.clip.name, ...r.clip.m } : null; },
    list: f => lib.list(f),
    resolve(n, o = {}) { const r = lib.find(n, o.sex); return r ? r.clip.name : null; },
    sample(n, t, out = makePose(), figure = null) {
      const r = lib.find(n, figure?.meta?.sex); if (!r) return out;
      r.clip.sample(t, _p); if (r.mirror) _p.mirror();
      if (figure) {
        const R = rigOf(figure); R.sk.fit(_p); R.sk.write(_p, out); R.hands.write(_p.c, out.q, true);
        if (figure.meta?.twist !== 'cast') driveTwist(out.q);
      } else { (sys._ref ||= new Skel()).write(_p, out); }
      return out;
    },
    rootAt(n, t) { const r = lib.find(n); const o = r ? r.clip.rootAt(t) : [0, 0, 0, 0]; if (r?.mirror) { o[0] = -o[0]; o[3] = -o[3]; } return o; },

    animator(figure, o) {
      figure.anim?.dispose();
      const a = new Animator(sys, figure, o); sys.animators.add(a);
      for (const b of sys.bridges) if (b.figure === figure) { b.sk = a.sk; b.hands = a.hands; b.hook(); }
      return a;
    },
    follow(figure, mapping, o) { const b = new Bridge(sys, figure, mapping, o); sys.bridges.add(b); return b; },
    autoMap,
    socket: (figure, name, grip) => socket(figure, rigOf(figure).sk, name, grip),

    // Play both halves of a paired move. b is placed relative to a unless o.place === false.
    pair(a, b, name, o = {}) {
      const c = a.clip(name); if (!c) { lib.warn(name); return [a.act(name), null]; }
      const pm = c.m.pair || { clip: name + '_v', dist: 1, yaw: Math.PI };
      if (o.place !== false) {
        a.readRoot(); const w = [0, 0, 0], off = pm.offset || [0, 0, pm.dist ?? 1], k = o.scale ?? 1;
        a.toWorld(off[0] * k, off[1] * k, off[2] * k, w);
        const r = b.figure.root; r.position.set(w[0], w[1], w[2]); if (r.parent) r.parent.worldToLocal(r.position);
        r.rotation.set(0, a.yaw + (pm.yaw ?? Math.PI), 0); b.reset();
      }
      const { place, scale, ...rest } = o;
      return [a.act(name, { ...rest, partner: b }), b.act(pm.clip, { ...rest, onHit: o.onPartnerHit, partner: a })];
    },

    bakeCrowd: (names, o) => bakeCrowd(sys, names, o),
    crowd(bake, o) { const c = createCrowd(sys, bake, o); sys.crowds.add(c); return c; },

    trim(keep = () => false) { for (const c of [...decoded]) if (!keep(c.name)) c.release(); },
    stats() {
      let mem = 0; for (const c of decoded) mem += c.bytes;
      return { clips: lib.clips.size, animators: sys.animators.size, bridges: sys.bridges.size, packedBytes: lib.bytes, decodedBytes: mem, decoded: decoded.size };
    },
    update(dt) {
      if (options.auto) {
        for (const a of sys.animators) a.figure.update(dt);
        for (const b of sys.bridges) if (!b.figure.anim) b.figure.update(dt);
      }
      for (const c of sys.crowds) if (c.auto) c.update(dt);
      if (++tick % 300 === 0) trimDecoded(sys.tier.decodedMB * 1048576);
    },
    setTier(q) { sys.tier = TIERS[q.name || q] || TIERS.high; for (const c of sys.crowds) c.setTier?.(sys.tier); },
    dispose() {
      for (const a of [...sys.animators]) a.dispose(); for (const b of [...sys.bridges]) b.dispose(); for (const c of [...sys.crowds]) c.dispose();
      engine.remove?.(sys); if (engine.services?.anim === sys) delete engine.services.anim;
    },
  };
  if (options.tuning) Object.assign(TUNE, options.tuning);
  await sys.load(options.packs ?? ['anim/clips.bin']);
  if (engine.services) engine.services.anim = sys;
  engine.add?.(sys);
  return sys;
}
