// In-canvas HUD: score, objective, flow steps, held credential and the scope picker.
import { T } from './tuning.js';
import { clamp, damp, outBack, outCubic } from './util.js';
import { INK, CREAM, GOLD, alpha, dark, rr, circ, fillC, fillR, poly, text, measure, wrap, icon, sigil } from './paint.js';
import { drawOwner, drawCode, drawToken, drawValet } from './actors.js';
import { famColor, famIcon } from './view.js';
import { FAMILIES, SCOPES, OWNERS, MOODS, judge } from './content.js';

const PANEL = 'rgba(33,24,58,.86)';
const STEPS = [['out', 'Request'], ['consent', 'Consent'], ['back', 'Code'], ['swap', 'Exchange'], ['work', 'Access']];
export const fmt = n => Math.round(n).toLocaleString('en-US');
const clock = s => { s = Math.ceil(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function panel(g, x, y, w, h, r = 16, c = PANEL) {
  fillR(g, x, y + 3, w, h, r, 'rgba(20,10,40,.25)');
  fillR(g, x, y, w, h, r, c);
}

export class Hud {
  constructor(view) {
    this.view = view;
    this.shown = 0; this.bump = 0;
    this.hits = [];
    this.wire = [];
    this.cursor = 0;
    this.safe = { t: 0, r: 0, b: 0, l: 0 };
    this.touch = false;
    this.keys = { dash: 'Space', act: 'R', drop: 'Q' };
    this.coach = null; this.banner = null; this.feed = [];
    this.showWire = true;
    this.objA = 0; this.lastObj = '';
    this.cardK = [0, 0, 0, 0]; this.nope = 0;
  }
  reset() { this.shown = this.view.me?.score ?? 0; this.wire = []; this.feed = []; this.coach = null; this.banner = null; this.objA = 0; this.lastObj = ''; this.say = null; }

  get u() { // ui scale
    const { w, h } = this.view;
    const base = this.view.portrait ? clamp(w / 400, 0.85, 1.5) : clamp(Math.min(w / 1280, h / 720), 0.72, 1.5);
    return base * (this.big ? 1.15 : 1);
  }
  layout() {
    const v = this.view, u = this.u;
    if (v.portrait) return { t: 118 * u + this.safe.t, b: (this.touch ? 150 : 70) * u + this.safe.b };
    if (v.h < 520) return { t: 0, b: 0 };
    return { t: 34 * u, b: 50 * u };
  }

  on(e) {
    const me = this.view.me;
    if (e.v !== me) return;
    if (e.type === 'wire') { this.wire.push({ ...e, age: 0 }); if (this.wire.length > 5) this.wire.shift(); }
    if (e.type === 'complete') this.bump = 1;
    if (e.type === 'take' || e.type === 'missing') { this.cursor = 0; this.draftT = 0; this.cardK = [0, 0, 0, 0]; this.msg = e.type === 'missing' ? `${OWNERS[me.job.who]}: “You’ll also need ${e.missing.join(' and ')}.”` : ''; }
    if (e.type === 'refuse' && me.phase === 'draft') {
      this.nope = 1;
      this.msg = e.why === 'empty' ? 'Pick at least one scope first.' : e.why === 'extra' ? `This errand doesn’t need ${e.verdict.extra[0]}. Leave it out.` : `This errand needs ${e.verdict.missing?.[0]}.`;
    }
    if (e.type === 'toggle') { this.cardK[e.i] = 1; if (!me.redraft) this.msg = ''; }
  }
  say1(who, s, dur = 4) { this.coach = { who, s, t: 0, dur }; }
  announce(title, sub = '', dur = 2.4, c = GOLD) { this.banner = { title, sub, t: 0, dur, c }; }
  note(s, c = '#fff') { this.feed.push({ s, c, t: 0 }); if (this.feed.length > 4) this.feed.shift(); }

  update(dt) {
    const me = this.view.me;
    if (!me) return;
    const d = me.score - this.shown;
    this.shown = Math.abs(d) < 1 ? me.score : this.shown + d * damp(9, dt) + Math.sign(d) * Math.min(Math.abs(d), dt * 60);
    if ((d > 0 && this.shown > me.score) || (d < 0 && this.shown < me.score)) this.shown = me.score;
    this.bump = Math.max(0, this.bump - dt * 3); this.nope = Math.max(0, this.nope - dt * 3);
    this.draftT = (this.draftT ?? 0) + dt;
    this.cardK = this.cardK.map(k => Math.max(0, k - dt * 5));
    for (const l of this.wire) l.age += dt;
    for (const f of this.feed) f.t += dt;
    this.feed = this.feed.filter(f => f.t < 4);
    const waiting = this.coach?.t === 0 && this.banner && this.banner.t < this.banner.dur - 0.6; // title card first
    if (this.coach && !waiting) { this.coach.t += Math.max(dt, 1e-4); if (this.coach.t > this.coach.dur) this.coach = null; }
    if (this.banner) { this.banner.t += dt; if (this.banner.t > this.banner.dur) this.banner = null; }
    const o = this.objective();
    if (o !== this.lastObj) { this.lastObj = o; this.objA = 0; }
    this.objA = Math.min(1, this.objA + dt * 5);
  }

  key(a) { return this.touch ? { dash: 'DASH', act: a === 'act' ? (this.view.world.actFor(this.view.me) === 'revoke' ? 'REVOKE' : 'REFRESH') : '' }[a] : this.keys[a]; }

  objective() {
    const w = this.view.world, v = this.view.me;
    if (!v || w.over) return '';
    const who = v.job ? OWNERS[v.job.who] : '';
    switch (v.phase) {
      case 'idle': return w.jobs.some(j => w.canTake(v, j)) ? 'Meet a resource owner to take an errand' : 'Waiting for the next owner…';
      case 'draft': return 'Choose the scopes to ask for';
      case 'out': return `Redirect ${who} to /authorize`;
      case 'consent': return v.pt > v.consentLen - 0.7 && v.verdict.exact && v.stats.jobs < 3 ? `${this.key('dash')} when the ring turns green to boost` : `${who} is deciding`;
      case 'back': {
        const th = w.foes.find(f => f.target === v && f.loot && !f.loot.sealed);
        return th ? `Catch the thief! ${this.key('dash')} to dash` : 'Carry the code back to your redirect URI';
      }
      case 'swap': return 'Exchanging code for a token on the back channel';
      case 'work':
        if (v.stolen) return v.stolen.loot ? `Token stolen! Catch the thief or ${this.key('act')} to revoke` : `Press ${this.key('act')} to revoke the stolen token`;
        if (w.tokenLeft(v) <= 0) return v.refreshT > 0 ? 'Refreshing…' : `Token expired. ${this.key('act')} to refresh`;
        return `${(v.follow ?? v.job.errand).text}  ·  ${v.got}/${v.need}`;
    }
    return '';
  }

  hit(x, y) { for (let i = this.hits.length - 1; i >= 0; i--) { const h = this.hits[i]; if (x >= h.x && y >= h.y && x <= h.x + h.w && y <= h.y + h.h) return h; } return null; }

  draw(g) {
    const V = this.view, w = V.world, me = V.me;
    this.hits = [];
    if (!w || !me) return;
    g.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    const u = this.u, W = V.w / u, H = V.h / u;
    this.drawEdges(g, W, H, u);
    g.save(); g.scale(u, u);
    const s = { t: this.safe.t / u + 10, l: this.safe.l / u + 12, r: this.safe.r / u + 12, b: this.safe.b / u + 10 };
    this.W = W; this.H = H; this.s = s;
    if (this.minimal) { g.restore(); return; }
    this.drawScore(g, w, me);
    this.drawTop(g, w, me);
    if (this.board) this.drawBoard(g, w, me);
    if (me.phase !== 'draft') { this.drawDock(g, w, me); if (!this.board && !(this.coach?.low && this.W < 1500)) this.drawWire(g); }
    this.drawFeed(g);
    if (me.phase === 'draft' && me.job) this.drawDraft(g, w, me);
    this.drawCoach(g, me);
    this.drawBanner(g);
    g.restore();
  }
  addHit(x, y, w, h, act, arg) { const u = this.u; this.hits.push({ x: x * u, y: y * u, w: w * u, h: h * u, act, arg }); }

  // Off-screen objective arrow and danger vignette.
  drawEdges(g, W, H, u) {
    const V = this.view, me = V.me, w = V.world;
    const danger = me.stolen ? 1 : me.phase === 'work' && me.refresh && w.tokenLeft(me) < 3 ? 0.5 : 0;
    if (danger && V.opts.flash > 0) {
      const a = danger * (0.28 + 0.12 * Math.sin(V.time * 8)) * V.opts.flash;
      const gr = g.createRadialGradient(V.w / 2, V.h / 2, Math.min(V.w, V.h) * 0.35, V.w / 2, V.h / 2, Math.max(V.w, V.h) * 0.7);
      gr.addColorStop(0, 'rgba(255,30,80,0)'); gr.addColorStop(1, `rgba(255,30,80,${a})`);
      g.fillStyle = gr; g.fillRect(0, 0, V.w, V.h);
    }
    const goal = V.goal();
    if (!goal || !V.follow) return;
    const p = V.toScreen(goal.x, goal.y - 30), m = 34 * u, ins = V.inset ?? { t: 0, b: 0 };
    const x0 = m, x1 = V.w - m, y0 = ins.t + m + (V.portrait ? 0 : 50 * u), y1 = V.h - ins.b - m;
    if (p.x > 0 && p.x < V.w && p.y > ins.t - 20 && p.y < V.h - ins.b + 20) return;
    const c = V.toScreen(me.x, me.y - 30), dx = p.x - c.x, dy = p.y - c.y;
    const k = Math.min(dx > 0 ? (x1 - c.x) / dx : dx < 0 ? (x0 - c.x) / dx : 9, dy > 0 ? (y1 - c.y) / dy : dy < 0 ? (y0 - c.y) / dy : 9);
    const x = clamp(c.x + dx * k, x0, x1), y = clamp(c.y + dy * k, y0, y1), a = Math.atan2(dy, dx);
    g.save(); g.translate(x, y); g.scale(u * 1.1, u * 1.1);
    g.save(); g.rotate(a); poly(g, [30, 0, 14, -12, 14, 12], INK); poly(g, [26, 0, 16, -8, 16, 8], GOLD); g.restore();
    fillC(g, 0, 0, 19, INK); fillC(g, 0, 0, 16, goal.kind === 'thief' ? '#ff4f7a' : GOLD);
    icon(g, { job: 'person', gate: 'lock', door: 'arrow', unit: 'key', thief: 'revoke' }[goal.kind], 0, 0, 18, INK, GOLD);
    g.restore();
  }

  drawScore(g, w, me) {
    const { s } = this, x = s.l, y = s.t, P = this.view.portrait;
    const bw = P ? 150 : 176, bh = P ? 56 : 58;
    panel(g, x, y, bw, bh);
    const k = 1 + this.bump * 0.16;
    g.save(); g.translate(x + 14, y + 23); g.scale(k, k);
    text(g, fmt(this.shown), 0, 0, { size: P ? 25 : 28, f: 'display', c: this.bump > 0.1 ? GOLD : '#fff', align: 'left', max: bw - 24 });
    g.restore();
    const cfg = w.cfg, sy = y + bh - 13;
    if (cfg.goal) {
      const gapX = Math.min(16, (bw - 84) / Math.max(1, cfg.goal - 1));
      for (let i = 0; i < cfg.goal; i++) { const cx = x + 20 + i * gapX, done = i < me.stats.jobs; fillC(g, cx, sy, Math.min(6, gapX / 2 - 1), done ? GOLD : 'rgba(255,255,255,.22)'); if (done) icon(g, 'check', cx, sy, 8, INK); }
    } else { const sub = `${me.stats.jobs} errand${me.stats.jobs === 1 ? '' : 's'}`; text(g, sub, x + 14, sy + 1, { size: 13, w: 600, c: '#cfc4e8', align: 'left' }); }
    if (me.combo > 0) {
      const label = `×${+w.mult(me).toFixed(2)}`, cw = measure(g, label, 13) + 14;
      const bx = x + bw - cw - 8;
      fillR(g, bx, sy - 10, cw, 19, 9.5, '#ff4f6e');
      text(g, label, bx + cw / 2, sy, { size: 13, c: '#fff' });
    }
  }

  drawTop(g, w, me) {
    const { s, W } = this, P = this.view.portrait, cfg = w.cfg;
    // clock
    const right = W - s.r - (this.touch || !this.noPause ? 54 / this.u + 4 : 0);
    if (cfg.time) {
      const low = w.left < 15, cw = P ? 84 : 104, cx = right - cw;
      panel(g, cx, s.t, cw, P ? 56 : 44, 16, low && Math.floor(w.left * 2) % 2 ? 'rgba(200,40,60,.92)' : PANEL);
      if (!P) icon(g, 'clock', cx + 22, s.t + 22, 18, low ? '#fff' : GOLD);
      text(g, clock(w.left), cx + cw / 2 + (P ? 0 : 10), s.t + (P ? 24 : 23), { size: 24, c: '#fff' });
      if (P) text(g, cfg.rush ? 'Rush' : `Shift ${this.shiftNo ?? ''}`, cx + cw / 2, s.t + 46, { size: 12, w: 600, c: '#cfc4e8' });
    }
    // objective + steps
    const obj = this.lastObj;
    if (!obj || this.hideObj) return;
    const maxW = P ? W - 24 : Math.min(560, W - 520);
    const size = P ? 15 : 16;
    const tw = Math.min(maxW, Math.max(P ? W - 24 : 330, measure(g, obj, size) + 40));
    const x = W / 2 - tw / 2, yy = P ? s.t + 64 + (this.board ? 30 : 0) : s.t;
    const idx = STEPS.findIndex(q => q[0] === me.phase);
    const alert = me.stolen || (me.phase === 'work' && w.tokenLeft(me) <= 0);
    panel(g, x, yy, tw, 58, 16, alert ? 'rgba(170,30,70,.94)' : PANEL);
    g.save(); g.globalAlpha = 0.3 + 0.7 * this.objA;
    text(g, obj, W / 2, yy + 19 + (1 - outCubic(this.objA)) * 5, { size, c: '#fff', max: tw - 20 });
    g.restore();
    const sw = (tw - 24) / 5;
    STEPS.forEach(([id, name], i) => {
      const sx = x + 12 + i * sw, on = i === idx, done = idx > i;
      fillR(g, sx + 2, yy + 35, sw - 4, 16, 8, on ? GOLD : done ? '#39b89a' : 'rgba(255,255,255,.12)');
      text(g, name, sx + sw / 2, yy + 43.5, { size: 11, c: on ? INK : done ? '#fff' : '#a99cc8', max: sw - 8 });
    });
    this.topY = yy + 58;
  }

  get sideBoard() { return !this.view.portrait && !this.touch && this.view.h >= 520 && this.W / 2 - 290 - this.s.l >= 230; }
  drawBoard(g, w, me) {
    const { s, W, H } = this, B = this.board, rows = B.rows;
    if (this.view.portrait) return this.drawStrip(g, B, s.l, s.t + 62, W - s.l - s.r);
    if (!this.sideBoard) return this.drawStrip(g, B, s.l, s.t + (this.touch ? 116 : 66), 300);
    // Bottom-left, level with the dock, clear of the vaults.
    const bw = Math.min(330, W / 2 - 290 - s.l), h = 92, x = s.l, y = H - s.b - h + 4;
    panel(g, x, y, bw, h, 16, 'rgba(33,24,58,.86)');
    fillC(g, x + 14, y + 14, 4.5, B.live ? '#5dff9a' : '#a99cc8');
    text(g, B.title, x + 25, y + 15, { size: 12, c: B.live ? '#8dffa8' : '#cfc4e8', align: 'left', max: bw - 34 });
    const cw = (bw - 16) / 2;
    rows.forEach((r, i) => {
      const rx = x + 8 + (i % 2) * cw, ry = y + 36 + (i >> 1) * 21;
      if (r.me) fillR(g, rx, ry - 10, cw - 2, 20, 7, 'rgba(255,255,255,.16)');
      sigil(g, r.sigil, rx + 11, ry, 5.5, r.color);
      const sc = fmt(r.score), sw = measure(g, sc, 13);
      text(g, sc, rx + cw - 8, ry + 1, { size: 13, c: i === 0 ? GOLD : '#fff', align: 'right' });
      let nm = r.name; const room = cw - 34 - sw;
      if (measure(g, nm, 13, 600) > room && nm.includes(' ')) nm = nm.split(' ')[1];
      text(g, nm, rx + 22, ry + 1, { size: 13, w: r.me ? 800 : 600, c: '#fff', align: 'left', max: room });
    });
    this.drawMeter(g, B, x + 12, y + h - 13, bw - 24);
  }
  drawStrip(g, B, x, y, w) {
    const n = B.rows.length, mw = 74, cw = Math.min(84, (w - mw) / Math.max(1, n));
    for (let i = 0; i < n; i++) {
      const r = B.rows[i], cx = x + i * cw;
      fillR(g, cx, y, cw - 4, 24, 12, r.me ? 'rgba(60,44,110,.96)' : 'rgba(33,24,58,.78)');
      sigil(g, r.sigil, cx + 12, y + 12, 5.5, r.color);
      text(g, fmt(r.score), cx + 22, y + 13, { size: 12, c: i === 0 ? GOLD : '#fff', align: 'left', max: cw - 30 });
    }
    const mx = x + n * cw, fest = B.fest > 0;
    fillR(g, mx, y, mw, 24, 12, fest ? '#b8860b' : B.raid ? '#b8283c' : 'rgba(33,24,58,.78)');
    fillC(g, mx + 11, y + 12, 4, B.live ? '#5dff9a' : '#a99cc8');
    text(g, fest ? `×${T.festMul} ${Math.ceil(B.fest)}s` : B.raid ? 'RAID!' : `${B.meter}/${B.goal}`, mx + 19, y + 13, { size: 12, c: '#fff', align: 'left', max: mw - 24 });
  }
  drawMeter(g, B, x, y, w) {
    const fest = B.fest > 0, c = fest ? GOLD : B.raid ? '#ff4f6e' : '#39d0c0';
    const label = fest ? `Festival ×${T.festMul} ${Math.ceil(B.fest)}s` : B.raid ? 'Raid! Bonk them' : `Team goal ${B.meter}/${B.goal}`;
    text(g, label, x, y + 1, { size: 12, c: fest || B.raid ? c : '#cfc4e8', align: 'left' });
    const bx = x + 112, bw = w - 112;
    fillR(g, bx, y - 3.5, bw, 7, 3.5, 'rgba(255,255,255,.15)');
    fillR(g, bx, y - 3.5, Math.max(7, bw * clamp(fest ? B.fest / B.festLen : B.raid ? 1 : B.meter / B.goal, 0, 1)), 7, 3.5, c);
  }

  // The credential in hand.
  drawDock(g, w, me) {
    const { s, W, H } = this, P = this.view.portrait, t = this.view.time;
    const small = this.view.h < 520;
    let title, sub, frac = null, col = GOLD, glyph;
    const scopes = me.phase === 'work' ? me.granted : me.asked;
    switch (me.phase) {
      case 'idle': case 'draft': return this.drawIdleDock(g, w, me);
      case 'out': case 'consent':
        title = 'Authorization request'; col = '#c8b8ff';
        sub = [me.state && `state=${me.state.slice(0, 6)}`, me.pkce && 'PKCE S256'].filter(Boolean).join(' · ') || 'response_type=code';
        glyph = (x, y) => { fillR(g, x - 15, y - 15, 30, 30, 9, me.app.color); sigil(g, me.app.sigil, x, y, 9, '#fff'); };
        break;
      case 'back': case 'swap': {
        title = 'Authorization code'; col = '#7ff0e0';
        const left = Math.max(0, me.codeExp - w.t);
        if (me.phase === 'back' && me.codeTtl < 100) { frac = left / me.codeTtl; sub = `single use · ${Math.ceil(left)}s left`; } else sub = me.phase === 'swap' ? 'POST /token …' : 'single use · not a token yet';
        glyph = (x, y) => drawCode(g, x - 2, y, 0.95, { col: me.app.color, sig: me.app.sigil, sealed: !!me.pkce });
        break;
      }
      case 'work': {
        const left = w.tokenLeft(me);
        title = me.stolen ? 'Token stolen!' : left <= 0 ? 'Access token expired' : 'Access token';
        col = me.stolen || left <= 0 ? '#ff6a7a' : left < 5 && me.refresh ? '#ff9a4a' : GOLD;
        if (me.accessTtl < 100) { frac = left / me.accessTtl; sub = me.stolen ? 'someone else is using it' : `Bearer · ${Math.ceil(left)}s · refresh #${me.gen}`; }
        else sub = 'Bearer · opens only these scopes';
        glyph = (x, y) => drawToken(g, x, y, 1.05, { t, dead: left <= 0 || !!me.stolen });
        break;
      }
    }
    const act = w.actFor(me);
    const showAct = act && !this.touch;
    const chips = scopes.length;
    const dw = P ? W - 24 : 420, dh = 56;
    const x = P ? 12 : small ? s.l : W / 2 - (dw + (showAct ? 132 : 0)) / 2;
    const y = P ? H - s.b - dh : H - s.b - dh + 4;
    const dy = P && this.touch ? (this.topY ?? 200) + 8 : y;
    const dx = x, dW = small && !P ? 330 : dw;
    if (small && this.touch && !P) return this.drawMini(g, me, title, frac, col, glyph);
    panel(g, dx, dy, dW, dh, 18);
    g.save(); g.beginPath(); g.rect(dx, dy, dW, dh); glyph(dx + 30, dy + 28); g.restore();
    const chipW = chips * 26;
    text(g, title, dx + 58, dy + 18, { size: 16, c: col, align: 'left', max: dW - 70 - chipW });
    text(g, sub, dx + 58, dy + 37, { size: 12, f: 'mono', c: '#d8cff0', align: 'left', max: dW - 70 - (P ? 0 : chipW) });
    scopes.forEach((sc, i) => {
      const cx = dx + dW - 22 - (chips - 1 - i) * 26, cy = dy + (P ? 18 : 26);
      const done = me.phase === 'work' && (me.follow ?? me.job.errand).scopes.includes(sc) && !(me.queue?.[sc] > 0) && !w.units.some(q => q.v === me && !q.done && q.scope === sc);
      g.globalAlpha = done ? 0.45 : 1;
      fillC(g, cx, cy, P ? 10 : 12, famColor(sc)); icon(g, done ? 'check' : famIcon(sc), cx, cy, P ? 12 : 15, '#fff');
      g.globalAlpha = 1;
    });
    if (frac !== null) { fillR(g, dx + 58, dy + dh - 9, dW - 74, 4, 2, 'rgba(255,255,255,.15)'); fillR(g, dx + 58, dy + dh - 9, Math.max(4, (dW - 74) * clamp(frac, 0, 1)), 4, 2, col); }
    if (showAct) {
      const bx = dx + dW + 8, bw = 124;
      const urgent = act === 'revoke' || w.tokenLeft(me) < Math.min(5, me.accessTtl * 0.4);
      const ready = act === 'revoke' || (!me.refreshT && me.refreshCd <= 0 && w.tokenLeft(me) <= me.accessTtl * 0.8);
      const k = urgent && !me.refreshT ? 1 + Math.sin(t * 10) * 0.04 : 1;
      g.save(); g.translate(bx + bw / 2, dy + dh / 2); g.scale(k, k);
      const bc = act === 'revoke' ? '#e8285a' : urgent ? '#2f8cff' : ready ? '#2c5aa8' : 'rgba(33,24,58,.7)';
      fillR(g, -bw / 2, -dh / 2 + 3, bw, dh, 18, 'rgba(20,10,40,.3)'); fillR(g, -bw / 2, -dh / 2, bw, dh, 18, bc);
      if (me.refreshT > 0) { g.save(); rr(g, -bw / 2, -dh / 2, bw, dh, 18); g.clip(); g.fillStyle = '#4aa8ff'; g.fillRect(-bw / 2, -dh / 2, bw * (1 - me.refreshT / T.refreshSec), dh); g.restore(); }
      g.globalAlpha = ready || me.refreshT > 0 ? 1 : 0.55;
      icon(g, act, -bw / 2 + 22, -8, 18, '#fff');
      text(g, act === 'revoke' ? 'Revoke' : 'Refresh', -bw / 2 + 38, -7, { size: 16, c: '#fff', align: 'left' });
      this.cap(g, this.keys.act, 0, 14, true);
      g.restore();
      this.addHit(bx, dy, bw, dh, 'act');
    }
  }
  drawMini(g, me, title, frac, col, glyph) {
    const x = this.s.l, y = this.s.t + 70;
    panel(g, x, y, 176, 40, 14);
    g.save(); g.translate(x + 22, y + 20); g.scale(0.75, 0.75); glyph(0, 0); g.restore();
    text(g, title, x + 42, y + (frac !== null ? 15 : 21), { size: 13, c: col, align: 'left', max: 126 });
    if (frac !== null) { fillR(g, x + 42, y + 27, 122, 5, 2.5, 'rgba(255,255,255,.15)'); fillR(g, x + 42, y + 27, Math.max(5, 122 * clamp(frac, 0, 1)), 5, 2.5, col); }
  }
  drawIdleDock(g, w, me) {
    if (this.touch || this.view.portrait || me.stats.jobs > 1 || this.hideHelp) return;
    const items = [[this.keys.move ?? 'WASD', 'move'], [this.keys.dash, 'dash']];
    if (w.cfg.refresh) items.push([this.keys.act, 'refresh']);
    let tw = 0; const ws = items.map(([k, l]) => { const a = measure(g, k, 13) + 16 + measure(g, l, 14, 600) + 26; tw += a; return a; });
    let x = this.W / 2 - tw / 2; const y = this.H - this.s.b - 22;
    panel(g, x - 8, y - 18, tw + 8, 36, 18);
    items.forEach(([k, l], i) => { const kw = this.cap(g, k, x + 4, y); text(g, l, x + kw + 12, y + 1, { size: 14, w: 600, c: '#fff', align: 'left' }); x += ws[i]; });
  }
  cap(g, k, x, y, center) {
    const w = Math.max(22, measure(g, k, 13) + 12), x0 = center ? x - w / 2 : x;
    fillR(g, x0, y - 10, w, 21, 6, 'rgba(0,0,0,.35)'); fillR(g, x0, y - 11, w, 20, 6, '#fff6e3');
    text(g, k, x0 + w / 2, y, { size: 13, c: INK });
    return w;
  }

  drawWire(g) {
    if (!this.showWire || this.view.portrait || this.W < 1100 || this.touch) return;
    const lines = this.wire.filter(l => l.age < 9).slice(-4);
    const x = this.s.l, maxc = 44;
    let y = this.H - this.s.b - 8 - (lines.length - 1) * 17;
    if (!lines.length) return;
    const room = (this.W / 2 - 290 - x);
    const n = Math.min(maxc, Math.floor(room / 7.3));
    if (n < 24) return;
    fillR(g, x - 4, y - 30, n * 7.25 + 22, lines.length * 17 + 30, 10, 'rgba(20,14,40,.62)');
    text(g, 'ON THE WIRE', x + 6, y - 18, { size: 10, c: '#a99cc8', align: 'left' });
    for (const l of lines) {
      const c = { info: '#e8e0ff', good: '#8dffa8', bad: '#ff8a9a', warn: '#ffd27a' }[l.kind];
      const tag = { front: '↗', back: '⇄', api: '•', thief: '✕' }[l.dir] ?? '•';
      g.globalAlpha = clamp((9 - l.age) / 1.5, 0, 1);
      const str = `${tag} ${l.line}`;
      text(g, str.length > n ? str.slice(0, n - 1) + '…' : str, x + 6, y, { size: 12, f: 'mono', c, align: 'left' });
      y += 17;
    }
    g.globalAlpha = 1;
  }

  drawFeed(g) {
    const P = this.view.portrait;
    let y = P ? (this.topY ?? 200) + (this.touch ? 76 : 14) : this.s.t + (this.view.h < 520 && this.touch ? 124 : 68) + (this.board && !this.sideBoard ? 30 : 0);
    for (const f of this.feed) {
      g.globalAlpha = clamp((4 - f.t) * 2, 0, 1) * clamp(f.t * 6, 0, 1);
      const tw = measure(g, f.s, 13, 600) + 20;
      fillR(g, this.s.l, y, tw, 24, 12, 'rgba(33,24,58,.75)');
      text(g, f.s, this.s.l + 10, y + 13, { size: 13, w: 600, c: f.c, align: 'left' });
      y += 28;
    }
    g.globalAlpha = 1;
  }

  // ---------- scope picker ----------
  drawDraft(g, w, me) {
    const { W, H, s } = this, job = me.job, n = me.offer.length, t = this.view.time;
    const P = this.view.portrait || W < 640;
    const short = H < 560 && !P;
    const k = outBack(this.draftT / 0.22, 1.2);
    const cols = P ? 2 : n, rows = Math.ceil(n / cols);
    const pw = P ? Math.min(W - 16, 440) : Math.min(W - 40, 150 + n * 168 - 60 + (n < 4 ? 60 : 0));
    const gap = 10, cw = (pw - 32 - gap * (cols - 1)) / cols, ch = P ? 96 : short ? 96 : 128;
    const headH = P ? 104 : short ? 70 : 92, footH = P ? 104 : short ? 54 : 66;
    const ph = headH + rows * ch + (rows - 1) * gap + footH + 8;
    const px = W / 2 - pw / 2 + Math.sin(this.nope * 30) * this.nope * 8;
    const py = (P ? H - s.b - ph - 6 : short ? Math.max(8, H - ph - 10) : H - s.b - ph - 8) + (1 - k) * 60;
    g.save(); g.globalAlpha = clamp(this.draftT / 0.12, 0, 1);
    fillR(g, px, py + 8, pw, ph, 24, 'rgba(20,10,40,.35)');
    fillR(g, px - 3, py - 3, pw + 6, ph + 6, 27, INK);
    fillR(g, px, py, pw, ph, 24, CREAM);
    this.addHit(px, py, pw, ph, 'none');

    // header: who and what
    const mood = MOODS[job.mood], hinted = w.hinted(me);
    const ax = px + 46, ay = py + (short ? 58 : 70);
    fillC(g, ax, ay - 26, short ? 26 : 32, ['#cdeedd', '#ffe6b0', '#ffcfc8'][job.mood]);
    g.save(); circ(g, ax, ay - 26, short ? 26 : 32); g.clip();
    drawOwner(g, { x: ax, y: ay + (short ? 22 : 26), t, who: job.who, s: short ? 1.25 : 1.5, stern: job.mood === 2, vip: job.vip });
    g.restore();
    const hx = px + 90;
    const nameW = measure(g, OWNERS[job.who], 15);
    text(g, OWNERS[job.who], hx, py + 22, { size: 15, c: '#6a5a80', align: 'left' });
    const tag = P ? mood.name : `${mood.name} · ${mood.blurb.toLowerCase()}`, tagW = measure(g, tag, 12) + 16;
    fillR(g, hx + nameW + 8, py + 12, tagW, 20, 10, ['#bfeed3', '#ffe0a0', '#ffc4bc'][job.mood]);
    text(g, tag, hx + nameW + 8 + tagW / 2, py + 22.5, { size: 12, c: ['#17603c', '#7a4a00', '#8a1c1c'][job.mood] });
    const qs = short ? 20 : 23;
    const lines = wrap(g, `“${job.errand.text}”`, pw - (hx - px) - (P ? 16 : 60), P ? 19 : qs, 800);
    lines.slice(0, 2).forEach((l, i) => text(g, l, hx, py + (short ? 48 : 52) + i * (P ? 22 : 25) - (!P && lines.length > 1 ? 6 : 0), { size: P ? 19 : !P && lines.length > 1 ? 19 : qs, align: 'left', max: pw - (hx - px) - 14 }));

    // cards
    const asked = me.offer.filter(o => o.on).map(o => o.scope);
    const verdict = judge(job.errand, asked, job.mood);
    me.offer.forEach((o, i) => {
      const S = SCOPES[o.scope], col = famColor(o.scope), F = FAMILIES[S.fam];
      const cx = px + 16 + (i % cols) * (cw + gap), cy = py + headH + Math.floor(i / cols) * (ch + gap);
      const pop = 1 + this.cardK[i] * 0.06, appear = outBack((this.draftT - i * 0.03) / 0.25);
      g.save(); g.translate(cx + cw / 2, cy + ch / 2); g.scale(pop * appear, pop * appear); g.translate(-cw / 2, -ch / 2);
      fillR(g, 0, 4, cw, ch, 16, o.on ? dark(col, 0.35) : '#dccfbd');
      fillR(g, 0, o.on ? 2 : 0, cw, ch, 16, o.on ? col : '#ffffff');
      if (!o.on) { g.strokeStyle = alpha(col, 0.55); g.lineWidth = 2; rr(g, 1, 1, cw - 2, ch - 2, 15); g.stroke(); }
      if (this.kbd && this.cursor === i) { g.strokeStyle = INK; g.lineWidth = 3; g.setLineDash([7, 5]); rr(g, -4, -4, cw + 8, ch + 10, 19); g.stroke(); g.setLineDash([]); }
      const fg = o.on ? '#fff' : INK, wide = ch < 110, sub = o.on ? '#fff' : dark(col, 0.3);
      let badge = null;
      if (hinted && o.need) badge = ['NEEDED', '#1f9a5a'];
      else if (o.bribe) badge = [`BRIBE +${T.ptsBribe}`, '#c2410c'];
      const verb = S.wild ? 'RISKY' : S.write ? 'WRITE' : 'READ', vic = S.wild ? 'wild' : S.write ? 'pen' : 'eye';
      const tagAt = (vx, vy) => {
        const vw = measure(g, verb, 11) + 26;
        fillR(g, vx, vy - 9, vw, 18, 9, o.on ? 'rgba(0,0,0,.2)' : alpha(col, 0.16));
        icon(g, vic, vx + 10, vy, 10, sub, o.on ? col : '#fff');
        text(g, verb, vx + 18, vy + 1, { size: 11, c: sub, align: 'left' });
        return vw;
      };
      const mark = (kx, ky) => {
        if (o.on) { fillC(g, kx, ky, 11, '#fff'); icon(g, 'check', kx, ky, 13, dark(col, 0.2)); }
        else if (!this.touch && !this.keys.go) { fillR(g, kx - 11, ky - 11, 22, 22, 7, '#efe6d8'); text(g, String(i + 1), kx, ky + 1, { size: 13, c: '#6a5a80' }); }
        else { g.strokeStyle = '#d8ccbc'; g.lineWidth = 2.5; circ(g, kx, ky, 10); g.stroke(); }
      };
      if (wide) {
        fillC(g, 26, 27, 17, o.on ? 'rgba(255,255,255,.25)' : col);
        icon(g, famIcon(o.scope), 26, 27, 21, '#fff', F ? F.dark : '#2a1c3c');
        tagAt(50, 18);
        text(g, S.short, 50, 40, { size: 15, c: fg, align: 'left', max: cw - 58 });
        text(g, o.scope, 11, 62, { size: 12.5, f: 'mono', c: sub, align: 'left', max: cw - (badge ? 20 : 44) });
        if (badge) { const bw = measure(g, badge[0], 10.5) + 14; fillR(g, 10, ch - 21, bw, 16, 8, badge[1]); text(g, badge[0], 10 + bw / 2, ch - 12.5, { size: 10.5, c: '#fff' }); }
        mark(cw - 18, ch - 15);
      } else {
        fillC(g, 30, 32, 19, o.on ? 'rgba(255,255,255,.25)' : col);
        icon(g, famIcon(o.scope), 30, 32, 23, '#fff', F ? F.dark : '#2a1c3c');
        tagAt(56, 40);
        mark(cw - 18, 18);
        const ls = wrap(g, S.label, cw - 24, 16, 800);
        ls.slice(0, 2).forEach((l, j) => text(g, l, 13, 70 + j * 18 - (ls.length > 1 ? 4 : -6), { size: 16, c: fg, align: 'left' }));
        text(g, o.scope, 13, ch - 16, { size: 13, f: 'mono', c: sub, align: 'left', max: cw - 22 });
        if (badge) { const bw = measure(g, badge[0], 11) + 14, bx = cw / 2 - bw / 2; fillR(g, bx, -11, bw, 18, 9, badge[1]); text(g, badge[0], bx + bw / 2, -1.5, { size: 11, c: '#fff' }); }
      }
      g.restore();
      this.addHit(cx, cy, cw, ch, 'toggle', i);
    });

    // footer
    const fy = py + headH + rows * (ch + gap) - gap + 8;
    let msg = this.msg, mc = '#c2410c';
    if (!msg && short && this.coach && !(hinted && asked.length && !verdict.exact)) { msg = this.coach.s; mc = '#34408f'; }
    if (!msg) {
      const bribe = me.offer.find(o => o.bribe);
      if (hinted && asked.length && !verdict.allow) { msg = `${OWNERS[job.who]} will refuse this.`; mc = '#d8283c'; }
      else if (asked.length && verdict.extra.length && hinted) { msg = `Allowed, but greedy: no +${T.ptsExact} bonus, heavier token.`; mc = '#a35a00'; }
      else if (bribe) { msg = P ? `Growth offers +${T.ptsBribe} for an extra scope.` : `The growth team will pay +${T.ptsBribe} if you slip in ${bribe.scope}.`; mc = '#a35a00'; }
      else { msg = P ? `${mood.blurb}. Ask only for what the errand needs.` : `Ask for exactly what the errand needs. Least privilege pays +${T.ptsExact}.`; mc = '#6a5a80'; }
    }
    const bw = P ? pw - 32 - 64 : 210, bh = short ? 42 : 48;
    const bx = px + pw - 16 - bw, by = P ? fy + 40 : fy + (footH - bh) / 2 - 2;
    if (P) wrap(g, msg, pw - 32, 14, 800).slice(0, 2).forEach((l, i, a) => text(g, l, px + pw / 2, fy + 18 + i * 16 - (a.length - 1) * 8, { size: 14, c: mc }));
    else {
      const mx = px + 20, mw = bx - mx - (me.redraft ? 16 : 110);
      let fs = short ? 13 : 15, ml = wrap(g, msg, mw, fs, 800);
      while (ml.length > 3 && fs > 11) ml = wrap(g, msg, mw, --fs, 800);
      ml.slice(0, 3).forEach((l, i, a) => text(g, l, mx, by + bh / 2 + (i - (a.length - 1) / 2) * (fs + 3), { size: fs, c: mc, align: 'left' }));
    }
    if (!me.redraft) {
      const qx = P ? px + 16 : bx - 100, qw = P ? 54 : 90;
      fillR(g, qx, by, qw, bh, 14, '#eadfce');
      text(g, P ? '✕' : 'Back', qx + qw / 2, by + bh / 2 + (P || this.touch ? 1 : -6), { size: P ? 18 : 15, c: '#6a5a80' });
      if (!P && !this.touch) text(g, this.keys.drop, qx + qw / 2, by + bh / 2 + 11, { size: 11, w: 600, c: '#8a7a98' });
      this.addHit(qx, by, qw, bh, 'drop');
    }
    const ready = asked.length > 0 && (!w.guided || verdict.exact);
    const pulse = ready && w.guided ? 1 + Math.sin(t * 8) * 0.025 : 1;
    g.save(); g.translate(bx + bw / 2, by + bh / 2); g.scale(pulse, pulse);
    fillR(g, -bw / 2, -bh / 2 + 4, bw, bh, 14, ready ? '#1c2260' : '#cfc4b4');
    fillR(g, -bw / 2, -bh / 2, bw, bh, 14, ready ? '#34408f' : '#e2d8c8');
    const lab = 'Redirect';
    text(g, lab + ' →', this.touch ? 0 : -22, 1, { size: 19, c: ready ? '#fff' : '#a89c90' });
    if (!this.touch) { g.globalAlpha *= ready ? 1 : 0.5; this.cap(g, this.keys.go ?? this.keys.dash, bw / 2 - 38, 1, true); }
    g.restore();
    this.addHit(bx, by, bw, bh, 'launch');
    g.restore();
  }

  drawCoach(g, me) {
    const c = this.coach; if (!c || c.t === 0) return;
    const { W, H, s } = this, P = this.view.portrait;
    const a = clamp(c.t / 0.2, 0, 1) * clamp((c.dur - c.t) / 0.3, 0, 1);
    const tight = this.view.h < 520 && !P, bw = Math.min(P ? W - 20 : tight ? 440 : 540, W - 20), size = P || tight ? 15 : 17;
    const lines = wrap(g, c.s, bw - 92, size, 600);
    const bh = Math.max(70, 40 + lines.length * (size + 5));
    // Sit on whichever half of the screen the action isn't in.
    c.low ??= !P && ['out', 'consent', 'back', 'swap'].includes(me.phase);
    let y = P ? (this.topY ?? 190) + (this.touch && me.phase !== 'idle' && me.phase !== 'draft' ? 74 : 12) : c.low && me.phase !== 'draft' ? H - s.b - bh - 66 : (this.topY ?? 70) + 10;
    if (this.view.h < 520 && !P) y = me.phase === 'draft' ? 6 : c.low && !this.touch ? H - s.b - bh - 60 : 76;
    if (P && me.phase !== 'draft') {
      c.plow ??= me.phase === 'consent' || this.view.toScreen(me.x, me.y).y < this.view.h * 0.55;
      if (c.plow || me.phase === 'consent') y = H - s.b - bh - (this.touch ? 124 / this.u : 66);
    }
    const x = tight && me.phase !== 'draft' && this.board ? Math.max(W / 2 - bw / 2, Math.min(W - bw - 8, 330)) : W / 2 - bw / 2;
    if (tight && me.phase === 'draft') return;
    g.save(); g.globalAlpha = a; g.translate(0, (1 - outCubic(c.t / 0.25)) * -12);
    fillR(g, x, y + 5, bw, bh, 20, 'rgba(20,10,40,.3)');
    fillR(g, x - 2.5, y - 2.5, bw + 5, bh + 5, 22, INK); fillR(g, x, y, bw, bh, 20, '#fffaf0');
    fillC(g, x + 38, y + bh / 2, 26, '#34408f');
    g.save(); circ(g, x + 38, y + bh / 2, 26); g.clip();
    drawValet(g, { x: x + 38, y: y + bh / 2 + 30, t: this.view.time, col: '#8d9bff', dk: '#4a56b8', hat: 2, s: 1.05, fx: 0.3 });
    g.restore();
    const ty = y + bh / 2 - (lines.length * (size + 5)) / 2 - 2;
    text(g, c.who, x + 76, ty - 4, { size: 12, c: '#c2410c', align: 'left' });
    lines.forEach((l, i) => text(g, l, x + 76, ty + 15 + i * (size + 5), { size, w: 600, align: 'left' }));
    g.restore();
  }

  drawBanner(g) {
    const b = this.banner; if (!b) return;
    const { W, H } = this;
    const a = clamp(b.t / 0.15, 0, 1) * clamp((b.dur - b.t) / 0.35, 0, 1), k = outBack(b.t / 0.4, 1.6);
    const y = H * 0.4;
    g.save(); g.globalAlpha = a;
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, 'rgba(33,24,58,0)'); gr.addColorStop(0.25, 'rgba(33,24,58,.78)'); gr.addColorStop(0.75, 'rgba(33,24,58,.78)'); gr.addColorStop(1, 'rgba(33,24,58,0)');
    g.fillStyle = gr; g.fillRect(0, y - 52, W * outCubic(b.t / 0.3), b.sub ? 112 : 96);
    g.translate(W / 2, y); g.scale(k, k);
    const size = Math.min(54, (W - 40) / Math.max(8, b.title.length) * 1.7);
    text(g, b.title, 0, b.sub ? -6 : -2, { size, f: 'display', c: b.c, stroke: INK, sw: 8, max: W - 30 });
    if (b.sub) text(g, b.sub, 0, 36, { size: 18, w: 600, c: '#fff', max: W - 30 });
    g.restore();
  }
}
