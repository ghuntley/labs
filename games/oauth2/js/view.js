// Draws a World. Owns purely cosmetic state: camera, poses, particles.
import { T, F } from './tuning.js';
import { clamp, damp, lerp, TAU, outCubic, outBack, inOut } from './util.js';
import { INK, GOLD, canvas, mix, alpha, dark, lite, rr, circ, ell, fillC, fillE, fillR, poly, lg, rg, text, measure, glow, icon, sigil, star } from './paint.js';
import { SKIES, paintBackdrop, paintProps, LAMPS } from './scenery.js';
import { drawValet, drawOwner, drawCode, drawToken, drawKey, drawRefresh, drawUnit, drawFoe } from './actors.js';
import { Fx, CONF } from './fx.js';
import * as A from './arena.js';
import { FAMILIES, SCOPES, OWNERS, VALETS } from './content.js';

const scenes = new Map();
function scene(i, scale) {
  const key = i + ':' + scale;
  if (!scenes.has(key)) {
    if (scenes.size > 1) scenes.delete(scenes.keys().next().value);
    scenes.set(key, { bg: paintBackdrop(i, scale), props: paintProps(i, Math.min(Math.max(2, scale), scale * 1.25)) });
  }
  return scenes.get(key);
}
const TREES = [[0, 20, 610, 1], [1, -30, 760, 1.1], [2, 30, 900, 1.05], ['c', 60, 520, 0.9], [1, 1600, 600, 1], [2, 1640, 760, 1.1], [0, 1590, 900, 1], ['c', 1560, 520, 0.9],
  [2, -180, 680, 1.2], [0, -260, 860, 1.2], [1, 1790, 690, 1.2], [0, 1860, 880, 1.2], ['c', -120, 560, 1], ['c', 1720, 560, 1],
  [['u', 0], 118, 560, 0.95], [['u', 2], 112, 842, 0.9], [['u', 1], 1010, 1010, 1.1], [['u', 2], 420, 1020, 1.1], [1, 180, 1090, 1.3], [0, 720, 1100, 1.3], [2, 1300, 1090, 1.3], [1, 1560, 1120, 1.3]];
export const famColor = s => (SCOPES[s].fam < 0 ? '#6a5a78' : FAMILIES[SCOPES[s].fam].color);
export const famIcon = s => (SCOPES[s].fam < 0 ? 'wild' : FAMILIES[SCOPES[s].fam].icon);

export class View {
  constructor(cv) {
    this.cv = cv; this.g = cv.getContext('2d', { alpha: false });
    this.fx = new Fx(5);
    this.time = 0;
    this.opts = { shake: 1, flash: 1, motion: 1 };
    this.cam = { x: 800, y: 450, z: 1 };
    this.cine = null;
    this.sky = 0;
    this.pose = new Map();
    this.walkers = [];
    this.caps = [];
    this.vaultPulse = [0, 0, 0, 0];
    this.doorPulse = [0, 0, 0, 0];
    this.gatePulse = 0; this.hatchPulse = 0;
    this.quality = 1;
    this.gulls = Array.from({ length: 5 }, (_, i) => ({ x: i * 400, y: 40 + i * 23, s: 20 + i * 6, p: i }));
    this.resize(innerWidth, innerHeight, 1);
  }
  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.portrait = h > w * 1.05;
  }
  bind(world, me, sky = world.cfg.sky) {
    this.world = world; this.me = me; this.sky = sky;
    this.fx.clear(); this.pose.clear(); this.walkers = []; this.caps = [];
    this.snap = true;
    this.loadScene();
  }
  loadScene() {
    const z = this.baseZoom() * this.dpr;
    const scale = clamp(Math.round(z * 4) / 4, 0.5, this.quality < 1 ? 0.75 : this.w * this.h < 500000 ? 1 : 1.25);
    this.scene = scene(this.sky, this.sceneScale ?? scale);
  }
  // Fit the whole plaza on wide screens; follow on tall or tiny ones.
  // `inset` is the screen space the HUD reserves at the top and bottom.
  fitZoom() { const i = this.inset ?? { t: 0, b: 0 }; return Math.min(this.w / 1500, (this.h - i.t - i.b) / 880); }
  baseZoom() {
    const fit = this.fitZoom();
    if (this.portrait) return Math.max(fit, Math.min(this.w / 600, this.h / 1000));
    if (this.h < 520 && !this.noFollow) return Math.max(fit, Math.min(this.h / 600, 0.9));
    return fit;
  }
  get follow() { return this.baseZoom() > this.fitZoom() + 1e-3; }

  P(v) {
    let p = this.pose.get(v);
    if (!p) { p = { step: 0, sq: 0, sqv: 0, lean: 0, cheer: 0, ouch: 0, flash: 0, trail: [], ostep: 0, lx: v.x, ly: v.y, dustT: 0, ghostT: 0 }; this.pose.set(v, p); }
    return p;
  }
  kick(v, n) { if (F.squash && v) this.P(v).sqv += n; }
  toScreen(x, y) { return { x: (x - this.cam.x) * this.cam.z + this.w / 2, y: (y - this.cam.y) * this.cam.z + this.h / 2 }; }
  toWorld(x, y) { return { x: (x - this.w / 2) / this.cam.z + this.cam.x, y: (y - this.h / 2) / this.cam.z + this.cam.y }; }

  // Where the current objective is.
  goal(v = this.me) {
    const w = this.world;
    if (!v || w.over) return null;
    const near = list => list.reduce((b, o) => (!b || Math.hypot(o.x - v.x, o.y - v.y) < Math.hypot(b.x - v.x, b.y - v.y) ? o : b), null);
    switch (v.phase) {
      case 'idle': { const j = near(w.jobs.filter(j => w.canTake(v, j))); return j && { x: j.x, y: j.y, kind: 'job' }; }
      case 'out': return { ...A.GATE, kind: 'gate' };
      case 'back': return { ...v.door, kind: 'door' };
      case 'work': {
        if (v.stolen) return v.stolen.loot ? { x: v.stolen.x, y: v.stolen.y, kind: 'thief' } : null;
        const u = near(w.units.filter(u => u.v === v && !u.done)); return u && { x: u.x, y: u.y, kind: 'unit' };
      }
    }
    return null;
  }

  // ---------- events ----------
  on(e) {
    const fx = this.fx, v = e.v, mine = v && v === this.me, w = this.world;
    const big = mine || !this.me;
    const lab = (s, c, o) => { if (big) fx.label(e.x, e.y - 95, s, c, o); };
    const col = v?.app?.color ?? '#fff';
    switch (e.type) {
      case 'arrive': fx.ring(e.x, e.y, '#ffffff', 50, 0.5, 5); break;
      case 'take': this.kick(v, 4); fx.burst(e.job.x, e.job.y, ['#fff', col], 8, { k: 'star', size: 8, z: 50 }); break;
      case 'launch':
        this.kick(v, -5); fx.ring(v.x, v.y, col, 90, 0.45);
        if (e.pkce) {
          fx.fly({ x: v.x, y: v.y - 60, to: v.door, tz: 70, life: 0.7, h: 120, ease: inOut, draw: (g, x, y) => drawKey(g, x, y, 1.2), end: () => { fx.sparks(v.door.x, v.door.y, '#39d0c0', 8, undefined, 70); } });
          lab('PKCE sealed', '#7ff0e0', { size: 18, sub: 'verifier stays home' });
        } else lab('302 →', '#fff', { size: 20, f: 'mono' });
        break;
      case 'dash': this.kick(v, -4); fx.dust(v.x, v.y, 6, -e.dx, -e.dy); this.P(v).trail = []; break;
      case 'gate': this.gatePulse = 1; fx.ring(A.GATE.x, A.GATE.y, GOLD, 80, 0.5); break;
      case 'code': {
        this.kick(v, 6); this.gatePulse = 1;
        fx.burst(A.GATE.x, A.GATE.y, [GOLD, '#fff', col], 18, { k: 'star', size: 9, z: 50, sp: 320 });
        fx.ring(v.x, v.y, GOLD, 110, 0.5);
        if (big) { fx.label(v.x - 30, v.y - 110, e.perfect ? 'Perfect 302!' : '302 Found', e.perfect ? GOLD : '#fff', { size: e.perfect ? 28 : 22, sub: 'authorization code' }); fx.shake(e.perfect ? 0.25 : 0.12); }
        this.walkers.push({ who: v.job.who, vip: v.job.vip, x: A.GATE.x + 20, y: A.GATE.y + 6, v, job: v.job, t: 0, mood: 'happy' });
        const wk = this.walkers[this.walkers.length - 1], seat = this.seat(v);
        wk.tx = seat.x; wk.ty = seat.y;
        break;
      }
      case 'denied':
        this.P(v).ouch = 0.8;
        fx.burst(A.GATE.x, A.GATE.y, ['#ff4a5a', '#fff'], 14, { z: 50 });
        if (big) { fx.stamp(A.GATE.x - 120, A.GATE.y + 150, 'access_denied', '#d8283c', { sub: `${OWNERS[e.job.who]} refused ${e.extra[0] ?? ''}` }); fx.shake(0.4); }
        this.walkers.push({ who: e.job.who, x: A.GATE.x, y: A.GATE.y + 10, tx: A.GATE.x + 400, ty: A.GATE.y + 120, t: 0, mood: 'angry', leave: true });
        break;
      case 'missing': if (big) fx.label(A.GATE.x - 80, A.GATE.y + 20, '“You’ll need more access!”', '#ffd0a0', { size: 20, life: 1.6 }); break;
      case 'callback':
        this.doorPulse[v.slot % 4] = 1; fx.ring(v.door.x, v.door.y, col, 80, 0.4);
        this.caps.push({ v, t: 0, life: v.swapLen ?? T.exchangeSec, path: A.conduit(v.door), kind: 'swap' });
        break;
      case 'issued':
        this.hatchPulse = 1; fx.burst(A.HATCH.x, A.HATCH.y + 60, [GOLD, '#fff3b0'], 16, { k: 'star', size: 9, z: 60, sp: 300 });
        if (big) fx.label(A.HATCH.x - 150, A.HATCH.y - 50, '200 OK', '#8dffb0', { size: 24, f: 'mono', sub: e.refresh ? 'access + refresh token' : 'access token' });
        break;
      case 'granted':
        this.kick(v, 6); this.doorPulse[v.slot % 4] = 1;
        fx.ring(v.x, v.y, GOLD, 130, 0.55, 10); fx.burst(v.x, v.y, [GOLD, '#fff'], 16, { k: 'star', size: 9, z: 40, sp: 300 });
        if (big) fx.shake(0.15);
        break;
      case 'unit': {
        const Fm = FAMILIES[e.fam], c = A.VAULTS[e.fam];
        this.vaultPulse[e.fam] = 1; this.kick(v, 2.5);
        fx.burst(e.x, e.y, [Fm.color, Fm.light, '#fff'], big ? 10 : 5, { k: 'star', size: 8, z: 20, sp: 220 });
        fx.ring(e.x, e.y, Fm.color, 46, 0.3, 6);
        const draw = (g, x, y, u) => { fillC(g, x, y, 11 - u * 3, INK); fillC(g, x, y, 9.5 - u * 3, Fm.color); icon(g, Fm.icon, x, y, 12 - u * 3, '#fff', Fm.dark); };
        if (e.write) fx.fly({ x: e.x, y: e.y - 26, to: c, tz: 20, life: 0.35, h: 60, draw });
        else { const wk = this.walkers.find(k => k.v === v && !k.leave); if (wk && big) fx.fly({ x: e.x, y: e.y - 20, to: wk, tz: 50, life: 0.8, h: 140, ease: inOut, draw }); }
        break;
      }
      case 'page': this.vaultPulse[e.fam] = 1; fx.ring(e.x, e.y, FAMILIES[e.fam].color, 150, 0.5, 6); break;
      case 'chain': if (big) { fx.label(v.x, v.y - 120, `One more thing! +${e.bonus}`, '#9ff0ff', { size: 22, life: 1.6, sub: 'same token, no re-consent' }); } break;
      case 'complete': {
        this.P(v).cheer = 0.9; this.kick(v, 6);
        fx.confetti(v.x, v.y, big ? 46 : 14); fx.ring(v.x, v.y, '#fff', 160, 0.6, 10);
        if (big) { fx.label(v.x, v.y - 120, `+${e.total}`, GOLD, { size: 40, life: 1.5, f: 'display', sub: [e.exact ? 'least privilege' : '', e.parts.speed >= 150 ? 'speedy' : '', e.mult > 1 ? `×${e.mult}` : ''].filter(Boolean).join(' · ') }); fx.shake(0.22); }
        for (const k of this.walkers) if (k.v === v && !k.leave) { k.leave = true; k.t = 0; k.mood = 'happy'; k.tx = k.x + (k.x < 800 ? -500 : 600); k.ty = k.y + 40; k.party = 0.9; fx.burst(k.x, k.y, ['#ff6f91', '#fff'], 8, { k: 'star', size: 9, z: 60 }); }
        break;
      }
      case 'pts': {
        if (!big) break;
        const names = { bonk: 'Bonk', pkce: '', state: '', perfect: 'Close shave', launch: '', assist: 'Assist', revoke: 'Revoked', leak: 'Data leaked', denied: '', chain: '', time: '' };
        if (['launch', 'chain', 'time', 'denied', 'pkce', 'state'].includes(e.why)) break;
        fx.label(e.x, e.y - 70, `${names[e.why] ?? ''} ${e.n > 0 ? '+' : '−'}${Math.abs(e.n)}`.trim(), e.n > 0 ? '#fff' : '#ff7a7a', { size: 20 });
        break;
      }
      case 'apierr':
        if (big) fx.label(e.x, e.y - 70, `${e.status}`, '#ff8a7a', { size: 26, f: 'mono', sub: e.error, life: 1.3 });
        if (e.status === 403) this.vaultPulse[e.fam] = -1;
        break;
      case 'refreshing': this.caps.push({ v, t: 0, life: T.refreshSec, path: A.conduit(v.door), kind: 'refresh' }); break;
      case 'refreshed':
        fx.ring(v.x, v.y, '#4aa8ff', 110, 0.5, 9); fx.burst(v.x, v.y, ['#4aa8ff', '#fff', GOLD], 14, { k: 'star', size: 8, z: 60 });
        lab('Token refreshed', '#9fd4ff', { size: 21, sub: `refresh token rotated → #${e.gen}` }); this.kick(v, 4);
        break;
      case 'lapsed': lab('Token expired', '#ff9a8a', { size: 22 }); break;
      case 'codefail':
        this.P(v).ouch = 0.8;
        if (big && e.why !== 'used') fx.stamp(clamp(v.x, 250, 1350), Math.max(v.y - 130, 200), 'invalid_grant', '#d8283c', { sub: e.why === 'expired' ? 'That code expired. Ask again!' : 'Start over' });
        this.dropWalker(v);
        break;
      case 'bonk':
        fx.burst(e.x, e.y, ['#fff', '#ffe14a', '#3a2a5e'], 16, { k: 'star', size: 11, z: 24, sp: 380 });
        fx.sparks(e.x, e.y, '#fff6c0', 10, Math.atan2(v.dy, v.dx)); fx.ring(e.x, e.y, '#fff', 80, 0.3, 9);
        if (big || e.f.target === this.me) fx.shake(0.3);
        if (!mine && e.f.target === this.me) fx.label(e.x, e.y - 80, `${v.name} saved you!`, '#9ff0ff', { size: 22 });
        break;
      case 'gaveup': if (big) fx.label(v.x, v.y - 150, `${OWNERS[e.job.who]} gave up for now`, '#ffd0a0', { size: 20, life: 1.8 }); break;
      case 'poof': fx.burst(e.x, e.y, ['#6a5a8a', '#b8a8d0'], 8, { k: 'dust', size: 10, g: -50, up: 40, sp: 90 }); break;
      case 'perfect': if (mine) { fx.ring(v.x, v.y, '#9ff0ff', 90, 0.35, 6); } break;
      case 'snatch':
        fx.burst(e.x, e.y, ['#7dfcff', '#fff'], 10, { z: 40 });
        if (big) fx.label(e.x, e.y - 90, e.sealed ? 'Code copied…' : 'Code intercepted!', e.sealed ? '#bff8ff' : '#ff7a7a', { size: 21, sub: e.sealed ? 'let them try it' : 'catch the thief!' });
        if (mine && !e.sealed) fx.shake(0.3);
        break;
      case 'pkceheld':
        e.f.flat = true; this.hatchPulse = 1;
        fx.burst(e.x, e.y, ['#39d0c0', '#fff', GOLD], 22, { k: 'star', size: 11, z: 20, sp: 380 }); fx.ring(e.x, e.y, '#39d0c0', 140, 0.5, 10);
        if (big) { fx.stamp(e.x - 120, e.y + 110, 'invalid_grant', '#0e8a80', { sub: `No code_verifier, no token. +${T.ptsPkce}`, life: 1.7 }); fx.shake(0.4); }
        break;
      case 'breach':
        fx.burst(e.x, e.y, ['#ff4a5a', '#3a2a5e'], 24, { z: 30, sp: 380 });
        if (big) { fx.stamp(e.x - 160, e.y + 110, 'TOKEN STOLEN', '#d8283c', { sub: 'Without PKCE the thief redeemed your code', life: 2.2 }); fx.shake(0.5); }
        break;
      case 'tooslow': if (big) fx.label(e.x - 60, e.y - 80, 'Too late, thief!', '#8dffb0'); break;
      case 'forge': fx.fly({ x: e.x, y: e.y - 40, to: v.door, tz: 40, life: 0.4, h: 90, draw: (g, x, y) => drawCode(g, x, y, 1.1, { forged: true, t: this.time }) }); break;
      case 'statecheck':
        this.doorPulse[v.slot % 4] = 1;
        if (e.ok) {
          fx.burst(e.x, e.y, ['#7ac83a', '#fff'], 16, { z: 40, sp: 300, k: 'conf', life: 0.8, up: 300 });
          if (big) fx.stamp(Math.max(260, e.x + 120), e.y + 110, 'state mismatch', '#3f8a1a', { sub: `Forged code rejected. +${T.ptsState}`, life: 1.6 });
        } else {
          fx.burst(e.x, e.y, ['#ff4a5a', '#7ac83a'], 20, { z: 40, sp: 300 });
          if (big) { fx.stamp(Math.max(280, e.x + 140), e.y + 110, 'FORGED LOGIN', '#d8283c', { sub: 'No state check: you accepted Mallory’s code', life: 2.2 }); fx.shake(0.45); }
          this.dropWalker(v);
        }
        break;
      case 'stolen':
        this.P(v).ouch = 0.7; this.P(v).flash = 1;
        fx.burst(e.x, e.y, ['#ff4f7a', GOLD], 18, { z: 40, sp: 340, k: 'star', size: 10 });
        if (big) { fx.label(e.x, e.y - 100, 'Token snatched!', '#ff7a9a', { size: 28, life: 1.4 }); fx.shake(0.5); }
        break;
      case 'leak': { const Fm = FAMILIES[e.fam]; fx.burst(e.x, e.y, [Fm.color, '#ff4f7a'], 8, { z: 30 }); break; }
      case 'revoked':
        fx.burst(e.x, e.y, ['#ff4a5a', '#fff', '#8a8494'], 18, { z: 40, sp: 320 }); fx.ring(e.x, e.y, '#ff4a5a', 120, 0.45, 9);
        if (big) fx.stamp(clamp(e.x, 220, 1380), Math.max(220, e.y - 120), 'revoked', '#c8285a', { sub: 'POST /revoke → that token is dead', size: 26, life: 1.1 });
        break;
      case 'dud': if (big) fx.label(e.x, e.y - 80, 'Expired in their hands!', '#9fd4ff'); break;
      case 'foe': fx.burst(e.x, e.y, ['#3a2a5e', '#8a6ab0'], 8, { k: 'dust', size: 12, g: -40, up: 50, sp: 100 }); break;
    }
  }
  seat(v) { return [{ x: 1240, y: 800 }, { x: 1040, y: 560 }, { x: 1470, y: 590 }, { x: 720, y: 560 }][v.slot % 4]; }
  dropWalker(v) { for (const k of this.walkers) if (k.v === v && !k.leave) k.dead = true; }

  update(dt) {
    const w = this.world;
    this.time += dt;
    this.fx.update(dt);
    for (let i = 0; i < 4; i++) { this.vaultPulse[i] *= Math.exp(-7 * dt); this.doorPulse[i] *= Math.exp(-5 * dt); }
    this.gatePulse *= Math.exp(-5 * dt); this.hatchPulse *= Math.exp(-4 * dt);
    if (w?.fest > 0) {
      this.festAge = (this.festAge ?? 0) + dt;
      if ((this.fwT = (this.fwT ?? 0) - dt) <= 0 && this.opts.flash > 0) {
        this.fwT = 0.35 + this.fx.r() * 0.4;
        const r = this.fx.r, x = r.range(560, 1100), y = 330, z = r.range(190, 300), c = CONF[r.int(0, 5)];
        for (let i = 0; i < 26; i++) { const an = (i / 26) * TAU, sp = r.range(150, 230); this.fx.add({ x, y, z, vx: Math.cos(an) * sp, vy: 0, vz: Math.sin(an) * sp, g: 90, drag: 2.2, size: 5, life: r.range(0.7, 1.1), c: i % 3 ? c : '#fff6c0', k: i % 2 ? 'star' : 'dot' }); }
      }
    } else this.festAge = 0;
    for (const c of this.caps) c.t += dt;
    this.caps = this.caps.filter(c => c.t < c.life);
    if (!w) return;
    for (const v of w.valets) {
      const p = this.P(v), sp = Math.hypot(v.vx, v.vy);
      p.step += dt * (sp / 26);
      p.ostep += dt * (sp / 20);
      p.sqv += (-p.sq * 320 - p.sqv * 16) * dt; p.sq = clamp(p.sq + p.sqv * dt, -0.3, 0.3);
      p.lean += ((v.vx / T.runSpeed) * 0.13 - p.lean) * damp(14, dt);
      p.cheer -= dt; p.ouch -= dt; p.flash -= dt * 6;
      if (v.dashT > 0 || v.boostT > 0 || sp > 560) { p.trail.push({ x: v.x, y: v.y, t: 0.22 }); }
      for (const q of p.trail) q.t -= dt;
      if (p.trail.length && p.trail[0].t <= 0) p.trail = p.trail.filter(q => q.t > 0);
      p.dustT -= dt;
      if (sp > 250 && p.dustT <= 0 && v.phase !== 'swap') { p.dustT = 0.16; this.fx.dust(v.x, v.y, 1, -v.vx / 600, 0); }
    }
    for (const k of this.walkers) {
      k.t += dt;
      if (k.v && !k.leave && (k.v.job !== k.job || !w.valets.includes(k.v))) k.dead = true;
      if (k.party > 0) { k.party -= dt; continue; }
      const tgt = A.route(k.x, k.y, k.tx, k.ty), dx = (k.leave ? k.tx : tgt.x) - k.x, dy = (k.leave ? k.ty : tgt.y) - k.y, d = Math.hypot(dx, dy);
      const sp = k.leave ? 160 : 420;
      k.moving = d > 6;
      if (k.moving) { const s = Math.min(d, sp * dt); k.x += (dx / d) * s; k.y += (dy / d) * s; k.fx = dx / d; k.st = (k.st ?? 0) + dt * 16; }
      if (!k.leave && k.t > 1.2) k.mood = '';
      if (k.leave && k.t > 2.2) k.dead = true;
    }
    this.walkers = this.walkers.filter(k => !k.dead);
    this.updateCam(dt);
  }

  updateCam(dt) {
    let z = this.baseZoom(), x = 805, y = 440;
    const ins = this.inset ?? { t: 0, b: 0 }, off = (ins.b - ins.t) / 2 / z;
    y += off;
    const v = this.me;
    if (this.cine) { ({ x, y, z } = this.cine); }
    else if (this.follow && v) {
      const gl = this.goal(v);
      let fx = v.x, fy = v.y;
      if (v.phase === 'swap') fx = lerp(v.door.x, 760, Math.sin(clamp(v.pt / (v.swapLen ?? T.exchangeSec), 0, 1) * Math.PI) * 0.7);
      // Ease back on long hauls so more of the route shows.
      const far = gl ? clamp((Math.abs(gl.x - v.x) - 250) / 700, 0, 1) : v.phase === 'swap' ? 0.8 : 0;
      this.pull = this.snap ? far : (this.pull ?? 0) + (far - (this.pull ?? 0)) * damp(1.8, dt);
      z *= 1 - this.pull * (this.portrait ? 0.2 : 0.1);
      const off2 = (ins.b - ins.t) / 2 / z;
      const hw = this.w / 2 / z, hh = this.h / 2 / z;
      const lead = (T.lookAhead * this.w) / z / T.runSpeed * 0.5;
      let tx = fx + clamp(v.vx, -500, 500) * lead, ty = fy + clamp(v.vy, -500, 500) * lead * 0.6 - 30;
      if (gl) { tx += clamp(gl.x - v.x, -700, 700) * 0.28; ty += clamp(gl.y - v.y, -400, 400) * 0.2; }
      if (v.phase === 'consent') tx = A.GATE.x - (this.portrait ? 110 : 150);
      x = hw * 2 >= 1540 ? 805 : clamp(tx, 40 + hw, 1570 - hw);
      const top = 60 - ins.t / z, bot = 880 + ins.b / z;
      y = hh * 2 >= bot - top ? (top + bot) / 2 : clamp(ty + off2, top + hh, bot - hh);
    }
    const c = this.cam;
    if (this.snap || this.cine?.snap) { c.x = x; c.y = y; c.z = z; this.snap = false; }
    else { const k = damp(this.cine?.k ?? T.camK, dt); c.x += (x - c.x) * k; c.y += (y - c.y) * k; c.z += (z - c.z) * k; }
  }

  // ---------- drawing ----------
  draw() {
    const g = this.g, w = this.world, S = SKIES[this.sky], { bg, props } = this.scene;
    const tr = F.shake ? this.fx.trauma ** 2 * this.opts.shake : 0;
    const t = this.time;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.fillStyle = S.sky[0]; g.fillRect(0, 0, this.w, this.h / 2); g.fillStyle = '#4d8a50'; g.fillRect(0, this.h / 2, this.w, this.h / 2);
    g.save();
    g.translate(this.w / 2, this.h / 2);
    if (tr > 0.001) { g.translate(Math.sin(t * 71) * T.shakeMaxPx * tr, Math.cos(t * 83) * T.shakeMaxPx * tr); g.rotate(Math.sin(t * 57) * tr * T.shakeMaxDeg * Math.PI / 180); }
    g.scale(this.cam.z, this.cam.z); g.translate(-this.cam.x, -this.cam.y);
    // Only blit the visible part of the backdrop.
    const hw = this.w / 2 / this.cam.z + 30, hh = this.h / 2 / this.cam.z + 30;
    const x0 = Math.max(bg.x, this.cam.x - hw), y0 = Math.max(bg.y, this.cam.y - hh), x1 = Math.min(bg.x + bg.w, this.cam.x + hw), y1 = Math.min(bg.y + bg.h, this.cam.y + hh);
    const sc = bg.c.width / bg.w;
    if (x1 > x0 && y1 > y0) g.drawImage(bg.c, (x0 - bg.x) * sc, (y0 - bg.y) * sc, (x1 - x0) * sc, (y1 - y0) * sc, x0, y0, x1 - x0, y1 - y0);
    this.view = { x0, y0, x1, y1 };
    this.drawAmbient(g, S);
    if (w) this.drawWorld(g, S, props);
    g.restore();
    this.drawGrade(g, S);
  }

  drawAmbient(g, S) {
    const t = this.time * (this.opts.motion ? 1 : 0);
    // sailboats in the gap between buildings
    for (let i = 0; i < 3; i++) {
      const x = 520 + ((i * 260 + t * (8 + i * 4)) % 640), y = 212 + i * 5, s = 0.55 + i * 0.12;
      g.save(); g.translate(x, y + Math.sin(t * 2 + i) * 1.2); g.scale(s, s);
      poly(g, [-14, 0, 14, 0, 9, 6, -9, 6], S.night > 0.5 ? '#1a1c48' : '#7a4a4a');
      poly(g, [0, -30, 0, -3, 13, -3], S.night > 0.5 ? '#8a8ac0' : '#fffaf0'); poly(g, [-3, -24, -3, -3, -13, -3], S.night > 0.5 ? '#6a6aa0' : i === 1 ? '#ff8a6a' : '#ffe2b0');
      g.restore();
    }
    if (S.night < 0.7) {
      g.strokeStyle = 'rgba(60,50,90,.55)'; g.lineWidth = 2; g.lineCap = 'round';
      for (const b of this.gulls) {
        const x = ((b.x + t * b.s) % 2200) - 300, y = b.y + Math.sin(t + b.p) * 8, f = Math.sin(t * 7 + b.p) * 4;
        g.beginPath(); g.moveTo(x - 9, y - f); g.quadraticCurveTo(x - 4, y - 5, x, y); g.quadraticCurveTo(x + 4, y - 5, x + 9, y - f); g.stroke();
      }
    }
    // flag on the dome
    const fx = A.GATE.x + 2, fy = -16;
    g.fillStyle = '#ff5a6e'; g.beginPath(); g.moveTo(fx, fy);
    for (let i = 0; i <= 6; i++) g.lineTo(fx + i * 7, fy + Math.sin(t * 6 - i) * i * 0.6);
    for (let i = 6; i >= 0; i--) g.lineTo(fx + i * 7, fy + 20 - i * 1.5 + Math.sin(t * 6 - i) * i * 0.6);
    g.fill();
  }

  spr(g, s, x, y, sx = 1, sy = 1) { g.drawImage(s.c, x - s.ax * sx, y - s.ay * sy, s.w * sx, s.h * sy); }

  drawWorld(g, S, props) {
    const w = this.world, t = this.time, me = this.me;
    const goal = this.goal();

    // Floor lettering
    g.save(); g.globalAlpha = S.night > 0.5 ? 0.55 : 0.6;
    text(g, 'FRONT CHANNEL · through the browser', 868, 446, { size: 14, c: S.night > 0.5 ? '#e8e0ff' : '#a8604a', f: 'mono' });
    g.restore();
    this.drawBunting(g, S);

    // Doors
    const used = new Map(w.valets.map(v => [v.slot % 4, v]));
    A.DOORS.forEach((d, i) => this.drawDoor(g, d, i, used.get(i)));
    this.drawGate(g);

    // Chevrons guiding along the ground
    if (goal && me && this.guide !== false) this.drawGuide(g, me, goal);

    this.drawCaps(g);
    this.drawHatch(g);

    // Telegraphs
    for (const f of w.foes) {
      if (f.mode !== 'wind' || f.kind === 'forger') continue;
      const dur = f.kind === 'snoop' ? T.snoopWindSec : T.banditWindSec, u = clamp(f.mt / dur, 0, 1);
      const len = f.kind === 'snoop' ? T.snoopLunge * T.snoopLungeSec : T.banditLunge * T.banditLungeSec;
      const mineF = !me || f.target === me;
      g.save(); g.translate(f.x, f.y); g.rotate(Math.atan2(f.dy, f.dx)); g.globalAlpha = mineF ? 1 : 0.35;
      const safe = f.kind === 'snoop' && f.target?.pkce;
      const c = safe ? '#18b8c8' : '#ff2f5f';
      fillR(g, 0, -20, len + 20, 40, 20, alpha(c, 0.2));
      fillR(g, 0, -20, (len + 20) * u, 40, 20, alpha(c, 0.4));
      g.strokeStyle = alpha(c, 0.9); g.lineWidth = 2.5; rr(g, 0, -20, len + 20, 40, 20); g.stroke();
      g.restore();
    }
    this.fx.drawGround(g);
    for (const f of w.foes) if (f.kind === 'raider' && !f.down && f.mode !== 'leave' && f.vault !== undefined) {
      const c = A.VAULTS[f.vault], k = 0.5 + Math.sin(t * 9) * 0.3;
      g.strokeStyle = alpha('#ff2f5f', f.mode === 'siphon' ? 0.9 : 0.35 + k * 0.3); g.lineWidth = f.mode === 'siphon' ? 8 : 4;
      g.setLineDash([18, 12]); g.lineDashOffset = t * 40; ell(g, c.x, c.y + 8, 132, 90); g.stroke(); g.setLineDash([]);
      if (f.mode === 'siphon') { g.save(); g.translate(c.x, c.y + 8); g.scale(1, 0.68); glow(g, 0, 0, 140, '#ff2f5f', 0.5 * k + 0.2); g.restore(); }
    }

    // Active vault glows on the floor
    if (me && me.phase === 'work') {
      const fams = new Set(w.units.filter(u => u.v === me && !u.done).map(u => u.fam));
      for (const i of fams) { const c = A.VAULTS[i]; g.strokeStyle = alpha(FAMILIES[i].color, 0.6 + Math.sin(t * 5) * 0.25); g.lineWidth = 6; ell(g, c.x, c.y + 4, 124, 92); g.stroke(); }
    }
    for (const j of w.jobs) {
      if (j.owner && me && j.owner !== me) continue;
      const a = clamp((w.t - j.born) / 0.4, 0, 1);
      g.strokeStyle = j.vip ? GOLD : 'rgba(255,255,255,.8)'; g.lineWidth = 3;
      ell(g, j.x, j.y + 2, (26 + Math.sin(t * 4 + j.id) * 3) * a, 11 * a); g.stroke();
      if (j.vip) { g.save(); g.translate(j.x, j.y); g.scale(1, 0.45); glow(g, 0, 0, 90, GOLD, 0.8); g.restore(); }
    }

    // Sorted sprites
    const L = [];
    const add = (y, f) => L.push({ y, f });
    A.WALLS.forEach((wl, i) => add(A.DIV_Y, () => this.spr(g, props.walls[i], wl.x0, A.DIV_Y)));
    for (const [x, y] of LAMPS) add(y + 4, () => this.spr(g, props.lamp, x, y + 4, 0.85, 0.85));
    for (const p of A.POSTS) add(p.y, () => this.spr(g, props.planter, p.x, p.y));
    A.VAULTS.forEach((c, i) => add(c.y, () => this.drawVault(g, props, i)));
    for (const [k, x, y, s] of TREES) if (x > this.view.x0 - 120 && x < this.view.x1 + 120 && y - 220 < this.view.y1 && y > this.view.y0 - 20)
      add(y, () => this.spr(g, k === 'c' ? props.cypress : k[0] === 'u' ? props.cafe[k[1]] : props.trees[k], x, y, s, s));

    for (const u of w.units) {
      if (u.done) continue;
      const mine = u.v === me || !me;
      const live = !u.v.stolen && w.tokenLeft(u.v) > 0;
      const age = clamp((w.t - u.born) / 0.35 - u.i * 0.15, 0, 1);
      if (!mine) { add(u.y - 1, () => { g.globalAlpha = 0.4; fillC(g, u.x, u.y - 8, 7, u.v.app.color); g.globalAlpha = 1; }); continue; }
      let o = u;
      if (!u.write && age < 1) { const c = A.VAULTS[u.fam], e = outCubic(age); o = { ...u, x: lerp(c.x, u.x, e), y: lerp(c.y, u.y, e) - Math.sin(age * Math.PI) * 50 }; }
      add(u.write ? u.y - 20 : u.y, () => drawUnit(g, o, t, live, Math.max(0.05, u.write ? outBack(age) : 0.4 + age * 0.6)));
    }
    for (const j of w.jobs) {
      const other = j.owner && me && j.owner !== me;
      if (other) continue;
      const age = clamp((w.t - j.born) / 0.4, 0, 1);
      add(j.y, () => drawOwner(g, { x: j.x, y: j.y, t, who: j.who, vip: j.vip, wave: Math.sin(t * 1.5 + j.id) > 0.3, stern: j.mood === 2 && w.cfg.draft, s: 1.3 * outBack(age), fx: me ? clamp((me.x - j.x) / 100, -1, 1) : 0, a: j.cool > w.t ? 0.6 : 1 }));
    }
    for (const k of this.walkers) add(k.y, () => drawOwner(g, { x: k.x, y: k.y, t, who: k.who, vip: k.vip, run: k.moving && !(k.party > 0) ? 1 : 0, step: k.st ?? 0, fx: k.fx ?? 0, mood: k.mood, a: k.leave ? clamp((2.2 - k.t) / 0.6, 0, 1) : 1 }));
    for (const f of w.foes) add(f.y, () => this.drawFoeFull(g, f));
    for (const v of w.valets) {
      if ((v.phase === 'out' || v.phase === 'draft') && v.job) {
        const sp = Math.hypot(v.vx, v.vy);
        add(v.oy, () => drawOwner(g, { x: v.ox, y: v.oy, t, who: v.job.who, vip: v.job.vip, run: sp > 40 ? 1 : 0, step: this.P(v).ostep, fx: v.fx }));
      }
      if (v.phase === 'consent' && v.job && v.pt < 0.3) add(A.GATE.y, () => drawOwner(g, { x: lerp(v.ox, A.GATE.x, v.pt / 0.3), y: lerp(v.oy, A.GATE.y - 10, v.pt / 0.3), t, who: v.job.who, run: 1, step: t * 20, a: 1 - v.pt / 0.3 }));
      add(v.y, () => this.drawValetFull(g, v));
    }
    if (this.extraSprites) this.extraSprites(add, g);
    L.sort((a, b) => a.y - b.y);
    for (const o of L) o.f();
    // Keep yourself findable behind a vault roof.
    if (me && me.phase !== 'swap' && A.VAULTS.some(c => me.y < c.y && me.y > c.y - 150 && Math.abs(me.x - c.x) < 58)) {
      g.save(); g.globalAlpha = 0.5; this.drawValetFull(g, me); g.restore();
    }

    // Night lighting
    if (S.night > 0.1) {
      g.globalCompositeOperation = 'lighter';
      for (const [x, y] of LAMPS) glow(g, x, y - 88, 70, '#ffcf80', 0.55 * S.night + 0.1);
      A.VAULTS.forEach((c, i) => glow(g, c.x, c.y - 30, 150, FAMILIES[i].color, 0.28 * S.night));
      for (const v of w.valets) if (v.phase === 'work' && !v.stolen) glow(g, v.x, v.y - 40, 130, '#ffb84a', 0.3 * S.night);
      g.globalCompositeOperation = 'source-over';
    }
    if (w.fest > 0) this.drawFest(g);
    this.fx.drawAir(g);

    // Overhead labels
    const ls = this.labelScale();
    for (const j of w.jobs) if (!(j.owner && me && j.owner !== me)) this.drawBubble(g, j, ls);
    for (const v of w.valets) this.drawOverhead(g, v, ls);
    if (goal && me && this.guide !== false && goal.kind !== 'gate' && !(goal.kind === 'job' && !this.guideJobs)) {
      const y = goal.y - { job: 146, door: 150, unit: 62, thief: 100 }[goal.kind] + Math.sin(t * 7) * 6;
      g.save(); g.translate(goal.x, y);
      poly(g, [-13, -12, 13, -12, 0, 6]); g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = INK; g.stroke(); g.fillStyle = goal.kind === 'thief' ? '#ff4f7a' : GOLD; g.fill();
      g.restore();
    }
    for (const v of w.valets) if (v.phase === 'consent' && v === me && v.job) this.drawConsent(g, v, ls);
    this.fx.drawText(g, ls);
  }

  labelScale() { return clamp(0.95 / this.cam.z, 1, 1.6); }

  // Strings of party lights across the garden while a festival runs.
  drawFest(g) {
    const t = this.time, a = clamp(this.world.fest / 1.5, 0, 1) * clamp((this.festAge ?? 0) / 0.6, 0, 1);
    g.save(); g.globalAlpha = a;
    const swags = [[462, 380, 708, 380], [708, 380, 922, 380], [922, 380, 1168, 380], [60, 470, 462, 380], [1168, 380, 1560, 470]];
    swags.forEach(([x0, y0, x1, y1], s) => {
      const n = Math.round((x1 - x0) / 26), at = u => [lerp(x0, x1, u), lerp(y0, y1, u) + Math.sin(u * Math.PI) * 46];
      g.strokeStyle = 'rgba(40,20,60,.55)'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= n; i++) g.lineTo(...at(i / n)); g.stroke();
      for (let i = 1; i < n; i++) {
        const [x, y] = at(i / n), c = CONF[(i + s) % 6], on = 0.55 + 0.45 * Math.sin(t * 8 - i * 0.9 + s);
        glow(g, x, y + 6, 22, c, on * 0.8); fillC(g, x, y + 6, 5.5, lite(c, on > 0.7 ? 0.6 : 0.2));
      }
    });
    g.restore();
  }

  drawGuide(g, v, goal) {
    if (goal.kind === 'unit' && Math.hypot(goal.x - v.x, goal.y - v.y) < 260) return;
    if (goal.kind === 'job' && !this.guideJobs) return;
    // Build a short polyline through the route.
    const pts = [{ x: v.x, y: v.y }];
    let cx = v.x, cy = v.y;
    for (let i = 0; i < 40; i++) {
      const n = A.route(cx, cy, goal.x, goal.y), d = Math.hypot(n.x - cx, n.y - cy);
      if (n.x === goal.x && n.y === goal.y) { pts.push(n); break; }
      const s = Math.min(d, 60); if (d < 1) break;
      cx += ((n.x - cx) / d) * s; cy += ((n.y - cy) / d) * s; pts.push({ x: cx, y: cy });
    }
    const len = A.pathLength(pts);
    if (len < 90) return;
    const col = goal.kind === 'thief' ? '#ff4f7a' : goal.kind === 'door' ? v.app.color : '#ffffff';
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let d = 50 + ((this.time * 90) % 46); d < Math.min(len - 30, 900); d += 46) {
      const a = A.along(pts, d / len), b = A.along(pts, (d + 4) / len);
      g.save(); g.translate(a.x, a.y); g.rotate(Math.atan2(b.y - a.y, b.x - a.x));
      g.globalAlpha = 0.75 * clamp(1.2 - d / 700, 0.25, 1) * clamp((d - 40) / 60, 0, 1);
      g.beginPath(); g.moveTo(-6, -10); g.lineTo(5, 0); g.lineTo(-6, 10);
      g.strokeStyle = 'rgba(42,28,60,.35)'; g.lineWidth = 9; g.stroke(); g.strokeStyle = col; g.lineWidth = 5; g.stroke();
      g.restore();
    }
  }

  drawDoor(g, d, i, v) {
    const x = d.x, base = 300, t = this.time;
    const archP = (w, h) => { g.beginPath(); g.moveTo(x - w / 2, base); g.lineTo(x - w / 2, base - h + w / 2); g.arc(x, base - h + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w / 2, base); g.closePath(); };
    if (!v) { // shuttered
      g.save(); archP(68, 96); g.clip(); const n = SKIES[this.sky].night > 0.5; g.fillStyle = n ? '#4a4a80' : mix(VALETS[i].color, '#8a6a70', 0.62); g.fillRect(x - 40, base - 100, 80, 100);
      g.fillStyle = 'rgba(40,20,50,.22)'; g.fillRect(x - 1.5, base - 100, 3, 100); for (const s of [-1, 1]) { rr(g, x + s * 16 - 10, base - 70, 20, 28, 8); g.fill(); g.fillRect(x + s * 16 - 10, base - 34, 20, 26); }
      fillC(g, x - 6, base - 38, 3, '#e8c070'); fillC(g, x + 6, base - 38, 3, '#e8c070'); g.restore();
      return;
    }
    const col = v.app.color, hot = v.phase === 'back' && (v === this.me || !this.me);
    const pulse = this.doorPulse[i];
    g.save(); archP(68, 96); g.clip();
    g.fillStyle = lg(g, 0, base - 96, 0, base, dark(col, 0.55), hot || pulse > 0.1 ? lite(col, 0.3) : dark(col, 0.15)); g.fillRect(x - 40, base - 100, 80, 100);
    g.restore();
    if (hot) { glow(g, x, base - 30, 110 + Math.sin(t * 8) * 10, col, 0.7); g.strokeStyle = '#fff'; g.lineWidth = 4; archP(72, 99); g.stroke(); }
    // doormat
    fillE(g, x, d.y + 12, 40, 13, alpha(col, hot ? 0.85 : 0.5));
    if (hot) { g.strokeStyle = '#fff'; g.lineWidth = 3; ell(g, x, d.y + 12, 44 + ((t * 30) % 16), 15 + ((t * 30) % 16) * 0.35); g.stroke(); }
    sigil(g, v.app.sigil, x, base - 62, 13, '#fff');
    // the verifier waits in the doorway
    if (v.pkce && ['out', 'consent', 'back'].includes(v.phase)) { glow(g, x, base - 28, 30, '#39d0c0', 0.7); drawKey(g, x, base - 28 + Math.sin(t * 4) * 3, 1.05); }
    else if (v.refresh && v.phase === 'work') drawRefresh(g, x, base - 28 + Math.sin(t * 3) * 2, 1.05, v.refreshT > 0 ? t * 4 : 0);
    if (v === this.me || !this.me) {
      if (hot || this.showHosts) {
        const s = `${v.app.host}/callback`;
        const wd = measure(g, s, 14, 500, 'mono') + 16;
        fillR(g, x - wd / 2 + 20, base + 34, wd, 22, 11, 'rgba(35,26,61,.85)');
        text(g, s, x + 20, base + 45.5, { size: 14, f: 'mono', c: '#fff' });
      }
    }
  }

  drawBunting(g, S) {
    // Two swags of pennants above the tube; they lift for a festival.
    const t = this.opts.motion ? this.time : 0, fest = this.world.fest > 0;
    for (const [x0, y0, x1, y1, sag] of [[540, 176, 830, 150, 34], [830, 150, 1104, 180, 34]]) {
      const at = u => [lerp(x0, x1, u), lerp(y0, y1, u) + Math.sin(u * Math.PI) * sag];
      g.strokeStyle = 'rgba(50,30,60,.5)'; g.lineWidth = 1.5; g.beginPath();
      for (let i = 0; i <= 16; i++) g.lineTo(...at(i / 16)); g.stroke();
      for (let i = 1; i < 16; i++) {
        const [x, y] = at(i / 16), sw = Math.sin(t * (fest ? 9 : 3) + i) * (fest ? 5 : 2);
        if (S.night > 0.5 || fest) { const c = CONF[i % 6]; fillC(g, x, y + 4, 4, lite(c, 0.4)); glow(g, x, y + 4, 16, c, 0.5 + 0.3 * Math.sin(t * 4 + i * 2)); }
        else poly(g, [x - 7, y, x + 7, y, x + sw, y + 16], CONF[(i + (x0 > 600 ? 3 : 0)) % 6]);
      }
    }
    g.fillStyle = S.night > 0.5 ? '#3a3c78' : '#3a4470'; g.fillRect(827, 146, 6, A.TUBE_Y - 156); fillC(g, 830, 146, 6, '#f0b840');
  }

  drawGate(g) {
    const w = this.world, x = A.GATE.x, t = this.time, B = 300;
    const busy = w.valets.find(v => v.phase === 'consent' && v === this.me) ?? w.valets.find(v => v.phase === 'consent');
    const hot = this.me?.phase === 'out';
    if (hot || this.gatePulse > 0.05) glow(g, x, B - 44, 120, GOLD, hot ? 0.45 + Math.sin(t * 6) * 0.15 : this.gatePulse * 0.6);
    const my = A.GATE.y + 18;
    fillE(g, x, my, 60, 17, alpha('#c8283c', 0.8));
    g.strokeStyle = GOLD; g.lineWidth = 3; ell(g, x, my, 60, 17); g.stroke();
    text(g, '/authorize', x, my + 1, { size: 14, f: 'mono', c: '#ffe9a8' });
    if (hot) { const k = (t * 1.5) % 1; g.strokeStyle = alpha('#ffffff', 1 - k); g.lineWidth = 4; ell(g, x, my, 60 + k * 28, 17 + k * 10); g.stroke(); }
    const sign = busy ? clamp(busy.pt / 0.2, 0, 1) : this.curtain ?? 0;
    g.save(); g.beginPath(); g.moveTo(x - 39, B); g.lineTo(x - 39, B - 55); g.arc(x, B - 55, 39, Math.PI, 0); g.lineTo(x + 39, B); g.clip();
    const cw = 13 + sign * 28;
    for (const s of [-1, 1]) {
      g.fillStyle = '#c02a4c'; g.fillRect(s < 0 ? x - 40 : x + 40 - cw, B - 100, cw, 100);
      g.fillStyle = 'rgba(60,0,30,.3)'; for (let k = 5; k < cw; k += 9) g.fillRect(s < 0 ? x - 40 + k : x + 40 - k, B - 100, 3, 100);
      g.fillStyle = GOLD; g.fillRect(s < 0 ? x - 40 + cw - 3 : x + 40 - cw, B - 100, 3, 100);
    }
    g.restore();
    if (sign > 0.5) { fillC(g, x, B - 42, 18, INK); icon(g, 'lock', x, B - 43, 21, GOLD, INK); }
    // Timing ring for a boosted exit: press as it closes.
    const me = this.me;
    if (me?.phase === 'consent' && me.verdict?.allow && !me.verdict.missing.length && F.launchBoost) {
      const left = me.consentLen - me.pt;
      if (left < 0.7 && me.launchT < 0) {
        const hot = left <= T.launchWindowSec, r = 30 + Math.max(0, left - T.launchWindowSec) * 110;
        g.lineWidth = 8; g.strokeStyle = 'rgba(35,26,61,.5)'; ell(g, me.x, me.y, r, r * 0.42); g.stroke();
        g.lineWidth = 4.5; g.strokeStyle = hot ? '#5dff9a' : '#ffffff'; ell(g, me.x, me.y, r, r * 0.42); g.stroke();
        if (hot) fillE(g, me.x, me.y, 30, 12.6, 'rgba(93,255,154,.45)');
      }
    }
  }

  drawHatch(g) {
    const { x, y } = A.HATCH, t = this.time, k = this.hatchPulse;
    if (k > 0.05) glow(g, x, y, 110, GOLD, k);
    g.save(); g.translate(x, y); g.rotate(t * 0.4 + (this.spin = (this.spin ?? 0) + k * 0.25));
    g.strokeStyle = k > 0.1 ? '#fff3b0' : '#f0b840'; g.lineWidth = 4.5; g.lineCap = 'round';
    for (let i = 0; i < 4; i++) { g.rotate(TAU / 4); g.beginPath(); g.moveTo(0, 0); g.lineTo(18, 0); g.stroke(); fillC(g, 18, 0, 3.5, g.strokeStyle); }
    circ(g, 0, 0, 9); g.stroke(); g.restore();
  }

  drawCaps(g) {
    const y = A.TUBE_Y, night = SKIES[this.sky].night > 0.5;
    // idle shimmer in the glass
    if (this.opts.motion) for (let i = 0; i < 3; i++) { const x = 560 + ((this.time * 60 + i * 190) % 540); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, y - 9, 18, 18); }
    const lab = 'BACK CHANNEL · direct & private', tw = measure(g, lab, 13, 500, 'mono') + 18;
    fillR(g, 830 - tw / 2, y + 17, tw, 20, 10, night ? 'rgba(20,24,70,.85)' : 'rgba(31,80,120,.88)');
    text(g, lab, 830, y + 27.5, { size: 13, f: 'mono', c: '#e8f8ff' });
    for (const c of this.caps) {
      const u = c.t / c.life, out = u < 0.5;
      const col = out ? (c.kind === 'refresh' ? '#4aa8ff' : '#2fe0c8') : GOLD;
      const pos = q => { q = clamp(q, 0, 1); return A.along(c.path, q < 0.5 ? inOut(q * 2) * 0.999 : inOut(2 - q * 2)); };
      g.save(); g.beginPath(); g.rect(548, y - 60, A.HATCH.x - 548 - 20, 120); g.clip();
      g.fillStyle = alpha(col, 0.35); g.fillRect(548, y - 11, 600, 22);
      for (let i = 8; i >= 1; i--) { const p = pos(u - i * 0.012); g.globalAlpha = 0.6 - i * 0.07; fillC(g, p.x, y, 10 - i * 0.7, col); }
      g.globalAlpha = 1; g.restore();
      const p = pos(u);
      if (p.x > 540 && p.x < A.HATCH.x - 10) {
        glow(g, p.x, y, 60, col, 1);
        fillR(g, p.x - 20, y - 12, 40, 24, 12, INK); fillR(g, p.x - 17, y - 9, 34, 18, 9, col); fillR(g, p.x - 11, y - 6, 16, 4, 2, 'rgba(255,255,255,.8)');
      }
    }
  }

  drawVault(g, props, i) {
    const c = A.VAULTS[i], p = this.vaultPulse[i], Fm = FAMILIES[i];
    const k = Math.max(0, p) * 0.07, sh = p < 0 ? Math.sin(this.time * 60) * -p * 6 : 0;
    this.spr(g, props.vaults[i], c.x + sh, c.y, 1 + k, 1 - k * 0.6 + k);
    const me = this.me;
    let state = 0;
    if (me?.phase === 'work') state = me.granted.some(s => SCOPES[s].fam === i) ? 1 : -1;
    const y = c.y - 6;
    if (state > 0) {
      const ok = !me.stolen && this.world.tokenLeft(me) > 0;
      glow(g, c.x, y, 46, ok ? Fm.light : '#ff5a4a', 0.8);
      fillC(g, c.x, y, 12, ok ? '#fff' : '#ffb0a0'); icon(g, ok ? 'check' : 'clock', c.x, y, 15, ok ? Fm.dark : '#c8283c');
    } else icon(g, 'lock', c.x + sh, y, 20, state < 0 ? (p < -0.05 ? '#ff6a6a' : '#c8b8d8') : '#f0c060', '#2a1c3c');
  }

  drawFoeFull(g, f) {
    const mine = !this.me || f.target === this.me || !f.target || f.loot;
    drawFoe(g, f, this.time, { a: mine ? 1 : 0.6, flash: f.mode === 'ko' && f.mt < T.flashSec && this.opts.flash > 0 });
    if (f.mode === 'wind' && mine) {
      const s = outBack(f.mt / 0.2);
      g.save(); g.translate(f.x, f.y - 78); g.scale(s, s);
      fillC(g, 0, 0, 14, INK); fillC(g, 0, 0, 12, '#ff3b6b'); text(g, '!', 0, 1, { size: 20, c: '#fff' }); g.restore();
    }
    if (f.loot && f.mode !== 'ko') {
      if (f.kind === 'bandit') drawToken(g, f.x, f.y - 72 + Math.sin(this.time * 10) * 3, 1, { t: this.time * 2 });
      else drawCode(g, f.x, f.y - 76, 1, { col: f.target.app.color, sig: f.target.app.sigil, sealed: f.loot.sealed, t: this.time * 3 });
    }
    if (f.kind === 'forger' && (f.mode === 'lurk' || f.mode === 'wind')) drawCode(g, f.x + 22, f.y - 58, 0.8, { forged: true, t: this.time });
  }

  drawValetFull(g, v) {
    const p = this.P(v), w = this.world, sp = Math.hypot(v.vx, v.vy);
    if (v.phase === 'swap') {
      const u = v.pt / (v.swapLen ?? T.exchangeSec), s = u < 0.5 ? 1 - u * 8 : (u - 0.88) * 8;
      if (s <= 0) return;
      g.save(); g.globalAlpha = clamp(s, 0, 1);
    }
    for (let i = 0; i < p.trail.length; i += 2) { const q = p.trail[i]; g.globalAlpha = (q.t / 0.22) * 0.35; fillR(g, q.x - 20, q.y - 52, 40, 42, 14, v.boostT > 0 ? GOLD : v.app.color); }
    if (v.phase !== 'swap') g.globalAlpha = 1;
    const carry = v.phase === 'back' || (v.phase === 'work' && !v.stolen) || v.phase === 'out';
    const left = w.tokenLeft(v);
    let mood = '';
    if (p.ouch > 0 || v.stunT > 0) mood = 'ouch'; else if (p.cheer > 0) mood = 'happy';
    else if (v.stolen || (v.phase === 'work' && v.refresh && left < 4) || (v.phase === 'back' && v.codeExp - w.t < 4)) mood = 'worry';
    const blink = v.mercyT > 0 && v.phase === 'work' && v.pt > 1.2 && Math.floor(this.time * 16) % 2 && this.opts.flash > 0;
    if (v === this.me && w.valets.length > 1) { g.strokeStyle = '#fff'; g.lineWidth = 3; ell(g, v.x, v.y + 2, 28, 11); g.stroke(); }
    const idleLook = sp < 20 && v.phase === 'idle' ? Math.sin(this.time * 0.7 + v.slot) : 0;
    drawValet(g, { x: v.x, y: v.y, t: this.time, run: clamp(sp / 300, 0, 1), step: p.step, fx: v.phase === 'consent' ? 1 : v.fx, fy: v.fy, sq: p.sq, lean: p.lean, col: v.app.color, dk: v.app.dark,
      hat: v.look, mood, carry: carry && v.phase !== 'out', cheer: p.cheer > 0, sigil: v.app.sigil, seed: v.slot, a: blink ? 0.55 : v.ghostA, flash: p.flash > 0.3 && this.opts.flash > 0 ? 1 : 0, lx: idleLook * 1.5, wave: v.waveT > 0 });
    if (v.phase === 'swap') g.restore();
  }

  drawOverhead(g, v, ls) {
    const w = this.world, t = this.time, y = v.y - 100 + Math.sin(t * 5) * 2.5, mine = v === this.me;
    const s = mine || !this.me ? 1.15 : 0.85;
    if (v.phase === 'back') {
      const left = v.codeExp - w.t, fr = left / v.codeTtl;
      drawCode(g, v.x, y, s * 1.15, { col: v.app.color, sig: v.app.sigil, sealed: !!v.pkce, t });
      if (v.codeTtl < 100 && (mine || !this.me)) {
        fillR(g, v.x - 24, y + 20, 48, 8, 4, INK); fillR(g, v.x - 22, y + 22, 44 * clamp(fr, 0, 1), 4, 2, fr < 0.35 ? '#ff5a4a' : '#fff');
      }
    } else if (v.phase === 'work' && !v.stolen) {
      const left = w.tokenLeft(v);
      drawToken(g, v.x, y - 4, s, { t: v.refreshT > 0 ? t * 5 : t, frac: v.accessTtl > 100 ? 1 : left / v.accessTtl, dead: left <= 0 });
    } else if (v.phase === 'out' && (mine || !this.me)) {
      // request envelope riding along
      const n = v.asked.length;
      g.save(); g.translate(v.x, y + 8);
      fillR(g, -n * 11 - 6, -13, n * 22 + 12, 26, 13, 'rgba(35,26,61,.85)');
      v.asked.forEach((sc, i) => { fillC(g, (i - (n - 1) / 2) * 22, 0, 9.5, famColor(sc)); icon(g, famIcon(sc), (i - (n - 1) / 2) * 22, 0, 12, '#fff'); });
      g.restore();
    }
    if (!mine && this.me && this.names !== false && v.phase !== 'swap') {
      text(g, v.name, v.x, v.y + 24, { size: 14 * Math.min(ls, 1.3), c: '#fff', stroke: INK, sw: 4 });
    }
  }

  drawBubble(g, j, ls) {
    const w = this.world, age = w.t - j.born;
    if (age < 0.15) return;
    const me = this.me, focus = !me || me.phase === 'idle';
    const k = outBack((age - 0.15) / 0.3) * (focus || j.vip ? 1 : 0.7) * Math.min(1.35, ls);
    const sc = j.errand.scopes, n = sc.length;
    const near = me && me.phase === 'idle' && Math.hypot(me.x - j.x, me.y - j.y) < 190;
    g.save(); g.translate(j.x, j.y - 90); g.scale(k, k); g.globalAlpha = focus || j.vip ? 1 : 0.55;
    const bw = n * 30 + 12;
    g.fillStyle = INK; rr(g, -bw / 2 - 2.5, -36, bw + 5, 37, 16); g.fill(); poly(g, [-8, -2, 8, -2, 0, 10]); g.fill();
    fillR(g, -bw / 2, -33.5, bw, 32, 14, j.vip ? '#ffe58a' : '#fffaf0'); poly(g, [-5, -3, 5, -3, 0, 5], j.vip ? '#ffe58a' : '#fffaf0');
    sc.forEach((s, i) => {
      const x = (i - (n - 1) / 2) * 30, Fm = FAMILIES[SCOPES[s].fam];
      fillC(g, x, -17.5, 13, Fm.color); icon(g, Fm.icon, x, -17.5, 16, '#fff', Fm.dark);
      if (w.cfg.draft) { fillC(g, x + 10, -8, 7.5, INK); icon(g, SCOPES[s].write ? 'pen' : 'eye', x + 10, -8, 9.5, '#fff', INK); }
    });
    if (j.vip) { fillR(g, -24, -54, 48, 20, 10, INK); text(g, '×2 VIP', 0, -43.5, { size: 12, c: GOLD }); }
    g.restore();
    if (near && this.nearText !== false) {
      g.save(); g.translate(j.x, j.y + 26); const q = Math.min(1.4, ls); g.scale(q, q);
      const s = j.errand.text, tw = measure(g, s, 15) + 20, off = clamp(j.x, this.view.x0 + tw * q / 2 + 40, 9999) - j.x;
      fillR(g, -tw / 2 + off / q, -12, tw, 25, 12, 'rgba(35,26,61,.88)'); text(g, s, off / q, 1, { size: 15, c: '#fff' });
      g.restore();
    }
  }

  // The consent screen, floating beside the gate.
  drawConsent(g, v, ls) {
    const slow = this.world.cfg.slowConsent ?? 1, sign = T.signInSec * slow;
    const k = Math.max(0.01, outBack(v.pt / 0.25)) * (this.follow ? clamp((this.portrait ? 1.05 : 0.85) / this.cam.z, 1, 1.9) : 1) * (this.consentScale ?? 1);
    const W = 300, rows = v.asked.length, H = v.pt < sign ? 96 : 132 + rows * 32;
    let x = A.GATE.x - 330, y = 310;
    if (this.follow) {
      const hw = this.w / 2 / this.cam.z, hh = this.h / 2 / this.cam.z, ins = this.inset ?? { t: 0, b: 0 };
      if (this.portrait) { x = this.cam.x; y = 560; }
      x = clamp(x, this.cam.x - hw + (W / 2) * k + 16, this.cam.x + hw - (W / 2) * k - 16);
      const lo = this.cam.y - hh + ins.t / this.cam.z + (H / 2) * k + (this.portrait ? 20 : 110), hi = this.cam.y + hh - ins.b / this.cam.z - (H / 2) * k - 16;
      y = clamp(y, lo, Math.max(lo, hi));
    }
    g.save(); g.translate(x, y); g.scale(k, k); g.translate(-W / 2, -H / 2);
    fillR(g, 4, 8, W, H, 18, 'rgba(30,16,50,.3)');
    fillR(g, -3, -3, W + 6, H + 6, 21, INK); fillR(g, 0, 0, W, H, 18, '#fffaf0');
    const who = OWNERS[v.job.who];
    if (v.pt < sign) {
      fillC(g, 46, 48, 26, '#34408f'); icon(g, 'lock', 46, 47, 28, GOLD, '#34408f');
      text(g, `${who} is signing in`, 84, 32, { size: 19, align: 'left' });
      text(g, 'Privately. You never see', 84, 56, { size: 14, w: 600, c: '#6a5a78', align: 'left' });
      text(g, 'their password.', 84, 74, { size: 14, w: 600, c: '#6a5a78', align: 'left' });
      g.restore(); return;
    }
    const u = (v.pt - sign) / (v.consentLen - sign);
    g.save(); rr(g, 0, 0, W, H, 18); g.clip(); g.fillStyle = '#34408f'; g.fillRect(0, 0, W, 50); g.restore();
    fillR(g, 14, 11, 28, 28, 8, v.app.color); sigil(g, v.app.sigil, 28, 25, 8, '#fff');
    text(g, `${v.app.app} wants to:`, 52, 26, { size: 18, c: '#fff', align: 'left' });
    v.asked.forEach((s, i) => {
      const ry = 72 + i * 32, extra = !v.job.errand.scopes.includes(s), on = u > 0.12 + i * 0.14;
      const S = SCOPES[s];
      if (extra && on) fillR(g, 8, ry - 14, W - 16, 28, 8, S.wild || !v.verdict.allow ? '#ffd6d6' : '#ffedc2');
      fillC(g, 28, ry, 12, famColor(s)); icon(g, famIcon(s), 28, ry, 15, '#fff');
      text(g, S.label, 48, ry + 1, { size: 16, w: 600, align: 'left', max: 205 });
      if (on) icon(g, extra ? (v.verdict.allow ? 'eye' : 'cross') : 'check', W - 26, ry, 17, extra ? (v.verdict.allow ? '#c87a00' : '#d8283c') : '#1f9a5a');
    });
    const by = H - 46, pick = u > 0.62, allow = v.verdict.allow;
    const miss = allow && v.verdict.missing.length;
    const btn = (bx, label, col, active) => {
      const press = active && pick ? 0.94 : 1;
      g.save(); g.translate(bx + 62, by + 17); g.scale(press, press);
      fillR(g, -62, -17, 124, 34, 12, active ? col : '#e8e0d8'); text(g, label, 0, 1, { size: 17, c: active ? '#fff' : '#8a8090' });
      if (active && pick) { g.strokeStyle = alpha(col, 1 - (u - 0.62) / 0.38); g.lineWidth = 4; const e = (u - 0.62) * 30; rr(g, -62 - e, -17 - e, 124 + e * 2, 34 + e * 2, 14); g.stroke(); }
      g.restore();
    };
    if (miss) { fillR(g, 16, by, W - 32, 34, 12, '#e08a1a'); text(g, `Missing: ${SCOPES[v.verdict.missing[0]].short}`, W / 2, by + 18, { size: 16, c: '#fff' }); }
    else { btn(18, 'Deny', '#d8283c', !allow); btn(W - 142, 'Allow', '#1f9a5a', allow); }
    g.restore();
  }

  drawGrade(g, S) {
    const key = `${this.w}x${this.h}:${this.sky}`;
    if (this.gradeKey !== key) {
      this.gradeKey = key;
      const c = this.gradeC = canvas(256, 256), q = c.getContext('2d');
      q.fillStyle = rg(q, 128, 118, 90, 190, [0, 'rgba(30,10,50,0)'], [1, `rgba(30,10,50,${0.32 + S.night * 0.25})`]);
      q.fillRect(0, 0, 256, 256);
    }
    if (S.tintA) { g.fillStyle = alpha(S.tint, S.tintA * 0.6); g.fillRect(0, 0, this.w, this.h); }
    if (this.world?.fest > 0) { g.fillStyle = `rgba(255,190,80,${0.07 * clamp(this.world.fest, 0, 1)})`; g.fillRect(0, 0, this.w, this.h); }
    g.drawImage(this.gradeC, 0, 0, this.w, this.h);
  }
}
