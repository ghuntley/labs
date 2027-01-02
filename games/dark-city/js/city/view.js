// Draws a City: buildings that rebuild themselves, the streets between them, traffic, and the skyline beyond.
// See README.md beside this file.
import * as THREE from '../vendor/three.js';
import { clamp, damp } from '../core/util.js';
import { useTextures, releaseTextures } from './textures.js';
import { signAtlas } from './signs.js';
import { cityUniforms, refreshUniforms } from './material.js';
import { Buildings, toWorld } from './buildings.js';
import { Dust } from './dust.js';
import { LightMap } from './lightmap.js';
import { Lamps } from './lamps.js';
import { planStreets } from './streetplan.js';
import { Streets } from './streets.js';
import { createSkyline } from './skyline.js';
import { createFurniture } from './furniture.js';
import { createTraffic } from './traffic.js';
import { lookState } from './host.js';
import { Models } from './models.js';
import { TUNE } from './tuning.js';

export { vehicle, VEHICLES } from './vehicles.js';
export { streetProp, STREET_PROPS } from './props.js';
export { createVista, VISTAS, ORBIT_RADIUS } from './vista.js';
export { FORMS } from './forms.js';
export { TUNE };
export { CROWNS } from './arch.js';

export async function createCityView(R, city, o = {}) {
  const level = R.q?.level ?? 2;
  const T = await useTextures(R), signs = signAtlas(T, level);
  const root = new THREE.Group(); root.name = 'city';
  (o.parent || R.world).add(root);
  root.updateMatrixWorld(true);

  const hasGround = city.ground !== null && city.ground !== undefined && city.ground !== false && o.ground !== false && city.def?.ground !== null;
  const ground = hasGround ? +city.ground || 0 : 0;
  const S = { time: 0, day: 0, wet: TUNE.wetDefault, rain: 0, ground, light: o.light ?? 1, gain: o.gain, dayOver: o.daylight ?? null, wetOver: o.wet ?? null };
  const follow = () => {
    const L = lookState(R);
    S.day = S.dayOver ?? (L ? 1 - L.night : 0);
    S.wet = S.wetOver ?? (L ? L.wet : TUNE.wetDefault * (1 - S.day));
    S.rain = L ? L.rain : 0;
  };
  follow();
  const U = cityUniforms(R);
  const sopt = typeof o.streets === 'object' && o.streets ? o.streets : {};
  const withStreets = hasGround && o.streets !== false;
  const plan = planStreets(city, sopt);
  const map = new LightMap(plan.bounds, level >= 3 ? 256 : 128);
  Object.assign(U, map.uniforms);
  refreshUniforms(R, U, S);

  const bld = new Buildings(R, city, root, T, U, signs, o);
  const dust = new Dust(R, root, T, o.fx, ground);
  const lamps = new Lamps(R, root, map);
  if (o.lights === false) lamps.max = 0;

  let streets = null, furniture = null, traffic = null, sky = null;
  if (hasGround) {
    const sp = withStreets ? plan : { ...plan, blocks: [], roads: [], plazas: [] };
    streets = new Streets(R, root, T, U, map, sp, { ground, seed: city.def?.seed, ...sopt, ...(typeof o.ground === 'object' ? o.ground : {}), surface: sopt.surface || o.surface });
  }
  const mapLight = { uniforms: map.uniforms, gain: { value: new THREE.Vector4(0, ground, 0, 0) } };
  const ctx = { R, city, root, T, U, signs, plan, streets, lamps, ground, level, bld, o, mapLight, clock: () => traffic?.sim?.time ?? S.flow, escort: () => traffic?.sim?.escort };
  S.flow = 0;
  // one clock and one sky for every model in view
  const models = await Models.use(R); models.held = (models.held || 0) + 1; models.sync(0, 1 - S.day, S.wet);
  const jobs = [];
  if (withStreets && sopt.props !== false) jobs.push(createFurniture(ctx, sopt).then(f => { furniture = f; }, e => console.warn('city: furniture', e)));
  if (hasGround && o.traffic !== false && plan.roads.length) jobs.push(createTraffic(ctx, typeof o.traffic === 'object' ? o.traffic : { density: typeof o.traffic === 'number' ? o.traffic : 1 }).then(t => { traffic = t; }, e => console.warn('city: traffic', e)));
  await Promise.all(jobs);

  const makeSky = () => {
    const so = typeof o.skyline === 'object' && o.skyline ? o.skyline : {};
    const b = plan.bounds, cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2, pad = so.gap ?? 4;
    const half = Math.max(b[2] - b[0], b[3] - b[1]) / 2;
    let tall = 30; for (const q of city.list) tall = Math.max(tall, q.home?.h ?? q.h);
    sky = createSkyline(R, { center: [cx, cz], ground, inner: half + pad, hole: [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad], seed: (city.def?.seed ?? 7) + 3, near: tall,
      ...(plan.grid ? { pitch: plan.grid.pitch, ox: plan.grid.x0 + plan.grid.pitch / 2, oz: plan.grid.z0 + plan.grid.pitch / 2 } : {}), ...so });
    root.add(sky.root);
  };
  // by default a skyline closes the horizon of any sizeable open city
  const autoSky = o.skyline ?? (hasGround && city.list.length >= 12);
  if (autoSky) makeSky();

  // lights carried by buildings
  const gather = () => {
    const seen = new Set();
    for (const it of bld.list) {
      const b = it.b; if (b.h < 2 || (b.lit ?? 0.35) <= 0.01) continue;
      seen.add(it);
      if (it.litFor === it.A && it.litAt && Math.hypot(it.litAt[0] - b.x, it.litAt[1] - b.z) < 1) continue;
      it.litFor = it.A; it.litAt = [b.x, b.z];
      const src = it.A.lights ||= bld.lightsFor(it.A);
      const kx = b.w / it.A.P.W, kz = b.d / it.A.P.D;
      lamps.own(it, src.map(l => { const [x, z] = toWorld(b, l.x * kx, l.z * kz); return lamps.make(x, (b.y || 0) + l.y, z, l.c, l.k * 0.45, { range: 9 + l.k * 4, pool: 6 + l.k * 3, size: 1.5, glint: 0.8 }); }));
    }
    for (const k of [...lamps.owned.keys()]) if (k.b && !seen.has(k)) { lamps.own(k, null); k.litFor = null; }
  };
  for (const l of o.lamps || []) lamps.add(l.x, l.y ?? 5, l.z, l.color ?? 0xffb870, l.k ?? 1, { pool: l.pool, range: l.range, size: l.size, glint: l.glint, baked: l.baked });
  gather(); lamps.bake(city.list);

  const cam = new THREE.Vector3(), fwd = new THREE.Vector3();
  let bakeClock = 0, unsettled = false, disposed = false;

  const view = {
    root, city, plan, tune: TUNE,
    get buildings() { return bld; },
    get skyline() { return sky; },
    get traffic() { return traffic; },
    get furniture() { return furniture; },
    update(dt = 0, camera = R.camera) {
      if (disposed) return;
      dt = clamp(+dt || 0, 0, 0.25);
      S.time += dt; follow(); refreshUniforms(R, U, S);
      U.uCyW.value.x = city.activity || 0; U.uCyW.value.y = damp(U.uCyW.value.y, city.frozen ? 1 : 0, 3, dt);
      bld.update(dt, camera);
      for (const e of bld.events) if (e.type !== 'start') unsettled = true;
      dust.update(dt, bld, S.day);
      camera.getWorldPosition(cam); root.worldToLocal(cam); camera.getWorldDirection(fwd);
      bakeClock += dt;
      if ((unsettled || lamps.stale) && bakeClock > 1) { bakeClock = 0; unsettled = false; gather(); lamps.bake(city.list); }
      const night = 1 - S.day;
      lamps.update(dt, cam, fwd, night);
      if (!city.frozen) S.flow += dt;
      models.sync(S.time, night, S.wet);
      mapLight.gain.value.x = TUNE.on.cityLight ? TUNE.modelMapK * S.light * night : 0;
      traffic?.update(dt, cam, { frozen: !!city.frozen, night, fwd });
      furniture?.update(dt, cam, { frozen: !!city.frozen, night, time: S.time });
      if (streets) {
        streets.update(S.rain, TUNE.on.cityLight ? TUNE.mapK * S.light : 0);
        if (lamps.changed || traffic) { const mv = traffic?.lights || []; streets.setGlints(mv.length ? [...mv.slice(0, 6), ...lamps.near] : lamps.near); lamps.changed = false; }
      }
      if (sky) { sky.set({ chaos: S.chaos ?? city.chaos ?? 0, daylight: S.day }); sky.update(dt, camera); }
    },
    set(p = {}) {
      if (p.skyline !== undefined) { if (p.skyline && !sky) makeSky(); if (sky) sky.set({ visible: !!p.skyline }); }
      if (p.daylight !== undefined) S.dayOver = p.daylight === null ? null : clamp(+p.daylight, 0, 1);
      if (p.wet !== undefined) S.wetOver = p.wet === null ? null : clamp(+p.wet, 0, 1);
      if (p.traffic !== undefined) traffic?.set(p.traffic);
      if (p.chaos !== undefined) S.chaos = p.chaos ?? undefined;
      if (p.light !== undefined) S.light = +p.light;
      if (p.gain) S.gain = { ...S.gain, ...p.gain };
      if (p.props !== undefined) furniture?.set(typeof p.props === 'object' ? p.props : { visible: !!p.props });
      if (p.streets !== undefined && streets) { if (streets.walks) streets.walks.visible = !!p.streets; furniture?.set({ visible: !!p.streets }); }
      follow(); refreshUniforms(R, U, S);
      return view;
    },
    // Height of the drawn ground, kerbs included.
    groundAt: (x, z) => (streets ? streets.heightAt(x, z) : ground),
    // Plays the unfolding of a building's crown again.
    sprout(id) { const it = bld.items.get(city.get ? city.get(id) : id); it?.m.resprout(); },
    // Puts out (1) or restores (0) the windows of one building, or of all with id null.
    blackout(id, k = 1) { for (const it of bld.list) if (id == null || it.b === id || it.b.id === id) { it.blackout = k; it.touch = true; } },
    stats: () => ({ ...(bld.set.stats || {}), buildings: bld.list.length, near: bld.list.filter(i => i.lod === 0).length, mid: bld.list.filter(i => i.lod === 1).length, lamps: lamps.pool.length, cars: traffic?.count || 0, props: furniture?.count || 0 }),
    dispose() {
      if (disposed) return; disposed = true;
      bld.dispose(); dust.dispose(); lamps.dispose(); streets?.dispose(); furniture?.dispose(); traffic?.dispose(); sky?.dispose(); map.dispose();
      root.removeFromParent(); models.held--; Models.release(R); Models.sweep(R); releaseTextures(R);
    },
  };
  view.update(0, R.camera);
  return view;
}
