// Close-ups of faces for judging hero heads.
//   node tests/stormlight/studio/hero.mjs OUTDIR Kaladin,Dalinar [views]
// views: front,tq,side,talk,blink,smile,frown,raise,sorrow,round,eyes,in,night,back,bust,far (default front,tq,side,talk,blink)
// Optional: S (size, 640), Q (tier), OLD=1 (kit heads), OVER='{"json"}' merged into the look, AT (chapter index).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve, STAGE } from './serve.mjs';
const pw = createRequire(import.meta.url)('playwright-core');
const [out = '/tmp/hero-shots', who = 'Kaladin', views = 'front,tq,side,talk,blink'] = process.argv.slice(2);
const S = +(process.env.S || 640);
mkdirSync(out, { recursive: true });
const srv = await serve();
const b = process.env.CHROME ? await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }) : await pw.webkit.launch();
const p = await b.newPage({ viewport: { width: S, height: S } }); p.setDefaultTimeout(300000);
let bad = 0;
p.on('pageerror', e => { bad++; console.log('pageerror', e.message); }); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { if (m.type() === 'error') bad++; console.log('console', m.text().slice(0, 2000)); } });
await p.goto(`${srv.url}?trailer=1&q=${process.env.Q || 'high'}`); await p.waitForFunction(() => window.__TRAILER__);
await p.addScriptTag({ content: STAGE }); await p.evaluate(() => window.READY);

const VIEWS = {
  front: { yaw: 0 }, tq: { yaw: 0.65 }, side: { yaw: 1.5 }, back: { yaw: 2.6 },
  talk: { yaw: 0.3, face: { open: 0.7, wide: 0.3 } }, round: { yaw: 0.3, face: { open: 0.4, round: 0.8 } }, blink: { yaw: 0.3, face: { blink: 1 } },
  smile: { yaw: 0.3, face: { smile: 0.8 } }, frown: { yaw: 0.3, face: { frown: 0.9 } }, raise: { yaw: 0.3, face: { raise: 0.9 } }, sorrow: { yaw: 0.3, face: { sorrow: 0.9 } },
  eyes: { yaw: 0.25, fov: 7, dy: 0.045 }, mouth: { yaw: 0.25, fov: 8, dy: -0.025, face: { open: 0.6 } },
  in: { yaw: 0.45, env: 'palace' }, night: { yaw: 0.45, env: 'chamber', mood: 'night' },
  bust: { yaw: 0.5, fov: 40, dy: -0.15 }, far: { yaw: 0.5, fov: 40, d: 6, dy: -0.6 },
};
const over = { ...(process.env.OLD ? { hero: '' } : {}), ...JSON.parse(process.env.OVER || '{}') };
const stats = {};
for (const v of views.split(',')) if (!bad) for (const name of who.split(',')) {
  const o = { d: 1.1, fov: 17, dy: 0.03, up: 0, at: +(process.env.AT || 300), ...VIEWS[v], over };
  const r = await p.evaluate(async ([name, o]) => {
    const face = o.face; await S.fig(name, { ...o, face: undefined }); await M.heroesReady?.();
    const f = S.held()[0].fig;
    if (face && f.face) { M.FACE.forEach((n, i) => { f.face.w[i] = f.face.want[i] = face[n] || 0; }); f.face.rigs.forEach(r => r.apply(f.face.w)); f.moveFace = () => {}; }
    // frame on the eyes, wherever the pose has put them
    const B = M.kit.bodies[f.look.body || 'm'], root = S.held()[0].root, a = Math.atan2(G.lightDir.x, G.lightDir.z) - 0.7, k = f.height / 1.8;
    const fw = new M.THREE.Vector3(0, 0, 1).transformDirection(f.bones[5].matrixWorld); root.rotation.y += a + o.yaw - Math.atan2(fw.x, fw.z); root.updateMatrixWorld(true);
    const e = f.bones[5].localToWorld(new M.THREE.Vector3(0, B.eye[1] - B.joints[5][1], B.eye[2] - B.joints[5][2] - 0.04));
    const y = e.y + (o.dy - 0.045) * k, d = o.d * k;
    S.cam([e.x + Math.sin(a) * d, y, e.z + Math.cos(a) * d], [e.x, y, e.z], o.fov, { dof: 0 });
    V.keyK = 1; G.cut = true;
    return { hero: !!f.hero?.A, ...S.draw(3) };
  }, [name, o]);
  const id = `${name.toLowerCase()}-${v}`; stats[id] = r; console.log(id, JSON.stringify(r));
  if (r.errors) { bad++; break; }
  writeFileSync(`${out}/${id}.jpg`, Buffer.from(await p.evaluate(() => window.G.canvas.toDataURL('image/jpeg', 0.92).slice(23)), 'base64'));
}
writeFileSync(`${out}/stats.json`, JSON.stringify(stats, null, 1));
await b.close(); srv.close(); process.exitCode = bad ? 1 : 0;
