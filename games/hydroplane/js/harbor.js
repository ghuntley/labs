import * as T from '../vendor/three.module.min.js';
import { bake, beam, box, cyl, group, panel, patch, rng, surface } from './mesh.js';
import { deck, halfWidth, pier, pierHeight, pillars, ramp } from './physics.js';

const navy = 0x103459, dark = 0x172839, ice = 0xf5fbff, rail = 0xc4d4de, orange = 0xff5309;
const random = rng(981);
function sign(text, bg = null, ink = '#fff') {
  return new T.MeshBasicMaterial({ transparent: !bg, map: surface(512, 128, (c, w, h) => {
    if (bg) { c.fillStyle = bg; c.fillRect(0, 0, w, h); }
    c.fillStyle = ink;
    c.font = '900 108px sans-serif'; c.textAlign = 'center';
    c.fillText(text, 256, 101, 495);
  }) });
}
const hazard = new T.MeshBasicMaterial({ map: surface(1024, 128, (c, w, h) => {
  c.fillStyle = '#ffcc00'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#10141e'; c.transform(1, 0, -.75, 1, 0, 0);
  for (let x = -64; x < w + 200; x += 128) c.fillRect(x, 0, 64, h);
}), side: T.DoubleSide });
function pavement(n) {
  const tex = surface(512, 512, (c, w, h) => {
    c.fillStyle = '#a7a7a2'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 39000; i++) {
      c.fillStyle = random() < .5 ? '#ede5d929' : '#433f3b21';
      c.fillRect(random() * w, random() * h, random() * 3.5, random() * 2);
    }
    for (const x of [120, 390]) {
      for (let i = 0; i < 40; i++) {
        c.fillStyle = '#14122408'; c.fillRect(x + random() * 42, random() * h - 140, random() * 4, 350);
      }
    }
    c.strokeStyle = '#585451'; c.lineWidth = 2; c.strokeRect(0, 0, w, h);
    c.strokeStyle = '#deddda'; c.strokeRect(2, 2, w, h);
  });
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(4, n);
  return new T.MeshLambertMaterial({ map: tex });
}
const letters = [sign('FOLK'), sign('OKUDAM')];
const walls = [0xc53223, 0x008383, 0x2869ae, 0xe96e27, 0x265457, 0x974431];
function container(parent, x, y, z, i) {
  const g = group(parent, x, y, z), color = walls[i % walls.length];
  box(g, color, 0, 1.4, 0, 7.9, 2.79, 3);
  for (let j = 0; j < 26; j++) box(g, color, j * .3 - 3.76, 1.39, 1.52, .15, 2.62, .071);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 10; j++) box(g, color, 3.97 * s, 1.39, j * .3 - 1.35, .075, 2.61, .136);
    box(g, color, 0, 1.4 + s * 1.32, 0, 8, .12, 3.15);
    box(g, 0x36444f, s * 3.86, 2.695, 1.59, .16, .12, .051);
  }
  panel(g, letters[i % 2], 0, 1.45, 1.59, 5.28, 1.41);
}
function crane(parent, x, z, scale) {
  const red = 0xef5124, g = group(parent, x, 2, z);
  g.scale.setScalar(scale);
  for (const s of [-1, 1]) {
    beam(g, red, [s * 5, 0, 0], [s * 2, 15, 0], 1.1);
    beam(g, red, [s * 2, 15, 0], [s * .8, 26, 0], .64);
    beam(g, dark, [s * .8, 26, 0], [s * 12 + 3, 16, 0], .12);
    box(g, red, 3.5, 15 + s * .77, 0, 29, .58, 1.32);
  }
  for (let i = -10; i < 18; i++) beam(g, red, [i, 14.3, 0], [i + 1, 15.7, 0], .2);
  box(g, ice, 0, 16.75, 0, 4.2, 1.55, 2.1);
  box(g, navy, 1, 16.85, 1.08, 1.8, .73, .04);
  for (const dx of [-1.6, 1.6]) box(g, dark, 12 + dx, 11.6, 0, .09, 6, .1);
  box(g, red, 12, 8.5, 0, 4, .6, 1);
}
export function harbor(parent) {
  const g = group(parent);
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    box(g, 0x596771, 86 * s, .45, -11, 56, 2.6, 58);
    for (let j = 0; j < 8; j++) for (let k = 0; k < 1 + 3 * random(); k++)
      container(g, s * (62 + (j % 6) * 8), 1.8 + k * 2.8, 10 - 6 * Math.floor(j / 6), i + j + k);
    crane(g, s * 78, -6, 1.03);
    crane(g, s * 54, -28, .72);
    crane(g, s * 102, -11, 1.29);
  }
  // Layers of coastal headlands and the distant port skyline.
  for (let j = 0; j < 3; j++) {
    const pts = [], indices = [];
    for (let i = 0; i < 401; i++) {
      const x = (i - 200) * 3, z = -205 + j * 28;
      const y = Math.max(0, (22 - j * 6 + 11 * Math.sin(i * .14 + j * 4) +
        3 * Math.sin(i * .45) + random() * 4) * Math.min(1, Math.abs(x + 5) / 95));
      pts.push([x, -3, z], [x, y, z]);
      if (i) indices.push(2*i-2, 2*i, 2*i+1, 2*i-2, 2*i+1, 2*i-1);
    }
    patch(g, [0x799bc1, 0x4b83a0, 0x296680][j], pts, indices);
  }
  for (let i = 0; i < 80; i++) {
    const x = (random() - .5) * 420;
    if (Math.abs(x) > 20) box(g, 0xb5c4cb, x, 0, -124, 1 + random() * 8, 3 + random() * 18, 5);
  }
  return bake(g);
}
export function runway(parent) {
  const g = group(parent), z = (pier + 18) / 2;
  box(g, 0x53565a, 0, pierHeight - 1.06, z, 16, 2, z * 2);
  panel(g, pavement(36), 0, pierHeight, z, 16, z * 2).rotation.x = -Math.PI / 2;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 20; i++) {
      const strip = panel(g, hazard, s * 7.54, pierHeight + .014, 4 + i * 8, 8, .79);
      strip.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    }
    for (let i = 0; i < 16; i++) {
      const x = s * 7.2, d = i * 10 + 4;
      cyl(g, dark, x, 1, d, .208, .7);
      cyl(g, dark, x, 1.36, d, .33, .116);
      cyl(g, 0xffc300, x, 1.21, d, .211, .19);
      box(g, ice, s * 6.5, pierHeight + .007, d, .16, .013, 4.4);
    }
    box(g, 0x808385, s * 16, -.1, 99, 16, 1.5, 120);
    for (let i = 0; i < 12; i++) {
      const d = 44 + i * 9;
      for (let k = 0; k < (i % 3 === 0 ? 3 : 2); k++) container(g, s * 12, pierHeight + k * 2.8, d, (s < 0 ? 1 : 3) + i + k);
      if (i % 3 === 1) {
        cyl(g, steelGrey, s * 8.3, 5.2, d + 3, .085, 10);
        box(g, dark, s * 7.5, 10.2, d + 3, 1.8, .135, .42);
      }
    }
  }
  panel(g, hazard, 0, pierHeight + .02, .55, 14.4, 1.1).rotation.x = -Math.PI / 2;
  return bake(g);
}
const steelGrey = 0x707d8a;
function railing(g, x, y, z, width, n) {
  for (let i = 0; i <= n; i++) box(g, ice, x - width / 2 + width * i / n, y + .48, z, .065, .96, .065);
  for (const dy of [.44, .96]) box(g, ice, x, y + dy, z, width, .072, .074);
}
function bridge(g, w, y, z, n) {
  box(g, ice, 0, y, z, w, 3, 6);
  box(g, navy, 0, y, z + 3.025, w * .965, 1.59, .05);
  for (let i = 0; i < n; i++) {
    const x = (i - (n-1)/2) * (w - .5) / n;
    box(g, 0x071c32, x, y, z + 3.08, (w - .5) / n - .16, 1.29, .069);
    box(g, rail, x + (w - .5) / n * .5, y, z + 3.11, .095, 1.6, .084);
  }
  box(g, ice, 0, y + 1.3, z, w + .72, .37, 6.8);
  box(g, navy, 0, y + 1.56, z, w + .79, .19, 6.89);
}
function mast(g, y, z) {
  cyl(g, rail, 0, y + 2.1, z, .112, 5.2);
  for (const s of [-1, 1]) {
    beam(g, rail, [0, y + 2.9, z], [s * 1.7, y, z], .09);
    box(g, dark, s * 1.25, y + 1.9, z, 2.4, .116, .126);
    cyl(g, navy, 2.28 * s, y + 2.17, z, .168, .45);
  }
  box(g, 0xfe3c1e, .8, y + 4.2, z, 1.57, .88, .07);
}
export function ferry(parent) {
  const g = group(parent);
  // Origin at the water end of the ramp. Geometry and collisions share the
  // deck and pillar dimensions; the top surface rises exactly to deck height.
  const len = Math.hypot(deck, ramp), angle = Math.atan2(deck, ramp);
  const plank = group(g, 0, deck / 2, -ramp / 2); plank.rotation.x = angle;
  box(plank, steelGrey, 0, -.23, 0, halfWidth * 2, .46, len);
  box(plank, rail, 0, .008, 0, halfWidth * 2 - .8, .035, len);
  for (let i = 0; i < 14; i++) box(plank, 0x98a3a9, 0, .042, -6 + i * .82, 15.1, .029, .13);
  panel(plank, hazard, 0, .07, len / 2 - .92, 16, 1.88).rotation.x = -Math.PI / 2;
  panel(plank, hazard, 0, -.18, len / 2 + .01, 16, .49);
  box(g, navy, 0, .32, -ramp - 21, 25.4, 4.25, 42);
  box(g, 0xd53922, 0, .26, -ramp - 21, 25.54, .5, 42.1);
  panel(g, pavement(9), 0, deck, -ramp - 21, 23, 42).rotation.x = -Math.PI / 2;
  for (const [x, d] of pillars) {
    box(g, rail, x, deck + 3.65, -d - ramp, 1.95, 7.3, 2);
    box(g, steelGrey, x, deck + .44, -d - ramp, 2.19, .88, 2.15);
    panel(g, hazard, x, deck + 1.27, -d - ramp + 1.01, 1.95, .54);
  }
  for (const s of [-1, 1]) {
    const x = s * 10.34;
    box(g, ice, x, 6, -ramp - 20.5, 4.22, 8.7, 41);
    box(g, navy, x, 5.7, -ramp - 20.49, 4.39, 2.6, 41.32);
    box(g, ice, x, 10.5, -ramp - 15, 4.56, .65, 30.42);
    for (let j = 0; j < 4; j++) {
      cyl(g, dark, x - s * 1.4 + j * s * .88, 7.9, -ramp, .31, .16, 'z');
      box(g, rail, x + 2.17 * s, 7.9, -ramp - 3 - 5 * j, .17, 4.8, .22);
    }
    for (let j = 0; j < 3; j++) {
      const z = -ramp - 3 - j * 8;
      cyl(g, orange, x, 11.67, z, 1.07, 5.58, 'z', 16);
      for (const dz of [-2, 1.8]) cyl(g, ice, x, 11.67, z + dz, 1.096, .21, 'z', 16);
      cyl(g, 0xff8c27, x, 11.67, z + 2.81, .859, .125, 'z');
      box(g, navy, s * 8.19, 6.3, z, .22, 7.55, .46);
    }
    beam(g, ice, [s * 8.23, 2.7, -ramp], [s * 8.86, 11.4, -ramp + 1.3], .56);
    beam(g, dark, [s * 8.86, 11.4, -ramp + 1.3], [s * 7.9, .36, -.99], .104);
    const stripe = panel(plank, hazard, s * 7.74, .092, 0, len, .56);
    stripe.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    for (const [y, color, h] of [[15, orange, 6], [17.3, ice, 1.1], [18.1, navy, .68]])
      cyl(g, color, s * 7.97, y, -ramp - 18, 1.25, h);
    railing(g, x, 10.81, -ramp + .16, 4, 5);
    for (let i = 0; i < 13; i++) box(g, dark, s * 12.56, 7.79, -ramp - 2 - i * 3, .11, .94, 1.85);
  }
  box(g, ice, 0, 10.52, -ramp - 21, 22, 1.4, 37);
  for (let i = 0; i < 10; i++) box(g, rail, 0, 9.79, -ramp - 3 - i * 4, 17, .33, .44);
  box(g, steelGrey, 0, 5.86, -ramp - 37.4, 17, 7.2, .55);
  panel(g, sign('H-01', null, '#133f60'), 0, 10.56, -ramp - 2.46, 3, 1.11);
  railing(g, 0, 11.16, -ramp - 2.46, 17, 19);
  bridge(g, 19, 13.07, -ramp - 9, 13);
  bridge(g, 11.2, 16.08, -ramp - 10, 7);
  mast(g, 17.6, -ramp - 10);
  return bake(g);
}
export function tug(parent) {
  const g = group(parent);
  box(g, navy, 0, .83, 0, 6.7, 2.6, 15);
  box(g, 0xe84022, 0, 1.5, 0, 6.8, .54, 15.15);
  box(g, ice, 0, 2.26, 0, 6.91, .45, 15.22);
  box(g, 0x1765ad, 0, 3.58, -1.5, 5.5, 2.44, 8);
  bridge(g, 5, 5.95, -2, 4);
  mast(g, 7.55, -2);
  railing(g, 0, 2.5, 7.5, 6.81, 7);
  for (const s of [-1, 1]) {
    cyl(g, orange, s * 1.94, 4.54, 2.4, .67, 4.4);
    cyl(g, dark, s * 1.94, 6.71, 2.4, .685, .58);
    for (let i = -2; i <= 2; i++) {
      const tyre = new T.TorusGeometry(.64, .24, 6, 12);
      const z = i * 2.8;
      const f = group(g, s * 3.46, 1.6, z);
      f.rotation.y = Math.PI / 2;
      f.add(new T.Mesh(tyre, new T.MeshLambertMaterial({ color: 0x16212b })));
    }
  }
  return bake(g);
}
