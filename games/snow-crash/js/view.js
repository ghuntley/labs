// Owns the renderer and the scene for the current beat.
import * as THREE from './gfx/three.js';
import { createRenderer } from './seam/renderer.js';
import { loadCommon, loadSurfs } from './seam/materials.js';
import { loadModels } from './gfx/models.js';
import { loadMotion, trimActors } from './seam/actors.js';
import { createEffects, dropEffects } from './seam/effects.js';
import { lensFor, pullFocus } from './gfx/lens.js';
import { Stage } from './world/stage.js';
import { buildRoute } from './world/routes.js';
import { loadCast } from './world/cast.js';
import { RideView } from './view/rideview.js';
import { T, FEEL } from '../core/tuning.js';
import { damp } from '../core/util.js';

const VIEWS = { ride: [RideView, buildRoute] };
export const register = (k, cls, build) => { VIEWS[k] = [cls, build]; };
const kindOf = g => (g.track ? 'ride' : g.mode === 'explore' || g.mode === 'hound' ? 'walk' : g.mode === 'duel' ? 'duel' : g.mode === 'shoot' ? 'shoot' : 'scene');

export const createView = async (canvas, level) => new View(await createRenderer(canvas, level));

export class View {
  constructor(renderer) {
    this.R = renderer;
    this.opts = { shake: 1, flash: 1, motion: 1, dof: 1 };
    this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.fov = 60; this.roll = 0;
    this.trauma = 0; this.kickV = 0; this.lights = []; this.fade = 0; this.slow = 0; this.cine = null; this.gen = 0;
    this.glitch = 0; this.snow = 0; this.hurtV = 0; this.flashV = 0;
  }
  async load() { await Promise.all([loadCommon(), loadMotion(), loadModels(['props'])]); this.fx = createEffects(this.R); }
  setQuality(q) { this.R.setQuality(q); dropEffects(this.fx); this.fx = createEffects(this.R); }
  get level() { return this.R.level; }
  get autoLevel() { return this.R.auto; }
  get scale() { return this.R.dyn; }
  get size() { return [this.R.cssW, this.R.cssH]; }
  resize(w, h, dpr, scale = this.R.dyn) { this.R.dyn = scale; this.R.resize(w, h, dpr); }
  onLost(fn) { this.R.onLost(fn); }
  // Carry on in the same scene with a fresh simulation.
  rebind(g) { this.g = this.v.g = g; this.v.snap = true; this.v.objs.forEach(o => o.removeFromParent()); this.v.objs.clear(); }

  // Build the scene for a simulation. Resolves false if superseded.
  async enter(g) {
    const gen = ++this.gen, [Cls, build] = VIEWS[kindOf(g)];
    const need = Cls.needs(g, this);
    await Promise.all([loadModels(need.models || []), loadCast(need.cast || []), loadSurfs(need.surfs || []), ...(need.wait || [])]);
    if (gen !== this.gen) return false;
    const S = new Stage(this.R, g.seed);
    build(S, g);
    const extras = [...new Set(S.crowd.map(c => c.body))];
    await loadCast(extras);
    if (gen !== this.gen) { S.dispose(); return false; }
    this.clear();
    await S.finish();
    if (gen !== this.gen) { S.dispose(); return false; }
    trimActors(new Set([...(need.cast || []), ...extras]), this.R.q.detail ? 16 : 10);
    this.S = S; this.g = g; this.v = new Cls(this, g, S);
    this.sx = this.sy = 0; this.trauma = this.kickV = this.glitch = this.snow = this.hurtV = this.flashV = this.slow = 0; this.roll = 0;
    Object.assign(this.R.fx, { blur: 0, hurt: 0, flash: 0, glitch: 0, snow: 0, mono: 0, thermal: S.thermal || 0, warp: 0 });
    this.fx.setAmbient(S.night);
    this.R.time = 10;
    return true;
  }
  clear() {
    if (this.v) { this.v.dispose?.(); this.v = null; }
    if (this.S) { this.S.dispose(); this.S = null; }
    this.fx?.clear(); this.fx?.dispose(); this.g = null;
  }
  shake(a) { if (FEEL.shake) this.trauma = Math.min(1, this.trauma + a); }
  kick(a) { this.kickV = Math.max(this.kickV, a); }
  slowmo(s = T.slowMoS) { if (FEEL.slowMo) this.slow = s; }

  handle(e) {
    if (!this.v) return;
    if (e.type === 'hurt' && e.n > 0) { this.hurtV = Math.min(1, this.hurtV + 0.3 + e.n / 30); this.shake(0.2 + e.n / 50); }
    this.v.handle?.(e);
  }

  render(dt) {
    const R = this.R, cam = R.cam;
    if (!this.v) return;
    this.lights.length = 0; this.fx.begin();
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerS * dt); this.kickV = damp(this.kickV, 0, 4, dt);
    this.hurtV = damp(this.hurtV, 0, 3, dt); this.flashV = damp(this.flashV, 0, 6, dt); this.glitch = damp(this.glitch, 0, 2.5, dt); this.snow = damp(this.snow, 0, 3, dt);
    this.roll = 0;
    this.lensK = 0; this.lensD = 0; this.lensAt = null; this.lensCut = false;
    this.v.update(dt);
    if (this.cine) this.cine(this, dt);
    cam.position.copy(this.camPos); cam.up.set(0, 1, 0); cam.lookAt(this.camLook);
    if (this.roll) cam.rotateZ(this.roll);
    const s = this.trauma * this.trauma * this.opts.shake, t = R.time * 30;
    if (s > 0.001) {
      const n = k => Math.sin(t * 1.1 + k) * 0.6 + Math.sin(t * 2.3 + k * 2) * 0.4;
      cam.translateX(n(1) * s * T.shakeMaxM); cam.translateY(n(2) * s * T.shakeMaxM); cam.rotateZ(n(3) * s * T.shakeMaxDeg * 0.0175);
    }
    // keep a usable horizontal view on tall screens
    let fov = this.fov; if (cam.aspect < 1.2) fov = Math.min(100, fov * (1 + (1.2 - cam.aspect) * 0.55));
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    // frame the scene beside a docked puzzle panel
    const dock = this.g?.mode === 'puzzle' && !this.cine && !this.g.narr?.coda, tall = cam.aspect < 1;
    const sx = dock && !tall ? 0.17 : 0, sy = dock && tall ? 0.06 : 0;
    this.sx = dt ? damp(this.sx || 0, sx, 5, dt) : sx; this.sy = dt ? damp(this.sy || 0, sy, 5, dt) : sy;
    if (Math.abs(this.sx) + Math.abs(this.sy) > 0.002) cam.setViewOffset(1000, 1000, this.sx * 1000, this.sy * 1000, 1000, 1000);
    else if (cam.view?.enabled) cam.clearViewOffset();
    const C = this.S.contacts; C.begin(); this.v.contacts?.(C); C.end();
    this.S.update(dt, R.time, cam, this.fx, R.focus);
    this.fx.update(dt);
    R.extra = [...this.fx.lights, ...this.lights];
    const f = this.opts.flash;
    R.fx.hurt = this.hurtV * 0.6 * Math.max(0.3, f); R.fx.flash = this.flashV * f; R.fx.fade = this.fade;
    R.fx.glitch = Math.min(1, this.glitch + (this.S.glitch || 0)) * (0.25 + 0.75 * f) * (f > 0 ? 1 : 0); R.fx.snow = this.snow * f;
    this.focusLens(dt);
    R.render(dt);
  }
  focusLens(dt) {
    const g = this.g; let want;
    if (this.cine) want = lensFor('cine', this.camPos.distanceTo(this.camLook), { fov: this.fov });
    else if (this.lensK) want = lensFor('scene', this.camPos.distanceTo(this.lensAt || this.camLook), { aperture: this.lensK, depth: this.lensD });
    else if (g.track) want = lensFor(g.kind === 'fly' ? 'other' : 'ride', this.camPos.distanceTo(this.v.me.root.position));
    else if (g.me && g.mode !== 'shoot') want = lensFor(g.mode === 'duel' ? 'duel' : 'walk', this.camPos.distanceTo(_p.set(g.me.x, 1.2, g.me.z)));
    else want = lensFor('other', 10);
    pullFocus(this.R.lens, want, dt, { cut: this.lensCut, k: this.opts.dof });
  }
  // Screen position of a world point, or null behind the camera.
  project(x, y, z, out = {}) {
    _p.set(x, y, z).project(this.R.cam);
    out.x = (_p.x * 0.5 + 0.5) * this.R.cssW; out.y = (-_p.y * 0.5 + 0.5) * this.R.cssH; out.behind = _p.z > 1; out.vis = !out.behind && Math.abs(_p.x) < 1 && Math.abs(_p.y) < 1;
    return out;
  }
}
const _p = new THREE.Vector3();
