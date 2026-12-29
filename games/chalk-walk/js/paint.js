import { chalk, clamp, random, TAU } from './tuning.js';

export function surface(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  return canvas.getContext('2d');
}
export function oval(c, x, y, rx, ry, colour, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, TAU);
  c.fillStyle = colour;
  c.fill();
}
export function ramp(c, x, y, stops) {
  const g = c.createLinearGradient(0, 0, x, y);
  for (const [p, colour] of stops) g.addColorStop(p, colour);
  return g;
}

// Make all the tooth and pigment once, not a pixel readback per stroke.
// Periodic noise at several scales gives the clay both pits and broad stains.
export function noise(r) {
  const a = Float32Array.from({ length: 65536 }, () => r() - .5);
  return (x, y) => {
    const u = Math.floor(x), v = Math.floor(y), i = u & 255, j = v & 255;
    const ii = (i + 1) & 255, jj = ((j + 1) & 255) * 256;
    const dx = x - u, dy = y - v;
    return (a[j * 256 + i] * (1 - dx) + a[j * 256 + ii] * dx) * (1 - dy) +
      (a[jj + i] * (1 - dx) + a[jj + ii] * dx) * dy;
  };
}
export function grain(c, r, strength) {
  const { width, height } = c.canvas;
  const image = c.getImageData(0, 0, width, height), a = image.data;
  for (let i = 0; i < a.length; i += 4) {
    const n = (r() + r() - 1) * strength;
    a[i] += n; a[i + 1] += n; a[i + 2] += n;
  }
  c.putImageData(image, 0, 0);
}

const W = 256, H = W / 2;
const clays = [[202, 104, 73], [189, 86, 62], [212, 113, 81], [181, 87, 68], [207, 93, 66],
  [193, 95, 71], [224, 126, 88], [186, 81, 59], [207, 105, 71], [201, 99, 77]];
function clay(index, n, r) {
  const c = surface(W, H), image = c.createImageData(W, H), a = image.data;
  const [red, green, blue] = clays[index % clays.length];
  const left = index < clays.length;
  const dx = r() * W, dy = r() * W;
  for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) {
    const X = x + dx, Y = y + dy;
    const lumps = n(X / 16, Y / 14), pits = n(X / 3.7, Y / 3.3), sand = r();
    const bx = Math.min(x, W - 1 - x), by = Math.min(y, H - 1 - y);
    const chip = Math.max(0, -pits - .17) * 14 + Math.max(0, .065 - sand) * 23;
    const d = Math.min(bx, by, (bx + by - 6.5) * .7) + lumps * 2.8 + pits * 2 - chip * .72;
    if (d < 1.8) continue;
    const light = bx < by ? (x < H ? 1 : -1) * (left ? 1 : -.42) : (y < H / 2 ? 1 : -1) * (left ? .46 : 1);
    const bevel = d < 4 ? -73 : d < 7 ? 56 * light : d < 9 ? 27 * light : 0;
    const wear = 1 - clamp((d - 6) / 13);
    const speck = sand < .033 ? -43 : sand > .975 ? 49 : 0;
    const m = n(X / 45, Y / 40) * 37 + lumps * 22 + pits * 36 + (r() + sand - 1) * 22 + speck + bevel;
    a[k] = red + m; a[k + 1] = green + m + wear * 15; a[k + 2] = blue + m * .88 + wear * 17;
    a[k + 3] = clamp(d - 1.8) * 255;
  }
  c.putImageData(image, 0, 0);
  // Stray fissures of fired clay, not a perfectly regular bevel.
  for (let i = 0; i < 9; i++) {
    const x = r() * 221 + 16, y = r() * 102 + 13;
    c.beginPath(); c.moveTo(x, y);
    c.lineTo(x + r() * 7, y + r() * 4 - 2); c.lineTo(x + 10, y + r() * 4 - 2);
    c.strokeStyle = i & 1 ? '#561b1238' : '#ffdfac45'; c.lineWidth = r() + .25; c.stroke();
  }
  return c.canvas;
}

// One continuous, uneven back-and-forth rub. Strands of different widths
// follow each pass. Missing pigment exposes the *actual* underlying brick.
function rub(index, n, r) {
  const c = surface(W, H);
  c.lineCap = c.lineJoin = 'round';
  const slope = (r() - .5) * .27;
  for (let pass = 0; pass < 2; pass++) {
    const tilt = pass ? slope - .073 : slope + .073;
    for (let y = -9; y < H + 18; y += 9 + r() * 6) {
      const x0 = 6 + r() * 15, x1 = W - 6 - r() * 15, bow = r() * 18 - 9;
      const a = y - tilt * H, b = y + tilt * H;
      for (let i = 0; i < 14; i++) {
        const offset = (r() - .5) * 11;
        c.strokeStyle = i ? `rgba(255,255,255,${r() * .39})` : `rgba(255,255,255,${.18 + r() * .47})`;
        c.lineWidth = i ? r() * 1.75 + .45 : 11 + r() * 6;
        c.beginPath();
        c.moveTo(x0 + r() * 10, a + offset); c.quadraticCurveTo(H, y + offset + bow, x1 - r() * 9, b + offset);
        c.lineTo(x1 - 9, b + offset + 4); c.stroke();
      }
    }
  }
  const image = c.getImageData(0, 0, W, H), a = image.data;
  const shift = index * 31;
  for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) {
    const tooth = n((x + shift) / 2.7, y / 2.6), grain = r();
    const streak = n(x / 33, (y - slope * x + shift) / 2.4);
    const edge = Math.min(x, W - x, y, H - y) + tooth * 6 + n(x / 11, y / 9) * 8;
    const ink = a[k + 3] / 255;
    const pressure = (.17 + ink * .91) * (1.07 + tooth * .55 + streak * .42 + (grain - .5) * .39);
    const scratch = (grain < .05 || tooth < -.29) ? .12 + grain : 1;
    a[k + 3] = 255 * (clamp(pressure) * clamp(scratch) * clamp((edge - 5) / 9) + (r() < .046 ? .48 : 0));
    a[k] = a[k + 1] = a[k + 2] = clamp(-.24 + ink * .41 + grain * .22 + streak * .46 + tooth * .37) * 255;
  }
  return image;
}
function pigment(mask, colour) {
  const c = surface(W, H), image = c.createImageData(W, H), a = image.data;
  const rgb = colour.match(/\w\w/g).map(s => parseInt(s, 16));
  for (let k = 0; k < a.length; k += 4) {
    const light = mask.data[k] / 255;
    for (let i = 0; i < 3; i++) a[k + i] = rgb[i] + light * (272 - rgb[i]);
    a[k + 3] = mask.data[k + 3];
  }
  c.putImageData(image, 0, 0);
  return c.canvas;
}
export function materials() {
  const r = random(71), n = noise(r);
  const bricks = Array.from({ length: clays.length * 2 }, (_, i) => clay(i, n, r));
  const powders = Array.from({ length: 5 }, (_, i) => {
    const mask = rub(i, n, r);
    return chalk.map(([, colour]) => pigment(mask, colour));
  });
  return {
    clay: (seed, dir) => bricks[seed % clays.length + (dir > 0 ? 0 : clays.length)],
    powder: (seed, ink) => powders[(seed >>> 8) % powders.length][ink],
  };
}
