// Browser smoke test: every API path on several tiers, transitions, stashing, tier changes, context loss.
//   node tests/shrek-2/gfx/smoke.mjs [tier...]
import assert from 'node:assert/strict';
import { openDev } from './shoot.mjs';

const tiers = process.argv.slice(2).length ? process.argv.slice(2) : ['min', 'low', 'high'];
for (const q of tiers) {
  const B = await openDev({ w: 480, h: 270, q });
  const r = await B.page.evaluate(async () => {
    const dev = window.dev, R = dev.R, T = R.THREE, out = {};
    await dev.load('village');
    const root = dev.V.root, add = o => (root.add(o), o);
    for (const kind of R.ids.water) add(R.water({ kind, pos: [0, 0.2, 6], radius: 1 }));
    add(R.water({ kind: 'river', path: [[-10, 0.3, 0], [0, 0.3, 4], [10, 0.3, 0]], width: 2 }));
    add(R.water({ kind: 'sea', size: 1000, pos: [0, -30, 0] }));
    for (const kind of R.ids.scatter) add(R.scatter({ kind, area: [0, 6, 2], count: 5, color: kind === 'grass' ? '#ff0000' : undefined }));
    const box = add(new T.Mesh(new T.BoxGeometry(1, 1, 1), R.material('brick', { moss: 0.5, wet: 0.5 }))); box.position.set(0, 0.5, 8);
    add(R.decal(R.ids.decals.map((kind, i) => ({ kind, pos: [i * 0.2 - 1, 9], size: 1 }))));
    add(R.decal({ kind: 'cracks', pos: [0, 0.5, 8.5], normal: [0, 0, 1], size: 0.8, target: box }));
    const cv = document.createElement('canvas'); cv.width = cv.height = 16; const x = cv.getContext('2d'); x.fillStyle = '#8080c0'; x.fillRect(0, 0, 16, 16);
    const tex = new T.CanvasTexture(cv);
    const custom = [R.shade(new T.MeshStandardMaterial({ map: tex, normalMap: tex, roughnessMap: tex }), { pom: 0.03, kind: 'stone', moss: 0.3 }), R.shade(new T.MeshStandardMaterial({ map: tex })), R.shade(new T.MeshPhysicalMaterial({ color: 0x884422 }), { kind: 'skin' }),
      R.shade(new T.MeshStandardMaterial(), { kind: 'foliage', sway: 1 }), R.extend(R.clone(R.material('gold')), { emit: 'totalEmissiveRadiance += vec3(.1);' }), R.material('glass'), R.material('lava'), R.material('water'), R.material('glass_stained'), R.material('silk'), R.material('snow'), R.material('nope')];
    custom.forEach((m, i) => { const o = add(new T.Mesh(new T.SphereGeometry(0.3), m)); o.position.set(i * 0.6 - 3, 1, 7); });
    // per-pixel character controls, wrapped hooks, plain clones
    const skin = R.extend(R.shade(new T.MeshStandardMaterial(), { kind: 'character' }), { vbegin: 'transformed.y += 0. * s2Time;', emit: 's2Sss = .7; s2Thin = .5; s2Sheen = .4; s2Coat = .2; s2Aniso = .5; s2Tan = vec3(0., 1., 0.); s2Occ = .9;', direct: 'R.directDiffuse += L.color * .001;' });
    const inner = skin.onBeforeCompile, ikey = skin.customProgramCacheKey(); skin.onBeforeCompile = function (sh, r) { inner.call(this, sh, r); }; skin.customProgramCacheKey = () => ikey + 'w';
    R.shade(skin, { rim: 0.5 }); out.kept = !!skin.s2.f.direct;
    const own = new T.MeshStandardMaterial(); own.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n#undef RE_Direct\n#define RE_Direct RE_Direct_Physical'); };
    R.shade(own, { kind: 'skin' });
    const plain = R.material('brick').clone();
    [skin, own, plain, R.shade(new T.MeshStandardMaterial(), { kind: 'eye' }), R.shade(new T.MeshStandardMaterial(), { kind: 'hair' }), R.shade(new T.MeshStandardMaterial(), { kind: 'costume' }), R.material('foliage', { sway: 1 })].forEach((m, i) => { const o = add(new T.Mesh(new T.SphereGeometry(0.3), m)); o.position.set(i * 0.6 - 2, 2, 7); o.castShadow = true; });
    // effect shaders
    const fxm = new T.ShaderMaterial({ uniforms: R.fx.uniforms, transparent: true, vertexShader: R.glsl.fx + 'varying vec3 vW; varying vec3 vL; varying float vD; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vL = s2LightAt(w.xyz, vec3(0.)); vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: R.fx.glsl + 'varying vec3 vW; varying vec3 vL; varying float vD; void main(){ gl_FragColor = vec4(s2ApplyFog(vL, vW), .5 * s2Soft(vD, .5)); }' });
    const puff = add(new T.Mesh(new T.PlaneGeometry(2, 2), fxm)); puff.position.set(0, 0.5, 7); R.fx.layer(puff);
    add(new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ uniforms: R.fx.uniforms, vertexShader: fxm.vertexShader, fragmentShader: fxm.fragmentShader }))).position.set(1, 1, 7);
    dev.g.emit('fire', { pos: [4, 0, 4] });
    const im = add(new T.InstancedMesh(new T.BoxGeometry(0.3, 0.3, 0.3), R.material('cobble'), 3)); im.position.set(0, 2, 7);
    add(R.terrain({ bounds: [-5, 20, 5, 30], height: (x, z) => Math.sin(x), layers: [{ material: 'sand' }, { material: 'snow', above: 0.5 }, { material: 'rock', slope: [20, 90] }], holes: [[0, 25, 1]] }));
    const l = R.addLight({ kind: 'torch', pos: [0, 2, 8] }), s = R.addLight({ type: 'spot', pos: [0, 5, 8], target: [0, 0, 8], shadow: true });
    for (let i = 0; i < 20; i++) R.addLight({ pos: [i, 1, 0], intensity: 5 });
    R.addLight({ pos: [0, 1, 0], parent: box });
    for (const kind of ['shaft', 'cone', 'fog', 'glow']) R.addVolume({ kind, pos: [0, kind === 'fog' ? 0 : 4, 6], size: kind === 'fog' ? [10, 2, 10] : 2 });
    const mir = add(new T.Mesh(new T.PlaneGeometry(2, 2), R.material('mirror'))); mir.position.set(2, 1, 6); R.addMirror(mir);
    R.addContact({ follow: box, size: [1, 1] });
    R.flash([0, 2, 8]);
    Object.assign(dev.g.post, { dream: 0.3, magic: 0.5, tv: 0.3, sepia: 0.2, dizzy: 0.3, hurt: 0.3, blur: 0.2, desat: 0.2, flash: 0.5 });
    dev.cam([0, 3, 14], [0, 0, 6], 50, 0.8);
    await dev.step(0.1);
    out.adopted = !!plain.s2; out.auto = R.debug.pool.lamps.some(l => l.def.auto);
    out.lit = dev.measure().luma;
    for (const k in dev.g.post) if (typeof dev.g.post[k] === 'number') dev.g.post[k] = 0;
    l.remove(); s.set({ intensity: 3 });
    // transition
    R.setLighting('day'); const a = R.look.amb[0], a0 = R.look.sun[0];
    R.setLighting('night', {}, 2); await dev.step(1); const mid = R.look.sun[0], id = R.lighting; await dev.step(1.5);
    out.fade = [a, mid, R.look.sun[0], id, a0];
    dev.g.post.fade = 1; await dev.step(0); out.black = dev.measure().luma; dev.g.post.fade = 0;
    // stash and restore
    const def = R.debug.stage.def, n = R.debug.pool.lamps.filter(l => !l.def.auto).length; root.removeFromParent();
    const tok = R.stashStage(root); R.beginStage({ id: 'x' }); R.addLight({ pos: [0, 0, 0] }); const other = new T.Group(); R.scene.add(other); await R.endStage({ id: 'x' }, other); R.clearStage(other);
    R.scene.add(root); await R.unstashStage(tok, def, root); out.stash = [n, R.debug.pool.lamps.length];
    await dev.step(0);
    // tier change and context loss
    const t0 = R.tier; R.setTier(t0 === 'low' ? 'medium' : 'low'); await dev.step(0); out.retier = !!box.material.s2.f.maps && !!box.material.normalMap; R.setTier(t0); await dev.step(0);
    const ext = R.renderer.getContext().getExtension('WEBGL_lose_context');
    if (ext) { ext.loseContext(); await new Promise(r => setTimeout(r, 200)); R.render({ dt: 0 }); ext.restoreContext(); await new Promise(r => setTimeout(r, 500)); await dev.step(0); out.restored = dev.measure().luma; }
    // shot lighting on a stand-in figure, and a settled still
    const body = new T.Group(), ball = new T.Mesh(new T.SphereGeometry(0.4), R.shade(new T.MeshStandardMaterial({ color: 0x88aa66 }), { kind: 'skin' }));
    ball.position.y = 1.5; ball.castShadow = true; body.add(ball); body.position.set(0, 0, 6); R.scene.add(body);
    const who = { id: 'x', pos: [0, 0, 6], eye: [0, 1.5, 6], height: 1.8, yaw: 0 }, figs = new Map([[who, { fig: { root: body, height: 1.8 } }]]);
    const cam = { mode: 'shot', subject: who, shotState: {}, light: 'drama' }, fake = { cam, clock: 0, post: {} };
    R.camera.position.set(0, 1.6, 9); R.camera.lookAt(0, 1.5, 6);
    R.render({ dt: 0.03, cut: true, g: fake, figs, focus: 3 }); R.render({ dt: 0.03, g: fake, figs, focus: 3 });
    out.rig = R.debug.rig.subject === who && R.debug.rig.w > 0.9;
    R.grab(); cam.light = false; R.render({ dt: 0.03, cut: true, g: fake, figs, focus: 3 }); out.rig &&= R.debug.rig.w === 0;
    body.removeFromParent();
    await dev.load('hall'); await dev.load('relief'); R.trim();
    out.left = R.debug.pool.lamps.length + R.debug.mirrors.list.length;
    out.faults = [...dev.V.faults];
    return out;
  });
  console.log(q, JSON.stringify(r));
  await B.close();
  const errors = B.errors.filter(e => !/unknown material "nope"/.test(e));
  assert.deepEqual(errors, []); assert.deepEqual(r.faults, []);
  assert.ok(r.lit > 15, 'frame is lit'); assert.ok(r.black < 6, 'fades to black');
  assert.ok(r.fade[1] > r.fade[2] + 0.5 && r.fade[1] < r.fade[4] - 0.5, 'transition is gradual'); assert.equal(r.stash[0], r.stash[1]); assert.equal(r.left, 0);
  assert.ok(r.kept && r.adopted && r.auto && r.retier && r.rig, JSON.stringify(r));
  if (r.restored !== undefined) assert.ok(r.restored > 8, 'recovers from context loss');
}
console.log('ok');
