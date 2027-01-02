// Views for act runaway: set builders, model factories, screens and activity dressing.
import { prop, text, wrapText } from '../../app/kit.js';

const PI = Math.PI;

async function bay(B) {
  const R = B.rand, hull = 0x8a9098, dark = 0x3a3e46;
  // floor around the lift well
  
  B.room(24, 9.2, 28, { wall: 'metal', ceil: 'metal', wt: hull, ct: dark, floor: 'floor' });
  // the well glows beneath the lift
  B.box('glow', 0, 0.005, 4, 5.6, 0.02, 9.6, [0.03, 0.15, 0.45], { shadow: false });
  for (const s of [-1, 1]) { B.box('steel', s * 3, 0, 4, 0.4, 0.25, 10.4, dark); B.box('steel', 0, 0, 4 + s * 5, 6.4, 0.25, 0.4, dark); B.decal('hazard', s * 3.7, 4, 1, { h: 10, yaw: 0 }); B.decal('hazard', 0, 4 + s * 5.7, 7, { h: 1, yaw: 0 }); }
  // ribs and light panels
  for (let z = -12; z <= 12; z += 4) {
    for (const s of [-1, 1]) {
      B.box('steel', s * 11.6, 0, z, 0.8, 9, 0.7, dark); B.box('steel', s * 10.6, 7.6, z, 3, 0.5, 0.6, dark, { rz: s * 0.7, mid: true });
      B.box('glow', s * 11.9, 3, z + 2, 0.1, 2.4, 2.2, [0.25, 0.32, 0.45], { shadow: false });
      for (let i = 0; i < 4; i++) B.box('steel', s * 11.82, 3 + i * 0.6, z + 2, 0.1, 0.06, 2.3, dark);
      B.cyl('steel', s * 11.7, 6.4, z + 2, 0.18, 4, 0x707880, { rx: PI / 2, mid: true }); B.cyl('steel', s * 11.7, 6.9, z + 2, 0.1, 4, 0xa08040, { rx: PI / 2, mid: true });
    }
    B.box('steel', 0, 8.6, z, 24, 0.6, 0.7, dark);
  }
  for (let i = -3; i <= 3; i++) for (let j = 0; j < 6; j++) B.box('glow', i * 1.3, 9.1, -1 + j * 1.6, 1, 0.05, 1.2, [0.5, 0.55, 0.65], { shadow: false });
  // side galleries
  for (const s of [-1, 1]) {
    B.box('metal', s * 11, 0, 0, 2, 1.1, 28, hull); B.box('steel', s * 10.05, 2.1, 0, 0.08, 0.08, 28, 0xc0a040);
    for (let z = -13; z <= 13; z += 2) B.box('steel', s * 10.05, 1.1, z, 0.07, 1, 0.07, 0xc0a040);
    for (let z = -10; z <= 10; z += 5) { B.model('runaway/console', s * 9.3, 0, z, { yaw: -s * PI / 2 }); B.blob(s * 9.3, z, 0.8, 1.2); }
  }
  B.model('runaway/blastdoor', 0, 0, -13.8); B.model('runaway/blastdoor', 0, 0, 13.8, { yaw: PI });
  for (const [x, z] of [[-8, -12], [-6.6, -12.6], [8, 12], [8.4, -12], [-8, 12.4]]) { B.model('runaway/crate', x, 0, z, { yaw: R() * 3 }); B.blob(x, z, 1); }
  B.model('runaway/crate', -8, 1.1, -12, { yaw: 0.4, s: 0.8 });
  B.sign(['CAPTURE BAY 4', 'NO REFUNDS ON HOSTAGES'], 0, 6.6, 13.9, 7, 1.6, { yaw: PI, fg: '#ffcc44' });
  B.sign('MIND THE BEAM', -11.85, 6, -6, 4, 0.7, { yaw: PI / 2, fg: '#66ccff' });
  B.scatter(26, [-9, -13, 9, 13], (x, y, z) => { if (Math.abs(x) < 4 && z > -2 && z < 10) return false; B.decal(R.pick(['oil', 'scuff', 'grime', 'scorch', 'stain']), x, z, R.range(1, 3)); });
  for (let i = 0; i < 8; i++) B.wallDecal(R.pick(['grime', 'drip', 'scuff']), (i % 2 ? 1 : -1) * 11.98, 2, -11 + i * 3, i % 2 ? -PI / 2 : PI / 2, 2.5);
  B.light(0, 7, 4, 0xd8e8ff, 30, 22); B.light(0, 0.8, 4, 0x3090ff, 16, 12); B.light(0, 5, -8, 0xa0c0ff, 18, 18); B.light(-8, 4, 8, 0xff6040, 8, 10); B.light(8, 4, -6, 0xff6040, 8, 10);
  B.shaft([0, 9, 4], [0, 0, 4], 3, 0x90b8ff, 0.12, 4.5);
}

const crawl = prop((K, p) => {
  const logo = K.canvas(16, 4, (c, w, h) => { c.shadowColor = '#40a0ff'; c.shadowBlur = 30; text(c, 'SPACEBALLS', w / 2, h / 2, w * 0.92, h * 0.8, '#bfe6ff'); }, 0, 0, 20, { px: 1024, alpha: true, ry: PI, glow: 1.6 });
  const tilt = K.group(0, -5, 9); tilt.rotation.set(0, PI, 0); const plane = K.group(0, 0, 0, tilt); plane.rotation.x = -0.95;
  const paras = p.data.lines || [];
  const sheet = K.canvas(12, 24, (c, w, h) => {
    let y = 60; c.textAlign = 'center'; c.fillStyle = '#7cc8ff';
    paras.slice(0, 4).forEach((s, i) => {
      c.font = `italic 700 46px Georgia, serif`;
      for (const l of wrapText(c, s, w - 40)) { c.fillText(l, w / 2, y); y += 60; } y += 70;
    });
    c.font = '700 12px Georgia, serif'; c.fillText(paras[4] || '', w / 2, y);
  }, 0, 0, 0, { px: 768, alpha: true, in: plane, glow: 1.5 });
  return (dt, p) => {
    const l = p.st.logo, k = p.st.k;
    logo.visible = l > 0 && l < 2; logo.material.opacity = Math.min(1, l); logo.position.z = 20 + Math.max(0, l - 1) * 400;
    sheet.visible = k > 0 && k < 1.3; sheet.position.y = -13 + k * 30; sheet.material.opacity = k > 1 ? Math.max(0, 1 - (k - 1) / 0.3) : 1;
  };
});

export const sets = { bay };
export const models = { crawl };
export const screens = {};
export const plays = {};
