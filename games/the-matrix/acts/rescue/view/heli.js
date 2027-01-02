// Shared model `b212`. Steered through prop.data:
//   rotor 0..1, gun 0|1, spin 0..1, fire 0|1, heat 0..1, gunYaw, gunPitch, damage 0..1, brass 0|1
import { THREE, load, take, own, group, canvasTex, cached, rng, glow, Puffs, Chips, damp, bareFx, roughOf, setRough } from './kit.js';
import { B212 as K } from '../layout.js';

const cockpit = () => cached('heli-gauges', () => {
  let gauges;
  const r = rng(212);
  gauges = canvasTex(1024, 1024, x => {
    x.fillStyle = '#0c0e0f'; x.fillRect(0, 0, 1024, 1024);
    const dial = (cx, cy, R, kind) => {
      x.fillStyle = '#050606'; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); x.strokeStyle = '#555'; x.lineWidth = 4; x.stroke();
      if (kind === 1) { x.save(); x.beginPath(); x.arc(cx, cy, R - 4, 0, 7); x.clip(); x.fillStyle = '#3a6a90'; x.fillRect(cx - R, cy - R, R * 2, R); x.fillStyle = '#5a4028'; x.fillRect(cx - R, cy, R * 2, R); x.fillStyle = '#fff'; x.fillRect(cx - R, cy - 2, R * 2, 4); x.fillStyle = '#f0a020'; x.fillRect(cx - R * 0.5, cy - 3, R, 6); x.restore(); return; }
      x.strokeStyle = '#d8dcd8'; x.lineWidth = 2;
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; x.beginPath(); x.moveTo(cx + Math.cos(a) * R * 0.75, cy + Math.sin(a) * R * 0.75); x.lineTo(cx + Math.cos(a) * R * 0.9, cy + Math.sin(a) * R * 0.9); x.stroke(); }
      if (kind === 2) { x.strokeStyle = '#30c050'; x.lineWidth = 5; x.beginPath(); x.arc(cx, cy, R * 0.8, 2, 4); x.stroke(); x.strokeStyle = '#e03020'; x.beginPath(); x.arc(cx, cy, R * 0.8, 4, 4.4); x.stroke(); }
      const a = r() * 6.28; x.strokeStyle = '#fff'; x.lineWidth = 4; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * R * 0.7, cy + Math.sin(a) * R * 0.7); x.stroke();
    };
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) dial(70 + i * 124, 95 + j * 160, 56, i === 1 && j === 0 ? 1 : (i + j) % 3 === 0 ? 2 : 0);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) dial(600 + i * 168, 80 + j * 130, 54, 2);
    for (let i = 0; i < 12; i++) { x.fillStyle = i % 5 === 0 ? '#e0a020' : i % 7 === 3 ? '#30c050' : '#2a2a20'; x.fillRect(540 + (i % 6) * 78, 420 + Math.floor(i / 6) * 40, 66, 28); }
    for (let j = 0; j < 8; j++) {
      x.fillStyle = '#1c2022'; x.fillRect(20, 525 + j * 62, 472, 54);
      for (let i = 0; i < 6; i++) { if ((i + j) % 3 === 0) { x.fillStyle = '#40e080'; x.fillRect(40 + i * 75, 540 + j * 62, 50, 22); } else { x.fillStyle = r() < 0.5 ? '#888' : '#444'; x.beginPath(); x.arc(65 + i * 75, 552 + j * 62, 14, 0, 7); x.fill(); } }
    }
    for (let i = 0; i < 24; i++) { x.fillStyle = ['#e03020', '#e0a020', '#30c050', '#302820', '#302820'][Math.floor(r() * 5)]; x.fillRect(530 + (i % 6) * 80, 540 + Math.floor(i / 6) * 115, 68, 90); }
  });
  gauges.flipY = false; return gauges;
});
const blur = () => cached('heli-blur', () => canvasTex(256, 256, x => {
    x.translate(128, 128);
    const g = x.createRadialGradient(0, 0, 8, 0, 0, 128); g.addColorStop(0, 'rgba(40,44,46,0.3)'); g.addColorStop(0.15, 'rgba(40,44,46,0.1)'); g.addColorStop(0.9, 'rgba(40,44,46,0.08)'); g.addColorStop(1, 'rgba(40,44,46,0)');
    x.fillStyle = g; x.fillRect(-128, -128, 256, 256);
    for (let k = 0; k < 2; k++) for (let i = 0; i < 60; i++) {
      x.save(); x.rotate(k * Math.PI + i * 0.03); x.fillStyle = `rgba(30,34,36,${0.16 * (1 - i / 60) ** 2})`; x.fillRect(10, -4, 112, 8); x.restore();
    }
    x.strokeStyle = 'rgba(120,110,70,0.08)'; x.lineWidth = 6; x.beginPath(); x.arc(0, 0, 122, 0, 7); x.stroke();
  }));
function disc(R) {
  const g = new THREE.CircleGeometry(R, 40); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: blur(), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 }));
  m.renderOrder = 3; m.userData.noAO = true; return m;
}

export async function b212(V, params = {}) {
  const R = V.R, M = await load(R, 'heli'), r = rng(77);
  const root = new THREE.Group(); root.name = 'b212'; root.userData.character = false;   // lit as scenery even with a crew aboard
  root.userData.contact = false;   // too large to ground as a prop
  const body = take(M, 'body'); root.add(body);
  body.traverse(o => { if (o.isMesh && o.material.name.startsWith('tx_screens')) { o.material.map = cockpit(); o.material.needsUpdate = true; } });

  const rotor = group(take(M, 'rotor')); rotor.position.y = K.rotorY; root.add(rotor);
  const blades = rotor.children[0]; blades.rotation.y = 0.6;
  const rdisc = disc(K.rotorR); rotor.add(rdisc);
  const trotor = group(take(M, 'trotor')); trotor.position.fromArray(K.tailRotor); root.add(trotor);
  const tdisc = disc(1.3); tdisc.rotation.z = Math.PI / 2; trotor.add(tdisc);

  // door gun
  const gun = group(take(M, 'mount')); root.add(gun);
  const yaw = group(take(M, 'yoke')); yaw.position.fromArray(K.gun); gun.add(yaw);
  const pitch = group(take(M, 'gunbody')); yaw.add(pitch);
  const barrels = take(M, 'barrels'); pitch.add(barrels);
  const hotMats = own(barrels);
  // Seen from inches away, polished steel would mirror every muzzle flash.
  for (const m of hotMats) if (m.color) { m.color.multiplyScalar(0.6); m.metalness = Math.min(m.metalness, 0.5); setRough(m, Math.max(roughOf(m), 0.55)); }
  const flash = glow(0xffb050, 0.2, 1.2, 'star'); flash.position.z = K.muzzle + 0.08; flash.visible = false; pitch.add(flash);
  const flash2 = glow(0xff9030, 1.2, 0.8); flash2.position.z = K.muzzle + 0.2; flash2.visible = false; pitch.add(flash2);
  let flashLight = null;
  if (R.q.lights > 4 && params.id === 'heli') { flashLight = new THREE.PointLight(0xffa050, 0, 9, 2); flashLight.position.set(K.gun[0] - 3.2, K.gun[1] + 0.3, K.gun[2]); root.add(flashLight); }

  const beacon = glow(0xff2010, 1.4, 2); beacon.position.set(0, 3.9, -8.7); root.add(beacon);
  const beacon2 = glow(0xff2010, 1.2, 2); beacon2.position.set(0, 0.3, 1.2); root.add(beacon2);

  // world-space effects ride in an untransformed sibling
  const fx = new THREE.Group(); fx.matrixAutoUpdate = false; root.add(fx);
  const inv = new THREE.Matrix4(), v = new THREE.Vector3();
  const W = p => v.fromArray(p).applyMatrix4(root.matrixWorld).toArray();
  const real = !bareFx(V);
  const smoke = new Puffs(Math.round(160 * Math.max(0.4, R.q.particles)), { drag: 1.2, grav: -2.5, gain: 2 });
  const fire = new Puffs(60, { add: true, drag: 2, grav: -2 });
  const cg = new THREE.CylinderGeometry(0.012, 0.012, 0.07, 6);
  const brass = new Chips(cg, new THREE.MeshStandardMaterial({ color: 0xd8a848, metalness: 1, roughness: 0.3, emissive: 0x302008 }), 300, { floor: -1e4 });
  fx.add(smoke.mesh, fire.mesh, brass.mesh);
  const tailFire = glow(0xff6020, 3, 2); tailFire.position.fromArray(K.tail); tailFire.visible = false; root.add(tailFire);
  const flame = new THREE.Color(3, 1.2, 0.3);

  let heat = 0, spun = false, t = r() * 10, rot = 0, spin = 0, gy = 0, gp = 0, acc = 0, bacc = 0, d = {};
  const apply = (data, pr) => {
    d = data || {};
    rot = d.rotor ?? (pr?.state ?? params.state ?? 0); spin = d.spin || 0; gy = d.gunYaw || 0; gp = d.gunPitch || 0;
    gun.visible = !!d.gun; smoke.clear(); fire.clear(); brass.clear();
  };
  apply(params.data || params, params);
  root.userData.set = data => apply(data, params);
  root.userData.update = (dt, data, pr) => {
    d = data || d; t += dt;
    const want = d.rotor ?? pr?.state ?? 0;
    rot = want === 0 && d.damage ? 0 : damp(rot, want, 1.5, dt); if (Math.abs(rot - want) > 0.9 && !spun) rot = want; spun = true;
    blades.rotation.y += dt * rot * 34;
    const bl = THREE.MathUtils.smoothstep(rot, 0.35, 0.8);
    rdisc.material.opacity = bl; rdisc.visible = bl > 0.01; rdisc.rotation.y += dt * 3;
    blades.visible = bl < 0.9;
    const dmg = d.damage || 0;
    trotor.children[0].rotation.x += dt * rot * (dmg ? 6 : 60);
    tdisc.material.opacity = dmg ? 0 : bl; tdisc.visible = !dmg && bl > 0.01;
    const on = rot > 0.05 && (t % 1.2) < 0.15; beacon.visible = beacon2.visible = on;

    gun.visible = !!d.gun;
    if (gun.visible) {
      spin = damp(spin, d.spin || 0, 12, dt); barrels.rotation.z += spin * dt * 40;
      gy = damp(gy, d.gunYaw || 0, 25, dt); gp = damp(gp, d.gunPitch || 0, 25, dt);
      yaw.rotation.y = -Math.PI / 2 + gy; pitch.rotation.x = -gp;
      const f = !!d.fire;
      pitch.position.z = f ? (r() - 0.5) * 0.012 : 0;
      flash.visible = f && r() < 0.7; flash2.visible = f && !real;
      if (f) { flash.material.rotation = r() * 6; flash.scale.setScalar(0.14 + r() * 0.12); }
      if (flashLight) flashLight.intensity = f ? 0.4 + r() * 0.6 : 0;
      heat = damp(heat, d.heat || 0, d.heat ? 10 : 0.8, dt); const h = Math.max(0, heat - 0.55) / 0.45;
      for (const m of hotMats) m.emissive?.setRGB(h * h * 0.02, h * h * 0.004, 0);
    }

    tailFire.visible = dmg > 0;
    if (!root.visible) return;
    root.updateMatrixWorld(true); fx.matrix.copy(inv.copy(root.matrixWorld).invert()); fx.matrixWorldNeedsUpdate = true;
    if (dmg > 0 && dt > 0) {
      tailFire.scale.setScalar(2 + r() * 1.5);
      acc += dt * 30 * dmg;
      const p = W(K.tail);
      while (acc >= 1) { acc--; smoke.add([p[0] + r() - 0.5, p[1] + r() - 0.5, p[2] + r() - 0.5], [(r() - 0.5) * 2, 1 + r(), (r() - 0.5) * 2], 3.5 + r() * 1.5, 2, 9 + r() * 4, 0x141414, 0.8); if (r() < 0.6) fire.add(p, [(r() - 0.5) * 2, r() * 2, (r() - 0.5) * 2], 0.3, 1.8, 0.6, flame, 0.9); }
    }
    const rate = d.brass ? 140 : d.fire ? 25 : 0;
    if (rate && dt > 0) {
      bacc += dt * rate; const p = W([K.gun[0] - 0.1, K.gun[1] - 0.2, K.gun[2]]);
      while (bacc >= 1) { bacc--; const s = d.brass ? 2.6 : 1.3, sp = d.brass ? 3 : 0.3; brass.add([p[0] + (r() - 0.5) * sp, p[1] - (d.brass ? r() * 16 : 0), p[2] + (r() - 0.5) * sp], [(r() - 0.5) * 2.5, -r() * 6, (r() - 0.5) * 2.5], s, { floor: p[1] - 60 }); }
    }
    smoke.update(dt); fire.update(dt); brass.update(dt);
  };
  root.userData.parts = { rotor, gun, yaw, pitch };
  return root;
}
