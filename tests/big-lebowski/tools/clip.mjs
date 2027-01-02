// Records a short clip with its voices, or a strip of frames, for judging motion and lip sync.
//
//   node tests/big-lebowski/tools/clip.mjs '{"ch":"tied","s":1,"line":"cherished","sec":4}' out.mp4 [--q medium] [--size 640x360] [--fps 30]
//   node tests/big-lebowski/tools/clip.mjs shot.json out.jpg --strip 8 [--cols 4]   a sheet of 8 evenly spaced frames
//
// The shot takes the same fields as shot.mjs, plus:
//   sec     length in seconds (default 4)
//   on      a person to follow in close-up, with `frame` (cu, mcu, ms, ws ... from js/core/lens.js) and `a`
//   say     text of a line of the chapter to speak at the start
//   fn      in a .mjs file: (T, g) => {} run before recording; `each: (g, dt, t) => {}` runs every step
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { open } from './shot.mjs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; };
const q = opt('q', 'medium'), [w, h] = opt('size', '640x360').split('x').map(Number), fps = +opt('fps', 30), strip = +opt('strip', 0), across = +opt('cols', 4);
const src = args[0], out = path.resolve(args[1] || '/tmp/clip.mp4');
const { fn, each, ...o } = src.endsWith('.mjs') ? (await import(pathToFileURL(path.resolve(src)).href)).default : JSON.parse(src.trim().startsWith('{') ? src : fs.readFileSync(src, 'utf8'));
const sec = o.sec || 4, n = Math.round(sec * fps), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-'));

const { page, errors, close } = await open({ w, h, q });
const first = await page.evaluate(async ([o, fn, each]) => {
  const T = window.__TRAILER__, F = s => s && (0, eval)(`(${s})`);
  if (o.preview) await T.preview({ ...o.preview, o: { hud: o.hud, ...o.preview.o } });
  else await T.scene(o.ch, o.s || 0, { ...o, skip: o.at ?? o.skip });
  const g = T.game, pre = [];
  if (g.dlg?.line) pre.push({ t: -g.dlg.t, voice: g.dlg.line.key, ch: g.ch.id });
  if (o.say) { const r = await T.say(o.say); pre.length = 0; pre.push({ t: 0, voice: r.key, ch: r.ch }); }
  if (o.on) { const L = await import('/games/big-lebowski/js/core/lens.js'); T.camera(L.single(o.on, o.frame || 'cu', { a: o.a ?? 0.25, push: 0, follow: true, dof: 0.3, free: o.free ?? true, d: o.d || 1.1 })); }
  if (fn) await F(fn)(T, g);
  if (each) T.each = F(each);
  T.step(1 / 60);
  return pre;
}, [o, fn ? fn.toString() : null, each ? each.toString() : null]);

const keep = strip ? new Set(Array.from({ length: strip }, (_, i) => Math.round(i * (n - 1) / Math.max(1, strip - 1)))) : null, files = [];
for (let i = 0; i < n; i++) {
  const grab = !keep || keep.has(i);
  await page.evaluate(([dt, grab]) => { const T = window.__TRAILER__; T.dry = !grab; T.step(dt); T.dry = false; }, [1 / fps, grab]);
  if (grab) { const f = path.join(dir, `${String(files.length).padStart(5, '0')}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 90 }); files.push(f); }
}
const cues = [...first, ...(await page.evaluate(() => window.__TRAILER__.cues())).filter(c => c.voice)];
await close();

const ff = a => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);
if (strip) {
  const cols = Math.min(strip, across), lay = files.map((_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join('|');
  ff([...files.flatMap(f => ['-i', f]), '-filter_complex', `xstack=inputs=${files.length}:layout=${lay}:fill=black`, '-frames:v', '1', out]);
} else {
  const root = new URL('../../../games/big-lebowski/assets/voice/', import.meta.url), ins = [], mix = [];
  for (const c of cues) {
    const f = new URL(`${c.ch}.bin`, root); if (!fs.existsSync(f)) continue;
    const b = fs.readFileSync(f), L = b.readUInt32LE(4), e = JSON.parse(b.subarray(8, 8 + L))[c.voice]; if (!e) continue;
    const m = path.join(dir, `v${ins.length}.mp3`); fs.writeFileSync(m, b.subarray(8 + L + e[0], 8 + L + e[0] + e[1]));
    mix.push(`[${ins.length / 2 + 1}:a]${c.t < 0 ? `atrim=start=${-c.t},asetpts=PTS-STARTPTS` : `adelay=${Math.round(c.t * 1000)}:all=1`}[a${mix.length}]`); ins.push('-i', m);
  }
  const audio = mix.length ? ['-filter_complex', `${mix.join(';')};${mix.map((_, i) => `[a${i}]`).join('')}amix=inputs=${mix.length}:normalize=0,apad[a]`, '-map', '0:v', '-map', '[a]', '-c:a', 'aac', '-shortest'] : [];
  ff(['-framerate', String(fps), '-i', path.join(dir, '%05d.jpg'), ...ins, ...audio, '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', out]);
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(out);
process.exit(errors.length ? 1 : 0);
