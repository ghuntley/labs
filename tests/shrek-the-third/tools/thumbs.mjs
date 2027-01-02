// Captures the chapter pictures shown in the chapter list.
//   node tools/thumbs.mjs [--only regex] [--q high] [--keep dir] [--all]
// thumbs.json lists candidate moments per chapter as [beat, line id]. The first well-exposed one is used. --all --keep dir saves every candidate.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { args, serve, browser, page, GAME } from './lib.mjs';

const a = args(), M = JSON.parse(readFileSync(new URL('./thumbs.json', import.meta.url), 'utf8'));
const out = join(GAME, 'assets/app/thumbs'); mkdirSync(out, { recursive: true }); if (a.keep) mkdirSync(a.keep, { recursive: true });
const srv = await serve(), b = await browser();
let p, n = 0;
const open = async () => { await p?.context().close(); p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'high'}`, { size: '960x540' }); await p.waitForFunction(() => window.capture?.ready); };
await open();
for (const [ch, list] of Object.entries(M)) {
  if (a.only && !new RegExp(a.only).test(ch)) continue;
  if (++n % 8 === 0) await open();
  let best = null;
  for (const [beat, line] of list) {
    const r = await p.evaluate(async ([ch, beat, line]) => {
      const C = window.capture; await C.load(ch, { beat, seed: 1, hud: 'none', plain: true });
      const g = C.g, ok = () => g.line?.id === line; await C.until(ok, 240); if (!ok()) return null;
      await C.seek(0.7, 0.7); await C.V.R.ready?.(); for (let i = 0; i < 3; i++) await C.step(1 / 30);
      const src = document.getElementById('scene'), big = document.createElement('canvas'); big.width = src.width; big.height = src.height; await C.grab(big);
      const c = document.createElement('canvas'); c.width = 480; c.height = 270; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(big, 0, 0, 480, 270);
      const d = x.getImageData(0, 0, 480, 270).data; let s = 0, s2 = 0;
      for (let i = 0; i < d.length; i += 16) { const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; s += l; s2 += l * l; }
      const k = d.length / 16, m = s / k; return { m, sd: Math.sqrt(Math.max(0, s2 / k - m * m)), img: c.toDataURL('image/webp', 0.8) };
    }, [ch, beat, line]).catch(e => { console.log(ch, line, e.message.slice(0, 200)); return null; });
    if (!r) continue;
    r.score = r.sd - Math.max(0, 45 - r.m) * 2 - Math.max(0, r.m - 190) * 2; r.line = line;
    if (a.all) { writeFileSync(join(a.keep, `${ch}_${line}.webp`), Buffer.from(r.img.split(',')[1], 'base64')); continue; }
    if (!best || r.score > best.score) best = r;
    if (r.m > 45 && r.m < 190 && r.sd > 22) break;
  }
  if (a.all) continue;
  if (!best) { console.log('MISSING', ch); continue; }
  writeFileSync(join(a.keep || out, ch + '.webp'), Buffer.from(best.img.split(',')[1], 'base64'));
  console.log(ch, best.line, Math.round(best.m), Math.round(best.sd));
}
await b.close(); srv.close();
