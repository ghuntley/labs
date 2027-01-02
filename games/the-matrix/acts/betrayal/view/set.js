// View for every act 3 set. All state is read from props and actors each frame, so built sets can be cached.
import { THREE, load, kitScene, proto, isFallback, fxFallback, envMap, sprite, beam, glowTex, puffTex, dispose, retain } from './core.js';
import { KINDS } from './models.js';
import { spoon } from './spoon.js';
import { shotRig } from './rig.js';
import { plasterWall } from './plaster.js';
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
  let model, K; try { [model, K] = await Promise.all([load(V, name, release), kitScene(V, release)]); } catch (e) { release(); throw e; }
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
  for (const l of list) S.light(l);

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

  EXTRA[name]?.(S);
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
  const cap = S.q.detail > 2 ? 6 : 4;
  const get = i => pool[i] ||= (() => {
    const b = beam(S.root, [0, 0, 0], [0, -9, 0], 0.08, 3.2, 0xdfeaff, 0.22, 4); b.userData.f = sprite(b, [0, 0, 0], 0xe8f0ff, 0.35, 0.9);
    if (live && i < cap) {
      // Real light and a volumetric cone; the card beam stays as the fallback for the rest.
      b.userData.l = S.R.addLight({ type: 'spot', pos: [0, -50, 0], target: [0, -51, 0], color: '#dfeaff', intensity: 0, range: 16, angle: 0.26, penumbra: 0.8, volumetric: 0.35, noDim: true, priority: 3, bounce: 0, parent: S.root, temp: !!S.guest, beam: { intensity: 0.07, length: 9, r0: 0.04, falloff: 1.6, aniso: 0.3 } });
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
      const hit = g.world.raycast(b.position.toArray(), dir.toArray(), 9, 'shot'), reachT = hit ? hit.t : 9, len = Math.max(0.6, reachT); b.scale.set(1, len / 9, 1); b.userData.f.scale.set(0.3, 0.3 * 9 / len, 1);
      b.userData.mat.color.set(col);
      const l = b.userData.l;
      // Fade beams that point into the lens, where they would wash out the frame.
      const toCam = dir.x * (c.x - b.position.x) + dir.y * (c.y - b.position.y) + dir.z * (c.z - b.position.z), facing = Math.max(0, toCam / (b.position.distanceTo(c) || 1)), soft = 1 - 0.75 * facing * facing;
      b.userData.mat.opacity = 0.16 * soft; b.userData.f.material.opacity = 0.3 + 0.6 * facing;
      // Hold the pool of light at an even brightness however near the wall is.
      if (l) { const I = Math.min(30, 1.6 * Math.max(0.8, reachT) ** 2); l.intensity = I; if (l.beam) l.beam.intensity = 0.07 * soft * 40 / I; l.color.set(col); l.position.copy(b.position); l.target.position.copy(b.position).add(dir); if (l.beam) l.beam.d.length = len; }
      const d = b.position.distanceToSquared(c); if (d < bd) { bd = d; best = [b.position.clone(), dir.clone()]; }
    }
    for (; i < pool.length; i++) { pool[i].visible = false; if (pool[i].userData.l) pool[i].userData.l.intensity = 0; }
    if (spot) { spot.intensity = best ? 30 : 0; if (best) { spot.position.copy(best[0]); spot.target.position.copy(best[0]).add(best[1]); } }
  });
}

// A light shaft: volumetric where the renderer can draw one, crossed cards otherwise.
function shaft(S, a, b, w, h, color, k, o = {}) {
  if (!S.fb && S.q.vol > 0) return S.R.addVolume({ type: 'shaft', pos: a, target: b, size: [w, h], color, intensity: k * S.dim, ...o });
  if (o.side) w = h; return beam(S.root, a, b, w, w * 1.6, color, 0.12 * k * S.dim);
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
    if (S.q.detail > 0) for (const z of [-1.3, 1.3]) shaft(S, [4, 1.75, z], [0.6, 0.05, z + 0.85], 1.3, 1.5, 0xfff0dc, 0.35);
    if (S.q.detail > 0) shaft(S, [6.2, 1.75, -7.6], [3.4, 0.35, -6.9], 1.5, 1.1, 0xffecd0, 0.3);
    if (S.fb) sprite(S.root, [1.4, 0.7, 2.2], 0x4a90ff, 1.6, 0.25);
  },
  stairs(S) {
    if (!S.fb && S.q.vol > 0) shaft(S, [0, 14, 0], [0, -12, 0], 3.4, 5.6, 0xfff4d8, 0.3, { side: [1, 0, 0], falloff: 1.8, soft: 0.7 });
    else beam(S.root, [0, 14, 0], [0, -12, 0], 3.5, 4.5, 0xfff4d8, 0.12 * S.dim, 4);
  },
  tvshop(S) {
    const bars = { type: 'blinds', slats: 7, open: 0.8, side: [0, 1, 0] };   // slats run upright like the window bars
    for (const x of [-2.2, 2.2]) shaft(S, [x, 1.9, -7], [x * 0.75, 0.2, -1], 2.4, 1.4, 0xd8f0e8, 0.7, bars);
    shaft(S, [0, 1.5, -7], [0, 0.3, -2.5], 1.1, 2.2, 0xd8f0e8, 0.4);
    shaft(S, [-3.6, 2.1, 1.5], [0.8, 0.3, 2.5], 2.0, 1.3, 0xf0e8d0, 0.7, bars);
    if (haze(S, { box: [-3.4, 0, -6.8, 3.4, 1.4, 6.8], density: 0.03, color: '#c8d8d0' })) return;
    for (let i = 0; i < 5; i++) { const s = sprite(S.root, [(i - 2) * 1.1, 1.2 + (i % 2), -5 + i * 1.5], 0x809890, 4, 0.12, puffTex(), false); S.ups.push(() => { s.material.rotation = S.t * 0.03 + i; }); }
  },
  tenement(S) {
    shaft(S, [-11, 1.5, 3.4], [-6, 0.2, 3.4], 1.9, 2.0, 0xf0f8f0, 0.6);
    // Passing floor lights while the lift moves.
    const strip = sprite(S.root, [0, 13, 0.9], 0xfff0d0, 1.2, 0);
    S.ups.push((dt, g) => { const on = g.props.get('lift1')?.data.ride; strip.material.opacity = on ? 0.35 : 0; strip.position.y = 14.4 - ((S.t * 1.6) % 2.4); });
  },
  eighth(S) {
    shotRig(S, { key: '#e0dcc0', rim: '#c8e0e8', k: 2.5, r: 4 });
    if (haze(S, { box: [-1.4, 0, -22, 1.4, 1.6, 12], density: 0.04, color: '#a8b8a0' })) { haze(S, { box: [-9.5, 0, -16, -1.7, 1.2, 12], density: 0.02, color: '#a8b8a0' }); return; }
    for (let i = 0; i < 6; i++) sprite(S.root, [0, 1.2, 10 - i * 5], 0x60705c, 4, 0.1, puffTex(), false);
  },
  walls(S) {
    const sec = S.node('section'), breach = S.node('breach');
    if (sec) { sec.visible = false; sec.traverse(o => { o.userData.noGI = true; }); }
    if (breach) breach.visible = false;
    shaft(S, [4.6, 16.3, -3.8], [4.2, 14.2, 0.5], 1.5, 1.6, 0xfff4dc, 0.25, { soft: 0.8 });
    for (const z of [-4, 4.5]) shaft(S, [15.5, 1.5, z], [5, 0.6, z * 0.8], 1.8, 2.2, 0xd8e8ff, 0.5, { falloff: 1.2 });
    haze(S, { box: [-9, 0, -8, 11, 1.5, 8], density: 0.03, color: '#b0c0b8' });
    // Torchlight leaking through cracks as a patrol passes.
    const leak = new THREE.Group(); S.root.add(leak);
    for (let i = 0; i < 7; i++) beam(leak, [0.66, i * 0.45 - 0.4, -1.7 + (i % 4) * 0.7], [-0.6, i * 0.45 - 0.9, -1.7 + (i % 4) * 0.7], 0.05, 0.3, 0xdfeaff, 0.5, 2);
    let fill, front = null;
    if (S.fb) { fill = new THREE.PointLight(0xd8e0d0, 0, 9, 1.2); S.root.add(fill); }
    else {
      fill = S.R.addLight({ pos: [0, 20, 0], color: '#d8e0d0', intensity: 0, range: 8, radius: 0.4, volumetric: 0, bounce: 0, priority: 4, parent: S.root });
      front = S.R.addLight({ pos: [0, 20, -6], color: '#c8d0c8', intensity: 0, range: 14, radius: 1, volumetric: 0, bounce: 0, priority: 4, parent: S.root });
    }
    // Risers that braced climbers hold on to, and loose dressing that narrows the cavity around a close-up.
    const loose = n => { const o = S.node(n); if (o) { o.visible = false; o.traverse(c => { c.userData.noGI = true; }); } return o; };
    const riser0 = loose('fg_riser'), risers = [];
    const fgP = loose('fg_pipes'), fgW = loose('fg_wall');
    const mid = S.node('lathmid');
    shotRig(S, { key: '#e8e0c8', rim: '#c8e0d0', k: 2, r: 2.5 });
    // Muzzle flash for the first-person fight, kept small so it never clouds the lens.
    const flash = sprite(S.root, [0, 0, 0], 0xffc070, 0.22, 0); flash.visible = false; const mz = new THREE.Vector3(); let shots = 0, fl = 0;
    let k = 0;
    S.ups.push((dt, g) => {
      const cut = g.props.get('cutaway'); if (sec) sec.visible = !!cut && !cut.visible;
      const pl = g.props.get('plaster'); if (breach) breach.visible = (pl?.state || 0) > 0.8;
      if (mid) mid.visible = (pl?.state || 0) < 0.8;
      const d = pl?.data || {}; k += ((d.sweep || 0) - k) * Math.min(1, dt * 5 || 1);
      let n = 0;
      if (riser0) for (const list of Object.values(d.risers || {})) for (const p of list) {
        let r = risers[n];
        if (!r) { r = risers[n] = riser0.clone(true); r.visible = true; r.rotation.y = n * 1.7; S.root.add(r); }
        r.visible = true; r.position.set(p[0], 15.75 + (n % 3) * 0.3, p[2]); n++;
      }
      for (; n < risers.length; n++) risers[n].visible = false;
      const fg = d.fg && d.fg.cut === g.cam.cuts ? d.fg : null;
      for (const [o, p] of [[fgP, fg?.pipes], [fgW, fg?.wall]]) if (o) { o.visible = !!p; if (p) { o.position.set(p[0], p[1], p[2]); o.rotation.y = p[3]; } }
      if ((d.shots || 0) !== shots) { shots = d.shots || 0; if (shots) { fl = 1; const m = S.V.figs?.get(g.player)?.held?.handR?.obj?.userData?.muzzle; if (m?.isObject3D) { m.getWorldPosition(mz); flash.position.copy(mz); } else flash.position.set(0.25, S.R.camera.position.y - 0.15, 0.2); flash.material.rotation = S.t * 7; if (!S.fb) S.R.flashLight?.(flash.position.toArray(), '#ffb060', 4, 0.06, 3); } }
      fl = Math.max(0, fl - dt * 14); flash.visible = fl > 0 && !!d.gun; flash.material.opacity = fl * (0.4 + 0.6 * S.flash); flash.scale.setScalar(0.12 + fl * 0.14);
      leak.visible = k > 0.02; leak.position.set(0, (d.sweepY || 0) + Math.sin(S.t * 1.5) * 0.15, -2.2); leak.children.forEach(b => { b.userData.mat.opacity = 0.5 * k; });
      // A soft key that travels with the camera inside the shaft.
      const c = S.R.camera.position, on = !!sec?.visible, inShaft = (c.x < 0.8 && c.y > 4.5) || on;
      const y = c.y - 0.2, L = g.cam.look;
      if (on) { fill.intensity = S.fb ? 6 : 9; fill.position.set(0.3, y + 1.4, -4.4); }
      else if (inShaft) {
        fill.intensity = S.fb ? 5 : d.gun ? 0.5 : 1.3;
        if (d.gun) fill.position.set(0.1, c.y + 1.2, -0.6); else fill.position.set(0.3, L[1] + 1.2, Math.max(-1.7, Math.min(1.7, c.z + (L[2] - c.z) * 0.6)));
      } else fill.intensity = 0;
      if (front) { front.intensity = on ? 4 : 0; front.position.set(1.2, y + 1.5, -7); }
    });
  },
  streets(S) {
    const blocks = S.node('chase'); if (blocks) blocks.visible = S.g0?.variant === 'chase';
    if (!S.fb) return;
    const e = S.lights[0]; if (e && 'intensity' in e.l) S.ups.push(() => { e.l.intensity = e.base * (1 + 0.25 * S.flash * Math.sin(S.t * 13) * Math.sin(S.t * 7.1)); });
    sprite(S.root, [-7, 2.2, -4.6], 0xff7020, 9, 0.35);
  },
  drive(S) {
    const LEN = 60, N = 6, r = rng(21), city = new THREE.Group(); S.root.add(city);
    const src = {}; for (const n of ['chunk0', 'chunk1', 'chunk2', 'chunk_noodles', 'chunk_club', 'chunk_office']) { src[n] = S.node(n); src[n].removeFromParent(); }
    const marks = new Map(S.def.landmarks.map(l => [Math.round((l.at - 30) / LEN), 'chunk_' + l.id]));
    const slots = new Map(), spare = {};
    const take = n => (spare[n]?.pop()) || src[n].clone(true);
    const traffic = Array.from({ length: 7 }, (_, i) => { const c = proto(S.K, 'k_traffic' + (i % 4)); c.rotation.y = Math.PI; city.add(c); return { c, z: i * 37 + r() * 20, x: 5.2 + (i % 2) * 0.3, v: 9 + r() * 5 }; });
    let crowd = null; const peds = [];
    const n = Math.round(40 * (S.q.crowd ?? 1));
    try { crowd = n ? S.V.cast.crowd(n, { kind: 'city' }) : null; } catch { crowd = null; }
    if (crowd?.object) { city.add(crowd.object); crowd.object.frustumCulled = false; for (let i = 0; i < n; i++) peds.push({ x: (i % 2 ? 1 : -1) * (8 + r() * 2.8), z: r() * 160, v: (r() < 0.5 ? -1 : 1) * (1 + r() * 0.6) }); }
    S.extraDispose = () => crowd?.dispose?.();
    S.ups.push((dt, g) => {
      const d = g.props.get('drive')?.state || 0, i0 = Math.floor(d / LEN) - 1;
      for (const [i, s] of slots) if (i < i0 || i >= i0 + N) { city.remove(s.o); (spare[s.n] ||= []).push(s.o); slots.delete(i); }
      for (let i = i0; i < i0 + N; i++) { let s = slots.get(i); if (!s) { const n = marks.get(i) || 'chunk' + (((i % 3) + 3) % 3); s = { n, o: take(n) }; slots.set(i, s); city.add(s.o); } s.o.position.z = i * LEN - d; }
      // Buildings and gaps slide light and shade across the cabin.
      S.lights.forEach((e, i) => { if ('intensity' in e.l) e.l.intensity = e.base * (0.75 + 0.35 * Math.sin(d * 0.45 + i * 2) * Math.sin(d * 0.17 + 1)); });
      for (const t of traffic) { const z = 200 - (((t.z + d + S.t * t.v) % 260) + 260) % 260; t.c.position.set(t.x, 0, z); }
      if (peds.length) { peds.forEach((p, i) => { const z = ((((p.z + S.t * p.v - d) % 160) + 160) % 160) - 40; crowd.set(i, [p.x, 0.15, z], p.v > 0 ? 0 : Math.PI, S.fb ? undefined : S.t * p.v * 4 + i); }); crowd.update?.(dt); }
    });
  },
};
