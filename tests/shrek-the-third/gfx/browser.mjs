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

    // ------------------------------------------------------------ techniques: each one must visibly change the frame
    const q = R.q, U = R.uniforms, lvl = q.detail;
    const mesh = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; V.root.add(m); return m; };
    const lib = (id, o = {}) => R.material(id, { unique: true, ...o });
    // each probe starts afresh, so temporal history neither hides nor adds a difference
    R.warm = false;
    const frame = () => { R.render({ cut: true, dt: 0, time: 1, realTime: 1, post: {}, focus: cam.focus || 4, aperture: cam.aperture || 0 }); return grab(); };
    const cam = {};
    const view = (pos, look, fov = 45) => { R.camera.position.set(...pos); R.camera.fov = fov; R.camera.updateProjectionMatrix(); R.camera.lookAt(...look); R.camera.updateMatrixWorld(); };
    const look = async (id, env = {}) => { await R.setLook(id, { grain: 0, cloudShadow: 0, autoExposure: false, ...env }, 0); await R.ready(); };
    // Renders with a setting changed and back again, and records how much moved.
    const probe = async (name, off, on, min = 0.15) => { await R.ready(); const a = frame(); await off(); const b = frame(); await on(); const d = diff(a, b); info[name] = +d.toFixed(2); ok(d >= min, `${name} has no visible effect (${d.toFixed(3)})`); };
    const swap = (m, other) => { const was = m.material; return [() => { m.material = other; }, () => { m.material = was; }]; };
    const uni = (u, k, v) => { const was = u.value[k]; return [() => { u.value[k] = v; }, () => { u.value[k] = was; }]; };
    const env = async (name, id, base, off, min) => { await look(id, base); await probe(name, () => look(id, { ...base, ...off }), () => look(id, base), min); };
    const clear = () => { for (const c of [...V.root.children]) c.removeFromParent(); };

    await H.stage(C, { look: 'day', floor: 0, build() {} });
    const day = { sun: { el: 35, az: 60 }, fog: false, volumetrics: 0, rays: 0 };
    await look('day', day);
    ok(!!R.scene.environment, 'HDRI probe lights the scene');
    await R.loadMaterials(['stone_rough', 'brick', 'iron', 'wood_fine', 'plaster']);

    // materials
    const block = mesh(new T.BoxGeometry(2, 2, 2), lib('stone_rough', { grime: 0, wear: 0 }), 0, 1, 0); R.prepare(block);
    view([2.6, 1.9, 3.2], [0, 1, 0], 40);
    if (lvl > 0) {
      ok(!!block.geometry.attributes.s3e, 'edges found for carving');
      await probe('parallax', ...uni(block.material.u.uP, 'x', 0), 1);
      await probe('normals', ...uni(block.material.u.uP, 'y', 0), 0.5);
      // carving removes pixels along the outline
      const count = img => { let n = 0; for (let i = 0; i < img.length; i += 4) if (img[i] > img[i + 2] + 8) n++; return n; };
      const carved = count(frame()); block.material.u.uF.value.w = 0; const whole = count(frame()); block.material.u.uF.value.w = 1;
      info.carved = whole - carved; ok(whole - carved > 5, `silhouette carving trims the outline (${whole - carved})`);
      await probe('weathering', ...uni(block.material.u.uA, 'x', 1), 0.3);
      await probe('moss', ...uni(block.material.u.uA, 'z', 1), 0.3);
      block.material = lib('iron', { grime: 0.3, wear: 1 });
      await probe('edgeWear', ...uni(block.material.u.uP, 'w', 0), 0.05);
      block.material = lib('wood_fine', { grime: 0, wear: 0 });
      const wear = U.tWear.value; await probe('imperfections', () => { U.tWear.value = U.tNoise.value; }, () => { U.tWear.value = wear; }, 0.05);
    }
    clear();

    // lighting
    const floor = mesh(new T.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), lib('plaster', { tint: '#a09890' }), 0, 0, 0); floor.castShadow = false;
    mesh(new T.BoxGeometry(1.5, 1.5, 1.5), lib('brick'), 0, 0.75, 0);
    mesh(new T.BoxGeometry(8, 4, 0.4), lib('plaster', { tint: '#b0a898' }), 0, 2, -1.2);
    view([1.5, 2.2, 4.5], [0, 0.8, 0], 50);
    await env('bounce', 'day', day, { bounce: 0 });
    if (q.ao) {
      await env('ambientOcclusion', 'day', day, { ao: 0 }, 0.1);
      // small things the shadow map misses, lit from the side
      const pebbles = Array.from({ length: 12 }, (_, i) => { const m = mesh(new T.BoxGeometry(0.25, 0.3, 0.25), lib('brick'), -1.5 + (i % 6) * 0.6, 0.15, 1.6 + Math.floor(i / 6) * 0.7); m.castShadow = false; return m; });
      view([0, 2.4, 4.2], [0, 0, 1.9], 45);
      await env('contactShadows', 'day', { ...day, sun: { el: 25, az: 80 }, contact: 1 }, { contact: 0 }, 0.05);
      pebbles.forEach(m => m.removeFromParent()); view([1.5, 2.2, 4.5], [0, 0.8, 0], 50);
    }
    if (q.gi) await env('screenBounce', 'day', day, { gi: 0 }, 0.1);
    if (q.vol) await env('volumetricLight', 'day', { ...day, sun: { el: 20, az: 170 }, volumetrics: 1.5 }, { volumetrics: 0 });
    await look('day', day);
    const shaft = R.addVolume({ type: 'shaft', pos: [0, 5, 1], to: [0, 0, 1], radius: 1 });
    await probe('lightShaft', () => shaft.set({ visible: false }), () => shaft.set({ visible: true }), 0.1); shaft.remove();
    const decal = V.world.decal('scorch', { pos: [1.2, 0, 1.8], size: 2 }); V.root.add(decal);
    await probe('decals', () => { decal.visible = false; }, () => { decal.visible = true; }, 0.1);
    await env('fog', 'day', { ...day, fog: { density: 0.08, exact: true } }, { fog: false }, 1);
    clear();

    const skin = o => R.shade(new T.MeshStandardMaterial({ color: '#c89878', roughness: 0.6 }), { kind: 'skin', character: true, fill: 0, ...o });
    const ball = mesh(new T.SphereGeometry(1, 48, 32), skin({ rim: 1, sss: 1 }), 0, 1, 0);
    view([0, 1.2, 3.4], [0, 1, 0], 45);
    await probe('rim', ...swap(ball, skin({ rim: 0, sss: 1 })), 0.1);
    if (lvl > 0) await probe('subsurface', ...swap(ball, skin({ rim: 1, sss: 0 })), 0.3);
    clear();

    // post
    const lamp = mesh(new T.SphereGeometry(0.3, 16, 12), new T.MeshBasicMaterial({ color: new T.Color(12, 8, 4) }), 0, 1, 0); lamp.userData.s3skip = true;
    mesh(new T.BoxGeometry(30, 20, 0.5), lib('brick', { scale: 2 }), 0, 5, -12);
    await look('night');
    if (q.bloom) await env('bloom', 'night', { bloom: 0.1 }, { bloom: 0 }, 0.1);
    await look('day', day);
    if (q.dof) { cam.focus = 3.4; cam.aperture = 1; await probe('depthOfField', () => { cam.aperture = 0; }, () => { cam.aperture = 1; }, 0.3); cam.aperture = 0; }
    const hot = frame(); ok(hot[(67 * 240 + 120) * 4] > 200, 'bright light survives tone mapping');

    // metered exposure and the grade
    {
      const mean = x => { let s = 0; for (let i = 0; i < x.length; i += 4) s += x[i] + x[i + 1] + x[i + 2]; return s / (x.length / 4) / 3; };
      lamp.visible = false;
      const dim = { ...day, autoExposure: { target: 50 } }, hotEnv = { ...day, autoExposure: { target: 0.001 } };
      if (q.meter && R.floatOK) {
        await look('day', dim); const opened = mean(frame()), a = R.meterInfo();
        await look('day', { ...dim, autoExposure: false }); const fixed = mean(frame());
        ok(Math.abs(R.meterInfo().ev) < 1e-3, 'autoExposure: false holds exposure');
        await look('day', hotEnv); frame(); const b = R.meterInfo();
        info.meter = [+a.ev.toFixed(2), +b.ev.toFixed(2)];
        ok(a.ev > 0.1 && a.ev <= a.lim[1] + 1e-2, `the meter opens up in the dark (${a.ev})`);
        ok(b.ev < -0.1 && b.ev >= b.lim[0] - 1e-2, `the meter stops down in bright light (${b.ev})`);
        ok(opened > fixed + 0.5, `metering reaches the picture (${opened.toFixed(1)} vs ${fixed.toFixed(1)})`);
        await look('day', { ...dim, autoExposure: { strength: 0, ev: 1 } }); frame();
        ok(Math.abs(R.meterInfo().ev - 1) < 0.01, 'autoExposure.ev offsets');
      } else ok(R.meterInfo() === null, 'no meter on this tier');
      await look('night', { toe: 0 }); const deep = mean(frame());
      await look('night', { toe: 1 }); const open = mean(frame());
      info.toe = +(open - deep).toFixed(2); ok(open > deep + 0.2, `toe opens shadows (${deep.toFixed(1)} -> ${open.toFixed(1)})`);
      await look('overcast', { fog: { density: 0.03 } }); const thin = U.uFogP.value.x;
      await look('overcast', { fog: { density: 0.03, exact: true } });
      ok(thin < 0.03 && Math.abs(U.uFogP.value.x - 0.03) < 1e-6, 'heavy fog is thinned unless exact');
      lamp.visible = true; await look('day', day);
    }

    // ------------------------------------------------------------ shot lighting
    {
      let who, other;
      const g = await H.stage(C, { look: 'candlelit', floor: 0, env: { grain: 0, sun: false, shotLight: { fill: 0.3 } }, cast: ['fiona', 'artie'],
        build: ({ root }) => { const w = new T.Mesh(new T.BoxGeometry(20, 8, 0.5), R.material('plaster')); w.position.set(0, 4, -4); root.add(w); R.addLight({ name: 'hearth', pos: [-3, 1.5, 1.5], color: '#ff9a48', intensity: 12, range: 10 }); },
        run: g => { who = g.spawn('fiona', 'fiona', [0, 0, 0, 0], { mode: 'fixed' }); other = g.spawn('artie', 'artie', [6, 0, 0, 0], { mode: 'fixed' }); g.cutscene(true); } });
      const eye = who.eye, halves = x => { let l = 0, r = 0, red = 0, blue = 0; for (let j = 45; j < 90; j++) for (let i = 0; i < 30; i++) { const a = (j * 240 + 90 + i) * 4, b = (j * 240 + 120 + i) * 4; l += x[a] + x[a + 1] + x[a + 2]; r += x[b] + x[b + 1] + x[b + 2]; red += x[a] + x[b]; blue += x[a + 2] + x[b + 2]; } return { l, r, warm: red / Math.max(1, blue) }; };
      const lit = async (light, o = {}) => { g.cam.shot({ pos: [eye[0], eye[1], eye[2] + 1.6], look: [eye[0], eye[1] - 0.05, eye[2]], fov: 32, aperture: 0, light, ...o }); await C.step(1 / 60); await R.ready(); await C.step(1 / 60); return grab(); };
      const plain = await lit(false); ok(!R.shotInfo.on, 'light: false turns the rig off');
      const auto = await lit(undefined), I = { ...R.shotInfo };
      if (q.rig) {
        ok(I.on && I.subject === 'fiona', `the rig finds the subject (${I.subject})`);
        ok(I.side === -1 && I.source === 'hearth', `the key comes from the set's light (${I.side} ${I.source})`);
        ok(I.fill === 0.3, 'env.shotLight applies');
        ok(I.shadow === !!q.faceShadow, 'face shadow follows the tier');
        info.shotLight = +diff(plain, auto).toFixed(2); ok(info.shotLight > 1, `shot lighting changes the frame (${info.shotLight})`);
        const L = halves(await lit({ side: 'left', angle: 70, rim: 0, color: '#ffffff' })), Rt = halves(await lit({ side: 'right', angle: 70, rim: 0, color: '#ffffff' }));
        ok(L.l / L.r > (Rt.l / Rt.r) * 1.15, `side moves the key (${(L.l / L.r).toFixed(2)} ${(Rt.l / Rt.r).toFixed(2)})`);
        const cold = halves(await lit('moon')), fire = halves(await lit('fire'));
        ok(fire.warm > cold.warm * 1.3, `presets colour the key (${fire.warm.toFixed(2)} ${cold.warm.toFixed(2)})`);
        if (q.faceShadow) { const a = await lit({ side: 'left', angle: 70, shadow: 1 }), b = await lit({ side: 'left', angle: 70, shadow: 0 }); info.faceShadow = +diff(a, b).toFixed(2); ok(info.faceShadow > 0.05, `face shadow shows (${info.faceShadow})`);
          const root = V.figs.get(who).fig.root, each = fn => root.traverse(o => { if (o.isMesh) fn(o); });
          let was = 0, now = 0, kept = true; each(o => { was += o.castShadow; o.userData.faceShadow = false; });
          const none = await lit({ side: 'left', angle: 70, shadow: 1, penumbra: 0.5 });
          each(o => { now += o.castShadow; delete o.userData.faceShadow; for (const m of [].concat(o.material)) if (m.shadowSide === T.DoubleSide && m.side === T.FrontSide) kept = false; });
          ok(was === now && kept, 'the face shadow pass restores what it changed');
          ok(diff(none, b) < info.faceShadow, `userData.faceShadow = false stops casting (${diff(none, b).toFixed(2)})`);
          const hook = R.patch(new T.MeshStandardMaterial({ side: T.DoubleSide }), { key: 'test-rig', fig: true, fHead: '#define S3_VOLUME', fSurf: '#ifdef S3_FIG\ngRigShK = .5;\n#endif', fLight: '#ifdef S3_RIGSH\nreflectedLight.directDiffuse *= gRigSh;\n#endif' });
          const card = new T.Mesh(new T.PlaneGeometry(0.1, 0.1), hook); card.position.y = 1.2; root.add(card);
          await lit({ keepSun: true, shadow: 1 }); ok(R.shotInfo.sun, 'keepSun: true shadows along the sun'); card.removeFromParent(); hook.dispose(); }
        R.shotLight('dramatic'); await lit(undefined); ok(R.shotInfo.preset === 'dramatic', 'R.shotLight applies');
        await lit('soft'); ok(R.shotInfo.preset === 'soft', 'the shot outranks R.shotLight');
        R.shotLight(null); await lit(undefined); ok(R.shotInfo.preset === 'auto', 'R.shotLight(null) clears');
        await lit(undefined, { subject: 'artie' }); ok(R.shotInfo.subject === 'fiona', 'a named subject out of frame falls back');
        await lit(undefined, { pos: [3, 6, 22], look: [3, 1, 0], fov: 45 }); ok(!R.shotInfo.on, 'wide shots keep the scene light');
        g.cam.follow({ target: who, snap: true }); g.cutscene(false); await C.step(1 / 60); await C.step(1 / 60); ok(!R.shotInfo.on, 'play keeps the shaped fill');
        g.cam.follow({ target: who, snap: true, light: 'soft' }); await C.step(1 / 60); ok(R.shotInfo.on && R.shotInfo.subject === 'fiona', 'light on the follow camera lights the player');
      } else ok(!I.on, 'no rig on this tier');
    }

    ok(gl.getError() === 0, 'no GL errors');
    return { bad, info, faults: V.faults };
  });
  console.log(JSON.stringify(out.info));
  assert.deepEqual(out.bad, []); assert.deepEqual(out.faults, []); assert.deepEqual(p.errors, []);
  console.log('gfx browser checks passed');
} catch (e) { console.error(e); fail = 1; }
await b.close(); srv.close(); process.exit(fail);
