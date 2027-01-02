import { THREE, load, take, lights, view, halo, door, scatter, backdrop, canvasTex, rng, clamp } from './kit.js';
import { A } from '../tuning.js';

// Foam on the glass that the washers' squeegees sweep away.
function suds() {
  return canvasTex(256, 256, (c, w, h) => {
    const r = rng(21); c.clearRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { const x = r() * w, y = r() * h, s = 4 + r() * 18; c.fillStyle = `rgba(235,245,240,${0.08 + r() * 0.2})`; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill(); }
    c.globalCompositeOperation = 'destination-out'; c.lineWidth = 34; c.lineCap = 'round'; c.strokeStyle = 'rgba(0,0,0,0.9)';
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(60 + i * 70, 200, 110, 3.6, 5.6); c.stroke(); }
    const g = c.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, 128); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  }, 'suds');
}

// Floor wedge showing what a guard can see, clipped by the partitions.
function cone() {
  const N = 20, pos = new Float32Array((N + 2) * 3), col = new Float32Array((N + 2) * 4), idx = [];
  for (let i = 0; i < N; i++) idx.push(0, i + 1, i + 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.frustumCulled = false; m.renderOrder = 4; m.userData.noAO = true; m.visible = false;
  m.userData.set = (world, a, det) => {
    const R = Math.min(A.seeRangeM, 9), [x, , z] = a.pos, c = [1, 0.75 - det * 0.65, 0.25 - det * 0.2];
    pos.set([x, 0.03, z], 0); col.set([...c, 0.32], 0);
    for (let i = 0; i <= N; i++) {
      const t = a.yaw + (i / N * 2 - 1) * A.seeHalfAngle, d = [Math.sin(t), 0, Math.cos(t)];
      const l = world.raycast([x, A.crouchEyeM, z], d, R, 'shot')?.t ?? R;
      pos.set([x + d[0] * l, 0.03, z + d[2] * l], (i + 1) * 3); col.set([...c, 0.32 * (1 - l / R) + 0.04], (i + 1) * 4);
    }
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
  };
  return m;
}

export async function build(ctx) {
  const { root, def, q, V } = ctx, LY = def.layout;
  const M = await load(ctx, 'office');
  backdrop(ctx, 'day', { r0: 300, r1: 900, y: LY.drop, h0: 50, h1: 200, n: 160 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshLambertMaterial({ color: 0x3a403e })); ground.rotation.x = -Math.PI / 2; ground.position.y = LY.drop - 0.5; root.add(ground);

  const sets = [[], [], []];
  LY.cells.forEach((c, i) => { if (!LY.empty.includes(i)) sets[(i * 7 + (i >> 2)) % 3].push([c.x, 0, c.z, c.open === 'n' ? Math.PI : 0]); });
  sets.forEach((l, i) => scatter(take(M, 'cub' + i), l, root));

  const props = { chair: take(M, 'chair'), bosschair: take(M, 'bosschair'), envelope: take(M, 'envelope'), cell: take(M, 'cell'), window: door(M, 'window', -1.5), officedoor: door(M, 'officedoor', 1.6), gondola: take(M, 'gondola'), scaffold: take(M, 'scaffold') };
  const flap = props.envelope.getObjectByName('env_flap');
  const lcd = halo(0x80e070, 0.25, 0, [0, 0.05, -0.02]); props.cell.add(lcd);

  // Squeegees and suds behind the boss.
  const wash = new THREE.Group(); root.add(wash); const sq = [];
  const blade = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.5 }), stick = new THREE.MeshStandardMaterial({ color: 0x2a5a9a, roughness: 0.5 });
  for (const x of [-17, -15]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: suds(), transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })); f.position.set(x, 1.7, -12.12); wash.add(f);
    const s = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.03), blade), h = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.4), stick); h.position.z = -0.2; s.add(b, h); wash.add(s); sq.push({ s, f, x });
  }
  const cones = [0, 1, 2, 3, 4].map(() => { const c = cone(); root.add(c); return c; });

  lights(ctx, [
    { pos: [-16, 2.6, -10.8], color: 0xdff4f0, intensity: 14, range: 10 },
    { pos: [1.5, 2.7, -2.5], color: 0xe8fff6, intensity: 8, range: 10 },
    { pos: [17, 2.7, -9], color: 0xe0f0f0, intensity: 7, range: 8 },
    { pos: [-7, 2.7, -1], color: 0xe8fff6, intensity: 8, range: 12 },
    { pos: [9, 2.7, -1], color: 0xe8fff6, intensity: 8, range: 12 },
    { pos: [0, 2.7, 10], color: 0xfff0dc, intensity: 8, range: 10 },
  ]);
  let acc = 0;
  return view(ctx, { props,
    sync(p, o) { if (p.id === 'envelope' && flap) { flap.rotation.x = -p.state * 2.5; flap.scale.x = 1 - p.state * 0.3; } },
    tick(dt, rdt, g, s, t) {
      wash.visible = !!s.wash;
      if (s.wash) sq.forEach(({ s: o, f, x }, i) => { const a = g.time * 2.2 + i * 2; o.position.set(x + Math.sin(a) * 0.35, 1.6 + Math.sin(a * 2) * 0.15, -12.14); o.rotation.z = Math.cos(a) * 0.6; f.material.opacity = 0.45 + 0.15 * Math.sin(t * 0.5 + i); });
      const on = s.ring && (t % 1.8) < 1; lcd.material.opacity = on ? 0.8 : 0;
      for (const c of props.cell.children) if (c !== lcd) c.position.x = on ? Math.sin(t * 120) * 0.003 : 0;
      
      const show = s.stealth && s.guards && g.ui.activity?.kind === 'stealth';
      acc -= rdt; const upd = acc <= 0; if (upd) acc = q.detail ? 0.05 : 0.15;
      cones.forEach((c, i) => { const a = show && g.actor(s.guards[i]); c.visible = !!a; if (a && upd) c.userData.set(g.world, a, clamp(s.det || 0, 0, 1)); });
    } });
}
