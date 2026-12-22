import * as T from 'three';
import { group, mesh, box, cyl, lathe, plate, beam, torus, TAU, batch } from './geometry.js';
import { pbr, canvas, texture, random, scuff, circle, stroke } from './textures.js';
import { PAINTS } from './data.js';
import { computeRocketStats } from './state.js';

const labels = new Map();
function print(key, w, h, draw) {
  if (!labels.has(key)) {
    const c = canvas(w, h);
    draw(c, w, h);
    scuff(c, Math.floor((w * h) / 240), random(121));
    labels.set(key, new T.MeshStandardMaterial({ map: texture(c), roughness: 0.39, metalness: 0.055 }));
  }
  return labels.get(key);
}
function wrap(g, m, r, y, h) {
  const label = mesh(g, new T.CylinderGeometry(r, r, h, 72, 1, true), m, 0, y, 0);
  label.rotation.y = Math.PI;
  return label;
}
function badge(c, x, y, r, fg, bg) {
  circle(c, x, y, r, bg);
  c.save();
  c.translate(x, y);
  c.rotate(0.36);
  c.fillStyle = fg;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (TAU * i) / 10 - Math.PI / 2,
      l = r * (i % 2 ? 0.34 : 0.78);
    c.lineTo(Math.cos(a) * l, Math.sin(a) * l);
  }
  c.fill();
  c.restore();
}
function sodaLabel(paint, decal) {
  return print('soda' + paint.id + decal, 1024, 256, (c, w, h) => {
    const ink = paint.accent;
    c.fillStyle = paint.color;
    c.fillRect(0, 0, w, h);
    c.fillStyle = ink;
    c.fillRect(0, 7, w, 4);
    c.fillRect(0, h - 11, w, 4);
    c.fillStyle = '#42040039';
    c.beginPath();
    c.moveTo(0, 178);
    c.bezierCurveTo(320, 60, 512, 240, 805, 100);
    c.lineTo(w, 190);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.fill();
    c.textAlign = 'center';
    c.fillStyle = ink;
    c.font = 'bold 19px sans-serif';
    c.fillText('•   O R I G I N A L    C O L A   •', 512, 49);
    c.save();
    c.translate(509, 158);
    c.rotate(-0.105);
    c.font = '900 italic 126px Georgia,serif';
    c.fillText(decal === 'STAR' ? 'Star' : decal === 'SKY' ? 'Sky' : decal === 'NONE' ? 'Cola' : decal, 0, 0, 344);
    c.beginPath();
    c.moveTo(-131, 26);
    c.quadraticCurveTo(0, -12, 155, 15);
    c.quadraticCurveTo(2, 10, -131, 26);
    c.fill();
    c.restore();
    c.font = 'bold 16px sans-serif';
    c.fillText('ICE COLD    •    SPARKLING', 512, 224);
    badge(c, 282, 119, 32, paint.color, ink);
    badge(c, 742, 119, 32, paint.color, ink);
    c.fillRect(35, 35, 144, 185);
    c.fillStyle = '#171819';
    c.font = '900 15px sans-serif';
    c.fillText('Nutrition Facts', 107, 55);
    for (let i = 0; i < 15; i++) c.fillRect(41, 66 + i * 10, 132, i % 4 === 0 ? 4 : 1);
    c.fillStyle = '#fbf7ea';
    c.fillRect(805, 104, 180, 113);
    c.fillStyle = '#171819';
    for (let i = 0; i < 46; i++) c.fillRect(814 + i * 3.54, 111, 1 + (i % 3), 83);
    c.font = '13px monospace';
    c.fillText('5 62177 04248 8', 896, 209);
    c.fillStyle = ink;
    c.font = 'bold 22px sans-serif';
    c.fillText('500 mL ℮', 894, 76);
  });
}
function airframeLabel(paint, decal) {
  return print('core' + paint.id + decal, 768, 1024, (c, w, h) => {
    const ink = paint.accent;
    c.fillStyle = paint.color;
    c.fillRect(0, 0, w, h);
    c.fillStyle = ink;
    for (let i = 0; i < 24; i++) c.fillRect(i * 32, 37 + (i % 2) * 32, 32, 32);
    for (const y of [0, 117, 941, 995]) c.fillRect(0, y, w, 4);
    if (decal !== 'NONE')
      for (const x of [0, 384, 768]) {
        badge(c, x, 263, 67, paint.color, paint.accent);
        c.save();
        c.textAlign = 'left';
        c.translate(x - 32, 371);
        c.rotate(Math.PI / 2);
        c.fillStyle = ink;
        c.font = '900 90px sans-serif';
        c.fillText(decal === 'STAR' ? '★ ★ ★' : decal, 0, 0, 365);
        c.restore();
        c.fillStyle = ink;
        c.font = 'bold 16px monospace';
        c.textAlign = 'center';
        c.fillText('▲  FLIGHT  ▲', x, 790);
        c.fillRect(x - 36, 804, 72, 2);
        c.fillText('SERIES I', x, 829);
      }
    for (let y = 140; y < 900; y += 66) for (const x of [185, 573]) circle(c, x, y, 2.5, '#2222226f');
    for (const x of [242, 526]) stroke(c, x, 0, x, h, '#4d4d4d2b', 1);
  });
}
let pet;
function plastic() {
  if (!pet) {
    pet = new T.MeshPhysicalMaterial({
      color: 0x9fbbb2,
      metalness: 0.18,
      roughness: 0.18,
      envMapIntensity: 1.56,
      clearcoat: 1,
      clearcoatRoughness: 0.065,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: T.DoubleSide,
    });
    pet.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        diffuseColor.a += .56*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.)+.115*length(outgoingLight);
        #include <opaque_fragment>`,
      );
    };
  }
  return pet;
}
const profile = [
  [0.34, 0],
  [0.34, 0.061],
  [0.37, 0.089],
  [0.45, 0.125],
  [0.67, 0.176],
  [0.85, 0.236],
  [0.94, 0.28],
  [0.983, 0.316],
  [1, 0.36],
  [1, 0.388],
  [0.982, 0.397],
  [0.982, 0.403],
  [1, 0.411],
  [1, 0.808],
  [0.976, 0.817],
  [1, 0.831],
  [1, 0.914],
  [0.987, 0.946],
  [0.935, 0.978],
  [0.85, 1],
  [0.136, 1],
  [0, 0.973],
];
export function sodaBottle(root, rad, len, paint = PAINTS[0], decal = 'SKY', spare = false) {
  const shape = profile.map(([r, t]) => [rad * r, len * t]);
  const shell = lathe(root, plastic(), shape);
  shell.renderOrder = 3;
  shell.castShadow = false;
  const label = wrap(root, sodaLabel(paint, decal), rad * 1.014, len * 0.621, len * 0.277);
  if (spare) label.rotation.z = Math.PI;
  const rim = pbr('metal', 0xbac9c7, 1, 1, { metalness: 0.35, roughness: 0.22 });
  for (const t of [0.027, 0.052, 0.081])
    torus(root, rim, 0, len * t, 0, rad * (t === 0.081 ? 0.416 : 0.361), rad * 0.03);
  for (const t of [0.387, 0.808, 0.899]) torus(root, plastic(), 0, len * t, 0, rad, rad * 0.018).renderOrder = 3;
  if (spare) {
    cyl(root, pbr('enamel', paint.color), 0, 0.013, 0, rad * 0.395, len * 0.089);
    return;
  }
  // A shaped liquid column plus a horizontal meniscus, clipped to the PET profile.
  const liquid = new T.MeshPhysicalMaterial({
    color: 0x48b7dc,
    roughness: 0.105,
    transparent: true,
    opacity: 0.77,
    clearcoat: 1,
    depthWrite: false,
  });
  const water = lathe(root, liquid, shape);
  water.renderOrder = 1;
  water.castShadow = false;
  const top = cyl(root, liquid, 0, 0, 0, rad, 0.003);
  top.renderOrder = 2;
  const waterline = torus(root, 0xb2f5ff, 0, 0, 0, rad, rad * 0.014);
  waterline.castShadow = false;
  let previous = -1;
  function setLevel(fill) {
    if (fill === previous) return;
    previous = fill;
    water.visible = top.visible = waterline.visible = fill > 0.001;
    if (!water.visible) return;
    const y = len * Math.min(0.96, 0.105 + 0.935 * fill),
      a = water.geometry.attributes.position;
    const k = shape.findIndex((p) => p[1] > y),
      [r0, h0] = shape[k - 1],
      [r1, h1] = shape[k];
    const radius = (r0 + ((r1 - r0) * (y - h0)) / (h1 - h0)) * 0.971;
    for (let i = 0; i < a.count; i++) {
      const j = i % shape.length,
        angle = (Math.floor(i / shape.length) * TAU) / 56;
      const r = j >= k ? radius : shape[j][0] * 0.971;
      a.setXYZ(i, Math.sin(angle) * r, Math.min(shape[j][1], y), Math.cos(angle) * r);
    }
    a.needsUpdate = true;
    top.position.y = waterline.position.y = y;
    top.scale.x = top.scale.z = waterline.scale.x = waterline.scale.z = radius / rad;
  }
  setLevel(0);
  setLevel.dispose = () => liquid.dispose();
  return setLevel;
}
function noseCone(g, r, h, paint, nose) {
  const col = paint.id === 'coke' ? nose.color : paint.color;
  const finish = pbr('enamel', col, 1, 1, {
    clearcoat: 0.94,
    clearcoatRoughness: 0.14,
    roughness: 0.32,
    metalness: 0.13,
  });
  const curve = [
    [r, 0],
    [r * 1.013, 0.006],
    [r * 1.008, h * 0.105],
  ];
  for (let i = 0; i <= 22; i++) {
    const v = i / 22;
    const width = nose.id === 'paper' ? 1 - v : Math.cos(v * Math.PI * 0.5) ** (nose.id === 'titanium' ? 0.48 : 0.85);
    curve.push([r * (0.042 + 0.958 * width), h * (0.12 + 0.863 * v)]);
  }
  curve.push([0, h]);
  lathe(g, finish, curve);
  torus(g, pbr('metal'), 0, 0.004, 0, r, 0.003);
  if (nose.id === 'cap')
    for (let i = 0; i < 48; i++)
      cyl(
        g,
        finish,
        r * Math.cos((TAU * i) / 48),
        h * 0.067,
        r * Math.sin((TAU * i) / 48),
        0.0019,
        h * 0.081,
        0.0019,
        5,
      );
  if (nose.id === 'titanium') cyl(g, pbr('metal'), 0, h, 0, 0.005, 0.22);
}
function bell(g, r, h, id) {
  const steel = pbr('metal'),
    dark = pbr('metal', 0x6c727c),
    band = pbr('metal', 0xcf9558);
  if (id === 'cork') {
    cyl(g, pbr('rubber'), 0, h * 0.4, 0, r * 0.43, h * 0.55, r * 0.32);
    cyl(g, pbr('cardboard', 0xb09068), 0, h * 0.8, 0, r * 0.32, h * 0.41, r * 0.36);
    cyl(g, dark, 0, 0.012, 0, r * 0.29, 0.024);
    torus(g, steel, 0, h * 0.65, 0, r * 0.41, 0.004);
    return;
  }
  const outer = id === 'vacbell' ? 0.92 : id === 'delaval' ? 0.69 : 0.49;
  lathe(g, dark, [
    [0, 0],
    [r * outer, 0],
    [r * outer, 0.01],
    [r * outer * 0.89, h * 0.275],
    [r * 0.35, h * 0.55],
    [r * 0.29, h * 0.6],
    [r * 0.3, h * 0.73],
    [r * 0.5, h * 0.94],
    [r * 0.54, h],
    [0, h],
  ]);
  cyl(g, 0x1a191c, 0, -0.001, 0, r * outer * 0.88, 0.003);
  torus(g, steel, 0, 0.006, 0, r * outer, 0.005);
  torus(g, band, 0, h * 0.7, 0, r * 0.33, 0.009);
  for (let i = 0; i < 3; i++) torus(g, steel, 0, h * (0.82 + i * 0.072), 0, r * (0.436 + i * 0.084), 0.008);
}
function fins(root, r, base, id, count, paint, bottle) {
  const raw = ['cardboard', 'balsa'].includes(id),
    color = paint.id === 'coke' ? 0x287edc : paint.accent;
  const m = raw
    ? pbr(id, 0xffffff, 3, 3)
    : id === 'carbon'
      ? pbr('carbon', 0xffffff, 3, 3)
      : pbr('enamel', color, 1, 1, { clearcoat: 0.6 });
  for (let i = 0; i < count; i++) {
    const g = group(root, 0, base, 0);
    g.rotation.y = (i * TAU) / count + 0.38;
    if (id === 'gimbal') {
      const alloy = pbr('metal', 0x87929c);
      const width = r * 1.56;
      box(g, alloy, r, 0.5 * r, 0, 0.14 * r, r * 1.16, 0.24 * r);
      for (let j = 0; j <= 5; j++) {
        const t = j / 5;
        box(g, alloy, r + t * width, 0.38 * r, 0, r * 0.052, r * 1.43, r * 0.21);
        box(g, alloy, r + width / 2, r * (-0.32 + t * 1.4), 0, width, r * 0.054, r * 0.21);
      }
      continue;
    }
    const L = id === 'carbon' ? 1.72 : 1.24,
      end = 1 + L;
    const poly = raw
      ? [
          [0.42, -0.83],
          [end, -1.03],
          [end, 0.28],
          [1.02, 1.61],
          [0.72, 0.36],
        ]
      : [
          [bottle ? 0.47 : 0.93, -0.72],
          [end, -1.18],
          [end, -0.36],
          [1, 1.73],
          [0.84, 0.61],
        ];
    const depth = r * (raw ? 0.073 : 0.12);
    plate(
      g,
      m,
      poly.map((a) => a.map((v) => v * r)),
      depth,
      0,
      0,
      0,
      r * 0.018,
    );
    if (raw) {
      for (let j = 0; j < 24; j++)
        box(g, 0x926136, (end - 0.008) * r, (-0.98 + j * 0.052) * r, 0, r * 0.024, r * 0.015, depth);
    }
    if (bottle) {
      const tape = pbr('tape', 0xdadada, 3, 2, { metalness: 0.45 });
      for (const s of [-1, 1])
        box(g, tape, r * 0.977, r * 1.02, r * 0.13 * s, r * 0.114, r * 0.81, r * 0.18).rotation.y = s * 0.35;
    } else {
      for (const s of [-1, 1]) box(g, m, r * 1.012, r * 0.345, r * 0.094 * s, 0.016, r * 2.21, 0.014);
    }
  }
}
function parachute(parent, H, r) {
  const g = group(parent, 0, H * 0.91, 0),
    R = r * 5.4;
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    const m = pbr('enamel', i % 2 ? 0xff481f : 0xfff6e6, 1, 1, { side: T.DoubleSide, roughness: 0.88 });
    const canopy = mesh(g, new T.SphereGeometry(R, 6, 12, a, TAU / 12, 0, Math.PI * 0.506), m, 0, R * 1.92, 0);
    canopy.scale.y = 0.69;
    beam(g, 0xeee3d8, [0, 0, 0], [-Math.cos(a) * R, R * 1.92, Math.sin(a) * R], 0.003, 0.002, 4);
  }
  batch(g);
  g.visible = false;
  return g;
}
export function buildRocket(state) {
  const stats = computeRocketStats(state),
    { body, nose, nozzle } = stats;
  const paint = PAINTS.find((p) => p.id === state.rocket.paint) || PAINTS[0];
  const root = new T.Group(),
    upper = group(root),
    lower = group(root);
  const r = body.radius,
    len = body.length,
    bottle = body.kind === 'water';
  const noseH = r * (nose.id === 'cap' ? 1.96 : nose.id === 'paper' ? 2.62 : 3.06);
  const nozH = r * (nozzle.id === 'cork' ? 0.79 : 1.19),
    H = len + noseH + nozH;
  const steel = pbr('metal'),
    seam = pbr('metal', 0x69717b),
    white = pbr('enamel', 0xf1f2ee, 1, 1, { clearcoat: 0.61 });
  const stage = body.hasStage,
    split = stage ? len * 0.42 : 0;
  let setLevel = () => {};
  if (bottle) {
    const count = body.id === 'tandem' ? 2 : 1;
    setLevel = sodaBottle(group(lower, 0, nozH, 0), r, len / count, paint, state.rocket.decal);
    if (count === 2) {
      sodaBottle(group(lower, 0, nozH + len * 0.5, 0), r, len * 0.5, paint, state.rocket.decal, true);
      cyl(lower, pbr('tape'), 0, nozH + len * 0.591, 0, r * 1.01, len * 0.207);
    }
    cyl(lower, pbr('tape', 0xd6d6d8, 3, 1, { metalness: 0.57 }), 0, len + nozH - 0.03, 0, r * 1.015, 0.067);
  } else {
    const label = airframeLabel(paint, state.rocket.decal);
    const shell = stage ? upper : lower;
    cyl(shell, white, 0, nozH + split + (len - split) / 2, 0, r, len - split, r, 72);
    wrap(shell, label, r * 1.004, nozH + split + (len - split) / 2, len - split);
    torus(lower, steel, 0, nozH, 0, r, 0.004);
    for (const y of [nozH + len - 0.012, nozH + split + 0.01]) torus(shell, steel, 0, y, 0, r, 0.004);
    if (stage) {
      bell(group(upper, 0, split, 0), r, nozH, nozzle.id);
      cyl(lower, white, 0, nozH + split * 0.5, 0, r, split, r, 56);
      cyl(lower, seam, 0, nozH + split, 0, r * 1.016, r * 0.25);
      for (let i = 0; i < 5; i++) torus(lower, steel, 0, nozH + split - r * (0.16 + i * 0.108), 0, r, 0.009);
      if (body.sideBoosters)
        for (let i = 0; i < 3; i++) {
          const a = (TAU * i) / 3 + 0.18,
            booster = group(lower, Math.cos(a) * r * 1.52, 0, Math.sin(a) * r * 1.52);
          const s = r * 0.51;
          cyl(booster, white, 0, len * 0.29 + nozH * 0.65, 0, s, len * 0.58);
          cyl(booster, pbr('enamel', 0xef9223), 0, len * 0.466, 0, s * 1.014, s * 0.82);
          for (let j = 0; j < 5; j++) torus(booster, steel, 0, nozH + j * 0.033, 0, s, 0.006);
          noseCone(group(booster, 0, len * 0.58 + nozH * 0.65, 0), s, s * 2.34, paint, {
            color: 0xf4f4ec,
            id: 'titanium',
          });
          bell(booster, s, nozH * 0.65, 'delaval');
        }
    }
  }
  noseCone(group(upper, 0, len + nozH, 0), r, noseH, paint, nose);
  bell(lower, r, nozH, nozzle.id);
  for (const t of [0.412, 0.82]) {
    const y = nozH + t * len;
    box(lower, steel, -r * 1.13, y, 0, r * 0.34, r * 0.34, r * 0.16);
    cyl(lower, steel, -r * 1.34, y, 0, r * 0.107, r * 0.61);
    torus(lower, seam, -r * 1.34, y + r * 0.3, 0, r * 0.096, 0.002);
  }
  batch(upper);
  batch(lower);
  // Keep the fin collar out of the body batch so dragging the position control
  // only changes a transform, rather than reallocating the airframe every frame.
  const collar = group(lower);
  fins(collar, r, 0, state.rocket.fins, state.rocket.finCount, paint, bottle);
  batch(collar);
  const setFinPosition = (position) => {
    collar.position.y = nozH + len * position;
  };
  setFinPosition(state.rocket.finPos);
  const chute = stats.hasChute ? parachute(root, H, r) : null;
  return {
    root,
    upper,
    lower,
    r,
    H,
    split,
    stats,
    chute,
    setLevel,
    setFinPosition,
    dispose: () => setLevel.dispose?.(),
  };
}

export function markers(parent) {
  const g = group(parent),
    cm = group(g),
    cp = group(g);
  const solid = (color) =>
    new T.MeshBasicMaterial({ color, depthTest: false, depthWrite: false, toneMapped: false, transparent: true });
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 2; j++) {
      const checker = new T.SphereGeometry(1, 12, 10, (i * Math.PI) / 2, Math.PI / 2, (j * Math.PI) / 2, Math.PI / 2);
      const m = solid((i + j) % 2 ? 0xffd32e : 0x14161c),
        n = checker.attributes.normal,
        colors = [];
      for (let v = 0; v < n.count; v++) {
        const l = 0.41 + 0.62 * Math.max(0, -n.getX(v) * 0.3 + n.getY(v) * 0.54 + n.getZ(v) * 0.79);
        colors.push(l, l, l);
      }
      checker.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      m.vertexColors = true;
      mesh(cm, checker, m);
    }
  torus(cm, solid(0xffdc3b), 0, 0, 0, 1, 0.052, false);
  const blue = solid(0x3ddcff);
  torus(cp, blue, 0, 0, 0, 0.78, 0.18, false);
  cyl(cp, blue, 0, 1.35, 0, 0, 0.7, 0.46, 14);
  box(cp, blue, 0, 0.38, 0, 0.19, 1.76, 0.17);
  box(cp, blue, 0, 0, 0, 2.9, 0.16, 0.17);
  const line = solid(0xf4f7fa);
  const leaders = [box(g, line, 0, 0, 0, 1, 0.003, 0.003), box(g, line, 0, 0, 0, 1, 0.003, 0.003)];
  g.traverse((o) => {
    o.castShadow = false;
    o.renderOrder = 11;
  });
  return (rocket, pitch, showCM, showCP) => {
    const { stats, H, r } = rocket;
    [cm, cp].forEach((m, i) => {
      const x = (i ? 1 : -1) * (r + H * 0.137),
        y = (i ? stats.cpNorm : stats.cmNorm) * H;
      m.position.set(x, y, 0);
      m.rotation.x = -pitch;
      m.scale.setScalar(H * 0.032);
      const l = leaders[i];
      l.position.set((x + Math.sign(x) * r * 0.77) * 0.5, y, 0);
      l.scale.x = Math.abs(x) - r * 0.77 - H * 0.067;
      l.visible = m.visible = i ? showCP : showCM;
    });
  };
}
