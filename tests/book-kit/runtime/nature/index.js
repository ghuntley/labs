// nature: terrain, vegetation, rocks, sky, water, planets. Stub; see README.md.
import * as THREE from '../three.js';
import { hemisphereSH } from '../core/lighting.js';
import { TUNING } from './tuning.js';

export const CATALOG = {
  biome: ['temperate', 'jungle', 'boreal', 'savanna', 'desert', 'alien', 'autumn', 'swamp', 'tundra', 'alpine', 'glacier', 'coast', 'mars', 'volcanic', 'wasteland', 'meadow'],
  sky: ['earth', 'clear', 'partly_cloudy', 'overcast', 'storm', 'hazy', 'golden', 'dusk', 'dawn', 'night', 'moonlit', 'arctic', 'desert', 'mars', 'mars_storm', 'titan', 'venus', 'twin_suns', 'alien_teal', 'alien_violet', 'red_giant', 'smog', 'ash', 'airless', 'space', 'nebula'],
  shape: ['flat', 'plains', 'hills', 'mountains', 'alpine', 'valley', 'canyon', 'mesa', 'badlands', 'dunes', 'craters', 'coast', 'island', 'fjord', 'glacier'],
  water: ['clear', 'tropical', 'temperate', 'glacial', 'murky', 'swamp', 'alien', 'methane'],
  planet: ['earth', 'terra', 'ocean', 'desert', 'mars', 'ice', 'lava', 'moon', 'gas', 'saturn', 'ice_giant', 'toxic', 'city', 'eyeball'],
  hdri: [], plant: [], rock: [], ground: [], terrain: [],
};

const D2R = Math.PI / 180;
export function dirOf(d, out = new THREE.Vector3()) {
  if (Array.isArray(d)) return out.set(d[0], d[1], d[2]).normalize();
  if (d?.isVector3) return out.copy(d).normalize();
  if (d?.dir) return dirOf(d.dir, out);
  const az = (d?.azimuthDeg ?? 0) * D2R, el = (d?.elevationDeg ?? 30) * D2R;
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}

export async function install(engine, options = {}) {
  if (engine.services.nature) return engine.services.nature;
  const live = new Set();
  let land = null;
  const norm = (d, k = 'preset') => (typeof d === 'string' ? { [k]: d } : { ...(d || {}) });
  const handle = (desc, extra) => {
    const root = new THREE.Group();
    const parent = desc.parent === undefined ? engine.scene : desc.parent;
    parent?.add(root);
    const h = { root, desc, set(p) { Object.assign(desc, p); return h; }, stats: () => ({ tris: 0, calls: 0 }),
      dispose() { root.removeFromParent(); root.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); engine.remove(h); live.delete(h); }, ...extra };
    engine.add(h); live.add(h); return h;
  };
  const mat = (color, roughness = 0.9) => engine.material('standard', { color: new THREE.Color(...color), roughness });
  const api = {
    tuning: TUNING, options,
    async load() {}, list: k => [...(CATALOG[k] || [])], info: id => ({ id }),
    async sky(d) {
      const desc = norm(d), env = engine.env;
      const h = handle(desc, {
        state: {}, envTexture: null,
        setTime(t) { desc.time = t; delete desc.sun; apply(); },
        set(p) { Object.assign(desc, p); apply(); return h; },
        environment({ width = 128 } = {}) { const height = width / 2, data = new Float32Array(width * height * 3); for (let i = 0; i < width * height; i++) for (let c = 0; c < 3; c++) data[i * 3 + c] = (i < width * height / 2 ? env.sky[c] : env.ground[c]) / Math.PI; return { width, height, data }; },
        radiance: () => env.sky.map(v => v / Math.PI), cloudShadowAt: () => 1, flash() {}, onChange() { return () => {}; },
      });
      const apply = () => {
        const t = desc.time ?? 15, el = Math.sin((t - 6) / 12 * Math.PI) * 60;
        const dir = dirOf(desc.sun || { azimuthDeg: (t - 12) * 15, elevationDeg: el });
        if (desc.drive !== false) { env.sunDir.copy(dir); env.sunIntensity = TUNING.sunNoonIrradiance * Math.max(0, Math.min(1, dir.y * 4)); }
        h.state = { source: 'nature', sunDir: env.sunDir.toArray(), sunColor: env.sunColor.toArray(), sunIntensity: env.sunIntensity, sky: [...env.sky], ground: [...env.ground], sh: hemisphereSH(env.sky, env.ground), fog: { color: env.fogColor.toArray(), density: env.fogDensity }, exposure: env.exposure, version: (h.state.version || 0) + 1 };
        engine.impl?.setEnvironment?.(h.state);
      };
      apply(); return h;
    },
    async terrain(d) {
      const desc = norm(d, 'biome'), b = desc.bounds || [-128, -128, 128, 128], g = desc.grid;
      const heightAt = desc.height || (g ? (x, z) => g.data[Math.max(0, Math.min(g.nz - 1, Math.round((z - g.z0) / g.cellM))) * g.nx + Math.max(0, Math.min(g.nx - 1, Math.round((x - g.x0) / g.cellM)))] : () => desc.baseM || 0);
      const geo = new THREE.PlaneGeometry(b[2] - b[0], b[3] - b[1], 64, 64).rotateX(-Math.PI / 2).translate((b[0] + b[2]) / 2, 0, (b[1] + b[3]) / 2);
      const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i))); geo.computeVertexNormals();
      const normalAt = (x, z, out = new THREE.Vector3()) => out.set(heightAt(x - 0.5, z) - heightAt(x + 0.5, z), 1, heightAt(x, z - 0.5) - heightAt(x, z + 0.5)).normalize();
      land = handle(desc, { bounds: b, heightAt, normalAt, slopeAt: (x, z) => Math.acos(normalAt(x, z).y) / D2R, surfaceAt: () => 'grass', masksAt: (x, z, o = {}) => o, raycast: () => null, sunVisibility: () => 1, heightTexture: null, stamp() {}, refresh() {} });
      const m = new THREE.Mesh(geo, mat([0.1, 0.14, 0.05])); m.receiveShadow = true; land.root.add(m); return land;
    },
    async scatter(d) { return handle(norm(d, 'biome'), { instances: [], colliders: [], removeNear() {}, canopyAt: () => 0 }); },
    async place(id, d) { return handle(norm(d)); },
    async water(d) {
      const desc = norm(d), y = desc.levelM ?? 0, h = handle(desc, { heightAt: () => y, normalAt: (x, z, o = new THREE.Vector3()) => o.set(0, 1, 0), flowAt: (x, z, o = new THREE.Vector3()) => o.set(0, 0, 0), depthAt: (x, z) => (desc.terrain ? y - desc.terrain.heightAt(x, z) : 100), isUnderwater: p => p.y < y, ripple() {} });
      h.root.add(new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2).translate(0, y, 0), mat([0.02, 0.06, 0.08], 0.1))); return h;
    },
    async planet(d) { const desc = norm(d), h = handle(desc); h.root.add(new THREE.Mesh(new THREE.SphereGeometry(desc.radiusM || 100, 48, 24), mat([0.2, 0.3, 0.5]))); if (desc.position) h.root.position.fromArray(desc.position); return h; },
    async asteroids(d) { return handle(norm(d)); },
    weather(kind, k = 1) { const w = typeof kind === 'object' ? kind : { rain: { wet: k }, storm: { wet: k }, snow: { snow: k }, dust: { dust: k }, clear: { wet: 0 } }[kind] || {}; for (const f of ['wet', 'snow', 'dust', 'rain']) if (w[f] !== undefined) engine.env[f] = w[f]; if (w.wind) engine.env.wind.fromArray(w.wind.toArray ? w.wind.toArray() : w.wind); },
    pushers() {}, sample: (p, out) => engine.lightAt(p, out),
    groundAt: (x, z) => (land ? { y: land.heightAt(x, z), normal: land.normalAt(x, z), surface: land.surfaceAt(x, z), water: null } : null),
    exportBake: () => ({ sun: { dir: engine.env.sunDir.toArray(), color: engine.env.sunColor.toArray(), intensity: engine.env.sunIntensity }, meshes: [], instances: [] }),
    frame(dt) { engine.update(dt); for (const s of live) s.beforeRender?.(engine); },
    trim() {}, dispose() { for (const h of [...live]) h.dispose(); delete engine.services.nature; },
  };
  engine.services.nature = api;
  return api;
}
