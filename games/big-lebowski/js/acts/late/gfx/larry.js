// The footlight and its giant shadow, the breathing iron lung, and cars coming apart.
import { bag, rnd, Dents, Debris, crackTex, glow, keyLight, pinHead, puff, carLamps } from './common.js';
import { loadPoses } from './poses.js';

export default function (S, g) {
  const { THREE, lit, canvasTex } = S.kit, B = bag(S), id = g.sc.id;
  const dents = {}; let glass, trim, cracks, scuff, alarm = [], wind = 0, spot = null, tint = new THREE.Color(1, 0.85, 0.7), want = tint.clone();
  const headAt = [0.3 + Math.sin(-0.25) * 1.12, 1.02, -3.6 + Math.cos(-0.25) * 1.12];

  // The nearest point of the bodywork to a blow, so that marks sit on the surface.
  function onSkin(D, at) {
    const [x, y, z] = D.local(at); let best = 1e9, out = null;
    for (const P of D.parts) {
      const a = P.pos.array, n = P.nor.array;
      for (let i = 0; i < a.length; i += 3) {
        const d = (a[i] - x) ** 2 + (a[i + 1] - y) ** 2 + (a[i + 2] - z) ** 2;
        if (d < best && n[i] * at[0] + n[i + 1] * (at[1] - 0.3) + n[i + 2] * at[2] * 0.5 > 0) { best = d; out = [a[i], a[i + 1], a[i + 2], n[i], n[i + 1], n[i + 2], P.m]; }
      }
    }
    return out;
  }
  function mark(D, d) {
    const s = onSkin(D, d.at); if (!s) return;
    const glassy = d.kind === 'glass' || /glass|window|clear/.test(s[6] || '');
    const size = glassy ? 0.75 : 0.25 + d.k * 2.2;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), glassy ? cracks : scuff);
    const n = new THREE.Vector3(s[3], s[4], s[5]).normalize();
    m.position.set(s[0] + n.x * 0.025, s[1] + n.y * 0.025, s[2] + n.z * 0.025);
    m.lookAt(m.position.clone().add(n)); m.rotateZ(rnd(3)); m.renderOrder = 2;
    D.obj.add(m); B.own(m);
  }

  return {
    async load() {
      await loadPoses(S);
      if (id === 'recital') {
        spot = new THREE.SpotLight(0xffd8b0, 22, 14, 0.8, 0.6, 1.0);
        spot.position.set(-1.4, 0.75, -2.6); spot.target.position.set(0.3, 2.6, -6.1);
        if (S.v.q.shadow) { spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.002; spot.shadow.camera.near = 0.3; }
        B.add(spot); B.add(spot.target);
      }
      if (id === 'vette') {
        const n = S.v.q.mat > 1 ? 260 : 100;
        glass = new Debris(S, n, '#8fa4c0', 0.022); trim = new Debris(S, 60, '#5a1010', 0.04); B.add(glass.mesh); B.add(trim.mesh);
        const ct = B.own(crackTex(S));
        cracks = new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -4, side: THREE.DoubleSide });
        const st = canvasTex(128, 128, (c) => {
          const r = c.createRadialGradient(64, 64, 4, 64, 64, 60); r.addColorStop(0, 'rgba(10,8,8,.75)'); r.addColorStop(0.6, 'rgba(20,16,14,.4)'); r.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = r; c.fillRect(0, 0, 128, 128);
          c.strokeStyle = 'rgba(210,205,200,.8)'; for (let i = 0; i < 14; i++) { c.lineWidth = 1 + Math.random() * 2; const x = 30 + Math.random() * 60, y = 30 + Math.random() * 60; c.beginPath(); c.moveTo(x, y); c.lineTo(x + rnd(30), y + rnd(12)); c.stroke(); }
        });
        scuff = lit('#ffffff', { map: st, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.8 });
        for (const [x, z] of [[0.7, 2.3], [-0.7, 2.3], [0.7, -2.32], [-0.7, -2.32]]) { const s = B.add(glow('#ff9a20', 0.28, 0.5)); s.visible = false; s.userData.at = [x, 0.6, z]; alarm.push(s); }
      }
    },
    cue(name, d) {
      if (name === 'blow') {
        const c = g.props[d.id], out = [d.p[0] - c.x, 0.5, d.p[2] - c.z];
        if (d.kind === 'glass' || d.kind === 'light') glass.burst(d.p, 30 + d.q * 30, { speed: 2.5, up: 3, dir: out, life: 20 });
        else { trim.burst(d.p, 3 + d.q * 5, { speed: 2, up: 3, dir: out, life: 20 }); for (let i = 0; i < 4; i++) puff(S, d.p, [rnd(0.6), 0.4, rnd(0.6)], { s: 0.2, s2: 0.8, a: 0.2, life: 1.2 }); }
      }
      if (name === 'figure') want.set({ left: '#90a8ff', right: '#ffb080', up: '#ffe0b0', down: '#ff8080' }[d]);
      if (name === 'wind') wind = 3;
    },
    update(dt) {
      if (spot) {
        const m = g.cast.marty; tint.lerp(want, Math.min(1, dt * 2)); spot.color.copy(tint);
        spot.target.position.x += (m.x * 1.3 - spot.target.position.x) * Math.min(1, dt * 2);
        if (wind > 0) { wind -= dt; for (let i = 0; i < 2; i++) puff(S, [-3, 0.8 + Math.random() * 2.5, -4.5 + rnd(1)], [4 + Math.random() * 2, rnd(0.5), rnd(0.5)], { c: [0.9, 0.5, 0.2], s: 0.06, s2: 0.06, a: 1, life: 1.6, drag: 0.1, spin: 8, amb: 0.8 }); }
      }
      if (id === 'house') {
        const b = S.obj('bellows'); if (b) b.scale.z = 0.7 + 0.5 * (0.5 + 0.5 * Math.sin(g.time * 1.7));
        pinHead(S, 'digby', headAt);
      }
      if (id === 'vette' || id === 'street') { carLamps(S, 'vette', false); carLamps(S, 'car', !g.vars.parked); }
      if (id === 'vette') {
        for (const k in g.vars.dents || {}) {
          const o = S.obj(k); if (!o) continue;
          const D = dents[k] ||= new Dents(o); if (!D.ok) { delete dents[k]; continue; }
          const L = g.vars.dents[k]; while (D.done < L.length) { const d = L[D.done++]; D.hit(d); mark(D, d); }
        }
        glass.update(dt); trim.update(dt);
        const on = (g.vars.dents?.vette?.length || 0) > 1 && Math.sin(g.time * 7) > 0;
        for (const s of alarm) { s.visible = on; if (on) s.position.set(...g.up('vette', ...s.userData.at)); }
      }
    },
    after() { keyLight(S, g); },
    dispose() { for (const k in dents) dents[k].dispose(); spot?.shadow?.map?.dispose(); spot?.dispose(); B.free(); },
  };
}
