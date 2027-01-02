// Runs the presentation layer in Node with a stand-in renderer, so every set,
// camera shot and effect can be exercised without a GPU.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const J = '../../games/three-body-problem/js/';
export async function headlessView(level = 'low') {
  const noop = () => {};
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? s => ({ width: String(s).length * 10 }) : /Gradient$/.test(k) ? () => ({ addColorStop: noop }) : noop), set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close: noop });
  globalThis.fetch = async u => { try { return new Response(await readFile(fileURLToPath(u))); } catch { return new Response('', { status: 404 }); } };
  const THREE = await import(J + 'gfx/three.js');
  const { QUALITY } = await import(J + 'gfx/renderer.js');
  const { MOODS, makeSky, setSky } = await import(J + 'gfx/sky.js');
  const { Kit } = await import(J + 'gfx/kit.js');
  const { SURF, PLAIN, setLook } = await import(J + 'gfx/mats.js'); setLook(QUALITY[level].look);
  const { Actor, LIB } = await import(J + 'gfx/actors.js');
  const { View } = await import(J + 'view.js');
  const missing = new Set();
  const build = Kit.prototype.build;
  Kit.prototype.build = function (...a) { for (const b of this.b.values()) if (typeof b.mat === 'string' && !SURF[b.mat] && !PLAIN[b.mat] && !this.custom[b.mat] && !/^fac\d$/.test(b.mat)) missing.add('material ' + b.mat); return build.apply(this, a); };
  const clip = Actor.prototype.clip;
  Actor.prototype.clip = function (n) { if (!LIB.clips[n]) missing.add('clip ' + n); return clip.call(this, n); };
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0, 0.002, 0.01);
  const grade = { uFlashCol: { value: new THREE.Color() }, uFadeCol: { value: new THREE.Color() }, uEdge: { value: new THREE.Vector4() } };
  const R = {
    q: { ...QUALITY[level] }, level, scene, cam: new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 5000), sky: makeSky(), torch: new THREE.SpotLight(), focus: new THREE.Vector3(), post: { grade },
    fx: { blur: 0, hurt: 0, flash: 0, fade: 0, glitch: 0, snow: 0, mono: 0, thermal: 0, warp: 0, focus: 5, dof: 0, wipe: 0, lids: 0, mnestic: 0, spiral: 0, edge: 0, gain: 1 }, hemi: new THREE.HemisphereLight(), h: 720,
    setMood(n, o) { if (!MOODS[n]) missing.add('mood ' + n); this.light({ ...MOODS[n], ...o, name: n }); },
    light(M) { this.mood = M; setSky(this.sky, M); }, capture: noop,
    bakeField: noop, setQuality: noop, resize(w, h) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); },
    render() { scene.updateMatrixWorld(); },
  };
  const view = new View(R); view.resize(1280, 720, 1); await view.load();
  return { view, missing, THREE };
}
