// Habitat 1: a Victorian palm house in morning light.
import { THREE, V, mat4, sheet, merge, rbox, boxG, sphG, tube, lathe, rock, shared, tint, fbm3, canvas, ctex, once, noiseTex, G, occlusion } from './kit.js';
import { fern, leafy, crown, grassTuft, blade } from './flora.js';
import { envBlob, envCard } from './atmos.js';
import { smooth, rng } from './tuning.js';

const pathX = z => Math.sin(z * 0.03) * 6 + (z < -30 ? 0 : 4);

export function glasshouse(K) {
  const L = K.L, pond = L.water[0];
  K.light({
    dir: [-0.62, 0.7, -0.42], sun: 0xffe4bc, sunI: 4.6, span: 70,
    hemi: [0xd8e6f0, 0x4a3c28, 0.5],
    fog: 0xa9b8a4, fogK: 0.75, fogD: 0.0016, fogSun: 0xffd9a0, fogP: [0.025, 0.22, 1.1, 40],
    sky: { zenith: 0x7fa8d0, horizon: 0xe8e6d4, ground: 0x2a241a, sun: 0xfff0d0, sunK: 1.4, k: 1.5, cloud: 0.45, cloudCol: 0xffffff, cloudDark: 0xa8b4b8 },
    envCards: () => [envBlob(0x24381a, 0.7, 45, -70, 15, 0, 0.7), envBlob(0x2c4420, 0.7, 45, 70, 15, 20, 0.7), envBlob(0x22341a, 0.7, 45, 0, 10, 75, 0.7), envBlob(0x4a3a2c, 0.7, 40, 10, 10, -80, 0.7), envCard(0xfff4e0, 4, 25, 25, -20, 80, -20), envCard(0xdde8ff, 2, 20, 40, 60, 50, 30)],
    envI: 1.0,
    look: { exp: 1.1, bloom: 0.06, thr: 1.8, shaft: [0.45, 0.36, 0.22], sat: 1.12, con: 1.08, lift: [0.0, 0.004, 0.002], gain: [1.03, 1.0, 0.94], dof: 0.8, vig: 0.45 },
  });

  // ---------------------------------------------------------------- ground
  const pondD = (x, z) => Math.hypot((x - pond.x) / pond.rx, (z - pond.z) / pond.rz);
  const onPath = (x, z) => {
    const w = 12 + 10 * smooth(-10, -40, z) * (1 - smooth(-75, -90, z));
    const main = 1 - smooth(w - 3, w + 3, Math.abs(x - pathX(z)) + (fbm3(x * 0.08, 0, z * 0.08, 2) - 0.5) * 10);
    const ring = 1 - smooth(26, 31, Math.hypot(x, z + 52));
    const side = 1 - smooth(7, 11, Math.abs(z - 52 + (x - 30) * 0.1) + (x < 0 ? 99 : 0) + (x > 80 ? 99 : 0));
    return Math.max(main, ring, side * 0.9);
  };
  const gmat = K.pbr('cobble', { ns: 1.2 }, { vary: 0.5 });
  // Two-layer ground: cobbles on the path, soil elsewhere, blended in the shader.
  const soilT = K.pbr('soil');
  if (!gmat.normalMap) { gmat.normalMap = soilT.normalMap = K.track(new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1)); gmat.normalMap.needsUpdate = true; }
  const groundMat = blendGround(K, gmat, soilT);
  const H = (x, z) => {
    const d = pondD(x, z);
    let h = d < 1.08 ? -3.5 * smooth(1.08, 0.8, d) : 0;
    const edge = Math.max(Math.abs(x), Math.abs(z));
    if (edge > 112) h += (edge - 112) * 0.25 * fbm3(x * 0.03, 1, z * 0.03, 3) * 2;
    return h;
  };
  K.ground(groundMat, 420, K.q.shadow ? 150 : 90, 20, { h: H, color: (x, z, c) => {
    const ao = occlusion(L, x, z), wet = smooth(1.35, 1.0, pondD(x, z));
    // r = light, g = path mask (decoded in the shader)
    c.setRGB(ao * (1 - wet * 0.45), onPath(x, z) * (1 - smooth(1.25, 1.1, pondD(x, z))), fbm3(x * 0.05, 3, z * 0.05, 2));
  } });

  // ---------------------------------------------------------------- materials
  const stone = K.pbr('stone', { color: 0xe8dcc4 }, { vary: 0.5, varyScale: 0.02, frag: mossFrag(0.5) });
  const brick = K.pbr('brick', {}, { vary: 0.4, varyScale: 0.01, frag: mossFrag(0.35) });
  const clay = K.pbr('clay', {}, { vary: 0.3 });
  const wood = K.pbr('wood', { color: 0xc8b8a0 }, { vary: 0.3 });
  const woodG = K.pbr('wood', { color: 0x7fa89a }, { vary: 0.4 });
  const bark = K.pbr('bark', {}, { vary: 0.3, frag: mossFrag(0.4) });
  const rockM = K.pbr('rock', { color: 0xb0a898 }, { vary: 0.4, frag: mossFrag(0.7) });
  const soil = K.pbr('soil', {}, {});
  const iron = K.std({ color: 0xe9e6da, roughness: 0.45, metalness: 0.3 });
  const ironG = K.pbr('paint', { color: 0x2f4a3c, metalness: 0.4 });
  const zinc = K.pbr('metal', { color: 0x9aa4a8, rough: 1.3 });
  const stem = K.std({ color: 0x4d6a2a, roughness: 0.6 }, { wind: 0.3, windH: 20 });
  const leaf = K.leafMat({ wind: 0.35, push: 7 });
  const leafBig = K.leafMat({ wind: 1.2, windH: 60, trans: 0.6, fade: 8 });
  const leafFar = K.leafMat({ wind: 0.8, windH: 80, trans: 0.5, fade: 0.1 });

  const rocks = [0, 1, 2, 3].map(i => shared(rock(i + 1, 3, 0.3, 0.55)));
  const ferns = [0, 1, 2].map(i => fern(10 + i, 10, K.q.shadow ? 12 : 8));
  const plants = [0, 1, 2].map(i => leafy(20 + i, 14, 9, { leaf: 0.55 }));
  const placeFern = (x, y, z, s, m = leaf) => K.add(m, ferns[(K.r() * 3) | 0].clone(), mat4(x, y, z, 0, K.r() * 6.28, 0, s / 10));
  const placePlant = (x, y, z, s, i = (K.r() * 3) | 0, m = leaf) => { const M = mat4(x, y, z, 0, K.r() * 6.28, 0, s / 14); K.add(m, plants[i].leaves.clone(), M); K.add(stem, plants[i].stems.clone(), M, 0xffffff, { cast: false }); };

  // ---------------------------------------------------------------- props from colliders
  for (const s of L.solids) {
    const h = s.y1 - s.y0, w = s.hw * 2, d = s.hd * 2;
    switch (s.kind) {
      case 'fountain': fountain(K, s, stone); break;
      case 'planter': {
        K.add(brick, rbox(w, h - 1, d, 0.3), mat4(s.x, (h - 1) / 2, s.z), 0xffffff, { uv: 22, ao: 0, aoH: 8 });
        // stone coping around a soil bed
        const c = 3;
        for (const [ox, oz, cw, cd] of [[0, -s.hd + c / 2, w + 1, c], [0, s.hd - c / 2, w + 1, c], [-s.hw + c / 2, 0, c, d - 2 * c + 1], [s.hw - c / 2, 0, c, d - 2 * c + 1]])
          K.add(stone, rbox(cw, 1.6, cd, 0.4), mat4(s.x + ox, h - 0.8, s.z + oz), 0xffffff, { uv: 16 });
        K.add(soil, boxG(w - 4, 1, d - 4), mat4(s.x, h - 0.75, s.z), 0xffffff, { uv: 20 });
        const n = Math.floor((w * d) / 260);
        for (let i = 0; i < n; i++) {
          // keep planting toward the outer side so the top stays walkable
          const outer = Math.abs(s.x) > Math.abs(s.z) ? [Math.sign(s.x) * s.hw * K.rand(0.3, 0.8), K.rand(-0.9, 0.9) * s.hd] : [K.rand(-0.9, 0.9) * s.hw, -s.hd * K.rand(0.2, 0.8)];
          const px = s.x + outer[0], pz = s.z + outer[1];
          if (Math.hypot(px - L.secret.x, pz - L.secret.z) < 10) continue;
          if (i % 3 === 0) placePlant(px, h - 0.5, pz, K.rand(14, 24), i % 3, leafBig); else placeFern(px, h - 0.5, pz, K.rand(10, 18), leafBig);
        }
        break;
      }
      case 'bench': {
        for (let i = 0; i < 5; i++) K.add(wood, rbox(w, h, d / 5 - 0.5, 0.3), mat4(s.x, s.y0 + h / 2, s.z - s.hd + (i + 0.5) * (d / 5)), 0xffffff, { uv: 30 });
        for (const oz of [-8, 8]) K.add(wood, boxG(w - 4, 2.5, 1.2), mat4(s.x, s.y0 - 1.2, s.z + oz), 0xbbbbbb, { uv: 30 });
        // clutter on top
        for (let i = 0; i < 4; i++) pot(K, clay, soil, s.x - 15 + i * 9, s.y1, s.z + K.rand(-4, 4), 3 + (i % 2), 5 + (i % 2) * 2);
        placePlant(s.x - 15, s.y1 + 4.5, s.z, 9); placeFern(s.x + 3, s.y1 + 5, s.z, 7);
        break;
      }
      case 'benchLeg': K.add(wood, rbox(2.6, h, 2.6, 0.3), mat4(s.x, h / 2, s.z), 0xcccccc, { uv: 30, ao: 0 }); break;
      case 'pot': {
        pot(K, clay, soil, s.x, 0, s.z, s.r, h);
        if (s.r > 7.5) placePlant(s.x + s.r * 0.3, h - 1, s.z - s.r * 0.3, s.r * 2.2, 1, leafBig);
        else if (s.r > 5.5) flowers(K, s.x, h - 0.6, s.z, s.r * 0.7, 0xd8452a, stem);
        else placeFern(s.x + 1.5, h - 0.8, s.z + 1, 5);
        break;
      }
      case 'bricks': {
        const rows = Math.round(h / 4), bh = h / rows;
        for (let j = 0; j < rows; j++) {
          const along = j % 2 ? 'x' : 'z', n = along === 'x' ? Math.max(1, Math.round(d / 5)) : Math.max(1, Math.round(w / 5));
          for (let i = 0; i < n; i++) {
            const bw = along === 'x' ? w : w / n, bd = along === 'x' ? d / n : d;
            const bx = along === 'x' ? s.x : s.x - s.hw + (i + 0.5) * bw, bz = along === 'x' ? s.z - s.hd + (i + 0.5) * bd : s.z;
            const k = K.rand(0.75, 1.1);
            K.add(K.mat('brick1', () => K.pbr('clay', { color: 0xd8a090 }, { vary: 0.5, varyScale: 0.03 })), rbox(bw - 0.3, bh - 0.2, bd - 0.3, 0.4), mat4(bx, j * bh + bh / 2, bz, 0, K.rand(-0.03, 0.03), 0), new THREE.Color(k, k * 0.9, k * 0.85), { uv: 10, ao: 0, aoH: 5 });
          }
        }
        break;
      }
      case 'can': {
        const g = lathe([[0, 0], [s.r, 0], [s.r, 0.6], [s.r * 0.97, 1], [s.r * 0.95, h * 0.5], [s.r * 0.98, h * 0.52], [s.r * 0.95, h * 0.54], [s.r * 0.93, h - 0.5], [s.r * 0.96, h], [s.r * 0.9, h], [s.r * 0.88, h - 1.5], [0, h - 1.5]], 32, 12);
        K.add(zinc, g, mat4(s.x, 0, s.z), 0xffffff, { ao: 0 });
        K.add(zinc, tube([[s.x - 6, 3, s.z + 3], [s.x - 13, 9, s.z + 6], [s.x - 19, 17, s.z + 9]], t => 1.8 - t, 8, 10));
        K.add(zinc, lathe([[0.8, 0], [3, 3], [3, 3.4], [0, 3.6]], 16), mat4(s.x - 19, 16.5, s.z + 9, 0.3, 0, 0.6));
        K.add(zinc, tube([[s.x + 7, 13, s.z - 3], [s.x + 13, 12, s.z - 6], [s.x + 13, 5, s.z - 6], [s.x + 7, 3, s.z - 3]], 0.7, 10, 6));
        break;
      }
      case 'plinth':
        K.add(stone, rbox(w, h, d, 0.6), mat4(s.x, h / 2, s.z), 0xffffff, { uv: 16, ao: 0 });
        K.add(stone, lathe([[4, 0], [4.5, 1], [2.5, 2.5], [2, 6], [3, 8], [6, 10], [7, 14], [7.6, 15], [7, 15.4], [6.4, 14.5], [0, 13]], 24, 12), mat4(s.x - 3, h, s.z - 2));
        placeFern(s.x - 3, h + 13.5, s.z - 2, 13, leafBig);
        break;
      case 'slab': K.add(stone, rbox(w, h + 1, d, 0.4), mat4(s.x, h / 2 - 0.5, s.z, 0, 0.05, 0), 0xd8d0c8, { uv: 14 }); break;
      case 'log': {
        const g = tube([[s.x - s.hw - 4, s.y0 + 3.4, s.z], [s.x, s.y0 + 3.2, s.z + 0.5], [s.x + s.hw + 3, s.y0 + 3.6, s.z]], t => 4.3 - t * 0.8, 10, 14, { uvs: 12 });
        K.add(bark, g, null);
        K.add(bark, tube([[s.x + 2, s.y0 + 6, s.z], [s.x + 6, s.y0 + 12, s.z - 3], [s.x + 7, s.y0 + 15, s.z - 6]], t => 1.4 - t, 5, 6, { uvs: 8 }));
        for (let i = 0; i < 6; i++) mushroom(K, s.x + K.rand(-12, 12), s.y0 + 1 + K.rand(0, 3), s.z + 4, K.rand(0.8, 1.6));
        break;
      }
      case 'stump': K.add(bark, lathe([[s.r * 1.5, 0], [s.r * 1.1, 2], [s.r, 5], [s.r * 0.95, h], [0, h]], 14, 10), mat4(s.x, 0, s.z), 0xffffff, { ao: 0 }); break;
      case 'rock': K.add(rockM, rocks[Math.abs(s.x | 0) % 4], mat4(s.x, h * 0.35, s.z, 0, s.x, 0, s.r * 1.05, h * 0.95, s.r * 1.05), 0xffffff, { ao: 0, aoH: h }); break;
      case 'pad': lily(K, s); break;
    }
  }

  // ---------------------------------------------------------------- pond
  K.water(pond.rx * 1.06, pond.rz * 1.06, pond.x, -0.25, pond.z, { color: 0x14241a, opacity: 0.82 });
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * 6.283 + K.rand(-0.05, 0.05), e = K.rand(1.04, 1.14), sc = K.rand(1.6, 3.6);
    if (Math.abs(Math.sin(a * 2)) < 0.12) continue;
    K.add(rockM, rocks[i % 4], mat4(pond.x + Math.cos(a) * pond.rx * e, -0.2, pond.z + Math.sin(a) * pond.rz * e, 0, a * 3, 0, sc * 1.3, sc * 0.6, sc), 0xffffff, { ao: -1, aoH: 3 });
  }
  // reeds
  const reedM = K.std({ color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide, vertexColors: true }, { wind: 0.8, trans: 0.4, push: 6 });
  const tufts = [grassTuft(1, 3.2, 14, [0.16, 0.26, 0.06]), grassTuft(2, 5, 10, [0.3, 0.38, 0.12]), grassTuft(3, 12, 14, [0.16, 0.26, 0.07])];
  for (let i = 0; i < 9; i++) { const a = 2.2 + i * 0.28 + K.rand(0, 0.2); K.add(reedM, tufts[2].clone(), mat4(pond.x + Math.cos(a) * pond.rx * 1.02, -0.5, pond.z + Math.sin(a) * pond.rz * 1.02, 0, i, 0, K.rand(0.8, 1.4)), 0xffffff, { cast: false }); }

  // ---------------------------------------------------------------- cover ferns & dressing
  for (const q of L.cover) {
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + q.x; placeFern(q.x + Math.cos(a) * q.rx * 0.6, 0, q.z + Math.sin(a) * q.rz * 0.6, q.rx * 0.75); }
    placeFern(q.x, 0, q.z, q.rx * 0.9);
  }
  // edge undergrowth
  for (let i = 0; i < K.n(110); i++) {
    const a = K.r() * 6.283, rr = K.rand(112, 175);
    const x = Math.max(-175, Math.min(175, Math.cos(a) * rr * 1.25)), z = Math.max(-175, Math.min(175, Math.sin(a) * rr * 1.25));
    if (Math.abs(x) < 22 && z < -100) continue;
    const y = H(x, z) - 0.5;
    if (i % 3 === 0) placePlant(x, y, z, K.rand(22, 40), (i / 3) % 3, leafBig); else placeFern(x, y, z, K.rand(16, 28), leafBig);
  }
  // low planting drifts that frame the paths
  const drifts = [[-20, 70], [30, 40], [-8, 36], [24, 4], [60, 14], [16, -36], [-30, -28], [-70, -50], [44, -50], [-40, 90], [50, 88], [-96, 20], [80, -60], [-20, -100], [24, -104], [100, -40], [-100, 60]];
  drifts.forEach(([cx, cz], di) => {
    for (let i = 0; i < 6; i++) {
      const x = cx + K.rand(-9, 9), z = cz + K.rand(-9, 9);
      if (!K.free(x, z, 3) || onPath(x, z) > 0.4) continue;
      if (i === 0 && di % 2) flowers(K, x, 0, z, 4, K.pick([0xd8452a, 0xe8e0d0, 0xe89a30, 0xc8507a]), stem);
      else if (i % 3 === 1) placePlant(x, 0, z, K.rand(7, 12)); else placeFern(x, 0, z, K.rand(5, 9));
    }
  });
  // small tufts and pebbles inside the arena
  K.scatter(tufts[0], reedM, K.n(700), () => {
    const x = K.rand(-115, 115), z = K.rand(-115, 115);
    if (onPath(x, z) > 0.3 || !K.free(x, z, 1)) return null;
    return { m: mat4(x, 0, z, 0, K.r() * 6, 0, K.rand(0.5, 1.3)) };
  }, { cast: false });
  const peb = rock(9, 1, 0.3);
  K.scatter(peb, K.std({ color: 0x8a8070, roughness: 0.8 }), K.n(220), () => {
    const x = K.rand(-110, 110), z = K.rand(-110, 110); if (!K.free(x, z, 0)) return null;
    const s = K.rand(0.2, 0.7); return { m: mat4(x, s * 0.2, z, 0, K.r() * 6, 0, s, s * 0.6, s), c: new THREE.Color().setHSL(0.08, 0.15, K.rand(0.5, 1)) };
  }, { cast: false });
  // fallen leaves
  const fallen = blade(1, 3, 2, { rise: 0.1, droop: 0.12, fold: 0.3, seg: 3, dark: 0.8 });
  const fallM = K.leafMat({ wind: 0.001, flutter: 0, trans: 0.2, fade: 0.1, color: 0xffffff });
  K.scatter(fallen, fallM, K.n(160), () => {
    const x = K.rand(-110, 110), z = K.rand(-110, 110); if (!K.free(x, z, 0)) return null;
    return { m: mat4(x, 0.12, z, 0, K.r() * 6.28, 0, K.rand(0.6, 1.4)), c: new THREE.Color().setRGB(K.rand(1.6, 2.6), K.rand(0.7, 1.1), K.rand(0.5, 0.9)) };
  }, { cast: false });

  // ---------------------------------------------------------------- trees and palms
  const treeSpots = [[-135, -60, 1], [-140, 60, 0.9], [140, -50, 1.1], [135, 90, 0.9], [-70, -150, 1.1], [75, -150, 1], [-60, 150, 1], [60, 155, 1.1], [-150, 0, 0.8]];
  treeSpots.forEach(([x, z, s], i) => (i % 2 || x < -100 ? palm(K, x, z, 95 * s, bark, leafFar, i) : treeFern(K, x, z, 120 * s, bark, leafFar, i)));
  // palms rising out of the planters
  palm(K, -100, -10, 70, bark, leafFar, 31, 11); palm(K, 100, 60, 62, bark, leafFar, 32, 11); palm(K, 95, -92, 80, bark, leafFar, 33, 9);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 6.283, x = Math.cos(a) * 185, z = Math.sin(a) * 185;
    if (Math.abs(x) < 40 && z < 0) continue;
    const cx = Math.max(-190, Math.min(190, x * 1.2)), cz = Math.max(-190, Math.min(190, z * 1.2));
    K.add(leafFar, crown(50 + i, 34, 30, 34, K.n(46), 30), mat4(cx, 22 + K.rand(0, 20), cz), 0xffffff, { cast: false });
  }
  // overhead canopy that dapples the light
  for (const [x, y, z, r] of [[-90, 125, -70, 34], [80, 130, -30, 30], [-60, 125, 90, 28], [100, 115, 90, 28], [40, 135, -120, 30]])
    K.add(leafFar, crown(x + 300, r, r * 0.45, r, K.n(30), 26), mat4(x, y, z), 0xffffff, { cast: false });
  K.dapple(0.42);
  // hanging vines
  for (let i = 0; i < 14; i++) {
    const x = K.rand(-150, 150), z = K.rand(-150, 150); if (Math.hypot(x, z) < 70) continue;
    const len = K.rand(30, 60);
    for (let j = 0; j < len / 6; j++) K.add(leafFar, crown(i * 10 + j, 3, 5, 3, 3, 9), mat4(x + Math.sin(j) * 1.5, 150 - j * 6, z), 0xffffff, { cast: false });
  }

  // ---------------------------------------------------------------- architecture
  conservatory(K, iron, brick, stone, ironG, woodG);

  // ---------------------------------------------------------------- light and air
  const beams = [];
  for (let i = 0; i < 16; i++) beams.push([K.rand(-110, 110), 0, K.rand(-120, 100), K.rand(5, 14), 190]);
  beams.push([-25, 0, 0, 16, 190], [10, 0, -40, 12, 190], [5, 0, 50, 10, 190]);
  K.beams(beams, 0xffe8c0, 0.13);
  K.motes(K.n(500), { color: 0xfff0d0, k: 2.5, size: 0.12, box: 70, opacity: 0.7 });
  butterflies(K);

  // nest: a hollow under roots with a warm glow
  K.nestStyle = { glow: 0xffb050, mound: 0x5a4030 };
  return { H };
}

function mossFrag(k) {
  return `{ vec3 wn = inverseTransformDirection(normalize(vNormal), viewMatrix);
  float mn = texture2D(uNoise, vWPos.xz*.03 + vWPos.y*.02).r;
  float moss = smoothstep(.62, .8, mn + wn.y*.22 - .05) * ${k.toFixed(2)};
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09,.14,.03)*(.6+mn), moss); }`;
}

function blendGround(K, a, b) {
  const m = a;
  const prev = m.onBeforeCompile;
  m.vertexColors = true;
  m.onBeforeCompile = sh => {
    prev(sh);
    sh.uniforms.tSoil = { value: b.map }; sh.uniforms.tSoilN = { value: b.normalMap };
    sh.fragmentShader = 'uniform sampler2D tSoil, tSoilN; float gMask;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec4 soilC = texture2D(tSoil, vMapUv*1.3);
      float gn = texture2D(uNoise, vWPos.xz*.05).g;
      gMask = smoothstep(.35,.65, vColor.g + (gn-.5)*.6 + (diffuseColor.g-.12)*1.5);
      vec3 soilCol = soilC.rgb*1.25; soilCol = mix(soilCol, soilCol*vec3(.75,1.25,.45), smoothstep(.45,.65,vColor.b)*.7);
      diffuseColor.rgb = mix(soilCol, diffuseColor.rgb, gMask);`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.r;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.95, roughnessFactor, gMask); roughnessFactor *= mix(.55, 1., smoothstep(.5,.8,vColor.r));')
      .replace('#include <normal_fragment_maps>', `vec3 mapN = mix(texture2D(tSoilN, vMapUv*1.3).xyz, texture2D(normalMap, vMapUv).xyz, gMask)*2.-1.; mapN.xy*=normalScale; normal = normalize(tbn*mapN);`)
      .replace('#include <aomap_fragment>', '');
  };
  m.customProgramCacheKey = () => 'blendGround';
  return m;
}

function pot(K, clay, soil, x, y, z, r, h) {
  const g = lathe([[0, 0], [r * 0.68, 0], [r * 0.72, 0.3], [r * 0.93, h * 0.78], [r * 1.04, h * 0.8], [r * 1.05, h], [r * 0.94, h], [r * 0.92, h * 0.86], [0, h * 0.86]], 28, 10);
  K.add(clay, g, mat4(x, y, z), 0xffffff, { ao: y, aoH: h * 0.6 });
  K.add(soil, new THREE.CircleGeometry(r * 0.93, 20).rotateX(-Math.PI / 2), mat4(x, y + h * 0.93, z), 0xffffff, { uv: 12 });
}

function flowers(K, x, y, z, r, color, stem) {
  const petal = K.mat('petal', () => K.std({ color: 0xffffff, roughness: 0.5, side: THREE.DoubleSide }, { trans: 0.6, wind: 0.3, windH: 30 }));
  const lf = leafy(7, r * 2.4, 8, { leaf: 0.5 });
  const lm = K.mat('potleaf', () => K.leafMat({ wind: 0.3 }));
  K.add(lm, lf.leaves, mat4(x, y, z)); K.add(stem, lf.stems, mat4(x, y, z), 0xffffff, { cast: false });
  const bloom = K.bloomG ||= shared(merge([0, 1, 2, 3, 4].map(i => sheet(3, 2, (u, v, p) => p.set((v - 0.5) * Math.sin(u * 3.14) * 0.9, u * 0.5 + 0.1 * Math.abs(v - 0.5), u * 1.1), { color: (u, v, c) => c.setScalar(0.5 + u * 0.6) }).rotateY(i * 1.2566))));
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, d = r * Math.sqrt((i + 0.5) / 9), fy = y + r * (1.3 + K.rand(0, 1.1));
    const fx = x + Math.cos(a) * d, fz = z + Math.sin(a) * d;
    K.add(stem, tube([[x, y, z], [(x + fx) / 2, (y + fy) / 2 + 1, (z + fz) / 2], [fx, fy, fz]], 0.12, 4, 3), null, 0xffffff, { cast: false });
    K.add(petal, bloom, mat4(fx, fy, fz, K.rand(-0.5, 0.5), a, K.rand(-0.5, 0.5), r * 0.28), color);
  }
}

function mushroom(K, x, y, z, s) {
  const m = K.mat('mush', () => K.std({ color: 0xd8b48a, roughness: 0.5 }, { trans: 0.3 }));
  K.add(m, lathe([[0, 0], [1.6, 0.1], [1.7, 0.4], [1.2, 0.9], [0, 1.1]], 12), mat4(x, y, z, 0.3, 0, 0, s, s * 0.6, s));
}

function lily(K, s) {
  const m = K.mat('lily', () => K.std({ map: once('lilyTex', () => {
    const [c, g] = canvas(256); const gr = g.createRadialGradient(128, 128, 5, 128, 128, 128);
    gr.addColorStop(0, '#7d9a3a'); gr.addColorStop(0.7, '#4c7a2a'); gr.addColorStop(0.95, '#5d7f2c'); gr.addColorStop(1, '#8a4a30');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); g.strokeStyle = 'rgba(200,230,140,0.35)'; g.lineWidth = 2;
    for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * 128, 128 + Math.sin(a) * 128); g.stroke(); }
    return ctex(c);
  }), roughness: 0.35, side: THREE.DoubleSide }));
  const g = sheet(4, 32, (u, v, p) => { const a = 0.25 + v * 5.9; p.set(Math.cos(a) * s.r * 1.05 * u, 0.25 * u ** 4 + Math.sin(a * 7) * 0.06 * u, Math.sin(a) * s.r * 1.05 * u); }, { flip: true });
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / s.r / 2.1 + 0.5, pos.getZ(i) / s.r / 2.1 + 0.5);
  K.add(m, g, mat4(s.x, 0.35, s.z, 0, s.x, 0));
  if (((s.x | 0) & 1) === 0 || s.r === 5) {
    const pm = K.mat('lotus', () => K.std({ color: 0xffffff, roughness: 0.45, side: THREE.DoubleSide }, { trans: 0.7 }));
    const list = [];
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 8; i++) {
      const len = 2.6 - ring * 0.6;
      list.push(sheet(4, 2, (u, v, p) => p.set((v - 0.5) * Math.sin(Math.PI * u) * 1.3, Math.sin(u * 1.5) * len * (0.4 + ring * 0.35), u * len * (1 - ring * 0.3)), { color: (u, v, c) => c.setRGB(1, 0.95 - u * 0.45, 0.9 - u * 0.25) }).rotateY(i * 0.785 + ring * 0.4));
    }
    list.push(tint(sphG(0.5, 8, 6).translate(0, 0.5, 0), (x, y, z, a, b, c, col) => { col.setRGB(1, 0.7, 0.1); }));
    K.add(pm, merge(list), mat4(s.x + s.r * 0.55, 0.5, s.z + s.r * 0.4, 0, s.z, 0, 0.9));
  }
}

function fountain(K, s, stone) {
  const { x, z, r } = s, h = s.y1;
  const at = (g, y = 0, c) => K.add(stone, g, mat4(x, y, z), c, { ao: 0, aoH: 6 });
  at(lathe([[r + 2.5, 0], [r + 2.5, 1.2], [r + 1, 1.6], [r, 2], [r * 0.97, h - 2.5], [r + 0.8, h - 1.8], [r + 1.2, h - 0.8], [r + 0.8, h], [r - 2, h], [r - 2.4, h - 0.6], [r - 2.4, h - 4], [0, h - 4]], 48, 14));
  // carved gadroons around the basin
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; K.add(stone, sphG(1.6, 8, 6), mat4(x + Math.cos(a) * (r - 0.2), h * 0.48, z + Math.sin(a) * (r - 0.2), 0, -a, 0, 0.6, 1.5, 1.1)); }
  at(lathe([[6.5, h - 4], [6, h], [4.5, h + 2], [3.4, h + 6], [4.6, h + 9], [3, h + 12], [2.6, h + 14], [5, h + 15.5], [10, h + 18], [11.5, h + 20], [11.5, h + 21], [10.5, h + 21], [9.5, h + 19.5], [0, h + 19]], 36, 12));
  at(lathe([[2.6, h + 19], [2, h + 23], [2.8, h + 25], [1.6, h + 28], [5.5, h + 30.5], [6.4, h + 32], [5.6, h + 32], [0, h + 31]], 28, 10));
  at(lathe([[1.4, h + 31], [1, h + 34], [1.8, h + 35.5], [1.2, h + 37.5], [0.5, h + 39], [0, h + 41]], 16, 8));
  for (let i = 0; i < 4; i++) { // scrolls
    const a = i * 1.5708 + 0.785, pts = [];
    for (let j = 0; j <= 12; j++) { const t = j / 12, an = t * 7, rr = 3.2 * (1 - t * 0.7); pts.push([x + Math.cos(a) * (7 + Math.cos(an) * rr), h + 3 + Math.sin(an) * rr + 1, z + Math.sin(a) * (7 + Math.cos(an) * rr)]); }
    K.add(stone, tube(pts, t => 1.1 - t * 0.6, 20, 8));
  }
  K.water(r - 2.3, r - 2.3, x, h - 1.2, z, { color: 0x1c3a34, opacity: 0.85, scale: 2, ns: 0.5 });
  K.water(10.4, 10.4, x, h + 20.4, z, { color: 0x2a4a44, scale: 3, ns: 0.5 });
  K.water(5.6, 5.6, x, h + 31.6, z, { color: 0x2a4a44, scale: 3, ns: 0.5 });
  // falling water curtains
  const fall = K.track(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: G.uTime, uNoise: { value: noiseTex() } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv;
      void main(){ float n = texture2D(uNoise, vec2(vUv.x*3., vUv.y*.25 - uTime*.9)).g; float n2 = texture2D(uNoise, vec2(vUv.x*7.+.3, vUv.y*.5 - uTime*1.4)).b;
      float sx = abs(fract(vUv.x*28.)-.5)*2.; float strand = 1.-smoothstep(.1,.45,sx+(n-.5)*.5);
      float a = strand*(.35+.65*smoothstep(.3,.7,n*.6+n2*.6))*smoothstep(0.,.05,vUv.y);
      gl_FragColor = vec4(vec3(.9,1.,1.05)*(.5+n2*.9), a*.4*smoothstep(.35,.6,n+.1)); }`,
  }));
  const curtain = (r0, y0, r1, y1) => K.mesh(sheet(10, 48, (u, v, p) => { const a = v * 6.2832, rr = r0 + (r1 - r0) * Math.sqrt(u); p.set(Math.cos(a) * rr, y0 + (y1 - y0) * u * u, Math.sin(a) * rr); }), fall, x, 0, z, false);
  const fix = m => { const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i)); m.renderOrder = 3; };
  fix(curtain(11.4, h + 20.8, 14, h - 1.2)); fix(curtain(6.3, h + 31.9, 8.5, h + 20.4));
  // mist
  for (let i = 0; i < 6; i++) { const a = i * 1.05; const sp = K.sprite(0xffffff, 0.5, 16, x + Math.cos(a) * 13, h + 1, z + Math.sin(a) * 13, 0.25); K.onUpdate((dt, t) => { sp.material.opacity = 0.18 + 0.08 * Math.sin(t * 1.3 + i); }); }
}

function palm(K, x, z, h, bark, leafM, seed, y0 = -2) {
  const r = rng(seed + 5), lx = (r() - 0.5) * 30, lz = (r() - 0.5) * 30;
  const top = V(x + lx, h, z + lz), fs = h / 95;
  K.add(bark, tube([[x, y0, z], [x + lx * 0.2, h * 0.4, z + lz * 0.2], [x + lx * 0.6, h * 0.75, z + lz * 0.6], top], t => (5 - t * 2) * Math.max(0.7, fs) * (1 + 0.06 * Math.sin(t * 120)) + (t < 0.05 ? 3 * (1 - t * 20) : 0), 40, 10, { uvs: 14 }));
  for (let i = 0; i < 14; i++) {
    const g = blade(2, (55 + r() * 15) * fs, 30 * fs, { rise: 0.9 - (i % 3) * 0.35, droop: 0.75, fold: -0.3, seg: 8, dark: 0.5 });
    K.add(leafM, g, mat4(top.x, top.y, top.z, 0, i * 2.4, 0), 0xffffff, { cast: false });
  }
}
function treeFern(K, x, z, h, bark, leafM, seed) {
  const r = rng(seed + 50);
  const trunkTop = V(x - x * 0.15, h * 0.6, z - z * 0.15);
  K.add(bark, tube([[x, -2, z], [x + 6, h * 0.2, z - 4], [x - x * 0.05, h * 0.4, z - z * 0.05], trunkTop], t => 9 - t * 4 + (t < 0.1 ? (0.1 - t) * 60 : 0), 16, 12, { uvs: 20 }));
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + r(), end = V(trunkTop.x + Math.cos(a) * 40 - x * 0.15, h * (0.8 + r() * 0.25), trunkTop.z + Math.sin(a) * 40 - z * 0.15);
    const mid = trunkTop.clone().lerp(end, 0.5); mid.y += 8;
    K.add(bark, tube([trunkTop.clone().add(V(0, -8, 0)), mid, end], t => 4.5 - t * 3.5, 8, 7, { uvs: 16 }));
    K.add(leafM, crown(seed * 10 + i, 32, 18, 32, K.n(34), 28), mat4(end.x, end.y, end.z), 0xffffff, { cast: false });
  }
}

function conservatory(K, iron, brick, stone, ironG, woodG) {
  const W = 215, wallH = 46, top = 150;
  // perimeter dwarf wall, except the grand door at -z
  const sides = [[0, W, 0], [W, 0, Math.PI / 2], [-W, 0, Math.PI / 2], [0, -W, 0]];
  for (const [cx, cz, ry] of sides) {
    const M = (lx, y, lz = 0) => { const c = Math.cos(ry), s = Math.sin(ry); return mat4(cx + lx * c + lz * s, y, cz - lx * s + lz * c, 0, ry, 0); };
    const segs = cz < 0 ? [[-135, 160], [135, 160]] : [[0, 2 * W]];
    for (const [o, len] of segs) {
      K.add(brick, boxG(len, wallH, 8), M(o, wallH / 2), 0xffffff, { uv: 40, cast: false });
      K.add(stone, boxG(len, 4, 12), M(o, wallH + 2), 0xffffff, { uv: 30, cast: false });
    }
    for (let i = -8; i <= 8; i++) {
      const lx = (i * W) / 8; if (cz < 0 && Math.abs(lx) < 55) continue;
      const big = i % 4 === 0;
      K.add(iron, boxG(big ? 5 : 2, top - wallH, big ? 5 : 2), M(lx, (top + wallH) / 2), 0xffffff, { cast: false });
      if (i < 8 && !(cz < 0 && Math.abs(lx + 13) < 60)) { // arched tracery
        const sp = W / 8, pts = []; for (let j = 0; j <= 8; j++) { const a = (j / 8) * Math.PI; pts.push(V(lx + sp / 2 - Math.cos(a) * sp / 2, top - 22 + Math.sin(a) * 14, 0).applyMatrix4(M(0, 0))); }
        K.add(iron, tube(pts, 0.8, 10, 4), null, 0xffffff, { cast: false });
      }
    }
    for (const y of [wallH + 40, top - 24, top]) K.add(iron, boxG(2 * W, 2.5, 3), M(0, y), 0xffffff, { cast: false });
  }
  // dome ribs and rings
  const R = W * 1.02, domeH = 150;
  const domeP = (a, t) => { const e = t * Math.PI * 0.5; return V(Math.cos(a) * R * Math.cos(e), top + Math.sin(e) * domeH, Math.sin(a) * R * Math.cos(e)); };
  for (let i = 0; i < 32; i++) { const a = (i / 32) * 6.2832, pts = []; for (let j = 0; j <= 10; j++) pts.push(domeP(a, (j / 10) * 0.93)); K.add(iron, tube(pts, i % 4 ? 1.1 : 2.6, 14, 4), null, 0xffffff, { cast: false }); }
  for (let j = 0; j <= 6; j++) { const t = j / 6.5, rr = R * Math.cos(t * 1.5708); K.add(iron, new THREE.TorusGeometry(rr, j ? 1.2 : 4, 4, 64).rotateX(Math.PI / 2), mat4(0, top + Math.sin(t * 1.5708) * domeH, 0), 0xffffff, { cast: false }); }
  // gallery ring
  K.add(iron, new THREE.TorusGeometry(150, 2, 4, 64).rotateX(Math.PI / 2), mat4(0, 175, 0), 0xffffff, { cast: false });
  for (let i = 0; i < 8; i++) { // fluted columns
    const a = (i / 8) * 6.2832 + 0.39, x = Math.cos(a) * 165, z = Math.sin(a) * 165;
    K.add(ironG, lathe([[7, 0], [7, 6], [5, 8], [5.5, 10], [4, 13], [3.4, 150], [4.5, 152], [4, 155], [7, 162], [8, 166], [0, 166]], 16, 20), mat4(x, 0, z));
  }
  K.add(ironG, new THREE.TorusGeometry(165, 2.5, 6, 64).rotateX(Math.PI / 2), mat4(0, 166, 0), 0xffffff, { cast: false });

  // The arched garden door behind the fountain: the way onward.
  const dz = -128;
  const facade = new THREE.Shape(); facade.moveTo(-60, 0); facade.lineTo(60, 0); facade.lineTo(60, 70); facade.lineTo(0, 100); facade.lineTo(-60, 70); facade.closePath();
  const hole = new THREE.Path(); hole.moveTo(-16, 0); hole.lineTo(-16, 34); hole.absarc(0, 34, 16, Math.PI, 0, true); hole.lineTo(16, 0); hole.closePath(); facade.holes.push(hole);
  const rose = new THREE.Path(); rose.absarc(-38, 52, 8, 0, 6.2832, false); facade.holes.push(rose);
  const rose2 = new THREE.Path(); rose2.absarc(38, 52, 8, 0, 6.2832, false); facade.holes.push(rose2);
  K.add(brick, new THREE.ExtrudeGeometry(facade, { depth: 8, bevelEnabled: false, curveSegments: 20 }), mat4(0, 0, dz - 8), 0xffffff, { uv: 30 });
  const arch = []; for (let j = 0; j <= 16; j++) { const a = (j / 16) * Math.PI; arch.push([Math.cos(a) * 18.5, 34 + Math.sin(a) * 18.5, 0]); }
  K.add(stone, tube(arch, 3, 20, 4), mat4(0, 0, dz + 0.5));
  K.add(stone, rbox(6, 8, 6, 0.5), mat4(0, 54, dz + 1.5));
  for (const s of [-1, 1]) {
    K.add(stone, rbox(6, 34, 6, 0.5), mat4(s * 19, 17, dz + 0.5), 0xffffff, { uv: 16 });
    K.add(stone, rbox(9, 3, 9, 0.5), mat4(s * 19, 34, dz + 0.5)); K.add(stone, rbox(9, 4, 9, 0.5), mat4(s * 19, 2, dz + 0.5));
    K.add(stone, new THREE.TorusGeometry(9, 1.6, 6, 32), mat4(s * 38, 52, dz + 0.5));
    K.add(stone, rbox(70, 4, 12, 0.5), mat4(s * 31, 86, dz - 4, 0, 0, -s * 0.4636), 0xffffff, { uv: 16 });
    // open door leaves
    const M = (lx, y) => new THREE.Matrix4().makeTranslation(s * 16, 0, dz - 6).multiply(new THREE.Matrix4().makeRotationY(s * 1.9)).multiply(new THREE.Matrix4().makeTranslation(-s * lx, y, 0));
    K.add(woodG, boxG(15, 12, 1.5), M(7.5, 6), 0xffffff, { uv: 20 });
    for (const lx of [0.8, 7.5, 14.2]) K.add(woodG, boxG(1.6, 34, 1.5), M(lx, 17));
    for (const y of [12, 20, 27, 33.5]) K.add(woodG, boxG(15, 1.4, 1.5), M(7.5, y));
  }
  for (let i = 1; i < 6; i++) { const a = (i / 6) * Math.PI; K.add(woodG, boxG(16, 0.9, 1), mat4(Math.cos(a) * 8, 34 + Math.sin(a) * 8, dz - 4, 0, 0, a)); }
  for (let i = 0; i < 40; i++) { // ivy over the facade
    const s = i % 2 ? 1 : -1, x = s * K.rand(24, 62), y = K.rand(4, 70) * (Math.abs(x) > 44 ? 1 : 0.6);
    if (Math.hypot(Math.abs(x) - 38, y - 52) < 13) continue;
    K.add(K.mat('ivy', () => K.leafMat({ wind: 0.2, trans: 0.4, fade: 0.1 })), crown(900 + i, 9, 9, 3, 7, 13), mat4(x, y, dz + 2), 0xffffff, { cast: false });
  }
  // warm daylight beyond the door
  const beyond = K.mesh(new THREE.PlaneGeometry(150, 90), K.glow(0xfff0d0, 1.5, { fog: false }), 0, 40, dz - 70, false);
  for (let i = 0; i < 8; i++) K.add(K.mats.ivy, crown(700 + i, 16, 14, 8, 14, 18), mat4((i % 2 ? 1 : -1) * (22 + (i >> 1) * 14), 10 + (i >> 1) * 9, dz - 40 - (i >> 1) * 6), 0xffffff, { cast: false });
  beyond.receiveShadow = false;
  K.add(stone, boxG(30, 1, 60), mat4(0, 0, dz - 20), 0xffffff, { uv: 16, cast: false });
  // glass skin: faint reflective sheen
  const glass = K.track(new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.08, metalness: 1, transparent: true, opacity: 0.12, side: THREE.BackSide, depthWrite: false, envMapIntensity: 2 }));
  const dome = K.mesh(new THREE.SphereGeometry(R, 32, 12, 0, 6.2832, 0, 1.5708), glass, 0, top, 0, false); dome.scale.y = domeH / R;
}

function butterflies(K) {
  const map = once('bfly', () => {
    const [c, g] = canvas(128); g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(0, 60); g.bezierCurveTo(40, -10, 130, 0, 120, 40); g.bezierCurveTo(115, 60, 80, 64, 70, 66); g.bezierCurveTo(110, 80, 90, 128, 50, 118); g.bezierCurveTo(25, 110, 10, 80, 0, 70); g.fill();
    g.globalCompositeOperation = 'source-atop'; g.lineWidth = 16; g.strokeStyle = '#222'; g.stroke();
    g.fillStyle = '#333'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(60 + i * 10, 30 + (i % 2) * 50, 4, 0, 7); g.fill(); }
    return ctex(c);
  });
  const wing = new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2).translate(0.9, 0, 0);
  [0xffb030, 0x5090ff, 0xfff4e0, 0xff7030].forEach((c, i) => {
    const m = K.std({ map, color: c, alphaTest: 0.5, side: THREE.DoubleSide, emissive: c, emissiveMap: map, emissiveIntensity: 0.3, roughness: 0.6 });
    const g = new THREE.Group(), a = new THREE.Mesh(wing, m), b = new THREE.Mesh(wing, m); b.scale.x = -1; g.add(a, b); K.scene.add(g);
    K.onUpdate((dt, t) => {
      const u = t * 0.25 + i * 1.7;
      g.position.set(Math.sin(u) * 50 + Math.sin(u * 2.3) * 10 - 10, 12 + Math.sin(u * 3.1) * 5 + i * 2, Math.cos(u * 0.8) * 45 + Math.cos(u * 1.9) * 8);
      g.rotation.y = Math.atan2(Math.cos(u) * 50, -Math.sin(u * 0.8) * 36);
      const f = Math.sin(t * 16 + i) * 0.9 + 0.3; a.rotation.z = f; b.rotation.z = -f;
    });
  });
}
