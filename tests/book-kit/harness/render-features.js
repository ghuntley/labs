// Functional checks of the engine features games rely on. Driven by tools/render/check.mjs.
// Returns `run()`, which resolves to [{ name, ok, info, shot? }]. Works on any backend that has impl.readPixels.
export default async (engine, P, { THREE }) => {
  const S = engine.scene, cam = engine.camera, I = engine.impl;
  const add = (g, m, x, y, z, parent = S) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const mat = (color, o = {}) => engine.material('standard', { color, roughness: 0.8, ...o });
  const env = { preset: 'day', gi: 'off', sun: { dir: [0.5, 0.8, 0.4], intensity: 3 }, fog: false, reflections: { auto: false }, look: { preset: 'reference', bloom: 0, sharpen: 0 } };
  engine.setEnvironment(env);
  const floor = add(new THREE.BoxGeometry(40, 0.2, 40), mat([0.4, 0.4, 0.4]), 0, -0.1, 0);
  const home = () => { cam.position.set(0, 1.5, 6); cam.fov = 50; cam.near = 0.1; cam.far = 2000; cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.lookAt(0, 1.5, 0); cam.updateMatrixWorld(); engine.cut(); };
  home();

  const grab = async (n = 2) => { engine.render(1 / 60); return I.readPixels({ settle: n }); };
  const px = (f, u, v) => { const x = Math.min(f.width - 1, Math.max(0, Math.round(u * f.width))), y = Math.min(f.height - 1, Math.max(0, Math.round(v * f.height))), i = (y * f.width + x) * 4; return [f.data[i], f.data[i + 1], f.data[i + 2]]; };
  const at = (f, p) => { const q = new THREE.Vector3(...p).project(cam); return px(f, q.x * 0.5 + 0.5, 0.5 - q.y * 0.5); };
  const avg = (f, u0 = 0, v0 = 0, u1 = 1, v1 = 1) => { const s = [0, 0, 0]; let n = 0; for (let y = Math.floor(v0 * f.height); y < v1 * f.height; y += 2) for (let x = Math.floor(u0 * f.width); x < u1 * f.width; x += 2) { const i = (y * f.width + x) * 4; for (let k = 0; k < 3; k++) s[k] += f.data[i + k]; n++; } return s.map(v => v / Math.max(n, 1)); };
  const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const diff = (a, b, u0 = 0, v0 = 0, u1 = 1, v1 = 1) => { let s = 0, n = 0; for (let y = Math.floor(v0 * a.height); y < v1 * a.height; y++) for (let x = Math.floor(u0 * a.width); x < u1 * a.width; x++) { const i = (y * a.width + x) * 4; s += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]); n += 3; } return s / n; };
  const sharp = (f, u0, v0, u1, v1) => { let s = 0, n = 0; for (let y = Math.floor(v0 * f.height); y < v1 * f.height; y++) for (let x = Math.floor(u0 * f.width); x < u1 * f.width - 1; x++) { const i = (y * f.width + x) * 4; s += Math.abs(f.data[i + 1] - f.data[i + 5]); n++; } return s / n; };
  const r1 = v => (Array.isArray(v) ? v.map(r1) : Math.round(v * 10) / 10);
  const checker = () => { const d = new Uint8Array(64 * 64 * 4); for (let i = 0; i < 4096; i++) { const v = ((i % 64) >> 2 ^ (i >> 8)) & 1 ? 230 : 30; d.set([v, v, v, 255], i * 4); } const t = new THREE.DataTexture(d, 64, 64); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

  const out = [];
  const test = async (name, fn) => {
    const before = new Set(S.children);
    try { const r = await fn(); out.push({ name, ok: !!r[0], info: r[1], shot: r[2] }); } catch (e) { out.push({ name, ok: false, info: String(e.stack || e) }); }
    for (const c of [...S.children]) if (!before.has(c) && !c.userData.kitInternal && c.name !== 'kit:sky') S.remove(c);
    engine.clearScene(); engine.setFocus(null); engine.setCutaway(null); engine.timeScale = 1;
    for (const k in engine.post) if (typeof engine.post[k] === 'number') engine.post[k] = 0;
    engine.setEnvironment(env); home();
  };
  const snap = async () => (P.has('shots') ? await engine.capture('image/jpeg', { settle: 0, quality: 0.8 }) : undefined);
  const F = () => I.features || {};

  async function run() {
    await test('globals', async () => [globalThis.__KIT__ === engine, 'window.__KIT__']);

    await test('clock', async () => {
      let got = 0; const sys = engine.add({ update: dt => { got += dt; } });
      const t = engine.time, r = engine.realTime; engine.timeScale = 0; engine.update(0.5); engine.timeScale = 0.5; engine.update(0.5); engine.remove(sys);
      return [Math.abs(engine.time - t - 0.25) < 1e-6 && Math.abs(engine.realTime - r - 1) < 1e-6 && Math.abs(got - 0.25) < 1e-6, r1(got * 100)];
    });

    await test('scale', async () => {
      const w = engine.stats().width; engine.setScale(0.5); await grab(1); const h = engine.stats().width; engine.setScale(1); await grab(1);
      return [Math.abs(h - w / 2) <= 1 && engine.stats().width === w, `${w} -> ${h}`];
    });

    await test('cutaway', async () => {
      add(new THREE.BoxGeometry(1, 1, 1), engine.material('unlit', { color: [1, 0, 0] }), 0, 1.5, 0);
      const wall = add(new THREE.BoxGeometry(6, 4, 0.2), mat([0.1, 0.6, 0.1], { cutaway: true }), 0, 1.5, 3);
      const a = at(await grab(), [0, 1.5, 0]);
      engine.setCutaway({ target: [0, 1.5, 0], radius: 1 });
      const f = await grab(), b = at(f, [0, 1.5, 0]), edge = at(f, [1.2, 1.5, 3]), shot = await snap();
      wall.material = mat([0.1, 0.6, 0.1]); const c = at(await grab(), [0, 1.5, 0]);
      engine.setCutaway({ target: [0, 1.5, 0], radius: 1, all: true }); const d = at(await grab(), [0, 1.5, 0]);
      const red = q => q[0] > q[1] + 60;
      return [!red(a) && red(b) && !red(edge) && !red(c) && red(d), { a, b, edge, c, d }, shot];
    });

    await test('vertex-pbr', async () => {
      const g = new THREE.PlaneGeometry(2, 2), n = g.attributes.position.count, a = new Float32Array(n * 4), c = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { a.set([0.5, 0, 0.8, 0], i * 4); c.set([0, 1, 0, 0.5], i * 4); }
      g.setAttribute('kitPbr', new THREE.BufferAttribute(a, 4)); g.setAttribute('color', new THREE.BufferAttribute(c, 4));
      add(g, mat([1, 1, 1], { vertexPbr: true, vertexColors: true }), -1.2, 1.5, 0);
      add(g, mat([1, 1, 1], { vertexEmissive: 0.8, vertexColors: true, vertexAO: true }), 1.2, 1.5, 0);
      const f = await grab(), p = at(f, [-1.2, 1.5, 0]), q = at(f, [1.2, 1.5, 0]);
      engine.env.glow = 0; const z = at(await grab(), [1.2, 1.5, 0]); engine.env.glow = 1;
      return [p[1] > 150 && p[1] > p[0] + 40 && q[1] > 150 && z[1] < 60, { p, q, z }];
    });

    await test('group', async () => {
      engine.setEnvironment({ indoor: true, sun: false, sky: false, ambient: { sky: [0.02, 0.02, 0.02], ground: [0.02, 0.02, 0.02] }, gi: 'off', look: env.look, reflections: { auto: false } });
      add(new THREE.BoxGeometry(8, 5, 0.2), mat([0.6, 0.6, 0.6]), 0, 2, -1);
      const g = engine.group('room'); g.addLight({ pos: [0, 1.5, 1], intensity: 10 }); g.within(() => engine.addLight({ pos: [1, 1.5, 1], intensity: 5 }));
      engine.addProbe({ pos: [0, 1.5, 0], group: 'room' }); engine.addReflector({ mesh: floor, group: 'room' }); engine.addVolume({ pos: [0, 1, 0], group: 'room' });
      const a = lum(avg(await grab())); g.suspend(); const b = lum(avg(await grab())); g.resume(); const c = lum(avg(await grab())); const n = g.items.size; g.remove();
      return [n === 5 && a > b + 30 && Math.abs(a - c) < 6 && !engine.stats().totalLights, r1([a, b, c, n])];
    });

    await test('view', async () => {
      const sc = new THREE.Scene(); sc.background = new THREE.Color(0, 0, 0);
      add(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshStandardMaterial({ color: 0xff2020 }), 0, 1.5, 0, sc);
      const v = engine.view({ scene: sc, width: 128, height: 128, pos: [0, 1.5, 3], at: [0, 1.5, 0] });
      add(new THREE.PlaneGeometry(2, 2), engine.material('unlit', { map: v.texture }), -1.2, 1.5, 0);
      const w = engine.view({ width: 128, height: 128, pos: [0, 1.5, 4], at: [-1.2, 1.5, 0], output: 'display' });
      add(new THREE.PlaneGeometry(2, 2), engine.material('unlit', { map: w.texture }), 1.2, 1.5, 0);
      const f = await grab(3), p = at(f, [-1.2, 1.5, 0]), q = at(f, [1.2, 1.5, 0]), shot = await snap();
      v.resize(64, 64); v.render(); v.dispose(); w.dispose();
      return [p[0] > 80 && p[0] > p[1] * 1.5 && q[0] > q[1] * 1.3, { p, q }, shot];
    });

    await test('pass', async () => {
      const h = engine.addPass({ stage: 'ldr', uniforms: { k: 1, tint: { value: [0, 0, 1] } }, glsl: 'uniform float k; uniform vec3 tint; vec3 kitPass(vec3 c, vec2 uv){ return uv.y > 0.5 ? mix(c, tint * kitComfortMotion(), k) : c + 0.0 * (kitPassDepth(uv) + kitRealTime() + kitExposure()); }' });
      const f = await grab(1), top = px(f, 0.5, 0.2), bot = px(f, 0.5, 0.8);
      h.set('tint', [1, 0, 0]); const g = px(await grab(1), 0.5, 0.2); h.remove();
      const e = engine.addPass({ glsl: 'vec3 kitPass(vec3 c, vec2 uv){ return vec3(0.0); }' }); const z = lum(avg(await grab(1))); e.remove();
      return [top[2] > 240 && top[0] < 10 && bot[2] < 240 && g[0] > 240 && z < 5, { top, bot, g, z }];
    });

    await test('channels', async () => {
      add(new THREE.PlaneGeometry(8, 5), engine.material('unlit', { map: checker(), color: [0.9, 0.6, 0.4] }), 0, 1.5, 0);
      const base = await grab(1), bad = [], res = {};
      for (const k of ['radialBlur', 'warp', 'swirl', 'ripple', 'ghost', 'posterize', 'static', 'thermal', 'warmth', 'glitch', 'desaturate', 'damage', 'frost', 'letterbox']) {
        engine.post[k] = 1; const f = await grab(1); engine.post[k] = 0; res[k] = r1(diff(base, f)); if (res[k] < 0.8) bad.push(k);
      }
      engine.post.fade = 1; const z = lum(avg(await grab(1))); engine.post.fade = 0;
      return [!bad.length && z < 3, bad.length ? 'no effect: ' + bad : res];
    });

    await test('view-offset', async () => {
      add(new THREE.BoxGeometry(1, 1, 1), mat([0.5, 0.5, 0.5]), 0, 0.5, 0); add(new THREE.BoxGeometry(6, 3, 0.2), mat([0.5, 0.5, 0.5]), 0, 1.5, -1);
      engine.updateEnvironment({ volumetric: { density: 0.005 } });
      cam.position.set(0, 2.5, 5); cam.lookAt(0, 0.5, 0); engine.cut();
      cam.setViewOffset(1600, 900, -320, 90, 1600, 900);
      const gl = engine.backend === 'gl', dbg = gl && F().ao; if (dbg) I.debug('ao');
      const f = await grab(4), shot = await snap();
      // open floor in front of the box must be unoccluded; the crease behind it must be darker
      const open = lum(at(f, [0, 0, 2.5])), crease = lum(at(f, [-1.5, 0.02, -0.85]));
      if (dbg) I.debug(null);
      const g = await grab(2), m = lum(avg(g));
      return [(!dbg || (open > 200 && crease < open - 20)) && m > 20, r1([open, crease, m]), shot];
    });

    await test('depth-range', async () => {
      cam.near = 0.08; cam.far = 9000; cam.updateProjectionMatrix();
      add(new THREE.BoxGeometry(0.05, 0.05, 0.01), engine.material('unlit', { color: [1, 0, 0] }), -0.08, 1.5, 5.8);
      add(new THREE.BoxGeometry(1500, 1500, 10), engine.material('unlit', { color: [0, 0, 1] }), 2000, 1000, -7000);
      add(new THREE.BoxGeometry(1, 1, 1), mat([0.5, 0.5, 0.5]), 0, 0.5, 0);
      engine.updateEnvironment({ volumetric: { density: 0.003 } }); engine.cut();
      const f = await grab(3), a = at(f, [-0.08, 1.5, 5.8]), b = at(f, [2000, 1000, -7000]);
      let ok = a[0] > 150 && b[2] > 120, info = { a, b };
      if (engine.backend === 'gl' && F().ao) { I.debug('ao'); const o = lum(at(await grab(3), [0.5, 0, 3])); I.debug(null); ok &&= o > 200; info.ao = o; }
      return [ok, info];
    });

    await test('dof', async () => {
      if (!F().dof && engine.backend === 'gl') return [engine.q.name === 'min', 'off on ' + engine.q.name];
      const t = checker(), m = engine.material('unlit', { map: t });
      add(new THREE.PlaneGeometry(0.5, 3), m, -0.5, 1.5, 4.5); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) add(new THREE.PlaneGeometry(4, 4), m, 4 + i * 4, -4 + j * 4, -20); add(new THREE.PlaneGeometry(1, 6), m, 0, 1.5, 0);
      const N = [0.12, 0.3, 0.3, 0.7], C = [0.47, 0.3, 0.53, 0.7], R = [0.7, 0.3, 0.9, 0.7];
      const a = await grab(2); engine.setFocus({ distance: 6, aperture: 1, strength: 8, near: 0, far: 1 }); const b = await grab(2);
      engine.setFocus({ distance: 6, aperture: 1, strength: 3, near: 1, far: 0 }); const c = await grab(2);
      engine.setFocus({ distance: 6, aperture: 1, strength: 3, depth: 40 }); const d = await grab(2);
      const s = [a, b, c, d].map(f => [N, C, R].map(r => r1(sharp(f, ...r))));
      return [s[1][2] < s[0][2] * 0.7 && s[1][0] > s[0][0] * 0.8 && s[2][0] < s[0][0] * 0.8 && s[2][2] > s[0][2] * 0.8 && s[3][2] > s[0][2] * 0.8 && s[1][1] > s[0][1] * 0.7, s];
    });

    await test('debug-after-capture', async () => {
      if (engine.backend !== 'gl' || !F().post) return [true, 'n/a'];
      add(new THREE.BoxGeometry(2, 2, 2), mat([0.8, 0.1, 0.1]), 0, 1.5, 0);
      await engine.prepare(); const a = await I.readPixels({ settle: 2 }); I.debug('normal'); const b = await I.readPixels({ settle: 2 }); I.debug(null);
      return [diff(a, b) > 2, r1(diff(a, b))];
    });

    await test('sun-visibility', async () => {
      if (engine.backend !== 'gl' || !F().shadow) return [true, 'n/a'];
      add(new THREE.BoxGeometry(6, 0.3, 6), mat([0.5, 0.5, 0.5]), -3, 4, 0);
      const under = [-5, 0.8, -1.6], open = [4, 0.8, 0];
      engine.lightAt(under); await grab(2);
      const a = engine.lightAt(under).sun, b = engine.lightAt(open).sun;
      return [a < 0.3 && b > 0.7, r1([a, b])];
    });

    await test('motion', async () => {
      if (engine.backend !== 'gl' || !F().mblur) return [true, 'n/a'];
      const car = add(new THREE.PlaneGeometry(3, 3), engine.material('unlit', { map: checker() }), 0, 1.5, 0);
      engine.updateLook({ motionBlur: 1 });
      const run = async () => { let f; for (let i = 0; i < 4; i++) { cam.position.x = i * 0.4; car.position.x = i * 0.4; engine.render(1 / 60); } f = await I.readPixels({ settle: 0 }); return sharp(f, 0.4, 0.3, 0.6, 0.7); };
      const a = await run(); home(); car.position.x = 0; const h = engine.trackMotion(car); const b = await run(); h.remove();
      return [b > a * 1.5, r1([a, b])];
    });

    await test('many-lights', async () => {
      for (let i = 0; i < 1200; i++) engine.addLight({ pos: [(i % 2 ? 6 : -6), 5, -i * 6], intensity: 30, range: 15 });
      const L = I.internals?.lights; if (!L) return [true, 'n/a'];
      const t = performance.now(); for (let i = 0; i < 20; i++) { L.update(0.016); L.select(cam.position, null, 64, true); }
      const ms = (performance.now() - t) / 20; await grab(1);
      return [ms < 5, `${ms.toFixed(2)} ms for 1200 lights`];
    });
    await test('wet-stretch', async () => {
      if (engine.backend !== 'gl' || !F().planar) return [true, 'n/a'];
      engine.setEnvironment({ indoor: true, sun: false, sky: false, ambient: { sky: [0.02, 0.02, 0.02], ground: [0.02, 0.02, 0.02] }, gi: 'off', look: env.look, reflections: { auto: false } });
      const road = add(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), mat([1, 1, 1], { metalness: 1, roughness: 0.25 }), 0, 0.01, 0);
      add(new THREE.BoxGeometry(1, 0.2, 0.2), engine.material('emissive', { color: [1, 0.5, 0.2], intensity: 8 }), 0, 1.2, -4);
      const smear = async stretch => { const r = engine.addReflector({ mesh: road, stretch }); engine.cut(); const f = await grab(2); r.remove(); let n = 0; for (let y = 0.6; y < 1; y += 0.005) if (lum(px(f, 0.5, y)) > 25) n++; return n; };
      const a = await smear(1), b = await smear(4);
      return [a > 0 && b > a * 1.3, [a, b]];
    });

    await test('character-light', async () => {
      if (engine.backend !== 'gl' || engine.q.name === 'min') return [true, 'n/a'];
      engine.setEnvironment({ indoor: true, sun: false, sky: false, ambient: { sky: [0.3, 0.3, 0.3], ground: [0.3, 0.3, 0.3] }, gi: 'off', look: env.look, reflections: { auto: false } });
      add(new THREE.SphereGeometry(1, 32, 16), mat([0.5, 0.4, 0.35], { character: true }), 0, 1.5, 3);
      const a = lum(avg(await grab(2))); engine.setCharacterLight({ fill: 1.5 }); const b = lum(avg(await grab(2))), seen = I.look.character.fill; engine.setCharacterLight(null);
      return [b > a + 1 && seen === 1.5, r1([a, b])];
    });

    await test('reuse-frame', async () => {
      if (engine.backend !== 'gl') return [true, 'n/a'];
      add(new THREE.BoxGeometry(2, 2, 2), mat([0.8, 0.1, 0.1]), 0, 1.5, 0);
      await grab(1); const s = engine.stats(), a = await I.readPixels({ settle: 0 }), b = await I.readPixels({ settle: 0 });
      engine.post.fade = 1; const c = lum(avg(await I.readPixels({ settle: 0 })));
      return [diff(a, b) === 0 && c < 20 && s.calls < 10 && s.totalCalls === s.calls + s.shadowCalls, r1([c, s.calls, s.shadowCalls])];
    });

    await test('context-loss', async () => {
      const x = engine.backend === 'gl' && engine.renderer.getContext().getExtension('WEBGL_lose_context'); if (!x) return [true, 'n/a'];
      add(new THREE.BoxGeometry(2, 2, 2), mat([0.8, 0.1, 0.1]), 0, 1.5, 0);
      const wait = () => new Promise(r => setTimeout(r, 150)), a = await grab(2);
      x.loseContext(); await wait(); const lost = I.contextLost; engine.render(1 / 60); x.restoreContext(); await wait();
      const b = await grab(2);
      return [lost && !I.contextLost && diff(a, b) < 4, r1(diff(a, b))];
    });
    return out;
  }
  return { run };
};
