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
      const g = x.createRadialGradient(cx, cy, 1, cx, cy, 11); x.globalAlpha = 0.45 + r() * 0.55; g.addColorStop(0, '#f08a80'); g.addColorStop(0.4, '#a01c2c'); g.addColorStop(1, 'rgba(90,10,20,0)');
      x.fillStyle = g; x.beginPath(); x.ellipse(cx, cy, 8, 13, 0, 0, 7); x.fill(); x.globalAlpha = 1;
      if (i % 2) { x.fillStyle = 'rgba(200,240,255,.9)'; x.beginPath(); x.arc(cx + 8, cy - 16, 1.8, 0, 7); x.fill(); }
    }
  }
}, { repeat: true }));

const PLUGS = [['upperArmR', 0], ['upperArmL', 0], ['foreArmR', 0], ['foreArmL', 0]];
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
    hull: S => membrane(S, { color: 0x4a0c14, glow: 0xb01c24, rim: 0x5a8a90, k: 0.5, opacity: 0.7, side: THREE.DoubleSide, core: [0, 0.4, 0, 0.8] }),
    hullin: S => membrane(S, { color: 0x30080c, glow: 0x90141c, rim: 0x402020, k: 0.3, opacity: 0.5, core: [0, 0.3, 0, 0.8] }),
    gel: S => membrane(S, { color: 0x4a0c14, glow: 0xc02428, rim: 0x406870, k: 0.75, opacity: 1, side: THREE.DoubleSide, veins: 0.6, core: [0, 0.55, -0.1, 0.8], bump: 0.5 }),
    gelmid: S => membrane(S, { color: 0x4a1018, glow: 0xb01c24, rim: 0x5a8a90, k: 0.45, opacity: 0.62, core: [0, 0.6, -0.2, 0.7] }),
    tower: () => new THREE.MeshBasicMaterial({ map: tt, color: new THREE.Color(1.1, 1.1, 1.1) }),
  } });
  S.ambient({ sky: 0x3a8a90, ground: 0x200810, hemi: 1.0, env: 0.35, bg: 0x0b2a2e, fog: [0x0e363a, 0.0085] });
  const R0 = 16, CZ = -16, step = 3.5 / R0;
  const at = (i, row) => { const a = (i + (row % 2 ? 0.5 : 0)) * step; return { p: [Math.sin(a) * R0, row * 6, CZ + Math.cos(a) * R0], yaw: a }; };
  // Detail falls off with distance from Neo's pod, and sooner on lower tiers.
  const tier = S.q.detail ?? 2, [rHi, rMid, cols, rows] = [[0, 4, 5, 2], [0, 8, 7, 3], [8, 14, 9, 4], [12, 20, 9, 4], [14, 24, 9, 4]][tier] || [14, 24, 9, 4];
  const hi = [], mid = [], lo = [];
  for (let row = -rows; row <= rows; row++) for (let i = -cols; i <= cols; i++) {
    if (!row && !i) continue;
    const t = at(i, row), d = Math.hypot(t.p[0], t.p[1], t.p[2]);
    (d < rHi ? hi : d < rMid ? mid : lo).push(t);
  }
  for (const [n, l] of [['podhi', hi], ['podmid', mid], ['podlo', lo]]) if (l.length) instances(S, n, l); else S.node(n)?.removeFromParent();
  const r = TX.rng(5), towers = [], spires = [];
  for (const [x, z, s] of [[-70, 110, 1.2], [75, 120, 1.3], [10, 230, 1.6], [-160, 40, 1.2], [170, 30, 1.4], [-120, 230, 1.5], [150, 260, 1.5], [-40, -120, 1.3], [90, -110, 1.2]]) towers.push({ p: [x, r() * 40 - 20, z], yaw: r() * 6, s: [s, 1.5, s] });
  for (const [x, z] of [[-120, 150], [120, 190], [-30, 320], [220, 120], [-230, 100], [0, -160]]) spires.push({ p: [x, r() * 50, z], s: 1 });
  if (tier < 2) { instances(S, 'towerlo', towers.slice(0, tier ? 7 : 5)); S.node('tower').removeFromParent(); instances(S, 'spire', spires.slice(0, 3)); }
  else { instances(S, 'tower', towers); S.node('towerlo')?.removeFromParent(); instances(S, 'spire', spires); }
  // outer shell of our own tower beyond the modelled arc
  const own = new THREE.Mesh(S.keep(new THREE.CylinderGeometry(R0 - 1, R0 - 1, 400, 32, 1, true)), S.mats.tower); own.position.set(0, 248, CZ); S.root.add(own); const own2 = own.clone(); own2.position.y = -248; S.root.add(own2);

  S.light([1.5, 3, 2.5], 0x9fe8f0, 14, 12, { target: [0, 0.8, 0], angle: 0.8, shadow: true });
  S.light([0, 1.3, 1.3], 0xff3a30, 1.0, 3.5, { only: 'chars', specular: 0.3 });
  S.light([-3, 2, -1], 0xcfefff, 8, 10);
  const bl = S.light([10, -60, 60], 0x80c0ff, 3000, 200, { fixed: true }); bl?.set(0);
  lightning(S, { light: bl, where: () => [10 + Math.random() * 30, -40, -160, 70, 0.8] });

  // gel, membrane
  const gel = pool(S, { kind: 'goo', pos: [0, 0.56, 0.05], w: 1.36, d: 2.7, seg: 24, color: 0x4a0810, glow: 0x200204, opacity: 0.85, amp: 0.015, freq: 6, circle: true, fxo: { color: [0.1, 0.006, 0.012], opacity: 0.86, glow: [0.05, 0.003, 0.005], detail: 1.6, foam: 0.12, segments: tier < 2 ? 24 : 48 } });
  const gs = gel.object.scale.clone(); let lastStrain = 0, rip = 0;
  const sg = S.keep(new THREE.SphereGeometry(1, tier < 2 ? 24 : 40, tier < 2 ? 10 : 16, 0, Math.PI * 2, 0, Math.PI / 2)), sb = sg.attributes.position.array.slice();
  const skin = new THREE.Mesh(sg, membrane(S, { color: 0x6a3034, glow: 0xa02428, rim: 0x7098a0, k: 0.36, opacity: 0.4, side: THREE.DoubleSide, scale: 4, veins: 0.7, core: [0, 0.2, -0.3, 0.9], stretch: [1, 1, 0.6], bump: 0.5, rough: 0.3 }));
  skin.position.set(0, 0.6, 0.05); S.root.add(skin);
  // A curled infant seen dimly through the gel.
  const baby = new THREE.Group(); const bm = S.keep(new THREE.MeshStandardMaterial({ color: 0x8a4a44, roughness: 0.5, emissive: 0x2a0808 })), bgeo = S.keep(new THREE.SphereGeometry(1, 16, 12));
  for (const [x, y, z, a, b, c, r = 0] of [[0.06, 0.6, -0.2, 0.12, 0.11, 0.13], [-0.06, 0.58, 0.02, 0.12, 0.11, 0.19, -0.3], [-0.04, 0.58, 0.2, 0.11, 0.1, 0.11], [0.1, 0.62, 0.14, 0.05, 0.05, 0.13, -0.9], [0.08, 0.56, 0.2, 0.05, 0.05, 0.13, -0.7], [0.14, 0.62, 0.2, 0.04, 0.04, 0.1, 0.5], [0.1, 0.62, -0.04, 0.035, 0.035, 0.1, -1.1]]) { const b1 = new THREE.Mesh(bgeo, bm); b1.position.set(x, y, z); b1.scale.set(a, b, c); b1.rotation.y = r; baby.add(b1); }
  S.root.add(baby);

  const neck = cable(S, 0.045), tube = cable(S, 0.03), body = [0, 1, 2, 3].map(() => cable(S, 0.018, 10));
  // docbot
  const bot = S.node('docbot'); bot.removeFromParent(); const bg = new THREE.Group(); bg.add(bot); S.root.add(bg); S.props.docbot = bg;
  const arm = S.node('botarm'); arm.removeFromParent();
  const arms = [-1, 1].map(s => { const a = arm.clone(true); a.position.set(s * 0.6, -0.1, 0.2); a.scale.x = s; bg.add(a); return a; });
  S.sprite([0, 0.1, 0.8], 0x60d0ff, 1.2, 0.5, bg);
  let grip = 0; const aimV = new THREE.Vector3(), aimQ = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
  S.onReset(() => { grip = 0; });
  for (const i of [-2, -1, 0, 1, 2]) { const t = at(i, 0); S.sprite([t.p[0] + Math.cos(t.yaw) * 1.75 - Math.sin(t.yaw) * 1.3, 1.7, t.p[2] - Math.sin(t.yaw) * 1.75 - Math.cos(t.yaw) * 1.3], 0xcfefff, 2.2, 0.35); }
  // distant machines
  const swarm = []; for (let i = 0; i < 14; i++) swarm.push(S.sprite([0, 0, 0], 0x80e0ff, 4, 0.8));
  S.haze([[0, -30, 80, 120], [-60, 20, 100, 100], [60, -10, 90, 100], [0, 40, 150, 160], [0, -90, 90, 160]], 0x3a9aa0, 0.16);
  S.motes([0, 2, 4], [16, 10, 12], 200, 0x90e0e8, 0.02, 0.5);
  // submerged tint
  const under = new THREE.Mesh(S.keep(new THREE.SphereGeometry(1, 12, 8)), S.keep(new THREE.MeshBasicMaterial({ color: 0x3a0808, transparent: true, opacity: 0.25, side: THREE.BackSide, depthTest: false, depthWrite: false })));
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
    const head = live ? neo.eye : [0, 0.7, -0.3], bone = (n, x, y, z, d) => S.bone(neo, n, x, y, z) || d;
    neck.visible = (live || !!c.infant) && !c.unplugged;
    if (neck.visible) { neck.userData.set(live ? bone('head', 0, 0.03, -0.09 - (c.unscrew || 0) * 0.3, [head[0], head[1] - 0.05, head[2] - 0.15]) : head, [0, 1.1, -1.5], 0.25); }
    tube.visible = !!c.tube && live; if (tube.visible) tube.userData.set(bone('head', 0, 0.0, 0.1, [head[0], head[1] - 0.1, head[2] + 0.1]), [0.3, 0.3, -1.3], 0.5);
    body.forEach((b, i) => { b.visible = live && i >= (c.snapped || 0); if (b.visible) { const s = i % 2 ? 1 : -1, ch = neo.chest, [n, y] = PLUGS[i]; b.userData.set(bone(n, 0, y, -0.04, [ch[0] + s * 0.25, ch[1] - (i > 1 ? 0.3 : 0), ch[2]]), [s * 0.5, 0.5 + i * 0.1, -1.4], 0.3); } });
    const p = g.props.get('docbot'), st = p ? p.state : 0;
    bot.position.y = Math.sin(S.t * 2) * 0.05; bot.rotation.z = Math.sin(S.t * 1.3) * 0.04;
    grip += ((c.grab && live ? 1 : 0) - grip) * (dt ? Math.min(1, dt * 8) : 1);
    arms.forEach((a, i) => {
      const s = i ? 1 : -1; a.rotation.set(0.9 - st * 0.85 + Math.sin(S.t * 3 + i) * 0.05, -s * (0.1 + st * 0.25), 0); a.scale.z = 1;
      if (grip > 0.01) {
        // Close on the throat.
        const t = bone('neck', s * -0.07, 0.02, 0.03, [head[0] - s * 0.07, head[1] - 0.15, head[2]]);
        bg.updateMatrixWorld(); bg.worldToLocal(aimV.set(t[0], t[1], t[2])).sub(a.position);
        const l = aimV.length(); aimQ.setFromUnitVectors(Z, aimV.normalize()); a.quaternion.slerp(aimQ, grip); a.scale.z = 1 + (l / 1.6 - 1) * grip;
      }
    });
    swarm.forEach((sp, i) => { const a = S.t * (0.05 + i * 0.004) + i * 1.7, R = 50 + (i % 5) * 18; sp.position.set(Math.sin(a) * R, -40 + i * 7 + Math.sin(S.t + i) * 2, 60 + Math.cos(a) * R * 0.6); sp.scale.setScalar(c.swarm ? 7 : 4); });
  });
  return S.done();
}
