import { TAU, random, clamp } from './tuning.js';
import { surface, oval, noise, ramp, grain } from './paint.js';

// Side scenery is a single scrolling strip. The soft canopy is a separate
// low-resolution mask so sunlight falls across pigment and clay alike.
function aggregate(c, x, w, h, rgb, r, contrast) {
  const p = surface(384, 384), image = p.createImageData(384, 384), a = image.data, n = noise(r);
  for (let v = 0, k = 0; v < 384; v++) for (let u = 0; u < 384; u++, k += 4) {
    const grit = r(), fleck = grit < .026 ? 39 : grit > .966 ? -26 : 0;
    const light = contrast * ((r() + r() - 1) * 18 + n(u / 3, v / 3) * 16 + n(u / 24, v / 24) * 12 + n(u / 96, v / 96) * 16 + fleck);
    a[k] = rgb[0] + light; a[k + 1] = rgb[1] + light; a[k + 2] = rgb[2] + light; a[k + 3] = 255;
  }
  p.putImageData(image, 0, 0);
  c.fillStyle = c.createPattern(p.canvas, 'repeat'); c.fillRect(x, 0, w, h);
}

function drain(c, x, y, size) {
  c.save(); c.translate(x, y); c.scale(size / 100, size / 100);
  c.fillStyle = '#27232a'; c.beginPath(); c.roundRect(-4, -3, 107, 145, 5); c.fill();
  c.fillStyle = '#877366'; c.fillRect(1, 3, 98, 137);
  c.fillStyle = '#5b5150'; c.fillRect(1, 1, 98, 136);
  c.fillStyle = '#413d41'; c.fillRect(4, 5, 91, 128);
  for (let i = 0; i < 9; i++) {
    const top = i * 13 + 12;
    c.fillStyle = '#968675'; c.fillRect(12, top + 2, 76, 9);
    c.fillStyle = '#211f26'; c.fillRect(12, top, 76, 9);
    c.fillStyle = '#51484a'; c.fillRect(46, top, 6, 10);
  }
  for (const a of [7, 92]) for (const b of [8, 129]) {
    oval(c, a, b + 1, 3, 3, '#241f24'); oval(c, a, b, 2.5, 2.5, '#a89883');
  }
  c.restore();
}
function road(c, edge, curb, unit, h, r) {
  aggregate(c, 0, edge, h, [66, 72, 85], r, .98);
  // Chipped lane paint.
  const stripe = edge - unit * .77;
  if (stripe > 0) {
    const len = h / Math.max(2, Math.round(h / (unit * 5.3)));
    for (let y = len * .09; y < h; y += len) {
      c.fillStyle = '#ffd174cd'; c.fillRect(stripe, y, unit * .15, len * .57);
      for (let i = 0; i < len * 1.7; i++) {
        c.fillStyle = r() < .4 ? '#fff7c864' : '#41414c8a';
        c.fillRect(stripe + .17 * unit * r() - 1, y + r() * len * .57, .6 + r() * 1.7, r() * 4);
      }
    }
  }
  if (edge > 2 * unit) drain(c, edge - 1.23 * unit, h * .72, unit * 1.15);
  const x = edge - curb * .44;
  c.save(); c.translate(x, 0);
  c.fillStyle = ramp(c, edge - x, 0, [[0, '#15132300'], [1, '#201922aa']]); c.fillRect(0, 0, edge - x, h);
  c.translate(edge - x, 0);
  aggregate(c, 0, curb, h, [212, 202, 184], r, 1.35);
  c.fillStyle = ramp(c, curb, 0, [[0, '#60534c'], [.09, '#81726acc'], [.13, '#fff4ddcc'], [.24, '#fff3d833'], [.9, '#a68e7a11'], [1, '#806a5fbf']]);
  c.fillRect(0, 0, curb, h);
  const dy = h / Math.max(2, Math.round(h / (5 * unit)));
  for (let i = 0; i < h - 1; i += dy) {
    c.fillStyle = '#63564e'; c.fillRect(0, i, curb, 3);
    c.fillStyle = '#fff7db'; c.fillRect(curb * .13, i + 3, curb * .82, 2);
    for (let j = 0; j < 16; j++) oval(c, r() * curb, i + 1 + r() * 2, r() * 3, r() * 3, '#594e4599');
  }
  c.restore();
}
function leaf(c, x, y, s, angle, yellow) {
  c.save(); c.translate(x, y); c.rotate(angle); c.scale(s, s);
  c.beginPath(); c.moveTo(-1, 0); c.quadraticCurveTo(0, -.81, 1, 0); c.quadraticCurveTo(.04, .92, -1, 0);
  c.shadowColor = '#25101dc0'; c.shadowOffsetY = s * .14; c.shadowBlur = s * .12;
  c.fillStyle = yellow ? '#ffce45' : '#ef8f37'; c.fill(); c.shadowColor = 'transparent';
  c.beginPath(); c.moveTo(-1, 0); c.quadraticCurveTo(.04, .92, 1, 0);
  c.quadraticCurveTo(-.2, .15, -1, 0); c.fillStyle = yellow ? '#da8d23' : '#c35a2d'; c.fill();
  c.beginPath(); c.moveTo(-1.38, -.13); c.quadraticCurveTo(-.46, .19, .79, .02);
  c.strokeStyle = '#ffe89a'; c.lineWidth = .05; c.stroke(); c.restore();
}
function daisy(c, x, y, size, r) {
  const petals = 7 + Math.floor(r() * 5);
  oval(c, x + size * .23, y + size * .39, size, size * .78, '#1a471f73');
  for (let i = 0; i < petals; i++) {
    const a = i * TAU / petals + r() * .18;
    oval(c, x + Math.cos(a) * size * .6, y + Math.sin(a) * size * .58, size * (.47 + r() * .14), size * .24,
      i % 3 ? '#fffbed' : '#fff3cb', a);
  }
  oval(c, x, y, size * .37, size * .34, '#d97712');
  oval(c, x, y - size * .07, size * .32, size * .28, '#ffca21');
  oval(c, x - size * .08, y - size * .16, size * .16, size * .1, '#ffeb68');
}
function grass(c, x, w, h, u, r) {
  const n = noise(r), width = w - x;
  // Lay the sod from back to front so the blade tips overlap.
  const pitch = Math.max(3, u * .069);
  c.fillStyle = '#47773b'; c.fillRect(x, 0, width, h);
  for (let y = -pitch; y <= h + pitch * 5; y += pitch) {
    for (let i = x; i < w + pitch; i += pitch) {
      const a = i + r() * pitch, b = y + r() * pitch;
      const depth = Math.min(b, h - b) / u;
      const light = n(a / u, depth) + n(a / u * 3, depth * 3) * .33 + (r() - .5) * .6;
      const d = clamp(.55 + light * .87 - .26 * (a - x < u * .26));
      c.fillStyle = `rgb(${55 + d * 119},${108 + d * 96},${52 + d * 31})`;
      const len = (1.4 + r() * 3) * pitch, bend = (r() - .62) * len * 1.45;
      c.beginPath(); c.moveTo(a - pitch, b); c.quadraticCurveTo(a - pitch, b - len * .58, a + bend, b - len);
      c.quadraticCurveTo(a + pitch * .5, b - len * .5, a + pitch * .7, b); c.fill();
    }
  }
  for (let i = 0; i < width * h / (u * u) * 2; i++) {
    const a = x + r() * width, b = .24 * u + r() * (h - .48 * u), s = (.045 + r() * .063) * u;
    for (let j = 0; j < 5; j++) {
      const z = j / 5 * TAU + .16 * r();
      const X = a + Math.cos(z) * s, Y = b + Math.sin(z) * s;
      oval(c, X + 1, Y + s * .46, s, s * .69, '#2447267a', z);
      oval(c, X, Y, s, s * .69, j % 2 ? '#669f36' : '#7fb937', z);
      oval(c, X, Y - .27 * s, s * .8, s * .29, '#b6d84699', z);
    }
  }
  for (let i = 0; i < width * h / (u * u) * .21; i++) {
    const a = x + r() * width, b = r() * h;
    for (let j = 0; j < 6; j++) {
      const X = Math.max(x + .04 * u, a + u * (r() - .5) * 1.6), Y = b + u * (r() - .5) * 1.5;
      if (Y > u * .23 && Y < h - u * .23) daisy(c, X, Y, Math.max(3, (.058 + r() * .133) * u), r);
    }
  }
}

function canopy(w, h) {
  const c = surface(w / 5, h / 5), r = random(372);
  const W = c.canvas.width, H = c.canvas.height;
  // A small mask, bilinearly enlarged, also works on WebKit without ctx.filter.
  for (let i = 0; i < 90; i++) {
    const right = i < 56;
    const x = W * (right ? .585 + r() * .53 : -.1 + r() * .52);
    const y = H * (right ? r() * .42 - .15 + (x / W - .8) * .69 : .83 + r() * .29 - x / W * .25);
    const rad = Math.min(W, H) * (.035 + r() * .069);
    for (let j = 0; j < 29; j++) {
      const a = r() * TAU, s = Math.sqrt(r()) * rad;
      oval(c, x + Math.sin(a) * s, y + Math.cos(a) * s, rad * (.12 + r() * .4), rad * .135, '#29233a85', a + .85);
    }
  }
  const shade = document.getElementById('shade');
  shade.width = W; shade.height = H;
  const blur = shade.getContext('2d');
  blur.globalAlpha = .16;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    blur.drawImage(c.canvas, i * .8, j * .8);
  }
}

export function street({ w, h, unit, rise, left, right, wide, dpr }, mat) {
  const r = random(273), edge = wide ? unit * .9 : unit * .61, curb = edge * .75;
  const ratio = Math.min(1.45, dpr);
  const rows = Math.ceil(h / (2 * rise)), height = rows * 2 * rise;
  const c = surface(w * ratio, height * ratio);
  c.scale(ratio, ratio);
  aggregate(c, 0, w, height, [107, 78, 66], r, 1.8);
  road(c, left - edge - curb, curb, unit, height, r);
  for (let j = 0; j < rows; j++) {
    for (const x of [left - edge, right]) {
      c.save(); c.translate(x + edge / 2, (2 * j + 1) * rise); c.rotate(Math.PI / 2);
      c.drawImage(mat.clay(Math.floor(r() * 9), 1), -rise, -edge / 2, 2 * rise, edge);
      c.fillStyle = '#6a382533'; c.fillRect(-rise, -edge / 2, 2 * rise, edge); c.restore();
    }
  }
  grass(c, right + edge, w, height, unit, r);
  for (let i = 0; i < 12; i++) {
    const x = i < 5 ? left - edge - (i < 3 ? .4 : 1.5) * unit : right + edge + r() * (w - right - edge);
    leaf(c, x, (i + .5) * height / 12, unit * (.13 + r() * .23), r() * TAU, i % 3);
  }
  grain(c, r, 11);
  canopy(w, h);
  return (ctx, offset, extent) => {
    for (let y = offset % height - height; y < extent; y += height) {
      ctx.drawImage(c.canvas, 0, y, w, height + .5);
    }
  };
}
