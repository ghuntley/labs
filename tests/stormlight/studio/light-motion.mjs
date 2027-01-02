// Measures shimmer and ghosting under camera motion.
//   node tests/stormlight/studio/light-motion.mjs OUTDIR
// For each view, draws a run of frames while the camera drifts, saves the last two, and reports
// how much fine detail flickers between them.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve, STAGE } from './serve.mjs';
const pw = createRequire(import.meta.url)('playwright-core');
const out = process.argv[2] || '/tmp/stormlight-motion', W = +(process.env.W || 960);
mkdirSync(out, { recursive: true });
const srv = await serve(), b = await pw.webkit.launch(), p = await b.newPage({ viewport: { width: W, height: Math.round((W * 9) / 16) } });
p.setDefaultTimeout(300000); p.on('pageerror', e => console.log('pageerror', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('console', m.text().slice(0, 1500)); });
await p.goto(`${srv.url}?trailer=1&q=${process.env.Q || 'high'}`); await p.waitForFunction(() => window.__TRAILER__);
await p.addScriptTag({ content: STAGE }); await p.evaluate(() => window.READY);
const VIEWS = [['m-market', 'market', 'day'], ['m-palace', 'palace', 'day'], ['m-forest', 'wilds/forest', 'day'], ['m-run', 'wok-006', 2], ['m-fight', 'wok-066', 5]];
const stats = {};
for (const [n, a, c] of VIEWS.filter(v => !process.argv[3] || process.argv[3].split(',').some(k => v[0].includes(k)))) {
  const r = await p.evaluate(async ([a, c]) => {
    const { S, T, G } = window;
    if (typeof c === 'number') { await S.shot(a, c, 'play', 1.5); }
    else {
      await S.scene(a, c, 1); T.extra('Kaladin', 0, 0, { yaw: 0.5 }); const A = Math.atan2(G.lightDir.x, G.lightDir.z) + 2.4; 
      T.camera(k => { const t = A + k * 0.09; return { pos: [Math.sin(t) * 7, 2.2, Math.cos(t) * 7], look: [0, 1.5, 0], fov: 55, dof: 0 }; }); T.skip(0.3);
    }
    const cv = document.createElement('canvas'); cv.width = G.W; cv.height = G.H; const x = cv.getContext('2d', { willReadFrequently: true });
    const grab = () => { x.drawImage(G.canvas, 0, 0); const d = x.getImageData(0, 0, G.W, G.H).data, L = new Float32Array(G.W * G.H); for (let i = 0; i < L.length; i++) L[i] = d[i * 4 + 1]; return L; };
    for (let i = 0; i < 12; i++) T.step(1 / 60);
    const f0 = grab(); T.step(1 / 60); const f1 = grab(); T.step(1 / 60); const f2 = grab();
    // flicker: the part of a pixel's change that reverses from one frame to the next
    let fl = 0, edge = 0;
    for (let i = 1; i < f0.length - 1; i++) { const u = f1[i] - f0[i], v = f2[i] - f1[i]; if (u * v < 0) fl += Math.min(Math.abs(u), Math.abs(v)); edge += Math.abs(f2[i] - f2[i - 1]); }
    const img = G.canvas.toDataURL('image/jpeg', 0.95).slice(23);
    // the same instant settled, to judge ghosting
    let ghost = 0, ref = null;
    if (G.taa && G.q.taa) { G.cut = true; const w = G.warm; G.warm = 12; G.render(0); G.warm = w; const f3 = grab(); for (let i = 0; i < f0.length; i++) ghost += Math.abs(f3[i] - f2[i]); ref = G.canvas.toDataURL('image/jpeg', 0.95).slice(23); }
    return { img, ref, flicker: +(fl / f0.length).toFixed(3), edge: +(edge / f0.length).toFixed(2), ghost: +(ghost / f0.length).toFixed(2), ...S.measure(), errors: G.shaderErrors };
  }, [a, c]);
  writeFileSync(`${out}/${n}.jpg`, Buffer.from(r.img, 'base64')); if (r.ref) writeFileSync(`${out}/${n}-ref.jpg`, Buffer.from(r.ref, 'base64'));
  delete r.img; delete r.ref; stats[n] = r; console.log(n, JSON.stringify(r));
}
writeFileSync(`${out}/stats.json`, JSON.stringify(stats));
await b.close(); srv.close();
