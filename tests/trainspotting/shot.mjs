// Screenshots without a GPU. Needs playwright-core (npm i playwright-core in any folder on NODE_PATH or PLAYWRIGHT=<path to its index.mjs>).
//   node tests/trainspotting/shot.mjs out.png "set=swanney&look=day" [--q medium] [--size 1280x720] [--cam x,y,z,ax,ay,az,fov] [--wait 1]
//   node tests/trainspotting/shot.mjs out.png "ch=chase&s=0" --skip 12      (runs the autopilot for 12 s first)
//   Several shots: --batch file.json  with [{ out, query, cam, skip, wait, eval }]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { serve } from './serve.mjs';
const req = createRequire(import.meta.url);
async function pw() {
  for (const p of [process.env.PLAYWRIGHT, 'playwright-core', 'playwright', '/tmp/pw/node_modules/playwright-core/index.mjs', `${process.env.HOME}/work/node_modules/playwright-core/index.mjs`].filter(Boolean)) {
    try { return await import(p.startsWith('/') ? p : req.resolve(p, { paths: [process.cwd(), ...(process.env.NODE_PATH || '').split(':')] })); } catch { /* next */ }
  }
  throw new Error('Install playwright-core: mkdir -p /tmp/pw && cd /tmp/pw && npm i playwright-core');
}
const PW = await pw(), chromium = PW.chromium || PW.default.chromium;
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const [w, h] = opt('size', '1280x720').split('x').map(Number), q = opt('q', 'medium');
const jobs = opt('batch') ? JSON.parse(fs.readFileSync(opt('batch'), 'utf8')) : [{ out: args[0], query: args[1] || '', cam: opt('cam'), skip: +opt('skip', 0), wait: +opt('wait', 0.5), eval: opt('eval') }];
const exe = [process.env.CHROME, '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => p && fs.existsSync(p));
const srv = await serve(0), port = srv.address().port;
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage({ viewport: { width: w, height: h } }); page.setDefaultTimeout(240000);
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall|GL Driver|swiftshader|Automatic fallback|status of 404/i.test(m.text())) console.log('console:', m.text().slice(0, 1500)); });
page.on('pageerror', e => console.log('PAGE ERROR', e.stack || e.message));
page.on('response', r => { if (r.status() >= 400 && !/realtime|favicon/.test(r.url())) console.log('HTTP', r.status(), r.url()); });
await page.goto(`http://localhost:${port}/games/trainspotting/?trailer=1&q=${q}&size=${w}x${h}`);
await page.waitForFunction(() => window.trailer?.ready);
for (const j of jobs) {
  const t = Date.now();
  const info = await page.evaluate(async j => {
    const tr = window.trailer, api = tr.api, P = new URLSearchParams(j.query);
    const { chapter, scene } = await import('./js/core/script.js'); const { layout } = await import('./js/core/layouts.js');
    document.body.classList.toggle('clean', P.has('clean') || P.has('set') && !P.has('game'));
    let g;
    if (P.has('set') || P.has('game')) {
      const gm = P.get('game'), set = P.get('set') || (await import('./js/play/index.js')).HOME[gm] || 'volley', L = await layout(set), o = JSON.parse(P.get('o') || '{}'), cast = {};
      (P.get('cast') || '').split(',').filter(Boolean).forEach((m, i) => { const [mm, at, an] = m.split(':'); cast[mm.split('_')[0] + (cast[mm.split('_')[0]] ? i : '')] = [mm, at || (L.a['s' + i] ? 's' + i : 'mid2'), an || P.get('anim') || 'idle']; });
      const ch = chapter({ id: 'dev', scenes: [scene({ id: 'dev', set, cast, tags: (P.get('tags') || '').split(',').filter(Boolean), look: P.get('look') || 'day', inside: P.get('inside') || undefined, weather: P.get('weather') || undefined,
        me: [P.get('me') || 'renton', P.get('at') || 'start', 'idle', { hidden: P.has('nome') }], *run(g) { if (gm) yield g.play(gm, { goal: gm, ...o }); yield () => false; } })] });
      let go; g = new api.Director(ch, { load: (s, f) => { go = f; }, on: (e, x) => api.stage.handle(e, x) }, { games: api.GAMES, layouts: { [set]: L } });
      g.start(0); await api.stage.load(g); api.stage.fadeIn = 0; api.hud.clear(); document.getElementById('hud').hidden = false; go();
      for (let t = 0; t < (j.skip || 0); t += 1 / 30) { g.update(1 / 30, api.autopilot(g)); if (g.mode === 'fail') g.retry(); }
      tr.frame = (dt, cam) => { api.stage.cine = cam || null; g.update(dt, api.autopilot(g)); api.stage.update(dt); api.draw(dt); api.hud.update(g, dt, { voiced: true, controls: g.game?.controls, stage: api.stage }); };
    } else { tr.frame0 ||= tr.frame; tr.frame = tr.frame0; const s = P.get('s') || '0'; g = await tr.load(P.get('ch') || '1', isNaN(+s) ? s : +s, j.skip || 0); }
    window.G = g;
    if (j.eval) await (0, eval)(`(async (g, api) => { ${j.eval} })`)(g, api);
    let cam = null;
    if (j.cam) { const c = String(j.cam).split(',').map(Number), V = api.view.cam.position.constructor; cam = () => ({ pos: new V(c[0], c[1], c[2]), at: new V(c[3], c[4], c[5]), fov: c[6] || 55 }); }
    for (let t = 0; t < (j.wait ?? 0.5); t += 1 / 30) { g.update(1 / 30, api.autopilot(g, { talk: true })); api.stage.cine = cam; api.stage.update(1 / 30); }
    await new Promise(r => setTimeout(r, 300));
    tr.frame(1 / 30, cam); tr.frame(1 / 30, cam);
    const i = api.view.r.info.render; return `${g.sc.set}/${g.sc.id} ${g.game?.name || g.mode} calls=${i.calls} tris=${i.triangles}`;
  }, j).catch(e => 'ERROR ' + e.message);
  await page.screenshot({ path: j.out, timeout: 240000 });
  console.log(j.out, info, `${((Date.now() - t) / 1000).toFixed(1)}s`);
}
await b.close(); srv.close();
