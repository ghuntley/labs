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

if (hasTAA) {
  const r = await run(() => { const T = window.__TRAILER__, v = T.view, A = v.post.taa; v.cut(); v.render(1 / 60); const a = A.age; v.settle(4); return { a, b: A.age, mean: window.mean() }; });
  ok(r.a === 1 && r.b === 5 && r.mean > 3, 'cut resets and settle gathers', r);
  const s = await run(() => { const T = window.__TRAILER__, f = T.stage.fig('me'), right = new T.THREE.Vector3(1, 0, 0).applyQuaternion(T.view.cam.quaternion); return window.predict(() => { f.root.position.addScaledVector(right, 0.03); f.root.updateMatrixWorld(true); T.view.render(1 / 60); }); });
  ok(s.n > 100 && s.moved < s.still * 0.7 && !s.nan, 'skinned motion vectors predict the next frame', s);
  const u = await run(() => { const v = window.__TRAILER__.view; v.upscale = 0.6; v.resize(); v.render(1 / 60); v.settle(3); const o = { inner: v.post.iw, out: v.W, mean: window.mean() }; v.upscale = 1; v.resize(); v.render(1 / 60); return o; });
  ok(u.inner < u.out && u.mean > 3, 'upscaling renders', u);
  const c = await run(async () => { const T = window.__TRAILER__; await T.scene('limo', 2, { line: 'Whoa, fellas.', skip: 1, mute: true }); T.camera({ pos: [0, 1.2, 0.5], at: [5, 1, -1], fov: 60, dof: 0 }); T.step(); T.step(); return window.predict(() => T.step(1 / 30), 3); });
  ok(c.n > 500 && c.moved < c.still * 0.7, 'scenery outside the car is followed', c);
} else ok((await run(() => window.mean())) > 3, 'renders without temporal antialiasing');

for (const e of errors) ok(false, e.slice(0, 400));
await close();
process.exit(bad ? 1 : 0);
