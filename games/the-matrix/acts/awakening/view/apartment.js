import { THREE, load, take, own, lights, view, halo, door, screen, place, canvasTex, beam, aimBeam, rng, shaft, full, gain, lerp } from './kit.js';

function drawTerm(c, w, h, mode = '', n = 0, t = 0) {
  c.fillStyle = '#020805'; c.fillRect(0, 0, w, h);
  if (mode === 'search') {
    const r = rng(2); c.fillStyle = '#0b3a34'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) { const x = 20 + i * 90, y = 20 + i * 50; c.fillStyle = '#7fd8c0'; c.fillRect(x, y, 280, 220); c.fillStyle = '#062018'; c.font = 'bold 26px serif'; c.fillText(['MANHUNT', 'WHO IS HE?', 'REWARD'][i], x + 12, y + 36); for (let j = 0; j < 20; j++) c.fillRect(x + 12, y + 56 + j * 8, 120 + r() * 120, 3); }
  } else {
    c.font = 'bold 40px "Courier New", monospace'; c.fillStyle = '#5dffa8'; c.shadowColor = '#3f8'; c.shadowBlur = 14; c.textBaseline = 'top';
    const words = mode.split(' '); let line = '', y = 110; const out = [];
    for (const wd of words) { if (c.measureText(line + wd).width > w - 90) { out.push(line); line = ''; } line += wd + ' '; } out.push(line);
    let left = n, cx = 36, cy = y;
    for (const l of out) { const p = l.slice(0, Math.max(0, left)); c.fillText(p, 36, y); if (left >= 0) { cx = 36 + c.measureText(p).width; cy = y; } left -= l.length; y += 54; }
    if ((t * 1.8) % 1 < 0.55) c.fillRect(cx + 2, cy, 22, 40); c.shadowBlur = 0;
  }
  c.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
}
export const rabbitTex = (skin = true) => canvasTex(512, 512, (c, w, h) => {
  c.scale(2, 2);
  // While the stand-in costume covers the shoulder, a soft patch of skin carries the ink.
  if (skin) {
    c.fillStyle = '#c49a84'; c.fillRect(0, 0, 256, 256);
    const r = rng(4); for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '150,90,80' : '230,190,170'},0.06)`; c.beginPath(); c.arc(r() * 256, r() * 256, 4 + r() * 14, 0, 7); c.fill(); }
    const g = c.createRadialGradient(128, 128, 84, 128, 128, 126); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); c.globalCompositeOperation = 'destination-out'; c.fillStyle = g; c.fillRect(0, 0, 256, 256); c.globalCompositeOperation = 'source-over';
  }
  // A white rabbit sitting in profile, drawn as one flowing outline.
  const body = new Path2D('M78 168 C70 140 88 112 118 108 C132 106 140 100 146 92 C150 84 160 80 170 84 C182 88 192 100 194 110 C195 116 190 120 182 121 C174 122 168 124 166 132 C166 146 162 160 156 172 L172 176 C178 178 178 186 170 186 L140 186 C138 182 138 180 136 180 L132 186 L96 186 C88 186 84 180 86 176 Z');
  const ear1 = new Path2D('M150 90 C138 70 128 48 132 36 C136 28 146 36 152 50 C158 64 162 76 162 86 Z');
  const ear2 = new Path2D('M162 86 C162 66 166 44 174 36 C181 30 184 42 182 56 C180 70 176 82 172 90 Z');
  const tail = new Path2D(); tail.arc(78, 166, 12, 0, 7);
  c.translate(128, 124); c.scale(0.95, 0.95); c.translate(-132, -112); c.lineJoin = 'round'; c.lineCap = 'round';
  // Fine dark linework with hatched shading and a faint wash of white ink, drawn apart so overlaps stay clean.
  const ink = document.createElement('canvas'); ink.width = ink.height = 512; const k = ink.getContext('2d');
  k.setTransform(c.getTransform()); k.lineJoin = 'round'; k.lineCap = 'round';
  const parts = [tail, ear2, ear1, body];
  for (const p of parts) {
    k.globalCompositeOperation = 'destination-out'; k.fillStyle = '#000'; k.fill(p); k.globalCompositeOperation = 'source-over';
    k.fillStyle = 'rgba(245,238,228,0.6)'; k.fill(p); k.strokeStyle = '#2b2a33'; k.lineWidth = 3.8; k.stroke(p);
  }
  k.save(); k.clip(body); k.strokeStyle = 'rgba(43,42,51,0.5)'; k.lineWidth = 1.3; k.beginPath();
  const r = rng(9);
  for (let i = 0; i < 150; i++) { const x = 74 + r() * 100, y = 150 + r() * 40 - (x < 100 ? (100 - x) * 1.2 : 0); k.moveTo(x, y); k.lineTo(x + 5 + r() * 4, y + 3 + r() * 3); }
  for (let i = 0; i < 40; i++) { const x = 160 + r() * 34, y = 112 + r() * 12; k.moveTo(x, y); k.lineTo(x + 4, y + 2); }
  k.stroke(); k.restore();
  k.strokeStyle = '#2b2a33'; k.lineWidth = 2.2;
  k.stroke(new Path2D('M140 46 C146 60 152 72 155 84')); k.stroke(new Path2D('M175 48 C172 60 170 72 169 84'));
  k.stroke(new Path2D('M104 184 C92 168 98 142 120 138 C138 136 146 156 138 178'));
  k.stroke(new Path2D('M150 150 C150 162 148 172 146 184'));
  k.fillStyle = '#2b2a33'; k.beginPath(); k.ellipse(172, 100, 3.2, 3.6, 0, 0, 7); k.fill(); k.beginPath(); k.arc(192, 111, 2.4, 0, 7); k.fill();
  k.lineWidth = 1.6; k.stroke(new Path2D('M190 116 q-4 4 -9 2')); k.stroke(new Path2D('M186 113 l14 -2 M186 115 l13 3'));
  c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(ink, 0, 0);
}, 'rabbit' + skin);

// Find the surface behind a figure's left shoulder and lay a decal over it, following its curve.
function pinTattoo(fig, tat) {
  const B = fig.bones, arm = B.upperArmL, chest = B.upperChest || B.chest; if (!arm || !chest) return false;
  fig.root.updateMatrixWorld(true);
  const a = arm.getWorldPosition(new THREE.Vector3()), c = chest.getWorldPosition(new THREE.Vector3());
  const back = new THREE.Vector3(0, 0, -1).transformDirection(chest.matrixWorld), up = new THREE.Vector3(0, 1, 0).transformDirection(chest.matrixWorld);
  const k = (fig.height || 1.7) / 1.7, aim = a.clone().lerp(c, 0.36).addScaledVector(up, 0.035 * k);
  const skins = []; fig.root.traverse(o => { if (o.isMesh && o.visible && o !== tat && !o.material?.transparent && !/hair|lash|glass/i.test(o.name)) { if (o.isSkinnedMesh) { o.computeBoundingSphere(); } skins.push(o); } });
  const ray = new THREE.Raycaster(), dir = back.clone().negate(); ray.far = 0.7;
  const cast = p => { ray.set(p.clone().addScaledVector(back, 0.5), dir); try { return ray.intersectObjects(skins, false)[0]; } catch { return null; } };
  const hit = cast(aim);
  const pos = hit ? hit.point.clone() : aim.clone().addScaledVector(back, 0.1 * k);
  const bare = !!hit && /body|skin/i.test(hit.object.name || '');
  const size = (bare ? 0.115 : 0.13) * k;
  const m = new THREE.Matrix4().lookAt(pos.clone().add(back), pos, up).setPosition(pos), inv = m.clone().invert();
  const geo = new THREE.PlaneGeometry(size, size, 8, 8), P = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(m); const h = hit && cast(v);
    const z = h ? THREE.MathUtils.clamp(h.point.applyMatrix4(inv).z, -0.04, 0.03) : -(P.getX(i) ** 2) * 5;
    P.setZ(i, z + 0.004);
  }
  geo.computeVertexNormals(); tat.geometry.dispose(); tat.geometry = geo;
  tat.material.map = tat.material.emissiveMap = rabbitTex(!bare); tat.material.needsUpdate = true;
  chest.add(tat); tat.matrix.copy(new THREE.Matrix4().copy(chest.matrixWorld).invert().multiply(m)); tat.matrix.decompose(tat.position, tat.quaternion, tat.scale);
  return true;
}

export async function build(ctx) {
  const { root, def, variant, V } = ctx, LY = def.layout, morning = variant === 'morning';
  const M = await load(ctx, 'apartment');
  const atlas = own(M, /scr_atlas/); const a0 = atlas.emissiveIntensity;
  const props = { door: door(M, 'door', 1.75), chair: take(M, 'chair'), book: take(M, 'book'), phone: take(M, 'phone'), clock: take(M, 'clock') };
  const lid = props.book.getObjectByName('book_lid'), rx = props.phone.getObjectByName('phone_rx'), cordAt = new THREE.Vector3();
  const term = screen(LY.screenSize[0], LY.screenSize[1], 512, drawTerm, { k: 1.4 }); place(term, LY.screen, 0, root);
  const clk = screen(0.17, 0.05, 256, (c, w, h, on = true) => { c.fillStyle = '#050505'; c.fillRect(0, 0, w, h); if (on) { c.fillStyle = '#40ff70'; c.shadowColor = '#2f6'; c.shadowBlur = 8; c.font = 'bold 64px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('9:18', w / 2, h / 2 + 4); } }, { k: 1.5 });
  clk.position.set(0, 0.04, 0.072); props.clock.add(clk);
  const [wx, wy, wz] = LY.window;
  const out = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ color: morning ? new THREE.Color(1.6, 1.8, 1.7) : new THREE.Color(0.04, 0.07, 0.1) })); place(out, [wx - 0.6, wy, wz], Math.PI / 2, root);
  if (full(ctx.R)) shaft(ctx, { type: 'blinds', pos: [wx, wy, wz], target: [-0.5, 0.2, wz + 0.4], size: [1.2, 1.3], color: morning ? 0xdff0e8 : 0x6080b0, intensity: morning ? 0.6 : 0.25 });
  else if (ctx.q.detail > 0) root.add(aimBeam(beam(morning ? 0xdff0e8 : 0x5080a0, 4, 0.6, 1.2, morning ? 0.2 : 0.1), [wx, wy + 0.3, wz], [-0.5, 0, wz + 0.3]));
  const L = lights(ctx, [
    { pos: [-1.3, 1.25, -2.0], color: 0x70f0b0, intensity: morning ? 0.4 : 1.1, range: 6, specular: 0.2 },
    { pos: [-1.5, 1.4, 2.25], color: 0xffb070, intensity: morning ? 0.4 : 3.2, range: 6, shadow: 'down' },
    { pos: [2.2, 2.6, 4.1], color: 0xffd0a0, intensity: 5, range: 8 },
    { pos: [0.8, 2.6, 0.2], color: morning ? 0xe0f0e8 : 0x8a9a88, intensity: morning ? 6 : 1.5, range: 8 },
    { pos: [-3, 2, 0.9], color: morning ? 0xe0f0ff : 0x6080b0, intensity: morning ? 10 : 2, range: 7 },
    { pos: [2.9, 1.3, -1.0], color: 0xffc080, intensity: morning ? 0.3 : 2.2, range: 5 },
    { pos: [1.5, 1.8, 4.9], color: 0xff4020, intensity: 1.5, range: 4 },
    { pos: [2.2, 1.9, -1.7], color: 0xffe0c0, intensity: 2.5, range: 3 },
  ]);
  L[7].set(0);
  if (!morning) { root.add(halo(0xffc080, 0.5, 0.5, [-1.45, 1.25, 2.55]), halo(0x70f0b0, 1.4, 0.08, [-1.3, 1.05, -2.2])); }
  else atlas.emissiveIntensity = a0 * 0.1;
  const tg = new THREE.PlaneGeometry(0.12, 0.12, 6, 6), tp = tg.attributes.position; for (let i = 0; i < tp.count; i++) tp.setZ(i, -(tp.getX(i) ** 2) * 5);
  tg.computeVertexNormals();
  const tat = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ map: rabbitTex(), transparent: true, roughness: 0.6, emissive: 0xffffff, emissiveMap: rabbitTex(), emissiveIntensity: 0.02, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  tat.name = 'awkTattoo'; tat.visible = false; tat.userData.character = true; root.add(tat); let pinned = null;
  // Security chain across the gap, and the wad of cash passed through it.
  const brass = new THREE.MeshStandardMaterial({ color: 0x8a7040, metalness: 0.8, roughness: 0.4 }), NL = 56;
  const chain = new THREE.InstancedMesh(new THREE.TorusGeometry(0.007, 0.002, 4, 8).scale(1.5, 1, 1), brass, NL); chain.frustumCulled = false; chain.visible = false; root.add(chain);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 0.012), brass); place(plate, [1.2, 1.42, 2.755], 0, root);
  const cm = new THREE.Matrix4(), cq = new THREE.Quaternion(), ce = new THREE.Euler(), cv = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const layChain = v => {
    const th = v * 1.75, ax = 1.2, az = 2.75, bx = 2.35 - 0.95 * Math.cos(th) - 0.03 * Math.sin(th), bz = 2.9 - 0.95 * Math.sin(th) - 0.03 * Math.cos(th);
    const len = Math.hypot(bx - ax, bz - az), sag = Math.max(0.01, (0.62 - len) * 0.5), yaw = -Math.atan2(bz - az, bx - ax);
    for (let i = 0; i < NL; i++) { const u = (i + 0.5) / NL; cv.set(lerp(ax, bx, u), 1.42 - sag * 4 * u * (1 - u), lerp(az, bz, u)); ce.set(i % 2 ? Math.PI / 2 : 0, yaw, Math.atan2(-sag * 4 * (1 - 2 * u), len), 'YZX'); chain.setMatrixAt(i, cm.compose(cv, cq.setFromEuler(ce), one)); }
    chain.instanceMatrix.needsUpdate = true;
  };
  const cashTex = canvasTex(128, 56, (c, w, h) => { c.fillStyle = '#8fa088'; c.fillRect(0, 0, w, h); c.strokeStyle = '#3d5440'; c.lineWidth = 3.4; c.strokeRect(5, 5, w - 10, h - 10); c.fillStyle = '#5d7460'; c.beginPath(); c.ellipse(w / 2, h / 2, 16, 20, 0, 0, 7); c.fill(); c.fillStyle = '#2c4030'; c.font = 'bold 14px serif'; c.fillText('100', 10, 22); c.fillText('100', w - 36, h - 10); }, 'cash');
  const cash = new THREE.Group(), bill = new THREE.MeshStandardMaterial({ map: cashTex, roughness: 0.9 }), edge = new THREE.MeshStandardMaterial({ color: 0x9aa890, roughness: 0.9 });
  const wad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.07), [edge, edge, bill, bill, edge, edge]); cash.add(wad, new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.032, 0.072), new THREE.MeshStandardMaterial({ color: 0xc8b080, roughness: 0.8 })));
  cash.visible = false; root.add(cash);
  let mode = null, t0 = 0, key = '', blink = null;
  return view(ctx, { props,
    sync(p, o) { if (p.id === 'book' && lid) lid.rotation.z = p.state * 2.6; },
    tick(dt, rdt, g, s, t) {
      const m = s.screen ?? '';
      if (m !== mode) { mode = m; t0 = t; }
      const n = Math.floor((t - t0) * 22), k = `${m}|${Math.min(n, m.length)}|${(t * 1.8) % 1 < 0.55}`;
      if (k !== key) { key = k; term.userData.draw(m, n, t); }
      term.visible = !morning;
      if (!morning) { atlas.emissiveIntensity = a0 * (m === 'search' || s.screen === undefined ? 1 : 0.35); L[0].set((m === 'search' ? 1.3 : 0.8) + Math.sin(t * 13) * 0.03); }
      const on = !s.alarm || (t * 1.5) % 1 < 0.75; if (on !== blink) { blink = on; clk.userData.draw(on); }
      const bk = g.props.get('book'); L[7].set(s.book ? 1 : 0); if (s.book && bk) L[7].move([bk.pos[0] + 0.3, bk.pos[1] + 0.7, bk.pos[2] + 0.4]);
      term.material.color.setScalar(1.1 * Math.min(1.5, gain(ctx.R)));
      props.phone.children.forEach(c => { c.position.x = s.ring && (t % 2.4) < 1.2 ? Math.sin(t * 90) * 0.003 : 0; });
      // Lifted receiver: the cord runs from the handset back to the base.
      const held = s.offHook && V.figs?.get(g.actor('neo'))?.held?.handR?.obj;
      if (rx) rx.visible = !s.offHook;
      if (held?.userData) held.userData.cordEnd = props.phone.getWorldPosition(cordAt);
      const dr = g.props.get('door'); chain.visible = !!s.chain && !!dr; if (chain.visible) layChain(dr.state);
      cash.visible = !!s.cash; if (s.cash) { cash.position.fromArray(s.cash); cash.rotation.set(-1.25, 0.2, 0.5); }
      const dj = s.tattoo && g.actor('dujour'), f = dj && V.figure(dj);
      if (f && pinned !== f) { if (pinTattoo(f, tat)) pinned = f; else { root.add(tat); tat.position.fromArray(dj.at(-0.12, 1.36, -0.1)); tat.rotation.set(0, dj.yaw + Math.PI, 0); } }
      if (!f && pinned) { pinned = null; root.add(tat); tat.scale.setScalar(1); }
      tat.visible = !!f;
    } });
}
