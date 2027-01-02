// Contact sheets of moves.
// node tests/shrek-2/anim/shoot.mjs <ref[,ref]> <move[,move]> <out.jpg> [--u 0.2,0.5] [--cols 6] [--size 300] [--o '{"held":"sword","yaw":90}']
// or: node tests/shrek-2/anim/shoot.mjs --cells cells.json <out.jpg>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from '../tools/serve.mjs';
import { playwright, glArgs, args } from '../tools/browser.mjs';
import { MOVES } from '../../../games/shrek-2/core/ids.js';

const A = args(); let cells, out;
if (A.cells) { cells = JSON.parse(readFileSync(A.cells, 'utf8')); out = A._[0]; }
else {
  const [refs, moves, o] = A._; out = o; const extra = A.o ? JSON.parse(A.o) : {};
  cells = refs.split(',').flatMap(ref => moves.split(',').flatMap(move => {
    const m = MOVES[move], us = A.u ? String(A.u).split(',').map(Number) : [m?.loop ? 0.5 : m?.hits?.length ? +(m.hits[0] / m.dur).toFixed(2) : m?.hold ? 1 : 0.5];
    return us.map(u => ({ ref, move, u, ...extra }));
  }));
}
const size = +(A.size || 300), srv = await serve(0);
const browser = await playwright().chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: glArgs() });
const page = await browser.newPage({ viewport: { width: size, height: size } });
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${m.type()}]`, m.text().slice(0, 1500)); });
page.on('pageerror', e => console.log('[pageerror]', e.stack || e));
await page.goto(`http://127.0.0.1:${srv.address().port}/tests/shrek-2/anim/review.html?w=${size}&h=${size}`);
await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
const url = await page.evaluate(([c, n]) => window.sheet(c, n), [cells, +(A.cols || 6)]);
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
await browser.close(); srv.close(); console.log(out);
