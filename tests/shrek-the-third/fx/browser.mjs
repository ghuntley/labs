// Runs every effect, emitter, projectile, surface, rope and cloth in a real browser and checks lifetimes.
//   node tests/shrek-the-third/fx/browser.mjs [--q low]
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { args, serve, browser, page } from '../tools/lib.mjs';

const a = args(), srv = await serve(0, { '/__h/': resolve(import.meta.dirname, '../gfx') }), b = await browser();
const p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'medium'}`, { size: '480x270' });
let fail = 0;
try {
  await p.waitForFunction(() => window.capture?.ready);
  const out = await p.evaluate(async () => {
    const C = window.capture, H = await import('/__h/stage.mjs'), fx = C.V.fx, R = C.V.R, T = C.V.THREE, res = { bad: [], checks: {} };
    const run = (what, fn) => { try { fn(); } catch (e) { res.bad.push(`${what}: ${e.stack}`); } };
    const tick = (n = 10) => { for (let i = 0; i < n; i++) fx.update(1 / 30, 1 / 30, R.camera); };
    const setup = () => H.stage(C, { cast: ['shrek'], emitters: [{ fx: 'smoke', pos: [5, 0, 5] }], build: ({ fx: f }) => { window.kept = f.emit('torch', { pos: [2, 1, 0] }); window.keptRope = f.rope({ from: [0, 3, 0], to: [3, 3, 0] }); }, run: g => { g.spawn('shrek', [0, 0, 0, 0]); } });
    await setup(); await C.step(1 / 30); const g = C.g, hero = g.actor('shrek');
    const finite = () => { let ok = true; fx.root.traverse(m => { const A = m.geometry?.attributes?.iP; if (A) for (let i = 0; i < m.geometry.instanceCount * 3; i++) if (!Number.isFinite(A.array[i])) ok = false; }); return ok; };
    const base = fx.stats().emitters; res.checks.base = base;
    for (const n of fx.list.fx) run(n, () => {
      fx.spawn(n, { pos: [0, 1, 0] }); fx.spawn(n, { pos: [0, 0, 0], dir: [1, 0, 0], to: [4, 1, 0], scale: 1.5, color: '#ff00ff', radius: 5, surface: 'mud' }); fx.spawn(n, { actor: hero }); fx.spawn(n);
      tick(12); if (!finite()) res.bad.push(n + ': NaN'); tick(50); fx.clear();
    });
    for (const n of fx.list.emitters) run('emit ' + n, () => {
      const e1 = fx.emit(n, { pos: [0, 0, 0] }), e2 = fx.emit(n, { pos: [0, 2, 0], size: [6, 3, 6], to: [5, 1, 0], color: '#40ff80' }), e3 = fx.emit(n, { actor: hero, size: 2 }), e4 = fx.emit(n, {});
      tick(20); e1.set({ rate: 2, color: '#ff0000', shape: 'bird' }); tick(10); if (!finite()) res.bad.push(n + ': NaN');
      e1.stop(); e2.stop(); e3.stop(); e4.remove(); tick(60);
      if (fx.stats().emitters !== base) res.bad.push(`${n} leaked`);
      fx.clear();
    });
    for (const s of fx.list.shapes) run(s, () => { const e = fx.emit('smoke_vision', { pos: [0, 0, 0], shape: s }); tick(3); e.remove(); });
    run('custom shapes', () => { for (const shape of ['M10 10 L90 10 L50 90Z', 'HI', [[0, 0], [0.2, 0.2]], c => c.fillRect(20, 20, 50, 50), null]) fx.emit('smoke_vision', { pos: [0, 0, 0], shape }); tick(5); fx.clear(); });
    run('shots', () => { const L = [...fx.list.shots, 'mystery'].map((kind, i) => ({ id: i, kind, pos: [0, 1, i], vel: [5, 0, 0], alive: true, hostile: i % 2 })); for (let i = 0; i < 10; i++) { for (const s of L) s.pos[0] += 0.2; fx.shots(L, g); tick(1); } fx.spawn('food_splat', { pos: [2, 1, 3] }); fx.shots([], g); tick(2); });
    run('shatter', () => { for (const s of fx.list.surfaces) { const m = new THREE_box(); R.scene.add(m); fx.shatter(m, { surface: s, dir: [1, 0, 0], force: 2 }); if (m.visible) res.bad.push('still visible'); fx.restore(m); if (!m.visible) res.bad.push('not restored'); m.removeFromParent(); } tick(30); res.checks.debris = fx.stats().debris; fx.burst([0, 0, 0], 10, 10); tick(10); fx.clear(); });
    function THREE_box() { const m = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial()); m.position.y = 0.5; return m; }
    run('body', () => { const m = THREE_box(); m.position.y = 3; const h = fx.body({ object: m, vel: [1, 0, 0] }); tick(120); res.checks.bodyY = m.position.y; h.push([0, 3, 0]); h.remove(); res.checks.bodyGone = !m.parent; });
    run('ropes', () => { for (const kind of fx.list.ropes) { const o = new T.Object3D(); o.position.set(3, 2, 0); const r = fx.rope({ from: [0, 3, 0], to: o, kind }); tick(3); r.set({ to: hero }); tick(3); r.set({ to: () => [1, 1, 1], from: 'shrek' }); tick(3); r.set({ to: null }); tick(3); if (!r.at(0.5).every(Number.isFinite)) res.bad.push('rope NaN'); } fx.clear(); res.checks.soft = fx.stats().soft; });
    run('cloth', () => { for (const kind of fx.list.cloth) { const c = fx.cloth({ kind, pos: [0, 4, 0], color: '#336699' }); c.set({ open: 1, color: '#993333' }); } tick(10); fx.clear(); });
    run('decals', () => { for (const kind of fx.list.decals) fx.decal({ kind, pos: [0, 0, 0] }); for (let i = 0; i < 300; i++) fx.decal('scorch', { pos: [i, 0, 0] }); const d = fx.decal({ kind: 'splat', pos: [0, 1, 0], normal: [0, 0, 1] }); d.remove(); tick(2); res.checks.decals = fx.stats().decals; });
    // lifetimes
    const temp = fx.emit('fire', { pos: [0, 0, 0] }); g.emit('smoke', { pos: [1, 0, 1] }); await C.step(1 / 30);
    res.checks.during = fx.stats().emitters; g.clearBeat(); await C.step(1 / 30); tick(30);
    res.checks.after = fx.stats().emitters; res.checks.tempDead = temp.dead; res.checks.keptAlive = !window.kept.dead;
    // determinism
    const sig = async () => { await setup(); await C.step(1 / 30); fx.setWorld(C.g.world, C.g.setDef); fx.spawn('explosion', { pos: [0, 1, 0] }); fx.emit('fire', { pos: [2, 0, 0] }); tick(15); let s = 0; fx.root.traverse(m => { const A = m.geometry?.attributes?.iP; if (A) for (let i = 0; i < m.geometry.instanceCount * 3; i++) s += A.array[i]; }); return s; };
    const old = window.kept; res.checks.same = (await sig()) === (await sig()); res.checks.oldDead = old.dead;
    await C.step(1 / 30);
    res.faults = C.info().faults;
    return res;
  });
  console.log(JSON.stringify(out.checks));
  for (const x of out.bad) console.error(x);
  assert.deepEqual(out.bad, []); assert.deepEqual(out.faults, []); assert.deepEqual(p.errors, []);
  const c = out.checks;
  assert.equal(c.base, 2); assert.equal(c.during, 4); assert.equal(c.after, 1); assert.ok(c.tempDead && c.keptAlive && c.oldDead && c.same && c.bodyGone);
  assert.ok(c.debris > 0 && c.decals <= 160 && c.soft === 1 && Math.abs(c.bodyY - 0.5) < 0.1);
  console.log('fx browser checks passed');
} catch (e) { console.error(e); fail = 1; }
await b.close(); srv.close(); process.exit(fail);
