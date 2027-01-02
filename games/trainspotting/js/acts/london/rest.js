// People asleep, or lying awake, in the hotel room: whole-body poses set by hand and bedding draped over them.
// person.rest = 'name' (and person.restK 0..1) once rest(g) has run in the scene. Keep person.anim on a lying clip.
import { dress, scrap } from '../fall/fx.js';

const H = Math.PI / 2, S = Math.sin;

// Each pose: `turn` [pitch, roll] lays the body down (roll -H puts it on its right side, facing -X), `up` is the height of the hips,
// `bones` bend the body, and `L`/`R` place the wrists in metres from the origin of the person, upright: [wrist, elbow, fingers, palm, curl].
export const REST = {
  // on the back, one knee up, an arm flung over the head
  back: t => ({ turn: [-H, 0.1], up: 0.13, bones: { spine: [0.04, 0, 0], chest: [0.06 + S(t * 1.3) * 0.012, 0, 0], neck: [0.25, 0.2, 0], head: [0.12, 0.5, 0.08],
    thighL: [-0.5, 0, 0.05], shinL: [1.05, 0, 0], footL: [-0.1, 0, 0], thighR: [-0.05, 0, -0.08], shinR: [0.15, 0, 0], footR: [0.4, 0, 0] },
    L: [[0.22, 0.3, -0.1], [1, 0, 0], [-1, 0, 0.3], [0, -1, 0], 0.5], R: [[-0.3, 0.12, -0.95], [-1, 0, 0.3], [0.5, 0, -0.8], [0, 1, 0], 0.6] }),
  // on the back, wide awake, staring at the ceiling
  awake: t => ({ turn: [-H, 0], up: 0.13, bones: { chest: [0.05 + S(t * 1.5) * 0.01, 0, 0], neck: [0.28, 0, 0], head: [0.15, -0.25, 0],
    thighL: [-0.2, 0, 0.12], shinL: [0.45, 0, 0], footL: [0.3, 0, 0], thighR: [-0.45, 0, -0.15], shinR: [0.95, 0, 0], footR: [0, 0, 0] },
    L: [[0.1, 0.31, -0.08], [1, 0, 0], [-1, 0, 0.2], [0, -1, 0], 0.4], R: [[-0.08, 0.33, -0.04], [-1, 0, 0], [1, 0, 0.3], [0, -1, 0], 0.4] }),
  // curled on the right side, head sunk in the pillow
  curl: t => ({ turn: [-H, -H + 0.3], up: 0.21, bones: { spine: [0.18, 0, 0], chest: [0.14 + S(t * 1.2) * 0.012, 0, 0], neck: [0.15, 0, 0.15], head: [0.1, 0, 0.12],
    thighR: [-0.95, 0, 0.05], shinR: [1.3, 0, 0], footR: [0.5, 0, 0], thighL: [-1.2, 0, -0.2], shinL: [1.5, 0, 0], footL: [0.5, 0, 0] },
    R: [[-0.4, 0.12, -0.72], [0, 0, 1], [0, 0.2, -1], [0, -1, 0], 0.6], L: [[-0.38, 0.16, -0.4], [0.2, 0.3, 1], [-0.6, -0.2, -0.7], [0, -1, 0], 0.6] }),
  // on the right side with an arm thrown over a bag. k: stirring.
  guard: (t, k) => ({ turn: [-H, -H + 0.1 + k * 0.1], up: 0.21, bones: { spine: [0.12, 0, 0], chest: [0.1 + S(t * 1.1) * 0.015, 0, 0], neck: [0.12, 0, 0.12], head: [0.1 - k * 0.15, k * 0.35, 0.1],
    thighR: [-0.6, 0, 0.05], shinR: [0.9, 0, 0], footR: [0.5, 0, 0], thighL: [-0.9, 0, -0.2], shinL: [1.1, 0, 0], footL: [0.5, 0, 0] },
    R: [[-0.36, 0.12, -0.76], [0, 0, 1], [-0.3, 0.2, -1], [0, -1, 0], 0.6], L: [[-0.52, 0.37 + k * 0.04, -0.34], [0.3, 1, 0.6], [-0.8, -0.6, 0.1], [0.3, -1, 0], 0.7] }),
  // the same, groping over the empty floor where the bag was. k: lifting the head.
  grope: (t, k) => { const a = S(t * 5), b = Math.max(0, S(t * 10)); return { turn: [-H, -H + 0.05], up: 0.21, bones: { spine: [0.12, 0, -0.12 * k], chest: [0.1, 0, -0.15 * k], neck: [0.1, 0, 0.1 - 0.2 * k], head: [0.05, 0.2, 0.1 - 0.1 * k],
    thighR: [-0.6, 0, 0.05], shinR: [0.9, 0, 0], footR: [0.5, 0, 0], thighL: [-0.9, 0, -0.2], shinL: [1.1, 0, 0], footL: [0.5, 0, 0] },
    R: [[-0.36, 0.12, -0.76], [0, 0, 1], [-0.3, 0.2, -1], [0, -1, 0], 0.6], L: [[-0.42 + a * 0.06, 0.1 + b * 0.1, -0.36 + a * 0.14], [0.2, 1, 0.5], [-1, -0.3, a * 0.4], [0, -1, 0], 0.3] }; },
  // awake on the right side, head on the pillow, watching
  watch: t => ({ turn: [-H, -H + 0.12], up: 0.21, bones: { spine: [0.12, 0, 0], chest: [0.12 + S(t * 1.4) * 0.01, 0.05, -0.04], neck: [0.15, 0.05, 0.05], head: [0.12, 0.15, 0.05],
    thighR: [-0.7, 0, 0.05], shinR: [1.0, 0, 0], footR: [0.5, 0, 0], thighL: [-1.0, 0, -0.2], shinL: [1.2, 0, 0], footL: [0.5, 0, 0] },
    R: [[-0.36, 0.08, -0.5], [0, 0, 1], [-0.5, 0, -0.8], [0, -1, 0], 0.6], L: [[-0.3, 0.12, -0.34], [0.2, 0.4, 1], [-0.7, -0.2, -0.6], [0, -1, 0], 0.6] }),
};

// Lets everyone in the scene use `rest`.
export function rest(g) {
  return g.gfx(kit => {
    const { THREE } = kit, hooked = new Set();
    const hook = (f, id) => {
      const base = f.update.bind(f), reach = f.reach.bind(f), q = new THREE.Quaternion(), qi = new THREE.Quaternion(), qb = new THREE.Quaternion(), c = new THREE.Vector3(), v = new THREE.Vector3(), e = new THREE.Euler(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
      let def = null, name = null, jump = 0;
      f.reach = (r, w) => {
        if (!def || r !== def.reach) return reach(r, w);
        q.identity(); c.set(f.rp[0] * f.hip, f.rp[1] * f.hip, f.rp[2] * f.hip);
        for (let b = 0; b <= 3; b++) { if (b) c.add(v.copy(f.bones[b].position).applyQuaternion(q)); q.multiply(qb.fromArray(f.pose, b * 4)); }
        qi.copy(q).invert(); const k = f.hip / 0.92, out = {}, rot = a => v.set(a[0], a[1], a[2]).applyQuaternion(qi).toArray();
        for (const s in r) { const [to, pole, hand, palm, curl] = r[s]; out[s] = [rot([(to[0] - c.x) / k, (to[1] - c.y) / k, (to[2] - c.z) / k]), rot(pole), rot(hand), rot(palm), curl]; }
        return reach(out, w);
      };
      f.update = dt => {
        const p = g.cast[id], F = p?.rest && /lie|sleep|sprawl/.test(p.anim) && REST[p.rest];
        if (F) {
          const d = F(f.time, p.restK || 0);
          if (!def || f.def !== def || name !== p.rest) { f.snapshot(def && jump === p.jumped ? 0.5 : 0); def = { base: 'idle' }; name = p.rest; }
          jump = p.jumped;
          q.setFromAxisAngle(X, d.turn[0]).multiply(qb.setFromAxisAngle(Y, d.turn[1])); e.setFromQuaternion(q, 'YZX');
          def.full = { hips: [e.x, e.y, e.z], ...d.bones }; def.y = d.up / f.hip; def.reach = { L: d.L, R: d.R };
          f.def = def; f.loco = false; f.overOn = false; f.look = null; f.lookW = 0; f.under = null;
        } else if (def) {
          if (f.def === def) { const n = f.name; f.name = ''; if (n === 'move') f.move(0.3); else f.play(n, 0.3); }
          def = null; name = null;
        }
        base(dt);
      };
      hooked.add(f);
    };
    return {
      update() { for (const id in g.cast) { const p = g.cast[id]; if (!p.rest || p.animal) continue; const f = kit.figure(id); if (f?.bones && !hooked.has(f)) { hook(f, id); f.fresh = true; f.update(0.016); f.fresh = false; f.root.updateMatrixWorld(true); } } },
      dispose() { hooked.clear(); },
    };
  });
}

// Limbs as capsules for cloth to fall over: [from, to, radius].
const LIMBS = [['hips', 'chest', 0.16], ['chest', 'neck', 0.15], ['upperArmL', 'upperArmR', 0.1], ['thighL', 'thighR', 0.13],
  ['thighL', 'shinL', 0.15], ['shinL', 'footL', 0.12], ['footL', 'toeL', 0.11], ['thighR', 'shinR', 0.15], ['shinR', 'footR', 0.12], ['footR', 'toeR', 0.11]];
const AVG = { velvet: 0.222, linen: 0.494 };

// Bedding thrown over whoever lies beneath it. o: { at: [x, y, z], ry, w, len, over: [ids], color, surf, top (how far up the body, in m behind the origin),
// edge: [half width, half length, drop] of a mattress it hangs off, skew, seed, fold }. cover(ids) lays it again over others.
export function bedding(g, o) {
  const st = { over: o.over || [], n: 0, cover(ids) { st.over = ids; st.n++; return st; } };
  g.gfx(kit => {
    const { THREE } = kit, surf = o.surf || 'velvet', w = o.w || 1.3, len = o.len || 1.5, top = o.top ?? 0.3, seed = o.seed || 1;
    const nx = kit.q.mat < 2 ? 22 : 34, nz = kit.q.mat < 2 ? 24 : 38, N = (nx + 1) * (nz + 1);
    const geo = new THREE.PlaneGeometry(w, len, nx, nz).rotateX(-H), P = geo.attributes.position;
    const col = new THREE.Color(o.color || '#96702c'), avg = AVG[surf] || 0.4, tint = [col.r * 0.9 / avg, col.g * 0.9 / avg, col.b * 0.9 / avg];
    const sheet = new THREE.Color('#b8b0a4'), fold = o.fold === false ? 0 : 0.14;
    dress(THREE, geo, { tile: 0.6, color: tint });
    const C = geo.attributes.color, U = geo.attributes.uv;
    const mesh = kit.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ visible: false }))); mesh.userData.m = surf; mesh.receiveShadow = true; mesh.castShadow = kit.q.mat > 1; mesh.frustumCulled = false;
    const stand = mesh.material; kit.surface(surf).then(s => { mesh.material = s; stand.dispose(); });
    mesh.position.set(...o.at); mesh.rotation.y = o.ry || 0;
    const cs = Math.cos(o.ry || 0), sn = Math.sin(o.ry || 0), X = new Float32Array(N), Z = new Float32Array(N), Y = new Float32Array(N), T = new Float32Array(N), v = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const u = P.getX(i), t = P.getZ(i) + len / 2;
      X[i] = u + (Math.sin(t * 3 + seed) * 0.05 + Math.sin(t * 7 + seed * 3) * 0.015) * Math.abs(u / w) * 2; Z[i] = t - top + u * (o.skew || 0) + Math.sin(u * 4 + seed) * 0.05 + Math.sin(u * 9 + seed) * 0.015;
      U.setXY(i, u / 0.6, t / 0.6);
    }
    const caps = [];
    const lay = () => {
      caps.length = 0;
      for (const id of st.over) {
        const f = kit.figure(id); if (!f?.bones) continue;
        const at = b => { f.bonePos(b, v); const dx = v.x - o.at[0], dz = v.z - o.at[2]; return [dx * cs - dz * sn, v.y - o.at[1], dx * sn + dz * cs]; };
        for (const [a, b, r] of LIMBS) caps.push([at(a), at(b), r]);
      }
      const E = o.edge, slope = 1.25;
      for (let i = 0; i < N; i++) {
        const x = X[i], z = Z[i]; let y = 0;
        for (const [a, b, r] of caps) {
          const ex = b[0] - a[0], ez = b[2] - a[2], l2 = ex * ex + ez * ez || 1e-6, k = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[2]) * ez) / l2));
          const d = Math.hypot(x - a[0] - ex * k, z - a[2] - ez * k), cy = a[1] + (b[1] - a[1]) * k;
          const hh = d < r * 0.7 ? cy + Math.sqrt(r * r - d * d) : cy + r * 0.714 - (d - r * 0.7) * slope;
          if (hh > y) y = hh;
        }
        Y[i] = y;
      }
      for (let pass = 0; pass < 5; pass++) { // soften
        T.set(Y);
        for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) { const k = j * (nx + 1) + i; Y[k] = Math.max(T[k] * 0.985, (T[k] * 4 + T[k - 1] + T[k + 1] + T[k - nx - 1] + T[k + nx + 1]) / 8); }
      }
      for (let i = 0; i < N; i++) {
        let x = X[i], z = Z[i]; const t = z + top;
        const wr = Math.abs(Math.sin(x * 6 + z * 3 + Math.sin(z * 4 + seed) + seed)) * 0.5 + Math.abs(Math.sin(z * 8 - x * 5 + seed * 2)) * 0.4 + Math.sin(x * 15 + z * 11) * 0.15;
        let y = Y[i] + 0.025 + wr * 0.05 + (t < fold ? 0.025 * Math.sin(Math.min(1, Math.max(0, t / fold)) * Math.PI) + 0.01 : 0);
        if (E) {
          const ox = Math.max(0, Math.abs(x) - E[0]), oz = Math.max(0, z - E[1]), out = Math.max(ox, oz);
          if (out > 0) { const hang = Math.min(out, E[2]), lip = 0.03 + Math.sin((x + z) * 14) * 0.015 * Math.min(1, out * 5); y -= hang; if (ox > 0) x = Math.sign(x) * (E[0] + lip * Math.min(1, ox * 10)); if (oz > 0) z = E[1] + lip * Math.min(1, oz * 10); }
        }
        P.setXYZ(i, x, y, z);
        const k = 0.72 + 0.35 * Math.min(1, wr) + Math.min(0.1, Y[i] * 0.3), c = t < fold ? [sheet.r * 0.8 / avg, sheet.g * 0.8 / avg, sheet.b * 0.8 / avg] : tint;
        C.setXYZ(i, c[0] * k, c[1] * k, c[2] * k);
      }
      P.needsUpdate = C.needsUpdate = U.needsUpdate = true; geo.computeVertexNormals();
    };
    let seen = '';
    return {
      update() {
        const key = st.n + st.over.map(id => { const p = g.cast[id]; return p ? `${p.rest}${p.anim}${p.jumped}${kit.figure(id) ? 1 : 0}` : ''; }).join();
        if (key !== seen) { seen = key; for (const id of st.over) { const f = kit.figure(id); if (f?.bones) { f.fade = 1; f.update(0); f.fade = 1; f.update(0); f.root.updateMatrixWorld(true); } } lay(); }
      },
      dispose: () => scrap(kit),
    };
  });
  return st;
}
