// Photographs characters in the game's own renderer.
//   node tests/trainspotting/look/studio.mjs jobs.json [--q high] [--size 640x640] [--engine webkit]
// A job: { out, m, set, look, inside, at:[x,z], ry, side, dist, fov, dy, up, on (bone), W:{channel:weight}, gaze:[yaw,pitch],
//          a (clip), t, set_:{wet,sweat,dirt}, far, rig (shot light, false for none), eval }
// Needs playwright-core (npm i --prefix /tmp/pw playwright-core).
import fs from 'node:fs'; import path from 'node:path';
import { serve } from '../serve.mjs';
const PW = await import(process.env.PLAYWRIGHT || '/tmp/pw/node_modules/playwright-core/index.mjs');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const [w, h] = opt('size', '640x640').split('x').map(Number);
const jobs = JSON.parse(fs.readFileSync(args[0], 'utf8'));
const bare = fs.existsSync(new URL('../../../games/trainspotting/assets/sets/zzst.bin', import.meta.url)) ? 'zzst' : 'pitch';
const exe = [process.env.CHROME, '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
const srv = await serve(0);
const b = opt('engine') ? await PW[opt('engine')].launch() : await PW.chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await b.newPage({ viewport: { width: w, height: h } }); page.setDefaultTimeout(300000);
let bad = 0;
const seen = new Set();
page.on('console', m => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !seen.has(t) && !/GPU stall|GL Driver|swiftshader|Automatic fallback|status of 404/i.test(t)) { seen.add(t); console.log('console:', t.slice(0, 3000)); if (/Shader Error|ERROR:|program not valid/.test(t)) bad += 9; } });
page.on('pageerror', e => { console.log('PAGE ERROR', e.stack || e.message); bad++; });
page.on('response', r => { if (r.status() >= 400 && !/realtime|favicon/.test(r.url())) console.log('HTTP', r.status(), r.url()); });
await page.goto(`http://localhost:${srv.address().port}/games/trainspotting/?trailer=1&q=${opt('q', 'high')}&size=${w}x${h}`);
await page.waitForFunction(() => window.trailer?.ready);
for (const j of jobs) {
  const t = Date.now();
  j.set ||= bare;
  const info = await page.evaluate(async j => {
    const api = window.trailer.api, st = api.stage;
    const { chapter, scene } = await import('./js/core/script.js'), { layout } = await import('./js/core/layouts.js');
    const A = await import('./js/cast/actor.js'), S = await import('./js/cast/skin.js');
    document.body.classList.add('clean');
    const set = j.set, key = JSON.stringify([set, j.look, j.inside]);
    if (window.KEY !== key) {
      const L = await layout(set);
      const ch = chapter({ id: 'dev', scenes: [scene({ id: 'dev', set, look: j.look || 'overcast', inside: j.inside, me: ['renton', 'start', 'idle', { hidden: true }], *run() { yield () => false; } })] });
      let go; const g = new api.Director(ch, { load: (s, f) => { go = f; }, on: (e, x) => st.handle(e, x) }, { games: api.GAMES, layouts: { [set]: L } });
      g.start(0); await st.load(g); st.fadeIn = 0; api.hud.clear(); go(); window.G = g; window.KEY = key; window.F = null;
    }
    const g = window.G;
    if (window.F && window.F.id !== j.m) { window.F.root.removeFromParent(); window.F.dispose(); window.F = null; }
    const asset = await A.loadActor(j.m);
    const f = window.F ||= asset.d.bones ? new A.Animal(asset, j.m) : new A.Actor(asset, j.m);
    const at = j.at || [0, 0]; f.root.position.set(at[0], 0, at[1]); f.root.rotation.set(0, j.ry || 0, 0); api.view.dyn.add(f.root);
    if (f.play) {
      delete f.setFar; f.setFar(false); if (f.perf) f.perf.blinkT = 99; f.time = 1; f.glanceT = 99; f.glance = [0, 0]; f.wet = f.sweat = f.dirt = 0; Object.assign(f, j.set_ || {});
      f.play(j.a || 'idle', 0, { restart: true }); f.t = j.t ?? 0.5; f.update(0.001);
      f.gaze = j.gaze || [0, 0];
      const W = { jawOpen: 0 }; for (const k in j.W || {}) { if (k.endsWith('*')) { W[k.slice(0, -1) + 'L'] = W[k.slice(0, -1) + 'R'] = j.W[k]; } else W[k] = j.W[k]; }
      f.showFace(j.old || W); S.afterPose(f, 0.016);
      if (j.far) { f.setFar(true); f.setFar = () => {}; }
    } else { f.t = 1; f.speed = j.speed || 0; f.update(0.001); }
    f.root.updateMatrixWorld(true);
    const V = api.view.cam.position.constructor;
    let c = new V(at[0], 0.4, at[1]);
    if (f.play) {
      const on = j.on || 'head'; c = f.bonePos(on);
      if (on === 'head') c.add(new V(0, f.eye[1] - 0.02, f.eye[2] - 0.04).applyQuaternion(f.bones.find(b => b.name === 'head').getWorldQuaternion(f.root.quaternion.clone())));
    }
    c.y += j.dy || 0;
    const ry = (j.ry || 0) + (j.side ?? 0.35), d = j.dist || 0.75;
    const pos = new V(c.x + Math.sin(ry) * d, c.y + (j.up || 0.02), c.z + Math.cos(ry) * d);
    if (j.eval) await (0, eval)(`(async (g, api, f) => { ${j.eval} })`)(g, api, f);
    st.cine = () => ({ pos, at: c, fov: j.fov || 24 }); st.snap = true;
    for (let i = 0; i < 4; i++) { g.update(1 / 30, {}); st.update(1 / 30); }
    const Vw = api.view; Vw.grade.dof = 0;
    if (Vw.lighting?.on) Vw.lighting.subject = j.rig === false ? null : { at: c.clone(), spread: 0, cut: true, id: Math.random(), face: j.ry || 0, rig: j.rig || null };
    Vw.cut?.();
    const I = Vw.r.info, n = Math.max(2, (Vw.settle || 1) * (j.settle || 1)); I.autoReset = false;
    for (let i = 0; i < n; i++) { I.reset(); if (Vw.settle > 1) Vw.still(i, n); api.draw(1 / 60); }
    let r = `calls=${I.render.calls} tris=${I.render.triangles}`; I.autoReset = true;
    if (j.samplers) { // how many samplers each program of the figure binds
      const gl = Vw.r.getContext(); let most = 0;
      for (const m of f.meshes) { const pr = Vw.r.properties.get(m.material).currentProgram; if (!pr) continue; let k = 0;
        for (let i = 0; i < gl.getProgramParameter(pr.program, gl.ACTIVE_UNIFORMS); i++) { const u = gl.getActiveUniform(pr.program, i); if ([35678, 35679, 35680, 35682, 36289, 36292, 36293, 36298, 36306].includes(u.type)) k += u.size; }
        r += ` ${m.userData.kind}:${k}`; most = Math.max(most, k); }
      r += ` most=${most}/${gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)}`;
    }
    return r;
  }, j).catch(e => { bad++; return 'ERROR ' + e.stack; });
  fs.mkdirSync(path.dirname(j.out), { recursive: true });
  await page.screenshot({ path: j.out, type: 'jpeg', quality: 92 });
  console.log(j.out, info, `${((Date.now() - t) / 1000).toFixed(1)}s`);
  if (bad > 3) break;
}
await b.close(); srv.close(); process.exit(bad ? 1 : 0);
