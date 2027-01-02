import { THREE, load, take, own, lights, view, halo, door, screen, place, canvasTex, beam, aimBeam, rng } from './kit.js';

function drawTerm(c, w, h, mode = '', n = 0, t = 0) {
  c.fillStyle = '#020805'; c.fillRect(0, 0, w, h);
  if (mode === 'search') {
    const r = rng(2); c.fillStyle = '#0b3a34'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) { const x = 20 + i * 90, y = 20 + i * 50; c.fillStyle = '#7fd8c0'; c.fillRect(x, y, 280, 220); c.fillStyle = '#062018'; c.font = 'bold 26px serif'; c.fillText(['MANHUNT', 'WHO IS HE?', 'REWARD'][i], x + 12, y + 36); for (let j = 0; j < 20; j++) c.fillRect(x + 12, y + 56 + j * 8, 120 + r() * 120, 3); }
  } else {
    c.font = 'bold 25px monospace'; c.fillStyle = '#5dffa8'; c.shadowColor = '#3f8'; c.shadowBlur = 10; c.textBaseline = 'top';
    const words = mode.split(' '); let line = '', y = 120; const out = [];
    for (const wd of words) { if (c.measureText(line + wd).width > w - 70) { out.push(line); line = ''; } line += wd + ' '; } out.push(line);
    let left = n, cx = 36, cy = y;
    for (const l of out) { const p = l.slice(0, Math.max(0, left)); c.fillText(p, 36, y); if (left >= 0) { cx = 36 + c.measureText(p).width; cy = y; } left -= l.length; y += 36; }
    if ((t * 1.8) % 1 < 0.55) c.fillRect(cx + 2, cy, 14, 26); c.shadowBlur = 0;
  }
  c.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
}
export const rabbitTex = () => canvasTex(256, 256, (c, w, h) => {
  c.fillStyle = '#c99a80'; c.beginPath(); c.ellipse(128, 128, 120, 120, 0, 0, 7); c.fill();
  const g = c.createRadialGradient(128, 128, 70, 128, 128, 122); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); c.globalCompositeOperation = 'destination-out'; c.fillStyle = g; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
  const shape = () => { c.beginPath(); c.ellipse(120, 160, 52, 38, -0.2, 0, 7); c.moveTo(190, 120); c.ellipse(165, 122, 28, 24, 0, 0, 7); c.moveTo(160, 70); c.ellipse(150, 72, 9, 36, -0.25, 0, 7); c.moveTo(180, 75); c.ellipse(172, 76, 9, 34, 0.25, 0, 7); c.moveTo(84, 150); c.arc(70, 150, 14, 0, 7); c.moveTo(170, 190); c.ellipse(150, 192, 26, 9, 0, 0, 7); };
  c.lineWidth = 7; c.strokeStyle = '#151515'; shape(); c.stroke(); c.fillStyle = '#f4f4ee'; shape(); c.fill(); c.fillStyle = '#151515'; c.beginPath(); c.arc(174, 118, 4, 0, 7); c.fill();
}, 'rabbit');

export async function build(ctx) {
  const { root, def, variant, V } = ctx, LY = def.layout, morning = variant === 'morning';
  const M = await load(ctx, 'apartment');
  const atlas = own(M, /scr_atlas/); const a0 = atlas.emissiveIntensity;
  const props = { door: door(M, 'door', 1.75), chair: take(M, 'chair'), book: take(M, 'book'), phone: take(M, 'phone'), clock: take(M, 'clock') };
  const lid = props.book.getObjectByName('book_lid');
  const term = screen(LY.screenSize[0], LY.screenSize[1], 512, drawTerm, { k: 1.4 }); place(term, LY.screen, 0, root);
  const clk = screen(0.17, 0.05, 256, (c, w, h, on = true) => { c.fillStyle = '#050505'; c.fillRect(0, 0, w, h); if (on) { c.fillStyle = '#40ff70'; c.shadowColor = '#2f6'; c.shadowBlur = 8; c.font = 'bold 64px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('9:18', w / 2, h / 2 + 4); } }, { k: 1.5 });
  clk.position.set(0, 0.04, 0.072); props.clock.add(clk);
  const [wx, wy, wz] = LY.window;
  const out = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ color: morning ? new THREE.Color(1.6, 1.8, 1.7) : new THREE.Color(0.05, 0.1, 0.12) })); place(out, [wx - 0.6, wy, wz], Math.PI / 2, root);
  if (ctx.q.detail > 0) root.add(aimBeam(beam(morning ? 0xdff0e8 : 0x5080a0, 4, 0.6, 1.2, morning ? 0.15 : 0.08), [wx, wy + 0.3, wz], [-0.5, 0, wz + 0.3]));
  const L = lights(ctx, [
    { pos: [-1.3, 1.3, -1.7], color: 0x50ffa0, intensity: morning ? 0.5 : 3.2, range: 6 },
    { pos: [-1.5, 1.35, 2.3], color: 0xffc080, intensity: morning ? 0.5 : 2.6, range: 6, shadow: true },
    { pos: [2.2, 2.6, 4.1], color: 0xffd8a0, intensity: 5, range: 8 },
    { pos: [0.8, 2.6, 0.2], color: morning ? 0xe0f0e8 : 0x6a9a90, intensity: morning ? 6 : 1.6, range: 8 },
    { pos: [-3, 2, 0.9], color: morning ? 0xe0f0ff : 0x5080b0, intensity: morning ? 10 : 2, range: 7 },
  ]);
  if (!morning) { root.add(halo(0xffc080, 0.5, 0.6, [-1.45, 1.25, 2.55]), halo(0x50ffa0, 1.6, 0.12, [-1.3, 1.05, -2.2])); }
  else atlas.emissiveIntensity = a0 * 0.1;
  const tat = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshStandardMaterial({ map: rabbitTex(), transparent: true, roughness: 0.6, emissive: 0xffffff, emissiveMap: rabbitTex(), emissiveIntensity: 0.25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  tat.visible = false; root.add(tat);
  let mode = null, t0 = 0, key = '', blink = null; const v = new THREE.Vector3();
  return view(ctx, { props,
    sync(p, o) { if (p.id === 'book' && lid) lid.rotation.z = p.state * 2.6; },
    tick(dt, rdt, g, s, t) {
      const m = s.screen ?? '';
      if (m !== mode) { mode = m; t0 = t; }
      const n = Math.floor((t - t0) * 22), k = `${m}|${Math.min(n, m.length)}|${(t * 1.8) % 1 < 0.55}`;
      if (k !== key) { key = k; term.userData.draw(m, n, t); }
      term.visible = !morning;
      if (!morning) { atlas.emissiveIntensity = a0 * (m === 'search' || s.screen === undefined ? 1 : 0.35); L[0].set((m === 'search' ? 1.3 : 0.8) + Math.sin(t * 13) * 0.03); }
      const on = !s.alarm || (t * 2) % 1 < 0.6; if (on !== blink) { blink = on; clk.userData.draw(on); }
      props.phone.children.forEach(c => { c.position.x = s.ring && (t % 2.4) < 1.2 ? Math.sin(t * 90) * 0.003 : 0; });
      const dj = s.tattoo && g.actor('dujour'); tat.visible = !!dj;
      if (dj) {
        const f = V.figure(dj), b = f?.bones?.upperArmL;
        if (b) { b.getWorldPosition(v); tat.position.set(v.x - Math.sin(dj.yaw) * 0.075 - Math.cos(dj.yaw) * 0.03, v.y - 0.07, v.z - Math.cos(dj.yaw) * 0.075 + Math.sin(dj.yaw) * 0.03); }
        else tat.position.fromArray(dj.at(-0.17, 1.36, -0.08));
        tat.rotation.set(0, dj.yaw + Math.PI + 0.3, 0);
      }
    } });
}
