import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { stage, finite, bytes, winding, GAME } from '../heroes/harness.mjs';
import { readGlb } from '../../../games/shrek/heroes/shared/glb.js';
import { CAST, CLIPS, castInfo } from '../../../games/shrek/engine/vocab.js';
import { FOLK } from '../../../games/shrek/folk/cast.js';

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
