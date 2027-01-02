// Dressing for outdoor sites: supply dumps, masts, cables, scorch marks and worn paths.
import * as THREE from './three.js';
import { Clutter, loadClutter } from './dress.js';
import { Decals, loadDecals } from './decals.js';
import { Batch } from './shapes.js';
import { painted, loadFinish } from './relief.js';
import { blocked, polar } from '../../core/world.js';

export const loadSite = () => Promise.all([loadClutter(), loadDecals(), loadFinish()]);

const segDist = (x, z, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t); };
let cableMat = null;

export function dressSite(st, q) {
  const { S, b } = st, G = S.ground, g = st.group;
  if (S.route && S.kind !== 'base') return;
  const C = new Clutter(S.kind + (S.biome || ''), q.clutter ?? 1), D = new Decals(), B = new Batch();
  const A = Object.values(S.anchors), driving = b.kind === 'drive';
  // stay off the lines the player is likely to walk
  const legs = [];
  if (b.kind === 'field') { let prev = S.anchors[b.start] || S.anchors[S.spawn]; for (const it of b.items) for (const k of [it.at, it.to]) { const a = S.anchors[k]; if (a && prev) { legs.push([prev, a]); prev = a; } } }
  const keep = [{ test: (x, z, r) => blocked(x, z, r + 0.4, S.shapes) || legs.some(([p, q2]) => segDist(x, z, p, q2) < r + 1.5) }, ...A.map((a) => ({ x: a.x, z: a.z, r: 2.2 })), ...S.props.filter((p) => !p.hidden).map((p) => ({ x: p.x, z: p.z, r: 1.2 }))];
  for (const a of A) if (a.stones) keep.push({ test: (x, z, r) => x < a.x + 6 + r && x > a.x - 16 - r && z > a.z - 4 - r && z < a.z + 10 + r }); // room for Morse laid in stones
  const ground = (x, z) => G(x, z) - 0.03;
  const mark = (name, x, z, s, o = {}) => D.add(name, x, 0.05, z, s, s, { pitch: -Math.PI / 2, ground: G, seg: Math.min(8, Math.ceil(s / 1.5)), yaw: C.R() * 6.28, ...o });
  const put = (name, x, z, yaw = 0, s = 1) => { if (C.place(name, x, G(x, z) - 0.03, z, yaw, keep)) C.list[C.list.length - 1].s = s; };
  const cable = (pts) => {
    const path = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z))), n = Math.ceil(path.getLength() / 0.8);
    const P = path.getSpacedPoints(n).map((p) => p.setY(G(p.x, p.z) + 0.03));
    B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), n, 0.035, 5), (cableMat ||= painted(0x1c1a18, 0.6)));
  };
  const trail = (a, c, n, kind = 'stain') => { for (let i = 0; i <= n; i++) { const t = i / n; mark(kind, a[0] + (c[0] - a[0]) * t + (C.R() - 0.5), a[1] + (c[1] - a[1]) * t + (C.R() - 0.5), 2.5 + C.R() * 1.5, { a: 0.22 }); } };

  for (const p of S.props) {
    if (p.m === 'mav') { mark('scorch', p.x, p.z, 22, { a: S.st.has('mav') || S.kind !== 'base' ? 0.35 : 0.8 }); mark('cracks', p.x + 6, p.z + 4, 7, { a: 0.5 }); }
    if (p.m === 'mdv') { mark('scorch', p.x, p.z, 18, { a: 0.7 }); mark('cracks', p.x - 5, p.z + 5, 8, { a: 0.6 }); }
    if ((p.m === 'rover' || p.m === 'trailer') && !p.hidden) mark('oil', p.x + 0.5, p.z + 0.8, 3.5, { a: 0.35 });
    if (p.m === 'hab' || p.m === 'habdown') for (const d of [0, 120, 240]) { const [x, z] = polar(d, 10); mark('stain', p.x + x, p.z + z, 5, { a: 0.3 }); }
    if (p.id === 'lockbox') mark('scuffs', p.x, p.z, 6, { a: 0.6 });
  }

  if (S.kind === 'base') {
    const down = S.st.has('breach');
    if (!down) { cable([[6.5, 3], [11, 5], [15, 6.5], [18.8, 8]]); cable([[6.6, 2.6], [12, 4], [20, 4.2], [28, 6], [31, 9.8]]); cable([[25.3, 9], [27, 13], [26, 16], [25.3, 17]]); }
    trail([0, 10], [-11, 16], 5); trail([1, 10], [9, 24], 6); trail([9, 24], [24, 52], 10);
    if (S.st.has('breach') || S.st.has('patched')) trail([0, 8], [4, 46], 12, 'scuffs');
    if (!driving) {
      // supply dump south-west of the Hab, spares by the solar farm and the landing pad
      C.group(-12, -9, 2.2, 'base', 6, keep, ground);
      C.group(-3, -13, 2, ['gastank', 'gastank', 'drum', 'cargo'], 4, keep, ground);
      C.group(28, 22, 2, ['case', 'coil', 'drum'], 3, keep, ground);
      C.group(-26, 8, 1.6, ['drum', 'case', 'coil', 'jerrycan'], 4, keep, ground);
      C.group(42, 58, 3, ['cargo', 'gastank', 'pallet'], 4, keep, ground);
      put('mast', 14, -20, 0.5); put('mast', -30, 24, 2);
      put('worklight', -17, 20.5, 2.4); put('worklight', 12.5, 16, -2.2);
      for (let i = 1; i < 7; i++) { const t = i / 7; put('beacon', 9 + 15 * t + 3, 24 + 28 * t - 1.5); }
    }
  } else {
    const crash = S.biome === 'crash';
    if (crash) { trail([-20, -30], [0, 0], 10, 'scuffs'); mark('oil', 1, 1, 6, { a: 0.5 }); mark('cracks', 0, -6, 8, { a: 0.5 }); C.group(7, 6, 6, ['case', 'jerrycan', 'duffel', 'coil'], 6, keep, ground); }
    else if (S.biome === 'mav') { C.group(30, 30, 4, 'base', 6, keep, ground); C.group(4, 34, 3, ['gastank', 'drum', 'cargo'], 4, keep, ground); put('mast', -14, 12, 1); put('worklight', 9, 26, 1.6); trail([2, 4], [13, 21], 6); }
    else if (S.st.has('rig2')) { C.group(-9, -2, 1.8, ['case', 'jerrycan', 'duffel'], 3, keep, ground); put('worklight', -4, 6, 2.6); cable([[1.5, -1], [3.5, -2.5], [5, -2.5]]); }
    else { C.group(4, -6, 1.5, ['case', 'jerrycan'], 2, keep, ground); }
    if (S.biome !== 'mav' && !crash) trail([-10, -40], [-1, -4], 10);
  }
  C.build(g, { cast: q.detail > 0, dust: 0.45 }); D.build(g); B.build(g, { cast: false });
}
