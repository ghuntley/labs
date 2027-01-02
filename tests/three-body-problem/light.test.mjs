// Interior light: walls stop lamps, bounce reaches the shade, and every mood has a look.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Soup, Voxels, traceVolume, lampAt } from '../../games/three-body-problem/js/gfx/light-bake.js';
import { lookFor, MOOD_LOOK, SET_LOOK } from '../../games/three-body-problem/js/gfx/light-look.js';

function quad(s, a, b, c, d, col = [0.6, 0.6, 0.6]) { s.tri(...a, ...b, ...c, ...col); s.tri(...a, ...c, ...d, ...col); }
function twoRooms() {
  const lo = [-4.3, -0.33, -2.31], hi = [4.3, 3.3, 2.3], s = new Soup(lo, hi);
  quad(s, [-4, 0, 2], [4, 0, 2], [4, 0, -2], [-4, 0, -2], [0.7, 0.3, 0.2]);
  quad(s, [-4, 3, -2], [4, 3, -2], [4, 3, 2], [-4, 3, 2]);
  quad(s, [-4, 0, -2], [4, 0, -2], [4, 3, -2], [-4, 3, -2]);
  quad(s, [4, 0, 2], [-4, 0, 2], [-4, 3, 2], [4, 3, 2]);
  quad(s, [-4, 0, 2], [-4, 0, -2], [-4, 3, -2], [-4, 3, 2]);
  quad(s, [4, 0, -2], [4, 0, 2], [4, 3, 2], [4, 3, -2]);
  quad(s, [0, 0, -2], [0, 0, 2], [0, 3, 2], [0, 3, -2]);
  s.tri(NaN, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 1);
  const v = new Voxels(lo, hi, 0.1); v.fill(s); return v;
}
const lamp = { x: -2, y: 2.4, z: 0, r: 30, g: 30, b: 30, peak: 30, range: 12, soft: 0.5, cone: -2, dx: 0, dy: -1, dz: 0 };

test('a wall keeps a lamp and its bounce inside one room', () => {
  const vox = twoRooms();
  assert.ok(vox.sees(-3, 1, 0, -1, 1, 1)); assert.ok(!vox.sees(-2, 1, 0, 2, 1, 0));
  const V = traceVolume({ vox, lo: [-4, 0, -2], hi: [4, 3, 2], spacing: 0.5, rays: 32, lamps: [lamp], rooms: [[-4, 0, -2, -0.1, 3, 2], [0.1, 0, -2, 4, 3, 2]] });
  const lit = V.sample(-2, 1.5, 0), dark = V.sample(2, 1.5, 0);
  assert.ok(lit[0] > 0.05, `bounce ${lit[0]}`);
  assert.ok(dark[0] < lit[0] * 0.02, `leak ${dark[0]}`);
  assert.ok(lit[0] > lit[2], 'bounce takes the colour of the floor');
  for (const x of V.sh) assert.ok(Number.isFinite(x));
});

test('light through a window falls only inside its opening', () => {
  const L = { ...lamp, x: 0, y: 4, z: -6, range: 30, ap: { x: 0, y: 2, z: -2, nx: 0, nz: 1, hw: 1, hh: 0.75, blur: 0.02 } };
  assert.ok(lampAt(L, 0, 1, 0) > 0);
  assert.equal(lampAt(L, 4, 1, 0), 0);
  assert.equal(lampAt(L, 0, 3, -4), 0);
});

test('every look is finite and in range', async () => {
  const { MOODS } = await import('../../games/three-body-problem/js/gfx/sky.js');
  for (const n of Object.keys(MOODS)) {
    assert.ok(MOOD_LOOK[n], n);
    const K = lookFor(n, null, !!MOODS[n].inside);
    assert.ok(K.target > 0.02 && K.target < 0.4 && K.meter >= 0 && K.meter <= 1, n);
  }
  for (const n of Object.keys(SET_LOOK)) for (const [k, v] of Object.entries(lookFor('warm', n, true))) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${n}.${k}`);
});

test('outdoor metering follows the light a mood really has', () => {
  const night = lookFor('frost', null, false, { sunK: 0.8, amb: 0.6, night: 1 }), day = lookFor('frost', null, false, { sunK: 2.8, amb: 0.4, night: 0.2 });
  assert.ok(day.target > night.target * 1.5);
});

test('cascaded sun shadows splice into the lighting chunk', async () => {
  const THREE = await import('../../games/three-body-problem/js/gfx/three.js'), { sunChunk, Cascades } = await import('../../games/three-body-problem/js/gfx/light-sun.js');
  const s = sunChunk(THREE.ShaderChunk.lights_fragment_begin);
  assert.ok(s.includes('sunShadow()') && s.includes('UNROLLED_LOOP_INDEX > 0'));
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(), C = new Cascades(scene), cam = new THREE.PerspectiveCamera();
  C.setup(1024); cam.position.set(0, 2, 5); cam.lookAt(0, 1, 0); cam.updateMatrixWorld();
  C.aim(sun, new THREE.Vector3(0.3, 0.8, 0.2).normalize(), cam, new THREE.Vector3(), 28, 2048, true);
  assert.ok(sun.shadow.camera.right < C.far.shadow.camera.right / 4 && C.far.shadow.needsUpdate);
});

test('faces keep a clear ratio of key to fill in dark and bright rooms', async () => {
  const { balance } = await import('../../games/three-body-problem/js/gfx/light-rig.js');
  for (const [lit, shade] of [[[0, 0, 0.05], [0, 0, 0.05]], [[3, 0, 1.5], [2, 0, 1.5]], [[0.5, 0, 0.6], [0.2, 0, 0.5]]]) {
    const B = balance(lit, shade, 2.4, 3.6), at = v => v[0] * B.lamps + v[1] + v[2] * B.amb;
    const L = at(lit) + B.key * 0.8, D = at(shade) + B.fill * 0.8;
    assert.ok(L > 1.8 && L < 3.6, `lit ${L}`); assert.ok(L / D > 2.5, `ratio ${L / D}`);
  }
});

test('the first frame after a cut is drawn without jitter or history', async () => {
  const THREE = await import('../../games/three-body-problem/js/gfx/three.js'), { Post } = await import('../../games/three-body-problem/js/gfx/post.js'), { QUALITY } = await import('../../games/three-body-problem/js/gfx/renderer.js');
  const r = { setRenderTarget() {}, render() {}, setClearColor() {}, clear() {} }, P = new Post(r, QUALITY.high), cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100);
  P.setSize(320, 180); cam.updateMatrixWorld();
  const frame = () => { P.begin(cam); const j = cam.projectionMatrix.elements[8]; P.end(cam); P.render(cam); return [j, P.taa.uniforms.uTaa.value.x]; };
  assert.deepEqual(frame(), [0, 0]);
  const [j, w] = frame(); assert.ok(j !== 0 && w > 0); assert.equal(cam.projectionMatrix.elements[8], 0);
  P.cut = true; assert.deepEqual(frame(), [0, 0]);
  P.dispose();
});

test('two-shots keep more of the room light on the people in them', async () => {
  const { balance } = await import('../../games/three-body-problem/js/gfx/light-rig.js');
  const lit = [6, 0, 3], shade = [5, 0, 3];
  assert.equal(balance(lit, shade, 2.4, 3.8).amb, 0.22);
  const B = balance(lit, shade, 2.4, 3, {}, 0.6);
  assert.ok(B.amb >= 0.6 && B.lamps >= 0.6 && B.key > 0);
});

test('dithered passes hold still on a cut and vary afterwards', async () => {
  const THREE = await import('../../games/three-body-problem/js/gfx/three.js'), { Post } = await import('../../games/three-body-problem/js/gfx/post.js'), { QUALITY } = await import('../../games/three-body-problem/js/gfx/renderer.js');
  const r = { setRenderTarget() {}, render() {}, setClearColor() {}, clear() {} }, P = new Post(r, QUALITY.medium), cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100);
  P.setSize(320, 180); cam.updateMatrixWorld();
  const frame = () => { P.begin(cam); P.end(cam); P.render(cam); return P.ao.uniforms.uPh.value; };
  assert.equal(frame(), 0); const a = frame(), b = frame(); assert.ok(a !== b && b !== 0);
  P.cut = true; assert.equal(frame(), 0);
  P.dispose();
});
