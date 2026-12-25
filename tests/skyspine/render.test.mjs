import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../games/skyspine/vendor/three.module.min.js';
import { CHUNK, chunk, place, origin, track } from '../../games/skyspine/js/course.js';
import { Batch } from '../../games/skyspine/js/geometry.js';
import { field, normals, dataMap, enamel } from '../../games/skyspine/js/materials.js';
import { followSun, SUN } from '../../games/skyspine/js/light.js';
import { basin, basinLevel, reflectCamera, tarns } from '../../games/skyspine/js/water.js';
import { bloom } from '../../games/skyspine/js/bloom.js';
import { cockpit, rider, trickPose } from '../../games/skyspine/js/bike.js';
import { racer, tricks } from '../../games/skyspine/js/race.js';
import { decode, encode } from '../../games/skyspine/js/net.js';

test('local and wire rigs share a centred turn, independent headset pivots and articulated air poses', () => {
  const scene = new T.Scene(), local = rider(scene), remote = rider(scene), base = origin(400);
  const r = { ...racer(50055), air: 8 };
  const update = (flip, trick = '', phase = 0.5) => {
    Object.assign(r, { flip, flipPhase: flip ? phase : 0, trick, phase: trick ? phase : 0 });
    local.update(r, 1, base);
    remote.update(decode(encode(r, 1)), 4, base);
    scene.updateMatrixWorld();
    for (const part of ['turn', 'bike', 'frame', 'fork', 'hips']) {
      assert.deepEqual(local[part].matrixWorld.elements, remote[part].matrixWorld.elements);
      assert.ok(local[part].matrixWorld.elements.every(Number.isFinite));
    }
  };
  update('backflip');
  assert.equal(local.turn.rotation.x, Math.PI);
  const pivot = local.turn.getWorldPosition(new T.Vector3());
  update('frontflip');
  assert.equal(local.turn.rotation.x, -Math.PI);
  for (const [id, sign] of [['corkLeft', 1], ['corkRight', -1]]) {
    update(id);
    assert.equal(local.turn.rotation.z, sign * Math.PI);
    assert.ok(local.turn.rotation.y * sign > 0.5);
    assert.deepEqual(local.turn.getWorldPosition(new T.Vector3()), pivot);
  }
  // The rear hub actually travels around the headset while the front hub
  // stays on the fork, even with the entire rider inverted.
  const hub = part => local.bike.worldToLocal(part.children[0].getWorldPosition(new T.Vector3()));
  update('backflip', 'tailwhip');
  assert.equal(local.turn.rotation.x, Math.PI);
  assert.ok(hub(local.frame).z < -1 && hub(local.fork).z < -0.2);
  assert.equal(local.frame.rotation.y, Math.PI); assert.equal(local.fork.rotation.y, 0);
  update('corkLeft', 'barspin');
  assert.ok(hub(local.frame).z > 1 && hub(local.fork).z > 0.2);
  assert.equal(local.frame.rotation.y, 0); assert.equal(local.fork.rotation.y, Math.PI);
  update('', 'tabletop');
  assert.ok(Math.abs(T.MathUtils.radToDeg(local.bike.rotation.z) - 70) < 1 && local.hips.rotation.z < 0.5);
  const foot = (rig, i) => rig.hips.parent.worldToLocal(new T.Vector3(0, -0.37, 0.13).applyMatrix4(rig.legs[i].calf.matrixWorld));
  update('', 'superman');
  assert.ok(local.hips.position.y > 1.3 && local.hips.rotation.x < -0.8);
  for (let i = 0; i < 2; i++) {
    const boot = foot(local, i);
    assert.ok(boot.z > 1.27 && Math.abs(boot.y - local.hips.position.y) < 0.15);
    const grip = new T.Vector3(i ? -0.35 : 0.35, 1.078, -0.431);
    assert.ok(local.arms[i].wrist.distanceTo(grip) < 0.001);
  }
  update('frontflip', 'noHander');
  for (const rig of [local, remote]) for (const { wrist } of rig.arms) {
    assert.ok(wrist.y > 1.65 && Math.abs(wrist.x) > 0.7);
  }
  update('', 'nacNac');
  for (const rig of [local, remote]) assert.ok(foot(rig, 0).x < -0.5 && foot(rig, 0).y > foot(rig, 1).y + 0.4);
  update('');
  assert.ok(!local.turn.rotation.x && !local.bike.rotation.z && !local.frame.rotation.y && !local.fork.rotation.y);
  assert.equal(local.hips.position.y, 1);
});

test('POV full turns and cockpit tricks move distinct assemblies without rebuilding the cockpit', () => {
  const draw = cockpit(), r = { ...racer(66), air: 8 };
  let cockpitScene, matrices;
  const renderer = { clearDepth() {}, render(scene, camera) {
    if (cockpitScene) assert.equal(scene, cockpitScene);
    cockpitScene = scene;
    scene.updateMatrixWorld();
    matrices = [];
    scene.traverseVisible(m => { if (m.isMesh) matrices.push(...m.matrixWorld.elements); });
    assert.ok([...matrices, ...camera.projectionMatrix.elements].every(Number.isFinite));
  } };
  for (const aspect of [390 / 844, 844 / 390, 320 / 568]) {
    const poses = new Set();
    for (const [id, move] of Object.entries(tricks)) {
      Object.assign(r, move.flip ? { flip: id, flipPhase: 0.33, trick: '', phase: 0 } :
        { flip: '', flipPhase: 0, trick: id, phase: 0.33 });
      draw(renderer, r, aspect, 0);
      const { pitch, yaw, roll } = trickPose(r);
      poses.add(JSON.stringify([pitch, yaw, roll, matrices]));
    }
    assert.equal(poses.size, Object.keys(tricks).length);
  }
  for (const [id, axis, sign] of [['frontflip', 'pitch', -1], ['backflip', 'pitch', 1], ['corkLeft', 'roll', 1],
    ['corkRight', 'roll', -1], ['tailwhip', 'whip', 1], ['barspin', 'bars', 1]]) {
    let angle = 0;
    for (let i = 1; i <= 100; i++) {
      const pose = trickPose({ flip: id, flipPhase: i / 100, trick: id, phase: i / 100 });
      assert.ok(sign * pose[axis] > angle);
      angle = sign * pose[axis];
    }
    assert.equal(angle, 2 * Math.PI);
  }
});

test('seeded relief is repeatable, wraps its central differences and stays in linear space', () => {
  const noise = field(128, 64, 11);
  assert.deepEqual(noise, field(128, 64, 11));
  assert.notDeepEqual(noise, field(128, 64, 12));
  const bytes = normals(noise, 128, 64, 2);
  for (let i = 0; i < bytes.length; i += 4) {
    const length = Math.hypot(bytes[i]-128, bytes[i+1]-128, bytes[i+2]-128);
    assert.ok(length > 125 && length < 130 && bytes[i+2] > 128 && bytes[i+3] === 255);
  }
  const wrapped = normals([0,0,1, 0,0,0, 1,0,0], 3, 3, 1);
  assert.ok(wrapped[0] > 128 && wrapped[1] < 128); // left and top neighbours wrap
  for (const map of [dataMap(bytes, 128, 64), enamel().roughnessMap]) {
    assert.equal(map.colorSpace, T.NoColorSpace);
    assert.equal(map.wrapS, T.RepeatWrapping);
    assert.equal(map.wrapT, T.RepeatWrapping);
    assert.ok(map.flipY && map.generateMipmaps);
  }
});

test('sun sampling grid stays fixed in absolute light space at a 50 km rebase', () => {
  const sun = new T.DirectionalLight();
  sun.shadow.mapSize.setScalar(1024);
  const targets = [399,400].map(i => {
    const base = origin(i);
    followSun(sun, place(50008,0,0,base),base);
    const p = sun.target.position;
    assert.ok(sun.position.clone().sub(p).normalize().distanceTo(SUN) < 1e-12);
    return p.clone().add(new T.Vector3(0,base.y,base.z));
  });
  assert.ok(targets[0].distanceTo(targets[1]) < 1e-9);
  const across = new T.Vector3(SUN.z,0,-SUN.x).normalize();
  const step = (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x;
  for (const axis of [across, new T.Vector3().crossVectors(SUN,across)]) {
    const d = targets[0].dot(axis) / step;
    assert.ok(Math.abs(d - Math.round(d)) < 1e-8);
  }
});

test('the same seeded tarn, submerged bed and closed bank regenerate on seeks without reaching the trail', () => {
  function lake(id) {
    const c = chunk(id), bank = new Batch(), trees = [], stones = [];
    const { water, bed, level } = basin(c, origin(id), bank, trees, stones);
    assert.ok(trees.length <= 64 && stones.length <= 64);
    assert.deepEqual(water.idx,bed.idx);
    for (let i = 1; i < water.xyz.length; i += 3) {
      assert.equal(water.xyz[i],0);
      assert.ok(bed.xyz[i] <= .02);
    }
    assert.deepEqual(bank.xyz.slice(0,15),bank.xyz.slice(-15));
    assert.ok(Math.abs(level + origin(id).y - basinLevel(c)) < 1e-8);
    for (let s = c.start; s <= c.lip + c.gap; s++) assert.ok(track(s).y > level + origin(id).y);
    return { water, bed, level, bank, trees, stones };
  }
  const before = lake(400);
  for (const id of [-1,0,1,2,3,4,416,8000000]) lake(id);
  assert.deepEqual(lake(400),before);
});

test('rolled reflected camera projects the waterline and clips only the submerged half space', () => {
  const eye = new T.PerspectiveCamera(75, .62, .075, 3000), mirrored = new T.PerspectiveCamera();
  eye.rotation.set(-.4,.26,-.37,'YXZ');
  const points = [399,400].map(i => {
    const base = origin(i), height = basinLevel(chunk(400)) - base.y;
    eye.position.copy(place(400*CHUNK,0,2,base));
    reflectCamera(eye,mirrored,height);
    assert.equal(mirrored.position.y,2*height-eye.position.y);
    const p = new T.Vector3(-12,height,-42 + origin(400).z - base.z);
    const a = p.clone().project(eye), b = p.clone().project(mirrored);
    assert.ok(Math.abs(a.x+b.x) < 1e-9 && Math.abs(a.y-b.y) < 1e-9 && Math.abs(b.z+1) < 1e-9);
    assert.ok(p.clone().setY(height-1).project(mirrored).z < -1);
    assert.ok(p.clone().setY(height+1).project(mirrored).z > -1);
    return b;
  });
  assert.ok(points[0].distanceTo(points[1]) < 1e-9);
});

test('one bounded reflection refreshes immediately on rebase, and bloom falls back without float targets', () => {
  const passes = [];
  const renderer = {
    getContext: () => ({ getExtension: () => null }), clear() {},
    setRenderTarget(t) { this.target = t; },
    render(mesh,camera) { passes.push({ target: this.target, camera }); },
  };
  assert.equal(bloom(renderer,true),null);
  const lake = tarns(renderer,new T.Scene(),true);
  lake.resize(1920,1080);
  const eye = new T.PerspectiveCamera(68,16/9,.075,3000);
  for (const s of [49999,49999.5,50000,50000.1]) {
    const base = origin(Math.floor(s / CHUNK));
    eye.position.copy(place(s,0,2,base));
    lake.render(eye,s,4,base,1);
    assert.equal(renderer.target,null);
  }
  assert.equal(passes.length,2);
  assert.equal(passes[0].camera,passes[1].camera);
  assert.ok(passes[0].camera.layers.isEnabled(2) && !passes[0].camera.layers.isEnabled(0));
  assert.equal(passes[0].target,passes[1].target);
  assert.ok(lake.target.width <= 180 && lake.target.height <= 180);
  lake.dispose();
  renderer.getContext = () => ({ getExtension: () => ({}) });
  const hdr = bloom(renderer,false);
  hdr.resize(1440,810);
  for (let i = 0; i < 2; ++i) hdr.finish();
  const targets = passes.slice(2).map(p => p.target);
  assert.equal(targets.length,8);
  assert.equal(targets[0],targets[2]);
  assert.equal(targets[0],targets[4]);
  assert.equal(targets[1],targets[5]);
  assert.equal(targets[7],null);
  assert.ok(targets[0].width <= 360 && targets[0].height <= 203 && !targets[0].depthBuffer);
  assert.equal(hdr.main.texture.type,T.HalfFloatType);
  hdr.dispose();
});
