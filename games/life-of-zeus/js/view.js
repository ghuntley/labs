// Camera, world rendering and the mapping from simulation events to spectacle.
import { T } from './tuning.js';
import { clamp, lerp, damp, easeOut, easeIn, easeBack, hash, noise1, rng, TAU, roman, sign } from './util.js';
import { INK, SERIF, SANS, canvas, lin, rad, rgba, mix, dark, light, glow, puff, circle, ellipse, poly, blob, line, limb, star, lightning, keraunos, text, rrect, goldFill } from './paint.js';
import { LOOKS, pose, drawFigure, drawBaby, drawStone, holdOf } from './rig.js';
import * as B from './beasts.js';
import * as P from './props.js';
import { getScene, drawSky, drawLayer, flatLayers } from './scenery.js';
import { Fx } from './fx.js';
import { FORMS, GOD, MANTLES } from './content.js';
import { drawHud } from './hud.js';

const FOE_COL = { imp: '#8a6ac8', shade: '#7a5ab0', harpy: '#c87a7a', hoplite: '#c8a080', slinger: '#c8a080', brute: '#a89aa8', ember: '#ff8a2a', serpent: '#7ab85a', wisp: '#b8a0ff' };

export class View {
  constructor(cv) {
    this.cv = cv; this.c = cv.getContext('2d', { alpha: false });
    this.w = 1280; this.h = 720; this.dpr = 1; this.time = 0;
    this.opts = { shake: 0.8, flash: 1, motion: 1, hud: true, captions: true, text: 1, hints: true, numbers: true };
    this.fx = new Fx(7); this.r = rng(99); this.keys = { strike: 'J', jump: 'SPACE', dash: 'K', smite: 'L', move: 'A / D' };
    this.touch = false; this.inset = { top: 0, bottom: 0, left: 0, right: 0 };
    this.mantle = 0; this.anim = new WeakMap(); this.amb = []; this.flashLog = [];
    this.reset();
  }
  reset() {
    this.fx.clear(); this.trauma = 0; this.flashA = 0; this.flashCol = '#ffffff'; this.fade = 0; this.banner = null; this.camX = null; this.look = 0;
    this.gloom = 0; this.alt = 0; this.kick = 0; this.shown = 0; this.hpGhost = 1; this.hpGhostT = 0; this.hundred = 0; this.boulders = []; this.hearthHit = 0; this.below = 0;
  }
  resize(w, h, dpr) { this.w = w; this.h = h; this.dpr = dpr; this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr); this.vig = null; }
  bind(world) { this.world = world; this.reset(); this.shown = world.me?.score ?? 0; this.fx.r = rng(world.seed + 5); this.r = rng(world.seed + 11); this.time = 0; this.anim = new WeakMap(); }

  lookFor(h) {
    const F = FORMS[h.form];
    if (h.god && h.god !== 'zeus') return LOOKS[h.god];
    const L = LOOKS[F.look]; if (!this.mantle || !L || this.world?.coop) return L;
    const key = F.look + this.mantle; this.looks ??= {};
    return (this.looks[key] ??= { ...L, cape: L.cape && MANTLES[this.mantle].cape });
  }
  colFor(h) { if (!h) return '#6cc8ff'; if (h.kind !== 'hero') return GOD[h.god]?.col ?? '#ffffff'; return !this.world.coop && this.mantle ? MANTLES[this.mantle].bolt : h.col; }

  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  flash(a, col = '#ffffff') {
    // never more than a few full-screen flashes a second
    this.flashLog = this.flashLog.filter(t => this.time - t < 1 && t <= this.time);
    if (this.flashLog.length >= T.maxFlashesPerSec) return;
    this.flashLog.push(this.time); this.flashA = Math.max(this.flashA, a * this.opts.flash); this.flashCol = col;
  }
  showBanner(title, sub = '', o = {}) { this.banner = { title, sub, t: 0, dur: 2.6, col: '#f6cf6a', ...o }; }
  A(o) { let a = this.anim.get(o); if (!a) { a = { ph: 0, run: 0, sq: 0, sqv: 0, face: o.face || 1 }; this.anim.set(o, a); } return a; }

  // ------------------------------------------------------------ events → juice
  on(e) {
    const fx = this.fx, w = this.world, me = w.me, mine = !e.h || e.h === me, col = this.colFor(e.h), { x, y } = e;
    switch (e.type) {
      case 'refuse': if (mine && e.what === 'storm') this.denyT = this.time; break;
      case 'phase':
        if (e.changed) { this.fade = e.scene === 'endcard' || e.scene === 'void' ? 0 : 1; this.camX = null; fx.clear(); this.amb = []; this.boulders = []; this.sceneT = 0; this.snap = true; }
        break;
      case 'jump': this.A(e.h).sqv = 5; fx.dust(x, y, 4); break;
      case 'jump2': this.A(e.h).sqv = 5; fx.ring(x, y, 60, col, 0.3, 6, 0.3); fx.burst(x, y, 8, { col, sp: 200, kind: 'glow', size: 12 }); break;
      case 'land': this.A(e.h).sqv = -clamp(e.v / 120, 2, 8); if (e.v > 500) fx.dust(x, y, 6); break;
      case 'dash': fx.burst(x, y, 12, { col, sp: 500, dir: e.dir > 0 ? Math.PI : 0, spread: 0.4, life: 0.3 }); fx.ring(x, y, 70, col, 0.25, 6); break;
      case 'shoot':
        fx.burst(x, y, e.heavy ? 8 : 3, { col, sp: 420, dir: e.ang, spread: 0.5, life: 0.18, size: 4 });
        fx.add({ x, y, kind: 'glow', col, size: e.heavy ? 70 : 40, life: 0.1 });
        if (e.heavy && mine) this.kick = -sign(Math.cos(e.ang)) * 4;
        break;
      case 'wail':
        fx.ring(x, y, e.r, '#bfe8ff', 0.4, 10); fx.ring(x, y, e.r * 0.7, '#ffffff', 0.3, 5);
        fx.burst(x, y + 20, 8, { col: '#8fd4ff', sp: 380, life: 0.3 }); this.A(e.h).sqv = 6;
        if (this.r() < 0.3) fx.word(x + 30, y + 70, this.r.pick(['WAAH!', 'WAAAH!', 'BWAA!']), '#cfeeff', 24, { life: 0.6 });
        break;
      case 'hit': {
        const big = e.kind === 'heavy' || e.kind === 'smite', ally = e.kind === 'ally';
        const c2 = e.f.kind === 'prayer' ? P.PRAYER[e.f.req][0] : ally ? '#ffe0b0' : col;
        fx.burst(x, y, ally ? 3 : big ? 14 : 6, { col: [c2, '#ffffff'], sp: big ? 700 : 450, dir: e.dir > 0 ? 0 : Math.PI, spread: 1.1, life: 0.25, size: big ? 6 : 4 });
        if (!ally) fx.add({ x, y, kind: 'star', col: '#ffffff', size: big ? 46 : 24, life: 0.1 });
        if (big && mine) { this.shake(e.kind === 'smite' ? 0.25 : 0.12); fx.ring(x, y, 80, c2, 0.25, 7); }
        if (this.opts.numbers && mine && !ally && e.h && e.dmg >= 1 && (big || this.r() < 0.5)) fx.word(x + this.r.range(-20, 20), y + 30, String(Math.round(e.dmg)), e.f.vuln > 1 || e.f.mult > 1 ? '#ffd040' : '#ffffff', big ? 30 : 20, { life: 0.55 });
        break;
      }
      case 'block': fx.burst(x, y, 6, { col: '#d0d0d8', sp: 350, dir: e.dir > 0 ? Math.PI : 0, life: 0.2 }); if (mine && this.r() < 0.25) fx.word(x, y + 40, e.f.boss ? 'Armoured' : 'Blocked', '#c8c8d0', 20, { life: 0.6 }); break;
      case 'arc': fx.bolt(x, y, e.x2, e.y2, { col, w: 3, life: 0.18, branches: 1 }); break;
      case 'kill': {
        if (e.f.objective || e.f.boss) break;
        const fc = FOE_COL[e.kind] || '#ffffff', n = e.f.heavy ? 2 : 1;
        fx.burst(x, y, 18 * n, { col: [fc, '#ffffff', col], sp: 650, life: 0.45, size: 6 });
        fx.burst(x, y, 6 * n, { col: fc, sp: 420, life: 0.8, size: 8, kind: e.kind === 'harpy' ? 'feather' : 'rock', g: e.kind === 'harpy' ? 200 : 1400, drag: 1, up: 250 });
        fx.smoke(x, y, 4 * n, e.kind === 'ember' ? '#6a4a40' : '#3a3048', 36 * n);
        fx.ring(x, y, 110 * n, fc, 0.35, 10); fx.add({ x, y, kind: 'glow', col, size: 130 * n, life: 0.2 });
        if (mine) this.shake(0.16 * n);
        break;
      }
      case 'smite': {
        const c2 = col;
        fx.bolt(x + this.r.range(-80, 80), 1300, x, Math.max(0, y - 40), { col: c2, w: 13, life: 0.45, branches: 5, jag: 0.1 });
        fx.bolt(x + this.r.range(-200, 200), 1200, x, y, { col: c2, w: 5, life: 0.3, branches: 2 });
        fx.bolt(x, y, x, 0, { col: c2, w: 8, life: 0.35, branches: 1 });
        fx.add({ x, y, kind: 'glow', col: c2, size: 380, life: 0.35 }); fx.add({ x, y, kind: 'glow', col: '#ffffff', size: 160, life: 0.18 });
        fx.ring(x, 10, e.r * 1.5, c2, 0.45, 14, 0.25); fx.ring(x, y, e.r, '#ffffff', 0.3, 8);
        fx.burst(x, Math.max(20, y - 30), 30, { col: [c2, '#ffffff'], sp: 1000, life: 0.5, size: 7, dir: Math.PI / 2, spread: 1.5 });
        fx.burst(x, 10, 8, { col: '#3a3040', sp: 500, kind: 'rock', g: 1600, drag: 0.5, up: 300, life: 0.9, size: 8, dir: Math.PI / 2, spread: 1 });
        fx.decal(x, e.r * 0.7);
        if (!e.ghost) { this.shake(mine ? 0.5 : 0.15); if (mine) this.flash(0.22, c2); }
        break;
      }
      case 'blast':
        fx.ring(x, y, e.r, col, 0.4, 18); fx.ring(x, y, e.r * 0.75, '#ffffff', 0.3, 8); fx.add({ x, y, kind: 'glow', col, size: e.r * 1.3, life: 0.3 });
        for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + this.r(); fx.bolt(x, y, x + Math.cos(a) * e.r, y + Math.sin(a) * e.r, { col, w: 4, life: 0.25, branches: 1 }); }
        if (e.kind === 'smite') { this.shake(0.4); this.flash(0.12, col); }
        break;
      case 'hurt':
        if (!mine) { fx.burst(x, y, 8, { col: '#ff6a6a' }); break; }
        this.shake(0.55); this.hurtA = 1; fx.burst(x, y, 20, { col: ['#ffcf40', '#ff5a4a'], sp: 600, life: 0.4, size: 6 }); fx.ring(x, y, 120, '#ff5a4a', 0.35, 10);
        break;
      case 'dodge': fx.ring(x, y, 150, '#aef4ff', 0.4, 8); fx.burst(x, y, 16, { col: '#aef4ff', kind: 'star', sp: 400, size: 12 }); break;
      case 'aegis': fx.ring(x, y, 140, '#ffd860', 0.4, 12); fx.word(x, y + 90, 'Aegis!', '#ffd860', 28); break;
      case 'heal': fx.burst(x, y, 12, { col: '#ff7a9a', kind: 'glow', sp: 160, size: 16, up: 120, life: 0.7 }); break;
      case 'revive': fx.ring(x, y, 260, '#ffe08a', 0.7, 16); fx.burst(x, y, 30, { col: '#ffe08a', kind: 'star', sp: 500, size: 14, life: 0.8 }); fx.bolt(x, 1200, x, y, { col: '#ffd060', w: 8, life: 0.4 }); break;
      case 'down': fx.burst(x, y, 30, { col: ['#ffcf40', col], sp: 700, life: 0.7, size: 7 }); if (mine) { this.shake(0.8); this.flash(0.3, '#ff4a3a'); } break;
      case 'score':
        if (!mine || !this.opts.hud) break;
        if (e.label) fx.word(x, y, `${e.label}  +${e.v}`, '#ffe08a', 28, { life: 1.3 });
        else if (e.v >= 100) fx.word(x, y, `+${e.v}`, '#f6d68a', 22, { life: 0.8 });
        break;
      case 'mult': if (mine && this.opts.hud) { this.multPop = 1; } break;
      case 'pickup': {
        const pc = { honey: '#ffb020', ambrosia: '#fff0b0', nectar: '#ff5a7a', charge: '#58b8ff', glory: '#ffd040', ember: '#ff9a50', memory: '#ffe080' }[e.kind] || '#ffffff';
        fx.burst(x, y, 8, { col: pc, kind: 'star', sp: 220, size: 10, life: 0.4 }); fx.ring(x, y, 46, pc, 0.25, 5); break;
      }
      case 'strike': this.hazardFx(e); break;
      case 'orbEnd': fx.burst(x, 8, 6, { col: e.kind === 'venom' ? '#b8e040' : e.kind === 'fire' ? '#ff8a2a' : '#c8b8a8', sp: 260, dir: Math.PI / 2, spread: 1.2, life: 0.3 }); break;
      case 'burst': fx.burst(x, y, 26, { col: ['#ff8a2a', '#ffd060'], sp: 700, life: 0.5, size: 8 }); fx.ring(x, y, 150, '#ff8a2a', 0.35, 14); fx.smoke(x, y, 6, '#4a3a40', 50); this.shake(0.3); break;
      case 'crash': fx.burst(x, y, 16, { col: '#6a5a60', kind: 'rock', sp: 600, g: 1500, drag: 0.5, size: 10, life: 0.9 }); fx.smoke(x, y, 8, '#6a5a60', 60); this.shake(0.5); break;
      case 'exposed': fx.word(x, Math.min(y + 80, 560), 'Exposed!', '#ffd040', 36, { life: 1.3, serif: true }); fx.ring(x, y, 200, '#ffd040', 0.5, 10); break;
      case 'rage': this.shake(0.7); this.flash(0.25, '#ff3a2a'); fx.ring(x, y, 600, '#ff4a3a', 0.8, 20); break;
      case 'reap': this.shake(0.35); break;
      case 'blink': fx.burst(x, y, 20, { col: ['#d8c8ff', '#ffe08a'], kind: 'star', sp: 300, size: 12, life: 0.5 }); break;
      case 'bossIn': this.showBanner(e.name, e.title, { dur: 3, boss: true, col: '#ff8a6a' }); this.shake(0.5); break;
      case 'bossDown':
        this.shake(1); this.flash(0.6, '#fff4d8');
        for (let i = 0; i < 4; i++) fx.ring(x, y, 300 + i * 220, i % 2 ? '#ffffff' : '#ffd060', 0.6 + i * 0.25, 22);
        fx.burst(x, y, 80, { col: ['#ffd060', '#ffffff', '#ff8a4a'], sp: 1300, life: 1.1, size: 9, drag: 2.5 });
        fx.burst(x, y, 30, { col: '#ffe9a0', kind: 'star', sp: 700, size: 20, life: 1.4, drag: 2 });
        for (let i = 0; i < 6; i++) fx.bolt(x + this.r.range(-500, 500), 1300, x, y, { w: 8, life: 0.5 + i * 0.1, col: '#ffd060' });
        this.showBanner(`${e.f.D.name} falls`, e.kind === 'atropos' ? 'But fate is patient' : 'Victory', { dur: 2.6 });
        break;
      // story beats
      case 'kindle': this.shake(0.15 * e.n); fx.ring(x, y, 150 + e.n * 200, '#8fd4ff', 0.6 + e.n * 0.2, 10); fx.burst(x, y, 20 * e.n, { col: ['#8fd4ff', '#ffffff', '#ffe08a'], sp: 400 + e.n * 250, life: 0.9, drag: 2.5 }); for (let i = 0; i < e.n * 3; i++) { const a = this.r() * TAU, L = 200 + e.n * 150; fx.bolt(x, y, x + Math.cos(a) * L, y + Math.sin(a) * L, { w: 4, life: 0.35 }); } if (e.n === e.of) this.flash(0.5, '#cfeaff'); break;
      case 'born': this.fade = 1; this.fadeCol = '#fff6e0'; break;
      case 'escaped': fx.burst(x, y, 14, { col: '#ffe08a', kind: 'star', sp: 300, size: 12 }); break;
      case 'gulp': this.shake(0.5); fx.word(x, 300, 'GULP!', '#ffcf8a', 60, { serif: true, life: 1.4 }); break;
      case 'swallow': this.shake(0.4); break;
      case 'stoneIn': fx.burst(x, y, 16, { col: '#ffffff', kind: 'star', sp: 300, size: 12 }); fx.ring(x, y, 120, '#ffe08a', 0.5); break;
      case 'grow': fx.ring(x, y + 60, 260, '#ffe08a', 0.7, 16); fx.burst(x, y + 60, 40, { col: ['#ffe08a', '#ffffff', '#8fd4ff'], kind: 'star', sp: 600, size: 16, life: 1 }); fx.add({ x, y: y + 60, kind: 'glow', col: '#fff0c0', size: 300, life: 0.6 }); this.flash(0.3, '#fff0c0'); this.A(e.h).sqv = 9; break;
      case 'combDrop': fx.burst(x, y, 10, { col: '#ffb020', kind: 'drop', sp: 250, g: 900, drag: 1, size: 6, life: 0.6 }); break;
      case 'clash': for (const cx of [110, 1490]) fx.burst(cx, 110, 5, { col: '#ffd890', sp: 300, life: 0.25, size: 4 }); break;
      case 'masked': fx.ring(x, y, 120, '#ffe08a', 0.4, 6); break;
      case 'unseen': fx.burst(x, y, 16, { col: '#8af0a0', kind: 'star', sp: 300, size: 12 }); break;
      case 'gazeWarn': this.shake(0.2); break;
      case 'herb': case 'brew': case 'rally': case 'unchain': case 'lot': case 'served': {
        const c2 = e.type === 'brew' ? '#7ae08a' : e.type === 'unchain' ? '#ff9a4a' : e.god ? GOD[e.god].col : '#ffe08a';
        fx.ring(x, y, 180, c2, 0.5, 12); fx.burst(x, y, 26, { col: [c2, '#ffffff'], kind: 'star', sp: 500, size: 14, life: 0.7 });
        if (e.type === 'unchain') { fx.burst(x, y, 16, { col: '#8a8090', kind: 'rock', sp: 600, g: 1500, drag: 0.5, size: 10, life: 1 }); this.shake(0.45); }
        if (e.type === 'rally' || e.type === 'lot') fx.bolt(x, 1200, x, y, { col: c2, w: 7, life: 0.4 });
        break;
      }
      case 'spew': fx.burst(x, y, 30, { col: ['#a8d060', '#e0f0a0', '#7a9a40'], kind: 'drop', sp: 600, g: 1200, drag: 1, size: 10, life: 0.9, dir: Math.PI * 0.8, spread: 0.8 }); this.shake(0.4); this.heave = 1; break;
      case 'rumble': this.shake(0.7); this.heave = 1; break;
      case 'exitOpen': fx.burst(x, y, 24, { col: '#ffe08a', kind: 'star', sp: 400, size: 14, life: 0.8 }); break;
      case 'ascend':
        this.shake(1); this.flash(0.7, '#cfeaff');
        for (let i = 0; i < 8; i++) fx.bolt(x + (i - 3.5) * 220, 1300, x, y, { w: 10, life: 0.6 + i * 0.12, branches: 4 });
        for (let i = 0; i < 3; i++) fx.ring(x, y, 400 + i * 300, '#8fd4ff', 0.8 + i * 0.3, 20);
        fx.burst(x, y, 70, { col: ['#8fd4ff', '#ffffff'], sp: 1200, life: 1, size: 8, drag: 2 });
        this.showBanner('Keraunos', 'The thunderbolt is yours', { dur: 3, col: '#8fd4ff' });
        break;
      case 'rampage': this.showBanner('Unleashed', 'Smite without limit', { dur: 2.2, col: '#8fd4ff' }); break;
      case 'year': this.yearPop = 1; break;
      case 'hundred': this.hundred = 1; break;
      case 'boulder': this.boulders.push({ x, y, t: 0 }); break;
      case 'answered': {
        const [c2] = P.PRAYER[e.req]; fx.ring(x, y, 160, c2, 0.5, 12); fx.burst(x, y, 24, { col: [c2, '#ffffff'], kind: 'star', sp: 450, size: 14, life: 0.7 });
        if (e.req === 'hubris') { fx.bolt(x, y, x, -230, { w: 12, life: 0.5, col: '#ffd060', branches: 4 }); fx.burst(x, -230, 30, { col: ['#ffb040', '#ffffff'], sp: 700, dir: Math.PI / 2, spread: 1.4 }); this.shake(0.45); this.flash(0.15, '#ffe0a0'); }
        else fx.burst(x, -240, 20, { col: c2, kind: 'glow', sp: 200, size: 18, up: 100, life: 0.9 });
        break;
      }
      case 'unanswered': fx.smoke(x, y, 5, '#8a8494', 30); break;
      case 'snip': this.shake(0.6); fx.burst(x, y, 40, { col: ['#ffe08a', '#ffffff'], sp: 800, life: 0.9, drag: 2 }); fx.word(x, y + 120, 'snip.', '#ffffff', 44, { serif: true, life: 1.4 }); break;
      case 'crack': this.shake(0.3 + e.n * 0.2); break;
      case 'shatterEnd': this.shake(1); this.flash(0.6, '#cfeaff'); break;
      case 'era': this.showBanner(e.name, e.year, { dur: 3, small: true }); break;
            case 'clear': if (w.chapter !== 5) { fx.burst(me.x, me.y + 80, 50, { col: ['#ffe08a', '#ffffff', '#8fd4ff'], kind: 'star', sp: 700, size: 16, life: 1.2, drag: 2 }); } break;
      // co-op
      case 'concord': if (e.h === me || this.r() < 0.3) { fx.word(x, y + 70, 'Concord!', '#fff0a0', e.h === me ? 28 : 20, { life: 0.9, serif: true }); } if (e.A && e.B) { fx.bolt(e.A.x, e.A.y + 90, x, y, { col: e.A.col, w: 3, life: 0.25, branches: 0 }); fx.bolt(e.B.x, e.B.y + 90, x, y, { col: e.B.col, w: 3, life: 0.25, branches: 0 }); } break;
      case 'wrath': this.shake(0.8); this.flash(0.4, '#ffe0a0'); this.showBanner('Wrath of Olympus', 'The pantheon strikes as one', { dur: 2.2 }); for (let i = 0; i < 9; i++) fx.bolt(100 + i * 175, 1300, 100 + i * 175 + this.r.range(-60, 60), 0, { w: 9, life: 0.5 + (i % 3) * 0.15, col: ['#ffd060', '#8fd4ff', '#ff9ad0'][i % 3] }); break;
      case 'breach': this.hearthHit = 1; fx.burst(x, y + 40, 20, { col: ['#ff5a3a', '#ffb040'], sp: 500 }); fx.word(x, y + 150, `-${e.n}`, '#ff7a6a', 30); this.shake(0.25); break;
      case 'wave': this.showBanner(`Wave ${roman(e.n)}`, e.n === e.of ? 'Hold the Hearth. Something vast approaches' : 'Defend the Hearth of Olympus', { dur: 2.4 }); break;
      case 'peerIn': fx.ring(x, y + 70, 160, e.h.col, 0.6, 10); break;
    }
  }

  hazardFx(e) {
    const fx = this.fx, z = e.z, x = z.x;
    switch (z.kind) {
      case 'rock': case 'goblet':
        fx.burst(x, 20, 14, { col: z.kind === 'goblet' ? ['#e0b040', '#a3202e'] : ['#6a5a60', '#8a7a78'], kind: 'rock', sp: 600, g: 1600, drag: 0.5, up: 200, size: 11, life: 0.9, dir: Math.PI / 2, spread: 1.3 });
        fx.dust(x, 0, 10, '#a89890', 300); fx.ring(x, 8, 150, '#ffb080', 0.35, 10, 0.25); this.shake(0.3); break;
      case 'slam': case 'fist': case 'grab':
        fx.dust(x, 0, 14, '#b8a8a0', 420); fx.ring(x, 8, z.w, '#ffcf90', 0.4, 12, 0.22);
        fx.burst(x, 10, 10, { col: '#6a5a60', kind: 'rock', sp: 500, g: 1600, drag: 0.5, up: 200, size: 9, life: 0.8, dir: Math.PI / 2, spread: 1.2 }); this.shake(z.kind === 'slam' ? 0.3 : 0.45); break;
      case 'sting': case 'spit': fx.burst(x, 20, 18, { col: ['#c8f040', '#7ab020'], kind: 'drop', sp: 550, g: 1300, drag: 1, size: 8, life: 0.6, dir: Math.PI / 2, spread: 1.2 }); fx.ring(x, 8, 120, '#c8f040', 0.3, 10, 0.25); this.shake(0.18); break;
      case 'flame': fx.burst(x, 40, 12, { col: ['#ff7a2a', '#ffd060'], sp: 700, dir: Math.PI / 2, spread: 0.4, life: 0.6, size: 8 }); this.shake(0.12); break;
      case 'bite': fx.burst(z.x2, z.y2, 16, { col: ['#ff7a2a', '#ffffff'], sp: 600 }); fx.smoke(z.x2, z.y2, 4, '#5a4040', 50); this.shake(0.3); break;
      case 'cut': { for (let i = 0; i < 10; i++) { const u = this.r(), px = lerp(z.x, z.x2, u), py = lerp(z.y, z.y2, u); if (px > -50 && px < this.world.W + 50 && py > -20 && py < 900) fx.burst(px, py, 3, { col: ['#ffffff', '#e0c8ff'], sp: 400, life: 0.35 }); } this.shake(0.2); break; }
    }
  }

  // ------------------------------------------------------------ per-frame
  update(dt) {
    const w = this.world; if (!w) return;
    this.time += dt;
    this.fx.update(dt);
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerSec * dt);
    this.flashA = Math.max(0, this.flashA - dt * 2.5); this.hurtA = Math.max(0, (this.hurtA || 0) - dt * 2.5);
    this.fade = Math.max(0, this.fade - dt * (this.fadeCol ? 1.2 : 2.8)); if (!this.fade) this.fadeCol = null;
    this.kick = damp(this.kick, 0, 18, dt);
    for (const k of ['multPop', 'yearPop', 'heave', 'hearthHit']) this[k] = Math.max(0, (this[k] || 0) - dt * 2.5);
    this.hundred = Math.max(0, this.hundred - dt * 0.5);
    if (this.banner) { this.banner.t += dt; if (this.banner.t > this.banner.dur) this.banner = null; }
    for (const b of this.boulders) { b.t += dt; if (b.t >= 0.25 && !b.hit) { b.hit = true; this.fx.burst(b.x, 20, 14, { col: '#7a6a68', kind: 'rock', sp: 600, g: 1600, drag: 0.5, up: 200, size: 12, life: 0.8, dir: Math.PI / 2, spread: 1.3 }); this.fx.dust(b.x, 0, 10, '#c8a890', 350); this.shake(0.25); } }
    this.boulders = this.boulders.filter(b => b.t < 0.6);
    const v = w.vars;
    const gT = v.gloom ?? (v.storm ? 0.55 : 0), aT = v.dawn ? 1 : v.age ?? 0, bT = v.sites ? 1 : 0;
    if (this.snap) { this.gloom = gT; this.alt = aT; this.below = bT; this.snap = false; }
    this.gloom = damp(this.gloom, gT, 1.5, dt); this.alt = damp(this.alt, aT, 1.2, dt); this.below = damp(this.below, bT, 3, dt);

    for (const h of w.heroes) {
      const a = this.A(h), sp = Math.abs(h.vx);
      a.run = damp(a.run, h.ground ? clamp(sp / 300, 0, 1) : a.run * 0.9, 14, dt); a.ph += dt * (4 + sp / 38);
      a.sqv += (-a.sq * 260 - a.sqv * 16) * dt; a.sq = clamp(a.sq + a.sqv * dt, -0.3, 0.3);
      if (h.dashT > 0 && this.r() < 0.8) this.fx.ghosts.push({ h, x: h.x, y: h.y, face: h.face, t: 0, life: 0.22, form: h.form });
      if ((h.rampage > 0 || (h.storm >= T.stormMax && w.canSmite(h))) && this.r() < (h.rampage > 0 ? 0.5 : 0.12)) this.fx.add({ x: h.x + this.r.range(-30, 30), y: h.y + this.r.range(0, 130), vy: 120, kind: 'mote', col: this.colFor(h), size: 3, life: 0.6 });
    }
    for (const o of [...w.allies, ...w.foes]) { const a = this.A(o), sp = Math.abs(o.vx || 0); a.run = damp(a.run, clamp(sp / 200, 0, 1), 10, dt); a.ph += dt * (3 + sp / 26); }
    if (w.ghosts) { for (const g of w.ghosts) { g.t += dt; g.x += g.vx * dt; g.y += g.vy * dt; if (w.foes.some(f => !f.dead && !f.inert && w.hitTest(f, g.x, g.y, 10))) { g.t = 9; this.fx.burst(g.x, g.y, 4, { col: g.col, sp: 300, life: 0.2 }); } } w.ghosts = w.ghosts.filter(g => g.t < 0.5); }
    const me = w.me; if (me) this.shown = Math.abs(me.score - this.shown) < 2 ? me.score : damp(this.shown, me.score, 10, dt);
    this.stepAmb(dt);
    this.camera(dt);
  }

  stepAmb(dt) {
    const s = this.world.scene && getScene(this.world.scene); if (!s?.amb || !this.opts.motion) { this.amb.length = 0; return; }
    const n = Math.round(46 * this.fx.budget);
    while (this.amb.length < n) this.amb.push({ x: this.r(), y: this.r(), s: 0.5 + this.r(), p: this.r() * 9 });
    for (const m of this.amb) {
      m.p += dt;
      if (s.amb === 'embers') { m.y -= dt * 0.07 * m.s; m.x += Math.sin(m.p) * 0.0004; }
      else if (s.amb === 'ash') { m.y += dt * 0.03 * m.s; m.x += dt * 0.03 * m.s; }
      else { m.x += Math.sin(m.p * 0.7) * 0.0003; m.y += Math.cos(m.p * 0.5) * 0.0003 - dt * 0.004; }
      if (m.y < 0) m.y += 1; if (m.y > 1) m.y -= 1; if (m.x > 1) m.x -= 1; if (m.x < 0) m.x += 1;
    }
  }

  camera(dt) {
    const w = this.world, me = w.me; if (!me) return;
    const W = this.w, H = this.h, aspect = W / H;
    // Fit the whole arena on wide screens; follow more closely on tall ones.
    const wide = aspect >= 1.25, big = (w.boss && w.boss.kind !== 'kampe' && w.boss.kind !== 'atropos') || w.coop || w.vars.gaze || ['swap', 'spark', 'chains', 'herbs'].includes(w.dir?.phase.id);
    const want = big ? 1 : 0; this.wideK = this.camX == null ? want : damp(this.wideK ?? want, want, 2, dt);
    const visW = wide ? lerp(1340, 1600, Math.max(this.wideK, this.below)) : lerp(720, 1200, clamp((aspect - 0.46) / 0.8, 0, 1)) * (1 + this.wideK * 0.15);
    let z = W / visW;
    const minH = wide ? lerp(760, 880, Math.max(this.wideK, this.below)) : 900;
    if (H / z < minH) z = H / minH;
    const vw = W / z;
    this.look = damp(this.look, me.face * T.camLookAheadU * (vw < w.W ? 1 : 0), T.camLookK, dt);
    let tx = me.x + this.look * 0.8;
    const focus = w.boss && !w.boss.dead ? w.boss : null;
    if (focus && vw < w.W) tx = lerp(tx, focus.x, 0.25);
    if (w.mark && vw < w.W && Math.abs(w.mark.x - me.x) < 700) tx = lerp(tx, w.mark.x, 0.25);
    if (w.scene === 'void' || w.scene === 'endcard') tx = w.W / 2;
    tx = vw >= w.W ? w.W / 2 : clamp(tx, vw / 2 - 20, w.W - vw / 2 + 20);
    // keep the hero on screen regardless
    if (vw < w.W) tx = clamp(tx, me.x - vw * 0.38, me.x + vw * 0.38);
    const floorK = wide ? lerp(0.84, 0.66, this.below) : lerp(this.touch ? 0.7 : 0.78, this.touch ? 0.56 : 0.62, this.below);
    const liftT = clamp((me.y - 280) * 0.5, 0, 220) * (this.below > 0.5 ? 0.3 : 1);
    if (this.camX == null) { this.camX = tx; this.lift = liftT; }
    this.camX = damp(this.camX, tx, T.camFollowK, dt); this.lift = damp(this.lift ?? 0, liftT, 4, dt);
    this.view = { x: this.camX, y: H * floorK + this.lift * z, z, W: w.W, lift: -this.lift * z };
  }

  // ------------------------------------------------------------ draw
  draw(alpha = 1) {
    const c = this.c, w = this.world, W = this.w, H = this.h;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    if (!w) { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); return; }
    if (!this.view || this.camX == null) this.camera(0);
    this.alpha = alpha;
    let cam = { ...this.view };
    if (this.cam) { const o = this.cam; cam.z *= o.zoom || 1; if (o.x != null) cam.x = o.x; if (o.follow) { cam.x = lerp(cam.x, w.me.x + (o.dx || 0), o.follow); } cam.x += o.ox || 0; cam.y = (o.fy != null ? H * o.fy : cam.y) + (o.oy || 0); if (o.lockY != null) cam.y = H / 2 + o.lockY * cam.z; }
    const tr = this.trauma * this.trauma * this.opts.shake;
    const sx = noise1(this.time * 28) * T.shakeMaxU * tr * 1.6 + this.kick * this.opts.shake, sy = noise1(this.time * 28 + 50) * T.shakeMaxU * tr * 1.6;
    cam.x -= sx / cam.z; cam.y += sy; this.cur = cam;

    if (w.scene === 'endcard') { this.drawEndcard(c, cam); this.drawOverlay(c); return; }
    const s = getScene(w.scene);
    c.save();
    if (tr > 0.001) { c.translate(W / 2, H / 2); c.rotate((noise1(this.time * 20 + 9) * T.shakeMaxDeg * tr * Math.PI) / 180); c.scale(1.03, 1.03); c.translate(-W / 2, -H / 2); }
    const alt = s.dawn && this.alt > 0 ? s.dawn : s.storm, ak = s.dawn ? this.alt : this.gloom;
    const bg = { ...cam, bgDy: this.below * 60 * cam.z, clipY: s.floorL && this.below < 0.5 && s.floor.style !== 'cloud' ? cam.y + 4 : null };
    const tintOf = k => mix('#ffffff', w.scene === 'war' ? '#b08aa8' : '#8a4a50', k);
    if (this.low && s.layers.length) drawLayer(c, flatLayers(s, alt, ak, s.storm && this.gloom > 0.06 ? tintOf(Math.round(this.gloom * 8) / 8) : ''), bg, W, H);
    else drawSky(c, s, W, H, cam.y, alt, ak);
    if (!this.low) s.layers.forEach((L, i) => {
      drawLayer(c, L, bg, W, H);
      if (i === 0 && this.gloom > 0.01 && s.storm) this.drawStormSky(c, cam);
      if (i >= 1 && this.gloom > 0.01 && s.storm) { c.globalCompositeOperation = 'multiply'; c.fillStyle = tintOf(this.gloom); c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; }
      if (i === 0 && s.dawn && this.alt > 0.01) { c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(255,170,90,${this.alt * 0.18})`; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; }
    });
    if (this.gloom > 0.01 && s.storm) { c.fillStyle = `rgba(40,6,16,${this.gloom * 0.25})`; c.fillRect(0, 0, W, H); }
    if (w.scene === 'dusk') { c.fillStyle = `rgba(10,8,30,${this.alt * 0.45})`; c.fillRect(0, 0, W, H); }

    const world = () => c.setTransform(this.dpr * cam.z, 0, 0, this.dpr * cam.z, this.dpr * (W / 2 - cam.x * cam.z), this.dpr * cam.y);
    c.restore();
    c.save(); world();
    this.drawBackdrop(c, w, s);
    c.restore();

    if (this.below > 0.5) { c.save(); world(); P.drawBelow(c, w, this.time, this.gloom, w.vars.sites); this.drawCloudFloor(c, w); c.restore(); }
    else if (s.floorL) {
      drawLayer(c, s.floorL, cam, W, H);
      const bottom = cam.y + 400 * cam.z;
      if (bottom < H) { c.fillStyle = lin(c, 0, cam.y + 120 * cam.z, 0, bottom, [rgba(s.floor.deep, 0), s.floor.deep]); c.fillRect(0, cam.y + 120 * cam.z, W, H); }
      if (this.gloom > 0.01) { c.fillStyle = `rgba(40,6,16,${this.gloom * 0.35})`; c.fillRect(0, cam.y, W, H - cam.y); }
    }
    c.save(); world();
    this.drawWorld(c, w, s);
    c.restore();

    // ambient motes
    if (this.amb.length) { c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = s.ambCol; for (const m of this.amb) { c.globalAlpha = (0.25 + 0.5 * Math.sin(m.p * 1.3) ** 2) * (s.amb === 'ash' ? 0.6 : 1); const r = (s.amb === 'fireflies' ? 2.6 : 1.8) * m.s * Math.max(0.8, cam.z); c.beginPath(); c.arc(m.x * W, m.y * H, r, 0, TAU); c.fill(); } c.restore(); }
    this.drawOverlay(c);
  }

  drawOverlay(c) {
    const W = this.w, H = this.h, w = this.world;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (!this.vig) { this.vig = canvas(256, 256); const g = this.vig.getContext('2d'); g.fillStyle = rad(g, 128, 128, 60, 182, ['rgba(10,4,16,0)', 'rgba(10,4,16,0.55)']); g.fillRect(0, 0, 256, 256); }
    if (!this.low) c.drawImage(this.vig, 0, 0, W, H);
    const me = w.me;
    const low = me && !me.down && me.hp <= 2 && me.maxHp > 2 && !w.over ? 0.25 + Math.sin(this.time * 5) * 0.1 : 0;
    const red = Math.max(low, (this.hurtA || 0) * 0.6 * Math.max(0.3, this.opts.flash));
    if (red > 0.01) { c.fillStyle = rad(c, W / 2, H / 2, Math.min(W, H) * 0.35, Math.max(W, H) * 0.7, ['rgba(255,30,30,0)', `rgba(220,20,30,${red})`]); c.fillRect(0, 0, W, H); }
    if (me?.rampage > 0) { c.fillStyle = rad(c, W / 2, H / 2, Math.min(W, H) * 0.4, Math.max(W, H) * 0.7, ['rgba(60,160,255,0)', `rgba(60,160,255,${me.rampage < 3 ? 0.15 + 0.15 * Math.sin(this.time * 12) : 0.3})`]); c.fillRect(0, 0, W, H); }
    if (this.flashA > 0.005) { c.globalAlpha = Math.min(0.8, this.flashA); c.fillStyle = this.flashCol; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    // closing fades
    const v = w.vars;
    if (w.dir?.phase.id === 'cut' && v.cutT > 2.9) { c.fillStyle = `rgba(0,0,0,${clamp((v.cutT - 2.9) / 1.1, 0, 1)})`; c.fillRect(0, 0, W, H); }
    if (w.scene === 'void' && v.mash >= 3) { c.fillStyle = `rgba(255,246,224,${clamp((w.t - v.mashT) / 1.0, 0, 1) * (0.4 + 0.6 * this.opts.flash)})`; c.fillRect(0, 0, W, H); }
    if (v.closed) { const u = clamp((w.t - v.closed - 2.2) / 2.6, 0, 1); if (u > 0) { c.fillStyle = `rgba(4,3,12,${u})`; c.fillRect(0, 0, W, H); glow(c, W / 2, H / 2, 60 + Math.sin(this.time * 5) * 8, '#8fd4ff', u); circle(c, W / 2, H / 2, 5 * u, '#fff'); } }
    if (this.fade > 0) { c.globalAlpha = this.fade * (this.fadeCol ? 0.4 + 0.6 * this.opts.flash : 1); c.fillStyle = this.fadeCol || '#07040c'; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    if (this.opts.hud || this.opts.captionsOnly) drawHud(this, c);
    if (this.overlay) { c.save(); this.overlay(c, W, H, this); c.restore(); }
  }

  drawStormSky(c, cam) {
    const k = Math.floor(this.time * 1.3), u = (this.time * 1.3) % 1;
    if (hash(k) < 0.5 && u < 0.25 && this.opts.flash > 0) { const x = hash(k + 7) * this.w; lightning(c, x, -10, x + (hash(k + 3) - 0.5) * 300, cam.y - 150 * cam.z, { seed: k, w: 3, col: '#ff9a7a', a: (1 - u * 4) * this.gloom * this.opts.flash, branches: 3 }); }
  }
  drawCloudFloor(c, w) {
    const g = this.gloom, a = mix('#ffffff', '#8a6a78', g), b = mix('#c4d0ee', '#4a3040', g);
    for (let x = -600; x < w.W + 600; x += 60) circle(c, x, 34 + Math.sin(x + this.time) * 3, 34, b);
    c.fillStyle = a; c.fillRect(-600, 0, w.W + 1200, 26);
    for (let x = -600; x < w.W + 600; x += 50) circle(c, x + 20, 20, 22 + hash(x) * 8, a);
    c.fillStyle = mix('#e8c060', '#a06050', g); c.fillRect(-600, -2, w.W + 1200, 4);
  }

  ip(o) { return this.alpha >= 1 || o.px == null ? [o.x, o.y] : [lerp(o.px, o.x, this.alpha), lerp(o.py, o.y, this.alpha)]; }

  // Things that stand between the painted layers and the floor.
  drawBackdrop(c, w, s) {
    const t = this.time, v = w.vars, me = w.me;
    if (s.torches) for (const x of w.scene === 'hall' ? [180, 620, 1420] : [330, 1270]) { if (w.scene === 'hall' && x === 1420) continue; poly(c, [x - 8, 0, x + 8, 0, x + 5, -150, x - 5, -150], '#2a1a14'); ink2(c, x); P.flame(c, x, -168, 1.1, t, '#ff8a2a', '#ffe9a0', x); }
    if (w.scene === 'void') this.drawVoid(c, w);
    if (w.scene === 'chamber') {
      const gulp = v.stage === 'gulp' || v.stage === 'gone';
      c.save(); c.globalAlpha = 0.92; c.translate(860, -150 + (gulp ? -Math.abs(Math.sin(t * 8)) * 10 : 0)); c.scale(0.95, 0.95);
      B.drawColossus(c, { t, mouth: v.grab ? 0.5 + (v.grab.t / v.grab.warn) * 0.5 : v.stage === 'gone' ? 0.2 : 0.15 + (w.line?.who === 'cronus' ? Math.abs(Math.sin(t * 12)) * 0.5 : 0), look: clamp((me.x - 860) / 600, -1, 1), skin: '#6e6488', hair: '#a8a0c0', robe: '#241636' });
      c.restore();
      mist(c, 860, 520, 260, '#140e28');
    }
    if (w.scene === 'cave') {
      const e = v.eye || 0;
      if (e > 0.02) { // Cronus peers through the cave mouth
        c.save(); c.fillStyle = `rgba(10,6,24,${e * 0.5})`; c.fillRect(-1500, -2000, 4600, 2100);
        const gx = v.gaze ? clamp((v.gaze.x - 800) / 800, -1, 1) : 0;
        c.globalAlpha = e * 0.85; c.translate(800 + gx * 120, 60 + (1 - e) * 300); c.scale(1.15, 1.15);
        B.drawColossus(c, { t, mouth: 0.1, look: gx, skin: '#3e3a5c', hair: '#5c5880', robe: '#151028', trim: '#8a6a40' }); c.restore();
      }
    }
    for (const p of w.props) {
      if (p.kind === 'throne') {
        const talk = w.line?.who === 'cronus' ? Math.abs(Math.sin(t * 11)) * 0.6 : 0;
        // throne back
        c.save(); c.translate(p.x, -110);
        B.ink(c, () => poly(c, [-300, 200, -300, -420, -200, -560, 0, -640, 200, -560, 300, -420, 300, 200]), '#3a1a18', null, 8);
        c.strokeStyle = '#c8903a'; c.lineWidth = 8; c.beginPath(); c.moveTo(-270, 100); c.lineTo(-270, -410); c.lineTo(-185, -535); c.lineTo(0, -608); c.lineTo(185, -535); c.lineTo(270, -410); c.lineTo(270, 100); c.stroke();
        c.scale(0.82, 0.82); c.rotate(p.mood === 'sick' ? -0.08 - (this.heave || 0) * 0.1 : 0);
        B.drawColossus(c, { t, mood: p.mood === 'feast' ? 'idle' : p.mood, mouth: Math.max(talk, (this.heave || 0), p.mood === 'sick' ? 0.35 : p.mood === 'rage' ? 0.6 : 0.05 + Math.max(0, Math.sin(t * 3)) * 0.15), look: -0.6, slump: p.mood === 'sick' ? 0.4 : 0 });
        c.restore();
        mist(c, p.x, 460, 220, '#28100e');
      }
    }
    if (w.scene === 'war') this.drawWarBack(c, w);
    if (w.scene === 'loom') { // the other two Fates, far off
      for (const [x, f, i] of [[180, 1, 0], [1420, -1, 1]]) { c.save(); c.globalAlpha = 0.3; P.figure(c, 'clotho', x, -250 + Math.sin(t + i * 2) * 12, f, { t: t + i, float: true, act: 'offer' }, { s: 1.7 }); c.restore(); glow(c, x, -380, 200, '#8060ff', 0.2); }
    }
    // colossal bosses
    const b = w.boss;
    if (b && (b.kind === 'cronus' || b.kind === 'typhon' || b.kind === 'echo')) this.drawBigBoss(c, w, b);
    for (const p of w.props) if (p.kind === 'npc' && p.back) this.drawNpc(c, p);
    for (const p of w.props) if (p.kind === 'statue') P.drawStatue(c, p.x, t);
  }

  drawVoid(c, w) {
    const v = w.vars, t = this.time, n = v.mash || 0, k = n + clamp(1 - (w.t - (v.mashT ?? -9)) * 2, 0, 1) * 0.5;
    // the suggestion of something vast and hungry
    const see = clamp(w.dir.pt / 4, 0, 1) * 0.5 + n * 0.15;
    for (const s of [-1, 1]) { const bl = (t % 5) < 0.15 ? 0.1 : 1; c.save(); c.translate(800 + s * 190, -560); c.scale(s, bl); glow(c, 0, 0, 160, '#ff9a3a', see * 0.6); c.globalAlpha = see; poly(c, [-70, 10, 80, -30, 60, 14, -50, 26], '#ffb84a'); c.restore(); }
    const r = 8 + k * 12 + Math.sin(t * 5) * 2;
    glow(c, 800, -330, 120 + k * 160, '#3a8aff', 0.8); glow(c, 800, -330, 40 + k * 50, '#cfeaff', 1);
    for (let i = 0; i < 40; i++) { const a = i * 2.4 + t * (0.3 + (i % 5) * 0.1), d = ((1 - ((t * 0.25 + i / 40) % 1)) * 500) + r; star(c, 800 + Math.cos(a + d * 0.004) * d, -330 + Math.sin(a + d * 0.004) * d * 0.7, 3 + (i % 3) * 2, 4, 0.3, 0, i % 2 ? '#8fd4ff' : '#ffe08a'); }
    for (let i = 0; i < n * 2; i++) { const q = Math.floor(t * 12) + i * 7, a = hash(q) * TAU; lightning(c, 800, -330, 800 + Math.cos(a) * (80 + n * 60), -330 + Math.sin(a) * (80 + n * 60), { seed: q, w: 2.5, branches: 1 }); }
    circle(c, 800, -330, r, '#ffffff'); star(c, 800, -330, r * 4, 4, 0.12, t * 0.5, 'rgba(255,255,255,0.8)');
  }

  drawWarBack(c, w) {
    const t = this.time;
    if (w.boss) return;
    // a Hundred-Hander on the horizon, hurling mountains
    const up = this.hundred, col = '#4a2236', col2 = '#5e2c40';
    c.save(); c.translate(330, 20 - up * 30); c.globalAlpha = 0.8;
    const arms = (front) => { for (let i = 0; i < 18; i++) {
      if ((i % 3 === 0) !== front) continue;
      const k = i / 17, base = lerp(-2.9, -0.25, k), sw = Math.sin(t * (2.2 + up * 6) + i * 1.9) * (0.12 + up * 0.3);
      const a = base + sw, sx = Math.cos(base) * 70, sy = -230 + Math.sin(base) * 40 + (i % 2) * 30, L1 = 95 + (i % 4) * 12;
      const ex = sx + Math.cos(a) * L1, ey = sy + Math.sin(a) * L1, a2 = a + (k < 0.5 ? 0.7 : -0.7) + sw, hx = ex + Math.cos(a2) * 85, hy = ey + Math.sin(a2) * 85;
      c.strokeStyle = front ? col2 : col; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 17; c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.lineTo(hx, hy); c.stroke();
      circle(c, hx, hy, 13, c.strokeStyle); if (i % 4 === 1) { circle(c, hx + Math.cos(a2) * 18, hy + Math.sin(a2) * 18, 22, '#7a4050'); }
    } };
    arms(false);
    blob(c, [-120, 60, -105, -200, -70, -275, 0, -290, 70, -275, 105, -200, 120, 60], col);
    for (const [hx, hy, r] of [[-62, -282, 24], [62, -282, 24], [-32, -305, 27], [32, -305, 27], [0, -322, 30]]) { circle(c, hx, hy, r, col2); circle(c, hx + 6, hy - 3, 3.5, '#ffcf80'); circle(c, hx + 16, hy - 3, 3, '#ffcf80'); }
    arms(true);
    c.restore();
    mist(c, 330, 360, 160, '#3a1c2c', 0.8);
    // distant volleys of stones
    for (let i = 0; i < 6; i++) { const u = (t * 0.35 + i / 6) % 1, x = lerp(200, 1500, u) + (i % 3) * 60, y = -250 - Math.sin(u * Math.PI) * (300 + i * 30) + u * 150; circle(c, x, y, 9 + (i % 3) * 4, 'rgba(50,20,36,0.7)'); }
  }

  drawBigBoss(c, w, b) {
    const t = this.time;
    b.seenT ??= this.time;
    const die = b.dead ? clamp(b.deadT / 2.6, 0, 1) : 0, enter = easeOut(clamp((this.time - b.seenT) / 1.5, 0, 1));
    const kind = b.kind === 'echo' ? b.echo : b.kind, hot = b.hp < b.maxHp / 2;
    const shakeX = b.dead ? Math.sin(t * 70) * 10 * (1 - die) : 0;
    c.save(); c.globalAlpha = (1 - die) * (b.kind === 'echo' ? 0.88 : 1);
    const rise = (1 - enter) * 500 + easeIn(die) * 400;
    const hitGlow = b.flash > 0 ? 0.5 * this.opts.flash : 0;
    if (kind === 'cronus') {
      const [x, y] = this.ip(b), exposed = b.state === 'exposed';
      const S = 0.95, by = -(y + 150) + 300 * S + rise; // head sits on the weak point
      const sx = 255 * S, sy = by - 100 * S + (exposed ? 40 : 0);
      const hands = b.hands || [-1, 1].map(s => ({ side: s, x: x + s * 400, y: 220 + Math.sin(t * 2 + s) * 30 + (w.t - (b.atkT ?? -9) < 1 ? 120 : 0), pose: w.t - (b.atkT ?? -9) < 1.2 ? 'fist' : 'open' }));
      c.save(); c.translate(x + shakeX, by); c.scale(S, S);
      if (exposed) glow(c, 0, -300, 420, '#ffd040', 0.5);
      if (hot) glow(c, 0, -250, 520, '#ff3a2a', 0.35);
      B.drawColossus(c, { t, mood: b.dead ? 'dead' : hot ? 'hot' : 'idle', mouth: b.kind === 'echo' ? (w.t - (b.atkT ?? -9) < 1 ? 0.8 : 0.2) : Math.max(b.mouth, w.line?.who === 'cronus' ? Math.abs(Math.sin(t * 12)) * 0.6 : 0), slump: exposed ? 0.25 : die, look: clamp((w.me.x - x) / 700, -1, 1), eyeCol: b.kind === 'echo' ? '#c8a0ff' : '#ffbf4a' });
      if (hitGlow) glow(c, 0, -300, 260, '#ffffff', hitGlow);
      c.restore();
      mist(c, x, 480, exposed ? 120 : 230, '#1e0a18', 0.85);
      if (exposed && !b.dead) this.weakMark(c, x, -(y + 150), 130);
      for (const p of hands) this.drawArm(c, x + p.side * sx, sy, p, rise);
    } else if (kind === 'typhon') {
      const [x, y] = this.ip(b), open = b.open ?? (w.t - (b.atkT ?? -9) < 0.8 ? 0.6 : 0.15);
      const cy = -(y + 100) + rise;
      const TS = 0.68; c.save(); c.translate(x + shakeX, cy - 30 * TS); c.scale(TS, TS);
      if (hot) glow(c, 0, -100, 600, '#ff3a1a', 0.35);
      B.drawTyphon(c, { t, open, hot }); if (hitGlow) glow(c, 0, 30, 240, '#ffffff', hitGlow); c.restore();
      if (open > 0.5 && b.kind === 'typhon' && !b.dead) this.weakMark(c, x, cy, 100);
      const heads = b.heads || [0, 1, 2, 3].map(i => ({ i, x: [180, 450, 1150, 1420][i] + Math.sin(t + i) * 40, y: [300, 430, 430, 300][i] + Math.cos(t * 1.3 + i) * 30, jaw: 0.3 + Math.sin(t * 2 + i) * 0.3, face: i < 2 ? 1 : -1, mode: 'sway' }));
      for (const p of heads) this.drawNeck(c, x, cy, p, rise);
    } else if (kind === 'kampe') {
      const [x, y] = this.ip(b);
      glow(c, x, -(y + 130), 300, '#a0c040', 0.3);
      c.save(); c.translate(x + shakeX, -(y - 20) + rise); c.scale((w.me.x < x ? -1 : 1) * 1.25, 1.25);
      B.drawKampe(c, { t, state: w.t - (b.atkT ?? -9) < 1 ? 'venom' : 'idle', st: t, y: 100, vx: 0 }); c.restore();
    }
    c.restore();
  }
  weakMark(c, x, y, r) {
    const t = this.time; c.save(); c.translate(x, y); c.rotate(t * 1.5); c.strokeStyle = '#ffd040'; c.lineWidth = 5; c.setLineDash([26, 18]); circle(c, 0, 0, r + Math.sin(t * 8) * 6); c.stroke(); c.restore();
  }
  drawArm(c, sx, sy, p, rise) {
    const [px, py] = this.ip(p), hx = px, hy = -(py + 65) + rise, t = this.time;
    // two-bone reach with the elbow thrown outward
    const dx = hx - sx, dy = hy - sy, d = Math.max(1, Math.hypot(dx, dy)), L = Math.max(190, d * 0.54);
    const along = d / 2, out = Math.sqrt(Math.max(0, L * L - along * along));
    let nx = -dy / d, ny = dx / d; if (p.busy ? nx * p.side < 0 : ny < 0) { nx = -nx; ny = -ny; }
    const ex = sx + (dx / d) * along + nx * out, ey = Math.min(-30, sy + (dy / d) * along + ny * out);
    const skin = '#8e7f98', a = Math.atan2(hy - ey, hx - ex);
    const rest = p.pose === 'rest' || p.busy;
    const rot = rest ? clamp(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)), -0.5, 0.5) : clamp(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)), -0.9, 0.9);
    const wx = hx + Math.sin(rot) * 95, wy = hy - Math.cos(rot) * 95;
    B.ink(c, () => limb(c, sx, sy, ex, ey, 58, 44, null, 12), dark(skin, 0.22), null, 7);
    B.ink(c, () => limb(c, ex, ey, wx, wy, 44, 40, null, 8), dark(skin, 0.12), null, 7);
    circle(c, ex, ey, 42, dark(skin, 0.16));
    limb(c, lerp(sx, ex, 0.2) - 10, lerp(sy, ey, 0.2) - 12, lerp(sx, ex, 0.7) - 8, lerp(sy, ey, 0.7) - 10, 16, 10, rgba('#ffffff', 0.08));
    // pauldron
    B.ink(c, () => { c.beginPath(); c.ellipse(sx, sy - 6, 78, 58, p.side * 0.4, Math.PI * 0.95, Math.PI * 2.05); c.closePath(); }, '#b8862e', null, 6);
    c.strokeStyle = '#f0c860'; c.lineWidth = 6; c.beginPath(); c.ellipse(sx, sy - 6, 58, 40, p.side * 0.4, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    if (p.pose === 'rest') glow(c, hx, hy, 170, '#ffd040', 0.45 + Math.sin(t * 10) * 0.15);
    c.save(); c.translate(hx, hy); c.rotate(rot); c.scale(-p.side, 1);
    B.drawHand(c, p.pose || 'open', 0.95, skin, null, t, '#d8a040', 0);
    if (p.flash > 0 && this.opts.flash > 0.2) { c.globalAlpha *= 0.4; B.drawHand(c, p.pose || 'open', 0.95, skin, '#ffffff', t, '#d8a040', 0); }
    c.restore();
    if (p.pose === 'rest') this.weakMark(c, hx, hy, 95);
  }
  drawNeck(c, bx, by, p, rise) {
    const [px, py] = this.ip(p), hx = px, hy = -(py + 50) + rise, t = this.time, s = p.i < 2 ? -1 : 1;
    const ox = bx + s * (p.i % 3 === 0 ? 140 : 110), oy = by + (p.i % 3 === 0 ? 90 : -70);
    const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 12, v = 1 - u; const c1x = ox + s * 160, c1y = oy + 220, c2x = hx - p.face * 160, c2y = hy + 60 + Math.sin(t * 2 + p.i) * 40; pts.push([v * v * v * ox + 3 * v * v * u * c1x + 3 * v * u * u * c2x + u * u * u * hx, v * v * v * oy + 3 * v * v * u * c1y + 3 * v * u * u * c2y + u * u * u * hy + Math.sin(u * 6 - t * 4 + p.i) * 10 * u]); }
    const F = p.flash > 0 && this.opts.flash > 0.2;
    B.tube(c, pts, 36, 22, p.i % 2 ? '#6e2a34' : '#5e2430', null, 6, '#c8885a');
    if (p.mode === 'rear') glow(c, hx, hy, 150, '#ff3a2a', 0.7);
    if (p.mult > 1) glow(c, hx, hy, 130, '#ffd040', 0.5);
    c.save(); c.translate(hx, hy); c.scale(p.face || 1, 1);
    let rot = 0.25; if ((p.mode === 'rear' || p.mode === 'bite') && p.tx != null) rot = clamp(Math.atan2(-(p.ty - p.ry), Math.abs(p.tx - p.rx)), -0.6, 1.3);
    c.rotate(rot); B.serpentHead(c, 1.4, p.jaw, '#7e3038', '#d8a060', '#ffe060', null, t + p.i); if (F) { c.globalAlpha *= 0.35; B.serpentHead(c, 1.4, p.jaw, '', '', '', '#ffffff', t + p.i); } c.restore();
  }

  drawNpc(c, p) {
    const t = this.time + p.x * 0.01, w = this.world, v = w.vars;
    let st = { t, act: p.act === 'idle' ? '' : p.act, k: 1 };
    if (p.act === 'clash') { const ph = (v.clash || 0) % 1; st = { t, act: 'clash', k: ph < 0.3 ? 1 - ph / 0.3 : 0, ph: (v.clash || 0) * Math.PI * 2 + p.dancer }; st.k = Math.max(st.k, ph > 0.9 ? (ph - 0.9) * 10 : 0); }
    if (p.look === 'cyclops' && p.act === 'idle') st = { t, act: (t % 1.2) < 0.8 ? 'overhead' : 'slam', k: (t % 1.2) / 0.8 };
    const who = w.line && ((w.line.name && w.line.name === p.name) || (!w.line.name && (w.line.who === p.name || w.line.who === p.look || (w.line.who === 'tourist' && p.look === 'touristF') || (w.line.who === 'mortal' && p.look === 'roman') || (w.line.who === 'brontes' && p.name === 'Brontes'))));
    if (who) st.talk = true;
    if (p.look === 'rhea' && v.stage === 'gone') st.act = 'cheer';
    const s = p.big || 1;
    P.shadow(c, p.x, -p.y, 40 * (LOOKS[p.look].h * s));
    if (p.big) glow(c, p.x, -200, 300, '#8060ff', 0.35);
    P.figure(c, p.look, p.x, -p.y, p.face, st, { s, prop: p.prop });
  }

  drawWorld(c, w, s) {
    const t = this.time, v = w.vars, me = w.me;
    this.fx.drawDecals(c);
    for (const p of w.plats) P.drawPlat(c, p, s.plat === 'cloud' && this.gloom > 0.6 ? 'storm' : s.plat, t, w.scene);
    // telegraphs under everything alive
    for (const z of w.hazards) if (!z.fired) this.drawWarn(c, z);

    if (v.combs) drawBough(c, t);
    for (const p of w.props) {
      switch (p.kind) {
        case 'exit': P.drawExit(c, p, t); break;
        case 'fern': B.drawFern(c, t + p.x, p.r, false, v.gaze ? 1 : 0); break;
        case 'goat': if (v.gaze) { glow(c, p.x, -60, 190, '#7af0a0', 0.5); } P.shadow(c, p.x, 0, 60); c.save(); c.translate(p.x, 0); c.scale(p.face * 1.25, 1.25); B.drawGoat(c, t); c.restore(); break;
        case 'npc': if (!p.back) this.drawNpc(c, p); break;
        case 'krater': P.drawKrater(c, p.x, t); break;
        case 'table': P.drawTable(c, p.x, t); break;
        case 'herb': P.drawHerb(c, p, t); break;
        case 'anvil': P.drawAnvil(c, p.x, t, !!v.bolt && !v.took); break;
        case 'relic': P.drawRelic(c, p.x, -p.y - 20, t); break;
        case 'lot': P.drawLot(c, p, t); break;
        case 'hearth': P.drawHearth(c, p.x, t, (w.script.ref?.hearth ?? 100) / 100, this.hearthHit); break;
        case 'stone': if (v.stage !== 'gulp') { glow(c, p.x, -30, 90, '#ffe08a', 0.5 + Math.sin(t * 6) * 0.2); P.shadow(c, p.x, 0, 36); drawStone(c, p.x, -24 - Math.max(0, 1 - p.t * 3) * 200, 1.4); } break;
        case 'comb': { c.save(); c.translate(p.x, -p.y); B.drawComb(c, t + p.i, p.full, boughY(p.x) - p.y); c.restore(); break; }
        case 'drop': { c.save(); c.translate(p.x, -p.y - Math.sin(t * 4 + p.x) * 6 - Math.max(0, 1 - p.t * 2.5) * 300); B.drawPickup(c, p.drop, t, 1.5); c.restore(); break; }
        case 'loop': this.drawLoop(c, p); break;
      }
    }
    // chains behind their anchors
    for (const f of w.foes) if (f.kind === 'anchor' && !f.dead) { const L = f.link, hx = L.x + L.face * 10; P.drawChain(c, f.x, -(f.y + 50), hx + 105, -205, 30, 1.2); P.drawChain(c, f.x, -(f.y + 50), hx - 95, -205, 40, 1.2); P.drawChain(c, f.x, -(f.y + 50), f.x + (f.x < 800 ? -200 : 200) * (L.x === 800 ? 0 : 1), -1000, 0, 1.4); }

    this.drawThread(c, w);
    for (const a of w.allies) this.drawAlly(c, a);
    for (const f of w.foes) this.drawFoe(c, f);
    for (const p of w.pickups) {
      if (p.life - p.t < 3 && Math.floor(p.t * 8) % 2) continue;
      c.save(); c.translate(p.x, -p.y - (p.float || p.vy === 0 ? Math.sin(t * 4 + p.id) * 5 : 0)); B.drawPickup(c, p.kind, t + p.id, 1.15); c.restore();
    }
    for (const g of this.fx.ghosts) { c.save(); c.globalAlpha = 0.35 * (1 - g.t / g.life); this.drawBody(c, g.h, g.x, g.y, this.colFor(g.h)); c.restore(); }
    for (const h of w.heroes) if (h !== me) this.drawHero(c, h);
    if (me && !me.hiddenSelf) this.drawHero(c, me);
    for (const p of w.props) if (p.kind === 'fern') { c.save(); c.globalAlpha = 0.92; B.drawFern(c, t + p.x, p.r, true); c.restore(); }

    // the groping hand of the prologue
    if (v.hand && v.hand.a > 0.02) {
      const hd = v.hand;
      c.save(); c.globalAlpha = clamp(hd.a, 0, 1); c.translate(hd.x, -hd.y - 90); B.drawHand(c, hd.pose, 1.25, '#7e7498', null, t); c.restore();
      if (v.stage === 'gulp' && v.stone) drawStone(c, hd.x, -hd.y + 10, 1.4, 0.4);
    }
    if (v.gaze) this.drawGaze(c, v.gaze);

    for (const s2 of w.shots) this.drawShot(c, s2);
    if (w.ghosts) for (const g of w.ghosts) this.drawShot(c, { ...g, kind: 'bolt', ghostCol: g.col });
    for (const z of w.hazards) if (z.fired) this.drawLive(c, z);
    for (const b of this.boulders) if (b.t < 0.25) { const u = b.t / 0.25; this.drawRock(c, lerp(b.x - 500, b.x, u), -lerp(900, 40, u), 46, t * 9); }
    for (const o of w.orbs) this.drawOrb(c, o);
    this.fx.draw(c);

    // markers
    if (w.mark && !this.hideMarks) {
      const m = w.mark, y = -m.y - Math.abs(Math.sin(t * 4)) * 14 - 20;
      glow(c, m.x, y, 50, '#ffd060', 0.6);
      B.ink(c, () => poly(c, [m.x - 16, y - 14, m.x + 16, y - 14, m.x, y + 10]), '#ffd860', null, 5);
      if (m.label) text(c, m.label, m.x, y - 26, { size: 24 * this.uiK(), col: '#ffe9a8', stroke: INK, sw: 5, font: SERIF });
    }
    if (this.opts.hud && w.heroes.length > 1) {
      const k = this.uiK(), placed = [];
      for (const h of w.heroes) if (h !== me && h.name) {
        const hw = h.name.length * 5.5 * k + 6; let y = -h.y - (h.down ? 150 : 190);
        for (let i = 0; i < 6 && placed.some(q => Math.abs(q.x - h.x) < q.hw + hw && Math.abs(q.y - y) < 20 * k); i++) y -= 21 * k;
        placed.push({ x: h.x, y, hw });
        text(c, h.name, h.x, y, { size: 19 * k, col: h.col, stroke: INK, sw: 4 });
        if (h.down) text(c, 'Stand near to revive', h.x, -h.y - 125, { size: 18 * k, col: '#fff', stroke: INK, sw: 4 });
      }
    }
    this.fx.drawWords(c, this.uiK());
  }
  uiK() { return clamp(0.75 / (this.cur?.z || 1), 1, 1.7); }

  drawLoop(c, p) {
    const t = this.time, v = this.world.vars, k = v.closed ? clamp((this.world.t - v.closed) / 2.5, 0, 1) : 0, R = lerp(150, 10, easeIn(k));
    c.save(); c.translate(p.x, -p.y);
    glow(c, 0, 0, 320, '#ffc860', 0.5); glow(c, 0, 0, 120 + k * 200, '#8fd4ff', 0.5 + k * 0.5);
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    const span = lerp(TAU * 0.82, TAU, clamp(k * 2, 0, 1));
    for (const [lw, col] of [[22, 'rgba(255,190,80,0.2)'], [9, 'rgba(255,210,110,0.6)'], [3.5, '#fff8e0']]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.arc(0, 0, R, Math.PI, Math.PI + span); c.stroke(); }
    for (let i = 0; i < 6; i++) { const a = t * 1.5 + (i / 6) * TAU; star(c, Math.cos(a) * R, Math.sin(a) * R, 12, 4, 0.3, 0, '#fff'); }
    c.restore();
    // six ages orbit the ring
    if (k < 0.6) { c.save(); c.globalAlpha = 1 - k / 0.6; ['drop', 'crown', 'chain', 'bolt', 'sun', 'laurel'].forEach((n, i) => { const a = t * 0.5 + (i / 6) * TAU; B.icon(c, n, p.x + Math.cos(a) * (R + 60), -p.y + Math.sin(a) * (R + 60), 34, '#ffe9a8'); }); c.restore(); }
  }

  drawThread(c, w) {
    const id = w.dir?.phase.id, me = w.me; if (!me) return;
    let tx, ty;
    if (id === 'fates' && w.boss && !w.boss.dead) { tx = w.boss.x; ty = w.boss.y + 130; }
    else if (id === 'cut') { tx = w.vars.ath.x - 90; ty = 150; }
    else if (id === 'stars' && !w.vars.closed) { tx = 1000; ty = 250; }
    else return;
    const [mx, my] = this.ip(me), x0 = mx, y0 = -(my + 80), x1 = tx, y1 = -ty, t = this.time;
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    const cut = id === 'cut' && w.vars.cut, cu = cut ? w.vars.cutT - 2.4 : 0;
    const path = (a, b) => { c.beginPath(); for (let i = 0; i <= 24; i++) { const u = lerp(a, b, i / 24); let sag = Math.sin(u * Math.PI) * (id === 'cut' ? 10 : 50) + Math.sin(u * 12 - t * 6) * 4; if (cut) sag += Math.min(1, cu * 2) * 160 * (1 - Math.abs(u - 0.5) * 2) ** 2; c.lineTo(lerp(x0, x1, u), lerp(y0, y1, u) + sag); } c.stroke(); };
    const fray = id === 'fates' ? 1 - w.boss.hp / w.boss.maxHp : 0;
    for (const [lw, col] of [[14, 'rgba(255,190,80,0.15)'], [6, 'rgba(255,210,110,0.45)'], [2.5, '#fff4c8']]) { c.strokeStyle = col; c.lineWidth = lw * (1 - fray * 0.5); if (cut) { const g = Math.min(0.3, cu * 0.8); path(0, 0.5 - g); path(0.5 + g, 1); } else path(0, 1); }
    c.restore();
  }

  drawGaze(c, g) {
    const t = this.time;
    if (!g.on) { c.fillStyle = `rgba(255,60,40,${0.08 + 0.06 * Math.sin(t * 14)})`; c.fillRect(-500, -1200, 2600, 1300); const x = g.dir > 0 ? 60 : this.world.W - 60; for (let i = 0; i < 3; i++) { const o = ((t * 2 + i / 3) % 1); c.globalAlpha = 1 - o; const ax = x + g.dir * o * 120; poly(c, [ax, -330, ax + g.dir * 40, -300, ax, -270], '#ffb84a'); } c.globalAlpha = 1; return; }
    c.save(); c.globalCompositeOperation = 'lighter';
    const sx = 800 + clamp((g.x - 800) / 800, -1, 1) * 120;
    c.fillStyle = lin(c, 0, -420, 0, 0, ['rgba(255,190,80,0.5)', 'rgba(255,120,60,0.28)']);
    poly(c, [sx - 30, -420, sx + 30, -420, g.x + 130, 10, g.x - 130, 10]); c.fill();
    c.restore();
    glow(c, g.x, 0, 200, '#ffae50', 0.8, 0.25);
    ellipse(c, g.x, 0, 125, 16, 'rgba(255,200,120,0.5)');
  }

  // ------------------------------------------------------------ actors
  heroPose(h) {
    const a = this.A(h), L = this.lookFor(h), w = this.world;
    const prop = h.carry === 'cup' ? 'cup' : L.prop;
    const st = { t: this.time + h.id, run: a.run, ph: a.ph, air: !h.ground, vy: clamp(h.vy / 900, -1, 1), hold: holdOf(L, prop), aim: h.aim };
    if (h.carry) { st.act = 'offer'; }
    if (h.down) st.act = 'kneel';
    else if (h.dashT > 0) st.act = 'dash';
    else if (h.act && h.act !== 'wail') { st.act = h.act; st.k = clamp(h.actT / h.actLen, 0, 1); if (h.frozen) st.k = 1; }
    else if (w.over && w.won && !w.coop) { st.act = 'raise'; st.k = 1; }
    else if (h.idle > 7 && h.ground && !w.coop) { st.act = (h.idle % 7) < 2.5 ? 'shrug' : ''; }
    if (w.line?.who === 'zeus' && h === w.me && !w.coop) st.talk = true;
    return { L, st, prop: h.act === 'throw' && prop === 'bolt' && h.actT > h.actLen * 0.45 ? null : prop };
  }
  drawBody(c, h, x, y, F) {
    const a = this.A(h), sq = T.on.squash ? a.sq * 0.5 : 0;
    c.save(); c.translate(x, -y); c.scale(h.face * (1 - sq), 1 + sq);
    if (h.form === 'baby') { c.scale(1.15, 1.15); drawBaby(c, { t: this.time, run: a.run, ph: a.ph * 1.3, wail: h.act === 'wail' || h.act === 'hurt' ? 1 : 0, air: !h.ground, flash: F, roll: h.dashT > 0 ? (1 - h.dashT / T.dashSec) * TAU : 0, shut: h.down }); }
    else { const { L, st, prop } = this.heroPose(h); const k = 1.08; c.scale(k, k); drawFigure(c, L, pose(st), { t: st.t, flash: F, prop: F ? null : prop, boltCol: this.colFor(h) }); }
    c.restore();
  }
  drawHero(c, h) {
    const [x, y] = this.ip(h), w = this.world, F = FORMS[h.form], col = this.colFor(h), me = h === w.me;
    let fl = 0; for (const p of w.plats) if (Math.abs(x - p.x) < p.w / 2 && p.y <= y + 1) fl = Math.max(fl, p.y);
    P.shadow(c, x, -fl, 38 * (1 - clamp((y - fl) / 600, 0, 0.6)), 0.35);
    if (F.smite || w.coop) glow(c, x, -y - 75, h.rampage > 0 ? 220 : 120, col, h.rampage > 0 ? 0.55 : me ? 0.22 : 0.15);
    if (w.coop && me) { c.strokeStyle = col; c.lineWidth = 3; ellipse(c, x, -fl, 40, 9); c.stroke(); }
    c.save();
    if (h.hidden && w.vars.gaze) c.globalAlpha = 0.55;
    else if (h.mercy > 0 && !h.down && me && !this.noBlink && h.act !== 'hurt' && Math.floor(h.mercy * 14) % 2) c.globalAlpha = 0.45;
    if (!me && w.coop) c.globalAlpha *= 0.92;
    this.drawBody(c, h, x, y, h.act === 'hurt' && h.actT > 0.28 && this.opts.flash > 0.2 ? '#ffffff' : null);
    c.restore();
    if (h.rampage > 0 && Math.floor(this.time * 15) % 2) { const q = Math.floor(this.time * 15); lightning(c, x, -y - 70, x + (hash(q) - 0.5) * 220, -y - 70 + (hash(q + 1) - 0.5) * 220, { seed: q, w: 2, branches: 0, col }); }
    if (h.aegis) { c.strokeStyle = 'rgba(255,216,96,0.55)'; c.lineWidth = 3; c.beginPath(); c.arc(x, -y - F.h / 2, F.h * 0.68, -1.2 + (h.face < 0 ? Math.PI : 0), 1.2 + (h.face < 0 ? Math.PI : 0)); c.stroke(); }
    if (h.down && w.coop) { const u = clamp(h.downT / 9, 0, 1); c.strokeStyle = col; c.lineWidth = 5; c.beginPath(); c.arc(x, -y - 60, 60, -Math.PI / 2, -Math.PI / 2 + TAU * (me ? u : 1)); c.stroke(); }
    if (h.raising > 0) { c.strokeStyle = '#ffe08a'; c.lineWidth = 7; c.beginPath(); c.arc(x, -y - 60, 70, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(h.raising / 0.8, 0, 1)); c.stroke(); }
  }
  drawAlly(c, a) {
    const an = this.A(a), [x, y] = this.ip(a), w = this.world, col = GOD[a.god].col;
    const st = { t: this.time + a.id, run: an.run, ph: an.ph };
    if (a.state === 'dazed') { st.act = y > 5 ? 'hurt' : 'kneel'; if (y > 5) st.air = true; }
    else if (a.act > 0) { st.act = 'throw'; st.k = a.act / 0.3; }
    else if ((w.over && w.won) || (w.boss?.dead)) st.act = 'cheer';
    if (w.line?.who === a.god) st.talk = true;
    if (y <= 1) P.shadow(c, x, 0, 34, 0.3);
    if (a.state === 'dazed') glow(c, x, -y - 60, 120, col, a.called ? 0.7 : 0.35);
    c.save(); if (a.state === 'fight' && w.dir?.phase.id !== 'flee') c.globalAlpha = 0.9;
    if (a.state === 'dazed' && y > 5) { c.translate(x, -y - 60); c.rotate(a.t * 9); P.figure(c, a.god, 0, 60, -1, st, { prop: null }); }
    else P.figure(c, a.god, x, -y, a.face, st, { prop: a.state === 'dazed' ? null : undefined });
    c.restore();
    if (a.state === 'dazed' && y <= 1) for (let i = 0; i < 3; i++) { const q = this.time * 5 + i * 2.1; star(c, x + Math.cos(q) * 30, -130 + Math.sin(q) * 8, 9, 5, 0.45, q, '#ffe060'); }
  }

  drawFoe(c, f) {
    if (f.part || f.kind === 'cronus' || f.kind === 'typhon' || f.kind === 'echo') return;
    const [x, y] = this.ip(f), t = this.time;
    let F = f.flash > 0 && this.opts.flash > 0.2 && !f.dead ? '#ffffff' : null;
    const soft = f.boss && F; if (f.boss) F = null;
    if (f.dead && (f.objective || f.deadT >= (f.linger ?? 0.6))) return;
    if (f.kind === 'anchor') return P.drawAnchor(c, f, t, F);
    if (f.kind === 'prayer') return P.drawPrayer(c, f, t, F);
    c.save();
    let dx = 0, dy = 0;
    if (f.dead) {
      const u = f.deadT / (f.linger ?? 0.6); c.globalAlpha = 1 - u;
      if (f.boss) dx = Math.sin(t * 60) * 8 * (1 - u); else { dy = u * 30; dx = -f.face * u * 50; }
    } else if (f.state === 'enter') c.globalAlpha = clamp(1 - f.wake / T.foeWakeSec, 0.15, 1);
    if (f.fading) c.globalAlpha = 0.5;
    const wind = f.state === 'wind' && !f.dead;
    // ground shadow and attack tells
    if (f.ai !== 'flyer' && f.ai !== 'bomber') P.shadow(c, x, 0, f.w * 0.6, 0.3 * (1 - clamp(y / 500, 0, 0.8)));
    if (wind) {
      const k = clamp(f.st / (f.D.wind || 0.6), 0, 1);
      glow(c, x, -y - f.h / 2, f.h * 0.9 + 30, '#ff3a2a', 0.35 + k * 0.4);
      if (f.ai === 'flyer' && f.tx != null) { c.save(); c.strokeStyle = `rgba(255,80,60,${0.35 + k * 0.5})`; c.lineWidth = 4 + k * 4; c.setLineDash([16, 12]); c.beginPath(); c.moveTo(x, -y - 30); c.lineTo(f.tx, -f.ty - 30); c.stroke(); c.restore(); }
      if (f.ai === 'melee') { c.fillStyle = `rgba(255,70,50,${0.2 + k * 0.3})`; const L = f.D.lunge * 0.16 + f.w / 2; poly(c, [x, -4, x + f.face * L, -4, x + f.face * (L + 16), 4, x, 8]); c.fill(); }
    }
    c.translate(x + dx, -y + dy);
    if (f.kind === 'atropos') { this.drawAtropos(c, f, F, soft); c.restore(); return; }
    c.scale(f.face || 1, 1);
    if (f.dead && !f.boss) { c.translate(0, -f.h / 2); c.rotate(-f.deadT * 5); c.scale(1 - f.deadT, 1 - f.deadT); c.translate(0, f.h / 2); }
    const tint = F || (wind && f.st < 0.12 ? '#ff7a60' : null);
    switch (f.kind) {
      case 'imp': B.drawImp(c, f, tint); break;
      case 'shade': this.world.scene === 'dusk' || this.world.scene === 'loom' ? B.drawShade(c, f, tint, '#3a3450', '#c8b0ff') : this.world.scene === 'tartarus' ? B.drawShade(c, f, tint, '#3a1a20', '#ff8a3a') : B.drawShade(c, f, tint); break;
      case 'harpy': c.scale(1.15, 1.15); B.drawHarpy(c, f, tint); break;
      case 'ember': B.drawEmber(c, f, F); break;
      case 'wisp': c.scale(1.2, 1.2); B.drawWisp(c, f, tint); break;
      case 'serpent': c.scale(1.15, 1.15); B.drawSerpent(c, f, tint); break;
      case 'kampe': if (f.vuln > 1) glow(c, 0, -130, 220, '#ffd040', 0.4); c.scale(1.15, 1.15); B.drawKampe(c, f, F); if (soft) { c.globalAlpha *= 0.3 * this.opts.flash; B.drawKampe(c, f, '#ffffff'); } break;
      default: {
        const a = this.A(f), L = LOOKS[f.kind], st = { t: f.t, run: a.run, ph: a.ph, hold: holdOf(L) };
        const k = clamp(f.st / (f.D.wind || 0.6), 0, 1);
        if (f.kind === 'brute') { if (wind) Object.assign(st, { act: 'overhead', k }); else if (f.state === 'attack' || (f.state === 'rest' && f.st < 0.4)) st.act = 'slam'; }
        else if (wind) Object.assign(st, { act: 'windup', k });
        else if (f.state === 'attack' || (f.state === 'rest' && f.st < 0.25)) Object.assign(st, { act: f.kind === 'slinger' ? 'throw' : 'thrust', k: 1 });
        else if (f.kind === 'hoplite' && f.guardBreak <= 0 && a.run < 0.5) st.act = 'guard';
        if (f.guardBreak > 0 && f.kind === 'hoplite') st.act = f.guardBreak > 2 ? 'hurt' : st.act;
        drawFigure(c, L, pose(st), { t: f.t, flash: tint, noShield: f.guardBreak > 0 });
      }
    }
    c.restore();
    if (f.dead) return;
    if (wind && f.ai !== 'bomber') { const k = easeBack(clamp(f.st / 0.2, 0, 1)); c.save(); c.translate(x, -y - f.h - 34 - (f.kind === 'brute' ? 20 : 0)); c.scale(k, k); B.ink(c, () => circle(c, 0, 0, 15), '#ff4a3a', null, 4); text(c, '!', 0, 9, { size: 26, col: '#fff', weight: 900 }); c.restore(); }
    if (!f.boss && f.hp < f.maxHp && f.maxHp > 45) { const bw = Math.max(50, f.w), by = -y - f.h - (f.kind === 'hoplite' ? 44 : 18); c.fillStyle = 'rgba(15,8,16,0.8)'; c.fillRect(x - bw / 2 - 2, by - 2, bw + 4, 9); c.fillStyle = '#ff6a50'; c.fillRect(x - bw / 2, by, bw * clamp(f.hp / f.maxHp, 0, 1), 5); }
  }
  drawAtropos(c, f, F, soft) {
    const t = this.time, st = { t, float: f.y > 20, hold: true };
    c.globalAlpha *= clamp(f.alpha, 0, 1);
    const cutting = ['cross', 'loom', 'snip', 'fates'].includes(f.state);
    if (f.state === 'tired' || f.dead) st.act = 'kneel';
    else if (cutting) { st.act = 'snip'; const u = (f.st % 0.75) / 0.75; st.k = u; st.aim = 0.2; }
    else if (f.state === 'spindle') { st.act = 'raise'; st.k = 1; }
    if (this.world.line?.who === 'atropos') st.talk = true;
    glow(c, 0, -120, 240, f.vuln > 1 ? '#ffd040' : f.hp < f.maxHp / 2 ? '#ff4a8a' : '#9070ff', 0.5);
    // orbiting shears-light
    c.strokeStyle = 'rgba(240,200,96,0.5)'; c.lineWidth = 3; ellipse(c, 0, -10, 80, 16); c.stroke();
    for (let i = 0; i < 5; i++) { const a = t * 2 + i * 1.256; star(c, Math.cos(a) * 90, -120 + Math.sin(a) * 110, 8, 4, 0.3, 0, '#ffe9a8'); }
    c.save(); c.scale(f.face * 1.75, 1.75); const ps = pose(st); drawFigure(c, LOOKS.atropos, ps, { t, flash: F }); if (soft) { c.globalAlpha *= 0.3 * this.opts.flash; drawFigure(c, LOOKS.atropos, ps, { t, flash: '#ffffff' }); } c.restore();
  }

  // ------------------------------------------------------------ projectiles & hazards
  drawShot(c, s) {
    const [x, y] = this.ip(s), a = Math.atan2(-s.vy, s.vx), col = s.ghostCol || this.colFor(s.owner);
    c.save(); c.translate(x, -y); c.rotate(a);
    const L = s.heavy ? 120 : s.ally ? 50 : 80;
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = lin(c, -L * 1.6, 0, 10, 0, [rgba(col, 0), rgba(col, 0.75)]);
    const wd = s.heavy ? 13 : s.minor ? 5 : 8; poly(c, [10, 0, -10, -wd, -L * 1.6, 0, -10, wd]); c.fill();
    glow(c, 0, 0, s.heavy ? 70 : 42, col, 0.8);
    c.globalCompositeOperation = 'source-over';
    if (s.ally) { if (s.kind === 'poseidon' || s.kind === 'hades') { line(c, -40, 0, 14, 0, col, 5); poly(c, [26, 0, 8, -9, 8, 9], '#fff'); } else { circle(c, 0, 0, 9, col); circle(c, 0, 0, 5, '#fff'); } }
    else if (s.kind === 'spark') { star(c, 0, 0, s.heavy ? 22 : 15, 4, 0.35, s.t * 30, '#ffffff'); }
    else { keraunos(c, s.heavy ? 96 : s.minor ? 44 : 64, s.heavy ? 15 : 10); c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 5; c.lineJoin = 'round'; c.stroke(); c.fillStyle = '#ffffff'; c.fill(); }
    c.restore();
  }
  drawOrb(c, o) {
    const x = o.x, y = -o.y, t = o.t;
    const col = { venom: '#b8f040', fire: '#ff6a2a', hour: '#ffc040', spindle: '#d8a0ff', rock: '#ff9a6a' }[o.kind] || '#ff6a4a';
    glow(c, x, y, o.r * 3.2, col, 0.75);
    c.save(); c.translate(x, y);
    c.save(); c.rotate(Math.atan2(-o.vy, o.vx)); poly(c, [0, -o.r, -o.r * 3.5, 0, 0, o.r], rgba(col, 0.45)); c.restore();
    // every hostile shot shares a dark rim and hot core, with its own silhouette
    c.rotate(o.kind === 'rock' || o.kind === 'hour' || o.kind === 'spindle' ? t * 8 : Math.atan2(-o.vy, o.vx));
    const r = o.r;
    if (o.kind === 'rock') { B.ink(c, () => poly(c, [-r, -r * 0.5, -r * 0.2, -r, r, -r * 0.4, r * 0.8, r * 0.7, -r * 0.4, r]), '#8a6a60', null, 5); c.strokeStyle = col; c.lineWidth = 2.5; c.stroke(); }
    else if (o.kind === 'hour') { B.ink(c, () => poly(c, [-r * 0.8, -r, r * 0.8, -r, -r * 0.8, r, r * 0.8, r]), col, null, 5); }
    else if (o.kind === 'spindle') { B.ink(c, () => poly(c, [0, -r * 1.5, r * 0.7, 0, 0, r * 1.5, -r * 0.7, 0]), col, null, 5); circle(c, 0, 0, r * 0.3, '#fff'); }
    else { B.ink(c, () => circle(c, 0, 0, r), col, null, 5); circle(c, r * 0.15, 0, r * 0.55, '#fffbe0'); }
    c.restore();
  }
  drawRock(c, x, y, r, rot) {
    c.save(); c.translate(x, y); c.rotate(rot);
    B.ink(c, () => poly(c, [-r, -r * 0.3, -r * 0.5, -r, r * 0.4, -r * 0.9, r, -r * 0.2, r * 0.8, r * 0.7, 0, r, -r * 0.8, r * 0.6]), '#7a6468', null, 5);
    poly(c, [-r * 0.5, -r, r * 0.4, -r * 0.9, r * 0.1, -r * 0.1, -r, -r * 0.3], '#a08a88'); poly(c, [r * 0.1, -r * 0.1, r, -r * 0.2, r * 0.8, r * 0.7, 0, r], '#54404a');
    c.restore();
  }

  drawWarn(c, z) {
    const u = clamp(z.t / z.warn, 0, 1), t = this.time, urgent = z.warn - z.t < 0.3;
    const col = z.kind === 'cut' ? '#e0b0ff' : z.kind === 'sting' || z.kind === 'spit' ? '#c8f040' : '#ff4a3a';
    const pulse = urgent ? 0.5 + 0.5 * Math.sin(t * 50) : 0;
    c.save();
    if (z.shape === 'ring') {
      if (z.kind === 'charge') { glow(c, z.x, -z.y, 40 + u * 90, '#ff7a2a', 0.9); circle(c, z.x, -z.y, 6 + u * 16, '#fff0c0'); c.restore(); return; }
      c.fillStyle = rgba(col, 0.12 + u * 0.15); circle(c, z.x, -z.y, z.r); c.fill(); c.fillStyle = rgba(col, 0.3); circle(c, z.x, -z.y, z.r * u); c.fill();
      c.strokeStyle = col; c.lineWidth = 4; circle(c, z.x, -z.y, z.r); c.stroke(); c.restore(); return;
    }
    if (z.shape === 'seg') {
      c.lineCap = 'round';
      const seg = (lw, s) => { c.strokeStyle = s; c.lineWidth = lw; c.beginPath(); c.moveTo(z.x, -z.y); c.lineTo(z.x2, -z.y2); c.stroke(); };
      seg(z.r * 2, rgba(col, 0.1 + u * 0.12 + pulse * 0.1)); seg(z.r * 2 * u, rgba(col, 0.22));
      c.setLineDash(z.kind === 'cut' ? [22, 12] : [30, 16]); c.lineDashOffset = -t * 120; seg(3 + pulse * 2, urgent ? '#ffffff' : col); c.setLineDash([]);
      if (z.kind === 'bite') { c.strokeStyle = col; c.lineWidth = 4; circle(c, z.x2, -z.y2, z.r); c.stroke(); }
      c.restore(); return;
    }
    const lane = z.kind === 'lane' || z.kind === 'laneHigh';
    const x0 = z.x - z.w / 2, h = Math.min(z.h, 1100), y0 = -(z.y + h);
    if (lane) {
      c.fillStyle = rgba(col, 0.1 + u * 0.14 + pulse * 0.08); c.fillRect(x0 - 400, y0, z.w + 800, h);
      c.fillStyle = col; c.fillRect(x0 - 400, y0 - 2, z.w + 800, 4); if (z.y > 0) c.fillRect(x0 - 400, y0 + h - 2, z.w + 800, 4);
      c.fillStyle = rgba('#ffd0c0', 0.35 + u * 0.4);
      const my = y0 + h / 2, s = Math.min(34, h * 0.35);
      for (let i = -2; i < 16; i++) { const cx = ((i * 130 + t * 300 * z.dir) % 2080 + 2080) % 2080 - 240; poly(c, [cx - z.dir * s * 0.6, my - s, cx + z.dir * s * 0.2, my - s, cx + z.dir * s, my, cx + z.dir * s * 0.2, my + s, cx - z.dir * s * 0.6, my + s, cx + z.dir * 0.2 * s, my]); c.fill(); }
      if (this.opts.hints && this.opts.hud) text(c, z.kind === 'lane' ? 'JUMP!' : 'STAY LOW!', clamp(this.world.me.x, 200, this.world.W - 200), z.kind === 'lane' ? y0 - 190 : y0 + h + 44, { size: 34 * this.uiK(), col: '#ffd0c0', stroke: INK, sw: 6, font: SERIF, weight: 900 });
      c.restore(); return;
    }
    const tall = z.h > 400;
    c.fillStyle = tall ? lin(c, 0, 0, 0, -h, [rgba(col, 0.4), rgba(col, 0.06)]) : rgba(col, 0.16 + u * 0.14);
    c.fillRect(x0, y0, z.w, h);
    c.fillStyle = rgba(col, 0.3 + pulse * 0.2);
    if (tall) { const fw = z.w * u; c.fillRect(z.x - fw / 2, -10, fw, 10); c.fillStyle = lin(c, 0, 0, 0, -300, [rgba(col, 0.35), rgba(col, 0)]); c.fillRect(z.x - fw / 2, -300, fw, 300); }
    else c.fillRect(x0, -(z.y + h * u), z.w, h * u);
    c.strokeStyle = urgent ? '#ffffff' : col; c.lineWidth = 3;
    c.beginPath(); c.moveTo(x0, 0); c.lineTo(x0, y0); c.moveTo(x0 + z.w, 0); c.lineTo(x0 + z.w, y0); if (!tall) { c.moveTo(x0, y0); c.lineTo(x0 + z.w, y0); } c.globalAlpha = tall ? 0.5 : 0.9; c.stroke(); c.globalAlpha = 1;
    ellipse(c, z.x, 0, z.w / 2, 12, rgba(col, 0.55));
    // hatching so danger never relies on colour alone
    c.save(); c.beginPath(); c.rect(x0, -26, z.w, 26); c.clip(); c.strokeStyle = rgba(col, 0.7); c.lineWidth = 5; c.beginPath(); for (let i = -30; i < z.w + 30; i += 22) { c.moveTo(x0 + i, 0); c.lineTo(x0 + i + 26, -26); } c.stroke(); c.restore();
    // the thing itself, on its way down
    const fall = clamp((u - 0.55) / 0.45, 0, 1);
    if (fall > 0 && (z.kind === 'rock' || z.kind === 'goblet')) {
      const fy = -lerp(1000, 50, easeIn(fall));
      if (z.kind === 'rock') this.drawRock(c, z.x, fy, 58, t * 5);
      else { c.save(); c.translate(z.x, fy); c.rotate(t * 8); c.scale(3.4, 3.4); B.ink(c, () => poly(c, [-12, -16, 12, -16, 6, -6, 2, -5, 2, 2, 7, 5, -7, 5, -2, 2, -2, -5, -6, -6]), '#f0c050', null, 2.5); c.restore(); }
    }
    if (z.kind === 'spit' && z.sx != null) { const px = lerp(z.sx, z.x, u), py = -80 - Math.sin(u * Math.PI) * 300 + u * 60; glow(c, px, py, 50, col, 0.8); B.ink(c, () => circle(c, px, py, 14), col, null, 4); }
    c.restore();
  }
  drawLive(c, z) {
    const u = clamp((z.t - z.warn) / Math.max(0.01, z.live), 0, 1), t = this.time, a = 1 - u;
    c.save();
    switch (z.kind) {
      case 'quake': case 'coilwave': {
        const d = sign(z.vx), col = z.kind === 'quake' ? '#ffb060' : '#ff5a3a';
        glow(c, z.x, -30, 90, col, 0.7);
        for (let i = 0; i < 4; i++) { const bx = z.x - d * i * 26, hh = z.h * (1.15 - i * 0.24) * (0.85 + Math.sin(t * 40 + i) * 0.15); B.ink(c, () => poly(c, [bx - 20, 4, bx + d * 8, -hh, bx + 20, 4]), i ? '#8a6a60' : '#c8a080', null, 4); }
        poly(c, [z.x - 8, 0, z.x + d * 8, -z.h, z.x + 12, 0], col);
        break;
      }
      case 'sickle': {
        const d = z.dir || sign(z.vx), my = -(z.y + z.h / 2), R = Math.max(90, z.h * 0.75);
        c.globalCompositeOperation = 'lighter'; c.fillStyle = lin(c, z.x, 0, z.x - d * 600, 0, ['rgba(255,120,90,0.6)', 'rgba(255,60,60,0)']); c.fillRect(Math.min(z.x, z.x - d * 600), -(z.y + z.h), 600, z.h); c.globalCompositeOperation = 'source-over';
        glow(c, z.x, my, R * 1.6, '#ff6a4a', 0.7);
        c.translate(z.x, my); c.scale(d, z.y > 0 ? 1 : 0.75);
        B.ink(c, () => { c.beginPath(); c.moveTo(-R * 0.5, -R); c.quadraticCurveTo(R * 1.1, -R * 0.6, R * 0.5, R * 0.1); c.quadraticCurveTo(R * 0.3, R * 0.8, -R * 0.6, R); c.quadraticCurveTo(R * 0.25, 0, -R * 0.5, -R); }, '#f0e8f8', null, 7);
        c.strokeStyle = '#d0303a'; c.lineWidth = 6; c.beginPath(); c.moveTo(-R * 0.3, -R * 0.8); c.quadraticCurveTo(R * 0.6, -R * 0.2, -R * 0.3, R * 0.8); c.stroke();
        break;
      }
      case 'cut': case 'bite': {
        if (z.kind === 'bite') break;
        c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
        for (const [lw, col] of [[z.r * 2.6, 'rgba(200,140,255,0.35)'], [z.r * 1.2, 'rgba(240,220,255,0.8)'], [5, '#ffffff']]) { c.globalAlpha = a; line(c, z.x, -z.y, z.x2, -z.y2, col, lw * (0.4 + a * 0.6)); }
        break;
      }
      case 'sting': {
        const top = -Math.max(z.h, 700); c.globalAlpha = Math.min(1, a * 1.5);
        B.ink(c, () => poly(c, [z.x - 40, top - 400, z.x + 40, top - 400, z.x + 34, -160, z.x, 10, z.x - 34, -160]), '#7e4630', null, 6);
        B.ink(c, () => poly(c, [z.x - 36, -170, z.x + 36, -170, z.x, 10]), '#d8f060', null, 5);
        for (let i = 0; i < 8; i++) line(c, z.x - 36, -220 - i * 80, z.x + 36, -220 - i * 80, '#3a1a14', 6);
        break;
      }
      case 'flame': {
        const hh = Math.min(z.h, 700) * (0.6 + 0.4 * Math.sin(Math.min(1, u * 3) * 1.57));
        glow(c, z.x, -hh / 2, z.w * 1.4, '#ff5a1a', 0.8 * a + 0.2, 1.8);
        c.globalAlpha = Math.min(1, a * 2);
        for (let i = 0; i < 3; i++) { const k = 1 - i * 0.3, ww = (z.w / 2) * k; c.beginPath(); c.moveTo(z.x - ww, 10); for (let j = 0; j <= 8; j++) { const q = j / 8; c.lineTo(z.x - ww * (1 - q * q) + Math.sin(t * 30 + j) * 10, -hh * q * (0.7 + k * 0.3)); } for (let j = 8; j >= 0; j--) { const q = j / 8; c.lineTo(z.x + ww * (1 - q * q) + Math.sin(t * 27 + j) * 10, -hh * q * (0.7 + k * 0.3)); } c.fillStyle = ['#ff4a1a', '#ff9a2a', '#fff0a0'][i]; c.fill(); }
        break;
      }
      case 'burst': glow(c, z.x, -z.y, z.r * 1.5, '#ff8a2a', a); break;
      case 'spit': ellipse(c, z.x, -10, z.w / 2, 30 * a + 6, rgba('#c8f040', 0.7 * a)); break;
      default: if (z.dmg > 0) { c.fillStyle = `rgba(255,220,180,${a * 0.35})`; c.fillRect(z.x - z.w / 2, -Math.min(z.h, 900), z.w, Math.min(z.h, 900)); }
    }
    c.restore();
  }

  // ------------------------------------------------------------ THE END
  drawEndcard(c, cam) {
    const w = this.world, v = w.vars, W = this.w, H = this.h, t = w.dir.pt, n = v.mash;
    const k = Math.min(W / 1100, H / 620), cx = W / 2 + (hash(Math.floor(this.time * 40)) - 0.5) * 30 * this.trauma * this.opts.shake, cy = H * 0.45;
    const since = w.t - (v.mashT ?? -9);
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    const size = 150 * k;
    if (!v.broke) {
      const a = clamp((t - 0.4) / 1.8, 0, 1);
      c.save(); c.globalAlpha = a; c.translate(cx, cy); c.rotate(n ? (n === 1 ? -0.03 : 0.05) : 0);
      const jolt = since < 0.2 ? 1.06 : 1; c.scale(jolt, jolt);
      text(c, 'THE END', 0, size * 0.35, { size, font: SERIF, weight: 700, col: goldFill(c, size * 0.35, size), spacing: size * 0.08 });
      c.fillStyle = '#a07a30'; c.fillRect(-300 * k, size * 0.62, 600 * k, 2); c.fillRect(-300 * k, -size * 0.62, 600 * k, 2);
      if (!n) text(c, 'Here lies Zeus, son of Cronus, King of the Gods.', 0, size * 0.62 + 50 * k, { size: Math.max(15, 28 * k), col: '#a89a80', weight: 500 });
      // cracks of lightning spread with every objection
      const r = rng(4);
      for (let i = 0; i < n * 5; i++) { const an = r() * TAU, L = (120 + r() * 200) * k * (n === 2 ? 1.4 : 1); lightning(c, (r() - 0.5) * 200 * k, (r() - 0.5) * 40, Math.cos(an) * L * 1.5, Math.sin(an) * L * 0.8, { seed: i + 3, w: 3 * Math.max(0.7, k), branches: 1, a: 0.85 }); }
      if (n) glow(c, 0, 0, 200 * k * n, '#3a8aff', 0.35 + Math.max(0, 0.5 - since));
      c.restore();
      if (n) text(c, n === 1 ? '…no.' : 'I said NO.', cx, cy + size * 0.62 + 70 * Math.max(k, 0.7), { size: Math.max(20, 40 * k), col: '#bfe6ff', font: SERIF, stroke: '#000', sw: 10 * Math.max(k, 0.7) });
      else if (t > v.mashDelay) { const kn = (t - v.mashDelay) % 1.6; if (kn < 0.5) text(c, 'knock knock', cx + 260 * k, cy - size * 0.9, { size: Math.max(14, 24 * k), col: '#8a8070', weight: 500 }); }
      return;
    }
    const u = w.t - v.broke;
    c.fillStyle = rad(c, cx, cy, 10, Math.max(W, H) * 0.7, ['#2a4a9a', '#101a40', '#04040c']); c.fillRect(0, 0, W, H);
    c.save(); c.globalCompositeOperation = 'lighter'; c.translate(cx, cy + 80 * k); c.rotate(this.time * 0.15);
    for (let i = 0; i < 16; i++) { c.rotate(TAU / 16); poly(c, [0, 0, 1600, -90, 1600, 90], 'rgba(120,180,255,0.06)'); } c.restore();
    // shards of the old title
    const r = rng(8);
    if (u < 2) for (let i = 0; i < 40; i++) { const an = r() * TAU, sp = (300 + r() * 900) * k, d = sp * u, s = (8 + r() * 26) * k; c.save(); c.translate(cx + (r() - 0.5) * 600 * k + Math.cos(an) * d, cy + Math.sin(an) * d + 500 * u * u); c.rotate(u * (r() - 0.5) * 12); c.globalAlpha = clamp(2 - u, 0, 1); poly(c, [-s, -s * 0.5, s, -s * 0.2, 0, s], i % 2 ? '#f6cf6a' : '#fff0c0'); c.restore(); }
    const tall = H > W, ty = Math.max(size * 0.8, H * (tall ? 0.34 : 0.24)), s2 = size * 0.72;
    // Zeus, unimpressed
    const zf = tall ? Math.min(W / 190, 4 * k) : 2.3 * k, zs = zf * easeBack(clamp(u / 0.5, 0, 1)), feet = Math.min(H - 20, ty + 130 * k + 175 * zf);
    glow(c, cx, feet - 80 * zf, 130 * zf, '#58b8ff', 0.6);
    if (zs > 0.01) P.figure(c, this.lookFor(w.me), cx, feet, 1, { t: this.time, hold: 'bolt', act: u < 1.6 ? 'raise' : 'shrug', k: 1, talk: u > 1.6 && u < 3.4 }, { s: zs, boltCol: this.colFor(w.me), boltLen: u < 1.6 ? 80 : 96 });
    // THE "END"
    c.font = `800 ${s2}px ${SERIF}`;
    const w1 = c.measureText('THE ').width, w2 = c.measureText('END').width, wq = c.measureText('“').width + s2 * 0.08, tot = w1 + w2 + wq * 2;
    let x = cx - tot / 2; const o = { size: s2, font: SERIF, weight: 800, align: 'left', col: goldFill(c, ty, s2), stroke: '#1a0e08', sw: 8 * k };
    c.globalAlpha = clamp(u / 0.4, 0, 1);
    text(c, 'THE ', x, ty, o); x += w1;
    const q = clamp((u - 0.9) / 0.35, 0, 1), q2 = clamp((u - 1.25) / 0.35, 0, 1);
    const quote = (s, qx, qq) => { if (qq <= 0) return; c.save(); c.translate(qx + wq / 2, ty - (1 - easeIn(qq)) * 300 * k); c.scale(1.35, 1.35); text(c, s, 0, s2 * 0.2, { ...o, align: 'center', col: '#8fd4ff' }); c.restore(); };
    quote('“', x, q); x += wq; text(c, 'END', x, ty, o); x += w2; quote('”', x, q2);
    c.globalAlpha = 1;
    if (u > 1.7) { c.globalAlpha = clamp((u - 1.7) * 3, 0, 1); text(c, 'Immortal. Look it up.', cx, ty + 62 * Math.max(k, 0.6), { size: Math.max(18, 36 * k), col: '#cfeaff', stroke: '#0a1030', sw: 6, weight: 800 }); c.globalAlpha = 1; }
  }
}
function mist(c, x, w, h, col, a = 0.9) {
  c.save(); c.beginPath(); c.rect(x - w, -h * 1.2, w * 2, h * 1.2 + 400); c.clip();
  for (let i = -2; i <= 2; i++) puff(c, x + i * w * 0.3, 10, w * 0.55, col, a, (h / (w * 0.55)) * 1.1);
  c.restore();
}
const boughY = x => 520 + Math.sin(clamp((x - 200) / 1200, 0, 1) * Math.PI) * 50;
function drawBough(c, t) {
  const pts = []; for (let i = 0; i <= 16; i++) { const x = lerp(120, 1480, i / 16); pts.push([x, -boughY(x) - (i === 0 || i === 16 ? 120 : 0)]); }
  B.tube(c, pts, 16, 16, '#5a3e30', null, 5, '#3a2820');
  for (let i = 0; i < 46; i++) { const x = 160 + i * 28 + hash(i) * 20, y = -boughY(x) + (hash(i + 5) - 0.6) * 40; circle(c, x, y, 14 + hash(i + 2) * 14, ['#2c6044', '#3e7a48', '#24503a'][i % 3]); }
  for (let i = 0; i < 14; i++) circle(c, 200 + hash(i + 30) * 1200, -boughY(200 + hash(i + 30) * 1200) + (hash(i) - 0.5) * 30, 5, i % 2 ? '#ffd860' : '#ff9ab0');
}
function ink2(c, x) { B.ink(c, () => poly(c, [x - 26, -172, x + 26, -172, x + 12, -148, x - 12, -148]), '#a8783a', null, 4); }
