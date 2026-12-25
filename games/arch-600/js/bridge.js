import * as T from '../vendor/three.module.min.js';
import { height, zAt, slope, laneX, ROPE_BARS } from './race.js';
import { Batch, V, random, texture } from './shapes.js';

function concrete() {
  return texture(512, 512, (g, w, h) => {
    const rng = random(553);
    g.fillStyle = '#d9d5c6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 730; i++) {
      g.fillStyle = `rgba(63,56,44,${rng() * .026})`;
      g.fillRect(rng() * w, 0, rng() * 6 + 1, rng() * h);
    }
    for (let i = 0; i < 62000; i++) {
      g.fillStyle = rng() < .5 ? '#4c493f25' : '#ffffff25';
      g.fillRect(rng() * w, rng() * h, 1 + rng() * 2, 1 + rng() * 2);
    }
    for (let i = 0; i < w; i += 256) {
      g.fillStyle = '#736d63a6'; g.fillRect(i, 0, 2, h); g.fillRect(0, i, w, 1);
      g.fillStyle = '#ffffff9c'; g.fillRect(i + 2, 0, 2, h);
      for (let y = 45; y < h; y += 105) for (const x of [i + 38, i + 218]) {
        g.fillStyle = '#f7f1df'; g.beginPath(); g.arc(x, y + 1.8, 3, 0, 7); g.fill();
        g.fillStyle = '#797b75'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill();
      }
    }
    const shade = g.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, '#2a324544'); shade.addColorStop(.2, '#29282900'); shade.addColorStop(.96, '#29282900'); shade.addColorStop(1, '#40392755');
    g.fillStyle = shade; g.fillRect(0, 0, w, h);
  });
}
function banner(red, crest = false) {
  return texture(1024, 96, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, red ? '#ff7457' : '#1789ff');
    grad.addColorStop(.3, red ? '#fc2836' : '#0757ce');
    grad.addColorStop(1, red ? '#be0014' : '#092077');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.save(); g.transform(1, 0, -.24, 1, 18, 0);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = ['#fff', '#ffba19', '#ff3432'][i]; g.fillRect(20 + i * 27, 15, 19, 66);
    }
    if (crest) {
      for (let i = 0; i < 18; i++) {
        g.fillStyle = `rgba(0,12,69,${.04 + i * .012})`;
        g.fillRect(130 + 49 * i, 0, 30, h);
      }
      for (let i = 0; i < 3; i++) {
        g.fillStyle = ['#ec1738', '#fb4144', '#fff'][i];
        g.fillRect(739 + i * 39, 0, 30, h);
      }
    } else {
      g.font = '900 70px Arial,sans-serif'; g.fillStyle = '#fff'; g.fillText('ARCH', 135, 74);
      g.fillStyle = '#ffcc20'; g.fillText('600', 350, 74);
      g.font = 'bold 46px Arial,sans-serif'; g.fillStyle = '#fff'; g.fillText('B L O U K R A N S', 562, 64);
    }
    g.restore();
    g.fillStyle = '#fff8'; g.fillRect(0, 1, w, 2); g.fillRect(0, h - 4, w, 1);
  });
}
// Extrude the same cross section along the physical grip curve. UVs follow
// the formwork, so even the banner curves continuously around the crown.
function strip(scene, material, a, b, repeats, start = 0, end = 600, steps = 150) {
  const xyz = [], uv = [], indices = [];
  for (let i = 0; i <= steps; i++) {
    const bar = start + i / steps * (end - start);
    for (const [x, y] of [a, b]) xyz.push(x, height(bar) + y, zAt(bar));
    const u = (end - bar) / repeats;
    uv.push(u, 0, u, 1);
    if (i) { const k = i * 2; indices.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices); geo.computeVertexNormals();
  const m = new T.Mesh(geo, material);
  scene.add(m);
}

function anchor(batch, end) {
  const sign = end ? -1 : 1;
  const z = zAt(end ? 600 : 0) + sign * (end ? 2 : 3), y = height(end ? 600 : 0);
  const box = (color, x, h, s, w, d, l) => batch.add('box', color, V(x, y + h, z + s * sign), w, d, l);
  box(0xa8a69b, 6, -77, 19, 16, 150, 14);
  box(0x7d8082, 6, -5, 10, 16, 6, 14);
  box(0xd9d4c0, 6, -3.2, 6, 18, 1.8, 12);
  box(0x41495b, 1, -2.27, 2.7, 6, .1, 6);
  box(0xffb200, 1, -2.2, -.17, 6, .045, .17);
  for (let j = 0; j < 20; j++) box(j % 2 ? 0x151b26 : 0xf6f6ef, j * .3 - 2, -2.19, .09, .3, .04, .33);
  for (const x of [-2.1, 3.9]) {
    for (let j = 0; j < 6; j++) box(0xe7b428, x, -1.61, j + .25, .065, 1.3, .065);
    box(0xf6bd21, x, -.97, 2.7, .07, .07, 5.3);
    box(0xd83e2b, x, .04, 1.9, .13, 4.5, .13);
    box(0x094fad, x, 1.4, 1.92, .85, 2.1, .16);
    for (let i = 0; i < 3; i++) box(0xffffff, x, 1.4 + i * .29, 1.92, .85, .11, .17);
  }
}
function crew(scene) {
  const cast = new Batch(scene), uniform = [0xff4f26, 0x1253c6, 0xf4eeea, 0x1a3746, 0xffc223];
  return (t, visible) => {
    cast.reset();
    if (!visible) return;
    for (let i = 0; i < 10; i++) {
      const x = (i % 5 - 2) * 1.02 + (i < 5 ? .64 : 0), z = -160.2 - Math.floor(i / 5) * 1.13;
      const y = height(600) - 2.22, wave = Math.sin(t * 7 + i * 17), hop = Math.max(0, wave * .21);
      const color = uniform[i % 5], skin = [0xb36238, 0xffad78, 0x7e4932][i % 3];
      const at = (a, b) => V(x + a, y + b + hop, z);
      for (const s of [-1, 1]) {
        cast.link(0x213048, at(s * .13, .83), at(s * .16, .07), .107);
        cast.add('ball', 0x17202e, at(s * .16, .08), .116, .08, .17);
        cast.link(color, at(s * .17, 1.34), at(s * .37, 1.59 + wave * .22), .09);
        cast.link(skin, at(s * .37, 1.59 + wave * .22), at(s * (.36 + wave * .15), 1.88 + wave * .21), .071);
        cast.add('ball', skin, at(s * (.36 + wave * .15), 1.88 + wave * .21), .077, .105, .076);
      }
      cast.link(color, at(0, 1.41), at(0, .78), .254, 'taper');
      cast.add('ball', skin, at(0, 1.57), .146, .19, .14);
      cast.add('ball', i % 2 ? 0xffac23 : 0xfdf7e8, at(0, 1.71), .175, .112, .18);
      cast.add('box', 0x121927, V(x, y + 1.601 + hop, z + .118), .26, .067, .05);
    }
    cast.flush();
  };
}
// Each lane has a guide cable just above the rungs. The sliding clip stops
// at the last post even if the climber reaches out beyond it.
export const ropeAnchor = (bar, x = 0) => V(x - .51, height(bar) + .1, zAt(bar));
function safetyCables(work) {
  for (let lane = 0; lane < 8; lane++) {
    let previous;
    for (let b = 0; b <= ROPE_BARS; b++) {
      if (b % 5 && b !== ROPE_BARS) continue;
      const post = ropeAnchor(b, laneX(lane));
      if (previous) work.link(0x273e50, previous, post, .014, 'steel');
      work.link(b === ROPE_BARS ? 0xff5124 : 0xffbe19, post, V(post.x, height(b), post.z), .031);
      previous = post;
    }
  }
}

export function bridge(scene) {
  const work = new Batch(scene, 1600);
  const cement = new T.MeshLambertMaterial({ map: concrete(), side: T.DoubleSide });
  const underside = cement.clone(); underside.color.set(0x8e929c);
  strip(scene, cement, [.72, .15], [.72, 6.6], 12);
  strip(scene, cement, [14, 6.6], [14, .15], 12);
  strip(scene, underside, [14, .15], [.72, .15], 12);
  strip(scene, cement, [.72, 6.6], [14, 6.6], 12);
  const banners = [banner(false), banner(true), banner(false, true)].map(map => new T.MeshBasicMaterial({ map, side: T.DoubleSide }));
  for (let b = 1; b <= 600; b += 40) {
    const material = banners[b === 281 ? 2 : +(b % 120 === 81)];
    strip(scene, material, [.63, -.044], [.63, .64], 13.33, b, Math.min(600, b + 40), 20);
  }
  const pier = 0xd4d1bf, cap = 0xf3f0db;
  for (let j = -15; j <= 15; j++) {
    const z = j * 17, bottom = Math.abs(z) <= 156 ? height(300 - z / .52) + 5.7 : 110;
    for (const x of [2.65, 12.1]) {
      work.add('box', pier, V(x, (bottom + 230) / 2, z), 2.52, 230 - bottom, 1.98);
      work.add('box', cap, V(x, 229, z), 3, 1.2, 2.5);
    }
    work.add('box', 0x8c8b81, V(7, 229.95, z), 14, 1, 3.5);
  }
  work.add('box', 0xaba99f, V(7, 231, 0), 14, 2.1, 530);
  work.add('box', cap, V(7, 232.5, 0), 17, 1.55, 530);
  for (const x of [-1, 15]) {
    for (let i = -88; i <= 88; i++) work.add('box', 0x525d60, V(x, 233.72, i * 3), .13, 1.13, .14);
    work.add('box', cap, V(x, 234.21, 0), .18, .18, 530);
  }
  for (let b = 0; b <= 600; b++) {
    const y = height(b), z = zAt(b);
    work.link(0x171b25, V(-.87, y, z), V(8.2, y, z), .032, 'steel');
    work.link(0x919aa7, V(.538, y, z), V(.63, y, z), .05);
    work.add('box', 0x5a6373, V(.704, y + .051, z), .15, .28, .088, [slope(b), 0, 0]);
    if (b % 6 === 0) work.add('box', 0xa6a6a3, V(.694, y + 3.56, z), .053, 6.1, .06);
    if (b % 10 === 0) work.link(b % 100 ? 0xfc5530 : 0xffc322, V(-.87, y, z), V(-.815, y, z), .033);
  }
  safetyCables(work);
  anchor(work, false); anchor(work, true); work.flush();
  const detail = new Batch(scene), finish = crew(scene);
  return (p, t) => {
    detail.reset();
    for (let i = Math.max(0, Math.floor(p) - 15); i < Math.min(601, p + 17); i++) {
      const y = height(i), z = zAt(i);
      detail.link(0x929a9e, V(.565, y + .042, z), V(.565, y - .094, z), .018, 'steel');
      detail.link(0xe5e6e5, V(.565, y - .061, z), V(.565, y - .082, z), .026, 'disk');
      detail.link(0x070a0f, V(-.872, y, z), V(-.864, y, z), .025);
      detail.add('ball', 0xd6e1e9, V(.624, y + .61, z), .015, .015, .015);
    }
    detail.flush();
    finish(t, p > 508);
  };
}
