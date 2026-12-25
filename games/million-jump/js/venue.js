import { T, TAU, Batch, group, mesh, orientation, vec, random, canvas } from './geometry.js';
import { course, pointOn, sweetSpot, WATER } from './course.js';

const ink = '#141525',
  lime = '#d9ff15',
  magenta = '#ff2685',
  white = '#fff9f3';
const colour = { green: '#54fa39', pink: '#ff32aa', purple: '#9e46f6', black: '#353643' };
const rand = random(8327);
const pick = a => a[Math.floor(rand() * a.length)];
function grit(c, w, h, strength) {
  const pixels = c.getImageData(0, 0, w, h),
    p = pixels.data;
  for (let i = 0; i < p.length; i += 4) {
    const v = (rand() - 0.5) * strength;
    p[i] += v;
    p[i + 1] += v;
    p[i + 2] += v;
  }
  c.putImageData(pixels, 0, 0);
}
function text(c, str, x, y, size, color) {
  c.save();
  c.translate(x, y);
  c.transform(0.86, 0, -0.2, 1, 0, 0);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.font = `1000 ${size}px Arial, sans-serif`;
  c.lineWidth = size * 0.039;
  c.strokeStyle = color;
  c.strokeText(str, 0, 0);
  c.fillText(str, 0, 0);
  c.restore();
}
function promo(logo, bg, type) {
  return canvas(768, 384, (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.fillStyle = bg === ink ? '#383951' : bg === lime ? '#b8eb07' : '#fb0970';
    for (let i = -6; i < 10; i++) {
      c.beginPath();
      c.moveTo(i * 108, h);
      c.lineTo(i * 108 + 287, 0);
      c.lineTo(i * 108 + 355, 0);
      c.lineTo(i * 108 + 45, h);
      c.fill();
    }
    if (type === 'arrow') {
      c.fillStyle = ink;
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(53 + i * 212, 302);
        c.lineTo(204 + i * 212, 193);
        c.lineTo(53 + i * 212, 83);
        c.lineTo(185 + i * 212, 83);
        c.lineTo(338 + i * 212, 193);
        c.lineTo(185 + i * 212, 302);
        c.fill();
      }
    } else {
      c.drawImage(logo, 64, 12, 640, 363);
      if (type === 'led') {
        c.fillStyle = '#130f272b';
        for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
      }
    }
  });
}
function scoreboard(scene, logo) {
  const map = promo(logo, ink, 'led'),
    c = map.image.getContext('2d');
  const idle = c.getImageData(0, 0, 768, 384);
  panel(scene, map, 9.77, 5, 0, 5.54, -60.6, 0, true);
  let shown = -1;
  return count => {
    if (count === shown) return;
    shown = count;
    if (count === 0) c.putImageData(idle, 0, 0);
    else {
      c.fillStyle = ink;
      c.fillRect(0, 0, 768, 384);
      c.drawImage(logo, 16, 87, 353, 200);
      text(c, count === 8 ? 'CLEAN!' : 'OBSTACLES', 561, 92, 46, white);
      text(c, `${count}/8`, 561, 211, 184, lime);
      for (let i = 0; i < 8; i++) {
        c.fillStyle = i < count ? magenta : '#434257';
        c.fillRect(384 + i * 43, 305, 37, 18);
      }
      c.fillStyle = '#0806132e';
      for (let y = 0; y < 384; y += 4) c.fillRect(0, y, 768, 1);
    }
    map.needsUpdate = true;
  };
}
function surface(p) {
  const density = p.id ? 120 : 170;
  return canvas(Math.ceil(p.width * density), Math.ceil(p.length * density), (c, w, h) => {
    c.fillStyle = colour[p.top];
    c.fillRect(0, 0, w, h);
    c.save();
    c.scale(w / p.width, h / p.length);
    c.translate(p.width / 2, p.length / 2);
    const rect = (inset, thickness, color) => {
      c.strokeStyle = color;
      c.lineWidth = thickness;
      c.beginPath();
      c.roundRect(
        inset - p.width / 2,
        inset - p.length / 2,
        p.width - 2 * inset,
        p.length - 2 * inset,
        Math.max(0, p.radius - inset),
      );
      c.stroke();
    };
    const arrow = (y, k, color) => {
      c.save();
      c.translate(0, y);
      c.scale(k, k);
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(-1, 0.33);
      c.lineTo(0, -0.22);
      c.lineTo(1, 0.33);
      c.lineTo(1, 0.61);
      c.lineTo(0, 0.08);
      c.lineTo(-1, 0.61);
      c.closePath();
      c.fill();
      c.restore();
    };
    if (!p.id) {
      rect(0.11, 0.08, ink);
      rect(0.225, 0.023, '#ffffffc0');
      for (let i = -5.3; i < 6; i += 2.42) arrow(i, 1.45, ink);
      for (const side of [-1, 1]) for (let i = -5.9; i < 6; i += 0.33) c.fillRect(side * 1.68 - 0.02, i, 0.04, 0.04);
    } else if (p.shape === 'circle') {
      rect(0.055, 0.085, lime);
      rect(0.13, 0.042, ink);
      // The rectangular inlay makes the downhill yaw readable even on a disc.
      c.fillStyle = ink;
      c.fillRect(-1.46, -1.71, 2.92, 3.42);
      c.lineWidth = 0.04;
      c.strokeStyle = white;
      c.strokeRect(-1.38, -1.63, 2.76, 3.26);
      c.fillStyle = colour.green;
      c.fillRect(-0.21, -0.89, 0.42, 1.32);
      arrow(-1.09, 1.06, colour.green);
      text(c, `0${p.id}`, 0, 1.04, 1.14, white);
      for (const side of [-1, 1]) {
        c.fillStyle = lime;
        c.fillRect(side * 1.01 - 0.18, 1.03, 0.36, 0.12);
      }
    } else if (p.id === 8) {
      c.fillStyle = '#0003';
      for (let x = -4; x <= 4; x += 2) c.fillRect(x, -4, 0.02, 8);
      for (let y = -4; y <= 4; y += 2) c.fillRect(-5, y, 10, 0.02);
      for (let i = 0; i < 32; i++)
        for (let j = 0; j < 2; j++) {
          c.fillStyle = (i + j) % 2 ? ink : white;
          c.fillRect(-5 + i * 0.3125, 3.24 + j * 0.3125, 0.314, 0.314);
        }
      text(c, 'FINISH', 0, 2.12, 1, white);
    } else {
      rect(0.055, 0.085, p.shape === 'rail' ? colour.green : lime);
      rect(0.13, 0.041, ink);
      const size = Math.min(0.81, p.width * 0.31);
      arrow(-p.length / 2 + 0.54, size, ink);
      arrow(-p.length / 2 + 0.54 + size * 0.52, size, ink);
      text(c, `0${p.id}`, 0, 0.33, p.width * 0.57, ink);
      for (let i = 0; i < 18; i++) {
        const x = rand() * p.width - p.width / 2;
        c.fillStyle = '#22202f10';
        c.fillRect(x, rand() * p.length - p.length / 2, 0.008, rand() * 0.8);
      }
    }
    if (p.id) {
      // Leave the number and direction arrow clear between the corner marks.
      const { halfWidth, halfLength, v } = sweetSpot(p);
      const arm = Math.min(0.34, halfWidth * 0.62);
      c.beginPath();
      for (const x of [-1, 1]) for (const y of [-1, 1]) {
        c.moveTo(x * (halfWidth - arm), y * halfLength - v);
        c.lineTo(x * halfWidth, y * halfLength - v);
        c.lineTo(x * halfWidth, y * (halfLength - arm) - v);
      }
      c.strokeStyle = ink;
      c.lineWidth = arm * 0.52;
      c.stroke();
      c.strokeStyle = p.top === 'green' ? white : lime;
      c.lineWidth = arm * 0.3;
      c.stroke();
    }
    c.restore();
    grit(c, w, h, p.id === 8 ? 39 : 11);
  });
}
function panel(scene, map, w, h, x, y, z, angle = 0, unlit = false) {
  const props = { map, side: T.DoubleSide };
  const obj = mesh(
    scene,
    new T.PlaneGeometry(w, h),
    unlit ? new T.MeshBasicMaterial(props) : new T.MeshLambertMaterial(props),
    false,
  );
  obj.position.set(x, y, z);
  obj.rotation.y = angle;
  return obj;
}
function platforms(scene, b) {
  for (const p of course) {
    const a = p.width / 2,
      l = p.length / 2,
      r = p.radius;
    const shape = new T.Shape();
    if (r) {
      shape.moveTo(a - r, -l);
      shape.absarc(a - r, -l + r, r, -Math.PI / 2, 0);
      shape.absarc(a - r, l - r, r, 0, Math.PI / 2);
      shape.absarc(-a + r, l - r, r, Math.PI / 2, Math.PI);
      shape.absarc(-a + r, -l + r, r, Math.PI, 1.5 * Math.PI);
    } else {
      shape.moveTo(-a, -l);
      shape.lineTo(a, -l);
      shape.lineTo(a, l);
      shape.lineTo(-a, l);
    }
    const geo = new T.ShapeGeometry(shape, 16),
      uv = geo.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) / p.width + 0.5, uv.getY(j) / p.length + 0.5);
    const pad = group(scene);
    pad.position.set(p.x, 0, -p.s);
    pad.quaternion.copy(orientation(p));
    const top = mesh(pad, geo, new T.MeshLambertMaterial({ map: surface(p) }));
    top.rotation.x = -Math.PI / 2;
    const wall = mesh(
      pad,
      new T.ExtrudeGeometry(shape, {
        depth: r ? 0.37 : 1.4,
        bevelSize: 0.027,
        bevelThickness: 0.029,
        bevelSegments: 1,
        curveSegments: 16,
      }),
      new T.MeshLambertMaterial({ color: colour[p.wall] }),
    );
    wall.rotation.x = -Math.PI / 2;
    wall.position.y = r ? -0.401 : -1.431;
    if (!r) continue;
    // The piles stay plumb; their braces meet the tilted underside.
    b.rod([p.x, -1.65, -p.s], [p.x, -0.26, -p.s], 0.4, 0x191e2b, 12);
    b.rod([p.x, -0.6, -p.s], [p.x, -0.36, -p.s], 0.56, ink, 12);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const { x, y, s } = pointOn(p, sx * a * 0.58, sz * l * 0.52, -0.37);
        b.rod([p.x, -1.23, -p.s], [x, y, -s], 0.046, 0x292a37);
      }
    const badge = canvas(256, 96, (c, w, h) => {
      c.fillStyle = ink;
      c.fillRect(0, 0, w, h);
      text(c, `// 0${p.id}`, 126, 51, 89, white);
    });
    panel(pad, badge, 0.76, 0.285, 0, -0.211, l + 0.034, 0, true);
  }
}
const silver = 0xadb3c3;
function truss(b, x, z, h, w = 0.52) {
  for (const i of [-1, 1]) for (const j of [-1, 1]) b.box(x + (w * i) / 2, h / 2, z + (j * w) / 2, 0.068, h, 0.068, ink);
  for (let y = 0; y < h; y += w)
    for (const side of [-1, 1]) {
      b.rod([x - w / 2, y, z + (side * w) / 2], [x + w / 2, y + w, z + (side * w) / 2], 0.031, ink, 4);
      b.rod([x + (side * w) / 2, y, z - w / 2], [x + (side * w) / 2, y + w, z + w / 2], 0.031, ink, 4);
      b.box(x, y, z + (side * w) / 2, w, 0.047, 0.049, ink);
    }
}
function towers(b) {
  // Broken skyline, rooftop tanks, balconies, an ochre hammerhead crane.
  for (let i = 0; i < 52; i++) {
    const x = (rand() - 0.5) * 114,
      z = -78 - rand() * 54,
      w = 4 + rand() * 9,
      h = 6 + rand() ** 3 * 18;
    const stone = pick([0xbcc2d0, 0xe1e0d6, 0x97a4be, 0xb7b4ba, 0xf0dcc5]);
    b.box(x, h / 2, z, w, h, 7, stone);
    b.box(x, h + 0.64, z, w * 0.53, 1.27, 5, 0x949aae);
    for (let y = 2; y < h; y += 2.11) {
      b.box(x, y, z + 3.53, w - 0.49, 1.34, 0.13, 0x587390);
      b.box(x, y, z + 3.65, w + 0.26, 0.16, 0.32, white);
    }
    for (let j = 0; j < 3; j++) b.box(x + (j - 1) * 0.29 * w, h / 2, z + 3.62, 0.4, h, 0.22, stone);
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 14; i++) {
      const x = side * (26 + rand() * 16),
        z = -i * 6 + 6,
        h = 8 + rand() * 9;
      b.box(x, h / 2, z, 9, h, 7, 0xf3e3d5);
      for (let y = 2; y < h; y += 2.17) b.box(x, y, z, 9.23, 1.38, 7.22, 0x587692);
    }
  const crane = 0xf49223;
  for (const i of [-1, 1]) {
    b.box(15 + i * 0.57, 12, -73, 0.19, 24, 0.33, crane);
    b.box(11, 22 + i * 0.42, -73, 28, 0.157, 0.32, crane);
    b.rod([15, 25, -73], [11 + i * 13, 22, -73], 0.036, ink);
  }
  for (let i = 0; i < 22; i++) {
    b.rod([14.43, i, -73], [15.57, i + 1, -73], 0.088, crane, 4);
    b.rod([-3 + i * 1.25, 21.58, -73], [-1.75 + i * 1.25, 22.42, -73], 0.074, crane, 4);
  }
  b.box(14, 21, -73, 1.2, 1.6, 1.25, crane);
  b.box(15, 24, -73, 0.147, 3, 0.34, crane);
  b.box(23, 21.1, -73, 3, 1.31, 1.4, 0x717281);
  b.box(1, 18, -73, 0.044, 7, 0.064, ink);
}
function container(b, x, y, z, color) {
  b.box(x, y + 1.35, z, 6.55, 2.7, 2.7, color);
  for (let i = -13; i <= 13; i++) b.box(x + i * 0.236, y + 1.35, z, 0.095, 2.52, 2.8, color);
  for (const i of [-1, 1]) {
    b.box(x + i * 3.24, y + 1.35, z, 0.13, 2.7, 2.86, ink);
    b.box(x, y + 1.35 + i * 1.29, z, 6.55, 0.12, 2.87, color);
    for (const j of [-1, 1]) b.box(x + i * 3.303, y + 1.35, z + j * 0.71, 0.067, 2.48, 0.08, silver);
  }
  for (let i = 0; i < 3; i++) b.box(x - 2.41 + i * 0.24, y + 1.97, z + 1.413, 0.146, 0.67, 0.029, white);
}
function palm(b, x, y, z) {
  const h = 6 + rand() * 3.8,
    top = vec(x + 0.64, y + h, z);
  b.rod([x, y, z], top.toArray(), 0.226, 0x805237, 8, 0.112);
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4,
      l = 1.96 + rand() * 1.37,
      dy = rand() * 2.6;
    const v = (p, d) =>
      vec(
        top.x + Math.cos(a) * l * p - Math.sin(a) * d,
        top.y + dy * p - 2.4 * p * p + 1.4 * p,
        top.z + Math.sin(a) * l * p + Math.cos(a) * d,
      );
    const shade = pick([0x326c45, 0x406332, 0x639342, 0x548335]);
    for (const side of [-1, 1]) {
      const mid = v(0.55, side * 0.37);
      mid.y -= 0.19;
      b.tri(top, mid, v(1, 0), shade);
      b.tri(top, v(1, 0), mid, shade);
      b.tri(top, v(0.6, 0), mid, shade);
      b.tri(top, mid, v(0.6, 0), shade);
    }
  }
}
function fan(b, x, y, z, facing, crew = false) {
  const skin = pick([0xb06443, 0xf6bb93, 0x77402e, 0xe59768]),
    t = crew ? ink : pick([white, ink, ink, 0x945bde, 0xee5c42, lime, white, 0x19b5bf, magenta]);
  const s = 0.84 + rand() * 0.26,
    dx = Math.cos(facing),
    dz = -Math.sin(facing);
  const pt = (a, h, f = 0) => [x + (a * dx - f * dz) * s, y + h * s, z + (a * dz + f * dx) * s];
  const box = (a, h, f, w, l, d, c) => b.box(...pt(a, h, f), w * s, l * s, d * s, c, facing);
  const pants = pick([ink, 0x36506e, 0x35374a]);
  for (const i of [-1, 1]) {
    b.rod(pt(i * 0.09, 0.81), pt(i * 0.156, 0.048), 0.104, pants, 4, 0.072);
    box(i * 0.156, 0.056, 0.032, 0.12, 0.11, 0.23, white);
    const raised = rand() > 0.57;
    const elbow = crew ? pt(i * 0.214, 1.21, 0.21) : pt(i * 0.32, raised ? 1.46 : 0.961, 0.13);
    b.rod(pt(i * 0.18, 1.322), elbow, 0.077, t, 4, 0.063);
    b.rod(elbow, crew ? pt(i * 0.1, 1.52, 0.32) : pt(i * 0.42, raised ? 1.81 : 0.966, 0.345), 0.058, skin, 4, 0.042);
  }
  box(0, 1.076, 0, 0.429, 0.64, 0.277, t);
  box(0, 1.55, 0, 0.25, 0.321, 0.236, skin);
  const hair = pick([ink, ink, 0x683a29, 0x462438, 0xe7a647]);
  box(0, 1.692, -0.026, 0.29, 0.139, 0.279, hair);
  if (crew || rand() < 0.48) box(0, 1.654, 0.133, 0.28, 0.044, 0.277, crew ? ink : pick([white, t, ink]));
  else if (rand() < 0.6) box(0, 1.5, -0.115, 0.298, 0.38, 0.12, hair);
  if (crew || rand() < 0.32) box(0, 1.575, 0.122, 0.262, 0.06, 0.035, ink);
  else for (const i of [-1, 1]) box(0.062 * i, 1.564, 0.122, 0.026, 0.036, 0.011, ink);
  if (!crew && rand() < 0.4) box(0, 1.17, 0.141, 0.222, 0.093, 0.015, t === ink ? white : ink);
  if (crew) {
    box(0, 1.525, 0.33, 0.29, 0.22, 0.474, 0x292535);
    b.rod(pt(0, 1.55, 0.524), pt(0, 1.55, 0.75), 0.095, ink, 8, 0.121);
    b.rod(pt(0, 1.55, 0.75), pt(0, 1.55, 0.76), 0.072, 0x6092b0);
    for (let i = 0; i < 3; i++)
      b.rod(
        pt(0, 1.4, 0.44),
        pt(0.38 * Math.sin((TAU * i) / 3), 0, 0.49 + 0.364 * Math.cos((TAU * i) / 3)),
        0.023,
        ink,
        4,
      );
  }
}
function fence(b, x, z, length) {
  for (let y = 0.06; y < 1.16; y += 0.54) b.box(x, y, z, 0.054, 0.051, length, silver);
  for (let i = -length / 2; i <= length / 2; i += 0.31) b.box(x, 0.58, z + i, 0.022, 1.12, 0.024, silver);
  for (let i = -length / 2; i <= length / 2; i += 2.17) b.box(x, 0.039, z + i, 0.677, 0.077, 0.1, silver);
}
function festival(scene, b, logo) {
  const posters = [promo(logo, magenta), promo(logo, ink), promo(logo, lime, 'arrow')];
  const concrete = canvas(512, 256, (c, w, h) => {
    c.fillStyle = '#adabb1';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i++) {
      c.fillStyle = `rgba(37,33,54,${rand() * 0.09})`;
      c.fillRect(i, 0, rand() * 4, rand() * h);
    }
    c.fillStyle = '#42373d55';
    for (let i = 0; i <= w; i += 128) {
      c.fillRect(i, 0, 1, h);
      c.fillRect(0, i, w, 1);
    }
    for (let x = 20; x < w; x += 43) for (let y = 20; y < h; y += 43) c.fillRect(x, y, 2, 2);
    grit(c, w, h, 37);
  });
  concrete.wrapS = concrete.wrapT = T.RepeatWrapping;
  concrete.repeat.set(5, 1);
  const crowd = [new Batch(), new Batch()];
  const mural = canvas(1024, 256, (c, w, h) => {
    c.fillStyle = ink;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 56; i++) {
      c.fillStyle = pick(['#e91670', '#f94085', '#21cfd2', '#6251ae']);
      c.beginPath();
      c.arc(rand() * w, rand() * h, rand() * 94, 0, TAU);
      c.fill();
    }
    c.save();
    c.translate(0, 19);
    c.rotate(-0.039);
    for (const [word, x] of [
      ['GRIND', 231],
      ['//', 525],
      ['REPEAT', 807],
    ]) {
      text(c, word, x, 147, 133, ink);
      text(c, word, x, 125, 128, word === '//' ? lime : white);
    }
    c.restore();
    grit(c, w, h, 24);
  });
  for (const side of [-1, 1]) {
    const yaw = (-side * Math.PI) / 2;
    b.box(side * 12.1, -0.916, -29, 8, 1.83, 74, 0xb8afb0);
    b.box(side * 8.09, -1.066, -29, 0.15, 0.73, 72, 0x303444);
    panel(scene, concrete, 75, 5.88, side * 15, 2.91, -29, yaw);
    b.box(side * 14.58, 5.8, -29, 2.84, 0.27, 75, 0x747786);
    b.box(side * 14.01, 5.51, -29, 1.94, 0.29, 75, 0x42444f);
    for (let i = 0; i < 4; i++) panel(scene, mural, 9.6, 2.4, side * 14.98, 2.83, -6 - i * 16, yaw);
    fence(b, side * 9.3, -28, 65);
    for (let j = 0; j < 10; j++) {
      const z = -j * 6.55 - 1;
      container(b, side * 16.65, 5.94, z, pick([0x225379, 0xb23d26, 0xc85132, 0x177575]));
      if (j % 4 === 1) container(b, side * 17.3, 8.64, z, 0xb84926);
      b.box(side * 8.23, -0.013, z, 0.46, 0.16, 6.54, ink);
      panel(scene, posters[j % 3], 3.85, 1.08, side * 9.23, 0.57, z, yaw);
      if (j % 3 === 1) palm(b, side * 13.17, 0, z);
      for (let i = 0; i < 11; i++)
        fan(crowd[i % 2], side * (9.74 + rand() * 1.57), 0, z + 3 - i * 0.558, yaw + rand() * 0.6 - 0.3);
      if (j % 3 === 0) fan(b, side * 8.87, 0, z - 2, yaw - side * 0.33, true);
      if (j % 2 === 0) {
        b.box(side * 9.24, 2.57, z - 0.9, 0.052, 5.16, 0.052, ink);
        panel(scene, posters[j % 3], 2, 1.25, side * 9.24, 4.5, z, yaw + side * 0.93);
      }
    }
    for (let j = 0; j < 4; j++) {
      container(b, side * (8.16 + 6.63 * j), 0.04, -63, pick([0xaf3e30, 0x1f8692, 0x2e5777]));
      container(b, side * (8.16 + 6.63 * j), 2.8, -63, pick([0xffa026, 0xac422e, 0x19687a]));
      if (j < 2) panel(scene, posters[j], 4.76, 2.2, side * (8.16 + 6.63 * j), 4.1, -61.55);
    }
    truss(b, side * 5.26, -60.6, 8.6);
    truss(b, side * 4.6, -2.06, 5.4);
    palm(b, side * 8, 0, -59.5);
    fence(b, side * 2.76, -1.11, 11);
    b.box(side * 4.83, -0.732, -1.25, 5.9, 1.428, 12.67, 0x424051);
    for (let i = 0; i < 14; i++) fan(crowd[i % 2], side * (3.4 + rand()), 0, -5 + i * 0.6, yaw + 0.43);
    fan(b, side * 2.31, 0, -4.8, yaw + 0.15, true);
    fan(b, side * 4, 0, -55.88, yaw + side * 0.55, true);
    for (let j = 0; j < 6; j++) {
      b.box(side * 8.01, -0.63, -j * 10 - 6, 0.26, 0.64, 0.623, ink);
      b.box(side * 7.965, -0.63, -j * 10 - 6, 0.28, 0.246, 0.627, lime);
    }
  }
  b.box(0, -1, -63, 35, 1.964, 12, 0x858494);
  b.box(0, 5.54, -61, 10.37, 5.64, 0.7, ink);
  b.box(0, 8.38, -60.93, 11.25, 0.28, 0.74, ink);
  const scores = scoreboard(scene, logo);
  for (let i = 0; i < 19; i++) b.box(i * 0.54 - 4.86, 8.37, -60.514, 0.274, 0.155, 0.17, i % 2 ? lime : white);
  for (let i = 0; i < 27; i++) fan(crowd[i % 2], -7.6 + i * 0.58, 0, -62.05 + rand() * 0.55, rand() * 0.58 - 0.29);
  for (let i = 0; i < 2; i++) panel(scene, posters[i], 4.9, 2.08, i * 5.04 - 2.52, 1.18, -62.48);
  return { crowd: crowd.map(c => c.build(scene, false)), scores };
}
function ducks(scene) {
  const b = new Batch(),
    yellow = 0xffcf0b;
  b.ball(0, 0.061, 0, 0.136, 0.111, 0.181, yellow, 10);
  b.ball(0, 0.184, 0.093, 0.099, 0.099, 0.102, yellow, 10);
  b.ball(0, 0.161, 0.19, 0.06, 0.029, 0.06, 0xff6114);
  for (const i of [-1, 1]) {
    b.ball(0.067 * i, 0.21, 0.164, 0.014, 0.014, 0.014, ink, 5, 3);
    b.ball(0.111 * i, 0.08, -0.012, 0.036, 0.066, 0.087, 0xffbc05, 6, 4);
  }
  const first = b.build(scene, false),
    flock = [];
  for (let i = 0; i < 32; i++) {
    const duck = i ? first.clone() : first;
    scene.add(duck);
    duck.position.set((i % 2 ? 1 : -1) * (3.35 + rand() * 4.15), WATER, -6 - i * 1.56 - rand() * 1.9);
    duck.scale.setScalar(1 + rand() * 0.661);
    duck.rotation.y = TAU * rand();
    flock.push(duck);
  }
  return flock;
}
export function venue(scene, logo) {
  const b = new Batch(),
    skyline = new Batch();
  platforms(scene, b);
  towers(skyline);
  skyline.build(scene, false);
  const { crowd, scores } = festival(scene, b, logo),
    birds = ducks(scene);
  b.build(scene);
  return (time, count) => {
    scores(count);
    for (let i = 0; i < crowd.length; i++)
      crowd[i].position.y = (count === 8 ? 0.24 : 0.048) * Math.abs(Math.sin(time * (4.6 + i) + i));
    for (let i = 0; i < birds.length; i++) {
      birds[i].position.y = WATER + 0.016 * Math.sin(i + time * 3.5);
      birds[i].rotation.z = 0.083 * Math.sin(i + time * 2.77);
    }
  };
}
