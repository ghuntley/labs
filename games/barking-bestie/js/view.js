// The stage: camera, fighters, effects and the in-canvas HUD.
import { F, T, SW } from './tuning.js';
import * as C from './content.js';
import { TAU, mk, ell, circ, rr, poly, line, lin, rad, rgba, glow, lite, mix, INK } from './art.js';
import { drawDog, drawCat } from './chars.js';
import { getScene, sceneDef, W, H } from './scenes.js';
import { ITEMS, zoneForBoss } from './sim.js';
import { clamp, damp, fmt, rng } from './util.js';

const ease = u => 1 - (1 - u) ** 3;
const back = u => { const c = 1.7; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; };
export const FONT = { title: 'Shrikhand, Georgia, serif', cond: 'Condensed, "Arial Narrow", Impact, sans-serif', body: 'Barlow, system-ui, sans-serif', script: 'Yellowtail, cursive' };

export function sceneFor(g) {
  const a = g.a;
  if (a.mode === 'tower') return 'tower';
  if (a.mode === 'raid') return 'raid';
  if (a.mode === 'fiend') return C.ZONES[C.FIENDS[a.fiend].zone].scene;
  if (a.mode === 'boss') return C.ZONES[zoneForBoss(g.s.boss + 1)].scene;
  return C.ZONES[g.s.zone].scene;
}
export const wornSet = g => { const e = g.s.eq[1] >= 0 ? g.s.eq[1] : g.s.eq[0]; return e >= 0 ? ITEMS[e].set : -1; };

export class View {
  constructor(canvas) {
    this.c = canvas; this.x = canvas.getContext('2d');
    this.r = rng(99); this.t = 0; this.q = 1;
    this.o = { shake: 1, flash: 1, motion: 1, numbers: true, hud: true, text: 1 };
    this.parts = []; this.nums = []; this.fx = []; this.amb = []; this.banners = []; this.corpses = [];
    this.cam = { x: 800, y: 450, z: 1, rot: 0 }; this.camLock = null;
    this.buf = mk(640, 640); this.bx = this.buf.getContext('2d');
    this.grain = this.makeGrain();
    this.reset();
    this.w = 960; this.h = 540; this.dpr = 1;
  }
  reset() {
    this.parts.length = this.nums.length = this.fx.length = this.banners.length = this.corpses.length = 0;
    this.trauma = 0; this.stop = 0; this.slow = 0; this.punch = 0; this.wash = 0; this.washCol = '#ffffff'; this.flashT = 0;
    this.dog = { lt: 9, bark: 0, hurt: 0, sq: 0, sv: 0, kb: 0, dodge: 0, cheer: 0, howl: 0, happy: 0, run: 0 };
    this.foe = null; this.myLag = 1; this.myLagT = 0; this.wipe = 0; this.scene = null; this.cine = 0; this.scroll = 0; this.r.set(99);
  }
  makeGrain() { const c = mk(160, 160), x = c.getContext('2d'), d = x.createImageData(160, 160), r = rng(5); for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return c; }
  resize(w, h, dpr = 1) { this.w = Math.max(1, w); this.h = Math.max(1, h); this.dpr = dpr; this.c.width = Math.round(this.w * dpr); this.c.height = Math.round(this.h * dpr); this.vig = null; }
  bind(g, crew) { this.g = g; this.crew = crew; this.reset(); this.setScene(sceneFor(g), true); }
  setScene(id, now) {
    if (id === this.scene) return;
    this.prev = now ? null : this.scene; this.scene = id; this.wipe = now || !this.o.motion ? 0 : 1;
    getScene(id, this.q); this.amb.length = 0;
    const n = { rain: 90, fireflies: 26, embers: 46, dust: 30, leaves: 16, mist: 7, sparkle: 26 }[sceneDef(id).fx] || 20;
    for (let i = 0; i < n * (this.q < 1 ? 0.6 : 1); i++) this.amb.push({ x: this.r() * W, y: this.r() * H, s: 0.5 + this.r(), p: this.r() * 9 });
  }

  // ------------------------------------------------------------ layout
  get portrait() { return this.w / this.h < 1.25; }
  get gap() { return this.spread || clamp((this.w / (this.baseScale() * 1.04)) * 0.21, 165, 270); }
  get dogX() { return 800 - this.gap + (this.shift || 0); }
  get foeX() { const big = this.foe?.major ? (this.foe.ref.kind === 'raid' || this.foe.ref.kind === 'fiend' ? 70 : 30) : 0; return 800 + this.gap + big + (this.shift || 0); }
  get groundY() { return 770; }

  // ------------------------------------------------------------ events
  addTrauma(v) { if (SW.shake) this.trauma = Math.min(1, this.trauma + v); }
  hitStop(ms) { if (SW.hitStop && ms) this.stop = Math.max(this.stop, ms / 1000); }
  flash(col, a) { if (this.o.flash <= 0 || this.t - this.flashT < 1 / F.maxFlashesPerSec) return; this.flashT = this.t; this.wash = a * this.o.flash; this.washCol = col; }
  burst(x, y, n, col, o = {}) {
    const { sp = 400, dir = 0, arc = TAU, life = F.particleLifeSec, size = 7, g = 600, kind = 'spark' } = o;
    n = Math.round(n * (this.q < 1 ? 0.6 : 1));
    for (let i = 0; i < n && this.parts.length < F.maxParticles; i++) { const a = dir + (this.r() - 0.5) * arc, v = sp * (0.4 + this.r() * 0.8); this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.6 + this.r() * 0.6), t: 0, size: size * (0.6 + this.r() * 0.8), col: Array.isArray(col) ? col[i % col.length] : col, g, kind, rot: this.r() * 6 }); }
  }
  num(x, y, text, col = '#fff', size = 34, o = {}) { if (!this.o.numbers && !o.keep) return; if (this.nums.length >= F.maxNumbers) this.nums.shift(); this.nums.push({ x: x + (this.r() - 0.5) * 70, y: y + (this.r() - 0.5) * 30, text, col, size, t: 0, life: o.life || F.numberLifeSec, vy: -120 }); }
  banner(kicker, title, sub = '', o = {}) {
    const b = { kicker, title, sub, t: 0, life: o.life || F.bannerMedSec, col: o.col || '#ffcf5a', big: !!o.big, pri: o.pri || 0 };
    if (this.banners.length && this.banners[0].pri < b.pri) { this.banners.unshift(b); } else if (this.banners.length < 4) this.banners.push(b);
    if (this.banners.length > 1 && !this.banners[0].big) this.banners[0].life = Math.min(this.banners[0].life, Math.max(1.2, this.banners[0].t + 0.3));
  }
  ring(x, y, col, r = 160, life = 0.4, w = 10) { this.fx.push({ k: 'ring', x, y, col, r, life, t: 0, w }); }

  on(e) {
    const g = this.g, d = this.dog, f = this.foe, dx = this.dogX, fx = this.foeX, gy = this.groundY, fy = gy - 110 * (f?.scale || 1.2);
    switch (e.type) {
      case 'mode': this.setScene(sceneFor(g)); if (this.foe && !g.a.foe) this.foe = null; break;
      case 'spawn': {
        const s = g.a.foe; if (!s) break; this.setScene(sceneFor(g));
        const room = clamp(this.gap / 250, 0.78, 1.05), tall = s.look.wings || s.look.horns > 2 ? 0.88 : 1;
        const scale = ({ boss: 1.5, fiend: 1.85, raid: 1.95 }[s.kind] || (s.elite ? 1.45 : 1.3)) * (s.kind === 'mob' || s.kind === 'stray' || s.kind === 'tower' ? Math.max(0.9, room) : room * tall);
        this.foe = { major: ['boss', 'fiend', 'raid'].includes(s.kind), ref: s, look: s.look, scale, t: 0, hurt: 0, flash: 0, kb: 0, atk: 0, sq: 0, sv: 0, lag: 1, lagT: 0, enter: 1, seed: this.r() * 10 };
        if (s.kind === 'boss' || s.kind === 'fiend' || s.kind === 'raid') {
          this.addTrauma(0.3); this.ring(this.foeX, gy - 20, '#ff4a6a', 300, 0.6, 14); this.burst(this.foeX, gy - 100, 30, ['#ff4a6a', '#b04aff', '#ffb04a'], { sp: 500, g: -100 });
          if (s.kind === 'boss') { if (!g.a.auto || s.n > g.s.best) this.banner(`Boss ${s.n}`, s.name, s.taunt, { col: '#ff7a8a', life: g.a.chain && s.n <= g.s.best ? F.bannerSmallSec : F.bannerMedSec }); }
          else if (s.kind === 'fiend') this.banner(`Archfiend · ${C.FIENDS[s.i].title}`, s.name, s.taunt, { col: '#ff5a4a', big: true, life: 3.4, pri: 2 });
          else this.banner('Rift Raid', s.name, 'The whole pack fights as one!', { col: '#d08aff', big: true, pri: 2 });
        }
        break;
      }
      case 'hit': {
        if (!f) break;
        const heavy = e.big || e.src === 'chomp' || e.src === 'ankle' || e.src === 'flip';
        if (e.src === 'bark') { d.bark = 1; d.sv -= 2; this.fx.push({ k: 'wave', x: dx + 130, y: gy - 170, tx: fx - 60, ty: fy, t: 0, life: 0.22, col: g.a.frenzy > 0 ? '#ff6ad8' : '#fff0b0' }); }
        else { d.lt = e.src === 'shake' && d.lt < 0.2 ? 0.08 : 0; d.lungeK = heavy ? 1.1 : 0.85; d.bark = Math.max(d.bark, 0.9); }
        f.hurt = 1; f.flash = (F.flashMs / 1000) * (heavy || e.crit ? 1.3 : 0.8); f.kb = Math.min(60, f.kb + F.knockbackDist * (heavy ? 1.6 : e.src === 'bark' ? 0.3 : 0.7)); f.sv += heavy ? 5 : 2;
        const col = e.shield ? '#8ad8ff' : e.src === 'counter' ? '#7affd8' : e.crit ? '#ffcf3a' : e.src === 'bark' ? '#ffe9c0' : '#ffffff';
        this.burst(fx - 50, fy, heavy ? 16 : e.src === 'bark' ? 4 : F.particlesHit, [col, '#ff9a4a'], { dir: -0.3, arc: 2.2, sp: heavy ? 700 : 450 });
        if (e.src !== 'bark' || e.crit) this.fx.push({ k: e.src === 'auto' || e.src === 'shake' ? 'claw' : 'star', x: fx - 30 + (this.r() - 0.5) * 50, y: fy + (this.r() - 0.5) * 50, t: 0, life: 0.2, col, r: heavy ? 110 : 70, rot: this.r() * 3 });
        this.num(fx, fy - 90 * f.scale * 0.7, fmt(e.d) + (e.crit ? '!' : ''), col, e.big ? 58 : heavy ? 44 : e.crit ? 42 : e.src === 'bark' ? 26 : 32);
        if (heavy) { this.addTrauma(e.big ? 0.5 : F.traumaPerHit * 1.6); this.hitStop(e.big ? F.hitStopHeavyMs * 1.4 : F.hitStopHeavyMs * 0.6); if (SW.punch) this.punch = Math.max(this.punch, e.big ? 1.4 : 0.6); } else this.hitStop(F.hitStopLightMs);
        f.lagT = F.barLagDelaySec;
        break;
      }
      case 'skillUse':
        if (e.id === 'flip') { this.fx.push({ k: 'table', x: fx, y: fy, t: 0, life: 0.7 }); this.burst(fx, fy, 14, ['#f0b0b0', '#8a5a30', '#ffffff'], { sp: 700, kind: 'shard', size: 14, g: 1200, life: 0.9 }); this.slowMo(0.35); this.num(dx, gy - 300, 'TABLE FLIP!', '#ffcf5a', 46, { keep: true }); }
        if (e.id === 'howl') { d.howl = 1; this.ring(dx, gy - 150, '#ff8a4a', 320, 0.6); this.ring(dx, gy - 150, '#ffcf5a', 220, 0.45); }
        if (e.id === 'puff') { d.sv += 6; this.ring(dx, gy - 110, '#6ac8ff', 200, 0.5); }
        if (e.id === 'wind') { this.ring(dx, gy - 110, '#ffe14a', 180, 0.4); this.burst(dx, gy - 110, 14, '#ffe14a', { sp: 300, g: -300 }); }
        if (e.id === 'ankle') this.burst(fx - 40, gy - 20, 14, '#ff5a5a', { dir: -1.57, arc: 1.5, sp: 500 });
        break;
      case 'heal': this.burst(dx, gy - 100, 16, ['#7aff9a', '#d0ffd8'], { sp: 160, g: -260, kind: 'plus', life: 0.9, size: 10 }); this.num(dx, gy - 260, `+${Math.round(e.v * 100)}%`, '#7aff9a', 36); break;
      case 'woof': d.bark = 1; this.fx.push({ k: 'wave', x: dx + 130, y: gy - 170, tx: dx + 330, ty: gy - 190, t: 0, life: 0.25, col: '#ffffff' }); break;
      case 'hurt':
        if (f) f.atk = 1;
        d.hurt = 1; d.kb = e.heavy ? 50 : 18; d.sv += 3; this.myLagT = F.barLagDelaySec;
        if (e.frac > 0.004) this.num(dx, gy - 250, '-' + fmt(e.d), '#ff6a6a', e.heavy ? 44 : 28);
        this.burst(dx + 40, gy - 120, e.heavy ? 18 : 6, ['#ff4a5a', '#ffb0a0'], { dir: Math.PI + 0.3, arc: 2, sp: 420 });
        if (e.heavy) { this.addTrauma(F.traumaPerHeavy + 0.15); this.hitStop(F.hitStopHeavyMs); this.fx.push({ k: 'claw', x: dx, y: gy - 120, t: 0, life: 0.3, col: '#ff3a4a', r: 130, rot: 2.4 }); this.hurtWash = 1; }
        break;
      case 'windup': if (f) { f.sv -= 3; this.ring(fx, fy, '#ff3a4a', 200, 0.4, 8); } break;
      case 'dodge':
        d.dodge = 1; if (f) f.atk = 1;
        this.num(dx, gy - 290, e.perfect ? 'PERFECT!' : 'DODGED', e.perfect ? '#7affd8' : '#c8f0ff', e.perfect ? 54 : 38, { keep: true, life: 1.1 });
        this.burst(dx, gy - 10, 10, '#e8d8c0', { dir: -1.57, arc: 3, sp: 200, g: 100, kind: 'puff', size: 16 });
        if (e.perfect) { this.slowMo(F.slowMoSec * 0.7); this.ring(dx, gy - 120, '#7affd8', 260, 0.5, 12); this.flash('#7affd8', 0.18); }
        break;
      case 'hop': d.dodge = 0.6; break;
      case 'kill': {
        if (!f) break;
        const big = ['boss', 'fiend', 'raid'].includes(e.kind);
        this.corpses.push({ ...f, x: fx, t: 0, big });
        this.burst(fx, fy, big ? 70 : F.particlesKill, [f.look.fur, '#ffcf5a', '#ff5a8a', '#b06aff'], { sp: big ? 900 : 600, g: 500, life: big ? 1.2 : 0.8, size: big ? 11 : 8 });
        this.burst(fx, fy, big ? 16 : 7, '#fff4e8', { sp: 220, g: -80, kind: 'puff', size: big ? 46 : 28, life: 0.6 });
        this.ring(fx, fy, '#fff0c0', big ? 520 : 200, big ? 0.7 : 0.35, big ? 22 : 10);
        this.hitStop(big ? F.hitStopBossMs : e.elite ? F.hitStopKillMs : 30); this.addTrauma(big ? F.traumaPerBoss : e.elite ? 0.3 : 0.12);
        if (big) { this.slowMo(F.slowMoSec); this.flash('#fff0d0', 0.35); d.cheer = 1.6; this.punch = 1.5; }
        this.foe = null; break;
      }
      case 'flee': this.foe = null; break;
      case 'kibble': for (let i = 0; i < 4; i++) this.parts.push({ x: fx, y: fy, vx: (this.r() - 0.5) * 400, vy: -300 - this.r() * 300, life: 0.9, t: -0, size: 9, col: '#e8a040', g: 900, kind: 'coin', home: 0.35 }); break;
      case 'loot': if (!e.dupe) { const it = ITEMS[e.id], col = it.set >= 0 ? C.SETS[it.set].col : '#ffcf5a'; this.fx.push({ k: 'loot', x: fx, y: fy, t: 0, life: 1.3, col, slot: it.slot, text: e.isNew ? it.name : `+${e.up} ${it.name}`, isNew: e.isNew }); } break;
      case 'bossDown': if (e.first || !g.a.chain) this.banner(e.first ? 'New record' : 'Boss beaten', `${e.name} falls!`, e.treats ? `+${fmt(e.treats)} Treats` : 'Onward!', { col: '#7affb0', pri: 1, life: 1.8 }); break;
      case 'fiendDown': this.banner('Archfiend slain', e.name, e.first ? `Unlocked: ${e.unlock}` : `+${fmt(e.treats)} Treats`, { col: '#ffcf5a', big: true, pri: 3, life: F.bannerBigSec }); break;
      case 'nuke': this.banner('Zoom Through!', `${e.n} boss${e.n > 1 ? 'es' : ''} flattened`, `Bosses ${e.from}–${e.to}${e.treats ? ` · +${fmt(e.treats)} Treats` : ''}`, { col: '#6ae8ff', pri: 1 }); d.zoom = 1; this.addTrauma(0.4); this.flash('#bff4ff', 0.3); break;
      case 'ko': this.foe = null; this.banner('Knocked out', `${e.name} got you`, e.why, { col: '#ff6a6a', pri: 2, life: 2.4 }); this.addTrauma(0.5); break;
      case 'frenzy': this.banner('Off the leash', 'FRENZY!', 'Triple damage · double loot', { col: '#ff6ad8', pri: 3, life: F.bannerSmallSec, big: true }); this.flash('#ff6ad8', 0.3); this.ring(dx, gy - 120, '#ff6ad8', 600, 0.7, 20); this.addTrauma(0.5); break;
      case 'enrage': case 'taunt': this.num(fx, fy - 200, e.text, '#ff9a6a', 36, { keep: true, life: 1.6 }); if (e.type === 'enrage') { this.addTrauma(0.5); this.ring(fx, fy, '#ff3a3a', 400, 0.6, 16); } break;
      case 'shieldBreak': this.burst(fx, fy, 30, ['#8ad8ff', '#ffffff'], { sp: 700, kind: 'shard', size: 12 }); this.num(fx, fy - 200, 'SHIELD BROKEN', '#8ad8ff', 40, { keep: true }); break;
      case 'rebirth': this.setScene(sceneFor(g)); this.foe = null; this.fx.push({ k: 'rebirth', t: 0, life: 2.6 }); this.banner(`Life no. ${e.n + 1}`, 'Born again!', `WOOF ×${fmt(e.woof)}`, { col: '#ffe9a0', big: true, pri: 5, life: 3 }); this.flash('#ffffff', 0.6); break;
      case 'pet': d.happy = 1; d.sv += 3; this.burst(dx + 60, gy - 230, 3, ['#ff6a9a', '#ff9ac0'], { sp: 140, dir: -1.57, arc: 1.4, g: -120, kind: 'heart', size: 14, life: 1 }); break;
      case 'howl': case 'chorus': d.howl = 1.2; this.ring(dx + 60, gy - 200, '#c8a0ff', e.type === 'chorus' ? 700 : 300, 0.8, 10); if (e.type === 'chorus') this.banner('Pack chorus', 'AROOOO!', '+50% Zoomies, Mojo & loot for everyone', { col: '#c8a0ff', pri: 2 }); break;
      case 'mastered': this.banner('Set mastered', e.name, 'Permanent bonus unlocked', { col: '#ffcf5a', big: true, pri: 3, life: 3.2 }); this.burst(dx, gy - 150, 60, ['#ffcf5a', '#ff6ad8', '#6ae8ff'], { sp: 700 }); break;
      case 'unlock': this.banner('New!', e.name, 'A fresh tab is waiting in your kennel', { col: '#6ae8ff', pri: 1 }); break;
      case 'skill': this.num(dx, gy - 300, `Learned ${e.name}!`, '#6ae8ff', 36, { keep: true, life: 1.6 }); break;
      case 'chalDone': this.banner('Challenge complete', e.name, e.reward, { col: '#7affb0', big: true, pri: 4, life: 3.4 }); break;
      case 'raidReward': this.banner(e.won ? 'Rift sealed' : 'The rift holds… for now', e.won ? 'Pack victory!' : 'It got away', `+${fmt(e.treats)} Treats`, { col: e.won ? '#d08aff' : '#aaa0b0', big: e.won, pri: 3, life: 3 }); break;
      case 'ascend': this.ring(dx, gy - 120, '#ffcf5a', 300, 0.6); break;
    }
  }
  slowMo(s) { if (SW.slowMo && this.o.motion > 0) this.slow = Math.max(this.slow, s); }
  // Time scale the app should apply to the simulation this frame.
  timeScale(dt) {
    if (this.stop > 0) { this.stop -= dt; return 0; }
    if (this.slow > 0) { this.slow -= dt; return F.slowMoScale + (1 - F.slowMoScale) * clamp(1 - this.slow / 0.25, 0, 1); }
    return 1;
  }

  // ------------------------------------------------------------ update
  update(dt, rdt = dt) {
    const g = this.g; if (!g) return;
    this.t += dt; const d = this.dog, a = g.a;
    this.trauma = Math.max(0, this.trauma - F.traumaDecayPerSec * rdt); this.punch = damp(this.punch, 0, 8, rdt); this.wash = Math.max(0, this.wash - rdt * 2.5); this.hurtWash = Math.max(0, (this.hurtWash || 0) - rdt * 3);
    this.wipe = Math.max(0, this.wipe - rdt * 2.2);
    d.lt += dt; d.bark = Math.max(0, d.bark - dt * 6); d.hurt = Math.max(0, d.hurt - dt * 4); d.kb = damp(d.kb, 0, F.knockbackDecay, dt); d.dodge = Math.max(0, d.dodge - dt * 2.6);
    d.cheer = Math.max(0, d.cheer - dt); d.howl = Math.max(0, d.howl - dt * 1.2); d.happy = Math.max(0, d.happy - dt); d.zoom = Math.max(0, (d.zoom || 0) - dt * 1.5);
    d.sv += (-d.sq * F.springK - d.sv * F.springDamp) * Math.min(dt, 0.033); d.sq = clamp(d.sq + d.sv * Math.min(dt, 0.033), -0.3, 0.3);
    if (a.foe && (!this.foe || this.foe.ref !== a.foe)) this.on({ type: 'spawn' });
    if (!a.foe && this.foe) this.foe = null;
    const f = this.foe;
    if (f) {
      f.t += dt; f.enter = Math.max(0, f.enter - dt * 3.2); f.hurt = Math.max(0, f.hurt - dt * 5); f.flash -= rdt; f.kb = damp(f.kb, 0, F.knockbackDecay, dt); f.atk = Math.max(0, f.atk - dt * 4);
      f.sv += (-f.sq * F.springK - f.sv * F.springDamp) * Math.min(dt, 0.033); f.sq = clamp(f.sq + f.sv * Math.min(dt, 0.033), -0.3, 0.3);
      const hp = clamp(f.ref.hp / f.ref.max, 0, 1); if (f.lag < hp) f.lag = hp; f.lagT -= dt; if (f.lagT <= 0) f.lag = Math.max(hp, f.lag - dt / F.barLagDrainSec * 0.6);
    }
    if (this.myLag < a.hp) this.myLag = a.hp; this.myLagT -= dt; if (this.myLagT <= 0) this.myLag = Math.max(a.hp, this.myLag - dt);
    const wantRun = this.forceRun ?? (!a.foe && !a.ko && a.mode !== 'rest' && (a.mode === 'hunt' || a.mode === 'tower') && d.cheer <= 0 ? 1 : 0);
    d.run = damp(d.run, wantRun, 8, dt); this.scroll += d.run * dt * 500;
    for (const c of this.corpses) c.t += dt; this.corpses = this.corpses.filter(c => c.t < (c.big ? 1.1 : 0.6));
    for (const p of this.parts) {
      p.t += dt;
      if (p.home && p.t > p.home) { p.vx = damp(p.vx, (this.dogX - p.x) * 6, 10, dt); p.vy = damp(p.vy, (this.groundY - 120 - p.y) * 6, 10, dt); if (Math.abs(p.x - this.dogX) < 30) p.t = p.life; }
      else { p.vy += p.g * dt; const dr = Math.exp(-(p.kind === 'puff' ? 5 : 2.5) * dt); p.vx *= dr; if (p.kind !== 'coin') p.vy *= dr; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 8;
    }
    this.parts = this.parts.filter(p => p.t < p.life);
    for (const n of this.nums) { n.t += rdt; n.y += n.vy * rdt; n.vy *= Math.exp(-4 * rdt); } this.nums = this.nums.filter(n => n.t < n.life);
    for (const e of this.fx) e.t += e.k === 'rebirth' ? rdt : dt; this.fx = this.fx.filter(e => e.t < e.life);
    if (this.banners[0]) { this.banners[0].t += rdt; if (this.banners[0].t > this.banners[0].life) this.banners.shift(); }
    // ambient
    const kind = sceneDef(this.scene).fx, m = this.o.motion;
    for (const p of this.amb) {
      p.p += dt;
      if (kind === 'rain') { p.y += 1300 * p.s * dt * m; p.x -= 200 * dt * m; }
      else if (kind === 'embers') { p.y -= 90 * p.s * dt * m; p.x += Math.sin(p.p * 2) * 30 * dt; }
      else if (kind === 'leaves') { p.y += 60 * p.s * dt * m; p.x += (80 + Math.sin(p.p) * 60) * dt * m; }
      else if (kind === 'mist') p.x += 14 * p.s * dt * m;
      else { p.x += Math.sin(p.p * 0.7) * 18 * dt * m + 8 * dt * m; p.y += Math.cos(p.p * 0.5) * 12 * dt * m; }
      p.x -= d.run * 200 * p.s * dt;
      if (p.y > H + 20) p.y = -20; if (p.y < -30) p.y = H; if (p.x > W + 300) p.x = -300; if (p.x < -320) p.x = W + 280;
    }
    // camera
    const big = f?.major, cineOn = (f && (f.ref.kind === 'fiend' || f.ref.kind === 'raid') && f.t < 2.2) || a.frenzy > 0;
    this.cine = damp(this.cine, cineOn && this.o.motion ? 1 : 0, 5, rdt);
    let tz = big ? 1 : 1.06, tx = 800 + (big ? 50 : 0), ty = 470;
    if (a.frenzy > 0 && m) tz += 0.03;
    if (this.camLock) ({ x: tx, y: ty, z: tz } = { x: 800, y: 450, z: 1, ...this.camLock });
    const k = this.camLock?.snap ? 1e3 : this.camLock?.k || F.cameraK * 0.5;
    this.cam.x = damp(this.cam.x, tx, k, rdt); this.cam.y = damp(this.cam.y, ty, k, rdt); this.cam.z = damp(this.cam.z, tz, k, rdt); this.cam.rot = damp(this.cam.rot, this.camLock?.rot || 0, k, rdt);
  }

  // ------------------------------------------------------------ draw
  // Cover the stage, but push in on tall or narrow stages so fighters stay large.
  baseScale() { return Math.max(this.w / W, this.h / H, Math.min(this.w / 1000, this.h / 600)); }
  toWorld(px, py) { const s = this.vs || 1; return [(px - this.w / 2) / s + this.vx, (py - this.h / 2) / s + this.vy]; }

  draw() {
    const x = this.x, g = this.g; if (!g) return;
    const { w, h } = this;
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    const base = this.baseScale(), z = this.cam.z + (this.o.motion ? this.punch * F.cameraPunch : 0), s = base * z;
    const sh = this.trauma * this.trauma * this.o.shake, sx = (Math.sin(this.t * 61) + Math.sin(this.t * 37.7)) * 0.5 * sh * w * F.shakeMaxPct, sy = (Math.cos(this.t * 53) + Math.sin(this.t * 29.3)) * 0.5 * sh * w * F.shakeMaxPct;
    // keep the view inside the painting, biased toward the ground
    const hw = w / 2 / s, hh = h / 2 / s;
    const cx = clamp(this.cam.x, Math.min(hw, 800), Math.max(W - hw, 800));
    const cy = clamp(this.camLock ? this.cam.y : Math.max(this.cam.y, 850 - hh), Math.min(hh, 450), Math.max(H - hh, 450));
    this.vs = s; this.vx = cx; this.vy = cy;
    x.fillStyle = '#120a14'; x.fillRect(0, 0, w, h);
    x.save(); x.translate(w / 2 + sx, h / 2 + sy); x.rotate(this.cam.rot + sh * 0.02 * Math.sin(this.t * 41) * (F.shakeMaxDeg / 1.4)); x.scale(s, s); x.translate(-cx, -cy);
    this.drawWorld(x, cx);
    x.restore();
    this.drawPost(x);
    if (this.o.hud) this.drawHud(x);
    this.drawBanner(x);
    if (this.overlay) this.overlay(x, w, h, this);
  }

  drawLayers(x, id, cx, alpha = 1) {
    const S = getScene(id, this.q), off = cx - 800, drift = this.o.motion ? Math.sin(this.t * 0.3) * 8 : 0;
    x.globalAlpha = alpha;
    const L = (img, par, pad = 1.06) => { const dw = W * pad, dh = H * pad; x.drawImage(img, 800 - dw / 2 + off * par + drift * (1 - par), 450 - dh / 2 + 10, dw, dh); };
    L(S.far, 0.5); L(S.mid, 0.25);
    if (S.def.live) { x.save(); x.translate(800 + off * 0.25 + drift * 0.75, 460); x.scale(1.06, 1.06); x.translate(-800, -450); S.def.live(x, this.o.motion ? this.t : 1); x.restore(); }
    L(S.near, 0.1);
    x.globalAlpha = 1;
    return S;
  }

  // Title tableau: the bestie strikes a pose while the Tigress watches from the leaves.
  drawHero(x, cx) {
    const H_ = this.hero, t = this.t, gy = this.groundY - (H_.lift || 0), K = H_.k || 1, up = (H_.lift || 0) > 60 ? H_.lift - 30 : 0;
    x.save(); x.translate(0, -up); const S = this.drawLayers(x, this.scene, cx); x.restore();
    if (up) { x.fillStyle = lin(x, 0, 900 - up - 120, 0, 900 - up + 20, 'rgba(20,8,28,0)', '#14081c'); x.fillRect(-200, 900 - up - 120, 2000, 1200); }
    this.drawAmb(x, S.def.fx, false);
    const peek = 0.75 + Math.sin(t * 0.8) * 0.25;
    glow(x, H_.cx, gy - 260, 420, '#ff7a2a', 0.35 * peek);
    x.save(); x.globalAlpha = 0.92; x.translate(H_.cx + Math.sin(t * 0.5) * 12, gy - 70 * K); x.scale(-2.1 * K, 2.1 * K); drawCat(x, C.FIENDS[7].look, { t, hiss: Math.max(0, Math.sin(t * 0.9) - 0.6) * 2.5 }); x.restore();
    x.fillStyle = rad(x, H_.cx, gy - 60, 20, 420 * K, 'rgba(10,20,10,0.6)', 'rgba(10,20,10,0)'); x.fillRect(H_.cx - 500, gy - 500, 1000, 1000);
    glow(x, H_.dx, gy - 160, 330, '#ffcf70', 0.4);
    const hop = H_.hop > 0 ? Math.sin(H_.hop * Math.PI) * 40 : 0;
    x.save(); x.translate(H_.dx, gy + 30 * K - hop); x.scale(1.9 * K, 1.9 * K); drawDog(x, H_.breed, -1, { t, bark: H_.hop > 0 ? 1 : 0, wag: true, tongue: !(H_.hop > 0), tilt: Math.sin(t * 1.3) * 0.04 }); x.restore();
    if (!up) x.drawImage(S.fore, 800 - (W * 1.1) / 2, 450 - (H * 1.1) / 2 + 10, W * 1.1, H * 1.1);
    this.drawAmb(x, S.def.fx, true);
  }

  drawWorld(x, cx) {
    if (this.hero) return this.drawHero(x, cx);
    const g = this.g, a = g.a, d = this.dog, gy = this.groundY;
    if (this.wipe > 0 && this.prev) { this.drawLayers(x, this.prev, cx); }
    const S = this.drawLayers(x, this.scene, cx, this.wipe > 0 && this.prev ? ease(1 - this.wipe) : 1);
    const def = S.def;
    // ground speed streaks while running
    if (d.run > 0.05 && this.o.motion) { x.fillStyle = `rgba(255,240,220,${0.12 * d.run})`; for (let i = 0; i < 14; i++) { const px = W - ((this.scroll * (0.6 + (i % 3) * 0.3) + i * 331) % (W + 200)), py = 700 + ((i * 47) % 170); x.fillRect(px, py, 60 + (i % 4) * 30, 3); } }
    this.drawAmb(x, def.fx, false);
    this.behind?.(x, this);
    if (a.mode === 'raid' || a.mode === 'fiend') { glow(x, this.foeX, gy - 200, 520, a.mode === 'raid' ? '#b04aff' : '#ff3a2a', 0.35 + Math.sin(this.t * 3) * 0.08); }

    // packmates
    const crew = this.crew?.();
    if (crew && !this.hidePack) {
      const inRaid = a.mode === 'raid', room = this.dogX - (cx - this.w / 2 / this.vs), list = [...crew.peers.values()].slice(0, inRaid ? (room < 330 ? 3 : 5) : room < 330 ? 2 : 3);
      list.forEach((p, i) => {
        const fighting = inRaid ? crew.w?.rows.find(r => r.id === p.id)?.j || crew.w?.rows.find(r => r.id === p.id)?.d > 0 || p.m === 'raid' : false;
        const slot = inRaid ? (room < 330 ? [[-150, -80], [60, -150], [260, -170]] : [[-210, -70], [-60, -150], [120, -170], [-300, -160], [250, -190]])[i] : room < 330 ? [[-70, -95], [90, -120]][i] : [[-200, -50], [-40, -120], [-290, -125]][i];
        const px = Math.max(cx - this.w / 2 / this.vs + 70, this.dogX + slot[0] * (inRaid ? this.gap / 260 : 1)), py = gy + slot[1], sc = 0.8 - (-slot[1] - 60) * 0.0025;
        const ph = (this.t * 1.3 + p.t) % 1, lunge = fighting && ph < 0.3 ? Math.sin((ph / 0.3) * Math.PI) * 90 : 0;
        const bub = crew.bubbles.get(p.id);
        x.save(); x.globalAlpha = inRaid ? 0.95 : room < 330 ? 0.6 : 0.85; x.translate(px + lunge, py); x.scale(sc, sc);
        drawDog(x, p.breed, p.set, { t: this.t + p.t, run: d.run, howl: bub && bub.text.startsWith('Aroo') ? 1 : 0, bark: fighting && ph > 0.5 && ph < 0.6 ? 1 : 0, reach: lunge / 120, band: ['#3ac8ff', '#ff5aa0', '#7ae05a', '#b07aff', '#ffd23a'][i], shades: p.set < 0 && i % 2 === 0, noWeapon: !inRaid });
        x.restore();
        if ((this.o.hud && (inRaid ? i < 3 && room >= 330 : room >= 330 && i !== 1)) || this.packNames) { x.font = `700 20px ${FONT.body}`; x.textAlign = 'center'; const tw = x.measureText(p.name).width + 16; rr(x, px - tw / 2, py + 8, tw, 24, 12); x.fillStyle = 'rgba(20,10,30,0.6)'; x.fill(); x.fillStyle = crew.live ? '#9ff0c8' : '#e8dcf0'; x.fillText(p.name, px, py + 26); }
        if (bub) this.bubble(x, px + 30, py - 190 * sc - 20, bub.text, Math.min(1, bub.t * 3));
      });
    }

    // corpses
    for (const c of this.corpses) {
      const u = c.t / (c.big ? 1.1 : 0.6);
      x.save(); x.globalAlpha = 1 - u; x.translate(c.x + ease(u) * (c.big ? 80 : 260), gy - Math.sin(u * Math.PI) * (c.big ? 20 : 160) - u * 40); x.rotate(u * (c.big ? 0.3 : 5)); x.scale(-c.scale * (1 - u * 0.4), c.scale * (1 - u * 0.4));
      this.sprite(x, c.look, { t: 0, ko: true }, Math.max(0, (c.big ? 0.5 : 0.7) - u * 3) * this.o.flash + 0.01, '#ffffff'); x.restore();
    }
    // foe
    const f = this.foe;
    if (f) {
      const r = f.ref, wind = r.wind > 0 ? 1 - r.wind / r.windMax : 0;
      const major = ['boss', 'fiend', 'raid'].includes(r.kind), pop = major ? back(clamp(f.t * 2.5, 0, 1)) : 1;
      const fxp = this.foeX + (major ? 0 : f.enter * f.enter * 500) + f.kb - Math.sin(f.atk * Math.PI) * Math.max(40, this.foeX - this.dogX - (major ? 320 : 260)) * 0.8 + wind * 30;
      if (r.elite || r.kind === 'fiend' || r.kind === 'boss') { x.save(); x.globalAlpha = 0.5 + Math.sin(this.t * 4) * 0.15; ell(x, fxp, gy, 130 * f.scale, 22 * f.scale); x.fillStyle = rad(x, fxp, gy, 5, 130 * f.scale, r.elite ? 'rgba(255,200,60,0.7)' : 'rgba(255,50,80,0.7)', 'rgba(255,50,80,0)'); x.fill(); x.restore(); }
      if (wind > 0) glow(x, fxp, gy - 100 * f.scale, 220 * f.scale, '#ff2a3a', 0.35 + wind * 0.5);
      x.save(); x.translate(fxp + (wind > 0.05 && this.o.motion ? Math.sin(this.t * 70) * 3 * wind : 0), gy + (r.kind === 'raid' ? 20 : 0)); x.scale(-f.scale * pop, f.scale * pop);
      const pose = { t: this.t + f.seed, wind: r.wind > 0 ? 0.4 + wind * 0.6 : 0, atk: f.atk, hurt: f.hurt * 0.6, squash: f.sq * 0.5, hiss: r.enraged ? 0.6 : 0 };
      if (f.flash > 0 && this.o.flash > 0) this.sprite(x, f.look, pose, (f.major ? 0.4 : 0.6) * this.o.flash, '#ffffff'); else if (r.enraged) this.sprite(x, f.look, pose, 0.25, '#ff2020'); else drawCat(x, f.look, pose);
      x.restore();
      if (r.shield > 0) { x.save(); x.globalAlpha = 0.35 + 0.3 * (r.shield / r.shieldMax); ell(x, fxp, gy - 100 * f.scale, 130 * f.scale, 125 * f.scale); x.fillStyle = rad(x, fxp, gy - 100 * f.scale, 60, 130 * f.scale, 'rgba(120,200,255,0)', 'rgba(120,200,255,0.6)'); x.fill(); x.strokeStyle = '#bfe8ff'; x.lineWidth = 4; x.stroke(); x.restore(); }
      if (r.elite && this.o.hud) { x.save(); x.translate(fxp - 50, gy - 215 * f.scale * (f.look.small ? 0.75 : 1) + Math.sin(this.t * 4) * 4); poly(x, [-16, 8, -18, -10, -8, -2, 0, -14, 8, -2, 18, -10, 16, 8]); x.fillStyle = '#ffcf3a'; x.fill(); x.strokeStyle = INK; x.lineWidth = 3; x.stroke(); x.restore(); }
      if (wind > 0) this.telegraph(x, fxp, gy - 120 * f.scale, wind, r);
    }

    // dog
    const lu = d.lt / F.lungeSec, reachD = Math.max(40, this.foeX - this.dogX - (f?.major ? 300 : 250));
    const lunge = lu < 1 ? (lu < 0.3 ? ease(lu / 0.3) : 1 - ease((lu - 0.3) / 0.7)) * reachD * Math.min(1, d.lungeK || 1) : 0;
    const dgx = this.dogX + lunge - d.kb - Math.sin(d.dodge * Math.PI) * 90 + (d.zoom ? Math.sin(d.zoom * Math.PI) * 900 : 0), dgy = gy - Math.sin(d.dodge * Math.PI) * 70 - (lu < 1 ? Math.sin(lu * Math.PI) * 26 : 0);
    const set = this.forceSet ?? wornSet(g), dsc = 1.3 * (this.dogScale || 1);
    if (a.frenzy > 0) { glow(x, dgx, dgy - 120, 300, '#ff4ad0', 0.55 + Math.sin(this.t * 20) * 0.1); if (this.r() < 0.5) this.burst(dgx + (this.r() - 0.5) * 160, dgy - this.r() * 200, 1, ['#ff6ad8', '#ffe14a', '#6ae8ff'], { sp: 80, g: -400, life: 0.5 }); }
    if (a.buffs.howl > 0) glow(x, dgx, dgy - 110, 200, '#ff7a2a', 0.35);
    if (a.buffs.charge) glow(x, dgx, dgy - 110, 220, '#ffe14a', 0.4 + Math.sin(this.t * 15) * 0.15);
    const pose = { t: this.t, run: d.run, bark: d.bark, hurt: d.hurt, squash: d.sq * F.squash * 3, reach: lu < 1 ? 1 - lu : 0, lean: lu < 1 ? 0.1 : -d.hurt * 0.08, cheer: d.cheer > 0 ? 1 : 0, howl: Math.min(1, d.howl * 2), happy: d.happy > 0, wag: d.happy > 0 || d.cheer > 0, ko: a.ko > 0, fierce: !!f && lu < 1.5 };
    if ((lu < 0.5 || d.zoom || (a.frenzy > 0 && lu < 1)) && this.o.motion) for (let i = 1; i <= 3; i++) { x.save(); x.globalAlpha = 0.22 / i; x.translate(dgx - i * 46, dgy); x.scale(dsc, dsc); this.dogSprite(x, g.s.breed, set, pose, 1, a.frenzy > 0 ? '#ff4ad0' : '#ffe0a0'); x.restore(); }
    if (this.dogPose) Object.assign(pose, this.dogPose);
    x.save(); x.translate(dgx, dgy + (this.dogSink || 0)); if (this.hideDog) x.globalAlpha = 0; x.scale(dsc * (a.buffs.puff > 0 ? 1.08 : 1), dsc * (a.buffs.puff > 0 ? 1.08 : 1));
    if (d.hurt > 0.5 && this.o.flash > 0) this.dogSprite(x, g.s.breed, set, pose, 0.45 * this.o.flash * d.hurt, '#ff3040'); else drawDog(x, g.s.breed, set, pose);
    x.restore();
    if (a.buffs.puff > 0) { x.save(); x.globalAlpha = 0.12; ell(x, dgx + 20, dgy - 125, 190, 150); x.fillStyle = rad(x, dgx + 20, dgy - 125, 80, 190, 'rgba(120,200,255,0)', 'rgba(120,200,255,1)'); x.fill(); x.globalAlpha = 0.55; x.beginPath(); x.ellipse(dgx + 20, dgy - 125, 190, 150, 0, -1.0, 0.7); x.strokeStyle = '#8ad8ff'; x.lineWidth = 7; x.lineCap = 'round'; x.stroke(); x.globalAlpha = 0.25; x.lineWidth = 18; x.stroke(); x.restore(); }
    const myBub = crew?.bubbles.get(crew.me); if (myBub) this.bubble(x, dgx + 60, dgy - 300, myBub.text, Math.min(1, myBub.t * 3));

    this.front?.(x, this);
    this.drawFx(x);
    // foreground
    const off = cx - 800; if (!this.noFore) x.drawImage(S.fore, 800 - (W * 1.1) / 2 - off * 0.25, 450 - (H * 1.1) / 2 + 10, W * 1.1, H * 1.1);
    this.drawAmb(x, def.fx, true);
    for (const n of this.nums) {
      const u = n.t / n.life, sc = u < 0.15 ? back(u / 0.15) : 1;
      x.save(); x.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1; x.translate(n.x, n.y); x.scale(sc, sc); x.font = `italic 800 ${n.size * 1.25}px ${FONT.cond}`; x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = 7; x.strokeStyle = 'rgba(25,8,25,0.9)'; x.strokeText(n.text, 0, 0); x.fillStyle = n.col; x.fillText(n.text, 0, 0); x.restore();
    }
  }

  sprite(x, look, pose, amt, col) { this.tinted(x, c => drawCat(c, look, pose), amt, col); }
  dogSprite(x, b, s, pose, amt, col) { this.tinted(x, c => drawDog(c, b, s, pose), amt, col); }
  tinted(x, fn, amt, col) {
    const b = this.bx; b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.globalAlpha = 1; b.clearRect(0, 0, 640, 640);
    b.setTransform(1.4, 0, 0, 1.4, 320, 560); fn(b);
    b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-atop'; b.globalAlpha = clamp(amt, 0, 1); b.fillStyle = col; b.fillRect(0, 0, 640, 640);
    x.drawImage(this.buf, -320 / 1.4, -560 / 1.4, 640 / 1.4, 640 / 1.4);
  }
  bubble(x, cx, cy, text, al) {
    x.save(); x.globalAlpha = al; x.font = `800 24px ${FONT.body}`; x.textAlign = 'center'; const w = x.measureText(text).width + 28;
    rr(x, cx - w / 2, cy - 34, w, 40, 18); x.fillStyle = '#fff8ec'; x.fill(); x.lineWidth = 3; x.strokeStyle = INK; x.stroke(); poly(x, [cx - 8, cy + 4, cx + 8, cy + 4, cx - 4, cy + 18]); x.fillStyle = '#fff8ec'; x.fill();
    x.fillStyle = INK; x.fillText(text, cx, cy - 6); x.restore();
  }
  telegraph(x, cx, cy, u, r) {
    const perfect = r.wind <= T.perfectDodgeMs / 1000, R0 = 70;
    x.save(); x.translate(cx, cy - 40);
    circ(x, 0, 0, R0); x.fillStyle = perfect ? 'rgba(80,255,200,0.35)' : 'rgba(255,40,60,0.25)'; x.fill(); x.lineWidth = 6; x.strokeStyle = perfect ? '#7affd8' : '#ff4a5a'; x.stroke();
    circ(x, 0, 0, R0 + (1 - u) * 150); x.lineWidth = 5; x.strokeStyle = '#fff'; x.stroke();
    x.beginPath(); x.moveTo(0, -44); x.lineTo(40, 28); x.lineTo(-40, 28); x.closePath(); x.fillStyle = perfect ? '#7affd8' : '#ffcf3a'; x.fill(); x.lineWidth = 5; x.strokeStyle = INK; x.lineJoin = 'round'; x.stroke();
    x.fillStyle = INK; x.font = `900 50px ${FONT.body}`; x.textAlign = 'center'; x.fillText('!', 0, 22);
    if (this.o.hud) { const label = perfect ? 'NOW!' : `DODGE${this.dodgeKey ? ' · ' + this.dodgeKey : ''}`; x.font = `italic 800 40px ${FONT.cond}`; x.lineWidth = 7; x.strokeStyle = INK; x.strokeText(label, 0, -R0 - 18); x.fillStyle = perfect ? '#7affd8' : '#fff'; x.fillText(label, 0, -R0 - 18); }
    x.restore();
  }

  drawFx(x) {
    for (const e of this.fx) {
      const u = e.t / e.life;
      x.save();
      switch (e.k) {
        case 'ring': x.globalAlpha = 1 - u; x.globalCompositeOperation = 'lighter'; circ(x, e.x, e.y, e.r * ease(u)); x.lineWidth = e.w * (1 - u) + 1; x.strokeStyle = e.col; x.stroke(); break;
        case 'wave': { x.globalCompositeOperation = 'lighter'; x.strokeStyle = e.col; x.lineCap = 'round'; for (let i = 0; i < 3; i++) { const v = clamp(u * 1.3 - i * 0.18, 0, 1); if (v <= 0) continue; x.globalAlpha = 1 - v * 0.7; x.lineWidth = 9 - i * 2; x.beginPath(); x.arc(e.x + (e.tx - e.x) * v - 30, e.y + (e.ty - e.y) * v, 26 + v * 40, -0.8, 0.8); x.stroke(); } break; }
        case 'star': { x.translate(e.x, e.y); x.rotate(e.rot); x.globalAlpha = 1 - u; const r = e.r * (0.6 + ease(u) * 0.6); x.beginPath(); for (let i = 0; i < 16; i++) { const rr_ = i % 2 ? r * 0.35 : r * (i % 4 ? 0.75 : 1); x.lineTo(Math.cos((i / 16) * TAU) * rr_, Math.sin((i / 16) * TAU) * rr_); } x.closePath(); x.fillStyle = e.col; x.fill(); x.lineWidth = 4; x.strokeStyle = '#ff7a2a'; x.stroke(); break; }
        case 'claw': { x.translate(e.x, e.y); x.rotate(e.rot); x.globalAlpha = 1 - u * u; x.globalCompositeOperation = 'lighter'; for (let i = -1; i <= 1; i++) { const L = e.r * ease(Math.min(1, u * 2.5)); x.beginPath(); x.moveTo(-e.r, i * 26 - 30); x.quadraticCurveTo(0, i * 26 - 10, -e.r + L * 2, i * 26 + 30); x.quadraticCurveTo(0, i * 26 + 6, -e.r, i * 26 - 30); x.fillStyle = e.col; x.fill(); } break; }
        case 'table': { x.translate(e.x - 60 + u * 260, e.y - Math.sin(u * Math.PI * 0.8) * 200); x.rotate(0.6 + u * 7); x.scale(1.3, 1.3); x.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1; x.fillStyle = '#5a3420'; x.fillRect(-7, 0, 14, 80); x.fillRect(-34, 76, 68, 10); poly(x, [-90, -10, 90, -10, 100, 34, -100, 34]); x.fillStyle = '#f0b0b0'; x.fill(); x.strokeStyle = INK; x.lineWidth = 4; x.stroke(); ell(x, 0, -10, 90, 18); x.fillStyle = '#ffe0e0'; x.fill(); x.stroke(); break; }
        case 'loot': {
          const rise = ease(Math.min(1, u * 2.5)), fly = u > 0.7 ? ((u - 0.7) / 0.3) ** 2 : 0, px = e.x + (this.dogX - e.x) * fly, py = e.y - rise * 150 + fly * 130;
          x.globalAlpha = 1 - fly * 0.6; glow(x, px, py, 90, e.col, 0.9);
          if (e.isNew) { x.fillStyle = lin(x, 0, py - 400, 0, py, rgba(e.col, 0), rgba(e.col, 0.5)); x.fillRect(px - 26, py - 400, 52, 400); }
          x.save(); x.translate(px, py); x.rotate(Math.sin(u * 12) * 0.2); const s = back(Math.min(1, u * 4)) * (1 - fly * 0.6); x.scale(s, s); rr(x, -26, -26, 52, 52, 12); x.fillStyle = '#2a1830'; x.fill(); x.lineWidth = 4; x.strokeStyle = lite(e.col, 0.3); x.stroke(); circ(x, 0, 0, 13); x.fillStyle = lite(e.col, 0.2); x.fill(); x.restore();
          if (this.o.numbers || e.isNew) { x.font = `800 ${e.isNew ? 28 : 22}px ${FONT.body}`; x.textAlign = 'center'; x.lineWidth = 6; x.lineJoin = 'round'; x.strokeStyle = INK; x.globalAlpha = 1 - fly; x.strokeText(e.text, px, py + 58); x.fillStyle = lite(e.col, 0.5); x.fillText(e.text, px, py + 58); }
          break;
        }
        case 'rebirth': { x.globalCompositeOperation = 'lighter'; x.globalAlpha = Math.sin(u * Math.PI) * 0.8 * Math.max(0.25, this.o.flash); x.translate(this.dogX, this.groundY - 120); x.rotate(u * 1.5); for (let i = 0; i < 14; i++) { x.rotate(TAU / 14); poly(x, [0, 0, 1400, -90, 1400, 90]); x.fillStyle = i % 2 ? 'rgba(255,210,120,0.35)' : 'rgba(255,120,200,0.25)'; x.fill(); } glow(x, 0, 0, 500, '#fff0c0', 1); break; }
      }
      x.restore();
    }
    for (const p of this.parts) {
      const u = p.t / p.life, s = p.size * (1 - u);
      x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.fillStyle = p.col;
      switch (p.kind) {
        case 'puff': x.globalAlpha = 0.5 * (1 - u); circ(x, p.x, p.y, p.size * (0.6 + u)); x.fill(); break;
        case 'coin': circ(x, p.x, p.y, p.size); x.fillStyle = '#b8702a'; x.fill(); circ(x, p.x - 2, p.y - 2, p.size * 0.6); x.fillStyle = '#f0b050'; x.fill(); break;
        case 'plus': x.globalAlpha = 1 - u; x.fillRect(p.x - s, p.y - s / 3, s * 2, (s * 2) / 3); x.fillRect(p.x - s / 3, p.y - s, (s * 2) / 3, s * 2); break;
        case 'heart': { x.globalAlpha = 1 - u * u; const k = p.size; x.beginPath(); x.moveTo(p.x, p.y + k); x.bezierCurveTo(p.x - k * 1.6, p.y - k * 0.2, p.x - k * 0.6, p.y - k * 1.4, p.x, p.y - k * 0.4); x.bezierCurveTo(p.x + k * 0.6, p.y - k * 1.4, p.x + k * 1.6, p.y - k * 0.2, p.x, p.y + k); x.fill(); break; }
        case 'shard': x.save(); x.translate(p.x, p.y); x.rotate(p.rot); poly(x, [0, -s * 1.5, s, s, -s, s * 0.6]); x.fill(); x.restore(); break;
        default: x.globalCompositeOperation = 'lighter'; x.strokeStyle = p.col; x.lineWidth = s; x.lineCap = 'round'; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); x.stroke();
      }
    }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  }

  drawAmb(x, kind, front) {
    for (let i = front ? 0 : 1; i < this.amb.length; i += front ? 3 : 1) {
      if (!front && i % 3 === 0) continue; const p = this.amb[i];
      switch (kind) {
        case 'rain': x.strokeStyle = 'rgba(200,180,255,0.28)'; x.lineWidth = 1.5 * p.s; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x + 6, p.y - 36 * p.s); x.stroke(); break;
        case 'fireflies': glow(x, p.x, 250 + (p.y % 550), 16 * p.s, '#e8ff80', 0.5 + Math.sin(p.p * 3) * 0.5); break;
        case 'embers': glow(x, p.x, p.y, 10 * p.s, '#ff8a30', 0.9); break;
        case 'dust': x.fillStyle = `rgba(255,240,210,${0.25 + Math.sin(p.p) * 0.2})`; circ(x, p.x, p.y, 2.2 * p.s); x.fill(); break;
        case 'sparkle': glow(x, p.x, p.y % 700, 14 * p.s, '#ffe080', Math.max(0, Math.sin(p.p * 2.5))); break;
        case 'leaves': x.save(); x.translate(p.x, p.y); x.rotate(p.p * 2); ell(x, 0, 0, 9 * p.s, 4 * p.s); x.fillStyle = 'rgba(120,170,60,0.8)'; x.fill(); x.restore(); break;
        case 'mist': if (!front) { x.save(); x.translate(p.x, 560 + (i * 37) % 160); x.scale(1, 0.22); x.fillStyle = rad(x, 0, 0, 10, 320, 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0)'); circ(x, 0, 0, 320); x.fill(); x.restore(); } break;
      }
    }
  }

  drawPost(x) {
    const { w, h } = this, g = this.g, def = sceneDef(this.scene);
    if (!this.vig || this.vigFor !== this.scene) {
      this.vigFor = this.scene; this.vig = mk(w / 2, h / 2); const v = this.vig.getContext('2d'), vw = w / 2, vh = h / 2;
      v.fillStyle = lin(v, 0, 0, vw, vh, rgba(def.grade, 0.16), 'rgba(0,0,0,0)', 'rgba(60,20,90,0.22)'); v.fillRect(0, 0, vw, vh);
      v.save(); v.translate(vw / 2, vh / 2); v.scale(1, vh / vw); v.fillStyle = rad(v, 0, 0, vw * 0.28, vw * 0.72, 'rgba(20,5,25,0)', 'rgba(20,5,25,0.62)'); v.fillRect(-vw, -vw * 2, vw * 2, vw * 4); v.restore();
    }
    x.drawImage(this.vig, 0, 0, w, h);
    if (g.a.frenzy > 0) { const k = g.a.frenzy < T.frenzyWarnSec ? 0.5 + 0.5 * Math.sin(this.t * 20) : 1; x.fillStyle = rad(x, w / 2, h / 2, Math.min(w, h) * 0.35, Math.max(w, h) * 0.7, 'rgba(255,60,200,0)', `rgba(255,60,200,${0.4 * k})`); x.fillRect(0, 0, w, h);
      if (this.o.motion) { x.strokeStyle = 'rgba(255,220,250,0.35)'; x.lineWidth = 2; x.beginPath(); for (let i = 0; i < 26; i++) { const an = (i / 26) * TAU + Math.floor(this.t * 20) * 0.7, r0 = Math.max(w, h) * (0.42 + ((i * 7) % 5) * 0.03); x.moveTo(w / 2 + Math.cos(an) * r0, h / 2 + Math.sin(an) * r0 * 0.7); x.lineTo(w / 2 + Math.cos(an) * r0 * 1.6, h / 2 + Math.sin(an) * r0 * 1.2); } x.stroke(); } }
    const low = g.a.hp < 0.3 && g.a.foe ? 0.25 + Math.sin(this.t * 6) * 0.1 : 0, hw = Math.max(low * (this.o.flash > 0 ? 1 : 0.5), (this.hurtWash || 0) * 0.35 * this.o.flash);
    if (hw > 0) { x.fillStyle = rad(x, w / 2, h / 2, Math.min(w, h) * 0.3, Math.max(w, h) * 0.7, 'rgba(255,0,40,0)', `rgba(255,0,40,${hw})`); x.fillRect(0, 0, w, h); }
    if (this.wash > 0) { x.fillStyle = rgba(this.washCol, this.wash); x.fillRect(0, 0, w, h); }
    if (this.q >= 1 && this.o.grain !== false) { x.save(); x.globalAlpha = 0.045; x.globalCompositeOperation = 'overlay'; this.gp ??= x.createPattern(this.grain, 'repeat'); const o = Math.floor(this.t * 24) % 7; x.translate(-o * 23, -o * 17); x.fillStyle = this.gp; x.fillRect(0, 0, w + 170, h + 170); x.restore(); }
    const bar = (this.letterbox ?? this.cine) * h * 0.075; if (bar > 0.5) { x.fillStyle = '#07040a'; x.fillRect(0, 0, w, bar); x.fillRect(0, h - bar, w, bar); }
  }

  bar(x, X, Y, w, h, v, lag, col, flip) {
    rr(x, X - 3, Y - 3, w + 6, h + 6, (h + 6) / 2); x.fillStyle = 'rgba(18,8,22,0.82)'; x.fill();
    x.save(); rr(x, X, Y, w, h, h / 2); x.clip();
    const seg = (f, c) => { const sw = w * clamp(f, 0, 1); x.fillStyle = c; x.fillRect(flip ? X + w - sw : X, Y, sw, h); };
    x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(X, Y, w, h); seg(lag, '#fff0d8'); seg(v, lin(x, 0, Y, 0, Y + h, lite(col, 0.35), col, mix(col, '#000000', 0.25)));
    x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(X, Y + 2, w, h * 0.25); x.restore();
  }
  label(x, text, X, Y, size, col = '#fff', align = 'left', font = FONT.cond, maxW) {
    x.font = font === FONT.cond ? `italic 800 ${size}px ${font}` : font === FONT.body ? `700 ${size}px ${font}` : `${size}px ${font}`; x.textAlign = align; x.lineJoin = 'round';
    x.lineWidth = Math.max(3, size * 0.2); x.strokeStyle = 'rgba(20,8,24,0.92)'; x.strokeText(text, X, Y, maxW); x.fillStyle = col; x.fillText(text, X, Y, maxW);
  }
  drawHud(x) {
    const g = this.g, a = g.a, { w, h } = this, u = clamp(Math.min(w / 900, h / 420), 0.62, 1.5) * this.o.text, pad = 16 * u + (this.inset?.l || 0), top = 14 * u + this.cine * h * 0.075 + (this.inset?.t || 0);
    const bw = Math.min(w * 0.38, 340 * u), bh = 16 * u, me = g.myStats(), narrow = bw < 230;
    // player
    this.label(x, narrow ? 'BESTIE' : C.BREEDS[g.s.breed].name.toUpperCase(), pad, top + 18 * u, 22 * u, '#fff4dc', 'left', FONT.cond, bw * 0.55);
    this.bar(x, pad, top + 28 * u, bw, bh, a.hp, this.myLag, a.hp < 0.3 ? '#ff4a4a' : '#5ad86a');
    this.label(x, narrow ? fmt(Math.max(0, a.hp) * me.hp) : `${fmt(Math.max(0, a.hp) * me.hp)} HP`, pad + bw, top + 18 * u, 16 * u, '#e8dcc8', 'right', FONT.body);
    let by = top + 28 * u + bh + 20 * u, bx = pad;
    const tag = (t, c) => { x.font = `800 ${13 * u}px ${FONT.body}`; const tw = x.measureText(t).width + 14 * u; rr(x, bx, by - 14 * u, tw, 20 * u, 10 * u); x.fillStyle = 'rgba(18,8,22,0.8)'; x.fill(); x.strokeStyle = c; x.lineWidth = 1.5; x.stroke(); x.fillStyle = c; x.textAlign = 'left'; x.fillText(t, bx + 7 * u, by); bx += tw + 6 * u; };
    tag(a.mode === 'boss' ? `BITE ${fmt(me.atk)}` : `POW ${fmt(me.atk)}`, '#ffb86a'); tag(a.mode === 'boss' ? `GRIT ${fmt(me.def)}` : `TUF ${fmt(me.def)}`, '#8ad0ff');
    if (bw > 200) { if (a.buffs.howl > 0) tag('HOWL+', '#ff8a4a'); if (a.buffs.puff > 0) tag('GUARD+', '#6ac8ff'); if (a.buffs.charge) tag('×3', '#ffe14a'); if (a.buffs.hex > 0) tag('HEXED', '#c08aff'); if (g.ext.howl) tag('CHORUS', '#d8b0ff'); }
    if (a.combo > 2) this.label(x, `${a.combo} BARK COMBO`, pad, by + 34 * u, (22 + Math.min(10, a.combo * 0.5)) * u, '#ffe08a');
    // foe
    const f = this.foe;
    if (f) {
      const r = f.ref, R = w - 16 * u - (this.inset?.r || 0), big = ['boss', 'fiend', 'raid'].includes(r.kind), fw = big ? Math.min(w * 0.42, 420 * u) : bw, v = clamp(r.hp / r.max, 0, 1);
      const pre = r.kind === 'boss' ? `#${r.n} ` : r.elite ? '★ ' : '';
      this.label(x, (pre + r.name).toUpperCase(), R, top + 18 * u, 22 * u, r.elite ? '#ffd860' : big ? '#ff9aa8' : '#fff4dc', 'right', FONT.cond, fw + 40 * u);
      this.bar(x, R - fw, top + 28 * u, fw, big ? bh * 1.3 : bh, v, f.lag, r.kind === 'raid' ? '#b05aff' : '#ff4a5e', true);
      if (r.shield > 0) this.bar(x, R - fw, top + 28 * u + bh * 1.3 + 5, fw, 6 * u, r.shield / r.shieldMax, 0, '#8ad8ff', true);
      const sub = r.kind === 'raid' ? `${Math.ceil(v * 100)}% · ${Math.max(0, Math.ceil((a.raid.end - (this.crew?.()?.now() ?? 0)) / 1000))}s` : `${fmt(Math.max(0, r.hp))} HP${r.lives ? ` · ${'♥'.repeat(r.lives + 1)}` : ''}`;
      this.label(x, sub, R, top + 28 * u + (big ? bh * 1.3 : bh) + (r.shield > 0 ? 30 : 20) * u, 16 * u, '#f0d8d8', 'right', FONT.body);
    } else if (a.mode === 'rest') this.label(x, 'RESTING…', w - pad, top + 22 * u, 24 * u, '#a8e8ff', 'right');
    // location strap
    const loc = a.mode === 'tower' ? `Endless Cat Tree · Floor ${g.s.tower}` : a.mode === 'raid' ? 'The Rift' : a.mode === 'boss' ? `The Invasion · ${C.DIFFS[g.s.diff].name}` : a.mode === 'fiend' ? 'Archfiend Lair' : g.has('hunt') ? C.ZONES[g.s.zone].name : 'Outside the Kennel';
    if (!this.noLoc) this.label(x, loc, pad, h - 16 * u - this.cine * h * 0.075 - (this.inset?.b || 0), 26 * u, '#fff0d0', 'left', FONT.script);
  }
  drawBanner(x) {
    const b = this.banners[0]; if (!b || this.noBanner) return;
    const { w, h } = this, u = clamp(Math.min(w / 900, h / 460), 0.6, 1.6), inU = ease(clamp(b.t / 0.3, 0, 1)), out = clamp((b.life - b.t) / 0.3, 0, 1);
    const y = h * (b.big ? 0.4 : 0.36), bh = (b.sub ? (b.big ? 150 : 118) : 90) * u;
    x.save(); x.globalAlpha = out;
    x.fillStyle = lin(x, 0, 0, w, 0, 'rgba(15,5,20,0)', 'rgba(15,5,20,0.78)', 'rgba(15,5,20,0.78)', 'rgba(15,5,20,0)'); x.fillRect(0, y - (bh / 2) * inU, w, bh * inU);
    x.fillStyle = lin(x, 0, 0, w, 0, rgba(b.col, 0), rgba(b.col, 0.9), rgba(b.col, 0)); x.fillRect(0, y - (bh / 2) * inU, w, 2); x.fillRect(0, y + (bh / 2) * inU - 2, w, 2);
    x.globalAlpha = out * inU; x.translate(w / 2 + (1 - inU) * 60 * (this.o.motion ? 1 : 0), y);
    const ts = (b.big ? 54 : 40) * u;
    this.label(x, b.kicker.toUpperCase(), 0, -bh / 2 + 28 * u, 20 * u, b.col, 'center');
    const sc = this.o.motion ? 1 + (1 - inU) * 0.3 : 1; x.save(); x.scale(sc, sc);
    x.shadowColor = b.col; x.shadowBlur = this.q >= 1 ? 18 : 0; this.label(x, b.title, 0, (b.sub ? 8 : 22) * u, ts, '#fff8ea', 'center', FONT.title, w * 0.9); x.restore();
    if (b.sub) {
      const mw = Math.min(w * 0.92, 760 * u); x.font = `700 ${18 * u}px ${FONT.body}`;
      if (x.measureText(b.sub).width > mw && b.sub.length > 40) { // two lines on narrow stages
        const cut = b.sub.lastIndexOf(' ', Math.ceil(b.sub.length / 2) + 4); const l1 = b.sub.slice(0, cut), l2 = b.sub.slice(cut + 1);
        this.label(x, l1, 0, bh / 2 - 24 * u, 15 * u, '#f0e4d4', 'center', FONT.body, mw); this.label(x, l2, 0, bh / 2 - 7 * u, 15 * u, '#f0e4d4', 'center', FONT.body, mw);
      } else this.label(x, b.sub, 0, bh / 2 - 16 * u, 18 * u, '#f0e4d4', 'center', FONT.body, mw);
    }
    x.restore();
  }
}
