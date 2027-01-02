// Hand-made review poses for the attire harness. Rotations are [x, y, z] radians from the T-pose, given for the left side.
const D = Math.PI / 180;
let E, Q, Q2;
function rot(fig, B, n, x = 0, y = 0, z = 0, order = 'ZYX') { E.set(x * D, y * D, z * D, order); Q.setFromEuler(E); Q.toArray(fig.pose.q, B[n] * 4); }
function both(fig, B, n, x, y, z, o) { rot(fig, B, n + 'L', x, y, z, o); rot(fig, B, n + 'R', x, -y, -z, o); }
function side(fig, B, n, s, x, y, z, o) { s === 'L' ? rot(fig, B, n + s, x, y, z, o) : rot(fig, B, n + s, x, -y, -z, o); }
function clear(fig, T) {
  E ||= new T.Euler(); Q ||= new T.Quaternion(); Q2 ||= new T.Quaternion();
  const q = fig.pose.q; q.fill(0); for (let i = 3; i < q.length; i += 4) q[i] = 1; fig.pose.hips.fill(0);
}
function hands(fig, B, c = 1) {
  for (const [f, k] of [['idx', 0.8], ['fing', 1], ['ring', 1.1], ['pinky', 1.2]]) { both(fig, B, f, 0, 0, -18 * c * k); both(fig, B, f + '2', 0, 0, -28 * c * k); both(fig, B, f + '3', 0, 0, -15 * c * k); }
  both(fig, B, 'thumb', 0, 10 * c, -10 * c);
}
// arm: down (from horizontal), fwd (swing forward), twist, elbow bend
function arm(fig, B, s, down = 76, fwd = 0, elbow = 12, twist = 0, out = 0) {
  side(fig, B, 'clav', s, 0, 0, -4 * (down / 80));
  // order YZX-like: first lower about z, then swing about x
  const g = s === 'L' ? 1 : -1;
  Q.setFromEuler(E.set(0, 0, -g * down * D)); Q2.setFromEuler(E.set(twist * D, 0, 0)); Q.multiply(Q2);
  Q2.setFromEuler(E.set(-fwd * D, 0, g * out * D, 'ZXY')); Q.premultiply(Q2); Q.toArray(fig.pose.q, B['ua' + s] * 4);
  side(fig, B, 'fa', s, 0, -elbow, 0);
}
function stand(fig, B) {
  arm(fig, B, 'L', 77, 2, 14, 10); arm(fig, B, 'R', 77, -2, 12, 10); hands(fig, B);
  both(fig, B, 'th', 0, 6, 2.5); both(fig, B, 'ft', 0, 0, -2.5);
}

export const POSES = {
  t(fig, t, T, B) { clear(fig, T); },
  a(fig, t, T, B) { clear(fig, T); both(fig, B, 'ua', 0, 0, -45); },
  idle(fig, t, T, B) { clear(fig, T); stand(fig, B); rot(fig, B, 'head', 2, 8, 0); side(fig, B, 'th', 'L', -4, 8, 4); side(fig, B, 'sh', 'L', 6, 0, 0); side(fig, B, 'ft', 'L', -2, 0, -4); },
  walk(fig, t, T, B) {
    clear(fig, T); hands(fig, B);
    const ph = t * 5.2 + 1.2, s = Math.sin(ph), c = Math.cos(ph);
    fig.root.position.z = t * 1.3;
    for (const [k, g] of [['L', 1], ['R', -1]]) {
      const sw = s * g, lift = Math.max(0, c * g);
      side(fig, B, 'th', k, -26 * sw - 6, 0, 1); side(fig, B, 'sh', k, 8 + 50 * lift * (0.6 + 0.4 * Math.max(0, -sw + 0.5)), 0, 0); side(fig, B, 'ft', k, -8 * sw + 10 * lift, 0, 0);
      arm(fig, B, k, 78, -24 * sw, 18 + 14 * Math.max(0, -sw), 10);
    }
    rot(fig, B, 'hips', 3, -6 * s, 0); rot(fig, B, 'chest', 2, 6 * s, 0); rot(fig, B, 'chest2', 0, 5 * s, 0);
    fig.pose.hips[1] = -0.02 + 0.015 * Math.cos(ph * 2);
  },
  run(fig, t, T, B) {
    clear(fig, T); hands(fig, B, 2.5);
    const ph = t * 9 + 1.0, s = Math.sin(ph), c = Math.cos(ph);
    fig.root.position.z = t * 4;
    for (const [k, g] of [['L', 1], ['R', -1]]) {
      const sw = s * g, lift = Math.max(0, c * g);
      side(fig, B, 'th', k, -42 * sw - 15, 0, 1); side(fig, B, 'sh', k, 25 + 85 * lift, 0, 0); side(fig, B, 'ft', k, 10, 0, 0);
      arm(fig, B, k, 76, -45 * sw, 85, 10);
    }
    rot(fig, B, 'hips', 10, -8 * s, 0); rot(fig, B, 'chest', 4, 10 * s, 0); rot(fig, B, 'chest2', 0, 8 * s, 0); rot(fig, B, 'head', -10, -8 * s, 0);
    fig.pose.hips[1] = -0.05 + 0.03 * Math.cos(ph * 2);
  },
  turn(fig, t, T, B) { clear(fig, T); stand(fig, B); fig.root.rotation.y = Math.sin(t * 4) * 1.2 * Math.max(0, 1 - t / 1.5) + t; rot(fig, B, 'head', 0, 30 * Math.sin(t * 5), 0); },
  reach(fig, t, T, B) {
    clear(fig, T); stand(fig, B);
    arm(fig, B, 'R', 10, 0, 25, 0, 20); arm(fig, B, 'L', 70, 75, 70, 20);
    rot(fig, B, 'chest', 0, 10, 4); rot(fig, B, 'head', -10, -20, 0);
  },
  stride(fig, t, T, B) {
    clear(fig, T); hands(fig, B, 2);
    side(fig, B, 'th', 'L', -55, 0, 6); side(fig, B, 'sh', 'L', 60, 0, 0); side(fig, B, 'ft', 'L', -5, 0, 0);
    side(fig, B, 'th', 'R', 22, 0, 6); side(fig, B, 'sh', 'R', 25, 0, 0); side(fig, B, 'ft', 'R', -20, 0, 0);
    arm(fig, B, 'R', 60, 60, 60, 20); arm(fig, B, 'L', 65, -30, 40, 10);
    rot(fig, B, 'spine', 8, -10, 0); rot(fig, B, 'chest2', 0, -10, 0); rot(fig, B, 'head', -5, 18, 0);
    fig.pose.hips[1] = -0.13;
  },
  sit(fig, t, T, B) {
    clear(fig, T); hands(fig, B);
    both(fig, B, 'th', -85, 0, 8, 'XZY'); both(fig, B, 'sh', 85, 0, 0);
    arm(fig, B, 'L', 75, 25, 55, 20); arm(fig, B, 'R', 75, 25, 55, 20);
    fig.pose.hips[1] = -0.45;
  },
  crouch(fig, t, T, B) {
    clear(fig, T); hands(fig, B);
    side(fig, B, 'th', 'L', -95, 0, 10); side(fig, B, 'sh', 'L', 100, 0, 0); side(fig, B, 'ft', 'L', -5, 0, 0);
    side(fig, B, 'th', 'R', -10, 0, 6); side(fig, B, 'sh', 'R', 105, 0, 0); side(fig, B, 'ft', 'R', 30, 0, 0);
    rot(fig, B, 'spine', 12, 0, 0); rot(fig, B, 'chest', 8, 0, 0); rot(fig, B, 'head', -15, 0, 0);
    arm(fig, B, 'L', 72, 50, 40, 10); arm(fig, B, 'R', 75, 20, 50, 10);
    fig.pose.hips[1] = -0.47;
  },
};
POSES.walk.settle = 100; POSES.run.settle = 80; POSES.turn.settle = 70; POSES.t.settle = 2; POSES.a.settle = 30;
