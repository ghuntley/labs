// Terrain, plants, water, dressing and shared props. PLACEHOLDER: the nature owner replaces this.
import * as THREE from '../vendor/three.module.min.js';
import { terrainOf } from '../engine/terrain.js';
import { random, hash } from '../engine/math.js';
import { PROPS } from '../engine/vocab.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };

export async function createNature(R) {
  const M = { bark: std(0x5a4030), leaf: std(0x4f7d2c), grass: std(0x6f9a3a), rock: std(0x807a70), wood: std(0x8a6038), water: std(0x2c4a48, { roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.85 }), gold: std(0xf0c040, { emissive: 0x806010, metalness: 0.8, roughness: 0.3 }) };
  const N = {
    // Ground mesh for def.terrain.
    terrain(def, o = {}) {
      const T = terrainOf(def.terrain || def), n = R.q.level < 1 ? 64 : 160, geo = new THREE.PlaneGeometry(T.w, T.d, n, n).rotateX(-Math.PI / 2), p = geo.attributes.position, col = [];
      const a = new THREE.Color(0x5f8a34), b = new THREE.Color(0x7a5c3c), c = new THREE.Color();
      for (let i = 0; i < p.count; i++) { const x = p.getX(i) + T.x0 + T.w / 2, z = p.getZ(i) + T.z0 + T.d / 2; p.setXYZ(i, x, T.height(x, z), z); c.copy(a).lerp(b, T.onPath(x, z)); col.push(c.r, c.g, c.b); }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
      const m = mesh(geo, std(0xffffff, { vertexColors: true })); m.castShadow = false; return m;
    },
    // One plant or rock. o: { scale, seed }
    plant(kind, o = {}) {
      const g = new THREE.Group(), s = o.scale || 1;
      if (/oak|willow|birch|pine|tree|cypress|sapling/.test(kind)) { g.add(mesh(new THREE.CylinderGeometry(0.25, 0.45, 5, 8), M.bark, 0, 2.5, 0)); if (kind !== 'dead_tree') g.add(mesh(kind === 'pine' ? new THREE.ConeGeometry(2.2, 7, 10) : new THREE.IcosahedronGeometry(2.8, 1), M.leaf, 0, 6.5, 0)); }
      else if (/rock|boulder|pebble/.test(kind)) g.add(mesh(new THREE.DodecahedronGeometry(kind === 'boulder' ? 1.4 : 0.5), M.rock, 0, 0.3, 0));
      else if (/log|stump|branch/.test(kind)) { const m = mesh(new THREE.CylinderGeometry(0.3, 0.3, kind === 'stump' ? 0.6 : 3, 8), M.bark, 0, 0.3, 0); if (kind !== 'stump') m.rotation.z = Math.PI / 2; g.add(m); }
      else g.add(mesh(new THREE.IcosahedronGeometry(/bush|hedge/.test(kind) ? 0.8 : 0.2, 0), /flower|sunflower/.test(kind) ? M.gold : M.grass, 0, 0.3, 0));
      g.scale.setScalar(s); return g;
    },
    // Many plants. spec: { kind, area: [x0,z0,x1,z1] | ring: [x,z,r0,r1] | points: [[x,z]], count, density, scale: [a,b], avoid, seed }
    scatter(spec, world) {
      const r = random(spec.seed || hash(spec.kind)), tree = /oak|willow|birch|pine|tree|cypress|boulder/.test(spec.kind);
      const n = spec.points?.length || Math.round((spec.count || (tree ? 20 : 200 * (spec.density || 1))) * Math.max(0.3, R.q.density));
      const proto = N.plant(spec.kind), out = new THREE.Group(), mats = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < n; i++) {
        let x, z; if (spec.points) [x, , z] = spec.points[i].length === 3 ? spec.points[i] : [spec.points[i][0], 0, spec.points[i][1]];
        else if (spec.ring) { const [cx, cz, r0, r1] = spec.ring, a = r() * 6.283, d = Math.sqrt(r.range(r0 * r0, r1 * r1)); x = cx + Math.cos(a) * d; z = cz + Math.sin(a) * d; }
        else { const [x0, z0, x1, z1] = spec.area || [-30, -30, 30, 30]; x = r.range(x0, x1); z = r.range(z0, z1); }
        if (!spec.points && world?.terrain?.onPath(x, z) > 0.2) continue;
        const [s0, s1] = spec.scale || [0.8, 1.25], s = r.range(s0, s1);
        mats.push(new THREE.Matrix4().compose(new THREE.Vector3(x, world ? world.base(x, z) ?? 0 : 0, z), q.setFromAxisAngle(up, r() * 6.283), new THREE.Vector3(s, s, s)));
      }
      proto.updateMatrixWorld(true);
      for (const c of proto.children) { const im = new THREE.InstancedMesh(c.geometry, c.material, mats.length); mats.forEach((m, i) => im.setMatrixAt(i, m4.multiplyMatrices(m, c.matrixWorld))); im.castShadow = tree; im.receiveShadow = true; out.add(im); }
      return out;
    },
    // spec: { kind, y, area | disc | path, width }
    water(spec) {
      let geo, x = 0, z = 0;
      if (spec.disc) { [x, z] = spec.disc; geo = new THREE.CircleGeometry(spec.disc[2], 40); }
      else { const [x0, z0, x1, z1] = spec.area || [-20, -20, 20, 20]; x = (x0 + x1) / 2; z = (z0 + z1) / 2; geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0); }
      const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), M.water); m.position.set(x, spec.y || 0, z); m.receiveShadow = true; return m;
    },
    ripple(pos, strength = 1) {},
    decal(kind, pos, normal = [0, 1, 0], o = {}) { const m = new THREE.Mesh(new THREE.CircleGeometry((o.size || 1) / 2, 16), std(0x2a2018, { transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.fromArray(pos); m.lookAt(pos[0] + normal[0], pos[1] + normal[1], pos[2] + normal[2]); return m; },
    // Shared prop, origin at base centre. Returns null for unknown ids.
    prop(id, p = {}) {
      const [x, y, z] = p.size || [1, 1, 1], g = new THREE.Group();
      if (id === 'keepsake') { const m = mesh(new THREE.OctahedronGeometry(0.22), M.gold, 0, 0.6, 0); g.add(m); g.userData.update = dt => { m.rotation.y += dt * 2; }; return g; }
      if (id === 'ball') { g.add(mesh(new THREE.SphereGeometry(0.13, 10, 8), M.wood)); return g; }
      if (!PROPS.includes(id)) return null;
      if (/barrel|bucket|cauldron|well|stool|mug/.test(id)) g.add(mesh(new THREE.CylinderGeometry(x / 2, x / 2, y, 14), M.wood, 0, y / 2, 0));
      else if (/rock/.test(id)) { const m = mesh(new THREE.DodecahedronGeometry(0.5), M.rock, 0, y / 2, 0); m.scale.set(x, y, z); g.add(m); }
      else if (/table|bench/.test(id)) { g.add(mesh(new THREE.BoxGeometry(x, 0.1, z), M.wood, 0, y - 0.05, 0)); for (const i of [-1, 1]) for (const j of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.1, y, 0.1), M.wood, i * (x / 2 - 0.1), y / 2, j * (z / 2 - 0.1))); }
      else g.add(mesh(new THREE.BoxGeometry(x, y, z), M.wood, 0, y / 2, 0));
      return g;
    },
    // Called for every set after its own view is built. Builds def.terrain, def.water and def.nature.
    async dress(ctx, built) {
      const { def, root, g } = ctx, out = new THREE.Group(); out.name = 'nature'; root.add(out);
      if (def.terrain && built.terrain !== false) out.add(N.terrain(def));
      if (built.water !== false) for (const w of def.water || []) out.add(N.water(w));
      for (const s of def.nature?.plants || []) out.add(N.scatter(s, g.world));
      return { root: out, update(dt, g) {}, dispose() { out.removeFromParent(); } };
    },
    update(dt, g) {},
    trim() {},
  };
  return N;
}
