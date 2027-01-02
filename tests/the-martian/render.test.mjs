import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { QUALITY, LEVELS, Governor, below } from '../../games/the-martian/core/quality.js';
import { HeightGrid, scatterOn, soften } from '../../games/the-martian/core/scatter.js';
import { T } from '../../games/the-martian/core/tuning.js';
import * as THREE from '../../games/the-martian/js/gfx/three.js';
import { RELIEF, TRACE, tracer, block, curved, bedHeight } from '../../games/the-martian/js/gfx/relief.js';
import { bevelBox, merge } from '../../games/the-martian/js/gfx/shapes.js';
import { DECALS, Decals } from '../../games/the-martian/js/gfx/decals.js';
import { THEMES } from '../../games/the-martian/js/gfx/dress.js';
import { OUTDOOR, INDOOR } from '../../games/the-martian/js/gfx/probe.js';
import { LOOKS } from '../../games/the-martian/js/gfx/sky.js';
import { std } from '../../games/the-martian/js/gfx/shade.js';

const root = new URL('../../games/the-martian/', import.meta.url);
const src = (f) => readFileSync(new URL(f, root), 'utf8');
const has = (f) => existsSync(new URL(`assets/${f}`, root));
const header = (f) => { const raw = inflateRawSync(readFileSync(new URL(`assets/${f}`, root))); return JSON.parse(raw.subarray(4, 4 + raw.readUInt32LE(0)).toString()); };
const dressing = ['js/gfx/sets.js', 'js/gfx/site.js', 'js/director.js'].map(src).join('\n');

test('every quality level costs at least as much as the one below', () => {
  const cost = (q) => [q.tier, q.maxPx, q.bloom, q.ao, q.contact, q.bounce, q.vol, q.dof, q.shadow, q.rocks, q.lights, q.clutter, q.relief?.hi || 0, q.relief?.groundM || 0, q.relief?.rockM || 0];
  for (let i = 1; i < LEVELS.length; i++) {
    const a = cost(QUALITY[LEVELS[i - 1]]), b = cost(QUALITY[LEVELS[i]]);
    b.forEach((v, k) => assert.ok(v >= a[k], `${LEVELS[i]} lowers cost ${k}`));
  }
  assert.ok(QUALITY.low.relief && QUALITY.low.bloom && QUALITY.low.dof, 'phones keep relief, bloom and depth of field');
  assert.ok(!QUALITY.low.ao && !QUALITY.low.vol && QUALITY.low.relief.hi < QUALITY.high.relief.hi, 'phones skip the costly passes');
  for (const k of ['ao', 'contact', 'bounce', 'vol', 'dof', 'bloom']) assert.ok(QUALITY.high[k] > 0, k);
  assert.ok(QUALITY.high.relief.shadow > 0 && QUALITY.high.relief.depth);
});

test('focus is shallowest on close conversation', () => {
  assert.ok(T.dofClose > T.dofWide && T.dofWide > T.dofPanel && T.dofPanel > T.dofPlay && T.dofPlay > T.dofFast && T.dofFast > 0);
  assert.ok(T.dofClose <= 1 && T.focusPerS > 0);
});

test('every surface ships colour, normal and height maps', () => {
  for (const [name, r] of Object.entries(RELIEF)) {
    assert.ok(r.tile > 0 && r.depth > 0 && r.depth < r.tile / 10, name);
    for (const s of ['', '_n', '_h']) assert.ok(has(`t/${name}${s}.webp`), name + s);
  }
  for (const f of ['wear', 'grain', 'decals', 'macro', 'noise']) assert.ok(has(`t/${f}.webp`), f);
  for (const [, name] of dressing.matchAll(/surf\('(\w+)'/g)) assert.ok(RELIEF[name], name);
  for (const [, name] of dressing.matchAll(/(?:floor|wall|ceil)(?::| =) '(\w+)'/g)) assert.ok(RELIEF[name], name);
  const known = new Set([...Object.keys(RELIEF).flatMap((n) => ['', '_n', '_h'].map((s) => n + s)), 'wear', 'grain', 'decals', 'macro', 'noise']);
  for (const f of readdirSync(new URL('assets/t/', root))) assert.ok(known.has(f.replace('.webp', '')), `unused ${f}`);
});

test('models and characters ship normal maps and masks', () => {
  for (const f of readdirSync(new URL('assets/m/', root)).filter((f) => f.endsWith('.bin') && f !== 'rocks.bin')) {
    const m = f.slice(0, -4); assert.ok(header(`m/${f}`).normal && has(`m/${m}_n.webp`) && has(`m/${m}_m.webp`), m);
  }
  for (const f of readdirSync(new URL('assets/c/', root)).filter((f) => f.endsWith('.bin') && f !== 'anim.bin')) {
    const c = f.slice(0, -4); assert.ok(has(`c/${c}_n.webp`) && has(`c/${c}_m.webp`), c);
  }
  const rocks = header('m/rocks.bin');
  assert.equal(rocks.parts.length, 12); assert.ok(has('m/rocks.webp') && has('m/rocks_n.webp'));
  assert.equal(rocks.bufs.field[1], (rocks.field + 2 * rocks.pad) ** 2 * 4);
});

test('every look and room has a light probe', () => {
  for (const k of Object.keys(LOOKS)) assert.ok(OUTDOOR[k], k);
  for (const p of [...Object.values(OUTDOOR), ...INDOOR]) assert.ok(has(`e/${p}.webp`), p);
  for (const [, line] of src('js/gfx/sets.js').matchAll(/o\.env = ([^;]+);/g)) for (const [, p] of line.matchAll(/(?:^|[?:] )'(\w+)'/g)) assert.ok(INDOOR.includes(p), p);
  for (const v of ['day', 'dusk', 'night']) assert.ok(has(`e/view_${v}.webp`));
});

test('the tracer is written in valid GLSL numbers', () => {
  for (const q of TRACE.filter(Boolean)) {
    const g = tracer(q); assert.ok(g.includes(`i <= ${q.hi};`) && !/undefined|NaN/.test(g));
    assert.equal(g.includes('vis = min'), q.shadow > 0);
  }
});

test('materials take over the key light shadow', () => {
  for (const o of [{}, { sss: 1 }]) {
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    std({}, o).onBeforeCompile(sh);
    assert.match(sh.fragmentShader, /tmKey = \(/); assert.match(sh.fragmentShader, /tmKey \*= tmShadow/);
    assert.match(sh.vertexShader, /vWP = wp4\.xyz/);
  }
});

test('bevelled boxes face outward and keep their size', () => {
  const g = bevelBox(2, 1, 0.5, 0.05, 2), P = g.attributes.position, N = g.attributes.normal, I = g.index.array;
  g.computeBoundingBox(); assert.ok(Math.abs(g.boundingBox.max.x - 1) < 1e-6 && Math.abs(g.boundingBox.max.z - 0.25) < 1e-6);
  const v = (i) => new THREE.Vector3().fromBufferAttribute(P, i);
  for (let i = 0; i < I.length; i += 3) {
    const a = v(I[i]), f = v(I[i + 1]).sub(a).cross(v(I[i + 2]).sub(a));
    assert.ok(f.dot(new THREE.Vector3().fromBufferAttribute(N, I[i])) > 0, `face ${i / 3}`);
  }
  const m = merge([g, bevelBox(1, 1, 1), new THREE.PlaneGeometry(1, 1)]);
  assert.equal(m.attributes.position.count, P.count + 96 + 4); assert.equal(m.attributes.edge.count, m.attributes.position.count);
});

test('relief geometry carries its frame', () => {
  assert.equal(block(2, 4, 6).attributes.half_.getY(0), 2);
  const g = curved(new THREE.SphereGeometry(2, 32, 16)), c = g.attributes.curv.array[16 * 33 + 5];
  assert.ok(Math.abs(c - 0.5) < 0.1, `curvature ${c}`);
  assert.equal(bedHeight([[0, 0, 2]], 5, 0, 0), 0.1); assert.ok(bedHeight([[0, 0, 2]], 5, 3, 0) < 0);
});

test('decals and clutter named in the scenes exist', () => {
  assert.equal(Object.keys(DECALS).length, 25);
  const names = [...dressing.matchAll(/(?:wallDecal\(o, |picture\(o, |mark\(|stick\(|\.add\(|\.floor\(|\.strip\()'(\w+)'/g)].map((m) => m[1]);
  assert.ok(names.length > 20); for (const n of names) assert.ok(n in DECALS, n);
  const d = new Decals().floor('stain', 1, 2, 2); assert.ok(d.n[1] > 0.99 && d.uv.every((u) => u >= 0 && u <= 1));
  assert.throws(() => d.add('nope', 0, 0, 0, 1));
  const kit = new Set(header('m/clutterkit.bin').parts.map((p) => p.name));
  for (const list of Object.values(THEMES)) for (const n of list) assert.ok(kit.has(n), n);
  const used = [...dressing.matchAll(/(?:\.put\(|\bput\(|wallItem\(o, |hang\()'(\w+)'/g)].map((m) => m[1]);
  assert.ok(used.length > 20); for (const n of used) assert.ok(kit.has(n), n);
});

test('clutter lands on level ground, apart, the same way every time', () => {
  const g = new HeightGrid(-1, -1, 2, 2, 0.04);
  const quad = (x0, z0, x1, z1, y) => { g.tri([x0, y, z0], [x1, y, z0], [x1, y, z1]); g.tri([x0, y, z0], [x1, y, z1], [x0, y, z1]); };
  quad(-0.9, -0.5, 0.9, 0.5, 0.8); quad(0, -0.5, 0.4, 0.5, 1.1);
  assert.ok(Math.abs(g.level(-0.5, 0, 0.1) - 0.8) < 1e-6);
  assert.equal(g.level(-0.05, 0, 0.1), null); assert.equal(g.level(0, 0.8, 0.1), null);
  const items = [{ name: 'mug', r: 0.06 }, { name: 'book', r: 0.12 }], run = () => scatterOn(g, items, 8, 'desk', { lo: 0.7, hi: 0.9 });
  const out = run(); assert.ok(out.length >= 4); assert.deepEqual(out, run());
  out.forEach((o, i) => {
    assert.ok(Math.abs(o.y - 0.8) < 1e-6 && Math.abs(o.z) < 0.5 - o.r + 0.05);
    for (const p of out.slice(i + 1)) assert.ok(Math.hypot(o.x - p.x, o.z - p.z) >= o.r + p.r);
  });
  const a = new Float32Array(81); a[40] = 1; const s = soften(a, 9, 9, 1);
  assert.ok(Math.abs(s.reduce((x, y) => x + y, 0) - 1) < 1e-5 && s[40] < 1 && s[41] > 0 && Math.abs(s[41] - s[49]) < 1e-6);
});

test('slow frames lower the scale, then the level', () => {
  const g = new Governor(); let s = 1;
  const run = (fps, sec) => { for (let i = 0; i < fps * sec; i++) s = g.frame((1 / fps) * (i % 2 ? 1.1 : 0.9), s); };
  run(60, 10); assert.equal(s, 1);
  assert.equal(g.frame(2, s), 1);
  run(25, 3); assert.ok(s < 1);
  run(15, 12); assert.equal(s, 0.6);
  run(15, 12); assert.ok(g.lower); assert.equal(below('high'), 'medium'); assert.equal(below('min'), 'min');
  run(60, 120); assert.equal(s, 1);
  const saver = new Governor(); let k = 1; for (let i = 0; i < 900; i++) k = saver.frame(1 / 30, k); assert.equal(k, 1);
});

test('the opening get-up keeps hands and feet above ground and rises steadily', async () => {
  const { Actor, loadRig } = await import('../../games/the-martian/js/gfx/actor.js');
  const { sequence, RISE, MEND } = await import('../../games/the-martian/js/gfx/pose.js');
  const real = globalThis.fetch;
  globalThis.fetch = async (u) => new Response(readFileSync(new URL(u.split('?')[0], root)));
  try {
    const rig = await loadRig(), S = header('c/suit.bin');
    const P = rig.bones.map((_, i) => new THREE.Vector3().fromArray(S.P, i * 3)), Q = rig.bones.map((_, i) => new THREE.Quaternion().fromArray(S.Q, i * 4).normalize());
    const leg = P[rig.index['L Thigh']].distanceTo(P[rig.index['L Calf']]) + P[rig.index['L Calf']].distanceTo(P[rig.index['L Foot']]);
    const a = new Actor({ name: 'suit', geo: new THREE.BufferGeometry(), mats: [new THREE.MeshBasicMaterial()], P, Q, leg, suit: true }, 'watney');
    const at = (n) => { a.root.updateMatrixWorld(true); return a.bone(n).getWorldPosition(new THREE.Vector3()); };
    const pose = sequence(a, RISE); let last = 0;
    for (let i = 0; i <= 20; i++) {
      pose(i / 20); const y = at('Head').y;
      assert.ok(y > last - 0.05, `head dips at ${i / 20}`); last = Math.max(last, y);
      for (const n of ['Pelvis', 'Head', 'L Hand', 'R Hand', 'L Calf', 'R Calf', 'L Foot', 'R Foot']) assert.ok(at(n).y > -0.05, `${n} under ground at ${i / 20}`);
    }
    assert.ok(last > 1);
    const mend = sequence(a, MEND); mend(1); assert.ok(at('R Hand').distanceTo(at('Spine')) < 0.4, 'a hand on the wound');
  } finally { globalThis.fetch = real; }
});
