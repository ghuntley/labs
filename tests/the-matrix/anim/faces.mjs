// Close-ups of facial performance.
//   node faces.mjs out.jpg red-pill/greet.2 [--n 12] [--from 0] [--to 2] [--every 0.1] [--frame face|mouth|eyes|bust] [--yaw 20]
//        [--cast neo:casual] [--vs /tmp/old] [--hear] [--w 400] [--cols 6] [--emo angry] [--blink]
//   node faces.mjs out.mp4 red-pill/greet.2          a video with the recorded voice
//   node faces.mjs out.jpg spec.json                 {shapes|play: {...}} as preview/face.js takes them
// Without --every, frames fall on the sounds of the line that show most on the lips; with --beats, on its stressed words.
import { open } from './lib/browser.mjs';
import { track } from './lips/build.mjs';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { resolve, join } from 'node:path';

const A = {}, av = process.argv.slice(2), pos = [];
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !/^--/.test(av[i + 1]) ? av[++i] : true; else pos.push(av[i]);
const [file, what] = pos;
const num = k => (A[k] !== undefined ? +A[k] : undefined);
const other = A.vs && `/__tmp/${A.vs.replace(/^\/tmp\//, '')}/games/the-matrix/`;

export function moments(L, n = 12, from = 0, to = 1e9) {
  const RANK = { M: 5, B: 5, P: 5, F: 4, V: 4, AA: 4, AE: 4, AO: 4, AY: 4, AW: 4, OW: 4, UW: 4, W: 3, IY: 3, EY: 3, SH: 3, CH: 3, JH: 3, TH: 2, L: 2, S: 2 };
  const c = L.p.map(([p, s, d, , , w], i) => {
    const b = p.replace(/\d/, ''), t = Math.max(0, (s + d * (/^(A[WY]|[EO][WY]|OY)$/.test(b) ? 0.35 : 0.5)) * 0.02 - 0.03);
    return { t, i, k: (RANK[b] || 1) + (p.endsWith('1') ? 1 : 0) + Math.min(d, 10) * 0.1, label: `${L.w[w][0]} ${b} ${t.toFixed(2)}` };
  }).filter(o => o.t >= from && o.t <= to);
  const pick = [];
  for (const o of c.slice().sort((x, y) => y.k - x.k)) { if (pick.length >= n) break; if (pick.every(p => Math.abs(p.t - o.t) > 0.07)) pick.push(o); }
  return pick.sort((x, y) => x.t - y.t).map(o => [o.t, o.label]);
}

if (process.argv[1] === import.meta.filename) {
  const b = await open('/tests/the-matrix/anim/preview/face.html');
  const base = { w: num('w'), h: num('h'), cols: num('cols'), frame: A.frame, yaw: num('yaw'), cast: A.cast, emo: A.emo, hear: !!A.hear, noblink: !A.blink, other: A.other,
    at: A.at && A.at.split(',').map(Number), data: A.avert ? {} : { avert: false }, fixed: !!A.fixed };
  for (const k in base) if (base[k] === undefined) delete base[k];
  if (what.endsWith('.json')) {
    const spec = JSON.parse(readFileSync(what, 'utf8')), fn = Object.keys(spec)[0];
    await b.shot(file, fn, { ...base, ...spec[fn] });
  } else {
    const [ch, id] = what.split('/');
    const al = resolve(import.meta.dirname, 'lips/aligned.json.gz');
    const L = existsSync(al) ? JSON.parse(gunzipSync(readFileSync(al)))[ch]?.[id] : null;
    if (file.endsWith('.mp4')) {
      const dir = mkdtempSync('/tmp/mxface-'), [s, d] = await b.pg.evaluate(o => window.P.begin(o), { ...base, ch, id, src: other });
      for (let i = 0; i < (d + 0.5) * 30; i++) writeFileSync(join(dir, `${String(i).padStart(4, '0')}.jpg`), Buffer.from((await b.pg.evaluate(() => window.P.next(30))).split(',')[1], 'base64'));
      const ogg = resolve(import.meta.dirname, `../../../games/the-matrix/assets/audio/voice/${ch}.ogg`);
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', join(dir, '%04d.jpg'), '-ss', String(s + 1 / 30), '-t', String(d), '-i', ogg, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-c:a', 'aac', file]);
      rmSync(dir, { recursive: true }); console.log(file);
    } else {
      const from = num('from') ?? 0, n = num('n') ?? 12;
      const times = A.beats && L ? track(L).beats.map(([f]) => [f * 0.02 + (num('lag') ?? 0.08), (f * 0.02).toFixed(2)]) : A.every || !L ? Array.from({ length: n }, (_, i) => from + i * (num('every') ?? 0.1)) : moments(L, n, from, num('to') ?? 1e9);
      const rows = other ? [{ label: 'before', src: other }, { label: 'after' }] : [{}];
      await b.shot(file, 'play', { cols: Math.min(times.length, 6), ...base, ch, id, times, rows });
    }
  }
  await b.close();
}
