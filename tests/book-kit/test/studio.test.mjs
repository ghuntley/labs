import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as C from '../tools/studio/shared/camera.mjs';
import { measure, diff, flags, summarise, outliers } from '../tools/studio/lib/metrics.mjs';
import { parseArgs, parseSize, autoJobs, packFns, fnSource, hash } from '../tools/studio/lib/util.mjs';
import { normalise, select, viewportFor, shotKey, adapterMeta, resolveTarget } from '../tools/studio/lib/shots.mjs';
import { choosePairs } from '../tools/studio/lib/sheet.mjs';
import { headerSize, blank, blit } from '../tools/studio/lib/image.mjs';
import { serve } from '../tools/studio/lib/server.mjs';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
function image(w, h, f) { const data = new Uint8Array(w * h * 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(f(x, y), (y * w + x) * 3); return { width: w, height: h, data }; }
let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// Blocks of varied tone with fine texture: stands in for a detailed frame.
const blocks = Array.from({ length: 400 }, () => [rnd() * 200, rnd() * 60]);
const scene = (w = 480, h = 270) => image(w, h, (x, y) => { const [v, c] = blocks[(Math.floor(x / 24) + Math.floor(y / 24) * 20) % 400]; const n = ((x * 7 + y * 13) % 11) * 3; return [v + c + n, v + n + 10, v + 20 + n].map(q => Math.min(255, q)); });
function blur(img, r = 3) {
  const { width: w, height: h, data } = img, out = new Uint8Array(data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let s = 0, n = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = Math.min(w - 1, Math.max(0, x + i)), Y = Math.min(h - 1, Math.max(0, y + j)); s += data[(Y * w + X) * 3 + c]; n++; } out[(y * w + x) * 3 + c] = s / n; }
  return { width: w, height: h, data: out };
}
const names = (m, o) => flags(m, o).map(f => f.flag);

test('arguments', () => {
  const o = parseArgs(['a', '--tier', 'low', '--force', '--per-sheet=4', '--no-stats', 'b'], { flags: ['stats'] });
  assert.deepEqual(o, { _: ['a', 'b'], tier: 'low', force: true, perSheet: '4', stats: false });
  assert.deepEqual(parseSize('640x360'), [640, 360]);
  assert.throws(() => parseSize('big'));
});

test('parallelism respects memory', () => {
  const G = 2 ** 30;
  assert.equal(autoJobs({ tier: 'high', mem: { avail: 4 * G }, cores: 4 }), 1);
  const n = autoJobs({ tier: 'high', pixels: 2e6, mem: { avail: 14 * G }, cores: 4 });
  assert.ok(n >= 1 && n <= 2);
  assert.ok(autoJobs({ tier: 'min', pixels: 1e5, mem: { avail: 14 * G }, cores: 4 }) >= 2);
});

test('functions survive the trip into the page', () => {
  const o = { a(x) { return x + 1; }, async b(x) { return x; }, c: x => x * 2 };
  for (const k of Object.keys(o)) assert.equal(typeof (0, eval)(`(${fnSource(o[k])})`), 'function');
  assert.equal((0, eval)(`(${packFns(o).a.__fn})`)(1), 2);
});

test('cameras', () => {
  const hero = { id: 'ann', pos: [0, 0, 0], yaw: 0, hero: true }, bob = { id: 'bob', pos: [2, 0, 0], yaw: -Math.PI / 2, speaking: true };
  const env = { dur: 2, actor: w => C.pickActor([hero, bob], w), game: () => ({ pos: [0, 2, 10], look: [0, 1, 0], fov: 50 }) };
  assert.equal(C.pickActor([hero, bob], 'speaker').id, 'bob');
  assert.equal(C.pickActor([hero, bob], 'hero').id, 'ann');
  const fixed = C.makeCamera({ pos: [0, 1, 5], look: [0, 1, 0] }, env)(0);
  near(fixed.focus, 5); assert.equal(fixed.fov, 45);
  const face = C.makeCamera({ face: 'ann', angle: 0 }, env)(0);
  near(face.pos[0], 0); assert.ok(face.pos[2] > 0.4 && face.pos[2] < 1.5); assert.ok(Math.abs(face.look[1] - 1.6) < 0.1);
  const side = C.makeCamera({ face: 'bob', angle: 0 }, env)(0);
  assert.ok(side.pos[0] < 2, 'camera stands in front of bob');
  const orbit = C.makeCamera({ orbit: 'ann', angle: [0, 90], dist: 4, ease: 'linear' }, env);
  near(orbit(0).pos[2], 4); near(orbit(2).pos[0], 4);
  const path = C.makeCamera({ path: [{ t: 0, pos: [0, 0, 0], look: [0, 0, -1], fov: 40 }, { t: 1, pos: [1, 0, 0], look: [0, 0, -1] }, { t: 2, pos: [2, 0, 0], look: [0, 0, -1], fov: 60 }] }, env);
  near(path(1).pos[0], 1, 1e-6); near(path(2).fov, 60);
  const two = C.makeCamera({ two: ['ann', 'bob'] }, env)(0); near(two.pos[0], 1, 1e-6); assert.ok(Math.abs(two.pos[2]) > 2);
  near(C.makeCamera({ game: true, push: 0.5, zoom: 2 }, env)(0).fov, 25);
  near(C.makeCamera({ pos: { keys: [[0, [0, 0, 0]], [2, [2, 0, 0]]] }, look: [0, 0, 1] }, env)(1).pos[0], 1);
  const boxed = C.makeCamera({ orbit: 'ann', angle: 0, dist: 10 }, { ...env, clamp: (a, b) => C.mix(a, b, 0.5) })(0); near(boxed.pos[2], 5);
  assert.throws(() => C.makeCamera({ face: 'zed' }, env)(0), /no actor/);
});

test('speed ramps map clip time to game time', () => {
  const m = C.timeMap(C.makeSpeed([[0, 1], [1, 1], [1.0001, 0.5]]), 120, 60);
  near(m[60], 1, 1e-3); near(m[120], 1.5, 1e-2);
  near(C.clipTime(m, 1.25, 60), 1.5, 1e-2);
});

test('shot lists', () => {
  const s = normalise({ defaults: { at: 1, opts: { a: 1 } }, shots: [{ id: 'x', opts: { b: 2 }, cam: { face: 'hero' } }, { id: 'y1', device: 'phone', motion: true }] });
  assert.deepEqual(s[0].opts, { a: 1, b: 2 }); assert.ok(s[0].tags.includes('face')); assert.equal(s[1].motion.frames, 6);
  assert.equal(select(s, { only: ['y*'] }).length, 1); assert.equal(select(s, { tag: ['face'] })[0].id, 'x');
  assert.equal(viewportFor(s[1]).touch, true); assert.equal(viewportFor(s[0], { size: [100, 50], scale: 0.5 }).w, 50);
  assert.equal(shotKey(s[0]), shotKey({ ...s[0], label: 'other' })); assert.notEqual(shotKey(s[0]), shotKey({ ...s[0], at: 2 }));
  assert.throws(() => normalise({ shots: [{ id: 'a' }, { id: 'a' }] }), /duplicate/);
  assert.throws(() => normalise({ shots: [{ id: 'a/b' }] }));
  assert.equal(hash({ a: 1, b: 2 }), hash({ b: 2, a: 1 }));
});

test('bundled adapters parse and match their shot lists', async () => {
  const dir = new URL('../tools/studio/adapters/', import.meta.url).pathname;
  for (const d of fs.readdirSync(dir)) {
    const meta = adapterMeta(path.join(dir, d, 'adapter.mjs'));
    if (d === '_template') { assert.equal(meta.slug, '__SLUG__'); continue; }
    assert.equal(meta.slug, d);
    const f = path.join(dir, d, 'shots.json');
    if (fs.existsSync(f)) { const t = await resolveTarget(f, '/nonexistent'); assert.equal(t.slug, d); assert.ok(normalise(t.doc).length >= 4); }
  }
});

test('metrics flag broken and weak frames', () => {
  assert.deepEqual(names(measure(blank(320, 180))), ['black']);
  assert.ok(names(measure(blank(320, 180, [255, 255, 255]))).includes('blown'));
  assert.ok(names(measure(blank(320, 180, [90, 90, 90]))).includes('empty'));
  const good = scene(), m = measure(good);
  assert.ok(m.sharpness > 0.6, `sharpness ${m.sharpness}`); assert.ok(m.detail > 0.2);
  assert.ok(!names(m).some(f => ['blurry', 'low-detail', 'too-dark', 'washed-out'].includes(f)), names(m).join());
  const soft = measure(blur(good)); assert.ok(names(soft).includes('blurry'), `soft ${soft.sharpness}`);
  const map = f => ({ ...good, data: good.data.map(f) });
  const dark = measure(map(v => v * 0.12)); assert.ok(names(dark).includes('too-dark')); assert.ok(!names(dark, { expect: ['dark'] }).includes('too-dark'));
  assert.ok(names(measure(map(v => 90 + v * 0.5))).includes('washed-out'));
  assert.ok(names(measure(map((v, i) => (i % 3 === 0 ? 120 + v / 2 : v * 0.3)))).includes('oversaturated'));
  const same = { ...m, diff: diff(good, good) }; assert.equal(same.diff.ssim, 1); assert.ok(names(same).includes('unchanged'));
  assert.ok(!names({ ...m, diff: diff(good, blur(good)) }).includes('unchanged'));
  assert.ok(names(m, { tier: 'low', cost: { mainCalls: 500, mainTris: 10 } }).includes('over-budget'));
});

test('summary and outliers', () => {
  const m = measure(scene(240, 135));
  const rows = Array.from({ length: 10 }, (_, i) => ({ ...m, id: 's' + i, flags: [], cost: { calls: 100 + i } }));
  rows[3].cost.calls = 900; outliers(rows);
  assert.equal(rows[3].flags[0].flag, 'outlier'); assert.equal(rows[0].flags.length, 0);
  const s = summarise(rows); assert.equal(s.shots, 10); assert.equal(s.cost.calls.max, 900); assert.equal(s.flags.outlier, 1);
});

test('deliverable picks', () => {
  const pairs = Array.from({ length: 10 }, (_, i) => ({ id: 'p' + i, aspect: i === 9 ? 0.5 : 1.78, tags: [i < 5 ? 'a' : 'b'], m: { diff: { ssim: 0.5 + i * 0.01, mae: 10 }, luma: { p50: i * 20 } } }));
  const got = choosePairs(pairs, 6); assert.equal(got.length, 6); assert.ok(got.some(p => p.tags[0] === 'b')); assert.ok(!got.some(p => p.id === 'p9'));
  pairs[7].pick = 1; pairs[2].pick = 2; assert.deepEqual(choosePairs(pairs).map(p => p.id), ['p7', 'p2']);
});

test('image helpers and server', async () => {
  const a = blank(4, 4), b = blank(2, 2, [9, 9, 9]); blit(a, b, 1, 1); assert.equal(a.data[(1 * 4 + 1) * 3], 9); assert.equal(headerSize(Buffer.alloc(4)), null);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'));
  fs.mkdirSync(path.join(root, 'games/g'), { recursive: true }); fs.writeFileSync(path.join(root, 'games/g/index.html'), 'hello world');
  const s = await serve({ root });
  try {
    assert.equal(await (await fetch(s.origin + '/games/g/')).text(), 'hello world');
    assert.equal(await (await fetch(s.origin + '/games/g/index.html', { headers: { range: 'bytes=6-' } })).text(), 'world');
    assert.equal((await fetch(s.origin + '/games/..%2f..%2fetc/passwd')).status, 404);
    assert.equal((await fetch(s.origin + '/__studio/page/runtime.mjs')).status, 200);
    let got; const k = s.sink(b => { got = b.toString(); }); await fetch(s.origin + k.url, { method: 'POST', body: 'xyz' }); assert.equal(got, 'xyz');
  } finally { await s.close(); fs.rmSync(root, { recursive: true }); }
});

test('loop log, verdict and ranking', async () => {
  const { verdict, patchLog, priorLoops, rank, nextArea, areaOf } = await import('../tools/studio/lib/loops.mjs');
  const mk = gains => ({ game: 'g', loops: gains.map((gain, i) => ({ n: i + 1, gain, problem: 'p' + i, fix: 'f' })) });
  assert.equal(verdict(mk(Array(19).fill('small'))).state, 'continue');
  assert.equal(verdict(mk(Array(20).fill('small'))).state, 'diminishing');
  assert.equal(verdict(mk([...Array(19).fill('small'), 'medium'])).state, 'continue');
  assert.equal(verdict(mk(Array(100).fill('large'))).state, 'done');
  const h = mk(['large', 'small']); h.loops[1].reverted = true; assert.equal(verdict(h).count, 1);
  let md = patchLog('# Mine\n\n1. did a thing\n2. did another\n', h, h.loops[0]);
  assert.equal(priorLoops('# Mine\n\n1. did a thing\n2. did another\n'), 2); assert.equal(priorLoops(md), 0);
  md += '\nhand note\n'; h.loops[0].deployed = 'abc'; h.loops[0].fix = 'costs $& money';
  md = patchLog(md, h, h.loops[0]);
  assert.equal(md.match(/<!-- loop 1 -->/g).length, 1); assert.match(md, /hand note/); assert.match(md, /`abc`/); assert.match(md, /\$& money/); assert.match(md, /did another/);
  const m = measure(scene(240, 135));
  const rows = [{ ...m, id: 'ok', flags: [] }, { ...m, id: 'bad', detail: 0.02, sharpness: 0.4, flags: [] }, { id: 'dead', failed: 'x' }];
  assert.deepEqual(rank(rows).map(r => r.id), ['dead', 'bad', 'ok']);
  assert.equal(rank(rows.slice(0, 2), { marks: { ok: { note: 'ugly hands', weight: 9 } } })[0].id, 'ok');
  assert.equal(areaOf({ tags: ['interior', 'explore'] }), 'places'); assert.equal(areaOf({ tags: ['face'] }), 'characters');
  const hist = { loops: Array.from({ length: 6 }, (_, i) => ({ n: i + 1, areas: ['places'] })) };
  assert.equal(nextArea(hist, [{ area: 'places', score: 1 }, { area: 'characters', score: 1 }]).area, 'characters');
});
