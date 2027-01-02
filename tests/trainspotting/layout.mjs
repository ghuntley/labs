// Feeds every choice, title and combination of gauges in the campaign through the real HUD
// on desktop, phone and tablet screens, and checks that words keep to the edges.
//   node tests/trainspotting/layout.mjs [chapter|act ...]     SIZE=390x844 limits it to one screen
import { createRequire } from 'node:module'; import fs from 'node:fs';
import { serve } from './serve.mjs';
import { mod, Director, autopilot, layoutsFor, GAMES } from './harness.mjs';
const { CHAPTERS } = await mod('campaign.js');
const req = createRequire(import.meta.url);
const { chromium } = req('playwright-core');

const want = process.argv.slice(2), states = [];
const LINE = 'I have been standing out here in the rain for the best part of an hour waiting on somebody who swore blind they would be early';
for (const C of CHAPTERS) {
  if (want.length && !want.includes(C.id) && !want.includes(C.act)) continue;
  const ch = (await C.load()).default, seen = new Set();
  const base = () => ({ at: `${C.id}/${d.sc.id}`, where: `${C.title} · ${d.sc.title || ''}`, loud: !!d.sc.loud, goal: d.goalText, counter: d.counter, clock: d.clock, meters: d.meters, widget: d.widget });
  const add = (k, s) => { if (seen.has(k)) return; seen.add(k); states.push(JSON.parse(JSON.stringify({ ...base(), ...s }))); };
  const d = new Director(ch, { dur: () => 0.5, on(e, x) {
    if (e === 'choose') add('c' + x.q + x.list.map(o => o.text), { choice: { q: x.q, list: x.list.map(o => ({ text: o.text })), limit: x.limit, t: 0 }, quiet: true });
    if (e === 'card' && x) add('k' + x.title, { card: x, quiet: !d.game, ...(x.stamp ? { goal: '', meters: {}, counter: null, clock: null, widget: null } : {}) });
    if (e === 'scene' && x.title && x.card !== false) add('k' + x.title, { card: { title: x.title, sub: x.place || '' }, quiet: true });
  } }, { games: GAMES, layouts: await layoutsFor(ch) });
  d.start(0);
  for (let i = 0; i < 40000 && d.mode !== 'end'; i++) {
    if (d.mode === 'fail') { d.pass(); continue; }
    d.update(1 / 15, autopilot(d));
    if (i % 8 || d.mode !== 'play' || d.talk || d.choice || !(d.game || d.roam)) continue;
    const G = d.game, w = d.widget;
    const controls = G ? G.controls : { move: true, act: d.items.some(t => !t.mark) ? 'Use' : '', run: !d.roam.sneak };
    add([d.si, G?.name, d.goalText, Object.keys(d.meters), w?.k, w?.k === 'grid' ? w.cells.length : '', !!d.counter, d.clock !== null, !!G?.prompt, controls.act, controls.alt].join('|'),
      { controls, game: !!G, prompt: G ? G.prompt || '' : d.items.find(t => !t.mark)?.label || '', help: G ? G.o.hint || G.help || '' : '' });
  }
}

const exe = [process.env.CHROME, '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
const srv = await serve(0), b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const faults = new Map();
for (const [w, h, touch] of [[1280, 720, 0], [1024, 768, 0], [1920, 1080, 0], [390, 844, 1], [360, 640, 1], [844, 390, 1], [667, 375, 1], [768, 1024, 1], [1024, 768, 1]]) {
  if (process.env.SIZE && process.env.SIZE !== `${w}x${h}`) continue;
  const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch });
  await p.route(/main\.js/, r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await p.goto(`http://localhost:${srv.address().port}/games/trainspotting/`);
  const found = await p.evaluate(async ([states, touch, LINE, shot]) => {
    const { Hud, $ } = await import('./js/app/hud.js'); const { Input, DEFAULT_KEYS } = await import('./js/app/input.js');
    const prefs = { subs: true, hints: true, keys: DEFAULT_KEYS }, input = new Input($('scene'), prefs); input.device = touch ? 'touch' : 'keys';
    const hud = new Hud(prefs, input);
    document.head.append(Object.assign(document.createElement('style'), { textContent: '*{animation:none!important;transition:none!important}' }));
    $('loading').hidden = true; $('hud').hidden = false; document.body.dataset.screen = 'play';
    await document.fonts.ready;
    const W = innerWidth, H = innerHeight, core = [W * 0.38, H * 0.41, W * 0.62, H * 0.59];
    const seen = e => e.getClientRects().length > 0;
    const hit = (a, b) => a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2;
    const boxes = id => { const e = $(id); if (!seen(e)) return []; return (id === 'card' || id === 'choices' ? [e] : [...e.children]).filter(seen).map(k => k.getBoundingClientRect()).filter(r => r.width && r.height); };
    const show = s => {
      hud.clear(); hud.text('where', s.where); hud.text('net', 'Crew of 2\nKitty 4/24'); hud.vis('aidbtn', true);
      const line = { who: 'mikey', text: LINE, vo: false };
      const d = { sc: { loud: s.loud }, goalText: s.goal, counter: s.counter, clock: s.clock, meters: s.meters, widget: s.widget, choice: s.choice || null, markers: [],
        voice: s.choice ? null : { line, t: 0.1, dur: 5 }, talk: null, game: s.prompt ? { prompt: s.prompt } : null };
      if (s.choice) hud.choose(s.choice, () => {});
      if (s.card) hud.card(s.card);
      if (s.help) hud.hint(s.help);
      hud.pads(s.controls || null, s.widget, s.game);
      hud.update(d, 0.016, { voiced: true, controls: s.controls || null, stage: null });
    };
    if (shot !== undefined) { show(states[shot]); return []; }
    const out = [];
    states.forEach((s, i) => {
      show(s); const bad = m => out.push([i, m]);
      const walk = document.createTreeWalker($('hud'), NodeFilter.SHOW_TEXT), r = document.createRange();
      for (let n; (n = walk.nextNode());) {
        if (!n.data.trim() || !seen(n.parentElement)) continue;
        r.selectNodeContents(n); const id = n.parentElement.closest('[id]').id;
        for (const q of r.getClientRects()) {
          if (q.right > core[0] && q.left < core[2] && q.bottom > core[1] && q.top < core[3]) { bad(`middle ${id}: ${n.data.slice(0, 30)}`); break; }
          if (q.left < -1 || q.right > W + 1 || q.top < -1 || q.bottom > H + 1) { bad(`offscreen ${id}: ${n.data.slice(0, 30)}`); break; }
        }
      }
      const G = ['tl', 'tr', 'bottom', 'pads', 'choices', 'card'].map(id => [id, boxes(id)]);
      for (let a = 0; a < G.length; a++) for (let c = a + 1; c < G.length; c++) if (G[a][1].some(x => G[c][1].some(y => hit(x, y)))) bad(`overlap ${G[a][0]} ${G[c][0]}`);
      for (const k of document.querySelectorAll('#pads button')) if (seen(k) && k.firstChild.scrollWidth > k.clientWidth + 2) bad(`cramped pad: ${k.textContent}`);
    });
    return out;
  }, [states, touch, LINE, process.env.SHOT !== undefined ? +process.env.SHOT : undefined]);
  if (process.env.SHOT !== undefined) await p.screenshot({ path: `/tmp/layout-${w}x${h}${touch ? 't' : ''}.png` });
  for (const [i, m] of found) { const k = `${w}x${h}${touch ? ' touch' : ''} ${m.split(':')[0]}`; if (!faults.has(k)) faults.set(k, []); faults.get(k).push(`#${i} ${states[i].at} ${m.split(': ')[1] || ''}`); }
  await p.close();
}
await b.close(); srv.close();
for (const [k, v] of faults) console.log(`${k} x${v.length}  e.g. ${v[0]} | ${v[v.length >> 1]}`);
console.log(faults.size ? `${faults.size} kinds of layout fault` : `layout: ${states.length} real HUD states keep to the edges on every screen OK`);
process.exit(faults.size ? 1 : 0);
