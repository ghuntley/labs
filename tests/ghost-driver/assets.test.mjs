import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import * as S from '../../games/ghost-driver/js/synth.js';
import * as M from '../../games/ghost-driver/js/models.js';
import * as Sc from '../../games/ghost-driver/js/scenery.js';
import { Cues, Narrator, loopsFor, scoreFor, SONG_FOR } from '../../games/ghost-driver/js/cues.js';
import { VOICE } from '../../games/ghost-driver/js/voice.js';
import { Game } from '../../games/ghost-driver/js/sim.js';
import { Autopilot } from '../../games/ghost-driver/js/pilot.js';
import { rng } from '../../games/ghost-driver/js/rules.js';

const dir = new URL('../../games/ghost-driver/', import.meta.url);

test('shipped assets stay small and every voice clip is inside the sprite', () => {
  const size = u => readdirSync(u, { withFileTypes: true }).reduce((n, d) => n + (d.isDirectory() ? size(new URL(d.name + '/', u)) : statSync(new URL(d.name, u)).size), 0);
  assert.ok(size(dir) < 2e6);
  const secs = statSync(new URL('assets/voice.mp3', dir)).size * 8 / 32000;
  const lines = JSON.parse(readFileSync(new URL('lines.json', import.meta.url)));
  for (const group of Object.values(lines)) for (const [k, v] of Object.entries(group)) assert.deepEqual(VOICE[k].map(c => c[2]), v, k);
  for (const [at, len] of Object.values(VOICE).flat()) assert.ok(at >= 0 && len > 0.3 && at + len <= secs + 0.5);
});

test('procedural models are finite and within budget', () => {
  const models = { hero: M.heroGeo(1), heroLow: M.heroGeo(0), wheel: M.wheelGeo(), heli: M.heliGeo(), rotor: M.rotorGeo(), barrier: M.barrierGeo(), spikes: M.spikesGeo(), fence: M.fenceGeo(30),
    palm: Sc.palmGeo(), cypress: Sc.cypressGeo(), pine: Sc.pineGeo(), bush: Sc.bushGeo(), rock: Sc.rockGeo(), stack: Sc.rockGeo(7, 2, 11), lamp: Sc.lampGeo(), pole: Sc.poleGeo(),
    post: Sc.postGeo(), chevron: Sc.chevronGeo(), house: Sc.houseGeo(), tower: Sc.towerGeo(), pier: Sc.pierGeo(), ferris: Sc.ferrisGeo(), light: Sc.lighthouseGeo() };
  for (let i = 0; i < 6; i++) models['civ' + i] = M.civGeo(i);
  for (const k in M.COP_LIGHTS) models[k] = M.copGeo(k);
  for (const [k, g] of Object.entries(models)) {
    const pos = g.attributes.position.array, n = pos.length / 3;
    assert.ok(n > 8, k);
    for (const a of ['position', 'normal', 'color']) assert.ok(g.attributes[a].array.every(Number.isFinite), `${k} ${a}`);
    assert.ok(g.index.array.every(i => i < n), k);
    assert.ok(g.index.count / 3 < 40000, `${k}: ${g.index.count / 3}`);
  }
  const b = models.hero.boundingBox;
  assert.ok(Math.abs(b.max.z - b.min.z - 4.5) < 0.3 && b.max.y < 1.3, 'hero keeps supercar proportions');
});

const check = (b, name) => { let peak = 0; for (const v of b) { assert.ok(Number.isFinite(v), name); peak = Math.max(peak, Math.abs(v)); } assert.ok(peak > 0.01 && peak <= 1.5, `${name} peak ${peak}`); };

test('effects and score render cleanly at 120 BPM', () => {
  for (const [k, f] of Object.entries(S.SFX)) check(f(), k);
  assert.equal(S.BPM, 120);
  for (const song of new Set(SONG_FOR)) assert.equal(S.SONGS[song].prog.length, S.BARS);
  for (const stem of S.STEMS) for (const ch of S.renderStem('coast', stem)) { assert.equal(ch.length, S.BARS * 2 * S.SR); check(ch, stem); }
});

test('every cue names a real sound and narration stays sparse', () => {
  for (const mode of ['solo', 'pack']) {
    const g = new Game({ seed: 4, mode, chapter: 2 }), a = new Autopilot({ feints: true }), cues = new Cues(rng(1)), nar = new Narrator(rng(2));
    let n = 0, lines = 0;
    g.emit('intro');
    for (let t = 0; t < 130; t += 1 / 30) {
      g.step(1 / 30, a.input(g, 1 / 30));
      const ev = g.events.splice(0);
      for (const c of cues.frame(g, ev, 1 / 30)) { assert.ok(S.SFX[c.name], c.name); assert.ok(c.gain >= 0 && c.rate > 0 && Math.abs(c.pan) <= 1); n++; }
      if (nar.frame(g, ev, 1 / 30)) lines++;
      for (const [k, [gain, rate]] of Object.entries(loopsFor(g))) assert.ok(S.LOOPS.includes(k) && gain >= 0 && rate > 0, k);
      assert.ok(S.SONGS[scoreFor(g).song]);
    }
    assert.ok(n > 50); assert.ok(lines > 3 && lines < 40, `${lines} lines`);
  }
  const src = readFileSync(new URL('js/cues.js', dir), 'utf8');
  for (const [, k] of src.matchAll(/say\('(\w+)'[,)]/g)) assert.ok(VOICE[k], k);
});
