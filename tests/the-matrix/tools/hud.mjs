// Plays chapters without rendering and lays out the real DOM HUD at several screen sizes.
// Reports text that enters the clear middle of the screen (core/layout.js) or leaves the viewport.
//   node tests/the-matrix/tools/hud.mjs [chapter|act|all] [--sizes 390x664t,750x340t] [--crew] [--captions]
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { serve } from './serve.mjs';

const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', 'playwright', '/tmp/pw/node_modules/playwright-core', '/tmp/tools/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
if (!pw) { console.error('playwright-core missing: npm i --prefix /tmp/pw playwright-core'); process.exit(1); }
const av = process.argv.slice(2), flag = k => { const i = av.indexOf('--' + k); return i >= 0 && !!av.splice(i, 1); }, opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av.splice(i, 2)[1]; };
const sizes = opt('sizes', '390x664t,750x340t,390x844t,1280x720'), crew = flag('crew'), captions = flag('captions'), which = (av[0] || 'all').split(',');
const srv = await serve(0);
const gl = existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl'] : ['--enable-unsafe-swiftshader'];
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--ignore-gpu-blocklist', ...gl] });

async function survey({ which, touch, crew, captions }) {
  const T = window.__TRAILER__; await T.load('range', 0, { hud: true, auto: false }); T.touch(touch); T.hud(true);
  const st = document.createElement('style'); st.textContent = '#hud *{animation:none!important;transition:none!important}'; document.head.append(st);
  await document.fonts.ready;
  const { Game, flush } = await import('./core/game.js'), { makeEnv } = await import('./core/headless.js'), { loadChapter } = await import('./core/registry.js');
  const { CHAPTERS } = await import('./core/chapters.js'), { inClear } = await import('./core/layout.js'), { Captions } = await import('./core/captions.js');
  const hud = T.app.hud, dev = T.app.dev, root = document.getElementById('hud');
  hud.overlay = () => {}; hud.instant = false; hud.prefs.captions = captions;
  const found = new Map(); let seen = 0, bad = 0;
  const check = (g, ch) => {
    seen++; const out = [], thumbs = touch && !g.cine, w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      const e = n.parentElement; if (!n.textContent.trim() || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const b of r.getClientRects()) if (b.width && (inClear(innerWidth, innerHeight, b.x, b.y + 3, b.width, b.height - 6, thumbs) || b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1)) { out.push(e.closest('[id]').id); break; }
    }
    if (!out.length) return;
    bad++;
    const on = [...root.querySelectorAll('#hint,#qte,#prompt,#choices,#caption,#sub,#timer,#boss,#banner,#toast,#meter,#vitals,#ammo,#combo')].filter(e => e.getClientRects().length && e.offsetHeight).map(e => e.id).join('+');
    const k = `${[...new Set(out)].join(',')} | ${g.cine ? 'cine ' : g.free ? 'free ' : 'held '}${on}`;
    const f = found.get(k) || { n: 0, at: `${ch.id}/${ch.beats[g.beat].id}@${g.beatT.toFixed(0)}` }; f.n++; found.set(k, f);
  };
  for (const [i, c] of CHAPTERS.entries()) {
    if (!which.includes('all') && !which.includes(c.id) && !which.includes(c.act)) continue;
    const ch = await loadChapter(c.id), pack = (await (await fetch(`assets/audio/voice/${c.id}.json`)).json().catch(() => ({}))).lines || {};
    const g = new Game(makeEnv({ voice: (k, id) => pack[id]?.[1] || 0 }), { headless: true, auto: true, quiet: true, hints: true, assist: true });
    g.aspect = innerWidth / innerHeight; dev.g = g; hud.reset(); hud.g = g;
    const cap = new Captions(), x = { where: `${i + 1} · ${c.title}`, ...(crew ? { charge: 0.5, crew: [{ here: true, text: 'Op-1234 · here' }] } : {}) };
    const draw = dt => { g.input.device = touch ? 'touch' : 'keys'; x.caption = cap.text; hud.update(g, dt, x); check(g, ch); };
    g.tap = e => { if (e.type === 'sfx' && captions) cap.hear(g, e.name, e.o); if (e.type === 'choices') draw(0); };
    await g.start(ch);
    let last = '', n = 0, owed = 0;
    while (g.state === 'play' && g.beatT < 600) {
      g.step(1 / 30); await flush(); cap.update(1 / 30); owed += 1 / 30;
      const u = g.ui, h = g.combat?.hud;
      const sig = [g.cine, g.free, u.objective, u.hint, u.sub?.text, u.qte?.label, u.prompt?.label, u.banner?.title, !!u.timer, !!u.meter, !!u.boss, u.toast?.text, u.caption, cap.text, !!u.activity, u.touch?.length, h?.weapon, h?.hint, h?.combo >= 3, !!u.marker].join('|');
      if (sig !== last || ++n % 30 === 0) { last = sig; draw(owed); owed = 0; }
    }
  }
  return { seen, bad, found: [...found].sort((a, b) => b[1].n - a[1].n) };
}

let total = 0;
for (const v of sizes.split(',')) {
  const [width, height] = v.replace('t', '').split('x').map(Number), page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?trailer=1&q=min`);
  await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 180000 });
  const r = await page.evaluate(survey, { which, touch: v.endsWith('t'), crew, captions });
  console.log(`${v}: ${r.bad} of ${r.seen} layouts out of place`); total += r.bad;
  for (const [k, f] of r.found.slice(0, 40)) console.log(`  ${String(f.n).padStart(4)}  ${k}  e.g. ${f.at}`);
  await page.close();
}
await browser.close(); srv.close(); process.exit(total ? 1 : 0);
