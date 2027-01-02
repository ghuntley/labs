import { THREE, load, take, lights, view, halo, door, scatter, backdrop, canvasTex, rng, clamp, gain, crowd, shafts, lean, meshes, pristine } from './kit.js';
import { mergeGeometries } from '../../../vendor/addons/utils/BufferGeometryUtils.js';
import { pointOf, bend } from './rig.js';
import { wipe } from '../sets/office.js';
import { A } from '../tuning.js';

// Soapy film on the glass: streaks and drips left behind by the washers.
function suds() {
  return canvasTex(512, 512, (c, w, h) => {
    const r = rng(21); c.clearRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const x = r() * w, y = r() * h, s = 2 + r() * 10; c.fillStyle = `rgba(240,250,248,${0.05 + r() * 0.12})`; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill(); }
    c.lineCap = 'round';
    for (let i = 0; i < 26; i++) { c.strokeStyle = `rgba(240,250,248,${0.06 + r() * 0.1})`; c.lineWidth = 2 + r() * 10; c.beginPath(); c.arc(w * (0.3 + r() * 0.4), h * (0.7 + r() * 0.3), 120 + r() * 200, 3.5 + r() * 0.5, 5.2 + r() * 0.7); c.stroke(); }
    for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h * 0.7, l = 30 + r() * 200; const g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, 'rgba(245,255,252,0.4)'); g.addColorStop(1, 'rgba(245,255,252,0)'); c.strokeStyle = g; c.lineWidth = 1 + r() * 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 6, y + l); c.stroke(); }
    c.globalCompositeOperation = 'destination-out'; c.lineWidth = 60; c.strokeStyle = 'rgba(0,0,0,0.75)';
    for (let i = 0; i < 2; i++) { c.beginPath(); c.arc(w / 2, h * 0.95, 230 - i * 70, 3.7, 5.7); c.stroke(); }
    const g = c.createRadialGradient(w / 2, h / 2, 120, w / 2, h / 2, 256); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  }, 'suds');
}

// Traffic crawling along the canyon 120 m below.
function traffic(y, n) {
  const body = new THREE.BoxGeometry(1.9, 0.8, 4.4).translate(0, 0.6, 0), cab = new THREE.BoxGeometry(1.5, 0.55, 2.2).translate(0, 1.27, -0.2);
  const m = new THREE.InstancedMesh(mergeGeometries([body, cab]), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2 }), n), r = rng(8), M = new THREE.Matrix4(), c = new THREE.Color();
  const cars = Array.from({ length: n }, (_, i) => { m.setColorAt(i, c.set([0xc8a020, 0xc8a020, 0x202224, 0x8a8c8c, 0x6a1a18, 0xb0b0a8][(r() * 6) | 0])); const lane = i % 4; return { along: i % 3 !== 0, lane: [30, 33, 39, 42][lane], lane2: [-22.5, -25.5, -30.5, -33.5][lane], dir: lane < 2 ? 1 : -1, s: r() * 500, v: 7 + lane * 1.5 }; });
  m.frustumCulled = false; m.userData.noGI = true;
  m.userData.tick = t => { cars.forEach((k, i) => { const s = ((k.s + t * k.v) % 500) * k.dir + (k.dir > 0 ? -250 : 250); if (k.along) M.makeTranslation(k.lane, y, s); else M.makeRotationY(Math.PI / 2).setPosition(s, y, k.lane2); m.setMatrixAt(i, M); }); m.instanceMatrix.needsUpdate = true; };
  m.userData.tick(0); return m;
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
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: 0x3a403e, roughness: 0.9 })); ground.rotation.x = -Math.PI / 2; ground.position.y = LY.drop - 0.5; root.add(ground);

  const sets = [[], [], []];
  LY.cells.forEach((c, i) => { if (!LY.empty.includes(i)) sets[(i * 7 + (i >> 2)) % 3].push([c.x, 0, c.z, c.open === 'n' ? Math.PI : 0]); });
  sets.forEach((l, i) => { for (const m of scatter(take(M, 'cub' + i), l, root)) if (lean(q) && !/laminate|fabric|beige/.test(m.material.name)) m.castShadow = false; });
  for (const m of meshes(M, /bossrug/)) m.castShadow = false;

  const props = { chair: take(M, 'chair'), bosschair: take(M, 'bosschair'), envelope: take(M, 'envelope'), cell: take(M, 'cell'), window: door(M, 'window', -1.5), officedoor: door(M, 'officedoor', 1.6), gondola: take(M, 'gondola'), scaffold: take(M, 'scaffold') };
  pristine(props.envelope, props.cell);
  const flap = props.envelope.getObjectByName('env_flap');
  const lcd = halo(0x80e070, 0.25, 0, [0, 0.05, -0.02]); props.cell.add(lcd);

  // From outside the glazing mirrors the overcast sky and the towers opposite.
  const sheen = canvasTex(1024, 128, (c, w, h) => {
    const r = rng(4), gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8c9c98'); gr.addColorStop(0.55, '#5c6c6a'); gr.addColorStop(1, '#2c3838'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w;) { const bw = 30 + r() * 90, top = r() * 70; c.fillStyle = `rgba(20,30,30,${0.25 + r() * 0.3})`; c.fillRect(x, top, bw, h); c.fillStyle = 'rgba(160,180,176,0.12)'; for (let y = top + 6; y < h; y += 9) c.fillRect(x, y, bw, 3); x += bw + r() * 20; }
    for (let i = 0; i < 14; i++) { c.fillStyle = `rgba(0,0,0,${r() * 0.2})`; c.fillRect(i * w / 14, 0, w / 14, h); }
  }, 'sheen');
  const skinM = new THREE.MeshBasicMaterial({ map: sheen, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
  const skin = new THREE.Group(); root.add(skin);
  for (const [z0, z1] of [[-12, -9.6], [-8.4, 12]]) { const geo = new THREE.PlaneGeometry(z1 - z0, 2.3).rotateY(Math.PI / 2), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, ((uv.getX(i) ? z0 : z1) + 12) / 24); const m = new THREE.Mesh(geo, skinM); m.position.set(20.2, 1.85, (z0 + z1) / 2); m.userData.noAO = true; skin.add(m); }
  skin.visible = false;
  const cars = traffic(LY.drop, q.detail ? 90 : 30); root.add(cars);
  // Squeegees and suds behind the boss.
  const wash = new THREE.Group(); root.add(wash); const sq = [];
  const blade = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.5 }), stick = new THREE.MeshStandardMaterial({ color: 0x2a5a9a, roughness: 0.5 }), alu = new THREE.MeshStandardMaterial({ color: 0x9aa0a0, metalness: 1, roughness: 0.35 });
  const film = new THREE.MeshBasicMaterial({ map: suds(), transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  [1, 2].forEach(i => {
    const [x] = def.anchors['washer' + i];
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), film); f.position.set(x, 1.65, -12.13); if (i === 2) f.scale.x = -1; wash.add(f);
    const s = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.012, 0.03), blade), bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.02), alu), h = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5), stick);
    bar.position.z = -0.02; s.add(b, bar); wash.add(s, h); sq.push({ s, h, id: 'ww' + i });
  });
  // A few colleagues crossing the far aisles.
  const peds = crowd(ctx, 6, { kind: 'business', seed: 12, lanes: [{ a: [-10, 0, 7.4], b: [12, 0, 7.4], w: 1 }, { a: [-13, 0, -3], b: [-13, 0, 7], w: 0.8 }, { a: [-9, 0, -10.4], b: [10, 0, -10.4], w: 1 }] });
  const cones = [0, 1, 2, 3, 4].map(() => { const c = cone(); root.add(c); return c; });

  lights(ctx, [
    { pos: [-16, 2.4, -11.4], target: [-16, 1.0, -7.5], color: 0xdff4f0, intensity: 22, range: 12, angle: 0.9, penumbra: 0.8, beam: false, volumetric: 0.2 },
    { pos: [-15, 2.7, -6.5], color: 0xe8f4f0, intensity: 5, range: 8 },
    { pos: [1.5, 2.7, -2.5], color: 0xe8fff6, intensity: 7, range: 10 },
    { pos: [17, 2.7, -9], color: 0xe0f0f0, intensity: 6, range: 8 },
    { pos: [-7, 2.7, -1], color: 0xe8fff6, intensity: 7, range: 12 },
    { pos: [9, 2.7, -1], color: 0xe8fff6, intensity: 7, range: 12 },
    { pos: [0, 2.7, 10], color: 0xfff0dc, intensity: 8, range: 10 },
  ]);
  // Daylight slanting in through the glazing. The boss's dark corner office needs far less than the open floor.
  const day = (x, z, tx, tz, w = 1.8, o = {}) => ({ pos: [x, 2.1, z], target: [tx, 0, tz], size: [w, 2], color: 0xe4f4f0, intensity: 4.5, soft: 1, falloff: 1.2, aniso: 0.3, ...o });
  const slatted = { type: 'blinds', slats: 12, open: 0.6, intensity: 8, soft: 0.8 };
  const rays = shafts(ctx, [day(-18.6, -12, -17.4, -8, 2.4, { size: [2.4, 2.4], intensity: 0.6, falloff: 1.6, aniso: 0.5 }), day(1, -12, 2.8, -8, 1.8, slatted), day(20, -9, 16, -9.8, 1.2, { size: [1.2, 1.6], intensity: 4 }),
    day(-7, -12, -5.2, -8, 1.8, slatted), day(9, -12, 10.8, -8), day(-20, -8, -16.5, -7, 3, { intensity: 0.6, falloff: 1.6, aniso: 0.5 }), day(20, 1, 16.5, 2, 1.6, slatted)]);
  let acc = 0; const hp = new THREE.Vector3();
  return view(ctx, { props,
    // The tear strip peels back from one corner.
    sync(p, o) { if (p.id === 'envelope' && flap) { flap.rotation.z = p.state * 2.2; flap.rotation.y = p.state * 0.5; flap.visible = p.state < 0.999; } },
    tick(dt, rdt, g, s, t) {
      bend(g, V, rdt);
      wash.visible = !!s.wash;
      const inside = ctx.R.camera.position.x < 20.4 && ctx.R.camera.position.y > -2; for (const r of rays) r.set(inside ? (s.stealth ? 0.4 : 1) : 0);
      skin.visible = ctx.R.camera.position.x > 20.4; if (skin.visible) skinM.color.setScalar(0.55 * gain(ctx.R));
      if (s.wash) {
        film.color.setScalar(0.6 * gain(ctx.R));
        sq.forEach(({ s: o, h, id }, i) => {
          const [x, y, z, a] = wipe(def.anchors['washer' + (i + 1)], g.time, i);
          o.position.set(x, y, -12.14); o.rotation.z = a;
          const fig = V.figure(id); if (fig?.bones?.handR) { fig.root.updateMatrixWorld(true); pointOf(fig, 'handR', hp); } else hp.set(x, y, z);
          h.position.set(x, y, -12.16); h.lookAt(hp); h.scale.set(1, 1, Math.max(0.05, h.position.distanceTo(hp) + 0.06));
        });
      }
      if (peds) { peds.object.visible = !s.stealth && !s.outside && !s.wash; if (peds.object.visible) peds.update(dt); }
      cars.visible = ctx.R.camera.position.x > 17 || ctx.R.camera.position.y < -5 || Math.abs(ctx.R.camera.position.z) > 12; if (cars.visible) cars.userData.tick(t);
      const on = s.ring && (t % 1.8) < 1; lcd.material.opacity = on ? 0.7 : 0;
      for (const c of props.cell.children) if (c !== lcd) c.position.x = on ? Math.sin(t * 120) * 0.002 : 0;
      const show = s.stealth && s.guards && g.ui.activity?.kind === 'stealth';
      acc -= rdt; const upd = acc <= 0; if (upd) acc = q.detail ? 0.05 : 0.15;
      cones.forEach((c, i) => { const a = show && g.actor(s.guards[i]); c.visible = !!a; if (a && upd) c.userData.set(g.world, a, clamp(s.det || 0, 0, 1)); });
    },
    dispose() { peds?.dispose?.(); } });
}
