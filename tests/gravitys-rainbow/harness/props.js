// Review bench for props.
//   ?scene=./props.js&mods=props[&bench=day|beach|sky|hall][&id=cart,car][&turn=4][&strip=1][&lod=1]
// Without `id` it offers the fixed comparison shots that belong to the chosen bench.
// Benches come from art/props/bench.py and are served by art/props/shoot.mjs; elsewhere pass &set=demo.
import * as THREE from '/games/gravitys-rainbow/js/gfx/three.js';
import { BUILT } from '/games/gravitys-rainbow/js/sets/index.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Fixed comparison shots: name -> { bench, id, yaw, el, zoom, at, y, set, clip, t, cam, move, extra }
export const SHOTS = {
  octo_idle: { bench: 'beach', id: 'octopus', yaw: 0.6, el: 0.28, d: 4.6, at: [0, 0.45, 0], t: 3 },
  octo_face: { bench: 'beach', id: 'octopus', yaw: 0.75, el: 0.12, d: 1.9, at: [0, 0.6, 0], t: 3 },
  octo_swim: { bench: 'beach', id: 'octopus', yaw: 1.2, el: 0.3, d: 5, at: [0, 0.4, 0], clip: 'swim', move: 2.4, t: 2.5 },
  octo_warn: { bench: 'beach', id: 'octopus', yaw: 0.35, el: 0.15, d: 5, at: [0, 0.9, 0.2], clip: 'reach', set: { warn: 1 }, reach: [0.3, 1.3, 3], t: 1.2 },
  octo_grab: { bench: 'beach', id: 'octopus', yaw: 0.9, el: 0.2, d: 5, at: [0, 0.6, 0.6], clip: 'grab', pre: 'reach', t: 0.3 },
  octo_tank: { bench: 'hall', id: 'octopus', yaw: 0.5, el: 0.1, d: 1.5, y: 1.3, at: [0, 1.3, 0], opts: { scale: 0.3, tank: true }, t: 3 },
  balloon: { bench: 'sky', id: 'balloon', yaw: 0.6, el: 0.05, d: 34, at: [0, 9, 0], fov: 45 },
  balloon_in: { bench: 'sky', id: 'balloon', cam: [[-0.35, 1.62, -0.3], [0.3, 0.9, 1.5]], fov: 64 },
  balloon_up: { bench: 'sky', id: 'balloon', cam: [[-0.6, 1.62, -0.6], [0.1, 4.2, 0.2]], fov: 75, set: { burn: 1 }, t: 1 },
  balloon_basket: { bench: 'sky', id: 'balloon', yaw: 0.7, el: 0.25, d: 4.5, at: [0, 1.1, 0], fov: 45 },
  plane: { bench: 'sky', id: 'plane', yaw: 0.8, el: 0.25, d: 15, at: [0, 0, 0] },
  plane_splat: { bench: 'sky', id: 'plane', yaw: -1.1, el: 0.35, d: 11, at: [0, 0.2, 0.5], set: { splat: 0.75, bank: 0.6 }, t: 1.5 },
  plane_far: { bench: 'sky', id: 'plane', yaw: 1.4, el: -0.15, d: 30, at: [0, 0, 0], fov: 40, set: { splat: 0.5 }, t: 1.5 },
  cart: { bench: 'day', id: 'cart', yaw: 0.7, el: 0.35 },
  cart_seat: { bench: 'day', id: 'cart', cam: [[0, 1.55, -0.6], [0, 1.3, 12]], fov: 64 },
  bulb: { bench: 'hall', id: 'bulb', yaw: 0.3, el: 0.1, y: 1.5, set: { glow: 1 }, zoom: 1.5, t: 1 },
  bulb_off: { bench: 'hall', id: 'bulb', yaw: 0.3, el: 0.1, y: 1.5, set: { glow: 0 }, zoom: 1.5, t: 2, with: [['socket', 0, 1.5, 0]] },
  car: { bench: 'day', id: 'car', yaw: 0.7, el: 0.18 },
  car_rear: { bench: 'day', id: 'car', yaw: 2.5, el: 0.22 },
  crab: { bench: 'beach', id: 'crab', yaw: 0.4, el: 0.6, y: 1.2, t: 1 },
  pie: { bench: 'day', id: 'pie', yaw: 0.4, el: 0.6, y: 0.5 },
  splat: { bench: 'day', id: 'splat', yaw: 0.4, el: 0.9, y: 0.005, t: 1 },
  buffer: { bench: 'day', id: 'buffer', yaw: 0.5, el: 0.2 },
  beam: { bench: 'day', id: 'beam', yaw: 0.35, el: 0.05, d: 11, at: [0, 1.8, 0] },
  crates: { bench: 'day', id: 'crates', yaw: 0.5, el: 0.25 },
  debris: { bench: 'day', id: 'debris', yaw: 0.5, el: 0.3, y: 0.8 },
  node: { bench: 'day', id: 'node', yaw: 0.5, el: 0.3, set: { on: 0 } },
  node_on: { bench: 'hall', id: 'node', yaw: 0.5, el: 0.3, set: { on: 1 }, t: 2.5 },
  inspector: { bench: 'hall', id: 'inspector', yaw: 0.5, el: 0.15, y: 1.5, t: 1 },
  socket: { bench: 'day', id: 'socket', yaw: 0.5, el: 0.4, y: 1 },
  banana: { bench: 'day', id: 'banana', yaw: 0.4, el: 0.2, y: 1.5 },
  rocket: { bench: 'sky', id: 'rocket', yaw: 0.4, el: 0.05 },
  fragment: { bench: 'day', id: 'fragment', yaw: 0.5, el: 0.6, y: 0.5 },
  ukulele: { bench: 'day', id: 'ukulele', yaw: 0.5, el: 0.7 },
  harmonica: { bench: 'day', id: 'harmonica', yaw: 0.5, el: 0.6 },
  phone: { bench: 'day', id: 'phone', yaw: 0.5, el: 0.35 },
  parcel: { bench: 'day', id: 'parcel', yaw: 0.5, el: 0.4 },
  pin: { bench: 'day', id: 'pin', yaw: 0.5, el: 0.3, y: 1 },
  projector: { bench: 'day', id: 'projector', yaw: 0.9, el: 0.25 },
  paper: { bench: 'day', id: 'paper', yaw: 0.3, el: 0.2, y: 1.1, t: 0.6 },
};

// Motion strips: each drives a prop over `dur` seconds.
const STRIPS = {
  s_octo_swim: { bench: 'beach', id: 'octopus', dur: 1.6, yaw: 1.3, el: 0.35, d: 5.5, at: [0, 0.4, 0], run: (p, t) => { p.play('swim'); p.root.position.z = t * 2.4; } },
  s_octo_attack: { bench: 'beach', id: 'octopus', dur: 1.8, yaw: 1.0, el: 0.2, d: 7, at: [0, 0.8, 1], fixed: true, run: (p, t) => {
    if (t < 0.8) { p.play('reach'); p.set('warn', t / 0.8); } else { p.play('grab', { loop: false }); p.set('warn', 0); p.root.position.z = Math.min(1, (t - 0.8) / 0.25) * 2.2; } } },
  s_octo_reach: { bench: 'beach', id: 'octopus', dur: 2.4, yaw: 0.9, el: 0.25, d: 6, at: [0, 0.7, 0.8], run: (p, t) => { p.play('idle'); p.set('reach', V(Math.sin(t * 2) * 1.2, 1.2, 2.6)); } },
  s_crab: { bench: 'beach', id: 'crab', dur: 0.8, yaw: 0.3, el: 0.5, y: 1.2 },
  s_bulb: { bench: 'hall', id: 'bulb', dur: 1.0, yaw: 0.2, el: 0.1, y: 1.5, zoom: 1.3, fixed: true, d: 2.2, run: (p, t) => { p.set('glow', 1); p.set('talk', t < 0.5 ? 0.5 + 0.5 * Math.sin(t * 17) : 0); const k = Math.min(1, Math.max(0, (t - 0.5) / 0.38)); p.root.position.set(-0.5 + k, 1.5 - Math.sin(k * Math.PI) * 0.2, 0); } },
  s_plane: { bench: 'sky', id: 'plane', dur: 2, yaw: 0.9, el: 0.3, d: 14, at: [0, 0, 0], run: (p, t) => { p.set('splat', Math.floor(t * 3) / 6); p.set('bank', Math.sin(t * 3)); } },
  s_node: { bench: 'hall', id: 'node', dur: 2.4, yaw: 0.5, el: 0.3, d: 3, at: [0, 0.7, 0], run: (p, t) => p.set('on', t < 0.8 ? t * 0.75 : 1) },
  s_burn: { bench: 'sky', id: 'balloon', dur: 1.5, cam: [[-0.35, 1.62, -0.3], [0, 4, 0.3]], fov: 70, run: (p, t) => p.set('burn', t > 0.1 && t < 1 ? 1 : 0) },
  s_insp: { bench: 'hall', id: 'inspector', dur: 1.2, yaw: 0.4, el: 0.15, y: 1.5, run: (p, t) => { p.root.rotation.y = t; } },
};

export default async function (H) {
  const E = H.engine, P = E.services.props, q = new URLSearchParams(location.search);
  let bench = q.get('bench');
  if (!H.set) {
    bench ||= 'day'; const id = 'bench_' + bench;
    try { const meta = (await import(`/bench/${id}/data.js`)).default; BUILT[id] = { data: async () => ({ default: meta }) }; H.set = await E.loadSet(id); }
    catch (e) { H.set = await E.loadSet('demo'); bench = null; }
  } else bench = null;
  H.shots = {};
  let cur = [], shot = null, clock = 0;
  const clear = () => { for (const p of cur) p.dispose(); cur = []; };
  const lod = q.has('lod') ? +q.get('lod') : undefined;

  function frame(s, p) {
    const man = P.info(s.id), b = man.box, fov = s.fov || 35;
    if (s.cam) return { pos: V(...s.cam[0]), at: V(...s.cam[1]), fov };
    const c = V((b[0] + b[3]) / 2, (b[1] + b[4]) / 2 + (s.y || 0), (b[2] + b[5]) / 2), r = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2;
    const at = s.at ? V(...s.at) : c, d = s.d || (r / Math.tan(fov * Math.PI / 360)) * (s.zoom || 1.05), yaw = s.yaw ?? 0.6, el = s.el ?? 0.25;
    const off = s.fixed ? V(0, 0, 0) : V(p.root.position.x, 0, p.root.position.z);
    at.add(off);
    return { pos: at.clone().add(V(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el)).multiplyScalar(d)), at, fov };
  }
  function aim(f) {
    const c = E.camera; c.position.copy(f.pos); c.fov = f.fov; c.near = Math.max(0.005, Math.min(0.05, f.pos.distanceTo(f.at) / 20)); c.updateProjectionMatrix(); c.lookAt(f.at); c.updateMatrixWorld();
    E.fx.focus.value = f.pos.distanceTo(f.at); E.fx.aperture.value = 0;
  }
  function drive(dt) {
    clock += dt; const p = cur[0]; if (!p || !shot) return;
    if (shot.move) p.root.position.z += shot.move * dt;
    if (shot.run) shot.run(p, clock);
    for (const o of cur) o.update(dt);
  }
  async function stage(s) {
    await P.load([s.id, ...(s.with || []).map(w => w[0])]);
    clear(); shot = s; clock = 0;
    const p = P.create(s.id, { seed: 3, lod, ...(s.opts || {}) }); p.root.position.y = s.y || 0; cur.push(p);
    for (const [id, x, y, z] of s.with || []) { const o = P.create(id, { seed: 4, lod }); o.root.position.set(x, y, z); cur.push(o); }
    aim(frame(s, p));
    if (s.pre) { p.play(s.pre); p.set('warn', 1); for (let i = 0; i < 30; i++) p.update(1 / 30); p.set('warn', 0); }
    if (s.clip) p.play(s.clip, { loop: s.clip !== 'grab' });
    for (const [k, v] of Object.entries(s.set || {})) p.set(k, v);
    if (s.reach) p.set('reach', V(...s.reach));
    const n = Math.round((s.t ?? 0.5) * 30); p.update(0);
    for (let i = 0; i < n; i++) drive(1 / 30);
    aim(frame(s, p)); p.update(0);
    return p;
  }
  const shots = {};
  const ids = q.get('id')?.split(',');
  if (ids) {
    const n = +(q.get('turn') || 4);
    for (const id of ids) {
      const base = Object.values(SHOTS).find(s => s.id === id && !s.cam) || { id };
      for (let i = 0; i < n; i++) { const s = { ...base, yaw: 0.6 + i * Math.PI * 2 / n, move: 0 }; shots[`${id}_${i}`] = () => stage(s); }
    }
  } else if (q.has('strip')) {
    const n = +(q.get('n') || 6), only = q.get('only');
    for (const [k, s] of Object.entries(STRIPS)) {
      if ((bench && s.bench !== bench) || (only && !only.split(',').includes(k))) continue;
      for (let i = 0; i < n; i++) shots[`${k}_${i}`] = async () => {
        if (i === 0 || shot !== s) { await stage({ ...s, t: 0 }); shot = s; if (s.move || k.includes('swim')) for (let j = 0; j < 45; j++) drive(1 / 30); clock = 0; }
        const target = (i + 0.5) / n * s.dur; while (clock < target) drive(1 / 60);
        aim(frame(s, cur[0])); cur[0].update(0);
      };
    }
  } else for (const [k, s] of Object.entries(SHOTS)) if ((!bench || s.bench === bench) && P.info(s.id)) shots[k] = () => stage(s);
  H.props = { stage, SHOTS, cur: () => cur };
  // hold still while the frame settles, unless watched live
  return { shots, update: dt => { if (q.has('live')) drive(dt); } };
}
