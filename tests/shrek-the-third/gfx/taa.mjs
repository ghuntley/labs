// Checks temporal antialiasing in a real browser: smoothing, motion of camera, objects, instances and skeletons,
// effects that must not smear, cuts, upscaling, dithered coverage, motion blur and the fallback.
//   node tests/shrek-the-third/gfx/taa.mjs [--q high] [--out dir] [--tune '{"sharpen":0.5}']
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { args, serve, browser, page } from '../tools/lib.mjs';

const a = args(), srv = await serve(0, { '/__h/': import.meta.dirname }), b = await browser();
const p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'high'}&gfx=nowarm`, { size: a.size || '480x270' });
let fail = 0;
try {
  await p.waitForFunction(() => window.capture?.ready);
  const out = await p.evaluate(async ([keep, tune]) => {
    const C = window.capture, H = await import('/__h/stage.mjs'), V = C.V, R = V.R, T = V.THREE, bad = [], info = {}, pics = {};
    const { TAA, BLUR } = await import('/games/shrek-the-third/gfx/tuning.js');
    Object.assign(TAA, tune || {});
    const ok = (c, what) => { if (!c) bad.push(what); };
    const gl = R.renderer.getContext(), cv = document.createElement('canvas'), W = cv.width = gl.canvas.width, Hh = cv.height = gl.canvas.height;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    const grab = () => { cx.drawImage(gl.canvas, 0, 0, W, Hh); return cx.getImageData(0, 0, W, Hh).data; };
    const save = (n, im) => { if (!keep) return; cx.putImageData(new ImageData(new Uint8ClampedArray(im), W, Hh), 0, 0); pics[n] = cv.toDataURL('image/png'); };
    const diff = (x, y, box = [0.05, 0.05, 0.95, 0.95]) => { let d = 0, n = 0; for (let j = Math.floor(box[1] * Hh); j < box[3] * Hh; j++) for (let i = Math.floor(box[0] * W); i < box[2] * W; i++) { const k = (j * W + i) * 4; d += Math.abs(x[k] - y[k]) + Math.abs(x[k + 1] - y[k + 1]) + Math.abs(x[k + 2] - y[k + 2]); n++; } return d / n / 3; };
    const sharp = x => { let d = 0, n = 0; for (let j = 10; j < Hh - 10; j++) for (let i = 10; i < W - 10; i++) { const k = (j * W + i) * 4 + 1; d += Math.abs(x[k] - x[k + 4]) + Math.abs(x[k] - x[k + W * 4]); n++; } return d / n; };
    const note = (k, v) => (info[k] = +v.toFixed(2));

    await H.stage(C, { look: 'day', floor: null, env: { sun: { el: 40, az: 20 }, exposure: 2.2, autoExposure: false, grain: 0, cloudShadow: 0, fog: false, volumetrics: 0, rays: 0, wind: 0 }, build() {} });
    await R.loadMaterials(['brick', 'cobble']);
    const add = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; V.root.add(m); return m; };
    add(new T.BoxGeometry(60, 30, 0.5), R.material('brick'), 0, 5, -6);
    add(new T.BoxGeometry(60, 0.2, 30), R.material('cobble'), 0, -0.1, 0);
    const dark = new T.MeshBasicMaterial({ color: 0x101418 });
    for (let i = 0; i < 24; i++) { const m = add(new T.BoxGeometry(0.025, 6, 0.025), dark, -6 + i * 0.5, 2.5, -3); m.rotation.z = (i - 12) * 0.07; }
    const view = (x = 0, yaw = 0) => { R.camera.position.set(x, 1.8, 6); R.camera.fov = 45; R.camera.updateProjectionMatrix(); R.camera.lookAt(x + Math.sin(yaw) * 10, 1.8, 6 - Math.cos(yaw) * 10); R.camera.updateMatrixWorld(); };
    const draw = (dt = 1 / 60, o = {}) => R.render({ dt, rdt: dt, time: 1, realTime: 1, post: {}, focus: 8, aperture: 0, ...o });
    const settle = n => { R.post.taa.settle(n || R.settleFrames, true); for (let i = 0; i < (n || R.settleFrames); i++) draw(0); return grab(); };
    const run = (n, f) => { for (let i = 0; i < n; i++) { f(i - n + 1); draw(1 / 60, { cut: i === 0 }); } return grab(); };
    view(); draw(1 / 60, { cut: true }); await R.ready();

    if (!R.q.taa || !R.floatOK) {
      ok(!R.taa && R.settleFrames === 0, 'no temporal antialiasing on this tier');
      R.settle(); R.grab(cv, () => draw(0));
      const im = cx.getImageData(0, 0, W, Hh).data; ok(sharp(im) > 1, 'the fallback draws a picture');
      return { bad, info, pics, faults: V.faults };
    }
    ok(R.taa && R.settleFrames > 0, 'temporal antialiasing runs');
    R.settings.motion = 0;

    // reference: many frames gathered
    const ref = settle(48); save('ref', ref);
    draw(1 / 60, { cut: true }); const raw = grab();
    const proj = R.camera.projectionMatrix.elements; ok(proj[8] === 0 && proj[9] === 0, 'jitter is taken back out of the projection');
    let live = run(24, () => view()); save('still', live);
    draw(); const next = grab();
    note('raw', diff(raw, ref)); note('still', diff(live, ref)); note('flicker', diff(live, next));
    ok(info.still < info.raw * 0.75, `gathered frames are closer to the reference (${info.still} vs ${info.raw})`);
    ok(info.flicker < 1.5, `a still picture holds steady (${info.flicker})`);
    note('settled', diff(settle(), ref)); ok(info.settled < info.raw * 0.75, 'settled stills are smooth');
    note('sharpRef', sharp(ref)); note('sharpStill', sharp(live));

    // camera motion
    for (const [n, s] of [['slow', 0.001], ['pan', 0.012]]) {
      const im = run(20, i => view(0, i * s)); save(n, im); note(n, diff(im, ref)); note(n + 'Sharp', sharp(im));
      ok(info[n] < info.raw * 1.5, `${n} camera motion stays close (${info[n]} vs ${info.raw})`);
    }
    view();

    // upscaling
    R.flags.scale = 0.6; R.resize(W, Hh);
    const st = R.stats(); ok(st.inner[0] < W && st.size[0] === W && gl.canvas.width === W, 'the canvas keeps its size when the scene is drawn smaller');
    draw(1 / 60, { cut: true }); const upRaw = grab();
    const up = run(32, () => view()); save('up', up); note('upRaw', diff(upRaw, ref)); note('up', diff(up, ref));
    ok(info.up < info.upRaw, `upscaling recovers detail (${info.up} vs ${info.upRaw})`);
    delete R.flags.scale; R.resize(W, Hh);

    // cuts drop history
    run(8, () => view());
    view(20); draw(); ok(R.post.taa.age === 1, 'a jump of the camera drops history');
    draw(); ok(R.post.taa.age === 2, 'history builds again'); draw(1 / 60, { cut: true }); ok(R.post.taa.age === 1, 'a cut drops history');
    view();

    // moving things
    const red = new T.MeshBasicMaterial({ color: 0xff2010 });
    const mover = async (name, make, place, expect) => {
      const o = make(); V.root.add(o); place(o, 0); draw(1 / 60, { cut: true });
      const r = settle(16);
      const im = run(16, i => place(o, i)); save(name, im);
      const moving = R.stats().moving;
      if (expect) ok(moving > 0, `${name} writes motion vectors`);
      note(name, diff(im, r, [0.2, 0.2, 0.8, 0.8]));
      ok(info[name] < 6, `${name} leaves no trail (${info[name]})`);
      o.removeFromParent(); return im;
    };
    const full = R.q.taa > 1;
    await mover('object', () => new T.Mesh(new T.BoxGeometry(1, 1.5, 0.3), red), (o, i) => o.position.set(i * 0.25, 1.8, 0), full);
    const M = new T.Matrix4();
    await mover('instances', () => { const m = new T.InstancedMesh(new T.BoxGeometry(0.6, 0.6, 0.3), red, 3); m.frustumCulled = false; return m; },
      (o, i) => { for (let k = 0; k < 3; k++) o.setMatrixAt(k, M.makeTranslation(i * 0.25 - 1 + k, 1 + k * 0.7, 0)); o.instanceMatrix.needsUpdate = true; }, full);
    const skinned = () => {
      const g = new T.BoxGeometry(1, 1.5, 0.3), n = g.attributes.position.count;
      g.setAttribute('skinIndex', new T.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
      const w = new Float32Array(n * 4); for (let i = 0; i < n; i++) w[i * 4] = 1; g.setAttribute('skinWeight', new T.Float32BufferAttribute(w, 4));
      const bone = new T.Bone(), m = new T.SkinnedMesh(g, R.shade(new T.MeshStandardMaterial({ color: 0xff2010, emissive: 0x801000 }), { character: true }));
      m.add(bone); m.bind(new T.Skeleton([bone])); m.frustumCulled = false; m.position.y = 1.8; return m;
    };
    await mover('skinned', skinned, (o, i) => { o.skeleton.bones[0].position.x = i * 0.25; }, true);
    await mover('effect', () => new T.Mesh(new T.PlaneGeometry(1.2, 1.2), new T.MeshBasicMaterial({ color: 0x40a0ff, transparent: true, opacity: 0.6, depthWrite: false, blending: T.AdditiveBlending })), (o, i) => o.position.set(i * 0.3, 1.8, 0), false);

    // dithered coverage resolves to a blend
    {
      const mk = (c, cover) => R.patch(new T.MeshStandardMaterial(), { key: 'taa-test' + c + cover, fSurf: cover ? `s3Cover(${cover});` : '', fEnd: `outgoingLight = vec3(${c});` });
      const back = add(new T.PlaneGeometry(20, 12), mk('0.', 0), 0, 1.8, 1), front = add(new T.PlaneGeometry(20, 12), mk('1.', '.3'), 0, 1.8, 2);
      const mid = im => { let s = 0, s2 = 0, n = 0; for (let j = Math.floor(Hh * 0.4); j < Hh * 0.6; j++) for (let i = Math.floor(W * 0.4); i < W * 0.6; i++) { const v = im[(j * W + i) * 4 + 1]; s += v; s2 += v * v; n++; } return [s / n, Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2))]; };
      const [m, sd] = mid(run(24, () => view())); note('cover', m); note('coverNoise', sd);
      ok(m > 20 && m < 220, `dithered coverage blends (${m})`); ok(sd < 14, `dithered coverage is smooth (${sd})`);
      back.removeFromParent(); front.removeFromParent();
    }

    // motion blur obeys settings.motion
    if (R.q.mblur) {
      const o = add(new T.BoxGeometry(1, 1.5, 0.3), red, 0, 1.8, 0), was = { ...BLUR };
      // streaks are sized for 1080p; lengthen them so they show in this small frame
      Object.assign(BLUR, { shutter: 1, maxFrac: 0.05 });
      const go = mo => { R.settings.motion = mo; return run(10, i => { o.position.x = i * 0.5; }); };
      const off = go(0), on = go(1); R.settings.motion = 0; Object.assign(BLUR, was); save('blur', on);
      note('blur', diff(off, on, [0.3, 0.3, 0.7, 0.7])); note('blurAway', diff(off, on, [0.02, 0.02, 0.2, 0.2]));
      ok(info.blur > 1, `motion blur shows (${info.blur})`); ok(info.blurAway < 0.2, `motion blur stays near what moves (${info.blurAway})`);
      o.removeFromParent();
    }

    // the fallback
    R.setTAA(false); ok(!R.taa && R.settleFrames === 0 && !R.q.taa, 'setTAA(false) falls back');
    draw(); const fb = grab(); save('fallback', fb); note('fallback', diff(fb, ref)); note('fallbackSharp', sharp(fb));
    R.setTAA(true); ok(R.taa, 'setTAA(true) restores it'); draw();
    ok(gl.getError() === 0, 'no GL errors');
    return { bad, info, pics, faults: V.faults };
  }, [!!a.out, a.tune ? JSON.parse(a.tune) : null]);
  console.log(JSON.stringify(out.info));
  if (a.out) { mkdirSync(a.out, { recursive: true }); for (const [n, u] of Object.entries(out.pics)) writeFileSync(`${a.out}/${n}.png`, Buffer.from(u.split(',')[1], 'base64')); }
  assert.deepEqual(out.bad, []); assert.deepEqual(out.faults, []); assert.deepEqual(p.errors, []);
  console.log('taa checks passed');
} catch (e) { console.error(e); fail = 1; }
await b.close(); srv.close(); process.exit(fail);
