import * as T from '../../skyspine/vendor/three.module.min.js';
import { texture, mesh } from '../../skyspine/js/geometry.js';
import { random } from './course.js';

function ellipse(ctx, x, y, w, h, color, angle = 0) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, w, h, angle, 0, Math.PI * 2); ctx.fill();
}
function line(ctx, color, width, x, y, u, v) {
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(u, v); ctx.stroke();
}
// Baked panoramic far field. The close crops, tree lines and rolling road
// are geometry; only the distant ridge follows the camera.
export function sky(scene) {
  const rand = random(220), map = texture(4096, 1024, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, 545);
    ['#176ccd', '#3294ea', '#71c2ff', '#b9e4ff', '#fff4ce'].forEach((v, i) => sky.addColorStop([0, 0.38, 0.7, 0.89, 1][i], v));
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    // Wind-sheared streaks and sunlit cumulus banks, darker on the underside.
    for (let j = 0; j < 135; j++) {
      const x = rand() * w, y = 95 + rand() * 363;
      for (let i = 0; i < 14; i++) ellipse(c, x + rand() * 106, y - rand() * 9, 26 + rand() * 78, 0.4 + rand() * 3, '#ffffff07', -0.069);
    }
    function cloud(x, y, size) {
      c.save(); c.translate(x, y); c.scale(size, size);
      const lumps = Array.from({length: 70}, () => {
        const dx = rand() * 196 - 98, k = 1 - Math.abs(dx / 98);
        return [dx, -rand() * 28 * k, 5 + rand() * (12 + k * 23)];
      });
      for (const [u, v, r] of lumps) {
        const f = c.createLinearGradient(0, v - r * 0.8, 0, 12);
        f.addColorStop(0, '#fffef4c4'); f.addColorStop(0.45, '#ffffff78'); f.addColorStop(1, '#bad5ef21');
        ellipse(c, u, v, r * 1.28, r * 0.73, f);
      }
      for (let l = 0; l < 160; l++) ellipse(c, rand() * 225 - 112, rand() * 13 - 4, 5 + rand() * 33, rand() * 2, '#ffffff16');
      c.restore();
    }
    for (let i = 0; i < 34; i++) cloud(rand() * w, 380 + rand() * 108, 0.26 + rand() * 0.85);
    cloud(1640, 315, 1.45); cloud(2445, 312, 1.2);
    const glow = c.createRadialGradient(1430, 288, 1, 1430, 288, 416);
    glow.addColorStop(0, '#fffddd'); glow.addColorStop(0.18, '#fffed161'); glow.addColorStop(1, '#fffaef00');
    c.fillStyle = glow; c.fillRect(0, 0, w, h);
    for (let j = 0; j < 4; j++) {
      c.fillStyle = ['#93b7c6', '#81a9b1', '#79978c', '#8a9f74'][j];
      for (let x = 0; x < w; x++) {
        const a = x / w * 2 * Math.PI, y = 480 + j * 11 + Math.sin(a * 8 + j * 3) * 10 + Math.cos(a * 23 + j * 9) * 4;
        c.fillRect(x, y - rand() * 4, 1, h);
      }
    }
  });
  const geo = new T.CylinderGeometry(305, 305, 480, 96, 1, true);
  // Cylinder's centre faces down -Z. Mirror the UV, not the skyline.
  const dome = mesh(scene, geo, new T.MeshBasicMaterial({ map, side: T.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -10;
  return camera => dome.position.copy(camera.position);
}
function grain(c, w, h, rand, amount) {
  const img = c.getImageData(0, 0, w, h), data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = (rand() + rand() - 1) * amount;
    data[i] += n; data[i + 1] += n; data[i + 2] += n;
  }
  c.putImageData(img, 0, 0);
}
export function asphalt() {
  const rand = random(12);
  return texture(768, 1536, (c, w, h) => {
    c.fillStyle = '#898785'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1700; i++) ellipse(c, rand() * w, rand() * h, rand() * 60, rand() * 135, rand() > 0.45 ? '#d6ccbb0c' : '#251b1409');
    for (const x of [59, 245, 520, 709]) {
      for (let i = 0; i < 65; i++) {
        const a = x + rand() * 62 - 31;
        c.fillStyle = rand() < 0.25 ? '#e7ded006' : '#332e2b04'; c.fillRect(a, 0, rand() * 13, h);
      }
    }
    function crack(x, y, dx, dy, n, size) {
      for (let i = 0; i < n; i++) {
        const u = x + dx + (rand() - 0.5) * 9, v = y + dy + rand() * 8;
        line(c, '#eadcc775', size, x + 1.4, y, u + 1.4, v);
        line(c, '#352d2a94', size * (0.4 + rand()), x, y, u, v);
        if (size > 1.5 && rand() < 0.066) crack(u, v, rand() * 10 - 5, -2, 12, 0.9);
        x = u; y = v;
      }
    }
    for (let i = 0; i < 19; i++) crack(rand() * w, rand() * h, rand() - 0.5, 3, Math.floor(20 + rand() * 62), 1 + rand() * 1.6);
    for (const x of [0, w]) {
      const tint = c.createLinearGradient(x, 0, x ? x - 85 : 85, 0);
      tint.addColorStop(0, '#e2ca9a'); tint.addColorStop(1, '#c3bba400');
      c.fillStyle = tint; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 7200; i++) c.fillRect(x + (x ? -1 : 1) * rand() ** 3 * 72, rand() * h, rand() * 5, rand() * 6);
    }
    grain(c, w, h, rand, 57);
  });
}
export function crop(ploughed) {
  const rand = random(381, +ploughed);
  return texture(512, 512, (c, w, h) => {
    c.fillStyle = ploughed ? '#97623a' : '#a8a549'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 380; i++) ellipse(c, rand() * w, rand() * h, rand() * 40, rand() * 56, rand() < 0.5 ? '#46331222' : '#f9e77622');
    if (ploughed) {
      for (let x = 0; x < w; x += 16) {
        c.fillStyle = '#4b260d75'; c.fillRect(x, 0, 6, h);
        c.fillStyle = '#efb67a55'; c.fillRect(x + 7, 0, 4, h);
      }
    }
    for (let j = 0; j < 12500; j++) {
      const x = rand() * w, y = rand() * h;
      line(c, rand() > 0.5 ? '#f9e39858' : '#4635184f', rand() * 2, x, y, x + 2, y - rand() * 12);
    }
    grain(c, w, h, rand, 48);
  });
}
// Textured foliage cards: branches below clusters, dappled cool shadows,
// bright windward leaves. Alpha-tested so the crowns cast cut-out shadows.
export function tree(pine, variant) {
  const rand = random(87 + variant, +pine);
  return texture(512, 768, (c, w, h) => {
    const mid = w / 2, bark = pine ? '#45311f' : '#ede8d1';
    line(c, '#483f36', 15, mid, h, mid + 5, 128);
    line(c, bark, 10, mid - 2, h, mid + 3, 128);
    for (let i = 0; i < 68; i++) c.fillRect(mid - 6 + rand() * 6, 156 + rand() * 600, rand() * 10, rand() * 8);
    const fans = [];
    const levels = pine ? 39 : 24;
    for (let i = 0; i < levels; i++) {
      const t = i / levels, y = 540 - t * 437, s = i % 2 ? 1 : -1;
      const len = (pine ? (1 - t) * 177 : 153 * Math.sin(0.48 + t * 2.6)) * (0.46 + rand() * 0.63);
      const v = y + (pine ? 43 : -43) * rand();
      line(c, '#534934', 6, mid, y, mid + len * s, v);
      for (let j = 0; j < 5; j++) {
        const u = mid + s * len * j * 0.26, k = y + (v - y) * j * 0.26;
        fans.push({ u, k, r: (pine ? 16 + (1 - t) * 27 : 38 + rand() * 31) * (0.8 + rand() * 0.45) });
      }
    }
    const palette = pine ? ['#142e29', '#20432c', '#325433', '#537737', '#84a24f'] : variant ?
      ['#18381e', '#285421', '#507c22', '#78a42b', '#b8ce50'] : ['#163a2b', '#225129', '#396b2b', '#609430', '#9fb844'];
    for (const { u, k, r } of fans) {
      const bright = rand() + (520 - k) / 700 + (250 - u) / 390;
      for (let j = 0; j < 285; j++) {
        const a = rand() * Math.PI * 2, l = Math.sqrt(rand()) * r, dx = l * Math.cos(a), dy = l * Math.sin(a);
        const shade = Math.floor(bright + rand() * 1.9 - (dy + dx * 0.45) / r * 1.5);
        const leaf = palette[Math.max(0, Math.min(4, shade))];
        ellipse(c, u + dx, k + dy + (pine ? Math.abs(dx) * 0.45 : 0), 2 + rand() * 6, 1 + rand() * 4, leaf, a);
      }
    }
  });
}
export function grasses() {
  const rand = random(181);
  return texture(512, 128, (c, w, h) => {
    for (let i = 0; i < 940; i++) {
      const x = rand() * w, dx = rand() * 44 - 16, y = rand() * 94 + 24;
      const a = ['#6a7025', '#c4b94e', '#8f982d', '#e8cb71', '#fff39a'][Math.floor(rand() * 5)];
      line(c, a, 0.8 + rand() * 2.9, x, h, x + dx, y);
      if (rand() < 0.19) ellipse(c, x + dx, y, 1.8, 7, '#ffdc75', dx / 55);
    }
    for (let i = 0; i < 16; i++) ellipse(c, rand() * w, 56 + rand() * 42, 3.2, 3.8, i % 3 ? '#fffbd0' : '#fa5020');
  });
}
export function decal(text, color, bg = null, size = 86) {
  return texture(512, 128, c => {
    if (bg) { c.fillStyle = bg; c.fillRect(0, 0, 512, 128); }
    c.fillStyle = color; c.font = `italic 1000 ${size}px sans-serif`;
    c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText(text, 256, 69, 485);
  });
}
export function glow() {
  return texture(128, 128, c => {
    const f = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    f.addColorStop(0, '#fff'); f.addColorStop(0.36, '#ffffff92'); f.addColorStop(1, '#ffffff00');
    c.fillStyle = f; c.fillRect(0, 0, 128, 128);
  });
}
