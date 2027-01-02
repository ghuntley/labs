// Review sheets of crowds in the studio.
// node tests/shrek-2/folk/crowd/shoot.mjs <kind> <out.jpg> [--lineup] [--clips idle,walk,..] [--moods idle,cheer] [--lod 0] [--n 8] [--yaw 20] [--d 8] [--y 1] [--t 1.3] [--only 0,1] [--noprops] [--wh 960x540]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from '../../tools/serve.mjs';
import { playwright, glArgs, args } from '../../tools/browser.mjs';
const sharp = createRequire('/tmp/pw/')('sharp');
const A = args(), [kind = 'town', out = '/tmp/crowd.jpg'] = A._;
const [W, H] = (A.wh || '960x540').split('x').map(Number);
const srv = await serve(0);
const browser = await playwright().chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: glArgs() });
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${m.type()}]`, m.text().slice(0, 2500)); });
page.on('pageerror', e => console.log('[pageerror]', e.stack || e));
await page.goto(`http://127.0.0.1:${srv.address().port}/tests/shrek-2/folk/studio.html?level=${A.level ?? 3}`);
await page.waitForFunction(() => window.S?.ready, null, { timeout: 60000 });
const jobs = [];
const list = (A.clips || A.moods || 'idle').split(','), yaws = String(A.yaw ?? 15).split(',').map(Number), times = String(A.t ?? 1.3).split(',').map(Number);
const lods = A.lod !== undefined ? String(A.lod).split(',').map(Number) : [undefined];
for (const m of list) for (const yaw of yaws) for (const t of times) for (const lod of lods) jobs.push({ m, yaw, t, lod });
const tiles = [];
for (const j of jobs) {
  const r = await page.evaluate(async ({ kind, j, A }) => {
    const n = +(A.n || 8), gap = +(A.gap || 1.1), o = { kind, seed: +(A.seed || 5), exact: !!A.lineup, lineup: !!A.lineup, lod: j.lod };
    if (A.clips) { o.clip = j.m; o.phase = +(A.phase || 0); } else o.mood = j.m;
    if (A.only) o.only = String(A.only).split(',').map(Number);
    if (A.noprops) o.props = false;
    if (A.prop) o.prop = A.prop;
    if (A.o) Object.assign(o, JSON.parse(A.o));
    o.area = A.area ? A.area.split(',').map(Number) : [-4, -2.5, 4, 2.5]; if (!A.noface) o.face = 0;
    const c = await S.people(n, o, 0);
    if (A.lineup) for (let i = 0; i < n; i++) c.set(i, [(i - (n - 1) / 2) * gap, 0, 0], 0);
    for (let i = 0; i < Math.round(j.t * 30); i++) c.update(1 / 30);
    c.update(0);
    const small = kind === 'elves' || kind === 'workers';
    S.cam({ at: [+(A.x || 0), +(A.y || (small ? 0.65 : 0.95)), 0], d: +(A.d || (A.lineup ? Math.max(small ? 3 : 4.2, (n * gap + 0.4) / (innerWidth / innerHeight) / 0.536) : 9)) }, j.yaw, +(A.pitch || 0.08));
    const url = S.shot(); return { url, stats: S.cast.crowds.stats() };
  }, { kind, j, A });
  console.log(j.m, JSON.stringify(r.stats));
  const label = `${kind} ${j.m} ${j.yaw}° t=${j.t}${j.lod !== undefined ? ' lod' + j.lod : ''}`;
  tiles.push(await sharp(Buffer.from(r.url.split(',')[1], 'base64')).composite([{ input: Buffer.from(`<svg width="${W}" height="24"><text x="6" y="17" font-size="15" font-family="sans-serif" fill="#fff">${label}</text></svg>`), top: 0, left: 0 }]).png().toBuffer());
}
await browser.close(); srv.close();
const cols = +(A.cols || Math.min(tiles.length, 2));
mkdirSync(dirname(out), { recursive: true });
await sharp({ create: { width: W * cols, height: H * Math.ceil(tiles.length / cols), channels: 3, background: '#222' } }).composite(tiles.map((t, i) => ({ input: t, left: (i % cols) * W, top: Math.floor(i / cols) * H }))).jpeg({ quality: 88 }).toFile(out);
console.log(out);
