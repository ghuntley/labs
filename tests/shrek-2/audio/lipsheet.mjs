// Draws lip sync tracks over their waveform, with a sketch of the mouth along the way.
//   node tests/shrek-2/audio/lipsheet.mjs out.jpg chapter/line [chapter/line ...] [--before dir-of-older-json [--runtime older/lips.js]]
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { playwright, args } from '../tools/browser.mjs';
import { LINES } from '../../../games/shrek-2/audio/lines.js';
import * as opus from '../../../games/shrek-2/audio/opus.js';
import * as now from '../../../games/shrek-2/audio/lips.js';

const A = args(), [out, ...ids] = A._, DIR = join(import.meta.dirname, '../../../games/shrek-2/assets/audio/voice');
await opus.ready();
const { VISEMES } = now, then = A.runtime ? await import(pathToFileURL(resolve(A.runtime))) : now;
const curve = (raw, { unpack, sample }) => {
  const T = unpack(raw), n = Math.ceil(T.open.length / 25 * 100), w = [], s = [], o = [], v = [];
  for (let i = 0; i < n; i++) { const m = sample(T, i / 100); w.push(VISEMES.map(k => +m.visemes[k].toFixed(3))); s.push(m.stress); o.push(m.open); v.push(m.viseme); }
  return { w, s, o, v, words: T.words, beats: T.beats, rich: raw.length > 4 };
};
const rows = ids.map(k => {
  const [ch, id] = k.split('/'), x = opus.decode(opus.parse(readFileSync(join(DIR, `${ch}.ogg`))), 24000, ...LINES[ch][id]).data[0], wave = [];
  for (let i = 0; i < x.length; i += 120) { let m = 0; for (let j = i; j < i + 120 && j < x.length; j++) m = Math.max(m, Math.abs(x[j])); wave.push(+m.toFixed(3)); }
  const read = (d, lib) => curve(JSON.parse(readFileSync(join(d, `${ch}.json`), 'utf8'))[id], lib);
  return { k, wave, tracks: [...(A.before ? [['before', read(A.before, then)]] : []), ['after', read(DIR, now)]] };
});

function draw({ rows, VISEMES }) {
  const COL = { A: '#e5484d', E: '#f5a524', I: '#e8d44d', O: '#46a758', U: '#12a594', M: '#8e8c99', F: '#8e4ec6', L: '#0090ff', S: '#7ce2fe', C: '#d6409f', T: '#ff8b3e', R: '#a18072', W: '#3e63dd' };
  // width, height, rounding, teeth, tongue up, tongue out, bite
  const SH = { A: [30, 26, 0, 0.3, 0, 0, 0], E: [34, 14, 0, 0.7, 0, 0, 0], I: [37, 8, 0, 1, 0, 0, 0], O: [19, 21, 1, 0, 0, 0, 0], U: [11, 10, 1, 0, 0, 0, 0], M: [28, 0, 0, 0, 0, 0, 0], F: [28, 5, 0, 1, 0, 0, 1],
    L: [29, 14, 0, 0.5, 1, 0, 0], S: [33, 6, 0, 1, 0, 0, 0], C: [20, 11, 0.6, 1, 0, 0, 0], T: [29, 10, 0, 0.6, 0, 1, 0], R: [20, 11, 0.6, 0.3, 0, 0, 0], W: [8, 8, 1, 0, 0, 0, 0] };
  const W = 1600, X0 = 90, PW = W - X0 - 20, TH = 250, H = rows.reduce((h, r) => h + 90 + r.tracks.length * TH, 40);
  const c = document.createElement('canvas'); c.width = W; c.height = H; document.body.style.margin = 0; document.body.append(c);
  const g = c.getContext('2d'); g.fillStyle = '#16161a'; g.fillRect(0, 0, W, H); g.font = '13px sans-serif';
  VISEMES.forEach((k, i) => { g.fillStyle = COL[k]; g.fillRect(X0 + i * 60, 12, 14, 14); g.fillStyle = '#ddd'; g.fillText(k, X0 + i * 60 + 20, 24); });
  g.fillStyle = '#fff'; g.fillText('white line: stress', X0 + 800, 24);
  const mouth = (x, y, w) => {
    const p = [27, 1, 0, 0, 0, 0, 0], sum = w.reduce((a, b) => a + b, 0);
    for (let j = 0; j < 7; j++) p[j] *= 1 - Math.min(1, sum);
    w.forEach((q, i) => SH[VISEMES[i]].forEach((v, j) => { p[j] += v * q; }));
    const [mw, mh, r, teeth, up, tout, bite] = p, k = 0.55 + 0.45 * r;
    g.fillStyle = '#c9a27e'; g.fillRect(x - 46, y - 36, 92, 72);
    const path = () => { g.beginPath(); g.moveTo(x - mw, y); g.bezierCurveTo(x - mw * k, y - mh * 1.3, x + mw * k, y - mh * 1.3, x + mw, y); g.bezierCurveTo(x + mw * k, y + mh * 1.3, x - mw * k, y + mh * 1.3, x - mw, y); };
    path(); g.fillStyle = '#3a0d12'; g.fill(); g.save(); path(); g.clip();
    g.fillStyle = '#f4efe6'; g.fillRect(x - mw, y - mh, mw * 2, mh * (0.5 + teeth) + bite * 6); g.fillRect(x - mw, y + mh * (1 - teeth * 0.9), mw * 2, mh);
    g.fillStyle = '#c8505e'; g.beginPath(); g.ellipse(x, y + mh * (0.8 - up * 1.1), mw * 0.5, mh * 0.6 + 1, 0, 0, 7); g.fill(); g.restore();
    path(); g.strokeStyle = '#9c4a44'; g.lineWidth = 5 + r * 4; g.stroke(); g.lineWidth = 1;
    if (tout > 0.15) { g.fillStyle = '#d8606e'; g.beginPath(); g.ellipse(x, y + 2, 12 * tout, 6 * tout, 0, 0, 7); g.fill(); }
  };
  let y = 40;
  for (const r of rows) {
    const dur = r.wave.length / 200, X = t => X0 + t / dur * PW;
    g.fillStyle = '#fff'; g.font = 'bold 15px sans-serif'; g.fillText(`${r.k}   ${r.tracks.at(-1)[1].words.map(w => w[1]).join(' ')}`, 10, y + 16); g.font = '13px sans-serif';
    g.fillStyle = '#6b7a8f'; r.wave.forEach((m, i) => g.fillRect(X(i / 200), y + 55 - m * 32, Math.max(1, PW / r.wave.length), m * 64)); y += 90;
    for (const [name, T] of r.tracks) {
      g.fillStyle = '#ddd'; g.fillText(name, 10, y + 60);
      const ws = T.rich ? T.w : T.v.map((v, i) => VISEMES.map(k => (k === v ? (v === 'M' || v === 'F' ? (T.o[i] > 0.01 || T.o[i - 3] > 0.05 ? 1 : 0) : Math.min(1, T.o[i] * 1.3)) : 0)));
      ws.forEach((w, i) => { let b = y + 120; w.forEach((q, j) => { if (q <= 0) return; g.fillStyle = COL[VISEMES[j]]; g.fillRect(X(i / 100), b - q * 95, PW / 100 / dur + 0.6, q * 95); b -= q * 95; }); });
      if (T.rich) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); T.s.forEach((s, i) => g.lineTo(X(i / 100), y + 120 - s * 95)); g.stroke(); g.lineWidth = 1; }
      T.words.forEach(([t, w], i) => { g.fillStyle = '#aaa'; g.fillRect(X(t), y + 14, 1, 110); g.fillStyle = '#eee'; g.fillText(w, X(t) + 3, y + 12 + (i % 2) * 11); });
      const n = Math.floor(PW / 100);
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * dur; mouth(X(t), y + 180, ws[Math.min(ws.length - 1, Math.round(t * 100))]); g.fillStyle = '#888'; g.fillText(t.toFixed(2), X(t) - 12, y + 232); }
      y += TH;
    }
  }
}
const browser = await playwright().chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome' });
const page = await browser.newPage({ viewport: { width: 1600, height: 800 } });
await page.evaluate(draw, { rows, VISEMES });
writeFileSync(out, await page.locator('canvas').screenshot({ type: 'jpeg', quality: 85 }));
await browser.close();
