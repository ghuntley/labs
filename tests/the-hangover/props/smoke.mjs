// Exercises every prop in a real browser: each vehicle and state, creature clip, item, model, effect and emitter.
//   node tests/the-hangover/props/smoke.mjs [--q min] [--only cars,creatures,items,models,fx]
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/chrome.mjs';

const A = {}; const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 2) A[argv[i].slice(2)] = argv[i + 1];
const server = await serve(0), browser = await launch(); let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  page.on('pageerror', e => { console.log('page error:', e.message); bad++; });
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /props|THREE|shader/i.test(m.text()))) { console.log(m.type() + ':', m.text().slice(0, 1200)); bad++; } });
  await page.goto(`http://127.0.0.1:${server.address().port}/games/the-hangover/?capture&q=${A.q || 'low'}`);
  await page.waitForFunction(() => window.__capture?.ready, null, { timeout: 180000 });
  const res = await page.evaluate(async only => {
    const c = window.__capture, C = await import('/games/the-hangover/js/core/catalog.js');
    await c.sandbox({ place: 'yard', cast: 'phil' }); c.camera([0, 2, 9], [0, 0.8, 0], 50);
    const g = c.g, P = c.view.props, T = c.view.THREE, out = [], want = k => !only || only.split(',').includes(k);
    const step = async (n = 2) => { await c.settle(); await c.step(1 / 30, 1); await c.settle(); return c.step(1 / 30, n); };
    const size = o => { const b = new T.Box3().setFromObject(o); return b.isEmpty() ? null : b.getSize(new T.Vector3()).toArray(); };
    const check = (ok, msg) => { if (!ok) out.push(msg); };
    const at = g.me.pos.slice(); c.camera([at[0], at[1] + 2, at[2] + 9], [at[0], at[1] + 0.8, at[2]], 50);
    const spot = [at[0], at[1], at[2] - 1, 0];
    if (want('cars')) for (const [id, d] of Object.entries(C.VEHICLES)) {
      await P.load([id]);
      const t = g.car('t_' + id, id, spot, { solid: false }); await step();
      const h = c.view.objs.get(t)?.h; check(h?.car?.ready, `${id} did not load`);
      for (const s of d.states) { t.state = s; t.doors = 1; t.open = 1; t.lights = true; t.siren = true; t.brake = true; t.speed = 8; t.steer = 0.5; await c.step(1 / 30, 1); }
      t.doors = [1, 0, 1, 0]; await c.step(1 / 30, 1); t.remove();
      const l = g.car('l_' + id, id, spot, { solid: false, data: { traffic: true, seed: 3 }, lights: true }); await step(); check(c.view.objs.get(l)?.h?.car?.ready, `${id} lite did not load`); l.remove();
      const plain = { id: 'k', model: id, pos: spot, heading: 0, size: [1, 1, 1], state: '', open: 0, data: {}, def: {}, visible: true, speed: 0, steer: 0 };
      const ph = P.create(plain); ph.update(0.016, plain); ph.dispose();
    }
    if (want('creatures')) for (const [id, d] of Object.entries(C.CREATURES)) {
      await P.load([id]);
      const a = g.add('a_' + id, id, spot, { fixed: true }); await step();
      const fig = c.view.figs.get(a).fig; check(fig.cr?.ready, `${id} did not load`);
      const sane = what => fig.root.traverse(o => { if (o.isBone && !Number.isFinite(o.quaternion.x + o.position.x + o.position.y)) { out.push(`${id} ${what}: NaN in ${o.name}`); } });
      for (const k of d.clips) {
        a.setPose(k); for (let i = 0; i < 20; i++) fig.update(1 / 20, a, {}); sane(k);
        a.setPose('idle'); a.play(k); for (let i = 0; i < 40 && a.act; i++) { a.act.t += a.act.sec / 20; fig.update(1 / 20, a, {}); if (a.act.t > a.act.sec) a.act = null; } sane(k); a.rest();
      }
      a.drive = x => { x.speed = 5; }; await c.step(1 / 30, 2); a.drive = null; a.speed = 0; a.watch(g.me); a.hold('phone'); await step();
      const car = g.car('cc', 'classic', spot, { solid: false }); car.seat(a, 3); await step(); sane('car'); a.play(d.clips[d.clips.length - 1]); await c.step(1 / 30, 3); car.unseat(a); car.remove();
      if (id === 'baby') { a.carriedBy(g.me); await step(); sane('carried'); a.carriedBy(null, spot); }
      a.remove();
    }
    if (want('items')) {
      for (const id of C.ITEMS) { const o = P.item(id); check(o && size(o), `${id} has no bounds before loading`); o?.userData.dispose?.(); }
      await P.load(C.ITEMS);
      C.ITEMS.forEach((id, i) => { const o = P.item(id), s = size(o); check(s && Math.max(...s) > 0.01 && Math.max(...s) < 1.6, `${id} size ${s}`); o.position.set(at[0] + (i % 12) * 0.3 - 1.8, at[1] + 0.5 + Math.floor(i / 12) * 0.3, at[2] + 3); o.name = 'smoke'; c.view.root.add(o); });
      await step(); for (const o of c.view.root.children.filter(o => o.name === 'smoke')) o.removeFromParent();
      check(P.item('no-such-item') === null, 'unknown item should be null');
    }
    if (want('models')) {
      await P.load([...C.MODELS, 'snapshot']);
      for (const id of [...C.MODELS, 'snapshot']) {
        const t = g.thing('m_' + id, { model: id, at: spot, solid: false }); await step(1);
        const h = c.view.objs.get(t)?.h, s = h && size(h.root); check(s, `${id} missing`);
        const tall = { piano: 1, table_round: 1 }; // an open lid, a centrepiece
        if (s && C.MODEL_SIZE[id]) C.MODEL_SIZE[id].forEach((v, i) => (i === 1 && tall[id]) || check(Math.abs(s[i] - v) < Math.max(0.12, v * 0.35), `${id} axis ${i} is ${s[i].toFixed(2)}, catalog ${v}`));
        t.open = 1; await c.step(1 / 30, 1); t.remove();
        const plain = { id: 'k', model: id, pos: spot, heading: 0, size: [1, 1, 1], state: '', open: 0, data: {}, def: {}, visible: true, speed: 0, steer: 0 };
        const ph = P.create(plain); ph.update(0.016, plain); ph.dispose();
      }
    }
    if (want('fx')) {
      const pos = [at[0], at[1] + 1, at[2]];
      for (const e of C.EFFECTS) { P.burst(e, { pos, dir: [0, 1, 0], scale: 1.2 }); P.burst(e, {}); P.burst(e, { pos, color: 0x336699 }); }
      const L = C.EMITTERS.map(e => P.loop(e, { pos: [at[0], at[1], at[2]] }));
      for (let i = 0; i < 30; i++) P.update(1 / 30, c.view.R.camera, g);
      await c.step(1 / 30, 2); L.forEach(l => { l.set({ scale: 0.5 }); l.stop(); });
      const m = new T.Mesh(new T.BoxGeometry(0.2, 0.2, 0.2), new T.MeshStandardMaterial()); m.position.set(at[0], at[1] + 2, at[2]); c.view.root.add(m);
      const b = P.debris(m, { vel: [1, 2, 0] }); b.push([0, 1, 0]);
      for (let i = 0; i < 150; i++) P.update(1 / 30, c.view.R.camera, g);
      check(m.position.y < at[1] + 0.5 && m.position.y > at[1] - 0.2, `debris ended at ${m.position.y - at[1]}`); b.remove();
      const h = P.create({ id: 'sh', model: 'champagne_bottle', pos: spot, data: {}, def: {} }); h.root.position.set(...spot); c.view.root.add(h.root); await c.settle();
      P.shatter(h.root, { vel: [0, 1, 0] }); for (let i = 0; i < 20; i++) P.update(1 / 30, c.view.R.camera, g); await c.step(1 / 30, 1);
      for (const id of ['wedding_chair', 'chips_pile', 'trash_can', 'balloon']) { const w = P.create({ id: 'sh2', model: id, pos: spot, data: {}, def: {} }); w.root.position.set(...spot); c.view.root.add(w.root); const parts = P.shatter(w.root, { vel: [1, 0, 0] }); if (id === 'wedding_chair') check(parts.length > 2, 'chair did not split'); w.dispose(); }
      const bt = P.item('beer'); bt.position.set(at[0] + 1, at[1] + 2, at[2]); c.view.root.add(bt); P.debris(bt, { vel: [0, -3, 0], breakAt: 3 });
      const ball = new T.Mesh(new T.SphereGeometry(0.15), new T.MeshStandardMaterial()); ball.position.set(at[0] - 1, at[1] + 1, at[2]); c.view.root.add(ball); P.debris(ball, { shape: 'ball', vel: [2, 0, 0], knock: true });
      for (let i = 0; i < 60; i++) P.update(1 / 30, c.view.R.camera, g); check(!bt.visible, 'falling bottle did not break'); await c.step(1 / 30, 1);
      P.decal('scorch', spot, [0, 1, 0]); h.dispose(); P.clear(); await c.step(1 / 30, 1);
    }
    P.trim(); const st = await c.step(1 / 30, 1);
    return [...out, ...st.faults, ...st.warnings];
  }, A.only || '');
  for (const r of res) { console.log('FAIL', r); bad++; }
} finally { await browser.close(); server.close(); }
console.log(bad ? `${bad} problems` : 'props ok'); process.exit(bad ? 1 : 0);
