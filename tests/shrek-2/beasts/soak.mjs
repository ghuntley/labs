// Drives every creature and hand prop through whole chapters without drawing.
// node tests/shrek-2/beasts/soak.mjs [chapter ...|all]
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as THREE from '../../../games/shrek-2/vendor/three.module.min.js';
import { autoplay } from '../../../games/shrek-2/core/autoplay.js';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';
import { CHARACTERS } from '../../../games/shrek-2/core/ids.js';
import { createAnim } from '../../../games/shrek-2/anim/index.js';
import { createBeasts } from '../../../games/shrek-2/beasts/index.js';

const GAME = resolve(import.meta.dirname, '../../../games/shrek-2');
const buf = p => { const b = readFileSync(join(GAME, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const warn = console.warn; console.warn = (...a) => { if (a[0] !== 'cast detail') { warn(...a); faults.set(String(a[0]), String(a[1])); } };
const faults = new Map(), seen = {}, dt = 1 / 10;
const beasts = await createBeasts({ q: { level: 1 }, settings: {}, assets: { buffer: async p => buf(p), texture: async () => new THREE.Texture(), url: p => 'file://' + join(GAME, p) } });
await beasts.preload(beasts.looks());
const args = process.argv.slice(2);
const ids = args[0] === 'all' ? CHAPTERS.map(c => c.id) : args.length ? args : ['honeymoon', 'arrival', 'godmother', 'poison-apple', 'morning', 'heist', 'jailbreak', 'mongo', 'midnight', 'fiesta'];
const v = new THREE.Vector3();
for (const id of ids) {
  const anim = await createAnim({}), figs = new Map(), ctx = { ground: (x, y) => y };
  await autoplay(id, { dt, each: g => {
    ctx.g = g; ctx.world = g.world;
    for (const [a, f] of figs) if (a.gone || f.ref !== a.char + ':' + a.look) { f.an?.dispose(); f.fig.dispose(); figs.delete(a); }
    for (const a of g.actors.values()) {
      if (!a.visible || CHARACTERS[a.char]?.owner !== 'beasts') continue;
      let f = figs.get(a);
      try {
        if (!f) { const ref = a.char + ':' + a.look, fig = beasts.create(ref, { seed: a.seed }); f = { ref, fig, an: fig.animate ? null : anim.bind(fig, a), w: a.warped, held: {} }; figs.set(a, f); }
        const r = f.fig.root; r.position.fromArray(a.pos); r.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ'); r.scale.setScalar(a.size);
        if (f.w !== a.warped) { f.w = a.warped; f.an?.reset(); f.fig.reset(); }
        for (const s in f.held) if (f.held[s].id !== a.held[s]) { f.held[s].obj?.removeFromParent(); delete f.held[s]; }
        for (const s in a.held) if (!f.held[s]) { const obj = beasts.prop(a.held[s], { char: a.char, look: a.look, height: f.fig.height, socket: s }); if (obj) f.fig.attach(s, obj); f.held[s] = { id: a.held[s], obj }; }
        ctx.held = f.held;
        if (f.fig.animate) f.fig.animate(dt, a, ctx); else f.an.update(dt, a, ctx);
        f.fig.update(dt, ctx);
        r.updateMatrixWorld(true); f.fig.bones.head.getWorldPosition(v);
        const d = Math.hypot(v.x - a.pos[0], v.y - a.pos[1], v.z - a.pos[2]) / a.height;
        if (!(d < 2)) throw new Error(`head ${d} heights from the origin in ${a.move?.name || a.pose}`);
        const s = (seen[f.ref] ||= { sec: 0, fly: 0, move: 0, air: 0 }); s.sec += dt;
        const A = f.fig.rigAnim; if (A) { if (A.fly > 0.5) s.fly += dt; if (A.move > 0.5) s.move += dt; if (A.air > 0.5) s.air += dt; }
      } catch (e) { faults.set(`${id} ${a.char}`, e.stack); }
    }
  } });
  console.log('ran', id);
}
for (const [k, s] of Object.entries(seen)) console.log(k.padEnd(18), Object.entries(s).map(([n, x]) => `${n} ${x.toFixed(1)}s`).join('  '));
for (const [k, e] of faults) console.log('FAULT', k, e);
process.exit(faults.size ? 1 : 0);
