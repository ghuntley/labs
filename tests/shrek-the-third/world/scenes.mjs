// Showcase scenes for the world kit.
//   node tests/shrek-the-third/gfx/shoot.mjs tests/shrek-the-third/world/scenes.mjs village,woods
const G = '/games/shrek-the-third/';
const lib = async () => ({ ...(await import(G + 'core/math.js')), ...(await import(G + 'core/kit.js')), ...(await import(G + 'world/sizes.js')) });

function put(ctx, kind, x, y, z, yaw = 0, o = {}) { const p = ctx.world.prop(kind, o); p.position.set(x, y, z); p.rotation.y = yaw; ctx.root.add(p); return p; }
const ring = (r, n, r0, r1, f, ok = () => true) => { const out = []; for (let i = 0; i < n * 10 && out.length < n; i++) { const a = r() * 6.283, d = r0 + (r1 - r0) * Math.sqrt(r()), x = Math.sin(a) * d, z = Math.cos(a) * d; if (ok(x, z)) out.push([x, f(x, z) - 0.1, z, r() * 6.283, r.range(0.8, 1.3)]); } return out; };

async function village(C, H, look = 'morning', env = {}) {
  const K = await lib(), r = K.rng(4);
  const h = K.hills({ amp: 6, scale: 60, seed: 3, flat: [{ x: 0, z: 0, r: 34, edge: 40 }], shape: (x, z, y) => y + K.smooth((Math.hypot(x, z) - 70) / 120) * 30 });
  const road = [[0, 80], [2, 40], [0, 12], [0, -12], [-4, -40], [0, -90]];
  await H.stage(C, { look, env, terrain: h, bounds: [-80, -10, -80, 80, 80, 80], kit: ['house', 'fountain', 'stall', 'oak'], cast: ['shrek', 'donkey'],
    build: async ctx => {
      const { world: W, root } = ctx;
      const t = W.terrain({ bounds: [-220, -220, 220, 220], height: h, res: 160, preset: 'village', paths: [{ path: road, width: 7, mat: 'cobble' }] });
      root.add(t);
      root.add(W.terrain({ bounds: [-14, -14, 14, 14], y: 0.02, layers: ['cobble', { mat: 'dirt', noise: 0.2, amount: 0.5 }], seed: 2 }));
      root.add(W.grass({ on: t, bounds: [-60, -60, 60, 60], kind: 'meadow', mask: (x, z) => (Math.abs(x) < 15 && Math.abs(z) < 15 ? 0 : t.userData.cover(x, z)) }));
      root.add(W.backdrop({ kind: 'hills', radius: 420, y: 10 }));
      put(ctx, 'castle_far', -60, 25, -330, 0.3);
      put(ctx, 'fountain', 0, 0, 0);
      const row = [['house', 'tudor'], ['shopfront', 'bakery'], ['house_tall', 'tudor'], ['shopfront', 'tavern'], ['house', 'gable'], ['shopfront', 'apothecary']];
      row.forEach(([k, v], i) => { const z = 22 - i * 9; put(ctx, k, -17, h(-17, z), z, Math.PI / 2, { variant: v }); const [k2, v2] = row[(i + 3) % 6]; put(ctx, k2, 17, h(17, z), z - 3, -Math.PI / 2, { variant: i % 2 ? undefined : v2, seed: i + 1 }); });
      put(ctx, 'stall', -8, 0, -6, 0.8, { variant: 'fruit' }); put(ctx, 'stall', 8, 0, -7, -0.8, { variant: 'bread' }); put(ctx, 'stall', -9, 0, 6, 1.9, { variant: 'pottery' });
      for (const [x, z] of [[-5, 12], [5, 12], [-5, -12], [5, -12]]) put(ctx, 'lamppost', x, 0, z);
      put(ctx, 'cart', 9, 0, 5, -0.6, { variant: 'apples' }); put(ctx, 'barrel', 11, 0, 9); put(ctx, 'barrel', 11.8, 0, 9.4, 1, { variant: 'b' }); put(ctx, 'crate', 10.5, 0, 10.5, 0.3);
      put(ctx, 'bunting', 0, 5.5, -14); put(ctx, 'flag', -4, 0, -16); put(ctx, 'flag', 4, 0, -16, 0, { variant: 'blue' });
      put(ctx, 'bench', 5, 0, 2, -1.6, { variant: 'garden' }); put(ctx, 'well', -10, h(-10, 30), 30);
      root.add(W.clutter({ theme: 'market', bounds: [-13.5, -13, -10.5, 13], density: 2.5, anywhere: true, seed: 3 }));
      root.add(W.clutter({ theme: 'street', bounds: [10.5, -13, 13.5, 13], density: 2.5, anywhere: true, seed: 5 }));
      root.add(W.decals([['stain', 3, 8], ['leaves', -4, 9], ['puddle', 6, 10], ['crack', -6, -1], ['straw', 7, 7], ['petals', -2, 5]].map(([kind, x, z]) => ({ kind, pos: [x, 0.02, z] }))));
      root.add(W.scatter('oak', ring(r, 40, 40, 110, h, (x, z) => K.distToPath(x, z, road) > 8)));
      root.add(W.scatter('cypress', [[-8, 0, -24], [8, 0, -24], [-8, 0, 28], [8, 0, 28]].map(([x, z]) => [x, h(x, z), z])));
      root.add(W.scatter('bush', ring(r, 30, 26, 60, h, (x, z) => K.distToPath(x, z, road) > 5)));
    },
    run: g => { g.spawn('s', 'shrek', [1.5, 0, 7, 0.3]); g.spawn('d', 'donkey', [3.2, 0, 7.5, -0.2]); } });
  return [{ name: 'wide', cam: [6, 4.5, 26, 0, 3, 0], fov: 55, t: 1.5 }, { name: 'close', cam: [4, 1.8, 13, 0, 1.6, 2], fov: 55 }, { name: 'stall', cam: [-3, 2, -1, -9, 1.2, -6], fov: 55 }];
}

async function woods(C, H, autumn) {
  const K = await lib(), r = K.rng(8);
  const h = K.hills({ amp: 4, scale: 40, seed: 5, flat: [{ x: 0, z: 0, r: 8, edge: 10 }] });
  const path = [[0, 60], [4, 25], [0, 6], [-3, -10], [5, -35], [0, -70]], off = d => (x, z) => K.distToPath(x, z, path) > d && Math.hypot(x, z) > 7;
  await H.stage(C, { look: autumn ? 'golden' : 'forest', env: autumn ? { autumn: 1 } : {}, terrain: h, floorMat: 'dirt', bounds: [-60, -10, -60, 60, 60, 60],
    kit: ['oak'],
    build: async ctx => {
      const { world: W, root } = ctx;
      const t = W.terrain({ bounds: [-150, -150, 150, 150], height: h, res: 150, preset: autumn ? 'autumn' : 'forest', paths: [{ path, width: 3, mat: 'dirt' }] }); root.add(t);
      root.add(W.grass({ on: t, bounds: [-50, -50, 50, 50], kind: autumn ? 'dry' : 'forest', density: autumn ? 0.4 : 1, mask: (x, z) => (K.distToPath(x, z, path) < 2 ? 0 : 1) }));
      root.add(W.grass({ on: t, bounds: [-50, -50, 50, 50], kind: 'ferns', mask: (x, z) => (off(3)(x, z) ? 1 : 0) }));
      root.add(W.scatter('oak', ring(r, 45, 10, 80, h, off(5))));
      root.add(W.scatter('birch', ring(r, 25, 10, 70, h, off(4))));
      root.add(W.scatter('pine', ring(r, 40, 30, 110, h, off(5))));
      root.add(W.scatter('bush', ring(r, 40, 9, 50, h, off(3))));
      root.add(W.scatter('boulder', ring(r, 10, 12, 60, h, off(5))));
      put(ctx, 'campfire', 0, 0, 0); put(ctx, 'log', -2.4, 0, 0.5, 1.4); put(ctx, 'stump', 2.2, 0, -1); put(ctx, 'tent', -4, h(-4, -5), -5, 0.7, { variant: 'camp' });
      root.add(W.clutter({ theme: autumn ? 'autumn' : 'forest', bounds: [-30, -30, 30, 30], on: t, density: 1, keepOut: [[0, 0, 3], { path, width: 3 }] }));
      root.add(W.clutter({ theme: 'camp', radius: 6, on: t, count: 6, keepOut: [[0, 0, 1.6]] }));
      root.add(W.backdrop({ kind: autumn ? 'autumn' : 'forest', radius: 300 }));
    } });
  return [{ name: 'a', cam: [5, 2.2, 11, 0, 1.5, 0], fov: 55, t: 1 }, { name: 'b', cam: [3, 1.7, 28, 2, 2, 10], fov: 55 }];
}

async function land(C, H) {
  const K = await lib(), r = K.rng(2);
  const h = (x, z) => { const lake = K.smooth((Math.hypot(x - 25, z + 10) - 18) / 25); const m = K.smooth((Math.hypot(x + 60, z + 90) - 90) / -70); return -3 + lake * 5 + K.fbm2(x * 0.02, z * 0.02, 4, 3) * 8 * lake + m * (55 + K.fbm2(x * 0.05, z * 0.05, 4, 9) * 40); };
  await H.stage(C, { look: 'day', terrain: h, water: 0, bounds: [-150, -10, -150, 150, 100, 150], kit: ['pine'],
    build: async ctx => {
      const { world: W, root, R } = ctx;
      const t = W.terrain({ bounds: [-200, -200, 200, 200], height: h, res: 200, water: 0, layers: ['grass', { mat: 'meadow', noise: 0.4 }, { mat: 'sand', shore: 1.2 }, { mat: 'rock', slope: [32, 90], scale: 2 }, { mat: 'snow', above: 42, slope: [0, 45], soft: 6 }, { mat: 'dirt', path: [[-10, 80], [-15, 30], [-20, 0], [-40, -30]], width: 3 }] });
      root.add(t); R.addWater({ kind: 'pond', y: 0, pos: [25, 0, -10], size: [120, 120], ground: h });
      root.add(W.grass({ on: t, bounds: [-60, -40, 40, 70], kind: 'meadow' }));
      root.add(W.grass({ on: t, bounds: [-10, -45, 60, 25], kind: 'reeds', mask: (x, z) => (Math.abs(h(x, z)) < 0.5 ? 1 : 0) }));
      root.add(W.scatter('pine', ring(r, 80, 20, 140, h, (x, z) => h(x, z) > 3 && h(x, z) < 30 && t.userData.slopeAt(x, z) < 30)));
      root.add(W.scatter('oak', ring(r, 30, 20, 100, h, (x, z) => h(x, z) > 2 && h(x, z) < 12)));
      put(ctx, 'rowboat', 14, -0.15, 0, 0.6);
      root.add(W.backdrop({ kind: 'mountains', radius: 500 }));
    } });
  return [{ name: 'a', cam: [-5, 9, 60, 0, 8, -40], fov: 55 }, { name: 'b', cam: [-12, h(-12, 40) + 1.7, 40, -16, h(-16, 20) + 1, 20], fov: 60 }];
}

async function room(C, H, theme, look, floor, wallM) {
  const K = await lib();
  const cols = [...K.room(-7, -6, 7, 6, 4.5), K.block(0, 0, 2, 0.8, 1.2, { mat: 'wood' })];
  await H.stage(C, { look, colliders: cols, bounds: [-8, -2, -7, 8, 6, 7], floorMat: 'wood', marks: { start: [0, 0, 4, 0], center: [0, 0, 2, 0], a: [-4, 0, -3, 0] },
    env: { interior: true, dress: { theme, density: 1 } },
    build: async ({ THREE, R, root, world: W }) => {
      const box = (w, hh, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), R.material(m)); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; root.add(b); };
      box(14, 0.2, 12, 0, -0.1, 0, floor); box(14, 0.2, 12, 0, 4.6, 0, 'planks');
      box(14.6, 4.5, 0.3, 0, 2.25, -6.15, wallM); box(14.6, 4.5, 0.3, 0, 2.25, 6.15, wallM); box(0.3, 4.5, 12, -7.15, 2.25, 0, wallM); box(0.3, 4.5, 12, 7.15, 2.25, 0, wallM);
      const add = (k, x, y, z, yaw, o) => put({ world: W, root }, k, x, y, z, yaw, o);
      add('table', 0, 0, 0, 0, { variant: theme === 'palace' ? 'fine' : 'rustic' }); add('chair', -0.5, 0, -1); add('chair', 0.6, 0, 1, 3.1);
      if (theme === 'tavern') { add('mugs', 0.3, 0.8, 0.1); add('candle', -0.4, 0.8, 0, 0, { variant: 'trio' }); add('fireplace', 0, 0, -5.5); add('chandelier', 0, 2.4, 0, 0, { variant: 'wheel' }); add('torch_wall', -6.9, 1.8, 0, 1.57); }
      if (theme === 'palace') { add('rug', 0, 0, 0, 1.57); add('candelabra', -3, 0, -5); add('candelabra', 3, 0, -5); add('chandelier', 0, 2.4, 0); add('painting', 0, 1.6, -5.95); add('banner', -5, 0.8, -5.9); add('banner', 5, 0.8, -5.9, 0, { variant: 'blue' }); add('throne', 0, 0, -4.8); add('fruit_bowl', 0, 0.8, 0, 0, { variant: 'gold' }); add('suit_of_armour', 6.3, 0, -3, -1.57); }
      if (theme === 'dungeon') { add('torch_wall', -3, 1.8, -5.9); add('torch_wall', 3, 1.8, -5.9); add('brazier', 4, 0, 2); add('bars', -6, 0, -2, 1.57); }
      if (theme === 'cottage') { add('fireplace', 2, 0, -5.5, 0, { variant: 'brick' }); add('cauldron', -2.5, 0, -4.5, 0, { variant: 'stew' }); add('bed', -5.5, 0, 2, 0, { variant: 'quilt' }); add('lantern', 0.2, 0.8, 0); add('bookshelf', 6.6, 0, 0, -1.57); }
    } });
  return [{ cam: [5.5, 2.6, 5.3, -2, 0.8, -3], fov: 65, t: 1 }];
}

async function heldRow(C, H, ids, who = 'townsman') {
  await H.stage(C, { look: 'day', cast: [who], build: ({ world: W, root }) => root.add(W.terrain({ bounds: [-50, -50, 50, 50], mat: 'flagstone' })),
    run: g => ids.forEach((id, i) => g.spawn('a' + i, who, [(i - (ids.length - 1) / 2) * 1.5, 0, 0, 0.5], { held: id })) });
  const w = ids.length * 1.5;
  return [{ cam: [0, 1.6, w * 0.95 + 1, 0, 1.1, 0], fov: 40, t: 1.5 }];
}

const back = kind => async (C, H) => {
  await H.stage(C, { look: kind === 'city' ? 'golden' : 'day', water: kind === 'sea' || kind === 'cliffs' ? 0 : undefined, build: ({ world: W, root, R }) => {
    if (kind === 'sea' || kind === 'cliffs') R.addWater({ kind: 'sea', y: 0 }); else root.add(W.terrain({ bounds: [-260, -260, 260, 260], mat: 'grass' }));
    root.add(W.backdrop({ kind, radius: 400 }));
  } });
  return [{ cam: [0, 12, 0, 0, 40, -400], fov: 60 }];
};

export const scenes = {
  village, night: (C, H) => village(C, H, 'night').then(s => s.slice(0, 1)),
  woods: (C, H) => woods(C, H, false), autumn: (C, H) => woods(C, H, true), land,
  tavern: (C, H) => room(C, H, 'tavern', 'tavern', 'planks_worn', 'stone_rough'),
  palace: (C, H) => room(C, H, 'palace', 'palace', 'marble_check', 'plaster'),
  dungeon: (C, H) => room(C, H, 'dungeon', 'dungeon', 'flagstone', 'castle_stone_mossy'),
  cottage: (C, H) => room(C, H, 'cottage', 'cottage', 'planks', 'plaster'),
  held1: (C, H) => heldRow(C, H, ['sword', 'halberd', 'torch', 'mug', 'lantern', 'shield']),
  held2: (C, H) => heldRow(C, H, ['book', 'scroll', 'tray', 'crate', 'crossbow', 'horn']),
  held3: (C, H) => heldRow(C, H, ['drum', 'tuba', 'megaphone', 'baby_bundle', 'sign', 'newspaper']),
  held4: (C, H) => heldRow(C, H, ['cake', 'barrel', 'greatsword', 'staff'], 'shrek'),
  decals: async (C, H) => {
    await H.stage(C, { look: 'day', build: ({ world: W, root, THREE, R }) => {
      root.add(W.terrain({ bounds: [-40, -40, 40, 40], mat: 'flagstone' }));
      const wall = new THREE.Mesh(new THREE.BoxGeometry(24, 5, 0.4), R.material('plaster')); wall.position.set(0, 2.5, -4); wall.receiveShadow = true; root.add(wall);
      ['crack', 'stain', 'moss', 'puddle', 'leaves', 'autumn', 'scorch', 'mud', 'splat', 'straw', 'petals', 'rune'].forEach((k, i) => root.add(W.decal(k, { pos: [-7.5 + (i % 6) * 3, 0, -1.5 + Math.floor(i / 6) * 3], size: 2.6 })));
      ['poster', 'poster2', 'wanted', 'graffiti', 'graffiti2', 'ivy', 'drip', 'chipped', 'crack3', 'tally'].forEach((k, i) => root.add(W.decal(k, { pos: [-9 + i * 2, 2, -3.8], normal: [0, 0, 1], size: 1.8 })));
      root.add(W.decal('grime', { pos: [0, 0.8, -3.8], normal: [0, 0, 1], size: [20, 1.6] }));
    } });
    return [{ cam: [0, 5, 10, 0, 0.8, -1], fov: 60 }];
  },
  pickups: async (C, H) => {
    await H.stage(C, { look: 'day', build: ({ world: W, root }) => root.add(W.terrain({ bounds: [-40, -40, 40, 40], mat: 'grass' })),
      run: g => ['coin', 'secret', 'heart', 'apple', 'key', 'sword', 'scroll'].forEach((kind, i) => g.pickup([(i - 3) * 1.1, 0, 0], { kind })) });
    return [{ cam: [0, 1.6, 6.5, 0, 0.9, 0], fov: 45, t: 1 }];
  },
  grass: async (C, H) => {
    await H.stage(C, { look: 'morning', build: ({ world: W, root }) => {
      root.add(W.terrain({ bounds: [-100, -100, 100, 100], mat: 'grass' }));
      ['grass', 'meadow', 'flowers', 'tall', 'wheat', 'reeds', 'ferns', 'dry'].forEach((kind, i) => root.add(W.grass({ kind, bounds: [-16 + i * 4, -10, -12 + i * 4, 6], density: 1.5 })));
    } });
    return [{ cam: [0, 3, 16, 0, 0, -2], fov: 70 }, { cam: [-8, 1.2, 8, -8, 0.2, 0], fov: 60 }];
  },
  ...Object.fromEntries(['hills', 'forest', 'mountains', 'city', 'sea', 'cliffs', 'village', 'swamp'].map(k => ['bd_' + k, back(k)])),
};
