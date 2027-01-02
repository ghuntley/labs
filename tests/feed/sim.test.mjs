import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { load, compile, lines } from './compile.mjs';
import { loadModel, hasModel, readPack } from './kitload.mjs';
import { CHAPTERS, SCENES, MODE_NAMES, blank, validSave, record, recordRush, isDone, countDone, resumeAt, chapter, moveTo, validMark, packProfile, unpackProfile } from '../../games/feed/js/campaign.js';
import { Game, NO_INPUT, MODES } from '../../games/feed/js/sim.js';
import { RUSH } from '../../games/feed/js/flight.js';
import { APPROACHES, SIGHTS, SKINS, SWARMS, SIFTS, field, pickAt } from '../../games/feed/js/modes.js';
import { CATS, GOODS, GOODS_ICON, PERKS, blankProfile, bankFrom, persona } from '../../games/feed/js/feed.js';
import { Bot } from '../../games/feed/js/bot.js';
import { T } from '../../games/feed/js/tuning.js';
import { NAMES, ALIASES, CROWD, dress } from '../../games/feed/js/cast.js';
import { COURSES } from '../../games/feed/js/courses.js';
import { SETS, buildLayout } from '../../games/feed/js/sets.js';
import { LOOKS, INSIDE, lookFor } from '../../games/feed/js/looks.js';
import { TRACKS } from '../../games/feed/js/tracks.js';
import { VOICES } from '../../games/feed/js/voices.js';
import { DECALS, DECAL_GRID, themeOf, clutterModels, dress as furnish } from '../../games/feed/js/clutter.js';
import { survey } from '../../games/feed/js/gfx/dressing.js';
import { edges, OPEN, offsetOf } from '../../games/feed/js/gfx/edges.js';
import { DEPTH } from '../../games/feed/js/gfx/relief.js';
import { SKIES, ALBEDO } from '../../games/feed/js/gfx/baked.js';
import { TIERS } from '../../games/feed/js/gfx/pom.js';
import { setRelief } from '../../games/feed/js/world.js';

const G = '../../games/feed/';
const asset = f => new URL(`${G}assets/${f}`, import.meta.url);
const src = f => readFileSync(new URL(`${G}js/${f}`, import.meta.url), 'utf8');
const ALL = load(), BOOK = ALL.slice(1), BANK = bankFrom(ALL[0]);
setRelief(readPack('relief.bin'));
const file = c => `c${String(c.n).padStart(2, '0')}`;
const scene = id => { const [c, s] = id.split('.').map(Number); return BOOK[c - 1].scenes[s - 1]; };
const make = (id, o) => new Game(scene(id), { ch: +id.split('.')[0], skipBarks: true, bank: BANK, ...o });
const I = o => ({ ...NO_INPUT, ...o });
const run = (g, sec, inp = NO_INPUT, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.step(1 / hz, typeof inp === 'function' ? inp(g) : inp); };
function play(g, limit = 400, o, hz = 30) { const b = new Bot(g, o); for (let i = 0; i < limit * hz && !g.done; i++) { g.step(1 / hz, b.think(1 / hz)); g.events.length = 0; } g.bot = b; return g; }
// Skip ahead to a game or choice in a scene.
function reach(id, kind, o) {
  const g = make(id, o), b = new Bot(g, { talkS: 0, calm: true });
  for (let i = 0; i < 60 * 200; i++) { if (g.kind === kind) { g.events.length = 0; g.barks = []; return g; } g.step(1 / 60, b.think(1 / 60)); }
  assert.fail(`${id} never reached ${kind}`);
}
const has = (g, type) => g.events.some(e => e.type === type);

test('compiled story matches its sources', async () => {
  for (const [f, text] of Object.entries(compile(ALL))) assert.equal(src(`story/${f}`), text, f);
  assert.equal((await chapter(0)).title, BOOK[0].title);
});

test('every chapter and interlude of the novel has a scene', () => {
  assert.deepEqual(BOOK.map(c => c.n), Array.from({ length: 16 }, (_, i) => i + 1));
  const seen = new Set(BOOK.flatMap(c => c.scenes.flatMap(s => s.src.split(','))));
  for (let n = 1; n <= 58; n++) assert.ok(seen.has(String(n)), `chapter ${n} is missing`);
  for (let n = 1; n <= 13; n++) assert.ok(seen.has('f' + n), `interlude ${n} is missing`);
  for (const c of BOOK) {
    assert.ok(c.scenes.some(s => s.steps.some(x => ['play', 'explore', 'chat'].includes(x.t))), `episode ${c.n} has nothing to play`);
    for (const s of c.scenes) assert.ok(s.cover, `${s.title} has no coverage note`);
  }
});

test('scenes are well formed and their assets exist', () => {
  assert.ok(SCENES.length <= 120);
  for (const s of SCENES) assert.ok(MODE_NAMES[s.kind], s.id);
  const clips = readPack('anim.bin').meta.clips, audio = src('audio.js'), actors = src('gfx/actors.js');
  const posed = p => ['seated', 'table', 'dance', 'frozen'].includes(p) || clips[p] || actors.includes(`\n  ${p}(P`);
  const models = new Set(['trafficCar', 'drone', 'gryphon', 'swarp', 'familyCar', 'baton', 'blanket', 'oar', 'bird', 'doughnut', 'spinner', 'mutant', 'gift', 'chinos', 'lizard', 'sneaker', 'ball', 'sodaCan']);
  const bodies = new Set(CROWD);
  for (const c of ALL) for (const l of lines(c)) { assert.ok(NAMES[l.w], `speaker ${l.w}`); if (l.as) assert.ok(ALIASES[l.as], l.as); assert.ok(actors.includes(`${l.e}: [`), `no face for ${l.e}`); }
  for (const c of BOOK) for (const s of c.scenes) {
    assert.ok(SETS.includes(s.set), s.set); assert.ok(s.music === 'none' || TRACKS[s.music], s.music);
    const g = new Game(s, { ch: c.n }), L = g.L, looks = L.indoor && !L.room?.open ? INSIDE : LOOKS;
    assert.ok(looks[s.mood], `${s.title}: ${s.mood}`);
    for (const it of [...L.items, ...L.movers]) if (!it.prim && !['orb', 'head', 'brain'].includes(it.m)) models.add(it.m);
    for (const [k, cam] of Object.entries(L.cams)) for (const q of k === 'talk' ? cam : [cam]) assert.ok(q.length === 2 && q.every(v => v.length === 3 && v.every(Number.isFinite)), `${L.id} camera ${k}`);
    for (const a of g.actors) bodies.add(dress(a.who, s, c.n).body);
    for (const k of L.crowd) if (k.body) bodies.add(k.body);
    for (const a of s.cast) {
      assert.ok(L.marks[a.at], `${s.title}: ${a.at}`);
      if (a.pose) assert.ok(posed(a.pose), a.pose);
      if (a.pose === 'seated' || a.pose === 'table') assert.ok(L.seats[a.at] || L.table?.[a.at], `${s.title}: nowhere for ${a.w} to sit`);
    }
    for (const x of s.steps) {
      if (['explore', 'chat', 'play'].includes(x.t)) assert.ok(x.goal, s.title);
      if (x.t === 'explore') {
        if (x.follow) assert.ok(g.who(x.follow), `${s.title}: ${x.follow}`);
        for (const p of x.spots) { assert.ok(L.marks[p.at], `${s.title}: ${p.at}`); if (p.who) assert.ok(g.who(p.who), `${s.title}: ${p.who}`); }
      }
      if (x.t === 'chat') {
        assert.ok(NAMES[x.with], `${s.title}: ${x.with}`);
        for (const r of x.rounds) { assert.ok(r.o.length >= 2 && r.o.length <= 4); for (const o of r.o) assert.ok(APPROACHES[o.a]); }
      }
      if (x.t === 'play') {
        assert.ok(MODES[x.k], x.k);
        if (x.k === 'fly') assert.ok(COURSES[x.course], x.course);
        if (x.k === 'rite') assert.ok(SKINS[x.skin] && ['hold', 'beat', 'wait', 'tune', 'weave'].includes(x.kind), x.skin);
        if (x.k === 'swarm') assert.ok(SWARMS[x.skin], x.skin);
        if (x.k === 'sift') { assert.ok(SIFTS[x.skin], x.skin); assert.ok(x.items.length >= 3 && x.items.every(i => i.length === 2 && '+-'.includes(i[0])), s.title); }
        if (x.with) bodies.add(dress(x.with, s, c.n).body);
      }
      if (x.t === 'do') {
        assert.ok(['cam', 'sfx', 'mood', 'feed', 'float', 'show', 'hide', 'move', 'walk', 'pose', 'fade'].includes(x.c), x.c);
        if (x.c === 'mood') assert.ok(looks[x.a[0]]);
        if (x.c === 'cam') assert.ok(L.cams[x.a[0]], `${s.title}: camera ${x.a[0]}`);
        if (x.c === 'sfx') assert.ok(audio.includes(`case '${x.a[0]}':`), x.a[0]);
        if (x.c === 'pose') assert.ok(posed(x.a[1]), x.a[1]);
        if (['walk', 'move', 'show', 'hide', 'pose'].includes(x.c)) assert.ok(g.who(x.a[0]), `${s.title}: ${x.a[0]}`);
        if (['walk', 'move'].includes(x.c)) assert.ok(L.marks[x.a[1]], `${s.title}: ${x.a[1]}`);
      }
    }
  }
  for (const id of SETS) for (const m of clutterModels(buildLayout(id, { mood: 'day' }))) models.add(m);
  for (const m of models) assert.ok(hasModel(m), `model ${m}`);
  for (const b of bodies) for (const e of ['.bin', '.webp', '_n.webp']) assert.ok(existsSync(asset(`cast/${b}${e}`)), b + e);
  for (const t in TRACKS) assert.ok(existsSync(asset(`audio/${t}.mp3`)), t);
});

test('every spoken line has a voice in its episode', () => {
  for (const c of ALL) {
    const f = file(c), tab = VOICES[f] || {}, size = statSync(asset(`voice/${f}.bin`)).size;
    for (const l of lines(c)) { const v = tab[l.id]; assert.ok(v, `${f}: no voice for "${l.x}"`); assert.ok(v[0] + v[1] <= size && v[2] > 0.2 && v[2] < 40); }
  }
});

test('the whole book can be played from start to finish', () => {
  let save = blank(); const profile = blankProfile();
  for (const s of SCENES) {
    const g = play(make(s.id, { profile }), 400, { all: true });
    assert.ok(g.done, `${s.id} ${s.title} not finished in ${g.kind} at ${g.progress.toFixed(2)}`);
    assert.ok(!g.bot.warped, `${s.id}: a spot could not be walked to`);
    assert.ok(g.score >= 0 && g.score <= T.maxScore);
    if (scene(s.id).steps.some(x => x.t === 'explore' || (x.t === 'play' && !x.fail))) assert.ok(g.score > 0, s.id);
    assert.ok(Number.isFinite(g.p.x + g.p.y + g.p.z));
    save = record(save, s.i, g.score, g.stats, g.feed.p);
  }
  assert.ok(validSave(save)); assert.equal(countDone(save), SCENES.length); assert.equal(resumeAt(save), SCENES.length - 1);
  assert.ok(isDone(save, 0) && !isDone(blank(), 0));
  assert.ok(profile.bought > 0 && profile.read > 0 && profile.own > 0);
  assert.equal(unpackProfile(save.profile).bought, profile.bought);
  assert.equal(recordRush(recordRush(save, 900), 400).rush, 900);
});

test('Sky Rush can be finished alone, and latecomers arrive beside the leader', () => {
  const g = play(new Game(RUSH, { ch: 9, bank: BANK }));
  assert.ok(g.done && g.score > 0);
  const r = new Game(RUSH, { ch: 9 }); r.step(1 / 60); const m = r.mode;
  for (let d = 100; d < m.K.len - 60; d += 97) { const at = m.K.at(d, 3, 1); m.beside(at.x, at.y, at.z); assert.ok(Math.hypot(r.p.x - at.x, r.p.z - at.z) < T.companyM, `too far at ${d}`); }
});

test('dialogue advances by itself, waits when told to, and can be skipped', () => {
  const g = make('8.6'); run(g, 0.1);
  const first = g.talk.l; run(g, g.talk.dur + T.gapS + 0.1); assert.notEqual(g.talk.l, first);
  const m = make('8.6', { auto: false }); run(m, 30); assert.equal(m.talk.l, first);
  m.skipTalk(); assert.equal(m.kind, 'choice'); assert.ok(has(m, 'choice') && has(m, 'chat'));
  for (const [id, type] of [['1.1', 'play'], ['1.3', 'explore'], ['3.3', 'done'], ['3.6', 'feedState']]) {
    const s = make(id); run(s, 0.1);
    for (let i = 0; i < 20 && !s.done; i++) { s.skipTalk(); if (s.live) s.forgo(); run(s, 0.1); }
    assert.ok(has(s, type), `skipping in ${id} still announces ${type}`);
  }
});

// ---------------------------------------------------------------- the feed
test('every offer has a voice, a picture and a perk', () => {
  for (const k in GOODS) { assert.equal(BANK[k].length, GOODS[k].length, k); assert.equal(GOODS_ICON[k].length, GOODS[k].length); assert.ok(PERKS[k]); }
  for (const k of ['news1', 'news2', 'news3', 'news4', 'crew', 'thanks']) assert.ok(BANK[k].length >= 3, k);
});

test('buying teaches the feed, reading builds awareness, dismissing blurs the profile', () => {
  const g = reach('3.2', 'explore'), f = g.feed, p = f.p;
  f.cards = []; f.next = 0; run(g, 0.1); assert.equal(f.cards.length, 1);
  const ad = f.push('ad'); ad.cat = 'tech'; ad.price = 50;
  const was = { ...p, w: [...p.w] };
  assert.ok(f.accept(ad.id));
  assert.equal(p.credit, was.credit - 50); assert.equal(p.w[1], was.w[1] + 1); assert.ok(p.hype > was.hype && p.handle > was.handle); assert.equal(f.perk, 'tech');
  const aware = p.aware; f.accept(f.push('news').id); assert.equal(p.aware, aware + T.newsAware);
  const handle = p.handle; f.dismiss(f.push('ad').id); assert.equal(p.handle, handle + T.dismissHandle); assert.equal(g.stats.resisted, 1);
  p.credit = 0; const dear = f.push('ad'); assert.ok(!f.accept(dear.id)); assert.ok(has(g, 'deny'));
  for (let i = 0; i < 6; i++) f.push(); assert.equal(f.cards.length, T.adMax);
  run(g, T.adLifeS + 0.5); assert.ok(has(g, 'cardGone')); assert.ok(f.noise > 0);
  f.set('off'); assert.equal(f.cards.length, 0); assert.equal(f.push(), null);
});

test('the feed sells what you buy, and odd things once it cannot read you', () => {
  const g = make('6.2'), f = g.feed;
  const share = cat => { let n = 0; for (let i = 0; i < 2000; i++) if (f.pickCat() === cat) n++; return n / 2000; };
  f.p.w = [1, 1, 30, 1, 1, 0]; f.p.handle = 90; assert.ok(share('food') > 0.6); assert.match(persona(f.p), /snack/i);
  f.p.w = [1, 1, 1, 1, 1, 0]; f.trend = 'home'; assert.ok(share('home') > 0.35);
  f.trend = null; f.p.handle = 10; assert.ok(share('odd') > 0.3); assert.equal(persona(f.p), 'Unclassifiable');
  const price = h => { f.p.handle = h; f.pickCat = () => 'tech'; let s = 0; for (let i = 0; i < 300; i++) s += f.make('ad').price; return s; };
  assert.ok(price(100) < price(0));
  assert.deepEqual(packProfile(unpackProfile(packProfile(f.p))), packProfile(f.p));
  assert.equal(CATS.length, 6);
});

test('conversation shapes the profile and awareness reveals the answer that lands', () => {
  const g = reach('8.6', 'choice'), P = g.chat, p = g.feed.p;
  p.aware = 5; assert.ok(!P.look());
  p.aware = 50; assert.ok(P.look()); assert.equal(p.aware, 50 - T.lookCost); assert.ok(!P.look());
  const good = g.choice.opts.find(o => o.g > 0); g.choose(good.i);
  assert.equal(P.score, 1); assert.equal(g.stats.good, 1); assert.ok(g.score > 0);
  if (good.a === 'own') assert.equal(p.own, 1);
  assert.ok(play(g).done);
});

// ---------------------------------------------------------------- games
test('dance steps count inside the window and not outside it', () => {
  const at = (off, dt = 1 / 60) => {
    const g = reach('3.5', 'dance'), m = g.mode, n = m.notes[0];
    m.beat = n.b + (off - dt) / T.beatS; g.step(dt, I({ dir: n.lane }));
    return g.events.find(e => e.type === 'step');
  };
  assert.equal(at(0).perfect, true);
  assert.equal(at(T.danceWindowS - 0.03).perfect, false); assert.ok(at(-T.danceWindowS + 0.03));
  assert.equal(at(-T.danceWindowS - 0.05), undefined);
  assert.ok(at(0.05, 1 / 144).perfect);
  assert.equal(T.beatS, 0.5); for (const k of ['club', 'party']) assert.equal(TRACKS[k] % 2, 0, 'dance music keeps whole bars');
});

test('walking and flying cover the same ground at any frame rate', () => {
  const fly = hz => { const g = reach('6.2', 'fly'); g.mode.obs = []; g.mode.gates = []; run(g, 5, I({ mz: 0.2, act: true }), hz); return g.mode.d; };
  const a = fly(30), b = fly(60), c = fly(144);
  assert.ok(a > 100 && Math.abs(a - b) / b < 0.02 && Math.abs(c - b) / b < 0.02, `${a} ${b} ${c}`);
  const walk = hz => { const g = reach('16.1', 'explore'); const x = g.p.x, z = g.p.z; run(g, 0.5, I({ mz: 1, yaw: g.p.yaw }), hz); return Math.hypot(g.p.x - x, g.p.z - z); };
  assert.ok(Math.abs(walk(30) - walk(120)) < 0.1);
});

test('flight rewards gates, spares the first crash, burns hype and recovers from failure', () => {
  const g = reach('6.2', 'fly'), m = g.mode, q = m.gates[0];
  m.obs = []; m.d = q.d - 0.1; m.ox = q.ox; m.oy = q.oy; g.step(1 / 60);
  assert.ok(g.events.find(e => e.type === 'gate').perfect); assert.equal(g.stats.gates, 1);
  const crash = () => { m.inv = 0; m.obs = [{ d: m.d + 0.2, ox: m.ox, oy: m.oy, v: 0, m: 'drone' }]; g.step(1 / 60); };
  crash(); assert.equal(m.hp, 100, 'the first crash is forgiven');
  crash(); assert.ok(m.hp < 100);
  m.boost = 0; g.feed.p.hype = 60; g.step(1 / 60, I({ act: true, actP: true })); assert.ok(has(g, 'hypeBoost') && m.boost > 40 && g.feed.p.hype < 40);
  m.hp = 40; crash(); assert.ok(m.hp > 0 || T.crashCost < 10, 'one last chance');
  m.hp = 1; crash(); assert.ok(g.failed);
  const d = m.d; g.retry(); assert.equal(g.failed, null); assert.equal(m.hp, 100); assert.equal(m.d, d);
  m.hp = 1; crash(); g.forgo(); run(g, 0.1); assert.ok(!g.failed && !g.mode);
});

test('a crosswind is announced before it blows', () => {
  const g = reach('10.6', 'fly'), m = g.mode; m.obs = []; m.gust.t = 0.01;
  run(g, 0.1); assert.ok(has(g, 'gustWarn')); assert.ok(!has(g, 'gust'));
  run(g, T.gustWarnS); assert.ok(has(g, 'gust'));
});

test('launches are buffered and a moment of grace follows leaving the floor', () => {
  const g = reach('2.1', 'bounce'), m = g.mode, p = g.p; run(g, 0.1);
  g.step(1 / 60, I({ actP: true })); assert.ok(has(g, 'launch'));
  run(g, T.launchCooldownS - 0.1); g.events.length = 0; m.puffed = false;
  g.step(1 / 60, I({ actP: true })); assert.ok(!has(g, 'launch'));
  run(g, 0.15); assert.ok(has(g, 'launch'), 'buffered launch came out');
  const late = after => { m.cd = 0; m.puffed = true; m.lunge = 0; p.y = 3; p.x = 0; p.z = 0; p.ground = false; p.wall = 0; m.since = after; g.events.length = 0; g.step(1 / 60, I({ actP: true })); return has(g, 'launch'); };
  assert.ok(late(0.05)); assert.ok(!late(T.coyoteMs / 1000 + 0.1));
});

test('a dash pressed just early still comes out', () => {
  const g = reach('15.2', 'roam'), m = g.mode; m.nextBeam = 99;
  m.cd = 0.1; g.step(1 / 60, I({ actP: true })); run(g, 0.15); assert.ok(has(g, 'dash'));
  run(g, 1); g.events.length = 0; m.cd = 0.5; g.step(1 / 60, I({ actP: true })); run(g, 0.6); assert.ok(!has(g, 'dash'));
});

test('blasts are telegraphed, the first is harmless, and standing still loses', () => {
  const g = reach('15.2', 'roam'), m = g.mode;
  run(g, 1.6); assert.ok(has(g, 'incoming') && !has(g, 'blast'));
  run(g, T.beamWarnS + 0.1); assert.ok(has(g, 'blast')); assert.equal(m.hp, 100);
  run(g, 60); assert.ok(g.failed);
});

test('things in the feed can be picked with a generous reach', () => {
  const g = reach('6.4', 'swarm'), m = g.mode; run(g, 1);
  const it = m.items[0]; it.bad = false; const F = field(1280, 720), x = F.cx + it.x * F.sx, y = F.cy - it.y * F.sy;
  assert.equal(pickAt(m, x + 30, y, 1280, 720, 60), it); assert.equal(pickAt(m, -500, -500, 1280, 720, 60), null);
  assert.ok(m.take(it)); assert.ok(!m.take(it)); assert.equal(m.got, 1);
  m.add(); const bad = m.items.at(-1); bad.bad = true; m.take(bad); assert.equal(m.got, 1); assert.ok(has(g, 'decoy'));
});

test('keep or skip judges each card and moves on when time runs out', () => {
  const g = reach('8.1', 'sift'), m = g.mode; run(g, 0.7);
  g.step(1 / 60, I(m.card.good ? { actP: true } : { altP: true })); assert.equal(m.right, 1);
  run(g, T.siftGapS + 0.4); g.step(1 / 60, I(m.card.good ? { dir: 3 } : { dir: 1 })); assert.equal(m.right, 1); assert.equal(m.misses, 1);
  run(g, 60); assert.ok(!g.mode);
});

test('browsing pays off inside the band and becomes a purchase past it', () => {
  const g = reach('7.4', 'resist'), m = g.mode, [a, b] = m.stops;
  g.put(g.p, a); run(g, 0.5, I({ act: true })); run(g, 0.1); assert.ok(!a.done);
  run(g, 10, () => I({ act: a.k < T.browseNeed + 0.05 })); assert.ok(a.done && !a.caved); assert.equal(g.stats.resisted, 1);
  g.put(g.p, b); run(g, 5, I({ act: true })); assert.ok(b.caved); assert.equal(m.caved, 1);
});

test('patience is rewarded and grabbing early starts the wait over', () => {
  const g = reach('9.6', 'rite'), m = g.mode; run(g, 1.5);
  g.step(1 / 60, I({ actP: true })); assert.ok(has(g, 'miss')); assert.equal(m.wt, 0);
  run(g, m.need + 0.1); assert.ok(m.ready); g.step(1 / 60, I({ actP: true })); assert.equal(m.got, 1);
});

test('staged trials play out their last success and put everyone back', () => {
  for (const id of ['11.5', '14.5', '15.8']) {
    const g = reach(id, 'rite'), m = g.mode, b = new Bot(g), home = [...g.saved].map(([a, w]) => [a, w.x, w.z]);
    assert.ok(m.staged && m.cam, id);
    let held = false;
    for (let i = 0; i < 60 * 60 && g.mode; i++) { g.step(1 / 60, b.think(1 / 60)); held ||= m.got === m.n && !!g.mode; }
    assert.ok(held && !g.mode, id);
    for (const [a, x, z] of home) assert.ok(a.x === x && a.z === z, `${id}: ${a.who}`);
  }
  const g = reach('9.7', 'rite'); assert.equal(g.L.sights.length, SIGHTS.length);
  for (const q of g.L.sights) assert.ok(q.z < -15 && q.z > -150, `sight at ${q.z}`);
});

test('moments meant to fail still move the story on', () => {
  for (const [id, kind, ev] of [['4.1', 'rite', 'collapse'], ['10.2', 'sift', 'collapse'], ['3.6', 'roam', 'caught']]) {
    const g = reach(id, kind), b = new Bot(g); let fell = false;
    for (let i = 0; i < 30 * 120 && g.mode; i++) { g.step(1 / 30, id === '3.6' ? NO_INPUT : b.think(1 / 30)); fell ||= has(g, ev); g.events.length = 0; }
    assert.ok(fell && !g.mode, id);
  }
});

test('the feed goes dark after the hack and comes back on release', () => {
  assert.equal(play(make('3.6')).feed.state, 'off');
  assert.equal(make('4.2').feed.state, 'off');
  assert.equal(reach('5.5', 'dance').feed.state, 'on');
});

// ---------------------------------------------------------------- saved progress
test('a bookmark inside any scene resumes there and the scene can still be finished', () => {
  for (const s of SCENES) {
    const g = make(s.id, { quick: 3 }), b = new Bot(g, { talkS: 0.05 });
    const stop = 0.3 + (s.i % 5) * 0.12;
    for (let i = 0; i < 30 * 200 && !g.done && g.progress < stop; i++) { g.step(1 / 30, b.think(1 / 30)); g.events.length = 0; }
    const mark = g.bookmark(); if (!mark) continue;
    const saved = JSON.parse(JSON.stringify({ ...mark, i: s.i, id: s.id }));
    assert.ok(validMark(saved), s.id);
    const r = make(s.id, { quick: 3, manual: true });
    assert.ok(r.restore(saved), `${s.id} did not restore`);
    assert.ok(r.top >= g.top, `${s.id} went back`);
    assert.equal(r.score, g.score); assert.equal(r.feed.state, g.feed.state, s.id);
    if (g.chat && r.chat) assert.equal(r.chat.score, g.chat.score, s.id);
    if (g.explore && r.explore) assert.deepEqual(r.explore.spots.map(x => x.done), g.explore.spots.map(x => x.done), s.id);
    if (mark.fly) assert.ok(Math.abs(r.mode.d - Math.min(mark.fly, r.mode.K.len - 50)) < 1, s.id);
    r.o.manual = false;
    assert.ok(play(r, 300).done, `${s.id} stuck after resuming`);
  }
});

test('bookmarks keep choices and reject nonsense', () => {
  const id = SCENES.find(s => scene(s.id).steps.some(x => x.t === 'chat' && x.rounds.length > 1 && x.rounds[0].o.some(o => o.g > 0))).id;
  const g = reach(id, 'choice'), b = new Bot(g, { talkS: 0 });
  g.choose(g.choice.opts.find(o => o.g > 0).i);
  for (let i = 0; i < 600 && !g.choice; i++) g.step(1 / 60, b.think(1 / 60));
  const r = make(id); assert.ok(r.restore(g.bookmark()));
  assert.equal(r.chat.i, 1); assert.equal(r.chat.score, 1);
  const t = make('8.6'); run(t, 0.1); t.advance(); t.advance();
  const u = make('8.6'); assert.ok(u.restore(t.bookmark())); assert.equal(u.talk.l, t.talk.l); assert.equal(u.events[0].type, 'line');
  assert.ok(!make('8.6').restore({ top: 9999, log: [] })); assert.ok(!make('8.6').restore(null));
  assert.ok(!validMark({ i: 0, id: '9.9', top: 1, log: [] }));
  const d = moveTo(blank(), 40); assert.ok(validSave(d)); assert.equal(resumeAt(d), 40);
});

test('a line begun on the move is finished before the next', () => {
  const r = reach('6.2', 'fly', { skipBarks: false }), m = r.mode;
  r.barks = [{ ...m.s.barks[0], at: 0 }, { ...(m.s.barks[1] || m.s.barks[0]), at: 0.99 }];
  run(r, 0.1); assert.ok(r.bark);
  r.cleared(); run(r, 0.1); assert.equal(r.kind, 'wait');
  run(r, r.barkT + 0.1); assert.equal(r.kind, 'talk');
});

// ---------------------------------------------------------------- rendering data
test('every look is lit by a photographed environment and every surface has its maps', () => {
  for (const o of [...Object.values(LOOKS), ...Object.values(INSIDE)]) { const k = o.ibl || o.sky; assert.ok(SKIES[k] && existsSync(asset(`sky/${k}.webp`)), k); }
  assert.ok(lookFor('day', buildLayout('home', {})).ibl);
  for (const k in ALBEDO) assert.ok(existsSync(asset(`tex/${k}.webp`)) && existsSync(asset(`tex/${k}_n.webp`)), k);
  for (const k in DEPTH) assert.ok(existsSync(asset(`tex/${k}_h.webp`)), k);
  assert.ok(TIERS.low[0] < TIERS.medium[0] && TIERS.medium[0] < TIERS.high[0] && TIERS.high[2] === 1);
  assert.ok(DECALS.length <= DECAL_GRID[0] * DECAL_GRID[1]);
});

test('relief knows where each face of a solid ends', async () => {
  const THREE = await import('../../games/feed/js/gfx/three.js');
  const b = new THREE.BoxGeometry(2, 2, 2), a = b.attributes;
  const { E, K } = edges(a.position.array, a.normal.array, a.uv.array, b.index.array, 0.03);
  for (let i = 0; i < a.position.count; i++) {
    const d = [...E.slice(i * 4, i * 4 + 4)];
    assert.ok(d.every(v => v < OPEN && offsetOf(v) === 0), `corner ${i}: ${d}`);
    assert.ok(Math.abs(d[0] + d[2] - 1) < 0.01 && Math.abs(d[1] + d[3] - 1) < 0.01);
    assert.ok(K[i * 3 + 2] > 0 && K[i * 3 + 2] <= 1);
  }
  const c = new THREE.CylinderGeometry(1, 1, 4, 24, 1, true), q = c.attributes;
  const r = edges(q.position.array, q.normal.array, q.uv.array, c.index.array, 0.03);
  assert.ok(r.K[0] > 3 && r.K[0] < 8 && r.K[1] < 0.5, `curvature ${r.K[0]} ${r.K[1]}`);
});

test('clutter and decals fill each place the same way every time and thin out on phones', () => {
  for (const id of ['bedroom', 'mall', 'creville']) {
    const L = buildLayout(id, { mood: 'day' }); assert.ok(themeOf(L));
    const lib = {}; for (const it of L.items) if (!it.prim && !it.out) lib[it.m] = loadModel(it.m);
    const S = survey(L, lib), full = furnish(L, S, 1), again = furnish(L, S, 1), lean = furnish(L, S, 0.25);
    assert.ok(full.items.length > 2 && full.decals.length > 0, id);
    assert.deepEqual(full, again);
    assert.ok(lean.items.length + lean.decals.length < full.items.length + full.decals.length, id);
    for (const d of full.decals) assert.ok(d.k >= 0 && Number.isFinite(d.x + d.y + d.z));
  }
});
