import test from 'node:test';
import assert from 'node:assert/strict';
import { Voxels, bake, spread } from '../../games/cryptonomicon/js/gfx/light/bake.js';

const quad = (V, a, b, c, d, col = [0.5, 0.5, 0.5]) => { V.tri([...a, ...b, ...c], ...col); V.tri([...a, ...c, ...d], ...col); };
// a closed box seen from inside
function room(V, s = 6, h = 3) {
  quad(V, [0, 0, 0], [0, 0, s], [s, 0, s], [s, 0, 0]); quad(V, [0, h, 0], [s, h, 0], [s, h, s], [0, h, s]);
  quad(V, [0, 0, 0], [s, 0, 0], [s, h, 0], [0, h, 0]); quad(V, [0, 0, s], [0, h, s], [s, h, s], [s, 0, s]);
  quad(V, [0, 0, 0], [0, h, 0], [0, h, s], [0, 0, s]); quad(V, [s, 0, 0], [s, 0, s], [s, h, s], [s, h, 0]);
}
const at = (F, x, y, z) => { const g = (v, i, n) => Math.min(n - 1, Math.floor((v - F.lo[i]) / F.size[i] * n)); return (g(z, 2, F.nz) * F.ny + g(y, 1, F.ny)) * F.nx + g(x, 0, F.nx); };
const env = o => ({ sun: [0, 1, 0], sunC: [0, 0, 0], sky: (x, y, z, out) => { out[0] = out[1] = out[2] = 1; }, rays: 48, step: 3, ...o });

test('a closed room keeps the sky out and open ground sees it', () => {
  const V = new Voxels([-0.5, -0.5, -0.5], [6.5, 3.5, 6.5], 0.25); room(V);
  const F = bake(V, env({ indoor: true }));
  assert.ok(F.L0[at(F, 3, 1.5, 3) * 3] < 0.05);
  const O = new Voxels([0, -1, 0], [12, 6, 12], 0.5); O.ground(() => 0, 0.2, 0.2, 0.2);
  const G = bake(O, env({ sky: (x, y, z, out) => { out[0] = out[1] = out[2] = y > 0 ? 1 : 0; } }));
  const p = at(G, 6, 1.5, 6);
  assert.ok(G.vis[p] > 0.9 && G.D[p * 3 + 1] > 0.6, 'light comes from above');
});

test('a wall shadows a lamp and a lit wall colours the light it returns', () => {
  const V = new Voxels([-0.5, -0.5, -0.5], [6.5, 3.5, 6.5], 0.25); room(V);
  quad(V, [3, 0, 0], [3, 0, 6], [3, 3, 6], [3, 3, 0], [0.8, 0.1, 0.1]); quad(V, [3.3, 0, 0], [3.3, 3, 0], [3.3, 3, 6], [3.3, 0, 6]);
  const lamp = { x: 1.5, y: 2, z: 3, c: [20, 20, 20], range: 12 };
  const F = bake(V, env({ indoor: true, lamps: [lamp], seen: [lamp], spare: [lamp] }));
  const a = at(F, 1.5, 1, 3), b = at(F, 4.8, 1, 3);
  assert.ok(F.seen[a * 8] > 0.8 && F.seen[b * 8] < 0.2);
  assert.ok(F.extra[a * 3] > 0.1 && F.extra[b * 3] < F.extra[a * 3] * 0.1);
  assert.ok(F.L0[a * 3] > F.L0[a * 3 + 1] * 1.05 && F.L0[b * 3] < F.L0[a * 3] * 0.2);
});

test('fittings throw more light down than up', () => {
  assert.equal(spread(-1, 0), 1); assert.ok(spread(1, 1) > 1.2 && spread(-1, 1) < 0.3);
});

test('the cut-away mountain carves only what has been dug', async () => {
  const { Tunnel, CELL } = await import('../../games/cryptonomicon/core/games/tunnel.js');
  const { Section, K, FRONT, DEEP, faceGrid, carve, wet } = await import('../../games/cryptonomicon/js/gfx/light/section.js');
  for (const arg of ['survey', 'incline', 'dam', 'traps', 'secret', 'chambers', 'escape', 'melt']) {
    const m = new Tunnel({ mode: 'tunnel', kind: 'dig', arg, seed: 9 }), S = new Section(m), G = carve(S, faceGrid(S, 4));
    assert.ok(G.P.every(Number.isFinite) && G.N.every(Number.isFinite), arg);
    for (let n = 0; n < 12 && !m.over; n++) { m.solve(); m.touch(); }
    S.sync(); carve(S, G);
    for (let i = 0; i < m.g.length; i++) {
      const x = S.cx(i), y = S.cy(i); assert.equal(S.cell(x, y), i);
      if (S.kind[i]) assert.ok(S.z(x, y) < FRONT - DEEP * 0.6, `${arg} hollow ${i}`);
      else if ([CELL.SOFT, CELL.ROCK, CELL.HARD].includes(m.g[i])) assert.ok(Math.abs(S.z(x, y) - FRONT) < 0.2, `${arg} solid ${i}`);
      if (m.g[i] === CELL.WATER && m.seen[i]) assert.ok(S.dist(x, y, wet) < 0);
      if (!m.seen[i]) assert.equal(S.kind[i], K.NONE);
    }
    // every column of ground reaches its skyline
    for (let c = 0; c < m.W; c++) assert.ok(Math.abs(S.ground(c - m.W / 2 + 0.5) - S.top[c]) < 0.2, arg);
    const w = S.weights(3); assert.equal(w.length, m.W * m.H * 36);
    assert.ok(S.glow().every(v => v >= 0));
  }
  const m = new Tunnel({ mode: 'tunnel', kind: 'dig', arg: 'incline', seed: 9 }), S = new Section(m);
  assert.ok(S.lake > S.top[0] && S.wetL && !S.wetR);
  assert.equal(S.sync(), false); m.solve(); assert.equal(S.sync(), true);
});

test('missed rounds land on what lies in their path', async () => {
  const { trace, underfoot, stuffOf, STUFF } = await import('../../games/cryptonomicon/js/gfx/light/combat.js');
  for (const k of ['sand', 'cobble', 'planks', 'iron', 'snow', 'grass', 'nonsense']) assert.ok(STUFF[stuffOf(k)], k);
  assert.equal(stuffOf('cobble'), 'stone'); assert.equal(stuffOf('planks'), 'wood'); assert.equal(stuffOf('iron'), 'metal');
  const S = { name: 'beach', height: () => 0, floorAt: () => 0, cols: [], land: { layers: ['sand', 'grass', 'rock'], splat: x => [x > 20 ? 1 : 0, 0] }, waters: [{ x: 0, z: -50, w: 100, d: 40, y: 0.5 }], block: { c: 0.25, at: (x, y, z) => x > 10 && x < 11 && y < 3 } };
  assert.equal(underfoot(S, 0, 0), 'sand'); assert.equal(underfoot(S, 25, 0), 'grass'); assert.equal(underfoot(S, 0, -40), 'water');
  const l = Math.hypot(10, 1.4), g = trace(S, 0, 1.4, 0, 0, -1.4 / l, 10 / l);
  assert.ok(g.ground && Math.abs(g.z - 10) < 0.05 && g.stuff === 'sand');
  const w = trace(S, 0, 1.4, 0, 1, 0, 0); assert.ok(!w.ground && Math.abs(w.x - 10) < 0.4 && w.nx < -0.9);
  assert.equal(trace(S, 0, 1.4, 0, -1, 0.2, 0, 30), null);
});
