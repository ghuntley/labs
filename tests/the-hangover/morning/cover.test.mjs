// Long-lens coverage in chapters 1-11: authored cuts name real lines, faces stay in frame on wide and tall
// screens, the lens stays out of walls, and conversations are covered on long lenses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../../../games/the-hangover/js/core/chapters.js';
import { loadChapter } from '../../../games/the-hangover/js/core/registry.js';
import { autoplay } from '../../../games/the-hangover/js/core/autoplay.js';
import { inFrame } from '../../../games/the-hangover/js/core/subject.js';
import { lines } from '../../../games/the-hangover/js/core/lines.js';
import { headingTo, wrapAngle } from '../../../games/the-hangover/js/core/math.js';
import { cover, compose } from '../../../games/the-hangover/js/story/morning/cover.js';
import { FEEL, LENS } from '../../../games/the-hangover/js/story/morning/tuning.js';
import { cuts as friday } from '../../../games/the-hangover/js/story/friday/cuts.js';
import { cuts as morning } from '../../../games/the-hangover/js/story/morning/cuts.js';
import { CARCAM, CABCAM } from '../../../games/the-hangover/js/story/morning/kit.js';

const OWN = CHAPTERS.filter(c => c.act === 'friday' || c.act === 'morning');
const scene = async (run, o = {}) => {
  const r = await autoplay({ id: 't', lines: o.lines || {}, scenes: [{ id: 's', title: 's', place: 'yard', run }] }, o);
  assert.ok(!r.error, r.error?.stack || String(r.error));
  return r;
};
const shown = (fov, aspect) => (aspect < 1.2 ? Math.min(75, fov * (1 + (1.2 - aspect) * 0.75)) : fov);

// Every composed shot of every chapter, sampled shortly after it starts.
async function survey(aspect, ids = OWN.map(c => c.id)) {
  const out = [];
  for (const id of ids) {
    let last = null;
    const r = await autoplay(id, { dt: 1 / 15, aspect, each(g) {
      const s = g.cam.shotNow;
      if (!s?.cov || s === last || s.t < 0.3) return;
      last = s;
      const a = g.cam.about; if (!a) return;
      const f = inFrame(g, a.eye, g.cam.pos, g.cam.look, shown(g.cam.fov, aspect));
      out.push({ id: `${id}/${g.line?.id || g.scene.id}`, cov: s.cov, fov: g.cam.fov, f, moving: !!a.trip, clear: g.world.sees(a.eye, g.cam.pos), hidden: (s.hide || []).includes(a) });
    } });
    assert.equal(r.state, 'done', `${id}: ${r.error?.stack || JSON.stringify(r.stuck)}`);
  }
  return out;
}

test('every authored cut belongs to a line and names a known size', async () => {
  for (const [ch, cuts] of Object.entries({ ...friday, ...morning })) {
    const L = (await loadChapter(ch)).lines;
    for (const [id, c] of Object.entries(cuts)) {
      assert.ok(id.endsWith('.*') ? Object.keys(L).some(k => k.startsWith(id.slice(0, -1))) : L[id], `${ch}: no line ${id}`);
      if (typeof c === 'string') assert.ok(LENS[c], `${ch}/${id}: ${c}`);
      else if (c.k) assert.ok(LENS[c.k], `${ch}/${id}: ${c.k}`);
      else if (c.mount) assert.ok(CARCAM[c.mount] && CABCAM[c.mount], `${ch}/${id}: ${c.mount}`);
    }
  }
});

test('conversations play on long lenses with faces in frame and the lens out of walls', async () => {
  const S = await survey(16 / 9);
  assert.ok(S.length > 150, `only ${S.length} composed shots`);
  const fovs = S.map(s => s.fov).sort((a, b) => a - b);
  assert.ok(fovs[fovs.length >> 1] < 26, `median fov ${fovs[fovs.length >> 1]}`);
  const still = S.filter(s => !s.moving);
  assert.deepEqual(still.filter(s => !s.f || Math.abs(s.f.x) > 0.85 || Math.abs(s.f.y) > 0.8).map(s => s.id), []);
  assert.deepEqual(still.filter(s => !s.clear).map(s => s.id), []);
  assert.deepEqual(S.filter(s => s.hidden).map(s => s.id), []);
});

test('faces stay inside a tall frame', async () => {
  const S = await survey(0.46, ['fitting', 'rooftop', 'clues', 'hospital']);
  assert.ok(S.length > 40);
  assert.deepEqual(S.filter(s => !s.moving && (!s.f || Math.abs(s.f.x) > 0.8 || Math.abs(s.f.y) > 0.85)).map(s => s.id), []);
});

test('a single sits off centre and a conversation keeps to one side of the line', async () => {
  const L = lines('# t\nphil {>stu}: This is a fairly ordinary thing to say.\nstu {>phil}: And this is an ordinary reply to it.\nphil {>stu}: Then I answer once more, calmly.\nstu {>phil}: Fine. Let us leave it at that.');
  const sides = [];
  let x;
  await scene(async g => {
    cover(g);
    const a = g.add('phil', [0, 0, -5, Math.PI / 2]), b = g.add('stu', [1.6, 0, -5, -Math.PI / 2]);
    const s = compose(g, a, 'close', { with: b });
    x = inFrame(g, a.eye, s.pos, s.look, s.fov).x;
    g.on('line', () => queueMicrotask(() => sides.push(Math.sign(g.cam.pos[2] + 5))));
    await g.cut(() => g.talk('t'));
    assert.ok(Math.abs(wrapAngle(headingTo(a.pos, b.pos) - Math.PI / 2)) < 0.01);
  }, { lines: L });
  assert.ok(Math.abs(x) > FEEL.leadRoom * 0.4 && Math.abs(x) < 0.6, `x ${x}`);
  assert.equal(sides.length, 4);
  assert.equal(new Set(sides).size, 1, `sides ${sides}`);
});

test('camera helpers pass subject and light through', async () => {
  const K = await import('../../../games/the-hangover/js/story/morning/kit.js');
  await scene(async g => {
    cover(g);
    const a = g.add('phil', [0, 0, -5, 0]);
    K.shot(g, [0, 1.6, -2], a, { light: 'side' });
    assert.equal(g.cam.about, a); assert.equal(g.cam.light, 'side');
    g.cam.frame(a, 'close', { light: 'back' });
    assert.equal(g.cam.about, a); assert.equal(g.cam.light, 'back');
    const car = g.car('car', 'classic', [8, 0, 0, 0]); car.seat(a, 0);
    K.carCam(g, car, 'hood', { ...K.rideCam(g, car, a), light: 'soft' });
    assert.equal(g.cam.about, a); assert.equal(g.cam.light, 'soft');
  });
});
