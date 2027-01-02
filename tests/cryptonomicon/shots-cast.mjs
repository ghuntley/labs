// Fixed comparison shots of the cast: acting, staging, crowds, faces and clothing.
//   LIST=tests/cryptonomicon/shots-cast.mjs node tests/cryptonomicon/shots.mjs
// Camera functions run in the page, so each one stands alone.

// The whole conversation from the side, as a wide establishing shot.
const group = (T) => {
  const { G, W, X } = T, ex = G.ex, p = ex.p, V = (x, y, z) => new X.THREE.Vector3(x, y, z);
  T.skip(1.2);
  const all = [ex.me, ...[...ex.cast.values()].filter(a => Math.hypot(a.x - p.x, a.z - p.z) < 5)];
  const c = V(0, 0, 0); for (const a of all) c.add(V(a.x, a.y, a.z)); c.divideScalar(all.length); c.y += 1.1;
  let r = 0.8; for (const a of all) r = Math.max(r, Math.hypot(a.x - c.x, a.z - c.z));
  const o = ex.speaker && ex.speaker !== ex.me ? ex.speaker : all[1] || ex.cur, ax = Math.atan2(o.x - p.x, o.z - p.z), want = Math.max(4.2, r * 2.6 + 2);
  let best = null;
  for (const off of [1.4, -1.4, 1.9, -1.9, 1.0, -1.0, 2.4, -2.4, 0.5, -0.5]) {
    const a = ax + Math.PI + off, d = V(Math.sin(a), 0.18, Math.cos(a)).normalize(), k = W.reach(c, d, want, true);
    if (!best || k > best.k + 0.4) best = { d, k };
  }
  const f = c.clone().addScaledVector(best.d, best.k);
  return { from: f.toArray(), at: c.toArray(), fov: 45 };
};
// Head to knee of whoever is speaking.
const body = (T) => {
  const ex = T.G.ex; T.skip(0.6);
  const a = ex.speaker || ex.cur.actor, ang = a.yaw + 0.5, d = 3.2;
  return { from: [a.x + Math.sin(ang) * d, a.y + 1.4, a.z + Math.cos(ang) * d], at: [a.x, a.y + 1.15, a.z], fov: 30, hide: a !== ex.me };
};
// A portrait of one lead in daylight, holding still. `face` fixes an expression.
const portrait = (name, era, { d = 0.8, ang = 0.4, fov = 24, dy = -0.02, face = {} } = {}) => `async (T) => {
  const sp = T.W.set.spawn, a = await T.actor(${JSON.stringify(name)}, sp.x, sp.z - 6, 0, ${era});
  a.idle = 'idle'; a.t = 1; a.portrait = true; a.face.nextBlink = 99; a.face.nextSac = 99; a.face.sx = a.face.sy = 0;
  T.skip(0.5); a.face.update = () => a.face.pose(${JSON.stringify(face)}); a.face.gx = a.face.gy = 0; a.face.pose(${JSON.stringify(face)});
  T.W.fov = T.W.cam.fov = ${fov}; T.W.cam.updateProjectionMatrix();
  const e = a.eyes(), f = a.bones[5].getWorldDirection(new T.X.THREE.Vector3()), g = Math.atan2(f.x, f.z) + ${ang}, d = ${d};
  return { from: [e.x + Math.sin(g) * d, e.y + 0.01, e.z + Math.cos(g) * d], at: [e.x, e.y + ${dy}, e.z], fov: ${fov}, dof: 0.5, focus: d };
}`;
const DAY = era => ({ set: 'estate', v: { look: 'day' }, era });

export const SHOTS = [
  ['01-bobby', DAY(40), null, 0, portrait('Bobby Shaftoe', 40)],
  ['02-randy', DAY(90), null, 0, portrait('Randy Waterhouse', 90)],
  ['03-glory', DAY(40), null, 0, portrait('Glory', 40, { d: 1.1, dy: -0.07 })],
  ['04-amy', DAY(90), null, 0, portrait('Amy Shaftoe', 90, { ang: 0.9 })],
  ['05-eyes', DAY(40), null, 0, portrait('Lawrence Waterhouse', 40, { d: 0.4, ang: 0.25, fov: 13, dy: -0.005 })],
  ['06-smile', DAY(40), null, 0, portrait('Mary cCmndhd', 40, { face: { smile: 0.8, aa: 0.35, browUp: 0.3 } })],
  ['07-avi', { ch: 10, step: 0, talk: true }, 2, 1],
  ['08-root', { ch: 9, step: 2, talk: true }, 0, 1],
  ['09-angry', { ch: 3, step: 6, talk: true }, 2, 0, String(body)],
  ['10-excited', { ch: 1, step: 4, talk: true }, 1, 0, String(body)],
  ['11-sad', { ch: 16, step: 7, talk: true }, 2, 0, String(body)],
  ['12-pines', { ch: 1, step: 6, talk: true }, 2, 0, String(group)],
  ['13-conference', { ch: 36, step: 0, talk: true }, 2, 0, String(group)],
  ['14-interview', { ch: 84, step: 0, talk: true }, 1, 0, String(group)],
  ['15-bar', { ch: 6, step: 3, talk: true }, 1, 0, String(group)],
  ['16-shanghai', { ch: 0, step: 0 }],
];
