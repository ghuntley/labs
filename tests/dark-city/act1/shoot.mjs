// Renders the waving model for the Shell Beach billboard in the game, on black and on white so that she can be cut out.
//   node tests/dark-city/act1/shoot.mjs [out_dir]     then: python3 tests/dark-city/act1/sign.py
import fs from 'node:fs';
import { launch, serve, open } from '../tools/browser.mjs';

const out = process.argv[2] || `${process.env.ACT1_SRC || '/tmp/act1src'}/model`; fs.mkdirSync(out, { recursive: true });
const N = 1600;
const s = await serve(), b = await launch();
const p = await open(b, `${s.base}/games/dark-city/?trailer=1&q=${process.env.Q || 'high'}`, { w: N, h: N });
p.setDefaultTimeout(600000);
await p.waitForFunction(() => window.__TRAILER__);
const { shots, joints } = await p.evaluate(async N => {
  const A = window.__TRAILER__, R = A.R, T = R.THREE;
  R.resize(N, N);
  const set = { id: 'studio', look: 'interior', interior: true, lookOpts: { meter: 0, exp: 1.3, bloom: 0, vig: 0, grain: 0, fog: 0, haze: 0, amb: [0.3, 0.3, 0.3], gnd: [0.2, 0.17, 0.15], sat: 1.1, shadow: [1, 1, 1], mid: [1, 1, 1], high: [1, 1, 1], olive: 0, lampCast: 0, rim: [0, 0, 0], rimL: 0 },
    build: k => { k.floor(-6, -6, 6, 6, null); k.grow(-6, 0, -6, 6, 6, 6); } };
  await A.scene({ id: 'studio', scenes: [{ id: 'shot', set, cast: {}, beats: [{ k: 'custom', update: () => false }] }] }, 0, { mute: true, idle: true });
  const back = new T.Mesh(new T.PlaneGeometry(20, 20), new T.MeshBasicMaterial({ color: 0x000000, fog: false })); back.position.set(0, 2, -3); A.stage.root.add(back);
  const fig = await A.stage.cast.create('emma_gown', { hero: true, hairColor: 'd8a850' }); A.stage.root.add(fig.root);
  R.light({ type: 'spot', pos: [-1.8, 3.0, 2.4], target: [-0.1, 1.4, 0], color: 0xfff0dc, intensity: 24, range: 10, angle: 0.7, cast: false, priority: 10 });
  R.light({ type: 'point', pos: [1.8, 1.6, 2], color: 0xd0e0ff, intensity: 6, range: 8, cast: false, priority: 9 });
  const cam = { pos: [-0.12, 1.42, 3.4], at: [-0.12, 1.42, 0], fov: 21, ap: 0 };
  const st = { speed: 0, pose: 'idle', mood: 'joy', moodK: 1, look: cam.pos };
  fig.root.rotation.y = -0.3;
  A.cam(() => cam);
  for (let i = 0; i < 60; i++) fig.update(1 / 30, st);
  fig.act('wave', { hold: true });
  for (let i = 0; i < 40; i++) { fig.update(1 / 30, st); if (i % 8 === 0) A.step(1 / 30); }
  const shots = {};
  for (const [tag, c] of [['k', 0], ['w', 4]]) { back.material.color.setScalar(c); for (let i = 0; i < 4; i++) A.step(1 / 60); shots[tag] = A.frame('image/png'); }
  const joints = {};
  for (const n of ['upperArmR', 'foreArmR', 'handR', 'upperArmL', 'foreArmL', 'handL', 'head', 'chest', 'hips', 'neck']) { const v = fig.bone(n).project(R.camera); joints[n] = [v.x * 0.5 + 0.5, 0.5 - v.y * 0.5]; }
  return { shots, joints };
}, N);
for (const [n, d] of Object.entries(shots)) fs.writeFileSync(`${out}/${n}.png`, Buffer.from(d.split(',')[1], 'base64'));
fs.writeFileSync(`${out}/joints.json`, JSON.stringify(joints));
console.log(JSON.stringify(joints));
await b.close(); s.stop();
