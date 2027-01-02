import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, existsSync } from 'node:fs';
import { stage, finite, bytes, winding, GAME } from './harness.mjs';
import { readGlb } from '../../../games/shrek/heroes/shared/glb.js';
import { CAST, FACES, VISEMES, castInfo } from '../../../games/shrek/engine/vocab.js';
import { HEROES } from '../../../games/shrek/heroes/cast.js';

const ids = Object.keys(CAST).filter(id => CAST[id].by === 'heroes');
const looks = ids.flatMap(id => CAST[id].looks.map(l => [id, l])).filter(([id, l]) => HEROES[id](l).model.endsWith(`_${l}.glb`));

test('hero models have sound triangles, LODs and textures', async () => {
  for (const f of readdirSync(GAME + '/assets/heroes')) {
    if (!f.endsWith('.glb')) continue;
    const m = await readGlb(await bytes('assets/heroes/' + f));
    for (const t of m.meta.atlas || []) assert.ok(existsSync(`${GAME}/${t}`), t);
    let tris = [0, 0, 0];
    for (const p of m.parts) {
      for (let i = 0; i < 3; i++) tris[i] += p.lods[Math.min(i, p.lods.length - 1)][1] / 3;
      if (p.kind === 'cards' || p.kind === 'soft') continue;
      winding(p).forEach((w, i) => assert.ok(w > (i ? 0.7 : 0.9), `${f} ${p.name} lod ${i}: ${w.toFixed(2)}`));
    }
    assert.ok(tris[0] < 75000, `${f}: ${tris[0]} triangles`);
    assert.ok(tris[1] < tris[0] * 0.7 && tris[2] < tris[1], `${f} LODs ${tris}`);
  }
});

test('every hero costume fits its measurements and performs', async () => {
  const { make } = await stage(2);
  for (const [id, l] of looks) {
    const who = `${id}:${l}`, c = castInfo(who), { a, fig, run } = await make(who);
    assert.ok(fig.loaded, who);
    assert.ok(Math.abs(fig.height - c.h) < 0.1, `${who} height ${fig.height}`);
    assert.ok(Math.abs(fig.J.eyeL.y - c.eye[0]) < 0.08, `${who} eyes at ${fig.J.eyeL.y}`);
    assert.ok(fig.girth !== undefined && fig.body && fig.style, who);
    for (const s of ['handL', 'handR', 'head', 'mouth', 'shoulder', 'back']) assert.ok(fig.hasSocket(s), `${who} ${s}`);
    assert.ok(fig.meta.sockets.shoulder.at[0] < 0);
    for (const b of ['index1L', 'thumb2R', 'pinky3L']) assert.ok(fig.bones[b], `${who} ${b}`);
    for (const s of ['blinkL', 'blinkR', 'jawOpen', 'smileL', 'browUpR', 'pucker', 'funnel']) assert.ok(fig.face.has.has(s), `${who} ${s}`);
    for (const f of FACES) { fig.setFace({ [f]: 1 }); run(1 / 30); }
    for (const v of VISEMES) { fig.setMouth(0.8, v); run(1 / 30); }
    a.play('kick'); a.speed = 2; run(0.6);
    for (const fx of ['mud', 'droop', 'tears', 'dizzy', 'fade']) fig.setFx(fx, 0.5);
    run(0.2);
    assert.equal(finite(fig), null, who);
    fig.dispose();
  }
});

test('the visor of the knight helmet lifts', async () => {
  const { make } = await stage(1), { a, fig, run } = await make('shrek:helmet');
  run(0.1); assert.ok(Math.abs(fig.bones.visor.rotation.x) < 0.01);
  a.data.visor = 1; run(1); assert.ok(fig.bones.visor.rotation.x < -1);
});
