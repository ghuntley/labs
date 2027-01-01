// Draws a Game to a 2D canvas. The local pilot is always dead centre.
import { T, F, TAU, clamp, ease, wrapAngle } from './tuning.js';
import { buildArt, COATS } from './art.js';
import { Sky, LOOKS } from './sky.js';
import { Fx } from './fx.js';
import { SHOTS, KIND } from './eras.js';
import { canvas, rad, lin, rgba, poly, circ } from './paint.js';

const KIND_ART = ['fighter', 'wing', 'ace', 'heavy'];
const fmt = n => n.toLocaleString('en-US');

export class Renderer {
  constructor(cv) {
    this.cv = cv;
    this.g = cv.getContext('2d', { alpha: false });
    this.art = buildArt();
    this.sky = new Sky();
    this.fx = new Fx();
    this.opts = { shake: 0.7, flash: 0.8, quality: 1, markers: true };
    this.t = 0;
    this.zoom = 1;
    this.trails = new Map();
    this.W = 0; this.H = 0;
    this.cam = { x: 0, y: 0 };
    this.offset = { x: 0, y: 0 };
  }

  resize(w, h, dpr) {
    const q = this.opts.quality;
    this.dpr = Math.min(dpr, q < 1 ? 1 : 2) * (q < 1 ? 0.8 : 1);
    // Cap the backing store so 4K screens stay smooth.
    const cap = Math.sqrt(3.2e6 / (w * h));
    this.dpr = Math.min(this.dpr, Math.max(1, cap));
    this.cw = w; this.ch = h;
    this.W = this.cv.width = Math.round(w * this.dpr);
    this.H = this.cv.height = Math.round(h * this.dpr);
    // World units visible: guarantee a minimum on the short axis and an area budget.
    const short = Math.min(w, h), long = Math.max(w, h);
    const small = clamp((700 - short) / 300, 0, 1);
    let s = short / ((T.viewShortHalf + (T.viewShortHalfSmall - T.viewShortHalf) * small) * 2);
    s = Math.min(s, Math.sqrt((w * h) / (T.viewMinArea * (1 - small * 0.3))));
    s = Math.max(s, long / (T.viewMaxHalf * 2));
    this.base = s * this.dpr;
    this.fx.density = q < 1 ? 0.5 : 1;
    this.sky.low = q < 1;
    const v = canvas(256, 256), g = v.getContext('2d');
    g.fillStyle = rad(g, 128, 128, 70, 182, 'rgba(10,5,25,0)', 'rgba(10,5,25,.55)'); g.fillRect(0, 0, 256, 256);
    this.vig = v;
  }

  reset(game) {
    this.fx.reset(); this.trails.clear();
    this.eraIdx = game.world.stage % 5; this.prevEra = -1; this.eraMix = 1;
    this.warp = 0; this.hurt = 0; this.kick = 0;
    this.sky.get(this.eraIdx);
  }

  get look() { return LOOKS[this.eraIdx] || LOOKS[0]; }

  spriteFor(stage, e) {
    if (e.k === KIND.rock) return this.art.rocks[e.id % 3];
    return this.art.eras[stage % 5][KIND_ART[e.k]];
  }

  // ---- react to game events ----------------------------------------------
  handle(game, e) {
    const fx = this.fx, p = game.p, w = game.world, space = w.stage % 5 === 4;
    const boom = space ? '#ff6ae0' : '#ffb347';
    switch (e.type) {
      case 'hit':
        fx.sparks(e.x, e.y, e.a + Math.PI, e.k === 9 ? 3 : 4, '#fff0b0', 260);
        if (e.k === 9 || e.k === KIND.heavy) fx.add({ k: 'glow', x: e.x, y: e.y, vx: 0, vy: 0, life: 0.08, size: 26, col: '#ffd890', minor: true });
        break;
      case 'kill': {
        if (e.quiet) break;
        const big = e.k === KIND.heavy, ace = e.k === KIND.ace;
        if (e.k === KIND.rock) {
          fx.add({ k: 'glow', x: e.x, y: e.y, vx: 0, vy: 0, life: 0.2, size: 60, col: '#b7a6ff' });
          for (let i = 0; i < fx.n(12); i++) { const a = fx.r() * TAU, s = fx.r.range(60, 240); fx.add({ k: 'chunk', x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.8, size: fx.r.range(3, 7), drag: 1.5, vr: 8, col: '#8a7aa8' }); }
        } else {
          fx.explode(e.x, e.y, big ? 2.2 : ace ? 1.4 : 1.1, 0, 0, boom);
          if (big) for (let i = 1; i < 5; i++) fx.later(i * 0.09, () => fx.explode(e.x + fx.r.range(-40, 40), e.y + fx.r.range(-20, 20), 1.2, 0, 0, boom));
          else if (!space && fx.r() < 0.6) fx.fall(e.x, e.y, (e.x - p.x) * 0.4, -40, this.spriteFor(w.stage, { k: e.k, id: 0 }), fx.r() * TAU, 1);
        }
        if (e.mine) {
          fx.shake(big ? T.traumaHeavy : ace ? 0.2 : T.traumaKill);
          if (e.v > 100) fx.text(e.x, e.y - 20, fmt(e.v), '#ffe08a', big ? 28 : 22);
        }
        break;
      }
      case 'pop':
        if (e.quiet) break;
        if (e.k >= 10) { fx.explode(e.x, e.y, 0.45, 0, 0, boom); if (e.mine && e.v) fx.text(e.x, e.y - 10, fmt(e.v), '#ffd0a0', 15, 0.7); }
        else fx.explode(e.x, e.y, 0.9, 0, 0, boom);
        break;
      case 'burst': fx.explode(e.x, e.y, 0.9, 0, 0, '#ffcc66'); fx.smoke(e.x, e.y, 30, 1.6, 0, 0, false, 0.7); break;
      case 'squadron':
        fx.ring(e.x, e.y, 20, 160, 0.5, '#ffe08a', 4);
        fx.implode(e.x, e.y, '#ffe08a');
        fx.text(e.x, e.y - 30, 'SQUADRON +' + fmt(e.v), '#ffe08a', 26, 1.6, true);
        fx.shake(0.25);
        break;
      case 'rescue': case 'save': {
        const col = e.type === 'save' ? '#7dffcf' : '#8dffb0';
        fx.ring(e.x, e.y, 10, 90, 0.5, col, 5);
        fx.implode(e.x, e.y, col);
        fx.add({ k: 'glow', x: e.x, y: e.y, vx: 0, vy: 0, life: 0.4, size: 90, col });
        if (e.mine) fx.text(e.x, e.y, (e.type === 'save' ? 'WINGMAN SAVED +' : 'RESCUED +') + fmt(e.v), col, 22, 1.4, true);
        break;
      }
      case 'death':
        fx.explode(e.x, e.y, 2.2, 0, 0, boom);
        fx.implode(e.x, e.y, '#7fd8ff');
        fx.ring(e.x, e.y, 10, 200, 0.6, '#ffffff', 6);
        fx.shake(T.traumaDeath); this.hurt = 1;
        this.trails.delete('me');
        break;
      case 'peerDown': fx.explode(e.x, e.y, 1.5, 0, 0, COATS[e.coat % 4].glow); break;
      case 'shieldBreak': fx.ring(e.x, e.y, 20, 120, 0.4, '#7fd8ff', 6); fx.implode(e.x, e.y, '#7fd8ff'); fx.shake(0.35); break;
      case 'respawn': fx.ring(e.x, e.y, 120, 16, 0.4, '#7fd8ff', 4); this.trails.delete('me'); break;
      case 'roll': fx.ring(p.x, p.y, 14, 54, 0.3, COATS[this.coat(game)].glow, 3); break;
      case 'graze': fx.sparks(e.x, e.y, p.a + Math.PI, 3, '#bff4ff', 200); break;
      case 'enrage': fx.ring(e.x, e.y, 40, 320, 0.7, '#ff4a4a', 8); fx.shake(0.4); fx.explode(e.x, e.y, 1.8, 0, 0, boom); break;
      case 'bossDown': {
        const b = w.boss, len = b ? b.len : 120;
        fx.shake(T.traumaBoss);
        fx.explode(e.x, e.y, 3.2, 0, 0, boom);
        fx.ring(e.x, e.y, 30, 520, 1.0, '#ffffff', 10);
        fx.ring(e.x, e.y, 30, 380, 0.8, boom, 8);
        for (let i = 0; i < 16; i++) fx.later(0.1 + i * 0.13, () => {
          const bb = game.world.boss || e;
          fx.explode(bb.x + fx.r.range(-len, len) * 0.9, bb.y + fx.r.range(-40, 40), fx.r.range(1.2, 2.2), 0, 0, boom);
          fx.shake(0.25);
        });
        fx.later(2.3, () => { const bb = game.world.boss || e; fx.explode(bb.x, bb.y, 4.5, 0, 0, boom); fx.ring(bb.x, bb.y, 40, 700, 1.1, '#fff2c0', 14); fx.shake(0.9); this.kick = 1; });
        fx.text(e.x, e.y - 70, fmt(e.v), '#ffe08a', 44, 2.2);
        this.kick = 1;
        break;
      }
      case 'extraLife': fx.text(p.x, p.y, 'EXTRA PLANE', '#7fd8ff', 26, 1.8, true); break;
      case 'joined': case 'left': this.trails.clear(); fx.reset(); this.kick = 0.8; break;
    }
  }

  coat(game) { return game.coop ? (game.world.pilots.get(game.me)?.coat ?? 0) % 4 : (game.coat || 0); }

  // ---- frame ---------------------------------------------------------------
  trail(key, x, y, col) {
    let tr = this.trails.get(key);
    if (!tr) this.trails.set(key, (tr = { pts: [] }));
    tr.seen = true; tr.col = col;
    const l = tr.pts[tr.pts.length - 1];
    if (!l || Math.hypot(l.x - x, l.y - y) > 10) tr.pts.push({ x, y, t: this.t });
  }

  draw(game, dt, alpha = 1) {
    const g = this.g, W = this.W, H = this.H, w = game.world, p = game.p, fx = this.fx;
    this.t += dt;
    fx.update(dt);
    const idx = w.stage % 5;
    if (idx !== this.eraIdx) { this.prevEra = this.eraIdx; this.eraIdx = idx; this.eraMix = 0; this.trails.clear(); }
    if (w.phase === 'warp' || w.phase === 'clear') { if (!this.sky.cache[(idx + 1) % 5] && w.phaseT > 1) this.sky.get((idx + 1) % 5); }
    this.eraMix = Math.min(1, this.eraMix + dt / 1.2);
    const warpTarget = w.phase === 'warp' ? 1 : 0;
    this.warp += (warpTarget - this.warp) * ease(warpTarget ? 3 : 2.5, dt);
    this.hurt = Math.max(0, this.hurt - dt * 1.5);
    this.kick = Math.max(0, this.kick - dt * 2.2);

    const cx = p.px + (p.x - p.px) * alpha, cy = p.py + (p.y - p.py) * alpha;
    // Pull back a touch while a mothership is up.
    const zt = (w.phase === 'boss' ? 0.9 : 1) * (this.zoomMul || 1) * (1 - this.warp * 0.08 * this.opts.shake);
    this.zoom += (zt - this.zoom) * (dt ? ease(1.5, dt) : 1);
    const z = (this.z = this.base * this.zoom);
    this.cam.x = cx + this.offset.x; this.cam.y = cy + this.offset.y;
    const camX = this.cam.x, camY = this.cam.y;

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    if (this.eraMix < 1 && this.prevEra >= 0) {
      this.sky.draw(g, this.prevEra, W, H, camX, camY, z, this.t, dt, this.opts.flash);
      // iris reveal of the new era
      g.save(); circ(g, W / 2, H / 2, Math.hypot(W, H) * 0.55 * this.eraMix ** 1.5 + 1); g.clip();
      this.sky.draw(g, idx, W, H, camX, camY, z, this.t, dt, this.opts.flash); g.restore();
    } else this.sky.draw(g, idx, W, H, camX, camY, z, this.t, dt, this.opts.flash);

    const sh = fx.trauma * fx.trauma * this.opts.shake;
    const sx = (Math.sin(this.t * 61) + Math.sin(this.t * 37.3)) * 0.5 * sh * T.shakeMaxU * z;
    const sy = (Math.sin(this.t * 53.1) + Math.sin(this.t * 29.7)) * 0.5 * sh * T.shakeMaxU * z;
    const sr = Math.sin(this.t * 41) * sh * T.shakeMaxRad;
    g.setTransform(1, 0, 0, 1, W / 2 + sx, H / 2 + sy);
    if (sr) g.rotate(sr);
    g.scale(z, z);
    g.translate(-camX, -camY);
    this.view = { x0: camX - W / 2 / z - 80, x1: camX + W / 2 / z + 80, y0: camY - H / 2 / z - 80, y1: camY + H / 2 / z + 80 };

    if (this.warp > 0.02) this.drawWarp(g, camX, camY, z);

    // tether boundary in squadron play
    if (game.coop && p.tether > 0.01) {
      const an = w.anchor, a = Math.atan2(p.y - an.y, p.x - an.x);
      g.strokeStyle = `rgba(140,220,255,${0.5 * p.tether})`; g.lineWidth = 3; g.setLineDash([14, 12]); g.lineDashOffset = -this.t * 30;
      g.beginPath(); g.arc(an.x, an.y, T.tetherHardRadius, a - 0.6, a + 0.6); g.stroke(); g.setLineDash([]);
    }

    for (const tr of this.trails.values()) tr.seen = false;
    this.emitAmbient(game, dt, cx, cy);
    this.drawTrails(g);
    this.drawParts(g, true);

    for (const d of fx.debris) {
      const k = 1 - d.t / d.life;
      g.globalAlpha = Math.min(1, k * 1.5);
      this.spr(g, d.spr.shadow, d.spr, d.x, d.y, d.a, 0.5 + k * 0.4, 0.5 + k * 0.4);
      g.globalAlpha = 1;
    }

    // mothership
    if (w.boss) this.drawBoss(g, game, w.boss, dt);

    for (const c of w.chutes) if (!c.hidden && this.vis(c)) this.drawChute(g, game, c);

    for (const e of w.enemies) {
      if (e.hidden || !this.vis(e)) continue;
      this.drawEnemy(g, game, e, dt);
    }

    // wing link
    if (p.link && p.alive) for (const q of game.peers.values()) {
      if (q.alive && Math.hypot(q.x - p.x, q.y - p.y) < T.linkRadius) {
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = 'rgba(120,230,255,.35)'; g.lineWidth = 6; g.beginPath(); g.moveTo(cx, cy); g.lineTo(q.x, q.y); g.stroke();
        g.strokeStyle = 'rgba(220,250,255,.8)'; g.lineWidth = 1.5; g.setLineDash([8, 10]); g.lineDashOffset = -this.t * 80; g.stroke(); g.setLineDash([]);
        g.globalCompositeOperation = 'source-over';
      }
    }

    this.drawBullets(g, game);
    for (const q of game.peers.values()) if (q.alive && this.vis(q)) {
      const roll = q.rolling ? ((q.rollT || 0) / T.rollSec) % 1 : q.roll > 0 ? 1 - q.roll / T.rollSec : 0;
      this.drawHero(g, q.x, q.y, q.a, q.flip, q.bank, q.coat % 4, roll, q.over, q.mercy, 0, false);
      g.font = `700 13px Chakra, system-ui, sans-serif`; g.textAlign = 'center';
      g.lineWidth = 3; g.strokeStyle = 'rgba(10,8,30,.7)'; g.strokeText(q.name, q.x, q.y - 36);
      g.fillStyle = COATS[q.coat % 4].glow; g.fillText(q.name, q.x, q.y - 36);
    }
    if (p.alive) {
      const roll = p.roll > 0 ? 1 - p.roll / T.rollSec : 0;
      const rx = cx - Math.cos(p.a) * p.recoil, ry = cy - Math.sin(p.a) * p.recoil;
      this.drawHero(g, rx, ry, p.a, p.flip, p.bank, this.coat(game), roll, p.over > 0 && (p.over > T.overdriveWarnSec || (this.t * 8 | 0) % 2), p.mercy > 0, p.muzzle, p.shield > 0);
      if (!this.hideHud) this.drawGauge(g, p, cx, cy);
    }

    this.drawParts(g, false);
    this.drawShots(g, game);
    this.drawTexts(g);

    g.setTransform(1, 0, 0, 1, 0, 0);
    this.sky.front(g, idx, W, H, camX, camY, z, this.t, p.vx, p.vy);
    g.drawImage(this.vig, 0, 0, W, H);
    if (this.warp > 0.02) {
      const peak = w.phase === 'warp' ? clamp((w.phaseT - T.warpSec + 0.6) / 0.6, 0, 1) : this.warp * 0.6;
      if (peak > 0) { g.fillStyle = `rgba(235,245,255,${peak * 0.75 * Math.max(0.25, this.opts.flash)})`; g.fillRect(0, 0, W, H); }
    }
    if (this.kick > 0 && this.opts.flash > 0) { g.fillStyle = `rgba(255,248,230,${this.kick * 0.35 * this.opts.flash})`; g.fillRect(0, 0, W, H); }
    if (this.hurt > 0) {
      g.fillStyle = rad(g, W / 2, H / 2, Math.min(W, H) * 0.3, Math.max(W, H) * 0.7, 'rgba(255,30,40,0)', `rgba(255,30,40,${this.hurt * 0.45})`);
      g.fillRect(0, 0, W, H);
    }
    if (this.opts.markers && !this.hideHud) this.drawMarkers(g, game, z);
  }

  vis(e) { const v = this.view, m = e.len || 0; return e.x > v.x0 - m && e.x < v.x1 + m && e.y > v.y0 - m && e.y < v.y1 + m; }

  spr(g, img, s, x, y, a, sx = 1, sy = 1) {
    g.save(); g.translate(x, y); g.rotate(a); g.scale(sx, sy);
    g.drawImage(img, -s.w / 2, -s.h / 2, s.w, s.h); g.restore();
  }
  glow(g, col, x, y, r, a = 1) {
    g.globalAlpha = a; g.drawImage(this.art.glow(col), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
  }

  emitAmbient(game, dt, cx, cy) {
    if (!dt) return;
    const p = game.p, w = game.world, fx = this.fx, idx = w.stage % 5;
    const back = (x, y, a, d) => [x - Math.cos(a) * d, y - Math.sin(a) * d];
    if (p.alive) this.trail('me', ...back(cx, cy, p.a, 22), p.over > 0 ? '#ffc93a' : COATS[this.coat(game)].glow);
    for (const q of game.peers.values()) if (q.alive) this.trail('q' + q.id, ...back(q.x, q.y, q.a, 22), COATS[q.coat % 4].glow);
    this.amb = (this.amb || 0) + dt;
    const tick = this.amb > 0.05;
    if (tick) this.amb = 0;
    for (const e of w.enemies) {
      if (e.hidden || !this.vis(e)) continue;
      if ((idx === 3 || idx === 1) && e.k < 3) { this.trail(e.id, ...back(e.x, e.y, e.a, 24)); }
      if (tick && e.max > 1 && e.hp < e.max * 0.6 && idx < 4) fx.smoke(e.x, e.y, 8 + e.r * 0.3, 0.9, 0, -10, false, 0.45);
    }
    if (tick) for (const s of w.shots) {
      if (s.hidden) continue;
      const id = SHOTS[s.k].id;
      if ((id === 'missile' || id === 'rocket') && this.vis(s)) fx.smoke(s.x - s.vx * 0.04, s.y - s.vy * 0.04, id === 'missile' ? 7 : 5, 0.6, 0, 0, true, 0.5);
    }
    const b = w.boss;
    if (tick && b && (b.hp < b.max * 0.5 || w.phase === 'clear')) {
      const n = w.phase === 'clear' ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const slot = ((this.t * 20) | 0) % 3;
        const ox = w.phase === 'clear' ? fx.r.range(-b.len, b.len) * 0.8 : (slot - 1) * b.len * 0.5;
        if (idx < 4 || w.phase === 'clear') fx.smoke(b.x + ox, b.y - 10, 22, 1.6, 0, -30, false, 0.55);
        if (fx.r() < 0.5) fx.add({ k: 'fire', x: b.x + ox, y: b.y - 6, vx: b.vx, vy: b.vy - 20, life: 0.4, size: 18, i: slot, minor: true });
      }
    }
    for (const [k, tr] of this.trails) {
      while (tr.pts.length && this.t - tr.pts[0].t > 0.55) tr.pts.shift();
      if (!tr.seen && !tr.pts.length) this.trails.delete(k);
    }
  }

  drawTrails(g) {
    g.lineCap = 'round';
    for (const tr of this.trails.values()) {
      const n = tr.pts.length;
      if (n < 2) continue;
      const hero = !!tr.col;
      for (let pass = 0; pass < (hero ? 2 : 1); pass++) {
        // three tapered bands keep this cheap
        for (let b = 0; b < 4; b++) {
          const i0 = Math.floor((b / 4) * (n - 1)), i1 = Math.floor(((b + 1) / 4) * (n - 1));
          if (i1 <= i0) continue;
          const k = (b + 1) / 4;
          g.beginPath(); g.moveTo(tr.pts[i0].x, tr.pts[i0].y);
          for (let i = i0 + 1; i <= i1; i++) g.lineTo(tr.pts[i].x, tr.pts[i].y);
          if (hero) { g.strokeStyle = pass ? `rgba(255,255,255,${0.5 * k})` : rgba(tr.col, 0.35 * k); g.lineWidth = (pass ? 3 : 11) * k; }
          else { g.strokeStyle = `rgba(${this.look.trail},${0.22 * k})`; g.lineWidth = 5 * k; }
          g.stroke();
        }
      }
    }
  }

  drawHero(g, x, y, a, flip, bank, coat, roll, hot, mercy, muzzle, shield) {
    const s = this.art.heroes[coat], col = hot ? '#ffc93a' : COATS[coat].glow;
    let sy = 1 - Math.abs(bank) * 0.3;
    if (roll > 0) sy = Math.cos(roll * TAU * 2);
    const blink = mercy && !roll ? 0.55 + 0.45 * Math.sin(this.t * 30) : 1;
    g.globalCompositeOperation = 'lighter';
    this.glow(g, col, x, y, hot ? 58 : 42, hot ? 0.45 : 0.3);
    g.globalCompositeOperation = 'source-over';
    g.save(); g.translate(x, y); g.rotate(a); g.scale(1.1, 1.1 * (Math.abs(sy) < 0.12 ? 0.12 : sy));
    // afterburners
    g.globalCompositeOperation = 'lighter';
    for (const [ex, ey] of s.engines) {
      const L = 16 + Math.sin(this.t * 70 + ey) * 4 + (roll > 0 || this.warp > 0.1 ? 22 : 0) + (hot ? 8 : 0);
      g.fillStyle = lin(g, ex, 0, ex - L, 0, '#ffffff', rgba(col, 0.8), rgba(col, 0));
      poly(g, [ex, ey - 3.5, ex - L, ey, ex, ey + 3.5]); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = blink;
    g.drawImage(s.c, -s.w / 2, -s.h / 2, s.w, s.h);
    g.globalAlpha = 1;
    if (muzzle > 0) {
      g.globalCompositeOperation = 'lighter';
      this.glow(g, col, 32, 0, 20, 0.9);
      g.fillStyle = '#fff'; poly(g, [26, 0, 32, -5, 46, 0, 32, 5]); g.fill();
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
    if (shield || (mercy && !roll)) {
      g.strokeStyle = shield ? 'rgba(127,216,255,.8)' : `rgba(160,225,255,${0.35 * blink})`; g.lineWidth = 2;
      circ(g, x, y, 34); g.stroke();
      g.fillStyle = 'rgba(127,216,255,.1)'; g.fill();
    }
  }

  // Roll cooldown shown on the airframe itself.
  drawGauge(g, p, x, y) {
    g.lineCap = 'round';
    if (p.rollCd > 0) {
      const k = 1 - p.rollCd / T.rollCooldownSec, a0 = Math.PI * 0.36, a1 = Math.PI * 0.64;
      g.lineWidth = 4; g.strokeStyle = 'rgba(10,10,30,.3)'; g.beginPath(); g.arc(x, y, 42, a0, a1); g.stroke();
      g.lineWidth = 2.5; g.strokeStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(x, y, 42, a1 - (a1 - a0) * k, a1); g.stroke();
    }
    if (p.over > 0) {
      const k = p.over / T.overdriveSec, a0 = -Math.PI * 0.68, a1 = -Math.PI * 0.32;
      g.lineWidth = 4; g.strokeStyle = 'rgba(10,10,30,.3)'; g.beginPath(); g.arc(x, y, 42, a0, a1); g.stroke();
      g.lineWidth = 2.5; g.strokeStyle = '#ffc93a'; g.beginPath(); g.arc(x, y, 42, a0, a0 + (a1 - a0) * k); g.stroke();
    }
  }

  craft(g, s, x, y, a, e, dt, scale, flash) {
    let rot = a, sx = scale, sy = scale;
    if (s.top) sy = scale * (1 - Math.min(0.35, Math.abs(e.bank || 0) * 0.3));
    else {
      const target = Math.cos(a) < 0 ? -1 : 1;
      e.flip = e.flip === undefined ? target : e.flip + (target - e.flip) * ease(7, dt || 1);
      const f = Math.abs(e.flip) < 0.15 ? 0.15 * target : e.flip;
      sx = scale * f; rot = clamp((e.vy || 0) / 900, -0.18, 0.18) * (s.rotor ? 0.5 : 1) * target + (s.rotor ? clamp((e.vx || 0) / 1600, -0.15, 0.15) : 0);
      if (s.hover) { rot = clamp((e.vx || 0) / 2000, -0.12, 0.12); sx = scale; }
    }
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(sx, sy);
    if (s.engines) {
      g.globalCompositeOperation = 'lighter';
      for (const [ex, ey] of s.engines) {
        const L = (s.w * 0.28) * (0.85 + Math.sin(this.t * 50 + ey) * 0.15), wd = Math.max(3, s.w * 0.035);
        g.globalAlpha = 0.85; g.drawImage(this.art.glow('#ff9a4a'), ex - L, ey - wd * 2, L * 1.3, wd * 4); g.globalAlpha = 1;
      }
      g.globalCompositeOperation = 'source-over';
    }
    g.drawImage(s.c, -s.w / 2, -s.h / 2, s.w, s.h);
    if (flash > 0 && this.opts.flash > 0) { g.globalAlpha = this.opts.flash * 0.85; g.drawImage(s.white, -s.w / 2, -s.h / 2, s.w, s.h); g.globalAlpha = 1; }
    if (s.prop) for (const [px, py, r] of s.prop) {
      const k = Math.sin(this.t * 60 + px);
      g.fillStyle = 'rgba(240,240,240,.28)'; g.beginPath(); g.ellipse(px, py, r * 0.22 + 1, r, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(30,25,30,.6)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(px, py - r * k); g.lineTo(px, py + r * k); g.stroke();
    }
    if (s.rotor) {
      for (const [rx, ry, r] of s.rotor) {
        g.fillStyle = 'rgba(230,230,230,.16)'; g.beginPath(); g.ellipse(rx, ry, r, r * 0.09, 0, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(20,20,24,.75)'; g.lineWidth = Math.max(1.8, r * 0.035);
        for (let i = 0; i < 3; i++) { const ph = Math.cos(this.t * 38 + i * 2.1 + rx); g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx + ph * r, ry + Math.sin(this.t * 38 + i * 2.1) * r * 0.06); g.stroke(); }
      }
      if (s.tailRotor) { const [tx, ty, r] = s.tailRotor; g.fillStyle = 'rgba(230,230,230,.3)'; circ(g, tx, ty, r); g.fill(); }
    }
    if (s.lights) {
      const R = s.lights, n = R > 60 ? 11 : 5;
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < n; i++) {
        const u = ((i / n + this.t * 0.25) % 1) * 2 - 1, lx = u * R * 0.85, ly = R * 0.06 + (1 - u * u) * R * 0.07;
        this.glow(g, s.glow, lx, ly, Math.max(5, R * 0.13), 0.9 * (1 - Math.abs(u) * 0.6));
      }
      this.glow(g, s.glow, 0, R * 0.32, R * 0.5, 0.5 + Math.sin(this.t * 6) * 0.15);
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
  }

  drawEnemy(g, game, e, dt) {
    const s = this.spriteFor(game.world.stage, e);
    if (e.pa !== undefined && dt) e.bank = (e.bank || 0) + (clamp(wrapAngle(e.a - e.pa) / dt / 2.5, -1, 1) - (e.bank || 0)) * ease(6, dt);
    e.pa = e.a;
    e.flash = Math.max(0, (e.flash || 0) - dt);
    const scale = e.k === KIND.heavy ? 1.05 : e.k === KIND.rock ? 1 : s.hover ? 1.3 : s.rotor ? 1.1 : 1;
    if (e.k === KIND.ace) { g.globalCompositeOperation = 'lighter'; this.glow(g, '#ffcc44', e.x, e.y, 40, 0.35); g.globalCompositeOperation = 'source-over'; }
    if (e.wind > 0 && F.telegraph) {
      const k = 0.6 + 0.4 * Math.sin(this.t * 40);
      g.globalCompositeOperation = 'lighter'; this.glow(g, '#ff3b30', e.x, e.y, e.r * 2.6, 0.8 * k); g.globalCompositeOperation = 'source-over';
      g.strokeStyle = `rgba(255,80,60,${k})`; g.lineWidth = 2.5; circ(g, e.x, e.y, e.r + 8 + e.wind * 30); g.stroke();
    }
    const bob = s.hover || s.rotor ? Math.sin(this.t * 4 + e.id) * 2 : 0;
    this.craft(g, s, e.x, e.y + bob, e.a, e, dt, scale, e.flash);
    if (e.squad) {
      g.fillStyle = '#ffe08a'; g.strokeStyle = 'rgba(20,16,34,.8)'; g.lineWidth = 1.5;
      const y = e.y - e.r - 14; poly(g, [e.x, y - 5, e.x + 5, y, e.x, y + 5, e.x - 5, y]); g.fill(); g.stroke();
    }
    if (e.max > 1 && e.hp < e.max && e.k !== KIND.rock) {
      const bw = e.r * 2.2, y = e.y + e.r + 14;
      g.fillStyle = 'rgba(10,8,25,.7)'; g.fillRect(e.x - bw / 2 - 1.5, y - 1.5, bw + 3, 7);
      g.fillStyle = '#ffcf4a'; g.fillRect(e.x - bw / 2, y, bw * clamp(e.hp / e.max, 0, 1), 4);
    }
  }

  drawBoss(g, game, b, dt) {
    const w = game.world, s = this.art.eras[w.stage % 5].boss;
    b.flash = Math.max(0, (b.flash || 0) - dt);
    let x = b.x, y = b.y + Math.sin(this.t * 1.5) * 4;
    const dying = w.phase === 'clear';
    if (dying) {
      if (w.phaseT > 2.35) return;
      x += Math.sin(this.t * 70) * 4; y += Math.cos(this.t * 60) * 3;
    }
    if (b.wind > 0 || b.enraged) {
      g.globalCompositeOperation = 'lighter';
      const k = b.wind > 0 ? 0.55 + 0.35 * Math.sin(this.t * 30) : 0.22 + 0.1 * Math.sin(this.t * 5);
      g.globalAlpha = k; g.drawImage(this.art.glow('#ff3b30'), x - b.len * 1.5, y - b.r * 3.2, b.len * 3, b.r * 6.4); g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    const fl = dying ? ((this.t * 12 | 0) % 2) * 0.5 : b.flash > 0 ? 1 : 0;
    const save = this.opts.flash;
    this.opts.flash = save * (dying ? 0.8 : 0.3);
    this.craft(g, s, x, y, b.a, b, dt, 1, fl);
    this.opts.flash = save;
    if (b.wind > 0 && !dying) {
      g.strokeStyle = 'rgba(255,90,70,.9)'; g.lineWidth = 4;
      const r = 30 + ((this.t * 3) % 1) * 40;
      circ(g, x, y, 100 - r); g.stroke();
    }
  }

  drawChute(g, game, c) {
    const w = game.world, space = w.stage % 5 === 4;
    let s = space ? this.art.pod : this.art.chute, col = '#8dffb0';
    if (c.owner) {
      const coat = (w.pilots.get(c.owner)?.coat ?? game.peers.get(c.owner)?.coat ?? 0) % 4;
      s = this.art.crewChutes[coat]; col = COATS[coat].glow;
    }
    const pulse = (this.t * 1.2 + c.id * 0.3) % 1;
    g.globalCompositeOperation = 'lighter'; this.glow(g, col, c.x, c.y, 52, 0.4); g.globalCompositeOperation = 'source-over';
    g.strokeStyle = rgba(col, 0.8 * (1 - pulse)); g.lineWidth = 2.5; circ(g, c.x, c.y, 26 + pulse * 26); g.stroke();
    const sw = Math.sin(this.t * 2.2 + c.id) * 0.14;
    const fade = !c.owner && c.t > T.rescueLifeSec - 3 && !w.mirror ? 0.4 + 0.6 * Math.abs(Math.sin(this.t * 8)) : 1;
    g.globalAlpha = fade;
    this.spr(g, s.c, s, c.x, c.y, space && !c.owner ? 0 : sw, 1.05, 1.05);
    if (!(space && !c.owner)) {
      // waving arm
      g.save(); g.translate(c.x, c.y); g.rotate(sw);
      const wv = Math.sin(this.t * 12) * 4;
      g.lineCap = 'round'; g.strokeStyle = '#141022'; g.lineWidth = 4.5; g.beginPath(); g.moveTo(3, 15); g.lineTo(10 + wv * 0.5, 7 + wv * 0.3); g.stroke();
      g.strokeStyle = c.owner ? col : '#ff8a1f'; g.lineWidth = 2.4; g.stroke(); g.restore();
    }
    g.globalAlpha = 1;
  }

  drawBullets(g, game) {
    this.drawBoltList(g, game.bullets, this.art.bolts[this.coat(game)]);
    if (game.crew) for (const c of game.crew) this.drawBoltList(g, c.mate.bullets, this.art.bolts[c.peer.coat]);
  }
  drawBoltList(g, list, mine) {
    for (const b of list) {
      const img = b.ghost ? this.art.bolts[(b.coat || 0) % 4] : b.hot && !b.wing ? this.art.hotBolt : mine;
      g.save(); g.translate(b.x, b.y); g.rotate(b.a);
      if (b.ghost) g.globalAlpha = 0.6;
      // dark underlay keeps bolts readable on bright skies
      g.drawImage(this.art.boltShade, -30, -6, 40, 12);
      g.drawImage(img, -34, -8, 44, 16);
      g.restore();
    }
    g.globalAlpha = 1;
  }

  drawShots(g, game) {
    for (const s of game.world.shots) {
      if (s.hidden || !this.vis(s)) continue;
      const def = SHOTS[s.k], spr = this.art.shots[def.id];
      const a = Math.atan2(s.vy, s.vx);
      if (def.id === 'flak' && !game.world.mirror) {
        const left = (s.life || def.life) - s.t, tx = s.x + s.vx * left, ty = s.y + s.vy * left;
        g.strokeStyle = 'rgba(255,200,40,.7)'; g.lineWidth = 2; g.setLineDash([6, 6]); circ(g, tx, ty, 20 + left * 40); g.stroke(); g.setLineDash([]);
      }
      if (def.id === 'missile' || def.id === 'rocket') {
        g.globalCompositeOperation = 'lighter'; this.glow(g, '#ff8a3a', s.x - Math.cos(a) * 13, s.y - Math.sin(a) * 13, 16 + Math.sin(this.t * 50) * 3, 1); g.globalCompositeOperation = 'source-over';
      }
      const pulse = def.id === 'bullet' || def.id === 'shell' || def.id === 'orb' ? 1 + Math.sin(this.t * 20 + s.id) * 0.1 : 1;
      this.spr(g, spr.c, spr, s.x, s.y, def.id === 'orb' ? 0 : a, pulse * 1.1, pulse * 1.1);
    }
  }

  drawParts(g, back) {
    const A = this.art;
    for (const p of this.fx.parts) {
      const isBack = p.k === 'smoke' || p.k === 'chunk';
      if (isBack !== back || !this.vis(p)) continue;
      const k = p.t / p.life;
      if (p.k === 'smoke') {
        const s = p.size * (1 + k * p.grow);
        g.globalAlpha = p.alpha * (1 - k) * Math.min(1, k * 8);
        g.drawImage(p.light ? A.steam[p.i % 2] : A.smoke[p.i], p.x - s, p.y - s, s * 2, s * 2);
      } else if (p.k === 'chunk') {
        g.globalAlpha = 1 - k * k; g.fillStyle = p.col || '#2a2430';
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.size, -p.size / 2, p.size * 2, p.size); g.restore();
      }
    }
    g.globalAlpha = 1;
    if (back) return;
    for (const p of this.fx.parts) {
      if (p.k !== 'fire' || !this.vis(p)) continue;
      const k = p.t / p.life, s = p.size * (0.55 + (1 - (1 - k) ** 3) * 0.75);
      const fr = A.blast[p.i][Math.min(A.blast[0].length - 1, (k * A.blast[0].length) | 0)];
      g.drawImage(p.cool ? A.blastCool[p.i][Math.min(A.blast[0].length - 1, (k * A.blast[0].length) | 0)] : fr, p.x - s, p.y - s, s * 2, s * 2);
    }
    g.globalCompositeOperation = 'lighter';
    for (const p of this.fx.parts) {
      if (!this.vis(p)) continue;
      const k = p.t / p.life;
      if (p.k === 'glow') { const s = p.size * (0.7 + k * 0.5); g.globalAlpha = (1 - k) * (0.4 + 0.6 * this.opts.flash); g.drawImage(A.glow(p.col), p.x - s, p.y - s, s * 2, s * 2); }
      else if (p.k === 'spark') {
        g.globalAlpha = 1 - k; g.strokeStyle = p.col; g.lineWidth = p.size * (1 - k * 0.5); g.lineCap = 'round';
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); g.stroke();
      }
    }
    for (const r of this.fx.rings) {
      const k = r.t / r.life, e = 1 - (1 - k) ** 3;
      g.globalAlpha = 1 - k; g.strokeStyle = r.col; g.lineWidth = r.w * (1 - k) + 0.5;
      circ(g, r.x, r.y, Math.max(0.1, r.r0 + (r.r1 - r.r0) * e)); g.stroke();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  drawTexts(g) {
    if (this.hideHud && !this.keepText) return;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const t of this.fx.texts) {
      const k = t.t / t.life, pop = t.t < 0.15 ? 1 + (1 - t.t / 0.15) * 0.6 : 1;
      g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      g.font = `${Math.round(t.size * pop * (this.textScale || 1))}px Russo, Impact, sans-serif`;
      const x = t.pin ? this.cam.x + t.x : t.x, y = t.pin ? this.cam.y + t.y : t.y;
      g.lineWidth = 5; g.strokeStyle = 'rgba(20,12,40,.85)'; g.strokeText(t.str, x, y);
      g.fillStyle = t.col; g.fillText(t.str, x, y);
    }
    g.globalAlpha = 1; g.textBaseline = 'alphabetic';
  }

  drawWarp(g, cx, cy, z) {
    const R = Math.hypot(this.W, this.H) / 2 / z, k = this.warp;
    g.fillStyle = `rgba(20,10,60,${0.55 * k})`; g.fillRect(cx - R, cy - R, R * 2, R * 2);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      const u = ((i / 9) + this.t * 0.9) % 1, r = 30 + u * u * R;
      g.strokeStyle = `hsla(${190 + i * 14},100%,70%,${k * (1 - u) * 0.8})`; g.lineWidth = 2 + u * 14;
      g.setLineDash(i % 2 ? [r * 0.5, r * 0.28] : []); g.lineDashOffset = this.t * (i % 4 ? 200 : -200);
      circ(g, cx, cy, r); g.stroke();
    }
    g.setLineDash([]);
    // clock ticks rushing outward
    g.strokeStyle = `rgba(200,230,255,${0.6 * k})`; g.lineWidth = 2.5; g.beginPath();
    for (let i = 0; i < 60; i++) {
      const a = i * 2.39996, u = ((i * 0.618) + this.t * 1.6) % 1, r0 = 60 + u * u * R, r1 = r0 + 20 + u * 160;
      g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    }
    g.stroke();
    g.globalCompositeOperation = 'source-over';
  }

  drawMarkers(g, game, z) {
    const w = game.world, W = this.W, H = this.H, m = 26 * this.dpr, u = this.dpr;
    const mark = (x, y, col, kind, size = 1) => {
      const dx = (x - this.cam.x) * z, dy = (y - this.cam.y) * z;
      if (Math.abs(dx) < W / 2 && Math.abs(dy) < H / 2) return;
      const s = Math.min((W / 2 - m) / Math.abs(dx || 1e-6), (H / 2 - m) / Math.abs(dy || 1e-6));
      const X = W / 2 + dx * s, Y = H / 2 + dy * s, a = Math.atan2(dy, dx), r = 9 * u * size;
      g.save(); g.translate(X, Y);
      g.fillStyle = 'rgba(15,10,35,.6)'; circ(g, 0, 0, r * 1.5); g.fill();
      g.rotate(a); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 2 * u;
      poly(g, [r * 2.3, 0, r * 1.3, -r * 0.7, r * 1.3, r * 0.7]); g.fill();
      g.rotate(-a);
      if (kind === 'chute') { g.beginPath(); g.arc(0, 0, r * 0.85, Math.PI, 0); g.closePath(); g.fill(); g.beginPath(); g.moveTo(-r * 0.8, 0); g.lineTo(0, r); g.lineTo(r * 0.8, 0); g.stroke(); }
      else if (kind === 'boss') { g.font = `${r * 2}px Russo, Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 0, 1); g.textBaseline = 'alphabetic'; }
      else if (kind === 'peer') { circ(g, 0, 0, r * 0.6); g.fill(); }
      else { poly(g, [0, -r * 0.7, r * 0.7, 0, 0, r * 0.7, -r * 0.7, 0]); g.fill(); }
      g.restore();
    };
    let n = 0;
    for (const e of w.enemies) {
      if (e.hidden || e.flee || e.k === KIND.rock) continue;
      const d = Math.hypot(e.x - this.cam.x, e.y - this.cam.y);
      if (e.k === KIND.heavy || e.k === KIND.ace) mark(e.x, e.y, '#ffb347', 'foe', 0.9);
      else if (d < 700 && n < 6 && (e.squad ? e.id % 2 : true)) {
        const dx = (e.x - this.cam.x) * z, dy = (e.y - this.cam.y) * z;
        if (Math.abs(dx) < W / 2 && Math.abs(dy) < H / 2) continue;
        n++;
        const s = Math.min((W / 2 - 8 * u) / Math.abs(dx || 1e-6), (H / 2 - 8 * u) / Math.abs(dy || 1e-6));
        g.save(); g.translate(W / 2 + dx * s, H / 2 + dy * s); g.rotate(Math.atan2(dy, dx));
        g.fillStyle = e.squad ? 'rgba(255,224,138,.85)' : 'rgba(255,90,80,.75)';
        poly(g, [6 * u, 0, -5 * u, -6 * u, -5 * u, 6 * u]); g.fill(); g.restore();
      }
    }
    for (const c of w.chutes) if (!c.hidden && c.owner !== game.me) mark(c.x, c.y, c.owner ? '#7fe8ff' : '#8dffb0', 'chute', 1.1);
    for (const q of game.peers.values()) if (q.alive) mark(q.x, q.y, COATS[q.coat % 4].glow, 'peer');
    if (w.boss && w.phase === 'boss') mark(w.boss.x, w.boss.y, '#ff5a4a', 'boss', 1.5);
  }
}
