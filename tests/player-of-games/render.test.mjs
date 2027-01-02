import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { POM_LEVELS, pomGLSL } from '../../games/player-of-games/js/gfx/pom.js';

const root = new URL('../../games/player-of-games/', import.meta.url);
const src = f => readFileSync(new URL('js/gfx/' + f, root), 'utf8');
// shape.js needs only three.js, so it can be loaded here with that import resolved by hand.
const three = new URL('../skyspine/vendor/three.module.min.js', root).href;
const THREE = await import(three);
const S = await import('data:text/javascript;base64,' + Buffer.from(src('shape.js').replace("from 'three'", `from '${three}'`)).toString('base64'));

function describe(g, W = new THREE.Matrix4(), free = () => true, o = {}) {
  const L = g.attributes.position.array, nv = L.length / 3, w = g.clone().applyMatrix4(W);
  const Q = new Float32Array(nv * 4), E = new Float32Array(nv * 4), X = new Float32Array(nv * 4);
  S.resolve({ shape: g.userData.shape, W, L, P: w.attributes.position.array, N: w.attributes.normal.array, I: g.index?.array, nv, base: 0, depth: 0.05, ...o }, Q, E, X, free);
  for (const a of [Q, E, X]) assert.ok(a.every(Number.isFinite));
  return { Q, E, X, P: w.attributes.position.array, nv };
}
const frame = (Q, i) => { const q = new THREE.Quaternion(...Q.subarray(i * 4, i * 4 + 4)); const [A, B, N] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => new THREE.Vector3(...v).applyQuaternion(q)); return { A, B, N, D: [A.clone().negate(), A, B.clone().negate(), B] }; };

test('relief costs less on each lower tier and is off on the lowest', () => {
  const L = Object.values(POM_LEVELS);
  assert.deepEqual(Object.keys(POM_LEVELS), ['min', 'low', 'medium', 'high', 'ultra']);
  assert.equal(L[0].tier, 0); assert.equal(L[0].pom[0], 0); assert.equal(L[0].k[1], 0);
  for (let i = 1; i < L.length; i++) {
    for (const k of [0, 1, 2]) assert.ok(L[i].pom[k] >= L[i - 1].pom[k]);
    assert.ok(L[i].tier >= L[i - 1].tier);
    const most = +/int steps = min\(min\(int\(uPom\.x\), (\d+)\)/.exec(pomGLSL('', L[i].tier))[1];
    assert.ok(L[i].pom[0] <= most, 'the loop is long enough for the steps asked of it');
  }
  const stage = src('stage.js');
  for (const q of Object.keys(POM_LEVELS)) assert.match(stage, new RegExp(`\\n  ${q}: \\{ label`));
});

test('every scanned surface has colour, normal and height maps', () => {
  const files = readdirSync(new URL('assets/', root)), names = files.filter(f => f.startsWith('t_')).map(f => f.slice(2, -5));
  assert.ok(names.length > 30);
  const table = src('surface.js');
  for (const n of names) {
    for (const p of 'nh') assert.ok(existsSync(new URL(`assets/${p}_${n}.webp`, root)), `${p}_${n}`);
    assert.equal(table.match(new RegExp(`\\b${n}: [\\d.]+`, 'g'))?.length >= 2, true, `${n} has a scale and a depth`);
  }
  for (const f of ['relief', 'wear', 'decal_a', 'decal_n', 'props_m']) assert.ok(files.includes(f + '.webp'), f);
  for (const [, env] of src('stage.js').matchAll(/M\('(\w+)'/g)) assert.ok(files.includes(`env_${env}.webp`), env);
});

test('chamfered solids are closed and wound outward', () => {
  const volume = g => {
    const P = g.attributes.position, I = g.index.array, v = [0, 1, 2].map(() => new THREE.Vector3()); let s = 0;
    for (let i = 0; i < I.length; i += 3) { v.forEach((p, k) => p.fromBufferAttribute(P, I[i + k])); s += v[0].dot(v[1].cross(v[2])) / 6; }
    return s;
  };
  assert.ok(Math.abs(volume(S.chamferBox(2, 3, 4, 0)) - 24) < 1e-4);
  const c = volume(S.chamferBox(2, 3, 4, 0.05, [0, 0.3, 1])); assert.ok(c < 24 && c > 23.8);
  for (const [seg, o] of [[24, {}], [6, {}], [20, { flutes: 10 }]]) { const v = volume(S.chamferCyl(1, 1, 2, seg, 0.03, o)); assert.ok(v > 4.8 && v < 6.3, `${seg}: ${v}`); }
  assert.equal(S.bevelFor(0.01, 1, 1), 0); assert.ok(S.bevelFor(1, 1, 1) <= 0.03);
});

test('edge distances lead to the open edges of a placed box', () => {
  const W = new THREE.Matrix4().makeRotationY(0.7).setPosition(3, 1, -2), inv = W.clone().invert();
  const { Q, E, X, P, nv } = describe(S.chamferBox(2, 2, 4, 0), W, (x, y) => y > 0.01); // resting on the ground
  let open = 0;
  for (let i = 0; i < nv; i++) {
    assert.equal(X[i * 4], S.MODE.FACE);
    const { D } = frame(Q, i);
    for (let k = 0; k < 4; k++) {
      const d = E[i * 4 + k];
      if (D[k].y < -0.9) { assert.equal(d, S.FAR, 'the foot is closed'); continue; }
      if (d >= S.FAR) continue;
      open++;
      const p = new THREE.Vector3().fromArray(P, i * 3).addScaledVector(D[k], d).applyMatrix4(inv);
      assert.ok(Math.min(Math.abs(Math.abs(p.x) - 1), Math.abs(Math.abs(p.y) - 1), Math.abs(Math.abs(p.z) - 2)) < 1e-3);
      assert.ok(Math.abs(p.x) < 1.001 && Math.abs(p.y) < 1.001 && Math.abs(p.z) < 2.001);
    }
  }
  assert.ok(open > 20);
  assert.ok(describe(S.chamferBox(1, 1, 1, 0), W, () => true, { clip: false }).E.every(d => d === S.FAR));
});

test('extrusions, cylinders and shells are described', () => {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [2, 0], [2, 1], [0, 1]].map(p => new THREE.Vector2(...p))), { depth: 1, bevelEnabled: false });
  g.userData.shape = { kind: 'facets', thick: 1 };
  const f = describe(g); assert.ok(f.E.some(d => d < 0.01) && f.E.every(d => d > -0.01));
  const c = describe(S.chamferCyl(0.5, 0.5, 2, 20, 0));
  const side = [...Array(c.nv).keys()].find(i => c.X[i * 4] === S.MODE.SHELL);
  assert.ok(Math.abs(c.E[side * 4] - 2) < 1e-3); assert.ok(c.X.includes(S.MODE.DISC));
  describe(S.chamferCyl(0.5, 0.8, 2, 6, 0.02));
  const ball = new THREE.SphereGeometry(2, 24, 16), K = S.curvature(ball.attributes.position.array, ball.attributes.normal.array, ball.index.array, ball.attributes.position.count);
  const mid = (8 * 25 + 5) * 5; assert.ok(Math.abs(K[mid + 3] - 0.5) < 0.1 && Math.abs(K[mid + 4] - 0.5) < 0.1);
  const m = S.modelShape(ball.attributes.position.array, ball.attributes.normal.array, ball.index.array, ball.attributes.position.count, 2);
  assert.ok(m.every(Number.isFinite) && m[8 * 25 * 2 + 10] > 0.2);
});

test('solids know what lies inside them', () => {
  const s = new S.Solids(), a = s.add(new THREE.Matrix4().makeRotationY(Math.PI / 4), [-1, 0, -1], [1, 1, 1]);
  assert.equal(s.hit(1.3, 0.5, 0), a); assert.equal(s.hit(0.9, 0.5, 0.9), null); assert.equal(s.hit(0, 0.5, 0, a), null);
  assert.ok(S.inPoly([[0, 0], [1, 0], [1, 1]], 0.8, 0.2)); assert.ok(!S.inPoly([[0, 0], [1, 0], [1, 1]], 0.2, 0.8));
});
