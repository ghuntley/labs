// Surfaces, clutter, light shafts and depth of field of the rescue act.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
import { autoplay, makeEnv } from '../../../games/the-matrix/core/headless.js';
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { sets } from '../../../games/the-matrix/acts/rescue/index.js';
import { SURFACES, PALETTE, BREAKUP, MARK } from '../../../games/the-matrix/acts/rescue/surfaces.js';
import { DRESS, SHARED, KINDS, scatter, clearance, density } from '../../../games/the-matrix/acts/rescue/clutter.js';
import { BEAMS, beamsFor } from '../../../games/the-matrix/acts/rescue/beams.js';
import { city, gapTo, nearFacade, AIR_PATHS, NEAR_FACADE_M } from '../../../games/the-matrix/acts/rescue/city.js';
import * as FR from '../../../games/the-matrix/acts/rescue/framing.js';
import * as C from '../../../games/the-matrix/acts/rescue/common.js';
import { lensBlur } from '../../../games/the-matrix/gfx/frame.js';
import { TUNE as GFX } from '../../../games/the-matrix/gfx/tuning.js';
import { stunt } from '../../../games/the-matrix/acts/rescue/assault.js';
import { TUNE } from '../../../games/the-matrix/acts/rescue/tuning.js';
import * as K from '../../../games/the-matrix/acts/rescue/view/kit.js';
import { chamferBox, clutterGeometry } from '../../../games/the-matrix/acts/rescue/view/dress.js';

const { THREE } = K;
const here = p => fileURLToPath(new URL(p, import.meta.url));
const ASSETS = here('../../../games/the-matrix/assets/rescue/'), ACT = here('../../../games/the-matrix/acts/rescue/');
const FINISH = 'stone concrete brick plaster wood metal painted tile fabric leather plastic glass ground organic'.split(' ');
const RELIEF = ['pavers', 'rubble', 'concrete', 'panel', 'shaft', 'tread', 'granite', 'quilt', 'louvre'];

function glb(file) {
  const b = readFileSync(join(ASSETS, file));
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
}
const models = readdirSync(ASSETS).filter(f => f.endsWith('.glb')).map(f => [f, glb(f)]);

function renderer(q = { detail: 2 }) {
  const mesh = (name, mat, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ name: mat }), o = new THREE.Mesh(new THREE.BoxGeometry(), m);
    o.name = name; Object.assign(o.userData, extra); return o;
  };
  const vols = [];
  const R = {
    q, vols, stashSet() {}, material: () => new THREE.MeshStandardMaterial(),
    addVolume: d => { const v = { ...d }; vols.push(v); return v; },
    assets: {
      texture: async p => Object.assign(new THREE.Texture(), { name: p }),
      gltf: async () => {
        const scene = new THREE.Group();
        scene.add(...Object.keys(SURFACES).map(id => mesh(id, 'tx_' + id)), ...Object.keys(PALETTE).map(id => mesh('pal_' + id, 'pal_' + id)), mesh('pane', 'pal_glass'), mesh('far', 'tx_shaft', { nopom: 1 }));
        const host = mesh('host', 'pal_metal'), fine = mesh('host_fine', 'pal_metal', { detail: 2 });
        host.position.y = fine.position.y = 3; scene.add(host, fine);
        return { scene, asset: {} };
      },
    },
  };
  return R;
}

test('every surface has colour, normal and roughness maps on disk', () => {
  for (const [id, s] of Object.entries(SURFACES)) {
    for (const k of s.m) assert.ok(existsSync(join(ASSETS, `tex/${id}_${k}.webp`)), `${id}_${k}`);
    if (s.kind) { assert.equal(s.m, 'cno', id); assert.ok(FINISH.includes(s.kind), `${id}: ${s.kind}`); }
    if (s.metal) assert.ok(s.metal >= 0.9 || id === 'skin', `${id} metalness ${s.metal}`);
  }
  for (const [id, [, , set, , kind]] of Object.entries(PALETTE)) {
    assert.ok(FINISH.includes(kind) && BREAKUP[set], id);
    for (const k of 'no') assert.ok(existsSync(join(ASSETS, `tex/${set}_${k}.webp`)), `${set}_${k}`);
  }
  for (const id of RELIEF) assert.ok(SURFACES[id].pom?.depth > 0 && SURFACES[id].pom.depth <= 0.05, id);
});

test('height is packed exactly where relief is asked for', () => {
  const src = readFileSync(here('art/tex.py'), 'utf8');
  const packed = [...src.matchAll(/surface\('(\w+)'[^\n]*\bh=/g)].map(m => m[1]).sort();
  assert.deepEqual(packed, Object.keys(SURFACES).filter(id => SURFACES[id].pom).sort());
  const marks = readFileSync(here('art/kit.py'), 'utf8').match(/MARKS = '([^']+)'/)[1].split(' ');
  assert.deepEqual(marks, Object.keys(MARK).sort((a, b) => MARK[a] - MARK[b]));
});

test('models use known surfaces, keep UVs on lit ones and fit the asset budget', () => {
  for (const [f, J] of models) for (const mesh of J.meshes) for (const p of mesh.primitives) {
    const name = J.materials[p.material].name, id = name.slice(name.indexOf('_') + 1).split(/__|\./)[0];
    if (name.startsWith('tx_')) assert.ok(SURFACES[id], `${f}: ${name}`);
    if (name.startsWith('pal_')) assert.ok(PALETTE[id] || /^(glow2?|glass)$/.test(id), `${f}: ${name}`);
    if (SURFACES[id]?.m.includes('n') || PALETTE[id]) assert.ok(p.attributes.TEXCOORD_0 !== undefined, `${f}: ${name} has no UVs`);
  }
  const size = d => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(join(d, e.name)) : statSync(join(d, e.name)).size), 0);
  assert.ok(size(ASSETS) < 14e6, `${(size(ASSETS) / 1e6).toFixed(1)} MB`);
});

test('materials carry their maps, relief and finish from the low tier up', async () => {
  for (const detail of [1, 2]) {
    const { parts } = await K.load(renderer({ detail }), 'probe');
    for (const [id, s] of Object.entries(SURFACES)) {
      const m = parts[id].material;
      if (s.kind) {
        assert.ok(m.map && m.normalMap && m.roughnessMap, id);
        assert.equal(m.userData.finish.kind, s.kind);
        assert.deepEqual(m.clone().userData.pom, s.pom, `${id} relief survives cloning`);
      }
      if (s.decal) assert.equal(m.userData.finish, false);
    }
    for (const id in PALETTE) assert.ok(parts['pal_' + id].material.normalMap && parts['pal_' + id].material.roughnessMap, id);
    assert.equal(parts.far.userData.pom, false);
    assert.equal(parts.pane.material.metalness, 0);
    assert.equal(parts.host_fine.parent === parts.host, detail >= 2);
    if (detail >= 2) assert.equal(parts.host_fine.position.y, 0);
    K.trim(0);
  }
  const { parts } = await K.load(renderer({ detail: 0 }), 'probe');
  assert.ok(parts.pavers.material.map && !parts.pavers.material.normalMap && !parts.pavers.material.userData.pom);
  assert.equal(parts.pavers.material.roughness, SURFACES.pavers.rough);
  K.trim(0);
});

test('glass is a smooth dielectric whose shader survives cloning', () => {
  const g = K.glass();
  assert.equal(g.metalness, 0); assert.ok(g.roughness < 0.1 && g.transparent);
  assert.equal(g.clone().customProgramCacheKey(), g.customProgramCacheKey());
});

test('phones hold smaller textures and desktop keeps them whole', () => {
  assert.equal(K.texCap({ detail: 2 }, true), 0);
  assert.equal(K.texCap({ detail: 3, handheld: true }, true), 0);
  assert.ok(K.texCap({ detail: 2, handheld: true }, true) > 0 && K.texCap({ detail: 2, handheld: true }, false) > 0);
  assert.ok(K.texCap({ detail: 1 }, true) <= K.texCap({ detail: 2, handheld: true }, true));
});

test('towers near the flight paths get lit facades on every tier', () => {
  const list = city();
  for (let d = 0; d < NEAR_FACADE_M.length; d++) {
    assert.ok(NEAR_FACADE_M[d] >= 100);
    const near = list.filter(b => nearFacade(b, AIR_PATHS, d));
    assert.ok(near.length > 10 && near.length < list.length, `${near.length} of ${list.length}`);
    for (const b of list) if (AIR_PATHS.some(p => gapTo(b, p) < 100)) assert.ok(near.includes(b), b.id);
  }
});

test('clutter stays off anchors, props, cover and routes', () => {
  for (const id in DRESS) {
    const def = sets[id], D = DRESS[id], free = clearance(def, D), { items, stains } = scatter(id, def);
    assert.ok(items.length && stains.length, id);
    for (const i of items) assert.ok(free(i.kind, i.x, i.y, i.z, i.put), `${id}: ${i.kind} at ${i.x.toFixed(1)}, ${i.z.toFixed(1)}`);
    for (const s of stains) assert.ok(s.mark in MARK, s.mark);
    assert.deepEqual(scatter(id, def), { items, stains });
    const few = scatter(id, def, density({ detail: 1 }));
    assert.ok(few.items.length <= items.length && few.stains.length < stains.length);
    assert.equal(scatter(id, def, density({ detail: 0 })).items.length, 0);
    // One merged mesh per set, cheap enough for phones.
    const g = clutterGeometry(scatter(id, def, density({ detail: 2 })).items);
    assert.ok(g.attributes.position.count / 3 < 20000, `${id}: ${g.attributes.position.count / 3} triangles`);
  }
  assert.ok(density({ detail: 2, handheld: true }) < density({ detail: 2 }));
});

test('every kind of clutter builds sound geometry', () => {
  for (const kind in KINDS) for (const v of [0.1, 0.5, 0.9]) {
    const g = clutterGeometry([{ kind, x: 0, y: 0, z: 0, yaw: 0, s: 1, v }]);
    for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite), kind);
    assert.ok(g.attributes.position.count > 0, kind);
    assert.ok(g.boundingBox.max.y < KINDS[kind].h + 0.35 && g.boundingBox.min.y > -0.1, `${kind} spans ${g.boundingBox.min.y}..${g.boundingBox.max.y}`);
  }
  // Chamfered boxes face outward.
  const b = chamferBox(2, 1, 0.5, 0.05), p = b.attributes.position, at = i => new THREE.Vector3().fromBufferAttribute(p, i).add(new THREE.Vector3(0, -0.5, 0));
  for (let i = 0; i < p.count; i += 3) {
    const [a, c, d] = [at(i), at(i + 1), at(i + 2)], n = c.clone().sub(a).cross(d.clone().sub(a));
    assert.ok(n.dot(a) > 0);
  }
});

test('light shafts are wired to their sets and thin out on lower tiers', () => {
  const views = readdirSync(join(ACT, 'view')).map(f => readFileSync(join(ACT, 'view', f), 'utf8')).join('\n');
  for (const id in sets) assert.ok(BEAMS[id], `${id} has no light shafts`);
  for (const [id, set] of Object.entries(BEAMS)) {
    assert.ok(views.includes(`'${id}'`), id);
    for (const [name, b] of Object.entries(set)) {
      assert.ok(['shaft', 'cone', 'blinds', 'holes'].includes(b.type), name);
      assert.ok([...b.pos, ...(b.target || [])].every(Number.isFinite) && (b.target || b.sun), name);
      if (b.when) assert.ok(views.includes(`rays.set('${b.when}'`) || views.includes(`.set('${b.when}'`), `${id}/${name} is never driven`);
    }
    const n = q => beamsFor(id, q).length;
    assert.equal(n({ detail: 0 }), 0);
    assert.ok(n({ detail: 1 }) <= n({ detail: 2 }) && n({ detail: 2 }) <= n({ detail: 3 }));
    assert.equal(n({ detail: 2, handheld: true }), n({ detail: 1 }));
  }
  const R = renderer(), rays = K.beams(R, 'gov-shaft');
  const landing = R.vols.find(v => v.pos[1] === BEAMS['gov-shaft'].landing.pos[1]);
  assert.equal(landing.intensity, 0); assert.ok(!('when' in landing) && !('tier' in landing));
  rays.set('landing', 0.5); assert.equal(landing.intensity, BEAMS['gov-shaft'].landing.intensity / 2);
});

test('shared dressing keeps off the routes and fighting floors', () => {
  const box = k => (Array.isArray(k) ? k : k.box), inside = (b, x, z) => x >= b[0] && z >= b[1] && x <= b[2] && z <= b[3];
  for (const [id, def] of Object.entries(sets)) {
    const d = def.env.dress;
    assert.ok(id in SHARED && d === SHARED[id], id);
    if (d === false) continue;
    assert.deepEqual(JSON.parse(JSON.stringify(d)), d, `${id}: plain data`);
    for (const k of d.keepOut) assert.ok(box(k).length === 4 && box(k).every(Number.isFinite), id);
    for (const k of DRESS[id].keep) assert.ok(d.keepOut.includes(k), `${id} keeps ${k} clear`);
  }
  const roof = SHARED['gov-roof'].keepOut.map(box);
  for (const a of ['duel', 'agent', 's1', 's3', 's7', 'board']) assert.ok(roof.some(b => inside(b, sets['gov-roof'].anchors[a][0], sets['gov-roof'].anchors[a][2])), a);
  assert.ok(SHARED['gov-lobby'].keepOut.map(box).some(b => inside(b, 0, -7)));
  assert.equal(sets['gov-lobby'].variants.wrecked.env.dress, SHARED['gov-lobby:wrecked']);
});

test('every set states how worn it is and keeps fog, occlusion and rim light', () => {
  for (const [id, def] of Object.entries(sets)) {
    const e = def.env;
    assert.ok(e.finish && Object.values(e.finish).every(v => v > 0), id);
    for (const k of ['fog', 'ao', 'vol', 'fill', 'dof', 'hdri', 'contact', 'grounding', 'playDof']) assert.ok(e[k] !== false && e[k] !== 0, `${id} turns off ${k}`);
    assert.ok((e.bloom ?? 0) <= 0.1, id);
  }
});

// ------------------------------------------------------------ depth of field
const ON = 1.2;   // the renderer skips depth of field below this many pixels at 1080p
const blur = (fov, r) => FR.lensGain(fov, r.focus) * r.aperture;
const drawn = (fov, r) => lensBlur({ aperture: r.aperture, focus: r.focus, tanY: Math.tan(fov * Math.PI / 360), h: 1080, T: GFX });

test('the lens model agrees with the renderer', () => {
  for (const [fov, focus] of [[40, 2], [45, 4], [60, 12]]) {
    const gain = FR.lensGain(fov, focus);
    assert.ok(Math.abs(drawn(fov, { focus, aperture: 10 / gain }).scale * 2 - 10) < 0.5);
    assert.ok(drawn(fov, { focus, aperture: (ON + 0.1) / gain }) && !drawn(fov, { focus, aperture: (ON - 0.1) / gain }));
  }
  assert.ok(TUNE.lensBlurMinPx > ON);
});

test('the lens opens up for people in medium shots and leaves the rest alone', () => {
  const one = [{ z: 8, hold: true }];
  assert.ok(FR.lensGain(50, 8) * 0.1 < ON);
  assert.ok(blur(50, FR.lens({ fov: 50, focus: 8, aperture: 0.1, people: one })) >= TUNE.lensBlurMinPx - 1e-6);
  assert.equal(FR.lens({ fov: 50, focus: 8, aperture: 0, people: one }).aperture, 0);
  assert.ok(Math.abs(FR.lens({ fov: 50, focus: 8, aperture: 0.1 }).aperture - 0.1) < 1e-9, 'nobody there');
  assert.ok(Math.abs(FR.lens({ fov: 32, focus: 1, aperture: 0.6, people: [{ z: 1, hold: true }] }).aperture - 0.6) < 1e-9, 'close-ups keep their own');
  assert.ok(Math.abs(FR.lens({ fov: 50, focus: 60, aperture: 0.2, people: [{ z: 60, hold: true }] }).aperture - 0.2) < 1e-9);
  // A second person further back stays sharp.
  const two = [{ z: 6, hold: true }, { z: 10, hold: true }], r = FR.lens({ fov: 40, focus: 6, aperture: 0.05, people: two });
  assert.ok(FR.blurAt(blur(40, r), r.focus, 10) <= TUNE.lensHoldPx + 1e-6);
  // Focus moves only when asked.
  assert.equal(FR.lens({ fov: 40, focus: 12, aperture: 0.3, people: one }).focus, 12);
  assert.equal(FR.lens({ fov: 40, focus: 12, aperture: 0.3, people: one, pull: true }).focus, 8);
  assert.equal(FR.lens({ fov: 40, focus: 12, aperture: 0.3, on: 3 }).focus, 3);
});

async function rig(body, set = 'gov-roof') {
  const g = new Game(makeEnv(), { headless: true, quiet: true }), out = { g };
  await g.start({ id: 'rig', lines: {}, beats: [{ id: 'b', set, async run(g) { FR.install(g, C.headOf); await body(g); await g.until(() => false); } }] });
  out.run = async sec => { for (let i = 0; i < Math.round(sec * 30); i++) { g.step(1 / 30); await flush(); } };
  await out.run(0.1);
  return out;
}

test('scripted cameras follow their subject and hand the lens back', async () => {
  let a;
  const r = await rig(g => { a = g.spawn('neo', 'neo', [0, 0, 0, 0]); });
  const { g } = r, c = g.cam;
  C.cam(g, [0, 1.6, 4], [0, 1.6, -10], { fov: 46, aperture: 0.3, focus: a });
  assert.ok(Math.abs(c.focus - 4) < 0.3);
  a.place([0, 0, -2, 0]); await r.run(0.2);
  assert.ok(Math.abs(c.focus - 6) < 0.3);
  assert.ok(blur(c.fov, c) > ON);
  g.cam.shot({ pos: [0, 1.6, 4], look: [0, 1.6, 0], focus: 2, aperture: 0.5 });
  C.ride(g, () => ({ pos: [0, 1.6, 6], look: [0, 1.6, -2], fov: 50 }), { aperture: 0.1 });
  await r.run(0.2);
  assert.ok(Math.abs(c.focus - 8) < 0.01, 'a driven camera drops the last shot\'s focus');
  assert.ok(blur(c.fov, c) >= TUNE.lensBlurMinPx - 0.01);
  const held = c.aperture; await r.run(0.5); assert.ok(Math.abs(c.aperture - held) < 1e-6, 'no drift');
  C.cam(g, [0, 1.6, 6], [0, 1.6, -2], { aperture: 0.1, lens: false });
  await r.run(0.2); assert.equal(c.aperture, 0.1);
  c.drive(k => { k.pos = [0, 1.6, 6]; k.look = [0, 1.6, -2]; }); c.aperture = 0.1;
  await r.run(0.2); assert.equal(c.aperture, 0.1, 'cameras driven from elsewhere are left alone');
  c.follow({ target: a }); await r.run(0.1); assert.equal(c.aperture, 0);
});

test('most cinematic shots have depth of field', async () => {
  let shots = 0, on = 0;
  for (const ch of CHAPTERS.filter(c => c.act === 'rescue')) {
    let cut = -1, age = 0;
    await autoplay(ch.id, { quick: true, each(g) {
      const c = g.cam; if (!g.cine || c.mode === 'follow') return;
      if (cut !== c.cuts) { cut = c.cuts; age = 0; }
      if (++age !== 4) return;
      assert.ok(Number.isFinite(c.focus) && Number.isFinite(c.aperture));
      shots++; if (drawn(c.fov, c)) on++;
    } });
  }
  assert.ok(shots > 50 && on / shots > 0.85, `${on} of ${shots}`);
});

// ------------------------------------------------------------ contact staging
test('hands reach what they hold', async () => {
  const seen = new Set();
  for (const [id, beat] of [['plan', 'choice'], ['plan', 'alone'], ['lobby', 'elevator']]) {
    const ch = await loadChapter(id);
    await autoplay(ch, { quick: true, single: true, beat: ch.beats.findIndex(b => b.id === beat), each(g) {
      for (const a of g.actors.values()) if (a.data.pair?.kind === 'grip') {
        seen.add(beat);
        const m = g.actor(a.data.pair.with), h = C.headOf(a), k = C.headOf(m);
        assert.ok(!a.base.startsWith('sit'), `${beat}: ${a.id} grips from a seat`);
        assert.ok(Math.hypot(h[0] - k[0], h[1] - k[1], h[2] - k[2]) < 0.5, `${beat}: ${a.id} is out of reach`);
      }
      for (const a of g.actors.values()) for (const p of Object.values(a.ik || {})) {
        seen.add(beat);
        assert.ok(!a.base.startsWith('sit'), `${beat}: ${a.id} reaches from a seat`);
        const reach = Math.hypot(p[0] - a.pos[0], p[1] - a.pos[1] - 1.45, p[2] - a.pos[2]);
        assert.ok(reach < 0.8, `${beat}: ${a.id} reaches ${reach.toFixed(2)} m`);
      }
    } });
  }
  assert.equal(seen.size, 3);
});

test('the cartwheel camera aims high enough for the coat', async () => {
  let a;
  const r = await rig(g => {
    a = g.hero('neo:coat', [-1.7, 0, 2, Math.PI], { kit: 'hero' });
    const t = g.spawn('foe', 'soldier', [0, 0, -8, 0]);
    g.bg(() => stunt(g, a, t, { kind: 'cartwheel', to: [1.7, 0, 1.2] }));
  }, 'gov-lobby');
  await r.run(0.3);
  assert.equal(r.g.cam.mode, 'custom');
  assert.ok(Math.abs(r.g.cam.look[1] - a.pos[1] - 1.3) < 0.05);
});
