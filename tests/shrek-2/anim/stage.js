// A bare stage for exercising the animator, in node or in the browser.
import * as THREE from '../../../games/shrek-2/vendor/three.module.min.js';
import { Game } from '../../../games/shrek-2/core/game.js';
import { makeEnv } from '../../../games/shrek-2/core/autoplay.js';
import { who } from '../../../games/shrek-2/core/ids.js';
import { createAnim } from '../../../games/shrek-2/anim/index.js';
import { createCast } from '../../../games/shrek-2/cast/index.js';
import { createFolk } from '../../../games/shrek-2/folk/index.js';
import { createBeasts } from '../../../games/shrek-2/beasts/index.js';

export async function libraries(R) {
  const [cast, folk, beasts] = await Promise.all([createCast(R), createFolk(R), createBeasts(R)]);
  const libs = { cast, folk, beasts };
  return { ...libs, assets: R.assets, of: ref => libs[who(ref).def.owner], preload: refs => Promise.all(refs.map(r => libs[who(r).def.owner].preload([r]))), create: (ref, o) => libs[who(ref).def.owner].create(ref, o) };
}

export async function stage(lib, o = {}) {
  const g = new Game(makeEnv(), { headless: true, quiet: true });
  await g.start({ id: 'anim', lines: {}, scenes: [{ id: 'a', stage: 'empty', run: g => g.wait(1e6) }] });
  await g.advance(2);
  const anim = await createAnim({ assets: lib.assets }); await anim.preload(); const root = o.root || new THREE.Group(), figs = new Map();
  const ctx = { g, world: g.world, ground: (x, y, z) => g.world.ground(x, y, z)?.y ?? y, camera: o.camera };
  const S = {
    g, anim, figs, root, ctx,
    add(ref, at = [0, 0, 0, 0], p = {}) {
      const a = g.spawn(p.id || 'a' + figs.size, ref, at, { seed: 5 + figs.size, ...p });
      const fig = lib.create(`${a.char}:${a.look}`, { seed: a.seed, hero: true }); root.add(fig.root);
      figs.set(a, { a, fig, an: fig.animate ? null : anim.bind(fig, a), held: {} });
      return a;
    },
    fig: a => figs.get(a).fig, driver: a => figs.get(a).an?.driver,
    clear() { for (const f of figs.values()) { f.an?.dispose(); f.fig.dispose(); f.a.gone = true; g.actors.delete(f.a.id); } figs.clear(); g.hush(); },
    step(dt = 1 / 30, n = 1) {
      for (let i = 0; i < n; i++) {
        g.step(dt);
        const all = [...figs.values()].sort((x, y) => !!x.a.mount - !!y.a.mount);
        for (const f of all) {
          const { a, fig } = f;
          fig.root.position.fromArray(a.pos); fig.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
          if (a.mount && typeof a.mount.seat === 'string') { const m = figs.get(a.mount.on)?.fig; if (m) { m.root.updateMatrixWorld(true); m.socket(a.mount.seat).getWorldPosition(fig.root.position); } }
          for (const s in f.held) if (f.held[s].id !== a.held[s]) { f.held[s].obj?.removeFromParent(); delete f.held[s]; }
          for (const s in a.held) if (!f.held[s]) { const obj = lib.beasts.prop(a.held[s], { char: a.char, look: a.look, height: fig.height, socket: s }); if (obj) fig.attach(s, obj); f.held[s] = { id: a.held[s], obj }; }
          ctx.held = f.held; ctx.dist = 1;
          if (fig.animate) fig.animate(dt, a, ctx); else f.an.update(dt, a, ctx);
          if (o.sim !== false) fig.update(dt, ctx);
        }
      }
    },
    // World position of a bone.
    at(a, bone) { const f = figs.get(a).fig; f.root.updateMatrixWorld(true); return f.bones[bone].getWorldPosition(new THREE.Vector3()); },
  };
  return S;
}
