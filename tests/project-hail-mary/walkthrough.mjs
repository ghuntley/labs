// Walks the whole story in a real browser with staging switched on: every scene, entrance, exit, pose and effect,
// every choice, and every stage of every puzzle played to its end through its view.
// FROM and TO pick a range of chapters. PICK=n shifts which answers are taken. SIZE=390x844 walks it on a phone.
// Q=high walks it with the full set dressing built. CREW=1 also plays every kind of joint mission from both seats.
// CHROME=... NODE_PATH=... node tests/project-hail-mary/walkthrough.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.PHM_URL ?? 'http://localhost:8766/games/project-hail-mary/';
const [width, height] = (process.env.SIZE || '640x360').split('x').map(Number);
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
try {
  const p = await browser.newPage({ viewport: { width, height } });
  p.on('pageerror', e => errors.push(e.stack || e.message));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|GPU stall|WebGL|AudioContext|autoplay/.test(m.text())) errors.push(m.text()); });
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + `?debug&q=${process.env.Q || 'min'}&ch=${+process.env.FROM || 0}`);
  await p.waitForFunction(() => window.PHM?.app.director, null, { timeout: 90000 });
  await p.evaluate(async ([to, shift, crew]) => {
    const { app, T, E, step } = PHM, st = app.stage, $ = id => document.getElementById(id);
    app.frozen = true; T.fadePerS = 200; T.resultGuardS = 0; app.sound.setVolume('voice', 0);
    const W = window.W = { ch: 0, lines: 0, games: 0, stages: 0, moves: 0, picks: 0, missions: 0, sets: new Set(), done: false, odd: [], at: '' };
    const nap = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    const finite = (...v) => v.every(Number.isFinite);
    const odd = m => { if (!W.odd.includes(m)) W.odd.push(m); };
    const camOk = where => { const c = st.cam; if (!finite(c.x, c.y, c.z, c.size, c.yaw, c.pitch)) odd(`camera at ${where}`); };
    let seen = null, idle = 0, counted = null;
    const drive = (g, where, send) => {
      if (g.loading || !g.view) return;
      if (seen !== g.view) { seen = g.view; idle = 0; W.stages++; for (let i = 0; i < 4; i++) step(0.1); camOk(where); if (g.myTurn) g.hint(); }
      if (g.s.over) { step(0.2); return; }
      let moved = false;
      for (const r of [1 - g.me, g.me]) { const a = E.ai(g.s, g.d, r); if (a && send(r, a)) { moved = true; W.moves++; break; } }
      idle = moved ? 0 : idle + 1;
      if (idle > 20) { odd(`stuck in ${where}`); idle = 0; g.skip(); return; }
      for (let i = 0; i < 3; i++) step(0.1);
      camOk(where);
    };
    (async () => {
      while (!W.done) {
        await nap();
        const d = app.director, b = document.body.dataset;
        if (b.screen === 'error') return;
        if (!d || d.ch >= to) break;
        W.ch = d.ch; W.at = `${b.ch}:${b.beat} ${b.sheet || ''}`;
        if (b.loading) { await new Promise(r => setTimeout(r, 5)); continue; }
        step(0.1);
        const g = app.game;
        if (b.sheet === 'result') { if (d.ch >= PHM.CHAPTERS.length) break; odd(`lost at ${W.at}`); $('alt1').click(); }
        else if (b.sheet) $('go')?.click();
        else if (g?.el && b.screen === 'play' && !g.over) {
          if (counted !== g) { counted = g; W.games++; }
          W.at = `${g.P.id}:${g.i}`;
          g.aiT = 1e9; g.hurryUp(); g.queue.length = 0;
          drive(g, W.at, (r, a) => g.apply(r, a));
        } else if (d.pick) d.pick((W.picks++ + shift) % document.querySelectorAll('#choices button').length);
        else if (d.line && d.line.t > 0.8) {
          const v = app.view; W.lines++; if (v) W.sets.add(v.id);
          camOk(W.at);
          for (const a of v?.actors.values() || []) {
            if (!finite(a.pos.x, a.pos.y, a.pos.z, a.yaw)) odd(`${a.id} at ${W.at}`);
            if (a.spotName && !v.kit.spots[a.spotName]) odd(`no spot ${a.spotName} in ${v.id}`);
            if (a.kind === 'person' && !a.p) odd(`no body for ${a.key}`);
          }
          d.done();
        }
      }
      if (crew) {
        const { KINDS, make } = await import(new URL('core/missions.js', location.href).href);
        const { Game } = await import(new URL('js/play/game.js', location.href).href);
        for (const kind of KINDS) for (const me of [0, 1]) for (const lead of [0, 1]) {
          const d = make(kind, 11 + me, lead ? 2 : 0, lead), s = E.create(d, { seed: 3, duo: 1, human: me });
          app.enter('free');
          const g = new Game(app, { puzzle: { title: d.title, partner: 'rocky', stages: [d] }, cues: {} });
          g.begin = async () => { g.log = []; g.opts = {}; await g.mount(d, s, me); };
          app.run(g); await g.ready; g.aiT = 1e9; W.at = `${kind}/${me}/${lead}`;
          for (let i = 0; i < 800 && !g.over && !g.s.over; i++) { drive(g, W.at, (r, a) => g.apply(r, a)); if (i % 20 === 0) await nap(); }
          if (g.s.over !== 1) odd(`${W.at} not won`);
          for (let i = 0; i < 5; i++) step(0.1);
          W.missions++;
        }
      }
      W.done = true;
    })().catch(e => { console.error(e.stack || String(e)); W.done = true; });
  }, [+process.env.TO || 99, +process.env.PICK || 0, !!process.env.CREW]);
  let last = '', since = Date.now();
  for (;;) {
    await p.waitForTimeout(2000);
    const w = await p.evaluate(() => ({ ...W, sets: W.sets.size }));
    if (errors.length) { console.log('at', w.at); break; }
    if (w.done) { console.log(`walkthrough: ${w.lines} lines, ${w.picks} choices, ${w.games} puzzles, ${w.stages} stages, ${w.moves} moves, ${w.sets} scenes, ${w.missions} missions`); assert.deepEqual(w.odd, []); break; }
    const now = w.at + w.moves + w.lines;
    if (now !== last) { last = now; since = Date.now(); } else assert.ok(Date.now() - since < 60000, 'stalled at ' + w.at);
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
