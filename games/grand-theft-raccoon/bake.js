import * as THREE from 'three';
import { VENUES, hash } from './rules.js';

function sheet(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}
// One row of irradiance/visibility charts. The wall is recessed between pilasters,
// the shop window under an awning, the prop inside a ground contact hemisphere.
// Integrate unblocked sky samples and a warm bounce once, never per building.
function lightmaps() {
  const side = 64,
    charts = 16,
    c = sheet(side * charts, side),
    data = c.createImageData(c.canvas.width, side);
  for (let tile = 0; tile < charts; tile++) {
    const wall = tile === 1 || tile === 3 || tile === 7,
      awning = tile === 3 ? 0.29 : wall ? 0.09 : 0.013;
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++) {
        const u = (x + 0.5) / side,
          v = (y + 0.5) / side;
        let sky = 0;
        for (let r = 0; r < 32; r++) {
          const a = (Math.PI * 2 * r) / 32,
            reach = awning * (0.55 + (r % 4) * 0.32);
          if (v + Math.sin(a) * reach < 0 || Math.min(u, 1 - u) < Math.abs(Math.cos(a)) * reach * 0.38) continue;
          sky++;
        }
        const ao = (0.37 + (0.63 * sky) / 32) * (1 - (wall ? 0.65 : 0.23) * Math.pow(v, 5));
        const bounce = tile === 1 || tile === 3 ? Math.exp(-6 * Math.abs(v - 0.76)) : 0;
        const i = 4 * (y * side * charts + tile * side + x);
        data.data.set([255 * Math.min(1, ao + 0.28 * bounce), 244 * ao, 249 * ao + 5, 255], i);
      }
  }
  c.putImageData(data, 0, 0);
  const tex = new THREE.CanvasTexture(c.canvas);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}
function signs() {
  const c = sheet(2048, 1024),
    colours = ['#ff5094', '#5cfedb', '#ffa636', '#ff6867', '#7ffff8', '#ffdc72'];
  const names = [
    ...VENUES,
    'SHELL  MART',
    'PALM  CLUB',
    'MOTEL',
    'ANIMAL CONTROL',
    'KEYS',
    'HIDEOUT',
    'LATE  BITES',
    'CAR WASH',
  ];
  names.forEach((name, n) => {
    c.save();
    c.translate((n % 4) * 512 + 256, Math.floor(n / 4) * 256 + 128);
    const hue = colours[n % colours.length];
    c.fillStyle = '#180e2e';
    c.fillRect(-256, -128, 512, 256);
    c.shadowBlur = 17;
    c.shadowColor = hue;
    c.lineWidth = 6;
    c.strokeStyle = hue;
    c.beginPath();
    c.roundRect(-242, -113, 484, 226, 25);
    c.stroke();
    c.fillStyle = '#fff7c2';
    c.font = '900 26px Barlow, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(n < 4 ? '★    O P E N    2 4 H    ★' : '★    S U N S E T   K E Y S    ★', 0, 68, 412);
    c.transform(1, -0.045, -0.14, 1, 0, -15);
    c.font = '900 138px Condensed, sans-serif';
    c.fillStyle = hue;
    c.lineWidth = 8;
    c.strokeText(name.toUpperCase(), 0, 0, 431);
    c.fillText(name.toUpperCase(), 0, 0, 431);
    c.fillStyle = '#fff7dc';
    c.shadowBlur = 0;
    c.fillText(name.toUpperCase(), 0, 0, 431);
    c.restore();
  });
  // Shop interiors, louvres and hotel windows share the lettering atlas.
  for (let t = 0; t < 4; t++) {
    c.save();
    c.translate(t * 512, 768);
    c.fillStyle = '#221e42';
    c.fillRect(0, 0, 512, 256);
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 8; i++) {
        const value = hash(t, i, j) % 10;
        c.fillStyle = [
          '#fb7644',
          '#ffdd91',
          '#fff3bc',
          '#71d6db',
          '#e5718a',
          '#7a577d',
          '#483b63',
          '#263152',
          '#332342',
          '#482952',
        ][value];
        c.fillRect(9 + i * 64, 10 + j * 64, 47, 32);
        c.fillStyle = '#372c4d';
        c.fillRect(23 + i * 64, 9 + j * 64, 3, 35);
        c.fillStyle = '#836a88';
        c.fillRect(i * 64, 48 + j * 64, 64, 4);
      }
    c.restore();
  }
  const tex = new THREE.CanvasTexture(c.canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
export function bake() {
  const size = 256,
    data = new Uint8Array(size * size * 4);
  for (let i = 0; i < data.length; i++) data[i] = hash(93287, i, 866) & 255;
  const noise = new THREE.DataTexture(data, size, size);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.generateMipmaps = true;
  noise.minFilter = THREE.LinearMipMapLinearFilter;
  noise.magFilter = THREE.LinearFilter;
  noise.needsUpdate = true;
  return { noise, signs: signs(), lightmaps: lightmaps() };
}
