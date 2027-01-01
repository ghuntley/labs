// Drives the shipped WebAssembly build through the same host code the page uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { Duel, unpack, bit, ACT } from '../../games/golem-duel/js/core.js';
import { shapeStick } from '../../games/golem-duel/js/input.js';
import { Feed, parseZones, parseHeard, encode, rankable } from '../../games/golem-duel/js/wire.js';
import { RULES, EVENTS, MOVES } from '../../games/golem-duel/js/tuning.js';
import { validState } from '../../services/realtime/golem-duel.mjs';

const root = new URL('../../games/golem-duel/', import.meta.url).pathname;
const module = await WebAssembly.compile(await unpack(new Uint8Array(readFileSync(join(root, 'game.wasm')))));
const duel = (seed = 1) => new Duel(module, { seed, level: 0 });
const run = (d, k, ...input) => { for (let i = 0; i < k; i++) d.step(...input); return d.read(); };
const until = (d, f, max = 6000) => { for (let i = 0; i < max; i++) { d.step(); if (f(d.read())) return i; } assert.fail('timed out'); };
const tap = (d, a, x = 0, y = 0) => { d.step(bit('stick') | bit(a), 0, 0, x, y); return d.read(); };

test('actions, assets and sounds line up with the host', () => {
  const d = duel();
  assert.deepEqual(d.game.about.actions.map((a) => a.name), Object.keys(ACT).map((k) => k.replace(/[A-Z]/, (c) => `_${c.toLowerCase()}`)));
  const files = d.game.wants();
  assert.ok(files.length > 30);
  for (const f of files) assert.ok(existsSync(join(root, 'assets', f.path)), f.path);
  const sounds = d.game.sounds.filter((s) => s.file);
  assert.ok(sounds.length >= 30);
  for (const s of sounds) assert.ok(existsSync(join(root, 'assets', s.file)), s.file);
  assert.equal(d.n.health_max, RULES.health); assert.equal(d.n.pips, RULES.pips);
});

test('the hosted menu ignores stray input and only starts on command', () => {
  const d = duel();
  assert.equal(run(d, 30, bit('roll') | bit('strike') | bit('ahead')).state, 'menu');
  assert.equal(d.tell('begin').state, 'playing');
  d.tell('menu');
  assert.equal(d.n.state, 'menu');
});

test('stick, roll, strike and look answer on the next step', () => {
  const d = duel();
  d.tell('begin', 'place 0 6 0 -6 9');
  const z = d.n.kz;
  assert.ok(run(d, 10, bit('stick'), 0, 0, 0, 1).kz < z - 0.5, 'forward');
  const x = d.n.kx;
  assert.ok(run(d, 10, bit('stick'), 0, 0, 1, 0).kx > x + 0.5, 'right');
  assert.equal(tap(d, 'roll', 1, 0).act, 'roll');
  run(d, 45);
  assert.equal(tap(d, 'strike').act, 'strike');
  run(d, 45);
  const cam = d.n.cam;
  assert.ok(run(d, 5, 0, 0.05, 0).cam < cam - 0.2, 'looking right turns right');
  assert.deepEqual(shapeStick(0.05, 0.05), [0, 0]);
  const [sx, sy] = shapeStick(3, 4);
  assert.ok(Math.abs(Math.hypot(sx, sy) - 1) < 1e-9);
});

test('a danger mark shows for 0.7 s and standing in it costs a pip', () => {
  const d = duel();
  d.tell('begin', 'place 0 2 0 -3 0.1', 'force 0');
  until(d, (n) => n.zones !== '-');
  const [z] = parseZones(d.n.zones);
  assert.equal(z.form, 'disc'); assert.equal(z.move, 'slam');
  const steps = until(d, (n) => n.pips < 4);
  assert.ok(Math.abs(steps + 1 - RULES.dangerSec * 60) <= 1, `${steps}`);
  assert.ok(d.n.hurt > 0.5);
  const kinds = new Feed().take(d.n.feed).map((e) => e.kind);
  for (const k of ['windup', 'lock', 'slam', 'hurt']) assert.ok(kinds.includes(k), k);
});

test('a full duel is winnable, deterministic and valid on the wire', () => {
  const play = (seed, check) => {
    const d = duel(seed), feed = new Feed(), seen = new Set(), heard = new Set();
    let prev = null, phases = new Set();
    d.tell('auto 1', 'begin');
    for (let i = 0; i < 60 * 150; i++) {
      const h = d.step();
      if (check) for (const s of parseHeard(h)) heard.add(s.name);
      if (i % 6) continue;
      const n = d.read();
      if (check) {
        for (const e of feed.take(n.feed)) { assert.ok(EVENTS.includes(e.kind)); seen.add(e.kind); }
        const s = encode(n, 1);
        assert.ok(validState(s, prev), JSON.stringify([prev, s]));
        prev = s; phases.add(n.phase);
      }
      if (n.state !== 'playing') break;
    }
    return { n: d.read(), seen, heard, phases, d };
  };
  const a = play(5, true);
  assert.equal(a.n.state, 'won');
  assert.ok(rankable(a.n.ms));
  assert.deepEqual([...a.phases], [1, 2]);
  for (const k of ['roar', 'roll', 'hit', 'shift', 'kill']) assert.ok(a.seen.has(k), k);
  for (const k of ['music_battle', 'music_fury', 'warn', 'roll', 'kill']) assert.ok(a.heard.has(k), k);
  assert.equal(play(5, false).n.ms, a.n.ms);
  until(a.d, (n) => n.panel, 600);
  a.d.tell('begin');
  assert.ok(validState(encode(a.d.n, 2), encode(a.n, 1)));
});

test('every attack can be staged and a loss names its cause', () => {
  const d = duel(2);
  MOVES.forEach((m, i) => {
    d.tell('again 2', 'fury 700', 'place 0 3 0 -3 0.1', `force ${i}`, 'pips 1');
    until(d, (n) => n.state === 'lost', 900);
    assert.equal(d.n.killed_by, m);
    assert.ok(validState(encode(d.n, 1)));
  });
});

test('the export is small, static and self-contained', () => {
  let total = 0;
  const walk = (dir) => readdirSync(dir).forEach((f) => {
    const p = join(dir, f), s = statSync(p);
    if (s.isDirectory()) return walk(p);
    total += s.size;
    assert.doesNotMatch(f, /\.(exe|so|dylib|dll|node|sh|blood|mjs)$/);
    if (/\.(js|html|css)$/.test(f)) {
      const src = readFileSync(p, 'utf8');
      assert.doesNotMatch(src, /serviceWorker|indexedDB|localStorage|sessionStorage|document\.cookie|\beval\(|new Function|importScripts/, p);
      if (f.endsWith('.js') || f.endsWith('.css')) assert.doesNotMatch(src, /https?:\/\/(?!www\.w3\.org)/, p);
    }
  });
  walk(root);
  assert.ok(total < 25e6, `${total} bytes`);
});
