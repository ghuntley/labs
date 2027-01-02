// Central Control.
import { F, bank, built } from './stage.js';
import { sign, ink, lit, text, fill, poly, scan, vignette, crest, bars } from './art.js';
import { ambience, transporter, viewer, slide, starChart } from './common.js';

const NOTICES = [
  ['THINK BEFORE YOU BEAM', 'Then beam anyway'], ['LOOSE LIPS WASTE AIR', 'Breathe through one nostril'], ['HAVE YOU SALUTED TODAY?', 'Quota: 40 per shift'],
  ['SMILE FOR THE PRESIDENT', 'He is watching. Probably.'], ['NO RUNNING IN CONTROL', 'Unless something explodes'], ['REPORT ALL HEROES', 'Reward: one extra breath'],
];
export const art = {
  title: ink('CENTRAL CONTROL', '#1c1e22', { f: 'wide', px: 768, track: 0.08 }),
  doorl: ink('AUTHORISED VILLAINS ONLY', '#1c1e22', { px: 512 }),
  podl: lit(['MATTER TRANSMITTER', 'CHECK ALL PARTS ON ARRIVAL'], '#ffc060', { px: 512 }),
  snotty: ink(['BEAM OPERATIONS', 'ASK FOR SNOTTY'], '#1c1e22', { px: 384 }),
  manual: sign(['HEAD ON BACKWARDS?', '1. Stay calm  2. Blame Snotty', '3. Try again'], { bg: '#e8e4d8', fg: '#a01818', border: '#a01818', px: 512 }),
  safety: sign('DAYS SINCE LAST BEAMING MISHAP: 0', { bg: '#e8e4d8', fg: '#1c1e22', sub: 'Previous record: 0', border: '#c08020', px: 768 }),
  notice: { px: 512, draw: (c, w, h, v = 0) => sign(NOTICES[v % 6][0], { bg: v % 2 ? '#1c1e22' : '#e4e4e0', fg: v % 2 ? '#ffc060' : '#1c1e22', sub: NOTICES[v % 6][1], f: 'wide', border: '#c08020' }).draw(c, w, h) },
  bank: { px: 256, draw: (c, w, h, v = 0) => text(c, ['TRACKING', 'SCHEMING', 'GLOATING', 'ACCOUNTS'][v % 4], 0, 0, w, h, { f: 'wide', fill: '#2a2c30', size: 0.7 }) },
  crestf: { px: 384, draw: (c, w, h) => { c.globalAlpha = 0.35; crest(c, w / 2, h / 2, w * 0.48, '#d0d0d0'); } },
};

// An amber tactical plot.
function plot(c, w, h, t, alarm) {
  const col = alarm ? '#ff4030' : '#ff9a30';
  fill(c, w, h, '#060302');
  const x = w / 2, y = h / 2, R = h * 0.44;
  c.fillStyle = col;
  for (let i = 0; i < 72; i++) { const a = i / 72 * 6.283; if ((i * 7) % 5 === 0) continue; c.save(); c.translate(x + Math.cos(a) * R * 1.25, y + Math.sin(a) * R); c.rotate(a); c.fillRect(-R * 0.05, -R * 0.025, R * (i % 6 ? 0.08 : 0.14), R * 0.05); c.restore(); }
  const a = t * 1.5;
  for (let i = 0; i < 10; i++) { c.globalAlpha = 0.5 - i * 0.05; c.beginPath(); c.moveTo(x, y); c.ellipse(x, y, R * 1.15, R * 0.92, 0, a - i * 0.05 - 0.05, a - i * 0.05); c.fill(); }
  c.globalAlpha = 1;
  // a very long ship
  const sx = x + R * 0.45 - (t * 4) % 20; c.fillStyle = '#d8f0ff';
  poly(c, [[sx - R * 0.4, y], [sx - R * 0.2, y - R * 0.06], [sx + R * 0.45, y - R * 0.09], [sx + R * 0.45, y + R * 0.09], [sx - R * 0.2, y + R * 0.06]], '#d8f0ff');
  for (let i = 0; i < 8; i++) c.fillRect(sx - R * 0.15 + i * R * 0.075, y - R * (0.1 + (i % 3) * 0.02), R * 0.04, R * 0.24);
  c.fillRect(x - R * 0.6, y - 4, 14, 8);
  text(c, 'SB-1', sx - R * 0.2, y + R * 0.2, R * 0.4, R * 0.14, { f: 'term', fill: '#d8f0ff', size: 1.1 });
  text(c, 'LUNCH?', x - R * 0.8, y + R * 0.08, R * 0.5, R * 0.14, { f: 'term', fill: '#d8f0ff', size: 1.1 });
  text(c, alarm ? 'RED ALERT' : 'SECTOR 7G', w * 0.03, h * 0.05, w * 0.25, h * 0.08, { f: 'term', fill: col, align: 'left', size: 1.1 });
  text(c, 'AIR: LOW', w * 0.03, h * 0.87, w * 0.25, h * 0.08, { f: 'term', fill: col, align: 'left', size: 1.1 });
  text(c, 'MORALE: LOWER', w * 0.7, h * 0.87, w * 0.27, h * 0.08, { f: 'term', fill: col, align: 'right', size: 1.1 });
  scan(c, w, h); vignette(c, w, h, 0.5);
}

export default built('control', { art, sky: 0x98a0b0, gnd: 0x505258, amb: 0.25, gain: 1.5, direct: 0.6, surf: { grime: 0.5, amb: 0.8, low: 0.3 }, decalAmb: 0.25, mirror: { k: 0.5, blur: 1.5 } }, (S, B, def) => {
  const st = bank({ door: F.doorS, tv: 0.3 });
  const amb = ambience(S), beam = transporter(S, def.marks.podIn, { r: 0.7, h: 3.1 });
  let alarm = false;
  const tv = viewer(S, (c, w, h, t) => plot(c, w, h, t, alarm), undefined, { every: 0.15 });
  S.live('side0', (c, w, h, t = 0) => starChart(c, w, h, t, { title: 'FLEET DISPOSITION', col: '#ffb040', bg: '#0a0604', worlds: [['CAPITAL', 0.2, 0.55, '#c0c0c0', 1.2], ['SB-1', 0.55, 0.4, '#ffffff'], ['TARGET', 0.8, 0.62, '#50b0ff', 1.2]] }), { px: 384, every: 0.5 });
  S.live('side1', (c, w, h, t = 0) => { bars(c, w, h, t, '#ffb040', 3); text(c, 'EVIL OUTPUT (QUARTERLY)', w * 0.06, h * 0.02, w * 0.88, h * 0.1, { f: 'term', fill: '#ffd080', size: 1.1 }); }, { px: 384, every: 0.3 });
  return {
    reset() { st.reset(); amb.reset(); beam.reset(); },
    update(dt, g) {
      const fx = S.st(g, 'fx');
      st.step({ door: S.st(g, 'door').open, tv: fx.tv ?? 1 }, dt);
      slide(S, 'door', st.door, 1.3);
      S.chan[7] = 0.4 + st.door; S.dim(l => l.ch === 7, st.door);
      alarm = amb(dt, g).alarm > 0.5; beam(dt, g);
      const live = tv(dt, g, st.tv, alarm);
      S.dim(l => l.ch === 3, live ? 1.3 : 0.7 * st.tv);
    },
  };
});
