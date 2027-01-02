import { THREE, load, take, own, lights, view, halo, door, screen, place, beam, aimBeam, rng, shaft, full, gain, lerp, pristine, damp } from './kit.js';
import { loadInk, inkSkin } from './tattoo.js';
import { surfaceMaterial } from './surfaces.js';

function drawTerm(c, w, h, mode = '', n = 0, t = 0) {
  c.fillStyle = '#010503'; c.fillRect(0, 0, w, h);
  if (mode === 'search') {
    const r = rng(2); c.fillStyle = '#0b3a34'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) { const x = 20 + i * 90, y = 20 + i * 50; c.fillStyle = '#7fd8c0'; c.fillRect(x, y, 280, 220); c.fillStyle = '#062018'; c.font = 'bold 26px serif'; c.fillText(['MANHUNT', 'WHO IS HE?', 'REWARD'][i], x + 12, y + 36); for (let j = 0; j < 20; j++) c.fillRect(x + 12, y + 56 + j * 8, 120 + r() * 120, 3); }
  } else {
    // Faint phosphor haze on the tube, and one line of type near the top left.
    const hz = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.6); hz.addColorStop(0, '#0a1c12'); hz.addColorStop(1, '#020604'); c.fillStyle = hz; c.fillRect(0, 0, w, h);
    c.font = 'bold 24px "Courier New", monospace'; c.fillStyle = '#50ff98'; c.shadowColor = '#2f8'; c.shadowBlur = 12; c.textBaseline = 'top';
    const words = mode.split(' '); let line = '', y = 110; const out = [];
    for (const wd of words) { if (c.measureText(line + wd).width > w - 70) { out.push(line); line = ''; } line += wd + ' '; } out.push(line);
    let left = n, cx = 40, cy = y;
    for (const l of out) { const p = l.slice(0, Math.max(0, left)); c.fillText(p, 40, y); if (left >= 0) { cx = 40 + c.measureText(p).width; cy = y; } left -= l.length; y += 34; }
    if (n < mode.length || (t * 1.8) % 1 < 0.55) c.fillRect(cx + 2, cy + 2, 13, 24); c.shadowBlur = 0;
  }
  c.fillStyle = 'rgba(0,0,0,0.3)'; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
  const v = c.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.68); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.85)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
}

export async function build(ctx) {
  const { root, def, variant, V } = ctx, LY = def.layout, morning = variant === 'morning';
  const M = await load(ctx, 'apartment');
  const atlas = own(M, /scr_atlas/); const a0 = atlas.emissiveIntensity;
  const props = { door: door(M, 'door', 1.75), chair: take(M, 'chair'), book: take(M, 'book'), phone: take(M, 'phone'), clock: take(M, 'clock') }; pristine(props.book, props.phone, props.clock);
  const lid = props.book.getObjectByName('book_lid'), rx = props.phone.getObjectByName('phone_rx'), cordAt = new THREE.Vector3();
  const term = screen(LY.screenSize[0], LY.screenSize[1], 512, drawTerm, { k: 1.4 }); place(term, LY.screen, 0, root);
  // Bow the picture like the face of a tube.
  { const [w, h] = LY.screenSize, geo = new THREE.PlaneGeometry(w, h, 12, 10), P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, 0.012 * Math.cos(P.getX(i) / w * Math.PI) * Math.cos(P.getY(i) / h * Math.PI)); geo.computeVertexNormals(); term.geometry.dispose(); term.geometry = geo; }
  const clk = screen(0.17, 0.05, 256, (c, w, h, on = true) => { c.fillStyle = '#050505'; c.fillRect(0, 0, w, h); if (on) { c.fillStyle = '#40ff70'; c.shadowColor = '#2f6'; c.shadowBlur = 8; c.font = 'bold 64px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('9:18', w / 2, h / 2 + 4); } }, { k: 1.5 });
  clk.position.set(0, 0.04, 0.072); props.clock.add(clk);
  const [wx, wy, wz] = LY.window;
  const out = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ color: morning ? new THREE.Color(1.6, 1.8, 1.7) : new THREE.Color(0.04, 0.07, 0.1) })); place(out, [wx - 0.6, wy, wz], Math.PI / 2, root);
  if (full(ctx.R)) shaft(ctx, { type: 'blinds', pos: [wx, wy, wz], target: [-0.5, 0.2, wz + 0.4], size: [1.2, 1.3], color: morning ? 0xdff0e8 : 0x70a890, intensity: morning ? 0.6 : 0.3, slats: 14, open: 0.4 });
  // Hall light falling through the doorway while the door stands open.
  const spill = full(ctx.R) && ctx.q.detail > 0 ? shaft(ctx, { pos: [1.8, 1.3, 3.0], target: [1.6, 0, 0.9], size: [1.0, 1.6], color: 0xd8dcb8, intensity: 0.8, soft: 0.7 }) : null; spill?.set(0);
  const lampRay = !morning && full(ctx.R) && ctx.q.detail > 1 ? shaft(ctx, { type: 'cone', pos: [-1.43, 1.24, 2.55], target: [-1.4, 0.9, 2.45], r0: 0.07, radius: 0.3, color: 0xe8dcc0, intensity: 1.2, soft: 0.8 }) : null;
  if (!full(ctx.R) && ctx.q.detail > 0) root.add(aimBeam(beam(morning ? 0xdff0e8 : 0x5080a0, 4, 0.6, 1.2, morning ? 0.2 : 0.1), [wx, wy + 0.3, wz], [-0.5, 0, wz + 0.3]));
  // At night the monitors are the main source. The rest of the room keeps a few small, directional pools.
  const spot = (pos, target, color, intensity, range, angle, o = {}) => ({ pos, target, color, intensity, range, angle, penumbra: 0.8, beam: false, volumetric: 0, ...o });
  const L = lights(ctx, morning ? [
    { pos: [-1.3, 1.25, -2.0], color: 0x70f0b0, intensity: 0.4, range: 6, specular: 0.2 },
    { pos: [-1.5, 1.4, 2.25], color: 0xe8dcc0, intensity: 0.3, range: 6, shadow: 'down' },
    { pos: [2.2, 2.6, 4.1], color: 0xd8e4c8, intensity: 3.6, range: 7 },
    { pos: [0.8, 2.6, 0.2], color: 0xd8ece4, intensity: 4, range: 8 },
    { pos: [-3, 2, 0.9], color: 0xd8f0f0, intensity: 8, range: 7 },
    { pos: [2.9, 1.3, -1.0], color: 0xe0dcc4, intensity: 0.2, range: 5 },
    { pos: [1.5, 1.8, 4.9], color: 0xff5030, intensity: 0.5, range: 3 },
    { pos: [2.2, 1.9, -1.7], color: 0xe4ecd8, intensity: 2.2, range: 3 },
  ] : [
    spot([-1.3, 1.15, -2.25], [-1.3, 0.9, -1.0], 0x90f0b8, 1.6, 5, 1.0, { specular: 0.3, radius: 0.15 }),
    spot([-1.45, 1.3, 2.5], [-1.5, 0.5, 1.9], 0xe8d8b0, 4, 5, 0.8, { shadow: true }),
    spot([2.0, 2.75, 4.4], [1.6, 0.5, 3.3], 0xe0dcb8, 9, 7, 0.8, { shadow: true }),
    spot([0.8, 2.8, 0.2], [0.8, 0, 0.2], 0x8aa090, 4, 7, 1.0, { specular: 0.3 }),
    spot([-3.3, 2.2, 0.9], [-1.2, 0.4, 1.3], 0x78a898, 6, 6, 0.55),
    spot([2.95, 1.35, -1.0], [3.0, 0.8, -0.5], 0xe0d4b4, 2, 4, 0.8),
    { pos: [1.5, 2.3, 4.9], color: 0xd8c890, intensity: 1.2, range: 3.5, volumetric: 0 },
    spot([2.2, 1.9, -1.7], [2.2, 1.2, -2.15], 0xf0e4c8, 1.1, 3, 0.3),
    // Spill from the side monitors onto the desk.
    spot([-1.3, 2.3, -1.5], [-1.3, 0.7, -1.8], 0xd8f0dc, 7.5, 5, 0.7, { only: 'world', specular: 0.5 }),
  ]);
  L[7].set(0);
  const glow = halo(0x70f0b0, 1.2, 0.06, [-1.3, 1.05, -2.2]), camDir = new THREE.Vector3(), bulb = halo(0xf0e0c0, 0.5, 0.3, [-1.45, 1.25, 2.55]);
  if (!morning) root.add(bulb, glow);
  else atlas.emissiveIntensity = a0 * 0.1;
  let house = 1;
  const inkTex = morning ? null : await loadInk(ctx.R); let ink = null, inked = null;
  // Security chain across the gap, and the wad of cash passed through it.
  const brass = new THREE.MeshStandardMaterial({ color: 0x9a8048, metalness: 1, roughness: 0.4 }), NL = 56;
  const chain = new THREE.InstancedMesh(new THREE.TorusGeometry(0.007, 0.002, 4, 8).scale(1.5, 1, 1), brass, NL); chain.frustumCulled = false; chain.visible = false; root.add(chain);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 0.012), brass); place(plate, [1.2, 1.42, 2.755], 0, root);
  const cm = new THREE.Matrix4(), cq = new THREE.Quaternion(), ce = new THREE.Euler(), cv = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const layChain = v => {
    const th = v * 1.75, ax = 1.2, az = 2.75, bx = 2.35 - 0.95 * Math.cos(th) - 0.03 * Math.sin(th), bz = 2.9 - 0.95 * Math.sin(th) - 0.03 * Math.cos(th);
    const len = Math.hypot(bx - ax, bz - az), sag = Math.max(0.01, (0.62 - len) * 0.5), yaw = -Math.atan2(bz - az, bx - ax);
    for (let i = 0; i < NL; i++) { const u = (i + 0.5) / NL; cv.set(lerp(ax, bx, u), 1.42 - sag * 4 * u * (1 - u), lerp(az, bz, u)); ce.set(i % 2 ? Math.PI / 2 : 0, yaw, Math.atan2(-sag * 4 * (1 - 2 * u), len), 'YZX'); chain.setMatrixAt(i, cm.compose(cv, cq.setFromEuler(ce), one)); }
    chain.instanceMatrix.needsUpdate = true;
  };
  const cash = new THREE.Group(), bill = await surfaceMaterial(ctx.R, 'cash'), edge = new THREE.MeshStandardMaterial({ color: 0x9aa890, roughness: 0.9 });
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
      // Close on the darkened monitor its own spill would light the bezel brighter than the text.
      const cam = ctx.R.camera, close = !morning && s.screen !== undefined && m !== 'search' && cam.position.z > LY.screen[2]
        && cam.position.distanceTo(term.position) < 1.1 && cam.getWorldDirection(camDir).z < -0.8;
      if (!morning) {
        const busy = m === 'search' || s.screen === undefined;
        atlas.emissiveIntensity = a0 * (busy ? 1.5 : 0.4);
        L[0].set(close ? 0.02 : (m === 'search' ? 1.3 : 0.9) + Math.sin(t * 13) * 0.03); glow.visible = !close;
        L[8].set(close ? 0.03 : busy ? 1 : 0.35);
        // `house` turns the room's other lamps down while the monitors carry the scene.
        house = damp(house, s.house ?? 1, 8, rdt || 1);
        for (const i of [1, 3, 4, 5]) L[i].set(house);
        bulb.material.opacity = 0.3 * house; lampRay?.set(house);
      }
      const on = !s.alarm || (t * 1.5) % 1 < 0.75; if (on !== blink) { blink = on; clk.userData.draw(on); }
      const bk = g.props.get('book'); L[7].set(s.book ? 1 : 0); if (s.book && bk) { L[7].move([bk.pos[0] - 0.5, bk.pos[1] + 0.6, bk.pos[2] + 0.35]); L[7].aim(bk.pos); }
      term.material.color.setScalar((close ? 1.8 : 1.3) * Math.min(1.5, gain(ctx.R)));
      props.phone.children.forEach(c => { c.position.x = s.ring && (t % 2.4) < 1.2 ? Math.sin(t * 90) * 0.003 : 0; });
      // Lifted receiver: the cord runs from the handset back to the base.
      const held = s.offHook && V.figs?.get(g.actor('neo'))?.held?.handR?.obj;
      if (rx) rx.visible = !s.offHook;
      if (held?.userData) held.userData.cordEnd = props.phone.getWorldPosition(cordAt);
      const dr = g.props.get('door'); spill?.set(dr && !s.hush ? dr.state : 0); chain.visible = !!s.chain && !!dr; if (chain.visible) layChain(dr.state);
      cash.visible = !!s.cash; if (s.cash) { cash.position.fromArray(s.cash); cash.rotation.set(-1.25, 0.2, 0.5); }
      const dj = s.tattoo && g.actor('dujour'), f = dj && V.figure(dj);
      if (f && inked !== f) { ink?.drop(); inked = f; ink = inkSkin(f, inkTex); }
      ink?.set(f ? (s.hush ? 1 : 2) : 0);   // bolder while the player has to find it
      L[2].set(s.hush ? 0.25 : 1); L[6].set(s.hush ? 0 : 1);
    },
    dispose() { ink?.drop(); } });
}
