import * as T from '../vendor/three.module.min.js';
import { clamp, random, rise, place, rocks, track, smooth, LENGTH } from './course.js';
import { Batch, mesh, instances, texture, paint, group } from './geometry.js';

function groundMap(rand, grass) {
  return texture(512, 512, (c, w, h) => {
    c.fillStyle = grass ? '#79a842' : '#dfa86d'; c.fillRect(0, 0, w, h);
    // Tileable moss, aggregate and grit. Darker twin grooves on the packed line.
    for (let j = 0; j < 1100; ++j) {
      const x = rand() * w, y = rand() * h, r = 6 + rand() * 32;
      const ink = rand() < 0.5 ? (grass ? '9,72,24' : '118,57,13') : '255,246,187';
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${ink},0.17)`); g.addColorStop(1, `rgba(${ink},0)`);
      c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, r * 2);
    }
    if (!grass) {
      const g = c.createLinearGradient(0, 0, w, 0);
      for (const [off, a] of [[0, 0.49], [0.22, 0.02], [0.39, 0.21], [0.47, 0], [0.58, 0.22], [0.66, 0], [1, 0.54]]) {
        g.addColorStop(off, `rgba(93,41,10,${a})`);
      }
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }
    for (let j = 0; j < 34000; ++j) {
      const x = rand() * w, y = rand() * h, r = rand() ** 4;
      const dark = rand() < 0.52;
      c.fillStyle = dark ? (grass ? '#143e275c' : '#642c103b') : '#fff6bd55';
      if (grass) {
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + 1.6, y); c.lineTo(x + r * 7 - 2, y - 6); c.fill();
      } else {
        const size = 0.6 + r * (0.8 + Math.abs(x - 256) / 85);
        if (size > 2) { c.fillStyle = '#75390e80'; c.fillRect(x, y + 1, size, size); c.fillStyle = '#ffe4acbf'; }
        c.fillRect(x, y, size * 1.45, size);
      }
    }
    const im = c.getImageData(0, 0, w, h);
    for (let i = 0; i < im.data.length; i += 4) {
      const grit = (rand() - 0.5) * (grass ? 65 : 43);
      for (let k = i; k < i + 3; ++k) im.data[k] += grit;
    }
    c.putImageData(im, 0, 0);
  });
}

function firGeometry() {
  const b = new Batch().tube(0x5c3c28, [0, 0, 0], [0, 0.38, 0], 0.026, 0.018, 4);
  for (let j = 0; j < 4; ++j) {
    const r = 0.249 - j * 0.04;
    const cone = new T.ConeGeometry(r, 0.49 - 0.035 * j, 10, 1, true);
    const a = cone.attributes.position;
    for (let i = 0; i < a.count; i++) {
      if (a.getY(i) < 0 && i % 2 === 0) a.setXYZ(i, a.getX(i) * 0.68, a.getY(i) + 0.058, a.getZ(i) * 0.68);
    }
    b.part(cone, [0x123d31, 0x1a5036, 0x1c5737, 0x276739, 0x347138][j], 0, 0.38 + j * 0.146, 0, 1, 1, 1, [0, j * 2.34, 0]);
  }
  return b.geometry();
}

function scenery(parent, start, end, materials, rand) {
  const { chalk, plain, pine, stone, grass, dirt } = materials;
  const turf = new Batch(), trail = new Batch(), herbs = new Batch(), posts = new Batch();
  const trees = [], rubble = [], cliffs = [];
  const color = new T.Color();
  // Shared edge samples keep the narrow dirt ribbon welded to the ledges.
  for (let s = start; s <= end; s++) {
    const p = track(s), w = p.width;
    const land = (u, h = 0) => ({ x: p.x + p.rightX * u, y: p.y + rise(p, u) + h, z: p.z + p.rightZ * u });
    const shade = 0.89 + 0.074 * Math.cos(s * 0.45) + 0.05 * Math.sin(s * 0.251);
    for (let i = 0; i <= 8; ++i) {
      const u = (i - 4) / 4;
      const b = shade * (1.16 - 0.28 * u * u + 0.05 * Math.cos(12.56 * u + s));
      const k = trail.vertex(land(w * u), color.setRGB(b, b, b), i / 8, s / 3.5);
      if (i && s > start) trail.quad(k - 10, k - 9, k, k - 1);
    }
    for (const dir of [-1, 1]) {
      const cliff = dir === -1 || s > 320 && s < 810;
      const edge = Math.max(w + 0.82, p.edge + (dir < 0 ? Math.sin(s * 0.13) * 0.6 : 0.75));
      const offsets = [w, w + 0.2, w + 0.55, (w + 0.55 + edge) / 2, edge, edge + 1.6, edge + 6, edge + 12];
      for (let i = 0; i < offsets.length; ++i) {
        const u = offsets[i] * dir;
        const point = land(u);
        if (i >= 5) point.y = p.y + rise(p, dir * edge) - (cliff ? [1.8, 14, 54] : [1.1, 4.8, 15])[i - 5] + Math.sin(s * 0.84);
        const b = (0.88 + Math.cos(s * 2.7 + u) * 0.076 + 0.069 * Math.sin(s * 0.23 + u * 0.3)) * (1 - i * 0.059);
        color.setRGB(b * 0.86, b, b * 0.68);
        if (i === 0) color.setHex(0xc89d61);
        if (cliff && i > 4) color.setHex(0x868574);
        const k = turf.vertex(point, color, u / 4, s / 4);
        if (i && s > start) turf.quad(k - 17, k - 16, k, k - 1);
      }
      if (s === end) continue;
      if (cliff && s % 2 === 0) {
        const at = land(dir * (edge - 0.22));
        at.y -= 8.9 + rand() * 1.8;
        cliffs.push({ p: at, angle: [rand() * 0.11, -p.yaw, dir * 0.14], scale: [2.5 + rand(), 9.3, 2.6] });
      }
      if (!cliff || rand() < 0.29) {
        for (let j = 0; j < (cliff ? 1 : 2); ++j) {
          const d = 0.2 + rand() * (cliff ? 2.8 : 9), u = (edge + d) * dir, at = land(u);
          at.y = p.y + rise(p, dir * edge) - d * (cliff ? 1.72 : 0.9) - 1;
          const size = (2.6 + rand() * 7.1) * smooth(-1, 4, d);
          trees.push({ p: at, angle: [0.04, rand() * 5, 0.06], scale: [size, size, size], color: rand() < 0.5 ? 0xd1dfdb : 0xffffff });
        }
      }
      // An abrupt wall on the left of the chute, broken into tilted strata.
      if (dir < 0 && s >= 343 && s <= 506) {
        const height = 1 + (6 + rand() * 6) * smooth(343, 355, s) * smooth(506, 492, s);
        cliffs.push({ p: land(-4.65 - rand() * 0.55, height * 0.31), angle: [rand() * 0.28, -p.yaw, 0.11], scale: [3.2, height, 2.9] });
        for (let j = 0; j < 3; ++j) {
          const u = -3.02 - rand() * 0.43, size = 0.6 + rand() * 0.7;
          cliffs.push({ p: land(u, j * height * 0.24 + 0.4), angle: [rand(), -p.yaw + rand(), rand() * 0.4], scale: [size, size * 1.26, size * 1.37] });
        }
      }
      for (let j = 0; j < 4; j++) {
        const u = dir * (w * 0.64 + rand() ** 2 * 2.65);
        const size = (0.018 + 0.144 * rand() ** 3) * (Math.abs(u) > w + 0.16 ? 1.2 : 0.47);
        rubble.push({ p: place(s + rand(), u, -0.018), angle: [rand(), rand(), rand()], scale: [size, size * 0.65, size * 1.3], color: j % 2 ? 0xddd3b7 : 0x97846b });
      }
      for (let j = 0; j < 26; ++j) {
        const u = dir * (w + rand() ** 1.42 * (edge - w));
        const at = place(s + rand(), u, -0.066);
        const h = 0.056 + rand() * 0.19, reach = 0.012 + rand() * 0.024;
        const k = herbs.vertex(at, 0x34541a);
        at.x += reach; at.z += reach * 0.7;
        herbs.vertex(at, 0x70932c);
        at.x += rand() * 0.14 - 0.07; at.y += h;
        herbs.vertex(at, j % 3 === 0 ? 0xd2d55a : 0x9fc13c);
        herbs.idx.push(k, k + 1, k + 2);
        if (rand() < 0.067 && Math.abs(u) > w + 0.35) {
          const bloom = rand() < 0.72 ? 0xfff9e3 : 0xffbd16;
          for (let n = 0; n < 4; n++) {
            at.x += rand() * 0.2 - 0.09; at.z += rand() * 0.09;
            const v = herbs.vertex(at, bloom);
            herbs.vertex({ x: at.x + 0.065, y: at.y, z: at.z }, bloom);
            herbs.vertex({ x: at.x + 0.033, y: at.y + 0.055, z: at.z - 0.015 }, bloom);
            herbs.idx.push(v, v + 1, v + 2);
          }
        }
      }
      if (s > 0 && (s % 65 === 0 || (Math.abs(p.bank) > 0.58 && dir * p.bank < 0 && s % 7 === 0))) {
        const a = land(dir * (w + 0.42));
        posts.box(0x242a31, a.x, a.y + 0.39, a.z, 0.06, 0.91, 0.06);
        posts.box(0xff5225, a.x, a.y + 0.75, a.z, 0.083, 0.27, 0.083);
        posts.box(0xfff9c2, a.x, a.y + 0.77, a.z, 0.09, 0.075, 0.09);
      }
    }
  }
  const near = group(parent);
  const ground = [trail.build(parent, dirt), turf.build(parent, grass)];
  ground.forEach(m => { m.receiveShadow = true; m.layers.enable(1); });
  herbs.build(near, plain).receiveShadow = true;
  if (posts.idx.length) posts.build(parent, plain, true);
  instances(near, materials.grit, materials.rock, rubble);
  const forest = instances(parent, pine, plain, trees);
  const face = instances(parent, stone, chalk, cliffs);
  return { near, forest, face };
}

function finish(scene, mat) {
  const gate = group(scene);
  gate.position.copy(track(LENGTH));
  const b = new Batch();
  for (const dir of [-1, 1]) {
    b.box(0x111e29, dir * 2.43, 2, 0, 0.52, 5, 0.6);
    for (let i = 0; i < 4; i++) b.box(0xd3ff0f, dir * 2.43, 0.55 + i * 0.38, 0, 0.525, 0.17, 0.61, [0, 0, -0.27]);
  }
  b.box(0x121a28, 0, 4.1, 0, 5.4, 1, 0.6);
  b.build(gate, mat, true);
  const flag = texture(1024, 192, (c, w, h) => {
    c.fillStyle = '#d0ff25'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#101725'; c.font = 'italic 1000 161px sans-serif'; c.textAlign = 'center'; c.fillText('FINISH', w / 2, 155);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; ++j) if ((j + i) % 2) {
      c.fillRect(i * 48, j * 48, 48, 48); c.fillRect(w - (4 - i) * 48, j * 48, 48, 48);
    }
  });
  mesh(gate, new T.PlaneGeometry(5.4, 1), new T.MeshBasicMaterial({ map: flag })).position.set(0, 4.1, 0.31);
}

export function terrain(scene) {
  const rand = random(8), plain = paint();
  const stone = new T.DodecahedronGeometry(1);
  const limestone = texture(512, 512, (ctx, size) => {
    ctx.fillStyle = '#e2d9c1'; ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 14000; i++) {
      const x = rand() * size, y = rand() * size, r = 1 + 26 * rand() ** 6;
      ctx.fillStyle = i % 2 ? '#76665042' : '#fffcec88';
      ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y - r * rand());
      ctx.lineTo(x + r * 0.33, y + r * 0.32); ctx.fill();
    }
    const im = ctx.getImageData(0, 0, size, size);
    for (let i = 0; i < im.data.length; i += 4) {
      const grit = (rand() - 0.5) * 47;
      for (let j = 0; j < 3; ++j) im.data[i + j] += grit;
    }
    ctx.putImageData(im, 0, 0);
  });
  limestone.repeat.set(4, 6);
  const materials = { stone, pine: firGeometry(), plain, grit: new T.OctahedronGeometry(1),
    rock: new T.MeshLambertMaterial(), chalk: new T.MeshLambertMaterial({ map: limestone, flatShading: true }),
    grass: paint(groundMap(rand, true)), dirt: paint(groundMap(rand, false)) };
  const chunks = [];
  for (let s = -16; s < LENGTH + 32; s += 64) {
    const parent = group(scene);
    chunks.push({ s, parent, ...scenery(parent, s, s + 64, materials, rand) });
  }
  instances(scene, stone, materials.rock, rocks.map(([s, x]) => ({ p: place(s, x, 0.11), scale: [0.31, 0.38, 0.34], angle: [0.46, x, 0.26], color: 0x928b7d })), true);
  finish(scene, plain);
  return s => {
    for (const part of chunks) {
      part.parent.visible = part.s >= s - 100 && part.s < s + 227;
      const close = part.s < s + 40 && part.s > s - 80;
      part.near.visible = close;
      part.forest.castShadow = close;
      part.forest.visible = part.s < s + 173;
      if (part.face) part.face.castShadow = close;
    }
  };
}
