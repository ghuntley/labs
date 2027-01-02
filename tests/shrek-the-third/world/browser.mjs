// Builds every prop, held item, terrain preset, grass kind, decal, theme and backdrop in a real browser.
//   node tests/shrek-the-third/world/browser.mjs [--q low]
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { args, serve, browser, page } from '../tools/lib.mjs';

const a = args(), srv = await serve(0, { '/__h/': resolve(import.meta.dirname, '../gfx') }), b = await browser();
const p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'medium'}`, { size: '480x270' });
let fail = 0;
try {
  await p.waitForFunction(() => window.capture?.ready);
  const out = await p.evaluate(async () => {
    const C = window.capture, H = await import('/__h/stage.mjs'), V = C.V, W = V.world, R = V.R, fx = V.fx, T = V.THREE, res = { bad: [], checks: {} }, c = res.checks;
    const G = '/games/shrek-the-third/', K = await import(G + 'core/kit.js'), vocab = await import(G + 'core/vocab.js');
    const run = (what, fn) => { try { return fn(); } catch (e) { res.bad.push(`${what}: ${e.stack}`); } };
    const ok = (cond, what) => { if (!cond) res.bad.push(what); };
    const tick = (n = 5, dt = 1 / 30) => { for (let i = 0; i < n; i++) { W.update(dt, dt, R.camera); fx.update(dt, dt, R.camera); } };
    const meshes = o => { let n = 0; o.traverse(m => { if (m.isMesh) n++; }); return n; };
    const box = o => { o.updateMatrixWorld(true); return new T.Box3().setFromObject(o); };
    const finite = o => { let f = true; o.traverse(m => { const A = m.geometry?.attributes?.position; if (A) for (let i = 0; i < A.array.length; i += 7) if (!Number.isFinite(A.array[i])) f = false; }); return f; };

    // a model asked for before loading fills in later
    let late;
    await H.stage(C, { build: ({ root }) => { late = W.prop('piano'); root.add(late); } });
    c.lateFilled = meshes(late) > 0;

    await H.stage(C, { cast: ['townsman'], props: { door: { kind: 'door', pos: [-6, 0, -6] }, fire: { kind: 'campfire', pos: [6, 0, -6], lit: false }, fire2: { kind: 'brazier', pos: [9, 0, -6] }, chest: { kind: 'chest', pos: [-9, 0, -6], data: { variant: 'fine', open: 1, fx: 'sparkle', on: () => {} } } },
      build: async ({ root }) => { await W.preload([...W.list.props, ...W.list.held, ...W.list.themes, 'decals']); root.add(W.terrain({ bounds: [-100, -100, 100, 100] })); } });
    H.cam(C, [0, 6, 14], [0, 0, 0]); await C.step(1 / 30);
    const g = C.g, root = V.root;

    // game props
    const obj = id => V.props.get(id).obj, hinge = id => Object.values(obj(id).userData.parts)[0];
    const r0 = hinge('door').rotation.y;
    g.prop('door').set({ state: 1 }); await C.seek(2);
    c.doorOpened = Math.abs(hinge('door').rotation.y - r0) > 1;
    c.adopted = obj('chest').userData.variant === 'fine';
    c.chestOpen = Math.abs(hinge('chest').rotation.x) + Math.abs(hinge('chest').rotation.y) + Math.abs(hinge('chest').rotation.z) > 0.5;
    g.prop('chest').set({ visible: true }); await C.seek(1);
    c.chestStays = Math.abs(hinge('chest').rotation.x) + Math.abs(hinge('chest').rotation.y) + Math.abs(hinge('chest').rotation.z) > 0.5;
    c.fireOff = !obj('fire').userData.isOn(); c.fire2On = obj('fire2').userData.isOn();
    g.prop('fire').set({ state: 1 }); g.prop('fire2').set({ state: 1 }); await C.step(1 / 30);
    c.fireFlipped = obj('fire').userData.isOn() && !obj('fire2').userData.isOn();
    g.prop('fire2').data.lit = true; g.prop('fire2').sync(); await C.step(1 / 30);
    c.fireData = obj('fire2').userData.isOn();
    const cart = g.addProp('cart', { kind: 'cart', pos: [0, 0, -10] }); await C.step(1 / 30); await C.step(1 / 30);
    cart.pos[2] += 1; await C.step(1 / 30);
    c.wheels = Object.values(obj('cart').userData.parts).some(n => Math.abs(n.rotation.x) > 0.5);
    const cr = g.addProp('crate', { kind: 'crate', pos: [3, 0, -3], breakable: true }); await C.step(1 / 30); cr.destroy(); await C.step(1 / 30); c.broke = !obj('crate').visible;

    // every prop and variant
    const base = fx.stats(), lights0 = R.lights.length;
    let n = 0; const all = new T.Group(); root.add(all);
    for (const k of [...W.list.props, ...W.list.clutter.map(x => 'c_' + x)]) {
      const vs = W.variants(k);
      for (const v of vs.length ? vs : [undefined]) run(`${k}:${v}`, () => {
        const o = W.prop(k, { variant: v }); o.position.set((n % 20) * 3 - 30, 0, -Math.floor(n / 20) * 3 + 10); n++; all.add(o);
        ok(meshes(o) > 0, `${k}:${v} empty`); ok(finite(o), `${k}:${v} NaN`);
        o.userData.set(1); o.userData.update?.(0.1); o.userData.set({ open: 0.5, on: true, snap: true });
      });
    }
    c.models = n; tick(3); c.attached = fx.stats().emitters - base.emitters;
    await C.step(1 / 30);
    for (const o of [...all.children]) o.userData.dispose();
    tick(60); c.leaked = fx.stats().emitters - base.emitters; c.leakedSoft = fx.stats().soft - base.soft; c.leakedLights = R.lights.length - lights0;

    // held items and pickups
    for (const id of vocab.HELD) run('held ' + id, () => {
      const h = W.held(id); ok(h && meshes(h) > 0, id + ' empty'); all.add(h); tick(1); h.removeFromParent();
      const pk = W.prop(id, { pickup: true }), bb = box(pk), ctr = bb.getCenter(new T.Vector3()), sz = bb.getSize(new T.Vector3());
      ok(ctr.length() < 0.15 && Math.max(sz.x, sz.y, sz.z) < 1.2, `${id} pickup off centre or too big ${ctr.toArray()} ${sz.toArray()}`);
      pk.userData.dispose();
      const it = W.prop(id, { size: [0.5, 0.5, 0.5] }); ok(Math.abs(box(it).min.y) < 0.15, `${id} item floats`); it.userData.dispose();
    });
    for (const id of ['coin', 'secret', 'heart']) { const pk = W.prop(id, { pickup: true }); ok(box(pk).getCenter(new T.Vector3()).length() < 0.1, id + ' off centre'); pk.userData.dispose(); }
    tick(2);
    c.noHeld = W.held(null) === null;
    c.unknown = meshes(W.prop('no_such_thing', { size: [1, 2, 1] })) === 1 && meshes(W.prop('no_such_thing', { pickup: true })) === 1 && !!W.held('no_such_thing') && !W.has('no_such_thing');
    ['book', 'tray', 'shield', 'crossbow', 'horn', 'torch'].forEach((held, i) => g.spawn('h' + i, 'townsman', [i * 1.5 - 4, 0, 4, 0], { held }));
    await C.seek(0.5);
    for (let i = 0; i < 6; i++) { const f = [...V.figs.values()].find(f => f.held && Object.values(f.held).length && Math.abs(f.fig.root.position.x - (i * 1.5 - 4)) < 0.1); const h = f && Object.values(f.held)[0].obj; const d = h ? box(h).getCenter(new T.Vector3()).distanceTo(f.fig.root.position) : 99; ok(d < 2.2, `held ${i} strays ${d}`); }

    // scatter and batch
    run('scatter', () => {
      const s = W.scatter('oak', [[0, 0, 0, 0, 1], [0, 0, -150, 1, 1.2]], { variant: 'autumn' }); root.add(s); tick(1);
      const ims = s.children.filter(m => m.isInstancedMesh && m.visible); c.lods = new Set(ims.map(m => m.geometry)).size;
      const s2 = W.scatter('bush', K.scatter(10, [-10, -10, 10, 10]), { height: () => 2 }); root.add(s2); tick(1);
      const m = new T.Matrix4(); s2.children.find(x => x.visible).getMatrixAt(0, m); c.flat4 = Math.abs(m.elements[13] - 2) < 1e-4;
      const s3 = W.scatter('house', [{ pos: [0, 0, -20], variant: 'gable', tint: '#aa3333' }, [10, -20]], { tints: ['#3355aa'] }); root.add(s3);
      const bt = W.batch([{ kind: 'barrel', pos: [0, 0, 0] }, { kind: 'crate:b', pos: [2, 0, 0], yaw: 1 }, { kind: 'fern', x: 4, z: 0, tint: '#ff0000' }]); root.add(bt); c.batch = meshes(bt);
      for (const x of [s, s2, s3, bt]) x.userData.dispose();
    });

    // terrain, grass, decals, clutter, backdrops
    const h = K.hills({ amp: 8, scale: 30 });
    for (const preset of W.list.terrain) run('terrain ' + preset, () => { const t = W.terrain({ bounds: [-30, -30, 30, 30], height: h, preset, water: -2, res: 40 }); ok(Math.abs(t.userData.heightAt(3, 3) - h(3, 3)) < 0.5, 'height'); all.add(t); });
    run('terrain extras', () => {
      all.add(W.terrain({ bounds: [-20, -20, 20, 20], height: (x, z) => (x > 15 ? null : h(x, z)), mat: 'grass', color: () => '#ffccaa', paths: [{ path: [[0, -20], [0, 20]], width: 3 }] }));
      all.add(W.terrain({ bounds: [-20, -20, 20, 20], mat: 'cobble' })); all.add(W.terrain({ paint: x => (x < 0 ? 'sand' : 'mud'), bounds: [-20, -20, 20, 20] }));
      all.add(W.terrain({ bounds: [-20, -20, 20, 20], height: h, layers: ['grass', 'dirt', 'rock', 'sand', 'mud', 'snow', 'moss'].map((mat, i) => (i ? { mat, rect: [-20 + i * 5, -20, -16 + i * 5, 20] } : mat)) }));
    });
    for (const kind of W.list.grass) run('grass ' + kind, () => { const gr = W.grass({ kind, bounds: [-6, -6, 6, 6], y: 0, density: 2, tint: kind === 'dry' ? '#aa8844' : undefined }); ok(gr.userData.count > 0, kind + ' empty'); all.add(gr); });
    for (const kind of [...W.list.decals, 'nonsense']) run('decal ' + kind, () => { all.add(W.decal(kind, { pos: [0, 0, 0] })); all.add(W.decal(kind, { pos: [0, 2, 0], normal: [0, 0, 1], size: 1, rot: 0.2, opacity: 0.5 })); });
    run('draped', () => { const d = W.decal('moss', { pos: [5, h(5, 5), 5], size: 6, height: h }); c.draped = d.geometry.attributes.position.count; all.add(d); });
    for (const theme of W.list.themes) run('clutter ' + theme, () => { const cl = W.clutter({ theme, bounds: [-12, -12, 12, 12], keepOut: [[0, 0, 4]], seed: 2, decals: true }); ok(cl.userData.count > 0, theme + ' empty'); ok(cl.userData.items.every(i => Math.hypot(i.x, i.z) > 3.5), theme + ' in keep-out'); all.add(cl); });
    for (const kind of W.list.backdrops) run('backdrop ' + kind, () => { const bd = W.backdrop({ kind, radius: 300, castle: kind === 'hills' }); ok(meshes(bd) > 0 && finite(bd), kind + ' broken'); all.add(bd); });
    await R.ready(); await C.step(1 / 30);
    for (const o of [...all.children]) o.userData.dispose?.();

    // dressing a room and a field
    const marks = { start: [0, 0, 5, 0], center: [0, 0, 0, 0], a: [-5, 0, -4, 0] };
    await H.stage(C, { look: 'tavern', colliders: K.room(-8, -7, 8, 7, 4), bounds: [-9, -2, -8, 9, 6, 8], marks, env: { interior: true, dress: { theme: 'tavern', density: 1, keepOut: [[5, 4, 2]] } },
      build: ({ root }) => { const bx = (w, hh, d, x, y, z, m) => { const q = new T.Mesh(new T.BoxGeometry(w, hh, d), R.material(m)); q.position.set(x, y, z); root.add(q); }; bx(16, 0.2, 14, 0, -0.1, 0, 'planks'); bx(16, 4, 0.3, 0, 2, -7.15, 'brick'); bx(16, 4, 0.3, 0, 2, 7.15, 'brick'); bx(0.3, 4, 14, -8.15, 2, 0, 'brick'); bx(0.3, 4, 14, 8.15, 2, 0, 'brick'); } });
    const items = V.dressed.items || []; c.dressed = items.length;
    c.clear = items.every(i => Object.values(marks).every(m => Math.hypot(i.x - m[0], i.z - m[2]) > 1.2) && Math.hypot(i.x - 5, i.z - 4) > 1.5 && Math.abs(i.x) < 8 && Math.abs(i.z) < 7);
    c.dressDecals = !!V.dressed.object.getObjectByName('decals');
    await C.step(1 / 30);
    await H.stage(C, { bounds: [-30, -5, -30, 30, 20, 30], env: { dress: [{ theme: 'meadow', density: 1 }, { theme: 'forest', bounds: [10, 10, 25, 25], air: true }] }, build: ({ root }) => root.add(W.terrain({ bounds: [-30, -30, 30, 30], mat: 'grass' })) });
    await C.step(1 / 30);
    c.field = V.dressed.items.length; c.fieldGrass = V.dressed.object.children.some(o => o.userData.grass);
    c.level = R.q.detail;

    // cleaning up between sets
    const cycle = async () => { await H.stage(C, { props: { f: { kind: 'campfire', pos: [0, 0, 0] } }, build: ({ root }) => { const t = W.terrain({ bounds: [-20, -20, 20, 20], height: h, preset: 'forest' }); root.add(t, W.grass({ on: t, kind: 'forest' }), W.scatter('oak', [[5, 0, 5]]), W.clutter({ theme: 'camp', radius: 5 }), W.backdrop({ kind: 'hills' }), W.prop('flag'), W.prop('fountain'), W.decal('mud', { pos: [0, 0] })); } }); await C.step(1 / 30); return R.stats(); };
    await cycle(); const s1 = await cycle(); await cycle(); const s2 = await cycle();
    c.growth = { geometries: s2.geometries - s1.geometries, textures: s2.textures - s1.textures };
    V.sweep(); c.left = fx.stats().emitters;
    res.faults = V.faults;
    return res;
  });
  console.log(JSON.stringify(out.checks));
  for (const x of out.bad.slice(0, 30)) console.error(x);
  assert.deepEqual(out.bad, []); assert.deepEqual(out.faults, []); assert.deepEqual(p.errors, []);
  const c = out.checks;
  for (const k of ['lateFilled', 'doorOpened', 'adopted', 'chestOpen', 'chestStays', 'fireOff', 'fire2On', 'fireFlipped', 'fireData', 'wheels', 'broke', 'noHeld', 'unknown', 'flat4', 'clear']) assert.ok(c[k], k);
  assert.ok(c.models > 300 && c.attached > 20 && c.lods >= 2 && c.batch >= 2 && c.draped > 4 && c.dressed > 3 && c.field > 3);
  assert.equal(c.leaked, 0); assert.equal(c.leakedSoft, 0); assert.equal(c.leakedLights, 0); assert.equal(c.left, 0);
  if (c.level > 0) assert.ok(c.dressDecals && c.fieldGrass);
  assert.ok(c.growth.geometries <= 4 && c.growth.textures <= 2, 'resources leak between sets');
  console.log('world browser checks passed');
} catch (e) { console.error(e); fail = 1; }
await b.close(); srv.close(); process.exit(fail);
