#!/usr/bin/env node
// Captures the fx test range.
//   node tools/fx/capture.mjs stills <outdir> [shot,shot|all] [--size 960x540] [--tier high] [--query k=v] [--stats] [--jobs 2]
//   node tools/fx/capture.mjs strip  <outdir> <shot> [--n 6] [--from 0] [--to 3]
//   node tools/fx/capture.mjs video  <out.mp4> [shot,shot|all] [--fps 30] [--max 3]
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { execFileSync } from 'node:child_process';
import { open, serve, launch } from '../shoot.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const [mode, out, list = 'all'] = args;
const size = opt('size', mode === 'video' ? '1280x720' : '960x540'), tier = opt('tier', 'high'), query = opt('query', 'off=ssr,dof,mblur');
const settle = +opt('settle', mode === 'video' ? 0 : 4);
const save = (f, d) => fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64'));
const server = await serve();
const start = async () => { const browser = await launch(); const s = await open({ scene: 'fx.js', tier, size, query, server, browser }); s.done = async () => { await s.close(); await browser.close(); }; return s; };
const grab = (s, n) => s.eval(n => (n ? KIT.capture('image/jpeg', { settle: n }) : (KIT.engine.render(0), KIT.engine.renderer.domElement.toDataURL('image/jpeg', 0.93))), n);

let code = 0;
const first = await start();
const shots = list === 'all' ? await first.eval(() => KIT.demo.shots) : list.split(',');
try {
  if (mode === 'stills') {
    fs.mkdirSync(out, { recursive: true });
    const queue = [...shots], jobs = Math.min(+opt('jobs', 2), shots.length);
    const work = async s => {
      for (let n; (n = queue.shift());) {
        const t0 = Date.now();
        await s.eval(n => KIT.shot(n), n); save(path.join(out, n + '.jpg'), await grab(s, settle));
        console.log(n, ((Date.now() - t0) / 1000).toFixed(1) + 's', args.includes('--stats') ? JSON.stringify(await s.eval(() => KIT.demo.fx.stats())) : '');
      }
      if (s.errors.length) code = 1; await s.done();
    };
    await Promise.all(Array.from({ length: jobs }, async (_, i) => work(i ? await start() : first)));
  } else if (mode === 'strip') {
    fs.mkdirSync(out, { recursive: true });
    for (const n of shots) {
      await first.eval(n => KIT.demo.play(n), n);
      const N = +opt('n', 6), a = +opt('from', 0.1), b = +opt('to', await first.eval(n => KIT.demo.len(n), n)); let t = 0;
      for (let i = 0; i < N; i++) { const T = a + (b - a) * i / Math.max(1, N - 1); await first.eval(d => { KIT.demo.advance(d); }, T - t); t = T; save(path.join(out, `${n}_${String(i).padStart(2, '0')}.jpg`), await grab(first, settle)); }
    }
    if (first.errors.length) code = 1; await first.done();
  } else if (mode === 'video') {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fxvid-')), fps = +opt('fps', 30), max = +opt('max', 3);
    const queue = shots.map((n, i) => [n, i]);
    const work = async s => {
      for (let j; (j = queue.shift());) {
        const [n, i] = j; await s.eval(n => { KIT.demo.play(n); KIT.engine.cut?.(); }, n);
        const len = Math.min(max, await s.eval(n => KIT.demo.len(n), n)), N = Math.round(len * fps);
        await grab(s, 2);
        for (let f = 0; f < N; f++) { await s.eval(d => { KIT.demo.advance(d); KIT.engine.update(0); }, 1 / fps); save(path.join(dir, `${String(i).padStart(3, '0')}_${String(f).padStart(4, '0')}.jpg`), await grab(s, settle)); }
        console.log(n, N, 'frames');
      }
      if (s.errors.length) code = 1; await s.done();
    };
    await Promise.all(Array.from({ length: Math.min(+opt('jobs', 2), shots.length) }, async (_, i) => work(i ? await start() : first)));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-pattern_type', 'glob', '-i', path.join(dir, '*.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'slow', '-movflags', '+faststart', out]);
    fs.rmSync(dir, { recursive: true });
  } else { console.error('usage: capture.mjs stills|strip|video out [shots]'); code = 1; await first.done(); }
} catch (e) { console.error(e); code = 1; }
server.close(); process.exit(code);
