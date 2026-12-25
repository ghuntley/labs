import * as T from '../vendor/three.module.min.js';
import { clamp, random, smooth } from './course.js';
import { texture } from './geometry.js';
import { alpine } from './light.js';

// Periodic value-noise octaves. Bake once at material creation, never on a
// chunk refill. Anisotropic grids stretch the fibres and mineral bedding.
export function field(w, h, seed, nx = 5, ny = 5) {
  const rand = random(seed), result = new Float32Array(w * h);
  for (let i = 0, gain = .55; i < 5; i++, nx *= 2, ny *= 2, gain *= .52) {
    const grid = Float32Array.from({ length: nx * ny }, () => (rand() * 2 - 1) * gain);
    for (let y = 0; y < h; y++) {
      const t = y * ny / h, j = Math.floor(t), v = smooth(0, 1, t - j);
      const a = j * nx, b = ((j + 1) % ny) * nx;
      for (let x = 0; x < w; x++) {
        const s = x * nx / w, k = Math.floor(s), l = (k + 1) % nx, u = smooth(0, 1, s - k);
        result[y * w + x] += (grid[a + k] * (1 - u) + grid[a + l] * u) * (1 - v) +
          (grid[b + k] * (1 - u) + grid[b + l] * u) * v;
      }
    }
  }
  return result;
}

export function dataMap(bytes, w, h) {
  const map = new T.DataTexture(bytes, w, h);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = map.flipY = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.anisotropy = 2;
  map.needsUpdate = true;
  return map;
}

// Central differences wrap over both tile seams. Canvas rows run downwards
// (toward -V), hence the opposite sign on the green channel.
export function normals(height, w, h, scale) {
  const bytes = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const dx = (height[y*w + (x+w-1)%w] - height[y*w + (x+1)%w]) * scale;
    const dy = (height[((y+1)%h)*w + x] - height[((y+h-1)%h)*w + x]) * scale;
    const k = 127.5 / Math.sqrt(1 + dx*dx + dy*dy);
    bytes[i*4] = 128 + k * dx; bytes[i*4+1] = 128 + k * dy;
    bytes[i*4+2] = 128 + k; bytes[i*4+3] = 255;
  }
  return bytes;
}

// Derive relief from the actual painted cuts, straps, mortar and glazing,
// not an unrelated noise tile. R = occlusion, G = roughness, B = metal/light.
export function relief(map, kind, strength, rim) {
  const canvas = map.image, w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d'), image = ctx.getImageData(0, 0, w, h), pixels = image.data;
  const wood = kind === 'wood', rock = kind === 'rock';
  const noise = field(w, h, kind.charCodeAt(0) * 17, wood ? 2 : 6, wood ? 17 : rock ? 14 : 6);
  const height = new Float32Array(w * h), mask = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const bend = Math.sin(y * Math.PI / 128) * 7 + Math.sin(y * Math.PI / 256) * 12;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, k = 4 * i, n = noise[i];
      const luma = (pixels[k] + 2 * pixels[k+1] + pixels[k+2]) / 1020;
      let z = luma * .54 + n * .48, ao = .96 + n * .13, rough = .87 - .13*n, extra = 0, stain = n * 37;
      if (kind === 'dirt') {
        const d = Math.min(Math.abs(x - 204 - bend), Math.abs(x - 316 - bend));
        const rut = 1 - smooth(4, 19, d + n * 6), worn = smooth(198, 44, Math.abs(x - 256));
        z -= rut * .27;
        ao -= rut * .42 + .16 * (1 - worn);
        rough -= worn * .16 + rut * .41;
        stain -= rut * 15;
      } else if (rock) {
        const vein = 1 - smooth(.012,.065,Math.abs(n + .19));
        const crack = smooth(.58,.32,luma);
        z += vein * .15 - crack * .25;
        ao -= crack * .58;
        rough -= vein * .57 + .21 * smooth(.22,.62,n);
        stain = n * 57 + vein * 34;
      } else if (wood) {
        const strap = Math.abs(Math.abs(x - w/2) - (w/2 - 36)) < 10;
        if (strap) { z = .43 + luma * .36; rough = .22 + .1*n; extra = .71; stain = 0; }
        else if (y < 5 || y >= h - 3) { z -= .25; ao = .24; }
        else rough -= .29 * smooth(.29,.73,luma);
      } else if (kind === 'windows') {
        const dx = Math.abs((x + .5) * 6 / w % 1 - .5) * w / 6, dy = y % 128;
        const arch = Math.hypot(dx, Math.max(0,48-dy));
        const pane = arch < 17 && dy < 99 && dx > 2 && (dy < 57 || dy > 60);
        if (arch < 23 && dy < 101) { z = .07; ao = .38; stain = 0; }
        if (pane) {
          rough = .14 + .07*n;
          extra = pixels[k] > 145 && pixels[k+2] < 145 ? 1 : 0;
        }
        if (dy < 30) ao *= .56 + .44 * smooth(8,30,dy);
      } else if (kind === 'stone') {
        const seam = Math.min(x,y,w-x,h-y) < 4;
        if (seam) { z -= .23; ao = .52; }
      }
      for (let j = 0; j < 3; ++j) pixels[k+j] += stain;
      height[i] = z;
      mask[k] = 255 * clamp(ao); mask[k+1] = 255 * clamp(rough); mask[k+2] = 255 * extra; mask[k+3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const packed = dataMap(mask, w, h);
  const finish = kind === 'windows' ? 'windows' : kind === 'stone' ? 'markers' : '';
  return alpine(new T.MeshStandardMaterial({ map, vertexColors: true, side: T.DoubleSide,
    normalMap: dataMap(normals(height, w, h, strength), w, h), roughnessMap: packed, aoMap: packed,
    metalnessMap: wood ? packed : null, metalness: wood ? 1 : 0,
  }), rim, 0, finish);
}

export function enamel() {
  const noise = field(64, 64, 286), rand = random(733);
  const bytes = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < noise.length; i++) {
    bytes[i*4+1] = 78 + 43*noise[i] + rand()*24;
    bytes[i*4+3] = 255;
  }
  return alpine(new T.MeshStandardMaterial({ vertexColors: true, roughnessMap: dataMap(bytes, 64, 64), metalness: .13 }), .48, .39, 'kit');
}

function grain(ctx, size, rand, amount) {
  const image = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const grit = (rand() - 0.5) * amount;
    for (let k = i; k < i + 3; ++k) image.data[k] += grit;
  }
  ctx.putImageData(image, 0, 0);
}

export function groundMap(grass) {
  const rand = random(grass ? 18 : 72);
  return texture(512, 512, (c, w, h) => {
    c.fillStyle = grass ? '#79ad44' : '#e0b37c'; c.fillRect(0, 0, w, h);
    for (let j = 0; j < 720; ++j) {
      const x = rand() * w, y = rand() * h, r = 6 + rand() * 43;
      const ink = rand() < 0.5 ? (grass ? '9,68,32' : '118,57,13') : '255,246,187';
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${ink},0.21)`); g.addColorStop(1, `rgba(${ink},0)`);
      c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, r * 2);
    }
    if (!grass) {
      const g = c.createLinearGradient(0, 0, w, 0);
      for (const [off, a] of [[0, 0.55], [0.22, 0.02], [0.39, 0.22], [0.48, 0], [0.58, 0.21], [0.66, 0], [1, 0.56]]) {
        g.addColorStop(off, `rgba(93,41,10,${a})`);
      }
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      // Shallow cut edges, packed tread and alternating knobby imprints.
      for (const x of [191, 303]) for (let y = 0; y < h; ++y) {
        const dx = Math.sin(y * Math.PI / 128) * 7 + Math.sin(y * Math.PI / 256) * 12;
        c.fillStyle = '#613c2366'; c.fillRect(x + dx, y, 3 + rand() * 6, 1);
        c.fillStyle = '#fff1af60'; c.fillRect(x + dx + 21, y, 3 + rand() * 4, 1);
        if (y % 8 === 0 && rand() < 0.71) {
          c.fillStyle = '#8548204b'; c.fillRect(x + dx + 7, y, 7, 3); c.fillRect(x + dx + 15, y + 2, 6, 3);
        }
      }
    }
    for (let j = 0; j < 26000; ++j) {
      const x = rand() * w, y = rand() * h, r = rand() ** 4;
      c.fillStyle = rand() < 0.52 ? (grass ? '#143e275c' : '#642c103b') : '#fff6bd55';
      if (grass) {
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + 1.6, y); c.lineTo(x + r * 7 - 2, y - 6); c.fill();
      } else {
        const size = 0.6 + r * (0.8 + Math.abs(x - 256) / 67);
        if (size > 2) { c.fillStyle = '#75390e80'; c.fillRect(x, y + 1, size, size); c.fillStyle = '#ffe4acbf'; }
        c.fillRect(x, y, size * 1.45, size);
      }
    }
    grain(c, w, rand, grass ? 68 : 54);
  });
}

export function granite() {
  const rand = random(384);
  return texture(512, 512, (c, w, h) => {
    c.fillStyle = '#c7c1af'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 12000; i++) {
      const x = rand() * w, y = rand() * h, r = 1 + 38 * rand() ** 6;
      c.fillStyle = i % 2 ? '#50444452' : '#fffce976';
      c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y - r * rand());
      c.lineTo(x + r * 0.33, y + r * 0.32); c.fill();
    }
    for (let i = 0; i < 40; i++) {
      let y = i * 13, x = -12;
      c.beginPath(); c.moveTo(x, y);
      for (; x < w + 16; x += 5 + rand() * 23) {
        y += rand() * 9 - 5;
        c.lineTo(x, y + Math.sin(x * 0.036) * 2);
        if (rand() < 0.036) {
          c.lineTo(x - 8, y + 37); c.lineTo(x + 2, y + 5);
        }
      }
      c.lineWidth = 1 + rand() * 4; c.strokeStyle = '#3d384457'; c.stroke();
      c.translate(0, 3); c.lineWidth = 1.7; c.strokeStyle = '#fffcefac'; c.stroke(); c.translate(0, -3);
    }
    for (let i = 0; i < 2800; i++) {
      const x = rand() * w, y = rand() * 105 + 21 * Math.sin(x * 0.043);
      c.fillStyle = rand() < 0.5 ? '#55713241' : '#6f81344b';
      c.fillRect(x, y, rand() * 24, rand() * 7);
    }
    grain(c, w, rand, 58);
  });
}

export function timber() {
  const rand = random(744);
  return texture(512, 128, (c, w, h) => {
    c.fillStyle = '#bd946d'; c.fillRect(0, 0, w, h);
    for (let j = 0; j < 1550; j++) {
      const x = rand() * w, y = rand() * h;
      c.fillStyle = j % 2 ? '#412d2436' : '#fff3ce43';
      c.fillRect(x, y, rand() ** 2 * 236, rand() * 2.2);
    }
    for (let i = 0; i < 4; i++) {
      const x = 79 + rand() * 367, y = rand() * h;
      for (let r = 3; r <= 11; r += 3) {
        c.beginPath(); c.ellipse(x, y, r * 3, r, 0, 0, Math.PI * 2);
        c.strokeStyle = '#54361f80'; c.stroke();
      }
    }
    c.fillStyle = '#35221b94'; c.fillRect(0, 0, w, 5); c.fillRect(0, 125, w, 3);
    c.fillStyle = '#ffefbd9c'; c.fillRect(0, 5, w, 4);
    for (const x of [36, w - 36]) {
      c.fillStyle = '#3c4146'; c.fillRect(x - 10, 0, 20, h);
      c.fillStyle = '#798080'; c.fillRect(x - 8, 0, 14, h);
      for (const y of [32, 96]) {
        c.fillStyle = '#18242c'; c.fillRect(x - 6, y - 6, 12, 14);
        c.fillStyle = '#d1cab7'; c.fillRect(x - 4, y - 6, 8, 10);
      }
    }
  });
}

export function gateMap() {
  return texture(256, 512, (c, w) => {
    c.textAlign = 'center'; c.font = 'italic 900 86px sans-serif';
    for (const [i, label] of ['LIP', '20', '40', '60'].entries()) {
      const y = i * 128;
      c.fillStyle = '#fbf2dd'; c.fillRect(0, y, w, 128);
      c.fillStyle = i === 0 ? '#ef3619' : '#132839'; c.fillRect(6, y + 6, w - 12, 116);
      c.fillStyle = i === 0 ? '#fffbe2' : '#d3ff29'; c.fillText(label, w / 2, y + 94);
    }
  });
}
