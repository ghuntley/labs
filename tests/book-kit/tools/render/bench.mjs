#!/usr/bin/env node
// Measures what a harness scene costs: node tests/book-kit/tools/render/bench.mjs ./render-interior.js [--tier high] [--shot wide] [--size 1280x720] [--frames 5]
// `submitMs` is median CPU time spent submitting a frame; `totalMs` includes waiting for the GPU (or the software rasteriser).
import { open } from '../shoot.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const shot = opt('shot', ''), t0 = Date.now();
const s = await open({ scene: a[0] || './render-check.js', tier: opt('tier', 'high'), size: opt('size', '1280x720'), query: [shot && `shot=${shot}`, opt('query', '')].filter(Boolean).join('&') });
const loadMs = Date.now() - t0;
const r = await s.eval(async n => {
  const e = KIT.engine, gl = e.renderer.getContext?.(), px = new Uint8Array(4);
  const sync = () => { if (gl) { e.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return performance.now(); };
  KIT.step(2); sync(); const cpu = [], all = [];
  const P = e.impl.internals?.post; if (P) P.readMeter = () => {}; // synchronous metering would count GPU time as CPU time
  for (let i = 0; i < n; i++) { const t = performance.now(); KIT.step(1); cpu.push(performance.now() - t); all.push(sync() - t); }
  const med = v => +v.sort((x, y) => x - y)[v.length >> 1].toFixed(1);
  return { ...e.stats(), submitMs: med(cpu), totalMs: med(all) };
}, +opt('frames', 5));
console.log(JSON.stringify({ scene: a[0], shot, loadMs, ...r }));
await s.close(); process.exit(0);
