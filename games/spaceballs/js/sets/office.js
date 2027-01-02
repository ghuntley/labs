// President Skroob's office.
import { F, bank, built, shown } from './stage.js';
import { sign, ink, lit, text, fill, grad, disc, ringc, poly, scan, vignette, crest, coin, oil } from './art.js';
import { ambience, transporter, viewer, slide, roller, starChart, standby } from './common.js';

const BOSS = { coat: '#4a4c52', suit: 1, tie: '#6a5a50', hair: '#8a6a48', smirk: 1, bg: ['#5a6070', '#14161c'], nose: 1.1 };
const plaque = (title, lines, foot, col = '#d8dce4') => ({ px: 384, glow: 0.5, draw(c, w, h) {
  fill(c, w, h, '#101216'); c.strokeStyle = '#8a9098'; c.lineWidth = 3; c.strokeRect(8, 8, w - 16, h - 16);
  crest(c, w / 2, h * 0.14, w * 0.14, col);
  text(c, title, w * 0.1, h * 0.26, w * 0.8, h * 0.16, { f: 'wide', fill: col, size: 1 });
  text(c, lines, w * 0.1, h * 0.46, w * 0.8, h * 0.34, { f: 'cond', fill: '#a8b0bc', size: 0.8, lead: 1.4 });
  text(c, foot, w * 0.1, h * 0.85, w * 0.8, h * 0.07, { f: 'script', fill: '#c8a860', size: 1 });
} });

export const art = {
  coin: coin('IN SKROOB WE TRUST', 'PRESIDENT FOR LIFE'),
  artl: sign(['"AIR"', 'PRICELESS. LITERALLY.'], { bg: '#b8bcc2', fg: '#111', px: 192 }),
  plate: ink('THE PRESIDENT', '#2a1c08', { f: 'wide', px: 256 }),
  secret: ink('NOTHING TO SEE', '#c8a860', { px: 192 }),
  snap: oil({ ...BOSS, px: 128, grin: 0.2 }),
  boss: oil({ ...BOSS, hat: 'cap', epaulet: 1, medals: 12, sash: '#a01818', caption: 'EMPLOYEE OF FOREVER' }),
  award: { px: 192, draw(c, w, h, v = 0) { fill(c, w, h, '#ece6d6'); c.strokeStyle = '#a08040'; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16); text(c, v ? ['BEST', 'PRESIDENT'] : ['TALLEST', 'IN ROOM'], w * 0.12, h * 0.12, w * 0.76, h * 0.4, { f: 'serif', fill: '#2a2018', size: 1 }); disc(c, w / 2, h * 0.72, w * 0.16, '#c8a040'); text(c, '(self nominated)', w * 0.1, h * 0.86, w * 0.8, h * 0.08, { f: 'serif', fill: '#555', size: 1 }); } },
  decree: plaque(['EXECUTIVE', 'ORDER 1'], ['Breathing is a', 'privilege, billed', 'by the lungful.', 'Sighing costs extra.'], '— The Management'),
  airbill: plaque(['AIR RATION', 'SCHEDULE'], ['Mon: one breath', 'Wed: half a breath', 'Fri: hold it', 'Sun: think about air'], 'Yawning is treason', '#e8c070'),
  motto: ink(['ONE PLANET.', 'ONE LEADER.', 'NO REFUNDS.'], '#2a2c30', { f: 'wide', px: 512 }),
  poll: { px: 384, glow: 1.1, draw(c, w, h) {
    fill(c, w, h, '#080c10'); text(c, 'APPROVAL RATING', w * 0.05, h * 0.04, w * 0.9, h * 0.12, { f: 'term', fill: '#ffb040', size: 1.1 });
    [['ME', 0.98, '#ffb040'], ['ALSO ME', 0.9, '#ff9030'], ['ANYONE ELSE', 0.02, '#ff4030']].forEach(([n, v, k], i) => { const y = h * (0.26 + i * 0.24); text(c, n, w * 0.06, y, w * 0.6, h * 0.08, { f: 'term', fill: '#ccc', align: 'left', size: 1.1 }); c.fillStyle = k; c.fillRect(w * 0.06, y + h * 0.09, w * 0.88 * v, h * 0.08); });
    scan(c, w, h);
  } },
  exitl: ink('EXECUTIVE EXIT · MIND THE DOOR', '#2a2c30', { f: 'wide', px: 512 }),
  tvl: ink('PRESIDENTIAL PICTUREPHONE', '#9aa0a8', { px: 384 }),
  podl: ink(['EXECUTIVE BEAM', 'FACE FORWARD. PLEASE.'], '#2a2c30', { f: 'wide', px: 512 }),
  barl: ink('MINISTRY OF REFRESHMENT', '#c8ccd2', { px: 384 }),
  flag: { px: 128, draw: (c, w, h) => crest(c, w / 2, h / 2, w * 0.46, '#1a1a1e') },
  flag2: { px: 128, draw: (c, w, h) => crest(c, w / 2, h / 2, w * 0.46, '#c8ccd2') },
  crestf: { px: 384, draw: (c, w, h) => { c.globalAlpha = 0.35; crest(c, w / 2, h / 2, w * 0.48, '#2a2c30'); } },
  ecg: { px: 192, glow: 1.4, draw(c, w, h) { fill(c, w, h, '#020a04'); c.strokeStyle = '#50ff80'; c.lineWidth = 3; c.beginPath(); for (let i = 0; i <= 60; i++) { const k = i % 15; c.lineTo(i / 60 * w, h * 0.45 + (k === 6 ? -h * 0.3 : k === 7 ? h * 0.2 : k === 4 ? -h * 0.05 : 0)); } c.stroke(); text(c, 'PULSE: YIKES', w * 0.05, h * 0.78, w * 0.9, h * 0.16, { f: 'term', fill: '#50ff80', size: 1.1 }); } },
  noses: { px: 320, draw(c, w, h) {
    fill(c, w, h, '#f2f0ea'); text(c, 'NOSE CATALOGUE', w * 0.06, h * 0.03, w * 0.88, h * 0.1, { f: 'wide', fill: '#222', size: 1 });
    [['BUTTON', 0.3], ['CLASSIC', 0.6], ['THE ORIGINAL', 1.6], ['SKI JUMP', 0.8]].forEach(([n, k], i) => {
      const x = w * (0.25 + (i % 2) * 0.5), y = h * (0.34 + (i >> 1) * 0.4), s = w * 0.13;
      c.fillStyle = '#d8b098'; c.beginPath(); c.ellipse(x - s * 0.4, y, s * 0.8, s * 1.15, 0, 0, 7); c.fill();
      poly(c, [[x + s * 0.25, y - s * 0.4], [x + s * (0.4 + k * 0.7), y + s * 0.25], [x + s * 0.3, y + s * 0.4]], '#c89880');
      disc(c, x, y - s * 0.3, s * 0.09, '#222');
      if (i === 2) ringc(c, x + s * 0.2, y, s * 1.6, '#d01818', 5);
      text(c, n, x - w * 0.22, y + s * 1.5, w * 0.44, h * 0.06, { fill: i === 2 ? '#d01818' : '#333', size: 1 });
    });
  } },
};

function airGauge(c, w, h, t) {
  fill(c, w, h, '#0a0604');
  text(c, 'PLANETARY AIR RESERVE', w * 0.05, h * 0.05, w * 0.9, h * 0.13, { f: 'term', fill: '#ffb040', size: 1.1 });
  const x = w / 2, y = h * 0.78, R = h * 0.5;
  c.lineWidth = h * 0.08; c.strokeStyle = '#3a2a20'; c.beginPath(); c.arc(x, y, R, Math.PI, 0); c.stroke();
  c.strokeStyle = '#e02010'; c.beginPath(); c.arc(x, y, R, Math.PI, Math.PI * 1.25); c.stroke();
  c.strokeStyle = '#30b050'; c.beginPath(); c.arc(x, y, R, Math.PI * 1.7, 0); c.stroke();
  const a = Math.PI * (1.08 + 0.02 * Math.sin(t * 7)); c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * R * 0.9, y + Math.sin(a) * R * 0.9); c.stroke(); disc(c, x, y, 8, '#fff');
  text(c, 'E', x - R - 20, y + 8, 40, h * 0.12, { f: 'wide', fill: '#e02010', size: 1 }); text(c, 'F', x + R - 20, y + 8, 40, h * 0.12, { f: 'wide', fill: '#30b050', size: 1 });
  if (Math.sin(t * 4) > -0.3) text(c, 'STEAL MORE', w * 0.3, h * 0.84, w * 0.4, h * 0.12, { f: 'term', fill: '#ff4030', size: 1.1 });
  scan(c, w, h);
}

export default built('office', { art, sky: 0x9098a8, gnd: 0x404248, amb: 0.25, gain: 1.5, direct: 0.6, surf: { grime: 0.4, wear: 0.5, amb: 0.8, low: 0.2 }, decalAmb: 0.25, mirror: { k: 0.7, blur: 1 } }, (S, B, def) => {
  const st = bank({ door: F.doorS, drawer: [0.4, 0.05], tilt: 1.4, tv: 0.3 });
  const amb = ambience(S), M = def.marks;
  const beam = transporter(S, M.podIn, { r: 0.62, h: 2.9 });
  const chair = roller(S, 'chair', M.chair, 0.55);
  const tv = viewer(S, (c, w, h, t) => standby(c, w, h, t, 'OFFICE OF THE PRESIDENT', 'NO CALLS. HE IS VERY BUSY.'));
  S.live('map', (c, w, h, t = 0) => starChart(c, w, h, t, { title: 'PLANETS WITH AIR (SHOPPING LIST)', col: '#ffb040', bg: '#0c0804', worlds: [['HOME', 0.18, 0.6, '#a0a0a0', 1.2], ['VEGA', 0.5, 0.35, '#e0a060', 0.8], ['DRUIDIA $$$', 0.78, 0.55, '#50b0ff', 1.4]] }), { px: 512, every: 0.5 });
  S.live('air', (c, w, h, t = 0) => airGauge(c, w, h, t), { px: 320, every: 0.3 });
  return {
    reset() { st.reset(); amb.reset(); beam.reset(); chair.reset(); },
    update(dt, g) {
      const fx = S.st(g, 'fx'), mine = shown(g, 'table');
      st.step({ door: S.st(g, 'door').open, drawer: S.st(g, 'drawer').open, tilt: S.st(g, 'table').tilt, tv: fx.tv ?? 1 }, dt);
      // the door sits in the +x wall; its left leaf runs toward +z
      slide(S, 'door', st.door, 1.0, 0, 1);
      S.chan[7] = 0.4 + st.door; S.dim(l => l.ch === 7, st.door);
      S.move('drawer', 0, 0, st.drawer * 0.42);
      let other = false; for (const p of g.props.values()) if (p.temp && p.visible && (p.model === 'slab' || p.id === 'slab')) other = true;
      const kit = mine || other || !!fx.surgery || !!def.surgery;
      S.show('surgery', kit); S.show('slab', mine); S.show('slabbase', mine);
      S.P.slab.rotation.z = -(st.tilt * 1.45 + 0.12);
      S.chan[6] = kit ? 1 : 0; S.dim(l => l.ch === 6, kit ? 1 : 0);
      amb(dt, g); beam(dt, g); chair(dt, g);
      const live = tv(dt, g, st.tv);
      S.dim(l => l.ch === 3, live ? 1.4 : 0.5 * st.tv);
    },
  };
});
