// Words stay out of the middle of the picture on phones, tablets and desktops.
// Drives the real HUD through every kind of play, crowded with the longest text in the story.
// Needs a server for the game, CHROME and playwright-core on NODE_PATH. ENGINE=webkit uses WebKit.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.TBP_URL ?? 'http://localhost:8766/games/three-body-problem/';
const engine = process.env.ENGINE || 'chromium';
const browser = await pw[engine].launch(engine === 'chromium' ? { executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {});
const SIZES = process.env.SIZES ? process.env.SIZES.split(',').map(s => s.split('x').map(Number))
  : [[360, 640], [375, 667], [390, 664], [390, 844], [412, 915], [667, 375], [750, 342], [844, 390], [960, 540], [768, 1024], [820, 1180], [1024, 768], [1180, 820], [1280, 720], [1920, 1080]];

const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
p.setDefaultTimeout(120000);
const errors = []; p.on('pageerror', e => errors.push(e.message));
await p.route(/\/(sdk|realtime)\/|\/assets\/(voice|music)\//, r => r.abort());
await p.goto(url + '?debug&q=min');
await p.waitForFunction(() => window.TBP);

await p.evaluate(async () => {
  const mod = f => import(new URL(`js/${f}.js`, location.href).href);
  const [C, { Game }, { layoutOf }] = await Promise.all([mod('campaign'), mod('sim'), mod('world/sets')]);
  await TBP.launch(0, 0); TBP.view.render = () => {}; TBP.view.handle = () => {};
  TBP.game.step = () => {}; TBP.game.events.length = 0;
  const H = TBP.hud, $ = id => document.getElementById(id), upd = H.update.bind(H); H.update = () => {};
  H.draw = () => {}; H.feed = (t, k = '') => { const d = document.createElement('div'); d.className = k; d.textContent = t; $('feed').append(d); while ($('feed').children.length > 4) $('feed').firstChild.remove(); };
  const st = document.createElement('style'); st.textContent = '*{animation:none!important;transition:none!important}'; document.head.append(st);

  // The middle fifth of the height and middle 40% of the width.
  const strays = () => {
    const W = innerWidth, Hh = innerHeight, out = new Set(), box = [W * 0.3, Hh * 0.4, W * 0.7, Hh * 0.6];
    const walk = document.createTreeWalker($('hud'), NodeFilter.SHOW_TEXT), r = document.createRange();
    for (let n; (n = walk.nextNode());) {
      if (!n.textContent.trim()) continue;
      const e = n.parentElement; if (!e.getClientRects().length || e.closest('#result')) continue;
      if (getComputedStyle(e).visibility === 'hidden') continue;
      let o = 1; for (let a = e; a && a.id !== 'hud'; a = a.parentElement) o *= +getComputedStyle(a).opacity; if (o < 0.05) continue;
      r.selectNodeContents(n);
      for (const q of r.getClientRects()) if (q.width && q.left < box[2] && q.right > box[0] && q.top < box[3] && q.bottom > box[1]) out.add((e.closest('[id]')?.id || e.tagName) + ':' + n.textContent.slice(0, 24));
    }
    return [...out];
  };
  const machine = b => ['game', 'warn', 'sophon', 'control', 'radio'].includes(b.w);
  const longest = (a, f, n = 1) => a.slice().sort((x, y) => f(y) - f(x)).slice(0, n);
  const lines = [], beats = [], facts = [];
  for (const s of C.SCENES) { C.walk(s.beats, b => { if (b.w) lines.push([s, b]); }); s.beats.forEach((b, i) => { if (b.k) { beats.push([s, b, i]); for (const it of b.items || []) if (it.fact) facts.push(it.fact); } }); }
  const cards = longest(C.CARDS, c => c.d.length)[0], fates = longest(C.FATES, f => f.text.length)[0], F = longest(facts, f => f.length, 5);
  const factsOf = s => s.beats.flatMap(b => (b.items || []).map(it => it.fact).filter(Boolean));
  const layouts = new Map(), L = s => layouts.get(s) || layouts.set(s, layoutOf(s)).get(s);
  const make = (s, i) => { const g = new Game(s, L(s), { beat: i }); g.noIntro = true; g.step(1 / 60); return g; };
  const show = (g, dev) => { H.reset(g); H.taught = new Set(); for (const e of g.events.splice(0)) H.handle(g, e); upd(g, 0.016, dev); };
  const crowd = (g, on) => {
    H.vis('party', on);
    if (!on) return;
    $('roster').innerHTML = '<li><span>Observer 4f2a</span><span>here · 40%</span></li>'.repeat(7); H.text('chaos', 'A Chaotic Era is coming. 4 must shelter.');
    for (let i = 0; i < 4; i++) H.feed('Observer 4f2a found: ' + F[i].slice(0, 30), 'net');
    H.cards.push(cards); H.toast(fates.text);
  };
  // one of each kind of play, preferring the wordiest
  const kinds = new Map();
  for (const x of beats) { const k = x[1].k + (x[1].seated || x[0].o.seated ? 's' : '') + (x[1].kind || ''); const o = kinds.get(k); if (!o || x[1].g.length > o[1].g.length) kinds.set(k, x); }

  await document.fonts.ready;
  window.check = dev => {
    const bad = [], note = (what, list) => { if (list.length) bad.push(`${what}: ${list.join(' | ')}`); };
    document.body.classList.toggle('touch', dev === 'touch'); H.resize(innerWidth, innerHeight);
    const [s0, , i0] = kinds.get('find');
    for (const [s, b] of [...longest(lines.filter(l => !machine(l[1])), l => l[1].t.length, 2), ...longest(lines.filter(l => machine(l[1])), l => l[1].t.length)]) {
      const g = make(s, 0); g.beat = null; g.count = { s: 4e6, run: true }; g.say(b); show(g, dev); crowd(g, true); upd(g, 0.016, dev); note('talk', strays());
    }
    for (const [s, b, i] of beats) if (b.k === 'choice' || b.k === 'deduce' || b.k === 'gates') {
      const g = make(s, i); if (g.beat?.b !== b) continue;
      if (b.k === 'gates') { g.beat.round = 3; g.beat.def.deal(g, g.beat); }
      if (b.k === 'choice') g.beat.opts = b.items.map((it, i) => ({ i, label: it.label, it })).filter(o => !o.it.mute);
      for (const f of factsOf(s)) g.learn(f);
      show(g, dev); note(`${b.k} "${b.g}"`, strays());
    }
    for (const [k, [s, b, i]] of kinds) {
      if (['choice', 'deduce', 'gates'].includes(b.k)) continue;
      for (const on of [false, true]) {
        const g = make(s, i); if (!g.beat) continue;
        if (g.beat.targets && !g.beat.targets[0].go) { g.beat.near = g.beat.targets[0]; }
        if (g.beat.k === 'find' || g.beat.k === 'use') for (const f of F) g.learn(f);
        if (g.beat.motes) g.beat.over = g.beat.motes[0];
        if (g.beat.k === 'trek') { g.beat.warned = true; g.beat.left = 1.5; }
        if (g.beat.k === 'track') g.beat.out = 3;
        if (g.beat.k === 'pool') { g.beat.law = 2; g.beat.lawName = 'The cushions have a will of their own'; }
        if (on) g.count = { s: 4e6, run: true };
        $('touch').hidden = !(dev === 'touch' && ['walk', 'run', 'drive', 'fly'].includes(g.beat.mode));
        show(g, dev);
        crowd(g, on); upd(g, 0.016, dev); note(k + (on ? '+crowd' : ''), strays());
        if (!on) { g.failed = 'The cold takes you. Keep to the fires.'; upd(g, 0.016, dev); note('failed', strays()); }
      }
    }
    $('touch').hidden = true;
    const g = make(s0, i0); g.beat = null; show(g, dev); crowd(g, false);
    const ch = longest(C.CHAPTERS, c => c.title.length)[0]; H.banner(C.PARTS[2], ch.title, ch.scenes[0].title); upd(g, 0.016, dev); note('banner', strays());
    return [...new Set(bad)];
  };
});

const found = [];
for (const [width, height] of SIZES) {
  await p.setViewportSize({ width, height });
  const dev = width < 1200 || height < 500 ? 'touch' : 'keys';
  if (process.env.TEXT) await p.evaluate(t => document.documentElement.style.setProperty('--ts', t), process.env.TEXT);
  const bad = await p.evaluate(d => window.check(d), dev);
  console.log(`${width}x${height}: ${bad.length ? bad.length + ' stray' : 'clear'}`);
  for (const b of bad) { console.log('  ' + b); found.push(`${width}x${height} ${b}`); }
}
await browser.close();
assert.deepEqual(errors, []);
assert.equal(found.length, 0, 'text in the middle of the screen');
