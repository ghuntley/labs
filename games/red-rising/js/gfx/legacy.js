// The game's original WebGL renderer, bound to the interface in seam.js.
import * as THREE from './three.js';
import { register } from './seam.js';
import { Renderer } from './renderer.js';
import { FX } from './fx.js';
import { Stage, loadRelief } from './stage.js';
import { Figure, loadBody, loadClips, trimBodies, POSES, LIB } from './actors.js';
import { Beast, loadBeast } from './beasts.js';
import { model, instance, trimModels, forgetModels } from './kit.js';
import { sweep } from './assets.js';
import { legacyMaterial, useMaterial } from './materials.js';
import { Contacts } from './dressing.js';

let ringGeo, ringMat;
function ring() {
  ringGeo ||= new THREE.TorusGeometry(1, 0.035, 8, 48);
  ringMat ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.7, 0.25).multiplyScalar(3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  return new THREE.Mesh(ringGeo, ringMat);
}

export default register('legacy', {
  renderer: { create: (canvas, level) => new Renderer(canvas, level) },
  materials: { get: legacyMaterial, use: useMaterial, model, instance, trim: trimModels, forget: forgetModels, sweep,
    stale: (a, b) => a.pom !== b.pom || a.detail !== b.detail },
  actors: { loadClips, loadBody, trimBodies, figure: (def, o) => new Figure(def, o), hasPose: n => !!POSES[n], hasClip: n => !!LIB.clips[n],
    loadBeast, beast: (def, o) => new Beast(def, o) },
  effects: { create: R => new FX(R), ring },
  world: { ready: loadRelief, stage: (R, fx) => new Stage(R, fx), contacts: scene => new Contacts(scene) },
});
