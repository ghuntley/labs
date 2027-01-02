import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { stage, finite, bytes, winding, GAME } from '../heroes/harness.mjs';
import { readGlb } from '../../../games/shrek/heroes/shared/glb.js';
import { CAST, CLIPS, HAND_PROPS, castInfo } from '../../../games/shrek/engine/vocab.js';
import { FOLK } from '../../../games/shrek/folk/cast.js';
import { KINDS, MOODS } from '../../../games/shrek/folk/crowd.js';

const GRIPS = 'upright weapon pole bow gun hang two shield read small'.split(' ');

const ids = Object.keys(CAST).filter(id => CAST[id].by === 'folk');

test('every folk model has sound triangles on every LOD', async () => {
  for (const f of readdirSync(GAME + '/assets/folk')) {
    if (!f.endsWith('.glb')) continue;
    const m = await readGlb(await bytes('assets/folk/' + f));
    for (const p of m.parts) winding(p).forEach((w, i) => assert.ok(w > (i ? 0.7 : 0.9), `${f} ${p.name} lod ${i}: ${w.toFixed(2)}`));
  }
});

test('every folk costume builds and moves', async () => {
  const { make } = await stage(1);
  for (const id of ids) for (const look of CAST[id].looks) {
    const c = castInfo(`${id}:${look}`); assert.ok(FOLK[id], id);
    const { a, fig, run } = await make(`${id}:${look}`, { seed: 3 });
    assert.ok(fig.loaded, `${id}:${look}`);
    assert.ok(c.rig === 'own' || Math.abs(fig.height - c.h) < c.h * 0.25, `${id}:${look} height ${fig.height}`);
    run(0.2, 0.1); a.play('nod'); run(0.3, 0.1);
    assert.equal(finite(fig), null, id);
    if (c.rig === 'own') { assert.ok(fig.animate, id); for (const s of ['mouth', 'head']) assert.ok(fig.hasSocket(s)); }
    else for (const b of ['hips', 'head', 'handR', 'footL']) assert.ok(fig.bones[b], `${id} ${b}`);
    fig.dispose();
  }
});

test('groups vary with the seed', () => {
  for (const id of ['villager', 'villagerf', 'knight', 'merryman', 'dwarf', 'witch']) {
    const seen = new Set(); for (let s = 0; s < 6; s++) { const d = FOLK[id](CAST[id].looks[0], { seed: s }); seen.add(JSON.stringify([d.model, d.show, d.pal])); }
    assert.ok(seen.size > 3, id);
  }
});

test('self-animated folk perform every clip', async () => {
  const { make } = await stage(0);
  for (const id of ['mirror', 'bird', ...CAST.critter.looks.map(l => 'critter:' + l)]) {
    const { a, fig, run } = await make(id);
    for (const c in CLIPS) { if (CLIPS[c].loop) { a.halt(); a.pose(c); } else { a.pose('idle'); a.play(c); } run(0.2, 0.1); assert.equal(finite(fig), null, `${id} ${c}`); }
    a.halt(); a.pose('idle'); a.speed = 1; fig.setFx('inflate', 1); a.line = { text: 'hello', dur: 1, t: 0 }; a.gaze = [1, 1, 2]; run(0.5, 0.1);
    assert.equal(finite(fig), null, id); fig.dispose();
  }
});

test('the mirror shows a picture in its glass', async () => {
  const { make } = await stage(0), { a, fig, run } = await make('mirror');
  const THREE = await import('../../../games/shrek/vendor/three.module.min.js');
  run(0.2); assert.equal(fig.glassU.uGlass.value.x, 0);
  const rt = new THREE.WebGLRenderTarget(64, 64); fig.show(rt); run(2, 0.1);
  assert.equal(fig.glassU.uPic.value, rt.texture); assert.ok(fig.glassU.uGlass.value.x > 0.9 && fig.ghostU.uGhost.value.x < 0.1);
  fig.show(null); run(2, 0.1); assert.ok(fig.ghostU.uGhost.value.x > 0.9);
  a.data.picture = rt.texture; run(2, 0.1); assert.ok(fig.glassU.uGlass.value.x > 0.9);
});

test('every hand prop has a model and sits in the hand', async () => {
  const { cast, make } = await stage(1);
  const { a, fig, run, ctx } = await make('villager');
  for (const id of HAND_PROPS) {
    const o = cast.prop(id); assert.ok(o, id); await cast.ready();
    let meshes = 0; o.traverse(m => { if (m.isMesh) meshes++; }); assert.equal(meshes, 1, id);
    assert.ok(GRIPS.includes(o.userData.grip), id);
    a.hold(id); fig.attach('handR', o); ctx.held = { handR: { id, obj: o } };
    for (const c of ['idle', 'eat', 'smash_prop', 'play_music']) { fig.motion = { clip: c }; run(0.1, 0.05); }
    o.updateMatrixWorld(true);
    assert.ok(o.children[0].matrixWorld.elements.every(Number.isFinite), id);
    o.removeFromParent(); assert.equal(fig.heldProps.size, 0); a.hold(null);
  }
  assert.equal(cast.prop('no_such_prop'), null);
  for (const id of ['torch', 'candle', 'earwax_candle', 'lantern']) assert.ok(cast.prop(id).userData.flame?.isObject3D, id);
});

test('props scale with their holder and ride in a mouth', async () => {
  const { cast, make } = await stage(0);
  const size = async who => { const { fig, run } = await make(who); const o = cast.prop('sword'); await cast.ready(); fig.attach(fig.info.rig === 'biped' ? 'handR' : 'mouth', o); run(0.1); return o.children[0].scale.x; };
  assert.ok(await size('shrek') > await size('fiona'));
  assert.ok(await size('gingy') < 0.5);
  assert.ok(await size('donkey') > 0.5);
});

test('every crowd kind builds and performs every mood', async () => {
  const { cast } = await stage(1);
  for (const kind of Object.keys(KINDS)) {
    const C = cast.crowd(12, { kind, area: [-5, -5, 5, 5], mood: 'idle', seed: 2 }); await cast.ready();
    assert.equal(C.count, 12); assert.ok(C.object.isObject3D);
    C.set(0, [1, 0, 1], 0.5); C.update(0.1);
    assert.ok(C.object.children.some(m => m.geometry.drawRange.count > 0), kind);
    const before = C.data.slice();
    for (const m of Object.keys(MOODS)) { C.mood(m); for (let i = 0; i < 6; i++) C.update(0.2); assert.ok(C.data.every(Number.isFinite), `${kind} ${m}`); }
    assert.notDeepEqual(C.data, before);
    C.mood('nonsense'); assert.equal(C.current, 'idle');
    C.look([0, 1, 10]); C.show(1, false); C.update(0.1);
    C.dispose(); assert.equal(C.object.children.length, 0);
  }
  const empty = cast.crowd(0); empty.update(0.1); empty.dispose();
});

test('seated crowds lower their hips to the seat', async () => {
  const { cast } = await stage(1);
  const C = cast.crowd(1, { kind: 'wedding', mood: 'idle', seed: 1 }); await cast.ready(); C.set(0, [0, 0, 0], 0);
  const hip = () => { const f = C.figures[0], y = f.B.J[0].y, d = C.data; return d[5] * y + d[7]; };
  C.figures[0].v = 0.9; C.update(0.1); const up = hip();
  C.mood('sit'); for (let i = 0; i < 10; i++) C.update(0.2);
  assert.ok(hip() < up - 0.2 && Math.abs(hip() - 0.57) < 0.1, `${up} -> ${hip()}`);
});
