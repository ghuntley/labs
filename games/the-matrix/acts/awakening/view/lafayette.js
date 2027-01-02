import { THREE, load, node, take, own, meshes, lights, view, canvasTex, halo, pool, shaft, door, screen, place, haze, damp, lerp, clamp, rng, flashK, gain, liveGain, lux, full, shafts as fixedShafts, pristine } from './kit.js';
import { chevalGlass, strands, lenses } from './mirrors.js';
import { bend, pointOf } from './rig.js';

const WINS = [-3, 0, 3];

function stormTex(day) {
  return canvasTex(1024, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h), r = rng(3);
    if (day) { g.addColorStop(0, '#b8c8c0'); g.addColorStop(1, '#e4ece4'); } else { g.addColorStop(0, '#0c1a1c'); g.addColorStop(0.55, '#3c6464'); g.addColorStop(1, '#6a8c84'); }
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { const x = r() * w, y = r() * h * 0.75, s = 30 + r() * 110, q = c.createRadialGradient(x, y, 0, x, y, s), dark = !day && r() < 0.5; q.addColorStop(0, day ? 'rgba(255,255,255,0.25)' : dark ? 'rgba(5,12,14,0.3)' : 'rgba(150,190,185,0.16)'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(x - s, y - s, s * 2, s * 2); }
    // Two ranks of rooftops across the street.
    for (const [k, col] of [[1.5, day ? '#a4b2ac' : '#2a4648'], [1, day ? '#7d8c88' : '#0e1a1c']]) {
      for (let x = -20; x < w;) {
        const bw = 40 + r() * 90, bh = (80 + r() * 170) * k; c.fillStyle = col; c.fillRect(x, h - bh, bw, bh);
        if (r() < 0.4) c.fillRect(x + bw * 0.3, h - bh - 18, bw * 0.25, 18);
        if (!day) for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(255,214,160,${(0.15 + r() * 0.4) / k})`; c.fillRect(x + 6 + Math.floor(r() * (bw / 10 - 1)) * 10, h - bh + 10 + Math.floor(r() * (bh / 14 - 1)) * 14, 4, 6); }
        x += bw;
      }
    }
  }, 'storm' + day);
}
function rainGlass() {
  const t = canvasTex(256, 512, (c, w, h) => {
    const r = rng(5); c.clearRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) { const x = r() * w, y = r() * h, l = 8 + r() * 50; const g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, 'rgba(180,220,220,0)'); g.addColorStop(1, 'rgba(200,235,235,0.6)'); c.fillStyle = g; c.fillRect(x, y, 1, l); }
    for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(200,235,235,${r() * 0.5})`; c.fillRect(r() * w, r() * h, 1.5, 2); }
  }, 'rainglass');
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// Apoc's search display: a field of cells narrowing onto one signal.
function drawScope(c, w, h, v = 0, t = 0, cur = 0.5, target = 0.5) {
  c.fillStyle = '#02120a'; c.fillRect(0, 0, w, h);
  const cols = 32, rows = 20, cw = w / cols, chh = (h * 0.72) / rows, r = rng(4), tx = 19, ty = 8;
  const reach = lerp(34, 1.5, v);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const n = r(), d = Math.hypot(i - tx, (j - ty) * 1.2), live = d < reach;
    const a = live ? 0.15 + 0.5 * ((n * 7 + t * (0.5 + n)) % 1) : 0.06;
    c.fillStyle = `rgba(60,255,140,${a})`; c.fillRect(i * cw + 1, j * chh + 1, cw - 2, chh - 2);
  }
  c.strokeStyle = v > 0.98 ? '#fff' : '#bfffd8'; c.lineWidth = 2;
  const bx = Math.min(w / 2 - 4, reach * cw), by = Math.min(h * 0.36, reach * chh * 0.8), cx = clamp((tx + 0.5) * cw, bx + 2, w - bx - 2), cy = clamp((ty + 0.5) * chh, by + 2, h * 0.72 - by);
  c.strokeRect(cx - bx, cy - by, bx * 2, by * 2);
  c.fillStyle = '#02120a'; c.fillRect(0, h * 0.72, w, h * 0.28);
  for (const [f, col] of [[target, 'rgba(255,255,255,0.6)'], [cur, '#3f8']]) { c.strokeStyle = col; c.beginPath(); for (let i = 0; i <= 80; i++) c.lineTo(i / 80 * w, h * 0.86 + Math.sin(i / 80 * (2 + f * 5) * 6.28 + t * 3) * h * 0.09); c.stroke(); }
}
function drawVitals(c, w, h, alarm = 0, t = 0) {
  c.fillStyle = '#03100c'; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(60,200,140,0.15)'; c.lineWidth = 1; for (let i = 0; i < w; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); } for (let i = 0; i < h; i += 32) { c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }
  const rate = alarm ? 2.6 : 1.3;
  for (let k = 0; k < 3; k++) {
    c.strokeStyle = k === 0 && alarm ? '#ff5030' : k === 2 ? '#ffc040' : '#40ff90'; c.lineWidth = 2.5; c.beginPath();
    for (let i = 0; i <= 128; i++) {
      const x = (i / 128 + t * rate * 0.4) * 4, ph = x % 1; let y;
      if (k === 0) y = Math.exp(-(((ph - 0.3) * 40) ** 2)) * 1 - Math.exp(-(((ph - 0.34) * 40) ** 2)) * 0.4 + Math.exp(-(((ph - 0.55) * 10) ** 2)) * 0.2 + (alarm ? Math.sin(x * 50) * 0.12 : 0);
      else if (k === 1) y = Math.sin(x * 6.28) * 0.4 * (0.6 + 0.4 * Math.sin(x)); else y = Math.sin(x * 20) * 0.15 + Math.sin(x * 7.3) * 0.2 * (1 + alarm);
      c.lineTo(i / 128 * w, h * (0.25 + k * 0.3) - y * h * 0.16);
    }
    c.stroke();
  }
}

export async function build(ctx) {
  const { root, V, R, variant, q, def } = ctx, LY = def.layout || {};
  const day = variant === 'day' || variant === 'bricked', bricked = variant === 'bricked', rich = full(R);
  const [M, W] = await Promise.all([load(ctx, 'lafayette'), day ? null : load(ctx, 'lafayette_wings')]);
  node(M, 'vestibule').visible = day; node(M, 'bricks').visible = bricked;
  for (const n of ['vestibule', 'bricks']) node(M, n).userData.contact = false;
  const chair = take(M, 'armchair');
  const props = { chair_a: chair, chair_b: chair.clone(), table1313: take(M, 'table1313'), sidetable: take(M, 'sidetable'), phone: take(M, 'phone'), water: take(M, 'water'), curtains: take(M, 'curtains'), door: door(M, 'door', 1.7), sidedoor: door(M, 'sidedoor', 1.7) };
  const glow = own(M, /glow_candle/); const glow0 = glow.emissiveIntensity;

  // Outside the windows.
  let sky = null, drops = null; const shafts = [], pools = [];
  if (!bricked) {
    sky = new THREE.Mesh(new THREE.PlaneGeometry(70, 35), new THREE.MeshBasicMaterial({ map: stormTex(day), fog: false })); place(sky, [3, 6, -24], 0, root); sky.userData.noGI = true;
    if (!day) { drops = new THREE.Mesh(new THREE.PlaneGeometry(20, 4), new THREE.MeshBasicMaterial({ map: rainGlass(), transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending })); drops.material.map.repeat.set(10, 1); place(drops, [3, 2, -4.22], 0, root); }
    if (q.detail > 0) for (const x of WINS) {
      shafts.push(shaft(ctx, { pos: [x, 2.3, -4.1], target: [x + 0.7, 0, 0.6], size: [1.3, 2.4], color: day ? 0xdfeee0 : 0x78b8c0, intensity: day ? 0.6 : 0.5, soft: 0.6 }));
      const p = pool(day ? 0xdfeee0 : 0x5fa0b0, 2.2, 3.5, day ? 0.1 : 0.1, [x + 0.4, 0.02, -1.8]); root.add(p); pools.push(p);
    }
  }
  const [wx, , wz] = LY.well || [-12.8, 0, 5.5];
  const L = lights(ctx, day ? [
    { pos: [0, 3.2, -3.2], target: [0, 0, 0.5], color: 0xe6f0e4, intensity: bricked ? 12 : 40, range: 16, angle: 1.1, shadow: true },
    { pos: [0, 3.3, 1.5], color: 0xf0e8d8, intensity: 14, range: 12 }, { pos: [-3.5, 2.5, -0.5], color: 0xd8e0d0, intensity: 6, range: 8 },
  ] : [
    { pos: [0.6, 3.8, -3.7], target: [0, 0.5, 0], color: 0x80b8c8, intensity: 40, range: 16, angle: 1.0, shadow: true },
    { pos: [0, 2.9, -0.5], color: 0xffc890, intensity: 6, range: 9 },
    { pos: [8.8, 3.2, 1.4], target: [10, 0.8, 0.8], color: 0xd8e8e4, intensity: 20, range: 10, angle: 0.9, penumbra: 0.8 },
    { pos: [-3, 2.6, 5.5], color: 0xffc890, intensity: 6, range: 10 },
    { pos: [-3.9, 2.3, 1.4], color: 0xffb070, intensity: 3.5, range: 7 },
    { pos: [8, 1.7, -2.5], color: 0x80d0b0, intensity: 2.5, range: 6 },
    { pos: [1.5, 2.3, 3.2], color: 0xffb070, intensity: 3.5, range: 7 },
    { pos: [wx, 5, wz], color: 0x9fc4c8, intensity: 18, range: 40 },
    { pos: [wx, -12, wz], color: 0x9fc4c8, intensity: 40, range: 30 },
    { pos: [wx, -22, wz], color: 0xb0d0d0, intensity: 60, range: 16 },
    { pos: [11.8, 1.8, -1.4], color: 0x60c8e0, intensity: 3, range: 5 },
    { pos: [8.6, 1.7, 2.6], color: 0x90d0c0, intensity: 2, range: 5 },
    { pos: [-7.5, 2.5, 5.5], color: 0xffc890, intensity: 3, range: 7 },
    { pos: [7.2, 2.8, 0.5], color: 0xd0dcd8, intensity: 5, range: 8 },
  ]);
  // Light down the stairwell from its skylight, through the operations room window and from the work lights.
  const work = (x, z, yaw) => ({ type: 'cone', pos: [x + Math.sin(yaw) * 0.1, 2.25, z + Math.cos(yaw) * 0.1], target: [x + Math.sin(yaw) * 4, 0.8, z + Math.cos(yaw) * 4], r0: 0.2, radius: 1.5, color: 0xd8f0f0, intensity: 0.6, soft: 0.9, falloff: 1.6 });
  const [wellRay, ...opsRays] = W ? fixedShafts(ctx, [
    { pos: [wx - 0.3, 7.9, wz - 0.4], target: [wx + 0.3, -12, wz + 0.4], size: [1.8, 3], color: 0x9fc4d0, intensity: 3, density: 0.12, soft: 0.8, falloff: 1.2 },
    { pos: [9.2, 2.3, -4.1], target: [9.8, 0, 0.2], size: [1.3, 2.4], color: 0x78b8c0, intensity: 0.9, soft: 0.6 },
    work(6.2, -2.6, 0.9), work(11.2, -3.3, -0.6), work(6.0, 3.2, 2.2),
  ]) : [];
  // Lights that serve one shot. They are dark at load so they do not shift the room's exposure.
  const spot = (color, o = {}) => (rich && q.detail > 0 ? R.addLight({ type: 'point', pos: [0, -60, 0], color, intensity: 0, range: 4, volumetric: 0, priority: 3, contact: false, ...o }) : null);
  const hz = haze(q.detail && !rich ? 8 : 0, [-4, 1, -3, 4, 3, 2], day ? 0xcccccc : 0x6a90a0, 0.25, 4); root.add(hz);

  // ---- operations room extras
  let glass = null, leads = null, web = null, scope = null, vitals = null, alarm = null, opsRoom = null, well = null, hall = null, pillcase = null, lid = null, keyL = null, fillL = null, alarmL = null;
  if (W) {
    opsRoom = node(W, 'opsroom'); well = node(W, 'stairwell'); hall = node(W, 'static');
    for (const m of meshes(W, /glow_led/)) m.material.emissiveIntensity = Math.min(m.material.emissiveIntensity, 1.2);
    props.opschair = take(W, 'opschair'); leads = take(W, 'leads'); props.opschair.add(leads); leads.visible = false;
    const mf = props.mirror = take(W, 'mirrorframe');
    glass = chevalGlass(ctx, 0.9, 1.7); glass.mesh.position.set(0, 1.2, 0); mf.add(glass.mesh);
    web = strands(ctx, glass, 2);
    scope = screen(0.64, 0.5, 384, drawScope, { k: 1 }); place(scope, LY.scope || [7.6, 1.32, -3.24], 0, root);
    const [vx, vy, vz, va] = LY.vitals || [11, 1.4, 2, -2.3];
    vitals = screen(0.44, 0.34, 256, drawVitals, { k: 1 }); place(vitals, [vx + Math.sin(va) * 0.01, vy, vz + Math.cos(va) * 0.01], va, root);
    alarm = halo(0xff2010, 2.5, 0, [9.5, 3.2, 0.5]); root.add(alarm);
    pillcase = take(W, 'pillcase'); lid = pillcase.getObjectByName('pillcase_lid'); pillcase.visible = false; root.add(pillcase); pristine(pillcase, props.phone, props.water);
    keyL = spot(0xffe2c4, { only: 'chars', specular: 0.2, fxShare: 0 }); fillL = spot(0xcfe8e8, { specular: 0.4 }); alarmL = spot(0xff2a14, { range: 9, flicker: 'pulse', rate: 1.2 });
  }

  // ---- the pills and their reflection in Morpheus's lenses
  const pillGeo = new THREE.CapsuleGeometry(0.0055, 0.013, 8, 16);
  const mk = (c, e) => { const m = new THREE.Mesh(pillGeo, new THREE.MeshPhysicalMaterial({ color: c, emissive: e, emissiveIntensity: 0.25, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.08, specularIntensity: 0.5 })); m.userData.finish = false; m.rotation.x = Math.PI / 2; return m; };
  const red = mk(0x900008, 0xff0010), blue = mk(0x0820a0, 0x1040ff); const pillsG = new THREE.Group(); pillsG.add(red, blue); pillsG.visible = false; root.add(pillsG);
  const lens = W ? lenses(ctx, { pill: k => (k > 0 ? red : blue), chair: props.chair_b, hide: [props.table1313, props.water, pillcase] }) : null;

  let bolt = 0, fl = 0, dim = 0, lastScope = -1, lastVitals = -1, age = 0;
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), nrm = new THREE.Vector3();
  const TIPS = ['middle3R', 'index3R'];
  // Strands between the glass and Neo's fingertips, laid once his pose is final.
  function drawOut(g, s, t) {
    const neo = s.touch && s.touchAt && g.actor('neo'), nf = neo && V.figure(neo);
    if (!nf?.bones?.handR) return web.hide();
    nf.root.updateMatrixWorld(true);
    nrm.set(0, 0, 1).transformDirection(glass.mesh.matrixWorld);
    const pull = s.pull || 0, U = glass.U, sc = nf.scale || 1;
    TIPS.forEach((n, i) => {
      const b = nf.bones[n];
      if (b) { b.localToWorld(v2.set(-0.021, -0.001, 0)); v4.set(-1, 0, 0).transformDirection(b.matrixWorld); } else { pointOf(nf, 'handR', v2); v4.copy(nrm).negate(); }
      // Each strand leaves the glass near the point of contact and snaps in its own time.
      glass.local(v2, v3); const join = clamp(v3.z / 0.08, 0, 0.85); v3.x = lerp(v3.x, U.touch.value.x, join); v3.y = lerp(v3.y, U.touch.value.y - 0.012, join); v3.z = 0.0005;
      glass.mesh.localToWorld(v1.copy(v3));
      const life = clamp(1 - (pull - [0.55, 0.35][i]) / [0.45, 0.4][i], 0, 1);
      web.set(i, v1, nrm, v2, v4, [0.0085, 0.0075][i] * sc, pull > 0.01 ? life : 0, t);
    });
  }
  const aim = (l, p, k, d) => { if (!l) return; if (!p) { l.intensity = 0; return; } l.position.set(p[0], p[1], p[2]); l.intensity = lux(R, k, d); l.distance = d * 4; };

  return view(ctx, { props,
    sync(p, o) {
      if (p.id === 'curtains') for (const c of o.children) if (/^cur/.test(c.name)) c.scale.x = 1 + p.state * 0.9;
      if (p.id === 'mirror' && glass) glass.U.heal.value = p.state;
    },
    tick(dt, rdt, g, s, t) {
      hz.userData.tick(t);
      if ((s.bolt || 0) !== bolt) { if ((s.bolt || 0) > bolt) fl = 1; bolt = s.bolt || 0; }
      fl = Math.max(0, fl - rdt * 2.2); const f = fl > 0 ? (fl > 0.75 || (fl > 0.4 && fl < 0.6) ? fl : fl * 0.3) * flashK(ctx) : 0;
      dim = damp(dim, s.dim || 0, 3, rdt || 1);
      const E = gain(R);
      if (!day) {
        L[0].set(1 + f * 5 - dim * 0.45); L[1].set((1 - dim * 0.75) * (0.96 + Math.sin(t * 9) * 0.02 + Math.sin(t * 23) * 0.02)); L[4].set(1 - dim * 0.7); L[6].set(1 - dim * 0.6);
        glow.emissiveIntensity = glow0 * (1 - dim * 0.6);
        sky.material.color.setScalar((0.55 + f * 4) * E); drops.material.map.offset.y = t * 0.3; drops.material.color.setScalar(E * (0.8 + f * 2));
        for (const b of shafts) b.set(1 + f * 2.5 - dim * 0.3);
        for (const p of pools) p.material.opacity = 0.08 + f * 0.2;
      }
      if (!W) return;
      bend(g, V, rdt);
      // Rooms behind a shut door are not drawn.
      const cx = V.camera.position.x, cz = V.camera.position.z;
      const sideOpen = (g.props.get('sidedoor')?.state ?? 1) > 0.01, frontOpen = (g.props.get('door')?.state ?? 1) > 0.01;
      const inOps = cx > 5.1, inHall = cz > 4.1 || cx < -5.1;
      opsRoom.visible = inOps || sideOpen; scope.visible = vitals.visible = opsRoom.visible;
      hall.visible = inHall || frontOpen; well.visible = hall.visible && (inHall || cx < 0);
      M.visible = !(inOps && !sideOpen) && !(inHall && !frontOpen);
      // Seen end-on from inside the well the shaft would only veil the view, so it thins there.
      if (wellRay) wellRay.set(well.visible ? (Math.abs(cx - wx) < 1.4 && Math.abs(cz - wz) < 2.2 ? 0.08 : 1) * (1 + f * 1.5) : 0);
      opsRays.forEach((r, i) => r.set(opsRoom.visible ? (i ? 1 : 1 + f * 2) : 0));
      props.chair_a.visible = props.chair_b.visible = M.visible && (g.props.get('chair_a')?.visible ?? true);
      if (!opsRoom.visible) { props.opschair.visible = props.mirror.visible = false; }
      leads.visible = !!s.wired;

      // the glass
      const U = glass.U, mp = g.props.get('mirror');
      U.time.value = t; U.heal.value = mp?.state || 0; U.lit.value = E;
      age = s.touch ? age + dt : 0; if (s.touch) U.age.value = age;
      U.ripple.value = damp(U.ripple.value, s.touch ? 1 : s.liquid ?? (U.heal.value >= 1 ? 0.25 : 0), s.touch ? 6 : 1.5, rdt || 1);
      U.dent.value = damp(U.dent.value, s.touch ? 0.6 + (s.pull || 0) * 0.6 : 0, 8, rdt || 1);
      U.pull.value = damp(U.pull.value, s.touch ? Math.min(1, (s.pull || 0) * 1.8) : 0, s.touch ? 8 : 3, rdt || 1);
      if (s.touchAt) { glass.local(v1.fromArray(s.touchAt), v2); U.touch.value.set(v2.x, v2.y); }

      if (opsRoom.visible) {
        if (t - lastScope > 0.08 || lastScope < 0) { scope.userData.draw(s.lock || 0, t, s.cur ?? 0.3, s.target ?? 0.7); lastScope = t; }
        if (t - lastVitals > 0.1 || lastVitals < 0) { vitals.userData.draw(s.alarm ? 1 : 0, t); lastVitals = t; }
        scope.material.color.setScalar(0.9 * E); vitals.material.color.setScalar(0.8 * E);
      }
      alarm.material.opacity = s.alarm ? (0.2 + 0.2 * Math.sin(t * 7)) * Math.max(0.3, flashK(ctx)) : 0;
      if (alarmL) { alarmL.position.set(9.0, 2.8, 0.2); alarmL.intensity = s.alarm ? lux(R, 0.5 * Math.max(0.3, flashK(ctx)), 3) : 0; }
      L[2].set(s.alarm ? 0.7 : 1);

      // pills rest in Morpheus's palms
      const mo = g.actor('morpheus'), fig = mo && V.figure(mo);
      pillsG.visible = (!!s.pills && !!mo) || !!s.inHand;
      if (pillsG.visible) {
        fig?.root.updateMatrixWorld(true);
        for (const [m, sd, k] of [[blue, 'R', -1], [red, 'L', 1]]) {
          const b = fig?.bones?.['hand' + sd], mid = fig?.bones?.['middle1' + sd];
          if (b && mid) { b.localToWorld(m.position.set(mid.position.x * 0.7, -0.022 * (fig.scale || 1), mid.position.z)); }
          else if (b) { pointOf(fig, 'hand' + sd, m.position); m.position.y += 0.015; }
          else m.position.set(mo.pos[0] + 0.45, 0.98, mo.pos[2] - k * 0.25);
          m.rotation.set(Math.PI / 2, 0, mo.yaw + 0.6 * k);
          m.scale.setScalar(s.sel === k ? 1.15 : 1);
          m.material.emissiveIntensity = (s.reflect ? 0.6 : 0.22) * liveGain(R);
          m.visible = !(s.taken === k);
        }
        const hb = s.inHand && V.figure(s.inHand)?.bones?.index3R;
        if (hb) { hb.localToWorld(red.position.set(-0.02, -0.008, 0)); red.visible = true; red.scale.setScalar(1); }
      }
      pillcase.visible = !!s.pillcase;
      if (s.pillcase) { pillcase.position.fromArray(s.pillcase); pillcase.rotation.y = Math.PI / 2; if (lid) lid.rotation.x = -1.9 * (s.caseOpen || 0); }
      if (keyL) keyL.color.set(s.reflect ? 0xc8e0d8 : 0xffe2c4);
      aim(keyL, s.keyL, s.keyK ?? 0.6, 1.6); aim(fillL, s.fillL, s.fillK ?? 0.4, 1.2);
    },
    late(dt, rdt, g, s) {
      if (!W) return;
      drawOut(g, s, glass.U.time.value);
      const mo = g.actor('morpheus');
      lens.update(s, g, mo, mo && V.figure(mo), rdt);
      if (opsRoom.visible && props.mirror.visible) glass.draw(rdt || 1, [props.mirror, ...web.list], s.glass ? 0 : q.detail > 1 ? 1 / 20 : 1 / 8);
    },
    dispose() { glass?.dispose(); lens?.dispose(); },
  });
}
