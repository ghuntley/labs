// Plays through every kind of screen on phone, tablet and desktop viewports and checks
// that controls are reachable and that no text sits in the middle of the gameplay screen.
// ENGINE=webkit runs Safari's engine (needs `playwright-core install webkit`).
// ONLY=iphone,tablet picks devices. SHOTS=dir saves screenshots.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { hudText, inMiddle } from './layout.mjs';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.AZAD_URL ?? 'http://localhost:8766/games/azad/';
const engine = process.env.ENGINE || 'chromium', q = process.env.Q || 'min';
const browser = engine === 'webkit' ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const like = (name, w, h) => { const { defaultBrowserType, ...d } = pw.devices[name]; return { ...d, viewport: { width: w, height: h }, deviceScaleFactor: 1 }; };
const DEVICES = {
  iphone: like('iPhone 14', 390, 664), 'iphone-wide': like('iPhone 14 landscape', 750, 340),
  android: like('Pixel 7', 412, 839), 'android-small': like('Galaxy S9+', 360, 640), 'android-wide': like('Pixel 7 landscape', 863, 360),
  tablet: like('iPad (gen 7)', 810, 1080), 'tablet-wide': like('iPad (gen 7) landscape', 1080, 810),
  desktop: { viewport: { width: 1280, height: 720 } }, laptop: { viewport: { width: 1024, height: 600 } },
};
const errors = [], faults = [];
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);

async function run(name, opts) {
  const touch = !!opts.hasTouch, ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|GL Driver|Automatic fallback|AudioContext|preload/.test(m.text())) errors.push(`${name}: ${m.text().slice(0, 400)}`); });
  await p.goto(`${url}?quick=1&manual&talk&q=${q}`);
  await p.waitForSelector('#m-continue');
  await p.addStyleTag({ content: '*{animation:none!important;transition:none!important}#banner.on{opacity:1}' });
  await ev(p, () => { AZAD.prefs.auto = false; AZAD.prefs.speed = 4; });
  const tap = sel => (touch ? p.tap(sel) : p.click(sel));
  const fault = (what, msg) => faults.push(`${name} ${what}: ${msg}`);

  const check = async (what, need = []) => {
    await p.waitForTimeout(120);
    const bad = (await ev(p, hudText)).filter(b => inMiddle(b));
    if (bad.length) fault(what, `text in the middle: ${[...new Set(bad.map(b => b.id))].join(', ')} "${bad[0].text}"`);
    const lost = await ev(p, need => {
      const out = [], W = innerWidth, H = innerHeight;
      const seen = e => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return r.width > 0 && x > 0 && y > 0 && x < W && y < H && e.contains(document.elementFromPoint(x, y)); };
      for (const e of document.querySelectorAll('#tools button, #acts button, #talkbar button, #t-menu, #l-head button, #l-acts button, #stick')) if (e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !seen(e)) out.push(e.id || e.textContent);
      for (const s of need) { const e = document.querySelector(s); if (!e) { out.push(s + ' missing'); continue; } e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (!seen(e)) out.push(s); }
      // subtitles must be readable in full
      for (const e of document.querySelectorAll('#bark:not([hidden]), #talk:not([hidden]) #sub')) if (e.getClientRects().length && e.scrollHeight > e.clientHeight + 3) out.push(`${e.id} clipped ${e.scrollHeight}>${e.clientHeight}`);
      if (document.documentElement.scrollWidth > W + 1) out.push('page overflows');
      return out;
    }, need);
    if (lost.length) fault(what, `unreachable: ${lost.join(', ')}`);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}-${what}.png` });
  };
  // The busiest the edges get: a banner, three notices, the network line and the longest remark.
  const busy = () => ev(p, async () => {
    const { SCRIPT } = await import('./js/script.js'), H = AZAD.hud;
    const long = Object.values(SCRIPT).flatMap(c => Object.entries(c).filter(([k]) => k !== 'lesser').flatMap(([, l]) => l)).map(l => l[1]).sort((a, b) => b.length - a.length)[0];
    H.banner('The Board of Becoming', 'Round 3 of 10. Finish first with Tounse second'); clearTimeout(H.bannerT);
    H.feed('Move your Light-attacker to the lit cell and take the crux-point.', '#fff', 'note'); H.feed('Your Troop deals 3, takes 1 · dice 2 v 1'); H.feed('Something hidden is revealed');
    H.net('Live · 3 other players in the halls');
    AZAD.talk.quiet(); const k = document.getElementById('bark'); k.hidden = false; k.firstChild.textContent = 'Limiting Factor'; k.lastChild.textContent = long;
  });
  const ready = () => wait(p, () => AZAD.game?.canPlay && AZAD.stage.rig.blend >= 1);

  await check('title', ['#m-continue', '#m-settings']);
  for (const [m, need] of [['#m-story', '[data-ch=emperor]'], ['#m-free', '#f-go'], ['#m-live', '#lv-join'], ['#m-puzzles', '[data-pz=p12]'], ['#m-lesser', '[data-lg=elements]'], ['#m-codex', '[data-tab=controls]'], ['#m-settings', '#s-voice']]) {
    await tap(m); await check(m.slice(3), [need, '#back']); await tap('#back');
  }

  // dialogue
  await ev(p, () => { AZAD.story(3, 0); }); await p.waitForSelector('#talk:not([hidden])');
  await ev(p, async () => { const { SCRIPT } = await import('./js/script.js'); const long = Object.entries(SCRIPT).filter(([c]) => c !== 'common').flatMap(([, c]) => Object.values(c).flat()).map(l => l[1]).sort((a, b) => b.length - a.length)[0]; document.getElementById('who').textContent = 'Bermoiya'; document.getElementById('line').textContent = long; });
  await check('talk');
  await tap('#t-next'); await wait(p, () => AZAD.talk.scene.i === 1);
  await tap('#t-skip');

  // lesser games
  for (const g of ['cards', 'precedence', 'dice', 'nursery', 'circle', 'elements']) {
    await ev(p, g => { AZAD.practise(g, 0); }, g); await p.waitForSelector(`#lesser[data-game=${g}]`);
    await check(`${g}-rules`, ['#l-begin']); await tap('#l-begin');
    await ev(p, () => { const t = AZAD.table; for (let i = 0; i < (g => g === 'nursery' ? 2 : 4)(t.s.g) && !t.s.over; i++) { const ms = t.G.moves(t.s); t.G.play(t.s, ms.find(m => !m.pass && m.c !== -1 && m.t !== 'skip') || ms[0]); } while (t.s.turn === 1 && !t.s.over) t.G.play(t.s, t.G.ai(t.s, 0, t.r)); t.draw(); });
    await check(g, ['#l-body button:not(:disabled), #l-body .hx.can']);
  }

  // a full table
  await ev(p, () => { AZAD.skirmish({ board: 0, n: 4, lv: 0, pr: 2, venue: 'hall', rounds: 8, seed: 3 }); }); await ready();
  if (touch) {
    const b = await p.locator('#stick').boundingBox(); assert.ok(b, `${name}: stick shown`);
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    const cdp = engine === 'chromium' ? await ctx.newCDPSession(p) : null;
    const finger = (type, fx, fy) => cdp ? cdp.send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type], touchPoints: type === 'up' ? [] : [{ x: fx, y: fy, id: 0 }] })
      : ev(p, ([type, fx, fy]) => document.getElementById('stick').dispatchEvent(new PointerEvent('pointer' + type, { pointerId: 41, pointerType: 'touch', isPrimary: true, clientX: fx, clientY: fy, bubbles: true, cancelable: true, composed: true })), [type, fx, fy]);
    await finger('down', x, y); await finger('move', x, y - 20); await finger('move', x, y - 36);
    await wait(p, () => AZAD.stage.rig.walked > 1); await finger('up', x, y - 36);
    await wait(p, () => AZAD.input.stick.y === 0);
  } else { await p.keyboard.down('KeyW'); await wait(p, () => AZAD.stage.rig.walked > 1); await p.keyboard.up('KeyW'); }
  await busy(); await check('walk', ['#hand .card']);
  await tap('#b-next'); await busy(); await check('piece', ['#p-close']);
  await ev(p, () => { const g = AZAD.game, s = g.S.v.pcs.find(q => q.o === 0 && q.k === 9); g.S.select(s.id); g.refresh(); }); await busy(); await check('seed', ['#p-read']);
  await ev(p, () => { AZAD.game.cancel(); AZAD.talk.quiet(); });
  await tap('#hand .card'); await busy(); await check('card', ['#p-close']);
  await ev(p, () => { AZAD.game.cancel(); AZAD.talk.quiet(); });
  await tap('#b-pact'); await busy(); await check('pacts', ['#p-quo']);
  await ev(p, () => { const g = AZAD.game; g.cancel(); g.S.s.offers.push({ from: 1, to: 0 }); g.S.refresh(); g.view = g.S.v; g.refresh(); }); await busy(); await check('offer', ['#b-accept', '#b-refuse']);
  await tap('#b-refuse'); await ready();
  await tap('#b-view'); await ready(); await busy(); await check('seat');
  await tap('#b-menu'); await check('paused', ['#p-resume', '#p-quit']); await tap('#p-resume'); await ready();

  // aiming and a result
  await ev(p, () => { AZAD.puzzle(2); }); await ready();
  await ev(p, () => { const g = AZAD.game, S = g.S, a = S.solver(S.s); S.select(a.id); S.tap(-1, a.d); g.refresh(); });
  await busy(); await check('aim', ['#p-strike', '#p-spare']);
  await tap('#p-spare'); await ready();
  await ev(p, () => { const g = AZAD.game; g.act(g.S.solver(g.S.s)); });
  await p.waitForSelector('#result'); await check('result', ['#r-next', '#r-menu']);

  // a lesson, a briefing and the end of a ten-player board
  await ev(p, () => { AZAD.skirmish({ board: 2, n: 10, lv: 0, pr: 1, venue: 'castle', rounds: 8, seed: 3 }); }); await ready(); await busy(); await check('ten');
  await ev(p, () => { AZAD.learn(11); }); await ready(); await busy(); await check('lesson');
  await ev(p, () => { AZAD.story(0, 8, { net: 2 }); }); await p.waitForSelector('#go'); await check('brief', ['#go']);
  await tap('#go'); await ready();
  await ev(p, () => AZAD.game.concede()); await p.waitForSelector('#result'); await check('standings', ['#r-next']);
  await ctx.close();
  console.log(name, 'done');
}

try {
  const only = process.env.ONLY?.split(',');
  for (const [name, o] of Object.entries(DEVICES)) if (!only || only.includes(name)) await run(name, o);
} finally { await browser.close(); }
if (faults.length) console.log(faults.join('\n'));
assert.deepEqual(errors, []);
assert.equal(faults.length, 0, `${faults.length} layout faults`);
