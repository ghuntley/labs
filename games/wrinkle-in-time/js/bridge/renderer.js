// The renderer seam over the game's own WebGL renderer.
import * as THREE from '../gfx/three.js';
import { Renderer } from '../gfx/renderer.js';
import { U } from '../gfx/materials.js';
import { makeScreen } from './seams.js';

export { QUALITY, LEVELS } from '../gfx/renderer.js';
const C = new THREE.Color();
const rgb = (out, c) => { C.set(c); out[0] = C.r; out[1] = C.g; out[2] = C.b; return out; };
export { rgb };

export class LegacyRenderer {
  constructor(canvas, level) {
    const h = this.host = new Renderer(canvas, level);
    this.backend = 'legacy'; this.engine = null;
    this.canvas = canvas; this.scene = h.scene; this.cam = h.cam; this.auto = h.auto;
    this.screen = makeScreen(); this.comfort = { shake: 1, flash: 1, motion: 1 };
    h.r.info.autoReset = false; // count every pass of a frame
  }
  get q() { return this.host.q; }
  get level() { return this.host.level; }
  get dyn() { return this.host.dyn; }
  set dyn(v) { this.host.dyn = v; }
  get fixed() { return this.host.fixed; }
  set fixed(v) { this.host.fixed = v; }

  setQuality(level) { this.host.setQuality(level); }
  resize(w, h, dpr) { this.host.resize(w, h, dpr); }
  // Share of full resolution chosen by the frame-rate governor.
  setScale(k) { if (k === this.host.dyn) return; this.host.dyn = k; this.host.resize(this.host.cssW, this.host.cssH, this.host.dpr); }
  // The view already scales what it sends; backends that add their own motion read this.
  setComfort(c) { Object.assign(this.comfort, c); }
  cut() {}
  onLost(f) { this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); f(); }); }

  // The shared beat of a place, and where the player stands.
  pulse(v) { U.uPulse.value = this.host.pulse = v; }
  player(x, y, z) { U.uPlayer.value.set(x, y, z); }
  // Live values of the sky. `burst` is light breaking through the darkness.
  sky(name, v) {
    const d = this.host.sky.u.uDarkD.value;
    if (name === 'burst') { if (v !== undefined) d.w = v; return d.w; }
    return 0;
  }
  flashLight(pos, color, intensity, range, life) { this.host.flashLight(pos, color, intensity, range, life); }

  render(dt, focus) {
    const s = this.screen, g = this.host.post.grade, f = s.focus;
    g.uShift.value.set(s.frost, s.warp, s.flat, s.warm);
    g.uEdge.value.setRGB(s.damageColor[0], s.damageColor[1], s.damageColor[2]);
    g.uFlashCol.value.setRGB(s.flashColor[0], s.flashColor[1], s.flashColor[2]);
    g.uFx.value.set(s.blur, s.damage, s.flash, s.fade);
    g.uDof.value.set(f.distance, f.strength, f.far);
    this.host.r.info.reset(); this.at = focus;
    this.host.render(dt, focus);
  }

  // Cost of the last whole frame.
  stats() {
    const i = this.host.r.info;
    return { backend: this.backend, tier: this.level, width: this.host.w, height: this.host.h, calls: i.render.calls, tris: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries };
  }
  // The frame just drawn, as a data URL. Call in the same task as render(); `again` redraws it first.
  capture(type = 'image/jpeg', quality = 0.92, again = false) { if (again) this.host.render(0, this.at); return this.canvas.toDataURL(type, quality); }
}
