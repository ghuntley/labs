import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../../games/music-tycoon/js/data.js';
import { compose, fxSet } from '../../games/music-tycoon/js/compose.js';
import { renderScore, renderSong, beatMap } from '../../games/music-tycoon/js/mixer.js';
import * as S from '../../games/music-tycoon/js/synth.js';
import { SFX, renderSfx } from '../../games/music-tycoon/js/sfx.js';

const ALL = 2 ** D.GEAR.length - 1;

test('every genre and theme composes a playable, repeatable score', () => {
  D.GENRES.forEach((G, g) => D.THEMES.forEach((_, t) => {
    const d = { g, t, g2: t % 3 ? -1 : (g + 5) % 14, seed: g * 100 + t, score: 20 + (t * 3) % 80, era: t % 6, mix: (t * 37) & 255, fx: t % 2 ? ALL : (t * 2654435761) & ALL };
    const c = compose(d);
    assert.ok(c.dur > 15 && c.dur < 40, `${G.id} lasts ${c.dur}`);
    assert.ok(c.tracks.some(x => x.lead) && c.tracks.some(x => x.name === 'drums'));
    for (const tr of c.tracks) {
      assert.ok(tr.lead ? S.LEAD_NAMES.includes(tr.inst) : tr.inst === 'kit' || S.INSTRUMENTS[tr.inst], tr.inst);
      for (const n of tr.notes) {
        assert.ok(n.t >= 0 && n.t < c.dur + 0.5 && n.d > 0 && n.v > 0);
        if (tr.inst === 'kit') assert.ok(S.DRUMS[n.m], n.m); else assert.ok(Number.isInteger(n.m) && n.m > 20 && n.m < 110, `${G.id} ${tr.name} ${n.m}`);
      }
    }
    if (t === 3) assert.deepEqual(compose(d), c);
  }));
});

test('choices are audible in the score', () => {
  const base = { g: 1, t: 0, seed: 8, score: 80, era: 2, mix: 0, fx: 0 };
  const bit = id => 2 ** D.GEAR.indexOf(D.researchIndex(id));
  assert.ok(fxSet(bit('strings')).has('strings'));
  assert.ok(compose({ ...base, fx: bit('strings') }).tracks.some(t => t.inst === 'strings'));
  assert.ok(compose({ ...base, fx: bit('horns') }).tracks.some(t => t.name === 'horns'));
  assert.ok(compose({ ...base, fx: bit('sidechain') }).mix.pump > 0);
  assert.ok(compose({ ...base, mix: 255 }).tracks.length > compose(base).tracks.length);
  assert.notDeepEqual(compose({ ...base, seed: 9 }).tracks, compose(base).tracks);
  const avg = t => { let s = 0; for (let i = 0; i < 20; i++) s += compose({ ...base, t, seed: i }).bpm; return s / 20; };
  assert.ok(avg(3) > avg(1), 'rebellion is faster than heartbreak');
});

test('plucked strings are in tune', () => {
  const x = S.sample('clean', 57), f = S.hz(57);
  let best = 0, lagBest = 0;
  for (let lag = Math.floor(S.SR / f * 0.9); lag < S.SR / f * 1.1; lag++) { let c = 0; for (let i = 2000; i < 6000; i++) c += x[i] * x[i + lag]; if (c > best) { best = c; lagBest = lag; } }
  assert.ok(Math.abs(S.SR / lagBest - f) / f < 0.015, String(S.SR / lagBest));
});

test('rendered audio is finite, loud enough and never clips', () => {
  for (const g of [0, 4, 12, 13]) {
    const score = compose({ g, t: g, seed: 2, era: 3, score: g === 4 ? 30 : 85 }, { form: [['v', 1], ['c', 2]] });
    const out = renderScore(score, { stems: g === 0 });
    assert.equal(out.stems.length, g === 0 ? 3 : 1);
    let e = 0, pk = 0;
    for (let i = 0; i < out.length; i++) { let v = 0; for (const s of out.stems) v += s[0][i]; assert.ok(Number.isFinite(v)); e += v * v; pk = Math.max(pk, Math.abs(v)); }
    const rms = Math.sqrt(e / out.length);
    assert.ok(rms > 0.05 && rms < 0.4, 'rms ' + rms); assert.ok(pk <= 1, 'peak ' + pk);
    const m = beatMap(score); assert.ok(m.chorus > 0 && m.kick.length);
  }
  assert.ok(renderSong({ g: 2, t: 1, seed: 1 }, { form: [['c', 1]], loop: false }).length > 0);
});

test('every lead voice and sound effect renders', () => {
  for (const l of S.LEAD_NAMES) { const b = S.leadLine(l, [{ t: 0, d: 0.3, m: 60 }, { t: 0.3, d: 0.3, m: 64 }], 0.8); assert.ok(b.some(v => Math.abs(v) > 0.05) && b.every(Number.isFinite), l); }
  for (const k in SFX) { const b = renderSfx(k); assert.ok(b.length > 100 && b.every(v => Number.isFinite(v) && Math.abs(v) <= 1), k); }
});
