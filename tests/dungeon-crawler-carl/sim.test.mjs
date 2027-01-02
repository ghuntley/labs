import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { compile, OUT } from './compile.mjs';
import { CHAPTERS } from '../../games/dungeon-crawler-carl/story/chapters.js';
import { Game, emptyInput, parseWave } from '../../games/dungeon-crawler-carl/core/game.js';
import { Bot } from '../../games/dungeon-crawler-carl/core/bot.js';
import * as S from '../../games/dungeon-crawler-carl/core/state.js';
import * as D from '../../games/dungeon-crawler-carl/core/data.js';
import { T } from '../../games/dungeon-crawler-carl/core/tuning.js';
import { rng, inShape } from '../../games/dungeon-crawler-carl/core/util.js';
import { walkable } from '../../games/dungeon-crawler-carl/core/layout.js';
import { spokenChoice, bossLine, captionPages } from '../../games/dungeon-crawler-carl/core/spoken.js';
import { LOOKS } from '../../games/dungeon-crawler-carl/js/looks.js';
import { Cues, lineKey, songFor } from '../../games/dungeon-crawler-carl/js/cues.js';
import { SFX, SONGS } from '../../games/dungeon-crawler-carl/js/sounds.js';
import { VOICE, PACKS } from '../../games/dungeon-crawler-carl/js/voice.js';
import { demux, decodeOpus } from '../../games/dungeon-crawler-carl/js/opus.js';
import { keymap, shapeStick, BINDABLE, codeOf } from '../../games/dungeon-crawler-carl/js/input.js';

const root = new URL('../../games/dungeon-crawler-carl/', import.meta.url);
const run = (g, sec, inp = emptyInput(), hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.update(1 / hz, inp); };
const beatOf = (ch, t) => CHAPTERS[ch - 1].beats.findIndex(b => b.t === t);
/** A game standing in play at the first beat of a kind. */
function at(ch, kind, o = {}) {
  const g = new Game({ ch, beat: beatOf(ch, kind), seed: 3, ...o });
  g.noFeats = true; while (g.mode === 'talk') g.skipTalk();
  g.drain(); return g;
}
const arena = (o) => { const g = at(24, 'fight', o); g.goal.waves = [[['goblin', 1]]]; g.goal.spawnT = 1e9; g.goal.queue = ['goblin']; return g; };

test('the compiled story is current and covers the whole book', () => {
  assert.equal(readFileSync(OUT, 'utf8'), compile(), 'run node tests/dungeon-crawler-carl/compile.mjs');
  assert.equal(CHAPTERS.length, 48);
  let page = 0;
  CHAPTERS.forEach((c, i) => {
    assert.equal(c.n, i + 1); assert.ok(SONGS[c.music], c.music);
    for (const b of c.beats) { assert.ok(b.p[0] >= page - 3 && b.p[0] <= page + 4, `gap before page ${b.p[0]}`); page = Math.max(page, b.p[1]); }
  });
  assert.ok(page >= 320);
});

test('every reference in the story resolves', () => {
  const seen = {};
  const look = spec => { const [id, lk] = String(spec).split(':'); const l = seen[id] = lk || seen[id] || D.DEFAULT_LOOK[id] || id; assert.ok(LOOKS[l], `look ${l}`); };
  const cmd = x => {
    const [c, a, b, d] = x;
    if (c === 'say') assert.ok(D.CAST[a], `speaker ${a}`);
    if (['give', 'take', 'equip'].includes(c)) assert.ok(D.ITEMS[a], a);
    if (c === 'learn') assert.ok(D.ABILITIES[a], a);
    if (c === 'skill') assert.ok(D.SKILLS[a], a);
    if (c === 'dskill') assert.ok(D.DSKILLS[a], a);
    if (c === 'npc' || c === 'spawn' || c === 'ally') look(a);
    const box = c === 'ach' ? d : ['box', 'dbox', 'fill'].includes(c) ? a : null;
    for (const [id] of box?.items || []) assert.ok(id === 'gold' || D.ITEMS[id], id);
  };
  for (const c of CHAPTERS) {
    c.cast.forEach(cmd);
    for (const b of c.beats) {
      for (const x of S.allCmds(b)) cmd(x);
      for (const ch of b.ch || []) cmd(ch[2]);
      if (b.t === 'fight') for (const w of b.a[0].split(';')) assert.equal(parseWave(w).length, w.split(',').length, w);
      if (b.t === 'boss') assert.ok(D.BOSSES[b.a[0]]);
      if (b.t === 'craft') assert.ok(D.RECIPES[b.a[0]]);
      if (b.t === 'ask') assert.ok(b.ch.length >= 2);
      if (b.t !== 'talk') assert.ok(b.goal, `chapter ${c.n} ${b.t} has no objective`);
    }
  }
  for (const m of [...Object.values(D.MOBS), ...Object.values(D.BOSSES)]) assert.ok(LOOKS[m.look], m.look);
  for (const l of Object.values(LOOKS)) if (l.model) assert.ok(existsSync(new URL(`assets/${l.model}.bin`, root)), l.model);
});

test('an autopilot plays the entire story from start to finish', () => {
  const g = new Game({ ch: 1, seed: 1, staged: true }), b = new Bot(g, { delay: 0.05, skill: 0.8 }), cues = new Cues(1);
  const bosses = new Set();
  for (let c = 1; c <= 48; c++) {
    if (c > 1) g.nextChapter();
    assert.equal(g.ch.n, c);
    let t = 0;
    while (g.mode !== 'end' && t < 900) {
      g.update(1 / 30, b.step(1 / 30)); t += 1 / 30;
      const ev = g.drain();
      for (const e of ev) {
        if (e.t === 'die' && e.e.boss) bosses.add(e.e.kind);
        const said = e.t === 'line' ? [e.line.who, e.line.text] : e.t === 'bark' ? [e.who, e.text] : e.t === 'card' ? ['card', e.text] : e.t === 'boss' ? ['boss', bossLine(e.def)] : e.t === 'ach' && !e.staged ? ['ach', e.text] : null;
        if (said) { const k = lineKey(...said); assert.ok(PACKS[String(c).padStart(2, '0')]?.[k] || PACKS.common?.[k], `unvoiced in chapter ${c}: ${said}`); }
      }
      for (const q of cues.frame(g, ev, 1 / 30)) if (q.voice) assert.ok(VOICE[q.voice], q.voice); else assert.ok(SFX[q.name], q.name);
      if (Math.random() < 0.01) { const s = songFor(g); assert.ok(s === null || SONGS[s], s); }
    }
    assert.equal(g.mode, 'end', `stuck in chapter ${c} beat ${g.bi} (${g.beat.t})`);
    assert.ok(S.validSave(S.toSave(g.s)));
  }
  assert.ok(g.s.done && g.result.last);
  assert.ok(bosses.size >= 4, [...bosses].join());
  assert.ok(g.s.ach.length >= S.ACH.length - 2 && g.s.lvl >= 12 && g.s.views[0] > 0);
});

test('any chapter can be entered cold', () => {
  for (const ch of [5, 11, 26, 35, 40, 47]) {
    const g = new Game({ ch, seed: 9, god: true, quick: true, state: S.fromSave(S.SAVE0, rng(2), ch) }), b = new Bot(g, { delay: 0.05 });
    for (let t = 0; t < 600 && g.mode !== 'end'; t += 1 / 30) { g.update(1 / 30, b.step(1 / 30)); g.events.length = 0; }
    assert.equal(g.mode, 'end', `chapter ${ch}`);
  }
});

test('saves round-trip and reject junk', () => {
  const s = S.stateAt(30, rng(1)); S.assign(s, 'str'); S.give(s, 'belt'); s.feats.push('k10'); s.kills = 12; s.score = 5000;
  const d = S.toSave(s); assert.ok(S.validSave(d));
  const r = S.fromSave(d, rng(1));
  assert.equal(r.ch, 30); assert.equal(r.pts.str, 1); assert.ok(S.count(r, 'belt')); assert.deepEqual(r.feats, ['k10']); assert.equal(r.kills, 12);
  assert.equal(S.toSave(S.stateAt(3, rng(1)), d).top, 30);
  for (const bad of [null, [], {}, { ...d, ch: 49 }, { ...d, pts: [1] }, { ...d, x: 1 }, { ...d, gold: -1 }]) assert.equal(S.validSave(bad), false);
});

test('stats, gear and loot', () => {
  const s = S.newState(); assert.equal(S.assign(s, 'str'), false);
  S.setLevel(s, 4); const hp = S.derive(s).hp; assert.ok(S.assign(s, 'con')); assert.ok(S.derive(s).hp > hp); assert.equal(S.freePts(s), 2);
  S.equip(s, 'gauntlet'); assert.equal(S.stats(s).str, S.BASE.str + 3); assert.ok(S.unequip(s, 'gauntlet'));
  S.addBox(s, { tier: 'gold', kind: 'Test', items: [] }); const got = S.openBox(s, s.boxes[0], rng(4)); assert.ok(got.length >= 2 && !s.boxes.length);
  for (const t in D.TIERS) for (const [id] of S.rollLoot(s, t, rng(8))) assert.ok(id === 'gold' || D.ITEMS[id]);
});

test('movement reaches full speed quickly at any frame rate', () => {
  const dist = hz => { const g = arena(); const x = g.p.x, z = g.p.z; run(g, 0.5, { mx: 1, mz: 0 }, hz); return Math.hypot(g.p.x - x, g.p.z - z); };
  const a = dist(30), b = dist(144);
  assert.ok(Math.abs(a - b) < 0.25, `${a} ${b}`); assert.ok(b > T.runSpeedMps * 0.4);
  const g = arena(); run(g, T.accelS + 0.05, { mx: 1, mz: 0 }); assert.ok(g.p.speed > T.runSpeedMps * 0.95);
  run(g, T.stopS + 0.05); assert.equal(g.p.speed, 0);
});

test('attacks buffer inside the window and expire outside it', () => {
  const g = arena();
  assert.ok(g.act('heavy'));
  const open = T.heavyS * 0.75;
  run(g, 0.05); assert.equal(g.act('light'), false); run(g, open); assert.notEqual(g.p.mv?.kind, 'light');
  run(g, 2); assert.ok(g.act('heavy')); run(g, open - T.bufferMs / 2000);
  g.act('light'); run(g, T.bufferMs / 1000); assert.equal(g.p.mv?.kind, 'light');
  g.act('light'); g.fail('test'); assert.equal(g.buf, null);
});

test('dodge roll grants invulnerability and a perfect dodge', () => {
  const g = arena(), f = g.spawnFoe('goblin', g.p.x + 1, g.p.z);
  assert.ok(g.act('roll')); run(g, 0.1);
  assert.equal(g.hurt(10, f), false); assert.ok(g.drain().some(e => e.t === 'dodge'));
  run(g, 1); assert.ok(g.hurt(10, f)); assert.equal(g.hurt(10, f), false, 'mercy window');
  run(g, T.mercyS + 0.05); assert.ok(g.hurt(10, f));
});

test('enemies telegraph before they hit and respect attack tokens', () => {
  const g = arena({ god: true });
  for (let i = 0; i < 6; i++) g.spawnFoe('goblin', g.p.x + Math.sin(i) * 3, g.p.z + Math.cos(i) * 3);
  let most = 0, winds = 0;
  for (let i = 0; i < 600; i++) { g.update(1 / 60); most = Math.max(most, g.tokens(false)); for (const e of g.drain()) if (e.t === 'windup') { winds++; assert.ok(e.dur >= 0.35); } }
  assert.ok(winds > 0 && most <= T.maxAttackers + 1);
  assert.ok(inShape({ shape: 'circle', x: 0, z: 0, r: 2 }, 1.9, 0) && !inShape({ shape: 'circle', x: 0, z: 0, r: 2 }, 2.1, 0));
});

test('abilities spend resources, cool down and refuse politely', () => {
  const g = arena(); g.time = 5; g.p.hp = g.p.max;
  assert.equal(g.act('heal'), false); assert.ok(g.drain().some(e => e.t === 'refuse'));
  g.p.hp = 10; const m = g.p.mana; assert.ok(g.act('heal')); assert.ok(g.p.hp > 10 && g.p.mana < m); assert.equal(g.act('heal'), false);
  S.give(g.s, 'dynamite', 2); const n = S.ammo(g.s, 'bomb'); assert.ok(g.act('bomb')); assert.equal(S.ammo(g.s, 'bomb'), n - 1);
  g.afflict('taint', 5); S.give(g.s, 'healscroll'); assert.equal(g.useItem('healscroll'), false);
  S.give(g.s, 'smoothie'); assert.ok(g.useItem('smoothie')); assert.ok(g.useItem('healscroll'));
});

test('a killing blast throws bodies away from its centre', () => {
  const g = arena({ god: true }); g.place(0, -6);
  const f = g.spawnFoe('goblin', 0, 0);
  g.blast({ x: 0, z: 1, r: 4, dmg: 1e6, team: 'ally', kind: 'bomb', from: g.p });
  assert.ok(f.dead); run(g, 1.5);
  assert.ok(f.z < -0.5 && f.z > -3, `thrown to ${f.z}`); assert.equal(f.kz, 0); assert.ok(walkable(g.L, f.x, f.z, 0.1));
});

test('hype fills into Fan Favorite', () => {
  const g = arena(); g.hype = 0; g.favorT = 0; const n = g.s.boxes.length;
  g.addHype(200); assert.ok(g.favorT > 0 && g.s.boxes.length === n + 1);
  run(g, T.favorS + 0.5); assert.ok(g.favorT <= 0);
});

test('death retries the same beat; skipping moves on', () => {
  const g = at(8, 'fight'); const bi = g.bi, kills = g.s.kills;
  g.s.kills += 5; g.fail('oops'); assert.equal(g.mode, 'dead'); g.retry();
  assert.equal(g.mode, 'play'); assert.equal(g.bi, bi); assert.equal(g.s.kills, kills); assert.equal(g.p.hp, g.p.max); assert.ok(walkable(g.L, g.p.x, g.p.z, 0.1));
  assert.ok(g.skipGoal()); assert.ok(g.skipped && (g.bi > bi || g.mode === 'talk'));
});

test('staged play speaks achievements and chosen replies', () => {
  const g = new Game({ ch: 4, beat: beatOf(4, 'ask'), seed: 1, staged: true }); g.skipTalk();
  assert.equal(g.mode, 'ask'); const said = spokenChoice(g.goal.choices[0]); g.choose(0);
  assert.equal(g.line.who, said[0]); assert.equal(g.line.text, said[1]);
  const h = new Game({ ch: 2, beat: 3, seed: 1, staged: true }); h.skipTalk(); h.seq([['ach', S.ACH[0].title, S.ACH[0].text, null]], () => h.setMode('play'));
  assert.equal(h.line.who, 'ach'); h.advance(); assert.equal(h.mode, 'play');
});

test('crafting rewards timing and forgives misses', () => {
  const g = at(32, 'craft'); const q = g.goal; assert.equal(g.mode, 'craft');
  q.pos = q.zone > 0.5 ? 0 : 1; g.craftHit(); assert.equal(q.miss, 1);
  for (let i = 0; i < q.steps; i++) { q.pos = q.zone; g.craftHit(); }
  assert.ok(q.done && q.perfect === q.steps);
});

test('input shaping and rebinding', () => {
  assert.deepEqual(shapeStick(0.1, 0.1), [0, 0]); assert.ok(Math.abs(shapeStick(1, 0)[0] - 1) < 1e-9);
  const m = keymap({ light: 'KeyL' }); assert.equal(m.KeyL, 'light'); assert.equal(m.KeyJ, undefined);
  for (const [a, , k] of BINDABLE) assert.equal(keymap()[k], a);
  assert.equal(codeOf({ code: 'KeyQ', keyCode: 65 }), 'KeyQ'); assert.equal(codeOf({ code: '', keyCode: 88 }), 'KeyX'); assert.equal(codeOf({ keyCode: 49 }), 'Digit1'); assert.equal(codeOf({ keyCode: 32 }), 'Space'); assert.equal(codeOf({}), '');
});

test('every spoken line has a recording in its chapter pack', () => {
  const script = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('./audio/script.mjs', import.meta.url))], { maxBuffer: 1e7 }));
  const size = {};
  for (const p in PACKS) size[p] = readFileSync(new URL(`assets/voice/${p}.bin`, root)).length;
  const check = (p, [o, n, d]) => assert.ok(o >= 0 && n > 100 && o + n <= size[p] && d > 0.1 && d < 60, `${p} ${o}`);
  const missing = [];
  for (const l of script) {
    const p = l.ch ? String(l.ch).padStart(2, '0') : 'common', c = PACKS[p]?.[lineKey(l.who, l.text)];
    if (c) check(p, c); else missing.push(`${p} ${l.who}: ${l.text}`);
  }
  assert.deepEqual(missing, []);
  for (const list of Object.values(VOICE)) for (const c of list) check('common', c);
});

test('recordings are Ogg Opus that the bundled decoder can play', async () => {
  const packs = {};
  const clip = (p, [o, n]) => (packs[p] ||= new Uint8Array(readFileSync(new URL(`assets/voice/${p}.bin`, root)))).subarray(o, o + n);
  for (const p in PACKS) for (const c of Object.values(PACKS[p])) {
    const { length, packets } = demux(clip(p, c));
    assert.ok(packets.length && Math.abs(length / 48000 - c[2]) < 0.1, `${p} ${c}`);
  }
  const c = Object.values(PACKS['01'])[0], pcm = await decodeOpus(clip('01', c));
  assert.ok(Math.abs(pcm.length / 48000 - c[2]) < 0.1);
  assert.ok(pcm.some(v => Math.abs(v) > 0.05));
});

test('long captions are split into pages without losing words', () => {
  const t = "Chicken vindaloo, spice four, on biryani with garlic spinach naan. No lamb. They took Tally's lamb for a mob on floor two. And for Your Highness, fresh salmon in the morning.";
  assert.deepEqual(captionPages(t, 240), [t]);
  for (const max of [50, 84, 100]) {
    const pages = captionPages(t, max);
    assert.ok(pages.length > 1); assert.equal(pages.join(' '), t);
    for (const p of pages) assert.ok(p.length > 10 && p.length <= max * 1.3, p);
  }
});

test('fight talk waits for its moment and outlives a quick win', () => {
  const barks = g => g.drain().filter(e => e.t === 'bark').map(e => e.text);
  const g = at(15, 'fight', { staged: true, god: true }), q = g.goal, line = g.beat.mid[0][2];
  assert.equal(q.engaged, false); run(g, 5); assert.deepEqual(barks(g), [], 'silent on the way there');
  q.engaged = true; g.cat.cd = 1e9; run(g, 2); assert.deepEqual(barks(g), [], 'waits for the first blow');
  q.struck = true; run(g, 0.1); assert.deepEqual(barks(g), [line]);

  // a cue that never comes gives way
  const h = at(15, 'fight', { staged: true, god: true }); h.goal.engaged = true; h.cat.cd = 1e9;
  run(h, T.barkCueWaitS - 0.5); assert.deepEqual(barks(h), []); run(h, 1.5); assert.deepEqual(barks(h), [line]);

  // won before the line was said: it opens the aftermath and survives a reload
  const k = at(15, 'fight', { staged: true, god: true }); k.done(k.goal); assert.equal(k.line.text, line);
  const m = k.mark(), d = S.toSave(m.s, S.SAVE0, m);
  const r = new Game({ ch: 15, seed: 2, staged: true, state: S.fromSave(d, rng(2), 15, true), resume: S.placeOf(d) });
  assert.equal(r.line.text, line);

  // lines that only belong mid-fight are dropped
  const l = at(8, 'fight', { staged: true, god: true }); assert.ok(l.beat.o.live); const lq = l.goal; l.done(lq); assert.equal(lq.left, null);

  // the end of a fight waits a moment for a long recording
  const w = at(15, 'fight', { staged: true, god: true, voiceLen: () => 9 }); w.goal.engaged = true; w.goal.struck = true; run(w, 1);
  assert.equal(barks(w).length, 1); const wq = w.goal; wq.finishIn = 0.5; run(w, 0.5 + T.barkLingerS - 0.2); assert.ok(!wq.done); run(w, 0.4); assert.ok(wq.done);

  for (const c of CHAPTERS) for (const b of c.beats) if (b.o?.cue !== undefined) {
    const cues = String(b.o.cue).split(','); assert.equal(cues.length, b.mid.length, `chapter ${c.n}`);
    for (const x of cues) assert.ok(['blast', 'weak', 'hit', 'kill'].includes(x) || (+x >= 0 && +x < 1), x);
  }
});
