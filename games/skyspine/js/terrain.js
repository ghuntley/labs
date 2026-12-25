import * as T from '../vendor/three.module.min.js';
import { CHUNK, chunk, sector, origin, stream, rise, place, track, smooth } from './course.js';
import { Batch, surface, instances, paint, group, windowPool } from './geometry.js';
import { granite, groundMap, timber, gateMap } from './materials.js';

function firGeometry() {
  const b = new Batch().box(0x523526, 0, 0.19, 0, 0.041, 0.38, 0.041), rand = stream(0, 713);
  // Folded boughs with dark undersides and sunlit tips. Share a single
  // indexed silhouette across the forest; vary its size, azimuth and tint.
  for (let j = 0; j < 6; ++j) {
    const y = 0.12 + j * 0.127, radius = 0.236 - j * 0.029;
    const top = b.vertex({ x: 0, y: y + 0.42 - 0.027 * j, z: 0 }, j === 5 ? 0x91b855 : 0x143727);
    for (let i = 0; i < 12; i++) {
      const a = j * 2.4 + i * Math.PI / 6, r = radius * (i % 2 ? 0.46 : 0.85 + rand() * 0.27);
      b.vertex({ x: Math.sin(a) * r, y: y + (i % 2 ? 0.13 : rand() * 0.072), z: Math.cos(a) * r },
        i % 2 ? 0x10392b : j > 3 ? 0x649b45 : rand() > 0.5 ? 0x287246 : 0x447d3a);
      b.idx.push(top, top + 1 + i, top + 1 + (i + 1) % 12);
    }
  }
  return b.geometry();
}

// Orient a piece of joinery in the sloping trail frame. Weathering, end
// grain and steel straps are shared; the board edges and gaps are physical.
function joinery(c, base, boards, posts, signs) {
  const rand = stream(c.id, 328), { lip } = c;
  function beam(batch, s, x, h, color, w, y, d, slant = 0) {
    const p = place(s, x, h, base), ground = track(s);
    if (!slant) batch.box(color, p.x, p.y, p.z, w, y, d, [Math.atan(ground.grade), -ground.yaw, 0, 'YXZ']);
    if (slant) {
      // Rotate just the marking in the plane of the ramp.
      const a = new T.Quaternion().setFromEuler(new T.Euler(Math.atan(ground.grade), -ground.yaw, 0, 'YXZ'));
      a.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), slant));
      batch.box(color, p.x, p.y, p.z, w, y, d, a);
    }
  }
  if (c.wood) {
    for (let s = c.bridge + 0.125; s < lip; s += 0.25) {
      const slope = track(s).grade;
      beam(boards, s, 0, -0.075, [0xffffff, 0xdacabc, 0xe8dfcc][Math.floor(rand() * 3)],
        2.78 + rand() * 0.06, 0.14, 0.245 * Math.hypot(1, slope));
      if (s % 1 !== 0.125) continue;
      for (const dir of [-1, 1]) {
        beam(boards, s + 0.375, dir * 0.99, -0.27, 0x9c826b, 0.21, 0.32, 1.33);
        if (Math.floor(s) % 4) continue;
        const a = place(s, dir * 1.03, -0.2, base);
        posts.box(0x49362b, a.x, a.y - 3.4, a.z, 0.2, 7, 0.2);
        posts.box(0x525d63, a.x, a.y - 0.38, a.z, 0.24, 0.4, 0.24);
        posts.box(0x76503a, a.x, a.y - 1.56, a.z, 0.14, 3.3, 0.15, [0.57, -track(s).yaw, 0, 'YXZ']);
      }
      beam(boards, s, 0, -0.29, 0xb5a18b, 2.7, 0.19, 0.19);
    }
  }
  for (const dir of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      beam(posts, lip - 1.4 - j * 1.65, dir * 0.51, 0.036, j === 1 ? 0xff501b : 0xfff5cf, 1.26, 0.024, 0.29, dir * -0.53);
    }
  }
  beam(posts, lip - 0.24, 0, 0.034, 0xff3714, 2.75, 0.035, 0.29);
  for (const dist of [0, 20, 40, 60]) {
    const s = lip + dist, p = track(s);
    for (const dir of [-1, 1]) {
      const a = place(s, dir * (p.width + (dist ? 0.32 : 0.055)), -0.16, base);
      const h = dist ? 1.25 : 2.24;
      posts.box(0x26313a, a.x, a.y + h / 2, a.z, 0.071, h, 0.071);
      for (let j = 0; j < 4; j++) posts.box(j % 2 ? 0xff3615 : 0xfff7dc, a.x, a.y + h - j * 0.2, a.z, 0.1, 0.2, 0.1);
      if (!dist || dir > 0) {
        const v = 1 - dist / 80;
        for (const [u, dy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          const x = u * 0.91 - 0.455 + dir * 0.41;
          signs.vertex({ x: a.x + x * p.rightX, y: a.y + h - 0.37 + dy * 0.455, z: a.z + x * p.rightZ }, 0xffffff, u, v - (1 - dy) * 0.25);
        }
        const k = signs.xyz.length / 3;
        signs.quad(k - 4, k - 3, k - 2, k - 1);
      }
    }
  }
  // A pair of tall, striped checkpoint pennants every kilometre.
  if (c.id % 8 === 0 && c.id > 0) for (const dir of [-1, 1]) {
    const a = place(c.start, dir * 1.98, 0, base);
    posts.box(0x17202a, a.x, a.y + 2, a.z, 0.12, 4.5, 0.12);
    posts.box(0xd3ff29, a.x + dir * 0.36, a.y + 2.9, a.z, 0.71, 2.7, 0.055);
    for (let j = 0; j < 4; j++) posts.box(0x17202a, a.x + dir * 0.36, a.y + 2.1 + j * 0.45, a.z, 0.76, 0.21, 0.066, [0, 0, dir * 0.36]);
  }
}

function scenery(c, base, parts) {
  const { start } = c, end = start + CHUNK, rand = stream(c.id, 783);
  const turf = new Batch(), trail = new Batch(), cliff = new Batch(), herbs = new Batch();
  const posts = new Batch(), boards = new Batch(), signs = new Batch();
  const trees = [], rubble = [], faces = [];
  const color = new T.Color();
  // Use exactly the same local cross section at BOTH copies of a seam.
  // All UVs wrap at integral periods, never pass huge UVs to the GPU.
  for (let s = start; s <= end; s++) {
    const p = track(s), w = p.width, v = s - start;
    if (p.gap || p.timber && s !== c.bridge && s !== c.lip) continue;
    const connect = s > start && !(c.wood && s === c.lip) && !(c.gap && s === c.lip + c.gap);
    const land = (u, h = 0) => ({ x: p.x + p.rightX * u, y: p.y - base.y + rise(p, u) + h, z: p.z - base.z + p.rightZ * u });
    const shade = 0.94 + 0.074 * Math.cos(s * 0.45) + 0.05 * Math.sin(s * 0.251);
    for (let i = 0; i <= 8; ++i) {
      const u = (i - 4) / 4, b = shade * (1.15 - 0.23 * u * u + 0.058 * Math.cos(12.56 * u + s));
      const k = trail.vertex(land(w * u), color.setRGB(b, b, b), i / 8, v * 0.288);
      if (i && connect) trail.quad(k - 10, k - 9, k, k - 1);
    }
    for (const dir of [-1, 1]) {
      const edge = Math.max(w + 0.28, p.edge + dir * 0.36 * Math.sin(s * 0.13));
      const offsets = [w, w + 0.13, w + (edge - w) * 0.42, edge, edge + 1.2];
      for (let i = 0; i < offsets.length; ++i) {
        const u = offsets[i] * dir;
        const point = land(u, i === 4 ? -0.62 + 0.17 * Math.sin(s * 0.84) : 0);
        const b = (0.95 + Math.cos(s * 2.7 + u) * 0.084 + 0.129 * Math.sin(s * 0.23 + u * 0.3)) * (1 - i * 0.079);
        color.setRGB(b * 0.85, b, b * 0.69);
        if (i === 0) color.setHex(0xc8a366);
        const k = turf.vertex(point, color, u / 4, v * 0.248);
        if (i && connect) turf.quad(k - 11, k - 10, k, k - 1);
        if (i !== 4) continue;
        for (let j = 0; j < 5; j++) {
          const reach = j * (1.37 + 0.41 * Math.sin(s * 0.35 + j)), y = [0, 2.4, 8, 27, 94][j];
          const at = { x: point.x + p.rightX * dir * reach, z: point.z + p.rightZ * dir * reach,
            y: point.y - y + (j ? Math.sin(j + s * 0.74) : 0) };
          const ix = cliff.vertex(at, [0x8c9b55, 0xfff6e5, 0xc5cad3, 0x8694ab, 0x667e97][j], v * 0.2, -y / 9);
          if (j && connect) cliff.quad(ix - 11, ix - 10, ix, ix - 1);
        }
      }
      if (s === end || p.timber) continue;
      if (s % 3 === 0) faces.push({ p: land(dir * edge, -8.6), angle: [rand() * 0.18, -p.yaw, dir * 0.14], scale: [3.2, 9.1, 3.1] });
      if (c.wall && dir < 0 && v >= 2 && v <= 37) {
        const height = 1 + (6 + rand() * 7) * smooth(2, 7, v) * smooth(37, 30, v);
        faces.push({ p: land(-4.84 - rand() * 0.58, height * 0.31), angle: [rand() * 0.25, -p.yaw, 0.085], scale: [3.3, height, 2.8] });
      } else if (rand() < (dir > 0 ? 0.71 : 0.33)) {
        const d = 0.4 + rand() * 2.1, u = (edge + d) * dir, size = 2.2 + rand() * 6.4;
        const at = land(u, -d * 0.91 - 0.7);
        trees.push({ p: at, angle: [0.04, rand() * 5, 0.06], scale: [size, size, size], color: rand() < 0.5 ? 0xb6d6cf : 0xffffff });
      }
      if (v % 23 === 8) {
        const a = land(dir * (w + 0.41));
        posts.box(0x242a31, a.x, a.y + 0.39, a.z, 0.06, 0.91, 0.06);
        posts.box(0xff4525, a.x, a.y + 0.75, a.z, 0.083, 0.37, 0.083);
        posts.box(0xfff9d2, a.x, a.y + 0.77, a.z, 0.09, 0.105, 0.09);
        const k = posts.vertex({ ...a, y: a.y + 0.9 }, 0xf53514);
        posts.vertex({ ...a, y: a.y + 0.61 }, 0xff6020);
        posts.vertex({ x: a.x + dir * 0.52, y: a.y + 0.73, z: a.z - 0.16 }, 0xff3c15);
        posts.idx.push(k, k + 1, k + 2);
      }
      for (let j = 0; j < 3; j++) {
        const u = dir * (w * 0.61 + rand() ** 2 * 2.6), size = (0.022 + 0.17 * rand() ** 3) * (Math.abs(u) > w + 0.16 ? 1.3 : 0.43);
        rubble.push({ p: land(u, -0.012), angle: [rand(), rand(), rand()], scale: [size, size * 0.65, size * 1.3], color: j % 2 ? 0xddd3b7 : 0x97846b });
      }
      for (let j = 0; j < 16; ++j) {
        const u = dir * (w + rand() ** 1.42 * (edge - w)), at = land(u, -0.063);
        at.z -= rand() * 0.43; at.y -= (p.z - base.z + p.rightZ * u - at.z) * 0.33;
        const h = 0.085 + rand() * 0.22, k = herbs.vertex(at, 0x34541a);
        at.x += 0.027; at.z += 0.021;
        herbs.vertex(at, 0x70932c);
        at.x += rand() * 0.14 - 0.07; at.y += h;
        herbs.vertex(at, j % 3 === 0 ? 0xd2d55a : 0x9fc13c);
        herbs.idx.push(k, k + 1, k + 2);
        if (rand() < 0.11 && Math.abs(u) > w + 0.32) {
          const bloom = rand() < 0.72 ? 0xfff9e3 : 0xffbd16;
          const n = herbs.vertex(at, bloom);
          herbs.vertex({ x: at.x + 0.069, y: at.y, z: at.z }, bloom);
          herbs.vertex({ x: at.x + 0.033, y: at.y + 0.059, z: at.z - 0.023 }, bloom);
          herbs.idx.push(n, n + 1, n + 2);
        }
      }
    }
  }
  // Close the cut ends, never draw an invisible dirt strip over the canyon.
  const cuts = c.wood ? [c.bridge] : [];
  if (c.gap) cuts.push(c.lip + c.gap);
  if (!!c.wood !== !!c.gap) cuts.push(c.lip);
  for (const s of cuts) {
    const p = track(s);
    faces.push({ p: place(s, 0, -6.9, base), angle: [0, -p.yaw, 0], scale: [p.edge + 0.6, 7, 1.4] });
  }
  for (const [s, x] of c.rocks) faces.push({ p: place(s, x, 0.11, base), scale: [0.36, 0.45, 0.41], angle: [0.46, x, 0.26] });
  joinery(c, base, boards, posts, signs);
  for (const [key, data] of Object.entries({ trail, turf, cliff, herbs, posts, boards, signs, trees, rubble, faces })) parts[key].fill(data);
}

export function terrain(scene) {
  const pine = firGeometry(), stone = new T.DodecahedronGeometry(1), pebble = new T.OctahedronGeometry(1);
  const plain = paint(), grass = paint(groundMap(true)), dirt = paint(groundMap(false)), wood = paint(timber());
  const gate = new T.MeshBasicMaterial({ map: gateMap(), side: T.DoubleSide });
  const slate = granite(), rock = new T.MeshLambertMaterial(), chalk = new T.MeshLambertMaterial({ map: slate });
  const cliffs = paint(slate);
  const pool = windowPool(1, 3, () => {
    const parent = group(scene), close = group(parent);
    const parts = {
      trail: surface(parent, dirt), turf: surface(parent, grass), cliff: surface(parent, cliffs),
      posts: surface(parent, plain, true), boards: surface(parent, wood, true), signs: surface(parent, gate),
      trees: instances(parent, pine, plain, CHUNK * 2), faces: instances(parent, stone, chalk, CHUNK + 4),
      rubble: instances(close, pebble, rock, CHUNK * 6), herbs: surface(close, plain),
    };
    parts.turf.receiveShadow = parts.trail.receiveShadow = parts.herbs.receiveShadow = true;
    let anchor;
    return {
      fill(id) { anchor = origin(id); scenery(chunk(id), anchor, parts); },
      update(id, s, base, rear) {
        const ds = id * CHUNK - s;
        parent.position.set(0, anchor.y - base.y, anchor.z - base.z);
        parent.visible = ds >= -CHUNK - (rear ? 70 : 10) && ds < 344;
        close.visible = ds < 44 && ds > -CHUNK - 7;
        parts.trees.visible = ds < 165;
        parts.faces.visible = ds < 185;
        parts.signs.visible = ds < 110;
        parts.trees.castShadow = parts.faces.castShadow = close.visible;
      },
    };
  });
  return (s, base, rear) => pool(sector(s), s, base, rear);
}
