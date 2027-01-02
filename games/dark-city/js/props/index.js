// Shared prop library. Placeholder boxes.
import { PROPS } from '../core/vocab.js';

export async function createProps(R) {
  return {
    has: id => id in PROPS,
    async preload() {},
    async get(id, o = {}) {
      const [w, h, d] = PROPS[id] || [0.5, 0.5, 0.5];
      const g = new R.THREE.Group(), m = R.box(w, h, d, R.material('wood', o.color ? { color: o.color } : {}));
      m.position.y = h / 2; g.add(m); g.userData.set = () => {};
      return g;
    },
    async held(id) { return R.box(0.05, 0.05, 0.25, 'steel'); },
    async clutter() { return new R.THREE.Group(); },
    dispose() {},
  };
}
