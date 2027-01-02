// End-to-end checks of the renderer in headless Chrome.
//   node --test tests/the-matrix/gfx/browser.test.mjs        (MX_Q=low by default)
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { open } from './shoot.mjs';

const chrome = process.env.CHROME || '/usr/local/bin/google-chrome';
const skip = !existsSync(chrome) && 'no chrome';
let B;
before(async () => { if (!skip) { B = await open({ q: process.env.MX_Q || 'low', size: '320x180' }); await B.page.evaluate(HELPERS); } });
after(async () => { await B?.close(); });

const run = (fn, arg) => B.page.evaluate(fn, arg);
const HELPERS = () => {
  window.mean = () => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d');
    x.drawImage(L.R.canvas, 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data; const s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k] / (64 * 36);
    return s;
  };
};

test('contract surface is present', { skip }, async () => {
  const missing = await run(() => ['THREE', 'renderer', 'scene', 'camera', 'canvas', 'tier', 'q', 'assets', 'settings', 'setTier', 'resize', 'loadMaterials', 'material', 'loadModel', 'beginSet', 'endSet', 'clearSet', 'setLook', 'addLight', 'flashLight', 'addReflector', 'addVolume', 'addProbe', 'onBeforeRender', 'render', 'stats', 'dispose', 'stashSet', 'unstashSet', 'dropSet'].filter(k => !(k in L.R)));
  assert.deepEqual(missing, []);
  const q = await run(() => Object.keys(L.R.q));
  for (const k of ['scale', 'maxPixels', 'shadows', 'texSize', 'lights', 'particles', 'debris', 'cloth', 'crowd', 'post', 'detail', 'tier']) assert.ok(q.includes(k), k);
});

test('intercutting reuses a stashed set', { skip: skip || (process.env.MX_Q === 'min' && 'no caching on min') }, async () => {
  const r = await run(async () => {
    const { SETS } = await import('/games/the-matrix/core/registry.js');
    const { makeDef } = await import('./scenes.js');
    await L.load('ship');
    const g = L.g, R = L.R, V = L.V;
    const other = makeDef('home'); let builds = 0; const view = other.view;
    other.view = async () => { const m = await view(); return { build: c => { builds++; return m.build(c); } }; };
    SETS[other.id] = other;
    const rootA = V.root, lightsA = R.sys.lights.list.length, giA = R.sys.gi.vol, envA = R.scene.environment, colA = mean();
    const lamp = R.sys.lights.list[0]; lamp.intensity = 33;
    await g.stage(other.id); await L.step(2);
    const mid = { stashed: R.stats().stashed, look: R.lookId, attached: !!rootA.parent, leak: R.sys.lights.list.includes(lamp), col: mean(), vols: R.sys.vols.list.length };
    const t = performance.now(); await g.stage('lookdev-ship'); const ms = performance.now() - t; await L.step(2);
    const back = { same: V.root === rootA, lights: R.sys.lights.list.length, kept: lamp.intensity, gi: R.sys.gi.vol === giA, env: R.scene.environment === envA, look: R.lookId, col: mean(), vols: R.sys.vols.list.length, stashed: R.stats().stashed };
    await g.stage(other.id); await L.step(1);
    const again = { builds, vols: R.sys.vols.list.length };
    V.clearSet();
    return { lightsA, colA, mid, back, again, ms, end: { stashed: R.stats().stashed, lights: R.sys.lights.list.length, vols: R.sys.vols.list.length, probes: R.sys.probes.list.length, gi: !!R.sys.gi.vol } };
  });
  assert.equal(r.mid.stashed, 1); assert.equal(r.mid.look, 'oracle'); assert.equal(r.mid.attached, false); assert.equal(r.mid.leak, false); assert.equal(r.mid.vols, 1);
  assert.ok(r.back.same && r.back.gi && r.back.env, JSON.stringify(r.back));
  assert.equal(r.back.lights, r.lightsA); assert.equal(r.back.kept, 33); assert.equal(r.back.look, 'real-world'); assert.equal(r.back.vols, 0);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(r.back.col[i] - r.colA[i]) < 12, `restored image differs ${r.colA} vs ${r.back.col}`);
  assert.ok(r.colA[2] > r.colA[0] && r.mid.col[0] > r.mid.col[2], 'ship is cool, home is warm');
  assert.deepEqual(r.again, { builds: 1, vols: 1 });
  assert.deepEqual(r.end, { stashed: 0, lights: 0, vols: 0, probes: 0, gi: false });
});

test('unknown stash tokens fall back to a fresh build', { skip }, async () => {
  const r = await run(async () => {
    const R = L.R, root = new R.THREE.Group(); R.scene.add(root);
    R.dropSet(null); R.dropSet({});
    await R.unstashSet(null, { id: 'x', look: 'dojo' }, root); R.setLook('dojo', {}, 0);
    R.render({ dt: 0.016, rdt: 0.016, post: {} }); const look = R.lookId; root.removeFromParent(); R.clearSet(root); return look;
  });
  assert.equal(r, 'dojo');
});

test('post channels and live comfort settings', { skip }, async () => {
  const r = await run(async () => {
    await L.load('bare'); const g = L.g, lum = c => c[0] + c[1] + c[2];
    const base = lum(mean());
    g.post.fade = 1; await L.step(1); const faded = lum(mean()); g.post.fade = 0;
    L.settings.flash = 0; g.post.flash = 1; await L.step(1); const calm = lum(mean());
    g.post.flash = 0; await L.step(2);
    L.settings.flash = 1; g.post.flash = 1; await L.step(1); const flash = lum(mean()); g.post.flash = 0;
    g.post.whiteout = 1; await L.step(1); const white = lum(mean()); g.post.whiteout = 0;
    g.post.desat = 1; await L.step(1); const grey = mean(); g.post.desat = 0;
    g.look('alarm', {}, 0.2); await L.step(10); const alarm = mean();
    return { base, faded, calm, flash, white, grey, alarm };
  });
  assert.ok(r.base > 60, 'scene is visible');
  assert.ok(r.faded < 6); assert.ok(Math.abs(r.calm - r.base) < 15, 'settings.flash=0 removes flashes');
  assert.ok(r.flash > r.base + 30); assert.ok(r.white > 740);
  assert.ok(Math.abs(r.grey[0] - r.grey[2]) < 4);
  assert.ok(r.alarm[0] > r.alarm[1] * 1.3, 'blended to alarm');
});

test('lights, fx hooks and tier switching', { skip }, async () => {
  const r = await run(async () => {
    const R = L.R; await L.load('noir');
    const v0 = R.sys.vols.list.length;
    const l = R.addLight({ type: 'spot', pos: [0, 2, 0], target: [0, 0, 1], intensity: 10, beam: true });
    l.intensity = 20; l.position.set(0, 2.5, 0); l.color.set('#ff0000');
    R.flashLight([0, 1, 0]); const buf = R.getSceneBuffers();
    let n = 0; const off = R.onBeforeRender(() => n++);
    await L.step(2); off(); await L.step(1);
    const out = { n, valid: buf.valid, power: l.power.r, amb: R.fxLight.ambient[1], at: R.lightAt([0, 1, 0])[0] };
    l.remove(); out.gone = !R.sys.lights.list.includes(l) && R.sys.vols.list.length === v0;
    const t0 = R.tier; R.setTier('min'); await L.step(1); out.min = mean()[1]; R.setTier(t0); await L.step(2); out.back = mean()[1]; out.tier = R.tier === t0;
    return out;
  });
  assert.equal(r.n, 2); assert.ok(r.valid); assert.ok(r.power > 10); assert.ok(r.amb > 0 && r.at > 0); assert.ok(r.gone);
  assert.ok(r.min > 3 && r.back > 3 && r.tier, JSON.stringify(r));
});

test('exposure is published and character light is limited', { skip }, async () => {
  const r = await run(async () => {
    const R = L.R, T = R.THREE; await L.load('bare');
    R.setLook('matrix-interior', { autoExposure: false, fill: false, vol: false, fog: false, bloom: 0 }, 0);
    await L.step(2);
    const fixed = [R.exposure, R.steadyExposure, R.fxLight.sceneExposure, R.uniforms.mxExposure.value];
    R.setEnv({ exposure: 1 }); await L.step(1); const up = R.exposure;
    R.setLook('matrix-interior', { fill: false, vol: false, fog: false, bloom: 0, key: 0.02 }, 0); await L.step(2);
    const live = R.exposure, metered = R.sys.post.metered;
    const fixedLights = [R.sys.lights.fixedExposure];
    R.setLook('matrix-interior', { autoExposure: false, fill: false, vol: false, fog: false, bloom: 0 }, 0);
    const cam = R.camera, f = cam.getWorldDirection(new T.Vector3()), at = cam.position.clone().addScaledVector(f, 1.5);
    const ball = new T.Mesh(new T.SphereGeometry(0.6, 32, 16), new T.MeshStandardMaterial({ color: 0x808080, roughness: 1 }));
    ball.material.userData.character = true; ball.position.copy(at); R.scene.add(ball);
    const lamp = R.addLight({ pos: cam.position.clone().addScaledVector(f, 0.5).toArray(), intensity: 60, range: 6, only: 'chars', specular: 0 });
    const centre = () => { const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.drawImage(R.canvas, R.canvas.width * 0.45, R.canvas.height * 0.42, R.canvas.width * 0.1, R.canvas.height * 0.16, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i + 1] / 64; return s; };
    await L.step(2); const limited = centre(), limit = R.charLimits.light;
    fixedLights.push(R.sys.lights.fixedExposure);
    R.setEnv({ charLimit: false }); await L.step(2); const free = centre(), off = R.charLimits.light;
    const listed = () => R.fxLight.lights.some(l => l.range === 6 && Math.abs(l.pos[1] - lamp.position.y) < 1e-6);
    const shared = [listed()];
    lamp.fxShare = 0; await L.step(1); shared.push(listed());
    lamp.fxShare = 1; lamp.fxOwned = true; await L.step(1); shared.push(listed());
    lamp.fxOwned = false; R.setEnv({ fxShare: 0 }); await L.step(1); shared.push(R.fxLight.lights.length > 0);
    lamp.remove(); ball.removeFromParent();
    return { fixed, up, live, metered, limited, free, limit, off, shared, fixedLights };
  });
  assert.deepEqual(r.fixed, [1, 1, 1, 1]);
  assert.equal(r.up, 2);
  if (r.metered) { assert.ok(Math.abs(r.live - r.metered) < 1e-6); assert.ok(r.live < 1, `low key darkens (${r.live})`); }
  assert.ok(r.limit > 0 && r.off === 0);
  assert.deepEqual(r.shared, [true, false, false, false]);
  assert.deepEqual(r.fixedLights, [false, true]);
  if ((process.env.MX_Q || 'low') !== 'min') assert.ok(r.free > r.limited + 8, `${r.limited} vs ${r.free}`);
});

test('every material and look renders', { skip }, async () => {
  const r = await run(async () => {
    await L.load('materials', { frames: 1 });
    const { LOOKS } = await import('/games/the-matrix/core/vocab.js');
    const dark = [];
    for (const id of LOOKS) { L.R.setLook(id, {}, 0); L.R.render({ dt: 0.03, rdt: 0.03, post: {}, cut: true }); if (mean()[1] < 1) dark.push(id); }
    return dark;
  });
  assert.deepEqual(r, []);
  assert.deepEqual(B.errors, []);
});

test('fire protection and grade edits reach the picture', { skip }, async () => {
  const hasFx = existsSync(new URL('../../../games/the-matrix/fx/grade.js', import.meta.url));
  const r = await run(async hasFx => {
    const R = L.R, P = R.sys.post;
    await L.load('bare', { look: 'matrix-rain', frames: 2 });
    const out = { named: 'gradeColor' in R, has: 'lutB' in P, same: R.grade.spec === R.look.grade };
    const sum = t => t.image.data.reduce((s, v) => s + v, 0), base = sum(P.lutB);
    if (hasFx) {
      const e = L.V.fx.emit('fire', { pos: [0, 0, 0], scale: 1.3, prewarm: true });
      await L.step(12);
      out.lit = sum(P.lutB) !== base;
      e.stop?.(true); L.V.fx.clear(); await L.step(3);
      out.out = sum(P.lutB) === base;
    }
    const was = mean();
    const h = R.grade.edit((r, g, b, o) => { o[0] = 1; o[1] = 0; o[2] = 0; });
    await L.step(1); out.red = mean();
    h.remove(); await L.step(1); out.back = mean(); out.was = was;
    return out;
  }, hasFx);
  assert.ok(!r.named && r.has && r.same, JSON.stringify(r));
  if (hasFx) { assert.ok(r.lit, 'fx protected the fire colours'); assert.ok(r.out, 'and restored the table'); }
  assert.ok(r.red[0] > 150 && r.red[1] < 60, JSON.stringify(r));
  assert.ok(Math.abs(r.back[1] - r.was[1]) < 20, JSON.stringify(r));
});

test('authored sun shading applies and shadowless suns cost no shadow maps', { skip }, async () => {
  const r = await run(async () => {
    const R = L.R, T = R.THREE;
    const centre = () => { const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.drawImage(R.canvas, R.canvas.width * 0.45, R.canvas.height * 0.42, R.canvas.width * 0.1, R.canvas.height * 0.16, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i + 1] / 64; return s; };
    const ball = m => { const cam = R.camera, b = new T.Mesh(new T.SphereGeometry(0.6, 32, 16), m); b.position.copy(cam.position).addScaledVector(cam.getWorldDirection(new T.Vector3()), 1.5); R.scene.add(b); return b; };
    const quiet = { autoExposure: false, fill: false, vol: false, fog: false, bloom: 0 };
    let b;
    await L.load('swatch', { env: { sun: { dir: [0, 0.5, 1], intensity: 3, shadow: false }, vol: false } });
    const cascades = R.sys.shadows.sun.length;
    R.setLook('neutral', quiet, 0);
    const lit = new T.MeshStandardMaterial({ color: 0x808080, roughness: 1 });
    b = ball(lit); await L.step(2); const sun = centre();
    const shaded = new T.MeshStandardMaterial({ color: 0x808080, roughness: 1 });
    shaded.onBeforeCompile = sh => { const dl = 'getDirectionalLightInfo( directionalLight, directLight );'; sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', 'float shade = 0.0;\n' + T.ShaderChunk.lights_fragment_begin.replace(dl, dl + ' directLight.color *= shade;')); };
    shaded.customProgramCacheKey = () => 'test-shade';
    b.material = shaded; await L.step(2); const shade = centre();
    b.removeFromParent();
    R.setEnv({ sun: { shadow: 1 } }); await L.step(1);
    return { cascades, sun, shade, later: R.sys.shadows.sun.length, shadows: R.q.shadows };
  });
  assert.ok(r.sun > r.shade + 8, JSON.stringify(r));
  assert.equal(r.cascades, 0, 'no shadow maps for a sun without shadows');
  if (r.shadows) assert.ok(r.later > 0, 'they appear once shadows are switched on');
  assert.deepEqual(B.errors, []);
});

test('photographed skies, contact shadows, rim light and depth of field reach the picture', { skip: skip || (process.env.MX_Q === 'min' && 'none of these on min') }, async () => {
  const r = await run(async () => {
    const R = L.R, S = R.sys;
    const grab = () => { const c = document.createElement('canvas'); c.width = 160; c.height = 90; const x = c.getContext('2d'); x.drawImage(R.canvas, 0, 0, 160, 90); return x.getImageData(0, 0, 160, 90).data; };
    const diff = (a, b) => { let s = 0, n = 0; for (let i = 1; i < a.length; i += 4) { s += a[i] - b[i]; if (Math.abs(a[i] - b[i]) > 2) n++; } return { mean: s / (a.length / 4), share: n / (a.length / 4) }; };
    const without = async k => { const on = grab(); R.debug[k] = true; await L.step(1, 0.001); const off = grab(); delete R.debug[k]; await L.step(1, 0.001); return diff(on, off); };
    R.debug.nograin = true; R.debug.nomblur = true;
    const fixed = { autoExposure: false, levels: 0 };
    await L.load('sky', { env: fixed, cam: [0, 2.2, -4.5, 0, 0.6, 0.5, 55] });
    const out = { id: S.hdri.info()?.id, shown: S.sky.U.hdriK.value.w, listed: R.hdris.includes('dusk'), contact: { ...S.contact.info } };
    out.cs = await without('nocontact');
    out.ao = await without('noao');
    out.rim = await without('norim');
    // a blend crosses between two panoramas
    await S.hdri.load('storm');
    R.setLook('wasteland', { ...fixed, lightning: 0 }, 1); await L.step(3, 0.1);
    out.blend = S.sky.U.prevM.value.y; await L.step(10, 0.1);
    out.after = [S.hdri.info()?.id, S.sky.U.prevM.value.y];
    R.setEnv({ hdri: false }); await L.step(1);
    out.off = [S.hdri.info(), S.sky.U.hdriK.value.w];
    R.setEnv({ hdri: { id: 'dusk', rot: 1, background: 0.5 } });
    for (let i = 0; i < 100 && !S.sky.U.hdriK.value.w; i++) { await new Promise(f => setTimeout(f, 30)); await L.step(1); }
    out.late = [S.hdri.info()?.id, S.hdri.info()?.rot, S.sky.U.hdriK.value.w];
    L.cam([1.6, 1.6, -0.8, 1.6, 1.5, 0.5, 30], 0.8, 1.3); await L.step(2);
    out.dof = S.post.dofOn;
    L.g.cam.follow({ snap: true }); await L.step(2);
    out.play = [!!R.q.playDof, S.post.farDof];
    delete R.debug.nograin; delete R.debug.nomblur;
    return out;
  });
  const why = JSON.stringify(r);
  assert.equal(r.id, 'overcast', why); assert.equal(r.shown, 1); assert.ok(r.listed);
  assert.ok(r.contact.sun && r.contact.bodies > 0, why);
  assert.ok(r.cs.mean < 0 && r.cs.share > 0.001, why);
  assert.ok(r.ao.mean < 0, why);
  assert.ok(r.rim.mean > 0, why);
  assert.ok(r.blend > 0 && r.blend < 1, why);
  assert.deepEqual(r.after, ['storm', 0]);
  assert.deepEqual(r.off, [null, 0]);
  assert.deepEqual(r.late, ['dusk', 1, 0.5]);
  assert.ok(r.dof, why);
  assert.equal(r.play[1], r.play[0], why);
  assert.deepEqual(B.errors, []);
});

test('a bright frame is brought down to the lower key and can opt out', { skip: skip || (process.env.MX_Q === 'min' && 'no metering on min') }, async () => {
  const r = await run(async () => {
    const R = L.R, P = R.sys.post; await L.load('office');
    const settle = async () => { P.resnap(true); await L.step(2); P.resnap(true); await L.step(1); for (let i = 0; i < 20; i++) { await new Promise(f => setTimeout(f, 20)); await L.step(1, 0.001); } return { lowered: R.lowered, ex: R.exposure, m: mean()[1] }; };
    R.setLook('office', { exposure: 1.5, ev: [0, 0.5] }, 0);
    const on = await settle(), fit = R.sys.state.fit.on;
    R.setLook('office', { exposure: 1.5, ev: [0, 0.5], lookFit: false }, 0);
    const off = await settle();
    return { on, off, fit };
  });
  const why = JSON.stringify(r);
  assert.equal(r.fit, 1, why);
  assert.ok(r.on.lowered > 0.2 && r.on.lowered <= 1.6, why);
  assert.ok(Math.abs(r.off.lowered) < 0.03, why);
  assert.ok(r.on.ex < r.off.ex && r.on.m < r.off.m, why);
  assert.deepEqual(B.errors, []);
});

test('close-ups: light under skin, strand hair and focus on the eyes', { skip: skip || (process.env.MX_Q === 'min' && 'none of these on min') }, async () => {
  const r = await run(async () => {
    const R = L.R, T = R.THREE, P = R.sys.post, t0 = R.tier;
    await L.load('walls');
    const fig = L.V.figure(L.g.actor('a0'));
    const eye = () => fig.bones.eyeL.getWorldPosition(new T.Vector3()).lerp(fig.bones.eyeR.getWorldPosition(new T.Vector3()), 0.5);
    const e = eye(), d = new T.Vector3(0, 0, 1).transformDirection(fig.bones.head.matrixWorld).setY(0).normalize(), c = e.clone().addScaledVector(d, 0.8);
    const cam = [c.x, c.y, c.z, e.x, e.y, e.z, 24];
    // a handful of strands over the head
    const list = []; for (let i = 0; i < 200; i++) { const x = (i % 20) / 200 - 0.05, z = Math.floor(i / 20) / 100 - 0.05; list.push({ points: [[x, 0, z], [x, 0.03, z - 0.01], [x, 0.05, z - 0.04]], width: 0.0004 }); }
    const mat = R.hair.strandMaterial({ color: '#402818' }), hair = new T.Mesh(R.hair.strandGeometry(list), mat);
    hair.customDepthMaterial = R.hair.strandDepth(mat); hair.castShadow = hair.receiveShadow = true; hair.frustumCulled = false;
    hair.position.set(e.x, e.y + 0.08, e.z); R.scene.add(hair);
    const out = {};
    L.cam(cam, 0.8, 0.92); L.g.cam.light = { side: 1, angle: 70 }; await L.step(2);
    out.focus = P.focus; out.dof = P.dofOn; out.low = mean()[1];
    R.setTier('high'); await L.step(2);
    out.info = { ...P.closeup.info }; out.on = R.skinScatter.on; out.shot = R.shotInfo.on;
    const A = P.closeup.targets.a, buf = new Uint16Array(A.width * A.height * 4);
    R.renderer.readRenderTargetPixels(A, 0, 0, A.width, A.height, buf);
    let skin = 0, strands = 0, lit = 0;
    for (let i = 0; i < buf.length; i += 4) { const a = T.DataUtils.fromHalfFloat(buf[i + 3]); if (a > 0) { skin++; if (T.DataUtils.fromHalfFloat(buf[i]) > 0) lit++; } else if (a < 0) strands++; }
    Object.assign(out, { skin, strands, lit, high: mean()[1], highDof: P.dofOn });
    R.setEnv({ skinScatter: false, fineShadows: false, eyeFocus: false }); await L.step(2);
    out.exact = P.focus; out.strength = P.closeup.strength;
    R.setTier('min'); await L.step(1); out.min = mean()[1];
    R.scene.remove(hair); mat.dispose(); hair.geometry.dispose();
    R.setTier(t0); await L.step(1);
    return out;
  });
  const why = JSON.stringify(r);
  assert.ok(Math.abs(r.focus - 0.8) < 0.03 && r.dof, why);
  assert.ok(r.on && r.shot && r.info.on && r.info.draws > 1 && r.info.hair > 0, why);
  assert.ok(r.skin > 1000 && r.lit > r.skin * 0.5 && r.strands > 20, why);
  assert.ok(Math.abs(r.exact - 0.92) < 0.01 && r.strength === 0 && r.highDof, why);
  assert.ok(r.low > 3 && r.high > 3 && r.min > 3, why);
  assert.deepEqual(B.errors, []);
});
