import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as S from '../../games/chrono-fantasy/js/state.js';
import * as B from '../../games/chrono-fantasy/js/battle.js';
import { ST, CAST, SCENES, ENDINGS, epilogue, entities, objective, onArrive, mapVariant, mapMood } from '../../games/chrono-fantasy/js/story.js';
import { HERO, HEROES, FIGHT, ENEMY, SK, SKILLS, AEONS } from '../../games/chrono-fantasy/js/data.js';
import { getMap } from '../../games/chrono-fantasy/js/maps.js';
import { flood, reachDist, blockedAt } from '../../games/chrono-fantasy/js/nav.js';
import { SONGS } from '../../games/chrono-fantasy/js/songs.js';
import { SFX_NAMES } from '../../games/chrono-fantasy/js/sfx.js';
import { LOOKS } from '../../games/chrono-fantasy/js/sprites.js';
import { PAINTERS } from '../../games/chrono-fantasy/js/monsters.js';
import { GLYPHS } from '../../games/chrono-fantasy/js/font.js';

const src = f => readFileSync(new URL(`../../games/chrono-fantasy/js/${f}`, import.meta.url), 'utf8');
const lookOk = l => l === 'cat' || LOOKS[l] || (l.startsWith('m:') && PAINTERS[l.slice(2)]) || (l.startsWith('a:') && AEONS.some(a => a.id === l.slice(2)));
const glyphs = t => { for (const ch of t) assert.ok(GLYPHS[ch] || ch === '\n', `no glyph for "${ch}" in: ${t}`); };

// A headless director that plays the real scenes and simulates the real fights.
function director(choose = () => 0) {
  const d = { s: S.newGame(), mem: {}, end: null, fights: [], lines: 0, map: 'pass' };
  const who = c => { if (c) assert.ok(CAST[c], 'unknown speaker ' + c); };
  const noop = async () => {};
  const api = {
    say: async (c, t) => { who(c); assert.ok(t && !/undefined/.test(t)); glyphs(t); d.lines++; },
    choose: async (c, t, o) => { who(c); o.forEach(glyphs); glyphs(t); return choose(t, o); },
    narrate: async l => l.forEach(glyphs), card: async (a, b) => { glyphs(a); glyphs(b); },
    actor: (id, look) => assert.ok(lookOk(look), look),
    music: n => assert.ok(n === null || SONGS.includes(n), 'song ' + n),
    sfx: n => assert.ok(SFX_NAMES.includes(n), 'sfx ' + n),
    warp: async (id, sp) => { assert.ok(getMap(id).spawns[sp], `${id}.${sp}`); d.map = id; d.s.map = S.MAPLIST.indexOf(id); },
    timewarp: (id, sp) => api.warp(id, sp),
    fight: async id => {
      const F = FIGHT[id]; assert.ok(F, id); d.fights.push(id);
      const lv = S.level(d.s);
      const party = F.strider ? [0, 0, 0].map(h => ({ h, lv })) : d.s.party.map(h => ({ h, lv, aeon: S.aeonOf(d.s, h), relic: d.s.rel[h] }));
      let b;
      for (let i = 0; i < 6; i++) { b = B.simulate({ fight: id, seed: d.fights.length * 7 + i, party, gear: Math.min(5, lv >> 2), items: [5, 2, 3, 3, 1, 1], ease: i * 0.12, assist: i > 3 }); if (b.over === 1) break; }
      assert.equal(b.over, 1, `${id} winnable at level ${lv}`);
      if (id === 'b4') S.flag(d.s, 'suplex');
      S.settle(d.s, b, B.rewards(b), d.s.party);
    },
    join: (id, q, force) => S.recruit(d.s, id, force), force: id => S.recruit(d.s, id, true),
    lead: id => { S.recruit(d.s, id, true); S.swapIn(d.s, 0, HERO[id].i); },
    give: (w, n) => S.give(d.s, w, n), stage: n => { d.s.stage = n; },
    ending: async e => { d.end = e; throw d; },
  };
  const known = [...src('story.js').matchAll(/\bg\.(\w+)/g)].map(m => m[1]);
  for (const k of known) if (!(k in api) && !(k in d)) api[k] = noop;
  return Object.assign(d, api);
}
async function play(d, fn) { try { await fn(d); const sc = onArrive[d.map]?.(d.s); if (sc && d.end === null) await SCENES[sc](d); } catch (e) { if (e !== d) throw e; } assert.ok(S.validSave(d.s), JSON.stringify(d.s)); }
const find = (d, id) => entities(d.s, d.map).find(e => e.id === id);

async function campaign(d, o = {}) {
  await play(d, SCENES.intro);
  for (let i = 0; i < 80 && d.end === null; i++) {
    const E = entities(d.s, d.map);
    if (o.side) for (const id of ['purse', 'm1', 'cat', 'pipN', 'gardener', 'soil', 'cache', 'cache2', 'eddaN', 's_b']) {
      const e = find(d, id);
      if (e && !(id === 'eddaN' && d.s.stage === ST.ASH) && !(id === 'cat' && d.mem.cat) && !(id === 'soil' && !S.has(d.s, 'lore1'))) await play(d, e.talk);
    }
    if (o.early && d.map === 'still' && d.s.stage >= ST.OPERA) { d.s.xp = S.MAX_XP; await play(d, SCENES.bell); continue; } // a New Game+ feat
    if (o.alone && d.s.stage === ST.GATHER) { await play(d, SCENES.rift); continue; }
    const ob = objective(d.s), now = entities(d.s, d.map);
    const e = ob.map !== d.map ? now.find(e => e.t === 'gate' && e.to === ob.map) ?? now.find(e => e.t === 'gate' && e.to === 'still') : now.find(e => e.mark === 1) ?? now.find(e => e.t === 'trig');
    assert.ok(e, `no way forward at stage ${d.s.stage} on ${d.map}: ${ob.text} (${E.length})`);
    if (e.t === 'gate') await play(d, g => g.timewarp(e.to, 'gate'));
    else await play(d, e.t === 'trig' ? SCENES[e.scene] : e.talk);
  }
  return d;
}
const aria = (t, o) => (/war drums/.test(t) ? 1 : /stars grow/.test(t) ? 2 : 0);

test('every director call in the script is implemented by the game', () => {
  const game = src('game.js'), body = game.slice(game.indexOf('director(gen)'), game.indexOf('async loadMap'));
  for (const k of new Set([...src('story.js').matchAll(/\bg\.(\w+)/g)].map(m => m[1]))) assert.match(body, new RegExp(`\\b${k}\\b\\s*[(:]`), k);
});

test('the full chronicle reaches the true ending', async () => {
  const d = await campaign(director(aria), { side: true });
  assert.equal(d.end, 3);
  assert.ok(S.has(d.s, 'forest') && S.has(d.s, 'perfectAria') && S.has(d.s, 'cacheGot'));
  assert.ok(d.fights.includes('final2') && d.lines > 200);
  epilogue(d.s, 3).forEach(glyphs);
});
test('the main road, the lonely road and the early bell each end differently', async () => {
  assert.equal((await campaign(director((t, o) => (/oath-stone|trembles/.test(t) ? 1 : 0)))).end, 2);
  assert.equal((await campaign(director(), { alone: true })).end, 1);
  const early = (t, o) => (/Ring it/.test(t) ? 1 : 0);
  assert.equal((await campaign(director(early), { early: true })).end, 0);
  assert.equal((await campaign(director(early), { early: true, side: true })).end, 4);
  assert.equal(ENDINGS.length, 5);
});

test('every entity on every map at every stage is valid and reachable', () => {
  const seen = new Set(), bits = new Map();
  for (const id of S.MAPLIST) for (let st = 0; st <= ST.DONE; st++) for (const fl of [[], ['clean', 'seed', 'cacheLeft', 'lore1', 'cat']]) {
    const s = S.newGame(); s.stage = st; s.map = S.MAPLIST.indexOf(id); fl.forEach(f => S.flag(s, f));
    const map = getMap(id, mapVariant(s, id)), mood = mapMood(s, id);
    assert.ok(SONGS.includes(mood.music ?? map.music));
    for (const sp of Object.values(map.spawns)) assert.ok(!blockedAt(map, sp.x * 16, sp.y * 16), `${id} spawn`);
    const reach = (map._reach ??= flood(map, map.spawns.start.x * 16, map.spawns.start.y * 16));
    for (const e of entities(s, id)) {
      const key = `${id}/${e.id}/${e.x}/${e.y}`; if (seen.has(key)) continue; seen.add(key);
      const dist = reachDist(map, reach, e.x * 16, e.y * 16, 10);
      assert.ok(dist <= (e.t === 'trig' ? e.r * 16 : 22), `${key} unreachable (${dist})`);
      if (e.t === 'npc') assert.ok(lookOk(e.look), e.look);
      if (e.t === 'trig') assert.ok(SCENES[e.scene]);
      if (e.t === 'foe') assert.ok(FIGHT[e.fight]);
      if (e.t === 'chest') S.give(S.clone(s), ...e.loot);
      if (e.n !== undefined) { const k = e.t + e.n; assert.ok(!bits.has(k) || bits.get(k) === id, 'duplicate bit ' + k); bits.set(k, id); assert.ok(e.n < (e.t === 'chest' ? 62 : 93)); }
      if (e.label) glyphs(e.label);
    }
    glyphs(objective(s).text);
  }
});

test('data is consistent and printable', () => {
  for (const e of Object.values(ENEMY)) { assert.ok(PAINTERS[e.id], e.id); for (const m of [...e.moves, ...(e.phase2 ?? [])]) assert.ok(SK[m], m); glyphs(e.name); }
  for (const h of HEROES) { for (const [id] of h.techs) assert.ok(SK[id]); assert.ok(SK[h.art] && SK[h.limit]); }
  for (const s of SKILLS) { glyphs(s.name); glyphs(s.desc ?? ''); }
  for (const c of Object.values(CAST)) glyphs(c.name);
  for (const f of ['game.js', 'menus.js', 'arena.js']) for (const m of src(f).matchAll(/sfx\('(\w+)'/g)) assert.ok(SFX_NAMES.includes(m[1]), m[1]);
});
