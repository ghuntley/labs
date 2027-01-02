// A browser kept open for quick look development.
//   node tests/the-hangover/morning/studio.mjs serve [--q high] [--size 960x540] [--port 8477]
//   node tests/the-hangover/morning/studio.mjs open 'ch=wake-up&scene=2&line=roar.1&at=0.8'   or 'place=villa&variant=wrecked&cast=phil'
//   node tests/the-hangover/morning/studio.mjs shot out.jpg [x,y,z,lx,ly,lz,fov,blur] ['js over (g, V, c, R)']
//   node tests/the-hangover/morning/studio.mjs eval 'js'        returns JSON
//   node tests/the-hangover/morning/studio.mjs batch list.json outdir     [{ name, open, cam, js, adv }]
//   node tests/the-hangover/morning/studio.mjs reload | adv 0.5 | quit
import http from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const args = process.argv.slice(2), opt = (f, d) => { const i = args.indexOf('--' + f); return i < 0 ? d : args.splice(i, 2)[1]; };
const port = +opt('port', process.env.STUDIO || 8477), cmd = args.shift();

if (cmd !== 'serve') {
  const call = async body => {
    const j = await new Promise((ok, no) => {
      const r = http.request({ host: '127.0.0.1', port, method: 'POST', agent: false }, res => { let b = ''; res.on('data', d => (b += d)); res.on('end', () => ok(JSON.parse(b))); });
      r.on('error', no); r.end(JSON.stringify(body));
    }); if (j.error) { console.error(j.error); process.exitCode = 1; } else console.log(typeof j.out === 'string' ? j.out : JSON.stringify(j.out));
    if (j.logs?.length) console.log(j.logs.join('\n'));
    return j;
  };
  const cam = s => (s && /^-?[\d.]+,/.test(s) ? s.split(',').map(Number) : null);
  if (cmd === 'open') await call({ cmd, q: args[0] });
  else if (cmd === 'shot') await call({ cmd, out: args[0], cam: cam(args[1]), js: cam(args[1]) ? args[2] : args[1] });
  else if (cmd === 'eval') await call({ cmd, js: args[0] });
  else if (cmd === 'adv') await call({ cmd, sec: +args[0] });
  else if (cmd === 'batch') {
    mkdirSync(args[1], { recursive: true });
    for (const s of JSON.parse(readFileSync(args[0], 'utf8'))) {
      if (s.open) await call({ cmd: 'open', q: s.open });
      if (s.adv) await call({ cmd: 'adv', sec: s.adv });
      await call({ cmd: 'shot', out: `${args[1]}/${s.name}.jpg`, cam: s.cam, js: s.js });
    }
  } else await call({ cmd });
  process.exit();
}

const { serve } = await import('../tools/serve.mjs');
const { launch } = await import('../tools/chrome.mjs');
const q = opt('q', 'high'), [w, h] = opt('size', '960x540').split('x').map(Number), settle = +opt('settle', 2);
const server = await serve(0), browser = await launch();
let page, logs = [], last = '';
async function boot() {
  await page?.close().catch(() => {});
  page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ` + m.text().slice(0, 700)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/games/the-hangover/?capture&q=${q}`);
  await page.waitForFunction(() => window.__capture?.ready, null, { timeout: 240000 });
}
const run = js => page.evaluate(js => new Function('g', 'V', 'c', 'R', `return (async () => { ${js} })()`)(window.__capture.g, window.__capture.view, window.__capture, window.__capture.view.R), js);
async function open(qs) {
  last = qs;
  return page.evaluate(async qs => {
    const c = window.__capture, p = new URLSearchParams(qs);
    c.camera(null); c.frozen = false; c.view.faults.length = 0;
    if (p.get('ch')) await c.open(p.get('ch'), { scene: +(p.get('scene') || 0), seed: 7, hud: false }); else await c.sandbox(qs, { seed: 7, hud: false });
    const g = c.g, k = g.index, gone = () => g.index !== k || g.state !== 'play';
    const line = p.get('line'), until = p.get('until'), clip = p.get('clip');
    const f = line ? () => g.line?.id === line : until ? new Function('g', `return !!(${until})`) : clip ? () => [...g.actors.values()].some(a => a.act?.clip === clip) : p.has('play') ? () => !g.cine && !g.loading && g.jobs.some(j => j.bot) : null;
    if (f && !f(g)) await c.skipTo(400, () => f(g) || gone());
    const at = +(p.get('at') ?? (f ? 0.8 : 1)), live = Math.min(at, 1);
    if (at > live) await c.skipTo(at - live, gone);
    if (p.has('play')) { g.auto = false; g.input.clear(); }
    c.frozen = true; await c.warm(0.1); await c.settle(); await c.warm(0.5); await c.settle();
    c.frozen = false; if (live > 0) await c.warm(live); await c.settle(); c.frozen = true;
    return `${g.placeId} t=${g.clock.toFixed(1)} line=${g.line?.id} fov=${g.cam.fov.toFixed(0)} cov=${g.cam.shotNow?.cov || ''}`;
  }, qs);
}
await boot();
http.createServer((req, res) => {
  let b = ''; req.on('data', d => (b += d)); req.on('end', async () => {
    if (!b) return res.end('{}'); const m = JSON.parse(b), r = {};
    try {
      if (m.cmd === 'open') r.out = await open(m.q);
      else if (m.cmd === 'reload') { await boot(); r.out = last ? await open(last) : 'ok'; }
      else if (m.cmd === 'eval') r.out = await run(m.js);
      else if (m.cmd === 'adv') r.out = await page.evaluate(async s => { const c = window.__capture; c.frozen = false; await c.warm(s); await c.settle(); c.frozen = true; return c.g.line?.id; }, m.sec);
      else if (m.cmd === 'shot') {
        if (m.js) await run(m.js);
        const o = await page.evaluate(async ({ cam, settle }) => {
          const c = window.__capture, g = c.g;
          if (cam) c.camera(cam.slice(0, 3), cam.slice(3, 6), cam[6] || 40, cam[7] || 0); else if (c.locked) { c.camera(null); g.cam.update(0); }
          c.locked = !!cam; g.cam.cuts++;
          await c.warm(0.1); await c.settle(); g.fx.fade = 0; g.fx.flash = 0;
          await c.still(settle);
          const cv = document.getElementById('game'), x = document.createElement('canvas'); x.width = cv.width; x.height = cv.height; x.getContext('2d').drawImage(cv, 0, 0);
          const s = c.state(); return { img: x.toDataURL('image/jpeg', 0.9), info: `${s.stats.calls} calls ${Math.round(s.stats.tris / 1000)}k tris ${s.faults.join(';')} ${s.error || ''}` };
        }, { cam: m.cam, settle });
        writeFileSync(m.out, Buffer.from(o.img.split(',')[1], 'base64')); r.out = `${m.out} ${o.info}`;
      } else if (m.cmd === 'quit') { res.end('{"out":"bye"}'); await browser.close(); process.exit(0); }
    } catch (e) { r.error = String(e.message).slice(0, 1500); }
    r.logs = [...new Set(logs)].slice(0, 12); logs = [];
    res.end(JSON.stringify(r));
  });
}).listen(port, '127.0.0.1', () => console.log('studio ready'));
