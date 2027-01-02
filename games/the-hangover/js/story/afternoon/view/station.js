import { Kit, PI, label, random } from './kit.js';
import { KIT, FURN, shell, onWall, panelLight, SANS } from './parts.js';

const blue = '#2f5f9a';
function cityMap(c, W, H) {
  const r = random(3); c.fillStyle = '#e8e0c8'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) { c.fillStyle = r.pick(['#d8d0b0', '#c8d8b0', '#e8d0b8']); c.fillRect(r() * W, r() * H, W * 0.15, H * 0.15); }
  c.strokeStyle = '#a8a090'; c.lineWidth = 1.5; for (let i = 0; i < 24; i++) { c.beginPath(); c.moveTo(i * W / 24, 0); c.lineTo(i * W / 24 + r.range(-8, 8), H); c.moveTo(0, i * H / 16); c.lineTo(W, i * H / 16 + r.range(-8, 8)); c.stroke(); }
  c.strokeStyle = '#d88a30'; c.lineWidth = 6; c.beginPath(); c.moveTo(W * 0.3, 0); c.bezierCurveTo(W * 0.5, H * 0.4, W * 0.4, H * 0.6, W * 0.7, H); c.moveTo(0, H * 0.45); c.lineTo(W, H * 0.55); c.stroke();
  c.fillStyle = '#c02020'; for (let i = 0; i < 14; i++) { c.beginPath(); c.arc(r() * W, r() * H, 5, 0, 7); c.fill(); }
  label(c, 'Las Vegas', W / 2, H * 0.5, H * 0.16, 'rgba(30,30,30,.75)');
}
function board(c, W, H) {
  c.fillStyle = '#f2f4f4'; c.fillRect(0, 0, W, H); const r = random(8);
  label(c, 'ACADEMY ORIENTATION', W * 0.3, H * 0.14, H * 0.08, '#1a3a8a', { font: SANS });
  ['1. Roll call', '2. Station tour', '3. Live demonstration', '4. Lunch'].forEach((t, i) => label(c, t, W * 0.06, H * (0.3 + i * 0.13), H * 0.07, '#222', { font: SANS, align: 'left', weight: 400 }));
  c.strokeStyle = '#c02020'; c.lineWidth = 4; c.beginPath(); c.ellipse(W * 0.24, H * 0.56, W * 0.22, H * 0.08, 0, 0, 7); c.stroke();
  c.strokeStyle = '#1a3a8a'; c.strokeRect(W * 0.6, H * 0.25, W * 0.3, H * 0.5); c.beginPath(); c.moveTo(W * 0.62, H * 0.7); c.lineTo(W * 0.85, H * 0.3); c.stroke();
  for (let i = 0; i < 8; i++) { c.fillStyle = 'rgba(80,80,90,.05)'; c.fillRect(r() * W, r() * H, W * 0.2, H * 0.1); }
}
function flag(c, W, H) {
  for (let i = 0; i < 13; i++) { c.fillStyle = i % 2 ? '#f0f0f0' : '#b02030'; c.fillRect(0, i * H / 13, W, H / 13 + 1); }
  c.fillStyle = '#28346a'; c.fillRect(0, 0, W * 0.42, H * 7 / 13); c.fillStyle = '#fff';
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) c.fillRect(W * (0.03 + i * 0.065), H * (0.05 + j * 0.1), W * 0.02, W * 0.02);
}
function notices(c, W, H) {
  const r = random(5); c.fillStyle = '#a07a50'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 16; i++) { c.save(); c.translate(r.range(0.1, 0.9) * W, r.range(0.15, 0.85) * H); c.rotate(r.range(-0.15, 0.15)); c.fillStyle = r.pick(['#fff', '#fff', '#f8f0a0', '#c8e0f8', '#f8c8c8']); c.fillRect(-W * 0.06, -H * 0.12, W * 0.12, H * 0.24); c.fillStyle = '#555'; for (let j = 0; j < 6; j++) c.fillRect(-W * 0.045, -H * 0.08 + j * H * 0.03, W * r.range(0.04, 0.09), 2); c.restore(); }
}
function heights(c, W, H) {
  c.fillStyle = '#d8dcdc'; c.fillRect(0, 0, W, H); c.fillStyle = '#222';
  for (let i = 0; i <= 24; i++) { const y = H - i * H / 24; c.fillRect(0, y, i % 4 ? W * 0.5 : W, i % 4 ? 2 : 4); if (i % 4 === 0 && i) label(c, `${Math.floor(i / 4) + 2}'`, W * 0.08, y - 12, 22, '#222', { font: SANS }); }
}

export async function build(ctx) {
  const k = new Kit(ctx, 13); await k.load(KIT);
  const [iv, br, h0] = ctx.def.rooms, hall = { ...h0, r: [-12, 0.03, 13, 7] };
  k.env({ ceiling: 3.3, box: [-12, 0, -11, 13, 3.3, 7], sun: false, autoLight: false, probe: { pos: [6, 1.6, -6], box: [-1, 0, -11, 13, 3.3, 0] }, ambient: 0.45, ambientTint: [0.84, 1.0, 1.1],
    exposure: -0.15, autoExposure: 0.4, key: 0.15, tint: [0.9, 1.01, 1.07], sat: 0.85, contrast: 1.18, shadows: [-0.01, 0.004, 0.01], highlights: [-0.008, 0.01, 0.012],
    charFill: 0.08, rim: { color: '#c8f0f0', power: 0.25 }, vignette: 0.55, haze: 0.006, shotLight: { preset: 'top', fill: 0.28, elevation: 50 } });
  const wall = k.m('drywall', { color: '#8fb2bc', wear: 1.5, dirt: 2 }), low = k.m('drywall', { color: '#6f98a8', wear: 2, dirt: 2 }), trim = k.m('painted_metal', blue);
  const st = { wall, wainscot: low, wainscotH: 1.2, trim, base: k.m('rubber'), floor: k.m('linoleum', { tint: '#b8c0c4', scale: 0.8 }), ceil: 'ceiling_tile', casing: trim };
  const day = k.glow('#d8f0f4', 1.0), tube = '#dcefff';
  const top = (x, y, z, power, o = {}) => { panelLight(k, x, y, z, 0, tube); if (power) k.light([x, y - 0.15, z], tube, power, 8, { at: [x, 0, z], angle: 0.95, pen: 0.9, glow: 0.2, ...o }); };
  shell(k, iv, { ...st, windows: [{ side: 'n', at: -6.5, w: 3.2, y0: 1.0, y1: 2.4, blinds: true, drop: 0.95, back: day }, { side: 'w', at: -3.6, w: 2.4, y0: 1.0, y1: 2.4, blinds: true, drop: 0.9, back: day }] });
  shell(k, br, { ...st, windows: [{ side: 'e', at: -3.5, w: 4, y0: 1.1, y1: 2.5, blinds: true, drop: 0.7, back: day }] });
  shell(k, hall, { ...st, skip: '', y: 0.002, extra: [...iv.doors, ...br.doors].map(d => ({ ...d, side: 'n' })) });
  k.dress(FURN);

  // ---- holding hall
  k.rod('steel', [-8, 0.75, 6.9], [-4, 0.75, 6.9], 0.02); for (const x of [-8, -6, -4]) k.rod('steel', [x, 0.75, 6.9], [x, 0.75, 7], 0.02);
  const sign = (s, w = 1.2, h = 0.3, o = {}) => k.text(s, w, h, { fg: '#fff', bg: blue, font: SANS, px: 256, ...o });
  onWall(k, hall.r, 's', -6, () => { k.quad(sign('HOLDING AREA', 2, 0.4), 0, 2.2, 0.02, 2, 0.4); k.decal('poster', [3.2, 1.7, 0.02], [0, 0, 1]); k.decal('poster3', [-3.2, 1.7, 0.02], [0, 0, 1]); k.decal('scuff', [0.5, 0.5, 0.02], [0, 0, 1]); });
  onWall(k, hall.r, 's', 1.5, () => { k.box('wood_light', 0, 1.25, 0.02, 2.4, 1.2, 0.04); k.quad(k.sign('notices', 2, 1, notices), 0, 1.3, 0.045, 2.3, 1.1); });
  onWall(k, hall.r, 's', 10, () => { // payphone
    k.box('steel', 0, 1.0, 0.1, 0.5, 0.8, 0.2, { b: 0.02 }); k.box('rubber', -0.12, 1.3, 0.23, 0.07, 0.24, 0.06); k.quad(sign('PHONE 50¢', 0.4, 0.12), 0.03, 1.62, 0.205, 0.4, 0.12);
    for (let i = 0; i < 12; i++) k.box('chrome', 0.04 + (i % 3) * 0.05, 1.25 + (i / 3 | 0) * 0.05, 0.21, 0.035, 0.035, 0.02, { b: 0 });
    k.tube('steel', [[-0.12, 1.3, 0.23], [-0.15, 1.05, 0.3], [0, 1.1, 0.2]], 0.01);
  });
  onWall(k, hall.r, 'n', -2, () => k.quad(k.sign('heights', 1, 1.2, heights, { px: 256 }), 0, 0.6, 0.03, 1.5, 1.8));
  onWall(k, hall.r, 'n', -8, () => { k.quad(k.sign('notices', 2, 1, notices), 0, 1.4, 0.03, 2, 1); k.decal('notice', [1.6, 1.7, 0.02], [0, 0, 1]); });
  onWall(k, hall.r, 'n', 9.5, () => { k.quad(sign('BOOKING', 2.4, 0.5), 0, 2.4, 0.02, 2.4, 0.5); for (let i = 0; i < 3; i++) k.at(-1.6 + i * 1.6, 0, 0.3, 0, () => FURN.cabinet(k, 1.4, 1.8, 0.5)); });
  onWall(k, hall.r, 'n', 3.5, () => { k.decal('poster2', [0, 1.8, 0.02], [0, 0, 1]); k.decal('poster4', [1, 1.8, 0.02], [0, 0, 1]); });
  for (const [s, x] of [['w', 4.2], ['e', 4.2]]) onWall(k, hall.r, s, x, () => { k.box(trim, 0, 0, 0.03, 1.8, 2.2, 0.06); k.box('steel', 0, 0, 0.065, 0.02, 2.2, 0.01, { b: 0 }); for (const q of [-0.45, 0.45]) k.box(day, q, 1.3, 0.065, 0.3, 0.5, 0.01, { b: 0 }); k.decal('sign_exit', [0, 2.5, 0.02], [0, 0, 1]); });
  k.box('glass', 9.5, 1.1, 1.3, 5, 1.0, 0.02, { b: 0 });
  for (const x of [8, 10.8]) { k.box('lacquer', x, 1.1, 1.7, 0.5, 0.35, 0.05); k.quad(k.glow('#80b0e0', 0.8), x, 1.13, 1.67, 0.44, 0.28, { ry: PI }); }
  k.clutter('office', [8.6, 1.4, 10.2, 1.9], { y: 1.1, count: 6 });
  for (let x = -10; x <= 12; x += 4) top(x, 3.2, 3.5, 20);
  k.scatter(['scuff', 'stain', 'gum'], 10, [-11, 0.5, 12, 6.5], { opacity: 0.35 });

  // ---- interview room
  for (const m of ['i1', 'i2', 'i3', 'o1', 'o2']) { const [x, , z, h] = ctx.def.marks[m]; FURN.chair(k, x, z, h); }
  k.clutter('office', [-7.5, -3.6, -6.9, -3.4], { y: 0.76, count: 2, only: ['folder', 'pen'] });
  k.box('steel', -6.5, 0.76, -3.75, 0.2, 0.01, 0.06); k.torus('steel', -6.5, 0.78, -3.75, 0.05, 0.01, { rx: 0 });
  top(-7.3, 3, -3.6, 0); top(-5.7, 3, -3.6, 0);
  k.light([-6.5, 2.85, -3.6], tube, 30, 9, { at: [-6.5, 0, -3.6], angle: 0.95, pen: 0.9, shadow: true, priority: 4, glow: 0.2 });
  k.light([-9.6, 1.9, -3.6], '#d0ecff', 12, 8, { at: [-6.5, 1.1, -3.6], angle: 0.9, pen: 1, glow: 0 });
  onWall(k, iv.r, 'e', -3.6, () => { k.box('steel', 0, 0.95, 0.02, 2.6, 1.3, 0.04); k.quad(k.m('lacquer', { color: '#10161a', rough: 0.05, metal: 0.8 }), 0, 1.0, 0.045, 2.5, 1.2); });
  k.shaft([-6.5, 2.2, -6.9], [-6.5, 0.8, -4], [3, 1.2], '#d8f0f4', 0.2);
  k.ball('lacquer', -3.4, 2.85, -6.6, 0.1);

  // ---- briefing room
  onWall(k, br.r, 'n', 6, () => {
    k.box('brushed_metal', 0, 0.95, 0.02, 4.4, 1.5, 0.04); k.quad(k.sign('wboard', 3, 1, board, { px: 1024, rough: 0.2, kind: 'plain' }), 0, 1.0, 0.045, 4.3, 1.4);
    k.box('brushed_metal', 0, 0.93, 0.07, 4.4, 0.03, 0.1);
    k.cyl('plastic', 0, 2.75, 0.03, 0.2, 0.05, { rx: PI / 2 }); k.box('rubber', 0, 2.77, 0.07, 0.015, 0.14, 0.01, { b: 0 }); k.box('rubber', 0.05, 2.77, 0.07, 0.1, 0.015, 0.01, { b: 0 });
  });
  const map = k.sign('citymap', 3, 2, cityMap);
  onWall(k, br.r, 'n', 1.6, () => { k.box('wood_dark', 0, 1.2, 0.02, 2.5, 1.7, 0.04); k.quad(map, 0, 1.25, 0.045, 2.4, 1.6); });
  onWall(k, br.r, 'n', 10.4, () => { k.box('wood_light', 0, 1.2, 0.02, 2.4, 1.2, 0.04); k.quad(k.sign('notices', 2, 1, notices), 0, 1.25, 0.045, 2.3, 1.1); });
  onWall(k, br.r, 's', 7, () => { k.quad(map, 0, 1.3, 0.03, 2.4, 1.6); k.decal('poster', [-3, 1.9, 0.02], [0, 0, 1]); k.decal('poster3', [3, 1.9, 0.02], [0, 0, 1]); k.decal('vent', [4.5, 2.9, 0.02], [0, 0, 1]); });
  onWall(k, br.r, 'w', -2, () => k.decal('poster2', [0, 1.9, 0.02], [0, 0, 1]));
  const flagM = k.sign('flag', 3, 2, flag, { double: true, px: 256, kind: 'cloth' }), stateM = k.m('fabric', { color: '#1c3a8a', double: true });
  for (const [x, m] of [[0.0, flagM], [12.2, stateM]]) {
    k.cyl('brass', x, 0, -10.6, 0.18, 0.05); k.cyl('wood_dark', x, 0, -10.6, 0.02, 2.7); k.ball('gold', x, 2.75, -10.6, 0.05);
    k.grid(m, 10, 6, (u, v) => [x + 0.03 + u * 0.35, 2.6 - v * 0.5 - u * 1.1, -10.6 + Math.sin(u * 9) * 0.06 * u + u * 0.1]);
  }
  for (const [kind, x, z] of ctx.def.props) if (kind === 'desk') k.clutter('office', [x - 1.2, z - 0.25, x + 1.2, z + 0.25], { y: 0.76, count: 3, only: ['mug', 'pen', 'folder', 'binder'] });
  for (const x of [2, 6, 10]) for (const z of [-8.5, -5, -2]) top(x, 3.3, z, z < -8 ? 26 : 16, x === 6 && z < -8 ? { shadow: true, priority: 3 } : {});
  k.scatter(['scuff', 'stain'], 8, [0, -10, 12, -1], { opacity: 0.3 });
  return k.done();
}
