import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { load, emit, pagesOf } from './story/compile.mjs';
import { solve } from '../../games/the-martian/core/expr.js';
import { buildScene, blocked, isRemote } from '../../games/the-martian/core/world.js';
import { MORSE } from '../../games/the-martian/core/puzzle.js';

const root = new URL('../../games/the-martian/', import.meta.url);
const chapters = load(), beats = chapters.flatMap((c) => c.beats);

test('compiled story is up to date', () => {
  assert.ok(readFileSync(new URL('story/chapters.js', root), 'utf8') === emit(chapters), 'run node tests/the-martian/story/compile.mjs');
});

test('all 26 chapters and every printed page are covered', () => {
  assert.equal(chapters.length, 26);
  const seen = new Set(beats.flatMap(pagesOf));
  for (let p = 1; p <= 369; p++) if (p !== 172) assert.ok(seen.has(p), `page ${p} missing`); // 172 is blank
  for (const c of chapters) assert.ok(c.summary && c.beats.length >= 3, `chapter ${c.n}`);
  for (const set of ['base', 'hab', 'trail', 'office', 'control', 'hermes', 'space']) assert.ok(beats.some((b) => b.set === set), set);
});

test('every worksheet is solvable and starts unsolved', () => {
  for (const b of beats.filter((b) => b.kind === 'calc')) {
    assert.ok(solve(b, b.answer).done, `${b.id} unsolved`);
    assert.ok(!solve(b, {}).done, `${b.id} trivial`);
    for (const v of b.vars) {
      const a = b.answer[v.id]; assert.notEqual(a, undefined, `${b.id}.${v.id}`);
      if (v.type === 'range') { const k = (a - v.min) / v.step; assert.ok(a >= v.min && a <= v.max && Math.abs(k - Math.round(k)) < 1e-6, `${b.id}.${v.id}`); }
      if (v.type === 'pick') assert.ok(v.opts.some((o) => o[1] === a), `${b.id}.${v.id}`);
    }
  }
});

test('every anchor exists and is reachable', () => {
  for (const b of beats) {
    if (!['base', 'hab', 'trail'].includes(b.set) || b.kind === 'drive') continue;
    const S = buildScene(b);
    if (b.at) assert.ok(S.anchors[b.at], `${b.id}: ${b.at}`);
    if (b.kind !== 'field') continue;
    const names = [b.start, ...b.items.flatMap((it, i) => (isRemote(b, i) ? [] : [it.at, it.to]))].filter(Boolean);
    for (const n of names) {
      const a = S.anchors[n]; assert.ok(a, `${b.id}: ${n}`);
      assert.ok(!blocked(a.x, a.z, 0.35, S.shapes), `${b.id}: ${n} blocked`);
      assert.ok(Math.hypot(a.x - S.bound.x, a.z - S.bound.z) <= S.bound.r, `${b.id}: ${n} out of bounds`);
    }
    for (const p of S.props) if (!['mound', 'ramp', 'boulder', 'patchwall'].includes(p.m)) assert.ok(props.has(p.m), `${b.id}: no model ${p.m}`);
  }
});

const header = (f) => { const raw = inflateRawSync(readFileSync(new URL(`assets/${f}`, root))); return JSON.parse(raw.subarray(4, 4 + raw.readUInt32LE(0)).toString()); };
const MODELS = ['rover', 'trailer', 'hab', 'habdown', 'lockbox', 'mav', 'mavtop', 'mdv', 'pathfinder', 'lander', 'sojourner', 'solar', 'tent', 'rtg', 'flag', 'hermes', 'probe', 'booster'];
const KITS = ['habkit', 'farmkit', 'tools', 'officekit', 'shipkit'];
const props = new Set([...MODELS, ...KITS.flatMap((k) => header(`m/${k}.bin`).parts.map((p) => p.name))]);

test('models ship with their textures and the kit table matches', () => {
  const src = readFileSync(new URL('js/gfx/assets.js', root), 'utf8');
  for (const m of [...MODELS, ...KITS]) {
    const h = header(`m/${m}.bin`);
    for (const s of ['', '_m', ...(h.normal ? ['_n'] : [])]) assert.ok(existsSync(new URL(`assets/m/${m}${s}.webp`, root)), m + s);
    if (KITS.includes(m)) assert.deepEqual(src.match(new RegExp(`${m}: '([^']+)'`))[1].split(' ').sort(), h.parts.map((p) => p.name).sort());
  }
});

test('every speaker has a name and every body has assets', () => {
  const src = readFileSync(new URL('js/gfx/actor.js', root), 'utf8');
  const cast = Object.fromEntries([...src.matchAll(/(\w+): \[(?:'(\w+)'|null), /g)].map((m) => [m[1], m[2]]));
  for (const b of beats) for (const w of [b.pov, ...(b.cast || '').split(','), ...b.items.flatMap((i) => [i.who, ...(i.opts || []).map((o) => o.who)])].filter(Boolean)) assert.ok(w in cast, `${b.id}: ${w}`);
  for (const body of new Set([...Object.values(cast).filter(Boolean), 'suit'])) {
    const h = header(`c/${body}.bin`); assert.equal(h.P.length, 31 * 3);
    assert.ok(existsSync(new URL(`assets/c/${body}.webp`, root)));
  }
  const clips = header('c/anim.bin').clips;
  for (const c of ['idle', 'walk', 'run', 'limp', 'talk', 'talk2', 'listen', 'work', 'table', 'crouch', 'sit', 'think', 'wave']) assert.ok(clips['m_' + c], c);
});

test('codes can be keyed in', () => {
  for (const b of beats.filter((b) => b.kind === 'code')) for (const it of b.items) {
    if (b.mode === 'morse') for (const ch of it.label.replace(/ /g, '')) assert.ok(MORSE[ch], `${b.id} ${ch}`);
    if (b.mode === 'patch') assert.match(it.label, /^[0-9A-F ]+$/);
  }
});

test('no usable explosive recipe or drug dosage', () => {
  const text = JSON.stringify(chapters);
  assert.doesNotMatch(text, /liquid oxygen.{0,80}sugar|sugar.{0,80}(liquid )?oxygen/i);
  assert.doesNotMatch(text, /\d+\s*(mg|milligrams?)\b/i);
  assert.doesNotMatch(text, /morphine/i);
});
