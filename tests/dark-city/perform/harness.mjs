// Figures without a screen, for tests and measurements.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from '../../../games/dark-city/js/vendor/three.js';
import { tier } from '../../../games/dark-city/js/core/quality.js';
import { createCast } from '../../../games/dark-city/js/cast/index.js';
import { createPerform } from '../../../games/dark-city/js/perform/index.js';

globalThis.fetch = async u => { const p = fileURLToPath(String(u).split('?')[0]); return fs.existsSync(p) ? new Response(fs.readFileSync(p)) : new Response('', { status: 404 }); };
export { THREE };
export const ASSETS = new URL('../../../games/dark-city/assets/perform/', import.meta.url);
export const manifest = () => fs.readFileSync(new URL('../voice/manifest.jsonl', import.meta.url), 'utf8').trim().split('\n').map(l => JSON.parse(l));

export async function harness() {
  const R = { THREE, q: tier('min'), capture: true, speech: true, settings: { shake: 1, flash: 1, motion: 1 }, camera: new THREE.PerspectiveCamera(), scene: new THREE.Scene() };
  R.camera.position.set(0, 1.6, 3);
  const cast = await createCast(R, { props: false }), perform = await createPerform(R, { cast });
  const run = (f, s, secs = 1, dt = 1 / 30) => { for (let i = 0; i < Math.round(secs / dt); i++) f.update(dt, s); return f; };
  const make = async (id, s = {}, o = {}, parent = R.scene) => { const f = await cast.create(id, { state: s, seed: id, ...o }); parent.add(f.root); return run(f, s, 0.5); };
  // A small set of boxes [w, h, d, x, y, z] with the driver attached.
  const set = async (boxes = []) => {
    perform.clear(); const root = new THREE.Group(); R.scene.add(root);
    for (const [w, h, d, x, y, z] of boxes) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial()); m.position.set(x, y, z); root.add(m); }
    const g = { actors: new Map(), things: {}, me: null, cam: {}, chapter: { id: 'test' }, aim: x => x, pos: x => x, speakerOf: () => null, partner: () => null };
    const stage = { figs: new Map(), things: new Map(), root, g, rig: { mode: 'shot' }, shot: {} };
    await perform.attach({ THREE, R, root, cast, game: g, stage });
    const put = async (id, at = [0, 0, 0], yaw = 0, s = {}, name = id) => {
      const f = await cast.create(id, { seed: name }); root.add(f.root); f.root.position.set(...at); f.root.rotation.y = yaw; f.root.updateMatrixWorld(true); f.teleport();
      const a = { id: name, model: id, p: at, yaw, show: true, pose: s.pose || null, mood: 'calm', h: f.height, face: () => [at[0], at[1] + f.height * 0.9, at[2]], speed: 0 };
      g.actors.set(name, a); g.me ||= a; const r = { fig: f, a, s: { ...s, actor: a, game: g }, base: { ...s } }; stage.figs.set(name, r); return r;
    };
    const step = (secs = 1, dt = 1 / 30) => { for (let i = 0; i < Math.round(secs / dt); i++) { for (const r of stage.figs.values()) { Object.assign(r.s, r.base); perform.drive(dt, r.s, { a: r.a, g, fig: r.fig, stage }); r.fig.update(dt, r.s); } perform.update(dt, g, stage); } };
    const done = () => { for (const r of stage.figs.values()) r.fig.dispose(); perform.clear(); root.removeFromParent(); };
    return { root, g, stage, put, step, done };
  };
  return { R, cast, perform, run, make, set };
}
export const lineOf = (r, t, o = {}) => ({ key: r.key, id: r.id.split('/')[1], ch: r.id.split('/')[0], text: r.text, mood: r.mood, dir: r.direction, fx: r.fx, t, dur: r.duration, voiced: true, over: false, inner: r.fx === 'mind', ...o });
