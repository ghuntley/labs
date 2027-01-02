import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { parsePack } from '../../games/house-of-leaves/js/gfx/assets.js';
import { unpack } from '../../games/house-of-leaves/js/gfx/props.js';
import { MAT_NAMES } from '../../games/house-of-leaves/js/gfx/mats.js';
import { DIMS } from '../../games/house-of-leaves/js/propdims.js';
import { CAST } from '../../games/house-of-leaves/js/cast.js';
import { FOES, BOSSES } from '../../games/house-of-leaves/js/tuning.js';
import { CREATURES, setClips, defineBody, makeFigure, BIKE, pedalAt } from '../../games/house-of-leaves/js/gfx/figure.js';
import { buildWorld, bakeField } from '../../games/house-of-leaves/js/gfx/world.js';
import { makeEnv } from '../../games/house-of-leaves/js/gfx/looks.js';
import { QUALITY } from '../../games/house-of-leaves/js/gfx/quality.js';
import { SCENES } from '../../games/house-of-leaves/js/story/index.js';
import { cuesFor, moodFor } from '../../games/house-of-leaves/js/audio.js';
import { buildLevel } from '../../games/house-of-leaves/js/maps.js';

const root = new URL('../../games/house-of-leaves/', import.meta.url);
const has = p => existsSync(new URL('assets/' + p, root));
const pack = p => { const b = inflateSync(readFileSync(new URL('assets/' + p, root))); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const synth = readFileSync(new URL('js/synth.js', root), 'utf8');

test('every prop the world uses is in the bundle', () => {
  const P = unpack(pack('p/props.bin'));
  for (const k in DIMS) { assert.ok(P[k], k); assert.ok(P[k].n > 0 && P[k].idx.every(i => i < P[k].n), k); }
  for (const c of Object.values(CAST)) for (const k of [c.tool, c.prop]) if (k) assert.ok(P[k], k);
  assert.ok(has('p/atlas.webp') && has('p/atlas_n.webp'));
});

test('every body and material is present', () => {
  const clips = pack('c/anim.bin').meta.clips; assert.ok(Object.keys(clips).length > 20);
  const looks = SCENES.flatMap(s => s.steps.map(t => t.look || {}));
  for (const { body } of [...Object.values(CAST), ...Object.values(FOES), ...Object.values(BOSSES), ...looks]) if (body) {
    assert.ok(has(`c/${body}.bin`), body);
    if (CREATURES.has(body)) continue;
    assert.ok(has(`c/${body}.webp`), body);
    if (!['dog', 'deer'].includes(body)) assert.ok(has(`c/${body}_n.webp`), body);
  }
  for (const m of MAT_NAMES) assert.ok(has(`m/${m}.webp`) && has(`m/${m}_n.webp`), m);
});

test('every sound and score the story asks for exists', () => {
  for (const s of SCENES) {
    const m = moodFor(s, buildLevel(s.map, s.key));
    assert.match(synth, new RegExp(`\\b${m.music}: \\{`), `${s.key} music ${m.music}`);
    assert.match(synth, new RegExp(`\\b${m.amb}: \\[`), `${s.key} ambience ${m.amb}`);
    for (const st of s.steps) for (const fx of [st.fx, st.after, ...(st.items || []).map(i => i.fx), ...(st.opts || []).map(o => o.fx)].flat().filter(Boolean))
      for (const [n] of cuesFor({ type: 'fx', fx })) assert.match(synth, new RegExp(`\\n\\s+${n}[:(]`), n);
  }
});

test('credits ship and the download stays modest', () => {
  const c = readFileSync(new URL('assets/CREDITS.txt', root), 'utf8');
  for (const w of ['Rocketbox', 'Quaternius', 'Poly Haven', 'Built with Fish Audio', 'Qwen3-TTS']) assert.ok(c.includes(w), w);
  const size = d => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(new URL(e.name + '/', d)) : statSync(new URL(e.name, d)).size), 0);
  assert.ok(size(new URL('assets/', root)) - size(new URL('assets/v/', root)) < 16e6);
  assert.ok(size(new URL('assets/v/', root)) < 40e6);
});

test('every body can be posed in every state', () => {
  setClips(pack('c/anim.bin'));
  const bodies = new Set([...Object.values(CAST), ...Object.values(FOES), ...Object.values(BOSSES)].map(c => c.body).filter(Boolean));
  const states = ['move', 'strike', 'dodge', 'hurt', 'flash', 'call', 'throw', 'use', 'down', 'getup', 'wind', 'act', 'stun', 'float', 'sit', 'crouch', 'work', 'lie', 'ride', 'crawl', 'aim', 'carried'];
  for (const b of bodies) {
    const m = pack(`c/${b}.bin`).meta; defineBody(b, m, null);
    if (CREATURES.has(b)) assert.ok(m.cr && m.eyes && m.top > 0, b);
    const f = makeFigure(b, { prowl: [0.3, 0.5, 0.6] });
    for (const st of states) for (const work of st === 'use' ? [null, 'haul', 'climb', 'knock', 'crank', 'dig', 'burn', 'tune'] : [null]) {
      f.update(0.05, { x: 1, y: 0, z: 2, yaw: 0.3, speed: 3, st, stT: 0.2, act: 4, wind: 0.8, mode: 'pull', combat: true, work, kick: 0.5, carry: 'body', mood: 'sad', sneak: true, torch: true });
      assert.ok(f.bones.every(Number.isFinite), `${b} ${st} ${work}`);
    }
  }
});

test('heavy foes raise both fists before a slam and bring them down', () => {
  setClips(pack('c/anim.bin'));
  for (const b of ['minotaur', 'growl', 'keeper', 'colossus']) {
    defineBody(b, pack(`c/${b}.bin`).meta, null);
    const f = makeFigure(b, { heavy: true, hunch: 0.2, prowl: [0.3, 0.3, 0.8] }), at = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, wind: 1, combat: true };
    const run = (st, mode, T) => { for (let t = 0; t <= T; t += 0.05) f.update(0.05, { ...at, st, mode, stT: t }); assert.ok(f.bones.every(Number.isFinite), `${b} ${st} ${mode}`); return f.joint('handL')[1]; };
    run('move', 'slam', 0.3);
    const up = run('wind', 'slam', 0.7), down = run('act', 'slam', 0.3);
    assert.ok(up > down + 0.6, `${b} ${up} ${down}`);
    run('rec', 'slam', 1); run('wind', 'lunge', 0.9); run('act', 'lunge', 0.4); run('rec', 'lunge', 0.5);
  }
});

test('a rider keeps hands on the bars and feet on the pedals', () => {
  setClips(pack('c/anim.bin')); defineBody('navy', pack('c/navy.bin').meta, null);
  const P = unpack(pack('p/props.bin')); assert.ok(P.bike && P.h_crank && P.h_pedal);
  const f = makeFigure('navy', {}), off = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (let i = 0; i < 40; i++) {
    f.update(0.05, { x: 0, y: 0, z: 0, yaw: 0, speed: 11, st: 'ride', stT: i * 0.05 });
    for (const [b, m] of [['L', 1], ['R', -1]]) {
      assert.ok(off(f.joint('fing' + b), [m * BIKE.grip[0], BIKE.grip[1], BIKE.grip[2]]) < 0.08, 'hand on the grip');
      assert.ok(off(f.joint('toe' + b), pedalAt(f.crank, m)) < 0.12, `foot on the pedal at ${f.crank}`);
    }
  }
});

test('every kind of place builds sound geometry within budget', () => {
  unpack(pack('p/props.bin'));
  const seen = new Set();
  for (const s of SCENES) {
    const k = JSON.stringify([s.map.kind, s.map.biome, s.map.great, s.map.top, s.map.bottom, s.map.up, s.map.round, s.map.arch, s.map.doors, [].concat(s.map.style || [])[0]]);
    if (seen.has(k)) continue; seen.add(k);
    const L = buildLevel(s.map, s.key), env = makeEnv(s.look, s.env || {});
    let verts = 0;
    const R = { q: QUALITY.low, mesh(m) { verts += m.n; for (let i = 0; i < m.n; i++) for (let c = 0; c < 6; c++) if (!Number.isFinite(m.f[i * 8 + c])) assert.fail(`${s.key}: bad vertex`); for (const i of m.idx) if (!(i >= 0 && i < m.n)) assert.fail(`${s.key}: bad index`); return {}; } };
    const w = buildWorld(R, L, env);
    assert.ok(verts < 450000, `${s.key}: ${verts} vertices on low`);
    if (w.vast.air) assert.ok(w.vast.air(L.start.x, L.floor(L.start.x, L.start.z) + 1.6, L.start.z), `${s.key}: camera starts inside a wall`);
    if (L.spiral || L.great) { const f = bakeField(L, env, 1); assert.ok(f.sample(L.lights[0].x, L.lights[0].z) > 0, s.key); }
  }
});
