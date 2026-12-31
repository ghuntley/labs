import { RIDES, T, clamp, wrap } from './tuning.js';

const ink = 0x171526,
  paw = 0x262336,
  pearl = 0xffefce,
  silver = 0xa0a6b0,
  grey = 0x68657a,
  brass = 0xffad24,
  mint = 0x39efdb,
  red = 0xff2937;
const coats = [0xff4034, 0x0edeca, 0xffb21b, 0xae72ff, 0xff56a2, 0x3f9bff];
const pair = [-1, 1],
  half = Math.PI / 2;

export function raccoon(root, p, t, seat, loot, portrait = false, look = 0) {
  const { speed, ground, ride } = p,
    scarf = coats[(seat - 1) % coats.length];
  const step = Math.sin(p.stride * Math.PI),
    pace = clamp(speed / 6, 0, 1),
    run = ride || !ground ? 0 : pace;
  const breathe = Math.sin(t * 2.6),
    reach = Math.sin((p.reach / T.reachSec) * Math.PI),
    cut = p.squash / T.squashSec;
  const base = root.child(0, RIDES[ride]?.seatM || 0, ride === 4 ? -1.32 : 0, ride === 2 ? 0.6 : 0, 0, -p.lean * 0.16);
  const g = base.child(0, 0.025 * breathe + Math.abs(step) * run * 0.095 - reach * 0.055, 0, 0, -0.17 * run - 0.22 * reach);
  const height = 1 - cut * 0.145;
  // Fluffy articulated tail. The rings move along one centreline and lag a turn.
  const sway = clamp(wrap((p.tail ?? p.yaw) - p.yaw), -1, 1);
  for (let i = 0; i < 12; i++) {
    const u = i / 11,
      w = 0.265 + 0.19 * Math.sin(u * Math.PI) - 0.075 * u;
    const side = (portrait ? 1.02 : 0.61) * u + Math.sin(t * 2.2 - u * 2) * u * 0.22 + sway * u * 0.6;
    g.ball(
      side,
      0.42 + 0.48 * u + 0.28 * Math.sin(u * 4.7 + 2.5) + 0.32 * u * Math.sin(t * 1.6 - u),
      0.24 + u * (portrait ? 0.58 : 1.02),
      w,
      w * 1.06,
      w,
      i % 4 < 2 ? ink : silver,
      4
    );
  }
  for (const s of pair) {
    const foot = ground ? s * step * run : 0.42 * s;
    g.ball(0.157 * s, 0.226 + Math.abs(foot) * 0.086, 0.012 + foot * 0.18, 0.228, 0.33, 0.24, paw, 4, 0, 0.5 * foot);
    g.ball(0.166 * s, 0.103 + Math.abs(foot) * 0.13, -0.052 + foot * 0.225, 0.227, 0.164, 0.32, ink, 4, 0, 0.32 * foot);
  }
  g.ball(0, 0.529, 0, 0.677, 0.736 * height, 0.564, grey, 4);
  g.ball(0, 0.492, -0.129, 0.49, 0.574 * height, 0.363, 0xcfc7bc, 4);
  if (loot) {
    g.round(0, 0.56, 0.33, 0.6, 0.63, 0.32, brass, 2, 0.22);
    g.box(0, 0.56, 0.5, 0.12, 0.6, 0.025, pearl, 6, 0.72);
    g.box(0, 0.56, 0.51, 0.58, 0.12, 0.02, pearl, 6, 0.72);
  }
  for (const s of pair) {
    const swing = ride ? 1.22 : reach * 1.74 + (ground ? s * step * run * 0.83 : 0.9);
    const arm = g.child(s * 0.28, 0.686, 0, 0, swing, s * (0.24 + 0.06 * breathe + (!ground ? 0.54 : 0)));
    arm.ball(0, -0.118, 0, 0.187, 0.322, 0.214, grey, 4);
    arm.ball(0, -0.276, -0.022, 0.178, 0.22, 0.188, paw, 4);
    if (portrait) for (let i = -1; i <= 1; i++) arm.ball(i * 0.042, -0.36, -0.056, 0.054, 0.083, 0.072, ink, 4);
  }
  const collar = g.child(0, 0.767 * height, 0, 0, -0.1, 0.06);
  collar.ball(0, 0, 0, 0.81, 0.274, 0.735, scarf, 8, 0.17);
  collar.ball(-0.061, -0.084, -0.28, 0.53, 0.216, 0.19, scarf, 8, 0.16, 0, 0.08, 0.25);
  collar.ball(0.358, 0.016, 0.078, 0.194, 0.17, 0.204, scarf, 8, 0.12);
  for (let i = 0; i < 2; i++)
    collar.ball(
      0.46 + i * 0.054,
      -0.045 + i * 0.102,
      0.223,
      0.328,
      0.113,
      0.365,
      scarf,
      8,
      0.12,
      0.08,
      -0.44,
      0.32 * Math.sin(t * 4 + i)
    );
  collar.tub(-0.039, -0.164, -0.386, 0.153, 0.042, 0.153, brass, 2, 0.38, half);
  collar.tub(-0.039, -0.164, -0.41, 0.087, 0.021, 0.087, 0xffe8a2, 6, 0.45, half);
  const idle = p.idle > T.idleSec ? Math.sin(t * 1.7) * 0.38 : 0;
  const head = g.child(
    0,
    1.123 * height,
    -0.043,
    portrait ? 0.11 * Math.sin(t * 0.85) : look + idle,
    0.042 * breathe + 0.14 * run + 0.15 * reach,
    portrait ? -0.087 + 0.032 * breathe : p.lean * 0.1
  );
  head.ball(0, 0, 0, 1.084, 0.852, 0.865, silver, 4);
  head.ball(0, 0.227, 0.012, 0.88, 0.437, 0.72, grey, 4);
  const blink = Math.min(1, Math.abs(((t + 0.33) % 4.6) - 2.46) * 13);
  for (const s of pair) {
    const ear = head.child(
      0.36 * s,
      0.322,
      0.017,
      0,
      0.08,
      s * (-0.54 + 0.06 * breathe + 0.18 * Math.max(0, Math.sin(t * 5) - 0.82))
    );
    ear.ball(0, 0.083, 0, 0.335, 0.408, 0.205, pearl, 4);
    ear.put('peak', 0, 0.13, 0.016, 0.317, 0.51, 0.214, pearl, 4);
    ear.ball(0, 0.092, -0.024, 0.283, 0.355, 0.222, ink, 4);
    ear.ball(0, 0.079, -0.075, 0.182, 0.228, 0.142, 0xc97572, 4);
    for (let k = 0; k < 3; k++) {
      head.put(
        'peak',
        s * (0.45 - 0.023 * k),
        0.012 - k * 0.081,
        -0.062,
        0.22,
        0.375,
        0.242,
        k === 0 ? silver : pearl,
        4,
        0,
        0,
        0,
        -s * (1.64 + 0.23 * k)
      );
    }
    head.ball(0.256 * s, -0.113, -0.204, 0.592, 0.415, 0.436, pearl, 4, 0, 0, 0.12 * s, 0.28 * s);
    head.ball(0.26 * s, 0.007, -0.317, 0.581, 0.314, 0.283, ink, 4, 0, 0, 0.48 * s, -0.32 * s);
    head.ball(0.213 * s, 0.018, -0.412, 0.274, 0.276, 0.133, paw, 4, 0, 0, 0.28 * s);
    head.ball(0.208 * s, 0.011, -0.458, 0.177, 0.209 * blink + 0.007, 0.099, 0x120e20, 3, 0, 0, 0.32 * s);
    if (blink > 0.32) {
      head.ball(0.204 * s, -0.008, -0.488, 0.121, 0.151 * blink, 0.048, 0x995126, 0, 0.22, 0, 0.32 * s);
      head.ball(0.201 * s, 0.008, -0.507, 0.103, 0.129 * blink, 0.028, 0x100d1f, 0, 0, 0, 0.32 * s);
      head.ball(0.206 * s - 0.024, 0.051, -0.526, 0.047, 0.049, 0.024, 0xfff4eb, 6, 1.7);
      head.ball(0.206 * s + 0.031, -0.028, -0.521, 0.018, 0.02, 0.02, 0x8addff, 6, 0.9);
    }
    head.ball(0.213 * s, 0.169, -0.374, 0.242, 0.066, 0.093, pearl, 4, 0, 0, 0.31 * s, s * (0.22 + 0.04 * breathe));
    if (portrait)
      for (let i = 0; i < 3; i++)
        head.tub(
          s * 0.51,
          -0.126 - i * 0.039,
          -0.43,
          0.008,
          0.33,
          0.008,
          0x472e4a,
          4,
          0,
          0.08,
          0,
          s * (half - i * 0.142 + 0.04)
        );
  }
  head.ball(0, -0.167, -0.388, 0.369, 0.264, 0.251, pearl, 4);
  head.ball(0, -0.106, -0.513, 0.191, 0.124, 0.121, ink, 0);
  head.ball(-0.026, -0.083, -0.562, 0.061, 0.021, 0.022, 0xd3ccdc, 3);
  head.ball(0.008, -0.225, -0.495, 0.119, 0.056, 0.025, paw, 4, 0, 0, 0, 0.16);
  head.ball(0.012, -0.209, -0.5, 0.131, 0.046, 0.029, pearl, 4, 0, 0, 0, 0.13);
  for (let i = 0; i < 3; i++)
    head.put('peak', -0.088 + i * 0.08, 0.407, 0.017, 0.132, 0.2 - i * 0.027, 0.127, grey, 4, 0, 0.28, 0, 0.53);
}

function wheels(g, width, length, r, y, roll = 0) {
  for (const s of pair)
    for (const z of pair) {
      const w = g.child(s * width, y, length * z, 0, roll);
      w.tub(0, 0, 0, r * 2, r * 0.69, r * 2, ink, 0, 0, 0, 0, half);
      w.tub(s * r * 0.356, 0, 0, r * 1.18, 0.028, r * 1.18, 0x99a4ad, 2, 0, 0, 0, half);
      w.box(s * r * 0.39, 0, 0, 0.018, r * 0.9, r * 0.22, 0x333245);
    }
}
function lights(g, w, y, z) {
  for (const s of pair) {
    g.round(s * w, y, -z, 0.38, 0.19, 0.09, 0xfff0af, 6, 3);
    g.halo(s * w, y, -z - 0.06, 1.16, 0.83, 0xffcc66, 0.43);
    g.disc(s * w, 0.035, -z - 1.7, 2.2, 6.8, 0xffcc62, 0.34);
    g.box(s * w, y, z, 0.31, 0.18, 0.06, 0xff1026, 6, 2);
  }
}
export function vehicle(g, type, t, roll = 0, flash = 1, style = 0) {
  if (type === 1) {
    wheels(g, 0.32, 0.39, 0.093, 0.105, roll);
    g.box(0, 0.23, 0, 0.726, 0.07, 0.91, grey, 2);
    g.box(0, 0.39, 0, 0.73, 0.055, 0.96, grey, 2);
    for (const s of pair) {
      for (let i = 0; i < 8; i++) g.box(0.355 * s, 0.615, i * 0.13 - 0.45, 0.027, 0.51, 0.024, 0xcadfe2, 2);
      for (let i = 0; i < 4; i++) g.box(0.366 * s, 0.47 + i * 0.124, 0, 0.025, 0.028, 0.95, 0xb8d9ee, 2);
      g.tub(0.353 * s, 0.714, 0.492, 0.033, 0.72, 0.033, silver, 2, 0, 0.23);
      for (let i = 0; i < 5; i++) g.box(i * 0.149 - 0.3, 0.608, 0.466 * s, 0.027, 0.51, 0.022, silver, 2);
    }
    g.tub(0, 1.056, 0.574, 0.087, 0.86, 0.087, red, 0, 0, 0, 0, half);
    g.box(0, 0.822, 0, 0.767, 0.075, 0.985, mint, 2, 0.22);
  } else if (type === 2) {
    wheels(g, 0.182, 0.345, 0.067, 0.075, roll);
    g.round(0, 0.14, 0, 0.44, 0.08, 1.35, brass, 2, 0.26);
    g.round(0, 0.186, 0, 0.418, 0.027, 1.18, ink);
    for (const s of pair) g.round(0, 0.208, s * 0.605, 0.432, 0.065, 0.26, mint, 0, 0.32, -s * 0.33);
  } else if (type === 3) {
    wheels(g, 0.5, 0.515, 0.239, 0.24, roll);
    g.tub(0, 0.16, 0, 1.37, 0.162, 1.37, 0xff8e12);
    g.round(0, 0.394, 0, 1.05, 0.357, 1.63, 0x128753);
    g.round(0, 0.649, -0.486, 0.89, 0.426, 0.823, 0x40b952);
    g.round(0, 0.618, 0.182, 0.73, 0.157, 0.6, ink);
    g.round(0, 0.8, 0.443, 0.8, 0.56, 0.122, ink);
    g.tub(0, 0.986, -0.35, 0.407, 0.066, 0.407, ink, 0, 0, 0.45);
    g.tub(0.339, 0.92, -0.736, 0.084, 0.61, 0.084, grey, 2);
    lights(g, 0.254, 0.562, 0.872);
  } else {
    const rescue = type === 5,
      truck = type === 4,
      car = type === 6;
    const body = truck ? 0x10a88b : rescue ? 0xefe9db : coats[style],
      width = truck ? 1.21 : 0.95,
      len = truck ? 2.69 : 2.16;
    const top = car ? 1.42 : truck ? 2.7 : 2.18;
    wheels(g, width - 0.092, len - 0.7, truck ? 0.48 : 0.348, truck ? 0.48 : 0.35, roll);
    g.round(0, 0.685, 0, width * 2, 0.78, len * 2, body);
    g.round(0, 0.426, 0, width * 2.042, 0.196, len * 2.03, 0x333247, 2);
    if (car) {
      g.round(0, 1.11, 0.103, 1.754, 0.596, 2.516, 0x273050, 3);
      g.round(0, 1.405, 0.113, 1.69, 0.102, 2.09, body);
      g.box(0, 1.18, 0.128, 1.8, 0.59, 0.083, body);
    } else {
      const cargo = truck ? 0x168776 : pearl;
      g.round(0, top * 0.582, 0.675, width * 1.96, top * 0.86, len * 2 - 1.44, cargo);
      g.round(0, 1.157, -len + 0.837, width * 1.96, 0.481, 1.56, body);
      if (!truck) g.round(0, 1.62, -len + 0.854, width * 1.89, 0.73, 1.486, 0x183052, 3);
      for (const s of pair) {
        for (const z of [-len + 0.14, -len + 1.37]) g.box(s * (width - 0.088), 1.749, z, 0.118, 1.085, 0.113, body);
        g.box(s * width, 1.089, 0.65, 0.045, 0.267, len * 2 - 1.5, rescue ? 0x2b598d : brass, 0, 0.14);
        if (rescue) g.sign(s * (width + 0.03), 1.55, 0.633, 2.21, 0.619, 7, half * s, 1.03);
        else for (let i = 0; i < 4; i++) g.box(s * width, 1.754, -0.64 + i * 0.825, 0.054, 1.79, 0.1, 0x125965);
      }
      g.round(0, 2.21, -len + 0.749, width * 2, 0.167, 1.53, body);
      g.box(0, 1.7, len - 0.011, width * 1.59, 1.02, 0.139, ink);
      g.box(0, 1.07, len, 0.99, 0.145, 0.199, brass);
      if (rescue)
        for (const s of pair) {
          const a = 0.5 + 0.5 * flash * s * Math.sin(t * T.flashHz * 2 * Math.PI),
            col = s > 0 ? 0x136aff : 0xff1021;
          g.round(s * 0.338, 2.39, -1.39, 0.641, 0.24, 0.333, col, 6, 1 + 3 * a);
          g.halo(s * 0.338, 2.44, -1.4, 3, 2, col, a * 0.73);
          g.disc(s * 1.36, 0.039, -1, 4, 5, col, a * 0.5);
        }
    }
    lights(g, width * 0.68, 0.797, len);
    g.box(0, 0.744, -len - 0.02, width * 0.88, 0.28, 0.064, ink);
    for (let j = 0; j < 3; j++) g.box(0, 0.661 + j * 0.085, -len - 0.055, width * 0.809, 0.025, 0.02, silver, 2);
  }
  if (type === 3 || type === 4 || type === 5)
    g.put('decal', 0.3, 1.05, type === 3 ? 1 : 2.8, 0.64, 1.6, 1, 0xebd7c4, 12, 0.27, 0, 0, 0.2);
}
export function walker(g, t, type = -1, wind = 0, style = 0) {
  const dog = type === 1,
    guard = type === 2,
    angry = type >= 0,
    skin = [0xb96d53, 0xe4977a, 0xffc892][style % 3];
  const colour = guard ? 0x254889 : angry ? 0xff5263 : coats[style];
  if (dog) {
    g.ball(0, 0.46, 0, 0.43, 0.49, 0.897, 0xba5823);
    g.ball(0, 0.709, -0.394, 0.53, 0.52, 0.58, 0xd98236);
    g.ball(0, 0.675, -0.596, 0.32, 0.261, 0.419, pearl);
    g.ball(0, 0.733, -0.78, 0.17, 0.134, 0.117, ink);
    g.tub(0, 0.579, -0.31, 0.521, 0.101, 0.521, red, 0, 0.3);
    g.tub(0, 0.61, 0.437, 0.107, 0.47, 0.107, 0xba6826, 0, 0, 0.64);
    for (const s of pair) {
      g.put('peak', 0.18 * s, 0.978, -0.387, 0.221, 0.283, 0.239, 0x522131);
      g.ball(0.12 * s, 0.787, -0.63, 0.078, 0.083, 0.075, ink);
      for (const z of pair) g.tub(0.129 * s, 0.23, 0.24 * z, 0.119, 0.41, 0.119, 0xaa512a, 0, 0, 0.59 * Math.sin(t) * s * z);
    }
  } else {
    g.round(0, 0.99, 0, 0.595, 0.64, 0.422, colour);
    g.ball(0, 1.467, 0, 0.475, 0.565, 0.481, skin);
    g.ball(0, 1.622, 0.047, 0.521, 0.33, 0.53, guard ? ink : 0x502937);
    if (guard) {
      g.box(0, 1.606, -0.23, 0.476, 0.052, 0.287, ink);
      g.box(0, 1.063, -0.223, 0.117, 0.145, 0.024, brass, 2, 0.6);
    }
    for (const s of pair) {
      const swing = Math.sin(t) * s;
      g.tub(s * 0.156, 0.427, swing * 0.158, 0.216, 0.687, 0.216, 0x283555, 0, 0, 0.623 * swing);
      g.round(s * 0.156, 0.12, swing * 0.292 - 0.04, 0.235, 0.182, 0.369, ink);
      g.tub(s * 0.341, 0.963, angry ? -0.239 : 0, 0.173, 0.622, 0.17, skin, 0, 0, angry ? 1.52 + 0.5 * wind : 0.6 * swing);
      g.ball(s * 0.107, 1.478, -0.217, 0.06, 0.077, 0.056, ink);
    }
    if (angry) {
      const tool = g.child(0.395, 1.112, -0.45, 0, -0.5 + 0.8 * wind, 0.312 * Math.sin(t));
      tool.tub(0, 0.246, 0, 0.047, 1.554, 0.047, 0xa77047);
      if (guard) {
        tool.put('hoop', 0, 1.324, 0, 0.78, 0.78, 0.78, pearl);
        for (let i = -1; i <= 1; i++) tool.box(0.15 * i, 1.32, 0, 0.024, 0.72, 0.018, pearl);
      } else tool.box(0, 1.034, 0, 0.44, 0.293, 0.195, brass);
    }
  }
  if (wind > 0) {
    g.tub(0, 2.31, 0, 0.125, 0.434, 0.125, red, 6, 3);
    g.ball(0, 2, 0, 0.145, 0.145, 0.145, brass, 6, 3);
  }
}
