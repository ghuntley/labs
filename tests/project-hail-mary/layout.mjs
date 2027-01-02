// Layout across phones, tablets and desktops: every control stays on screen and reachable,
// HUD regions never overlap, and no text sits in the middle of the gameplay screen.
// CHROME=... NODE_PATH=... node tests/project-hail-mary/layout.mjs
// BROWSER=webkit runs it in WebKit. SIZES=390x844,1280x720 and ONLY=talk,story narrow it. SHOTS=dir keeps pictures (QUALITY=medium for better ones).
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.PHM_URL ?? 'http://localhost:8766/games/project-hail-mary/';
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
  // A control panel too tall for its place scrolls; what lies beyond its edge is clipped.
  const clip = e => { const c = e.closest('#h-ctl, #h-side'); if (!c || getComputedStyle(c).overflowY === 'visible') return null; return c.getBoundingClientRect(); };
  const shown = (e, r) => { const c = clip(e); if (!c) return r; const top = Math.max(r.top, c.top), bottom = Math.min(r.bottom, c.bottom); return bottom - top > 1 ? { left: r.left, right: r.right, top, bottom, width: r.width, height: bottom - top } : null; };
  const clearMiddle = root => {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      if (!/[\p{L}\p{N}]/u.test(n.data) || !vis(n.parentElement) || getComputedStyle(n.parentElement).opacity === '0') continue;
      const g = document.createRange(); g.selectNodeContents(n);
      for (const r0 of g.getClientRects()) { const r = r0.width && shown(n.parentElement, r0); if (r && hits(r)) { out.push(`text in the middle: ${name(n.parentElement)} ${box(r)}`); break; } }
    }
  };
  const reach = root => {
    for (const b of root.querySelectorAll('button')) {
      if (!vis(b)) continue;
      const r = b.getBoundingClientRect(), c = clip(b);
      if (!c) inside(b); else if (r.left < c.left - 2 || r.right > c.right + 2) out.push(`${name(b)} spills sideways ${box(r)}`);
      if (r.width < 32 || r.height < 32) out.push(`${name(b)} too small ${Math.round(r.width)}x${Math.round(r.height)}`);
      const y = r.top + r.height / 2;
      if (!c || (y > c.top + 4 && y < c.bottom - 4)) { const at = document.elementFromPoint(r.left + r.width / 2, y); if (!b.disabled && at && !b.contains(at)) out.push(`${name(b)} covered by ${name(at)}`); }
      if (b.scrollWidth > b.clientWidth + 3 && b.clientWidth) out.push(`${name(b)} text spills ${b.scrollWidth}>${b.clientWidth}`);
    }
  };
  const dlg = document.querySelector('dialog[open]');
  if (dlg) {
    inside(dlg); const b = $('dlg-body'); if (b.scrollWidth > b.clientWidth + 2) out.push(`dialog scrolls sideways ${b.scrollWidth}>${b.clientWidth}`);
    return out;
  }
  if (sheet) {
    const card = document.querySelector('#sheet .card'); inside(card);
    for (const b of card.querySelectorAll('.actions button')) if (vis(b)) inside(b);
    const sc = card.querySelector('.scroll'); if (sc.scrollWidth > sc.clientWidth + 2) out.push(`sheet scrolls sideways ${sc.scrollWidth}>${sc.clientWidth}`);
    if ((scr === 'play' || scr === 'story') && !card.matches('.wide')) {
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
    const first = [...$('s-bot').children].find(vis);
    if (first && first.getBoundingClientRect().top < $('chap').getBoundingClientRect().bottom) out.push('dialogue runs into the header');
    return out;
  }
  if (scr === 'play') {
    reach($('hud')); clearMiddle($('hud'));
    const ctl = $('h-ctl');
    if (ctl.scrollHeight > ctl.clientHeight * 1.8 + 4) out.push(`controls scroll too far ${ctl.scrollHeight}>${ctl.clientHeight}`);
    if (ctl.scrollWidth > ctl.clientWidth + 3) out.push(`controls scroll sideways ${ctl.scrollWidth}>${ctl.clientWidth}`);
    const R = ['h-left', 'h-right', 'h-say', 'h-note', 'h-side', 'h-ctl'].map($).filter(vis);
    const net = $('h-net'); if (getComputedStyle($('h-right')).display === 'contents') R.push(...[$('h-tr'), net].filter(vis));
    for (const e of R) inside(e);
    const leaves = e => [...e.querySelectorAll('*')].filter(c => !c.children.length && vis(c)).map(c => shown(c, c.getBoundingClientRect())).filter(Boolean);
    const L = R.map(e => [e, e.getBoundingClientRect(), leaves(e)]);
    for (const [e, , ls] of L) for (const r of ls) if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) { out.push(`${name(e)} content off screen ${box(r)}`); break; }
    const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const [a, ra, la] = L[i], [b, rb, lb] = L[j];
      if (!over(ra, rb)) continue;
      if ((la.length ? la : [ra]).some(x => (lb.length ? lb : [rb]).some(y => over(x, y)))) out.push(`${name(a)} ${box(ra)} overlaps ${name(b)} ${box(rb)}`);
    }
    // most of what can be picked in the scene must stay clear of the HUD
    const g = window.PHM.app.game, v = g?.view;
    if (v) {
      const pts = v.G ? v.G.cells.map((_, i) => v.at(i)) : v.picks.filter(p => !p.off?.()).map(p => v.where(p));
      let seen = 0;
      for (const p of pts) {
        const q = g.st.project(p);
        if (q.x > 0 && q.y > 0 && q.x < W && q.y < H && !L.some(([e, r]) => !['h-say', 'h-note'].includes(e.id) && q.x > r.left && q.x < r.right && q.y > r.top && q.y < r.bottom)) seen++;
      }
      if (pts.length && seen / pts.length < 0.8) out.push(`only ${Math.round(seen / pts.length * 100)}% of the scene is clear`);
    }
  }
  return out;
}

/** Runs in the page: sets up each scene to audit. */
async function install() {
  const imp = p => import(new URL(p, location.href).href);
  const [{ Game }, M, U, { Director }] = await Promise.all(['js/play/game.js', 'core/missions.js', 'js/ui.js', 'js/director.js'].map(imp));
  const { app, E, CHAPTERS, PUZZLES } = PHM, st = app.stage;
  const draw = st.render.bind(st); app.frozen = true; window.draw = draw;
  const css = document.createElement('style'); css.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}'; document.head.append(css);
  const until = async f => { for (let i = 0; i < 600; i++) { if (f()) return; await new Promise(r => setTimeout(r, 50)); } throw new Error('timeout'); };
  const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const settle = () => { app.game?.reframe(true); st.look(st.goal, true); st.shiftNow = st.shift.slice(); PHM.step(0.016); app.game?.reframe(true); st.update(0); };
  const long = 'They have been waiting a very long time for this, and every one of them knows what a failure here will cost both worlds.';
  const feed = g => { g.speak('grace', long); g.sayT = 1e6; g.note('That is not quite what the readings suggest. Try another.', 'bad'); g.noteT = 1e6; };
  const mount = async (P, d, moves, o = {}) => {
    const opts = { seed: 5, duo: o.duo ? 1 : 0 }, log = moves ? E.autoplay(d, opts).log.slice(0, moves) : [];
    const s = log.length ? E.replay(d, opts, log) : E.create(d, opts);
    app.enter(o.mode || 'free');
    const g = new Game(app, { puzzle: { ...P, stages: [d] }, cues: {} });
    g.begin = async () => { g.log = []; g.opts = opts; await g.mount(d, s, o.me ?? d.me ?? s.lead); };
    app.run(g); await g.ready; g.aiT = 1e9; if (g.view.t) g.view.t.rest = 1e9;
    if (o.feed !== false) feed(g);
    return g;
  };
  const play = (id, i = 0, moves = 0, o) => () => mount(PUZZLES[id], PUZZLES[id].stages[i], moves, o);
  const crew = (kind, me = 0, moves = 0, lead = 0) => async () => {
    const d = M.make(kind, 3, 2, lead), g = await mount({ title: d.title, partner: 'rocky' }, d, moves, { duo: 1, me, mode: 'live' });
    const c = new PHM.modes.Crew(app); U.fill(g.el.net, U.h('div.row', c.pill, c.score, c.callBtn), c.calls); c.status('waiting'); c.tally(); delete document.body.dataset.net; delete document.body.dataset.solved;
  };
  const story = async (ch, beat) => {
    app.enter('story'); app.director = new Director(app); app.director.autoSet = false; app.director.start(CHAPTERS.findIndex(c => c.id === ch), beat);
    await until(() => document.body.dataset.talk || document.body.dataset.sheet);
    if (app.director.line) { app.director.reveal(true); document.getElementById('replay').hidden = false; }
  };
  const home = async () => { app.leave(); await until(() => document.body.dataset.screen === 'title'); };
  const dlg = async fn => { await home(); fn(); };
  window.scenes = {
    title: home,
    'menu-free': async () => { app.open('free'); await until(() => document.body.dataset.sheet === 'free'); },
    'menu-live': async () => { app.open('live'); await until(() => document.body.dataset.sheet === 'live'); },
    'menu-chapters': () => dlg(() => PHM.menus.chapters(app)),
    'menu-words': () => dlg(() => { app.allLore = true; app.codex('words'); }),
    'menu-keys': () => dlg(() => app.codex('keys')),
    'menu-settings': () => dlg(() => PHM.menus.settings(app)),
    'menu-rules': () => dlg(() => app.help('keys')),
    'story-line': () => story('shemp', 16),
    'story-log': async () => { await story('shemp', 16); app.director.showLog(); },
    'story-choice': () => story('coward', 46),
    'story-brief': () => story('fish', CHAPTERS.find(c => c.id === 'fish').beats.findIndex(b => b.k === 'play')),
    'talk-echo': play('vocab', 0, 0),
    'talk-hear': play('plan', 0, 4),
    'talk-speak': play('lesson', 0, 8),
    'talk-make': play('explain', 0, 8),
    'talk-count': play('clock', 0, 0),
    'talk-write': play('clock', 0, 4),
    'lab-tools': play('blackpanel', 0, 1),
    'lab-facts': play('limits', 0, 4),
    'lab-row': play('shemp', 1, 0),
    'lab-ask': play('count', 0, 3),
    'lab-spec': play('spectrum', 0, 1),
    'dial-many': play('adrianair', 0, 0),
    'dial-two': play('spinup', 1, 0),
    'scan-scope': play('microbes', 0, 0),
    'scan-hex': play('hexwall', 0, 0),
    'scan-empty': play('silence', 0, 0),
    'path-cabin': play('explore', 0, 0),
    'path-hull': play('sampler', 0, 1),
    'fly-orbit': play('course', 1, 0),
    'fly-steer': play('steer', 0, 0),
    'beat-pulse': play('pulse', 0, 0),
    'grow-final': play('final', 0, 3),
    'crew-relay': crew('relay', 0, 0),
    'crew-relay2': crew('relay', 1, 1),
    'crew-mix': crew('mix', 0, 1),
    'crew-pilot': crew('pilot', 1, 1),
    'crew-doors': crew('doors', 1, 2),
    'crew-repair': crew('repair', 0, 1),
    'crew-breed': crew('breed', 0, 2),
    'crew-haul': crew('haul', 0, 0),
    'crew-result': async () => { await crew('relay'); app.ask({ kind: 'result', kicker: 'Joint mission', title: 'Solved together', body: [U.h('div.award', '+1200'), U.h('p.note', 'Shift: 1200 points after 1 of 5.')], actions: [{ label: 'Next problem', v: 'go' }, { label: 'Leave', v: 'quit' }] }); },
    'crew-pause': async () => { await play('explore')(); app.pause(); },
  };
  window.scene = async k => { await window.scenes[k](); await frames(); settle(); await frames(); settle(); };
  window.refit = async ([w, h]) => { await until(() => innerWidth === w && innerHeight === h && st.w === w && st.h === h); await new Promise(r => setTimeout(r, 60)); await frames(); settle(); await frames(); settle(); };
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
  await p.evaluate(() => { PHM.FEEL.reveal = false; PHM.FEEL.hints = false; PHM.T.fadePerS = 100; PHM.app.sound.setVolume('voice', 0); });
  const keys = (await p.evaluate(install)).filter(k => !only || only.some(o => k.startsWith(o)));
  for (const [w, h] of sizes) {
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(s => window.refit(s), [w, h]);
    for (const k of keys) {
      await p.evaluate(k => window.scene(k), k);
      for (const m of await p.evaluate(audit)) { const line = `${w}x${h} ${k}: ${m}`; problems.push(line); console.log(line); }
      if (shots) { await p.evaluate(() => window.draw()); await p.screenshot({ path: `${shots}/${k}-${w}x${h}.png` }); }
    }
  }
  console.log(`layout (${engine}): ${keys.length} scenes at ${sizes.length} sizes, ${problems.length} problems`);
  assert.equal(problems.length, 0, problems.filter(m => m.startsWith('page error')).join('\n') || 'layout problems listed above');
} finally { await browser.close(); }
