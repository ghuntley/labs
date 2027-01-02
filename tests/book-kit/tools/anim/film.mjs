#!/usr/bin/env node
// Films a harness scene to an .mp4, or grabs frames into a strip.
//   node tools/anim/film.mjs out.mp4 [--scene ./anim.js] [--q part=fight] [--sec 10] [--fps 30] [--size 960x540] [--from 0]
//   node tools/anim/film.mjs out.jpg --at 1,2,3 [--cols 3] ...      (times in seconds from the start)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { open, unb64, args } from './browser.mjs';
const { pos: [out], opt } = args();
const [w, h] = (opt.size || (opt.at ? '480x320' : '960x540')).split('x').map(Number), fps = +(opt.fps || 30);
const b = await open({ width: w, height: h });
try {
  await b.harness(opt.scene || './anim.js', opt.q || '', opt.tier || 'high');
  const skip = s => b.page.evaluate(s => KIT.demo.skip(s), s);
  if (opt.from) await skip(+opt.from);
  if (opt.at) {
    const times = String(opt.at).split(',').map(Number), cols = +(opt.cols || Math.min(4, times.length));
    const d = await b.page.evaluate(({ times, cols, w, h }) => {
      const c = document.createElement('canvas'); c.width = w * cols; c.height = h * Math.ceil(times.length / cols); const g = c.getContext('2d');
      let now = 0;
      times.forEach((t, i) => {
        KIT.demo.skip(t - now); now = t; KIT.engine.render(0);
        const x = (i % cols) * w, y = Math.floor(i / cols) * h; g.drawImage(KIT.engine.renderer.domElement, x, y, w, h);
        g.fillStyle = '#fff'; g.font = '13px sans-serif'; g.fillText(`${KIT.demo.label || ''} ${t.toFixed(2)}s`, x + 6, y + 16);
      });
      return c.toDataURL('image/jpeg', 0.9);
    }, { times, cols, w, h });
    fs.writeFileSync(out, unb64(d));
  } else {
    const sec = +(opt.sec || (await b.page.evaluate(() => KIT.demo.total)) || 10);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'animfilm-'));
    for (let i = 0; i < Math.round(sec * fps); i++) {
      const d = await b.page.evaluate(dt => { KIT.step(1, dt); return KIT.engine.renderer.domElement.toDataURL('image/jpeg', 0.92); }, 1 / fps);
      fs.writeFileSync(`${dir}/${String(i).padStart(5, '0')}.jpg`, unb64(d));
    }
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${dir}/%05d.jpg`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', '-movflags', '+faststart', out]);
    fs.rmSync(dir, { recursive: true });
  }
  console.log(out);
} finally { await b.close(); }
process.exit(b.errors.length ? 1 : 0);
