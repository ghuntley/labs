// Checks the renderer in a real browser: kit texture slots across sets, shader hooks and each rendering technique.
//   node tests/shrek-the-third/gfx/browser.mjs [--q low]
import assert from 'node:assert/strict';
import { args, serve, browser, page } from '../tools/lib.mjs';

const a = args(), srv = await serve(0, { '/__h/': import.meta.dirname }), b = await browser();
const p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'medium'}`, { size: '480x270' });
let fail = 0;
try {
  await p.waitForFunction(() => window.capture?.ready);
  const out = await p.evaluate(async () => {
    const C = window.capture, H = await import('/__h/stage.mjs'), V = C.V, R = V.R, T = V.THREE, bad = [], info = {};
    const ok = (cond, what) => { if (!cond) bad.push(what); };
    const gl = R.renderer.getContext(), cv = document.createElement('canvas'); cv.width = 240; cv.height = 135;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    const grab = () => { cx.drawImage(gl.canvas, 0, 0, 240, 135); return cx.getImageData(0, 0, 240, 135).data; };
    const shot = async () => { await C.step(1 / 60); await R.ready(); await C.step(1 / 60); return grab(); };
    const diff = (x, y) => { let d = 0; for (let i = 0; i < x.length; i += 4) d += Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]); return d / (x.length / 4) / 3; };
    const spread = x => { let s = 0, s2 = 0, n = 0; for (let j = 50; j < 85; j++) for (let i = 100; i < 140; i++) { const v = x[(j * 240 + i) * 4 + 1]; s += v; s2 += v * v; n++; } return Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)); };

    // ------------------------------------------------------------ kit slots
    const quad = (id, x = 0) => {
      const g = new T.PlaneGeometry(3, 3), m = new Uint8Array(16), i = R.kit.index(id);
      for (let k = 0; k < 4; k++) m[k * 4] = i;
      g.setAttribute('s3m', new T.BufferAttribute(m, 4, true)); g.setAttribute('s3c', new T.BufferAttribute(new Uint8Array(16), 4, true)); g.setAttribute('s3s', new T.BufferAttribute(new Float32Array(16), 4));
      const mesh = new T.Mesh(g, R.kit.material()); mesh.position.set(x, 1, 0); return mesh;
    };
    const ids = R.materials.filter(i => i !== 'brick' && i !== 'cobble'), cap = R.kit.slots, still = { look: 'neutral', floor: null, env: { grain: 0, cloudShadow: 0 } };
    const { kitTrim } = await import('/games/shrek-the-third/gfx/materials.js');
    ok(cap === R.q.kit[1] && cap >= 40, 'kit slot limit');
    const survivor = quad('cobble', 60);
    await H.stage(C, { ...still, build: ({ root }) => { R.kit.use(['brick']); R.kit.trim(); kitTrim(); ok(R.kit.stats().used === 1, 'a second trim during a build keeps claims'); root.add(quad('brick')); R.scene.add(survivor); } });
    H.cam(C, [0, 1, 2], [0, 1, 0], 40);
    const before = await shot();
    ok(spread(before) > 3, 'kit surface is textured');
    await R.kit.use(ids.slice(0, cap)); await R.ready();
    let st = R.kit.stats();
    ok(st.allocated === cap && st.used === cap && st.missed.length === 2, `kit fills to its limit (${JSON.stringify(st)})`);
    info.grow = diff(before, await shot());
    ok(info.grow < 2, `growing the kit keeps earlier textures (${info.grow})`);
    // the next set of the same chapter gets the whole array back
    const rest = ids.slice(-(cap - 1));
    await H.stage(C, { ...still, build: ({ root }) => { R.kit.use(rest); root.add(quad(rest[rest.length - 1])); } });
    st = R.kit.stats();
    ok(rest.every(st.has) && !st.missed.length, `a later set reuses slots (${JSON.stringify(st)})`);
    ok(st.has('cobble') && st.used === cap, 'meshes that outlive a set keep their textures');
    survivor.removeFromParent();
    await H.stage(C, { ...still, build: ({ root }) => { root.add(quad('brick')); } });
    ok(R.kit.stats().has('brick') && R.kit.stats().used === 1, 'unclaimed meshes in a set are claimed');
    const late = ids.find(i => !R.kit.stats().has(i));
    V.root.add(quad(late, 5)); for (let i = 0; i < 31; i++) await C.step(1 / 60); await R.ready();
    ok(R.kit.stats().has(late), 'meshes added later are claimed');
    kitTrim(); ok(R.kit.stats().used === 2, 'kitTrim keeps what is in the scene');

    // ------------------------------------------------------------ hooks
    const mp = R.maps('stone'); await mp.ready;
    ok(mp.a.value.image.width > 1 && mp.tile > 0 && mp.mean.length === 3 && R.maps('nope') === null, 'R.maps');
    const green = R.patch(new T.MeshStandardMaterial(), { key: 'test-hook2', uniforms: { tA: mp.a }, fHead: 'uniform sampler2D tA;', fMap: 'diffuseColor.rgb = texture2D(tA, vW.xy).rgb;', fSurf: 'gSss = .5; gRim = .3;', fEnd: 'outgoingLight = vec3(0., .8, 0.);' });
    await H.stage(C, { ...still, build: ({ root }) => { const m = new T.Mesh(new T.PlaneGeometry(4, 4), green); m.position.y = 1; root.add(m); } });
    H.cam(C, [0, 1, 2], [0, 1, 0], 40);
    const px = await shot(), mid = (67 * 240 + 120) * 4;
    ok(px[mid + 1] > 120 && px[mid + 1] > px[mid] + 60, 'R.patch hooks run');
    green.dispose();

    ok(gl.getError() === 0, 'no GL errors');
    return { bad, info, faults: V.faults };
  });
  console.log(JSON.stringify(out.info));
  assert.deepEqual(out.bad, []); assert.deepEqual(out.faults, []); assert.deepEqual(p.errors, []);
  console.log('gfx browser checks passed');
} catch (e) { console.error(e); fail = 1; }
await b.close(); srv.close(); process.exit(fail);
