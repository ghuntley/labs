import * as T from '../vendor/three-0.170.0.module.min.js';
import { canvasTexture, mesh } from './kit.js';
import { random, clamp } from './rules.js';

function masonry(name, tile, base, rows = 0, cols = 0) {
  const rng = random(123 + rows);
  const map = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    if (rows) {
      const dh = h / rows,
        dw = w / cols;
      ctx.fillStyle = '#171311ab';
      ctx.fillRect(0, 0, w, h);
      for (let j = 0; j < rows; j++) {
        let x = 0;
        const shift = ((j % 2) * dw) / 2;
        for (let i = 0; i < cols; i++) {
          const end = i === cols - 1 ? w : (i + 1) * dw + (name === 'slate' ? 0 : dw * (rng() - 0.5) * 0.55);
          const k = rng(),
            y = dh * j,
            size = end - x;
          for (const ox of [0, w]) {
            const left = x - shift + ox;
            if (left >= w) continue;
            ctx.fillStyle = base;
            ctx.beginPath();
            ctx.roundRect(left + 1, y + 1, size - 2, dh - 2, name === 'slate' ? 2 : 5);
            ctx.fill();
            ctx.fillStyle = `rgba(39,26,17,${0.31 * k})`;
            ctx.fill();
            ctx.fillStyle = '#f4efdc66';
            ctx.fillRect(left + 4, y + 1, size - 8, 2);
            ctx.fillStyle = '#110f1255';
            ctx.fillRect(left + 3, y + dh - 4, size - 6, 4);
          }
          x = end;
        }
      }
    }
    if (name === 'timber' || name === 'concrete')
      for (let i = 0; i < 610; i++) {
        ctx.fillStyle = `rgba(35,17,10,${rng() * 0.2})`;
        ctx.fillRect(rng() * w, rng() * h, rng() * (name === 'timber' ? 3 : 17), rng() * 200);
      }
    if (name === 'burlap')
      for (let i = 0; i < w; i += 4) {
        ctx.fillStyle = '#2f211243';
        ctx.fillRect(0, i, w, 2);
        ctx.fillRect(i, 0, 2, h);
      }
    // Several octaves of pitting and mineral stains; luminance doubles as relief.
    for (let scale = 48; scale >= 2; scale /= 2)
      for (let i = 0; i < 2e5 / scale ** 2; i++) {
        ctx.fillStyle = rng() < 0.5 ? '#f9e5b614' : '#070d1217';
        ctx.beginPath();
        ctx.arc(rng() * w, rng() * h, scale * rng(), 0, 6.29);
        ctx.fill();
      }
    const px = ctx.getImageData(0, 0, w, h);
    for (let i = 0; i < px.data.length; i += 4) {
      const val = (rng() - 0.5) * 46;
      for (let c = 0; c < 3; c++) px.data[i + c] += val;
    }
    ctx.putImageData(px, 0, 0);
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    bumpMap: map,
    bumpScale: name === 'burlap' ? 0.007 : 0.043,
    roughness: name === 'slate' ? 0.65 : 0.94,
  });
  mat.userData.tile = tile;
  return mat;
}
export function palette() {
  const mats = { solid: new T.MeshLambertMaterial({ vertexColors: true }) };
  for (const [name, params] of Object.entries({
    stone: [3.8, '#b9ac96', 10, 5],
    cobble: [2.4, '#ac9d89', 13, 9],
    timber: [2.8, '#936239', 1, 10],
    concrete: [11, '#bfb8a8'],
    slate: [3, '#556170', 11, 8],
    burlap: [1.2, '#b8a477'],
  }))
    mats[name] = masonry(name, ...params);
  return mats;
}
function pineMap() {
  const r = random(8714);
  return canvasTexture(256, 512, (c) => {
    c.fillStyle = '#352f20';
    c.fillRect(124, 100, 8, 412);
    for (let j = 0; j < 115; j++) {
      const y = 448 - j * 3.8,
        width = (0.31 + 0.69 * r()) * (4 + y * 0.21);
      for (let side of [-1, 1]) {
        const shade = 35 + ~~(r() * 65);
        c.strokeStyle = `rgb(${shade * 0.72},${shade},${shade * 0.63})`;
        c.lineWidth = 2.5;
        c.beginPath();
        for (let i = 0; i < width; i += 1.4) {
          const x = 128 + i * side,
            h = y + 32 * Math.sin((i / width) * 1.75) + r() * 4;
          c.moveTo(x, h);
          c.lineTo(x + side * (8 + r() * 7), h - 12 + r() * 27);
        }
        c.stroke();
      }
    }
  });
}
// Jagged sunlit ridges painted around a seamless cylinder. Different frequencies
// of rock strata break up both snow lines and the contours of the skyline.
function panorama() {
  const r = random(1080),
    w = 4096,
    h = 1024;
  const wave = Float32Array.from({ length: w }, () => r() - 0.5);
  function noise(x, s) {
    const u = x / s,
      i = Math.floor(u),
      t = u - i;
    return wave[i & (w / s - 1)] * (1 - t) + wave[(i + 1) & (w / s - 1)] * t;
  }
  function fbm(x) {
    let n = 0;
    for (let s = 2; s <= 256; s *= 2) n += noise(x, s) * s ** 0.87;
    return n;
  }
  return canvasTexture(w, h, (c) => {
    const sky = c.createLinearGradient(0, 0, 0, 545);
    sky.addColorStop(0, '#477eaa');
    sky.addColorStop(0.55, '#99c7dd');
    sky.addColorStop(1, '#fff1ce');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1900; i++) {
      const x = r() * w,
        y = 135 + r() * 240 + 51 * Math.sin(x * 0.011);
      c.fillStyle = '#fff3dc12';
      c.beginPath();
      c.ellipse(x, y, r() * 72, 2 + r() * 16, -0.09, 0, 6.29);
      c.fill();
    }
    const data = c.getImageData(0, 0, w, h),
      px = data.data;
    // Independent octaves turn the light-facing slopes into streaks of
    // snow and leave hard rock exposed on the shadow faces.
    const row = Array.from({ length: h }, (_, y) => fbm(2 * y + 34));
    for (let layer = 0; layer < 3; layer++) {
      const heights = Array.from(
        { length: w },
        (_, x) => 341 + 71 * layer + fbm(x + layer * 819) * (1.51 - 0.28 * layer)
      );
      for (let x = 0; x < w; x++) {
        const top = Math.floor(heights[x]);
        for (let y = top; y < 680; y++) {
          const u = (x + Math.floor((y - top) * 0.46 + row[y] * 0.14 + r() * 7)) & (w - 1);
          const slope = heights[(u + 6) & (w - 1)] - heights[(u - 6) & (w - 1)];
          const rock = clamp(0.94 + slope * 0.024 + r() * 0.25, 0.54, 1.45);
          const snow = layer === 0 && y < 368 + slope * 1.42 + r() * 25 + wave[(x + y) & (w - 1)] * 26;
          const base = snow
            ? [232, 235, 239]
            : [
                [101, 115, 130],
                [77, 101, 116],
                [46, 74, 70],
              ][layer];
          const haze = clamp((y - 230) / 564, 0.08, 0.72);
          for (let k = 0; k < 3; k++) px[(y * w + x) * 4 + k] = base[k] * rock * (1 - haze) + [227, 217, 198][k] * haze;
        }
      }
    }
    c.putImageData(data, 0, 0);
    const rim = c.createRadialGradient(2550, 315, 4, 2550, 315, 463);
    rim.addColorStop(0, '#ffefcdcc');
    rim.addColorStop(0.25, '#ffcc7e50');
    rim.addColorStop(1, '#ffecc500');
    c.fillStyle = rim;
    c.fillRect(0, 0, w, h);
  });
}
export function landscape(scene, mats, batch) {
  const sky = mesh(
    scene,
    new T.CylinderGeometry(550, 550, 880, 96, 1, true),
    new T.MeshBasicMaterial({ map: panorama(), side: T.BackSide, fog: false, depthWrite: false })
  );
  // The zenith beyond the open panorama matches its upper sky colour.
  scene.background = new T.Color(0x477eaa);
  sky.renderOrder = -5;
  const r = random(953),
    pine = new T.PlaneGeometry(),
    crag = new T.DodecahedronGeometry(1, 0);
  mats.pines = new T.MeshLambertMaterial({ map: pineMap(), alphaTest: 0.4, side: T.DoubleSide, vertexColors: true });
  for (let i = 0; i < 225; i++) {
    const a = r() * 6.283,
      dist = 95 + r() * 144,
      x = Math.sin(a) * dist,
      z = Math.cos(a) * dist * 1.26 - 24;
    if (Math.abs(x) < 78 && z > -142 && z < 103) continue;
    const high = 8 + (dist - 95) * 0.245 + 10 * Math.sin(a * 6) + r() * 8;
    batch.add('concrete', crag, 0x918e83, x, -14, z, 35, high + 16, 35, 0.12, a, 0.17);
    for (let j = 0; j < 4; j++) {
      const height = 6 + r() * 13,
        px = x + r() * 30 - 15,
        pz = z + r() * 30 - 15;
      for (let rot of [0, 1.57])
        batch.add('pines', pine, 0xffffff, px, high + height * 0.28, pz, height * 0.58, height, 1, 0, rot);
    }
  }
  // A fortified château above the far shore. Silhouette stays legible through
  // the haze; the smaller dormers become visible through the long optic.
  const stone = 0x897e71,
    roof = 0x3f4552;
  const turret = new T.CylinderGeometry(1, 1.13, 1, 12);
  const spire = new T.ConeGeometry(1, 1, 12);
  // Broken tree line on the bluff softens the edge of the far silhouette.
  batch.add('concrete', crag, 0x766f60, -91, -5, -171, 55, 71, 51);
  for (let i = 0; i < 40; i++) {
    const x = -142 + r() * 105,
      z = -155 + r() * 23;
    const h = 31 + r() * 13 + 4 * Math.cos(i) - Math.abs(x + 91) * 0.28;
    batch.add('concrete', crag, 0x807c6c, x, h - 16, z, 15, 21, 14, 0.15, i, 0.39);
    for (let j = 0; j < 3; j++) {
      const height = 7 + r() * 11;
      batch.add('pines', pine, 0xbfd4ac, x + r() * 8, h + height * 0.3, z + 4, height * 0.65, height, 1, 0, 0.24);
    }
  }
  batch.box('stone', stone, -91, 56, -171, 33, 26, 14);
  batch.box('slate', roof, -91, 70, -171, 34, 8, 14);
  for (let x = -104; x <= -78; x += 3) {
    for (const y of [62, 66]) batch.box('solid', 0x221f24, x, y, -163.86, 1.06, 2.21, 0.38);
    batch.box('stone', stone, x, 74, -167, 1.66, 3.19, 2.5);
  }
  for (const [x, z, h] of [
    [-106, -164, 74],
    [-75, -164, 71],
    [-90, -177, 78],
  ]) {
    batch.add('stone', turret, stone, x, h - 15, z, 4, 30, 4);
    batch.add('slate', spire, roof, x, h + 5, z, 5.5, 11, 5.5);
  }
  batch.finish(false);
  return sky;
}
