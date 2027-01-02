// The scenery seam over the game's own assembled places.
import * as THREE from '../gfx/three.js';
import { Scenery } from '../gfx/scenery.js';
import { U } from '../gfx/materials.js';

const C = new THREE.Color();

export class LegacyScenery {
  constructor(R, fx) { this.R = R.host; this.host = new Scenery(R.host, fx.host); }
  get env() { return this.host.env; }
  get flock() { return this.host.flock; }
  get ready() { return !!this.host.root; }
  get root() { return this.host.root; }
  get dressed() { return this.host.dressed; }

  // Resolves false when `alive()` turned false while loading.
  build(L, env, look, alive) { return this.host.build(L, env, look, alive); }
  setLook(env, look) { return this.host.setLook(env, look); }
  show(tag, on) { this.host.show(tag, on); }
  update(dt, t) { this.host.update(dt, t); }
  dispose() { this.host.dispose(); }

  // Named moving parts: lift, song, disc, shell.
  has(name) { return !!this.host.hooks[name]; }
  // key: on, alpha, visible, scale, color (eased toward by `ease` 0..1).
  set(name, key, v, ease = 1) {
    const H = this.host.hooks, h = H[name]; if (!h) return;
    if (key === 'on') h.k = v ? 1 : 0;
    else if (key === 'alpha') h.material.uniforms.uA.value = v;
    else if (key === 'visible') h.visible = v;
    else if (key === 'scale') h.scale.setScalar(v);
    else if (key === 'color') { const c = h.material.uniforms.uC.value.lerp(C.set(v), ease); if (name === 'shell') H.inlay?.material.uniforms.uC.value.copy(c); }
  }
  get(name, key) { const h = this.host.hooks[name]; return !h ? undefined : key === 'on' ? h.k : key === 'visible' ? h.visible : h.material?.uniforms.uA.value; }

  // Take the light as it stands after a change of quality.
  rebase() { if (this.host.env && this.host.root) { this.host.base.fog.copy(this.R.post.grade.uFog.value); this.host.base.hemi = this.R.hemi.intensity; } }
  // Lightning outside the windows.
  lightning(k) {
    U.uPane.value.copy(this.host.base.pane).multiplyScalar(1 + k * 8);
    for (const l of this.host.lights) if (l.storm) l.k = 1 + k * 5;
  }
  // Full outdoor light without fog, for visions seen from afar.
  outdoors() {
    const R = this.R, b = this.host.base;
    R.sun.intensity = b.sun; R.hemi.intensity = b.hemi; R.scene.environmentIntensity = b.env; R.post.grade.uFog.value.w = 0;
  }
}
