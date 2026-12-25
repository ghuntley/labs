import { T, Batch, boxMesh, paint } from './gfx.js';
import { random, mix } from './physics.js';

function horizon(scene, rand, blocks) {
  // A painted 360-degree sky: high cirrus, small fair-weather banks and sun.
  const sky = paint(4096, 1024, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, 0, h * 0.56);
    for (const [p, col] of [[0, '#0046b0'], [.43, '#0079dc'], [.68, '#279ceb'], [.84, '#83cfff'], [.925, '#dcf5ff'], [1, '#c3d5dd']]) grad.addColorStop(p, col);
    c.fillStyle = grad; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 34; i++) {
      const x = rand() * w, y = 416 + rand() * 80, size = 19 + rand() * 42;
      for (let j = 0; j < 25; j++) {
        const a = rand() * 2 - 1, r = (1.05 - Math.abs(a)) * (0.1 + rand()) * size;
        c.fillStyle = `rgba(255,255,255,${0.025 + rand() * 0.068})`;
        c.beginPath(); c.ellipse(x + a * size * 1.52, y - r * .11, r + 19, r * .215, -.03, 0, 6.29); c.fill();
      }
    }
    for (let i = 0; i < 64; i++) {
      c.fillStyle = '#ffffff26'; c.beginPath();
      c.ellipse(rand() * w, 305 + rand() * 138, 15 + rand() * 140, rand() * 2.3, -.065, 0, 6.29); c.fill();
    }
    const sun = c.createRadialGradient(2670, 325, 4, 2670, 325, 270);
    sun.addColorStop(0, '#ffffff'); sun.addColorStop(.06, '#ffffeef2'); sun.addColorStop(.14, '#ffffdd88'); sun.addColorStop(1, '#fff8d000');
    c.fillStyle = sun; c.fillRect(2400, 55, 540, 540);
  });
  const dome = boxMesh(scene, new T.SphereGeometry(1900, 96, 48), new T.MeshBasicMaterial({ map: sky, side: T.BackSide, fog: false, depthWrite: false }));
  dome.rotation.y = Math.PI / 2;
  dome.renderOrder = -2;
  for (let layer = 0; layer < 3; layer++) {
    const v = [], colors = [], radius = 990 - layer * 125;
    for (let i = 0; i <= 280; i++) {
      const a = i * Math.PI / 140, x = radius * Math.sin(a), z = -radius * Math.cos(a);
      const height = (0.045 + 0.046 * Math.cos(a * 7 + layer) + 0.011 * Math.sin(a * 32) + rand() * 0.022) * radius + (2 - layer) * 19;
      v.push(x, Math.max(10, height), z, x, -23, z);
      const color = new T.Color([0x9fc8df, 0x77a7c8, 0x588fab][layer]);
      colors.push(...color.toArray(), ...color.lerp(new T.Color(0xccedf8), .66).toArray());
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    const ix = [];
    for (let k = 0; k < 560; k += 2) ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    g.setIndex(ix);
    boxMesh(scene, g, new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide }));
  }
  for (let i = 0; i < 310; i++) {
    const x = rand() * 1550 - 775;
    const h = 7 + rand() ** 3 * (23 + 52 * Math.cos(x * .017) ** 6);
    blocks.add(x, h / 2, 552 + rand() * 124, 6 + rand() * 12, h, 18, i % 3 === 0 ? 0x6282a8 : 0xb9c5d2);
  }
  return dome;
}

function bay(scene, rand, blocks) {
  const water = paint(1024, 512, (c, w, h) => {
    c.fillStyle = '#139bc0'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 8500; i++) {
      c.fillStyle = ['#116c9d50', '#80dec948', '#bdfbff61', '#ffffffb5'][i % 4];
      c.fillRect(rand() * w, rand() * h, rand() * (i % 4 === 3 ? 10 : 55), .5 + rand() * 1.5);
    }
  });
  water.repeat.set(13, 12);
  boxMesh(scene, new T.PlaneGeometry(1600, 1200, 96, 80), new T.MeshBasicMaterial({ map: water }), 0, -2, 190).rotation.x = -Math.PI / 2;
  for (let i = 0; i < 46; i++) {
    const x = rand() * 1000 - 500, d = 218 + rand() * 307;
    const l = 3 + rand() * 12;
    blocks.add(x, -.8, d, l, 1.2, 3.4, 0xfaffff);
    blocks.add(x + .6, .1, d, l * .5, 1.7, 2.1, 0xcce5ee);
    for (const side of [-1, 1]) blocks.add(x - l * 1.6, -1.7, d + side * 3, l * 2.3, .23, .8, 0x8af4f2, 0, -side * .15);
    if (i % 3) blocks.add(x, 4, d, .35, 10, .35, 0xffffff);
  }
  // Vermilion suspension bridge, disappearing into the far shore.
  const red = 0xf44d27, steel = 0xb83622;
  const location = t => [244 - t * .47, 184 + t];
  for (let t = -90; t < 390; t += 8) {
    const [x, d] = location(t);
    blocks.add(x, 13, d, 14, 2.2, 9.2, 0x4a4c5a, 0, .439);
    for (const side of [-6, 6]) {
      const cable = u => 18 + 54 * (((u + 100) % 190 - 95) / 95) ** 2;
      const y = cable(t), [x2, d2] = location(t + 8);
      blocks.beam(x + side, y, d, x2 + side, cable(t + 8), d2, .9, red);
      blocks.add(x + side, (y + 14) / 2, d, .29, y - 14, .29, steel);
      blocks.add(x + side, 14, d, .8, 3, 9.3, red, 0, .439);
    }
  }
  for (const t of [90, 280]) {
    const [x, d] = location(t);
    for (const off of [-6, 6]) {
      blocks.add(x + off, 36, d, 3.8, 79, 4.8, red);
      blocks.add(x + off, 1, d, 6.5, 8, 9, 0xd2c7b8);
    }
    for (const y of [9, 31, 48, 65, 70]) blocks.add(x, y, d, 14, 2.5, 4.2, red);
  }
}

function skyline(scene, rand, blocks, ground) {
  const glass = [0xacc6d6, 0x5a99b9, 0x95bbd0, 0xb7ddec, 0x94aabc];
  const groups = [0, 1, 2, 3].map(style => {
    const w = 384, h = 768;
    const tex = paint(w, h, c => {
      c.fillStyle = ['#cad3d9', '#7d98ae', '#296588', '#f6f4ec'][style]; c.fillRect(0, 0, w, h);
      const n = [10, 14, 18, 8][style], rows = [19, 24, 30, 14][style];
      for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
        const x = i * w / n, y = j * h / rows;
        const value = Math.floor(30 + rand() * 48 + (1 - j / rows) * 54 + 23 * Math.cos(i * .96));
        const pad = [3, 1, 1, 7][style];
        c.fillStyle = `rgb(${value - 25},${value + 26},${value + 55})`;
        c.fillRect(x + pad, y + 2, w / n - 2 * pad, h / rows * (style === 3 ? .56 : .87));
        if (rand() < .25) {
          c.fillStyle = '#edffff70'; c.fillRect(x + pad, y + 1, w / n - 2 * pad, h / rows * rand() * .7);
        }
      }
      for (let x = 0; x < w; x += w / n * 3) {
        c.fillStyle = style === 2 ? '#b7e2ff7a' : '#ffffff99'; c.fillRect(x, 0, 3, h);
      }
    });
    const geometry = new T.BoxGeometry(1, 1, 1, 3, 7, 3);
    return new Batch(scene, geometry, new T.MeshLambertMaterial({ map: tex }));
  });
  function tower(x, d, w, l, h, style) {
    ground.shadow(x, d, w, l, h);
    const trim = [0xf7f4e7, 0xbac6d5, 0x62798d, 0xfdf7ed][style];
    groups[style].add(x, h / 2, d, w, h, l, 0xffffff);
    blocks.add(x, h, d, w + .6, 1.45, l + .6, trim);
    blocks.add(x, h + .84, d, w - 1.2, .27, l - 1.2, 0x8d9aaa);
    blocks.add(x - w * .15, h + 2.1, d + 1, w * .37, 2.7, l * .46, glass[style]);
    for (let i = -1; i <= 1; i++) blocks.add(x + w * .24, h + 1.46, d + i * l * .25, w * .19, 1, l * .13, 0xf3f4ef);
    if (h < 29) return;
    for (const side of [-1, 1]) blocks.add(x + side * w * .46, h / 2, d - l / 2, w * .045, h, 1.2, trim);
    if (style % 2 === 1) {
      for (let y = 6; y < h - 1; y += 6) blocks.add(x, y, d, w + 1.1, .72, l + 1.1, trim);
    } else {
      blocks.add(x, h + 6, d, .38, 12, .38, 0x54596a);
      blocks.add(x, h + 11, d, .45, 2, .45, 0xff531f);
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) for (let j = -3; j < 6; j++) {
      const x = side * (83 + i * 31 + rand() * 4), d = j * 31 + rand() * 4;
      if (side === 1 && d > 80 && x < 230) continue;
      const h = 11 + rand() ** 2 * (i ? 54 : 34);
      tower(x, d, 14 + rand() * 12, 14 + rand() * 11, h, (i + j + 4) % 4);
    }
    for (let i = 0; i < 6; i++) {
      const x = side * (26 + i * 32);
      if (side < 0 || i >= 4) tower(x, 186, 18 + rand() * 9, 18, 9 + rand() * 14, (i + 1) % 4);
    }
  }
  tower(-55, 115, 25, 22, 68, 2); tower(-31, 122, 15, 21, 36, 0);
  tower(54, 136, 19, 23, 20, 1); tower(32, 148, 15, 22, 14, 3);
  tower(-96, 147, 22, 22, 83, 0); tower(-125, 168, 24, 23, 59, 1);
  tower(108, 100, 25, 20, 34, 3);
  for (const x of [85, 118, 148, 181, 211]) for (const d of [122, 151, 185]) {
    if (x > 150 && d > 155) continue;
    tower(x, d, 16 + rand() * 7, 16 + rand() * 5, 8 + rand() * 11, rand() < .6 ? 3 : 0);
  }
  for (const group of groups) group.finish();
}

// Paint the ground and its static cast shadows together, at 8 texels/metre.
function district(scene, rand, blocks) {
  let ctx;
  const tex = paint(2560, 1920, c => {
    c.scale(.625, .625);
    ctx = c;
    c.translate(2048, 1664); c.scale(8, -8);
    c.fillStyle = '#cacecd'; c.fillRect(-256, -176, 512, 384);
    c.fillStyle = '#7ebf50'; c.fillRect(-61, -90, 122, 192);
    c.fillStyle = '#76ad4a'; c.fillRect(-28, 105, 56, 99);
    for (let i = 0; i < 3500; i++) {
      c.fillStyle = rand() > .5 ? '#d1d75320' : '#31915625';
      c.beginPath(); c.arc(rand() * 116 - 58, rand() * 169 - 68, rand() * 3.9, 0, 6.29); c.fill();
    }
    c.fillStyle = '#d7d1b5';
    for (const x of [-44, -15, 11, 40]) c.fillRect(x, -72, 4, 174);
    for (const d of [-43, -8, 25, 60, 87]) c.fillRect(-61, d, 122, 4);
    for (const side of [-1, 1]) {
      c.beginPath(); c.arc(42 * side, 27, 13, 0, 6.29); c.lineWidth = 3; c.strokeStyle = '#e4dabe'; c.stroke();
      c.beginPath(); c.arc(42 * side, 27, 7.5, 0, 6.29); c.fillStyle = '#24bcd7'; c.fill();
      c.lineWidth = 1; c.stroke();
    }
    function avenue(x, d, width, length, rotation) {
      c.save(); c.translate(x, d); c.rotate(rotation);
      c.fillStyle = '#454f5a'; c.fillRect(-width / 2, 0, width, length);
      c.fillStyle = '#f7cc66'; c.fillRect(-.15, 0, .3, length);
      for (const side of [-1, 1]) for (let i = 0; i < length; i += 4) {
        c.fillStyle = '#f1f5f9'; c.fillRect(width * .25 * side, i, .16, 2);
      }
      c.restore();
    }
    for (let i = -7; i <= 7; i++) {
      if (Math.abs(i) > 1) avenue(i * 31, -176, Math.abs(i) === 2 ? 12 : 6, 382, 0);
      avenue(-256, i * 31 + 15, 6, 194, -Math.PI / 2); avenue(62, i * 31 + 15, 6, 194, -Math.PI / 2);
    }
    avenue(-256, 105, 9, 512, -Math.PI / 2); avenue(-256, 166, 8, 512, -Math.PI / 2);
    for (const side of [-1, 1]) for (const d of [-43, -8, 25, 60, 87]) for (let i = 0; i < 12; i++) {
      c.fillStyle = '#fff'; c.fillRect(side * (56 + i), d, .48, 2.7);
    }
  });
  boxMesh(scene, new T.PlaneGeometry(512, 384, 94, 72), new T.MeshBasicMaterial({ map: tex }), 0, 0, 16).rotation.x = -Math.PI / 2;
  for (const side of [-1, 1]) for (let j = 0; j < 4; j++) for (let i = 0; i < 23; i++) {
    const d = -63 + rand() * 214, x = 62 * side - 4.5 + j * 3;
    if (Math.abs(d - 105) < 6) continue;
    const col = [0xe2543b, 0xffffff, 0x334760, 0xe5ecf7, 0xf9b23a, 0x0085e9][i % 6];
    blocks.add(x, .55, d, 1.65, .9, 3.9, col);
    blocks.add(x, 1.17, d, 1.46, .6, 2.23, 0x27374c);
    blocks.add(x, 1.5, d, 1.42, .15, 1.73, col);
  }
  return {
    shadow(x, d, w, l, h) {
      ctx.fillStyle = '#15294559';
      ctx.beginPath();
      const xx = x - w / 2, dd = d - l / 2, dx = h * .63, dy = h * .36;
      ctx.moveTo(xx, dd); ctx.lineTo(xx + w, dd); ctx.lineTo(xx + w, dd + l);
      ctx.lineTo(xx + w - dx, dd + l + dy); ctx.lineTo(xx - dx, dd + l + dy); ctx.lineTo(xx - dx, dd + dy); ctx.fill();
    },
    shade(x, d, size) {
      ctx.fillStyle = '#1434425e'; ctx.beginPath(); ctx.ellipse(x - 2.2, d + 1.7, size * 1.4, size, -.5, 0, 6.29); ctx.fill();
    },
  };
}

function park(scene, rand, blocks, ground) {
  const leaves = new Batch(scene, new T.DodecahedronGeometry(1));
  const colors = [0x52a72c, 0x408831, 0x237142, 0x8cc333, 0x73b435, 0x2b9448];
  for (let i = 0; i < 800; i++) {
    const x = (i % 2 ? 1 : -1) * (i % 5 === 0 ? 54.4 : 14 + rand() * 40);
    const d = -49 + rand() * 151;
    if (Math.abs(Math.abs(x) - 42) < 14 && Math.abs(d - 27) < 14 || Math.abs(x) < 27 && d < 69 && d > -8 || Math.abs(d - 61) < 2.5) continue;
    const radius = 1.3 + rand() * 2.9, h = radius * (1.1 + rand() * 1.1);
    blocks.add(x, h / 2, d, .48, h, .49, 0x514034);
    const col = colors[Math.floor(rand() * colors.length)];
    leaves.add(x, h, d, radius, radius * 1.25, radius, col, rand(), rand());
    leaves.add(x - radius * .59, h - .17, d + .35, radius * .85, radius * .83, radius * .85, col, 0, rand());
    ground.shade(x, d, radius);
  }
  leaves.finish();
  const cloth = [0x1169f0, 0xffffff, 0xff5419, 0x18245a, 0xffc51a];
  const roofs = new Batch(scene, new T.ConeGeometry(1, 1, 4));
  const crowd = new Batch(scene, new T.BoxGeometry(1, 1, 1));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const d = i * 5.6 - 12;
      blocks.add(side * 25, 1.64, d, 5.2, 3.28, 5.2, 0xdedfe3);
      roofs.add(side * 25, 4.2, d, 4, 2.1, 4, cloth[i % 4], 0, Math.PI / 4);
      ground.shadow(side * 25, d, 5, 5, 4);
    }
    for (let row = 0; row < 9; row++) {
      const x = side * (10 + row * 1.08), h = 1 + row * .59;
      blocks.add(x, h / 2, 14, 1.1, h, 49, 0x394256);
      for (let i = 0; i < 71; i++) {
        const d = i * .68 - 10 + rand() * .22;
        if (rand() > .9) continue;
        const shirt = [...cloth, 0x242638, 0x3deaae, 0xe32936, 0xffedde][Math.floor(rand() * 9)];
        const y = h + rand() * .33;
        crowd.add(x, y + .73, d, .42, 1.28, .48, shirt, .07, rand());
        crowd.add(x, y + 1.51, d, .33, .34, .33, rand() > .44 ? 0xdf9b67 : 0x7d452d);
        if (i % 4 === 0) crowd.add(x, y + 1.48, d + .37, .16, .94, .15, shirt, .32);
      }
    }
    for (let i = 0; i < 11; i++) {
      const d = i * 6.8 - 13;
      blocks.add(side * 20, 5.5, d, .12, 11, .12, 0xfafaff);
      blocks.add(side * 20, 9, d - .59, .085, 4, 1.38, cloth[i % 3], 0, side * .45);
    }
  }
  roofs.finish(); crowd.finish();
}
export function city(scene) {
  const rand = random(390);
  const blocks = new Batch(scene);
  const dome = horizon(scene, rand, blocks);
  bay(scene, rand, blocks);
  const ground = district(scene, rand, blocks);
  skyline(scene, rand, blocks, ground);
  park(scene, rand, blocks, ground);
  blocks.finish();
  return dome;
}
