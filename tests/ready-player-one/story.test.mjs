import test from 'node:test';
import assert from 'node:assert/strict';
import { STORY, SIDE, LORE, scoreboard } from '../../games/ready-player-one/core/story.js';
import { layout, ZONES, ZONE_IDS } from '../../games/ready-player-one/core/zones.js';
import { CAST, FOES, ALLIES, FORMS, OUTFITS, RELICS } from '../../games/ready-player-one/core/data.js';
import { MODELS } from '../../games/ready-player-one/core/models.js';
import { GAMES } from '../../games/ready-player-one/core/arcade.js';
import { Game, saveAt, visitAt, gearById, MAP_ZONES, loreZone } from '../../games/ready-player-one/core/game.js';
import { Bot } from '../../games/ready-player-one/core/bot.js';
import { validSave } from '../../games/ready-player-one/core/live.js';
import { T } from '../../games/ready-player-one/core/tuning.js';
import { script, voiceKey } from '../../games/ready-player-one/core/script.js';

test('every chapter refers to real places, people and things', () => {
  assert.equal(STORY.length, 40); assert.equal(LORE.length, 40);
  STORY.forEach((q, i) => {
    assert.equal(q.n, i); assert.ok(q.title && q.sum && q.steps.length);
    if (q.outfit) assert.ok(OUTFITS[q.outfit]);
    for (const s of q.steps) {
      const L = layout(s.zone), at = `${q.n}:${s.k}:${s.goal || ''}`;
      if (s.k === 'travel') { assert.ok(ZONES[s.to], at); if (s.at) assert.ok(layout(s.to).spots[s.at], at); }
      else for (const a of [].concat(s.at || [])) assert.ok(L.spots[a], at + ' ' + a);
      if (s.who) assert.ok(CAST[s.who], at);
      for (const [w, c] of Object.entries(s.cast || {})) { assert.ok(CAST[w]?.look, at); assert.ok(L.spots[[].concat(c)[0]], at); }
      for (const w of s.waves || []) for (const f in w) assert.ok(FOES[f], at);
      if (s.game) assert.ok(GAMES[s.game], at);
      if (s.item) assert.ok(MODELS[s.item], at);
      for (const a of s.ally || []) assert.ok(ALLIES[a], at);
      if (s.form) assert.ok(FORMS[s.form], at);
      if (s.outfit) assert.ok(OUTFITS[s.outfit], at);
      if (s.give) assert.ok(RELICS[s.give] && MODELS[RELICS[s.give][1]], at);
      for (const g of s.gear || []) assert.ok(gearById(g), at);
      for (const t of [...(s.show || []), ...(s.hide || []), ...(s.reveal || [])]) assert.ok([...L.items, ...L.signs, ...L.fx].some(i => i.tag === t), at + ' ' + t);
      for (const l of [...s.lines, ...(s.opts || []).flatMap(o => o.lines)]) assert.ok(CAST[l.who], at + ' ' + l.who);
      for (const qs of s.qs || []) assert.ok(qs.length >= 3, at);
    }
    assert.ok(!ZONES[loreZone(q)].story);
  });
  for (const c of SIDE) { assert.ok(layout(c.zone).spots[c.at], c.id); for (const w of c.foes) for (const f in w) assert.ok(FOES[f]); }
  for (const id of ZONE_IDS) for (const e of layout(id).exits) assert.ok(e.to[0] === '*' ? ['map', 'board', 'shop', 'back'].includes(e.to.slice(1)) || GAMES[e.to.slice(1)] : ZONES[e.to], id + '>' + e.to);
  assert.ok(MAP_ZONES.length > 15);
});

test('the autopilot finishes the whole novel without warping', () => {
  const g = new Game(saveAt(0), { crowd: 0.3 }); g.start();
  const b = new Bot({ skipGames: true }), dt = 1 / 30, relics = [];
  let key = '', t0 = 0;
  while (!g.modal?.end) {
    const k = g.cur.ch + '.' + g.cur.st; if (k !== key) { key = k; t0 = g.t; }
    assert.ok(g.t - t0 < 400, 'stuck at ' + k);
    g.step(dt, b.input(g, dt));
    for (const e of g.events) { if (e.k === 'save') assert.ok(validSave(g.d), k); if (e.k === 'relic') relics.push(e.id); }
    g.events.length = 0;
  }
  assert.equal(b.warps, 0); assert.equal(g.d.ch, 40); assert.equal(g.d.lvl, 99);
  for (const r of ['copper', 'jade', 'crystal', 'egg']) assert.ok(relics.includes(r));
  g.proceed(false); assert.equal(g.zone, 'incipio'); assert.equal(g.goal.kind, 'free');
});

test('any step can be resumed from a save', () => {
  for (const q of STORY) for (let i = 0; i < q.steps.length; i += 3) {
    const d = saveAt(q.n); d.st = i; const g = new Game(d, { crowd: 0 }); g.start();
    assert.equal(g.zone, q.steps[i].zone); assert.ok(g.run && g.goal);
    g.step(1 / 30, {});
  }
});

test('replaying a chapter leaves progress alone', () => {
  const g = new Game(saveAt(12), { crowd: 0, god: true }); const before = { ...g.d };
  g.start({ replay: 9 }); const b = new Bot({ skipGames: true });
  while (g.modal?.k !== 'chapter') { g.step(1 / 30, b.input(g, 1 / 30)); g.events.length = 0; }
  assert.ok(g.modal.replay); assert.equal(g.d.ch, before.ch); assert.equal(g.d.cr, before.cr); assert.equal(g.cur.ch, 12);
});

test('any chapter can be visited on a borrowed hero', () => {
  const mine = saveAt(3); mine.skin = 2; const before = JSON.stringify(mine);
  for (const q of STORY) {
    const d = visitAt(q.n, mine); assert.ok(validSave(d));
    const g = new Game(d, { crowd: 0, visit: true }); g.start();
    assert.equal(g.cur.ch, q.n); assert.ok(g.level >= q.lvl); assert.equal(g.perkPoints, 0); assert.equal(g.d.skin, 2);
    if (q.n % 9 !== 8) continue;
    const b = new Bot({ skipGames: true }), t0 = g.t;
    while (g.modal?.k !== 'chapter') { assert.ok(g.t - t0 < 900, 'stuck in ' + q.n); g.step(1 / 30, b.input(g, 1 / 30)); g.events.length = 0; }
    assert.equal(g.d.ch, q.n + 1);
  }
  assert.equal(JSON.stringify(mine), before);
});

test('choices speak the hero line, quizzes forgive, skips advance', () => {
  const d = saveAt(8); d.st = STORY[8].steps.findIndex(s => s.k === 'choose');
  const g = new Game(d, { crowd: 0 }); g.start();
  for (let i = 0; i < 30; i++) g.step(1 / 30, {});
  assert.equal(g.modal.k, 'choose'); g.choose(0);
  assert.equal(g.modal.lines[0].who, 'me'); assert.equal(g.modal.lines[0].text, 'Joust? On horseback?');
  g.skipStep(); assert.equal(g.cur.st, d.st + 1);
  const d2 = saveAt(5); d2.st = STORY[5].steps.findIndex(s => s.k === 'quiz');
  const h = new Game(d2, { crowd: 0 }); h.start(); h.trigger();
  const wrong = h.modal.opts.findIndex(o => !o.ok); h.answer(wrong); assert.ok(h.modal.opts[wrong].off); assert.equal(h.modal.i, 0);
  h.answer(h.modal.opts.findIndex(o => o.ok)); assert.equal(h.modal.i, 1);
});

test('shops, perks, travel and contracts', () => {
  const g = new Game(saveAt(20), { crowd: 0, god: true, quick: true }); g.start({ zone: 'incipio' });
  g.d.cr = 100000; const hp = g.sim.st.hp;
  assert.ok(g.buy('amulet')); assert.ok(!g.buy('amulet')); assert.ok(g.sim.st.hp > hp); assert.equal(g.d.cr, 75000);
  assert.ok(!g.buy('vorpal'));
  const pts = g.perkPoints; assert.ok(g.pickPerk(g.perkOffer()[0])); assert.equal(g.perkPoints, pts - 1);
  assert.equal(g.travel('chthonia'), false);
  g.accept(0); assert.equal(g.side.id, 's_kobold');
  const b = new Bot({ side: true }); let n = 0;
  while (g.side && n++ < 30 * 300) { g.step(1 / 30, b.input(g, 1 / 30)); g.events.length = 0; }
  assert.ok(g.sideDone(0)); assert.ok(g.score > g.d.sc);
  const pg = g.pages[0]; if (pg) { g.sim.place(pg); g.step(1 / 30, {}); assert.ok(g.loreFound(pg.n)); }
  assert.ok(validSave(g.d));
});

test('the scoreboard follows the story', () => {
  assert.ok(scoreboard(0, 0).every(r => r.name === 'JDH'));
  assert.equal(scoreboard(12, 110000)[0].name, 'Parzival');
  assert.ok(scoreboard(22, 110000)[0].name === 'Art3mis');
  assert.ok(!scoreboard(26, 128000).some(r => r.name === 'Daito'));
  assert.equal(scoreboard(30, 353000).length, 10);
});

test('the voice script covers every line once', () => {
  const packs = script(), keys = new Set();
  for (const ls of Object.values(packs)) for (const l of ls) { assert.ok(!keys.has(l.key)); keys.add(l.key); }
  for (const q of STORY) for (const s of q.steps) for (const l of s.lines) assert.ok(keys.has(voiceKey(l.who, l.text)));
  assert.equal(Object.keys(packs).length, 41);
});

test('autosave brings the player back to the same spot', () => {
  const again = g => { g.mark(); assert.ok(validSave(g.d)); const h = new Game(JSON.parse(JSON.stringify(g.d)), { crowd: 0, god: true }); h.start(); return h; };
  const near = (a, b) => Math.hypot(a.sim.p.x - b.sim.p.x, a.sim.p.z - b.sim.p.z) < 0.3;
  const walk = (g, s) => { const b = new Bot({ skipGames: true }); for (let i = 0; i < s * 30; i++) { g.step(1 / 30, b.input(g, 1 / 30)); g.events.length = 0; } };
  // partway to an objective
  let d = saveAt(7); d.st = STORY[7].steps.findIndex(s => s.k === 'go');
  let g = new Game(d, { crowd: 0, god: true }); g.start(); walk(g, 3);
  let h = again(g); assert.equal(h.zone, g.zone); assert.equal(h.cur.st, g.cur.st); assert.ok(h.run && near(g, h));
  // collected pickups stay collected
  const q = STORY.find(q => q.steps.some(s => s.k === 'get')); d = saveAt(q.n); d.st = q.steps.findIndex(s => s.k === 'get');
  g = new Game(d, { crowd: 0, god: true }); g.start(); g.sim.place(g.items[0]); g.step(1 / 30, {});
  assert.ok(g.items[0].got); h = again(g); assert.ok(h.items[0].got); assert.equal(h.items[1].x, g.items[1].x);
  // a fight resumes at the wave reached
  const f = STORY.find(q => q.steps.some(s => s.waves?.length > 1)); d = saveAt(f.n); d.st = f.steps.findIndex(s => s.waves?.length > 1);
  g = new Game(d, { crowd: 0, god: true }); g.start(); g.sim.place(g.run.at); g.step(1 / 30, {});
  for (const e of g.run.foes) g.sim.kill(e);
  for (let i = 0; i < 90 && g.run.wave < 2; i++) g.step(1 / 30, {});
  assert.equal(g.run.wave, 2); h = again(g); assert.ok(!h.goal.fighting); h.step(1 / 30, {}); assert.equal(h.run.wave, 2); assert.ok(h.run.foes.length);
  // free roam and an open contract
  g = new Game(saveAt(20), { crowd: 0, god: true }); g.start(); g.travel('gygax'); g.accept(0); for (let i = 0; i < 30; i++) g.step(1 / 30, { mx: 0, mz: 1 });
  h = again(g); assert.equal(h.zone, 'gygax'); assert.ok(h.roam && !h.run && near(g, h)); assert.equal(h.side.i, 0);
  h.follow(); assert.ok(h.run);
  // a nonsense position falls back to the step's start
  d = saveAt(7); d.at = [ZONE_IDS.indexOf(STORY[7].zone) + 1, 99999, 0, 99999, 0, 0, 0, 0];
  h = new Game(d, { crowd: 0 }); h.start(); assert.ok(h.run && Math.hypot(h.sim.p.x, h.sim.p.z) < 5000);
});

test('conversations keep a natural distance and shared moments bring people together', () => {
  const at = (ch, st) => { const d = saveAt(ch); d.st = st; const g = new Game(d, { crowd: 0, god: true }); g.start(); return g; };
  const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), wait = g => { for (let i = 0; i < 20; i++) g.step(1 / 30, {}); };
  let g = at(9, 0), e = g.run.cast.art3mis;
  g.sim.place({ x: e.x + 0.5, y: e.y, z: e.z + 0.3 }); g.trigger();
  assert.ok(Math.abs(gap(g.sim.p, e) - T.talkDistM) < 0.05);
  let seen = 0;
  for (const q of STORY) q.steps.forEach((s, i) => {
    if (!s.touch) return;
    for (const pick of s.opts ? s.opts.keys() : [0]) {
      g = at(q.n, i); e = g.speaker(s.touch.who || s.who); assert.ok(e, `${q.n}.${i}`);
      g.sim.place(g.sim.freeSpot(e.x, e.z, 2.5, e.y)); if (g.immediate) wait(g); else g.trigger();
      if (s.opts) g.choose(pick);
      while (!g.sim.p.mate && g.modal?.k === 'talk') g.advance();
      assert.equal(g.sim.p.pose, s.touch.pose); assert.equal(e.pose, s.touch.pose);
      const was = e.a; wait(g); assert.equal(e.a, was);
      assert.ok(Math.abs(gap(g.sim.p, e) - T.touchDistM[s.touch.pose]) < 0.1);
      assert.ok(!g.sim.L.blocked(g.sim.p.x, g.sim.p.z, g.sim.p.y, 0.2), `${q.n}.${i} stands in the open`);
      if (s.touch.outfit) assert.equal(g.outfit().key, s.touch.outfit);
      g.advance(true); assert.ok(!g.sim.p.mate); seen++;
    }
  });
  assert.ok(seen >= 4);
});

test('the hosts on Chthonia wait, fight, and the sky turns crimson', () => {
  const at = (ch, st) => { const d = saveAt(ch); d.st = st; const g = new Game(d, { crowd: 0, god: true }); g.start(); return g; };
  let g = at(34, 1); assert.ok(g.tags.army && g.tags.shield && !g.tags.war);
  g = at(35, 1); assert.ok(g.tags.army && g.tags.war && !g.tags.shield); assert.equal(g.look, 'chthonia');
  g = at(35, 5); assert.equal(g.look, 'crimson');
  g = new Game(saveAt(39), { crowd: 0 }); g.start({ zone: 'chthonia' }); assert.ok(!g.tags.army && !g.tags.war);
});
