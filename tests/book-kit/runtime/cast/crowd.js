// Instanced crowds. Placeholder until the full delivery.
import * as THREE from '../three.js';
export function makeCrowd(cast, opts = {}) {
  const object = new THREE.Group(); object.name = 'crowd';
  return { object, count: opts.count || 0, set() {}, play() {}, update() {}, dispose() { object.removeFromParent(); cast.crowds.delete(this); } };
}
