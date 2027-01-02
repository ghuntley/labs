// Looks at the cast inside real scenes, several in one browser session.
//   node tests/the-hangover/people/scenes.mjs [--only name,name] [--q medium] [--out /tmp/cast-shots] [--list file.json]
// Each entry: { name, ch, scene, at, place, variant, cast, cam: [x,y,z,lx,ly,lz,fov], on: [actor, right, up, fwd, lookUp, lookFwd, fov], eval }
import { mkdirSync, readFileSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/chrome.mjs';

const LIST = [
  { name: 'alan', ch: 'fitting', scene: 1, at: 6 },
  { name: 'lockup', ch: 'lockup', scene: 3, at: 6 },
  { name: 'table', ch: 'lockup', scene: 3, at: 6, on: ['phil', 1.3, 1.5, 1.5, 0.8, 0.3, 50] },
  { name: 'cruiser', ch: 'cruiser', scene: 3, at: 6 },
  { name: 'wheel', ch: 'cruiser', scene: 3, at: 6, on: ['phil', 0.75, 0.85, 0.15, 0.65, 0.3, 60] },
  { name: 'roof', ch: 'rooftop', scene: 3, at: 6 },
  { name: 'wedding', ch: 'wedding', scene: 3, at: 6 },
  { name: 'vows', ch: 'wedding', scene: 0, at: 8 },
  { name: 'family', ch: 'wedding', scene: 1, at: 6 },
  { name: 'cold', ch: 'cold-open', scene: 0, at: 6 },
  { name: 'school', ch: 'pickup', scene: 0, at: 6 },
  { name: 'lobby', ch: 'check-in', scene: 1, at: 6 },
  { name: 'hospital', ch: 'hospital', scene: 0, at: 8 },
  { name: 'chapel', ch: 'chapel', scene: 1, at: 8 },
  { name: 'jade', ch: 'jade', scene: 1, at: 8 },
  { name: 'trunk', ch: 'trunk', scene: 2, at: 8 },
  { name: 'chow', ch: 'trunk', scene: 3, at: 4, on: ['chow', 1.2, 1.4, 3.2, 0.9, 0, 45] },
  { name: 'carrier', ch: 'clues', scene: 0, at: 6, on: ['alan', 0.9, 1.5, 1.3, 1.2, 0.2, 50] },
  { name: 'champ', ch: 'champ', scene: 1, at: 8 },
  { name: 'blackjack', ch: 'blackjack', scene: 0, at: 8 },
  { name: 'exchange', ch: 'exchange', scene: 1, at: 8 },
  { name: 'garden', place: 'hom-garden', variant: 'vows', cast: 'tracy:bride', cam: [1.5, 1.9, -5, 3.5, 0.8, 2, 55] },
  { name: 'party', place: 'hom-garden', variant: 'party', cast: 'phil:tux', cam: [30, 2.4, 14, 30, 1, 2, 60] },
  { name: 'casino', place: 'casino', cast: 'stu:gambler', cam: [4, 2.2, 12, -6, 0.8, 4, 60] },
  { name: 'pool', place: 'mor-pool', cast: 'phil', cam: [0, 2, 5, -3, 0.8, -3, 60] },
  { name: 'strip', place: 'strip', cast: 'phil', cam: [13, 1.8, -10, 18, 1.2, -30, 55] },
  { name: 'hall', place: 'lobby', cast: 'phil:day', cam: [0, 2.2, 11, 0, 1, 0, 60] },
];

const A = {}; const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) A[argv[i].slice(2)] = argv[++i];
const out = A.out || '/tmp/cast-shots'; mkdirSync(out, { recursive: true });
let list = A.list ? JSON.parse(readFileSync(A.list, 'utf8')) : LIST;
if (A.only) list = list.filter(s => A.only.split(',').includes(s.name));
const [w, h] = (A.size || '960x540').split('x').map(Number);
const server = await serve(0), browser = await launch(); let code = 0;
try {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', e => { console.log('page error:', e.message); code = 1; });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type() + ':', m.text().slice(0, 800)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/games/the-hangover/?capture&q=${A.q || 'medium'}`);
  const died = new Promise((_, no) => page.on('console', m => { if (/SyntaxError|does not provide an export/.test(m.text())) no(new Error(m.text())); }));
  await Promise.race([died, page.waitForFunction(() => window.__capture?.ready, null, { timeout: 180000 })]);
  for (const s of list) {
    try {
      const st = await page.evaluate(async s => {
        const c = window.__capture; c.camera(null);
        if (s.ch) await c.open(s.ch, { scene: s.scene || 0 }); else await c.sandbox({ place: s.place, variant: s.variant || '', cast: s.cast || 'phil' });
        if (s.cam) c.camera(s.cam.slice(0, 3), s.cam.slice(3, 6), s.cam[6] || 45);
        if (s.at > 0.6) await c.skipTo(s.at - 0.6);
        if (s.on) { const [id, x, y, z, ly, lz = 0, fov = 45] = s.on; c.camera(g => { const a = g.find(id), pos = a.at(x, y, z), look = a.at(0, ly, lz); return { pos, look, fov, roll: 0, blur: 0, focus: Math.hypot(x, y - ly, z - lz), jolt: [0, 0, 0] }; }); }
        if (s.eval) new Function('g', 'view', 'c', s.eval)(c.g, c.view, c);
        await c.warm(0.6); await c.settle();
        const st = await c.step(1 / 30, 4);
        return { place: st.place, line: st.line, faults: st.faults, error: st.error, figs: c.view.figs.size, ...c.view.R.stats() };
      }, s);
      await page.screenshot({ path: `${out}/s-${s.name}.jpg`, type: 'jpeg', quality: 85, timeout: 180000 });
      console.log(s.name, JSON.stringify(st));
      if (st.error || st.faults.length) code = 1;
    } catch (e) { console.log(s.name, 'failed', e.message); code = 1; }
  }
} finally { await browser.close(); server.close(); }
process.exit(code);
