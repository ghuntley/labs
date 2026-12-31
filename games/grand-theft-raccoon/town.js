import { record } from './batch.js';
import { vehicle } from './cast.js';
import { floor, entry, actorAt } from './world.js';
import { T, dist } from './tuning.js';

const pale = 0xffedcf,
  ink = 0x22203a,
  blue = 0x264478,
  yellow = 0xffbc26,
  peach = 0xf47c72,
  green = 0x139378,
  grey = 0x747995,
  pink = 0xff2076,
  cyan = 0x17fada,
  coral = 0xff493a,
  shade = 0x140e34,
  half = Math.PI / 2;
const candy = [0x49bdc4, 0xf59c69, 0xf77895, 0x82a3e9, 0xd7ae7a, 0xe2b3d5];
const leaves = [0x116650, 0x239f67, 0x419b58, 0x126457, 0x42735d];
function plant(g, large, detail) {
  g.put('leaf', 0, 0.73, 0, large ? 3.61 : 2.13, 1.7, 2.63, leaves[0], 5);
  if (detail) {
    for (let i = 0; i < 7; i++)
      g.put(
        'leaf',
        Math.cos(i * 2.4) * 1.067,
        0.89 + Math.sin(i * 4) * 0.3,
        Math.sin(i * 2.4) * 0.731,
        1.365,
        1.286,
        1.083,
        leaves[i % 5],
        5
      );
    for (let i = 0; i < 5; i++)
      g.put('leaf', Math.cos(i * 1.78), 1.43, Math.sin(i * 1.78), 0.232, 0.245, 0.231, i % 2 ? coral : yellow, 5, 0.36);
    g.disc(0, 0.154, 0, 4, 3.9, shade, 0.78);
  }
}
function palm(g, tree, detail) {
  const { height: h, tilt: s } = tree;
  if (!tree.palm) {
    g.tub(0, h * 0.44, 0, 0.52, h * 0.88, 0.52, 0x663c3c);
    g.put('leaf', 0, h, 0, 5.83, 4.4, 5.12, leaves[1], 5);
    if (detail)
      for (let i = 0; i < 6; i++)
        g.put('leaf', Math.cos(i) * 1.58, h + 0.73 * Math.sin(i * 4), Math.sin(i) * 1.31, 3, 3.7, 3.2, leaves[i % 5], 5);
  } else {
    g.tub(-s * h * 0.111, h * 0.5, 0, 0.355, h * 1.01, 0.355, 0x785053, 0, 0, 0, 0, s * 0.222);
    const top = g.child(-s * h * 0.222, h, 0, s * 4);
    if (detail) {
      for (let i = 1; i < 9; i++)
        top.tub(i * s * h * 0.0222, -i * h * 0.1, 0, 0.376, 0.079, 0.376, 0x4a3241, 0, 0, 0, 0, s * 0.222);
      for (let j = 0; j < 4; j++)
        top.put('leaf', Math.cos(j * 1.6) * 0.255, -0.306, Math.sin(j * 1.6) * 0.255, 0.555, 0.647, 0.441, 0x654034);
    }
    const n = detail ? 12 : 7;
    for (let i = 0; i < n; i++)
      top.put(
        'frond',
        0,
        0,
        0,
        1.12,
        2.245,
        2.71 + 0.63 * Math.sin(i * 4),
        leaves[i % 5],
        5,
        0,
        0.14 + Math.sin(i * 4.22) * 0.5,
        (i * Math.PI * 2) / n,
        0.12 * i
      );
  }
  if (detail) {
    g.disc(0, 0.157, 0, 2.46, 1.85);
    g.disc(-0.55, 0.153, 2, 1.035, 6, shade, 0.385, -0.29);
    g.disc(-1.666, 0.151, 5, 6, 4.6, shade, 0.315);
  }
}
function lamp(g, detail) {
  g.tub(0, 2.91, 0, 0.109, 5.82, 0.109, ink);
  g.tub(0, 0.498, 0, 0.274, 0.97, 0.274, ink);
  g.box(-0.657, 5.807, 0, 1.4, 0.126, 0.115, ink);
  g.box(-1.401, 5.72, 0, 0.81, 0.165, 0.453, ink);
  g.box(-1.401, 5.615, 0, 0.712, 0.08, 0.395, 0xffd474, 6, 3.5);
  if (detail) {
    g.halo(-1.43, 5.53, 0, 2.4, 2.4, 0xffb250, 0.39);
    g.disc(-3.36, 0.023, 0, 6, 10, 0xff8b24, 0.244);
    g.disc(0, 0.165, 0, 3.5, 8.4, 0xffae42, 0.178);
  }
}
function building(g, b, venue, detail) {
  const { width: w, depth: d, height: h, style: s, kind } = b,
    house = kind === 'house',
    diner = kind === 'diner',
    tall = kind === 'hotel';
  const wall = diner ? [0xff99a5, 0x76dec2, 0xffaf6e, 0xeb7258][venue] : candy[s],
    trim = diner ? pink : cyan;
  if (kind === 'beacon') {
    for (let i = 0; i < 5; i++) g.tub(0, 1 + i * 2, 0, 4 - i * 0.32, 2, 4 - i * 0.32, i % 2 ? coral : pale, 1);
    g.tub(0, 10, 0, 3.8, 0.33, 3.8, ink, 2);
    g.tub(0, 11, 0, 2.14, 2, 2.14, 0xffe586, 6, 2.3);
    g.put('peak', 0, 12.44, 0, 3.74, 1.86, 3.74, coral);
    g.tub(0, 13.7, 0, 0.12, 1.1, 0.12, ink);
    for (let i = 0; i < 8; i++)
      g.tub(Math.sin((i * Math.PI) / 4) * 1.21, 11, Math.cos((i * Math.PI) / 4) * 1.21, 0.115, 2, 0.115, ink);
    g.halo(0, 11, 0, 6, 6, yellow, 0.42);
    g.disc(0, 0.152, 0, 6.5, 6.5);
    return;
  }
  g.box(0, h * 0.5, 0, w, h, d, wall, house ? 7 : 1);
  g.box(0, h, 0, w + 0.314, 0.283, d + 0.33, pale, 1);
  if (tall) {
    for (let i = 0; i < 4; i++) {
      const f = g.child(0, 0, 0, i * half);
      const z = (i % 2 ? w : d) * 0.5;
      f.sign(0, h * 0.57, z + 0.03, (i % 2 ? d : w) * 0.95, h * 0.81, 12 + ((s + i) % 4), 0, 1);
    }
    g.box(0, h + 0.274, 0, w + 0.22, 0.095, d + 0.27, s % 2 ? cyan : pink, 6, 2);
    g.box(-1, h + 0.87, 0, 3.5, 1.64, 4, wall, 1);
    g.tub(-1, h + 2, 0, 0.148, 5, 0.148, ink);
    g.ball(-1, h + 4.52, 0, 0.232, 0.234, 0.237, coral, 6, 3);
    return;
  }
  if (detail) {
    g.disc(0, 0.149, 0, w + 6, d + 6, shade, 0.91);
    g.disc(-1, 0.147, 3, w + 4, d + 3, shade, 0.64);
  }
  if (house) {
    const roof = [0xc44b4c, 0x34567e, 0x8d516a][s % 3];
    for (const sign of [-1, 1]) {
      g.box(0, h + 0.55, d * 0.276 * sign, w + 1, 0.22, d * 0.608, roof, 1, 0, sign * 0.32);
      g.box(0, h - 0.15, d * 0.556 * sign, w + 1, 0.242, 0.236, pale);
    }
    g.box(-w * 0.262, h + 0.54, 1, 1.155, 2, 0.967, peach, 7);
    g.box(-w * 0.262, h + 1.581, 1, 1.327, 0.186, 1.112, ink);
    g.box(0, h + 0.47, 0, w - 0.1, 1.23, d * 0.48, wall);
    g.box(-w / 2 - 0.061, 1.295, 0, 0.174, 2.52, 1.37, blue, 1);
    g.box(-w / 2 - 0.71, 2.824, 0, 1.62, 0.189, 2.7, pale);
    g.box(-w / 2 - 0.94, 0.24, 0, 1.88, 0.208, 3.1, grey);
    for (const side of [-1, 1]) {
      g.box(-w / 2 - 0.06, 1.7, side * 2.36, 0.075, 1.4, 1.68, 0xffae45, 0, 0.81);
      if (detail) {
        g.box(-w / 2 - 0.13, 1.69, side * 2.36, 0.112, 0.09, 1.76, ink);
        g.box(-w / 2 - 0.129, 1.7, side * 2.36, 0.121, 1.47, 0.092, ink);
        g.box(-w / 2 - 0.163, 2.427, side * 2.36, 0.228, 0.117, 1.81, pale);
        g.tub(-w / 2 - 1.34, 1.456, side * 1.22, 0.132, 2.67, 0.132, pale);
      }
      for (let i = -1; i <= 1; i++) g.box(i * w * 0.291, 1.885, side * (d * 0.5 + 0.035), 1.73, 1.36, 0.071, 0xffb25b, 0, 0.62);
    }
    if (h > 5) g.sign(-w / 2 - 0.021, 4.53, 0, d - 0.212, 2.71, 12 + (s % 4), -half, 0.8);
    return;
  }
  if (kind === 'kiosk') {
    g.box(0, 2, 0, w + 0.13, 1.23, d + 0.13, blue, 3);
    g.box(0, h, 0, w + 0.68, 0.25, d + 0.68, yellow, 6, 0.8);
    return;
  }
  if (h > 5) g.sign(0, h * 0.5 + 1.893, d * 0.5 + 0.04, w * 0.89, h - 4.52, 12 + (s % 4), 0, 1.36);
  // Continuous chrome kick plates, recessed glass, booth seats and backlit menu.
  for (const side of [0, -1, 1, 2]) {
    const f = g.child(0, 0, 0, side * half),
      z = (side % 2 ? w : d) * 0.5,
      width = side % 2 ? d : w;
    f.box(0, 1.79, z + 0.014, width + 0.023, 2.51, 0.163, ink, 1);
    f.box(0, 1.89, z + 0.111, width - 0.36, 1.974, 0.065, 0x3b385c, 3, 0.36);
    f.box(0, 0.851, z + 0.201, width + 0.262, 0.126, 0.444, pale, 2);
    f.box(0, 3.23, z + 0.33, width + 0.83, 0.38, 1.14, wall, 2);
    f.box(0, 3.222, z + 0.914, width + 1.76, 0.096, 0.085, trim, 6, 2.81);
    f.box(0, 3.439, z + 0.908, width + 1.81, 0.062, 0.09, 0xffd781, 6, 2.4);
    if (detail) {
      for (let i = 0; i < 6; i++) {
        const x = ((i - 2.5) * width) / 6;
        f.box(x, 1.82, z + 0.167, width / 6 - 0.128, 1.717, 0.053, i % 3 ? 0xf58d60 : 0x875c81, 3, i % 3 ? 0.68 : 0.32);
        f.box(x, 1.147, z + 0.203, width / 6 - 0.11, 0.441, 0.052, 0x983754, 1);
        f.box(x, 2.44, z + 0.189, width / 6 - 0.061, 0.151, 0.061, 0xffdd92, 6, 1.255);
        f.box(x - width / 12, 1.902, z + 0.19, 0.106, 2.239, 0.122, ink);
        f.box(x, 1.682, z + 0.242, width / 6, 0.055, 0.024, ink);
      }
      f.box(0, 1.525, z + 0.327, 1.62, 2.84, 0.162, blue, 3);
      f.box(0.534, 1.51, z + 0.45, 0.061, 0.569, 0.119, 0xffcb59, 2);
      f.disc(0, 0.164, z + 1, width * 1.23, 5, diner ? pink : cyan, 0.26);
      for (const s of [-1, 1]) {
        f.tub(s * (width * 0.5 - 0.18), 1.702, z + 0.21, 0.229, 3.378, 0.232, pale, 2);
        f.tub(s * (width * 0.5 - 0.182), 1.68, z + 0.315, 0.09, 2.986, 0.093, trim, 6, 2.02);
      }
    }
    if (side === 0 || side === -1) {
      f.box(0, 4.44, z + 0.213, 6.864, 2.196, 0.427, ink);
      f.sign(0, 4.44, z + 0.437, 6.69, 2.081, diner ? venue : 4 + (s % 2), 0, 1.82);
      f.box(0, 0.488, z + 0.11, width + 0.36, 0.06, 0.364, trim, 6, 1.95);
    }
  }
  if (diner) {
    const logo = g.child(-w * 0.37, 6.757, d * 0.342, -0.56, -0.12, 0.22);
    if (venue === 0) {
      logo.put('ring', 0, 0, 0, 3.64, 3.64, 2.91, 0xe5752d);
      logo.put('ring', 0, 0, 0.171, 3.52, 3.546, 2.791, pink, 0, 0.65);
      if (detail)
        for (let i = 0; i < 22; i++)
          logo.box(
            Math.cos(i * 1.7) * 1.26,
            Math.sin(i * 1.7) * 1.26,
            0.561,
            0.209,
            0.071,
            0.057,
            [cyan, pale, yellow][i % 3],
            6,
            1,
            i * 0.07,
            0,
            i * 1.42
          );
    } else if (venue === 2) {
      logo.put('peak', 0, -0.76, 0, 1.9, 2.53, 1.9, yellow, 0, 0.26, Math.PI);
      for (let i = 0; i < 3; i++)
        logo.ball((i - 1) * 0.53, 0.33 + (i === 1 ? 0.89 : 0), 0, 1.53, 1.53, 1.53, [pink, pale, cyan][i], 0, 0.45);
      logo.ball(0, 2.011, 0, 0.44, 0.44, 0.44, coral, 6, 1.4);
    } else if (venue === 3) {
      logo.tub(0, 0, 0, 3.25, 0.49, 3.25, 0xcd6025, 0, 0.34, half);
      logo.tub(0, 0, 0.15, 2.91, 0.235, 2.91, yellow, 0, 0.53, half);
      for (let i = 0; i < 7; i++) logo.tub(Math.cos(i * 0.9), Math.sin(i * 0.9), 0.28, 0.46, 0.09, 0.46, coral, 0, 0.22, half);
    } else {
      logo.tub(0, 0, 0, 3, 0.69, 3, coral, 0, 0.32);
      logo.tub(0, 0.25, 0, 3.37, 0.183, 3.37, green, 0, 0.28);
      logo.ball(0, 0.548, 0, 3.252, 1.134, 3.252, yellow, 0, 0.33);
      logo.tub(0, -0.478, 0, 3, 0.47, 3, yellow);
    }
    logo.tub(0, -1.7, 0, 0.212, 2.28, 0.212, ink);
  }
}
function pavement(g, c, detail) {
  g.box(32, 0.015, 32, 52, 0.22, 52, 0xaaa1aa, 1);
  g.box(32, 0.044, 32, 51.4, 0.174, 51.4, 0xbfb3b5);
  g.box(19, 0.076, 44, 19.68, 0.124, 23.64, 0x407b69);
  g.box(44.37, 0.074, 44.23, 23.052, 0.126, 23.54, 0x428967);
  g.box(32, 0.113, 29, 47, 0.052, 5.88, 0x777588);
  for (const s of [-1, 1]) {
    for (const k of [0, half]) {
      const side = g.child(32, 0, 32, k);
      side.box(26 * s, 0.062, 0, 0.27, 0.141, 52, 0xecbaa9);
      side.box(23.42 * s, 0.124, 0, 0.052, 0.024, 46.5, grey);
      if (detail) for (let i = -24; i <= 24; i += 3) side.box(24.551 * s, 0.132, i, 2.62, 0.012, 0.029, grey);
    }
  }
  if (detail) {
    for (const v of [39, 50]) g.box(12, 0.149, v, 6.4, 0.031, 1.84, 0xd6b7a7);
    for (let i = 0; i < 15; i++) g.box(29.489, 0.666, 34.5 + i * 1.412, 0.072, 1, 0.916, pale);
    g.box(29.489, 0.702, 44.31, 0.106, 0.11, 21.48, pale);
    if (c.lagoon) {
      g.tub(46, 0.166, 42.375, 7.136, 0.09, 6.82, pale);
      g.tub(46, 0.219, 42.375, 6.82, 0.049, 6.556, 0x008da5, 8, -1);
      for (let i = 0; i < 8; i++) g.box(46, 0.264, 45.527 + i * 0.291, 1.865, 0.127, 0.269, 0xb77851);
      for (const x of [45, 47]) g.tub(x, 0.458, 45.4, 0.182, 0.76, 0.182, 0x834942);
      g.put('ring', 47, 0.65, 45.4, 0.8, 0.8, 0.8, coral, 0, 0.25, half);
    }
    for (const [x, z] of [
      [42.7, 37.8],
      [48.7, 49.2],
    ]) {
      g.tub(x, 1.42, z, 0.065, 2.69, 0.065, pale);
      g.put('peak', x, 2.73, z, 3.06, 0.893, 3.06, c.lagoon ? cyan : coral);
      g.put('peak', x, 2.92, z, 1.84, 0.611, 1.84, pale);
      g.disc(x, 0.15, z, 4, 4, shade, 0.53);
    }
    // Crew hideout: a string of bulbs marks the safe cut between two yards.
    const den = g.child(24, 0, 28.8, -half);
    for (const s of [-1, 1]) den.tub(s * 1.84, 1.86, 0, 0.086, 3.73, 0.086, ink);
    den.box(0, 3.68, 0, 3.84, 0.1, 0.2, ink);
    den.sign(0, 3.693, 0.12, 2.85, 1.231, 9);
    for (let i = 0; i < 10; i++) {
      const y = 3.05 + Math.cos(i * 0.7) * 0.35;
      den.box(1.84, y, 1 + i * 0.69, 0.045, 0.048, 0.754, ink, 0, 0, Math.sin(i * 0.7) * 0.335);
      den.tub(1.84, y - 0.136, 1 + i * 0.69, 0.123, 0.24, 0.123, [cyan, pink, yellow][i % 3], 6, 2.3);
    }
    den.disc(0, 0.162, 4, 5, 7, cyan, 0.22);
    const sign = g.child(7.35, 0, 7.32, -0.766);
    sign.tub(0, 1.58, 0, 0.082, 3.14, 0.082, grey, 2);
    sign.sign(0, 2.87, 0, 1.77, 0.5, 8);
    // Aerial phone lines and painted service access arrows.
    for (const x of [10.28, 55]) {
      g.tub(x, 4, 31, 0.162, 8, 0.162, 0x74504b);
      g.box(x, 7.55, 31, 0.134, 0.132, 2.106, ink);
    }
    for (const z of [30.22, 31.57])
      for (const s of [-1, 1]) g.box(32.55 + 11.2 * s, 7.174, z, 22.52, 0.032, 0.032, ink, 0, 0, 0, 0, s * 0.034);
  }
}
function prop(g, o, detail, hit) {
  const kind = o.kind,
    vault = kind === 'vault';
  if (o.ride) {
    vehicle(g, o.ride, 0);
    return;
  }
  if (kind === 'hedge') return plant(g, true, detail);
  if (kind === 'picnic') {
    g.box(0, 0.848, 0, 2.24, 0.134, 1.34, 0xaf6442);
    for (const s of [-1, 1]) {
      g.box(s * 0.82, 0.44, 0, 0.146, 0.845, 1.37, 0x744642);
      g.box(0, 0.433, s * 0.832, 2.27, 0.112, 0.315, 0xe48052);
    }
    if (!hit) {
      g.box(0, 0.928, 0, 0.88, 0.03, 1.38, coral);
      g.ball(0, 1.076, 0, 0.485, 0.305, 0.485, yellow, 6, 0.44);
      g.tub(0.581, 1.081, 0.23, 0.175, 0.369, 0.175, coral);
    }
  } else if (kind === 'bin') {
    const b = hit ? g.child(0.21, 0.316, 0, 0, 0, half) : g;
    b.round(0, 0.49, 0, 0.739, 0.891, 0.689, green);
    b.round(0, 0.947, 0, 0.824, 0.097, 0.782, 0x20d1aa);
    b.box(0, 0.632, 0.347, 0.363, 0.187, 0.017, pale);
    b.box(0, 0.632, 0.361, 0.187, 0.062, 0.017, green);
    if (detail) for (const s of [-1, 1]) b.tub(s * 0.346, 0.116, -0.243, 0.221, 0.092, 0.22, ink, 0, 0, 0, 0, half);
  } else if (kind === 'dumpster' || vault) {
    const body = vault ? yellow : 0x137668;
    g.round(0, 0.691, 0, 1.964, 1.23, 1.329, body, 2, 0.13);
    g.box(0, 1.226, 0, 2.04, 0.142, 1.433, body, 2, 0.31);
    g.round(0, hit ? 1.756 : 1.354, hit ? -0.621 : 0, 2.026, 0.171, 1.471, ink, 2, 0, hit ? -half : 0);
    if (hit) g.box(0, 1.326, 0, 1.781, 0.026, 1.192, shade);
    for (const s of [-1, 1]) {
      g.box(0.783 * s, 0.663, 0.693, 0.095, 1.12, 0.091, body, 2);
      g.box(0.578 * s, 0.971, 0.708, 0.309, 0.132, 0.042, pale, 6, 0.8);
      g.tub(0.782 * s, 0.104, 0, 0.199, 0.236, 0.199, ink, 0, 0, 0, 0, half);
    }
    if (vault) {
      g.box(0, 0.77, 0.702, 0.515, 0.521, 0.049, ink, 0, 0, 0, 0, 0.77);
      g.box(0, 0.77, 0.741, 0.282, 0.282, 0.05, yellow, 6, 2, 0, 0, 0.77);
    }
  } else if (kind === 'cone') {
    g.box(0, 0.049, 0, 0.546, 0.098, 0.546, ink);
    g.put('peak', 0, 0.417, 0, 0.458, 0.824, 0.458, coral, 0, 0.44);
    g.tub(0, 0.425, 0, 0.212, 0.104, 0.212, pale);
  } else {
    g.round(0, 0.328, 0, 0.762, 0.591, 0.72, kind === 'box' ? 0xb67b3b : coral);
    g.box(0, 0.627, 0, 0.762, 0.094, 0.73, kind === 'box' ? 0xdfa355 : pale);
  }
}
function visible(camera, p, r, height, walls) {
  const x = p.x - camera.x,
    z = p.z - camera.z,
    depth = x * camera.sin - z * camera.cos;
  if (depth < -r || Math.abs(x * camera.cos + z * camera.sin) > Math.max(depth, 0) * camera.tan + r * 2.5) return false;
  if (depth < 12) return true;
  // Reject only if a single nearer, taller wall covers both outside tangents.
  for (const wall of walls) {
    if (wall === p || wall.height < Math.max(camera.y, height) || entry(camera, p, wall) >= 1) continue;
    const dx = r * camera.cos,
      dz = r * camera.sin;
    if (entry(camera, { x: p.x + dx, z: p.z + dz }, wall) < 1 && entry(camera, { x: p.x - dx, z: p.z - dz }, wall) < 1)
      return false;
  }
  return true;
}
function cache(o, key, batch, draw) {
  o.art ??= {};
  o.art[key] ??= record(draw);
  batch.replay(o.art[key]);
}
export function town(batch, game, cam, q, seconds, drawActor) {
  const { stream, world, tipped } = game,
    walls = stream.walls;
  for (const c of stream.active.values()) {
    const mid = { x: c.x + 32, z: c.z + 32 };
    const d = dist(cam, mid);
    if (d > q.farM + 46 || !visible(cam, mid, 46, 100, walls)) continue;
    const rot = -c.rotation * half;
    const at = (g, p) => g.child(p.x, 0, p.z, rot);
    const near = d < q.nearM + 34;
    cache(c, near ? 'street' : 'slab', batch, (g) => pavement(at(g, c.point(0, 0)), c, near));
    for (const b of c.buildings) {
      const range = dist(b, cam);
      if (range > q.farM + 10 || !visible(cam, b, Math.hypot(b.w, b.d) * 0.53, b.height + 2, walls)) continue;
      const detail = range < q.nearM;
      cache(b, detail ? 'skin' : 'core', batch, (g) => building(at(g, b), b, c.venue, detail));
    }
    for (const tree of c.trees) {
      const range = dist(tree, cam);
      if (range > q.farM * 0.91 || !visible(cam, tree, 4.3, tree.height + 2, walls)) continue;
      const detail = range < q.nearM;
      cache(tree, detail ? 'palm' : 'far', batch, (g) => palm(at(g, tree), tree, detail));
    }
    if (!near) continue;
    cache(c, 'poles', batch, (g) => {
      for (const [u, v] of [
        [6.41, 20],
        [6.5, 51],
        [56.7, 21],
        [56.7, 49],
        [21, 7],
      ])
        lamp(at(g, c.point(u, v)).child(0, 0, 0, u > 50 ? Math.PI : v === 7 ? -half : 0), true);
      for (const b of c.hiding) if (b.kind === 'bush') plant(at(g, b), false, true);
    });
    for (const o of c.objects) {
      const range = dist(o, cam);
      if (range > (o.ride ? q.nearM : q.nearM + 11) || !visible(cam, o, o.ride ? 3 : 2, 2.5, walls)) continue;
      if (o.ride && world.cars.some((c) => c.id === o.id)) continue;
      const hit = tipped.has(o.id);
      if (hit && (!['picnic', 'bin', 'dumpster'].includes(o.kind) || game.tumbles?.has(o.id))) continue;
      const detail = range < 27;
      cache(o, hit ? 'hit' : detail ? 'prop' : 'far', batch, (g) => {
        const base = g.child(o.x, floor(o), o.z, -o.yaw);
        base.disc(0, 0.048, 0, o.ride ? 2.8 : 2.5, o.ride ? 3.74 : 2.1, shade, 0.83);
        prop(base, o, detail, hit);
      });
    }
    for (const a of c.actors) {
      const p = actorAt(c, a, seconds);
      if (dist(p, cam) < q.nearM + 8 && visible(cam, p, 2, 2, walls)) drawActor(a, p);
    }
  }
  for (const c of world.cars)
    if (!c.owner && dist(c, cam) < q.nearM && visible(cam, c, 3, 3, walls))
      vehicle(batch.pen.child(c.x, floor(c), c.z, -c.yaw), c.k - 19, seconds);
}
export function tumble(g, o) {
  prop(g, o, true, false);
}
