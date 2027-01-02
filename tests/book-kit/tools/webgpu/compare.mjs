#!/usr/bin/env node
// Renders one harness scene on gl and gpu and writes them side by side with a difference score.
//   node tools/webgpu/compare.mjs <scene.js> <outdir> [--tier high] [--size 640x360] [--shots a,b] [--query k=v] [--settle n] [--max 0.1]
// Output per shot: <shot>-gl.png, <shot>-gpu.png and <shot>.jpg (gl | gpu | difference x4).
// The score is the mean absolute difference of display values, 0..1. --max exits 1 above that score.
import fs from 'node:fs'; import path from 'node:path';
import { args, serve, launch, saveDataURL } from './browser.mjs';
import { openHarness, grab } from './shoot.mjs';

// Runs in a page: composes the sheet and measures.
export const compose = (page, a, b, labels = ['gl', 'gpu']) => page.evaluate(async ([a, b, labels]) => {
  const load = async s => { const i = new Image(); i.src = s; await i.decode(); return i; };
  const [A, B] = await Promise.all([load(a), load(b)]), w = A.width, h = A.height;
  const px = im => { const c = new OffscreenCanvas(w, h), x = c.getContext('2d'); x.drawImage(im, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; };
  const da = px(A), db = px(B), out = new ImageData(w, h), ma = [0, 0, 0], mb = [0, 0, 0]; let sum = 0, sq = 0;
  for (let i = 0; i < da.length; i += 4) {
    for (let c = 0; c < 3; c++) { const d = Math.abs(da[i + c] - db[i + c]) / 255; sum += d; sq += d * d; ma[c] += da[i + c]; mb[c] += db[i + c]; out.data[i + c] = d * 1020; }
    out.data[i + 3] = 255;
  }
  const n = w * h, c = document.createElement('canvas'); c.width = w * 3; c.height = h; const x = c.getContext('2d');
  x.drawImage(A, 0, 0); x.drawImage(B, w, 0, w, h); x.putImageData(out, w * 2, 0);
  x.font = 'bold 14px sans-serif';
  [...labels, `difference x4  (${(sum / n / 3 * 100).toFixed(1)}%)`].forEach((t, i) => { x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(i * w + 6, 6, x.measureText(t).width + 12, 22); x.fillStyle = '#fff'; x.fillText(t, i * w + 12, 22); });
  return { d: c.toDataURL('image/jpeg', 0.9), score: sum / n / 3, psnr: 10 * Math.log10(1 / Math.max(sq / n / 3, 1e-10)), meanA: ma.map(v => Math.round(v / n)), meanB: mb.map(v => Math.round(v / n)) };
}, [a, b, labels]);

if (process.argv[1]?.endsWith('webgpu/compare.mjs')) {
  const a = args(), [scene = './webgpu-basic.js', out = '/tmp/compare'] = a.pos, [W, H] = a.get('size', '640x360').split('x').map(Number);
  const shots = String(a.get('shots', '')).split(',').filter(Boolean); if (!shots.length) shots.push(null);
  const settle = a.opt.settle === undefined ? null : +a.opt.settle, tier = a.get('tier', 'high'), query = a.get('query', '');
  fs.mkdirSync(out, { recursive: true });
  const srv = await serve(); let code = 0; const res = {};
  const run = async gfx => {
    const b = await launch({ gfx });
    try {
      const { p } = await openHarness(b, srv, { scene, tier, gfx, W, H, query });
      res[gfx] = []; for (const s of shots) res[gfx].push(await grab(p, s, 2, settle, 'image/png'));
    } finally { await b.close(); }
  };
  try {
    await run('webgl'); await run('webgpu');
    if (res.webgpu[0].stats?.backend !== 'gpu') throw new Error('gpu backend did not start');
    const b = await launch({ gfx: 'webgl' }), p = await b.newPage(), report = [];
    for (let i = 0; i < shots.length; i++) {
      const n = shots[i] || 'main', g = res.webgl[i], u = res.webgpu[i], c = await compose(p, g.d, u.d, [`gl ${tier} exp ${g.stats?.exposure}`, `gpu ${tier} exp ${u.stats?.exposure}`]);
      saveDataURL(path.join(out, n + '.jpg'), c.d); saveDataURL(path.join(out, n + '-gl.png'), g.d); saveDataURL(path.join(out, n + '-gpu.png'), u.d);
      report.push({ shot: n, score: +c.score.toFixed(4), psnr: +c.psnr.toFixed(1), meanGl: c.meanA, meanGpu: c.meanB, gl: g.stats, gpu: u.stats });
      console.log(`${n}: difference ${(c.score * 100).toFixed(2)}%  psnr ${c.psnr.toFixed(1)} dB  mean gl ${c.meanA} gpu ${c.meanB}  exposure gl ${g.stats?.exposure} gpu ${u.stats?.exposure}`);
      if (a.opt.max && c.score > +a.opt.max) code = 1;
    }
    fs.writeFileSync(path.join(out, 'compare.json'), JSON.stringify(report, null, 1)); await b.close();
  } catch (e) { console.error(e.message); code = 1; } finally { srv.close(); }
  process.exit(code);
}
