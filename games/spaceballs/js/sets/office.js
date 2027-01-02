// President Skroob's office.
import { F, bank, built, shown } from './stage.js';
import { text, fill, disc, ringc, scan, vignette, crest, rnd } from './art.js';
import { near, ambience, transporter, viewer, slide, roller, starChart, standby } from './common.js';

export const art = {
  secret: { px: 192, draw(c, w, h) {
    fill(c, w, h, '#d8d6d0'); c.strokeStyle = '#3a3c40'; c.lineWidth = 3; c.strokeRect(w * 0.08, h * 0.06, w * 0.84, h * 0.88);
    crest(c, w / 2, h * 0.3, w * 0.16, '#4a4c52');
    text(c, ['EYES ONLY', 'AIR RESERVES'], w * 0.15, h * 0.5, w * 0.7, h * 0.16, { f: 'cond', fill: '#2a2c30', size: 1 });
    const r = rnd(3); c.fillStyle = '#8a8a88'; for (let i = 0; i < 6; i++) c.fillRect(w * 0.2, h * (0.72 + i * 0.03), w * (0.3 + r() * 0.3), 2);
  } },
  ecg: { px: 256, glow: 1.3, draw(c, w, h) {
    fill(c, w, h, '#030806');
    c.strokeStyle = 'rgba(80,200,140,.12)'; c.lineWidth = 1; for (let i = 1; i < 10; i++) { c.beginPath(); c.moveTo(i * w / 10, 0); c.lineTo(i * w / 10, h); c.stroke(); c.moveTo(0, i * h / 10); c.lineTo(w, i * h / 10); c.stroke(); }
    const trace = (y, col, f) => { c.strokeStyle = col; c.lineWidth = 2.5; c.beginPath(); for (let i = 0; i <= 120; i++) c.lineTo(w * 0.04 + i / 120 * w * 0.66, h * (y + f(i))); c.stroke(); };
    trace(0.3, '#60e090', i => { const k = i % 20; return k === 8 ? -0.16 : k === 9 ? 0.08 : k === 6 ? -0.02 : k > 12 && k < 16 ? -0.03 * Math.sin((k - 12) / 4 * 3.14) : 0; });
    trace(0.58, '#e0c060', i => -0.06 * Math.max(0, Math.sin(i / 20 * 6.28)) ** 2);
    trace(0.82, '#60b0e0', i => 0.05 * Math.sin(i / 9));
    [['142', '#60e090', 'HR'], ['160/95', '#e0c060', 'BP'], ['98', '#60b0e0', 'O2']].forEach(([v, col, n], i) => {
      text(c, n, w * 0.74, h * (0.12 + i * 0.29), w * 0.22, h * 0.07, { f: 'term', fill: col, size: 1.1, align: 'left' });
      text(c, v, w * 0.74, h * (0.2 + i * 0.29), w * 0.23, h * 0.14, { f: 'term', fill: col, size: 1.1, align: 'left' });
    });
    scan(c, w, h, 0.15); vignette(c, w, h, 0.5);
  } },
};

function airGauge(c, w, h, t) {
  fill(c, w, h, '#07090c');
  text(c, 'PLANETARY AIR RESERVE', w * 0.06, h * 0.06, w * 0.88, h * 0.1, { f: 'term', fill: '#e0a050', size: 1.1 });
  const x = w / 2, y = h * 0.74, R = h * 0.46;
  c.lineWidth = h * 0.05; c.strokeStyle = '#2a3038'; c.beginPath(); c.arc(x, y, R, Math.PI, 0); c.stroke();
  c.strokeStyle = '#c03a28'; c.beginPath(); c.arc(x, y, R, Math.PI, Math.PI * 1.22); c.stroke();
  c.strokeStyle = '#8a94a0'; c.lineWidth = 2;
  for (let i = 0; i <= 10; i++) { const a = Math.PI * (1 + i / 10); c.beginPath(); c.moveTo(x + Math.cos(a) * R * 0.84, y + Math.sin(a) * R * 0.84); c.lineTo(x + Math.cos(a) * R * 0.92, y + Math.sin(a) * R * 0.92); c.stroke(); }
  const a = Math.PI * (1.08 + 0.02 * Math.sin(t * 7)); c.strokeStyle = '#e8e8e0'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * R * 0.9, y + Math.sin(a) * R * 0.9); c.stroke(); disc(c, x, y, 6, '#e8e8e0');
  ringc(c, x, y, 10, '#8a94a0', 1.5);
  if (Math.sin(t * 4) > -0.3) text(c, 'RESERVE CRITICAL', w * 0.2, y + h * 0.08, w * 0.6, h * 0.1, { f: 'term', fill: '#e05038', size: 1.1 });
  scan(c, w, h, 0.15); vignette(c, w, h, 0.5);
}

export default built('office', {
  art, sky: 0x8c94a4, gnd: 0x3c3e44, amb: 0.3, gain: 1.3, direct: 0.45, glint: 0.3,
  surf: { grime: 0.4, wear: 0.4, amb: 0.9, low: 0.1, rim: 0.3 }, decalAmb: 0, litDecals: true, atlas: 1024, mirror: { k: 0.6, blur: 1.2 },
  lighting: { fresh: true, gradeTrim: { warm: -0.25, sat: 1.05 } },
}, (S, B, def) => {
  const st = bank({ door: F.doorS, drawer: [0.4, 0.05], tilt: 1.4, tv: 0.3 });
  const amb = ambience(S), M = def.marks;
  const beam = transporter(S, M.podIn, { r: 0.62, h: 2.75, color: 0xc8d8ff });
  const chair = roller(S, 'chair', M.chair, 0.55);
  const tv = viewer(S, (c, w, h, t) => standby(c, w, h, t, 'OFFICE OF THE PRESIDENT', 'STANDING BY'));
  S.live('map', (c, w, h, t = 0) => starChart(c, w, h, t, { title: 'ATMOSPHERIC SURVEY', col: '#d8a050', bg: '#08090c', worlds: [['HOME', 0.18, 0.6, '#a0a0a0', 1.2], ['VEGA', 0.5, 0.35, '#d0a060', 0.8], ['DRUIDIA', 0.78, 0.55, '#60a8e0', 1.4]] }), { px: 512, every: 0.5, glow: 1 });
  S.live('air', (c, w, h, t = 0) => airGauge(c, w, h, t), { px: 320, every: 0.3, glow: 1 });
  const R = B.V?.R, WARM = { warm: 0.9, sat: 1.25, ev: 0.15 };
  return {
    dispose() { if (R?.standing === WARM) R.gradeTrim(null); },
    reset() { st.reset(); amb.reset(); beam.reset(); chair.reset(); },
    update(dt, g) {
      const fx = S.st(g, 'fx'), mine = shown(g, 'table');
      st.step({ door: S.st(g, 'door').open, drawer: S.st(g, 'drawer').open, tilt: S.st(g, 'table').tilt, tv: fx.tv ?? 1 }, dt);
      // the door sits in the +x wall; its left leaf runs toward +z
      slide(S, 'door', st.door, 1.0, 0, 1);
      S.chan[7] = 0.4 + st.door; S.dim(l => l.ch === 7, st.door);
      S.move('drawer', 0, 0, st.drawer * 0.42);
      const kit = mine || !!fx.surgery || !!def.surgery;
      S.show('surgery', kit); S.show('slab', mine); S.show('slabbase', mine);
      S.P.slab.rotation.z = -(st.tilt * 1.45 + 0.12);
      // the surgery scenes were shot under warmer light than the rest of the office
      if (R?.gradeTrim && !S.inFeed()) { if (kit && !R.standing) R.gradeTrim(WARM); else if (!kit && R.standing === WARM) R.gradeTrim(null); }
      if (mine) {
        // Positive pitch leans a body back. Hold the patient against the table if a scene leans them the other way.
        const a = near(g, M.table[0], M.table[2], 1.3, q => q.pitch < 0 && Math.abs(q.pitch + (S.st(g, 'table').tilt || 0) * 1.45 + 0.12) < 0.02);
        const r = a && B.V?.body?.(a)?.root;
        if (r) { const t = S.st(g, 'table').tilt || 0, an = -a.pitch, d = 0.1 * t; r.rotation.x = -an; r.position.x += Math.sin(a.yaw) * Math.cos(an) * d; r.position.z += Math.cos(a.yaw) * Math.cos(an) * d; r.position.y += Math.sin(an) * d; r.updateMatrixWorld(true); }
      }
      S.chan[6] = kit ? 1 : 0; S.dim(l => l.ch === 6, kit ? 1 : 0);
      amb(dt, g); beam(dt, g); chair(dt, g);
      const live = tv(dt, g, st.tv);
      if (live && tv.mesh) tv.mesh.material.color.setScalar(0.85);
      S.dim(l => l.ch === 3, live ? 1.2 : 0.5 * st.tv);
    },
  };
});
