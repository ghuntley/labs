import * as T from '../vendor/three.module.min.js';
import { random, smooth } from './course.js';
import { Batch, group, mesh, paint, texture } from './geometry.js';

// Billows and a high blue zenith baked once, not a noise shader on every pixel.
function atmosphere(scene, rand) {
  const field = Float32Array.from({ length: 65536 }, rand);
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
    const row = k => field[(i & 255) + (k & 255) * 256] * (1 - u) + field[((i + 1) & 255) + (k & 255) * 256] * u;
    return row(j) * (1 - v) + row(j + 1) * v;
  }
  const sky = texture(2048, 1024, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 100, 0, 570);
    for (const [at, c] of [[0, '#1247b4'], [0.5, '#2188df'], [0.77, '#48a8f5'], [0.91, '#9edaff'], [1, '#b8daf0']]) grad.addColorStop(at, c);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    const im = ctx.getImageData(0, 254, w, 262);
    for (let y = 0; y < im.height; ++y) for (let x = 0; x < w; ++x) {
      let n = 0, gain = 0.57;
      for (let f = 1; f <= 32; f *= 2) {
        n += gain * noise(f * x / 64, f * (y + 73) / 26);
        gain *= 0.5;
      }
      const a = smooth(0.635, 0.8, n) * smooth(60, 196, y) * smooth(262, 214, y);
      const i = (x + y * w) * 4;
      for (let k = 0; k < 3; k++) im.data[i + k] += (255 - im.data[i + k]) * a;
    }
    ctx.putImageData(im, 0, 254);
  });
  const dome = mesh(scene, new T.SphereGeometry(2450, 48, 32), new T.MeshBasicMaterial({
    map: sky, side: T.BackSide, fog: false, depthWrite: false,
  }));
  dome.renderOrder = -5;
  // Three overlapping ranges of jagged snow and forest against the bright haze.
  for (let layer = 0; layer < 3; layer++) {
    const b = new Batch();
    const r = 1520 - 150 * layer;
    for (let i = 0; i <= 600; i += 2) {
      const a = i * Math.PI / 300;
      const peak = noise(0.018 * i, layer * 5) * 230 + noise(0.071 * i, layer + 2) * 75 + rand() * 18;
      const y = peak - 305 - 71 * layer;
      for (let j = 0; j < 5; j++) {
        const d = r - j * 22;
        const snow = j === 0 && peak > 224 + layer * 30 + 28 * rand();
        const color = new T.Color(snow ? 0xe6f4ff : [0x9fcdf0, 0x85b7d2, 0x6899ad][layer]);
        color.multiplyScalar((0.92 + rand() * 0.16) * (1 - j * 0.031));
        if (j >= 3) color.setHex(0x94c2de);
        const k = b.vertex({ x: Math.cos(a + j * 0.028) * d, y: j === 4 ? -1650 : y - j * (35 + rand() * 25), z: Math.sin(a + j * 0.028) * d }, color);
        if (i && j) b.quad(k - 6, k - 1, k, k - 5);
      }
    }
    b.build(dome, new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide })).renderOrder = -4;
  }
  return dome;
}

function facade(rand) {
  return texture(512, 512, (c, w, h) => {
    c.fillStyle = '#e4e0d6'; c.fillRect(0, 0, w, h);
    for (let j = 0; j < 32; j++) for (let i = -1; i < 16; i++) {
      c.fillStyle = `rgba(43,34,29,${rand() * 0.25})`;
      c.fillRect(i * 32 + j % 2 * 16, j * 16, 31, 15);
    }
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) {
      const x = i * w / 6 + 43, y = j * 128;
      c.fillStyle = '#756960'; c.fillRect(x - 43, y, 86, 10);
      c.fillStyle = '#fff4df'; c.fillRect(x - 43, y, 86, 4);
      c.fillStyle = '#958c7c'; c.fillRect(x - 43, y + 9, 8, 119);
      c.fillStyle = '#fff4df'; c.fillRect(x - 42, y + 9, 4, 119);
      for (const [r, col] of [[29, '#918776'], [26, '#fff6e3'], [21, '#484039'], [17, rand() < 0.12 ? '#ffe4aa' : '#303543']]) {
        c.fillStyle = col; c.beginPath(); c.arc(x, y + 48, r, Math.PI, 2 * Math.PI);
        c.lineTo(x + r, y + 100); c.lineTo(x - r, y + 100); c.fill();
      }
      c.fillStyle = '#8a8980'; c.fillRect(x - 2, y + 30, 4, 77); c.fillRect(x - 19, y + 57, 38, 4);
      c.fillStyle = '#706d66'; c.fillRect(x - 33, y + 102, 66, 12);
      c.fillStyle = '#fff4d6'; c.fillRect(x - 34, y + 99, 68, 7);
    }
  });
}

// Each bay is a genuine open vault. The voussoirs, inverted roof lines and
// buttresses are solid geometry, the little arcades are tiled masonry.
function viaduct(scene, stone, plain, rand, x, y, z, yaw) {
  const span = group(scene, x, y, z);
  span.rotation.y = yaw;
  const walls = new Batch(), trims = new Batch();
  const cap = new T.ConeGeometry(1, 1, 4);
  const hues = [0xcbbba4, 0xc2b5a3, 0xabb3b4, 0xd1d2c9, 0xaba89d, 0x988c79];
  const roofs = [0xcf3720, 0xf05c29, 0x9d342c, 0xe04d32, 0x405e62, 0x455569];
  function town(cx, cy, cz, width, sign) {
    const h = width * (0.52 + rand() * 1.65), spire = rand() < 0.21;
    const roof = roofs[Math.floor(rand() * roofs.length)];
    const tip = width * (spire ? 1.7 : 0.46);
    walls.box(hues[Math.floor(rand() * hues.length)], cx, cy + sign * h / 2, cz, width, h, width, null, width / 18, sign * h / 16);
    trims.box(0xd7d1bc, cx, cy + sign * h, cz, width * 1.06, 0.52, width * 1.06);
    trims.part(cap, roof, cx, cy + sign * (h + tip / 2), cz, width * 0.79, tip, width * 0.79, [sign < 0 ? Math.PI : 0, 0.785, 0]);
    if (spire) trims.box(0x625849, cx, cy + sign * (h + tip), cz, 0.32, width, 0.32);
  }
  for (const side of [-1, 1]) {
    const px = side * 139;
    walls.box(0xbfbeb6, px, -250, 0, 43, 545, 45, null, 2, 35);
    for (let j = 0; j < 9; ++j) {
      const py = -j * 59;
      walls.box(0xb7b3a7, px, py - 15, 0, 48, 27, 49, null, 2, 2);
      trims.box(0x9a9680, px, py - 30, 0, 51, 3.2, 52);
      trims.box(0x5d793c, px, py - 28.2, 0, 51.4, 1.2, 52.4);
      for (const dx of [-19, 19]) {
        walls.box(0xcec6b3, px + dx, py - 25, 21, 9, 57, 11, null, 0.38, 3);
        trims.box(0xe0d6bb, px + dx, py - 7, 27, 2, 27, 2);
      }
      if (j < 5) for (let k = -2; k <= 2; ++k) town(px + k * 8.2, py - 28, 25, 6 + rand() * 2.5, 1);
    }
    // Segmented quarter ellipse: ribs cast into the two recessed faces.
    let lx = side * 28, ly = 0;
    for (let j = 1; j <= 24; ++j) {
      const theta = j * Math.PI / 48, nx = side * (28 + 90 * Math.sin(theta)), ny = 80 * (Math.cos(theta) - 1);
      const cx = (nx + lx) / 2, cy = (ny + ly) / 2, dx = Math.abs(nx - lx), height = 18 - cy;
      const length = Math.hypot(dx, ny - ly), angle = [0, 0, side * Math.atan2(ny - ly, dx)];
      walls.box(0xaaa48e, cx, cy + height / 2, 0, dx + 0.12, height, 27, null, dx / 18, height / 17);
      trims.box(j % 2 ? 0xcbbda3 : 0xb6a790, cx, cy, 0, length, 5, 32, angle);
      trims.box(0x716856, cx, cy + 3, 15, length, 1.4, 2, angle);
      trims.box(0x795b43, cx, cy - 1.7, 15.9, length * 0.99, 0.76, 1.1, angle);
      if (j % 3 === 0) trims.box(0xb3a490, cx, cy, 15.85, length * 0.75, 6.8, 1.9, angle);
      if (j < 19) town(cx, cy - 2, 3 + rand() * 9, length * 0.85, -1);
      lx = nx; ly = ny;
    }
    for (let j = 0; j < 22; j++) town(side * (j + 0.5) * 7.4, 19, 5 + rand() * 13, 6.7 + rand() * 2.4, 1);
    for (let j = 0; j < 5; j++) town(side * (j + 0.5) * 5.9, 0, 10, 5.9, -1);
    for (const dir of [-1, 1]) town(px + dir * 11, 21, 0, 18, 1);
  }
  walls.box(0xd6d1bf, 0, 10, 0, 318, 20, 34, null, 16, 1.2);
  trims.box(0xebe3d3, 0, 1, 0, 318, 2.6, 36);
  trims.box(0x827c65, 0, 18, 0, 319, 2, 37);
  trims.box(0x688541, 0, 19.4, 0, 319, 1.6, 36.8);
  walls.build(span, stone);
  trims.build(span, plain);
  return span;
}

export function city(scene) {
  const rand = random(2617), sky = atmosphere(scene, rand);
  const stone = paint(facade(rand)), plain = paint();
  stone.color.setHex(0xbabbbc);
  plain.color.setHex(0xd4ccbc);
  const bays = [];
  for (const [x, y, z, a] of [[12, 23, -164, -0.24], [-25, -103, -394, 0.28], [-24, -141, -637, -0.19],
    [14, -248, -824, 0.34], [-18, -319, -1105, -0.31], [42, -442, -1390, 0.21]]) {
    bays.push(viaduct(scene, stone, plain, rand, x, y, z, a));
  }
  // The lower lattice extends in two independent directions. Leave a rising
  // central corridor clear for the ridge and connect the piers to the valley.
  const turret = new T.ConeGeometry(1, 1, 4);
  const topAt = (row, col) => -row * 54 + (col ? 120 + Math.sin(col + row) * 61 : -95);
  for (let row = 0; row <= 9; row++) {
    const z = 80 - row * 195;
    const lattice = new Batch(), cornice = new Batch();
    for (const side of [-1, 1]) for (let col = 0; col < 4; ++col) {
      const x = (131 + col * 192) * side, top = topAt(row, col);
      lattice.box(0xd2cabc, x, (top - 777) / 2, z, 32, top + 777, 32, null, 1.7, (top + 777) / 20);
      cornice.box(0xb6aa8f, x, top, z, 35, 5.5, 35);
      cornice.part(turret, col % 2 ? 0x4b6264 : 0xcd4128, x, top + 14, z, 24, 26, 24, [0, 0.785, 0]);
      for (let y = -654; y < top; y += 154) {
        lattice.box(0xc7beb1, x, y, z, 46, 33, 45, null, 2.3, 2);
        cornice.box(0x737a66, x, y + 16, z, 48, 3, 47);
        // Only connect tiers supported by a pier at each end.
        if (row < 9 && y < topAt(row + 1, col)) lattice.box(0xafa597, x, y, z - 97, 196, 22, 23, [0, 1.571, 0], 9, 1);
        if (col === 0 && side < 0 && y < -row * 67 - 85) lattice.box(0xc6bdad, 0, y, z, 271, 19, 22, null, 13, 1);
        if (col === 3 || y >= topAt(row, col + 1)) continue;
        lattice.box(0xd2c8b4, x + side * 96, y, z, 192, 21, 24, null, 9, 1);
        for (let j = 0; j < 6; ++j) {
          const ox = x + side * (30 + j * 26), h = 4 + rand() * 10;
          cornice.part(turret, j % 3 ? 0xe05932 : 0x4b6264, ox, y + 10 + h * 0.42, z, 15, h, 15, [0, 0.785, 0]);
        }
      }
    }
    const cross = group(scene);
    lattice.build(cross, stone); cornice.build(cross, plain);
    cross.userData.depth = z;
    bays.push(cross);
  }
  return camera => {
    sky.position.copy(camera.position);
    for (const bay of bays) {
      const dz = (bay.userData.depth ?? bay.position.z) - camera.position.z;
      bay.visible = dz < 435 && dz > -880;
    }
  };
}
