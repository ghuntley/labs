// Runtime animator. See README.md.
import { CLIPS } from '../core/vocab.js';
import { inflate, readPack, decoded } from './codec.js';
import { PACKS } from './clips.gen.js';
import { CLIP_META } from './meta.js';
import { Animator } from './animator.js';
import { TUNE } from './tuning.js';
import { noteBlow } from './react.js';
import { Pose } from './skeleton.js';
import { readLips } from './lips.js';

// Stand-ins for clip names the library does not have.
const FALLBACK = [[/kick|knee|sweep/, 'kick_front'], [/death|die/, 'death_back'], [/knock|launch|thrown|fall/, 'knockdown'], [/hit|hurt|stagger/, 'hit_face'],
  [/block|parry|guard/, 'block_mid'], [/dodge|evade/, 'dodge_back'], [/fire|shoot/, 'pistol_fire'], [/punch|strike|attack|combo|flurry|finish|counter|fist/, 'cross'],
  [/sit/, 'sit'], [/talk/, 'talk'], [/get_up|rise/, 'get_up'], [/jump|leap/, 'jump_start'], [/land/, 'land']];

export async function createAnim(R = {}) {
  let assets = R.assets;
  const lib = {
    clips: {}, live: new Map(), loaded: {}, lastHit: new WeakMap(), blows: new WeakMap(), onStep: null,
    get(n) { return this.clips[n] || null; },
    fallback(n) { for (const [re, c] of FALLBACK) if (re.test(n) && this.clips[c]) return this.clips[c]; return null; },
    load(name) {
      return (this.loaded[name] ||= (async () => {
        assets ||= (await import('../app/assets.js')).assets;
        const buf = await assets.buffer(`assets/anim/${name}.mxa`);
        Object.assign(this.clips, readPack(await inflate(buf)));
      })().catch(e => { console.warn('anim: could not load', name, e); delete this.loaded[name]; }));
    },
  };
  const lips = () => (lib.lipsLoad ||= (async () => {
    assets ||= (await import('../app/assets.js')).assets;
    lib.lips = readLips(await inflate(await assets.buffer('assets/anim/lips.mxl')));
  })().catch(e => { console.warn('anim: could not load lip sync', e); }));
  const all = () => Promise.all([...PACKS.map(p => lib.load(p)), lips()]);
  await all();
  let hooked = null, unhook = null;
  const listen = g => {
    // listeners are cleared at beat boundaries, so re-attach per generation
    if (!g?.on || (hooked === g && lib.gen === g.gen)) return;
    unhook?.(); hooked = g; lib.gen = g.gen;
    unhook = g.on('hit', e => {
      const t = e.target; if (!t?.pos) return;
      noteBlow(lib, g, e);
      let d = e.dir;
      if (!d && e.src?.pos) d = [t.pos[0] - e.src.pos[0], 0, t.pos[2] - e.src.pos[2]];
      if (d) lib.lastHit.set(t, [d[0], d[1] || 0, d[2]]);
    });
  };

  const tier = () => R.tier || R.q?.tier;
  // Hand back frames decoded for earlier chapters once they add up. Gaits are always wanted.
  const trim = keep => {
    const t = tier(), cap = (t === 'min' || t === 'low' || t === 'medium' ? TUNE.decodedMobileMB : TUNE.decodedMB) * 1048576;
    let held = 0; for (const c of decoded) if (lib.clips[c.name] === c) held += c.bytes;
    for (const c of decoded) {
      if (lib.clips[c.name] !== c) continue;
      if (held > cap && !c.used && !c.m.v && !keep.has(c)) { held -= c.bytes; c.release(); }
      c.used = false;
    }
  };

  return {
    lib, tuning: TUNE, meta: CLIP_META,
    async preload(clips) {
      await all();
      const want = new Set();
      const add = n => { const c = n && lib.get(n); if (!c || want.has(c)) return; want.add(c); add(c.m.pair); add(c.m.up); add(c.m.end); if (c.m.alt) for (const k in c.m.alt) add(c.m.alt[k]); };
      for (const n of clips || []) add(n);
      trim(want);
      for (const c of want) { c.decode(); c.used = true; }
    },
    has: clip => !!(lib.clips[clip] || CLIPS[clip]),
    list: () => Object.keys(CLIP_META),
    // fig comes from cast.create(). Returns a per-figure animator.
    bind(fig, actor) {
      const an = new Animator(lib, fig, actor);
      if (actor) lib.live.set(actor, an);
      const up = an.update.bind(an);
      an.update = (dt, a, ctx) => { if (ctx?.g) listen(ctx.g); up(dt, a, ctx); };
      return an;
    },
    // Sample a clip without a figure: returns a Pose in reference units.
    sample(clip, t, out = new Pose()) { const c = lib.get(clip); return c ? c.sample(t, out) : null; },
    // fn(actor, 'L'|'R', [x,y,z], speed) on each footfall of nearby figures.
    set onStep(fn) { lib.onStep = fn; }, get onStep() { return lib.onStep; },
    dispose() { unhook?.(); unhook = hooked = null; for (const an of [...lib.live.values()]) an.dispose(); lib.live.clear(); for (const n in lib.clips) if (lib.clips[n].q) lib.clips[n].release(); },
  };
}
