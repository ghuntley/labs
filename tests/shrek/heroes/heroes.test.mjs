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
    for (const t of [...(m.meta.atlas || []), ...Object.values(m.meta.skin?.maps || {}), ...(m.meta.graft ? [m.meta.graft] : [])]) assert.ok(existsSync(`${GAME}/${t}`), t);
    let tris = [0, 0, 0];
    for (const p of m.parts) {
      for (let i = 0; i < 3; i++) tris[i] += p.lods[Math.min(i, p.lods.length - 1)][1] / 3;
      if (p.kind === 'cards' || p.kind === 'soft' || p.kind === 'hair' || p.double) continue;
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

test('sculpted heads are grafted on with their own skin and a wide gape', async () => {
  const { make } = await stage(2);
  for (const [id, l] of looks) {
    const { fig, run } = await make(`${id}:${l}`);
    if (fig.meta.graft) {
      assert.ok(fig.skinMat && fig.meta.skin.maps.c1, `${id}:${l} skin`);
      assert.ok(fig.face.has.has('gape'), `${id}:${l} gape`);
      fig.setFace({ roar: 1 }); run(0.5);
      assert.ok(fig.face.W.gape > 0.5 && fig.skinMat.userData.skin.uWr.value.y > 0.5, `${id}:${l} roar`);
      assert.ok(fig.eyeMat.userData.eye.uTurn);
    }
    fig.dispose();
  }
});

test('coarticulated speech opens vowels, shuts closures and lifts the brows on stress', async () => {
  const { makeSpeech, speak } = await import('../../../games/shrek/engine/speech.js');
  const { make } = await stage(2), { a, fig, run } = await make('shrek');
  const T = makeSpeech({ text: 'ma ma', dur: 2 }, { segs: [[0.2, 0.7, 'aa', 1], [0.8, 1.0, 'PP', 1], [1.2, 1.7, 'O', 1]], beats: [[0.4, 1]] });
  const at = (t, face = {}) => { fig.setFace({ ...face, blink: 0 }); fig.setMouth(0, 'A', T.at(t)); run(0.3); return { ...fig.face.W }; };
  const open = at(0.4); assert.ok(open.jawOpen > 0.5 && open.browUpL > 0.1, JSON.stringify(open));
  const shut = at(0.86, { laugh: 1 }); assert.ok((shut.jawOpen || 0) < 0.05 && shut.press > 0.8, JSON.stringify(shut));
  const round = at(1.4, { smile: 1 }); assert.ok(round.funnel > 0.5 && round.smileL < 0.4, JSON.stringify(round));
  a.line = { text: 'What are you doing in my swamp?', dur: 2, t: 0 };
  for (let i = 0; i < 60; i++) { a.line.t += 1 / 30; fig.setMouth(0.5, 'A', speak(a.line)); run(1 / 30); }
  a.line = null; fig.setMouth(0, 'rest', null); fig.setFace({}); run(1);
  assert.ok((fig.face.W.jawOpen || 0) < 0.02);
  fig.setGaze([3, 2, 3]); run(0.2); assert.ok(fig.face.yaw > 0.3);
});
