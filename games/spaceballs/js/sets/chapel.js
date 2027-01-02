// The royal chapel of Druidia.
import { ON, bank, built, emitting, swing } from './stage.js';
import { sign, ink, text, fill, crown, heart, sunburst, rnd } from './art.js';
import { ambience, swingDoors, near, addFx } from './common.js';
import { drift } from './fx.js';
import { tier } from '../fleet/surf.js';

export const art = {
  score: { px: 192, draw(c, w, h) { fill(c, w, h, '#f4eedc'); const r = rnd(3); c.fillStyle = '#333'; for (let s = 0; s < 3; s++) { for (let l = 0; l < 5; l++) c.fillRect(w * 0.05, h * (0.25 + s * 0.25) + l * 4, w * 0.9, 1); for (let i = 0; i < 14; i++) c.fillRect(w * (0.08 + i * 0.062), h * (0.25 + s * 0.25) + r() * 16, 5, 4); } text(c, 'START / STOP / START', w * 0.05, h * 0.03, w * 0.9, h * 0.16, { f: 'marker', fill: '#a01818', size: 1 }); } },
  guest: { px: 192, draw(c, w, h) { fill(c, w, h, '#f8f4e8'); c.fillStyle = '#ccc'; c.fillRect(w / 2, 0, 2, h); text(c, ['Guests', '', 'V.I.P.s', 'only'], w * 0.05, h * 0.1, w * 0.4, h * 0.8, { f: 'script', fill: '#334', size: 0.9 }); text(c, ['Gifts', 'non-', 'refundable'], w * 0.55, h * 0.15, w * 0.4, h * 0.7, { f: 'script', fill: '#822', size: 0.9 }); } },
  exitl: ink('BRIDES’ EMERGENCY EXIT', '#6a4a28', { f: 'serif', px: 512 }),
  again: ink('Welcome Back, Everyone', '#7a1424', { f: 'script', px: 768 }),
  hymns: { px: 256, draw(c, w, h) { fill(c, w, h, '#3a2414'); text(c, 'HYMNS', w * 0.1, h * 0.05, w * 0.8, h * 0.16, { f: 'serif', fill: '#e0c070', size: 1 }); ['12', '345', '7', '404'].forEach((n, i) => { c.fillStyle = '#1c1008'; c.fillRect(w * 0.15, h * (0.27 + i * 0.17), w * 0.7, h * 0.14); text(c, n, w * 0.2, h * (0.28 + i * 0.17), w * 0.6, h * 0.12, { f: 'serif', fill: '#f4ecd8', size: 1 }); }); } },
  notice: { px: 256, draw(c, w, h) { fill(c, w, h, '#a07a50'); [['BINGO', 'TOMORROW', '#f8f0d0'], ['LOST:', 'ONE GROOM', '#f8e080'], ['CAKE', 'TASTING', '#f0c8d0'], ['CHOIR', 'NEEDS TENORS', '#c8e0f0']].forEach(([a, b, col], i) => { c.save(); c.translate(w * (0.28 + (i % 2) * 0.44), h * (0.27 + (i >> 1) * 0.46)); c.rotate((i % 3 - 1) * 0.08); c.fillStyle = col; c.fillRect(-w * 0.19, -h * 0.18, w * 0.38, h * 0.36); text(c, [a, b], -w * 0.16, -h * 0.1, w * 0.32, h * 0.2, { fill: '#222', size: 1 }); c.fillStyle = '#c02020'; c.fillRect(-3, -h * 0.16, 6, 6); c.restore(); }); } },
  lock: sign(['THIS DOOR', 'IS NOW LOCKED'], { bg: '#f4ecd8', fg: '#a01818', f: 'marker', px: 256 }),
};

function order(c, w, h, again) {
  fill(c, w, h, '#f6f0e2'); c.strokeStyle = '#b08a40'; c.lineWidth = 4; c.strokeRect(10, 10, w - 20, h - 20);
  sunburst(c, w / 2, h * 0.14, w * 0.12, '#b08a40', '#f6f0e2');
  text(c, again ? 'Order of Service (II)' : 'Order of Service', w * 0.1, h * 0.25, w * 0.8, h * 0.1, { f: 'script', fill: '#5a1420', size: 1 });
  const L = again ? ['1. Procession (brisk)', '2. Vows (abridged)', '3. Kiss', '4. Lunch, finally', '', 'No refunds on gifts'] : ['1. Procession', '2. Wake the groom', '3. Vows', '4. Wake the groom', '5. Reception', '6. Bingo (tomorrow)'];
  text(c, L, w * 0.12, h * 0.4, w * 0.76, h * 0.5, { f: 'serif', fill: '#3a2a20', size: 0.75, lead: 1.5 });
}

export default built('chapel', { art, sky: 0xe0d0b8, gnd: 0x907058, amb: 0.4, gain: 1.4, direct: 0.7, surf: { grime: 0.4, wear: 0.5, amb: 0.8, low: 0.2 }, decalAmb: 0.3, atlas: 1024 }, (S, B, def) => {
  const st = bank({ door: 1.0, exit: 0.6, petals: 1.5 });
  const amb = ambience(S, { keep: [7] });
  S.live('order', (c, w, h) => order(c, w, h, !!def.again), { px: 384, glow: 0.75 });
  S.show('again', !!def.again);
  const sw = [0, 1, 2].map(i => swing(6 + i, 0.6));
  const T = tier();
  const motes = T.detail ? addFx(S, drift(160, [-9, 0.5, -12, 4, 8, 14], { color: 0xffe8c0, size: 0.025, fall: 0.05, sway: 0.6, add: true })) : null;
  if (motes) motes.userData.u.uA.value.x = 0.5;
  const petals = T.maps ? addFx(S, drift(T.detail ? 260 : 100, [-4, 0, -10, 4, 9, 16], { colors: [0xfff0f0, 0xf8b0c0, 0xf08098, 0xffe0a0], size: 0.05, fall: 1.1, sway: 0.5 })) : null;
  const ex = def.marks.exit;
  return {
    reset() { st.reset(); amb.reset(); },
    update(dt, g) {
      const fx = S.st(g, 'fx');
      // the side door gives way to anyone bolting for it
      const bolt = near(g, ex[0] - 2.5, ex[2], 3.5, a => a.speed > 3);
      st.step({ door: S.st(g, 'door').open, exit: Math.max(S.st(g, 'exitDoor').open || 0, bolt ? 1 : 0), petals: Math.max(fx.petals || 0, emitting(g, 'petals', 'confettiFall') ? 1 : 0) }, dt);
      swingDoors(S, 'door', st.door, -1.6); swingDoors(S, 'exit', st.exit, 1.6);
      S.chan[7] = 1; S.dim(l => l.ch === 7, Math.max(st.door, st.exit * 0.5));
      const a = amb(dt, g); S.chan[3] = a.lights * (ON.flicker ? 0.95 + 0.05 * Math.sin(S.t * 9) : 1);
      const sh = (g.trauma || 0) * (B.V.opts?.shake ?? 1);
      sw.forEach((s, i) => { S.P['chand' + i].rotation.z = s.step(dt, Math.sin(S.t * 5 + i) * sh * 1.5); });
      if (petals) { petals.visible = st.petals > 0.02; petals.userData.u.uA.value.x = st.petals; }
    },
  };
});
