// Checks temporal antialiasing and shot lighting in a real browser.
//   node tests/big-lebowski/gfx/check.mjs [--q high] [--size 640x360]
import { open } from '../tools/shot.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const q = opt('q', 'high'), [w, h] = opt('size', '640x360').split('x').map(Number);
const { page, errors, close } = await open({ w, h, q });
let bad = 0;
const ok = (c, what, info) => { console.log(c ? 'ok  ' : 'FAIL', what, info === undefined ? '' : JSON.stringify(info)); if (!c) bad++; };
const run = (fn, arg) => page.evaluate(fn, arg);

await run(async () => {
  const T = window.__TRAILER__, v = T.view;
  const read = t => { const b = new Uint16Array(t.width * t.height * 4); v.r.readRenderTargetPixels(t, 0, 0, t.width, t.height, b); return Float32Array.from(b, x => T.THREE.DataUtils.fromHalfFloat(x)); };
  const L = (b, i) => { const l = (b[i] * 0.3 + b[i + 1] * 0.6 + b[i + 2] * 0.1) * 2; return l / (1 + l); };
  // Mean error of predicting this frame from the last, without and with the motion vectors, where objects moved.
  window.predict = (step, zmin = 0) => {
    const P = v.post, A = P.taa; step(); const a = read(P.lit); step(); const b = read(P.lit), m = read(A.vel[A.vi]);
    let e0 = 0, e1 = 0, n = 0, nan = 0;
    for (let y = 0; y < A.h; y += 2) for (let x = 0; x < A.w; x += 2) {
      const i = (y * A.w + x) * 4; if (!Number.isFinite(b[i])) nan++;
      if (m[i + 3] < 0.99 || m[i + 2] < zmin) continue;
      const px = Math.round(x - m[i] * A.w), py = Math.round(y - m[i + 1] * A.h); if (px < 0 || py < 0 || px >= A.w || py >= A.h) continue;
      const j = (py * A.w + px) * 4; e0 += Math.abs(L(b, i) - L(a, i)); e1 += Math.abs(L(b, i) - L(a, j)); n++;
    }
    return { n, nan, still: +(e0 / (n || 1)).toFixed(4), moved: +(e1 / (n || 1)).toFixed(4), draws: A.velocity.count };
  };
  window.read = read;
  window.mean = () => { const gl = v.r.getContext(), W = v.W, H = v.H, p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); let s = 0; for (let i = 0; i < p.length; i += 16) s += p[i + 1]; return s / (p.length / 16); };
});

const hasTAA = await run(async () => { const T = window.__TRAILER__; await T.scene('ransom', 1, { line: 'Sure, that.', skip: 0.8, mute: true }); T.step(); return !!T.view.post?.taa; });
const info = await run(() => window.__TRAILER__.view.rig.info);
ok(info.on && info.subject === 'me', 'the rig lights the subject', info);
ok(info.source === 'fire' || info.source === 'candle' || info.source === 'lamp', 'motivated by a source in the room', info.source);
const off = await run(() => { const T = window.__TRAILER__; T.game.light(false); T.step(); for (let i = 0; i < 8; i++) T.view.render(0.15); return T.view.rig.info.on; });
ok(!off, 'g.light(false) fades it out');
const set = await run(() => { const T = window.__TRAILER__; T.game.light({ side: 'left', angle: 70, strength: 1.2 }); T.step(); const i = { ...T.view.rig.info }; T.game.light(null); T.step(); return i; });
ok(set.on && set.side === 'left' && set.angle === 70, 'settings are obeyed', set);

// Figures the rig has never touched keep the light of the set.
const idle = await run(() => {
  const T = window.__TRAILER__, v = T.view, lit = new Set(v.rig.slots.map(s => s.f.root)); let n = 0, wrong = 0;
  v.scene.traverse(o => {
    if (!o.isMesh || !o.material?.userData?.kind) return;
    let r = o; while (r && !r.name?.startsWith('fig:')) r = r.parent;
    const u = v.r.properties.get(o.material).uniforms?.gfxRig; if (!u || lit.has(r)) return;
    n++; if (u.value[0].w !== 0) wrong++;
  });
  return { n, wrong };
});
ok(idle.wrong === 0, 'untouched figures are left to the set', idle);

const shared = await run(async () => {
  const T = window.__TRAILER__, v = T.view, { host } = await import('./js/cast/fig/host.js');
  v.render(1 / 60);
  const L = v.sceneLight, at = L.at(v.shot.head), on = v.rig.lightOn(T.stage.fig('me'));
  // an exposure trim within the shot reaches the face
  const key = v.rig.slots[0].key; v.grade.exp = 0.5; v.render(1 / 60); const key2 = v.rig.slots[0].key; v.grade.exp = 1; v.render(1 / 60);
  return { exp: L.exposure, host: host.override, amb: at.ambient[0], on: !!on && on.key[0] > 0, held: Math.abs(key2 / key - 1) < 0.05 };
});
ok(shared.exp > 0 && shared.host > 0 && shared.amb > 0 && shared.on && shared.held, 'characters share the light and exposure of the set', shared);

if (hasTAA) {
  const r = await run(() => { const T = window.__TRAILER__, v = T.view, A = v.post.taa; v.cut(); v.render(1 / 60); const a = A.age; v.settle(4); return { a, b: A.age, mean: window.mean() }; });
  ok(r.a === 1 && r.b === 5 && r.mean > 3, 'cut resets and settle gathers', r);
  const s = await run(() => { const T = window.__TRAILER__, f = T.stage.fig('me'), right = new T.THREE.Vector3(1, 0, 0).applyQuaternion(T.view.cam.quaternion); return window.predict(() => { f.root.position.addScaledVector(right, 0.03); f.root.updateMatrixWorld(true); T.view.render(1 / 60); }); });
  ok(s.n > 100 && s.moved < s.still * 0.7 && !s.nan, 'skinned motion vectors predict the next frame', s);
  const tm = await run(async () => {
    const v = window.__TRAILER__.view, { actorQuality } = await import('./js/cast/shared.js');
    v.cut(); v.render(1 / 60); const a = v.temporal.frame; v.render(1 / 60); v.settle(2);
    return { on: v.temporal.on, a, b: v.temporal.frame, same: actorQuality.temporal === v.temporal };
  });
  ok(tm.on && tm.a === 0 && tm.b === 3 && tm.same, 'temporal state is published', tm);

  // Skin that asks for scattering, and strands, both built the way the README describes.
  const hk = await run(async () => {
    const T = window.__TRAILER__, v = T.view, THREE = T.THREE, f = T.stage.fig('me'), head = f.fig.headMesh.material;
    const { unpackScatter } = await import('./js/gfx/scatter.js');
    const count = () => { const b = window.read(v.post.main); let st = 0, sc = 0, share = 0; for (let i = 3; i < b.length; i += 4) { if (b[i] > 1.5 && b[i] < 3.5) st++; else if (b[i] > 7.5) { sc++; share += unpackScatter(b[i])[1]; } } return { st, sc, share: share / (sc || 1), b }; };
    head.userData.scatter = { strength: 1, mask: 'cSSS' }; head.needsUpdate = true;
    v.cut(); v.render(1 / 60);
    const S = v.post.scatter, c = count(); let diff = 0;
    if (S?.b) { const o = window.read(S.b); for (let i = 0; i < o.length; i += 4) diff += Math.abs(o[i] - c.b[i]); }
    const active = v.scatter.active;
    let called = false; v.scatter.pass = ctx => { called = ctx.rect[2] > 0 && !!ctx.depth; return null; }; v.render(1 / 60); v.scatter.pass = null;
    delete head.userData.scatter; head.needsUpdate = true;

    // a card of dithered strands beside the head, in a built-in and in a hand-written material
    const at = v.shot.head.clone(), g = new THREE.PlaneGeometry(0.3, 0.3, 8, 8);
    const m1 = new THREE.MeshStandardMaterial({ color: 0x553322, side: THREE.DoubleSide });
    m1.userData.strand = true; m1.userData.sceneLight = true; m1.userData.rig = 'hair';
    m1.userData.velocity = { now: 'transformed.x += 0.01;', prev: 'transformed.x -= 0.005;' };
    // fibres written against a lit material's vertex shader, as the cast's grooms are
    const beard = f.fig.bodyMesh || f.fig.headMesh, kept = beard.material.userData.velocity;
    const fib = beard.material.userData.velocity = { vertexShader: THREE.ShaderLib.depth.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ mvPosition.xyz += mat3(skinMatrix) * vec3(0.0); gl_Position = projectionMatrix * mvPosition; }') };
    m1.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif (gfxTaaOn && gfxCut(0.5, gfxFrame * 0.0)) discard;'); };
    const a = new THREE.Mesh(g, m1); f.root.add(a); a.position.copy(f.root.worldToLocal(at.clone())); a.castShadow = true;
    const { TEMPORAL_PARS } = await import('./js/gfx/hooks.js');
    const vs = 'void main(){ vec3 p = position;\n#ifdef GFX_VELOCITY\nif (gfxThen) p.x -= 0.005;\n#endif\ngl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }';
    const m2 = new THREE.ShaderMaterial({ vertexShader: vs, side: THREE.DoubleSide, fragmentShader: TEMPORAL_PARS + 'void main(){ if (gfxCut(0.5, 3.0)) discard; gl_FragColor = vec4(0.2, 0.1, 0.05, 1.0); }' });
    m2.userData.velocity = { vertexShader: vs };
    const b = new THREE.Mesh(g, m2); b.position.copy(at).y += 0.2; v.dyn.add(b);
    v.render(1 / 60); v.render(1 / 60); f.root.position.x += 0.01; f.root.updateMatrixWorld(true); v.render(1 / 60); f.root.position.x -= 0.01; f.root.updateMatrixWorld(true);
    const d = count(), V = v.post.taa.velocity, fe = V.custom.get(fib);
    const followed = !!V.custom.get(m1.userData.velocity)?.s && !!V.custom.get(m2.userData.velocity)?.ok && !!fe?.s && !fe.broken, strands = v.post.taa.strands;
    if (kept === undefined) delete beard.material.userData.velocity; else beard.material.userData.velocity = kept;
    a.removeFromParent(); b.removeFromParent(); m1.dispose(); m2.dispose(); g.dispose();
    return { sc: c.sc, share: +c.share.toFixed(2), active, diff: +diff.toFixed(1), called, st: d.st, strands, followed };
  });
  ok(hk.sc > 200 && hk.share > 0.3 && hk.active && hk.diff > 0.5 && hk.called, 'light spreads under skin that asks for it', hk);
  ok(hk.st > 100 && hk.strands && hk.followed, 'strands are marked and followed', hk);

  const u = await run(() => { const v = window.__TRAILER__.view; v.upscale = 0.6; v.resize(); v.render(1 / 60); v.settle(3); const o = { inner: v.post.iw, out: v.W, mean: window.mean() }; v.upscale = 1; v.resize(); v.render(1 / 60); return o; });
  ok(u.inner < u.out && u.mean > 3, 'upscaling renders', u);
  const c = await run(async () => { const T = window.__TRAILER__; await T.scene('limo', 2, { line: 'Whoa, fellas.', skip: 1, mute: true }); T.camera({ pos: [0, 1.2, 0.5], at: [5, 1, -1], fov: 60, dof: 0 }); T.step(); T.step(); return window.predict(() => T.step(1 / 30), 3); });
  ok(c.n > 500 && c.moved < c.still * 0.7, 'scenery outside the car is followed', c);
} else {
  ok((await run(() => window.mean())) > 3, 'renders without temporal antialiasing');
  ok(await run(() => !window.__TRAILER__.view.temporal.on && !window.__TRAILER__.view.scatter.on), 'temporal state and scattering report off');
}

// In daylight the fine shadow of the face is drawn along the sun.
const sun = await run(async () => {
  const T = window.__TRAILER__, v = T.view, L = await import('./js/core/lens.js');
  await T.scene('abides', 1, { line: 'Therefore, Theodore', skip: 1, mute: true }); T.step();
  T.camera(L.single('walter', 'cu', { a: 0.4, push: 0 })); T.skip(0.1); v.cut(); v.render(1 / 60);
  return { face: !!v.q.face, ...v.rig.info };
});
ok(!sun.face || sun.shadowOf === 'sun', 'a sunlit close-up gets a fine shadow from the sun', sun);

for (const e of errors) ok(false, e.slice(0, 400));
await close();
process.exit(bad ? 1 : 0);
