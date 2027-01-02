// View for every act 3 set. All state is read from props and actors each frame, so built sets can be cached.
// What is particular to a place lives in view/areas/<area>.js, which may export:
//   kinds     { kind: (K, prop, V, S) -> Object3D }   prop builders; S is null for props hosted in shared sets
//   sets      { name: S => void | Promise }            staging once model, lamps and props are in place
//   preload   (V, def, release) => Promise             loaded beside the model; `loaded()` runs after props are made
//   guests    { setId: (S, { V, room, kept }) => void } staging while act 3 visits a shared set
//   worn      { id: id => Object3D }                   head-worn props for actor.data.wear
//   decals    { name: { tex(r), glow, alpha } }        canvas signs for `decal(name)` in the builder (see decals.js)
// S carries { V, R, root, def, q, K, model, props, lights, ups, t, dim, fb, flash, release }, with
// S.node(name), S.light(o), S.cull(fn) and S.onDispose(fn).
import { THREE, load, kitScene, isFallback, fxFallback, envMap, sprite, beam, glowTex, puffTex, dispose, retain } from './core.js';
import { area } from './models.js';
import { AREA_OF } from '../areas/index.js';
import { shafts } from './shafts.js';
import { rng } from '../../../core/util.js';

// Ambient rig per set, used with the stand-in renderer. [sky, ground, hemi, env, background, fog]
const AMB = {
  alley: [0xdfe8e0, 0x4a4038, 1.5, 0.5, 0xb8c4bc, 0.012], drive: [0xd8e8e4, 0x404848, 1.6, 0.6, 0xa8bcb6, 0.006], streets: [0xdfe6e0, 0x48443e, 1.5, 0.5, 0xaab4ae, 0.008],
  tenement: [0xd8e0d0, 0x403c34, 1.3, 0.35, 0x101210], oracle: [0xfff0dc, 0x6a5040, 1.5, 0.5, 0x201810], stairs: [0xe8e4d0, 0x4a4438, 1.3, 0.35, 0x15140f, 0.015],
  eighth: [0xb8c4b0, 0x302c24, 1.0, 0.25, 0x0a0c0a, 0.03], walls: [0xc8ccb8, 0x38342a, 1.1, 0.3, 0x050505, 0.02], tvshop: [0xc8d8d0, 0x34382e, 1.1, 0.3, 0x0c100e, 0.02],
};

export async function build({ V, R, root, def, q, g }) {
  const name = def.id.replace('btr-', ''), fb = isFallback(R);
  const release = retain(V);
  let model, K, A; try { A = await area(AREA_OF[name]); [model, K] = await Promise.all([load(V, name, release), kitScene(V, release, AREA_OF[name]), A.preload?.(V, def, release)]); } catch (e) { release(); throw e; }
  root.add(model);
  const ends = [];
  const S = { V, R, root, def, q, K, model, name, release, t: 0, ups: [], lights: [], dim: def.env?.dim ?? 1, fb, flash: V.settings?.flash ?? 1, g0: g, onDispose: f => ends.push(f) };
  const node = n => model.getObjectByName(n);
  S.node = node;

  // ------------------------------------------------------------ lights
  const env = def.env || {};
  if (fb) {
    const [sky, gnd, hemi, ei, bg, fog] = AMB[name];
    const apply = () => { for (const c of R.scene.children) if (c.isLight) { c.userData.btr ??= c.visible; c.visible = false; } R.scene.environment = envMap(R); R.scene.environmentIntensity = ei * S.dim; R.scene.background = new THREE.Color(bg); R.scene.fog = fog ? new THREE.FogExp2(bg, fog) : null; };
    apply(); S.ups.push(() => { if (R.scene.children.some(c => c.isLight && c.visible)) apply(); });
    S.cleanup = () => { for (const c of R.scene.children) if (c.userData.btr !== undefined) { c.visible = c.userData.btr; delete c.userData.btr; } R.scene.environment = null; R.scene.fog = null; };
    root.add(new THREE.HemisphereLight(sky, gnd, hemi * S.dim));
    if (!env.interior && env.sun) {
      const d = new THREE.DirectionalLight(env.sun.color, env.sun.intensity * 0.8), c = new THREE.Vector3(...(name === 'streets' ? [15, 0, -15] : [0, 0, 0])), r = name === 'streets' ? 45 : 22;
      d.position.copy(c).addScaledVector(new THREE.Vector3(...env.sun.dir).normalize(), 60); d.target.position.copy(c);
      Object.assign(d.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 160 });
      if (q.shadows) { d.castShadow = true; d.shadow.mapSize.set(q.shadows, q.shadows); d.shadow.bias = -0.0005; d.shadow.normalBias = 0.04; }
      root.add(d, d.target);
    }
  }
  S.light = (o, force) => {
    let l;
    if (fb) {
      l = o.target ? new THREE.SpotLight(o.color, o.intensity, o.range, o.angle ?? 0.7, 0.6, 1.4) : new THREE.PointLight(o.color, o.intensity, o.range, 1.4);
      l.position.fromArray(o.pos); root.add(l); if (o.target) { l.target.position.fromArray(o.target); root.add(l.target); }
      if (o.shadow && q.shadows) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.002; l.shadow.normalBias = 0.03; }
    } else { l = R.addLight({ ...o, type: o.target ? 'spot' : 'point', parent: root }); if (l?.isObject3D && !l.parent) root.add(l); }
    if (l) { const e = { l, o, base: (l.intensity ?? o.intensity) * (force || !fb ? 1 : S.dim) }; if ('intensity' in l) l.intensity = e.base; S.lights.push(e); return e; }
  };
  let list = [...def.layout.lights];
  if (fb) {
    // Keep within budget: shadow casters and strong lights first, then the ones nearest the camera.
    const cap = Math.max(2, Math.min(8, q.lights || 4));
    list.sort((a, b) => (b.shadow ? 1 : 0) - (a.shadow ? 1 : 0) || b.intensity - a.intensity);
    if (list.length > cap) {
      const fixed = list.filter(l => l.shadow).slice(0, q.detail > 1 ? 2 : 0), pool = list.filter(l => !fixed.includes(l));
      fixed.forEach(l => S.light(l));
      const slots = Array.from({ length: cap - fixed.length }, () => S.light({ pos: [0, -50, 0], color: '#ffffff', intensity: 0, range: 5 }));
      let acc = 1;
      S.ups.push(dt => { if ((acc += dt) < 0.25 && dt) return; acc = 0; const c = R.camera.position; const near = pool.map(l => [l, Math.hypot(l.pos[0] - c.x, (l.pos[1] - c.y) * 2, l.pos[2] - c.z) - l.range * 0.5]).sort((a, b) => a[1] - b[1]);
        slots.forEach((s, i) => { const l = near[i][0]; s.l.position.fromArray(l.pos); s.l.color.set(l.color); s.l.intensity = l.intensity * S.dim; s.l.distance = l.range; }); });
      list = [];
    }
  }
  for (const l of list) {
    if (fb || l.chars === undefined) { S.light(l); continue; }
    // A strong lamp with a gentler share for characters: one for the room, a weaker twin for people.
    const { chars, shadow, ...o } = l;
    S.light({ ...l, only: 'world' });
    S.light({ ...o, intensity: o.intensity * chars, only: 'chars', volumetric: 0, bounce: 0, fxShare: 0, beam: false, userData: { twin: true } });
  }
  // The renderer's light grid holds few lamps per cell, so large and stacked sets burn only the lamps
  // around the camera. All of them stay on while bounce light is solved at load.
  S.cull = on => {
    if (fb) return;
    S.ups.push((dt, g) => { const c = R.camera.position; for (const e of S.lights) e.l.visible = !!on(e.o, c, g); });
  };

  // ------------------------------------------------------------ props
  const props = {};
  const make = p => {
    if (p.hidden3d) return null;
    if (p.kind === 'cutaway') { const n = node('cutaway'); if (n) n.userData.fixed = true; return n; }
    const f = A.kinds?.[p.kind]; return f ? f(K, p, V, S) : null;
  };
  for (const [id, d] of Object.entries(def.props || {})) { const o = make(d); if (o) { props[id] = o; if (!o.parent) root.add(o); } }

  S.props = props; A.loaded?.();
  await A.sets?.[name]?.(S);
  shafts(S, name);
  torches(S);
  cleared(S);
  if (fxFallback(V)) standInFx(S);

  const update = (dt, rdt, g) => { S.t += dt; S.g = g; for (const f of S.ups) f(dt, g); };
  return {
    cache: true, noPlaceholders: true, props, S,
    prop: p => (p.model ? null : make(p)),
    update, resume(g) { update(0, 0, g); },
    onProp(p, o) { o.userData.update?.(0, p.data, p); },
    dispose() { S.cleanup?.(); for (const o of Object.values(props)) o.userData.dispose?.(); S.extraDispose?.(); for (const f of ends) f(); dispose(root); release(); },
  };
}

// Actors kept out of one shot (`clearOf` in lib.js). Hidden only while the frame is drawn.
export function cleared(S) {
  const gone = [], back = () => { for (const r of gone) r.visible = true; gone.length = 0; };
  const hide = () => {
    back(); const g = S.V.g, c = g?.btr?.clear;
    if (!c || c.cut !== g.cam.cuts || g.cam.mode === 'follow') return;
    for (const id of c.ids) { const a = g.actors.get(id), r = a && S.V.figure(a)?.root; if (r?.visible) { r.visible = false; gone.push(r); } }
  };
  if (!S.fb && S.R.onBeforeRender) { const off = S.R.onBeforeRender(hide, S.guest ? {} : { set: true }); S.onDispose(() => { back(); off?.(); }); }
  S.ups.push((dt, g) => { back(); if (S.fb) hide(); });
}

// Flashlight beams for actors flagged with data.torch.
export function torches(S) {
  const pool = [], live = !S.fb && S.q.detail > 0;
  const cap = S.q.detail > 2 ? 6 : S.q.detail > 1 ? 3 : 2;
  const get = i => pool[i] ||= (() => {
    const b = beam(S.root, [0, 0, 0], [0, -9, 0], 0.08, 3.2, 0xdfeaff, 0.22, 4); b.userData.f = sprite(b, [0, 0, 0], 0xe8f0ff, 0.35, 0.9);
    if (live && i < cap) {
      // Real light and a volumetric cone; the card beam stays as the fallback for the rest.
      b.userData.l = S.R.addLight({ type: 'spot', pos: [0, -50, 0], target: [0, -51, 0], color: '#dfeaff', intensity: 0, range: 12, angle: 0.26, penumbra: 0.8, volumetric: 0.35, noDim: true, priority: 3, bounce: 0, parent: S.root, temp: !!S.guest, fxShare: 0, userData: { keep: true }, beam: { intensity: 0.07, length: 9, r0: 0.04, falloff: 1.6, aniso: 0.3 } });
      for (const c of b.children) if (c.isMesh) c.visible = false;
    }
    return b;
  })();
  let spot = null;
  if (S.fb && S.q.detail > 0 && ['btr-eighth', 'btr-walls', 'btr-stairs'].includes(S.def.id)) { spot = new THREE.SpotLight(0xdfeaff, 0, 16, 0.4, 0.5, 1.2); S.root.add(spot, spot.target); }
  const dir = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
  S.ups.push((dt, g) => {
    let i = 0, best = null, bd = 1e9; const c = S.R.camera.position;
    for (const a of g.actors.values()) {
      if (!a.data.torch || !a.visible || !a.alive || a.removed) continue;
      const b = get(i++), yaw = a.yaw + (a.data.sweep || 0), pitch = a.data.pitch ?? -0.12, col = a.data.alert ? 0xffc8a0 : 0xdfeaff;
      b.visible = true; b.position.set(a.pos[0] + Math.sin(a.yaw) * 0.5 - Math.cos(a.yaw) * 0.15, a.pos[1] + 1.35, a.pos[2] + Math.cos(a.yaw) * 0.5 + Math.sin(a.yaw) * 0.15);
      dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); b.quaternion.setFromUnitVectors(down, dir);
      const hit = g.world.raycast(b.position.toArray(), dir.toArray(), 9, 'shot'), reachT = hit ? hit.t : 9, len = Math.max(0.6, reachT); b.scale.set(1, len / 9, 1); b.userData.f.scale.set(0.2, 0.2 * 9 / len, 1);
      b.userData.mat.color.set(col);
      const l = b.userData.l;
      // Fade beams that point into the lens, where they would wash out the frame.
      const toCam = dir.x * (c.x - b.position.x) + dir.y * (c.y - b.position.y) + dir.z * (c.z - b.position.z), facing = Math.max(0, toCam / (b.position.distanceTo(c) || 1)), soft = 1 - 0.75 * facing * facing;
      b.userData.mat.opacity = 0.16 * soft; b.userData.f.material.opacity = 0.2 + 0.45 * facing;
      // Hold the pool of light at an even brightness however near the wall is.
      if (l) { const I = Math.min(30, 1.6 * Math.max(0.8, reachT) ** 2); l.intensity = I; l.distance = Math.min(12, reachT + 3); if (l.beam) l.beam.intensity = 0.055 * soft * 40 / I; l.color.set(col); l.position.copy(b.position); l.target.position.copy(b.position).add(dir); if (l.beam) l.beam.d.length = len; }
      const d = b.position.distanceToSquared(c); if (d < bd) { bd = d; best = [b.position.clone(), dir.clone()]; }
    }
    for (; i < pool.length; i++) { pool[i].visible = false; if (pool[i].userData.l) pool[i].userData.l.intensity = 0; }
    if (spot) { spot.intensity = best ? 30 : 0; if (best) { spot.position.copy(best[0]); spot.target.position.copy(best[0]).add(best[1]); } }
  });
}

// Minimal stand-ins for persistent effects while fx/ is a placeholder.
function standInFx(S) {
  const r = rng(11);
  for (const e of S.def.emitters || []) {
    if (e.fx === 'dust_motes') {
      const n = Math.round(300 * (S.q.particles ?? 1)), a = new Float32Array(n * 3); for (let i = 0; i < a.length; i++) a[i] = e.pos[i % 3] + (r() - 0.5) * e.size[i % 3];
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(a, 3));
      const p = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTex(), size: 0.025, color: 0xfff0d8, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); p.userData.own = 2; S.root.add(p);
      S.ups.push(() => p.position.set(Math.sin(S.t * .2) * .2, Math.sin(S.t * .13) * .15, Math.cos(S.t * .17) * .2));
    } else if (e.fx === 'fire' || e.fx === 'smoke' || e.fx === 'steam') {
      const fire = e.fx === 'fire', k = e.scale || 1, list = [];
      for (let i = 0; i < 10; i++) list.push(sprite(S.root, e.pos, fire ? 0xff7a20 : e.fx === 'smoke' ? 0x1a1a1a : 0xc8d0d0, 1, 0.5, puffTex(), fire));
      S.ups.push(() => list.forEach((s, i) => { const u = (S.t * (fire ? 1.1 : 0.25) + i / 10) % 1; s.position.set(e.pos[0] + Math.sin(i * 7) * 0.5 * k + (fire ? 0 : u * 1.5), e.pos[1] + u * (fire ? 1.6 : 5) * k, e.pos[2] + Math.cos(i * 5) * 0.4 * k); s.scale.setScalar((fire ? 1.4 - u : 1 + u * 3) * k); s.material.opacity = (fire ? 0.8 : 0.45) * Math.sin(u * Math.PI); }));
    }
  }
}
