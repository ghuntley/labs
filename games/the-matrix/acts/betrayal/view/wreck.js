// Damage that builds up on the walls of a room during a fight: craters torn through plaster, panelling or
// tile, splinters left standing out of them, and the chips and shards they throw, which bounce and stay
// where they land. Driven by `wreck()` in ../wreck.js through prop.data.hits: [{ p, n, k, kind, t }].
// The craters' surface is composed from scans by build/damage.py.
import { THREE, once, rich, isFallback, maps } from './core.js';
import { rng } from '../../../core/util.js';

const KINDS = ['plaster', 'wood', 'tile'], COLS = 3, ROWS = 3;
const LOOK = {
  plaster: { chips: [0xb8b0a0, 0x9a9284, 0xc8c0b0, 0x7a6048], size: [0.025, 0.08], splinters: 3 },
  wood: { chips: [0xb89870, 0x987850, 0x5a3c26, 0xc8a880], size: [0.08, 0.2], splinters: 6 },
  tile: { chips: [0xd0d4c0, 0xbcc4b0, 0xdcdccc, 0x8a8674], size: [0.03, 0.09], splinters: 0 },
};

function flatGeo(P) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g; }
/** A flat, jagged chip lying in XZ, one unit across. */
const chipGeo = () => once('wreckChip', () => {
  const r = rng(3), n = 6, P = [], ring = Array.from({ length: n }, (_, i) => { const a = (i + r() * 0.6) / n * 6.283, k = 0.35 + r() * 0.2; return [Math.cos(a) * k, Math.sin(a) * k]; });
  for (let i = 0; i < n; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % n], t = 0.12, s = 0.8;
    P.push(0.05, t, 0, bx * s, t, bz * s, ax * s, t, az * s, 0, -t, 0, ax, -t, az, bx, -t, bz);
    P.push(ax, -t, az, ax * s, t, az * s, bx * s, t, bz * s, ax, -t, az, bx * s, t, bz * s, bx, -t, bz);
  }
  return flatGeo(P);
});
/** A tapered splinter running from the origin along +X. */
const splinterGeo = () => once('wreckSplinter', () => {
  const P = [], w = 0.1, t = 0.025, A = [0, -w, -t], B = [0, w, -t], C = [0, w, t], D = [0, -w, t], E = [1, 0.03, 0], F = [0.7, -w * 0.6, 0];
  for (const q of [[D, E, C], [D, F, E], [A, B, E], [A, E, F], [B, C, E], [A, F, D]]) P.push(...q.flat());
  return flatGeo(P);
});

export async function wreckage(V, p) {
  const q = V?.q || { detail: 2 }, fine = rich(q), g = new THREE.Group(), floor = p.data?.floor ?? 0, fb = !V?.R || isFallback(V.R);
  const T = await maps(V, 'damage', p.data?.owner, { repeat: false });
  const MAXS = fine ? 72 : 36, MAXC = q.detail < 1 ? 0 : fine ? 600 : 160, MAXP = q.detail < 1 ? 0 : fine ? 200 : 60;
  const sg = new THREE.BufferGeometry(), sp = new Float32Array(MAXS * 12), sn = new Float32Array(MAXS * 12), su = new Float32Array(MAXS * 8), si = [];
  for (let i = 0; i < MAXS; i++) si.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('normal', new THREE.BufferAttribute(sn, 3)); sg.setAttribute('uv', new THREE.BufferAttribute(su, 2)); sg.setIndex(si);
  const mat = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normalMap, roughnessMap: T.orm, transparent: true, depthWrite: false, roughness: T.orm ? 1 : 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  mat.normalScale.set(1.2, -1.2); mat.userData.finish = false; mat.name = 'btr-wreck';
  // Fresh plaster catches what light there is, so the damage reads in a dark room.
  if (!fb) { mat.emissive.set(0xffffff); mat.emissiveMap = T.map; mat.emissiveIntensity = 0; }
  const scars = new THREE.Mesh(sg, mat); scars.frustumCulled = false; scars.receiveShadow = true; scars.userData.noGI = true; scars.renderOrder = 1; g.add(scars);
  const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }); cm.userData.finish = false;
  const inst = (geo, n) => { if (!n) return null; const m = new THREE.InstancedMesh(geo, cm, n); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.userData.noGI = true; m.setColorAt(0, new THREE.Color(1, 1, 1)); g.add(m); return m; };
  const chips = inst(chipGeo(), MAXC), stubs = inst(splinterGeo(), MAXP), C = [];
  const r = rng(77), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), col = new THREE.Color(), V3 = () => new THREE.Vector3();
  const N = V3(), U = V3(), B = V3(), P = V3(), D = V3(), S3 = V3(), O = V3(), X = new THREE.Vector3(1, 0, 0);
  let seen = 0, ns = 0, nc = 0, np = 0, list = null;
  const put = i => { const c = C[i]; chips.setMatrixAt(i, m4.compose(c.p, qt.setFromEuler(eu.set(c.a.x, c.a.y, c.a.z)), c.s)); };
  const rest = c => { c.live = false; c.a.x = (r() - 0.5) * 0.3; c.a.z = (r() - 0.5) * 0.3; };
  // Colliders sit behind panelling and trim, so seat each crater on the surface that is drawn.
  const ray = new THREE.Raycaster(), back = V3(), from = V3(), found = [];
  let walls = null;
  const solid = () => {
    const out = [], skip = new Set([...V.props.values()].map(e => e.obj));
    const walk = o => { if (!o.visible || skip.has(o)) return; if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && o.geometry?.attributes.position && o.material && !o.material.transparent && !o.material.isMeshBasicMaterial && !o.material.isShaderMaterial) out.push(o); for (const c of o.children) walk(c); };
    walk(V.root); return out;
  };
  const probe = (dx, dy) => {
    ray.set(from.copy(P).addScaledVector(B, dx).addScaledVector(U, dy).addScaledVector(N, 0.3), back.copy(N).negate()); ray.far = 0.45; found.length = 0;
    try { ray.intersectObjects(walls, false, found); } catch { found.length = 0; }
    return found.length ? 0.3 - found[0].distance : null;
  };
  /** Lift P onto the drawn surface, clear of the trim around it. False when there is no wall there. */
  const seatOn = s => {
    if (!V?.root || q.detail < 1) return true;
    walls ||= solid();
    const c = probe(0, 0); if (c === null) return false;
    let top = c, miss = 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const e = probe(a * s * 0.5, b * s * 0.5); if (e === null) miss++; else if (e - c < 0.07) top = Math.max(top, e); }
    if (miss > 1) return false;
    P.addScaledVector(N, top); return true;
  };
  const hit = (h, old) => {
    const kind = LOOK[h.kind] ? h.kind : 'plaster', L = LOOK[kind], k = h.k ?? 1;
    N.fromArray(h.n).normalize(); P.fromArray(h.p);
    U.set(0, 1, 0); if (Math.abs(N.y) > 0.9) U.set(1, 0, 0);
    B.crossVectors(U, N).normalize(); U.crossVectors(N, B);
    // Light strikes leave a scatter of single rounds, heavy ones tear a crater.
    const small = k < 1, s = small ? (0.28 + r() * 0.1) * (0.6 + k * 0.5) : (0.3 + r() * 0.14) * k;
    if (h.scar !== false && (h.exact || seatOn(s))) {
      const a = (r() - 0.5) * (small && kind !== 'wood' ? 6.28 : kind === 'tile' ? 0.06 : 0.4), ca = Math.cos(a) * s, sa = Math.sin(a) * s, i = ns++ % MAXS, cell = KINDS.indexOf(kind), row = small ? 2 : r() < 0.5 ? 0 : 1, off = 0.012 + (i % 10) * 0.0015;
      const flip = r() < 0.5 ? -1 : 1;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], j) => {
        const x = u * ca - v * sa, y = u * sa + v * ca, o = (i * 4 + j) * 3;
        sp[o] = P.x + B.x * x + U.x * y + N.x * off; sp[o + 1] = P.y + B.y * x + U.y * y + N.y * off; sp[o + 2] = P.z + B.z * x + U.z * y + N.z * off;
        N.toArray(sn, o); su[(i * 4 + j) * 2] = (cell + (u * flip + 1) / 2) / COLS; su[(i * 4 + j) * 2 + 1] = (row + (1 - v) / 2) / ROWS;
      });
      for (const n of ['position', 'normal', 'uv']) sg.attributes[n].needsUpdate = true;
      // Splinters left standing out of the hole.
      if (stubs && !small && L.splinters) {
        for (let j = 0; j < Math.round(L.splinters * k * (fine ? 1 : 0.5)); j++) {
          const side = r() < 0.5 ? -1 : 1, along = kind === 'wood' ? U : B, other = kind === 'wood' ? B : U;
          O.copy(P).addScaledVector(along, side * s * 0.3).addScaledVector(other, (r() - 0.5) * 0.4 * s);
          D.copy(along).multiplyScalar(-side).addScaledVector(N, 0.25 + r() * 0.7).addScaledVector(other, (r() - 0.5) * 0.6).normalize();
          const len = s * (0.2 + r() * 0.4), i2 = np++ % MAXP;
          stubs.setMatrixAt(i2, m4.compose(O, qt.setFromUnitVectors(X, D), S3.set(len, len * (0.6 + r() * 0.8), len)));
          stubs.setColorAt(i2, col.set(kind === 'wood' ? 0xb89870 : 0x8a6c50).multiplyScalar(0.6 + r() * 0.5));
        }
        stubs.count = Math.min(np, MAXP); stubs.instanceMatrix.needsUpdate = stubs.instanceColor.needsUpdate = true;
      }
    }
    if (!chips) return;
    const n = Math.round((fine ? 16 : 5) * k);
    for (let j = 0; j < n; j++) {
      const i = nc++ % MAXC, z = (L.size[0] + r() * r() * (L.size[1] - L.size[0])) * Math.min(1.6, 0.7 + k * 0.4), sp_ = (0.6 + r() * 2.8) * Math.min(1.6, 0.6 + k * 0.4);
      const c = C[i] ||= { p: V3(), v: V3(), a: V3(), w: V3(), s: V3() };
      c.p.copy(P).addScaledVector(N, 0.06).addScaledVector(B, (r() - 0.5) * s).addScaledVector(U, (r() - 0.5) * s);
      c.v.set((r() - 0.5) * 2.6, (r() - 0.25) * 2.6, (r() - 0.5) * 2.6).addScaledVector(N, sp_);
      c.a.set(r() * 6, r() * 6, r() * 6); c.w.set((r() - 0.5) * 30, (r() - 0.5) * 30, (r() - 0.5) * 30);
      const pick = j % 4;
      if (kind === 'wood' || (kind === 'plaster' && pick === 3)) { const l = kind === 'wood' ? z : z * 2.2; c.s.set(l, 0.05, l * 0.16); } else c.s.set(z * 1.3, kind === 'tile' ? 0.04 : z * 1.1, z * (0.8 + r() * 0.6));
      c.live = true; chips.setColorAt(i, col.set(L.chips[pick]).multiplyScalar(0.7 + r() * 0.4));
      if (old) { c.p.addScaledVector(c.v, 0.3); c.p.y = floor + 0.012; rest(c); }
      put(i);
    }
    chips.count = Math.min(nc, MAXC); chips.instanceColor.needsUpdate = true; chips.instanceMatrix.needsUpdate = true;
  };
  g.userData.update = (dt, d) => {
    const H = d.hits || [];
    if (H !== list) { list = H; seen = ns = nc = np = 0; sp.fill(0); sg.attributes.position.needsUpdate = true; if (chips) chips.count = 0; if (stubs) stubs.count = 0; }
    const now = V?.g?.time ?? 0;
    for (; seen < H.length; seen++) hit(H[seen], H[seen].old || now - (H[seen].t ?? now) > 1.5);
    if (!fb) { const lift = (d.lift ?? 0.06) / Math.max(0.2, V.R.exposure || 1); mat.emissiveIntensity = lift; cm.emissive.setScalar(lift * 0.3); }
    if (!chips || !dt) return;
    let any = false; const h = Math.min(dt, 0.05);
    for (let i = 0; i < chips.count; i++) {
      const c = C[i]; if (!c.live) continue; any = true;
      c.v.y -= 9.8 * h; c.p.addScaledVector(c.v, h); c.a.addScaledVector(c.w, h);
      if (c.p.y < floor + 0.012) {
        c.p.y = floor + 0.012;
        if (c.v.y < -1.5) { c.v.y *= -0.3; c.v.x *= 0.6; c.v.z *= 0.6; c.w.multiplyScalar(0.5); } else rest(c);
      }
      put(i);
    }
    if (any) chips.instanceMatrix.needsUpdate = true;
  };
  g.userData.dispose = () => { sg.dispose(); mat.dispose(); cm.dispose(); chips?.dispose(); stubs?.dispose(); };
  return g;
}
