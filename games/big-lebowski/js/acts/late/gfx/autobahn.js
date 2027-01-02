// Records flipping in the rack; cones and passing traffic on the boulevard.
import { bag, rnd, unseen } from './common.js';
import { loadPoses } from './poses.js';
import { RECORDS, record } from '../art.js';

export default function (S, g) {
  const { THREE, lit, mesh, card, propMesh, carMesh } = S.kit, B = bag(S);
  let rack = null, sleeves = [], traffic = [], mirror = null;
  return {
    async load() {
      if (g.sc.id === 'doctor') await loadPoses(S);
      const crate = g.props.crate;
      if (crate) {
        rack = B.add(new THREE.Group()); rack.position.set(crate.x, crate.y, crate.z); rack.rotation.y = crate.ry; rack.visible = false;
        const chrome = lit('#c8c8c8', { metalness: 1, roughness: 0.25 }), wood = lit('#2a2420', { roughness: 0.5 });
        rack.add(mesh(new THREE.BoxGeometry(0.5, 0.04, 0.8), wood, 0.22, 0.58, 0), mesh(new THREE.BoxGeometry(0.4, 0.6, 0.6), wood, 0.22, 0.28, 0));
        for (const x of [-0.03, 0.47]) { rack.add(mesh(new THREE.BoxGeometry(0.02, 0.02, 0.8), chrome, x, 0.75, 0)); for (const z of [-0.4, 0.4]) rack.add(mesh(new THREE.BoxGeometry(0.02, 0.18, 0.02), chrome, x, 0.67, z)); }
        RECORDS.forEach((r, i) => {
          const piv = new THREE.Group(); piv.position.set(0.22, 0.6, 0.3 - i * 0.05);
          const face = card(0.32, 0.32, (c, w, h) => { const k = document.createElement('canvas'); k.width = 480; k.height = 320; record(i)(k.getContext('2d'), 480, 320); const s = i === RECORDS.length - 1 ? 320 : 304; c.drawImage(k, 240 - s / 2, 160 - s / 2, s, s, 0, 0, w, h); }, { px: 256, side: THREE.FrontSide });
          face.position.set(0, 0.16, 0.004);
          const back = mesh(new THREE.BoxGeometry(0.32, 0.32, 0.006), lit(r[2], { roughness: 0.5 }), 0, 0.16, 0);
          piv.add(face, back); rack.add(piv); sleeves.push({ piv, a: -0.25 });
        });
      }
      if (g.props.car) {
        // the surround of a rear-view mirror, laid over the backward glance
        const t = S.kit.canvasTex(512, 288, (c, w, h) => {
          const path = (m) => { c.beginPath(); c.roundRect ? c.roundRect(m, m * 1.4, w - 2 * m, h - 2.8 * m, 60) : c.rect(m, m, w - 2 * m, h - 2 * m); };
          c.fillStyle = 'rgba(12,10,10,.93)'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'destination-out'; path(26); c.fill(); c.globalCompositeOperation = 'source-over';
          c.strokeStyle = '#1c1a1a'; c.lineWidth = 14; path(26); c.stroke(); c.strokeStyle = 'rgba(200,200,200,.5)'; c.lineWidth = 2; path(19); c.stroke();
        });
        mirror = B.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: t } }, transparent: true, depthTest: false, depthWrite: false,
          vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ gl_FragColor = texture2D(t, v); }' })));
        mirror.frustumCulled = false; mirror.renderOrder = 50; mirror.visible = false;
        ['taxi', 'sedan', 'wvan', 'sedan2'].forEach((m, i) => { const c = carMesh(m); c.visible = false; B.add(c); traffic.push({ c, x: i % 2 ? 150 : -150, z: (i < 2 ? 150 : -60) + (i % 2 ? -2.5 : 2.5), d: i % 2 ? -1 : 1, on: false }); });
      }
    },
    build: {
      cones() {
        const grp = new THREE.Group(), list = [];
        for (let i = 0; i < 5; i++) { const c = propMesh('late_cone'); const x = (i - 2) * 0.6, z = Math.abs(i - 2) * 0.7; c.position.set(x, 0, z); grp.add(c); list.push({ c, v: [x * 3 + rnd(2), 4 + Math.random() * 3, 8 + Math.random() * 6], w: rnd(12) }); }
        grp.userData.update = (dt, p) => {
          if (!p.data.hit) return;
          for (const q of list) { if (q.done) continue; q.v[1] -= 12 * dt; q.c.position.x += q.v[0] * dt; q.c.position.y += q.v[1] * dt; q.c.position.z += q.v[2] * dt; q.c.rotation.x += q.w * dt; q.c.rotation.z += q.w * 0.5 * dt; if (q.c.position.y < 0) { q.c.position.y = 0.1; q.c.rotation.set(1.5, q.w, 0); q.done = true; } }
        };
        return grp;
      },
    },
    update(dt) {
      if (rack) {
        const on = g.vars.flip != null; rack.visible = on;
        const c = S.obj('crate'); if (c) c.visible = !on;
        g.vars.unseen = on ? ['me'] : null;
        if (on) sleeves.forEach((s, i) => { s.a += ((i < g.vars.flip ? 0.95 : -0.3) - s.a) * Math.min(1, dt * 14); s.piv.rotation.x = s.a; });
      }
      const car = g.props.car;
      if (mirror) mirror.visible = !!g.vars.mirror;
      for (const t of traffic) {
        if (!t.on && g.vars.traffic && car.z - t.z < 130 && car.z - t.z > 100) { t.on = true; t.x = -t.d * (t.d > 0 ? 22 : 34); }
        if (t.on) { t.x += t.d * (car.z - t.z < 45 && Math.abs(t.x) < 14 ? 30 : 14) * dt; t.c.visible = Math.abs(t.x) < 160; t.c.position.set(t.x, 0, t.z); t.c.rotation.y = t.d * Math.PI / 2; }
      }
    },
    after() { unseen(S, g); },
    dispose() { B.free(); },
  };
}
