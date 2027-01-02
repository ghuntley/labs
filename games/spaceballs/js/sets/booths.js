// Backdrops for callers on a screen.
import { bank, built } from './stage.js';
import { sign, ink, lit, text, fill, grad, disc, ringc, poly, crown, shieldCrest, font, rnd, scan } from './art.js';
import { ambience } from './common.js';

export const art = {
  neon: { px: 512, glow: 2.2, draw(c, w, h) { c.shadowColor = '#ff3020'; c.shadowBlur = 18; text(c, 'Pizza & Loans', w * 0.05, h * 0.1, w * 0.9, h * 0.8, { f: 'script', fill: '#ffb0a0', size: 1 }); } },
  menu: sign(['TODAY’S RATES', 'Slice ....... $4', 'Loan ..... 900%', 'Late fee .. yes'], { bg: '#1c2420', fg: '#f0ece0', f: 'marker', px: 320 }),
  family: { px: 320, draw(c, w, h) { grad(c, 0, 0, w, h, ['#6a4a30', '#2a1a10']); pie(c, w / 2, h * 0.5, w * 0.36); text(c, 'THE FAMILY', w * 0.1, h * 0.84, w * 0.8, h * 0.1, { f: 'serif', fill: '#e8c880', size: 1 }); } },
  desk: ink('GALAXY NEWS 24', '#cfe4ff', { f: 'wide', px: 512, glow: 1 }),
  seal: { px: 512, glow: 0.35, draw(c, w, h) { const R = w / 2, g = c.createRadialGradient(R * 0.8, R * 0.7, 5, R, R, R); g.addColorStop(0, '#e8c870'); g.addColorStop(1, '#8a6420'); disc(c, R, R, R, g); ringc(c, R, R, R * 0.88, '#6a4a14', R * 0.03); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; disc(c, R + Math.cos(a) * R * 0.8, R + Math.sin(a) * R * 0.8, R * 0.025, '#6a4a14'); } shieldCrest(c, R, R * 1.05, R * 0.5, '#7a1424', '#f0d080'); } },
  tag: lit('SECURE LINE 3', '#ffb040', { px: 256 }),
};

// A heaped, cheesy mound.
function pie(c, x, y, r) {
  const q = rnd(5);
  c.fillStyle = '#c8862e'; c.beginPath(); c.moveTo(x - r, y + r * 0.8); c.quadraticCurveTo(x - r * 0.8, y - r * 0.6, x, y - r); c.quadraticCurveTo(x + r * 0.8, y - r * 0.6, x + r, y + r * 0.8); c.fill();
  c.save(); c.clip();
  for (let i = 0; i < 90; i++) { c.fillStyle = ['#f0c860', '#e8a840', '#f8dc90', '#c84a20'][i % 4]; c.beginPath(); c.ellipse(x + (q() - 0.5) * r * 2, y + (q() - 0.5) * r * 2, r * (0.08 + q() * 0.15), r * (0.1 + q() * 0.25), q(), 0, 7); c.fill(); }
  for (let i = 0; i < 22; i++) disc(c, x + (q() - 0.5) * r * 1.8, y + (q() - 0.4) * r * 1.8, r * 0.11, '#a82818');
  const g = c.createLinearGradient(x - r, 0, x + r, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(60,10,0,.5)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
  for (const s of [-1, 1]) { disc(c, x + s * r * 0.25, y - r * 0.25, r * 0.1, '#fff'); disc(c, x + s * r * 0.25, y - r * 0.25, r * 0.05, '#111'); }
  c.fillStyle = '#3a0a08'; c.beginPath(); c.ellipse(x, y + r * 0.15, r * 0.3, r * 0.1, 0, 0, 7); c.fill();
}

function newswall(c, w, h, t = 0) {
  grad(c, 0, 0, w, h, ['#0a2a8a', '#061448']);
  c.save(); c.translate(w / 2, h / 2); c.rotate(-0.4);
  c.font = font('wide', h * 0.075); c.textBaseline = 'middle';
  const unit = 'NEWS  NEWS  NEWS  ', uw = c.measureText(unit).width;
  for (let i = -8; i <= 8; i++) {
    const off = ((t * 40 * (i % 2 ? 1 : -1) + i * 97) % uw + uw) % uw;
    c.fillStyle = i % 2 ? '#3a8cff' : '#1e5ad8';
    for (let x = -w - uw + off; x < w; x += uw) c.fillText(unit, x, i * h * 0.11);
  }
  c.restore(); scan(c, w, h, 0.15);
}
function inset(c, w, h) {
  grad(c, 0, 0, w, h, ['#5a0c10', '#200406']); pie(c, w / 2, h * 0.45, h * 0.36);
  c.fillStyle = '#c81020'; c.fillRect(0, h * 0.8, w, h * 0.2); text(c, 'OFF THE MENU', w * 0.05, h * 0.82, w * 0.9, h * 0.16, { f: 'wide', fill: '#fff', size: 1 });
}

const LOOK = {
  lair: { sky: 0x806050, gnd: 0x402018, gain: 1.6 }, news: { sky: 0x6070a0, gnd: 0x202840, gain: 1.2 },
  royal: { sky: 0xc8b098, gnd: 0x604030, gain: 1.4 }, comms: { sky: 0x707888, gnd: 0x303034, gain: 1.4 },
};

export default built((B, def) => def.booth, (B, def) => ({ art, amb: 0.3, direct: 0.6, surf: { grime: 0.4, amb: 0.8, low: 0 }, decalAmb: 0.35, atlas: 1024, ...LOOK[def.booth] }), (S, B, def) => {
  const amb = ambience(S), st = bank({ inset: 0.3 });
  if (def.booth === 'news') { S.live('wall', newswall, { px: 768, glow: 1.1, every: 0.2 }); S.live('inset', inset, { px: 384, glow: 1.1 }); }
  let seen = false;
  return {
    reset() { amb.reset(); st.reset(); seen = false; },
    update(dt, g) {
      const feed = S.inFeed(), fx = feed ? {} : S.st(g, 'fx');
      if (feed) { S.U.uDirK.value.x = 0.35; S.chan[1] = S.chan[2] = 1; } else amb(dt, g);
      if (def.booth === 'news') {
        if (g.screenS?.kind === 'news') seen = true;
        const k = fx.inset ?? -1;
        st.step({ inset: k >= 0 ? k : seen || !feed ? 1 : 0 }, dt);
        S.show('inset', st.inset > 0.05);
      }
    },
  };
});
