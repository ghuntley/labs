// Runs the animator over whole chapters without drawing: node tests/shrek-2/anim/soak.mjs [chapter|act|all]
// Reports errors, broken skeletons and where drawn eyes stray far from what cameras expect.
import { autoplay } from '../../../games/shrek-2/core/autoplay.js';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';
import { createAnim } from '../../../games/shrek-2/anim/index.js';
import { nodeStage } from './node.mjs';

const sel = process.argv[2] || 'all', dt = 1 / 10;
const { lib } = await nodeStage([], { props: true });
const faults = new Map(), drift = {};
let frames = 0, ms = 0;
for (const ch of CHAPTERS.filter(c => sel === 'all' || c.id === sel || c.act === sel)) {
  const anim = await createAnim({}), figs = new Map();
  const ctx = { ground: () => 0 };
  await autoplay(ch.id, { dt, each: g => {
    ctx.g = g; ctx.world = g.world;
    for (const [a, f] of figs) if (a.gone || f.ref !== a.char + ':' + a.look) { f.an?.dispose(); f.fig.dispose(); figs.delete(a); }
    for (const a of [...g.actors.values()].sort((x, y) => !!x.mount - !!y.mount)) {
      if (!a.visible || a.rig === 'custom') continue;
      let f = figs.get(a);
      try {
        if (!f) { const ref = a.char + ':' + a.look, fig = lib.create(ref, { seed: a.seed }); f = { ref, fig, an: anim.bind(fig, a), w: a.warped, held: {} }; figs.set(a, f); }
        const r = f.fig.root; r.position.fromArray(a.pos); r.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ'); r.scale.setScalar(a.size);
        if (a.mount && typeof a.mount.seat === 'string') { const m = figs.get(a.mount.on)?.fig, s = m?.socket?.(a.mount.seat); if (s) { m.root.updateMatrixWorld(true); s.getWorldPosition(r.position); r.position.y += a.data.lift || 0; } }
        if (f.w !== a.warped) { f.w = a.warped; f.an.reset(); }
        for (const s in f.held) if (f.held[s].id !== a.held[s]) { f.held[s].obj?.removeFromParent(); delete f.held[s]; }
        for (const s in a.held) if (!f.held[s]) { const obj = lib.beasts.prop(a.held[s], { char: a.char, look: a.look, height: f.fig.height, socket: s }); if (obj) f.fig.attach(s, obj); f.held[s] = { id: a.held[s], obj }; }
        ctx.held = f.held;
        const t0 = performance.now(); f.an.update(dt, a, ctx); ms += performance.now() - t0; frames++;
        const e = f.an.eyes, what = `${a.rig} ${a.move ? a.move.name : a.pose}`;
        if (!e.every(Number.isFinite) || !f.an.driver.P.v.every(Number.isFinite)) throw new Error('NaN in ' + what);
        if (!a.mount && !a.pitch && !a.roll) {
          const x = a.eye, d = Math.hypot(e[0] - x[0], e[1] - x[1], e[2] - x[2]) / a.height, k = drift[what] ||= { n: 0, sum: 0, max: 0, at: '' };
          k.n++; k.sum += d; if (d > k.max) { k.max = d; k.at = `${ch.id}/${a.char}`; }
        }
      } catch (err) { const k = String(err.stack).split('\n').slice(0, 3).join(' | '); if (!faults.has(k)) faults.set(k, `${ch.id} ${a.char} ${a.pose} ${a.move?.name || ''}`); }
    }
  } });
}
console.log(`${frames} updates, ${(ms / Math.max(1, frames)).toFixed(3)} ms each`);
for (const [k, v] of Object.entries(drift).filter(([, v]) => v.sum / v.n > 0.25).sort((a, b) => b[1].sum / b[1].n - a[1].sum / a[1].n)) console.log(`  eyes off ${(v.sum / v.n).toFixed(2)} h  ${k}  (${(v.n * dt).toFixed(0)} s, worst ${v.at})`);
for (const [k, v] of faults) console.log('FAULT', v, k);
process.exit(faults.size ? 1 : 0);
