// Renderer test scenes for shoot.mjs.
const put = (ctx, geo, mat, x, y, z, ry = 0) => { const m = new ctx.THREE.Mesh(geo, typeof mat === 'string' ? ctx.R.material(mat) : mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; ctx.root.add(m); return m; };
const floor = (ctx, mat, s = 200, o) => { const g = new ctx.THREE.PlaneGeometry(s, s); g.rotateX(-Math.PI / 2); const m = put(ctx, g, ctx.R.material(mat, o), 0, 0, 0); m.castShadow = false; return m; };

function yard(ctx) {
  const { THREE, R } = ctx;
  floor(ctx, 'cobble');
  put(ctx, new THREE.BoxGeometry(8, 4, 1), 'castle_stone', -3, 2, -6);
  put(ctx, new THREE.BoxGeometry(1.2, 1.2, 1.2), 'stone_rough', 2.5, 0.6, -2, 0.5);
  put(ctx, new THREE.CylinderGeometry(0.5, 0.6, 4, 24), 'bark', 5, 2, -4);
  put(ctx, new THREE.CylinderGeometry(0.6, 0.6, 3, 24), 'brick', -5, 1.5, -2);
  put(ctx, new THREE.SphereGeometry(1, 32, 16), 'rock', -1.5, 0.8, -1);
  ['gold', 'steel', 'velvet', 'brocade', 'ceramic', 'wood_carved'].forEach((m, i) => put(ctx, new THREE.SphereGeometry(0.4, 32, 16), m, -2.5 + i, 0.4, 1.5));
  const roof = put(ctx, new THREE.BoxGeometry(4, 0.3, 3), 'roof_tile', 3, 4.5, -7); roof.rotation.x = 0.5;
  put(ctx, new THREE.BoxGeometry(4, 4, 2.6), R.material('plaster', { tint: '#e8c8a0' }), 3, 2, -7);
  put(ctx, new THREE.BoxGeometry(2, 1, 2), R.material('castle_stone', { moss: 0.8, grime: 1, wear: 1 }), 0.8, 0.5, -3.5);
  const skin = R.shade(new THREE.MeshStandardMaterial({ color: '#8aa83a', roughness: 0.5 }), { kind: 'skin' });
  put(ctx, new THREE.SphereGeometry(0.5, 32, 16), skin, 4, 1.2, 0.5);
  put(ctx, new THREE.CapsuleGeometry(0.4, 0.8, 8, 16), R.shade(new THREE.MeshStandardMaterial({ color: '#7a4a8a', roughness: 0.8 }), { kind: 'cloth' }), 5.2, 0.8, 0.5);
}
const YARD = [1, 2.2, 7, 0, 1.3, -2];
const looks = list => async (C, H) => { await H.stage(C, { build: yard, cast: ['shrek'], run: g => g.spawn('shrek', [1, 0, -0.5, 0.3]) }); return list.map(l => ({ name: l, cam: YARD, run: g => g.look(l) })); };

export const scenes = {
  yard: looks(['day']),
  looks1: looks(['morning', 'golden', 'dusk', 'night', 'overcast', 'storm']),
  looks2: looks(['forest', 'forest-night', 'campfire', 'swamp', 'swamp-night', 'sea', 'sea-dusk', 'sea-dawn']),
  looks3: looks(['stage-night', 'occupied', 'dream', 'nightmare', 'memory', 'magic', 'neutral']),
  close: async (C, H) => { await H.stage(C, { look: 'golden', build: yard }); return [{ name: 'a', cam: [3.6, 1.7, 0.6, 2.5, 0.7, -2] }, { name: 'b', cam: [6.5, 2, -1.5, 5, 2, -4] }, { name: 'c', cam: [-1, 0.6, 4, 0, 0, -1] }, { name: 'd', cam: [0, 1, 3.6, 0, 0.4, 1.5], aperture: 0.8 }]; },
  swatch: async (C, H) => {
    await H.stage(C, { look: 'neutral', build: ctx => { const ids = ctx.R.materials; ids.forEach((id, i) => { const x = (i % 13) * 1.3 - 7.8, y = 7 - Math.floor(i / 13) * 1.3; put(ctx, new ctx.THREE.SphereGeometry(0.55, 32, 24), id, x, y, 0); }); } });
    return [{ cam: [0, 3.8, 13, 0, 3.8, 0], fov: 40 }];
  },
  room: async (C, H) => {
    await H.stage(C, { look: 'tavern', bounds: [-8, 0, -8, 8, 6, 8], build: ctx => {
      const { THREE, R } = ctx; floor(ctx, 'planks', 16);
      put(ctx, new THREE.BoxGeometry(16, 6, 0.4), 'stone_rough', 0, 3, -8); put(ctx, new THREE.BoxGeometry(0.4, 6, 16), 'wood_panel', -8, 3, 0); put(ctx, new THREE.BoxGeometry(0.4, 6, 16), 'plaster', 8, 3, 0);
      put(ctx, new THREE.BoxGeometry(16, 0.4, 16), 'timber', 0, 6, 0); put(ctx, new THREE.BoxGeometry(16, 6, 0.4), 'brick', 0, 3, 8);
      put(ctx, new THREE.BoxGeometry(3, 0.1, 1.4), 'wood_fine', 0, 0.9, -2); put(ctx, new THREE.BoxGeometry(4, 0.02, 5), 'carpet_royal', 0, 0.01, -1);
      put(ctx, new THREE.BoxGeometry(2.5, 2.5, 0.05), 'tapestry', -4, 3, -7.75); put(ctx, new THREE.BoxGeometry(1.5, 2.5, 0.05), 'stained_glass', 4, 3, -7.75);
      put(ctx, new THREE.CylinderGeometry(0.05, 0.05, 0.3, 12), 'wax', 0.5, 1.1, -2);
      R.addLight({ pos: [0.5, 1.8, -2], color: '#ff9a40', intensity: 12, range: 10, flicker: 'fire' });
      R.addLight({ type: 'spot', pos: [-3, 5.5, 0], target: [-3, 0, -2], angle: 0.35, intensity: 60 });
      R.addVolume({ type: 'shaft', pos: [4, 4, -7.5], to: [2, 0, -3], radius: 0.8 });
      R.addReflector({ pos: [7.75, 2, -2], size: [2, 3], yaw: -Math.PI / 2 });
    }, cast: ['shrek'], run: g => g.spawn('shrek', [-3, 0, -2, 0.4]) });
    return ['tavern', 'palace', 'palace-night', 'candlelit', 'cottage', 'theatre', 'dungeon', 'catacomb', 'school'].map(l => ({ name: l, cam: [1, 2.2, 6, 0, 1.6, -3], fov: 60, run: g => g.look(l) }));
  },
  sea: async (C, H) => {
    await H.stage(C, { look: 'sea', floor: null, water: -3, build: ctx => { ctx.R.addWater({ kind: 'sea', y: -3 }); put(ctx, new ctx.THREE.BoxGeometry(8, 1, 20), 'deck', 0, -0.5, 0); } });
    return ['sea', 'sea-dusk', 'sea-dawn', 'storm', 'night'].map(l => ({ name: l, cam: [3, 3, 12, -10, 0, -30], fov: 60, t: 1, run: g => g.look(l) }));
  },
  pond: async (C, H) => {
    const terrain = (x, z) => -2.5 * Math.exp(-(x * x + z * z) / 60) + 0.8;
    await H.stage(C, { look: 'day', terrain, build: ctx => {
      const g = new ctx.THREE.PlaneGeometry(80, 80, 80, 80); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, terrain(p.getX(i), p.getZ(i))); g.computeVertexNormals();
      put(ctx, g, 'grass', 0, 0, 0); put(ctx, new ctx.THREE.CylinderGeometry(0.5, 0.5, 5, 16), 'castle_stone', 3, 3, -9);
      ctx.R.addWater({ kind: 'pond', y: 0, size: [24, 24] });
      ctx.R.addVolume({ type: 'fog', pos: [0, 0.8, -4], size: [14, 2, 8], intensity: 0.6 });
    } });
    return [{ cam: [0, 3, 14, 0, 0, 0] }];
  },
  post: async (C, H) => {
    await H.stage(C, { build: yard });
    return ['desat', 'blur', 'hurt', 'vignette', 'dream', 'dizzy', 'speed', 'sepia', 'iris', 'glow'].map(k => ({ name: k, cam: YARD, run: g => { for (const q in g.post) if (typeof g.post[q] === 'number') g.post[q] = 0; g.grade({ [k]: k === 'iris' ? 0.6 : 1 }, true); } }));
  },
};
