import * as T from 'three';
import { box, group, beam, cyl, torus, mesh, plate, hose, plane, TAU, batch, ao } from './geometry.js';
import { canvas, texture, pbr, random, stroke, circle, scuff } from './textures.js';
import { grass, orchard } from './garden.js';

const trim = 0xf7f4e9,
  slate = 0x304354;
function fence(g, x, z, yaw, panels) {
  const run = group(g, x, 0, z);
  run.rotation.y = yaw;
  const boards = pbr('fence'),
    post = pbr('enamel', 0xe8e6df);
  for (let i = 0; i <= panels; i++) {
    const a = i * 2.4;
    if (i < panels) {
      box(run, boards, a + 1.2, 0.96, 0, 2.39, 1.86, 0.072);
      box(run, post, a + 1.2, 1.89, 0, 2.4, 0.071, 0.11);
      box(run, post, a + 1.2, 0.105, 0, 2.4, 0.09, 0.098);
    }
    box(run, post, a, 1.0, 0, 0.124, 2, 0.124);
    box(run, trim, a, 2.013, 0, 0.171, 0.062, 0.171);
    const top = cyl(run, post, a, 2.067, 0, 0.028, 0.055, 0.119, 4);
    top.rotation.y = Math.PI / 4;
  }
}
function windowFrame(parent, x, y) {
  const g = group(parent, x, y, 0.039),
    glass = pbr('enamel', 0x31516b, 1, 1, { metalness: 0.42, roughness: 0.22 });
  box(g, trim, 0, 0, 0.025, 1.34, 1.54, 0.086);
  box(g, glass, 0, 0, 0.077, 1.18, 1.36, 0.041);
  for (let i = 0; i < 14; i++) box(g, 0x495966, 0, 0.654 - i * 0.031, 0.099, 1.18, 0.014, 0.002);
  box(g, trim, 0, -0.773, 0.079, 1.48, 0.085, 0.17);
  box(g, trim, 0, 0.78, 0.067, 1.46, 0.078, 0.14);
  for (const v of [-1, 1]) {
    box(g, trim, v * 0.19, 0, 0.105, 0.032, 1.36, 0.033);
    box(g, slate, v * 0.898, 0, 0.01, 0.392, 1.59, 0.074);
    for (let k = -9; k <= 9; k++)
      box(g, 0x425561, v * 0.898, k * 0.072, 0.048, 0.312, 0.044, 0.048).rotation.x = -0.4;
  }
  for (const y of [-0.32, 0, 0.32]) box(g, trim, 0, y, 0.109, 1.19, y === 0 ? 0.079 : 0.036, 0.032);
}
function doorway(parent) {
  const g = group(parent, 0, 0.17, 0),
    white = pbr('enamel', 0xfffdf4),
    brass = pbr('metal', 0xffbd56);
  box(g, pbr('wood'), 0, -0.079, -1, 1.9, 0.139, 3);
  box(g, 0x514b42, 0, 1.16, -2.3, 2.6, 2.34, 0.1);
  for (let i = 0; i < 6; i++) box(g, 0x746954, 0, i * 0.24, -1.2 - i * 0.19, 1.9, 0.21, 0.19);
  for (const s of [-1, 1]) {
    box(g, 0x63646a, 0.97 * s, 1.14, -1.1, 0.08, 2.5, 2.35);
    box(g, white, s * 0.629, 1.175, 0.055, 0.126, 2.35, 0.201);
    box(g, 0x47444a, 0.902 * s, 0.47, -1.16, 0.04, 0.94, 2.32);
    for (const y of [0.056, 0.34, 0.62, 0.91]) box(g, 0x938579, 0.86 * s, y, -1.15, 0.057, 0.038, 2.26);
    box(g, pbr('wood'), 0.877 * s, 1.58, -0.76, 0.054, 0.589, 0.452);
    box(g, 0xd0bd96, 0.846 * s, 1.58, -0.76, 0.014, 0.524, 0.389);
    box(g, 0x304b4b, 0.835 * s, 1.58, -0.76, 0.012, 0.455, 0.32);
  }
  box(g, 0x544843, 0, 2.34, -1.09, 1.89, 0.14, 2.4);
  box(g, white, 0, 2.346, 0.06, 1.38, 0.13, 0.21);
  box(g, trim, 0, 0.01, 0.128, 1.45, 0.086, 0.39);
  box(g, pbr('concrete'), 0, -0.084, 0.24, 1.72, 0.15, 1.01);
  const door = group(g, -0.565, 0, 0.143);
  door.rotation.y = -1.925;
  box(door, white, 0.568, 1.15, 0, 1.136, 2.282, 0.068);
  const panels = group(door);
  panels.scale.z = -1;
  for (const dx of [0.31, 0.83])
    for (const y of [0.593, 1.718]) {
      box(panels, 0x888579, dx, y, 0.035, 0.386, 0.956, 0.012);
      box(panels, 0xcac4b9, dx, y, 0.042, 0.351, 0.913, 0.02);
      box(panels, white, dx, y, 0.055, 0.305, 0.869, 0.02);
      for (const side of [-1, 1]) box(panels, trim, dx + side * 0.196, y, 0.052, 0.028, 0.99, 0.026);
    }
  for (const y of [1.02, 1.18]) beam(panels, brass, [1.036, y, 0.037], [1.036, y, 0.086], 0.052);
  beam(panels, brass, [1.036, 1.02, 0.067], [1.036, 1.02, 0.154], 0.025);
  mesh(panels, new T.SphereGeometry(0.048, 20, 12), brass, 1.036, 1.02, 0.155);
  for (const y of [0.19, 1.13, 2.07]) cyl(door, brass, 0, y, 0.05, 0.016, 0.12);
}
function house(parent, x, z, yaw, home = false, tint = 0xffffff, chimney = true) {
  const g = group(parent, x, 0, z);
  g.rotation.y = yaw;
  const width = 12,
    depth = 7,
    H = 3.65,
    rise = 2.7,
    wall = pbr('siding', tint, 4, 3),
    roof = pbr('roof', 0xffffff, 4, 2);
  if (home) {
    doorway(g);
    for (const s of [-1, 1]) box(g, wall, 3.3 * s, H / 2, 0, 5.4, H, 0.095);
    box(g, pbr('siding', tint, 1, 0.9), 0, 3.1, 0, 1.28, 1.1, 0.095);
    windowFrame(g, 2.69, 1.81);
    windowFrame(g, -2.95, 1.81);
    for (const s of [-1, 1]) box(g, pbr('concrete'), s * 3.36, 0.1, 0.03, 5.28, 0.21, 0.092);
    box(g, 0x242224, 1, 2, 0.14, 0.15, 0.32, 0.15);
    box(g, 0xffe8b0, 1, 2, 0.16, 0.16, 0.22, 0.16);
  } else {
    box(g, wall, 0, H / 2, 0, width, H, 0.1);
    for (const dx of [-3.55, 2.94]) windowFrame(g, dx, 1.86);
    box(g, slate, 0, 1.2, 0.052, 1.18, 2.4, 0.1);
  }
  box(g, wall, 0, H / 2, -depth, width, H, 0.1);
  for (const s of [-1, 1]) {
    const end = group(g, s * width * 0.5, 0, -depth * 0.5);
    end.rotation.y = (s * Math.PI) / 2;
    box(end, wall, 0, H / 2, 0, depth, H, 0.1);
    const peak = plate(
      end,
      wall,
      [
        [-depth * 0.5, 0],
        [0, rise],
        [depth * 0.5, 0],
      ],
      0.09,
      0,
      H,
      0,
      0,
    );
    const uv = peak.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / width, uv.getY(i) / H);
    const len = Math.hypot(depth * 0.5, rise),
      angle = Math.atan2(rise, depth * 0.5);
    for (const a of [-1, 1])
      box(end, trim, a * depth * 0.252, H + rise * 0.51, 0.215, len + 0.56, 0.163, 0.15).rotation.z = -a * angle;
    const roofPanel = box(
      g,
      roof,
      0,
      H + rise * 0.5 + 0.064,
      -depth * 0.5 + s * depth * 0.25,
      width + 0.53,
      0.16,
      len + 0.55,
    );
    roofPanel.rotation.x = s * angle;
    const u = roofPanel.geometry.attributes.uv;
    // A roof box's top UVs already run from ridge to eave.
    if (s < 0) for (let i = 0; i < u.count; i++) u.setY(i, 1 - u.getY(i));
    box(g, trim, 0, H - 0.12, (s === 1 ? 0 : -depth) + s * 0.195, width + 0.48, 0.18, 0.155);
    beam(g, trim, [-5.95, H - 0.17, 0.241], [5.95, H - 0.17, 0.241], 0.076);
    beam(g, trim, [s * 5.85, 0.01, 0.132], [s * 5.85, H - 0.17, 0.132], 0.062);
    windowFrame(end, 1.25, 1.86);
  }
  if (chimney) {
    box(g, pbr('brick', 0xffffff, 0.65, 5), -2.19, 3.66, -2.24, 0.85, 7.3, 0.91);
    box(g, pbr('concrete'), -2.19, 7.31, -2.24, 0.98, 0.171, 1.057);
    box(g, 0x7b4d37, -2.19, 7.52, -2.24, 0.58, 0.29, 0.68);
  }
}
function tower(parent) {
  const g = group(parent, 0.5, 0, -49);
  g.scale.set(0.59, 0.83, 0.59);
  const point = (i, j) => {
    const r = 1.4 - j * 0.089;
    return [r * Math.cos((i * TAU) / 3), j * 1.68, r * Math.sin((i * TAU) / 3)];
  };
  for (let j = 0; j < 13; j++) {
    const col = j % 4 < 2 ? 0xd12d23 : 0xfdfcf8;
    for (let k = 0; k < 3; k++) {
      beam(g, col, point(k, j), point(k, j + 1), 0.062);
      beam(g, col, point(k, j), point(k + 1, j + 1), 0.036);
      beam(g, col, point(k + 1, j), point(k, j + 1), 0.036);
      beam(g, col, point(k, j), point(k + 1, j), 0.048);
    }
    if (j === 6 || j === 10) {
      cyl(g, 0xbf2622, 0, j * 1.68, 0, 1.46, 0.26);
      torus(g, col, 0, j * 1.68 + 0.43, 0, 1.4, 0.055);
    }
  }
  for (let i = 0; i < 4; i++) cyl(g, i % 2 ? 0xfcf7f1 : 0xff2c1f, 0, 22.2 + i * 0.74, 0, 0.157, 0.74);
}
function patio(parent) {
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 8; j++) box(parent, pbr('concrete'), -3.26 + 2 * i, 0, -7.93 - 2 * j, 1.99, 0.05, 1.99);
  const g = group(parent, -2.17, 0, -10.1),
    black = 0x383b3b;
  cyl(g, black, 0, 1.39, 0, 0.036, 2.8);
  cyl(g, pbr('wood'), 0, 0.85, 0, 0.85, 0.08);
  for (let i = 0; i < 8; i++) {
    const m = mesh(
      g,
      new T.CylinderGeometry(0.057, 1.79, 0.67, 1, 1, true, (i * Math.PI) / 4, Math.PI / 4),
      i % 2 ? 0xede2c9 : 0x447f87,
      0,
      2.58,
      0,
    );
    m.material.side = T.DoubleSide;
  }
  for (let i = 0; i < 3; i++) {
    const c = group(g);
    c.rotation.y = (TAU * i) / 3;
    box(c, 0xb44b34, 0, 0.51, 1.07, 0.58, 0.087, 0.54);
    box(c, 0xb44b34, 0, 0.81, 1.31, 0.57, 0.54, 0.056);
    for (const x of [-0.24, 0.24]) for (const z of [0.84, 1.31]) cyl(c, black, x, 0.256, z, 0.02, 0.52);
  }
  const car = group(parent, -1.17, 0.045, -16.69),
    paint = pbr('enamel', 0xe8e5da, 1, 1, { clearcoat: 1 }),
    window = 0x253039;
  car.rotation.y = 0.17;
  const body = plate(
    car,
    paint,
    [
      [-2.18, 0.34],
      [-2.21, 0.6],
      [-2.09, 0.72],
      [-1.3, 0.87],
      [1.72, 0.875],
      [2.05, 0.78],
      [2.11, 0.37],
    ],
    1.718,
    0,
    0,
    0,
    0.09,
  );
  body.rotation.y = Math.PI / 2;
  plate(
    car,
    window,
    [
      [-1.54, 0.84],
      [-0.78, 1.36],
      [0.86, 1.372],
      [1.543, 0.84],
    ],
    1.603,
    0,
    0,
    0,
    0.05,
  ).rotation.y = Math.PI / 2;
  plate(
    car,
    paint,
    [
      [-0.84, 1.369],
      [-0.762, 1.409],
      [0.87, 1.42],
      [0.977, 1.357],
    ],
    1.498,
    0,
    0,
    0,
    0.056,
  ).rotation.y = Math.PI / 2;
  for (const s of [-1, 1]) {
    for (const dx of [-1, 1]) beam(car, paint, [s * 0.852, 0.861, 1.56 * dx], [s * 0.798, 1.389, 0.806 * dx], 0.034);
    box(car, 0xfff8c7, s * 0.669, 0.655, 2.255, 0.428, 0.145, 0.041);
    box(car, paint, s * 0.863, 1.16, -0.14, 0.049, 0.462, 0.102);
    box(car, paint, s * 0.963, 0.968, 1.129, 0.213, 0.134, 0.11);
    for (const z of [-1.38, 1.38]) {
      beam(car, pbr('rubber'), [s * 0.812, 0.34, z], [s * 1.016, 0.34, z], 0.36, 0.36, 24);
      beam(car, pbr('metal'), [s * 1.016, 0.34, z], [s * 1.037, 0.34, z], 0.22, 0.22, 16);
    }
  }
  box(car, black, 0, 0.507, 2.275, 0.924, 0.21, 0.022);
  ao(car, 0, 0.012, 0, 3.3, 6, 0.8);
}
// Far lots, lake and roads are an aerial texture beyond the modeled street.
function aerialMap(parent) {
  const c = canvas(1536),
    rng = random(366);
  c.fillStyle = '#718148';
  c.fillRect(0, 0, 1536, 1536);
  for (let i = 0; i < 1536; i += 96)
    for (let j = 0; j < 1536; j += 64) {
      c.fillStyle = ['#717a3e', '#7a8745', '#778351', '#777c41'][Math.floor(rng() * 4)];
      c.fillRect(i, j, 95, 63);
      c.fillStyle = '#68675b';
      c.fillRect(i, j, 7, 64);
      c.fillStyle = '#57595a';
      c.fillRect(i, j, 96, 9);
      for (let n = 0; n < 6; n++) {
        const x = i + 9 + (n % 3) * 28,
          y = j + (n < 3 ? 14 : 47);
        c.fillStyle = '#b9b2a1';
        c.fillRect(x + 16, y - 6, 5, 19);
        c.fillStyle = '#434035';
        c.fillRect(x + 1, y + 1, 19, 11);
        c.fillStyle = n % 2 ? '#806963' : '#93837c';
        c.fillRect(x, y, 18, 10);
        c.fillStyle = '#595a56';
        c.fillRect(x, y + 5, 18, 5);
      }
    }
  for (let i = 0; i < 33000; i++) {
    const x = rng() * 1536,
      y = rng() * 1536;
    if (x % 96 < 6 || y % 64 < 8) continue;
    circle(c, x + 1, y + 1, 3.4, '#303926');
    circle(c, x, y, 3, rng() < 0.5 ? '#505d32' : '#61723b');
  }
  for (let i = 0; i < 500; i++)
    circle(c, 342 + 95 * Math.sin(i * 0.05) + rng() * 80, 548 + 125 * Math.cos(i * 0.06) + rng() * 84, 36, '#426f7c');
  scuff(c, 32000, rng);
  const map = texture(c);
  map.repeat.set(4, 4);
  map.offset.set(0.5, 0.5);
  const material = new T.MeshLambertMaterial({ map, transparent: true, depthWrite: false });
  // Blend distant lots into the atmospheric dome well before the plane edge.
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `
      #include <fog_fragment>
      gl_FragColor.a *= 1. - smoothstep(325., 790., vFogDepth);
    `);
  };
  // Subdivide and lower the distant layer to avoid depth fighting with the
  // local lawn at grazing angles (especially on mobile depth buffers).
  const ground = mesh(parent, new T.PlaneGeometry(3584, 3584, 32, 32), material, 0, -1, 0, false);
  ground.renderOrder = -80;
  ground.rotation.x = -Math.PI * 0.5;
  return ground;
}

// Nine 15 m lots per block. Leave an uninterrupted grassy landing strip
// along z = 0, including room on the camera side for an open canopy.
const blockWidth = 135;
function neighborhood(parent) {
  plane(parent, pbr('lawn', 0xacc48f, 45, 45), 0, 0, 0, blockWidth, 135).rotation.x = -Math.PI * 0.5;
  const driveway = pbr('concrete', 0xdacfc1),
    road = pbr('concrete', 0x69686b, 26, 2);
  for (let i = -4; i <= 4; i++)
    for (const z of [-53, -36, -13, 24, 39, 60]) {
      const x = i * 15 + 3;
      if (Math.abs(x) < 19 && z >= -36 && z < 24) continue;
      const g = group(parent, x, 0, z);
      if (z === 24 || z === 60) g.rotation.y = Math.PI;
      const wall = pbr('siding', i % 2 === 0 ? 0xdadbd8 : 0xf3ddbc, 3, 3);
      box(g, wall, 0, 1.71, 0, 8.8, 3.42, 7.25);
      for (const k of [-1, 1]) {
        plate(
          g,
          wall,
          [
            [-3.65, 0],
            [0, 1.95],
            [3.65, 0],
          ],
          0.08,
          4.36 * k,
          3.4,
          0,
          0,
        ).rotation.y = (k * Math.PI) / 2;
        box(g, pbr('roof', i % 2 ? 0xffede3 : 0xbababb, 3, 2), 0, 4.38, k * 1.78, 9.23, 0.181, 4.5).rotation.x =
          k * 0.48;
        for (const a of [-1, 1]) {
          box(g, slate, a * 2.73, 1.78, k * 3.64, 1.49, 1.52, 0.095);
          box(g, trim, a * 2.73, 1.78, k * 3.706, 1.5, 0.076, 0.02);
        }
        box(g, slate, k * 4.43, 1.78, -0.7, 0.1, 1.54, 1.52);
      }
      box(g, slate, 0, 1.26, 3.65, 1.39, 2.52, 0.129);
      box(g, driveway, 0, 0.014, 5.65, 1.15, 0.04, 4.28);
      box(g, driveway, -5.53, 0.014, 2.29, 2.62, 0.052, 11.12);
      if (i % 2 === 0) box(g, pbr('brick', 0xffffff, 0.52, 2), 2.06, 4.52, 1.33, 0.81, 2.96, 0.89);
    }
  for (const x of [-67.5, -35.5, 20.5, 51.5]) fence(parent, x, -7.5, 0, 6);
  for (const z of [-60, -23.5, 13, 49]) {
    box(parent, road, 0, 0.014, z, blockWidth, 0.055, 6.8);
    for (let i = -13; i <= 13; i++) box(parent, trim, i * 5, 0.047, z, 2.8, 0.019, 0.099);
    for (const s of [-1, 1]) box(parent, driveway, 0, 0.017, z + s * 3.97, blockWidth, 0.076, 1.14);
  }
}
export function launchPad(parent) {
  const pad = group(parent),
    metal = pbr('metal'),
    dark = pbr('metal', 0x454853),
    rubber = pbr('rubber');
  for (let i = 0; i < 3; i++) {
    const leg = group(pad);
    leg.rotation.y = (i * TAU) / 3 + 0.32;
    beam(leg, dark, [0, 0.29, 0.075], [0, 0.043, 0.512], 0.027, 0.021);
    beam(leg, metal, [0, 0.14, 0.04], [0, 0.107, 0.372], 0.011);
    box(leg, rubber, 0, 0.03, 0.521, 0.11, 0.041, 0.09);
    cyl(leg, metal, 0, 0.344, 0.207, 0.011, 0.023, 0.011, 6);
  }
  cyl(pad, dark, 0, 0.217, 0, 0.096, 0.208);
  cyl(pad, metal, 0, 0.325, 0, 0.323, 0.019, 0.316, 72);
  torus(pad, metal, 0, 0.331, 0, 0.32, 0.006);
  cyl(pad, dark, 0, 0.341, 0, 0.113, 0.018);
  cyl(pad, metal, 0, 0.357, 0, 0.069, 0.014);
  const rail = group(parent, -0.185, 0.335, 0);
  cyl(rail, metal, 0, 0.78, 0, 0.009, 1.58, 0.009, 12);
  cyl(rail, dark, 0, 0.055, 0, 0.017, 0.12);
  ao(pad, 0, 0.015, 0, 1.31, 1.03, 0.85);
  const pump = group(pad, 0.665, 0, 0.131);
  pump.rotation.y = -0.35;
  const red = pbr('enamel', 0xc41c0e, 1, 1, { clearcoat: 1 });
  box(pump, rubber, 0, 0.055, 0, 0.319, 0.056, 0.115);
  cyl(pump, dark, 0, 0.096, 0, 0.064, 0.091);
  cyl(pump, red, 0, 0.352, 0, 0.046, 0.483);
  cyl(pump, metal, 0, 0.591, 0, 0.048, 0.028);
  cyl(pump, rubber, 0, 0.61, 0, 0.038, 0.022);
  for (const y of [0.173, 0.189, 0.521]) cyl(pump, trim, 0, y, 0, 0.0464, 0.009);
  beam(pump, dark, [0, 0.232, 0.011], [0, 0.252, 0.075], 0.06, 0.063, 32);
  beam(pump, trim, [0, 0.252, 0.075], [0, 0.254, 0.079], 0.052, 0.052, 32);
  const needle = group(pump, 0, 0.255, 0.082);
  box(needle, 0xc11e0c, 0, 0.018, 0, 0.005, 0.041, 0.009);
  hose(
    pad,
    rubber,
    [
      [0.624, 0.127, 0.142],
      [0.48, 0.092, 0.327],
      [0.693, 0.057, 0.548],
      [0.93, 0.063, 0.403],
      [0.79, 0.078, 0.092],
      [0.41, 0.087, 0.022],
      [0.06, 0.181, 0.041],
    ],
    0.013,
  );
  ao(pump, 0, 0.02, 0, 0.6, 0.39, 0.78);
  const handle = group(parent, 0.665, 0, 0.131);
  handle.rotation.y = -0.35;
  cyl(handle, metal, 0, 0.594, 0, 0.014, 0.435);
  beam(handle, rubber, [-0.18, 0.796, 0], [0.18, 0.796, 0], 0.023, 0.023, 18);
  for (const s of [-1, 1]) beam(handle, rubber, [s * 0.18, 0.796, 0], [s * 0.042, 0.796, 0], 0.03, 0.027, 20);
  batch(pad);
  return { handle, needle, rail };
}
export function backyard(parent, mobile) {
  const backdrop = group(parent), g = group(backdrop), home = group(backdrop);
  const ground = aerialMap(backdrop);
  const street = group(backdrop);
  neighborhood(street);
  batch(street);
  fence(g, -4.2, -6.8, 0, 3);
  fence(home, -4.2, -6.8, -Math.PI / 2, 6);
  fence(home, -4.2, 7.6, 0, 3);
  fence(g, -4.2, -21.2, -Math.PI / 2, 6);
  house(home, 3, -3.46, -Math.PI / 2, true, 0xf4efe7, false);
  house(g, -11.27, -7.5, 0, false, 0xe6e5dc);
  house(g, 7.54, -14.9, -Math.PI / 2, false, 0xffefe0, false);
  house(home, -10.94, 6.5, Math.PI / 2, false, 0xdeebf2, false);
  house(g, -3, -28, 0, false, 0xd5e0ec);
  tower(g);
  patio(g);
  batch(g);
  batch(home);
  orchard(home, street);
  const blocks = [street, street.clone(), street.clone()];
  backdrop.add(blocks[1], blocks[2]);
  const moving = group(parent), lawn = group(moving), pad = group(moving);
  const sway = grass(lawn, mobile), pump = launchPad(pad);
  function track(x, alt, returning, impactX) {
    // Move by whole repeats, never rescale or clamp the physical downrange.
    ground.position.x = Math.round(x / 896) * 896;
    const tile = Math.round(x / blockWidth);
    blocks.forEach((block, i) => { block.position.x = (tile + i - 1) * blockWidth; });
    // The side walls of the launch lot are foreground scenery, not terrain.
    home.visible = !returning || x > 15 || x < -22;
    pad.visible = !returning || Math.abs(x) > 1.5;
    moving.visible = alt < 28;
    if (!returning || alt > 12) lawn.position.x = returning ? impactX : 0;
  }
  return { sway, ...pump, backdrop, moving, track };
}
