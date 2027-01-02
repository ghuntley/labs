import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpack } from '../../../games/trainspotting/js/gfx/assets.js';
import { readRig, readHead, resolve, blend, fromLegacy, cards, groomed, positions } from '../../../games/trainspotting/js/cast/look/rig.js';
import { readGuides, grow, faceGuides } from '../../../games/trainspotting/js/cast/look/fibres.js';
import { M } from '../../../games/trainspotting/js/cast/move/tuning.js';
import { LOOK } from '../../../games/trainspotting/js/cast/look/tuning.js';
import { CORE, EXTRA, CHANNELS } from '../../../games/trainspotting/js/cast/channels.js';

const A = new URL('../../../games/trainspotting/assets/cast/', import.meta.url);
const load = f => { const b = gunzipSync(readFileSync(new URL(f, A))); return unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const R = readRig(await load('look/rig.bin'));
const ids = readdirSync(new URL('look/', A)).filter(f => f.endsWith('.bin') && !f.endsWith('_s.bin') && f !== 'rig.bin').map(f => f.slice(0, -4));
const heads = Object.fromEntries(await Promise.all(ids.map(async id => [id, readHead(R, await load(`look/${id}.bin`))])));

function pose(H, W, gaze) {
  const w = resolve(H, W, gaze, new Float32Array(H.list.length)), D = new Float32Array(R.n * 3), E = new Float32Array(R.n * 3);
  blend(H, w, D, E); return { w, D, E, at: n => w[H.index[n]] };
}
// points of the template near a place
const near = (x, y, z, r) => { const o = []; for (let i = 0; i < R.n; i++) if (Math.hypot(R.tmpl[i * 3] - x, R.tmpl[i * 3 + 1] - y, R.tmpl[i * 3 + 2] - z) < r) o.push(i); return o; };
const mean = (D, ids, k) => ids.reduce((s, i) => s + D[i * 3 + k], 0) / ids.length;
const skinPts = new Set(R.skin.src);

test('the rig is whole at every level of detail', () => {
  for (const p of [R.skin, R.mouth]) {
    assert.ok(p.src.every(i => i < R.n));
    p.lods.forEach((I, l) => { assert.ok(I.length > 300 && I.every(i => i < p.count[l])); if (l) assert.ok(I.length < p.lods[l - 1].length); });
    for (let l = 0; l < 3; l++) for (let i = 0; i < p.count[l]; i++) assert.ok(p.src[i] < R.need[l]);
  }
  assert.ok(R.skin.lods[0].length / 3 > 10000, 'a dense head');
  for (const n of CHANNELS) if (!n.startsWith('eyeBlink')) assert.ok(R.shapes[n], n);
  assert.ok(R.combos.length >= 6);
});

test('movements go the right way', () => {
  const H = heads[ids[0]], chin = near(0, 0.195, 0.125, 0.012).filter(i => skinPts.has(i));
  const cornerL = near(0.025, 0.231, 0.117, 0.006).filter(i => skinPts.has(i)), cornerR = near(-0.025, 0.231, 0.117, 0.006).filter(i => skinPts.has(i));
  const browL = near(0.04, 0.32, 0.115, 0.01);
  const jaw = mean(pose(H, { jawOpen: 1 }).D, chin, 1); assert.ok(jaw < -0.025 && jaw > -0.06, `chin drops ${jaw}`);
  const sm = pose(H, { mouthSmileL: 1 }).D; assert.ok(mean(sm, cornerL, 1) > 0.002 && Math.abs(mean(sm, cornerR, 1)) < 0.0005);
  assert.ok(mean(pose(H, { mouthFrownR: 1 }).D, cornerR, 1) < -0.001);
  assert.ok(mean(pose(H, { browDownL: 1 }).D, browL, 1) < -0.001 && mean(pose(H, { browOuterUpL: 1 }).D, browL, 1) > 0.001);
  if (H.has.jawLeft) assert.ok(mean(pose(H, { jawLeft: 1 }).D, chin, 0) > 0.002);
});

test('lips seal over an open jaw, and corrections join in', () => {
  const H = heads[ids[0]], lip = near(0, 0.228, 0.13, 0.005).filter(i => skinPts.has(i) && pose1(H, i) < -0.02);
  assert.ok(lip.length);
  const open = mean(pose(H, { jawOpen: 0.4 }).D, lip, 1), shut = mean(pose(H, { jawOpen: 0.4, mouthClose: 1 }).D, lip, 1);
  assert.ok(Math.abs(shut) < Math.abs(open) * 0.6, `${open} ${shut}`);
  assert.equal(pose(H, { mouthClose: 1 }).at('mouthClose'), 0);
  const c = pose(H, { jawOpen: 0.5, mouthSmileL: 0.8 }); assert.ok(Math.abs(c.at('jaw_smileL') - 0.4) < 1e-6);
});
function pose1(H, i) { const S = H.list[H.index.jawOpen], j = S.i.indexOf(i); return j < 0 ? 0 : S.d[j * 3 + 1]; }

test('a blink overrides whatever else the lids do', () => {
  const H = heads[ids[0]], p = pose(H, { eyeBlinkL: 1, eyeWideL: 1, eyeSquintL: 1, eyeWideR: 1 }, [0, 0.3]);
  assert.equal(p.at('eyeBlinkL'), 1); assert.ok(pose(H, { eyeBlinkL: M.lidRest }).at('eyeBlinkL') < 0.06, 'lids rest nearly open');
  assert.equal(p.at('eyeWideL'), 0); assert.equal(p.at('eyeSquintL'), 0); assert.equal(p.at('eyeWideR'), 1);
  if (H.has.eyeLookDownR) { assert.equal(p.at('eyeLookDownL'), 0); assert.ok(p.at('eyeLookDownR') > 0.8); }
});

test('older expressions carry over', () => {
  const W = fromLegacy({ blink: 0.12, talk: 0.5, smile: 0.5 }, {});
  assert.ok(W.eyeBlinkL < 1e-6 && W.jawOpen > 0.1 && W.mouthSmileL > 0.3);
  assert.equal(fromLegacy({ blink: 1 }, {}).eyeBlinkR, 1);
});

test('many movements at once stay finite and quick', () => {
  const H = heads[ids[0]], W = Object.fromEntries(CHANNELS.slice(0, 30).map(n => [n, 0.3]));
  const t = performance.now(); let p; for (let i = 0; i < 20; i++) p = pose(H, W);
  assert.ok((performance.now() - t) / 20 < 20); assert.ok(p.D.every(Number.isFinite) && p.E.every(Number.isFinite));
});

for (const id of ids) test(`${id}'s head is sound`, async () => {
  const H = heads[id], d = H.d;
  for (const n of d.lead ? [...CORE, ...EXTRA] : CORE) assert.ok(H.has[n], n);
  assert.ok(H.P.every(Number.isFinite));
  for (let i = 0; i < R.n; i++) assert.ok(Math.abs(H.W[i * 4] + H.W[i * 4 + 1] + H.W[i * 4 + 2] + H.W[i * 4 + 3] - 255) <= 1);
  const [l, r] = d.eyes.at; assert.ok(l[0] > 0.02 && r[0] < -0.02 && Math.abs(l[1] - r[1]) < 0.005);
  // shut lids cover the middle of each eye
  const { D } = pose(H, { eyeBlinkL: 1, eyeBlinkR: 1 }), rad = d.eyes.r;
  for (const c of d.eyes.at) {
    let best = 1;
    for (const i of skinPts) { const x = H.P[i * 3] + D[i * 3] - c[0], y = H.P[i * 3 + 1] + D[i * 3 + 1] - c[1], z = H.P[i * 3 + 2] + D[i * 3 + 2] - c[2]; if (z > 0) best = Math.min(best, Math.hypot(x, y - d.eyes.open[2] * rad * 0.5)); }
    assert.ok(best < 0.003, `lid leaves ${best}`);
  }
  for (const k of ['c', 'n', ...(d.groom ? ['h'] : [])]) assert.ok(existsSync(new URL(`look/${id}_${k}.webp`, A)), k);
  const f = cards(H, 'fuzz'); assert.ok(f.P.every(Number.isFinite) && f.src.every(i => i < R.n));
  if (d.groom) for (const g of [groomed(H), groomed(H, 0.3, true)]) { assert.ok(g.P.every(Number.isFinite) && g.I.every(i => i < g.n) && g.uv.every(u => u >= 0 && u <= 1)); }
  if (d.groom?.fibres) { // single strands for close views
    const g = readGuides(await load(`look/${id}_s.bin`), R.q), c = grow(g, LOOK.fibreShare), e = d.eyes.at[0];
    assert.ok(c.n > 1000 && c.I.length / 3 < 150000 && c.P.every(Number.isFinite) && c.I.every(i => i < c.n));
    for (let i = 0; i < g.n; i++) assert.ok(Math.hypot(g.P[i * g.K * 3], g.P[i * g.K * 3 + 1] - e[1], g.P[i * g.K * 3 + 2] - e[2]) < 0.35);
  }
  const fg = faceGuides(H, positions);
  if (fg) { const c = grow(fg); assert.ok(c.P.every(Number.isFinite) && c.src.every(i => i < R.n) && c.kind.every(k => d.fuzzc[k])); }
  assert.ok(statSync(new URL(`look/${id}.bin`, A)).size < 1e6);
});

test('every costume of a person wears the same face, with the eyes where the body expects them', async () => {
  const seen = {};
  for (const f of readdirSync(A).filter(f => f.endsWith('.bin'))) {
    const b = await load(f); if (!b.face) continue;
    (seen[b.face] ||= []).push(b.id);
    assert.ok(!b.parts.some(p => p.kind === 'head' || p.kind === 'hair'), b.id);
    assert.ok(Math.abs(b.eye[1] - heads[b.face].d.eyes.at[0][1]) < 0.002);
    const H = readHead(R, heads[b.face].d, b.v); assert.ok(H.P.every(Number.isFinite));
  }
  for (const id of ids) assert.ok(seen[id]?.includes(id));
  if (seen.renton) assert.ok(seen.renton.includes('renton_suit'));
});

test('the licence of the head model ships with the heads', () => {
  assert.match(readFileSync(new URL('look/LICENSE-gnm.txt', A), 'utf8'), /Apache License/);
});
