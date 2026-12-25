import * as T from '../../skyspine/vendor/three.module.min.js';
import { Batch, mesh, group } from '../../skyspine/js/geometry.js';
import { OPEN, END, LANE, HALF, ROOF, DECK, AXLES, TYRE, DRAG_TIME, sector, block, height, truckX, door, smooth } from './course.js';
import { decal, glow } from './paint.js';

const silver = 0xb8c3c8, dark = 0x10151e, glass = 0x20374f, blue = 0x074aca, navy = 0x082775;
const red = new T.Color(2.4, 0.009, 0.018), white = new T.Color(2.6, 2.65, 2.3);
const paint = new T.MeshPhongMaterial({ vertexColors: true, shininess: 36, specular: 0x353941 });
const pair = [-1, 1];
// Loft bevelled cross sections instead of stacking square vehicle bodies.
function shell(b, color, levels) {
  const geom = new T.BufferGeometry(), pos = [], idx = [];
  for (const [y, w, front, back, bevel] of levels) {
    const a = w - bevel;
    const row = [[-a, front], [a, front], [w, front + bevel], [w, back - bevel], [a, back], [-a, back], [-w, back - bevel], [-w, front + bevel]];
    for (const [x, z] of row) pos.push(x, y, z);
  }
  const last = pos.length / 3 - 8;
  for (let i = 0; i < last; i++) {
    const j = i % 8 === 7 ? i - 7 : i + 1;
    idx.push(i, i + 8, j, j, i + 8, j + 8);
  }
  for (let j = 1; j < 7; j++) idx.push(last, last + j + 1, last + j, 0, j, j + 1);
  geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geom.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  geom.setIndex(idx); const shape = geom.toNonIndexed(); shape.computeVertexNormals();
  b.part(shape, color, 0, 0, 0);
}
function wheel(b, x, r, z, alongX) {
  const p = (d, dy = 0, dx = 0) => alongX ? [x + dx, r + dy, z + d * Math.sign(z)] : [x + d * Math.sign(x), r + dy, z + dx];
  const layer = (a, v, rad, color) => b.tube(color, p(a), p(v), r * rad, r * rad, 22);
  layer(-0.18, 0.123, 1, 0x16171c);
  layer(0.121, 0.15, 0.92, 0x25262d);
  layer(0.15, 0.155, 0.77, 0x141521);
  layer(0.155, 0.17, 0.65, silver);
  layer(0.17, 0.174, 0.55, 0x49505c);
  layer(0.174, 0.19, 0.24, silver);
  layer(0.19, 0.194, 0.16, dark);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, dx = Math.cos(a) * r, dy = Math.sin(a) * r;
    b.tube(silver, p(0.18, dy * 0.18, dx * 0.18), p(0.18, dy * 0.56, dx * 0.56), 0.021, 0.034, 5);
  }
}
function label(parent, map, x, y, z, w, h, yaw = 0) {
  const m = mesh(parent, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, transparent: true }));
  m.rotation.y = yaw; m.position.set(x, y, z); return m;
}
function semi() {
  const tractor = new T.Group(), b = new Batch(true), end = OPEN / 2 + 0.12;
  const mid = (DECK + ROOF) / 2, h = ROOF - DECK;
  tractor.name = 'semi';
  b.box(0x292933, 0.98, 0.687, 0, 19.5, 0.24, 1.7);
  b.box(0x715849, 0, DECK - 0.08, 0, END * 2, 0.16, HALF * 2);
  b.box(0xe7e1d3, 0, ROOF + 0.11, 0, END * 2, 0.16, HALF * 2);
  for (const x of AXLES) b.tube(dark, [x, TYRE, -1.09], [x, TYRE, 1.09], 0.095);
  for (let i = -9; i <= 9; i++) {
    b.box(0x423735, i * 0.77, DECK, 0, 0.019, 0.012, HALF * 2);
    b.box(0x273343, i * 0.77, ROOF + 0.03, 0, 0.054, 0.06, HALF * 2);
  }
  for (const d of pair) {
    b.box(navy, d * (END + OPEN / 2) / 2, mid, 0, END - OPEN / 2, h, HALF * 2);
    b.box(0xd62a39, 0, DECK - 0.08, d * HALF, END * 2, 0.16, 0.11);
    b.box(blue, 0, ROOF + 0.11, d * HALF, END * 2, 0.22, 0.11);
    b.box(0x22324d, 0, 1.12, d * 0.75, 14.2, 0.69, 0.13);
    // Two telescoping panels per side. Local x=0 is the bright moving
    // jamb; stretch back to the fixed end post, leaving a real cut-out.
    const shutter = new Batch(true);
    for (const face of pair) {
      shutter.box(blue, d * 0.5, mid, face * HALF, 1, h, 0.086);
      for (let i = 1; i < 12; i++) shutter.box(navy, d * i / 12, mid, face * HALF, 0.009, h, 0.095);
      shutter.box(0xffba09, d * 0.018, mid, face * HALF, 0.036, h, 0.11);
      for (let i = 0; i < 5; i++) shutter.box(dark, d * 0.018, DECK + 0.2 + i * 0.57, face * HALF, 0.037, 0.22, 0.112);
    }
    shutter.build(tractor, paint, true).name = `door${d}`;
    b.box(0x92969b, 0, 0.61, d * 1.06, 5.6, 0.26, 0.16);
    for (const side of pair) {
      b.box(0x0e2347, side * end, mid, d * HALF, 0.24, h, 0.11);
      b.box(silver, side * end, mid, d * 1.367, 0.073, h, 0.022);
      for (let i = 0; i < 5; i++) b.box(i % 2 ? 0xfaaaa0 : 0xffbe21, side * (end - 0.08), DECK + 0.25 + i * 0.55, d * 1.369, 0.07, 0.29, 0.02);
    }
    for (let i = -7; i <= 7; i++) {
      b.box(i % 2 ? 0xffcf54 : white, i, 0.98, d * 1.36, 0.37, 0.043, 0.02);
      b.box(0x3d9dff, i, ROOF + 0.12, d * 1.37, 0.77, 0.04, 0.015);
    }
    b.box(dark, -7.32, 0.62, d * 1.05, 0.16, 0.39, 0.53);
    b.box(red, -7.41, 0.67, d * 1.07, 0.05, 0.16, 0.41);
    for (const x of AXLES) wheel(b, x, TYRE, d * 1.09, true);
    b.box(0x303c4a, 8.48, 0.61, d * 1.1, 1.79, 0.71, 0.29);
    b.box(0x324154, -3.25, 0.56, d * 1.05, 0.06, 0.72, 0.41);
    for (let k = 0; k < 4; k++) b.box(0x112d5e, 8.03, 2.85 + k * 0.145, d * 1.29, 0.36, 0.055, 0.08);
    for (const y of [0.39, 0.65]) b.box(silver, 9.02, y, d * 1.23, 0.75, 0.075, 0.13);
  }
  // Cab-over. Hollow glasshouse with two unoccupied seats, wheel, mirrors,
  // roof-mounted range finder and a blue aero deflector behind the roof.
  const cab = new Batch(true);
  shell(cab, blue, [[0.95, 1.18, -1.41, 1.51, 0.19], [1.4, 1.28, -1.59, 1.53, 0.16], [2.25, 1.26, -1.53, 1.51, 0.18]]);
  shell(cab, blue, [[3.31, 1.25, -1.35, 1.52, 0.15], [3.66, 1.21, -1.25, 1.52, 0.29], [4.05, 1.12, -0.51, 1.5, 0.32]]);
  shell(cab, navy, [[0.28, 1.17, -1.49, -0.99, 0.13], [1.1, 1.27, -1.57, -0.97, 0.18]]);
  cab.box(blue, 0, 2.69, 1.03, 2.49, 1.58, 0.91);
  cab.box(glass, 0, 2.77, -1.423, 2.34, 1.14, 0.06, [-0.16, 0, 0]);
  cab.box(dark, 0, 1.2, -1.586, 1.8, 1.32, 0.087);
  for (let i = 0; i < 8; i++) cab.box(i % 4 ? 0x49515f : silver, 0, 0.65 + i * 0.16, -1.65, 1.79, 0.042, 0.053);
  cab.box(0x1b222c, 0, 3.37, -1.37, 2.42, 0.14, 0.22);
  cab.tube(dark, [0, 4, 0.37], [0, 4.18, 0.37], 0.215);
  cab.tube(0x65e4ff, [0, 4.18, 0.37], [0, 4.26, 0.37], 0.21);
  for (const d of pair) {
    cab.box(dark, d * 0.71, 2.48, 0.21, 0.56, 0.84, 0.24, [0.1, 0, 0]);
    cab.box(dark, d * 0.71, 2.85, 0.22, 0.33, 0.29, 0.18);
    cab.box(blue, d * 1.16, 2.77, -1.38, 0.17, 1.32, 0.15, [-0.17, 0, 0]);
    cab.box(dark, d * 1.23, 2.3, -0.36, 0.08, 0.14, 1.95);
    cab.box(0x101f38, d * 1.24, 2.81, 0.54, 0.07, 1.07, 0.15);
    cab.box(0x022875, d * 1.23, 1.67, -0.3, 0.081, 1.19, 1.94);
    cab.box(blue, d * 1.265, 1.73, -0.31, 0.029, 1.048, 1.9);
    cab.box(dark, d * 1.29, 2.13, 0.35, 0.048, 0.081, 0.26);
    cab.box(0x10a4f6, d * 1.28, 1.31, -0.28, 0.05, 0.089, 1.87);
    cab.box(white, d * 1.02, 0.77, -1.57, 0.24, 0.34, 0.077);
    cab.box(0xffaf21, d * 1.04, 1.08, -1.58, 0.28, 0.105, 0.069);
    cab.box(dark, d * 1.36, 3.26, -1.24, 0.47, 0.068, 0.14);
    cab.box(dark, d * 1.53, 2.85, -1.24, 0.16, 0.82, 0.27);
    cab.box(0x52748c, d * 1.55, 2.86, -1.08, 0.13, 0.65, 0.045);
    cab.box(white, d * 0.97, 3.56, -1.29, 0.32, 0.078, 0.09);
  }
  cab.part(new T.TorusGeometry(0.24, 0.032, 5, 14), dark, -0.69, 2.49, -0.88, 1, 1, 1, [-0.85, 0, 0]);
  const shellMesh = cab.build(tractor, paint, true);
  shellMesh.position.x = 9.73; shellMesh.rotation.y = -Math.PI / 2;
  b.build(tractor, paint, true);
  const window = new T.MeshPhongMaterial({color: 0x2c6eb4, transparent: true, opacity: 0.57, shininess: 50});
  const name = decal('NO DRIVER', '#fff', '#073ca8');
  for (const d of pair) {
    label(tractor, name, 10, 1.77, d * 1.294, 1.76, 0.51, d < 0 ? Math.PI : 0);
    mesh(tractor, new T.BoxGeometry(1.84, 1, 0.03), window).position.set(10.13, 2.83, d * 1.232);
  }
  return tractor;
}
function suv(scene) {
  const obj = group(scene), b = new Batch(), body = 0x232b37;
  shell(b, dark, [[0.24, 0.987, -2.23, 2.36, 0.23], [0.52, 1.108, -2.34, 2.418, 0.17]]);
  shell(b, body, [[0.47, 1.06, -2.32, 2.4, 0.19], [0.91, 1.134, -2.38, 2.43, 0.21], [1.22, 1.04, -2.25, 2.34, 0.17]]);
  shell(b, 0x131f2a, [[1.22, 1.039, -1.37, 2.32, 0.145], [1.78, 0.875, -0.65, 1.84, 0.2]]);
  shell(b, body, [[1.77, 0.89, -0.66, 1.87, 0.165], [1.857, 0.82, -0.58, 1.81, 0.22]]);
  b.box(0x313c47, 0, 1.752, 1.95, 1.85, 0.083, 0.35, [-0.023, 0, 0]);
  b.box(0x303c4d, 0, 1.207, 2.351, 1.987, 0.025, 0.046);
  b.box(0x10161c, 0, 0.93, 2.442, 1.89, 0.037, 0.057);
  b.box(0x3e4857, 0, 0.57, 2.427, 1.85, 0.036, 0.05);
  for (let i = -4; i <= 4; i++) b.box(0x282f3b, i * 0.115, 0.266, 2.36, 0.033, 0.172, 0.134, [-0.26, 0, 0]);
  for (let i = 0; i < 3; i++) b.box(0xffda0a, -0.71 + i * 0.079, 0.76, 2.482, 0.05, 0.082, 0.018, [0, 0, -0.36]);
  b.box(dark, 0, 1.07, 2.405, 1.97, 0.25, 0.096);
  b.box(red, 0, 1.09, 2.46, 2.04, 0.044, 0.052);
  b.box(0x111421, 0, 0.719, 2.42, 1.66, 0.36, 0.09);
  b.box(0x49515d, 0, 0.355, 2.392, 1.95, 0.062, 0.116);
  for (const d of pair) {
    for (const z of [-1.53, 1.53]) {
      b.oval(0x12151b, d * 1.076, 0.45, z, 0.265, 1.063, 1.1);
      wheel(b, d * 1.03, 0.44, z, false);
    }
    b.box(0x111724, d * 0.953, 1.5, 0.49, 0.064, 0.61, 0.15, [0, 0, d * 0.3]);
    b.box(0x151a24, d * 1.17, 1.31, -1.14, 0.36, 0.16, 0.22);
    b.box(0x566570, d * 0.689, 1.86, 0.61, 0.065, 0.054, 2.17);
    b.box(0x222632, d * 0.95, 1.47, 1.99, 0.157, 0.765, 0.26, [-0.65, 0, d * 0.23]);
    for (let i = 0; i < 3; i++) b.box(red, d * 0.815, 1.127 - 0.055 * i, 2.467, 0.47 - i * 0.07, 0.042, 0.036);
    b.box(red, d * 1.051, 1.09, 2.206, 0.104, 0.128, 0.39);
    b.box(0x991932, d * 0.78, 0.53, 2.439, 0.375, 0.04, 0.03);
    for (const x of [0.67, 0.851]) {
      b.tube(silver, [d * x, 0.284, 2.21], [d * x, 0.284, 2.43], 0.089);
      b.tube(dark, [d * x, 0.284, 2.4], [d * x, 0.284, 2.44], 0.07);
    }
  }
  b.box(0x10101a, 0, 1.42, 2.29, 1.32, 0.445, 0.146);
  b.tube(0xffbb19, [0.62, 0.44, 2.42], [0.62, 0.42, 2.59], 0.056);
  b.build(obj, paint, true);
  label(obj, decal('GS • 007', '#191b22', '#ffbb22'), 0, 0.751, 2.49, 0.723, 0.185);
  const screens = ['STOP', 'JUMP'].map((s, i) => label(obj, decal(s, 'white', i ? '#00cf53' : '#f20929', 115), 0, 1.42, 2.37, 1.25, 0.37));
  const lens = new T.Sprite(new T.SpriteMaterial({ map: glow(), color: 0xff071e, blending: T.AdditiveBlending, opacity: 0.74, depthWrite: false }));
  lens.scale.set(2.26, 1.14, 1); lens.position.set(0, 1.42, 2.42); obj.add(lens);
  const rail = mesh(obj, new T.BoxGeometry(1.76, 0.073, 0.04), new T.MeshBasicMaterial());
  rail.position.set(0, 1.8, 2.14);
  // Tight contact under the tyres in addition to the sun's long shadow.
  const occlusion = mesh(obj, new T.PlaneGeometry(4.55, 7.73), new T.MeshBasicMaterial({map: glow(),
    color: 0x080f21, transparent: true, opacity: 0.92, depthWrite: false }));
  occlusion.rotation.x = -Math.PI / 2; occlusion.position.y = 0.036;
  return { obj, set(green = false) {
    screens[0].visible = !green; screens[1].visible = green;
    lens.material.color.set(green ? 0x0cff4b : 0xff061a);
    rail.material.color.copy(lens.material.color);
  } };
}
export function traffic(scene) {
  const car = suv(scene), model = semi(), trucks = [], hitch = new T.Vector3();
  return function update(r, clock, title) {
    const g = r.gate, d = g.s - r.s;
    const away = title ? 0 : Math.max(smooth(21, 10, d), r.armed ? smooth(DRAG_TIME, 0, r.coast) : 0), side = g.x < -0.9 ? -1 : 1;
    const obj = car.obj, lead = title ? 7.6 : 9.62 - 11.4 * away, centre = r.s + lead;
    obj.visible = d > 5.2 && d < 149 && away < 1;
    obj.position.set(title ? r.carX : -side * (1.52 + away * 2.6), height(centre), -lead);
    obj.rotation.y = title ? 0.066 : side * away * 0.37;
    obj.rotation.x = (height(centre + 2) - height(centre - 2)) / 4;
    car.set(r.green);
    hitch.set(0.62, 0.42, 2.58); obj.localToWorld(hitch);
    let count = 0;
    const current = sector(r.s);
    for (let id = current - 1; id <= current + 1; id++) for (const gate of block(id).gates) {
      const ahead = gate.s - r.s;
      if (ahead < -14 || ahead > 215) continue;
      for (const lane of pair) for (let j = -1; j <= 1; j++) {
        // The title frames the approaching cabs, not the preceding pair.
        if (title && j !== -1) continue;
        const x = truckX(gate, clock, lane, j), dir = lane * gate.direction;
        if (Math.abs(x) > Math.max(34, ahead + 8)) continue;
        if (!trucks[count]) { trucks[count] = model.clone(); scene.add(trucks[count]); }
        const truck = trucks[count++]; truck.visible = true;
        truck.position.set(x, height(gate.s) + 0.02, r.s - gate.s - lane * LANE);
        truck.rotation.y = dir === 1 ? 0 : Math.PI;
        for (const side of pair) {
          const panel = truck.getObjectByName(`door${side}`);
          panel.position.x = door(gate, x, dir, side);
          panel.scale.x = OPEN / 2 - side * panel.position.x;
          panel.visible = panel.scale.x > 0;
        }
      }
    }
    for (let i = count; i < trucks.length; i++) trucks[i].visible = false;
    return obj.visible ? hitch : null;
  };
}
