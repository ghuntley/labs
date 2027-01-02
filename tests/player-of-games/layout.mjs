// Layout across phones, tablets and desktops: every control stays on screen and reachable,
// HUD regions never overlap, and no text sits in the middle of the gameplay screen.
// CHROME=... NODE_PATH=... node tests/player-of-games/layout.mjs
// BROWSER=webkit runs it in WebKit. SIZES=390x844,1280x720 and ONLY=azad,story narrow it. SHOTS=dir keeps pictures (QUALITY=medium for better ones).
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.POG_URL ?? 'http://localhost:8766/games/player-of-games/';
const engine = process.env.BROWSER || 'chromium';
const sizes = (process.env.SIZES || '390x844,360x640,844x390,667x375,820x1180,1180x820,1280x720,1920x1080').split(',').map(s => s.split('x').map(Number));
const only = process.env.ONLY?.split(','), shots = process.env.SHOTS;
const browser = engine === 'chromium'
  ? await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] })
  : await pw[engine].launch();

/** Runs in the page. Returns a list of problems with the current layout. */
export function audit() {
  const W = innerWidth, H = innerHeight, out = [], $ = id => document.getElementById(id);
  const scr = document.body.dataset.screen, sheet = document.body.dataset.sheet;
  const vis = e => { if (!e || !e.getClientRects().length) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden'; };
  const name = e => e.id ? '#' + e.id : (e.closest('[id]') ? '#' + e.closest('[id]').id + ' ' : '') + (e.className.baseVal ?? e.className).split(' ')[0] + ' "' + e.textContent.trim().slice(0, 18) + '"';
  const box = r => [r.left, r.top, r.right, r.bottom].map(Math.round).join(',');
  const inside = e => { const r = e.getBoundingClientRect(); if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${name(e)} off screen ${box(r)}`); };
  // The middle of the screen: the central fifth across and down.
  const mid = { l: W * 0.4, r: W * 0.6, t: H * 0.42, b: H * 0.58 };
  const hits = r => r.left < mid.r && r.right > mid.l && r.top < mid.b && r.bottom > mid.t;
  const clearMiddle = root => {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      if (!/[\p{L}\p{N}]/u.test(n.data) || !vis(n.parentElement) || getComputedStyle(n.parentElement).opacity === '0') continue;
      const g = document.createRange(); g.selectNodeContents(n);
      for (const r of g.getClientRects()) if (r.width && hits(r)) { out.push(`text in the middle: ${name(n.parentElement)} ${box(r)}`); break; }
    }
  };
  const reach = root => {
    for (const b of root.querySelectorAll('button')) {
      if (!vis(b)) continue; inside(b);
      const r = b.getBoundingClientRect();
      if (r.width < 36 || r.height < 36) out.push(`${name(b)} too small ${Math.round(r.width)}x${Math.round(r.height)}`);
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!b.disabled && at && !b.contains(at)) out.push(`${name(b)} covered by ${name(at)}`);
      if (b.scrollWidth > b.clientWidth + 3 && b.clientWidth) out.push(`${name(b)} text spills ${b.scrollWidth}>${b.clientWidth}`);
    }
  };
  if (/[\p{L}\p{N}]/u.test($('pins').textContent)) out.push('text pinned over the board: ' + $('pins').textContent);
  const dlg = document.querySelector('dialog[open]');
  if (dlg) {
    inside(dlg); const b = $('dlg-body'); if (b.scrollWidth > b.clientWidth + 2) out.push(`dialog scrolls sideways ${b.scrollWidth}>${b.clientWidth}`);
    return out;
  }
  if (sheet) {
    const card = document.querySelector('#sheet .card'); inside(card);
    for (const b of card.querySelectorAll('.actions button')) if (vis(b)) inside(b);
    const sc = card.querySelector('.scroll'); if (sc.scrollWidth > sc.clientWidth + 2) out.push(`sheet scrolls sideways ${sc.scrollWidth}>${sc.clientWidth}`);
    if ((scr === 'play' || scr === 'story') && !card.matches('.mid, .wide')) {
      const r = card.getBoundingClientRect();
      if (W > H && W >= 800 && r.left < W * 0.3) out.push(`sheet is not docked to the side ${box(r)}`);
      if (W <= H && H - r.bottom > 40) out.push(`sheet is not docked to the bottom ${box(r)}`);
    }
    return out;
  }
  if (scr === 'title') {
    const t = $('title'); if (t.scrollWidth > t.clientWidth + 2) out.push('title scrolls sideways');
    for (const b of t.querySelectorAll('button')) { const r = b.getBoundingClientRect(); if (r.left < -1 || r.right > W + 1 || r.top + t.scrollTop < -1) out.push(`${name(b)} clipped ${box(r)}`); }
    return out;
  }
  if (scr === 'story') {
    reach($('story')); clearMiddle($('story'));
    for (const id of ['talk', 'choices', 's-top']) if (vis($(id))) inside($(id));
    if (vis($('s-bot')) && $('s-bot').getBoundingClientRect().top < $('s-top').getBoundingClientRect().bottom) out.push('dialogue runs into the header');
    return out;
  }
  if (scr === 'play') {
    reach($('hud')); clearMiddle($('hud'));
    const R = ['h-tl', 'h-tc', 'h-tr', 'h-seats', 'h-say', 'h-side', 'h-info', 'h-bl', 'h-tip', 'h-bc', 'h-br', 'h-feed'].map($).filter(vis);
    if (vis($('banner'))) R.push($('banner'));
    for (const e of R) inside(e);
    const leaves = e => [...e.querySelectorAll('*')].filter(c => !c.children.length && vis(c)).map(c => c.getBoundingClientRect());
    const L = R.map(e => [e, e.getBoundingClientRect(), leaves(e)]);
    for (const [e, , ls] of L) for (const r of ls) if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) { out.push(`${name(e)} content off screen ${box(r)}`); break; }
    const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const [a, ra, la] = L[i], [b, rb, lb] = L[j];
      if (!over(ra, rb)) continue;
      if ((la.length ? la : [ra]).some(x => (lb.length ? lb : [rb]).some(y => over(x, y))) || (a.id === 'h-info' || b.id === 'h-info')) out.push(`${name(a)} ${box(ra)} overlaps ${name(b)} ${box(rb)}`);
    }
    const info = $('h-info'); if (vis(info) && info.scrollHeight > info.clientHeight + 3) out.push(`#h-info clipped ${info.scrollHeight}>${info.clientHeight}`);
    // most of the board must stay clear of the HUD
    const g = window.POG.app.session;
    if (g?.view?.radius && g.cam !== false && g.g) {
      let seen = 0, n = 0;
      // a close view must show the acting character and most of the moves on offer
      const cells = g.close ? [g.unit.c, ...(g.reach?.keys() || [])] : Array.from({ length: Math.ceil(g.g.n / 3) }, (_, i) => i * 3);
      for (const c of cells) {
        n++; const q = g.view.screen(c);
        if (q.x > 0 && q.y > 0 && q.x < W && q.y < H && !L.some(([e, r]) => !['h-say', 'h-feed', 'banner', 'h-tip', 'h-info'].includes(e.id) && q.x > r.left && q.x < r.right && q.y > r.top && q.y < r.bottom)) seen++;
      }
      if (seen / n < 0.7) out.push(`only ${Math.round(seen / n * 100)}% of the board is clear`);
    }
  }
  return out;
}

/** Runs in the page: sets up each scene to audit. */
async function install() {
  const imp = p => import(new URL(p, location.href).href);
  const [{ AzadGame }, { TacticsGame }, { LesserGame }, K, U, P, { playTurn }, { Director }] = await Promise.all(
    ['js/play/azad.js', 'js/play/tactics.js', 'js/play/lesser.js', 'core/campaign.js', 'js/ui.js', 'js/panels.js', 'core/ai.js', 'js/director.js'].map(imp));
  const app = POG.app, A = POG.A, st = app.stage;
  const draw = st.render.bind(st); st.render = () => {}; window.draw = draw;
  const css = document.createElement('style'); css.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}'; document.head.append(css);
  const until = async f => { for (let i = 0; i < 600; i++) { if (f()) return; await new Promise(r => setTimeout(r, 50)); } throw new Error('timeout'); };
  const settle = () => { st.look(st.goal, true); st.shiftNow = st.shift.slice(); POG.step(0.016); st.look(st.goal, true); st.shiftNow = st.shift.slice(); st.update(0); app.session?.pins.update(); };
  const start = async g => { app.enter('free'); app.screen('menu'); app.run(g); await g.ready; await until(() => g.kind === 'azad' ? g.mine && !g.busy : g.phase === 'play'); U.clearBanner(); g.say(); settle(); return g; };
  const long = 'They have been waiting for this all season, and every one of them knows what a defeat here will cost.';
  const azad = async (id, turns = 0) => {
    const o = K.campaignMatch(id, POG.M.newProfile(), { seed: 5 });
    for (let i = 0; i < turns || o.state.turn !== 0; i++) playTurn(o.state); o.state.ev = []; o.script = [];
    o.state.pl[0].hand = [0, 1, 4, 6, 7];
    return start(new AzadGame(app, o));
  };
  const attacker = g => { for (const p of g.s.pc) if (g.canAct(p)) { const t = [...A.reach(g.s, p)].find(([, o]) => o.atk); if (t) return [p, t[0]]; } return [g.s.pc.find(p => g.canAct(p)), -1]; };
  const story = async (ch, beat) => {
    app.enter('story'); app.director = new Director(app); app.director.start(POG.CHAPTERS.findIndex(c => c.id === ch), beat);
    await until(() => document.body.dataset.talk || document.body.dataset.sheet);
    if (app.director.line) { app.director.reveal(true); document.getElementById('replay').hidden = false; }
    settle();
  };
  const lesser = (id, opts, foes) => start(new LesserGame(app, { id, opts, foes, seed: 3 }));
  const step = (g, n) => { for (let i = 0; i < n && !g.s.over; i++) { g.G.act(g.s, g.G.ai(g.s)); g.s.ev = []; } g.s.turn = 0; g.view.sync?.(g.s); g.refresh(); };
  window.scenes = {
    title: async () => { app.leave(); await until(() => document.body.dataset.screen === 'title'); },
    'menu-free': async () => { app.open('free'); await until(() => document.body.dataset.sheet === 'free'); },
    'menu-cycle': async () => { app.open('cycle'); await until(() => document.body.dataset.sheet === 'cycle'); },
    'menu-prep': async () => { document.getElementById('go').click(); await until(() => document.body.dataset.sheet === 'prep'); },
    'menu-draft': async () => { P.draft(POG.M.PERKS.slice(0, 3).map(k => k.id)); },
    'menu-career': async () => { app.store.set('cycle', null); app.open('career'); await until(() => document.body.dataset.sheet === 'career'); },
    'menu-settings': async () => { app.leave(); await until(() => document.body.dataset.screen === 'title'); document.getElementById('settings').click(); },
    'menu-rules': async () => { document.getElementById('dlg').close(); app.help('azad'); },
    'story-line': () => story('klaff', 6),
    'story-log': async () => { await story('ball', 20); app.director.showLog(); },
    'story-choice': () => story('visitor', 4),
    'story-brief': () => { const C = POG.CHAPTERS.find(c => c.id === 'ram'); return story('ram', C.beats.findIndex(b => b.kind === 'azad')); },
    'azad-open': async () => { await azad('final3'); U.banner('Board of Becoming', 'Hold the most ground when the last round ends.', { s: 60, kind: 'big', kicker: 'The final' }); },
    'azad-select': async () => { const g = await azad('final3', 8); const [p] = attacker(g); g.select(p); g.say('Flere-Imsaho', long, 60); g.float(null, 'Light attacker 5 : 3 Heavy attacker', 'win'); g.float(null, 'Nicosar plays Surge', 'card'); },
    'azad-attack': async () => { const g = app.session; const [p, t] = attacker(g); g.select(p); g.armed = t >= 0 ? t : [...g.reach.keys()][0]; g.hov = g.armed; g.refresh(); },
    'azad-card': async () => { const g = app.session; g.pickCard(0); },
    'azad-crowd': async () => { const g = await start(new AzadGame(app, { opts: { seed: 3, board: 1, rounds: 8, players: [0, 1, 2, 3, 4, 0].map((doc, i) => ({ doc, ai: i ? 1 : 0 })) }, names: ['You', 'Lo Veshkar', 'Ur Tamiro', 'At-Kessin', 'Lo Dreyul', 'Golnesh Pra'], venue: 'void', kicker: 'Open table' })); new POG.modes.LiveTable(app).dress(g); g.el.bl.append(U.btn('Salute', () => {}, { id: 'salute', icon: 'chat', cls: 'sm' })); },
    'azad-result': async () => { P.result({ good: true, kicker: 'Board of Form', title: 'Victory', body: P.standings({ scores: [40, 30, 20], rank: [0, 1, 2], names: ['You', 'Lo Veshkar', 'Ur Tamiro'], out: [], kills: [3, 2, 1], glory: [5, 0, 0] }), gains: ['+3 insight'], actions: [{ label: 'Continue', v: 1 }, { label: 'Back', v: 2 }] }); },
    'tac-ambush': async () => { const g = await start(new TacticsGame(app, { id: 'ambush' })); g.say('Counsel', g.def.brief, 60); },
    'tac-armed': async () => { const g = app.session; const c = [...g.reach.keys()][0]; g.armed = c; g.s.marks.push({ c, dmg: 2 }); g.refresh(); },
    'tac-night': async () => { await start(new TacticsGame(app, { id: 'nightwalk' })); },
    'game-stricken': async () => { const g = await lesser('stricken'); step(g, 12); const a = g.legal().find(a => a.from !== undefined); if (a) { g.sel = a.from; g.refresh(); } },
    'game-deploy': () => lesser('deploy'),
    'game-possession': () => lesser('possession'),
    'table-bluff': async () => { const g = await lesser('bluff', {}, ['Ren Myglan', 'Yay']); g.s.bid = { q: 2, r: 3, by: 1 }; g.refresh(); },
    'table-bluff2': async () => { const g = app.session; g.G.act(g.s, { btn: 'call' }); g.s.ev = []; g.holding = true; g.phase = 'busy'; g.refresh(); },
    'table-strat': async () => { await lesser('stratagem', {}, ['Limiting Factor', 'Second hand']); },
    'table-strat2': async () => { step(app.session, 3); },
    'table-duel': async () => { step(await lesser('stratagem', { seats: 2 }, ['Nicosar']), 2); },
    'table-signs': async () => { step(await lesser('elements', {}, ['At-sen']), 6); },
    'table-cups': async () => { step(await lesser('cups', {}, ['Vossle Chu']), 1); },
  };
  window.scene = async k => { await window.scenes[k](); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); settle(); };
  window.refit = async ([w, h]) => { await until(() => innerWidth === w && innerHeight === h && st.w === w && st.h === h); await new Promise(r => setTimeout(r, 60)); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); settle(); };
  return Object.keys(window.scenes);
}

const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: sizes[0][0], height: sizes[0][1] }, hasTouch: true });
  const p = await ctx.newPage(); p.setDefaultTimeout(90000);
  p.on('pageerror', e => problems.push('page error: ' + e.message));
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + '?debug&q=' + (process.env.QUALITY || 'min'));
  await p.waitForSelector('body[data-screen=title]', { state: 'attached' });
  await p.evaluate(() => { POG.FEEL.reveal = false; POG.FEEL.hints = false; POG.T.revealS = 0.01; POG.T.fadePerS = 100; POG.T.aiThinkS = 0; POG.T.aiGapS = 0; POG.T.lesserThinkS = 0; POG.app.prefs.fast = true; });
  const keys = (await p.evaluate(install)).filter(k => !only || only.some(o => k.startsWith(o)));
  for (const k of keys) {
    await p.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
    await p.evaluate(s => window.refit(s), sizes[0]);
    await p.evaluate(k => window.scene(k), k);
    for (const [w, h] of sizes) {
      await p.setViewportSize({ width: w, height: h });
      await p.evaluate(s => window.refit(s), [w, h]);
      for (const m of await p.evaluate(audit)) { const line = `${w}x${h} ${k}: ${m}`; problems.push(line); console.log(line); }
      if (shots) { await p.evaluate(() => window.draw()); await p.screenshot({ path: `${shots}/${k}-${w}x${h}.png` }); }
    }
  }
  console.log(`layout (${engine}): ${keys.length} scenes at ${sizes.length} sizes, ${problems.length} problems`);
  assert.equal(problems.length, 0, problems.filter(m => m.startsWith('page error')).join('\n') || 'layout problems listed above');
} finally { await browser.close(); }
