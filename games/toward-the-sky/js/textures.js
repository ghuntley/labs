import * as T from 'three';

// Deterministic little material library. Red is relief, green is microsurface
// roughness: both are sampled from one linear texture, never from sRGB albedo.
export function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true });
}
export function texture(c, color = true, tiled = true) {
  const t = new T.CanvasTexture(c.canvas);
  if (color) t.colorSpace = T.SRGBColorSpace;
  if (tiled) t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
export function gradient(c, x1, y1, x2, y2, stops) {
  const g = c.createLinearGradient(x1, y1, x2, y2);
  for (const [p, col] of stops) g.addColorStop(p, col);
  return g;
}
export function circle(c, x, y, r, col) {
  c.fillStyle = col;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}
export function stroke(c, x, y, x2, y2, col, width = 1) {
  c.strokeStyle = col;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.stroke();
}
// Blend seamless octave tiles at different frequencies. Stretch them for wood.
export function noise(size, rng, layers) {
  const c = canvas(size);
  c.fillStyle = '#808080';
  c.fillRect(0, 0, size, size);
  for (const [w, h, a] of layers) {
    const f = canvas(w + 1, h + 1),
      im = f.createImageData(w + 1, h + 1);
    for (let y = 0; y <= h; y++)
      for (let x = 0; x <= w; x++) {
        const i = (y * (w + 1) + x) * 4,
          b = x === w || y === h ? im.data[((y % h) * (w + 1) + (x % w)) * 4] : rng() * 256;
        im.data[i] = im.data[i + 1] = im.data[i + 2] = b;
        im.data[i + 3] = 255;
      }
    f.putImageData(im, 0, 0);
    c.globalAlpha = a;
    c.drawImage(f.canvas, 0.5, 0.5, w, h, 0, 0, size, size);
  }
  return c.getImageData(0, 0, size, size).data;
}
export function scuff(c, n, rng, light = false) {
  const { width: w, height: h } = c.canvas;
  for (let i = 0; i < n; i++) {
    const x = rng() * w,
      y = rng() * h;
    c.fillStyle = rng() < 0.5 || light ? '#fffae92b' : '#29180721';
    c.fillRect(x, y, 1 + rng() * 2, 1 + rng() * 1.5);
    if (i % 24 === 0) stroke(c, x, y, x + 4 + rng() * 36, y - 7 + rng() * 14, c.fillStyle, 0.7);
  }
}
function boards(c, rng, size, fence) {
  if (fence) {
    c.translate(size, 0);
    c.rotate(Math.PI / 2);
  }
  const count = fence ? 16 : 6,
    h = size / count;
  for (let i = 0; i < count; i++) {
    const y = i * h;
    c.save();
    c.beginPath();
    c.rect(0, y, size, h);
    c.clip();
    c.fillStyle = `rgba(45,24,14,${rng() * (fence ? 0.08 : 0.2)})`;
    c.fillRect(0, y, size, h);
    for (let j = 0; j < 145; j++) {
      const x = rng() * size * 1.3 - size * 0.3,
        v = y + rng() * h,
        l = rng() * size * 0.42;
      c.strokeStyle = rng() > 0.38 ? `rgba(42,23,9,${rng() * 0.18})` : '#fffadb21';
      c.lineWidth = rng() * 1.35;
      c.beginPath();
      c.moveTo(x, v);
      c.bezierCurveTo(x + l * 0.45, v + 2, x + l * 0.72, v - 4, x + l, v);
      c.stroke();
    }
    for (let j = 0; j < 3; j++) {
      c.save();
      c.translate(rng() * size, y + rng() * h);
      c.scale(3.5, 1);
      for (let k = 0; k < 8; k++) {
        c.beginPath();
        c.arc(0, 0, 1 + k * 1.6, 0, Math.PI * 2);
        c.strokeStyle = `rgba(54,26,5,${0.24 / (k + 1)})`;
        c.lineWidth = 1;
        c.stroke();
      }
      c.restore();
    }
    c.fillStyle = gradient(c, 0, y, 0, y + 8, [
      [0, '#170f07da'],
      [0.26, '#392a1f7d'],
      [0.48, '#fff2d86a'],
      [1, '#31291a00'],
    ]);
    c.fillRect(0, y, size, 8);
    for (const x of [size * 0.07, size * 0.94]) {
      circle(c, x, y + h * 0.49, 2.2, '#130d0a75');
      circle(c, x, y + h * 0.49 + 1, 1.3, '#c9beb1');
    }
    c.restore();
  }
  if (fence) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = gradient(c, 0, 0, 0, size, [
      [0, '#42382e15'],
      [0.08, '#412e1200'],
      [0.7, '#3c362900'],
      [0.95, '#463c2444'],
      [1, '#32261ac0'],
    ]);
    c.fillRect(0, 0, size, size);
    for (let i = 0; i < 4900; i++) {
      const x = rng() * size,
        y = size - rng() ** 3 * 180;
      stroke(c, x, y, x + 0.2, y - rng() * 24, '#4634141a');
    }
  }
}
function masonry(c, rng, s, kind) {
  const block = kind === 'block',
    roof = kind === 'roof',
    n = block ? 4 : roof ? 10 : 8,
    w = s / n,
    h = w / (roof ? 1.65 : 2),
    gap = block ? 5 : roof ? 1.6 : 6;
  c.fillStyle = roof ? '#1c1918' : block ? '#766e61' : '#c7b4a0';
  c.fillRect(0, 0, s, s);
  for (let j = 0; j < Math.round(s / h); j++)
    for (let i = -1; i < n; i++) {
      const x = (i + (j % 2) * 0.5) * w,
        y = j * (s / Math.round(s / h));
      c.fillStyle = block
        ? '#b7b2a6'
        : roof
          ? '#6b615c'
          : ['#ae553d', '#9f5038', '#894033', '#bc6952'][Math.floor(rng() * 4)];
      c.fillRect(x + gap * 0.5, y + gap * 0.45, w - gap, s / Math.round(s / h) - gap);
      c.fillStyle = `rgba(22,11,4,${rng() * (block ? 0.1 : 0.24)})`;
      c.fillRect(x + gap * 0.5, y + gap * 0.45, w - gap, h - gap);
      c.fillStyle = gradient(c, x, y, x, y + h, [
        [0, '#0a0703b5'],
        [0.04, '#f2e4ca85'],
        [0.09, roof ? '#1b130bae' : '#ffffff04'],
        [0.34, '#24160200'],
        [0.9, '#1b130000'],
        [1, '#2518078a'],
      ]);
      c.fillRect(x, y, w, h);
      stroke(c, x + gap * 0.6, y + gap, x + gap * 0.6, y + h - gap, '#fff9d951', 2);
    }
  if (block)
    for (let i = 0; i < 9500; i++) {
      const x = rng() * s,
        y = rng() * s,
        r = 0.25 + rng() ** 5 * 2.3;
      circle(c, x, y + 0.7, r, '#fff8dc5a');
      circle(c, x, y, r, '#21160c58');
    }
}
const specs = {
  // color, size, mottling, grain, bump scale, roughness
  fence: ['#eeeee6', 1024, 0.1, 19, 0.009, 0.95],
  wood: ['#bd8751', 1024, 0.32, 21, 0.006, 0.78],
  block: ['#aea9a1', 1024, 0.22, 38, 0.013, 1],
  roof: ['#776355', 512, 0.17, 46, 0.012, 1],
  brick: ['#854638', 512, 0.21, 32, 0.011, 0.97],
  siding: ['#eee9dd', 512, 0.055, 12, 0.007, 0.83],
  concrete: ['#c6bfb3', 512, 0.28, 32, 0.009, 1],
  lawn: ['#82913d', 1024, 0.47, 46, 0.012, 0.98],
  bark: ['#65503c', 512, 0.68, 48, 0.04, 1],
  peg: ['#c0955f', 1024, 0.15, 22, 0.007, 0.87],
  cardboard: ['#d19c60', 512, 0.21, 24, 0.0018, 0.96],
  balsa: ['#e9c58a', 512, 0.31, 18, 0.002, 0.85],
  metal: ['#e0e0e0', 256, 0.06, 14, 0.0005, 0.37],
  tape: ['#c6c4bc', 256, 0.16, 18, 0.001, 0.54],
  enamel: ['#ffffff', 256, 0.034, 8, 0.00022, 0.35],
  rubber: ['#323032', 256, 0.1, 12, 0.0008, 0.85],
  carbon: ['#414652', 256, 0.07, 16, 0.0009, 0.5],
};
function surface(id) {
  const [base, s, strength, grain] = specs[id],
    c = canvas(s),
    rng = random(id.charCodeAt(0) * 83 + s);
  c.fillStyle = base;
  c.fillRect(0, 0, s, s);
  const wood = ['wood', 'fence', 'balsa', 'bark', 'metal'].includes(id);
  const vertical = ['fence', 'bark'].includes(id);
  if (id === 'wood' || id === 'fence') boards(c, rng, s, vertical);
  if (['roof', 'brick', 'block'].includes(id)) masonry(c, rng, s, id);
  if (id === 'siding')
    for (let y = 0; y < s; y += s / 8) {
      c.fillStyle = gradient(c, 0, y, 0, y + s / 8, [
        [0, '#433e37'],
        [0.035, '#756f67'],
        [0.11, '#c1baae'],
        [0.34, base],
        [0.95, '#fffdf3'],
        [1, '#cbc5b8'],
      ]);
      c.fillRect(0, y, s, s / 8);
    }
  if (id === 'lawn') {
    const cols = ['#d3cf63', '#677024', '#454e24', '#c4bd4d', '#6d832d', '#9ba840', '#baa95c'];
    for (let i = 0; i < 128000; i++) {
      const x = rng() * s,
        y = rng() * s;
      stroke(c, x, y, x + rng() * 14 - 7, y + rng() * 16 - 8, cols[i % 7], 0.6 + rng() * 1.8);
    }
  }
  if (id === 'peg')
    for (let y = 16; y < s; y += 32)
      for (let x = 16; x < s; x += 32) {
        circle(c, x, y + 1, 4.6, '#ebc68d');
        circle(c, x, y - 0.2, 4.1, '#6e4528');
        circle(c, x, y, 3.15, '#211912');
        circle(c, x, y + 1.8, 1.7, '#453622');
      }
  if (id === 'cardboard' || id === 'tape' || id === 'carbon') {
    for (let y = 0; y < s; y += 8) {
      stroke(c, 0, y, s, y, '#2e1d0933', 1.6);
      stroke(c, 0, y + 2, s, y + 2, '#fffbea28');
      if (id !== 'cardboard')
        for (let x = y % 16; x < s; x += 16) {
          c.fillStyle = '#fff9ed30';
          c.fillRect(x, y, 7, 5);
        }
    }
    if (id === 'cardboard') for (const x of [34, 262, 449]) stroke(c, x, 0, x + 4, s, '#613b2236', 2);
  }
  if (['enamel', 'metal', 'tape', 'concrete', 'wood', 'cardboard'].includes(id)) scuff(c, s * 2, rng);
  const layers = wood
    ? [
        [5, 9, 0.9],
        [8, 52, 0.42],
        [16, 190, 0.37],
        [24, s / 2, 0.29],
      ]
    : [
        [5, 5, 1],
        [13, 13, 0.48],
        [32, 32, 0.38],
        [85, 85, 0.27],
        [185, 185, 0.2],
      ];
  const field = noise(s, rng, vertical ? layers.map(([x, y, a]) => [y, x, a]) : layers),
    im = c.getImageData(0, 0, s, s),
    d = im.data;
  const packed = canvas(s),
    b = packed.createImageData(s, s);
  for (let i = 0; i < d.length; i += 4) {
    const m = (field[i] - 128) * strength,
      g = (rng() - 0.5) * grain;
    d[i] += m + g;
    d[i + 1] += m + g;
    d[i + 2] += m * 0.85 + g;
    b.data[i] = d[i + 1];
    b.data[i + 1] = 210 + g * 1.65 + (field[i] - 128) * 0.34;
    b.data[i + 3] = 255;
  }
  c.putImageData(im, 0, 0);
  packed.putImageData(b, 0, 0);
  return [texture(c), texture(packed, false)];
}
const surfaces = new Map(),
  materials = new Map();
export function pbr(id, color = 0xffffff, u = 1, v = 1, options = {}) {
  const key = JSON.stringify([id, color, u, v, options]);
  if (materials.has(key)) return materials.get(key);
  if (!surfaces.has(id)) surfaces.set(id, surface(id));
  const [map, height] = surfaces.get(id).map((source) => {
    if (u === 1 && v === 1) return source;
    const t = source.clone();
    t.repeat.set(u, v);
    return t;
  });
  const Type = options.clearcoat ? T.MeshPhysicalMaterial : T.MeshStandardMaterial;
  const mat = new Type({
    map,
    color,
    bumpMap: height,
    roughnessMap: height,
    bumpScale: specs[id][4],
    roughness: specs[id][5],
    metalness: id === 'metal' ? 0.9 : 0,
    ...options,
  });
  materials.set(key, mat);
  return mat;
}

// A soft sky, ground bounce, dark flags and bright strip lights in reflection space.
export function makeEnvironment(renderer) {
  const g = canvas(1024, 512);
  g.fillStyle = gradient(g, 0, 0, 0, 512, [
    [0, '#9fc4eb'],
    [0.39, '#ecf7ff'],
    [0.47, '#fefbef'],
    [0.525, '#393d3b'],
    [0.73, '#b59b74'],
    [1, '#534333'],
  ]);
  g.fillRect(0, 0, 1024, 512);
  for (const [x, w, h] of [
    [30, 124, 176],
    [320, 180, 197],
    [630, 140, 174],
    [888, 104, 166],
  ]) {
    g.fillStyle = '#252c35';
    g.fillRect(x, 240 - h * 0.65, w, h);
    g.fillStyle = '#fffdf3';
    g.fillRect(x + 7, 181, w * 0.15, 97);
    g.fillRect(x + w - 14, 154, 9, 156);
    g.fillStyle = '#b7c7cf';
    g.fillRect(x + 33, 171, w * 0.31, 77);
  }
  g.fillStyle = 'white';
  g.fillRect(212, 28, 240, 58);
  g.fillRect(515, 100, 54, 152);
  const e = texture(g);
  e.mapping = T.EquirectangularReflectionMapping;
  const gen = new T.PMREMGenerator(renderer),
    target = gen.fromEquirectangular(e);
  gen.dispose();
  e.dispose();
  return target.texture;
}

export function softSpot(size = 128, smoke = false) {
  const c = canvas(size),
    r = size / 2,
    rng = random(501);
  for (let i = 0; i < (smoke ? 100 : 1); i++) {
    const a = rng() * Math.PI * 2,
      d = smoke ? r * rng() * 0.62 : 0,
      w = smoke ? r * (0.16 + rng() * 0.24) : r;
    const x = r + Math.cos(a) * d,
      y = r + Math.sin(a) * d;
    const g = c.createRadialGradient(x, y, 0, x, y, w);
    g.addColorStop(0, smoke ? '#ffffff6a' : 'white');
    g.addColorStop(0.45, smoke ? '#ffffff35' : '#ffffff80');
    g.addColorStop(1, '#ffffff00');
    c.fillStyle = g;
    c.fillRect(x - w, y - w, w * 2, w * 2);
  }
  return texture(c, true, false);
}
