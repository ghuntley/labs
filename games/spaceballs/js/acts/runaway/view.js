// Views for act runaway: set builders, model factories, screens and activity dressing.
import { prop, text, wrapText } from '../../app/kit.js';

const PI = Math.PI;

async function bay(B) {
  const R = B.rand, hull = 0x8a9098, dark = 0x3a3e46;
  B.room(24, 9.2, 28, { wall: 'panel', ceil: 'hull', wt: hull, ct: 0x50545a, floor: 'deckplate', mirror: { k: 0.5, blur: 1.5 } });
  B.ribs('paint', 24, 9.2, 28, { every: 4, t: 0.7, depth: 0.6, knee: 1.6, tint: dark });
  // the well glows beneath the lift
  B.box('light', 0, 0.005, 4, 5.6, 0.02, 9.6, [0.1, 0.4, 1], { shadow: false });
  for (const s of [-1, 1]) {
    B.box('gunmetal', s * 3, 0, 4, 0.4, 0.25, 10.4, dark); B.box('gunmetal', 0, 0, 4 + s * 5, 6.4, 0.25, 0.4, dark);
    B.hazard([s * 3.7, 0, -1.7], [s * 3.7, 0, 9.7], 0.8); B.hazard([-3.7, 0, 4 + s * 5.7], [3.7, 0, 4 + s * 5.7], 0.8);
  }
  B.decal('chevrons', 0, -4, 2, { yaw: 0 }); B.decal('chevrons', 0, -8, 2, { yaw: PI });
  B.pool(0, 4, 7, 0x3090ff, 0.3, { y: 0.03 });
  for (let z = -12; z < 12; z += 4) {
    for (const s of [-1, 1]) {
      const yaw = -s * PI / 2, x = s * 12;
      B.box('light', x - s * 0.1, 3, z + 2, 0.1, 2.4, 2.2, [0.6, 0.75, 1], { shadow: false });
      for (let i = 0; i < 4; i++) B.box('gunmetal', x - s * 0.18, 3 + i * 0.6, z + 2, 0.1, 0.06, 2.3, dark);
      B.card('wash', x - s * 0.05, 4.2, z + 2, yaw, 4, 5, 0x80a0ff, 0.2);
      if ((z / 4) % 2) B.greebles(x, 1.9, z + 2, yaw, 3, 1.2); else B.vent(x, 1.9, z + 2, yaw, 2, 1);
    }
    B.fixture('panel', 0, 9.2, z + 2, { w: 6, d: 1.4, light: false, color: 0xd8e8ff });
  }
  for (const s of [-1, 1]) {
    B.pipes([[s * 11.2, 6.2, -13.8], [s * 11.2, 6.2, 13.8]], 3, { step: [0, 0.4, 0], r: 0.14, wall: [s * 0.8, 0, 0], valve: true });
    B.duct([[s * 6, 8.5, -14], [s * 6, 8.5, 14]], 1, 0.6);
    // side galleries
    B.box('rivet', s * 11, 0, 0, 2, 1.1, 28, hull);
    B.railing([s * 10.05, 1.1, -13.5], [s * 10.05, 1.1, 13.5], { tint: 0xc0a040 });
    B.lightStrip([s * 9.98, 0.3, -13], [s * 9.98, 0.3, 13], { n: [-s, 0, 0], color: 0x90b8ff, wash: 0.5 });
    for (let z = -10; z <= 10; z += 5) { B.model('runaway/console', s * 9.3, 0, z, { yaw: -s * PI / 2 }); B.blob(s * 9.3, z, 0.8, 1.2); }
    B.cables([s * 10.5, 7.6, -8], [s * 10.5, 7.6, 0], 4, { sag: 0.9 });
  }
  B.model('runaway/blastdoor', 0, 0, -13.8); B.model('runaway/blastdoor', 0, 0, 13.8, { yaw: PI });
  for (const [x, z] of [[-8, -12], [-6.6, -12.6], [8, 12], [8.4, -12], [-8, 12.4]]) { B.model('runaway/crate', x, 0, z, { yaw: R() * 3 }); B.blob(x, z, 1); }
  B.model('runaway/crate', -8, 1.1, -12, { yaw: 0.4, s: 0.8 });
  B.crates(6, 0, 12.5, 4, { yaw: 0.4 }); B.crates(-6, 0, 12.6, 3); for (let i = 0; i < 4; i++) B.barrel(6.2 + (i % 2) * 0.7, 0, -12.6 + (i >> 1) * 0.7);
  for (const s of [-1, 1]) { B.greebles(s * 7, 4, 14, PI, 4, 3); B.greebles(s * 7, 4, -14, 0, 4, 3); B.fixture('beacon', s * 4, 5.5, 14, { yaw: PI, light: false }); }
  B.sign(['CAPTURE BAY 4', 'NO REFUNDS ON HOSTAGES'], 0, 7.2, 13.85, 7, 1.6, { yaw: PI, bg: '#14161a', fg: '#ffcc44', style: 'lightbox', font: 'tech' });
  B.stencil('MIND THE BEAM', 0, 0.01, -6, 0, 4, { flat: true, style: 'stencil', tint: 0xe0b020 });
  B.wallDecal('emblem', -3.8, 3.6, 13.95, PI, 1.4);
  B.grime([-9, -13, 9, 13], 26, { kinds: ['oil', 'scuff', 'grime', 'scorch', 'smear', 'skid'], min: 1, max: 3 });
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
