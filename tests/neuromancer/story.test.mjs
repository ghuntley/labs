// The campaign script is complete, consistent and playable end to end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { CHAPTERS } from '../../games/neuromancer/js/story/index.js';
import { parse, walk, castOf, calls } from '../../games/neuromancer/core/script.js';
import { Game } from '../../games/neuromancer/core/game.js';
import { LAYOUTS, free } from '../../games/neuromancer/core/layouts.js';
import { COURSES } from '../../games/neuromancer/core/course.js';
import { TASKS } from '../../games/neuromancer/core/tasks.js';
import { CAST } from '../../games/neuromancer/core/cast.js';
import { FOES } from '../../games/neuromancer/core/tuning.js';
import { LIMITS } from '../../games/neuromancer/core/net.js';
import { MOODS } from '../../games/neuromancer/js/synth.js';

const root = new URL('../../games/neuromancer/', import.meta.url);
const src = f => readFileSync(new URL(f, root), 'utf8');
const meta = f => { const b = inflateSync(readFileSync(new URL('assets/' + f, root))); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4))); };
const scenes = CHAPTERS.flatMap(c => c.scenes);
const each = f => { for (const s of scenes) walk(s.steps, st => f(st, s)); };
const cases = f => new Set([...src(f).matchAll(/case '(\w+)'/g)].map(m => m[1]));

test('parser reads choices, branches and runs, and rejects nonsense', () => {
  const [c] = parse('# 1 | One | Part\n> 3\n@ chat case | Bar\n+ ratz@keeper:sit\n? Ask\n- Yes {y}\n  : ok\n- No\n.\nif y\n: yes\nelse\n: no\nfi\nrun home | Fly\n: line\nend');
  const s = c.scenes[0];
  assert.equal(s.id, '1.1'); assert.equal(s.cast[0].pose, 'sit'); assert.equal(s.steps[0].page, 3);
  assert.equal(s.steps[0].opts[0].flag, 'y'); assert.equal(s.steps[1].no[0].text, 'no'); assert.equal(s.steps[2].lines.length, 1);
  assert.throws(() => parse('# 1 | One\n@ chat\nwhat is this'));
  assert.throws(() => parse('# 1 | One\n@ chat\n? open\n- a'));
});

test('all 24 chapters and every source page are covered', () => {
  assert.deepEqual(CHAPTERS.map(c => c.n), Array.from({ length: 24 }, (_, i) => i + 1));
  assert.equal(LIMITS.ch, CHAPTERS.length - 1);
  const pages = new Set();
  each(st => pages.add(st.page));
  for (const s of scenes) for (const l of s.looks) pages.add(l.page);
  for (let p = 1; p <= 157; p++) assert.ok(pages.has(p), `page ${p} has no content`);
  assert.ok(Math.max(...pages) <= 157);
  for (const c of CHAPTERS) { assert.ok(c.scenes.length > 0 && c.scenes.length <= LIMITS.sc); assert.ok(c.part && c.title); }
  assert.deepEqual([...new Set(scenes.map(s => s.player.replace(/\d$/, '')))].sort(), ['case', 'corto', 'molly', 'smith']);
});

test('every reference in the script resolves', () => {
  const fx = new Set([...cases('js/gfx/stage.js'), 'hush', 'dub', 'jazz']), sfx = cases('js/synth.js'), flags = new Set(), used = new Set();
  const poses = new Set([...src('js/gfx/actors.js').match(/const POSES = \{([\s\S]*?)\n\};/)[1].matchAll(/(\w+): \{/g)].map(m => m[1]));
  poses.add('').add('follow').add('none');
  for (const s of scenes) {
    const L = LAYOUTS[s.set], at = m => `${s.id}: ${m}`;
    assert.ok(L, at(s.set)); assert.ok(CAST[s.player]?.body, at(s.player)); assert.ok(L.marks[s.at], at(s.at));
    if (s.opts.watch) assert.ok(CAST[s.opts.watch]); if (s.opts.pose) assert.ok(poses.has(s.opts.pose));
    const ids = new Set();
    const add = c => { assert.ok(c && CAST[c.look]?.body, at(c?.look)); assert.ok(L.marks[c.at], at(c.at)); assert.ok(poses.has(c.pose), at(c.pose)); ids.add(c.id); ids.add(c.id.replace(/\d+$/, '')); };
    s.cast.forEach(add);
    walk(s.steps, st => { if (st.t === 'do' && st.cmd === 'show') st.args.forEach(a => add(castOf(a))); if (st.t === 'chase' || st.t === 'flee') ids.add(st.who); });
    const mark = m => assert.ok(L.marks[m] || ids.has(m), at('mark ' + m));
    for (const l of s.looks) mark(l.at);
    walk(s.steps, st => {
      if (typeof st.at === 'string') mark(st.at); if (Array.isArray(st.at)) st.at.forEach(mark);
      if (st.who) assert.ok(CAST[st.who], at(st.who));
      if (st.t === 'task') assert.ok(TASKS[st.kind], at(st.kind));
      if (st.t === 'fight') for (const f of st.foes) assert.ok(FOES[f], at(f));
      if (st.t === 'run') { assert.ok(COURSES[st.course] && !COURSES[st.course].raid, at(st.course)); used.add(st.course); }
      if (st.t === 'choose') { assert.ok(st.opts.length >= 2 && st.opts.length <= 4); for (const o of st.opts) if (o.flag) flags.add(o.flag); }
      if (st.t === 'say') assert.ok(st.text.length < 260, at(st.text));
      if (st.t !== 'do') return;
      const [a, b] = st.args;
      if (st.cmd === 'fx') { assert.ok(fx.has(a), at('fx ' + a)); if (a === 'screen' && b !== 'off') assert.ok(CAST[b]?.body); }
      else if (st.cmd === 'sfx') assert.ok(sfx.has(a), at('sfx ' + a));
      else if (['move', 'walk', 'hurry', 'exit'].includes(st.cmd)) { assert.ok(ids.has(a), at(a)); mark(b); }
      else if (st.cmd === 'hide') for (const x of st.args) assert.ok(ids.has(x), at(x));
      else if (st.cmd === 'pose') { assert.ok(a === 'me' || ids.has(a), at(a)); assert.ok(poses.has(b), at(b)); }
      else if (st.cmd === 'put' || st.cmd === 'face') mark(a);
      else if (st.cmd === 'near') assert.ok(ids.has(a), at(a));
      else if (st.cmd === 'follow') assert.ok(ids.has(a), at(a));
      else if (st.cmd === 'cam') { if (a !== 'off') mark(a); }
      else assert.ok(['show', 'optic'].includes(st.cmd), at(st.cmd));
    });
  }
  assert.ok(flags.size <= 16, 'flags fit the save');
  for (const id in COURSES) assert.ok(used.has(id) || COURSES[id].raid, `unused course ${id}`);
  for (const id in LAYOUTS) assert.ok(scenes.some(s => s.set === id), `unused set ${id}`);
});

test('cast, sets and sound have their assets', () => {
  const models = { ...meta('models/hero.bin').m, ...meta('models/props.bin').m }, clips = meta('anim.bin').clips;
  const has = f => existsSync(new URL('assets/' + f, root));
  for (const [id, c] of Object.entries(CAST)) {
    if (c.body) for (const f of [`${{ case2: 'case', terzi: 'wage' }[c.body] || c.body}.bin`, `${c.body}.webp`, `${c.body}_n.webp`]) assert.ok(has('cast/' + f), `${id}: ${f}`);
    for (const m of [...(c.wear || []), c.prop, c.arm, c.back].filter(Boolean)) assert.ok(models[m], `${id}: ${m}`);
    for (const m of c.moves || []) assert.ok(clips[m], `${id}: ${m}`);
  }
  for (const f of Object.values(FOES)) { assert.ok(CAST[f.look]); for (const m of f.moves || []) assert.ok(clips[m]); }
  for (const c of Object.values(COURSES)) if (c.craft) assert.ok(models[c.craft], c.craft);
  const sets = [1, 2, 3, 4].map(i => src(`js/gfx/sets${i}.js`)).join('\n'), synth = src('js/synth.js');
  for (const id in LAYOUTS) assert.match(sets, new RegExp(`^  ${id}\\(`, 'm'), id);
  for (const [, e] of sets.matchAll(/\.music = ([^;]*)/g)) for (const [, m] of e.matchAll(/(?:^|[?:] )'(\w+)'/g)) assert.ok(MOODS[m], m);
  for (const [, e] of sets.matchAll(/\.amb = ([^;]*)/g)) for (const [, m] of e.matchAll(/(?:^|[?:] )'(\w+)'/g)) assert.match(synth, new RegExp(`\\b${m}: \\(\\) =>`), m);
});

function playThrough({ quick, pick = 0, dt = 1 / 30 }) {
  const g = new Game(CHAPTERS, { auto: true, quick }), fails = [], ends = [];
  const choose = g.choose.bind(g); g.choose = () => choose(Math.min(pick, g.choice.opts.length - 1));
  let key = '', since = 0;
  while (g.mode !== 'over') {
    g.update(dt);
    for (const e of g.events.splice(0)) {
      if (e.type === 'fail') fails.push(`${g.sc.id} ${e.why}`);
      if (e.type === 'chapterEnd') { ends.push(e.score); g.advance(); }
    }
    const k = `${g.sc.id}:${g.stepI}:${g.mode}`;
    if (k !== key) { key = k; since = g.time; } else assert.ok(g.time - since < 200, `stuck at ${k}`);
    assert.ok(Number.isFinite(g.p.x + g.p.z) && g.p.hp >= 0 && g.p.hp <= 100);
  }
  return { g, fails, ends };
}

test('the autopilot finishes the whole campaign at full length', () => {
  const { g, fails, ends } = playThrough({});
  assert.deepEqual(fails, []);
  assert.equal(ends.length, 24); assert.ok(ends.every(s => s >= 1000 && s < LIMITS.best));
  assert.ok(g.time > 45 * 60, `campaign lasts ${Math.round(g.time / 60)} min`);
  assert.ok(g.seen.size > 150);
});

test('other choices and the shortened test mode also finish', () => {
  for (const pick of [0, 1]) { const { fails, ends } = playThrough({ quick: true, pick }); assert.deepEqual(fails, []); assert.equal(ends.length, 24); }
});

test('every challenge can be skipped', () => {
  const g = new Game(CHAPTERS);
  for (let i = 0; i < 20000 && g.mode !== 'over'; i++) {
    if (g.mode === 'say' || g.mode === 'wait') g.mode = 'next';
    else if (g.mode === 'choose') g.choose(0);
    else if (g.mode === 'chapterEnd') g.advance();
    else if (g.mode === 'leave') g.wait = 0;
    else g.skipGoal();
    g.update(1 / 60); g.events.length = 0;
  }
  assert.equal(g.mode, 'over');
});

test('players start on open floor', () => {
  for (const s of scenes) { const [x, z] = LAYOUTS[s.set].marks[s.at]; assert.ok(free(LAYOUTS[s.set], x, z, 0.2), `${s.id} starts blocked at ${s.at}`); }
});

test('telephone calls last from picking up until hanging up or turning away', () => {
  const heard = scenes.flatMap(s => [...calls(s.steps)]).filter(s => s.t === 'say').map(s => s.text).join('\n');
  for (const t of ['Five rings', 'Snake Man', 'cash flow', 'Istanbul. Tonight', 'Hello, Case']) assert.ok(heard.includes(t), t);
  for (const t of ['Iffy', 'another night', 'Each one rings', 'Yo?']) assert.ok(!heard.includes(t), t);
});
