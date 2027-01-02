// The throne room and the king's study.
import { ON, bank, built, emitting } from './stage.js';
import { text, fill, disc, ringc, crown, shieldCrest, star, rnd } from './art.js';
import { ambience, swingDoors, addFx } from './common.js';
import { flame, drift } from './fx.js';
import { tier } from '../fleet/surf.js';

export function arms(c, w, h) {
  const x = w / 2, y = h / 2, R = w / 2;
  c.strokeStyle = '#d8b050'; c.lineWidth = R * 0.04;
  for (const s of [-1, 1]) for (let i = 0; i < 11; i++) { const a = Math.PI / 2 + s * (0.3 + i * 0.22); c.fillStyle = i % 2 ? '#d8b050' : '#b08a38'; c.beginPath(); c.ellipse(x + Math.cos(a) * R * 0.85, y + Math.sin(a) * R * 0.85, R * 0.1, R * 0.045, a + 1.2 * s, 0, 7); c.fill(); }
  shieldCrest(c, x, y + R * 0.05, R * 0.55, '#1c2e6a', '#e0b858');
  crown(c, x, y - R * 0.72, R * 0.25, '#e0b858');
}
export const art = {
  arms: { px: 512, glow: 0.25, draw: arms },
  decree: { px: 256, draw(c, w, h) { fill(c, w, h, '#e8dcb8'); text(c, 'ROYAL DECREE', w * 0.1, h * 0.06, w * 0.8, h * 0.14, { f: 'serif', fill: '#4a2a18', size: 1 }); text(c, ['Air shield code:', '1 2 3 ...', '(the rest escapes us)'], w * 0.1, h * 0.28, w * 0.8, h * 0.45, { f: 'script', fill: '#3a2a20', size: 0.9 }); disc(c, w * 0.82, h * 0.82, h * 0.1, '#a01818'); } },
  bills: { px: 160, draw(c, w, h) { fill(c, w, h, '#f4f0e4'); text(c, ['WEDDING', 'INVOICE'], w * 0.1, h * 0.06, w * 0.8, h * 0.25, { f: 'serif', fill: '#222', size: 1 }); const r = rnd(2); c.fillStyle = '#666'; for (let i = 0; i < 8; i++) c.fillRect(w * 0.12, h * (0.4 + i * 0.05), w * (0.3 + r() * 0.45), 2); c.save(); c.translate(w / 2, h * 0.7); c.rotate(-0.3); text(c, 'OVERDUE', -w * 0.4, -h * 0.08, w * 0.8, h * 0.16, { f: 'wide', fill: 'rgba(200,20,20,.8)', size: 1 }); c.restore(); } },
};

export default built((B, def) => (def.study ? 'study' : 'throne'), (B, def) => ({ art, sky: 0xd8c8b0, gnd: 0x806048, amb: 0.35, gain: 1.4, direct: 0.7, surf: { grime: 0.4, wear: 0.5, amb: 0.8, low: 0.2 }, decalAmb: 0.3, atlas: 2048 }), (S, B, def) => {
  const st = bank({ door: 1.0, gale: 0.8 });
  const amb = ambience(S, { keep: [7] });
  const cur = Object.keys(S.P).filter(k => k.startsWith('cur')).map(k => S.P[k]);
  const fire = S.meta.fire;
  if (fire) { addFx(S, flame(1.3, 1.2, 2.2), ...fire); addFx(S, flame(0.8, 0.9, 1.8), fire[0], fire[1], fire[2] + 0.4).userData.u.uA.value.y = 3; }
  const b = def.bounds;
  const papers = tier().maps ? addFx(S, drift(def.study ? 70 : 120, [b[0], 0.2, b[1], b[2], 3.5, b[3]], { colors: [0xf4ecd8, 0xe8dcc0], size: 0.1, fall: -0.8, sway: 1.5 })) : null;
  return {
    reset() { st.reset(); amb.reset(); },
    update(dt, g) {
      const fx = S.st(g, 'fx');
      let gale = Math.max(fx.gale || 0, emitting(g, 'sandBlow', 'vortex', 'blow') ? 1 : 0);
      if (!gale) for (const a of g.actors.values()) if (a.loop === 'choke') gale = 1;
      st.step({ door: S.st(g, 'door').open, gale }, dt);
      swingDoors(S, 'door', st.door, -1.6);
      S.dim(l => l.ch === 7, st.door);
      const a = amb(dt, g), fl = ON.flicker ? 0.9 + 0.07 * Math.sin(S.t * 11) + 0.04 * Math.sin(S.t * 17) : 1;
      S.chan[3] = a.lights * fl; if (fire) S.dim(l => l.ch === 3, fl * a.lights);
      cur.forEach((c, i) => { const k = ON.idle ? 0.01 + st.gale * 0.35 : st.gale * 0.2; c.rotation.z = Math.abs(Math.sin(S.t * (1 + st.gale * 6) + i * 2)) * k + st.gale * 0.15; });
      if (papers) { papers.visible = st.gale > 0.02; papers.userData.u.uA.value.x = st.gale; }
    },
  };
});
