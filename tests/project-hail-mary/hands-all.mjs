// Solves every stage of every puzzle, and every joint mission from both seats, through real input.
// HOW=click|tap|keys  SIZE=1280x720  ONLY=regex  FROM=0 TO=99 (chapters)  CREW=0 leaves out joint missions.
// CHROME=... NODE_PATH=... node tests/project-hail-mary/hands-all.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { play, hurry } from './hands.mjs';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.PHM_URL ?? 'http://localhost:8766/games/project-hail-mary/';
const how = process.env.HOW || 'click', [width, height] = (process.env.SIZE || (how === 'tap' ? '390x844' : '1280x720')).split('x').map(Number);
const engine = process.env.BROWSER || 'chromium';
const browser = engine === 'chromium' ? await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] }) : await pw[engine].launch();
const errors = [], failed = [];
try {
  const p = await browser.newPage({ viewport: { width, height }, hasTouch: how === 'tap' });
  p.on('pageerror', e => errors.push(e.stack || e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + '?debug&q=min');
  await p.waitForFunction(() => window.PHM, null, { timeout: 90000 });
  await hurry(p);
  const jobs = await p.evaluate(async ([from, to, crew]) => {
    const { app, E, CHAPTERS } = PHM, { KINDS, make } = await import(new URL('core/missions.js', location.href).href);
    app.frozen = true;
    const css = document.createElement('style'); css.textContent = '*{animation:none!important;transition:none!important}'; document.head.append(css);
    window.start = async j => {
      let g;
      if (j.id) g = PHM.play(j.id, { cues: {} });
      else {
        const d = make(j.kind, 11 + j.me, 1, j.lead);
        g = PHM.play('explore', { puzzle: { title: d.title, partner: 'rocky', stages: [d] }, cues: {} });
        g.begin = async () => { g.log = []; g.opts = {}; await g.mount(d, E.create(d, { seed: 3, duo: 1, human: j.me }), j.me); };
      }
      g.done.then(r => { window.result = r; }); window.result = null;
      await g.ready;
    };
    const out = CHAPTERS.slice(from, to).flatMap(c => c.plays.map(b => ({ id: b.id, name: b.id })));
    if (crew) for (const kind of KINDS) for (const me of [0, 1]) out.push({ kind, me, lead: 0, name: `crew-${kind}-${me}` });
    return out;
  }, [+process.env.FROM || 0, +process.env.TO || 99, process.env.CREW !== '0']);
  let n = 0, inputs = 0;
  for (const j of jobs.filter(j => !process.env.ONLY || new RegExp(process.env.ONLY).test(j.name))) {
    await p.evaluate(j => window.start(j), j);
    try {
      const r = await play(p, { how });
      const res = await p.evaluate(() => window.result);
      assert.ok(res?.won && !res.skipped, `${j.name} not solved: ${JSON.stringify(r)} ${await p.evaluate(() => document.getElementById('sheet').textContent)}`);
      if (!j.kind || j.kind !== 'breed') assert.ok(!res.miss || (await p.evaluate(() => PHM.app.game.d.k)) === 'grow', `${j.name}: ${res.miss} mistakes`);
      inputs += r.made; n++;
    } catch (e) { failed.push(e.message.split('\n')[0]); console.log('FAIL', j.name, e.message.split('\n')[0]); }
  }
  console.log(`hands (${how} ${width}x${height}): ${n} puzzles solved with ${inputs} inputs, ${failed.length} failed`);
  assert.deepEqual(errors, []); assert.deepEqual(failed, []);
} finally { await browser.close(); }
