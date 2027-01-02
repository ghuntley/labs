// The black cat: a jointed procedural model. state 0 idle, 1 walk, 2 shiver.
import { THREE, mesh, std } from './core.js';

export function cat() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const fur = std(0x0b0b0c, 0.55), eye = new THREE.MeshBasicMaterial({ color: 0xc8d860 });
  const sph = new THREE.SphereGeometry(1, 16, 12);
  const blob = (p, x, y, z, sx, sy, sz, m = fur) => { const o = mesh(sph, m, x, y, z, p); o.scale.set(sx, sy, sz); o.castShadow = true; return o; };
  const joint = (p, x, y, z) => { const j = new THREE.Group(); j.position.set(x, y, z); p.add(j); return j; };
  body.position.y = 0.2;
  blob(body, 0, 0, 0, 0.062, 0.068, 0.17); blob(body, 0, 0.005, 0.11, 0.064, 0.075, 0.085); blob(body, 0, 0.008, -0.12, 0.066, 0.074, 0.085);
  const neck = joint(body, 0, 0.04, 0.16); blob(neck, 0, 0.02, 0.02, 0.042, 0.05, 0.05);
  const head = joint(neck, 0, 0.06, 0.06);
  blob(head, 0, 0, 0, 0.052, 0.046, 0.05); blob(head, 0, -0.016, 0.04, 0.026, 0.02, 0.024);
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.02, 0.045, 4), fur, s * 0.03, 0.05, -0.005, head); ear.rotation.z = -s * 0.3; ear.rotation.y = 0.78;
    blob(head, s * 0.021, 0.008, 0.043, 0.009, 0.007, 0.005, eye);
  }
  const legs = [];
  for (const [x, z, ph] of [[0.035, 0.12, 0], [-0.035, 0.12, Math.PI], [0.038, -0.13, Math.PI * 0.5], [-0.038, -0.13, Math.PI * 1.5]]) {
    const hip = joint(body, x, -0.02, z), back = z < 0;
    blob(hip, 0, -0.04, 0, 0.022, 0.06, back ? 0.036 : 0.026);
    const knee = joint(hip, 0, -0.09, 0); blob(knee, 0, -0.045, 0, 0.014, 0.055, 0.016); blob(knee, 0, -0.085, 0.008, 0.017, 0.012, 0.024);
    legs.push({ hip, knee, ph, back });
  }
  const tail = []; let t = joint(body, 0, 0.03, -0.19);
  for (let i = 0; i < 8; i++) { const r = 0.017 - i * 0.0012; blob(t, 0, 0, -0.02, r, r, 0.03); tail.push(t); t = joint(t, 0, 0, -0.038); }
  let time = 0, walk = 0, shake = 0, last = -1;
  root.userData.update = (dt, data, pr) => {
    const st = pr?.state ?? data?.state ?? 0;
    if (st === 1 && last === 0) { time = 0; walk = 1; shake = 0; }   // identical gait on every pass
    last = st; time += dt;
    const k = Math.min(1, dt * 10); walk += ((st === 1 ? 1 : 0) - walk) * k; shake += ((st === 2 ? 1 : 0) - shake) * k;
    const ph = time * 11;
    for (const l of legs) { const s = Math.sin(ph + l.ph); l.hip.rotation.x = s * 0.5 * walk; l.knee.rotation.x = (l.back ? -1 : 1) * Math.max(0, Math.cos(ph + l.ph)) * 0.6 * walk; }
    body.position.y = 0.2 + Math.abs(Math.sin(ph)) * 0.008 * walk;
    body.rotation.z = Math.sin(time * 55) * 0.22 * shake; head.rotation.z = Math.sin(time * 55 + 1) * 0.5 * shake;
    neck.rotation.x = 0.1 * walk + Math.sin(ph * 2) * 0.04 * walk - 0.15 * shake; head.rotation.y = Math.sin(time * 0.8) * 0.3 * (1 - walk) * (1 - shake);
    tail.forEach((j, i) => { j.rotation.x = (i < 3 ? 0.25 : 0.12) + (i > 5 ? -0.25 : 0); j.rotation.y = Math.sin(time * 3 - i * 0.6) * 0.12 + Math.sin(time * 40 - i) * 0.15 * shake; });
  };
  root.userData.update(0, {}, null);
  return root;
}
