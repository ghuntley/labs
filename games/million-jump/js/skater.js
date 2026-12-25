import { T, Batch, group, orientation, vec } from './geometry.js';
import { AXLE, WHEEL, clamp, course, ease, mix, SPLASH, turn, WATER, waterEntry } from './course.js';

const ink = 0x161627,
  white = 0xfff9ea,
  silver = 0xc2d1e1,
  lime = 0xd4ff17,
  pink = 0xff378f;
const kits = [
  { skin: 0xe69564, hat: ink, shorts: 0x04d9ea, deck: 0xff287c },
  { skin: 0x9a5537, hat: 0x6c7584, tee: white, shorts: 0x364764, deck: 0x42e1d9 },
  { skin: 0xf0ac7b, hat: 0x743725, tee: 0xa8512e, shorts: ink, deck: 0xffae14 },
  { skin: 0x88462e, shorts: ink, deck: 0x9d63ff },
];
function shoe(b) {
  // A rounded rubber sole, layered upper, piping and four cross laces.
  b.lathe(
    [
      [0, 0.084, 0.184, 0, 0.025],
      [0.038, 0.089, 0.187, 0, 0.025],
    ],
    white,
  );
  b.lathe(
    [
      [0.037, 0.09, 0.184, 0, 0.025],
      [0.075, 0.087, 0.175, 0, 0.025],
      [0.108, 0.082, 0.141, 0, -0.002],
      [0.16, 0.08, 0.093, 0, -0.055],
    ],
    ink,
  );
  for (const i of [-1, 1]) {
    b.rod([i * 0.083, 0.072, -0.09], [i * 0.08, 0.09, 0.085], 0.009, white);
    b.rod([i * 0.08, 0.09, 0.085], [i * 0.066, 0.066, 0.143], 0.009, white);
  }
  for (let i = 0; i < 4; i++)
    b.rod([-0.048, 0.144 - i * 0.011, i * 0.026 + 0.01], [0.048, 0.144 - i * 0.011, i * 0.026 + 0.035], 0.006, white, 4);
}
function deck(b, color) {
  // Cross sections of a maple deck with curved kicks, griptape and hardware.
  const sections = [
    [-0.563, 0.045, 0.097],
    [-0.54, 0.106, 0.085],
    [-0.49, 0.146, 0.055],
    [-0.35, 0.155, 0],
    [0.35, 0.155, 0],
    [0.49, 0.146, 0.055],
    [0.54, 0.106, 0.085],
    [0.563, 0.045, 0.097],
  ];
  for (let i = 1; i < sections.length; i++) {
    const edge = ([z, w, y], d) => [vec(-w, 0.116 + y + d, z), vec(w, 0.116 + y + d, z)];
    const [a, c] = edge(sections[i - 1], 0),
      [d, e] = edge(sections[i], 0);
    const [f, g] = edge(sections[i - 1], -0.032),
      [h, j] = edge(sections[i], -0.032);
    b.quad(a, d, e, c, 0x292836);
    b.quad(f, g, j, h, color);
    b.quad(a, f, h, d, 0xf8bc69);
    b.quad(c, e, j, g, 0xf8bc69);
    if (i === 1) b.quad(a, c, g, f, color);
    if (i === 7) b.quad(d, h, j, e, color);
  }
  for (const s of [-1, 1]) {
    const z = s * AXLE;
    b.box(0, 0.071, z, 0.098, 0.04, 0.085, silver);
    b.rod([-0.133, 0.046, z], [0.133, 0.046, z], 0.018, silver);
    for (const side of [-1, 1]) {
      b.rod([side * 0.096, 0.046, z], [side * WHEEL, 0.046, z], 0.046, white, 12);
      b.rod([side * WHEEL, 0.046, z], [side * (WHEEL + 0.004), 0.046, z], 0.022, 0xed4948, 8);
      for (const v of [-1, 1]) b.box(side * 0.065, 0.117, z + v * 0.026, 0.012, 0.004, 0.012, silver);
    }
  }
  b.box(0, 0.083, 0, 0.21, 0.004, 0.24, ink, 0.32);
  for (let i = -1; i <= 1; i++) b.box(i * 0.05, 0.079, 0, 0.028, 0.005, 0.14, lime, 0.32);
  b.box(0, 0.153, 0.49, 0.251, 0.008, 0.035, color);
}
function head(b, k, style) {
  const hair = style === 2 ? 0x532d23 : 0x211b24;
  b.lathe(
    [
      [-0.154, 0.082, 0.09, 0, 0.064],
      [-0.095, 0.135, 0.145, 0, 0.025],
      [0.012, 0.16, 0.169, 0, 0.01],
      [0.138, 0.143, 0.161],
    ],
    k.skin,
  );
  b.ball(0, 0.079, -0.035, 0.173, 0.174, 0.177, hair, 12);
  for (const i of [-1, 1]) {
    b.ball(i * 0.153, -0.012, 0, 0.035, 0.053, 0.038, k.skin);
    b.ball(i * 0.17, -0.05, 0.018, 0.013, 0.013, 0.011, white, 6, 3);
    b.box(i * 0.067, 0.027, 0.165, 0.07, 0.014, 0.021, hair, -i * 0.33);
    b.ball(i * 0.066, -0.004, 0.17, 0.015, 0.021, 0.009, ink);
    b.box(i * 0.14, 0.036, 0.071, 0.036, 0.092, 0.065, hair);
    for (let j = 0; j < 4; j++)
      b.ball(i * (0.14 - j * 0.038), 0.007, -0.089 - j * 0.022, 0.049, 0.075, 0.054, hair, 7, 4);
  }
  b.ball(0, -0.041, 0.179, 0.027, 0.026, 0.025, k.skin, 6, 3);
  for (const i of [-1, 1]) b.rod([0, -0.096, 0.169], [i * 0.046, -0.081, 0.159], 0.009, white, 5);
  if (!k.hat) {
    for (let i = 0; i < 13; i++)
      b.ball(0.12 * Math.cos(i * 2), 0.141, 0.117 * Math.sin(i * 2), 0.082, 0.078, 0.085, hair, 7, 4);
  } else if (style === 1) {
    b.lathe(
      [
        [0.072, 0.192, 0.2],
        [0.21, 0.19, 0.193],
        [0.27, 0.149, 0.153],
        [0.306, 0.061, 0.067],
      ],
      k.hat,
    );
    b.lathe(
      [
        [0.047, 0.198, 0.204],
        [0.13, 0.201, 0.21],
      ],
      0x494f60,
    );
    b.box(0, 0.091, 0.205, 0.09, 0.049, 0.008, white);
  } else {
    b.lathe(
      [
        [0.062, 0.192, 0.203],
        [0.16, 0.185, 0.194],
        [0.224, 0.146, 0.15],
        [0.26, 0.056, 0.059],
      ],
      k.hat,
      16,
    );
    b.ball(0, 0.073, -0.204, 0.19, 0.022, 0.152, k.hat, 14, 4);
    b.ball(0, 0.262, 0, 0.023, 0.012, 0.023, ink);
    b.box(0, 0.083, 0.201, 0.133, 0.048, 0.009, 0x31212b);
    b.box(0, 0.068, 0.208, 0.145, 0.021, 0.013, k.hat);
    for (let i = -1; i <= 1; i++)
      b.rod([i * 0.036 - 0.008, 0.117, -0.195], [i * 0.036 + 0.01, 0.176, -0.186], 0.012, i === -1 ? pink : lime, 5);
  }
}
function torso(b, k, style) {
  b.lathe(
    [
      [0.467, 0.079],
      [0.645, 0.073],
    ],
    k.skin,
  );
  if (k.tee) {
    b.lathe(
      [
        [-0.094, 0.246, 0.165],
        [0.015, 0.236, 0.164],
        [0.21, 0.218, 0.147],
        [0.43, 0.269, 0.153],
        [0.49, 0.257, 0.127],
        [0.54, 0.105, 0.11],
      ],
      k.tee,
    );
    b.lathe(
      [
        [0.526, 0.132],
        [0.551, 0.109],
      ],
      style === 1 ? 0xd5d6dd : 0x78412d,
    );
    b.box(0, 0.317, -0.15, 0.252, 0.168, 0.028, ink);
    for (const i of [-1, 0, 1])
      b.rod([i * 0.057 + 0.022, 0.256, -0.168], [i * 0.057 - 0.02, 0.376, -0.168], 0.018, i === 1 ? pink : lime, 5);
  } else {
    b.lathe(
      [
        [0, 0.162, 0.117],
        [0.118, 0.168, 0.113],
        [0.275, 0.201, 0.132],
        [0.405, 0.244, 0.154],
        [0.476, 0.23, 0.108],
        [0.521, 0.107, 0.086],
      ],
      k.skin,
    );
    for (const s of [-1, 1]) {
      b.rod([s * 0.109, 0.525, 0], [s * 0.079, 0.48, -0.118], 0.008, silver);
      b.rod([s * 0.079, 0.48, -0.118], [0, 0.461, -0.138], 0.008, silver);
      b.rod([s * 0.109, 0.525, 0], [0, 0.339, 0.152], 0.008, silver);
    }
    b.ball(0, 0.34, 0.158, 0.019, 0.027, 0.007, white);
  }
  b.lathe(
    [
      [-0.153, 0.209, 0.157],
      [0.019, 0.207, 0.15],
      [0.044, 0.189, 0.137],
    ],
    k.shorts,
  );
  if (!style) {
    b.lathe(
      [
        [0.023, 0.21, 0.151],
        [0.048, 0.196, 0.144],
      ],
      0x03aabb,
    );
    for (const s of [-1, 1]) b.rod([0, 0.03, 0.151], [s * 0.025, -0.087, 0.165], 0.007, ink);
  }
}
function fist(b, skin) {
  b.ball(0, 0.018, 0, 0.064, 0.082, 0.063, skin);
  for (let i = -1.5; i <= 1.5; i++) b.ball(i * 0.031, 0.055, 0.02, 0.022, 0.05, 0.042, skin, 6, 4);
  b.ball(0.036, 0.011, 0.049, 0.035, 0.053, 0.027, skin);
}
const up = vec(0, 1, 0),
  direction = vec();
function link(node, a, b) {
  node.position.copy(a);
  direction.subVectors(b, a);
  node.scale.y = direction.length();
  node.quaternion.setFromUnitVectors(up, direction.normalize());
}
// A set of rigid parts in one reusable template per outfit, including the
// separate deck. Peer clones share geometry and materials with that template.
const templates = [];
function build(style) {
  const k = kits[style],
    root = new T.Group();
  function part(parent, name, paint) {
    const b = new Batch();
    paint(b);
    const m = b.build(parent);
    m.name = name;
    return m;
  }
  const body = group(root);
  body.name = 'body';
  const chest = part(body, 'chest', b => torso(b, k, style));
  part(chest, 'head', b => head(b, k, style)).position.set(0, 0.695, 0.028);
  part(root, 'deck', b => deck(b, k.deck));
  for (const side of [-1, 1]) {
    part(body, 'thigh' + side, b => {
      const dye = !style;
      b.lathe(
        [
          [-0.1, 0.103, 0.122],
          [0.22, 0.134, 0.132],
          [0.54, 0.126, 0.135, 0, 0, dye ? 0x68ecf8 : k.shorts],
          [0.69, 0.122, 0.13, 0, 0, dye ? 0xffc8f5 : k.shorts],
          [0.91, 0.121, 0.126, 0, 0, dye ? pink : k.shorts],
        ],
        k.shorts,
        12,
        v => {
          if (dye && v.y > 0.27) v.y += 0.059 * Math.sin(65 * v.z + 26 * v.x);
          return v;
        },
      );
      if (style === 3)
        for (const j of [-1, 1])
          b.rod([side * 0.125, 0.077, j * 0.022], [side * 0.114, 0.907, j * 0.022], 0.014, white, 4);
      b.lathe(
        [
          [0.76, 0.087],
          [1, 0.075],
        ],
        style === 1 ? k.shorts : k.skin,
      );
      b.ball(0, 1, 0, 0.079, 0.164, 0.083, style === 1 ? k.shorts : k.skin);
    });
    part(body, 'shin' + side, b => {
      if (style === 1)
        b.lathe(
          [
            [-0.11, 0.099],
            [0.23, 0.108],
            [0.85, 0.093],
            [1.01, 0.086],
          ],
          k.shorts,
        );
      else {
        b.lathe(
          [
            [0, 0.075],
            [0.24, 0.082],
            [0.74, 0.056],
            [1, 0.051],
          ],
          k.skin,
        );
        b.lathe(
          [
            [0.42, 0.076],
            [0.94, 0.064],
            [1, 0.062],
          ],
          ink,
        );
        for (const y of [0.48, 0.55])
          b.lathe(
            [
              [y, 0.077],
              [y + 0.03, 0.077],
            ],
            white,
          );
      }
    });
    part(body, 'shoe' + side, shoe);
    part(chest, 'arm' + side, b => {
      b.lathe(
        [
          [-0.06, 0.081],
          [0.42, 0.082],
          [1, 0.058],
        ],
        k.skin,
      );
      b.ball(0, 0, 0, 0.09, 0.236, 0.087, k.tee || k.skin);
      if (k.tee)
        b.lathe(
          [
            [-0.152, 0.1],
            [0.12, 0.117],
            [0.71, 0.109],
          ],
          k.tee,
        );
    });
    part(chest, 'fore' + side, b => {
      b.ball(0, 0, 0, 0.062, 0.18, 0.06, k.skin);
      b.lathe(
        [
          [0, 0.064],
          [0.28, 0.067],
          [0.95, 0.044],
          [1, 0.046],
        ],
        k.skin,
      );
      if (side === -1) {
        b.lathe(
          [
            [0.78, 0.054],
            [0.89, 0.052],
          ],
          ink,
        );
        b.lathe(
          [
            [0.9, 0.051],
            [0.97, 0.051],
          ],
          lime,
        );
      }
    });
    part(chest, 'hand' + side, b => fist(b, k.skin));
  }
  return root;
}
export function skater(parent, style) {
  const node = (templates[style] ??= build(style)).clone();
  const parts = {};
  node.traverse(m => (parts[m.name] = m));
  const { body, chest, head, deck } = parts;
  const target = new T.Quaternion(),
    steering = new T.Quaternion();
  function align(q, p, r) {
    q.copy(orientation(p)).multiply(steering.setFromAxisAngle(up, -turn(p, r)));
  }
  parent.add(node);
  return {
    style,
    node,
    pose(r, time, preview = false) {
      const { age } = r,
        victory = r.state === 'win',
        wipe = r.state === 'fall';
      const entry = wipe ? waterEntry(r) : null;
      const fall = wipe ? clamp(age / SPLASH) : 0,
        hop = victory ? ease((age - 0.34) * 2) : 0;
      const lean = r.lean * (1 - hop);
      const bump = victory ? ease((age - 1.15) * 3.4) * (1 - ease((age - 1.75) * 2.6)) : 0;
      const fly = Math.sin(r.air * Math.PI),
        bob = Math.sin(time * 2.6);
      const bend = clamp((1 - hop) * (0.22 + (preview ? 0.05 * bob : 0.64 * r.charge) + 0.6 * r.impact + 0.34 * fly));
      const kick = fly * (0.12 + 0.34 * Math.cos(r.air * 3.8));
      const pitch = Math.sin(hop * Math.PI) * 0.23;
      node.position.set(r.x, r.y, -r.s - (victory ? 2.3 * ease(age * 1.25) : 0));
      const here = course[r.count];
      if (wipe || victory || preview) node.rotation.set(0, preview ? 0.28 : 0, 0);
      else {
        align(node.quaternion, here, r);
        if (r.state === 'air' && r.s > here.end) {
          const next = course[r.count + 1];
          align(target, next, r);
          node.quaternion.slerp(target, ease((r.s - here.end) / next.gap));
        }
      }
      body.position.set(
        wipe ? (entry.x - r.x) * fall : lean * 0.13 - 0.34 * hop,
        0.987 - 0.33 * bend + pitch - 0.11 * hop - (2.38 + r.y) * fall * fall,
        wipe ? (r.s - entry.s) * fall : 0.033,
      );
      body.rotation.set(kick * 0.5 - fall * 2.16, 0, -lean * (0.105 + fall * 1.48));
      chest.rotation.order = 'YXZ';
      chest.rotation.set(0.06 + 0.63 * bend + 0.028 * bob, mix(2.13, Math.PI, hop), 0.06 * (1 - hop) + 0.03 * bob);
      head.rotation.set(-0.6 * bend + 0.045 * bob, (1 - hop) * (0.82 + 0.09 * bob - 0.14 * lean), -0.025 + 0.052 * bob);
      for (const side of [-1, 1]) {
        const z = -side * 0.306;
        const shoe = parts['shoe' + side];
        const stance = vec(
          (side * 0.031 - lean * 0.091) * (1 - hop) - side * 0.174 * hop,
          0.118 * (1 - hop) - body.position.y - z * kick + 3.38 * fall * fall + pitch,
          z * (1 - hop) + side * 0.093 * hop + 0.2 * fall,
        );
        shoe.position.copy(stance);
        shoe.rotation.set(kick * 0.53, mix(side === 1 ? 2.08 : 1.69, Math.PI, hop), 0.093 * lean);
        const hip = vec(-side * 0.049, 0, -side * 0.107),
          ankle = stance.clone().add(vec(-0.04, 0.107, 0));
        hip.x -= side * 0.089 * hop;
        const knee = hip.clone().lerp(ankle, 0.49);
        const out = Math.sqrt(Math.max(0.001, 0.399 ** 2 - 0.25 * hip.distanceToSquared(ankle)));
        knee.x += out * (1 - hop);
        knee.z -= out * (0.36 * side + hop);
        link(parts['thigh' + side], hip, knee);
        link(parts['shin' + side], knee, ankle);
        const reach = 0.23 + fly * 0.32 + 0.11 * bend + 0.14 * fall;
        const shoulder = vec(side * 0.224, 0.437, 0);
        const elbow = vec(side * (0.228 + reach * 0.47), 0.139 + reach * 0.33 + side * lean * 0.13, -0.02 + 0.04 * side);
        const hand = vec(
          side * (0.252 + reach),
          -0.154 + reach * 0.7 + side * (lean * 0.25 + 0.04 * bob) + fall * 0.6,
          0.131 + 0.2 * bend,
        );
        if (victory) {
          elbow.lerp(vec(side * 0.312, 0.218, 0.106), hop);
          hand.lerp(vec(side * 0.376, 0.084, 0.33), hop);
          if (side === -1) {
            elbow.lerp(vec(-0.218, 0.401, 0.345), bump);
            hand.lerp(vec(-0.105, 0.481, 0.708), bump);
          }
        }
        link(parts['arm' + side], shoulder, elbow);
        link(parts['fore' + side], elbow, hand);
        parts['hand' + side].position.copy(hand);
        parts['hand' + side].rotation.x = Math.PI * (1 - 0.54 * bump);
      }
      deck.position.set(
        -lean * fall * 1.44 - 0.7 * hop,
        fall * (1.58 - (2.8 + r.y) * fall) + 0.98 * hop,
        -age * (wipe ? 3.6 : 0) - 0.31 * hop,
      );
      deck.rotation.set(
        kick + age * (wipe ? 6 : 0) + hop * 1.56,
        fall * 3.65 + 0.25 * hop,
        -0.083 * lean * fly + fall * 4 + 0.22 * hop,
      );
      body.visible = !wipe || age < SPLASH + 0.07;
      deck.visible = !wipe || age < SPLASH + 0.31;
      if (wipe && age >= SPLASH) deck.position.y = WATER - r.y + 0.025;
    },
  };
}
export function cameraFist(parent) {
  const b = new Batch();
  fist(b, 0xbd744a);
  b.rod([0, -0.02, 0], [0, -0.68, 0], 0.046, 0xbd744a, 10, 0.1);
  b.rod([0, -0.1, 0], [0, -0.15, 0], 0.062, ink, 10);
  b.rod([0, -0.11, 0], [0, -0.12, 0], 0.063, lime, 10);
  return b.build(parent, false);
}
