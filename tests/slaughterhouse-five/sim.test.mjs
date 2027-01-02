import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { compiled } from './build.mjs';
import { CHAPTERS, MOMENTS, BARKS, byId, yearOf } from '../../games/slaughterhouse-five/core/book.js';
import { parseScript, linesOf, MOODS } from '../../games/slaughterhouse-five/core/script.js';
import { Game } from '../../games/slaughterhouse-five/core/game.js';
import { ACTS } from '../../games/slaughterhouse-five/core/acts.js';
import { Coop, PLACES, layout } from '../../games/slaughterhouse-five/core/coop.js';
import { NET } from '../../games/slaughterhouse-five/core/net.js';
import { getSet } from '../../games/slaughterhouse-five/core/sets.js';
import { findPath } from '../../games/slaughterhouse-five/core/setkit.js';
import { CAST, CROWDS, base } from '../../games/slaughterhouse-five/core/cast.js';
import { MODELS } from '../../games/slaughterhouse-five/core/modelmeta.js';
import { VOICE } from '../../games/slaughterhouse-five/core/voiceidx.js';
import { T, FEEL } from '../../games/slaughterhouse-five/core/tuning.js';
import { TIERS, autoQuality, pixelSize, Governor } from '../../games/slaughterhouse-five/core/quality.js';
import * as S from '../../games/slaughterhouse-five/core/save.js';
import { pages } from '../../games/slaughterhouse-five/core/util.js';
import { TEX, SKIES } from '../../games/slaughterhouse-five/js/texmeta.js';
import { bounds } from '../../games/slaughterhouse-five/core/dress.js';
import { TRACKS } from '../../games/slaughterhouse-five/js/tracks.js';
import { LOOKS } from '../../games/slaughterhouse-five/js/gfx/looks.js';
import { cuesFor, CAPTIONS } from '../../games/slaughterhouse-five/js/audio.js';
import { shapeStick, DEFAULT_KEYS } from '../../games/slaughterhouse-five/js/input.js';

const G = '../../games/slaughterhouse-five/';
const file = f => new URL(G + f, import.meta.url);
const read = f => readFileSync(file(f), 'utf8');
const steps = (list, out = []) => { for (const s of list) { out.push(s); if (s.on) Object.values(s.on).forEach(x => steps(x, out)); if (s.opts) s.opts.forEach(o => steps(o.steps, out)); } return out; };
const run = (g, sec, inp = {}, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.update(1 / hz, typeof inp === 'function' ? inp(g) : inp); };
const load = (id, o) => { const g = new Game(MOMENTS, o); g.load(byId(id).i); return g; };
const hush = g => { while (g.line) g.endLine(); };
const until = (g, f, max = 200) => { const was = g.auto; g.auto = true; for (let t = 0; t < max && !f(g); t += 1 / 30) g.update(1 / 30); g.auto = was; assert.ok(f(g), 'reached in ' + g.mo.id); return g; };
const at = (id, v, o = {}) => until(load(id, { quick: true, ...o }), g => g.task?.v === v);
const scene = (list, o = {}, set = 'field') => { const g = new Game([{ id: 't', ch: 1, set, year: '1945', o: { me: 'billy' }, cast: [], steps: list, details: [] }], o); g.load(0); return g; };
const task = (verb, ...args) => ({ t: 'do', verb, args: args.map(String), o: {}, goal: verb });
const line = text => ({ t: 'say', who: 'n', mood: 'tell', text, k: text });

test('the compiled story is fresh and covers ten chapters', () => {
  assert.ok(read('core/story.js') === compiled(), 'run node tests/slaughterhouse-five/build.mjs');
  assert.deepEqual(CHAPTERS.map(c => c.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(new Set(MOMENTS.map(m => m.id)).size, MOMENTS.length);
  assert.ok(MOMENTS.length <= 180, 'the save holds 180 moments');
  for (const b of Object.values(BARKS)) assert.equal(b?.t, 'say');
  assert.equal(yearOf(byId('chicago')), 1976); assert.equal(yearOf(byId('listen')), null);
});

test('the parser reads choices, side lines and details', () => {
  const [c] = parseScript('# 1 | One\n== a | study | 1968 | Here | T | 3-9 | me=kurt lock\n+ mary@a:sit\n> all x,y | Go\n@x\n~wry Side.\n@end\n? ~calm Yes.\n  mary~sad No.\n! sfx ice\n* _ | Thing | ~sad Hm.');
  const m = c.moments[0];
  assert.deepEqual(m.src, [3, 9]); assert.equal(m.o.lock, 1); assert.equal(m.cast[0].pose, 'sit');
  assert.equal(m.steps[0].on.x[0].text, 'Side.'); assert.equal(m.steps[1].opts[0].line.who, 'kurt'); assert.equal(m.steps[2].cmd, 'sfx');
  assert.equal(linesOf(m).length, 4);
  assert.throws(() => parseScript('# 1 | One\n== a | s | y | p | t | 1\n~gleeful Hi'));
});

test('every reference in the script resolves', () => {
  const audio = read('js/audio.js'), generic = /^(_\d*|near\d*|me|back|east|west|north|south|door|dread)$/;
  for (const m of MOMENTS) {
    const s = getSet(m.set), things = [...s.items, ...s.signs, ...s.fx, ...s.movers, ...s.lights, ...(s.custom || [])].map(i => i.id).filter(Boolean);
    const has = (a, what) => assert.ok(s.anchors[a] || s.paths[a] || generic.test(a) || CAST[a], `${m.id}: ${what} ${a}`);
    const music = m.o.music || s.music; assert.ok(music === 'none' || TRACKS[music], `${m.id}: music ${music}`);
    assert.ok(LOOKS[m.o.look || s.look], m.id); assert.ok(new RegExp(`\\b${s.amb}: \\[`).test(audio), `${m.id}: ambience ${s.amb}`);
    for (const c of [...s.crowds, ...s.extras]) assert.ok(CROWDS[c.kind], c.kind);
    assert.ok(CAST[m.o.me || 'billy']); if (m.o.at) assert.ok(s.anchors[m.o.at], `${m.id}: at`);
    if (m.o.prop) assert.ok(MODELS[m.o.prop.split('@')[0]]);
    assert.ok(m.details.length <= 4, m.id);
    for (const c of m.cast) { assert.ok(CAST[c.who], c.who); has(c.at, 'cast'); }
    for (const d of m.details) has(d.at, 'detail');
    for (const l of linesOf(m)) assert.ok(CAST[l.who], l.who);
    const here = new Set(m.cast.map(c => base(c.who)));
    for (const x of steps(m.steps)) {
      if (x.t === 'do') {
        assert.ok(x.goal, `${m.id}: ${x.verb} has a goal`);
        if (['go', 'use', 'follow', 'sneak', 'look', 'drive', 'search', 'all'].includes(x.verb)) for (const a of x.args.join(',').split(',')) has(a, x.verb);
        if (x.verb === 'follow') assert.ok(here.has(x.args[0]), `${m.id}: leader`);
        if (x.verb === 'drive') assert.ok(s.paths[x.args[0]]);
        if (['all', 'gather', 'glide', 'search'].includes(x.verb) && x.on) {
          let n = 0; const keys = x.verb === 'all' ? x.args.join(',').split(',').map(a => (a === '_' ? '_' + ++n : a)) : Array.from({ length: +x.args[0] || x.args.join(',').split(',').length }, (_, i) => '_' + (i + 1));
          for (const k in x.on) assert.ok(keys.includes(k), `${m.id}: @${k}`);
        }
      } else if (x.t === 'cmd') {
        const [a, b] = x.args;
        if (x.cmd === 'sfx') assert.ok(audio.includes(`case '${a}'`) && CAPTIONS[a], `sfx ${a}`);
        else if (x.cmd === 'add') for (const t of x.args) { const [w, r] = t.split('@'); assert.ok(CAST[w]); has(r.split(':')[0], 'add'); here.add(base(w)); }
        else if (['show', 'hide', 'light'].includes(x.cmd)) for (const t of x.args) assert.ok(things.some(i => (t.endsWith('*') ? i.startsWith(t.slice(0, -1)) : i === t)), `${m.id}: ${t}`);
        else if (x.cmd === 'fx') assert.ok(['shake', 'tears', 'flash', 'dim', 'dark', 'light', 'fire', 'nofire', 'white', 'glow'].includes(a), a);
        else if (x.cmd === 'cam') has(a, 'cam');
        else if (x.cmd !== 'swarm') {
          assert.ok(['move', 'warp', 'pose', 'gone', 'follow', 'dress'].includes(x.cmd), `unhandled ${x.cmd}`);
          assert.ok(a === 'me' || here.has(base(a)) || base(a) === base(m.o.me), `${m.id}: ${x.cmd} ${a}`);
          if (x.cmd === 'move' || x.cmd === 'warp') has(b, x.cmd);
          if (x.cmd === 'dress') assert.ok(CAST[b]);
        }
      }
    }
  }
});

test('every line but the bird has a voice in its chapter pack', () => {
  const dir = readFileSync(new URL('./voice/direction.py', import.meta.url), 'utf8');
  for (const m of MOODS) assert.ok(dir.includes(`'${m}':`), `direction for ${m}`);
  const check = (ch, l) => {
    if (l.who === 'bird') return;
    const e = VOICE[ch]?.[l.k]; assert.ok(e, `no voice for "${l.text}"`);
    assert.ok(e[0] + e[1] <= statSync(file(`assets/voice/v${ch}.bin`)).size && e[2] > 0.15);
  };
  for (const m of MOMENTS) for (const l of linesOf(m)) check(m.ch, l);
  for (const b of Object.values(BARKS)) check(0, b);
  for (const t in TRACKS) assert.ok(existsSync(file(`assets/audio/${t}.mp3`)));
});

test('the autopilot lives every moment, and mourning earns nothing', () => {
  const g = new Game(MOMENTS, { auto: true, quick: true }); let quiet = 0;
  for (const m of MOMENTS) {
    g.load(m.i);
    for (let t = 0; g.phase !== 'leaving' && t < 200; t += 1 / 30) { g.update(1 / 30); for (const e of g.events) cuesFor(g, e); g.events.length = 0; }
    assert.equal(g.phase, 'leaving', `${m.id} stuck on ${g.task?.v}: ${g.task?.goal}`);
    assert.ok(Number.isFinite(g.me.x + g.me.z));
    if (m.o.quiet) { quiet++; assert.equal(g.gained, 0, m.id); } else assert.ok(g.gained >= T.ptsMoment);
  }
  assert.ok(quiet >= 5);
  for (const id of ['raid', 'moon', 'mines', 'teapot']) assert.ok(byId(id).o.quiet);
});

test('other choices and skipped tasks also finish', () => {
  for (const m of MOMENTS) {
    const g = new Game(MOMENTS, { quick: true }); g.load(m.i);
    for (let i = 0; i < 400 && g.phase === 'play'; i++) { if (g.line) g.endLine(); else if (g.choice) g.choose(g.choice.opts.length - 1); else if (g.task) g.skipTask(); else g.update(0.1); }
    assert.equal(g.phase, 'ready', m.id);
  }
});

test('every detail can be reached', () => {
  for (const m of MOMENTS) {
    if (!m.details.length) continue;
    const g = load(m.id); if (g.locked || g.me.look?.ride) continue;
    for (const d of g.details) { const f = g.set.free(d.x, d.z, 0.35); assert.ok(Math.hypot(f.x - d.x, f.z - d.z) < 1.7 && findPath(g.set, g.me.x, g.me.z, f.x, f.z), `${m.id}: ${d.title}`); }
  }
});

test('lines heard in full at normal pace', () => {
  const g = load('boxcar', { auto: true, duration: () => 1 }), heard = [];
  for (let t = 0; g.phase !== 'leaving' && t < 200; t += 1 / 30) { g.update(1 / 30); for (const e of g.events) if (e.type === 'line') heard.push(e.line.k); g.events.length = 0; }
  const m = byId('boxcar'); assert.deepEqual(new Set(heard), new Set(linesOf({ ...m, details: [] }).map(l => l.k)));
});

test('movement answers at once at any step rate', () => {
  const d = [30, 60, 144].map(hz => {
    const g = scene([task('go', 'far')], {}, 'field:golf'); const z = g.me.z;
    run(g, T.accelSec + 0.04, { y: 1, yaw: Math.PI }, hz); assert.ok(g.me.speed > T.walkOutMps * 0.97);
    run(g, 1, { y: 1, yaw: Math.PI }, hz); run(g, T.stopSec + 0.04, {}, hz); assert.ok(g.me.speed < 0.01);
    return z - g.me.z;
  });
  assert.ok(Math.max(...d) - Math.min(...d) < 0.15, d.join());
});

test('dialogue timing, skipping and manual advance', () => {
  const g = scene([line('one'), line('two'), line('three')], { duration: () => 2 });
  g.update(0.05, { act: true }); assert.equal(g.line.text, 'one', 'guard against a double press');
  run(g, 0.2); g.update(0.02, { act: true }); assert.equal(g.line.text, 'two');
  run(g, 2 + T.lineGapSec + 0.05); assert.equal(g.line.text, 'three');
  g.autoAdvance = false; run(g, 5); assert.equal(g.line.text, 'three');
  g.update(0.02, { skip: true }); assert.equal(g.phase, 'ready');
  run(g, T.unstuckHoldSec * 0.5, { hold: true }); run(g, 1); assert.equal(g.hold, 0);
  run(g, T.unstuckHoldSec + 0.05, { hold: true }); assert.equal(g.phase, 'leaving');
});

test('a press just out of reach is buffered', () => {
  for (const on of [true, false]) {
    FEEL.buffer = on;
    const g = scene([task('use', 'far')]), sp = g.task.spots[0];
    g.me.x = sp.ax; g.me.z = sp.az + g.reach() + 0.3; g.me.vx = 0; g.me.vz = -T.walkOutMps;
    g.update(1 / 60, { act: true, wx: 0, wz: -1 }); run(g, 0.3, { wx: 0, wz: -1 });
    assert.equal(!!sp.done, on);
  }
  FEEL.buffer = true;
});

test('details score once', () => {
  const g = load('study'); hush(g); const d = g.details[0];
  g.inspect(d); assert.equal(g.gained, T.ptsDetail); assert.equal(g.line.detail, d);
  g.inspect(d); assert.equal(g.gained, T.ptsDetail);
  const h = load('study', { found: () => true }); assert.ok(h.details.every(x => x.found));
});

test('activities forgive and cannot trap the player', () => {
  let g = scene([task('beat', 3, 'type')]); run(g, 12); assert.equal(g.phase, 'ready', 'missed beats creep forward');
  g = scene([task('beat', 3, 'type')]); run(g, T.beatLeadSec - 0.15); g.update(1 / 60, { act: true }); assert.equal(g.act.last, 'good');
  g = scene([task('power', 'putt')]); const z = g.act.zone; run(g, 1.5); g.update(1 / 60, { act: true }); assert.ok(g.act.zone > z);
  g = scene([task('memory', 3)]); for (let i = 0; i < 3; i++) { run(g, 3); g.update(0.02, { pick: (g.act.seq[0] + 1) % 4 }); } assert.equal(g.phase, 'ready');
  g = scene([task('dodge', 3, 'shell')]); run(g, 8); assert.equal(g.phase, 'ready');
  g = scene([task('hold', 2)]); g.toggleHold = true; g.update(0.02, { act: true }); run(g, 2.1); assert.equal(g.phase, 'ready');
  g = scene([task('still', 2)]); run(g, 3, { x: 1 }); assert.equal(g.act.prog, 0); run(g, 2.1); assert.equal(g.phase, 'ready');
  for (const v in ACTS) { g = scene([task(v, v === 'power' ? 'putt' : 4, 'x')], { auto: true }); run(g, 30); assert.equal(g.phase, 'leaving', v); }
});

test('sneaking, driving and rewinding', () => {
  const g = at('syrup', 'sneak'); run(g, T.sneakCalmSec + T.sneakWarnSec + 0.1); assert.equal(g.task.state, 'watch');
  g.events.length = 0; run(g, 0.8, { wx: 1, wz: 0 }); assert.ok(g.events.some(e => e.type === 'caught'));
  const c = at('drive', 'drive'); c.quick = false; run(c, 2, { x: 1, y: 1 }); assert.ok(c.me.speed > 5 && Math.abs(c.task.off) <= T.driveLaneM);
  const r = at('rewind', 'rewind'); run(r, 2, { hold: true }); const p = r.act.prog; assert.ok(p > 0.1);
});

test('saves round-trip and reject nonsense', () => {
  let d = S.blank();
  for (const m of MOMENTS) d = S.record(d, m.i, { score: 100, seen: m.details.map((_, i) => i), perfect: 1, chapter: 500 });
  d = JSON.parse(JSON.stringify(S.recordCoop(d, 900)));
  assert.ok(S.validSave(d)); assert.equal(S.countDone(d), MOMENTS.length); assert.equal(S.countSeen(d), S.totalDetails());
  assert.equal(S.resumeAt(d), MOMENTS.length - 1); assert.equal(d.coop, 900); assert.match(S.describe(d), /Chapter 10/);
  assert.equal(S.record(S.blank(), 4).at, 5);
  for (const bad of [null, {}, { ...d, at: -1 }, { ...d, done: [1] }, { ...d, x: 1 }, { ...d, total: 1.5 }]) assert.ok(!S.validSave(bad));
});

test('All at Once is winnable on every page', () => {
  assert.equal(PLACES.length, NET.places);
  const c = new Coop(MOMENTS, { auto: true, seed: 3 });
  for (let i = 0; i < PLACES.length; i++) {
    c.w.at = i; c.enter(); assert.ok(!c.locked && c.me.look.body, PLACES[i]);
    assert.deepEqual(layout(c.set, 9), layout(c.set, 9));
    while (c.w.ph === 0) c.update(1 / 30);
    assert.equal(c.w.done, 1, PLACES[i]);
    c.clock = c.w.end; c.update(0.1); c.events.length = 0;
  }
  const idle = new Coop(MOMENTS, { seed: 3 }); idle.enter(); while (idle.w.ph === 0) idle.update(0.1);
  assert.ok(idle.count > 3, 'companions help');
});

test('quality tiers and controls', () => {
  assert.equal(autoQuality({ gpu: 'ANGLE (Google, SwiftShader)' }), 'min'); assert.equal(autoQuality({ mobile: true }), 'low'); assert.equal(autoQuality({ gpu: 'NVIDIA' }), 'high');
  for (const t of TIERS) { const [w, h] = pixelSize(t, 1920, 1080, 2); assert.ok(w * h < 4.3e6 && w > 100); }
  const gov = new Governor(); let out = []; for (let i = 0; i < 800; i++) out.push(gov.sample(0.05)); assert.ok(out.includes('lower'));
  const saver = new Governor(); out = []; for (let i = 0; i < 1500; i++) out.push(saver.sample(1 / 30)); assert.ok(!out.includes('lower') && saver.dyn === 1, 'a 30 fps battery saver keeps full resolution');
  assert.deepEqual(shapeStick(0.1, 0), [0, 0]); assert.ok(Math.abs(shapeStick(1, 0)[0] - 1) < 1e-9);
  const keys = Object.values(DEFAULT_KEYS).flat(); assert.equal(new Set(keys).size, keys.length);
});

test('a bookmark resumes every moment exactly where it was left', () => {
  const where = g => [g.phase, g.line && !g.line.side && !g.line.extra ? g.line.k : '', g.task?.s.goal || '', !!g.choice, [...g.actors.keys()].sort().join(), g.me.id, g.locked, JSON.stringify(g.shown)].join('|');
  for (const m of MOMENTS) {
    const g = new Game(MOMENTS, { quick: true }); g.load(m.i);
    for (let n = 0; n < 400; n++) {
      if (g.block) { g.update(0.1, { skip: true }); continue; }
      if (g.line && (g.line.side || g.line.extra)) { g.endLine(); continue; }
      const d = S.bookmark(S.blank(), m.i, g.bookmark()); assert.ok(S.validSave(d), m.id);
      const h = new Game(MOMENTS, { quick: true }); h.load(m.i, S.placeIn(d, m.i));
      while (h.block) h.update(0.1, { skip: true });
      assert.equal(where(h), where(g), `${m.id} at ${d.step}`);
      assert.ok(Number.isFinite(h.me.x + h.me.z));
      if (g.phase !== 'play') break;
      if (g.line) g.endLine(); else if (g.choice) g.choose(g.choice.opts.length - 1); else if (g.task) g.skipTask(); else g.update(0.1);
    }
  }
  const d = S.bookmark(S.blank(), 3, { step: 2, picks: 1, pts: 90 }, [1]);
  assert.ok(S.started(d) && !S.started(S.blank()) && S.isSeen(d, 3, 1) && !S.placeIn(d, 4));
  assert.deepEqual(S.placeIn(d, 3), { step: 2, picks: 1, pts: 90 }); assert.equal(S.record(d, 3).step, 0);
});

test('long subtitles break into readable pages without losing words', () => {
  assert.deepEqual(pages('So it goes.', 90), ['So it goes.']);
  for (const m of MOMENTS) for (const l of linesOf(m)) {
    const p = pages(l.text, 90);
    assert.equal(p.join('').replace(/\s/g, ''), l.text.replace(/\s/g, ''));
    for (const s of p) assert.ok(s.length <= 130, s);
  }
});

test('every set draws only on shipped assets, and its dressing leaves the marks clear', () => {
  const seen = new Set(), tex = spec => {
    const name = Array.isArray(spec) ? spec[0] : spec;
    if (!name || name[0] === '#' || name[0] === '=') return;
    assert.ok(TEX[name] || ['floral', 'damask', 'stripe'].includes(name), `texture ${name}`);
  };
  for (const t in TEX) assert.ok(existsSync(file(`assets/t_${t}.webp`)) && existsSync(file(`assets/n_${t}.webp`)), t);
  // every surface is physically based: colour comes with relief and roughness
  for (const f of readdirSync(file('assets'))) if (f.startsWith('t_')) assert.ok(existsSync(file('assets/n_' + f.slice(2))), `normal and roughness for ${f}`);
  for (const f of readdirSync(file('js/gfx'))) assert.doesNotMatch(readFileSync(file('js/gfx/' + f), 'utf8'), /Mesh(Lambert|Phong|Toon)Material/, f);
  for (const s in SKIES) assert.ok(existsSync(file(`assets/s_${s}.webp`)), s);
  for (const c of Object.values(CAST)) {
    const l = c.look || {};
    if (l.critter) assert.ok(MODELS[l.critter], l.critter); if (l.hat) assert.ok(MODELS['h_' + l.hat], l.hat); if (l.prop) assert.ok(MODELS[l.prop], l.prop);
  }
  let dressed = 0;
  for (const m of MOMENTS) {
    if (seen.has(m.set)) continue; seen.add(m.set);
    const s = getSet(m.set), L = { ...LOOKS[s.look], ...s.over };
    if (L.sky) assert.ok(SKIES[L.sky], L.sky); if (L.view) assert.ok(existsSync(file(`assets/v_${L.view[0]}.webp`)), L.view[0]);
    if (s.shell) { const { floor, wall, ceil, wains, beams } = s.shell; [floor, ceil, wains, beams, ...(wall && typeof wall === 'object' && !Array.isArray(wall) ? Object.values(wall) : [wall])].forEach(tex); }
    s.boxes.forEach(b => tex(b.mat)); (s.custom || []).forEach(c => c.mat && tex(c.mat));
    if (s.terrain) { s.terrain.tex.forEach(tex); if (s.terrain.far) tex(s.terrain.far[0]); }
    for (const it of [...s.items, ...s.movers]) assert.ok(MODELS[it.m], it.m);
    for (const it of s.items) if (it.dressed && !it.side && it.solid !== false) {
      dressed++; const b = bounds(it);
      for (const [n, a] of Object.entries(s.anchors)) if (!a.use) assert.ok(!(a.x > b[0] && a.x < b[3] && a.z > b[2] && a.z < b[5]), `${m.set}: ${it.m} stands on ${n}`);
    }
  }
  assert.ok(dressed > 50);
  assert.ok(T.walkInMps < T.jogInAboveMps && T.runInMps > T.jogInAboveMps, 'indoors people walk');
});
