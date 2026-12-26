// Adapted from the local Skyspine articulated rig. Keep its headset, limb
// IK and stunt axes, with separate gloves, a tow bridle and a road-space root.
import * as T from '../../skyspine/vendor/three.module.min.js';
import { Batch, group, mesh } from '../../skyspine/js/geometry.js';
import { clamp, mix, height, smooth } from './course.js';
import { rotation } from './race.js';

export const kits = [
  [0xff2518, 0x0865ff], [0xffca0a, 0x181e36], [0x04deea, 0xfd5722], [0xaa50ff, 0xedff35],
  [0xff348c, 0xecfcff], [0x19e780, 0x3244ca], [0xff741b, 0x27eac4], [0xf7f9ff, 0xffbb0a],
];
const black = 0x10131c, rubber = 0x1e2022, steel = 0x9aa4ad, rim = 0x323942, white = 0xfaf8ed;
const violet = 0xc21bf0, gold = 0xf1a629;
const material = new T.MeshPhongMaterial({ vertexColors: true, shininess: 27, specular: 0x2c2335 }), tail = new T.Color(5.8, .105, .021), reflector = new T.Color(2.21, 1.19, .13);
const ring = (b, c, x, y, z, r, thickness, sides = 40) =>
  b.part(new T.TorusGeometry(r, thickness, 7, sides), c, x, y, z, 1, 1, 1, [0, Math.PI / 2, 0]);
function cable(b, ...points) {
  const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
  b.part(new T.TubeGeometry(path, 22, 0.0029, 6, false), black, 0, 0, 0);
}
function wheel(detail) {
  const b = new Batch(), n = detail ? 54 : 24;
  ring(b, rubber, 0, 0, 0, 0.337, 0.036, n);
  ring(b, black, 0, 0, 0, 0.302, 0.017, n);
  if (detail) ring(b, 0x525557, 0, 0, 0, 0.318, 0.004, n);
  b.tube(rim, [-0.078, 0, 0], [0.078, 0, 0], 0.029);
  ring(b, steel, 0.04, 0, 0, 0.09, 0.009, detail ? 24 : 10);
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI * 2 / n, y = Math.cos(a), z = Math.sin(a);
    if (i % 2 === 0) b.tube(rim, [i % 4 ? -0.036 : 0.036, 0, 0], [0, y * 0.302, z * 0.302], 0.0025, 0.0025, 3);
    if (i % 6 === 0) b.tube(steel, [0.04, 0, 0], [0.04, y * 0.083, z * 0.083], 0.006, 0.006, 4);
    if (detail) b.box(0x292c30, 0, y * 0.373, z * 0.373, 0.042, 0.011, 0.024, [a, i % 2 ? 0.23 : -0.23, 0]);
    for (const side of [-1, 1]) {
      if (detail) b.box(rubber, side * 0.028, y * 0.36, z * 0.36, 0.018, 0.016, 0.026, [a, 0.13 * side, -side * 0.6]);
      if (i % 18 < 3) b.box(i % 18 ? reflector : white, side * 0.034, y * 0.334, z * 0.334, 0.004, 0.015, 0.047, [a, 0, 0]);
    }
  }
  return b.geometry();
}
const hoops = wheel(false), tread = wheel(true);

function chassis(accent) {
  const b = new Batch(), fork = new Batch();
  const head = [0, 0.88, -0.41], crank = [0, 0.39, 0.1], seat = [0, 0.83, 0.23];
  b.tube(violet, crank, head, 0.054, 0.044).tube(accent, seat, head, 0.028, 0.039);
  b.tube(accent, [0, 0.68, -0.2], [0, 0.83, -0.36], 0.052, 0.049);
  b.tube(rim, seat, crank, 0.032).tube(black, seat, [0, 0.94, 0.256], 0.018);
  b.oval(black, 0, 0.95, 0.266, 0.155, 0.065, 0.31, [-0.057, 0, 0]);
  b.box(tail, 0, .905, .36, .122, .038, .041);
  b.tube(steel, [0, 0.6, 0.21], [0, 0.81, -0.063], 0.025);
  for (let i = 0; i < 7; i++) b.tube(gold, [0, 0.61 + i * 0.021, 0.2 - i * 0.027], [0, 0.62 + i * 0.021, 0.187 - i * 0.027], 0.043);
  b.tube(black, [0, 0.8, -0.44], [0, 1.003, -0.36], 0.047);
  fork.tube(black, [0, 0.99, -0.36], [0, 1.02, -0.465], 0.034);
  fork.tube(rim, [-0.1, 1.02, -0.465], [0.1, 1.02, -0.465], 0.021);
  for (const d of [-1, 1]) {
    const axle = [d * 0.072, 0.38, 0.6], lower = [d * 0.068, 0.38, -0.626];
    b.tube(black, crank, axle, 0.021).tube(rim, axle, [d * 0.05, 0.63, 0.18], 0.018);
    b.tube(accent, [d * 0.05, 0.63, 0.18], crank, 0.021);
    fork.tube(gold, lower, [d * 0.068, 0.9, -0.41], 0.021);
    fork.tube(black, lower, [d * 0.068, 0.67, -0.505], 0.032);
    fork.tube(accent, [d * 0.068, 0.44, -0.6], [d * 0.068, 0.57, -0.544], 0.034);
    fork.tube(rim, head, [d * 0.068, 0.89, -0.41], 0.033);
    fork.tube(black, [d * 0.092, 1.02, -0.465], [d * 0.386, 1.07, -0.431], 0.016);
    cable(fork, [d * 0.26, 1.07, -0.44], [d * 0.095, 0.93, -0.63], [0, 0.83, -0.57], [0, 0.78, -0.38]);
  }
  ring(b, black, 0.076, 0.39, 0.1, 0.084, 0.013, 22);
  ring(b, steel, 0.064, 0.38, 0.6, 0.099, 0.012, 22);
  for (const y of [0.3, 0.47]) b.tube(steel, [0.07, y, 0.6], [0.07, y, 0.1], 0.005);
  // Both assemblies pivot about the headset, not the ground contact patch.
  return [b, fork].map(part => part.geometry().translate(0, -head[1], -head[2]));
}

// Upper body in attack position, jersey panels, vented full face helmet, visor,
// goggles and knuckle guards. The root faces down local -Z on both cameras.
function body(jersey, shell, compact = false) {
  const b = new Batch(compact), dark = new T.Color(jersey).multiplyScalar(0.47);
  const back = [-0.74, 0, 0];
  b.oval(0x292c32, 0, 1.025, 0.183, 0.407, 0.27, 0.33, back);
  b.tube(jersey, [0, 1.04, 0.178], [0, 1.44, -0.18], 0.176, 0.228, 16);
  b.oval(jersey, 0, 1.416, -0.187, 0.504, 0.273, 0.343, back);
  b.oval(dark, 0, 1.33, 0.101, 0.39, 0.47, 0.156, back);
  b.oval(jersey, 0, 1.364, 0.118, 0.338, 0.423, 0.122, back);
  // Reflective racing chevrons and lower binding on the hydration pack.
  for (const d of [-1, 1]) {
    b.tube(black, [d * 0.136, 1.456, 0.124], [0, 1.39, 0.19], 0.027);
    b.tube(shell, [d * 0.125, 1.38, 0.185], [0, 1.33, 0.233], 0.022);
    b.tube(tail, [d * 0.12, 1.265, 0.253], [0, 1.24, 0.281], 0.014);
    b.tube(black, [d * 0.145, 1.55, -0.18], [d * 0.132, 1.28, 0.233], 0.023);
    b.oval(jersey, d * 0.2, 1.432, -0.184, 0.2, 0.218, 0.21);
  }
  b.tube(black, [0, 1.445, -0.2], [0, 1.55, -0.316], 0.118);
  b.oval(black, 0, 1.643, -0.348, 0.397, 0.426, 0.441, [-0.27, 0, 0]);
  b.oval(shell, 0, 1.693, -0.33, 0.42, 0.39, 0.467, [-0.26, 0, 0]);
  b.oval(0x141626, 0, 1.747, -0.35, 0.134, 0.331, 0.483, [-0.26, 0, 0]);
  for (const d of [-1, 1]) b.oval(white, d * 0.074, 1.757, -0.35, 0.055, 0.294, 0.462, [-0.26, 0, 0]);
  b.oval(0x161e31, 0, 1.687, -0.34, 0.429, 0.098, 0.478, [0.1, 0, 0]);
  b.oval(0xff940d, 0, 1.642, -0.495, 0.342, 0.133, 0.181);
  b.oval(black, 0, 1.514, -0.479, 0.302, 0.14, 0.307, [0.28, 0, 0]);
  b.oval(shell, 0, 1.786, -0.512, 0.404, 0.059, 0.365, [-0.08, 0, 0]);
  for (const d of [-1, 1]) {
    b.oval(black, d * 0.068, 1.849, -0.325, 0.043, 0.051, 0.217, [-0.17, 0, 0]);
    b.oval(shell, d * 0.147, 1.563, -0.448, 0.084, 0.104, 0.322, [-0.54, 0, 0]);
    b.oval(white, d * 0.186, 1.675, -0.372, 0.07, 0.038, 0.146, [-0.32, 0, 0]);
    b.oval(black, d * 0.085, 1.755, -0.14, 0.078, 0.04, 0.05, [0, 0, d * 0.5]);
  }
  return b.geometry();
}

// Compose the rider's rotation with a completely independent bike/body pose.
// Hold extensions briefly at full reach, but keep spinning parts in motion.
export function trickPose(r) {
  const turn = 2 * Math.PI * rotation(r.flipPhase || 0);
  const phase = r.phase || 0, spin = 2 * Math.PI * rotation(phase);
  const reach = smooth(0, 0.42, Math.min(phase, 1 - phase)), id = r.trick;
  const cork = r.flip === 'corkLeft', barrel = r.flip === 'corkRight';
  return {
    pitch: r.flip === 'backflip' ? turn : r.flip === 'frontflip' ? -turn : 0,
    yaw: cork ? turn : barrel ? -0.62 * Math.sin(turn * 0.5) : 0,
    roll: cork ? turn : barrel ? -turn : 0,
    whip: id === 'tailwhip' ? spin : 0, bars: id === 'barspin' ? spin : 0,
    table: id === 'tabletop' ? reach : 0, extend: id === 'superman' ? reach : 0,
    hands: id === 'noHander' ? reach : 0, kick: id === 'nacNac' ? reach : 0, reach,
  };
}

const [chassisFrame, steering] = chassis(0x9912db), torsos = [], sleeves = [];
const up = new T.Vector3(0, 1, 0);
function sleeve(jersey) {
  const upper = new Batch(true), lower = new Batch(true);
  upper.tube(jersey, [0, 0, 0], [0, 0.32, 0], 0.11, 0.076);
  upper.tube(white, [0, 0.2, 0], [0, 0.24, 0], 0.094, 0.089);
  upper.oval(black, 0, 0.32, 0, 0.16, 0.16, 0.16);
  lower.tube(black, [0, 0, 0], [0, 0.32, 0], 0.074, 0.044);
  lower.tube(jersey, [0, 0.1, 0], [0, 0.27, 0], 0.071, 0.054);
  lower.oval(black, 0, 0.32, 0, 0.14, 0.13, 0.13);
  lower.oval(jersey, 0, 0.31, 0.044, 0.11, 0.09, 0.065);
  return [upper.geometry(), lower.geometry()];
}
const axis = new T.Vector3();
function fit(part, start, end) {
  part.position.copy(start);
  axis.subVectors(end, start);
  part.scale.y = axis.length() / 0.32;
  part.quaternion.setFromUnitVectors(up, axis.normalize());
}
// Work in the lean group's space so both shoulders follow the moving torso
// and each hand stays on its grip, even in a Superman or a steep tabletop.
function arm(parent, d) {
  const shoulder = new T.Vector3(), elbow = new T.Vector3(), wrist = new T.Vector3();
  const upper = mesh(parent, chassisFrame, material, true), lower = mesh(parent, chassisFrame, material, true);
  function update(hips, bike, color, pose) {
    [upper.geometry, lower.geometry] = sleeves[color] ?? (sleeves[color] = sleeve(kits[color][0]));
    shoulder.set(d * 0.2, 0.432, -0.344).applyMatrix4(hips.matrix);
    wrist.set(d * 0.35, 0.198, -0.021).applyMatrix4(bike.matrix);
    if (pose.tow && d < 0) wrist.set(-0.46, 1.36, -0.72);
    const release = pose.bars ? pose.reach : 0;
    wrist.x += d * (0.13 * release + 0.42 * pose.hands);
    wrist.y += 0.21 * release + 0.66 * pose.hands;
    wrist.z += 0.1 * release + 0.43 * pose.hands;
    elbow.lerpVectors(shoulder, wrist, 0.5);
    const bend = 1 - 0.84 * (pose.hands + pose.extend);
    elbow.x += d * 0.15 * bend;
    elbow.z += 0.14 * bend;
    elbow.y -= 0.06 * pose.hands;
    fit(upper, shoulder, elbow);
    fit(lower, elbow, wrist);
  }
  return { wrist, update };
}
function leg(parent, d) {
  const b = new Batch(true), knee = [0.036 * d, -0.272, -0.29];
  b.tube(0x171725, [0, 0, 0], knee, 0.119, 0.097);
  b.oval(black, ...knee, 0.201, 0.218, 0.235);
  const thigh = b.build(parent, material, true);
  const lower = new Batch(true);
  lower.tube(black, [0, 0, 0], [0, -0.372, 0.19], 0.077, 0.047);
  lower.tube(0x505563, [0, -0.049, 0.025], [0, -0.202, 0.1], 0.079, 0.068);
  lower.oval(white, 0, -0.371, 0.127, 0.14, 0.126, 0.278);
  lower.box(0xc4b9a8, 0, -0.412, 0.12, 0.133, 0.027, 0.221);
  lower.box(black, 0, -0.44, 0.12, 0.16, 0.029, 0.16);
  const calf = lower.build(thigh, material, true);
  calf.position.set(...knee);
  function update(phase, pose, hips) {
    const whip = pose.whip ? pose.reach : 0, across = d > 0 ? pose.kick : 0;
    thigh.position.set(d * 0.113, 0.02, 0.02);
    if (hips) thigh.position.applyMatrix4(hips.matrix);
    const pedal = d * Math.sin(phase) * 0.32 - 0.19;
    thigh.rotation.set(mix(pedal - whip * 1.4, -2.48, pose.extend + across),
      d * (0.2 * pose.extend + 1.2 * whip) - 1.14 * across, 1.13 * pose.table, 'YXZ');
    calf.rotation.x = mix(-thigh.rotation.x * 1.7 + d * Math.cos(phase) * 0.28, 1.31, pose.extend + across + whip);
  }
  return { thigh, calf, update };
}
export function rider(parent) {
  const root = group(parent), turn = group(root, 0, 0.94), lean = group(turn, 0, -0.94);
  const bike = group(lean, 0, 0.88, -0.41);
  const frame = mesh(bike, chassisFrame, material, true), fork = mesh(bike, steering, material, true);
  const wheels = [frame, fork].map(part => {
    const tyre = mesh(part, hoops, material, true);
    tyre.position.set(0, -0.5, part === frame ? 1.01 : -0.216);
    return tyre;
  });
  const hips = group(lean, 0, 1, 0.16);
  const torso = mesh(hips, chassisFrame, material, true);
  torso.position.set(0, -1, -0.16);
  const legs = [leg(lean, 1), leg(lean, -1)], arms = [arm(lean, 1), arm(lean, -1)];
  const towGrip = new Batch();
  towGrip.tube(0xffcb04, [-0.18, 0, 0], [0.18, 0, 0], 0.022);
  for (let i = -6; i <= 6; i++) towGrip.tube(black, [i * 0.027, 0, 0], [i * 0.027 + 0.011, 0, 0], 0.023);
  for (const d of [-1, 1]) towGrip.tube(black, [0.18 * d, 0, 0], [0, 0, -0.21], 0.016);
  const handle = towGrip.build(lean, material, true);
  function update(r, color, base, hero = false) {
    root.visible = true;
    const index = hero ? 8 : color;
    torso.geometry = torsos[index] ?? (torsos[index] = body(...kits[color], !hero));
    root.position.set(r.x, height(r.s) + r.air + 0.02, base - r.s);
    root.rotation.order = 'YXZ';
    root.rotation.y = -(r.air ? r.steer * 0.46 : r.lean * 0.19);
    root.rotation.x = (height(r.s + 1) - height(r.s - 1)) * 0.5 + r.pitch;
    const pose = trickPose(r);
    pose.tow = r.tow;
    turn.rotation.set(pose.pitch, pose.yaw, pose.roll, 'YXZ');
    lean.rotation.z = r.crash ? 1.46 : -r.lean;
    lean.position.y = -0.94 + (r.crash ? 0.39 : 0);
    bike.rotation.z = pose.table * 1.23;
    frame.rotation.y = pose.whip;
    fork.rotation.y = pose.bars;
    const lift = 0.39 * pose.extend + 0.14 * pose.kick + (pose.bars || pose.whip ? 0.13 * pose.reach : 0)
      - (r.land || 0) * 0.12 - (r.charge || 0) * 0.09;
    hips.position.set(-0.1 * pose.kick, 1 + lift, 0.16 + 0.43 * pose.extend);
    hips.rotation.x = mix((r.tuck ? -0.136 : 0) + r.pitch * 0.23 + 0.32 * pose.hands, -0.89, pose.extend);
    hips.rotation.z = r.lean * 0.34 + 0.38 * pose.table;
    hips.updateMatrix();
    bike.updateMatrix();
    for (const arm of arms) arm.update(hips, bike, color, pose);
    handle.visible = !!r.tow;
    handle.position.copy(arms[1].wrist);
    for (const m of wheels) {
      m.geometry = hero ? tread : hoops;
      m.rotation.x = -r.s / 0.376;
    }
    for (const leg of legs) leg.update(hero || r.air ? 0.68 : r.s * 0.35, pose, hips);
    return pose;
  }
  return { root, turn, bike, frame, fork, hips, arms, legs, handle, update };
}

// The cockpit has a short private frustum. An off-axis projection keeps the
// grips in reach in either orientation without stretching the headset or wheel.
export function cockpit() {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(58, 1, 0.015, 4);
  const rig = group(scene), stem = group(rig), bars = group(stem);
  const sun = new T.DirectionalLight(0xffe3bf, 3.45);
  sun.position.set(-8, 8, 4);
  scene.add(sun, new T.HemisphereLight(0xc2e4ff, 0xffc39f, 1.86));
  const sliders = group(bars), tyre = mesh(sliders, tread, material);
  tyre.position.set(0, -0.59, -0.325);
  const b = new Batch(), lowers = new Batch(), hands = [];
  const crown = [0, -0.072, 0.044];
  b.tube(violet, crown, [0, -0.187, 0.002], 0.049, 0.046, 20);
  b.tube(black, [0, -0.063, 0.047], [0, 0.008, 0.073], 0.032, 0.03, 20);
  b.box(rim, 0, -0.007, 0.038, 0.054, 0.039, 0.08, [0.18, 0, 0]);
  b.tube(black, [0, 0.006, 0.069], [0, 0.021, 0.075], 0.026, 0.026, 22);
  b.tube(steel, [0, 0.02, 0.075], [0, 0.023, 0.076], 0.012);
  b.tube(rubber, [0, 0.023, 0.076], [0, 0.024, 0.077], 0.006, 0.006, 6);
  b.tube(violet, [-0.094, 0, 0], [0.094, 0, 0], 0.02, 0.02, 24);
  b.tube(rim, [-0.029, 0, 0], [0.029, 0, 0], 0.026, 0.026, 16);
  for (const d of [-1, 1]) {
    const pt = (x, y, z) => [d * x, y, z];
    b.tube(black, pt(0.001, -0.109, 0.022), pt(0.077, -0.115, 0.013), 0.034, 0.029);
    b.tube(gold, pt(0.077, -0.115, 0.013), pt(0.077, -0.59, -0.325), 0.023);
    lowers.tube(white, pt(0.077, -0.245, -0.077), pt(0.077, -0.59, -0.325), 0.033);
    lowers.tube(black, pt(0.077, -0.24, -0.074), pt(0.077, -0.256, -0.085), 0.035);
    lowers.tube(0x2475cd, pt(0.077, -0.271, -0.095), pt(0.077, -0.33, -0.138), 0.034);
    for (let i = 0; i < 6; i++) {
      const theta = i * Math.PI / 3;
      b.box(steel, ...pt(0.077 + 0.015 * Math.sin(theta), -0.08, 0.036 + 0.014 * Math.cos(theta)), 0.004, 0.006, 0.005);
      b.box(i < 2 ? 0x3484ee : 0xcad4d9, ...pt(0.046 + i * 0.006, 0.02, 0.002), 0.003, 0.002, 0.008);
    }
    b.tube(0x2567df, pt(0.077, -0.1, 0.022), pt(0.077, -0.079, 0.036), 0.021, 0.02, 16);
    b.tube(0x71c1ff, pt(0.077, -0.078, 0.036), pt(0.077, -0.076, 0.038), 0.009);
    b.box(0x0d60c9, ...pt(0.011, -0.18, 0.161), 0.009, 0.018, 0.063, [0.49, d * 0.35, 0]);
    for (const z of [-0.014, 0.014]) b.tube(steel, pt(0.018, 0.016, z), pt(0.018, 0.026, z), 0.0045, 0.0045, 6);
    b.tube(violet, pt(0.088, 0, 0), pt(0.186, 0.028, 0.012), 0.02, 0.014, 20);
    b.tube(violet, pt(0.18, 0.027, 0.012), pt(0.44, 0.039, 0.057), 0.014, 0.012, 20);
    b.tube(rubber, pt(0.307, 0.033, 0.033), pt(0.447, 0.039, 0.06), 0.021);
    for (const x of [0.23, 0.27, 0.305]) b.tube(rim, pt(x, 0.032, 0.027), pt(x + 0.01, 0.032, 0.027), 0.021);
    b.box(black, ...pt(0.268, 0.024, -0.008), 0.064, 0.028, 0.061, [0.34, 0, 0]);
    b.tube(rim, pt(0.26, 0.033, -0.033), pt(0.29, 0.018, -0.052), 0.011, 0.009);
    b.tube(steel, pt(0.288, 0.019, -0.052), pt(0.389, -0.001, -0.067), 0.008, 0.005);
    b.oval(rim, ...pt(0.39, -0.001, -0.067), 0.018, 0.017, 0.018);
    b.tube(steel, pt(0.255, 0.037, -0.012), pt(0.255, 0.041, -0.012), 0.005, 0.005, 6);
    b.box(0x434950, ...pt(0.272, 0.039, -0.019), 0.018, 0.004, 0.014, [0.34, 0, 0]);
    b.tube(black, pt(0.274, 0.026, 0.024), pt(0.274, -0.022, 0.058), 0.009);
    b.box(black, ...pt(0.274, -0.022, 0.058), 0.041, 0.013, 0.039, [0.3, 0, d * 0.28]);
    cable(b, pt(0.239, 0.025, -0.022), pt(0.115, 0.008, -0.113), pt(0.023, -0.054, -0.091), pt(0.028, -0.22, 0.023));
    cable(b, pt(0.26, 0.004, -0.002), pt(0.176, -0.049, -0.06), pt(0.092, -0.072, -0.027), pt(0.04, -0.198, 0.036));
    const arms = new Batch();
    arms.oval(0x291c3c, ...pt(0.378, 0.066, 0.075), 0.123, 0.072, 0.112, [-0.22, d * 0.32, d * 0.13]);
    arms.oval(0x180f22, ...pt(0.335, 0.036, 0.08), 0.048, 0.074, 0.089, [0.3, d * 0.34, 0]);
    for (let i = 0; i < 4; i++) {
      const u = 0.331 + i * 0.026, f = i === 0 ? -0.03 : 0.002 + i * 0.003;
      arms.oval(i < 2 ? 0x4c2655 : 0x261e34, ...pt(u, 0.073 - i * 0.002, 0.041 + i * 0.003), 0.031, 0.045, 0.082, [-0.18, 0, 0]);
      arms.tube(0x261930, pt(u, 0.076, 0.035 + i * 0.002), pt(u, 0.049, f), 0.0148, 0.0125);
      arms.oval(black, ...pt(u, 0.037, f), 0.026, 0.052, 0.026, [0.19, 0, 0]);
      arms.oval(i === 1 ? 0xffdd0c : 0xe428ca, ...pt(u, 0.097, 0.07), 0.016, 0.012, 0.036, [-0.28, 0.38, 0]);
    }
    hands.push(arms.build(stem, material));
  }
  b.build(bars, material);
  lowers.build(sliders, material);
  const bridle = new Batch(), apex = [-0.36, 0.151, -0.104];
  bridle.tube(0xffcf04, [-0.538, 0.049, 0.041], [-0.21, 0.049, 0.041], 0.019);
  for (let i = 0; i < 14; i++) {
    const x = -0.53 + i * 0.023;
    bridle.tube(black, [x, 0.049, 0.041], [x + 0.008, 0.049, 0.041], 0.0197);
  }
  for (const x of [-0.538, -0.21]) {
    bridle.tube(black, [x, 0.049, 0.041], apex, 0.012);
    bridle.oval(rubber, x, 0.049, 0.041, 0.052, 0.052, 0.052);
  }
  const handle = bridle.build(hands[0], material);
  const line = mesh(scene, new T.CylinderGeometry(0.0036, 0.0053, 0.32, 8).translate(0, 0.16, 0), new T.MeshBasicMaterial({ color: 0xffd51c }));
  const target = new T.Vector3();
  const forearm = new Batch().tube(white, [0, 0, 0], [0, 0.32, 0], 0.039, 0.084, 18)
    .tube(black, [0, 0, 0], [0, 0.052, 0], 0.048, 0.054)
    .tube(0x992ba8, [0, 0.03, 0], [0, 0.04, 0], 0.054)
    .tube(0x28324a, [0, 0.087, 0], [0, 0.101, 0], 0.056, 0.058).geometry();
  const wrists = [-1, 1].map(d => ({ d, arm: mesh(scene, forearm, material), elbow: new T.Vector3(d * 0.51, 0.23, 0.56) }));
  const grip = new T.Vector3();
  // Use the actual rear triangle and wheel, not a rotating top-tube decal.
  const frame = mesh(stem, chassisFrame, material), rear = mesh(frame, hoops, material);
  frame.position.set(...crown);
  rear.position.set(0, -0.5, 1.01);
  scene.add(camera);
  const pads = [-1, 1].map(d => {
    const pad = new Batch();
    pad.oval(0x141423, 0, -0.15, 0, 0.164, 0.51, 0.18, [0.18, 0, d * 0.12]);
    pad.oval(0x232531, 0, 0.024, 0.009, 0.157, 0.164, 0.176);
    pad.oval(0x171928, 0, 0.009, 0.035, 0.16, 0.17, 0.142);
    pad.tube(0x403948, [-0.046, 0.018, 0.102], [0.046, 0.018, 0.102], 0.004);
    pad.oval(white, 0.036 * d, 0.065, -0.21, 0.121, 0.185, 0.17, [-0.32, 0, d * 0.2]);
    return pad.build(camera, material);
  });
  // The right boot crosses the lower field of view as we look down over
  // the saddle. Anchor the hip outside the cockpit's off-axis frustum.
  const swing = group(camera), foot = leg(swing, 1);
  swing.rotation.set(0.74, -1.28, 0);
  camera.position.set(0, 0.56, 0.51);
  camera.lookAt(0, 0, 0);
  return function draw(renderer, r, aspect, shake, pose, hitch, reduced) {
    const wide = clamp((aspect - 0.62) * 0.82), width = mix(1.16, 1.72, wide);
    camera.aspect = aspect;
    camera.fov = 2 * Math.atan(width / (1.515 * aspect)) * 180 / Math.PI;
    camera.updateProjectionMatrix();
    const lift = clamp(r.pitch * 0.8 + smooth(0, 2, r.air) * 0.32, -0.16, 0.8);
    const bob = reduced ? 0 : -lift * 0.43 + shake + r.land * 0.088 + (r.tuck ? 0.04 : 0);
    camera.projectionMatrix.elements[9] = (aspect < 0.85 ? 0.365 : 0.558) + bob;
    // Release the grips for a barspin; the frame, hands and spinning fork
    // are separate assemblies even in the short first-person frustum.
    const release = pose.bars ? pose.reach : 0, whip = pose.whip ? pose.reach : 0;
    for (const hand of hands) {
      hand.position.set(0, 0.125 * release + 0.23 * pose.hands, 0.06 * release);
      hand.scale.x = 1 - 0.12 * pose.hands;
    }
    handle.visible = line.visible = !!(r.tow && hitch);
    if (handle.visible) hands[0].position.set(0.072 - wide * 0.089, 0.106 - 0.072 * wide, -0.16 + 0.105 * wide);
    frame.rotation.y = pose.whip;
    bars.rotation.y = pose.bars;
    swing.visible = !!pose.kick;
    if (pose.kick) {
      swing.position.set(0.36, -0.32 + 0.05 * wide, -0.4);
      foot.update(0, pose);
    }
    stem.rotation.y = -r.steer * (r.air ? 0.31 : 0.132) - Math.sin(pose.whip) * 0.22 - 0.6 * pose.kick;
    rig.rotation.z = -r.lean * 0.15 - r.steer * 0.045 + pose.table * 1.18;
    rig.rotation.x = lift * 0.42 - pose.extend * 0.4 - pose.kick * 0.31;
    rig.position.set(0.23 * pose.kick, -0.21 * pose.table - 0.12 * pose.extend - 0.34 * pose.kick - wide * 0.12 * pose.reach,
      -0.12 * pose.reach - 0.25 * pose.extend - 0.18 * pose.table - 0.1 * pose.hands - 0.16 * whip - 0.48 * pose.kick);
    // The elbows stay outside the frustum as the bike turns underneath them.
    stem.updateWorldMatrix(true, true);
    if (handle.visible) {
      camera.updateMatrixWorld();
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      target.set(hitch.x, hitch.y, 0.995).unproject(camera);
      grip.set(...apex).applyMatrix4(handle.matrixWorld);
      fit(line, grip, target);
    }
    for (const { d, arm, elbow } of wrists) {
      grip.set(d * 0.384, 0.065, 0.088).applyMatrix4(hands[d < 0 ? 0 : 1].matrixWorld);
      fit(arm, grip, elbow);
    }
    pads.forEach((pad, i) => {
      pad.visible = aspect < 1 && !pose.kick && !pose.extend && !pose.whip;
      const side = i ? 1 : -1;
      const legY = 0.54 * Math.tan(camera.fov * Math.PI / 360);
      pad.position.set(side * 0.113, -legY * (0.44 + lift * 0.43) - 0.073 + side * 0.045 * Math.sin(r.s * 0.25), -0.54);
    });
    const travel = 0.078 * r.land + shake * 0.73 - smooth(0, 0.9, r.air) * 0.029;
    sliders.position.set(0, travel, travel * 0.711);
    rear.rotation.x = tyre.rotation.x = -r.s / 0.376;
    renderer.clearDepth();
    renderer.render(scene, camera);
  };
}
