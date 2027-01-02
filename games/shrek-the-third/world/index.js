// Shared environment kit. PLACEHOLDER: the world owner replaces this.
import * as THREE from '../vendor/three.module.min.js';
import { SIZES } from './sizes.js';
import { HELD } from '../core/vocab.js';
import { hash } from '../core/math.js';

export async function createWorld(R) {
  const G = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12), cone: new THREE.ConeGeometry(0.5, 1, 10), ball: new THREE.IcosahedronGeometry(0.5, 1) };
  const M = (id, tint) => R.material(id, tint ? { tint } : {});
  const mesh = (g, geo, mat, s, p) => { const m = new THREE.Mesh(G[geo], mat); m.scale.set(...s); m.position.set(p[0], p[1] + s[1] / 2, p[2]); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  function build(kind, o = {}) {
    const [w, h, d] = o.size && !SIZES[kind] ? o.size : SIZES[kind] || o.size || [0.5, 0.5, 0.5], g = new THREE.Group(); g.name = kind;
    if (/oak|birch|willow|apple_tree|dead_tree|palm/.test(kind)) { mesh(g, 'cyl', M('bark'), [w * 0.12, h * 0.6, w * 0.12], [0, 0, 0]); if (kind !== 'dead_tree') mesh(g, 'ball', M('leaves'), [w, h * 0.55, d], [0, h * 0.45, 0]); }
    else if (/pine|cypress|topiary/.test(kind)) { mesh(g, 'cyl', M('bark'), [w * 0.12, h * 0.3, w * 0.12], [0, 0, 0]); mesh(g, 'cone', M('leaves', '#3d6a34'), [w, h * 0.85, d], [0, h * 0.15, 0]); }
    else if (/bush|fern|flowers|reeds|mushroom|lilypad|onion/.test(kind)) mesh(g, 'ball', M('leaves', kind === 'flowers' ? '#d86a90' : kind === 'mushrooms' ? '#c04030' : undefined), [w, h, d], [0, 0, 0]);
    else if (/boulder|rocks/.test(kind)) mesh(g, 'ball', M('rock'), [w, h * 1.2, d], [0, -h * 0.2, 0]);
    else if (/house|shopfront|keep_tower|castle_far|outhouse|tent/.test(kind)) { mesh(g, kind === 'keep_tower' ? 'cyl' : 'box', M(/castle|tower/.test(kind) ? 'castle_stone' : 'plaster'), [w, h * 0.65, d], [0, 0, 0]); const c = mesh(g, 'cone', M('roof_tile', o.tint), [w * 1.4, h * 0.35, d * 1.4], [0, h * 0.65, 0]); c.rotation.y = Math.PI / 4; }
    else if (kind === 'ship') { mesh(g, 'box', M('planks'), [w, 4, d], [0, -3, 0]); mesh(g, 'cyl', M('timber'), [0.6, h, 0.6], [0, 0, 0]); mesh(g, 'box', M('sail'), [w, 8, 0.2], [0, 8, 0.5]); }
    else if (/barrel|stump|well|fountain|pillar|cauldron|vase|urn|table_round|stool|bollard|brazier|cake|pumpkin|campfire|rope/.test(kind)) mesh(g, 'cyl', M(/well|fountain|pillar|urn/.test(kind) ? 'castle_stone' : /cauldron|brazier/.test(kind) ? 'iron' : 'planks', o.tint || (kind === 'pumpkin' ? '#e08020' : kind === 'cake_tier' ? '#f0d0d8' : undefined)), [w, h, d], [0, 0, 0]);
    else if (/table|desk/.test(kind)) { mesh(g, 'box', M('planks'), [w, 0.08, d], [0, h - 0.08, 0]); for (const x of [-1, 1]) for (const z of [-1, 1]) mesh(g, 'box', M('timber'), [0.08, h, 0.08], [x * (w / 2 - 0.1), 0, z * (d / 2 - 0.1)]); }
    else if (kind === 'coin') { const c = mesh(g, 'cyl', M('gold'), [0.45, 0.06, 0.45], [0, 0, 0]); c.rotation.x = Math.PI / 2; c.position.y = 0; }
    else if (kind === 'secret') { mesh(g, 'ball', R.material('gold', { emit: '#a07010', emitK: 0.6 }), [0.6, 0.55, 0.6], [0, -0.3, 0]); mesh(g, 'cone', M('leaves'), [0.15, 0.3, 0.15], [0, 0.2, 0]); }
    else if (kind === 'heart') mesh(g, 'ball', M('emissive', '#ff3050'), [0.4, 0.4, 0.4], [0, -0.2, 0]);
    else if (!SIZES[kind] && !o.size) mesh(g, 'ball', M('plaster', '#' + new THREE.Color().setHSL((hash(kind) % 100) / 100, 0.6, 0.5).getHexString()), [0.45, 0.45, 0.45], [0, -0.22, 0]);
    else mesh(g, 'box', M(/lamp|bars|gate|cannon|anvil|chandelier|candelabra|armour/.test(kind) ? 'iron' : /banner|flag|rug|tapestry|bunting|sofa|bed/.test(kind) ? 'velvet' : /hay/.test(kind) ? 'hay' : 'planks', o.tint), [w, h, d], [0, 0, 0]);
    if (o.scale) g.scale.setScalar(o.scale);
    return g;
  }
  const W = {
    sizes: SIZES,
    async preload() {},
    has: k => !!SIZES[k],
    // A standalone object, origin at its base centre, front toward +Z.
    prop: (kind, o) => build(kind, o),
    // Many copies: list of [x, y, z, yaw, scale]. Returns one Group.
    scatter(kind, list, o = {}) { const g = new THREE.Group(); for (const [x, y, z, yaw = 0, s = 1] of list) { const p = build(kind, { ...o, scale: s }); p.position.set(x, y, z); p.rotation.y = yaw; g.add(p); } return g; },
    // Ground mesh following height(x, z). o: {bounds:[x0,z0,x1,z1], height, mat, res, layers}
    terrain(o) {
      const [x0, z0, x1, z1] = o.bounds || [-100, -100, 100, 100], n = o.res || 96, geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, n, n); geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
      const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, o.height ? o.height(p.getX(i), p.getZ(i)) ?? -50 : o.y || 0); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, M(o.mat || 'grass')); m.receiveShadow = true; return m;
    },
    // Ground cover: {bounds, height, density, kind:'grass'|'meadow'|'flowers'|'reeds'|'ferns', mask(x,z)->0..1}
    grass() { return new THREE.Group(); },
    // Static decal: decal(kind, {pos, normal, size, rot, opacity}) e.g. 'crack','stain','moss','poster','puddle','leaves','scorch','graffiti'
    decal() { return new THREE.Group(); },
    // Scatter themed clutter over an area: {theme, bounds, height, y, density, keepOut:[[x,z,r]], seed}
    clutter() { return new THREE.Group(); },
    // Distant backdrop ring: {kind:'hills'|'forest'|'mountains'|'city'|'sea', radius, seed}
    backdrop() { return new THREE.Group(); },
    // Held object: origin at the grip, +Z along its length.
    held(id) {
      if (!id) return null; const g = new THREE.Group(), long = /sword|rapier|cutlass|axe|halberd|spear|lance|club|broom|mop|staff|scepter|torch|stick|paddle|baton|wand/.test(id);
      const L = /halberd|spear|lance|staff|broom|mop/.test(id) ? 1.6 : long ? 0.8 : 0.2, m = new THREE.Mesh(long ? G.box : G.ball, M(/sword|rapier|cutlass|axe/.test(id) ? 'steel' : /crown|scepter|key|coin/.test(id) ? 'gold' : 'timber', HELD.includes(id) && !long ? '#' + new THREE.Color().setHSL((hash(id) % 100) / 100, 0.5, 0.5).getHexString() : undefined));
      m.scale.set(long ? 0.03 : 0.15, long ? 0.06 : 0.15, L); m.position.z = long ? L / 2 - 0.1 : 0.05; g.add(m); return g;
    },
    // Automatic dressing for a built set, driven by def.env.dress = {theme, density, keepOut}.
    async dress(ctx) { return { update() {}, dispose() {} }; },
    update() {}, trim() {},
  };
  return W;
}
