// The city seen from a hovercar.
import * as THREE from './three.js';
import { Kit } from './kit.js';
import { OUT } from './sets.js';
import { instance, loadModels } from './models.js';
import { rng } from '../../core/util.js';
import { trafficLane, LANE_M } from '../../core/tasks.js';

export async function buildFlight(F, mood, q) {
  await loadModels();
  const L = { id: 'sky:' + F.kind, variant: '', rooms: [], solids: [], props: [], marks: {}, meta: {} };
  const k = new Kit(L, mood, q), O = OUT[mood] || OUT.day, g = k.g, r = rng(F.R.seed * 7);
  k.outdoor = true; k.night = mood === 'night'; k.amb = 'fly';
  k.look = { ...O.look, fog: [O.look.fog[0], 0.0022], sun: [O.look.sun[0], O.look.sun[1], O.look.sun[2]], shadowR: 0.01, refl: null, age: 0.5 };
  if (k.night) Object.assign(k.look, { fog: ['#2e2624', 0.0018], sun: ['#8090c0', 0.7, [0.4, 0.8, 0.3]], env: 'dawn', envI: 0.4, win: 1.4, air: 0.01, grade: { ...O.look.grade, exposure: 1.3, streak: 0.15 } });
  k.sky('dust', O.sky);
  const pts = [{ x: 0, y: 90, z: 0 }, ...F.gates];
  const last = pts[pts.length - 1]; for (let i = 1; i < 8; i++) pts.push({ x: last.x + Math.sin(last.yaw + i * 0.5) * 300 * i * 0.7, y: last.y, z: last.z + Math.cos(last.yaw + i * 0.5) * 300 * i * 0.7 });
  const clearAt = (x, z) => { let m = 1e9, y = 100; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t); if (d < m) { m = d; y = a.y + (b.y - a.y) * t; } } return [m, y]; };
  const xs = pts.map(p => p.x), zs = pts.map(p => p.z), X0 = Math.min(...xs) - 500, X1 = Math.max(...xs) + 500, Z0 = Math.min(...zs) - 500, Z1 = 500;
  g.plain(k.night ? '#16161a' : '#4e4a44', 1).floor(X0 - 1500, Z0 - 1500, X1 + 1500, Z1 + 1500, 0, { seg: 1e9 });
  const towers = [];
  const cell = q.detail ? 70 : 120, suburb = F.kind === 'south' || F.kind === 'home';
  for (let x = X0; x < X1; x += cell) for (let z = Z0; z < Z1; z += cell) {
    if (r() < 0.25) continue;
    const px = x + r.range(-15, 15), pz = z + r.range(-15, 15), [d, y] = clearAt(px, pz); if (d > 520) continue;
    const far = Math.min(1, -pz / 2500), w = r.range(22, 46);
    let h = r.range(20, 90) * (r() < 0.2 ? 2 : 1) * (suburb ? 1.3 - far * 0.8 : 1);
    if (d < 70) h = Math.min(h, y - 45); if (h < 8) continue;
    const c = r.pick(['#6a665e', '#5e5a56', '#746c62', '#585a5c', '#6e6458']);
    const dep = w * r.range(0.7, 1.2);
    const top = k.tower(px, pz, w, dep, h, { c, on: (suburb ? 0.12 * (1 - far) + 0.02 : 0.14) * (k.night ? 1.3 : 1), e: 1.6, fl: 5, beacon: h > 90, crown: !q.detail ? 0 : d < (q.detail > 1 ? 160 : 0) && d > 90 ? 2 : d < 300 && d > 90 ? 1 : 0 });
    towers.push({ x: px, z: pz, w, d: dep, top });
    if (!q.detail && r() < 0.3) { g.plain(c, 0.8).cbox(px, h, pz, w * 0.4, 6, w * 0.4); towers[towers.length - 1].top = h + 6; }
  }
  if (k.night || mood === 'dusk') { // street lamps strung along the avenues
    g.glow('#ffb060', k.night ? 3 : 1.5); const gap = q.detail ? 35 : 70;
    for (let x = X0 - cell / 2; x < X1; x += cell * 2) for (let z = Z0; z < Z1; z += gap) if (clearAt(x, z)[0] < 450) g.cbox(x, 0.5, z, 1.6, 1, 1.6);
    for (let z = Z0 - cell / 2; z < Z1; z += cell * 2) for (let x = X0; x < X1; x += gap) if (clearAt(x, z)[0] < 450) g.cbox(x, 0.5, z, 1.6, 1, 1.6);
  }
  // gates
  k.gates = F.gates.map(G => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(14, 0.5, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.8, 0.6), transparent: true, opacity: 0.8, fog: false, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.y = G.yaw; return k.add(m, G.x, G.y, G.z);
  });
  // traffic, each car in a lane that clears every roof beneath it
  k.traffic = [];
  for (let i = 0; i < (q.detail ? 14 : 5); i++) {
    const c = k.obj(['hover', 'hover2', 'patrol', 'truck'][i % 4], 0, 0, 0, 0, 1.3, { shadow: false }), j = r.int(0, F.gates.length - 1), G = F.gates[j], off = r.range(30, 90) * (i % 2 ? 1 : -1), dir = i % 2 ? 1 : -1, ph = r() * 800, up = r.range(-20, 30);
    const lane = trafficLane(towers, G, off, G.y + up);
    k.traffic.push(c);
    k.tick(t => { const s = ((ph + t * 40) % (LANE_M * 2) - LANE_M) * dir; c.position.set(lane.x + lane.fx * s, lane.y, lane.z + lane.fz * s); c.rotation.y = G.yaw + (dir > 0 ? 0 : Math.PI); });
  }
  await k.finish();
  k.cabin = new THREE.Group(); const cab = instance('cabin', { shadow: false, wear: 0.4 }); cab.scale.x = -1; k.cabin.add(cab);
  const l = k.night ? 0.3 : 0.7; cab.userData.mat.userData.u.uLoc.value.set(l, l * 0.92, l * 0.85);
  k.cabin.rotation.order = 'YXZ'; k.group.add(k.cabin); k.own.push(cab.userData.mat);
  return k;
}
