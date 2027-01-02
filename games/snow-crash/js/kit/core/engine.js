// The object every kit module talks to. See tests/book-kit/CONTRACT.md.
import * as THREE from '../three.js';
import * as assets from './assets.js';
import { tierOf, normalizeTier } from './quality.js';
import { makeSample, hemisphereSH } from './lighting.js';
import { rng } from './util.js';

const families = { gl: new Map(), gpu: new Map() };
// family: (params, engine) => THREE.Material
export function registerMaterial(backend, family, make) { families[backend].set(family, make); }
export const hasMaterial = (backend, family) => families[backend].has(family);

export class Engine {
  constructor(o = {}) {
    this.backend = o.backend || 'gl';
    this.embedded = !!o.embedded;
    this.renderer = o.renderer || null;
    this.scene = o.scene || new THREE.Scene();
    this.camera = o.camera || new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 2000);
    this.q = tierOf(normalizeTier(o.tier) || 'high');
    this.time = 0; this.frame = 0; this.width = 1; this.height = 1;
    this.fixedStep = !!o.fixedStep;           // deterministic capture
    this.random = rng(o.seed ?? 1);
    this.comfort = { shake: 1, flash: 1, motion: 1, ...(o.comfort || {}) };
    this.assets = assets;
    if (o.base) assets.configure({ base: o.base });
    if (o.rev) assets.configure({ rev: o.rev });
    assets.configure({ maxTex: this.q.tex, anisotropy: this.q.aniso });
    // Shared environment state. Writers: render, light, nature. Readers: everyone.
    this.env = {
      sunDir: new THREE.Vector3(0.4, 0.8, 0.45).normalize(), sunColor: new THREE.Color(1, 1, 1), sunIntensity: 3,
      sky: [1.2, 1.4, 1.8], ground: [0.4, 0.35, 0.3],
      fogColor: new THREE.Color(0.6, 0.65, 0.7), fogDensity: 0,
      wind: new THREE.Vector3(1, 0, 0.3), wet: 0, snow: 0, exposure: 1, indoor: false,
    };
    this.light = null;       // provider set by the light module: { sample(pos, out), ... }
    this.systems = [];       // { update?(dt, engine), beforeRender?(engine), setTier?(q), dispose?() }
    this.services = {};      // named cross-module services, e.g. services.fx, services.cast
    this.impl = o.impl || null;
  }

  material(family, params = {}) {
    const make = families[this.backend].get(family) || families[this.backend].get('standard');
    if (!make) throw new Error(`no material family ${family} for ${this.backend}`);
    const m = make(params, this); m.userData.family = family; return m;
  }
  add(system) { this.systems.push(system); return system; }
  remove(system) { const i = this.systems.indexOf(system); if (i >= 0) this.systems.splice(i, 1); }

  // Light at a world position for characters, creatures and loose props.
  lightAt(pos, out = makeSample()) {
    if (this.light) return this.light.sample(pos, out);
    hemisphereSH(this.env.sky, this.env.ground, out.sh); out.keys = []; out.sun = 1; out.spec = 1; out.rim = null;
    return out;
  }
  // Short-lived light from effects. Backends pool these.
  flash(pos, color, intensity, range = 10, life = 0.15) { this.impl?.flash?.(pos, color, intensity, range, life); }

  setTier(name) { this.q = tierOf(normalizeTier(name) || this.q.name); this.impl?.setTier?.(this.q); for (const s of this.systems) s.setTier?.(this.q); }
  resize(w, h, dpr = 1) { this.width = w; this.height = h; this.impl?.resize?.(w, h, dpr); if (this.camera.isPerspectiveCamera) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); } }
  update(dt) { this.time += dt; this.frame++; for (const s of this.systems) s.update?.(dt, this); }
  render(dt = 0) { if (dt) this.update(dt); for (const s of this.systems) s.beforeRender?.(this); this.impl?.render?.(dt); }
  dispose() { for (const s of this.systems.splice(0)) s.dispose?.(); this.impl?.dispose?.(); }
}

// createEngine({ canvas, tier, backend: 'auto'|'gl'|'gpu', ... }) owns the frame.
export async function createEngine(o = {}) {
  const forced = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('gfx') : null;
  const want = forced === 'webgpu' ? 'gpu' : forced === 'webgl' ? 'gl' : o.backend || 'auto';
  if (want !== 'gl') {
    try {
      const gpu = ({ supported: async () => false });
      if (await gpu.supported(o, want === 'gpu')) return await gpu.create(o);
    } catch (e) { console.warn('kit: WebGPU unavailable, using WebGL2', e); if (o.canvasUsed) o = { ...o, canvas: o.replaceCanvas?.() || o.canvas }; }
  }
  return (await import('../render/index.js')).create(o);
}

// attachEngine({ renderer, scene, camera, tier }) embeds kit modules in a host's WebGLRenderer.
export async function attachEngine(o) { return (await import('../render/index.js')).attach(o); }
