// Cinematic cameras for the title backdrop and the trailer.
import * as THREE from './gfx/three.js';

const v = () => new THREE.Vector3();
const P = v(), F = v(), U = v(), R = v(), A = v(), B = v();

export function frame(g) {
  const p = g.p; P.set(p.pos.x, p.pos.y, p.pos.z); F.set(p.f.x, p.f.y, p.f.z); U.set(p.u.x, p.u.y, p.u.z); R.set(p.r.x, p.r.y, p.r.z);
  return { P, F, U, R };
}

// Each shot places the camera given game, time in shot and a scratch state.
export const SHOTS = {
  // slow orbit around the hero ship
  orbit(cam, g, t, s, o = {}) {
    frame(g); const a = (o.a0 ?? 2.4) + t * (o.spin ?? 0.12), d = o.d ?? 26;
    if (!s.f) { s.f = F.clone(); }
    s.f.lerp(F, 1 - Math.exp(-1.5 * (s.dt || 0.016))).normalize();
    A.set(-s.f.z, 0, s.f.x).normalize();
    cam.position.copy(P).addScaledVector(s.f, Math.cos(a) * d).addScaledVector(A, Math.sin(a) * d); cam.position.y += o.h ?? 5;
    cam.up.set(0, 1, 0); B.copy(P); if (o.shift) { cam.lookAt(B); cam.rotateY(o.shift); } else cam.lookAt(B);
    cam.fov = o.fov ?? 45;
  },
  // rigid mount relative to the ship
  mount(cam, g, t, s, o = {}) {
    frame(g);
    if (!s.f) { s.f = F.clone(); s.u = U.clone(); }
    const k = 1 - Math.exp(-(o.k ?? 4) * (s.dt || 0.016)); s.f.lerp(F, k).normalize(); s.u.lerp(U, k).normalize();
    A.crossVectors(s.f, s.u).normalize();
    const L = (a, b) => a + (b - a) * Math.min(1, t / (o.dur ?? 4));
    const c0 = o.from, c1 = o.to || o.from, l0 = o.look || [0, 0, 30], l1 = o.look2 || l0;
    cam.position.copy(P).addScaledVector(A, L(c0[0], c1[0])).addScaledVector(s.u, L(c0[1], c1[1])).addScaledVector(s.f, L(c0[2], c1[2]));
    B.copy(P).addScaledVector(A, L(l0[0], l1[0])).addScaledVector(s.u, L(l0[1], l1[1])).addScaledVector(s.f, L(l0[2], l1[2]));
    cam.up.copy(s.u).lerp(B2.set(0, 1, 0), o.level ?? 0.5).normalize(); cam.lookAt(B); if (o.roll) cam.rotateZ(o.roll);
    cam.fov = L(o.fov ?? 50, o.fov2 ?? o.fov ?? 50);
  },
  // fixed in the world, tracking the ship or a point
  fixed(cam, g, t, s, o = {}) {
    frame(g);
    const k = Math.min(1, t / (o.dur ?? 4));
    cam.position.set(...o.from); if (o.to) cam.position.lerp(A.set(...o.to), k);
    if (o.look) { B.set(...o.look); if (o.look2) B.lerp(A.set(...o.look2), k); } else B.copy(P);
    cam.up.set(0, 1, 0); cam.lookAt(B); if (o.roll) cam.rotateZ(o.roll);
    cam.fov = (o.fov ?? 50) + ((o.fov2 ?? o.fov ?? 50) - (o.fov ?? 50)) * k;
  },
  // chase an enemy
  follow(cam, g, t, s, o = {}) {
    const e = g.targets.get(o.id) || s.e; if (!e) return SHOTS.orbit(cam, g, t, s);
    s.e = { x: e.x, y: e.y, z: e.z, dx: e.dx, dy: e.dy, dz: e.dz };
    if (!g.targets.has(o.id)) { s.e.x += e.dx * 60 * s.dt; s.e.y += e.dy * 60 * s.dt; s.e.z += e.dz * 60 * s.dt; }
    const q = s.e; if (!s.f) s.f = new THREE.Vector3(q.dx, q.dy, q.dz);
    s.f.lerp(A.set(q.dx, q.dy, q.dz), 1 - Math.exp(-3 * s.dt)).normalize();
    A.set(-s.f.z, 0, s.f.x).normalize();
    const c = o.from || [10, 4, -22];
    cam.position.set(q.x, q.y, q.z).addScaledVector(A, c[0]).addScaledVector(s.f, c[2]); cam.position.y += c[1];
    cam.up.set(0, 1, 0); cam.lookAt(B.set(q.x, q.y, q.z).addScaledVector(s.f, o.ahead ?? 10)); cam.fov = o.fov ?? 50;
  },
};
const B2 = v();

export function shot(name, o) {
  const s = { t: 0 };
  return (cam, dt, view) => { s.dt = dt; s.t += dt; SHOTS[name](cam, view.game, s.t, s, o); };
}
