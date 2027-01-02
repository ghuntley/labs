// node --test tests/dark-city/perform/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { harness, manifest, lineOf, ASSETS, THREE } from './harness.mjs';
import { loadSpeech, trackOf, sample, mouthFrame, curves, textTrack, NC, C_OPEN, C_SEAL, C_ROUND, C_WIDE, HZ, VISEMES } from '../../../games/dark-city/js/perform/speech.js';
import { rigOf, layVisemes, controls, lay } from '../../../games/dark-city/js/perform/rig.js';

const H = await harness(), rows = manifest(), chapters = [...new Set(rows.map(r => r.id.split('/')[0]))];
const finite = (f, what) => { for (const b of f.bones) assert.ok(b.quaternion.toArray().every(Number.isFinite) && b.position.toArray().every(Number.isFinite), `${what}: ${b.name}`); };

test('assets stay within 10 MB and are credited', () => {
  const size = d => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(new URL(e.name + '/', d)) : fs.statSync(new URL(e.name, d)).size), 0);
  assert.ok(size(ASSETS) < 10e6, `${(size(ASSETS) / 1e6).toFixed(2)} MB`);
  assert.ok(fs.existsSync(new URL('CREDITS.md', ASSETS)));
});

test('every voiced line has a track that fits its recording', async () => {
  let conf = 0, n = 0;
  for (const ch of chapters) {
    assert.ok(await loadSpeech(ch), ch);
    for (const r of rows.filter(r => r.id.startsWith(ch + '/'))) {
      const t = trackOf(r.key); assert.ok(t, r.id);
      assert.ok(Math.abs(t.dur - r.duration) < 0.2, `${r.id}: ${t.dur} against ${r.duration}`);
      assert.ok(t.segs.length > 0 && t.end <= t.dur + 0.1, r.id);
      assert.ok(t.mood, r.id);
      for (let i = 1; i < t.segs.length; i++) assert.ok(t.segs[i].t0 >= t.segs[i - 1].t1 - 1e-6, r.id);
      conf += t.conf; n++;
    }
  }
  assert.ok(conf / n > 0.85, `mean alignment confidence ${conf / n}`);
});

test('lips meet on M, B and P, round on OO, and never gape or chatter', async () => {
  await loadSpeech('limbo'); await loadSpeech('precinct');
  const m = mouthFrame(); let seals = 0, sum = 0, cnt = 0, peak = 0, flips = 0, secs = 0, rnd = [0, 0], wd = [0, 0];
  for (const r of rows.filter(r => /^(limbo|precinct)\//.test(r.id))) {
    const t = trackOf(r.key), c = curves(t);
    for (const g of t.segs) {
      sample(t, (g.t0 + g.t1) / 2 - 0.03, m);
      if (g.p === 'M' || g.p === 'B' || g.p === 'P') { assert.ok(m[C_SEAL] > 0.95 && m[C_OPEN] < 0.05, `${r.id} ${g.p} at ${g.t0}`); seals++; }
      if (g.p === 'UW' && g.s) { rnd[0] += m[C_ROUND] - m[C_WIDE]; rnd[1]++; }
      if (g.p === 'IY' && g.s) { wd[0] += m[C_WIDE] - m[C_ROUND]; wd[1]++; }
    }
    let dir = 0, ext = 0;
    for (let f = 0; f < c.n; f++) {
      const o = c.d[f * NC + C_OPEN]; assert.ok(Number.isFinite(o)); peak = Math.max(peak, o);
      if (o > 0.05) { sum += o; cnt++; }
      if (dir >= 0 && o > ext) { ext = o; dir = 1; } else if (dir <= 0 && o < ext) { ext = o; dir = -1; }
      else if (Math.abs(o - ext) > 0.08) { flips++; dir = -dir; ext = o; }
    }
    secs += t.dur;
    sample(t, t.dur + 1, m); assert.equal(m[C_OPEN], 0);
  }
  assert.ok(seals > 50);
  assert.ok(rnd[0] / rnd[1] > 0.3 && wd[0] / wd[1] > 0.2, 'rounded and spread vowels differ');
  assert.ok(peak < 1.3, `peak ${peak}`); assert.ok(sum / cnt > 0.2 && sum / cnt < 0.6, `mean ${sum / cnt}`);
  assert.ok(flips / secs < 9, `${flips / secs} reversals a second`);
});

test('a figure speaks its line from the track and falls back without one', async () => {
  await H.perform.load({ chapter: 'limbo' });
  const r = rows.find(r => r.id === 'limbo/warning.1'), t = trackOf(r.key), f = await H.make('schreber');
  const g = t.segs.find(g => g.p === 'B'), v = t.segs.find(g => g.p === 'AA' || g.p === 'AY');
  const S = f.kit.S;
  for (let x = 0; x < (v.t0 + v.t1) / 2; x += 1 / 60) f.update(1 / 60, { talk: 1, line: lineOf(r, x) });
  assert.ok(f.wOut[S.aa] > 0.2, 'open on a vowel');
  for (let x = (v.t0 + v.t1) / 2; x <= (g.t0 + g.t1) / 2; x += 1 / 60) f.update(1 / 60, { talk: 1, line: lineOf(r, x) });
  assert.ok(f.wOut[S.aa] < 0.05, 'shut on B');
  H.run(f, { line: lineOf(r, 0.5, { inner: true }) }, 0.5); assert.ok(f.mouth.open < 0.05, 'thoughts are silent');
  H.run(f, { talk: 1, lips: { open: 1, round: 0, wide: 0, stress: 0 }, line: lineOf(r, 0.5, { key: 'unknown' }) }, 0.6); assert.ok(f.wOut[S.aa] > 0.4, 'live fallback');
  const tt = textTrack('x', 'Maybe we should go home.', 2, 'calm'); assert.ok(tt.segs.some(s => s.p === 'M') && tt.beats.length);
  f.dispose();
});

test('visemes and controls reach both old and new heads', () => {
  const kit = names => ({ shapes: names, S: Object.fromEntries(names.map((n, i) => [n, i])) });
  const vis = new Float32Array(NC); vis[VISEMES.indexOf('O')] = 1;
  const old = kit(['blink', 'aa', 'oh', 'oo', 'ee', 'ff', 'jaw', 'press', 'smileL', 'smileR', 'frown', 'sneer', 'sneerL', 'squint', 'browUpL', 'browUpR']);
  let O = new Float32Array(old.shapes.length); layVisemes(rigOf(old), vis, O); assert.ok(O[old.S.oh] > 0.5);
  lay(rigOf(old), controls({ frownL: 1, sneerL: 0.5, flare: 1, cheek: 0.5 }), O); assert.ok(O[old.S.frown] === 0.5 && O[old.S.sneerL] === 0.5 && O.every(Number.isFinite));
  const neu = kit([...VISEMES, 'frown', 'frownL', 'frownR', 'flare']);
  O = new Float32Array(neu.shapes.length); layVisemes(rigOf(neu), vis, O); assert.ok(O[neu.S.O] > 0.5 && rigOf(neu).full);
  lay(rigOf(neu), controls({ frownL: 1, flare: 0.5 }), O); assert.ok(O[neu.S.frownL] === 1 && O[neu.S.frown] === 0 && O[neu.S.flare] === 0.5);
  const none = kit(['jaw']); lay(rigOf(none), controls({ smile: 1 }), new Float32Array(1));
});

test('touch puts hands where they are told and seats bodies at the stated height', async () => {
  const W = await H.set([[10, 0.1, 10, 0, -0.05, 0], [0.5, 0.6, 0.5, 0, 0.3, 0], [1.2, 0.04, 0.7, 0, 0.88, 0.7]]);
  const r = await W.put('john', [0, 0, 0], 0, { pose: 'sit', touch: { seat: 'auto', hands: 'table' } });
  W.step(1); finite(r.fig, 'seated');
  const hip = r.fig.bone('hips').y; assert.ok(hip > 0.62 && hip < 0.82, `hips at ${hip}`);
  for (const h of ['handL', 'handR']) { const p = r.fig.bone(h); assert.ok(Math.abs(p.y - 0.91) < 0.05 && p.z > 0.33, `${h} at ${p.toArray()}`); }
  r.base.touch = { seat: 0.6, R: [-0.2, 1.2, 0.4] }; W.step(1);
  assert.ok(r.fig.bone('handR').distanceTo(new THREE.Vector3(-0.2, 1.2, 0.4)) < 0.04);
  r.base.touch = 'off'; W.step(1.5); assert.ok(r.fig.bone('hips').y < 0.62, 'lets go');
  W.done();
  const X = await H.set();
  const a = await X.put('john', [0, 0, 0], 0, { touch: { R: 'emma:shoulder' } }), b = await X.put('emma', [0, 0, 0.6], Math.PI);
  X.step(1); finite(a.fig, 'partner');
  assert.ok(Math.min(a.fig.bone('handR').distanceTo(b.fig.bone('upperArmL')), a.fig.bone('handR').distanceTo(b.fig.bone('upperArmR'))) < 0.15);
  X.done();
});
