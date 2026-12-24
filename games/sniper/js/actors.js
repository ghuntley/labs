import * as T from '../vendor/three-0.170.0.module.min.js';
import { batch, cylinder, group, mesh, sphere, v } from './kit.js';
import { angle, blockFraction, distance, eye } from './rules.js';

const leather = 0x482516,
  trim = 0xae7846,
  skin = 0xc0825a,
  hair = 0x291e17,
  steel = 0x212527;
const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.76 });
cloth.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'varying vec3 fibres;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n fibres = position;');
  shader.fragmentShader =
    'varying vec3 fibres;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
    #include <color_fragment>
    vec3 p = floor(fibres * 390.);
    float grain = fract(52.982 * fract(dot(p,vec3(.06711,.00584,.03421))));
    float seam = abs(sin(fibres.y*47.+sin(fibres.x*22.+fibres.z*14.)));
    diffuseColor.rgb *= .79 + grain*.31 + .15*seam;`
    );
};
const cloths = { c: cloth };
const low = new T.SphereGeometry(1, 8, 6);
// A small articulation tree, shared rigid geometry across the entire garrison.
function model(allied) {
  const body = new T.Group(),
    shoulder = group(body),
    arms = group(shoulder);
  const jacket = allied ? 0x75503a : 0x465043,
    pants = allied ? 0x555746 : 0x363f39;
  const ball = allied ? sphere : low;
  const leg = group(body);
  leg.position.set(-0.128, 0.86, 0);
  const k = batch(leg, cloths);
  k.add('c', ball, pants, 0, -0.22, 0, 0.127, 0.309, 0.14);
  k.add('c', cylinder, pants, 0, -0.52, 0, 0.092, 0.33, 0.1);
  k.add('c', cylinder, leather, 0, -0.67, 0, 0.105, 0.28, 0.105);
  k.add('c', ball, 0x30251c, 0, -0.794, -0.052, 0.108, 0.081, 0.178);
  k.finish(false);
  const other = leg.clone();
  other.position.x = 0.128;
  body.add(other);
  const torso = batch(shoulder, cloths);
  const blob = (color, ...args) => torso.add('c', ball, color, ...args);
  const patch = (color, ...args) => torso.box('c', color, ...args);
  const line = (color, ...args) => torso.beam('c', color, ...args);
  blob(jacket, 0, 1.18, 0, 0.274, 0.401, 0.177);
  torso.add('c', new T.CylinderGeometry(0.21, 0.258, 0.26, 12), jacket, 0, 0.922, 0, 1, 1, 0.69);
  torso.add('c', cylinder, leather, 0, 1.012, 0, 0.251, 0.085, 0.18);
  blob(skin, 0, 1.503, -0.028, 0.102, 0.15, 0.094);
  blob(allied ? 0x942c1e : 0x323933, 0, 1.49, 0.016, 0.196, 0.088, 0.174);
  for (let s of [-1, 1]) {
    blob(jacket, s * 0.226, 1.392, -0.009, 0.123, 0.128, 0.147);
    line(leather, v(s * 0.178, 1.49, 0.068), v(s * 0.1, 1.029, 0.179), 0.065, 0.041);
    line(trim, v(s * 0.185, 1.48, 0.093), v(s * 0.108, 1.028, 0.203), 0.005, 0.006);
    patch(leather, s * 0.177, 1.481, 0.0, 0.066, 0.048, 0.192);
    patch(trim, s * 0.162, 1.372, 0.144, 0.078, 0.049, 0.047, 0, 0, -s * 0.133);
    patch(leather, s * 0.162, 1.374, 0.17, 0.06, 0.03, 0.012, 0, 0, -s * 0.133);
    patch(0x573827, s * 0.206, 0.97, 0.13, 0.108, 0.166, 0.089, 0, s * 0.49);
    patch(0x875939, s * 0.216, 1.014, 0.15, 0.115, 0.065, 0.09, 0, s * 0.49);
    blob(trim, s * 0.236, 1.016, 0.196, 0.01, 0.012, 0.01);
  }
  if (!allied) {
    for (const s of [-1, 1]) {
      line(leather, v(s * 0.163, 1.493, -0.049), v(s * 0.18, 1.036, -0.166), 0.036, 0.025);
      patch(0x333d2e, s * 0.115, 1.317, -0.153, 0.145, 0.146, 0.044, 0.13);
      patch(0x646452, s * 0.115, 1.356, -0.174, 0.149, 0.047, 0.024, 0.13);
      patch(leather, s * 0.133, 1.036, -0.18, 0.157, 0.116, 0.066);
    }
  }
  line(0x593019, v(-0.243, 0.956, 0.14), v(0.191, 1.467, 0.173), 0.067, 0.051);
  line(trim, v(-0.216, 0.956, 0.168), v(0.192, 1.431, 0.198), 0.005, 0.005);
  patch(0x85603e, 0, 1.202, 0.208, 0.098, 0.099, 0.029, 0, 0, -0.71);
  if (allied) {
    for (let i = 0; i < 3; i++) {
      blob(0x85261d, 0, 1.469 + i * 0.024, 0.026, 0.185, 0.051, 0.16 + i * 0.008, 0, 0, -0.099 * i);
      patch(0x61291c, -0.176 + i * 0.054, 1.372, 0.172, 0.047, 0.153, 0.028, 0, 0, -0.41);
      blob(0x684330, 0, 1.044 + i * 0.031, 0.021, 0.235, 0.045, 0.151, 0, 0, 0.027 * i);
    }
    patch(0x433a26, -0.088, 0.966, 0.238, 0.241, 0.186, 0.124, -0.08);
    patch(0x645136, -0.088, 1.009, 0.296, 0.24, 0.102, 0.046, -0.08);
    for (let i = 0; i < 4; i++)
      torso.add('c', cylinder, 0xcb9647, -0.162 + i * 0.045, 0.986, 0.326, 0.014, 0.088, 0.014);
    for (let i = 0; i < 3; i++)
      patch([0x385887, 0xe6d4ae, 0xac261a][i], -0.338, 1.398, 0.04 - i * 0.047, 0.014, 0.09, 0.047);
  }
  // Face and cap / swept hair.
  blob(skin, 0, 1.65, -0.06, 0.129, 0.162, 0.138);
  blob(0x966343, 0, 1.586, -0.118, 0.105, 0.099, 0.094);
  blob(0x5c301f, 0, 1.569, -0.208, 0.04, 0.006, 0.005);
  blob(0xba7a54, 0, 1.548, -0.194, 0.044, 0.018, 0.012);
  blob(skin, 0, 1.634, -0.201, 0.026, 0.05, 0.034);
  blob(hair, 0, 1.706, -0.031, 0.147, 0.133, 0.144);
  for (let s of [-1, 1]) {
    blob(skin, s * 0.126, 1.636, -0.04, 0.024, 0.045, 0.026);
    blob(hair, s * 0.056, 1.665, -0.189, 0.034, 0.007, 0.009, 0, 0, s * 0.12);
    blob(0x684531, s * 0.053, 1.647, -0.191, 0.029, 0.012, 0.007);
    blob(0xe9d5ae, s * 0.053, 1.645, -0.196, 0.019, 0.006, 0.007);
    blob(steel, s * 0.053, 1.645, -0.202, 0.008, 0.007, 0.004);
  }
  if (!allied) {
    blob(0x374035, 0, 1.747, -0.045, 0.175, 0.132, 0.185);
    blob(0x2a312a, 0, 1.702, -0.053, 0.188, 0.037, 0.208);
    torso.add('c', cylinder, 0x594c36, 0, 1.754, -0.044, 0.177, 0.047, 0.18);
  } else {
    const lock = new T.SphereGeometry(1, 6, 5);
    for (let i = 0; i < 66; i++) {
      const a = i * 2.4;
      torso.add(
        'c',
        lock,
        i % 4 ? hair : 0x452e1f,
        0.11 * Math.cos(a),
        1.74 + Math.sin(i) * 0.048,
        0.112 * Math.sin(a) - 0.023,
        0.032,
        0.071,
        0.037,
        0.61,
        0,
        -0.58 + 0.3 * Math.sin(i)
      );
    }
    blob(hair, 0, 1.689, 0.046, 0.138, 0.12, 0.09);
  }
  torso.finish(false);
  arms.position.set(0.12, 1.415, -0.104);
  const gun = batch(arms, cloths),
    barrel = (c, z, r, len, y = 0) => gun.add('c', cylinder, c, 0, y, z, r, len, r, Math.PI / 2);
  gun.box('c', 0x804424, 0, 0.011, -0.363, 0.082, 0.105, 0.848, -0.061);
  gun.box('c', 0x9a542c, 0, 0.066, -0.773, 0.068, 0.055, 0.55);
  barrel(steel, -0.833, 0.018, 1.17, 0.097);
  barrel(steel, -0.365, 0.041, 0.324, 0.095);
  barrel(steel, -0.367, 0.037, 0.477, 0.188);
  barrel(steel, -0.589, 0.059, 0.115, 0.188);
  barrel(steel, -0.142, 0.044, 0.065, 0.188);
  barrel(0x436474, -0.106, 0.035, 0.007, 0.188);
  for (let z of [-0.21, -0.481, -0.744, -1.008]) gun.box('c', steel, 0, 0.095, z, 0.08, z > -0.5 ? 0.167 : 0.093, 0.03);
  gun.add('c', cylinder, steel, 0, 0.224, -0.371, 0.026, 0.067, 0.026);
  gun.box('c', steel, 0, 0.125, -1.378, 0.02, 0.073, 0.015);
  const bolt = mesh(
    arms,
    sphere,
    new T.MeshStandardMaterial({ color: 0x464439, metalness: 0.38 }),
    0.079,
    0.113,
    -0.24,
    0.034,
    0.034,
    0.034
  );
  for (let side of [-1, 1]) {
    const end = v(-0.02, side < 0 ? 0.025 : -0.027, side < 0 ? -0.707 : -0.211);
    const start = v(side * 0.244 - 0.12, 0, 0.071),
      elbow = v(side < 0 ? -0.313 : 0.341, side < 0 ? -0.243 : -0.194, side < 0 ? -0.37 : -0.025);
    gun.beam('c', jacket, start, elbow, 0.102, 0.107, cylinder);
    gun.add('c', ball, jacket, elbow.x, elbow.y, elbow.z, 0.106, 0.105, 0.106);
    gun.beam('c', jacket, elbow, end, 0.086, 0.093, cylinder);
    gun.add('c', ball, leather, end.x, end.y, end.z, 0.09, 0.083, 0.094);
    for (let i = 0; i < 4; i++)
      gun.add('c', ball, skin, 0.046, end.y + 0.031, end.z + 0.035 * i - 0.059, 0.025, 0.051, 0.019);
  }
  gun.finish(false);
  const tip = group(arms);
  tip.position.set(0, 0.103, -1.428);
  distantModel(allied, body, shoulder, arms);
  return body;
}
// Share the detailed rig's pivots so changing zoom doesn't move the scope,
// straighten a pitched rifle or put a crouched sniper's legs through a roof.
function distantModel(allied, body, shoulder, arms) {
  const k = batch(shoulder, cloths),
    coat = allied ? 0x805439 : 0x4a5546;
  k.add('c', cylinder, coat, 0, 1.144, 0, 0.263, 0.717, 0.171);
  k.add('c', low, skin, 0, 1.636, -0.02, 0.144, 0.175, 0.139);
  k.add('c', low, allied ? hair : 0x353f34, 0, 1.74, -0.038, 0.182, 0.122, 0.174);
  k.box('c', leather, 0, 1, 0, 0.542, 0.09, 0.357);
  k.finish(false);
  const legs = batch(body, cloths),
    gun = batch(arms, cloths);
  gun.box('c', steel, 0, 0.097, -0.76, 0.055, 0.07, 1.34);
  gun.box('c', 0x86502e, 0, 0.047, -0.52, 0.087, 0.086, 1.01);
  for (const s of [-1, 1]) {
    legs.box('c', 0x343a32, 0.134 * s, 0.438, 0, 0.185, 0.876, 0.223);
    gun.beam('c', coat, v(0.249 * s - 0.12, 0, 0.071), v(0, -0.09, s < 0 ? -0.72 : -0.32), 0.176);
  }
  legs.finish(false);
  gun.finish(false);
}
const bodies = new Map();
const shield = new T.MeshBasicMaterial({
  color: 0x77cfff,
  transparent: true,
  opacity: 0.32,
  side: T.BackSide,
  depthWrite: false,
});
export function soldier(scene, allied, glint) {
  if (!bodies.has(allied)) bodies.set(allied, model(allied));
  const root = bodies.get(allied).clone();
  scene.add(root);
  const [shoulder, left, right, farLegs] = root.children,
    [arms, torso, farTorso] = shoulder.children,
    [bolt, gun, tip, farGun] = arms.children;
  const guard = allied && mesh(root, low, shield, 0, 0, 0, 0.53, 1, 0.48);
  const shine = new T.Sprite(
    new T.SpriteMaterial({ map: glint, blending: T.AdditiveBlending, depthWrite: false, color: 0xffdfae, fog: false })
  );
  shine.position.set(0, 0.188, -0.65);
  arms.add(shine);
  return {
    root,
    tip,
    pose(a, stride, t, size = 0, distant = false) {
      root.position.set(a.x, a.y, a.z);
      root.rotation.y = -a.yaw;
      const h = a.crouch ? 0.52 : 0,
        step = Math.sin(t * 9) * stride;
      if (guard) {
        guard.visible = !!a.shield && size > 0;
        guard.position.y = 0.92 - h / 2;
        guard.scale.y = 1.04 - h / 2;
      }
      shine.visible = !!a.scope && size > 0;
      if (shine.visible) {
        shine.material.color.set(a.shield ? 0x96d8ff : 0xffdfae);
        const scale = size * (0.94 + 0.2 * Math.sin(t * 8));
        shine.scale.set(scale, scale, 1);
        shine.material.rotation = t * 0.48;
      }
      farTorso.visible = farLegs.visible = farGun.visible = distant;
      torso.visible = left.visible = right.visible = gun.visible = bolt.visible = !distant;
      shoulder.position.y = -h + Math.abs(step) * 0.026;
      arms.rotation.x = a.pitch + (a.kick || 0) * 0.17 - (a.scope ? 0 : 0.16);
      if (distant) {
        farLegs.scale.y = 1 - h / 0.876;
        return;
      }
      bolt.position.z = -0.24 + Math.max(0, Math.sin((a.cool || 0) * 5)) * 0.127;
      left.rotation.x = step * 0.51 - h;
      right.rotation.x = -step * 0.51 + h;
      left.scale.y = right.scale.y = 1 - h * 0.88;
      left.position.y = right.position.y = 0.86 - h * 0.9;
    },
  };
}

export function resetPost(post, i) {
  return {
    ...post,
    home: post.x,
    index: i,
    hp: 100,
    yaw: Math.PI,
    pitch: 0,
    scope: false,
    crouch: false,
    phase: 'watch',
    timer: 1.6 + i * 0.34,
    life: 0,
    stride: 0,
    kick: 0,
  };
}
export function down(a) {
  a.phase = 'down';
  a.timer = 7 + (a.index % 5);
  a.hp = 0;
  a.scope = false;
}
export function tickPost(a, dt) {
  a.timer -= dt;
  if (a.phase !== 'down') return true;
  if (a.timer > 0) return false;
  Object.assign(a, {
    hp: 100,
    life: a.life + 1,
    phase: 'watch',
    timer: 2.7,
    crouch: false,
    x: a.home,
    kick: 0,
    stride: 0,
  });
  return true;
}
// Stagger perception and fire across posts. A few marksmen can be acquiring
// the player simultaneously, but they cannot shoot through stone or cover.
export function patrol(a, p, map, dt, time, fire) {
  if (!tickPost(a, dt)) return;
  a.kick = Math.max(0, a.kick - dt * 5);
  const from = eye(a),
    to = eye(p),
    d = distance(from, to);
  const bearing = Math.atan2(to.x - a.x, a.z - to.z);
  if (a.phase === 'watch' && a.patrol) {
    a.x = a.home + Math.sin(time * 0.51 + a.index) * a.patrol;
    a.yaw = Math.cos(time * 0.51 + a.index) > 0 ? Math.PI / 2 : -Math.PI / 2;
    a.stride = 0.72;
  } else {
    a.stride = 0;
    a.yaw = angle(a.yaw + angle(bearing - a.yaw) * Math.min(1, dt * 6));
    a.pitch = Math.asin((to.y - from.y) / Math.max(1, d));
  }
  if (a.timer > 0) return;
  if (a.phase === 'cover') {
    a.crouch = false;
    a.phase = 'watch';
    a.timer = 0.8;
    return;
  }
  const visible =
    p.hp > 0 && d < (a.sniper ? 235 : 75) * (p.crouch ? 0.68 : 1) && blockFraction(from, to, map.solids) === 1;
  if (a.phase === 'aim') {
    if (visible && !p.shield) {
      fire(a, from, to, d);
      a.kick = 1;
    }
    a.scope = false;
    a.crouch = true;
    a.phase = 'cover';
    a.timer = 2.7 + (a.index % 4);
    return;
  }
  if (!visible) {
    a.timer = 0.48;
    return;
  }
  a.phase = 'aim';
  a.scope = a.sniper;
  a.timer = (a.sniper ? 3.4 : 2.2) + (a.index % 4) * 0.31;
}
