// Draws the world: the giant outside, the stage inside, and the HUD on the shell.
import { T } from './tuning.js';
import { ICONS, ICON, GOALS, TRICKS, PEOPLE, SKINS } from './content.js';
import { paintSet, hexA } from './set.js';
import { Fx } from './fx.js';
import { INK, TAU, FONT, BODY, PIX, rr, ell, circ, fs, line, curve, poly, star, heart, vgrad, glow, label, wrap, canvas, easeOut, easeBack, sat } from './paint.js';
import { drawPet, drawShadow } from './petart.js';
import { drawPerson, drawPoke, drawGrip } from './people.js';
import { drawProp, drawIcon, drawGerm, drawFly, drawWave, drawSyringe, drawBlock, drawBolt, drawPoop, drawBurger } from './props.js';
import { SCENES, paintScene } from './scenes.js';
import { maxZaps, has } from './sim.js';
import { clamp, lerp } from './rng.js';

const sceneCache = new Map();
const scene = id => { if (!sceneCache.has(id)) { if (sceneCache.size > 2) sceneCache.delete(sceneCache.keys().next().value); sceneCache.set(id, paintScene(id)); } return sceneCache.get(id); };
const spring = (o, k, target, dt, K = T.springK, D = T.springDamp) => { o[k + 'v'] = (o[k + 'v'] ?? 0) + ((target - o[k]) * K - (o[k + 'v'] ?? 0) * D) * dt; o[k] += o[k + 'v'] * dt; };

export class View {
  constructor(cv) {
    this.cv = cv; this.c = cv.getContext('2d');
    this.fx = new Fx(); this.time = 0;
    this.opts = { shake: 1, flash: 1, hud: true, text: 1, captions: true, motion: 1 };
    this.cam = null; this.keys = { jump: 'SPACE', beep: 'E', kick: 'SHIFT', poop: 'S', move: 'A D' }; this.touch = false;
    this.anim = new Map(); this.btn = ICONS.map(() => ({ o: 0, ov: 0, sq: 0 }));
    this.own = { near: 0, x: 0.5, talk: 0, bump: 0, slide: 0 };
    this.other = { near: 0, who: null, back: 1 };
    this.bubble = null; this.thought = null; this.banner = null; this.toasts = []; this.caption = null;
    this.shown = 0; this.cursorX = 0; this.hudLag = { tummy: 100, fun: 100 }; this.bump = {}; this.inset = { top: 0, bottom: 0, left: 0, right: 0 };
    this.quality = 1; this.flashA = 0; this.dark = null;
    this.resize(cv.clientWidth || 1280, cv.clientHeight || 720, 1);
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.layout();
  }

  get W() { return this.world?.W ?? 960; }
  get top() { return this.world?.top ?? T.iconY; }
  // Decide where the stage, the giant and the HUD live for this aspect ratio.
  layout() {
    const { w, h } = this, I = this.inset, W = this.W;
    const portrait = h > w * 1.05;
    const L = this.L = { portrait };
    const top = this.top - T.iconH - 40, bot = T.floorY + 30; // stage band in world units
    const bandH = bot - top;
    const u = L.u = portrait ? clamp(w / 400, 0.85, 1.3) : clamp(Math.min(w / 1280, h / 720), 0.62, 1.7);
    if (!portrait) {
      const short = L.short = h < 520;
      L.u = short ? 0.7 : Math.max(0.8, u);
      const floorPad = short ? 4 : 16 * L.u;
      const s = L.s = Math.min((w - 16) / (W + 20), (h * (short ? 0.6 : 0.56)) / bandH);
      L.ox = (w - W * s) / 2; L.oy = h - floorPad - bot * s;
      L.stageTop = L.oy + top * s;
      L.hud = { x: 0, y: I.top, w, h: 70 * L.u };
      L.side = L.ox;
      const pad = Math.max(18, 28 * L.u);
      // the corridor between the two HUD columns belongs to the giants
      L.colL = pad + 290 * L.u; L.colR = w - pad - 220 * L.u;
      if (this.bare) { L.colL = w * (this.bare[0] ?? 0.1); L.colR = w * (this.bare[1] ?? 0.9); }
      if (this.stageK) { L.s *= this.stageK; L.ox = (w - W * L.s) / 2; L.oy = h - floorPad - bot * L.s; L.stageTop = L.oy + top * L.s; L.side = L.ox; }
      const avail = L.stageTop;
      L.gs = clamp(Math.min(avail / 330, (L.colR - L.colL) / 520), 0.42, 2.2) * (this.giantK ?? 1);
      L.gx = (L.colL + L.colR) / 2; L.gy = Math.max(avail - 128 * L.gs, 168 * L.gs);
    } else {
      const hudH = 92 * u;
      const ctrl = this.touch ? clamp(h * 0.235, 150, 215) : 16;
      const fit = (w - 8) / W;
      // A wide room on a narrow screen (after rotating mid-day) pans after the pet.
      const s = L.s = W > 700 ? Math.max(fit, Math.min(w / 660, ((h - hudH - ctrl) * 0.5) / bandH)) : Math.min(fit, ((h - hudH - ctrl) * 0.6) / bandH);
      L.follow = W * s > w + 4;
      L.ox = (w - W * s) / 2;
      L.oy = h - ctrl - I.bottom - bot * s;
      L.stageTop = L.oy + top * s;
      L.hud = { x: 0, y: I.top, w, h: hudH };
      const avail = L.stageTop - hudH - I.top;
      L.gs = clamp(Math.min(avail / 400, w / 400), 0.4, 1.6);
      L.gx = w / 2; L.gy = L.stageTop - 125 * L.gs;
      L.ctrl = ctrl;
    }
    L.top = top; L.bot = bot;
    this.frame = null; this.pane = null;
  }

  bind(world, me) {
    this.world = world; this.me = me;
    this.layout();
    this.fx.clear(); this.anim.clear(); this.bubble = this.thought = this.banner = this.caption = null; this.toasts = [];
    this.own = { near: 0, x: 0.5, talk: 0, bump: 0, slide: 0, lean: 0 };
    this.other = { near: 0, who: null, back: 1, turn: 0 };
    this.shown = me?.score ?? 0; this.scoreBump = 0; this.cursorX = this.W / 2; this.press = 0;
    this.sceneId = world.day.scene; scene(this.sceneId);
    this.camX = this.W / 2; this.heartShake = 0; this.crowdJump = 0;
    this.btn.forEach(b => { b.o = 0; b.ov = 0; });
    this.frame = null;
  }
  A(p) {
    let a = this.anim.get(p);
    if (!a) { a = { sq: 0, sqv: 0, rot: 0, rotv: 0, walk: 0, lag: 0, lagv: 0, spin: 0, blink: 2, flash: 0, look: 0, lookY: 0 }; this.anim.set(p, a); }
    return a;
  }

  // ------------------------------------------------------------------ events → juice
  on(e) {
    const fx = this.fx, w = this.world, mine = !e.p || e.p === this.me, a = e.p ? this.A(e.p) : null;
    const pop = (k = 0.25) => { if (a && T.on.squash) { a.sq = k; a.sqv = 0; } };
    switch (e.type) {
      case 'jump': pop(0.24); fx.dust(e.x, e.y, 4); break;
      case 'doubleJump': pop(0.28); fx.ring(e.x, e.y, 46, '#fff', 0.3, 6); fx.burst(e.x, e.y, 6, { kind: 'puff', speed: 160, g: 0, color: 'rgba(255,255,255,.8)', size: 9, life: 0.35 }); break;
      case 'land': if (e.v > 300) { pop(-Math.min(0.3, e.v / 3200)); fx.dust(e.x, e.y, e.v > 900 ? 6 : 3); } break;
      case 'skid': fx.dust(e.x, e.y, 1, -e.p.face); break;
      case 'kick': pop(-0.12); if (e.air) a.spin = 1; fx.burst(e.x - e.dir * 20, e.y, 6, { kind: 'streak', dir: e.dir > 0 ? Math.PI : 0, spread: 0.7, speed: 500, g: 0, life: 0.22, size: 7, drag: 6 }); if (!e.air) fx.dust(e.x, e.y + 30, 4, -e.dir); break;
      case 'wallBonk': pop(-0.25); if (mine) fx.shake(0.15); break;
      case 'beep':
        pop(0.2); fx.ring(e.x, e.y, e.r, '#fff36b', 0.4, e.horn ? 14 : 9); fx.ring(e.x, e.y, e.r * 0.65, '#fff', 0.3, 5);
        if (mine || this.fx.r() < 0.3) fx.word(e.x + e.p.face * 50, e.y - 50, e.horn ? 'HONK!' : ['BEEP!', 'BEEP!', 'BWEEP!'][Math.floor(this.fx.r() * 3)], '#fff36b', e.horn ? 34 : 24, 0.6);
        if (e.horn && mine) fx.shake(0.25);
        this.own.bump = 1; break;
      case 'refuse': if (a) a.no = 0.3; if (mine && e.what === 'poop') fx.word(e.p.x, e.p.y - 90, 'Eat more first', '#e8dcff', 17, 0.7); if (mine && e.what === 'wait') fx.word(e.p.x, e.p.y - 90, 'Wires cooling…', '#8ff5ff', 17, 0.7); break;
      case 'noZap': if (mine) { fx.word(e.x, e.y + 40, 'Need a Zap! Beep instead', '#8ff5ff', 19, 1.1); this.bump.zap = 1; } break;
      case 'bonk': this.btn[e.i].ov = -520; fx.burst(e.x, e.y, 7, { kind: 'star', color: [ICONS[e.i].color, '#fff'], speed: 260, dir: Math.PI / 2, spread: 3, size: 6, life: 0.45 }); pop(-0.25); break;
      case 'steer': fx.ring(e.x, e.y - 40, 80, ICONS[e.i].color, 0.35, 10); break;
      case 'resist': fx.word(w.buttons[e.i].x, this.top + 40, 'NOPE!', '#ff7a7a', 28); fx.shake(0.2); break;
      case 'nag': fx.word(w.buttons[w.owner.cursor]?.x ?? e.p.x, this.top + 36, '+ time', '#fff36b', 18, 0.6); break;
      case 'hack': fx.burst(e.x, e.y - 40, 16, { kind: 'pix', color: ['#5ff5ff', '#fff', '#b48cff'], speed: 380, g: 200, size: 9, life: 0.5 }); fx.word(e.x, e.y + 44, 'HACKED!', '#5ff5ff', 24, 0.8); if (mine) fx.shake(0.18); break;
      case 'press': this.press = 1; this.pressI = e.i; this.btn[e.i].ov = 600; fx.shake(0.22); fx.ring(e.x, e.y - 40, 100, '#fff', 0.4, 12); break;
      case 'fire': this.btn[e.i].glow = 1; fx.burst(e.x, e.y, 10, { kind: 'pix', color: [ICONS[e.i].color, '#fff'], speed: 300, dir: Math.PI / 2, spread: 2.5, size: 8 }); break;
      case 'trained': fx.burst(e.x, e.y - 40, 10, { kind: 'heart', color: ['#ff4f7a', '#ff8fb0'], speed: 380, g: 300, size: 8, life: 0.9 }); this.bump.train = 1; break;
      case 'learned': this.toast(`${PEOPLE[w.owner.who].name} learned ${ICONS[ICON[e.id]].name}!`, ICONS[ICON[e.id]].color, e.id); break;
      case 'score':
        if (mine) {
          this.scoreBump = 1;
          const big = e.style >= 2;
          if (e.label?.startsWith('JUGGLE')) fx.words = fx.words.filter(o => !/^(JUGGLE|BOP)/.test(o.text));
          if (e.label) fx.word(e.x, Math.max(e.y, this.top + 40), `${e.label} +${e.pts}`, big ? '#ffd23f' : '#fff', big ? 30 : 21, big ? 1.2 : 0.85);
          else fx.word(e.x, e.y, `+${e.pts}`, '#fff6c0', 18, 0.6);
        } else if (e.label && e.style >= 2 && this.world.pets.length < 7) fx.word(e.x, e.y, e.label, '#e0d8ff', 16, 0.7);
        break;
      case 'mult': if (mine) { this.bump.mult = 1; } break;
      case 'comboLost': if (mine) this.bump.lost = 1; break;
      case 'zap': if (mine) { this.bump.zap = 1; fx.burst(e.p.x, e.p.y - 40, 6, { kind: 'spark', color: '#5ff5ff', speed: 200, g: 0 }); } break;
      case 'eat':
        pop(0.18); fx.burst(e.x, e.y, 9, { kind: 'dot', color: e.kind === 'cake' ? ['#ff8fc4', '#fff', '#8fd8ff'] : e.kind === 'gold' ? ['#ffd23f', '#fff'] : ['#f5c27a', '#fff', '#e8892e'], speed: 260, size: 5 });
        if (e.caught) fx.burst(e.x, e.y, 5, { kind: 'star', color: '#ffd23f', speed: 300, size: 7, g: 300 });
        if (e.kind === 'gold') { fx.ring(e.x, e.y, 140, '#ffd23f', 0.5, 14); fx.shake(0.3); }
        if (mine) this.bump[e.kind === 'cake' ? 'fun' : 'tummy'] = 1; break;
      case 'grab': pop(0.12); break;
      case 'lick': fx.beams.push({ x0: e.p.x, y0: e.p.y - 26, x1: e.x, y1: e.y, t: 0, life: 0.18 }); break;
      case 'pickup': fx.burst(e.x, e.y - 20, 8, { kind: 'spark', color: e.kind === 'heart' ? '#ff4f6d' : e.kind === 'coin' ? '#ffd23f' : '#5ff5ff', speed: 220, g: 0 }); break;
      case 'bop': fx.ring(e.x, e.y, 44, '#fff', 0.22, 6); pop(0.15); if (mine) this.bump.fun = 1; if (e.hard) fx.burst(e.x, e.y, 6, { kind: 'star', color: '#fff', speed: 300, size: 5, life: 0.35 }); break;
      case 'ballPop': case 'fizzle': fx.burst(e.x, e.y, 8, { kind: 'puff', color: 'rgba(255,255,255,.8)', speed: 140, g: -50, size: 10, life: 0.4 }); break;
      case 'boot': fx.burst(e.x, e.y, 5, { kind: 'star', color: '#fff', speed: 260, size: 5, life: 0.3 }); break;
      case 'poop': pop(-0.25); fx.burst(e.x, e.y - 10, 5, { kind: 'puff', color: 'rgba(190,150,110,.7)', speed: 120, g: -60, size: 10 }); break;
      case 'rocket': fx.burst(e.x, e.y, 18, { kind: 'dot', color: ['#ff6a2a', '#ffd23f', '#ff3f2a'], speed: 380, dir: Math.PI / 2, spread: 1.2, g: 200, size: 9 }); fx.shake(0.3); break;
      case 'explode': fx.ring(e.x, e.y, 170, '#ffb03a', 0.4, 18); fx.burst(e.x, e.y, 26, { color: ['#ff6a2a', '#ffd23f', '#ff3f2a', '#7a4a30'], speed: 560, size: 11, g: 500 }); fx.burst(e.x, e.y, 8, { kind: 'puff', color: 'rgba(90,60,70,.6)', speed: 200, g: -80, size: 22, life: 0.7 }); fx.shake(0.5); fx.mark(e.x, '#3a2030', 60); break;
      case 'splatter': fx.burst(e.x, e.y, 12, { kind: 'blob', color: e.kind === 'poop' ? '#9a6240' : '#f5c27a', speed: 340, size: 6, g: 900 }); break;
      case 'splat': {
        const col = e.kind === 'fly' ? ['#5a5480', '#ff4f6d'] : e.kind === 'glitch' ? ['#ff3ff0', '#3ff0ff'] : ['#9be03a', '#d4ff8a', '#6cb52a'];
        fx.burst(e.x, e.y, 14, { kind: 'blob', color: col, speed: 420, size: 7, g: 1000, dir: e.dir > 0 ? -0.6 : -2.5, spread: 2.6 });
        fx.burst(e.x, e.y, 5, { kind: 'star', color: '#fff', speed: 320, size: 7, g: 200, life: 0.4 });
        fx.ring(e.x, e.y, 60, '#fff', 0.25, 8); if (e.kind === 'germ') fx.mark(e.x, '#6cb52a', 34);
        if (mine) fx.shake(0.22); break;
      }
      case 'stun': fx.burst(e.x, e.y, 3, { kind: 'star', color: '#fff36b', speed: 150, size: 6, g: 0 }); break;
      case 'shoved': pop(-0.3); fx.burst(e.x, e.y, 8, { kind: 'star', color: ['#fff', '#ffd23f'], speed: 340, size: 7 }); fx.word(e.x, e.y - 50, 'BONK!', '#ffb0c0', 24, 0.7); if (mine || e.by === this.me) fx.shake(0.25); break;
      case 'hurt': a.flash = T.flashSec * 1.5; pop(-0.3); fx.burst(e.x, e.y, 10, { kind: 'star', color: ['#ff4f6d', '#fff'], speed: 380, size: 8 }); if (mine) { fx.shake(0.55); this.hurtA = 1; this.heartShake = 1; } break;
      case 'ward': case 'blocked': fx.ring(e.x, e.y, 70, '#fff07a', 0.4, 8); if (e.type === 'ward') fx.word(e.x, e.y - 50, 'Who, me?', '#fff07a', 22); break;
      case 'faint': fx.burst(e.x, e.y, 20, { kind: 'pix', color: ['#fff', '#ff8fb0', '#5ff5ff'], speed: 400, size: 10, life: 0.9 }); break;
      case 'respawn': fx.ring(e.x, e.y, 80, '#fff', 0.4, 8); break;
      case 'swept': case 'jabbed': pop(-0.3); a.spin = 1; if (mine) { fx.shake(0.35); fx.word(e.x, e.y - 60, e.type === 'swept' ? 'FLUSHED!' : 'OUCH, RUDE!', '#8fdcff', 26); } fx.burst(e.x, e.y, 12, { color: e.type === 'swept' ? ['#8fe8ff', '#fff'] : ['#d0a8ff', '#fff'], speed: 360, size: 6, g: 900 }); break;
      case 'washed': fx.burst(e.x, e.y, 8, { color: ['#bff0ff', '#fff'], speed: 300, size: 6, g: 900 }); break;
      case 'surf': fx.burst(e.x, e.y, 16, { color: ['#bff0ff', '#fff'], speed: 400, size: 6, g: 900, spread: 2 }); break;
      case 'needle': fx.shake(0.35); fx.burst(e.x, e.y - 6, 14, { kind: 'spark', color: ['#d0a8ff', '#fff'], speed: 420, spread: 3, size: 8, g: 400 }); fx.ring(e.x, e.y - 10, 120, '#d0a8ff', 0.35, 10); break;
      case 'poke': fx.shake(0.5); fx.dust(e.x - 40, e.y, 6, -1); fx.dust(e.x + 40, e.y, 6, 1); fx.ring(e.x, e.y - 20, 110, '#fff', 0.3, 10); break;
      case 'drop': fx.shake(0.25); fx.burst(e.x, e.y - 20, 10, { kind: 'conf', color: ['#ff5d5d', '#ffc93f', '#4fc3f7'], speed: 380, spread: 2.6, g: 1200, life: 0.7 }); break;
      case 'glitchZap': fx.shake(0.25); fx.burst(e.x, e.y - 100, 16, { kind: 'pix', color: ['#ff3ff0', '#3ff0ff', '#fff'], speed: 400, size: 10, g: 0, life: 0.4 }); break;
      case 'shakeGo': fx.shake(0.5); break;
      case 'say': this.speak(e); break;
      case 'think': if (this.opts.captions) this.thought = { text: e.text, t: 0, life: 2.6 }; break;
      case 'goal': this.toast(`Goal: ${e.text}  +500`, '#8bd450', 'star'); break;
      case 'zoomies': if (mine) { this.showBanner('ZOOMIES!', 'Free hacks · double points', '#ff8fc4', 1.6); fx.confetti(e.p.x, e.p.y - 40, 40); } break;
      case 'busted': this.showBanner(e.who === 'dad' ? 'YOU WOKE DAD!' : 'BUSTED!', e.who === 'dad' ? 'Hide your beeps' : 'Confiscated for a bit', '#ff6b6b', 1.8); fx.shake(0.6); this.other.who = e.who; break;
      case 'lookWarn': this.cap('[Mrs Pruitt clears her throat]', 1.6); break;
      case 'look': this.cap('Shh! No beeping, no hacking', T.lookSec); break;
      case 'dadStir': this.cap('[Floorboards creak in the hall]', 2); break;
      case 'shakeWarn': this.cap(w.jail ? '[Mrs Pruitt shakes the egg]' : 'Hold on! Shake incoming!', 1.4); break;
      case 'waveWarn': this.cap(e.side < 0 ? '◀ Flush incoming! Jump!' : 'Flush incoming! Jump! ▶', 1.3); break;
      case 'waveGo': fx.shake(0.15); break;
      case 'pokeWarn': break;
      case 'trickDone': this.crowdJump = 1; fx.confetti(e.x, e.y, 36); fx.confetti(100, 300, 16); fx.confetti(this.W - 100, 300, 16); this.bump.trick = 1; break;
      case 'trickFail': fx.word(this.me.x, this.me.y - 100, 'Tough crowd…', '#c8c0e0', 24, 1.2); break;
      case 'trickNew': this.bump.trick = 1; break;
      case 'stolen': fx.word(e.x, e.y - 60, 'SNATCHED!', '#ff9a9a', 20, 0.8); break;
      case 'rivalSteer': fx.word(e.x, e.y + 44, `${e.p.name}!`, '#ffc0d0', 18, 0.8); break;
      case 'goldIn': this.cap('A golden snack is dropping!', 1.8); break;
      case 'peerIn': if (this.time > 0) this.toast(`${e.p.name} moved in`, '#8ff5ff', 'star'); break;
      case 'peerOut': this.toast(`${e.p.name} moved out`, '#c8c0e0', 'star'); break;
      case 'party': this.showBanner('PET PARTY!', 'Double points for everyone', '#ffd23f', 1.8); fx.confetti(this.W / 2, 300, 70, 800); break;
      case 'dayEnd': fx.confetti(this.W / 2, 320, 80, 800); break;
    }
  }
  speak(e) {
    if (this.bubble && this.bubble.t < 1.0 && (this.bubble.pri ?? 0) > (e.pri ?? 0)) return;
    this.bubble = { text: e.text, who: e.who, t: 0, life: clamp(1.3 + e.text.length * 0.05, 1.8, 3.2), pri: e.pri };
  }
  toast(text, color, icon) { this.toasts.push({ text, color, icon, t: 0 }); if (this.toasts.length > 3) this.toasts.shift(); }
  cap(text, life = 1.5) { this.caption = { text, t: 0, life }; }
  showBanner(text, sub = '', color = '#ffd23f', life = 2.2) { this.banner = { text, sub, color, life, t: 0 }; }

  // ------------------------------------------------------------------ per-frame easing
  update(dt) {
    const w = this.world; if (!w) return;
    this.time += dt;
    this.fx.update(dt);
    const o = w.owner;
    const here = o.state !== 'away' && o.state !== 'leave';
    const k = 1 - Math.exp(-dt * (here ? 9 : 5));
    this.own.near += ((here && !w.jail ? 1 : 0) - this.own.near) * k;
    const focus = o.cursor >= 0 && here ? w.buttons[o.cursor].x / this.W : (this.me ? this.me.x / this.W : 0.5);
    this.own.x += (0.5 + (focus - 0.5) * 0.55 - this.own.x) * (1 - Math.exp(-dt * 3));
    this.own.bump = Math.max(0, this.own.bump - dt * 4);
    if (o.cursor >= 0) { const tx = w.buttons[o.cursor].x; this.cursorX += (tx - this.cursorX) * (1 - Math.exp(-dt * 22)); }
    this.press = Math.max(0, this.press - dt * 2.6);
    // the second adult
    let who = null, near = 0;
    if (w.jail) { who = w.jail.who; near = 1; }
    else if (w.day.look) { who = 'pruitt'; near = w.look.state === 'look' ? 0.75 : w.look.state === 'warn' ? 0.4 : 0.25; }
    else if (w.day.night && w.noise > 0.45) { who = 'dad'; near = 0.15 + (w.noise - 0.45) * 0.5; }
    if (who) this.other.who = who;
    this.other.near += (near - this.other.near) * (1 - Math.exp(-dt * 8));
    const turned = w.jail || w.look.state === 'look' ? 0 : w.look.state === 'warn' ? 0.3 : 1;
    this.other.back = w.day.look ? turned : 0;

    for (const b of this.btn) { spring(b, 'o', 0, Math.min(dt, 0.033), 420, 14); b.glow = Math.max(0, (b.glow ?? 0) - dt * 2.5); }
    for (const p of w.pets) {
      const a = this.A(p), d = Math.min(dt, 0.033);
      spring(a, 'sq', 0, d);
      const tv = clamp(p.vx / 2400, -0.16, 0.16) * (p.kickT > 0 ? 1.8 : 1);
      spring(a, 'rot', p.tumble > 0 ? Math.sin(this.time * 20) * 0.4 : tv, d, 200, 18);
      spring(a, 'lag', clamp(p.vx * 0.03, -16, 16) * p.face, d, 120, 9);
      a.walk += Math.abs(p.vx) * dt * 0.045 * (p.ground ? 1 : 0);
      a.spin = Math.max(0, a.spin - dt * 3.6);
      a.flash -= dt; a.no = Math.max(0, (a.no ?? 0) - dt);
      a.blink -= dt; if (a.blink < -0.12) a.blink = 1.5 + ((p.id * 7 + this.time * 13) % 3);
      // eyes find something interesting
      let tx = p.x + p.face * 100, ty = p.y - 40, best = 330;
      for (const q of w.props) { if (q.kind === 'poop') continue; const dd = Math.abs(q.x - p.x); if (dd < best) { best = dd; tx = q.x; ty = q.y - 20; } }
      for (const q of w.pests) { const dd = Math.abs(q.x - p.x); if (dd < best) { best = dd; tx = q.x; ty = q.y - 20; } }
      if (best === 330 && here) { tx = o.cursor >= 0 ? w.buttons[o.cursor].x : p.x; ty = 0; }
      a.look += (clamp(((tx - p.x) / 80) * p.face, -1, 1) - a.look) * (1 - Math.exp(-dt * 12));
      a.lookY += (clamp((ty - (p.y - 36)) / 80, -1, 1) - a.lookY) * (1 - Math.exp(-dt * 12));
      if ((p.rush > 0 || p.zoomies > 0) && Math.abs(p.vx) > 200 && this.fx.r() < 0.5) this.fx.add({ x: p.x - p.face * 20, y: p.y - 20 - this.fx.r() * 30, kind: p.zoomies > 0 ? 'star' : 'spark', color: p.zoomies > 0 ? `hsl(${(this.time * 400) % 360},100%,70%)` : '#ffb0d8', size: 6, life: 0.35, vx: -p.vx * 0.2 });
    }
    for (const key of ['bubble', 'thought', 'banner', 'caption']) { const b = this[key]; if (b && (b.t += dt) > b.life) this[key] = null; }
    for (const t of this.toasts) t.t += dt;
    this.toasts = this.toasts.filter(t => t.t < 2.8);
    for (const key in this.bump) this.bump[key] = Math.max(0, this.bump[key] - dt * 3);
    this.hurtA = Math.max(0, (this.hurtA ?? 0) - dt * 2.5); this.heartShake = Math.max(0, this.heartShake - dt * 2);
    this.scoreBump = Math.max(0, this.scoreBump - dt * 5); this.crowdJump = Math.max(0, this.crowdJump - dt * 1.5);
    if (this.me) {
      const diff = this.me.score - this.shown;
      this.shown = Math.abs(diff) < 2 || diff < 0 ? this.me.score : this.shown + diff * (1 - Math.exp(-dt * 10)) + 1;
      for (const n of ['tummy', 'fun']) { const v = this.me[n]; this.hudLag[n] = v > this.hudLag[n] ? v : Math.max(v, this.hudLag[n] - dt * (this.hudLag[n] - v > 12 ? 14 : 30)); if (this.hudLag[n] - v < 0.6) this.hudLag[n] = v; }
      this.camX += (this.me.x - this.camX) * (1 - Math.exp(-dt * 4));
    }
  }

  // ------------------------------------------------------------------ drawing
  toScreen(x, y) { return [this.L.ox + x * this.L.s, this.L.oy + y * this.L.s]; }

  draw(alpha = 1) {
    const c = this.c, w = this.world, L = this.L;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.globalAlpha = 1;
    if (!w) { c.fillStyle = '#2a1840'; c.fillRect(0, 0, this.w, this.h); return; }
    if (L.follow) { const half = this.w / 2 / L.s; const cx = clamp(this.camX, half - 6, this.W - half + 6); L.ox = this.w / 2 - cx * L.s; }
    const tr = this.fx.trauma ** 2 * this.opts.shake, t = this.time;
    const sx = (Math.sin(t * 71) + Math.sin(t * 43)) * 0.5 * tr * this.w * T.shakeMaxFrac, sy = (Math.sin(t * 59) + Math.sin(t * 37)) * 0.5 * tr * this.w * T.shakeMaxFrac;
    const tilt = w.tilt * 0.07 * this.opts.motion * Math.max(0.25, this.opts.shake);
    c.save();
    if (this.cam) { const z = this.cam.zoom ?? 1; c.translate(this.w / 2 + (this.cam.dx ?? 0), this.h / 2 + (this.cam.dy ?? 0)); c.rotate(this.cam.rot ?? 0); c.scale(z, z); c.translate(-(this.cam.x ?? this.w / 2), -(this.cam.y ?? this.h / 2)); }
    c.translate(sx, sy);
    if (tr > 0.001 || tilt) { c.translate(this.w / 2, this.h / 2); c.rotate(tilt + Math.sin(t * 31) * tr * T.shakeMaxDeg * 0.0175); const z = 1 + Math.abs(tilt) * 1.2; c.scale(z, z); c.translate(-this.w / 2, -this.h / 2); }

    this.drawOutside(c);
    // stage transform
    c.save(); c.translate(L.ox, L.oy); c.scale(L.s, L.s);
    this.drawStageBack(c);
    this.drawStage(c, alpha);
    c.restore();
    this.drawShell(c);
    c.restore();

    if (this.hurtA > 0 && this.opts.flash > 0) {
      const g = c.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.35, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.7);
      g.addColorStop(0, 'rgba(255,40,80,0)'); g.addColorStop(1, `rgba(255,40,80,${0.5 * this.hurtA * this.opts.flash})`);
      c.fillStyle = g; c.fillRect(0, 0, this.w, this.h);
    }
    this.topUsed = 0;
    if (this.opts.hud) { this.drawHud(c); this.drawBubble(c); this.drawBanner(c); }
    else if (this.opts.bubbles) this.drawBubble(c);
    if (this.overlay) this.overlay(c, this);
  }

  drawOutside(c) {
    const w = this.world, L = this.L, S = SCENES[this.sceneId], sc = scene(this.sceneId), o = w.owner, t = this.time;
    const night = this.sceneId === 'night';
    // cover
    const k = Math.max(this.w / 1600, (L.portrait ? this.h * 0.75 : this.h) / 1000) * (1 + this.own.near * 0.04);
    const par = (this.own.x - 0.5) * -30 * this.opts.motion;
    const cx = this.w / 2 + par, cy = L.portrait ? this.h * 0.36 : this.h / 2;
    c.fillStyle = S.tint; c.fillRect(-100, -100, this.w + 200, this.h + 200);
    c.drawImage(sc.cv, cx + (sc.x - 800) * k, cy + (sc.y - 500) * k, sc.w * k, sc.h * k);

    const gs = L.gs, near = easeOut(sat(this.own.near));
    const talking = who => (this.bubble && this.bubble.who === who && this.bubble.t < Math.min(1.4, this.bubble.text.length * 0.05) ? 1 : 0);
    const lookX = this.me ? clamp((this.me.x / this.W - this.own.x) * 3, -1, 1) : 0;

    // second giant: teacher or dad
    const oth = this.other;
    const drawOther = () => {
      if (!oth.who || oth.near < 0.02) return;
      const n = oth.near, isLook = !!w.day.look;
      const homeX = L.portrait ? this.w * 0.25 : L.colL + 95 * gs, frontX = L.portrait ? L.gx : this.nearX(0.5);
      const adv = sat((n - 0.25) / 0.75);
      const x = lerp(homeX, w.jail ? frontX : lerp(homeX, frontX, 0.45), w.jail ? sat(n * 1.2 - 0.2) : adv);
      const s = gs * lerp(0.62, 1.05, adv);
      const y = L.stageTop - lerp(150, 125, adv) * s - (1 - adv) * 30 * gs + (oth.who === 'dad' && !w.jail ? (0.62 - n) * 260 * gs : 0);
      let mood = w.jail ? 'angry' : w.look.state === 'look' ? 'sus' : w.look.state === 'warn' ? 'sus' : oth.who === 'dad' ? 'tired' : 'idle';
      const jit = w.look.state === 'warn' && isLook ? Math.sin(t * 50) * 3 : 0;
      this.otherPos = [x, y, s];
      drawPerson(c, oth.who, { x: x + jit, y, s, t, mood, talk: talking(oth.who), back: oth.back, lookX: lookX, lookY: 0.6 });
      if (isLook && w.look.state === 'warn') label(c, '?', x + 90 * s, y - 120 * s, 90 * s + 10, '#ffd23f');
      if (isLook && w.look.state === 'look') label(c, '!', x + 120 * s, y - 110 * s, 90 * s + 10, '#ff5d5d');
    };

    if (w.show) this.drawCrowd(c, 0);
    const front = oth.near > 0.8;
    if (!front) drawOther(false);

    // the owner
    if (!(w.jail && oth.near > 0.9)) {
      const awayX = L.portrait ? this.w * 0.7 : w.show ? L.gx + 60 * gs : L.colR - 150 * gs;
      const nearX = this.nearX(this.own.x);
      let x = lerp(awayX, nearX, near), s = gs * lerp(0.66, 1.08, near), y = lerp(L.stageTop - 105 * gs, L.gy, near);
      let mood = o.mood, rot = 0;
      if (w.jail) { x = L.portrait ? this.w * 0.86 : L.colR - 70 * gs; mood = 'sad'; }
      if (!here(o) && !w.jail) mood = night ? 'sleep' : o.who === 'tank' ? (w.hazards.length || w.shake ? 'happy' : 'idle') : w.day.look ? 'sus' : 'idle';
      if (o.who === 'tank' && (w.shake || w.hazards.some(h => h.kind === 'poke'))) { s = Math.max(s, gs * 0.85); mood = 'wow'; y = Math.min(y, L.gy + 10); if (w.shake) rot = Math.sin(t * 30) * 0.12; }
      if (w.show) { s = Math.max(s, gs * 0.8); if (!here(o)) mood = this.crowdJump > 0 ? 'wow' : 'happy'; y = Math.min(y, L.stageTop - 120 * gs); }
      if (night && near < 0.5) rot = -0.35 * (1 - near * 2);
      y -= this.own.bump * 8 * gs * (near < 0.5 ? 1 : 0.3);
      if (this.press > 0) y += Math.sin(this.press * Math.PI) * 10 * gs;
      this.ownPos = [x, y, s];
      if (night && near < 0.6) { // pillow
        c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); rr(c, -190, -150, 380, 300, 90); fs(c, '#aab0f0', 7); c.restore();
      }
      drawPerson(c, o.who, { x, y, s, t, mood, rot, talk: talking(o.who), lookX: near > 0.5 ? lookX : -0.6, lookY: near > 0.5 ? 0.8 : 0.2, bed: night });
      if (night && near < 0.6) {
        c.save(); c.globalAlpha = 1 - near * 1.6; c.translate(x, y + 150 * s); rr(c, -260 * s, 0, 520 * s, 400 * s, 60 * s); fs(c, '#4a6ac0', 5); for (let i = 0; i < 5; i++) { star(c, (-180 + i * 90) * s, (50 + (i % 2) * 40) * s, 14 * s); fs(c, '#ffe27a', 0); } c.restore();
        for (let i = 0; i < 3; i++) { const q = (t * 0.5 + i / 3) % 1; c.globalAlpha = 1 - q; label(c, 'Z', x + (90 + q * 80) * s, y - (80 + q * 130) * s, (30 + q * 40) * s + 6, '#cfe0ff'); } c.globalAlpha = 1;
      }
      // attention pips over an absent owner
      if (o.state === 'away' && !w.jail && o.att > 0.02) {
        const need = w.day.beeps ?? T.beepsToCall, n = w.mode === 'party' ? (w.attNeed ?? 3) : need;
        for (let i = 0; i < n; i++) { const on = o.att >= (i + 1) / n - 0.01 || o.att > i / n + 0.05; const px = x + (i - (n - 1) / 2) * 30, py = y - 175 * s - 6; circ(c, px, Math.max(py, L.hud.h + 16), 11); fs(c, on ? '#fff36b' : 'rgba(42,24,64,.5)', 3.5); }
      }
    }
    if (front) drawOther(true);
    if (w.show) this.drawCrowd(c, 1);

    // glass haze keeps the giants behind the action
    c.fillStyle = S.haze; c.fillRect(-100, -100, this.w + 200, this.h + 200);
    if (night) { c.fillStyle = 'rgba(30,30,110,.28)'; c.fillRect(-100, -100, this.w + 200, this.h + 200); }
  }

  // Where a visiting giant's head sits. On wide screens they keep left of
  // centre so their speech bubble has the right-hand side.
  nearX(f) {
    const L = this.L;
    if (L.portrait) return L.gx + (f - 0.5) * this.w * 0.5;
    const span = L.colR - L.colL;
    return L.colL + Math.max(125 * L.gs, span * 0.3) + (f - 0.5) * span * 0.35;
  }

  drawCrowd(c, layer) {
    const w = this.world, L = this.L, t = this.time, hype = (w.show?.crowd ?? 50) / 100;
    const n = L.portrait ? 5 : 9, y0 = L.stageTop + (layer ? 40 : -10) * L.u;
    const skins = ['#ffcfa3', '#c98d6c', '#8d5a3c', '#f2d0b0', '#e0a880'], hairs = ['#2a1a14', '#e8a13a', '#7a3f1d', '#c8452a', '#1a1a2a'];
    if (layer) return;
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n; if (Math.abs(f - 0.5) < 0.08 && !L.portrait) continue;
      const s = L.gs * (0.42 + ((i * 7) % 3) * 0.05) * (L.portrait ? 0.8 : 1.15);
      const jump = Math.abs(Math.sin(t * (4 + hype * 6) + i * 1.7)) * (6 + hype * 16 + this.crowdJump * 40) * s;
      const x = f * this.w + (i % 2) * 10, y = y0 - 70 * s - jump - (i % 2) * 26 * s;
      c.save(); c.translate(x, y); c.scale(s, s);
      rr(c, -80, 50, 160, 300, 60); fs(c, ['#ff6f61', '#4fc3f7', '#8bd450', '#b48cff', '#ffb52e'][i % 5], 7);
      if (this.crowdJump > 0 || hype > 0.7) for (const d of [-1, 1]) { line(c, [d * 60, 90, d * 105, -20 - jump], 34); line(c, [d * 60, 90, d * 105, -20 - jump], 22, skins[i % 5]); }
      if (i % 3 === 0) { circ(c, -62, -30, 30); fs(c, hairs[i % 5], 7); circ(c, 62, -30, 30); fs(c, hairs[i % 5], 7); }
      circ(c, 0, 0, 70); fs(c, skins[(i * 2) % 5], 7);
      c.beginPath(); c.arc(0, -8, 74, Math.PI * 1.02, Math.PI * 1.98); c.quadraticCurveTo(20, -20 - (i % 3) * 14, -73, -14); fs(c, hairs[(i * 3) % 5], 7);
      const up = this.crowdJump > 0.1 || hype > 0.55;
      for (const d of [-1, 1]) { if (up) curve(c, d * 24 - 10, 14, d * 24, 0, d * 24 + 10, 14, 7); else { circ(c, d * 24, 10, 8); fs(c, INK, 0); } }
      if (up) { c.beginPath(); c.arc(0, 30, 18, 0, Math.PI); c.closePath(); fs(c, '#7a1636', 5); } else { ell(c, 0, 40, 8, 9); fs(c, '#7a1636', 4); }
      c.restore();
    }
  }

  // Back wall, floor and side guts of the toy.
  drawStageBack(c) {
    const L = this.L, w = this.world, W = this.W;
    const railY = this.top - T.iconH - 22;
    if (!this.pane) {
      const ext = L.follow ? 80 : L.ox / L.s + 80;
      const x0 = -Math.max(80, ext), x1 = W + Math.max(80, ext), y0 = railY - 40, y1 = Math.max(T.floorY + 60, (this.h - L.oy) / L.s + 60);
      const yb = L.portrait ? T.floorY + 60 : y1;
      this.pane = paintSet(this.sceneId, SCENES[this.sceneId], W, this.top, x0, x1, y0, yb, Math.min(2, L.s * this.dpr, 3000 / (x1 - x0)));
    }
    const p = this.pane;
    c.drawImage(p.cv, p.x, p.y, p.w, p.h);
    this.fx.drawMarks(c);
    if (w.me?.zoomies > 0 || w.party) {
      c.fillStyle = `hsla(${(this.time * 240) % 360},100%,65%,${0.16 + 0.06 * Math.sin(this.time * 10) * this.opts.flash})`;
      c.fillRect(0, railY, W, T.floorY - railY);
    }
  }

  drawStage(c, al) {
    const w = this.world, t = this.time, o = w.owner;
    const ip = (q, k) => q['p' + k] + (q[k] - q['p' + k]) * al;
    const choosing = o.state === 'choose' && o.cursor >= 0;

    // ---- telegraphs on the floor ----
    for (const h of w.hazards) {
      if (h.t >= 0 && h.kind !== 'wave') continue;
      const k = sat(1 + h.t / h.warn);
      if (h.kind === 'wave') {
        if (h.t < 0) {
          const x = h.dir > 0 ? 46 : this.W - 46, on = Math.sin(t * 30) > -0.3 || this.opts.flash < 0.5;
          c.save(); c.translate(x, T.floorY - 60); c.scale(h.dir, 1);
          for (let i = 0; i < 3; i++) { c.globalAlpha = on ? 1 - i * 0.25 : 0.5; line(c, [i * 34 - 20, -30, i * 34 + 6, 0, i * 34 - 20, 30], 20); line(c, [i * 34 - 20, -30, i * 34 + 6, 0, i * 34 - 20, 30], 11, '#5fd0ff'); }
          c.restore(); c.globalAlpha = 1;
          c.fillStyle = `rgba(80,190,255,${0.12 + k * 0.12})`; c.fillRect(0, T.floorY - T.waveH, this.W, T.waveH);
        }
        continue;
      }
      if (h.t < -h.warn) continue;
      const friendly = h.kind === 'needle' && h.track;
      const hw = h.kind === 'poke' ? T.pokeW / 2 : h.kind === 'drop' ? 40 : friendly ? 110 : T.needleW / 2 + 8;
      const col = friendly ? '120,230,120' : h.kind === 'needle' ? '190,110,255' : '255,60,90';
      c.fillStyle = `rgba(${col},.16)`; c.fillRect(h.x - hw, this.top - 80, hw * 2, T.floorY - this.top + 80);
      c.fillStyle = `rgba(${col},.30)`; c.fillRect(h.x - hw, T.floorY - (T.floorY - this.top + 80) * k, hw * 2, (T.floorY - this.top + 80) * k);
      c.setLineDash([12, 9]); c.lineDashOffset = -t * 40; line(c, [h.x - hw, this.top - 80, h.x - hw, T.floorY], 3.5, `rgb(${col})`); line(c, [h.x + hw, this.top - 80, h.x + hw, T.floorY], 3.5, `rgb(${col})`); c.setLineDash([]);
      ell(c, h.x, T.floorY, hw, 10); fs(c, `rgba(${col},.6)`, 3);
      if (!friendly) { const s = 1 + Math.sin(t * 25) * 0.08; c.save(); c.translate(h.x, T.floorY - 120); c.scale(s, s); poly(c, [0, -26, 26, 20, -26, 20]); fs(c, '#ffd23f', 5); label(c, '!', 0, 6, 30, INK, { lw: 0 }); c.restore(); }
    }
    for (const q of w.pests) if (q.kind === 'glitch') this.drawGlitch(c, q);

    // ---- rail and buttons ----
    this.drawButtons(c, choosing);

    // ---- shadows ----
    const sh = (x, y, r) => { const hgt = sat((T.floorY - y) / 300); drawShadow(c, x, T.floorY + 3, r * (1 - hgt * 0.5), 0.28 * (1 - hgt * 0.6)); };
    for (const q of w.props) if (!(q.delay > 0) && !q.claimed) sh(q.x, q.y, q.kind === 'crumb' ? 12 : 20);
    for (const q of w.pests) if (q.kind !== 'glitch') sh(q.x, q.y, 20);
    for (const p of w.pets) if (p.alive) sh(ip(p, 'x'), ip(p, 'y'), 30);

    // ---- props ----
    for (const q of w.props) {
      if (q.delay > 0 || q.claimed) continue;
      const x = ip(q, 'x'), y = ip(q, 'y');
      if ((q.kind === 'meal' || q.kind === 'cake' || q.kind === 'crumb') && !q.shared && q.age > T.foodLifeSec - 3 && Math.sin(t * 25) > 0.3) continue;
      if (q.kind === 'ball' && q.age > T.ballLifeSec - 2 && Math.sin(t * 25) > 0.3) continue;
      if (q.kind === 'poop' && q.ground) for (let i = 0; i < 2; i++) { const ph = (t * 0.8 + i * 0.5 + q.seed) % 1; c.globalAlpha = (1 - ph) * 0.7; const sx = x - 10 + i * 20; c.beginPath(); for (let j = 0; j <= 6; j++) c.lineTo(sx + Math.sin(j * 1.2 + t * 6) * 4, y - 44 - ph * 26 - j * 4); fs(c, null, 3.5, q.age > T.poopHatchSec - 4 ? '#7ac020' : '#a8b060'); c.globalAlpha = 1; }
      if (!q.landed && (q.kind === 'meal' || q.kind === 'cake' || q.kind === 'gold') && q.vy > 0) { c.globalAlpha = 0.5; for (let i = 0; i < 3; i++) line(c, [x - 12 + i * 12, y - 50 - (i % 2) * 8, x - 12 + i * 12, y - 68 - (i % 2) * 8], 3.5, '#fff'); c.globalAlpha = 1; }
      if (q.hot && Math.sin(t * 40) > 0) glow(c, x, y - 20, 50, 'rgba(255,120,40,.7)');
      drawProp(c, q, x, y, t);
    }
    // ---- pests ----
    for (const q of w.pests) {
      if (q.kind === 'glitch') continue;
      const x = ip(q, 'x'), y = ip(q, 'y'), face = q.vx < -5 ? -1 : q.vx > 5 ? 1 : (this.me && this.me.x < x ? -1 : 1);
      c.save(); c.translate(x, y);
      const b = easeBack(q.born);
      if (q.born < 1) { c.globalAlpha = 0.5 + q.born * 0.5; }
      if (q.kind === 'germ') drawGerm(c, t + q.seed, { stun: q.stun > 0, face, born: Math.max(0.05, b), s: 1.05 });
      else { if (q.aim > 0) c.translate(Math.sin(t * 90) * 4, 0); drawFly(c, t + q.seed, { face, born: Math.max(0.05, b), s: 1.15 }); }
      c.restore(); c.globalAlpha = 1;
      if (q.aim > 0) label(c, '!', x, y - 62, 30, '#ff5d5d');
      if (q.stun > 0 && q.kind === 'germ') for (let i = 0; i < 3; i++) { const a = t * 8 + i * 2.1; star(c, x + Math.cos(a) * 20, y - 58 + Math.sin(a) * 5, 6); fs(c, '#fff36b', 2); }
    }
    // ---- pets (me last) ----
    const order = w.pets.filter(p => p !== this.me); if (this.me) order.push(this.me);
    for (const p of order) this.drawOnePet(c, p, ip(p, 'x'), ip(p, 'y'));

    // ---- hazards in front ----
    for (const h of w.hazards) {
      if (h.kind === 'wave' && h.t >= 0) {
        c.save(); c.beginPath(); c.rect(-400, -400, this.W + 800, T.floorY + 404); c.clip();
        c.translate(h.x, T.floorY); c.scale(h.dir, 1); c.scale(0.8, 1); drawWave(c, t, T.waveH + 34); c.restore();
        if (this.fx.r() < 0.6) this.fx.add({ x: h.x + h.dir * 30, y: T.floorY - 80, vx: h.dir * this.fx.r.range(100, 400), vy: -this.fx.r.range(100, 350), g: 1200, size: 5, life: 0.5, color: '#d8f6ff' });
      } else if (h.kind === 'needle') {
        const pre = sat(1 + h.t / h.warn);
        const hy = this.top - 175, y = h.t < 0 ? lerp(hy - 500, hy, easeOut(sat(pre * 1.6))) + (pre > 0.7 ? Math.sin(t * 80) * 3 : 0) : h.t < 0.06 ? lerp(hy, T.floorY - 100, h.t / 0.06) : T.floorY - 100 - Math.max(0, h.t - 0.4) * 2600;
        c.save(); c.translate(h.x, y); if (h.t < 0) c.globalAlpha = 0.9; drawSyringe(c, 3); c.restore();
      } else if (h.kind === 'poke') {
        const hover = this.top - 175, pre = sat(1 + h.t / h.warn);
        let y;
        if (h.t < -0.1) y = lerp(hover - 500, hover, easeOut(sat(pre * 2.5))) + Math.sin(t * 30) * 4 * pre - (pre > 0.75 ? 30 : 0);
        else if (h.t < 0) y = lerp(hover - 30, T.floorY + 6, ((h.t + 0.1) / 0.1) ** 2);
        else y = h.t < 0.3 ? T.floorY + 6 : lerp(T.floorY + 6, hover - 700, sat((h.t - 0.3) / 0.3) ** 2);
        drawPoke(c, w.owner.who, h.x, y, h.x > this.W * 0.6 ? -0.85 : 0.85);
      } else if (h.kind === 'drop') {
        if (h.t < -0.4) continue;
        const y = h.t < 0 ? lerp(this.top - 300, T.floorY - 32, (1 + h.t / 0.4) ** 2) : T.floorY - 32;
        c.save(); c.globalAlpha = h.t > 0.25 ? sat(1 - (h.t - 0.25) / 0.25) : 1; c.translate(h.x, y); c.rotate(h.t < 0 ? h.t * 6 : 0.1); drawBlock(c, 1.1, h.seed ?? 0.3); c.restore();
      }
    }
    this.fx.draw(c);
    // wish + status over my head, names over others
    this.tags = [];
    for (const p of [...order].reverse()) this.drawPetTag(c, p, ip(p, 'x'), ip(p, 'y'));
    if (!this.muteWords) this.fx.drawWords(c, clamp(0.85 / this.L.s, 1, 1.4) * (this.wordScale ?? 1), 0, this.W);
  }

  drawGlitch(c, q) {
    const t = this.time, hw = T.glitchW / 2, top = this.top - 90;
    const lock = q.phase === 'lock', zap = q.phase === 'zap';
    if (zap) {
      c.fillStyle = `rgba(255,255,255,${0.5 + 0.4 * this.opts.flash})`; c.fillRect(q.x - hw, top, hw * 2, T.floorY - top);
      for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#ff3ff0' : '#3ff0ff'; c.fillRect(q.x - hw + ((i * 37 + Math.floor(t * 30) * 11) % (hw * 2 - 16)), top + ((i * 71) % (T.floorY - top)), 18, 12); }
    } else {
      const k = lock ? sat(q.pt / T.zapWarnSec) : 0;
      c.fillStyle = lock ? `rgba(255,63,240,${0.15 + k * 0.25})` : 'rgba(63,240,255,.10)'; c.fillRect(q.x - hw, top, hw * 2, T.floorY - top);
      if (lock) { c.fillStyle = 'rgba(255,63,240,.4)'; for (let y = T.floorY - 12; y > T.floorY - (T.floorY - top) * k; y -= 24) c.fillRect(q.x - hw, y, hw * 2, 12); }
    }
    // the corrupted sprite itself
    c.save(); c.translate(q.x + (lock ? Math.sin(t * 90) * 3 : 0), T.floorY - 150 - (q.phase === 'track' ? 60 : 60) + 40);
    const s = easeBack(q.born); c.scale(s, s);
    const cells = ['..XXXX..', '.XXXXXX.', 'XX.XX.XX', 'XXXXXXXX', 'X.XXXX.X', '.X.XX.X.'];
    cells.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === 'X') { c.fillStyle = (i + j + Math.floor(t * 8)) % 5 === 0 ? '#3ff0ff' : lock || zap ? '#ff3ff0' : '#7a5cff'; c.fillRect(i * 9 - 36 + (j === Math.floor(t * 10) % 6 ? 6 : 0), j * 9 - 27, 9, 9); } }));
    c.restore();
  }

  drawButtons(c, choosing) {
    const w = this.world, o = w.owner, t = this.time, me = this.me;
    const railY = this.top - T.iconH - 22, S = SCENES[this.sceneId];
    const x0 = w.buttons[0].x - 80, x1 = w.buttons[4].x + 80;
    // rail
    rr(c, x0, railY - 9, x1 - x0, 18, 9); fs(c, S.shell[1], 4);
    rr(c, x0 + 8, railY - 5, x1 - x0 - 16, 5, 3); fs(c, 'rgba(255,255,255,.35)', 0);
    const wish = me && choosing ? (w.script?.want ?? me.wish) : w.script?.want ?? (w.show?.trick ? TRICKS[w.show.trick].icon : null);
    const hackable = !choosing && w.hackOn && me && o.state !== 'press' && o.state !== 'arrive';
    const canHack = hackable && (me.zaps > 0 || me.zoomies > 0);
    const quiet = w.day.look && w.look.state === 'look';

    // column hint under the wished button
    if (wish && !quiet && this.opts.hints !== false) {
      const b = w.buttons[ICON[wish]];
      const g = c.createLinearGradient(0, b.y, 0, T.floorY); g.addColorStop(0, hexA(ICONS[b.i].color, 0.5)); g.addColorStop(1, hexA(ICONS[b.i].color, 0));
      c.fillStyle = g; c.fillRect(b.x - 40, b.y, 80, T.floorY - b.y);
      for (let i = 0; i < 3; i++) { const ph = (t * 1.6 + i / 3) % 1, y = T.floorY - 70 - ph * (T.floorY - b.y - 90); c.globalAlpha = Math.sin(ph * Math.PI) * 0.9; line(c, [b.x - 14, y + 8, b.x, y - 4, b.x + 14, y + 8], 9); line(c, [b.x - 14, y + 8, b.x, y - 4, b.x + 14, y + 8], 4.5, '#fff'); }
      c.globalAlpha = 1;
    }
    const under = me && me.alive && (choosing || canHack) && !quiet ? w.buttons.find(b => Math.abs(b.x - me.x) <= (choosing || w.script ? Math.min(w.room.gap / 2, b.w / 2 + 8 + T.bonkAssist) : b.w / 2 - 4)) : null;
    for (const b of w.buttons) {
      const A = this.btn[b.i], I = ICONS[b.i], sel = choosing && o.cursor === b.i;
      const sway = Math.sin(t * 1.8 + b.i * 1.3) * 2 * this.opts.motion;
      const y = b.y + clamp(A.o, -22, 26) * 0.6 + (sel ? 6 : 0), x = b.x + sway;
      // coil
      c.beginPath(); c.moveTo(b.x, railY); const n = 6, len = y - T.iconH - railY; for (let i = 1; i <= n; i++) c.lineTo(b.x + (i % 2 ? 7 : -7) + sway * (i / n), railY + (len * i) / n); fs(c, null, 3.5);
      const bw = b.w, bh = T.iconH;
      c.save(); c.translate(x, y - bh / 2);
      const pulse = sel ? 1.1 + Math.sin(t * 14) * 0.025 : wish === b.id ? 1.04 + Math.sin(t * 8) * 0.03 : 1;
      const sq = clamp(A.o / 100, -0.15, 0.15);
      c.scale(pulse * (1 + sq), pulse * (1 - sq));
      if (sel || A.glow > 0) { rr(c, -bw / 2 - 10, -bh / 2 - 10, bw + 20, bh + 20, 28); fs(c, hexA(I.color, sel ? 0.55 : A.glow * 0.7), 0); }
      const dim = (hackable && !canHack) || quiet;
      rr(c, -bw / 2, -bh / 2 + 7, bw, bh, 20); fs(c, I.dark, 4.5);
      rr(c, -bw / 2, -bh / 2, bw, bh - 2, 20); fs(c, I.color, 4.5);
      rr(c, -bw / 2 + 9, -bh / 2 + 8, bw - 18, bh - 20, 13); fs(c, 'rgba(255,255,255,.88)', 0);
      rr(c, -bw / 2 + 12, -bh / 2 + 3, bw - 24, 4, 2); fs(c, 'rgba(255,255,255,.6)', 0);
      c.save(); c.translate(0, -3); drawIcon(c, b.id, 0.98, sel ? t * 4 : 0); c.restore();
      if (dim) { rr(c, -bw / 2, -bh / 2, bw, bh + 7, 20); fs(c, 'rgba(70,50,110,.38)', 0); }
      if (under === b && !dim && this.opts.hud) { rr(c, -bw / 2 - 5, -bh / 2 - 5, bw + 10, bh + 17, 24); fs(c, null, 3.5, choosing ? '#fff' : '#5ff5ff'); }
      // name plate
      rr(c, -33, bh / 2 - 6, 66, 21, 10); fs(c, INK, 0);
      label(c, I.name, 0, bh / 2 + 5, 13.5, '#fff', { font: PIX, weight: '700', lw: 0 });
      if (canHack && this.opts.hud) { circ(c, bw / 2 - 4, -bh / 2 + 4, 12); fs(c, INK, 0); c.save(); c.translate(bw / 2 - 4, -bh / 2 + 4); drawBolt(c, 0.48); c.restore(); }
      if (wish === b.id && !sel) { const by = -bh / 2 - 2; c.save(); c.translate(-bw / 2 + 2, by); c.rotate(-0.3); star(c, 0, 0, 17, 5, 0.55); fs(c, '#fff36b', 3.5); c.restore(); }
      c.restore();
    }
    // the owner's cursor: a chunky bracket with a draining fuse
    if (choosing || (o.state === 'press' && o.cursor >= 0)) {
      const x = this.cursorX, y = this.top - T.iconH / 2 + 6, k = choosing ? sat(o.fuse / o.fuseMax) : 0;
      const col = o.by || o.byMe ? '#7dff8a' : '#fff';
      const hw = w.buttons[0].w / 2 + 13, hh = T.iconH / 2 + 15 + Math.sin(t * 12) * 1.5;
      for (const [lw, cc] of [[13, INK], [7, col]]) for (const dx of [-1, 1]) for (const dy of [-1, 1]) line(c, [x + dx * hw, y + dy * (hh - 20), x + dx * hw, y + dy * hh, x + dx * (hw - 20), y + dy * hh], lw, cc);
      // pointer above
      const py = railY - 30 + Math.sin(t * 10) * 3;
      if (choosing) {
        rr(c, x - 50, railY - 8, 100, 16, 8); fs(c, INK, 0);
        if (k > 0.02) { rr(c, x - 46, railY - 4.5, 92 * k, 9, 4.5); fs(c, k < 0.35 ? '#ff5d5d' : o.by || o.byMe ? '#7dff8a' : '#ffd23f', 0); }
      }
      c.save(); c.translate(x, py - 6);
      const who = PEOPLE[o.who];
      poly(c, [-15, -8, 15, -8, 0, 12]); fs(c, who.color, 4);
      c.restore();
    }
  }

  moodOf(p) {
    if (!p.alive) return 'dizzy';
    if (p.beepT > 0) return 'shout';
    if (p.emoteT > 0 && p.emote) return p.emote;
    if (p.strain > 0) return 'strain';
    if (p.chew > 0) return 'chew';
    if (p.kickT > 0) return 'angry';
    if (p.zoomies > 0 || p.rush > 0 || this.world.party) return 'happy';
    if (this.world.over && this.world.won) return 'happy';
    if (p.urge > 0) return 'shock';
    if (p.tummy < T.lowNeed || p.fun < T.lowNeed) return 'sad';
    if (p.idle > 7) return p.idle > 14 ? 'sleep' : 'smug';
    const o = this.world.owner;
    if (o.state === 'choose') return o.by === p ? 'smug' : 'idle';
    return 'idle';
  }
  drawOnePet(c, p, x, y) {
    const a = this.A(p), t = this.time + p.id;
    if (!p.alive) {
      // a small ghost; in a shared room it drifts back down shortly
      const party = this.world.mode === 'party';
      c.save(); c.globalAlpha = 0.7;
      drawPet(c, { x, y: (party ? T.floorY - 70 : Math.min(y, T.floorY) - 10) + Math.sin(t * 3) * 8, s: 0.85, skin: p.skin, muts: ['halo'], mood: 'dizzy', t, face: p.face });
      c.restore(); return;
    }
    if (p.mercy > 0 && p.emoteT <= 0 && Math.floor(this.time * 16) % 2 && this.opts.flash > 0.3 && p === this.me && !this.noBlink) c.globalAlpha = 0.55;
    let sx = 1 - a.sq * 0.8, sy = 1 + a.sq;
    if (!p.ground && T.on.squash) { const st = clamp(Math.abs(p.vy) / 5000, 0, 0.12); sy += st; sx -= st * 0.7; }
    if (p.kickT > 0) { sx = 1.18; sy = 0.88; }
    const mood = this.moodOf(p);
    const rot = a.rot + (a.spin > 0 ? p.face * (1 - a.spin) * TAU : 0);
    let ox = a.no > 0 ? Math.sin(a.no * 60) * 5 : 0;
    if (p.urge > 2 && p.ground) ox += Math.sin(t * 40) * 1.5;
    if (p.kickT > 0 || (Math.abs(p.vx) > 600)) for (let i = 1; i <= 2; i++) drawPet(c, { x: x - p.vx * 0.022 * i, y, s: 0.92, face: p.face, t, sx, sy, skin: p.skin, muts: [], mood: 'idle', alpha: 0.22 / i, rot });
    const big = this.petScale ?? (this.world.mode === 'party' ? 1 : 1.12);
    drawPet(c, { x: x + ox, y: y + 2, s: 0.92 * big, face: p.face, t, sx, sy, rot, skin: p.skin, muts: p.muts, stage: p.stage, mood, lookX: a.look, lookY: a.lookY, walk: a.walk, moving: p.ground ? sat(Math.abs(p.vx) / 200) : 0, air: !p.ground, blink: a.blink < 0, lag: a.lag, lagY: clamp(p.vy * 0.012, -10, 12), flash: a.flash > 0 && this.opts.flash > 0, kick: p.kickT > 0, haloOff: has(p, 'halo') && !p.ward && !p.remote });
    c.globalAlpha = 1;
  }
  drawPetTag(c, p, x, y) {
    const w = this.world, t = this.time;
    const tall = has(p, 'ears') || has(p, 'halo') ? 44 : has(p, 'antenna') || has(p, 'crown') || has(p, 'spikes') ? 26 : 8;
    let ty = y - 78 * (this.petScale ?? 1) - tall - (p.stage ?? 0) * 3;
    const vs = this.L.s < 0.9 ? clamp(0.85 / this.L.s, 1, 1.6) : 1;
    if (w.mode === 'party') {
      if (this.hideNames) return;
      const me = p === this.me, size = (me ? 17 : 14) * vs, text = me ? 'YOU' : p.name;
      c.font = `900 ${size}px ${BODY}`; const tw = c.measureText(text).width + (p.crown ? 22 : 8);
      for (let i = 0; i < 6; i++) { const hit = this.tags.find(g => Math.abs(g.x - x) < (g.w + tw) / 2 && Math.abs(g.y - ty) < size + 2); if (!hit) break; ty = hit.y - size - 3; }
      this.tags.push({ x, y: ty, w: tw });
      const tx = clamp(x, tw / 2, this.W - tw / 2);
      label(c, text, tx + (p.crown ? 9 : 0), ty, size, me ? '#fff36b' : '#fff', { font: BODY, weight: '900', lw: 4.5 });
      if (p.crown) { star(c, tx - tw / 2 + 10, ty - 1, 10, 5, 0.5); fs(c, '#ffd23f', 3); }
      if (me) { poly(c, [tx - 7, ty + 11 * vs, tx + 7, ty + 11 * vs, tx, ty + 19 * vs]); fs(c, '#fff36b', 2.5); }
      return;
    }
    if (p !== this.me || !p.alive || w.over || this.hideTags) return;
    // thought bubble: what I want, or what is about to happen
    let icon = null;
    const o = w.owner;
    if (w.script) icon = w.script.want ?? null;
    else if (o.state === 'choose' || o.state === 'arrive') icon = p.wish;
    else if (p.tummy < T.lowNeed) icon = 'meal'; else if (p.fun < T.lowNeed) icon = 'toy';
    const urge = p.urge > 0 || (w.script?.poop && p.digest >= T.poopMin);
    if (this.thought && !w.script && !(icon && o.state === 'choose')) {
      const th = this.thought, k = easeBack(sat(th.t / 0.2)); c.globalAlpha = sat((th.life - th.t) / 0.3);
      c.save(); c.font = `800 ${16 * vs}px ${BODY}`; const tw = c.measureText(th.text).width + 22;
      const bx = clamp(x, tw / 2 + 6, this.W - tw / 2 - 6), by = Math.max(ty - 8, this.top + 44);
      c.translate(bx, by); c.scale(k, k); rr(c, -tw / 2, -15 * vs, tw, 30 * vs, 15 * vs); fs(c, 'rgba(42,24,64,.88)', 0);
      label(c, th.text, 0, 1, 16 * vs, '#fff', { font: BODY, weight: '800', lw: 0 }); c.restore(); c.globalAlpha = 1;
      return;
    }
    if (!icon && !urge) return;
    const side = x > this.W - 120 ? -1 : 1;
    const bx = x + side * 50, by = Math.max(this.top + 50, ty - 6) + Math.sin(t * 5) * 2;
    const showUrge = urge && !(icon && o.state === 'choose');
    c.save(); c.translate(bx, by); const s = vs * (showUrge ? 1 + Math.sin(t * 18) * 0.06 : 1); c.scale(s, s);
    circ(c, -side * 26, 24, 5); fs(c, '#fff', 3); circ(c, -side * 18, 15, 7); fs(c, '#fff', 3);
    circ(c, 0, 0, 25); fs(c, '#fff', 4);
    if (showUrge) { c.scale(0.72, 0.72); drawPoop(c, 1, t); }
    else { circ(c, 0, 0, 20); fs(c, hexA(ICONS[ICON[icon]].color, 0.35), 0); drawIcon(c, icon, 0.68, 0); }
    c.restore();
  }

  // The translucent plastic shell around everything.
  drawShell(c) {
    const key = `${this.w}x${this.h}${this.sceneId}${this.dpr}${this.L.stageTop}`;
    if (this.frameKey !== key || !this.frame) {
      this.frameKey = key;
      const { w, h } = this, L = this.L, S = SCENES[this.sceneId], d = Math.min(this.dpr, 1.5);
      const cv = this.frameCv && this.frameCv.width === Math.ceil(w * d) && this.frameCv.height === Math.ceil(h * d) ? this.frameCv : (this.frameCv = canvas(w * d, h * d));
      const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
      const b = L.portrait ? 7 : clamp(this.L.u * 13, 8, 22), r = L.portrait ? 26 : 54 * L.u;
      const bottom = L.portrait ? h - (L.oy + (T.floorY + 22) * L.s) : b + 6;
      // inner shadow
      g.save(); rr(g, b, b, w - b * 2, h - b - bottom, r); g.clip();
      g.shadowColor = 'rgba(42,24,64,.55)'; g.shadowBlur = 40 * d; g.lineWidth = 30; g.strokeStyle = '#000'; rr(g, b - 15, b - 15, w - b * 2 + 30, h - b - bottom + 30, r + 15); g.stroke();
      g.shadowBlur = 0; g.shadowColor = 'transparent';
      // glare
      g.fillStyle = 'rgba(255,255,255,.07)'; poly(g, [w * 0.08, 0, w * 0.2, 0, w * 0.02, h * 0.75, -w * 0.1, h * 0.75]); g.fill(); poly(g, [w * 0.23, 0, w * 0.26, 0, w * 0.08, h * 0.75, w * 0.05, h * 0.75]); g.fill();
      g.restore();
      g.beginPath(); g.rect(-50, -50, w + 100, h + 100);
      const x = b, y = b, ww = w - 2 * b, hh = h - b - bottom;
      g.moveTo(x + r, y); g.arcTo(x, y, x, y + hh, r); g.arcTo(x, y + hh, x + ww, y + hh, r); g.arcTo(x + ww, y + hh, x + ww, y, r); g.arcTo(x + ww, y, x, y, r); g.closePath();
      g.fillStyle = vgrad(g, 0, h, S.shell[0], S.shell[1]); g.fill('evenodd');
      g.save(); g.clip('evenodd');
      // glitter in the plastic, very 1997
      let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < (L.portrait ? 160 : 120); i++) { const px = rnd() * w, py = rnd() * h; g.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.4})`; g.fillRect(px, py, 2.5, 2.5); }
      if (L.portrait && bottom > 60) { g.fillStyle = 'rgba(42,24,64,.18)'; for (let i = 0; i < 5; i++) { circ(g, w / 2 - 40 + i * 20, y + hh + 22, 4); g.fill(); } }
      g.restore();
      rr(g, x, y, ww, hh, r); fs(g, null, 5);
      rr(g, x - 5, y - 5, ww + 10, hh + 10, r + 5); fs(g, null, 3, 'rgba(255,255,255,.4)');
      this.frame = cv;
    }
    c.drawImage(this.frame, 0, 0, this.w, this.h);
    // fingertips curled around the edge while somebody holds the egg
    const n = Math.max(this.own.near, this.world.jail ? this.other.near : 0);
    if (n > 0.05 && !this.L.portrait && !this.L.short && !this.noGrip) {
      const who = this.world.jail ? this.world.jail.who : this.world.owner.who, s = this.L.u * 0.95, off = (1 - easeOut(sat(n))) * -90 * s;
      const y = this.h * 0.36;
      drawGrip(c, who, off - 6, y, s, 1, this.time); drawGrip(c, who, this.w - off + 6, y, s, -1, this.time + 1);
    }
  }

  // ------------------------------------------------------------------ speech
  drawBubble(c) {
    const b = this.bubble; if (!b || !this.world) return;
    const L = this.L, w = this.world, P = L.portrait;
    const pos = (b.who === w.owner.who ? this.ownPos : this.otherPos) ?? this.ownPos ?? this.otherPos; if (!pos) return;
    const [px, py, ps] = pos;
    const u = (P ? L.u * 0.72 : L.u * 0.95) * this.opts.text * (this.bubbleScale ?? 1);
    const size = 23 * u;
    c.font = `800 ${size}px ${BODY}`;
    const hud = this.opts.hud;
    let side = 1, maxW;
    const gapR = px + 128 * ps, gapL = px - 128 * ps;
    const limL = hud ? L.colL + 8 : 16, limR = hud ? L.colR - 8 : this.w - 16;
    if (P) maxW = this.w * 0.74;
    else {
      const r = limR - gapR, l = gapL - limL;
      side = this.bubbleSide ?? (r >= 190 * u || r >= l ? 1 : -1);
      maxW = clamp((side > 0 ? r : l) - 40 * u, 170 * u, 320 * u);
    }
    const lines = wrap(c, b.text, maxW);
    const tw = Math.max(...lines.map(l => c.measureText(l).width)), bw = Math.max(tw + 36 * u, 90 * u), bh = lines.length * size * 1.22 + 26 * u;
    let x, y; const above = P;
    const ceil = (this.topUsed ?? 0) + 18;
    if (P) {
      x = clamp(px - bw / 2, 12, this.w - bw - 12);
      y = Math.max(ceil, py - 150 * ps - bh - 8);
      y = Math.min(y, L.stageTop - bh - 30);
    } else {
      x = side > 0 ? gapR : gapL - bw;
      if (hud && side > 0 && x + bw > limR) x = Math.max(px + 60 * ps, limR - bw);
      if (hud && side < 0 && x < limL) x = Math.min(px - 60 * ps - bw, limL);
      x = clamp(x, 12, this.w - bw - 12);
      y = clamp(py - 80 * ps - bh * 0.2, ceil, Math.max(ceil, L.stageTop - bh - 10));
    }
    const k = easeBack(sat(b.t / 0.22)), a = sat((b.life - b.t) / 0.2);
    const ax = above ? clamp(px, x + 28, x + bw - 28) : side > 0 ? x : x + bw, ay = above ? y + bh : y + bh * 0.66;
    c.save(); c.globalAlpha = a; c.translate(ax, ay); c.scale(k, k); c.translate(-ax, -ay);
    const tail = () => { if (above) poly(c, [ax - 11, ay - 5, ax + 11, ay - 5, ax + 2, ay + 16]); else poly(c, [ax + side * 8, ay - 16 * u, ax + side * 8, ay + 8 * u, ax - side * 26 * u, ay + 14 * u]); };
    rr(c, x, y + 5 * u, bw, bh, 22 * u); fs(c, 'rgba(42,24,64,.3)', 0);
    tail(); fs(c, '#fff', 8); rr(c, x, y, bw, bh, 22 * u); fs(c, '#fff', 4.5); tail(); c.fillStyle = '#fff'; c.fill();
    const who = PEOPLE[b.who], name = who.name.toUpperCase(); c.font = `700 ${12.5 * u}px ${PIX}`; const nw = c.measureText(name).width + 16 * u;
    rr(c, x + 14 * u, y - 13 * u, nw, 22 * u, 8 * u); fs(c, who.color, 3.5);
    label(c, name, x + 14 * u + nw / 2, y - 1.5 * u, 12.5 * u, INK, { font: PIX, weight: '700', lw: 0 });
    lines.forEach((l, i) => label(c, l, x + bw / 2, y + 14 * u + size * 0.62 + i * size * 1.22, size, INK, { font: BODY, weight: '800', lw: 0 }));
    c.restore();
  }

  // ------------------------------------------------------------------ HUD
  panel(c, x, y, w, h, r = 16, fill = 'rgba(42,24,64,.74)') { rr(c, x, y, w, h, r); fs(c, fill, 0); }

  drawHud(c) {
    const w = this.world, p = this.me, L = this.L; if (!p) return;
    const t = this.time, P = L.portrait, u = L.u;
    const padX = (P ? 12 : Math.max(18, 28 * u)) , top = L.hud.y + (P ? 12 : Math.max(12, 22 * u));
    const left = padX + this.inset.left, right = this.w - padX - this.inset.right;
    const bs = this.btnSpace ?? 108;

    // ---- vitals ----
    const vs = P ? Math.min(u, (this.w - bs - 90) / 200) : u;
    c.save(); c.translate(left, top); c.scale(vs, vs);
    const pw = P ? 196 : 290;
    this.panel(c, 0, 0, pw, P ? 74 : 104, 18);
    const hs = this.heartShake ? Math.sin(t * 60) * 4 * this.heartShake : 0;
    const maxH = w.mode === 'party' ? 3 : T.maxHearts;
    for (let i = 0; i < maxH; i++) {
      const on = i < p.hearts, beat = on && p.hearts === 1 ? 1 + Math.sin(t * 10) * 0.12 : 1;
      c.save(); const hk = beat * (P ? 0.85 : 0.92); c.translate(24 + i * (P ? 25 : 28) + hs, 22); c.scale(hk, hk);
      heart(c, 0, 0, 12.5); fs(c, on ? '#ff4f6d' : 'rgba(255,255,255,.16)', 3.5, on ? '#160a26' : 'rgba(255,255,255,.45)');
      if (on) { circ(c, -5, -4, 3); fs(c, 'rgba(255,255,255,.85)', 0); }
      c.restore();
    }
    if (w.hackOn) {
      const n = maxZaps(p), gap = P ? (n > 3 ? 13 : 19) : n > 3 ? 20 : 24, zx = pw - 18 - (n - 1) * gap;
      for (let i = 0; i < n; i++) {
        c.save(); c.translate(zx + i * gap, 22); const s = (P ? 0.6 : 0.74) + (this.bump.zap ?? 0) * 0.25; c.scale(s, s);
        if (i < p.zaps || p.zoomies > 0) drawBolt(c, 1);
        else {
          poly(c, [5, -20, -12, 3, -2, 3, -6, 20, 12, -4, 2, -4, 8, -20]); fs(c, 'rgba(255,255,255,.12)', 3, 'rgba(160,240,255,.55)');
          if (i === p.zaps) { c.save(); c.clip(); c.fillStyle = 'rgba(95,245,255,.5)'; const f = sat(Math.max(p.zapT / T.zapRegenSec, p.style / T.zapPerStyle)); c.fillRect(-14, 20 - 40 * f, 28, 40 * f); c.restore(); }
        }
        c.restore();
      }
    }
    const bar = (key, x, y, bw, col, name) => {
      const v = sat(p[key] / 100), low = p[key] < T.lowNeed, bm = 1 + (this.bump[key] ?? 0) * 0.1;
      c.save(); c.translate(x + (low ? Math.sin(t * 30) * 1.5 : 0), y); c.scale(bm, bm);
      rr(c, 0, -10, bw, 20, 10); fs(c, 'rgba(0,0,0,.45)', 3, '#160a26');
      const lag = sat(this.hudLag[key] / 100);
      if (lag > v + 0.005) { rr(c, 2, -8, Math.max(8, (bw - 4) * lag), 16, 8); fs(c, '#fff', 0); }
      if (v > 0.005) { rr(c, 2, -8, Math.max(12, (bw - 4) * v), 16, 8); fs(c, low ? '#ff5d5d' : col, 0); rr(c, 8, -5, Math.max(0, (bw - 16) * v), 4, 2); fs(c, 'rgba(255,255,255,.45)', 0); }
      if (!P) label(c, low ? (key === 'tummy' ? 'STARVING!' : 'SO BORED!') : name, 24, 1, 12, '#fff', { font: PIX, weight: '700', lw: 3.5, align: 'left' });
      circ(c, 2, 0, 15); fs(c, low && Math.sin(t * 10) > 0 ? '#ffb0b0' : '#fff', 3.5);
      c.save(); c.translate(2, 1); if (key === 'tummy') drawBurger(c, 0.46); else drawIcon(c, 'toy', 0.52); c.restore();
      c.restore();
    };
    if (P) { bar('tummy', 22, 54, 76, '#ffb02e'); bar('fun', 116, 54, 70, '#7ed957'); }
    else { bar('tummy', 26, 54, pw - 42, '#ffb02e', 'TUMMY'); bar('fun', 26, 84, pw - 42, '#7ed957', 'FUN'); }
    c.restore();
    let ly = top + (P ? 74 : 104) * vs + 8 * u;

    // ---- clock and score ----
    const rem = Math.ceil(w.remaining), hidden = w.script?.freeze;
    const clock = hidden ? '-:--' : `${Math.floor(rem / 60)}:${String(rem % 60).padStart(2, '0')}`;
    const urgent = rem <= 5 && !hidden && !w.over, cs = urgent ? 1 + ((w.remaining % 1)) * 0.12 : 1;
    const score = Math.round(this.shown).toLocaleString('en-US');
    let ry;
    if (P) {
      const cw = Math.min(150 * u, right - (left + pw * vs) - 8), ch = 50 * u, y0 = Math.max(top + 54, L.hud.y + 66);
      c.save(); c.translate(right - cw, y0);
      this.panel(c, 0, 0, cw, ch, 14);
      c.save(); c.translate(10 * u, 15 * u); c.scale(cs, cs); label(c, clock, 0, 0, 17 * u, urgent ? '#ff7a7a' : '#fff', { align: 'left' }); c.restore();
      const bx = 62 * u, bw = cw - bx - 10 * u;
      if (bw > 20) { rr(c, bx, 12 * u, bw, 6 * u, 3); fs(c, 'rgba(255,255,255,.2)', 0); rr(c, bx, 12 * u, Math.max(6, bw * sat(w.clock / w.len)), 6 * u, 3); fs(c, '#ffd23f', 0); }
      c.save(); c.translate(cw - 10 * u, 36 * u); const s = 1 + this.scoreBump * 0.06; c.scale(s, s); label(c, score, 0, 0, 20 * u, '#ffe066', { align: 'right', max: cw - 54 * u }); c.restore();
      if (p.mult > 1) this.multTag(c, 22 * u, 35 * u, 0.8 * u); else { star(c, 18 * u, 35 * u, 8 * u); fs(c, '#ffd23f', 2.5); }
      c.restore();
      ry = y0 + ch + 6;
    } else {
      const cw = 220;
      c.save(); c.translate(right, top + 56 - 8 * u + 4); c.scale(u, u);
      this.panel(c, -cw, 0, cw, 84, 18);
      label(c, w.mode === 'solo' ? `DAY ${w.dayIndex + 1}/5` : w.roundLabel ?? 'ROOMMATES', -cw + 14, 21, 14, '#ffd9f0', { font: PIX, weight: '700', lw: 0, align: 'left', max: 118 });
      c.save(); c.translate(-14, 22); c.scale(cs, cs); label(c, clock, 0, 0, 26, urgent ? '#ff7a7a' : '#fff', { align: 'right' }); c.restore();
      c.save(); c.translate(-14, 56); const s = 1 + this.scoreBump * 0.07; c.scale(s, s); label(c, score, 0, 0, 34, '#ffe066', { align: 'right', shadow: 3, max: 150 }); c.restore();
      if (w.show && p.mult > 1) this.multTag(c, -cw + 30, 55, 1); else { star(c, -cw + 26, 55, 12); fs(c, '#ffd23f', 3); }
      rr(c, -cw + 14, 75, cw - 28, 4, 2); fs(c, 'rgba(255,255,255,.18)', 0); rr(c, -cw + 14, 75, Math.max(4, (cw - 28) * sat(w.clock / w.len)), 4, 2); fs(c, '#ffd23f', 0);
      c.restore();
      ry = top + 60 - 8 * u + 92 * u;
      if (!w.show) {
        if (p.mult > 1) this.drawMult(c, right - 40 * u, ry + 36 * u, u);
        if (p.zoomies > 0) label(c, `ZOOMIES! ${Math.ceil(p.zoomies)}`, right - (p.mult > 1 ? 88 : 6) * u, ry + 36 * u, 21 * u, `hsl(${(t * 300) % 360},100%,75%)`, { align: 'right' });
      } else ry = this.drawRequest(c, right, ry, u);
    }
    if ((P || w.show) && p.zoomies > 0) { label(c, `ZOOMIES! ${Math.ceil(p.zoomies)}`, right - 4, ry + 12 * u, 18 * u, `hsl(${(t * 300) % 360},100%,75%)`, { align: 'right' }); ry += 26 * u; }

    // ---- the day's special meter ----
    let m = null;
    if (w.day.night && w.mode === 'solo') m = ['NOISE', w.jail ? 1 : w.noise, w.noise > 0.62 ? '#ff5d5d' : '#8fb8ff'];
    else if (w.show) m = ['CROWD', w.show.crowd / 100, '#ff8fc4'];
    else if (w.mode === 'party' && w.hype != null) m = [w.party ? 'PARTY!' : 'HYPE', w.party ? sat(w.partyLeft ?? 1) : w.hype, w.party ? '#ffd23f' : '#ff8fc4'];
    if (m) {
      c.save(); c.translate(left, ly); c.scale(vs, vs);
      this.panel(c, 0, 0, pw, 32, 14);
      label(c, m[0], 12, 17, P ? 11 : 13, '#fff', { font: PIX, weight: '700', lw: 0, align: 'left' });
      const mx = P ? 84 : 120, mw = pw - mx - 12;
      rr(c, mx, 8, mw, 16, 8); fs(c, 'rgba(0,0,0,.45)', 0); if (m[1] > 0.01) { rr(c, mx + 2, 10, Math.max(10, (mw - 4) * sat(m[1])), 12, 6); fs(c, m[2], 0); }
      if (w.day.night && w.mode === 'solo') line(c, [mx + mw * 0.62, 5, mx + mw * 0.62, 27], 2.5, '#fff');
      c.restore(); ly += 40 * vs;
    }
    if (w.mode === 'solo') ly = this.drawGoals(c, left, ly, vs, pw);
    else { const e = this.drawParty(c, P ? right : left, P ? ry : ly, vs, pw); if (P) ry = e; else ly = e; }
    if (P && w.show?.trick) ry = this.drawRequest(c, right, ry, u);
    this.topUsed = P ? Math.max(ly, ry) - 6 : L.hud.y + 6 * u;
    this.drawAlerts(c, u);
  }

  multTag(c, x, y, u) {
    const p = this.me, k = u * (1 + (this.bump.mult ?? 0) * 0.3);
    c.save(); c.translate(x, y); c.scale(k, k); rr(c, -20, -12, 40, 24, 12); fs(c, p.mult >= 5 ? '#ff4f8f' : '#ff9d2e', 3); label(c, `×${p.mult}`, 0, 1.5, 17, '#fff', { lw: 4 }); c.restore();
  }
  // What the Show and Tell crowd is chanting for.
  drawRequest(c, right, y, u) {
    const S = this.world.show, L = this.L, P = L.portrait;
    if (!S.trick) return y;
    const tr = TRICKS[S.trick], k = sat(S.t / S.max), b = 1 + (this.bump.trick ?? 0) * 0.12;
    const hint = { flip: `Jump + ${this.keyName('kick')}, twice`, beep: `${this.keyName('beep')} three times`, poop: `Press ${this.keyName('poop')}` }[S.trick] ?? tr.hint;
    const s = P ? u * 0.66 : Math.min(u * 0.88, Math.max(0.55 * u, (L.stageTop - y + 10) / 118));
    c.save(); c.translate(right - 125 * s, y + 56 * s); c.rotate(0.02); c.scale(s * b, s * b);
    rr(c, -125, -48, 250, 112, 22); fs(c, 'rgba(42,24,64,.4)', 0);
    rr(c, -125, -56, 250, 112, 22); fs(c, '#fff7d6', 5);
    label(c, 'THE CROWD WANTS', 0, -38, 14, '#c2408f', { font: PIX, weight: '700', lw: 0 });
    label(c, tr.text + (S.need > 1 ? ` ${S.n}/${S.need}` : ''), 0, -6, 42, tr.icon ? ICONS[ICON[tr.icon]].color : '#ffd23f', { max: 230 });
    label(c, hint, 0, 25, 19, INK, { font: BODY, weight: '800', lw: 0, max: 232 });
    rr(c, -105, 40, 210, 8, 4); fs(c, 'rgba(42,24,64,.2)', 0); rr(c, -105, 40, Math.max(8, 210 * k), 8, 4); fs(c, k < 0.3 ? '#ff5d5d' : '#7ed957', 0);
    c.restore();
    return y + 122 * s;
  }
  drawMult(c, x, y, u) {
    const p = this.me, t = this.time; if (p.mult <= 1) return;
    const mb = (1 + (this.bump.mult ?? 0) * 0.5) * u, k = sat(p.comboT / (T.comboSec * (has(p, 'crown') ? 1.6 : 1)));
    c.save(); c.translate(x, y); c.scale(mb, mb);
    c.beginPath(); c.arc(0, 0, 37, -Math.PI / 2, -Math.PI / 2 + TAU * k); fs(c, null, 9); fs(c, null, 5, '#fff');
    c.rotate(Math.sin(t * 6) * 0.06);
    star(c, 0, 0, 32, 12, 0.78, t * 0.8); fs(c, p.mult >= 5 ? '#ff4f8f' : '#ff9d2e', 4);
    label(c, `×${p.mult}`, 0, 2, 27, '#fff');
    c.restore();
  }

  drawGoals(c, x, y, u, pw) {
    const w = this.world, L = this.L, p = this.me, goals = w.day.goals ?? [];
    if (w.script?.freeze || this.hideGoals || !goals.length) return y;
    const room = L.stageTop - y;
    c.save(); c.translate(x, y); c.scale(u, u);
    if (L.portrait || room < 118 * u) {
      this.panel(c, 0, 0, goals.length * 30 + 12, 32, 14, 'rgba(42,24,64,.6)');
      goals.forEach((g, i) => { const G = GOALS[g], done = w.goalsDone.has(g), failed = G.max != null && !w.goalMet(g);
        if (failed) { line(c, [14 + i * 30, 9, 28 + i * 30, 23], 4, '#ff6b6b'); line(c, [28 + i * 30, 9, 14 + i * 30, 23], 4, '#ff6b6b'); }
        else { star(c, 21 + i * 30, 16, 12); fs(c, done ? '#ffd23f' : G.max != null ? '#8bd450' : 'rgba(255,255,255,.2)', 2.5, done || G.max != null ? INK : '#fff'); } });
      c.restore(); return y + 38 * u;
    }
    const iq = w.owner.who === 'duncan' && room > 150 * u, h = goals.length * 28 + 14 + (iq ? 30 : 0);
    this.panel(c, 0, 0, pw, h, 16, 'rgba(42,24,64,.62)');
    goals.forEach((g, i) => {
      const G = GOALS[g], done = w.goalsDone.has(g), v = p.stats[G.stat], failed = G.max != null && v > G.max, yy = 21 + i * 28;
      if (failed) { line(c, [14, yy - 7, 28, yy + 7], 4, '#ff6b6b'); line(c, [28, yy - 7, 14, yy + 7], 4, '#ff6b6b'); }
      else { star(c, 21, yy, 11); fs(c, done ? '#ffd23f' : G.max != null ? '#8bd450' : 'rgba(255,255,255,.2)', 2.5, done || G.max != null ? INK : 'rgba(255,255,255,.75)'); }
      label(c, G.text, 40, yy + 1, 16, done ? '#ffe680' : failed ? '#ff9a9a' : '#fff', { font: BODY, weight: '800', lw: 0, align: 'left', max: pw - 90 });
      if (G.n != null && !done) label(c, `${Math.min(v, G.n)}/${G.n}`, pw - 12, yy + 1, 15, '#d8ccff', { font: BODY, weight: '900', lw: 0, align: 'right' });
    });
    if (iq) {
      const ty = goals.length * 28 + 22;
      label(c, 'HUMAN IQ', 12, ty + 1, 12, '#8ff5a0', { font: PIX, weight: '700', lw: 0, align: 'left' });
      rr(c, 104, ty - 7, pw - 118, 14, 7); fs(c, 'rgba(0,0,0,.45)', 0);
      rr(c, 106, ty - 5, Math.max(10, (pw - 122) * sat(w.training * 1.5 + 0.05)), 10, 5); fs(c, (this.bump.train ?? 0) > 0 ? '#fff' : '#7dff8a', 0);
    }
    c.restore(); return y + (h + 8) * u;
  }

  drawParty(c, x, y, u, pw) {
    const w = this.world, P = this.L.portrait;
    const rows = [...w.pets].sort((a, b) => b.score - a.score);
    const fit = P ? 3 : clamp(Math.floor((this.L.stageTop - y) / (26 * u)) , 3, 6);
    const list = rows.slice(0, fit);
    if (!list.includes(this.me)) list[list.length - 1] = this.me;
    const ww = P ? 170 : Math.min(pw, 260), s = P ? u * 0.82 : u;
    c.save(); c.translate(P ? x - ww * s : x, y); c.scale(s, s);
    this.panel(c, 0, 0, ww, list.length * 26 + 10, 14, 'rgba(42,24,64,.66)');
    list.forEach((q, i) => {
      const yy = 18 + i * 26, me = q === this.me;
      if (me) { rr(c, 4, yy - 12, ww - 8, 24, 9); fs(c, 'rgba(255,240,120,.22)', 0); }
      label(c, String(rows.indexOf(q) + 1), 15, yy + 1, 14, '#d8ccff', { font: BODY, weight: '900', lw: 0 });
      circ(c, 34, yy, 7.5); fs(c, SKIN_COL[q.skin] ?? '#fff', 2.5);
      label(c, me ? 'You' : q.name, 48, yy + 1, 15, me ? '#fff36b' : '#fff', { font: BODY, weight: '800', lw: 0, align: 'left', max: ww - 112 });
      label(c, Math.round(q.score).toLocaleString('en-US'), ww - 10, yy + 1, 15, '#fff', { font: BODY, weight: '900', lw: 0, align: 'right' });
    });
    c.restore();
    return y + (list.length * 26 + 18) * s;
  }

  keyName(k) { return this.touch ? { jump: 'JUMP', beep: 'BEEP', kick: 'KICK', poop: 'POOP', move: '◀ ▶' }[k] : this.keys[k]; }

  drawAlerts(c, u) {
    const w = this.world, L = this.L, t = this.time, P = L.portrait, cx = P ? this.w / 2 : L.gx;
    const floorY = L.oy + T.floorY * L.s, stackY = L.stageTop + 4 * u, span = P ? this.w - 24 : Math.min(L.colR - L.colL - 16, 2 * (this.w - (this.barW ?? 130) - 16 - cx));
    const pr = w.script?.prompt;
    if (pr) {
      const text = typeof pr === 'function' ? pr(k => this.keyName(k), this.touch) : pr;
      const size = (P ? 15 : 21) * u * this.opts.text;
      c.font = `900 ${size}px ${BODY}`;
      const lines = wrap(c, text, Math.min(span - 40 * u, (P ? 340 : 600) * u));
      const bw = Math.max(...lines.map(l => c.measureText(l).width)) + 40 * u, bh = lines.length * size * 1.25 + 18 * u;
      const y = P ? this.topUsed + 8 : 14 * u;
      this.topUsed = y + bh;
      const age = w.t - (w.script.since ?? 0), k = easeBack(sat(age / 0.25));
      c.save(); c.translate(cx, y + bh / 2); c.scale(k, k);
      rr(c, -bw / 2, -bh / 2 + 4, bw, bh, 18 * u); fs(c, 'rgba(0,0,0,.3)', 0);
      rr(c, -bw / 2, -bh / 2, bw, bh, 18 * u); fs(c, '#2a1840', 4, '#fff36b');
      lines.forEach((l, i) => label(c, l, 0, -bh / 2 + 9 * u + size * 0.64 + i * size * 1.25, size, '#fff36b', { font: BODY, weight: '900', lw: 0 }));
      c.restore();
    }
    let strip = null, col = '#ff5d5d';
    if (w.jail) strip = `${w.jail.who === 'dad' ? 'DAD HAS THE EGG' : 'CONFISCATED'} · ${Math.ceil(w.jail.t)}`;
    else if (w.day.look && w.look.state === 'look') strip = P ? 'SHH! FREEZE!' : 'SHE’S LOOKING! DON’T BEEP OR BONK';
    else if (w.day.look && w.look.state === 'warn') { strip = 'SHE’S TURNING…'; col = '#ffb02e'; }
    else if (w.shake && w.shake.t < 0) { strip = 'INCOMING SHAKE!'; col = '#ffb02e'; }
    const capY = L.oy + (this.top + 46) * L.s;
    if (strip) {
      const size = (P ? 17 : 22) * u; c.font = `${size}px ${FONT}`;
      const bw = Math.min(span, c.measureText(strip).width + 40 * u), sy = P ? stackY - 20 * u : 34 * u + L.hud.y;
      if (!P) this.topUsed = sy + 22 * u;
      c.save(); c.translate(cx, sy); const s = 1 + Math.sin(t * 12) * 0.025 * this.opts.motion; c.scale(s, s);
      rr(c, -bw / 2, -20 * u, bw, 40 * u, 20 * u); fs(c, col, 4); label(c, strip, 0, 2, size, '#fff', { max: bw - 20 }); c.restore();
    }
    if (this.caption && this.opts.captions && !strip) {
      const cp = this.caption, size = (P ? 13 : 17) * u * this.opts.text; c.globalAlpha = sat((cp.life - cp.t) / 0.25) * sat(cp.t / 0.1);
      c.font = `800 ${size}px ${BODY}`; const bw = c.measureText(cp.text).width + 28 * u;
      const ty = Math.min(capY + 4, floorY - 150 * L.s);
      rr(c, cx - bw / 2, ty - size * 0.85, bw, size * 1.7, size * 0.85); fs(c, 'rgba(20,10,35,.78)', 0);
      label(c, cp.text, cx, ty + 1, size, '#fff', { font: BODY, weight: '800', lw: 0 }); c.globalAlpha = 1;
    }
    this.toasts.slice(-2).forEach((to, i, list) => {
      const k = easeOut(sat(to.t / 0.3)), a = sat((2.8 - to.t) / 0.3), size = (P ? 13 : 17) * u;
      c.font = `900 ${size}px ${BODY}`; const bw = Math.min(span, c.measureText(to.text).width + size * 3.6), bh = size * 2.1;
      // Wide screens queue toasts at the top; tall ones stack them over the rail.
      const ty = P ? stackY - bh * 0.7 - (strip ? 44 * u : 6) - (list.length - 1 - i) * (bh + 6) : this.topUsed + 8 + bh / 2;
      if (!P) this.topUsed = ty + bh / 2;
      c.save(); c.globalAlpha = a; c.translate(cx, ty + (1 - k) * (P ? 20 : -24));
      rr(c, -bw / 2, -bh / 2, bw, bh, bh / 2); fs(c, '#fff', 4);
      c.save(); c.translate(-bw / 2 + size * 1.3, 0); if (to.icon in ICON) drawIcon(c, to.icon, size / 34); else { star(c, 0, 0, size * 0.72); fs(c, to.color === '#8bd450' ? '#ffd23f' : to.color, 3); } c.restore();
      label(c, to.text, size * 0.7, 1, size, INK, { font: BODY, weight: '900', lw: 0, max: bw - size * 3 }); c.restore();
    });
  }

  drawBanner(c) {
    const b = this.banner, L = this.L, P = L.portrait, u = L.u; if (!b) return;
    const k = easeBack(sat(b.t / 0.35)), a = sat((b.life - b.t) / 0.3), out = sat((b.t - (b.life - 0.3)) / 0.3);
    const y = P ? L.stageTop - 70 * u : this.h * 0.4;
    c.font = `100px ${FONT}`; const size = Math.min((P ? 54 : 92) * u, ((this.w - 50) / c.measureText(b.text).width) * 100);
    c.save(); c.globalAlpha = a; c.translate(this.w / 2 + out * out * 300, y); c.rotate(-0.05); c.scale(k, k);
    label(c, b.text, 0, size * 0.08, size, INK, { lw: size * 0.26 });
    label(c, b.text, 0, 0, size, b.color, { lw: size * 0.2 });
    if (b.sub) {
      const ss = Math.max(14, Math.min(size * 0.3, 28 * u)); c.font = `900 ${ss}px ${BODY}`; const sw = Math.min(this.w - 24, c.measureText(b.sub).width + 36);
      rr(c, -sw / 2, size * 0.62, sw, ss * 1.8, ss); fs(c, INK, 0); label(c, b.sub, 0, size * 0.62 + ss * 0.92, ss, '#fff', { font: BODY, weight: '900', lw: 0, max: sw - 20 });
    }
    c.restore();
  }
}
const here = o => o.state !== 'away' && o.state !== 'leave';
const SKIN_COL = SKINS.map(s => s.body);
