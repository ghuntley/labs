// Markings painted on fleet models.
import { text, rr, heart, star, hazard, scuff, font } from './decal.js';

const rnd = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);

export function scorch(seed = 5) {
  return (c, w, h) => {
    const r = rnd(seed);
    for (let i = 0; i < 26; i++) {
      const a = r() * 6.28, d = r() * w * 0.22, x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d, q = w * (0.1 + r() * 0.18);
      const g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, 'rgba(12,10,8,.55)'); g.addColorStop(1, 'rgba(12,10,8,0)');
      c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2);
    }
    c.fillStyle = 'rgba(5,5,5,.9)'; star(c, w / 2, h / 2, w * 0.12, 9, 0.55); c.fill();
    c.strokeStyle = 'rgba(160,150,140,.5)'; c.lineWidth = w * 0.01; c.stroke();
  };
}
export const plate = (label, top = 'SPACE') => (c, w, h) => {
  c.fillStyle = '#e8e4d8'; rr(c, 2, 2, w - 4, h - 4, h * 0.12); c.fill(); c.strokeStyle = '#30406a'; c.lineWidth = h * 0.05; c.stroke();
  text(c, top, 0, h * 0.06, w, h * 0.24, { fill: '#a02020', f: 'cond' });
  text(c, label, w * 0.06, h * 0.28, w * 0.88, h * 0.66, { fill: '#20305a', f: 'cond', size: 1 });
};
export const sticker = (lines, o = {}) => (c, w, h) => {
  c.fillStyle = o.bg || '#f2f0ea'; rr(c, 1, 1, w - 2, h - 2, h * 0.1); c.fill();
  text(c, lines, w * 0.04, h * 0.08, w * 0.92, h * 0.84, { fill: o.fg || '#111', f: o.f || 'cond', size: 1 });
  if (o.worn !== false) scuff(c, w, h, 50, 7, 0.5);
};
export const stencil = (lines, fill = '#222', f = 'cond') => (c, w, h) => { text(c, lines, w * 0.03, h * 0.05, w * 0.94, h * 0.9, { fill, f, size: 1 }); scuff(c, w, h, 80, 11, 0.6); };

function eagleBadge(c, w, h) {
  const x = w / 2, y = h / 2, R = w * 0.48;
  c.fillStyle = '#3a2414'; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill();
  c.fillStyle = '#d9b878'; c.beginPath(); c.arc(x, y, R * 0.93, 0, 7); c.fill();
  c.fillStyle = '#e8a040'; c.beginPath(); c.arc(x, y - R * 0.1, R * 0.42, 0, 7); c.fill();
  text(c, '5', x - R * 0.3, y - R * 0.5, R * 0.6, R * 0.6, { f: 'retro', fill: '#7a3a18', size: 1 });
  // a spread-winged bird
  c.fillStyle = '#3a2414';
  for (const s of [-1, 1]) {
    c.beginPath(); c.moveTo(x, y + R * 0.05);
    c.quadraticCurveTo(x + s * R * 0.4, y - R * 0.45, x + s * R * 0.82, y - R * 0.3);
    for (let i = 0; i < 5; i++) { const t = i / 5; c.lineTo(x + s * R * (0.74 - t * 0.6), y + R * (-0.05 + t * 0.3)); c.lineTo(x + s * R * (0.62 - t * 0.55), y + R * (-0.12 + t * 0.25)); }
    c.closePath(); c.fill();
  }
  c.beginPath(); c.ellipse(x, y + R * 0.12, R * 0.13, R * 0.25, 0, 0, 7); c.fill();
  c.beginPath(); c.moveTo(x - R * 0.15, y + R * 0.5); c.lineTo(x, y + R * 0.25); c.lineTo(x + R * 0.15, y + R * 0.5); c.fill();
  c.fillStyle = '#f4ecd8'; c.beginPath(); c.arc(x, y - R * 0.1, R * 0.1, 0, 7); c.fill();
  c.fillStyle = '#e0a020'; c.beginPath(); c.moveTo(x + R * 0.06, y - R * 0.13); c.lineTo(x + R * 0.2, y - R * 0.08); c.lineTo(x + R * 0.06, y - R * 0.05); c.fill();
  // arched title
  c.fillStyle = '#3a2414'; c.font = font('retro', R * 0.26); c.textAlign = 'center'; c.textBaseline = 'middle';
  const arc = (s, a0, span, rad, flip) => [...s].forEach((ch, i) => { const a = a0 + (i / (s.length - 1) - 0.5) * span; c.save(); c.translate(x + Math.cos(a) * rad, y + Math.sin(a) * rad); c.rotate(a + (flip ? -Math.PI / 2 : Math.PI / 2)); c.fillText(ch, 0, 0); c.restore(); });
  arc('EAGLE 5', -Math.PI / 2, 1.7, R * 0.74);
  c.fillStyle = '#8a2a18'; c.fillRect(x - R * 0.7, y + R * 0.5, R * 1.4, R * 0.24);
  text(c, 'HERO FOR HIRE', x - R * 0.66, y + R * 0.52, R * 1.32, R * 0.2, { fill: '#f4e4c0', size: 1 });
  scuff(c, w, h, 40, 3, 0.35);
}

// An invented service emblem: a ringed planet over chevrons.
function emblem(c, w, h, col) {
  const x = w / 2, y = h / 2, R = Math.min(w, h) * 0.46;
  c.strokeStyle = c.fillStyle = col; c.lineWidth = R * 0.1;
  c.beginPath(); c.arc(x, y, R * 0.92, 0, 7); c.stroke();
  c.beginPath(); c.arc(x, y - R * 0.12, R * 0.3, 0, 7); c.fill();
  c.beginPath(); c.ellipse(x, y - R * 0.12, R * 0.62, R * 0.16, -0.3, 0, 7); c.stroke();
  for (let i = 0; i < 2; i++) { const q = y + R * (0.36 + i * 0.2); c.beginPath(); c.moveTo(x - R * 0.35, q - R * 0.1); c.lineTo(x, q + R * 0.08); c.lineTo(x + R * 0.35, q - R * 0.1); c.stroke(); }
}
const monogram = { px: 128, draw: (c, w, h) => {
  c.fillStyle = '#1c120e'; c.beginPath(); c.ellipse(w / 2, h / 2, w * 0.49, h * 0.48, 0, 0, 7); c.fill();
  text(c, 'PV', w * 0.2, h * 0.15, w * 0.6, h * 0.7, { f: 'serif', fill: '#e0b860', size: 1 });
} };

export const DECALS = {
  cruiser: {
    num: stencil('78', 'rgba(70,60,46,.75)', 'wide'),
    crest: { px: 192, draw: (c, w, h) => { emblem(c, w, h, 'rgba(70,60,46,.75)'); scuff(c, w, h, 60, 5, 0.6); } },
    plate: plate('HLMT 1', 'MOTOR POOL'),
  },
  pod: {
    num: { px: 256, draw: (c, w, h) => { text(c, 'POD 7', 0, 0, w, h * 0.62, { f: 'wide', fill: '#e8e4d8', size: 1 }); text(c, 'ONE OCCUPANT. NO BEARS.', w * 0.04, h * 0.66, w * 0.92, h * 0.3, { fill: '#e8a040', size: 1 }); scuff(c, w, h, 50, 9, 0.5); } },
    haz: (c, w, h) => { hazard(c, 0, 0, w, h, '#d89a20', '#1a1a1a', h * 0.5); scuff(c, w, h, 40, 4, 0.6); },
  },
  fighter: { num: { px: 192, draw: stencil('SB-12', '#e8e4d8', 'wide') } },
  comb: {
    brand: { px: 1024, glow: 0.45, draw: (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f4dc90'); g.addColorStop(0.5, '#c8a048'); g.addColorStop(1, '#e0c070');
      text(c, 'Genuine', w * 0.04, h * 0.25, w * 0.26, h * 0.5, { f: 'serif', fill: g, size: 1 });
      c.save(); c.translate(w / 2, h / 2); c.transform(1, 0, -0.22, 1, 0, 0);
      text(c, 'DEUCE', -w * 0.17, -h * 0.48, w * 0.34, h * 0.96, { f: 'serif', fill: g, size: 1.1, stroke: '#8a6820', lw: 0.05 }); c.restore();
      text(c, 'Hard Rubber', w * 0.7, h * 0.25, w * 0.27, h * 0.5, { f: 'serif', fill: g, size: 1 });
    } },
  },
  luggage: { pv: monogram },
  cart: { pv: monogram },
  trunk: {
    pv: monogram,
    tag: { px: 128, draw: (c, w, h) => { c.fillStyle = '#3a6a8a'; rr(c, 2, 2, w - 4, h - 4, h * 0.2); c.fill(); c.strokeStyle = '#f0e0b0'; c.lineWidth = 3; c.stroke(); text(c, ['GRAND HOTEL', 'DRUIDIA'], w * 0.08, h * 0.1, w * 0.84, h * 0.8, { fill: '#f0e0b0', size: 1 }); } },
    fragile: { px: 128, draw: sticker(['FRAGILE', 'ROYAL HAIR'], { bg: '#f4f0e4', fg: '#b02020' }) },
  },
  merch: {
    logo: { px: 256, glow: 0.9, draw: (c, w, h) => {
      c.fillStyle = '#101830'; rr(c, 0, 0, w, h, h * 0.15); c.fill(); c.strokeStyle = '#f0c040'; c.lineWidth = h * 0.06; rr(c, h * 0.04, h * 0.04, w - h * 0.08, h * 0.92, h * 0.12); c.stroke();
      text(c, 'SPACEBALLS', w * 0.07, h * 0.14, w * 0.86, h * 0.5, { f: 'wide', fill: '#ffd040', size: 1 });
      text(c, 'THE MERCHANDISE', w * 0.15, h * 0.64, w * 0.7, h * 0.22, { fill: '#ff7060', size: 1 });
    } },
    rare: { px: 192, glow: 0.9, draw: (c, w, h) => text(c, 'COLLECT THEM ALL!', 0, 0, w, h, { fill: '#ffd040', size: 1 }) },
    crest: { px: 192, glow: 0.8, draw: (c, w, h) => emblem(c, w, h, '#c89020') },
  },
  eagle5: {
    badge: { draw: eagleBadge, px: 384 },
    plate: plate('EAGLE 5'),
    sticker: { px: 384, draw: (c, w, h) => { c.fillStyle = '#f4f2ec'; rr(c, 1, 1, w - 2, h - 2, 6); c.fill(); text(c, 'I', w * 0.03, 0, w * 0.12, h, { fill: '#111', size: 0.9 }); heart(c, w * 0.24, h * 0.52, h * 0.62); text(c, 'NEPTUNE', w * 0.35, h * 0.1, w * 0.62, h * 0.8, { fill: '#111', size: 1 }); } },
    spare: (c, w, h) => { text(c, 'Wanderer', w * 0.05, h * 0.1, w * 0.9, h * 0.55, { f: 'script', fill: '#5a3620', size: 1.2 }); text(c, 'CLASS A STARCRUISER', w * 0.1, h * 0.66, w * 0.8, h * 0.2, { fill: '#5a3620', size: 1 }); },
    name: { px: 512, draw: stencil('WANDERER  SPACE CRUISER', '#5a3620', 'wide') },
    married: { px: 512, draw: (c, w, h) => {
      c.save(); c.translate(w / 2, h / 2); c.rotate(-0.08);
      text(c, 'Just', -w * 0.42, -h * 0.46, w * 0.5, h * 0.5, { f: 'marker', fill: '#fbfbf5', size: 1 });
      text(c, 'Married!', -w * 0.3, -h * 0.04, w * 0.75, h * 0.46, { f: 'marker', fill: '#fbfbf5', size: 1 });
      heart(c, w * 0.25, -h * 0.2, h * 0.3, '#ff6a8a'); c.restore();
    } },
    scorch: scorch(5), scorch2: scorch(19),
  },
  spaceball1: {
    brake: { px: 1024, draw: sticker('WE BRAKE FOR NOBODY', { bg: '#e9e7e0' }) },
    bay: { px: 512, draw: (c, w, h) => { hazard(c, 0, 0, w, h, '#c89a20', '#1a1a1a', h * 0.5); scuff(c, w, h, 120, 4, 0.7); } },
  },
  megamaid: {
    panel: { px: 384, glow: 0.25, draw: (c, w, h) => {
      c.fillStyle = '#3a3d42'; rr(c, 0, 0, w, h, w * 0.1); c.fill(); c.strokeStyle = '#8a8e94'; c.lineWidth = w * 0.03; rr(c, w * 0.04, w * 0.04, w * 0.92, h - w * 0.08, w * 0.08); c.stroke();
      [['SUCK', '#e8e8e0'], ['OFF', '#a0a0a0'], ['BLOW', '#ffb060']].forEach(([t, col], i) => { const y = h * (0.1 + i * 0.29); c.fillStyle = '#24262a'; c.fillRect(w * 0.12, y, w * 0.76, h * 0.22); text(c, t, w * 0.16, y + h * 0.03, w * 0.68, h * 0.16, { f: 'wide', fill: col, size: 1 }); });
    } },
    apron: { px: 256, draw: (c, w, h) => { text(c, ['MEGA', 'MAID'], 0, 0, w, h, { f: 'wide', fill: '#4a4e54', size: 1 }); scuff(c, w, h, 60, 3, 0.5); } },
    brand: { px: 256, draw: (c, w, h) => text(c, 'Guzzler 9000', 0, 0, w, h, { f: 'retro', fill: '#7a1a1a', size: 1 }) },
  },
  mercedes: {
    plate: plate('ROYAL 1', 'DRUIDIA'),
    script: { px: 384, draw: (c, w, h) => text(c, 'Majestic 560', 0, 0, w, h, { f: 'script', fill: '#a8842c', size: 1.1 }) },
    crest: (c, w, h) => {
      const x = w / 2, y = h / 2, R = w * 0.46;
      c.strokeStyle = '#c8a040'; c.lineWidth = R * 0.12; c.beginPath(); c.arc(x, y, R * 0.9, 0, 7); c.stroke();
      c.fillStyle = '#d8b050'; star(c, x, y + R * 0.08, R * 0.6, 4, 0.3); c.fill();
      c.beginPath(); c.moveTo(x - R * 0.35, y - R * 0.35); for (let i = 0; i <= 4; i++) c.lineTo(x - R * 0.35 + i * R * 0.175, y - R * (i % 2 ? 0.45 : 0.7)); c.lineTo(x + R * 0.35, y - R * 0.3); c.lineTo(x - R * 0.35, y - R * 0.3); c.fill();
    },
  },
};
