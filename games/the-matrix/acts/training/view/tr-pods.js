import { stage, THREE, TX, instances, lightning, pool, membrane } from './kit.js';

const towerTex = () => TX.once('tower', () => TX.canvas(512, 512, (x, w, h) => {
  const r = TX.rng(3); x.fillStyle = '#061012'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(70,140,150,${r() * 0.3})`; x.fillRect(r() * w, r() * h, 1 + r() * 5, 10 + r() * 60); }
  for (let row = 0; row < 8; row++) {
    const cy = row * 64 + 36;
    x.fillStyle = '#0e2226'; x.fillRect(0, cy - 30, w, 8); x.fillStyle = 'rgba(120,200,210,.25)'; x.fillRect(0, cy - 30, w, 2);
    for (let i = 0; i < 32; i++) {
      const cx = i * 16 + 8 + (row % 2) * 8;
      x.strokeStyle = 'rgba(60,120,130,.5)'; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy - 4, 8, Math.PI, 0); x.stroke();
      const g = x.createRadialGradient(cx, cy, 1, cx, cy, 11); x.globalAlpha = 0.45 + r() * 0.55; g.addColorStop(0, '#ffa0a8'); g.addColorStop(0.45, '#c02848'); g.addColorStop(1, 'rgba(120,20,40,0)');
      x.fillStyle = g; x.beginPath(); x.ellipse(cx, cy, 8, 13, 0, 0, 7); x.fill(); x.globalAlpha = 1;
      if (i % 2) { x.fillStyle = 'rgba(200,240,255,.9)'; x.beginPath(); x.arc(cx + 8, cy - 16, 1.8, 0, 7); x.fill(); }
    }
  }
}, { repeat: true }));

function cable(S, r, n = 16) {
  const geo = S.keep(new THREE.CylinderGeometry(r, r, 1, 6, n, true)), base = geo.attributes.position.array.slice();
  const m = new THREE.Mesh(geo, TX.once('hosem', () => new THREE.MeshStandardMaterial({ color: 0x0e1213, roughness: 0.35, metalness: 0.3 }))); m.frustumCulled = false; S.root.add(m);
  m.userData.set = (a, b, sag = 0.2) => {
    const P = geo.attributes.position.array;
    for (let i = 0; i < P.length; i += 3) { const u = base[i + 1] + 0.5, w = 4 * u * (1 - u); P[i] = a[0] + (b[0] - a[0]) * u + base[i]; P[i + 1] = a[1] + (b[1] - a[1]) * u - sag * w + base[i + 2]; P[i + 2] = a[2] + (b[2] - a[2]) * u + base[i + 2] * 0.7; }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  };
  return m;
}

export async function build(ctx) {
  const tt = towerTex(); tt.repeat.set(2, 8);
  const S = await stage(ctx, 'tr-pods', { rt: {
    hull: S => membrane(S, { color: 0x902040, glow: 0xd02048, rim: 0xff7090, k: 0.5, opacity: 0.6, side: THREE.DoubleSide }),
    hullin: S => membrane(S, { color: 0x601020, glow: 0xa01838, rim: 0xc05070, k: 0.3, opacity: 0.35 }),
    gel: S => membrane(S, { color: 0x902040, glow: 0xe02850, rim: 0xff7090, k: 0.7, opacity: 1, side: THREE.DoubleSide, veins: 0.5 }),
    gelmid: S => membrane(S, { color: 0x902040, glow: 0xd02048, rim: 0xff7090, k: 0.5, opacity: 0.55 }),
    tower: () => new THREE.MeshBasicMaterial({ map: tt, color: new THREE.Color(1.1, 1.1, 1.1) }),
  } });
  S.ambient({ sky: 0x3a8a90, ground: 0x200810, hemi: 1.0, env: 0.35, bg: 0x0b2a2e, fog: [0x0e363a, 0.0085] });
  const R0 = 16, CZ = -16, step = 3.5 / R0;
  const at = (i, row) => { const a = (i + (row % 2 ? 0.5 : 0)) * step; return { p: [Math.sin(a) * R0, row * 6, CZ + Math.cos(a) * R0], yaw: a }; };
  const mid = [], lo = [];
  for (let row = -4; row <= 4; row++) for (let i = -9; i <= 9; i++) {
    if (!row && !i) continue;
    if (S.q.detail && Math.abs(i) <= (S.q.detail > 2 ? 2 : 1) + (row ? 0 : 1) && Math.abs(row) <= 1) mid.push(at(i, row)); else if (S.q.detail || Math.abs(i) < 7) lo.push(at(i, row));
  }
  instances(S, 'podmid', mid.length ? mid : [at(1, 0)]); instances(S, 'podlo', lo);
  const r = TX.rng(5), towers = [], spires = [];
  for (const [x, z, s] of [[-70, 110, 1.2], [75, 120, 1.3], [10, 230, 1.6], [-160, 40, 1.2], [170, 30, 1.4], [-120, 230, 1.5], [150, 260, 1.5], [-40, -120, 1.3], [90, -110, 1.2]]) towers.push({ p: [x, r() * 40 - 20, z], yaw: r() * 6, s: [s, 1.5, s] });
  for (const [x, z] of [[-120, 150], [120, 190], [-30, 320], [220, 120], [-230, 100], [0, -160]]) spires.push({ p: [x, r() * 50, z], s: 1 });
  instances(S, 'tower', towers); instances(S, 'spire', spires);
  // outer shell of our own tower beyond the modelled arc
  const own = new THREE.Mesh(S.keep(new THREE.CylinderGeometry(R0 - 1, R0 - 1, 400, 32, 1, true)), S.mats.tower); own.position.set(0, 240, CZ); S.root.add(own); const own2 = own.clone(); own2.position.y = -240; S.root.add(own2);

  S.light([1.5, 3, 2.5], 0x9fe8f0, 14, 12, { target: [0, 0.8, 0], angle: 0.8, shadow: true });
  S.light([0, 1.0, 0.3], 0xff4068, 3, 4);
  S.light([-3, 2, -1], 0xcfefff, 8, 10);
  const bl = S.light([10, -60, 60], 0x80c0ff, 3000, 200, { fixed: true }); bl?.set(0);
  lightning(S, { light: bl, where: () => [10 + Math.random() * 30, -40, -160, 70, 0.8] });

  // gel, membrane
  const gel = pool(S, { kind: 'goo', pos: [0, 0.56, 0.05], w: 1.36, d: 2.7, seg: 24, color: 0x701030, glow: 0x300614, opacity: 0.7, amp: 0.015, freq: 6, circle: true, fxo: { opacity: 0.8, glow: [0.3, 0.02, 0.08], segments: 48 } });
  const gs = gel.object.scale.clone(); let lastStrain = 0, rip = 0;
  const sg = S.keep(new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2)), sb = sg.attributes.position.array.slice();
  const skin = new THREE.Mesh(sg, membrane(S, { color: 0xa04858, glow: 0xc03048, rim: 0xffa0b0, k: 0.35, opacity: 0.45, side: THREE.DoubleSide, scale: 5 }));
  skin.position.set(0, 0.6, 0.05); S.root.add(skin);
  const baby = new THREE.Group(); const bm = S.keep(new THREE.MeshStandardMaterial({ color: 0xc89088, roughness: 0.4, emissive: 0x301010 })), bgeo = S.keep(new THREE.SphereGeometry(1, 16, 12));
  for (const [x, y, z, a, b, c] of [[0, 0.6, -0.3, 0.13, 0.12, 0.14], [0, 0.57, -0.05, 0.15, 0.1, 0.2], [0, 0.56, 0.15, 0.13, 0.09, 0.12], [0.08, 0.57, 0.38, 0.05, 0.05, 0.18], [-0.08, 0.57, 0.38, 0.05, 0.05, 0.18], [0.18, 0.58, 0, 0.04, 0.04, 0.15], [-0.18, 0.58, 0, 0.04, 0.04, 0.15]]) { const b1 = new THREE.Mesh(bgeo, bm); b1.position.set(x, y, z); b1.scale.set(a, b, c); baby.add(b1); }
  S.root.add(baby);

  const neck = cable(S, 0.045), tube = cable(S, 0.03), body = [0, 1, 2, 3].map(() => cable(S, 0.018, 10));
  // docbot
  const bot = S.node('docbot'); bot.removeFromParent(); const bg = new THREE.Group(); bg.add(bot); S.root.add(bg); S.props.docbot = bg;
  const arm = S.node('botarm'); arm.removeFromParent();
  const arms = [-1, 1].map(s => { const a = arm.clone(true); a.position.set(s * 0.6, -0.1, 0.2); a.scale.x = s; bg.add(a); return a; });
  S.sprite([0, 0.1, 0.8], 0x60d0ff, 1.2, 0.5, bg);
  for (const i of [-2, -1, 0, 1, 2]) { const t = at(i, 0); S.sprite([t.p[0] + Math.cos(t.yaw) * 1.75 - Math.sin(t.yaw) * 1.3, 1.7, t.p[2] - Math.sin(t.yaw) * 1.75 - Math.cos(t.yaw) * 1.3], 0xcfefff, 2.2, 0.35); }
  S.sprite([0, 0.5, 0.3], 0xff4068, 3, 0.25);
  // distant machines
  const swarm = []; for (let i = 0; i < 14; i++) swarm.push(S.sprite([0, 0, 0], 0x80e0ff, 4, 0.8));
  S.haze([[0, -30, 80, 120], [-60, 20, 100, 100], [60, -10, 90, 100], [0, 40, 150, 160], [0, -90, 90, 160]], 0x3a9aa0, 0.16);
  S.motes([0, 2, 4], [16, 10, 12], 200, 0x90e0e8, 0.02, 0.5);
  // submerged tint
  const under = new THREE.Mesh(S.keep(new THREE.SphereGeometry(1, 12, 8)), S.keep(new THREE.MeshBasicMaterial({ color: 0x801028, transparent: true, opacity: 0.35, side: THREE.BackSide, depthTest: false, depthWrite: false })));
  under.renderOrder = 999; under.frustumCulled = false; S.root.add(under);

  S.on((dt, rdt, g, c) => {
    const strain = c.strain || 0, drain = c.drain || 0;
    skin.visible = !!c.skin;
    if (skin.visible) {
      const P = sg.attributes.position.array;
      for (let i = 0; i < P.length; i += 3) { const x = sb[i], y = sb[i + 1], z = sb[i + 2]; const bump = Math.exp(-((x - 0.3) ** 2 + (z + 0.1) ** 2) * 8) + Math.exp(-((x + 0.3) ** 2 + (z - 0.05) ** 2) * 8); P[i] = x * 0.7; P[i + 1] = y * (0.28 + strain * 0.2) + bump * strain * 0.35 + Math.sin(S.t * 3 + z * 5) * 0.01; P[i + 2] = z * 1.4; }
      sg.attributes.position.needsUpdate = true; sg.computeVertexNormals();
    }
    gel.level(-drain * 0.5); gel.object.scale.set(gs.x * (1 - drain * 0.6), 1, gs.z * (1 - drain * 0.6)); gel.object.visible = drain < 0.98;
    gel.amp(0.012 + strain * 0.03 + drain * 0.05);
    rip -= dt; if ((strain > lastStrain + 0.03 || drain > 0) && rip <= 0) { rip = 0.25; gel.ripple([(Math.random() - .5) * 0.6, 0.56, (Math.random() - .5) * 1.2], 1.5); } lastStrain = strain;
    baby.visible = !!c.infant;
    under.visible = !!c.under; under.position.copy(S.R.camera.position);
    const neo = g.actors.get('neo'), live = neo && neo.visible;
    const head = live ? neo.eye : [0, 0.7, -0.3];
    neck.visible = (live || !!c.infant) && !c.unplugged;
    if (neck.visible) { neck.userData.set([head[0], head[1] - 0.05, head[2] - (c.grab ? -0.1 : 0.15) - (c.unscrew || 0) * 0.3], [0, 1.1, -1.5], 0.25); }
    tube.visible = !!c.tube && live; if (tube.visible) tube.userData.set([head[0], head[1] - 0.1, head[2] + 0.1], [0.3, 0.3, -1.3], 0.5);
    body.forEach((b, i) => { b.visible = live && i >= (c.snapped || 0); if (b.visible) { const s = i % 2 ? 1 : -1, ch = neo.chest; b.userData.set([ch[0] + s * 0.25, ch[1] - (i > 1 ? 0.3 : 0), ch[2]], [s * 0.5, 0.5 + i * 0.1, -1.4], 0.3); } });
    const p = g.props.get('docbot'), st = p ? p.state : 0;
    bot.position.y = Math.sin(S.t * 2) * 0.05; bot.rotation.z = Math.sin(S.t * 1.3) * 0.04;
    arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.set(0.9 - st * 0.85 + Math.sin(S.t * 3 + i) * 0.05, -s * (0.1 + st * 0.25), 0); });
    swarm.forEach((sp, i) => { const a = S.t * (0.05 + i * 0.004) + i * 1.7, R = 50 + (i % 5) * 18; sp.position.set(Math.sin(a) * R, -40 + i * 7 + Math.sin(S.t + i) * 2, 60 + Math.cos(a) * R * 0.6); sp.scale.setScalar(c.swarm ? 7 : 4); });
  });
  return S.done();
}
