import * as T from 'three';
import { box, group, mesh, plane, cyl, beam, torus, lathe, hose, plate, batch, ao, TAU } from './geometry.js';
import { canvas, texture, pbr, random } from './textures.js';
import { sodaBottle } from './rocket.js';
import { PAINTS } from './data.js';

function tools(parent) {
  const g = group(parent, 0, 0, -0.784),
    metal = pbr('metal'),
    steel = pbr('metal', 0xbcbab4),
    black = pbr('rubber'),
    red = pbr('enamel', 0xc33020),
    aqua = pbr('enamel', 0x1c8b82);
  const oak = pbr('wood', 0x996843);
  box(g, pbr('peg', 0xdad7d1, 2, 1), 0, 0.829, 0, 2.72, 1.44, 0.061);
  for (const s of [-1, 1]) {
    box(g, oak, 1.387 * s, 0.834, 0, 0.071, 1.54, 0.098);
    box(g, oak, 0, 0.833 + 0.75 * s, 0.015, 2.712, 0.065, 0.081);
    for (let i = 0; i < 4; i++)
      beam(g, steel, [s * 1.39, 0.16 + i * 0.44, 0.049], [s * 1.39, 0.16 + i * 0.44, 0.061], 0.011);
  }
  function hook(x, y) {
    box(g, steel, x, y, 0.042, 0.077, 0.085, 0.023);
    hose(
      g,
      metal,
      [
        [x, y + 0.025, 0.054],
        [x, y, 0.11],
        [x, y + 0.015, 0.13],
        [x, y + 0.046, 0.13],
      ],
      0.007,
      12,
    );
    ao(g, x + 0.015, y - 0.031, 0.032, 0.18, 0.23, 0.58, true);
    return group(g, x, y, 0.087);
  }
  for (let i = 0; i < 4; i++) {
    const w = hook(-1.164 + i * 0.158, 1.279);
    w.scale.setScalar(1.21 - i * 0.134);
    w.rotation.z = 0.05 + i * 0.031;
    torus(w, metal, 0, 0, 0, 0.036, 0.012, false);
    box(w, metal, 0, -0.196, 0, 0.049, 0.341, 0.016);
    box(w, steel, 0, -0.19, 0.008, 0.027, 0.26, 0.003);
    const head = group(w, 0, -0.392, 0);
    head.rotation.z = -0.25;
    plate(
      head,
      metal,
      [
        [-0.024, 0.05],
        [-0.066, 0.014],
        [-0.065, -0.034],
        [-0.041, -0.073],
        [-0.039, -0.006],
        [0, 0.015],
        [0.04, -0.006],
        [0.04, -0.072],
        [0.064, -0.042],
        [0.067, 0.015],
        [0.023, 0.061],
      ],
      0.021,
    );
  }
  const pliers = hook(0.567, 1.214);
  pliers.rotation.z = -0.07;
  for (const s of [-1, 1]) {
    hose(
      pliers,
      steel,
      [
        [s * 0.019, 0.061, 0],
        [s * 0.042, -0.027, 0],
        [-s * 0.027, -0.112, 0],
        [-s * 0.048, -0.164, 0],
      ],
      0.022,
    );
    hose(
      pliers,
      red,
      [
        [s * 0.04, -0.147, 0],
        [s * 0.067, -0.257, 0],
        [s * 0.082, -0.42, 0],
      ],
      0.027,
    );
  }
  beam(pliers, metal, [0, -0.079, -0.04], [0, -0.079, 0.039], 0.026);
  for (let i = 0; i < 3; i++) {
    const h = hook(0.848 + i * 0.15, 1.227);
    h.rotation.z = 0.079;
    cyl(h, steel, 0, -0.289, 0, 0.012, 0.433 - i * 0.039);
    const grip = i === 1 ? red : black;
    lathe(h, grip, [
      [0, -0.171],
      [0.033, -0.168],
      [0.034, -0.13],
      [0.04, -0.111],
      [0.04, 0.054],
      [0.031, 0.066],
      [0, 0.066],
    ]);
    for (let j = 0; j < 4; j++) torus(h, i === 1 ? black : aqua, 0, -0.11 + j * 0.044, 0, 0.038, 0.004);
    box(h, steel, 0, -0.505 + i * 0.018, 0, 0.023, 0.045, 0.005);
  }
  for (let k = 0; k < 2; k++) {
    const tape = hook(-0.932 + 0.308 * k, 0.604);
    const m = k ? black : pbr('cardboard', 0xffebca);
    for (let i = 0; i < 12; i++) torus(tape, m, 0, -0.055, 0, 0.068 + i * 0.0045, 0.022, false);
    torus(tape, 0xc6a579, 0, -0.055, 0, 0.051, 0.007, false);
  }
  const ruler = hook(-0.464, 1.255);
  ruler.rotation.z = -0.06;
  box(ruler, pbr('balsa'), 0, -0.338, 0, 0.091, 0.746, 0.012);
  for (let i = 0; i < 72; i++) {
    const w = i % 5 === 0 ? 0.033 : 0.018;
    box(ruler, 0x352414, 0.045 - w / 2, 0.021 - i * 0.01, 0.007, w, 0.002, 0.002);
  }
  const scissors = hook(0.868, 0.587);
  scissors.rotation.z = 0.17;
  for (const s of [-1, 1]) {
    const o = group(scissors, 0, -0.086, s * 0.004);
    o.rotation.z = s * 0.198;
    plate(
      o,
      metal,
      [
        [0, 0.061],
        [0.023, 0.044],
        [0, -0.252],
        [-0.013, -0.192],
      ],
      0.005,
    );
    const handle = torus(o, aqua, s * 0.044, 0.091, 0, 0.052, 0.014, false);
    handle.scale.y = 1.34;
  }
  const coil = hook(1.22, 0.597);
  coil.rotation.z = -0.14;
  for (let i = 0; i < 4; i++) torus(coil, black, 0, -0.135, 0.016 * i, 0.114 + i * 0.008, 0.01, false).scale.y = 1.27;
  batch(g);
}
function paintCan(parent, x, z, color) {
  const g = group(parent, x, 0, z),
    m = pbr('metal');
  cyl(g, m, 0, 0.151, 0, 0.117, 0.294);
  cyl(g, 0xeee5d3, 0, 0.151, 0, 0.118, 0.249);
  cyl(g, color, 0, 0.113, 0, 0.119, 0.138);
  cyl(g, color, 0, 0.302, 0, 0.101, 0.003);
  for (const y of [0.017, 0.285, 0.3]) torus(g, m, 0, y, 0, 0.118, 0.006);
  hose(
    g,
    m,
    [
      [-0.121, 0.218, 0],
      [-0.09, 0.123, 0.092],
      [0, 0.076, 0.145],
      [0.09, 0.123, 0.092],
      [0.121, 0.218, 0],
    ],
    0.003,
  );
  ao(g, 0, 0.003, 0, 0.52, 0.53);
}
function laptop(parent) {
  const g = group(parent, -1.156, 0.029, 0.051),
    metal = pbr('metal', 0x686771),
    black = pbr('rubber');
  g.rotation.y = 0.33;
  box(g, metal, 0, 0, 0, 0.608, 0.033, 0.426);
  box(g, black, 0, 0.019, 0.139, 0.19, 0.005, 0.106);
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 5; j++) box(g, black, i * 0.042 - 0.23, 0.018, -0.144 + j * 0.043, 0.038, 0.012, 0.037);
  const lid = group(g, 0, 0.019, -0.203);
  lid.rotation.x = -0.22;
  box(lid, black, 0, 0.202, 0, 0.61, 0.408, 0.028);
  const c = canvas(512, 320);
  c.fillStyle = '#232834';
  c.fillRect(0, 0, 512, 320);
  c.fillStyle = '#24baff';
  c.beginPath();
  c.moveTo(89, 118);
  c.lineTo(89, 187);
  c.lineTo(152, 152);
  c.fill();
  c.fillStyle = '#fff';
  c.font = 'bold 68px sans-serif';
  c.fillText('MyTube', 166, 176);
  plane(lid, new T.MeshBasicMaterial({ map: texture(c) }), 0, 0.21, 0.016, 0.552, 0.34);
  ao(g, 0, -0.027, 0, 1, 0.73);
}
function stand(parent) {
  const g = group(parent),
    steel = pbr('metal'),
    dark = pbr('metal', 0x464649);
  box(g, pbr('wood', 0xc59566), 0, 0.038, 0, 0.612, 0.069, 0.458);
  box(g, dark, 0, 0.076, 0, 0.56, 0.017, 0.411);
  cyl(g, steel, 0, 0.095, 0, 0.157, 0.026);
  cyl(g, dark, 0, 0.123, 0, 0.087, 0.05);
  for (const s of [-1, 1])
    for (const k of [-1, 1]) {
      cyl(g, steel, s * 0.248, 0.088, k * 0.171, 0.016, 0.009, 0.016, 6);
      box(g, 0x373535, s * 0.248, 0.093, k * 0.171, 0.022, 0.001, 0.004).rotation.y = k * 0.37;
    }
  for (const s of [-1, 1]) {
    beam(g, steel, [s * 0.096, 0.091, 0], [s * 0.069, 0.171, 0], 0.011);
    box(g, dark, s * 0.065, 0.166, 0, 0.024, 0.032, 0.044);
  }
  ao(g, 0, 0.002, 0, 1.12, 0.79, 0.82);
  ao(g, 0, 0.085, 0, 0.52, 0.37, 0.84);
  batch(g);
}
export function workshop(g) {
  const wall = pbr('block', 0xffffff, 4, 2);
  box(g, wall, 0, 1.18, -0.906, 6, 3.29, 0.113);
  box(g, wall, -1.971, 1.18, 0.28, 0.122, 3.26, 2.38);
  box(g, pbr('wood', 0xe3cdb9, 1.52, 1.31), 0, -0.087, 0.173, 4.7, 0.174, 2.12);
  tools(g);
  stand(g);
  laptop(g);
  const props = group(g),
    red = pbr('enamel', 0xb7281c),
    black = pbr('rubber'),
    metal = pbr('metal');
  paintCan(props, 0.711, -0.258, red);
  paintCan(props, 0.952, -0.126, 0x218791);
  for (const i of [0, 1]) {
    const bottle = group(props, -0.61 - i * 0.224, 0.528, -0.468 + i * 0.011);
    bottle.rotation.z = Math.PI;
    sodaBottle(bottle, 0.087, 0.51, PAINTS[i], 'SKY', true);
    ao(props, bottle.position.x, 0.003, bottle.position.z, 0.351, 0.38, 0.69);
  }
  const toolbox = group(props, 1.41, 0, -0.2);
  box(toolbox, red, 0, 0.168, 0, 0.682, 0.313, 0.435);
  box(toolbox, black, 0, 0.249, 0, 0.696, 0.034, 0.446);
  box(toolbox, red, 0, 0.344, 0, 0.652, 0.066, 0.401);
  for (const s of [-1, 1]) {
    box(toolbox, metal, s * 0.186, 0.245, 0.229, 0.061, 0.093, 0.02);
    box(toolbox, black, s * 0.12, 0.41, 0, 0.03, 0.094, 0.038);
  }
  box(toolbox, black, 0, 0.456, 0, 0.268, 0.029, 0.039);
  ao(toolbox, 0, 0.002, 0, 1.04, 0.79);
  const plan = group(props, 0.893, 0.002, 0.38);
  plan.rotation.y = 0.36;
  box(plan, pbr('enamel', 0xfaf0d4), 0, 0.001, 0, 0.624, 0.002, 0.449);
  for (let i = 0; i < 18; i++) box(plan, 0x7a95ac, 0, 0.0031, i * 0.021 - 0.179, 0.544, 0.0003, 0.0009);
  beam(plan, 0xe99224, [-0.19, 0.017, 0.06], [0.122, 0.017, -0.181], 0.011, 0.011, 6);
  const lamp = group(props, 0, 1.57, -0.395);
  for (const x of [-0.68, 0.68]) cyl(lamp, black, x, 0.46, 0, 0.008, 0.91);
  box(lamp, metal, 0, 0.04, 0, 1.713, 0.081, 0.249);
  box(lamp, black, 0, 0.008, 0.115, 1.726, 0.051, 0.021);
  beam(
    lamp,
    new T.MeshBasicMaterial({ color: 0xfff7cd, toneMapped: false }),
    [-0.804, -0.025, 0.001],
    [0.804, -0.025, 0.001],
    0.026,
    0.026,
    24,
  );
  lamp.traverse((o) => (o.castShadow = false));
  batch(props);
}

// Side station in the basement. The live HUD drives the two piles on the scale
// and the motor on the adjacent test fixture.
export function labBench(g) {
  const metal = pbr('metal'),
    dark = pbr('rubber');
  box(g, pbr('block', 0xffffff, 3, 2), 0, 1.14, -0.857, 5, 3, 0.12);
  box(g, pbr('metal', 0x606f82, 3, 3, { metalness: 0.48, roughness: 0.65 }), 0, -0.075, 0, 4, 0.15, 1.86);
  const scale = group(g),
    test = group(g);
  cyl(scale, dark, 0, 0.056, 0, 0.328, 0.104, 0.353);
  cyl(scale, metal, 0, 0.114, 0, 0.325, 0.019);
  cyl(scale, dark, 0, 0.175, 0, 0.193, 0.09);
  lathe(scale, metal, [
    [0, 0.204],
    [0.196, 0.204],
    [0.27, 0.241],
    [0.353, 0.33],
    [0.414, 0.461],
    [0.43, 0.541],
    [0.422, 0.541],
    [0.395, 0.46],
    [0.33, 0.35],
    [0.238, 0.267],
    [0.167, 0.232],
    [0, 0.231],
  ]);
  torus(scale, metal, 0, 0.541, 0, 0.425, 0.008);
  ao(scale, 0, 0.006, 0, 1.3, 1.12);
  const mound = mesh(
    scale,
    new T.SphereGeometry(0.254, 32, 24, 0, TAU, 0, Math.PI / 2),
    pbr('enamel', 0xfbf7ec),
    0,
    0.265,
    0,
  );
  const lcd = canvas(256, 62),
    readout = texture(lcd),
    panel = group(scale, 0, 0.084, 0.341);
  panel.rotation.x = -0.57;
  box(panel, dark, 0, 0, 0, 0.235, 0.092, 0.041);
  plane(panel, new T.MeshBasicMaterial({ map: readout, toneMapped: false }), 0, 0, 0.023, 0.178, 0.052);
  const bag = group(scale, -0.613, 0.37, 0.005);
  bag.rotation.z = 0.16;
  box(bag, pbr('cardboard'), 0, 0, 0, 0.289, 0.72, 0.194);
  box(bag, pbr('balsa'), 0, 0.361, 0, 0.302, 0.035, 0.152);
  const c = canvas(256, 128);
  c.fillStyle = '#243f55';
  c.fillRect(0, 0, 256, 128);
  c.fillStyle = '#fdefca';
  c.font = 'bold 53px sans-serif';
  c.fillText('SUGAR', 35, 82);
  plane(bag, new T.MeshBasicMaterial({ map: texture(c) }), 0, 0.046, 0.099, 0.272, 0.136);
  const jug = pbr('enamel', 0x3a9473),
    bottle = group(scale, 0.598, 0.321, 0);
  cyl(bottle, jug, 0, -0.058, 0, 0.119, 0.488);
  cyl(bottle, jug, 0, 0.228, 0, 0.058, 0.093, 0.119);
  const cap = cyl(bottle, 0xc13821, 0, 0.29, 0, 0.059, 0.055);
  cyl(bottle, 0xece5cf, 0, -0.079, 0, 0.12, 0.252);
  const label = canvas(256, 192);
  label.fillStyle = '#1e5d87';
  label.fillRect(0, 0, 256, 192);
  label.fillStyle = '#e0ecf8';
  label.font = '900 italic 74px sans-serif';
  label.fillText('FIZZ', 43, 100);
  label.font = 'bold 24px sans-serif';
  label.fillText('TEST BLEND', 55, 145);
  const decal = mesh(
    bottle,
    new T.CylinderGeometry(0.121, 0.121, 0.202, 32, 1, true, -1.04, 2.08),
    new T.MeshStandardMaterial({ map: texture(label) }),
    0,
    -0.079,
    0,
  );
  decal.rotation.y = -0.19;
  const grains = new T.BufferGeometry(),
    rand = random(731),
    dust = new Float32Array(360 * 3);
  const drops = new T.Points(grains, new T.PointsMaterial({ size: 0.009, color: 0xfffcf4 }));
  drops.frustumCulled = false;
  scale.add(drops);
  grains.setAttribute('position', new T.BufferAttribute(dust, 3));
  box(test, dark, -0.28, 0.13, 0, 0.492, 0.26, 0.413);
  box(test, pbr('metal', 0x344767), -0.28, 0.33, 0, 0.352, 0.24, 0.304);
  beam(test, metal, [-0.603, 0.477, 0], [0.033, 0.477, 0], 0.121, 0.121, 40);
  beam(test, dark, [0.024, 0.477, 0], [0.104, 0.477, 0], 0.059, 0.096);
  beam(test, metal, [-0.28, 0.29, 0.12], [-0.28, 0.29, 0.28], 0.036);
  beam(test, metal, [-0.564, 0.29, 0.28], [-0.016, 0.29, 0.28], 0.012);
  return (isTest, fill, ingredient, grams) => {
    test.visible = isTest;
    scale.visible = !isTest;
    mound.scale.y = Math.min(1, fill * 0.9);
    mound.visible = fill > 0;
    const sugar = ingredient === 0,
      liquid = ingredient === 1;
    bag.position.set(sugar ? -0.36 : -0.631, sugar ? 0.98 : 0.37, 0);
    bag.rotation.z = sugar ? -2.02 : 0.1;
    bottle.position.set(liquid ? 0.33 : 0.624, liquid ? 0.976 : 0.321, 0);
    bottle.rotation.z = liquid ? 2.18 : 0;
    cap.visible = !liquid;
    drops.visible = sugar || liquid;
    if (drops.visible) {
      for (let i = 0; i < dust.length; i += 3) {
        const spread = 0.012 + 0.029 * rand();
        dust[i] = (liquid ? 0.095 : -0.043) + (rand() - 0.5) * spread;
        dust[i + 1] = 0.29 + rand() * 0.525;
        dust[i + 2] = (rand() - 0.5) * spread;
      }
      grains.attributes.position.needsUpdate = true;
    }
    lcd.fillStyle = '#a4cdda';
    lcd.fillRect(0, 0, 256, 62);
    lcd.fillStyle = '#111d2c';
    lcd.font = 'bold 51px monospace';
    lcd.textAlign = 'center';
    lcd.fillText(`${grams.toFixed(1)} g`, 128, 49);
    readout.needsUpdate = true;
  };
}
