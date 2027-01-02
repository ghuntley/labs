// Checks that words stay at the edges of the screen and controls stay reachable on
// phones, tablets and desktops. ENGINE=webkit runs it in WebKit; SHOTS=dir saves pictures.
// Needs a server, playwright-core on NODE_PATH and CHROME for Chromium.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.DCC_URL ?? 'http://localhost:8766/games/dungeon-crawler-carl/';
const engine = process.env.ENGINE || 'chromium';
const browser = engine === 'webkit' ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const SIZES = {
  touch: [[390, 844], [375, 667], [360, 740], [844, 390], [667, 375], [820, 1180], [1180, 820]],
  desk: [[1280, 720], [1920, 1080], [1024, 640]],
};
if (process.env.SIZES) for (const k in SIZES) SIZES[k] = SIZES[k].filter(s => process.env.SIZES.split(',').includes(s.join('x')));

const LONG = "Chicken vindaloo, spice four, on biryani with garlic spinach naan. No lamb. They took Tally's lamb for a mob on floor two. And for Your Highness, fresh salmon in the morning.";
const CARD = ['card', 'Enchanted Crown of the Sepsis Sovereign', 'Fleeting. Unique*. +5 Intelligence, +5 Good First Impression, 15% chance to inflict Sepsis. WARNING: the wearer joins the line of succession of the Blood Sultanate on floor nine, forever. To leave that floor, every other royal must die.'];

/** Runs in the page. Returns what is wrong with the current layout. */
function probe(strict) {
  const W = innerWidth, H = innerHeight, out = [], $ = id => document.getElementById(id);
  const seen = e => { for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false; } return true; };
  const walk = document.createTreeWalker($('hud'), NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const e = n.parentElement;
    if (!n.data.trim() || e.closest('#cmenu') || !seen(e)) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    const clip = e.closest('#boxloot, .panel')?.getBoundingClientRect();
    for (const q of r.getClientRects()) {
      if (!q.width || (clip && (q.top >= clip.bottom || q.bottom <= clip.top))) continue;
      const id = e.closest('[id]').id;
      // the middle of the screen belongs to the game; panels docked at an edge may reach further
      const [mx, my] = strict ? [0.3, 0.36] : [0.35, 0.44];
      if (strict !== 2 && q.right > W * mx && q.left < W * (1 - mx) && q.bottom > H * my && q.top < H * (1 - my)) out.push(`${id} in the middle: "${n.data.slice(0, 30)}" at y=${Math.round(q.top)}`);
      if (q.right > W + 2 || q.left < -2 || q.bottom > H + 2 || q.top < -2) out.push(`${id} off screen: "${n.data.slice(0, 30)}"`);
    }
  }
  if ($('plates').textContent.trim() || $('marker').textContent.trim()) out.push('words over the world');
  const box = e => { if (!e || !seen(e)) return null; const r = e.getBoundingClientRect(); return r.width && r.height ? r : null; };
  const parts = ['me', 'cat', 'goal', 'feed', 'clock', 'showtag', 'boss', 'timer', 'target', 'raid', 'callrow', 'banner', 'toasts', 'ratings', 'crawl', 'minimap', 'bark', 'hint', 'refuse', 'prompt', 'ridehud', 'hotbar', 'stick', 'talkbox', 'talkctl', 'btn-pause', 'btn-menu'].map(id => [id, box($(id))]);
  for (const b of document.querySelectorAll('#pads button')) parts.push([b.id, box(b)]);
  for (const p of document.querySelectorAll('#hud section:not([hidden]) > .panel')) parts.push([p.parentNode.id, box(p)]);
  const on = parts.filter(p => p[1]);
  for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
    const [a, A] = on[i], [b, B] = on[j];
    if (A.left < B.right - 2 && B.left < A.right - 2 && A.top < B.bottom - 2 && B.top < A.bottom - 2) out.push(`${a} overlaps ${b}`);
  }
  for (const b of document.querySelectorAll('#hud button')) {
    const r = box(b); if (!r || b.closest('#menubody, #tabs')) continue;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!b.contains(hit) && !b.disabled) out.push(`${b.id || b.dataset.act || b.textContent} cannot be pressed`);
  }
  return [...new Set(out)];
}

const faults = [], errors = [];
for (const kind of ['touch', 'desk']) {
  const sizes = SIZES[kind]; if (!sizes.length) continue;
  const touch = kind === 'touch';
  const ctx = await browser.newContext({ viewport: { width: sizes[0][0], height: sizes[0][1] }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(e.message));
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + '?debug&q=min');
  await p.waitForFunction(() => window.DCC && DCC.screen === 'title');
  await p.evaluate(() => { DCC.prefs.auto = false; DCC.prefs.online = false; DCC.prefs.hints = false; document.body.classList.add('calm'); });
  if (!process.env.SHOTS) await p.evaluate(() => { DCC.view.render = () => {}; });
  const frames = () => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
  const go = (ch, beat, talk = false) => p.evaluate(async ([ch, beat, talk]) => {
    await DCC.launch(ch, { beat }); const g = DCC.game; g.god = true; g.noFeats = true;
    if (!talk) while (g.mode === 'talk') g.skipTalk();
    if (g.goal) g.goal.barks = [];
    DCC.hud.bannerT = 0.001;
  }, [ch, beat, talk]).then(frames);
  const check = async (name, strict = true, each) => {
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await p.waitForFunction(w => DCC.stage.w === w, width);
      await p.evaluate(() => { DCC.hud.arrange(); DCC.hud.slowT = 0; DCC.hud.sig = ''; });
      if (each) await each();
      await frames(); await p.waitForTimeout(60); await frames();
      for (const f of await p.evaluate(probe, strict)) faults.push(`${width}x${height} ${name}: ${f}`);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${width}x${height}-${name}.png` });
    }
  };
  const say = list => p.evaluate(list => { const g = DCC.game; g.seq(list, () => g.setMode('play')); }, list).then(frames);

  await go(30, 0, true);
  await p.evaluate(() => DCC.hud.banner('Chapter 30 · Floor 2', 'A Rather Long Chapter Title', 'Welcome back, crawler', 600));
  await say([['say', 'carl', LONG + ' ' + LONG.slice(0, 70)]]); await check('talk');
  await say([CARD]); await check('card');
  await say([['ach', 'Trailblazing Crazy Cat Lady', LONG.slice(0, 120), { tier: 'legendary', kind: 'Pet', items: [] }]]); await check('achievement');
  await go(14, 1, true); await p.evaluate(() => DCC.hud.banner('Chapter 14 · Floor 1', 'The Premiere', '', 600)); await check('show');

  await go(9, 5);
  const bark = (who, title) => p.evaluate(([who, t, title]) => { DCC.hud.bark(who, t, 600, title); }, [who, LONG, title]);
  await p.evaluate(() => { const g = DCC.game, o = g.goalPoint(); DCC.hud.hint('Red on the ground means pain · roll clear', 600); g.place(o.x + 1, o.z); });
  await p.waitForSelector('#prompt:not([hidden])'); await check('prompt', true, () => bark('card', 'Clurichaun Rev-Up Consultant, Level 3'));
  await go(8, 5); await p.evaluate(() => { const g = DCC.game, o = g.goalPoint(); g.place(o.x + 1, o.z); });
  await p.waitForSelector('#prompt:not([hidden])'); await check('prompt2', true, () => bark('donut'));

  await go(40, 7);
  await p.evaluate(() => {
    const g = DCC.game, h = DCC.hud; g.goal.engaged = true; g.goal.hold = 600;
    const f = g.spawnFoe('goblin', g.p.x + 2, g.p.z + 3, { hpK: 50 }); f.hp = f.max * 0.6; h.focus = f; h.focusT = 600;
    h.hint('Red on the ground means pain · roll clear', 600); h.refuse('Not ready yet'); h.refuseT = 600;
    h.callout('Perfect dodge!'); h.num('theirhit', 120, 'crit'); h.num('myhit', 22, 'hurt'); for (const k in h.hits) h.hits[k].t = 600;
    for (let i = 0; i < 6; i++) { h.feed('Codex: Something found', 'dim'); h.chat('get him carl'); }
    h.toast({ icon: 'trophy', kicker: 'New achievement!', title: 'Overkill Is a Compliment', text: 'Six kills with one blast. The structural engineers are weeping.', extra: 'Reward: Gold Adventurer Box', dur: 600 });
    g.p.buffs.iron = 600; g.p.debuffs.poison = 600;
  });
  await check('crowded', true, () => bark('carl'));

  await go(26, 6); await p.evaluate(() => { DCC.game.goal.intro = 600; }); await check('intro', false);
  await p.evaluate(() => { DCC.game.goal.intro = 0.001; }); await p.waitForSelector('#boss:not([hidden])'); await check('boss', true, () => bark('donut'));

  await go(21, 1); await check('ride', true, () => bark('donut'));
  await go(40, 3); await check('chase', true, () => bark('donut'));
  await go(9, 6); await p.waitForSelector('#ask:not([hidden])'); await check('ask', false);
  await go(5, 3); await p.waitForSelector('#boxes:not([hidden])'); await p.evaluate(() => DCC.scenes.openAll()); await check('boxes', false);
  await go(32, 6); await p.waitForSelector('#craft:not([hidden])'); await check('craft', false);
  await go(13, 4); await p.evaluate(() => DCC.game.fail('Caught by the Rage Elemental')); await p.waitForSelector('#dead:not([hidden])'); await check('dead', 2);
  await p.evaluate(() => { const g = DCC.game; g.retry(); g.score(500); g.endChapter(); }); await p.waitForSelector('#end:not([hidden])'); await check('end', 2);
  await ctx.close();
}
await browser.close();
for (const f of faults) console.log(f);
assert.deepEqual(errors, []);
assert.equal(faults.length, 0, 'layout faults');
console.log(`layout (${engine}): text keeps to the edges and controls stay reachable OK`);
