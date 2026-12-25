import { random } from './course.js';
import { texture } from './geometry.js';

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
