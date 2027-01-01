// Little diagrams on each shift's briefing card.
import { INK, lg, fillC, fillR, text, icon, rr, glow } from './paint.js';
import { drawValet, drawOwner, drawCode, drawToken, drawKey, drawRefresh, drawFoe } from './actors.js';
import { SKIES } from './scenery.js';
import { VALETS, FAMILIES } from './content.js';

export function paintBrief(cv, cfg, hat = 0) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, S = SKIES[cfg.sky], V = VALETS[0];
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = lg(g, 0, 0, 0, 150, ...S.sky); g.fillRect(0, 0, W, H);
  g.fillStyle = S.sea[0]; g.fillRect(0, 118, W, 30);
  g.fillStyle = S.prom; g.fillRect(0, 140, W, H - 140);
  g.fillStyle = 'rgba(60,30,80,.12)'; g.fillRect(0, 140, W, 5);
  const y = 178;
  const valet = (x, o = {}) => drawValet(g, { x, y, t: 0.6, col: V.color, dk: V.dark, hat, s: 1.6, fx: 0.5, ...o });
  const owner = (x, who, o = {}) => drawOwner(g, { x, y, t: 0.6, who, s: 1.6, fx: 0.5, ...o });
  const foe = (x, kind, o = {}) => { g.save(); g.translate(x, y); g.scale(1.35, 1.35); drawFoe(g, { x: 0, y: 0, kind, mode: 'lurk', mt: 1, vx: 0, vy: 0, dx: -1, id: 1, ...o }, 0.3); g.restore(); };
  const cap = (x, s, c = INK) => { g.font = '800 17px "Figtree GR", sans-serif'; const w = g.measureText(s).width + 20; fillR(g, x - w / 2, 190, w, 24, 12, c); text(g, s, x, 203, { size: 16, c: '#fff' }); };
  const arrow = (x0, x1, yy = 120, c = INK) => { g.strokeStyle = c; g.lineWidth = 5; g.lineCap = 'round'; g.setLineDash([2, 12]); g.beginPath(); g.moveTo(x0, yy); g.lineTo(x1, yy); g.stroke(); g.setLineDash([]); icon(g, 'arrow', x1, yy, 26, c); };
  const hall = (x, c = '#34408f', ic = 'lock') => {
    fillR(g, x - 48, 70, 96, 100, 8, INK); fillR(g, x - 45, 73, 90, 97, 6, '#fff6e6');
    g.fillStyle = c; g.beginPath(); g.arc(x, 72, 40, Math.PI, 0); g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
    fillR(g, x - 54, 66, 108, 14, 5, '#f0b840');
    fillC(g, x, 122, 26, c); icon(g, ic, x, 121, 30, '#ffc93c', c);
  };
  const chip = (x, yy, f, s, ok = true) => {
    g.font = '500 16px "DM Mono GR", monospace'; const w = g.measureText(s).width + 62;
    fillR(g, x - w / 2, yy - 18, w, 36, 18, ok ? '#fff' : '#ffd6d6'); g.strokeStyle = INK; g.lineWidth = 2.5; rr(g, x - w / 2, yy - 18, w, 36, 18); g.stroke();
    fillC(g, x - w / 2 + 19, yy, 13, f); icon(g, ok ? 'check' : 'cross', x - w / 2 + 19, yy, 14, '#fff');
    text(g, s, x - w / 2 + 40, yy + 1, { size: 16, f: 'mono', align: 'left' });
  };
  switch (cfg.id) {
    case 'errand':
      owner(80, 4); cap(80, 'Owner'); valet(250, { carry: false }); cap(250, 'Client (you)'); arrow(300, 370);
      hall(440); cap(440, 'Auth server'); arrow(500, 560); hall(630, FAMILIES[0].dark, 'photo'); cap(630, 'Resource server');
      drawToken(g, 530, 70, 1.3, { t: 0.2 });
      break;
    case 'scopes':
      owner(110, 7, { mood: 'happy' }); cap(110, 'Owner');
      chip(330, 70, '#1f9a5a', 'photos:read'); chip(330, 125, '#d8283c', 'account:admin', false);
      valet(500, { fx: -0.5 }); cap(500, 'Ask nicely'); owner(630, 12, { stern: true, mood: 'angry', fx: -1 }); cap(630, 'Strict owner', '#b8283c');
      break;
    case 'state':
      valet(130, { carry: true }); drawCode(g, 130, 62, 1.8, { col: V.color, sig: 0 }); cap(130, 'state = ★');
      arrow(200, 300); hall(380, V.dark, 'key'); cap(380, 'redirect_uri');
      g.save(); g.translate(520, 110); icon(g, 'cross', 0, 0, 50, INK); icon(g, 'cross', 0, 0, 40, '#ff4a5a'); g.restore();
      foe(630, 'forger'); drawCode(g, 630, 70, 1.6, { forged: true }); cap(630, 'Forged state', '#3f7a1a');
      break;
    case 'pkce':
      hall(100, V.dark, 'key'); glow(g, 100, 122, 50, '#39d0c0', 0.6); fillC(g, 100, 122, 26, '#0c3a44'); drawKey(g, 100, 122, 1.5); cap(100, 'code_verifier');
      text(g, 'SHA-256', 222, 92, { size: 17, f: 'mono', c: INK, stroke: '#fff', sw: 5 }); arrow(170, 270);
      valet(350, { carry: true }); drawCode(g, 350, 62, 1.8, { col: V.color, sealed: true }); cap(350, 'Sealed code');
      foe(590, 'snoop'); drawCode(g, 590, 72, 1.4, { col: V.color, sealed: true }); cap(590, 'invalid_grant', '#0e8a80');
      break;
    case 'refresh':
      drawToken(g, 120, 105, 2.6, { t: 0.1, frac: 0.15 }); cap(120, 'expires_in');
      arrow(200, 290); drawRefresh(g, 370, 105, 2.8, 0.2); cap(370, 'refresh_token', '#2c5aa8');
      arrow(450, 530); drawToken(g, 610, 105, 2.6, { t: 0.1, frac: 0.97 }); cap(610, 'Fresh token', '#1f7a5a');
      break;
    default:
      valet(140, { mood: 'worry', fx: 1 }); cap(140, 'Dash or revoke');
      for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(35,26,61,.25)'; fillR(g, 200 + i * 8, 110 + i * 18, 70 - i * 16, 6, 3, 'rgba(35,26,61,.3)'); }
      foe(400, 'bandit', { dx: 1, loot: {} }); drawToken(g, 400, 66, 1.5, { t: 0.3 }); cap(400, 'Bearer beware', '#b8283c');
      fillC(g, 590, 110, 46, INK); fillC(g, 590, 110, 42, '#e8285a'); icon(g, 'revoke', 590, 110, 54, '#fff'); cap(590, '/revoke');
  }
}
