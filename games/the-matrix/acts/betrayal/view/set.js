// View for every act 3 set. All state is read from props and actors each frame, so built sets can be cached.
import { THREE, load, kitScene, proto, isFallback, fxFallback, envMap, sprite, beam, glowTex, puffTex, dispose, retain } from './core.js';
import { KINDS } from './models.js';
import { spoon } from './spoon.js';
import { shotRig, lampFor } from './rig.js';
import { grips } from './grips.js';
import { dampUniforms, weather, weatherModel, soilAll, cavityAir, spray } from './damp.js';
import { shafts } from './shafts.js';
import { batchSigns } from './batch.js';
import { plasterWall, loadPlaster, dropPlaster } from './plaster.js';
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
  let model, K; try { [model, K] = await Promise.all([load(V, name, release), kitScene(V, release), def.props?.plaster && loadPlaster(V)]); } catch (e) { release(); throw e; }
  root.add(model);
  const S = { V, R, root, def, q, K, model, t: 0, ups: [], lights: [], dim: def.env?.dim ?? 1, fb, flash: V.settings?.flash ?? 1, g0: g };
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
    if (p.kind === 'spoon') return spoon(V);
    if (p.kind === 'plasterwall') return plasterWall(V, p);
    if (p.kind === 'cutaway') { const n = node('cutaway'); if (n) n.userData.fixed = true; return n; }
    const f = KINDS[p.kind]; return f ? f(K, p, V) : null;
  };
  for (const [id, d] of Object.entries(def.props || {})) { const o = make(d); if (o) { props[id] = o; if (!o.parent) root.add(o); } }

  S.props = props; dropPlaster();
  EXTRA[name]?.(S);
  shafts(S, name);
  torches(S);
  if (fxFallback(V)) standInFx(S);

  const update = (dt, rdt, g) => { S.t += dt; S.g = g; for (const f of S.ups) f(dt, g); };
  return {
    cache: true, noPlaceholders: true, props, S,
    prop: p => (p.model ? null : make(p)),
    update, resume(g) { update(0, 0, g); },
    onProp(p, o) { o.userData.update?.(0, p.data, p); },
    dispose() { S.cleanup?.(); for (const o of Object.values(props)) o.userData.dispose?.(); S.extraDispose?.(); dispose(root); release(); },
  };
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

// A light shaft: volumetric where the renderer can draw one, crossed cards otherwise.
// `o.card` is the strength of the cards where it differs from that of the volume.
function shaft(S, a, b, w, h, color, k, { card = k, ...o } = {}) {
  if (!S.fb && S.q.vol > 0) return S.R.addVolume({ type: 'shaft', pos: a, target: b, size: [w, h], color, intensity: k * S.dim, ...o });
  if (o.side) w = h; return beam(S.root, a, b, w, w * 1.6, color, 0.12 * card * S.dim);
}
const haze = (S, d) => (!S.fb && S.q.vol > 0 ? S.R.addVolume({ type: 'fog', ...d }) : null);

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

const EXTRA = {
  oracle(S) {
    // Only the rooms in view burn their lamps; together they would overfill the renderer's light grid.
    const roomAt = (x, z) => (z > -3.1 ? 'wait' : x > 0.5 ? (z < -4.7 ? 'kitchen' : 'pass') : 'hall');
    S.cull((o, c, g) => {
      const a = roomAt(c.x, c.z), b = roomAt(g.cam.look[0], g.cam.look[2]);
      if (o.zone === a || o.zone === b || a === 'pass' || b === 'pass') return o.zone !== 'hall' || a === 'hall' || b === 'hall';
      // The window light of the next room shows through its doorway.
      return !!o.target && (o.zone === 'wait' || (a === 'wait' && c.x > 0.5 && c.z < -0.5));
    });
    const dimK = S.dim < 1 ? 0.8 : 1, kitchen = { from: [7, 2, -7.6], k: 1.8 * dimK, ang: 60, el: 22 }, hall = { from: [-2, 2, -3], k: 1.2, key: '#f4e4cc' };
    shotRig(S, { key: '#ffe0b8', rim: '#ffe8cc', k: 1.5 * dimK, r: 0.9, ang: 68, el: 26, rang: 22, from: [5, 2, 0], play: 0.3,
      zone: p => (p[2] < -4.7 && p[0] > 0.5 ? kitchen : p[2] < -3.1 && p[0] < -1.8 ? hall : null) });
    // Warm daylight through the window panes. These rooms are bright, so the beams need weight to read.
    const pane = { type: 'blinds', slats: 2, open: 0.85, panes: 3, soft: 0.25, falloff: 0.9, aniso: 0.2, noise: 0.6, card: 0.5 };
    if (S.q.detail > 0) for (const z of [-1.3, 1.3]) shaft(S, [4, 1.75, z], [0.2, 0.05, z + 0.95], 1.3, 1.4, 0xffdcb0, 2.6, pane);
    if (S.q.detail > 0) shaft(S, [6.2, 1.85, -7.7], [2.8, 0.4, -8.0], 1.1, 1.0, 0xffd8a8, 3.4, pane);
    if (S.fb) sprite(S.root, [1.4, 0.7, 2.2], 0x4a90ff, 1.6, 0.25);
  },
  stairs(S) {
    const dark = S.dim < 1;
    // Without spot shadows the renderer would hang a 30 m cone of haze on the skylight and flood the well.
    // The shaft below already carries that light in the air.
    const sky = S.lights.find(e => e.o.zone === 'sky');
    if (sky && !S.fb && !S.q.spotShadows) sky.l.volumetric = 0;
    // Lamps within a storey of the camera or of what it looks at; the deep one only for views down the well.
    S.cull((o, c, g) => {
      const y = o.pos[1] - 1.2, ly = g.cam.look[1], down = c.y > 8 && ly < 4;
      if (o.zone === 'sky') return true;
      if (o.zone === 'deep') return down || c.y < 1;
      if (o.zone === 'cat') return !down && Math.abs(c.y - 3) < 4;
      return down ? y < 6 : Math.min(Math.abs(y - c.y), Math.abs(y - ly)) < 3.2;
    });
    shotRig(S, { key: '#f0e8d0', rim: dark ? '#a8d8c8' : '#d8e8d0', k: dark ? 0.8 : 0.9, r: dark ? 1.3 : 1.0, el: 36, from: [0, 12, 0] });
    if (!S.fb && S.q.vol > 0) shaft(S, [0, 14, 0], [0, -12, 0], 3.4, 5.6, 0xfff4d8, 0.3, { side: [1, 0, 0], falloff: 1.8, soft: 0.7 });
    else beam(S.root, [0, 14, 0], [0, -12, 0], 3.5, 4.5, 0xfff4d8, 0.12 * S.dim, 4);
  },
  tvshop(S) {
    shotRig(S, { key: '#eef0e4', rim: '#b8e0d8', k: 0.95, r: 1.2, ang: 62, from: [-6, 2, 1.5] });
    const bars = { type: 'blinds', slats: 7, open: 0.8, side: [0, 1, 0] };   // slats run upright like the window bars
    for (const x of [-2.2, 2.2]) shaft(S, [x, 1.9, -7], [x * 0.75, 0.2, -1], 2.4, 1.4, 0xd8f0e8, 0.7, bars);
    shaft(S, [0, 1.5, -7], [0, 0.3, -2.5], 1.1, 2.2, 0xd8f0e8, 0.4);
    shaft(S, [-3.6, 2.1, 1.5], [0.8, 0.3, 2.5], 2.0, 1.3, 0xd8ece4, 0.7, bars);
    if (haze(S, { box: [-3.4, 0, -6.8, 3.4, 1.4, 6.8], density: 0.03, color: '#c8d8d0' })) return;
    for (let i = 0; i < 5; i++) { const s = sprite(S.root, [(i - 2) * 1.1, 1.2 + (i % 2), -5 + i * 1.5], 0x809890, 4, 0.12, puffTex(), false); S.ups.push(() => { s.material.rotation = S.t * 0.03 + i; }); }
  },
  tenement(S) {
    const lift = { from: null, el: 40, ang: 55 }, lobby = { from: [-11, 2, 3.4] };
    shotRig(S, { key: '#eef0e0', rim: '#c8e0d0', k: 0.85, r: 0.9, el: 36, zone: p => (p[2] < 1.1 ? lift : p[1] < 6 ? lobby : null) });
    shaft(S, [-11, 1.5, 3.4], [-6, 0.2, 3.4], 1.9, 2.0, 0xf0f8f0, 0.6);
    // Passing floor lights while the lift moves.
    const strip = sprite(S.root, [0, 13, 0.9], 0xfff0d0, 1.2, 0);
    S.ups.push((dt, g) => { const on = g.props.get('lift1')?.data.ride; strip.material.opacity = on ? 0.35 : 0; strip.position.y = 14.4 - ((S.t * 1.6) % 2.4); });
  },
  eighth(S) {
    // Lamps down the far end of the floor rest, so the ones in view keep their full reach.
    S.cull((o, c, g) => Math.min(Math.hypot(o.pos[0] - c.x, o.pos[2] - c.z), Math.hypot(o.pos[0] - g.cam.look[0], o.pos[2] - g.cam.look[2])) < 14);
    shotRig(S, { key: '#e4dcc0', rim: '#b0d8d0', k: 0.8, r: 1.3, ang: 64, el: 34, play: 0.5 });
    if (haze(S, { box: [-1.4, 0, -22, 1.4, 1.6, 12], density: 0.03, color: '#a8b8a0' })) { haze(S, { box: [-9.5, 0, -16, -1.7, 1.2, 12], density: 0.015, color: '#a8b8a0' }); return; }
    for (let i = 0; i < 6; i++) sprite(S.root, [0, 1.2, 10 - i * 5], 0x60705c, 4, 0.1, puffTex(), false);
  },
  walls(S) {
    const sec = S.node('section'), breach = S.node('breach');
    if (sec) { sec.visible = false; sec.traverse(o => { o.userData.noGI = true; }); }
    if (breach) breach.visible = false;
    // Which part of the set a point lies in.
    const zoneAt = (x, y) => (y < 4.6 ? 'base' : x < 0.8 ? 'shaft' : 'bath');
    let here = 'shaft', cutOn = false, open = false;
    S.zone = () => (cutOn ? 'cut' : here);
    S.cull((o, c, g) => {
      if (o.zone === 'shaft') {
        if (here !== 'shaft') return false;
        const ly = g.cam.look[1];
        if (!cutOn && Math.abs(ly - c.y) > 4) return o.pos[1] < c.y - 1 && o.pos[1] > c.y - 15;   // the long look down
        return Math.abs(o.pos[1] - (cutOn ? c.y : ly)) < 5.5;
      }
      if (o.zone === 'bath') return here === 'bath' || (here === 'shaft' && open && !cutOn && o.target);
      return here === 'base' || (here === 'shaft' && !cutOn && c.y < 9 && o.pos[0] === 0);
    });
    const damp = dampUniforms(), clean = [weatherModel(S.model, damp)];
    for (const o of Object.values(S.props)) o.traverse(m => { if (m.userData.damp) weather(m.material, damp); });
    soilAll(S);
    const air = cavityAir(S, [-0.4, -1.9, 0.65, 1.9]);
    // A pipe burst beside the window throws water across the light.
    const jet = spray(S, [5.66, 15.25, -3.7], [0.15, 2.5, 0.12], { spread: 0.85, flat: 0.25, glint: 1.6, gain: 2.6, life: 0.8, floor: 14, n: 2600, size: 0.0034 });
    const jet2 = spray(S, [5.0, 14.6, 3.6], [0.2, 3.2, -1.2], { spread: 1.0, life: 0.9, floor: 14, n: 500, size: 0.006, mist: 1.6 });
    clean.push(air.dispose, jet2.dispose, jet.dispose);
    shaft(S, [4.6, 16.3, -3.8], [4.2, 14.2, 0.5], 1.5, 1.6, 0xfff4dc, 0.6, { soft: 0.6 });
    for (const z of [-4, 4.5]) shaft(S, [15.5, 1.9, z], [5, 0.6, z * 0.8], 1.4, 1.6, 0xc8e4e8, 0.35, { falloff: 1.2 });
    haze(S, { box: [-9, 0, -8, 11, 1.5, 8], density: 0.03, color: '#b0c0b8' });
    // Torchlight leaking through cracks as a patrol passes.
    const leak = new THREE.Group(); S.root.add(leak);
    for (let i = 0; i < 7; i++) beam(leak, [0.66, i * 0.45 - 0.4, -1.7 + (i % 4) * 0.7], [-0.6, i * 0.45 - 0.9, -1.7 + (i % 4) * 0.7], 0.05, 0.3, 0xdfeaff, 0.5, 2);
    let fill, front = null;
    if (S.fb) { fill = new THREE.PointLight(0xd8e0d0, 0, 9, 1.2); S.root.add(fill); }
    else {
      const o = { pos: [0, 20, 0], intensity: 0, volumetric: 0, bounce: 0, fxShare: 0, priority: 4, parent: S.root };
      fill = S.R.addLight({ ...o, color: '#d8dcc8', range: 6, radius: 0.3, specular: 0.8 });
      front = S.R.addLight({ ...o, pos: [0, 20, -6], color: '#c8d0c0', range: 12, radius: 0.5, specular: 0.8 });
    }
    // Risers that braced climbers hold on to, and loose dressing that narrows the cavity around a close-up.
    const loose = n => { const o = S.node(n); if (o) { o.visible = false; o.traverse(c => { c.userData.noGI = true; }); } return o; };
    const holds = grips(S); for (const m of holds.mats) weather(m, damp);
    S.extraDispose = () => { holds.dispose(); for (const f of clean) f(); };
    const fgP = loose('fg_pipes'), fgW = loose('fg_wall');
    const mid = S.node('lathmid');
    const Z = {
      shaft: { key: '#e8dcc0', rim: '#c8d8c0', k: 0.65, r: 1.1, ang: 62, el: 40, dist: 1.2, cone: 0.7, spec: 0.8, from: [3, 16, 0], reach: 4 },
      bath: { key: '#fff4e0', rim: '#fff0d8', k: 1.0, r: 1.5, ang: 66, el: 30, spec: 0.7, from: [4.6, 16.5, -6] },
      base: { key: '#d8e4dc', rim: '#a8d0d0', k: 0.8, r: 1.3, from: [16, 2, 0] },
      cut: { off: true },
    };
    shotRig(S, { zone: (p, g) => (g.btr?.cutaway ? Z.cut : Z[zoneAt(p[0], p[1])]) });
    // Muzzle flash for the first-person fight, kept small so it never clouds the lens.
    const flash = sprite(S.root, [0, 0, 0], 0xffc070, 0.22, 0); flash.visible = false; const mz = new THREE.Vector3(); let shots = 0, fl = 0;
    let k = 0;
    S.ups.unshift((dt, g) => {
      const cut = g.props.get('cutaway'); if (sec) sec.visible = !!cut && !cut.visible;
      const pl = g.props.get('plaster'); if (breach) breach.visible = (pl?.state || 0) > 0.8;
      if (mid) mid.visible = (pl?.state || 0) < 0.8;
      const d = pl?.data || {}; k += ((d.sweep || 0) - k) * Math.min(1, dt * 5 || 1);
      holds(g, d.risers, dt);
      const fg = d.fg && d.fg.cut === g.cam.cuts ? d.fg : null;
      for (const [o, p] of [[fgP, fg?.pipes], [fgW, fg?.wall]]) if (o) { o.visible = !!p; if (p) { o.position.set(p[0], p[1], p[2]); o.rotation.y = p[3]; } }
      if ((d.shots || 0) !== shots) { shots = d.shots || 0; if (shots) { fl = 1; const m = S.V.figs?.get(g.player)?.held?.handR?.obj?.userData?.muzzle; if (m?.isObject3D) { m.getWorldPosition(mz); flash.position.copy(mz); } else flash.position.set(0.25, S.R.camera.position.y - 0.15, 0.2); flash.material.rotation = S.t * 7; if (!S.fb) S.R.flashLight?.(flash.position.toArray(), '#ffb060', 1.5, 0.06, 3); } }
      fl = Math.max(0, fl - dt * 14); flash.visible = fl > 0 && !!d.gun; flash.material.opacity = fl * (0.4 + 0.6 * S.flash); flash.scale.setScalar(0.12 + fl * 0.14);
      leak.visible = k > 0.02; leak.position.set(0, (d.sweepY || 0) + Math.sin(S.t * 1.5) * 0.15, -2.2); leak.children.forEach(b => { b.userData.mat.opacity = 0.5 * k; });
      const c = S.R.camera.position, on = cutOn = !!sec?.visible, L = g.cam.look;
      here = on ? 'shaft' : zoneAt(c.x, c.y); open = (pl?.state || 0) > 0.8;
      const inShaft = here === 'shaft', y = c.y - 0.2;
      const ex = S.fb ? 1 : 1 / Math.max(0.2, S.R.exposure || 1);
      const deep = Math.abs(L[1] - c.y) > 4;
      const long = deep && inShaft && !on && !S.fb, play = g.cam.mode === 'custom';
      damp.btrDamp.value.y = long ? 0.6 : 1; damp.btrDamp.value.z = S.t; damp.btrDamp.value.w = inShaft && !on && !d.gun ? (deep ? (play ? 0.25 : 0.4) : 0.5) : 0;
      if (long) damp.btrHaze.value.setRGB(0.06, 0.085, 0.08).multiplyScalar(ex); else damp.btrHaze.value.setRGB(0.07, 0.075, 0.06).multiplyScalar(ex);
      if (!S.fb) for (const e of S.lights) if (e.o.zone === 'shaft') { e.l.intensity = e.base * (long && !play ? 0.7 : 1); e.l.specular = long ? 0.3 : e.o.specular; }
      air.g.visible = inShaft && !on;
      if (air.g.visible) air.update(dt, [0, deep ? c.y - 4 : L[1], 0], ex, d.gun || deep ? 0.5 : 1);
      const wet = here === 'bath' ? (d.spray || 0) * ex : 0;
      jet.update(dt, wet); jet2.update(dt, d.spray > 1 ? wet * 0.6 : 0);
      // Light that travels with the camera inside the shaft, raking across the wet surfaces.
      if (on) { fill.intensity = S.fb ? 6 : 9; fill.position.set(0.3, y + 1.4, -4.4); }
      else if (inShaft) {
        if (S.fb) { fill.intensity = 5; fill.position.set(0.3, L[1] + 1.2, Math.max(-1.7, Math.min(1.7, c.z + (L[2] - c.z) * 0.6))); }
        else if (d.gun) { fill.intensity = 3; fill.position.set(-0.6, c.y + 0.85, 0.3); }
        // Down the length of the shaft the light falls off gently, so nearby pipes don't burn out.
        else if (long) { fill.intensity = lampFor(S.R, play ? 1.1 : 0.6, 3) / 3; fill.position.set(0.1, c.y - (play ? 2.2 : 3), 0.2); }
        else if (Math.abs(L[1] - c.y) > 3) { fill.intensity = lampFor(S.R, 1.0, 3); fill.position.set(0.3, c.y - 2.5, 0.8); }
        else { fill.intensity = lampFor(S.R, 1.6, 1.4); fill.position.set(0.35, L[1] + 0.9, Math.max(-1.75, Math.min(1.75, L[2] + Math.sign(L[2] - c.z || 1) * 0.9))); }
      } else fill.intensity = 0;
      if (front) {
        if (on) { front.intensity = 4; front.position.set(1.2, y + 1.5, -7); front.only = null; }
        else if (inShaft && !d.gun && Math.abs(L[1] - c.y) <= 3) { front.intensity = lampFor(S.R, 0.5, 1.2); front.position.set(0.1, L[1] + 0.5, c.z); front.only = 'world'; }
        else if (here === 'bath' && d.above === g.cam.cuts) { front.intensity = 18; front.position.set(4.6, c.y - 0.2, 0.8); front.only = null; front.specular = 0.2; }
        else front.intensity = 0;
        if (!on) front.distance = here === 'bath' ? 8 : 4; else front.distance = 12;
        if (here !== 'bath') front.specular = 0.8;
      }
      if (!S.fb) { fill.only = on || d.gun || Math.abs(L[1] - c.y) > 3 || !S.rig ? null : 'world'; fill.distance = long ? 12 : on ? 8 : 6; fill.decay = long ? 1 : 2; fill.specular = long ? 0.3 : d.gun ? 0.25 : 0.8; }
    });
  },
  streets(S) {
    const blocks = S.node('chase'); if (blocks) blocks.visible = S.g0?.variant === 'chase';
    if (!S.fb) return;
    const e = S.lights[0]; if (e && 'intensity' in e.l) S.ups.push(() => { e.l.intensity = e.base * (1 + 0.25 * S.flash * Math.sin(S.t * 13) * Math.sin(S.t * 7.1)); });
    sprite(S.root, [-7, 2.2, -4.6], 0xff7020, 9, 0.35);
  },
  drive(S) {
    // Daylight through the glass, broken up by the buildings going past.
    let road = 0;
    const rear = { from: [0, 1.5, -6] };   // passengers in the back are lit across the face
    shotRig(S, { key: '#d8ecec', rim: '#c0e0e0', k: 1.4, r: 1.5, ang: 70, el: 22, from: [0, 1.5, 6], zone: p => (p[2] < -0.2 ? rear : null), solo: true, dist: 1.2, cone: 0.5, reach: 3,
      pulse: () => 0.8 + 0.3 * Math.sin(road * 0.45) * Math.sin(road * 0.17 + 1) });
    const LEN = 60, N = 6, r = rng(21), city = new THREE.Group(); S.root.add(city);
    const src = {}; for (const n of ['chunk0', 'chunk1', 'chunk2', 'chunk_noodles', 'chunk_club', 'chunk_office']) { src[n] = S.node(n); src[n].removeFromParent(); }
    const marks = new Map(S.def.landmarks.map(l => [Math.round((l.at - 30) / LEN), 'chunk_' + l.id]));
    const slots = new Map(), spare = {};
    const unbatch = batchSigns(Object.values(src), S.q);
    const take = n => (spare[n]?.pop()) || src[n].clone(true);
    // Blocks far down the road keep only their massing.
    const small = o => { const l = []; o.traverse(m => { if (m.isMesh && /^(marks|none\.|noise\.|fabric|planks|paintmetal\.x|wood)/.test(m.material.name)) l.push(m); }); return l; };
    const nearBlocks = S.q.detail > 2 ? 4 : S.q.detail > 1 && !S.q.handheld ? 3 : 2;
    const traffic = Array.from({ length: 7 }, (_, i) => { const c = proto(S.K, 'k_traffic' + (i % 4)); c.rotation.y = Math.PI; city.add(c); return { c, z: i * 37 + r() * 20, x: 5.2 + (i % 2) * 0.3, v: 9 + r() * 5 }; });
    let crowd = null; const peds = [];
    const n = Math.round(40 * (S.q.crowd ?? 1));
    try { crowd = n ? S.V.cast.crowd(n, { kind: 'city' }) : null; } catch { crowd = null; }
    if (crowd?.object) { city.add(crowd.object); crowd.object.frustumCulled = false; for (let i = 0; i < n; i++) peds.push({ x: (i % 2 ? 1 : -1) * (8 + r() * 2.8), z: r() * 160, v: (r() < 0.5 ? -1 : 1) * (1 + r() * 0.6) }); }
    S.extraDispose = () => { crowd?.dispose?.(); unbatch(); };
    S.ups.push((dt, g) => {
      const d = road = g.props.get('drive')?.state || 0, i0 = Math.floor(d / LEN) - 1;
      for (const [i, s] of slots) if (i < i0 || i >= i0 + N) { city.remove(s.o); (spare[s.n] ||= []).push(s.o); slots.delete(i); }
      for (let i = i0; i < i0 + N; i++) { let s = slots.get(i); if (!s) { const n = marks.get(i) || 'chunk' + (((i % 3) + 3) % 3); s = { n, o: take(n) }; s.o.userData.small ||= small(s.o); slots.set(i, s); city.add(s.o); } s.o.position.z = i * LEN - d;
        const near = i - i0 < nearBlocks + 1; if (s.o.userData.near !== near) { s.o.userData.near = near; for (const m of s.o.userData.small) m.visible = near; } }
      // Buildings and gaps slide light and shade across the cabin.
      S.lights.forEach((e, i) => { if ('intensity' in e.l) e.l.intensity = e.base * (0.75 + 0.35 * Math.sin(d * 0.45 + i * 2) * Math.sin(d * 0.17 + 1)); });
      for (const t of traffic) { const z = 200 - (((t.z + d + S.t * t.v) % 260) + 260) % 260; t.c.position.set(t.x, 0, z); }
      if (peds.length) { peds.forEach((p, i) => { const z = ((((p.z + S.t * p.v - d) % 160) + 160) % 160) - 40; crowd.set(i, [p.x, 0.15, z], p.v > 0 ? 0 : Math.PI, S.fb ? undefined : S.t * p.v * 4 + i); }); crowd.update?.(dt); }
    });
  },
};
