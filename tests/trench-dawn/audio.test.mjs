import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { SR, SOUND_NAMES, render, isLoop, variants } from '../../games/trench-dawn/js/synth.js';
import { LAYERS, LOOP, renderLayer } from '../../games/trench-dawn/js/music.js';
import { cuesFor, bedFor } from '../../games/trench-dawn/js/cues.js';
import { VOICES } from '../../games/trench-dawn/js/voices.js';
import { Watch } from '../../games/trench-dawn/js/sim.js';
import { Bot } from '../../games/trench-dawn/js/bot.js';
import { Link } from '../../games/trench-dawn/js/link.js';
import { quiet } from './helpers.mjs';

const dir = new URL('../../games/trench-dawn/', import.meta.url);
const level = b => { let s = 0, pk = 0, bad = 0; for (const v of b) { if (!Number.isFinite(v)) bad++; s += v * v; pk = Math.max(pk, Math.abs(v)); } return { rms: Math.sqrt(s / b.length), pk, bad }; };

test('every sound is finite, audible and unclipped', () => {
  for (const n of SOUND_NAMES) {
    const b = render(n, variants(n) - 1), { rms, pk, bad } = level(b);
    assert.ok(!bad && rms > 0.01 && pk <= 1.0001, `${n}: rms ${rms}, peak ${pk}`);
    if (isLoop(n)) assert.ok(b.length > SR * 0.5, n);
  }
});

test('the layers of the score share one loop length', () => {
  for (const k in LAYERS) {
    const b = renderLayer(k), { rms, pk, bad } = level(b);
    assert.ok(Math.abs(b.length / SR - LOOP) < 0.01, k);
    assert.ok(!bad && rms > 0.03 && pk <= 1.0001, k);
  }
});

test('what happens in a night only asks for sounds that exist', () => {
  const heard = new Set(), beds = new Set();
  const hear = w => {
    for (const e of w.events.splice(0)) for (const c of cuesFor(e, w)) {
      if (c.voice) assert.ok(VOICES[c.s.slice(2)] || c.s === 'v:moan', c.s);
      else assert.ok(SOUND_NAMES.includes(c.s), c.s);
      assert.ok(c.vol > 0 && c.vol <= 1.5 && (c.delay ?? 0) >= 0 && (c.x === undefined || Number.isFinite(c.x + c.z)), JSON.stringify(c));
      heard.add(c.s);
    }
  };
  for (const [i, kind] of ['own', 'foe', 'lure', 'none'].entries()) {
    const w = new Watch({ seed: 300 + i, kind }), b = new Bot(w, { skill: i % 2 ? 0.5 : 1 }), l = new Link(w);
    b.policy = 'go';
    for (let n = 0; !w.over; n++) {
      b.update(1 / 20); w.step(1 / 20); l.step(1 / 20); hear(w);
      if (n % 20 === 0) for (const [k, v] of Object.entries(bedFor(w))) {
        assert.ok(Number.isFinite(v) && v >= 0 && v <= 1.2, `${k}=${v}`);
        assert.ok(k === 'muffle' || k === 'heart' || (k.startsWith('m_') ? LAYERS[k.slice(2)] : isLoop(k)), k);
        if (v > 0.3) beds.add(k);
      }
    }
  }
  for (const s of ['rifle', 'bolt', 'boom', 'incoming', 'plop', 'flarePop', 'wade', 'v:help1', 'mud']) assert.ok(heard.has(s), s);
  for (const k of ['rain', 'm_dread', 'm_pulse', 'm_lament', 'm_dawn']) assert.ok(beds.has(k), k);
});

test('the respirator muffles the world', () => {
  const w = quiet(); assert.equal(bedFor(w).muffle, 0);
  w.cmd('mask'); assert.ok(bedFor(w).muffle > 0.4);
});

test('voice clips tile the recording and the shipped game stays small', () => {
  let end = 0;
  for (const [k, [at, len]] of Object.entries(VOICES)) { assert.ok(at >= end - 0.01 && len > 0.5 && len < 6, k); end = at + len; }
  const src = readFileSync(new URL('js/sim.js', dir), 'utf8');
  const named = [...src.matchAll(/voice: (?:[^,{]*\? '(\w+)' : )?'(\w+)'/g)].flatMap(m => m.slice(1)).filter(Boolean);
  assert.ok(named.length > 10);
  for (const id of named) assert.ok(VOICES[id], id);
  const size = u => readdirSync(u, { withFileTypes: true }).reduce((n, d) => n + (d.isDirectory() ? size(new URL(d.name + '/', u)) : statSync(new URL(d.name, u)).size), 0);
  assert.ok(size(dir) < 3e6);
});
