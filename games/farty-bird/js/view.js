// Turns simulation state and events into a frame of cartoon.
import { T, clamp, lerp, damp } from './tuning.js';
import { INK, TAU, canvas, circle, ellipse, rrect, fillStroke, poly, line, star, text, easeOutBack, easeOut, FONT } from './paint.js';
import { drawBird, dizzy } from './birdart.js';
import { drawBackdrop, drawGround, drawUndersoil, scenery } from './scenery.js';
import { drawPillar, drawPlug, drawCandle, drawItem, drawPest, drawSnob, bubble, SHARDS } from './props.js';
import { Fx, GAS, GAS2, FOUL, FIRE, SMOKE, puffSprite } from './fx.js';
import { gateShift, pestY, xAt, speedAt } from './course.js';
import { BIRDS, HATS, VENUES, TOOT_WORDS, RIP_WORDS, SNOB_IDLE, SNOB_HIT, SHOUTS } from './content.js';

const WRECK = [['#e63946', '#d5dde6', '#f2c14e'], ['#fff3f7', '#ff9ec4', '#2f9e5b'], ['#f2b632', '#c3ccda', '#a4161a'], ['#ffc93c', '#eef1fa', '#8e86c9']];
export const SEAT_COLORS = ['#ffd23f', '#4cc9f0', '#ff6fae', '#80ed99', '#c77dff', '#ff9f43', '#f1f1f1', '#ff595e'];

export class View {
  constructor(cv) {
    this.cv = cv;
    this.c = cv.getContext('2d', { alpha: false });
    this.fx = new Fx();
    this.prefs = { shake: 0.8, flash: 0.7, motion: 1 };
    this.time = 0;
    this.anim = new Map();
    this.marks = { snob: new Map(), pest: [], gate: new Map() };
    this.zoom = 1; this.zoomTo = 1;
    this.cam = null; // optional override {x, y, zoom}
    this.hud = true;
    this.dprCap = 2;
    this.resize();
  }

  resize(w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, this.dprCap)) {
    this.W = w; this.H = h; this.dpr = dpr;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    // Fit the corridor plus a strip of ground; keep enough lookahead on phones.
    const portrait = h > w;
    this.scale = Math.min(h / (T.skyU + (portrait ? 150 : 64)), w / T.minViewU);
    this.vw = w / this.scale; this.vh = h / this.scale;
    const extra = this.vh - T.skyU;
    this.portrait = portrait;
    this.top = portrait ? -clamp(extra - 110, 0, Math.max(150, extra * 0.5)) : -Math.max(0, extra - 64) * 0.5;
    this.anchor = this.vw < 700 ? 0.27 : this.vw < 1000 ? 0.3 : 0.32;
  }

  bind(world, me) {
    this.world = world; this.me = me;
    this.fx.clear();
    this.anim.clear();
    this.marks = { snob: new Map(), pest: [], gate: new Map() };
    this.banner = null; this.hint = null; this.flashA = 0; this.scoreBump = 0; this.gasBump = 0; this.multBump = 0;
    this.shown = me ? me.score : 0;
    this.biome = world.course.biomeOf(me ? me.next : 0);
    this.prevBiome = this.biome; this.fade = 1;
    this.zoom = this.zoomTo = 1;
    this.bestFlag = null;
    this.finishX = world.battle ? xAt(T.heatSec) : 0;
    scenery(this.biome);
  }

  A(b) {
    let a = this.anim.get(b);
    if (!a) {
      a = { sq: 0, sqv: 0, rot: 0, jig: 0, jigv: 0, mood: 'idle', moodT: 0, wing: 0, flap: 0, crest: 0, crestv: 0, blink: 0, blinkAt: 2, strain: 0, queasy: 0, emit: 0, spin: 0, flash: 0, say: null, sayT: 0 };
      this.anim.set(b, a);
    }
    return a;
  }
  mood(b, m, t) { const a = this.A(b); a.mood = m; a.moodT = t; }
  pick(list) { return list[(this.fx.r() * list.length) | 0]; }
  skin(b) { return BIRDS[b.skin ?? 0] ?? BIRDS[0]; }

  // ---------- events ----------
  on(e) {
    const b = e.b, a = this.A(b), fx = this.fx, mine = b === this.me;
    const rx = b.x - 36, ry = b.y + 16;
    const say = (s, o = {}) => { if (mine) fx.word(b.x + 70, b.y < 150 ? b.y + 80 : b.y - 78, s, o); };
    const pts = e.pts ? `+${e.pts}` : null;
    switch (e.type) {
      case 'toot':
        a.sq = 1; a.sqv = 0; a.jigv = 30; a.flap = 1; a.crestv = -14;
        if (b.inferno > 0) { fx.flame(rx, ry, mine ? 8 : 3, 380); if (mine) fx.ring(rx, ry, 70, 'rgba(255,190,90,'); }
        else if (mine) {
          fx.toot(rx, ry, 1, e.n % 5 === 0 ? GAS2 : GAS);
          if (!b.ripping && (e.n % 4 === 1 || fx.r() < 0.12)) fx.word(rx - 40, ry + 34, this.pick(TOOT_WORDS), { size: 19, col: '#eaffb0', life: 0.55, vy: 20, vx: -40, follow: 0.3, rot: fx.rnd(-0.3, 0.1) });
        } else if (this.visible(b)) for (let i = 0; i < 2; i++) fx.puff(rx, ry, { vx: -60 + i * 30, vy: 80 + i * 40, size: 11, life: 0.45, a: 0.55 });
        if (a.moodT <= 0) this.mood(b, fx.r() < 0.2 ? 'squeeze' : 'shock', 0.13);
        break;
      case 'ripStart':
        a.sq = -0.8; a.jigv = 40;
        if (mine) {
          fx.word(b.x + 40, b.y > 480 ? b.y - 80 : b.y + 84, this.pick(RIP_WORDS), { size: 30, col: '#d4ff5a', life: 0.9, rot: -0.1 });
          fx.ring(rx, ry, 130, 'rgba(220,255,140,'); fx.shake(0.28); this.zoomTo = 0.95;
        }
        break;
      case 'ripEnd':
        if (mine) this.zoomTo = 1;
        this.mood(b, 'relief', 0.6);
        if (e.empty && mine) fx.word(rx - 20, ry, 'pfrt.', { size: 18, col: '#ddd', life: 0.7 });
        break;
      case 'empty':
        if (mine) { fx.word(rx - 10, ry + 20, '*squeak*', { size: 18, col: '#eee', life: 0.7 }); this.gasShake = 0.4; fx.puff(rx, ry, { size: 7, life: 0.4, pal: SMOKE }); }
        this.mood(b, 'worry', 0.5);
        break;
      case 'bean':
        if (mine) { fx.sparkle(e.x, e.y, '#ffd08a', 5, 150); this.gasBump = 1; a.beak = 0.25; }
        break;
      case 'feast': case 'cake':
        if (mine) { fx.sparkle(e.x, e.y, e.type === 'cake' ? '#ffb0e0' : '#c8ff8a', 12, 260); fx.ring(e.x, e.y, 80, 'rgba(220,255,160,'); this.gasBump = 1.5; if (e.it?.inside !== undefined && e.type === 'feast') break; say(e.type === 'cake' ? 'SWEET LOOT!' : 'CABBAGED!', { col: e.type === 'cake' ? '#ffb0e0' : '#c8ff8a', sub: pts }); this.mood(b, 'happy', 0.5); }
        break;
      case 'gold':
        fx.sparkle(e.x, e.y, '#ffe14d', 18, 340); fx.ring(e.x, e.y, 130, 'rgba(255,220,80,');
        fx.word(e.x, e.y - 40, mine ? 'GOLDEN BEAN!' : 'SNATCHED!', { col: '#ffe14d', size: mine ? 32 : 20, sub: mine ? pts : null });
        if (mine) { this.gasBump = 2; this.mood(b, 'happy', 0.8); }
        break;
      case 'fizz':
        if (mine) { fx.ring(b.x, b.y, 80, 'rgba(140,220,255,'); say('FIZZ SHIELD!', { col: '#9fe3ff', sub: e.extra ? pts : 'one free bonk' }); }
        break;
      case 'inferno':
        fx.explode(b.x, b.y, mine ? 0.8 : 0.4);
        if (mine) { fx.shake(0.5); this.flash('#ffb347', 0.5); this.showBanner('INFERNO GUT!', 'Smash through everything!', '#ffb02e', 1.8); this.zoomTo = 0.93; }
        break;
      case 'infernoEnd':
        if (mine) { this.zoomTo = 1; for (let i = 0; i < 6; i++) fx.puff(rx, ry, { vx: fx.rnd(-100, 50), vy: fx.rnd(-80, 40), size: 20, pal: FIRE[3], life: 0.8 }); this.mood(b, 'relief', 0.8); }
        break;
      case 'gate':
        if (mine) { this.scoreBump = 1; this.marks.gate.set(e.g.i, this.time); }
        break;
      case 'perfect':
        if (mine) { say(this.pick(SHOUTS.perfect), { col: '#bff4ff', size: 21, sub: pts, life: 0.75 }); if (a.moodT <= 0.2) this.mood(b, 'smug', 0.6); }
        break;
      case 'shave':
        if (mine) { say(this.pick(SHOUTS.shave), { col: '#ffb0c8', size: 25, sub: pts }); fx.feathers(b.x, b.y, this.skin(b).body, 3, 200); this.mood(b, 'shock', 0.45); }
        break;
      case 'mult':
        if (mine) { this.multBump = 1; fx.ring(b.x, b.y, 90, 'rgba(255,230,120,'); }
        break;
      case 'snob':
        if (mine || !this.marks.snob.has(e.g.i)) {
          if (mine) this.marks.snob.set(e.g.i, { t: this.time, line: this.pick(SNOB_HIT[e.g.biome]) });
        }
        if (mine) {
          fx.stink(e.x, e.y - 20, 3);
          for (let i = 0; i < 4; i++) fx.puff(e.x + fx.rnd(-20, 20), e.y + fx.rnd(-10, 20), { vx: fx.rnd(-40, 40), vy: -30, size: 18, life: 0.8, a: 0.75 });
          fx.word(e.x + 50, e.y + 10, pts, { col: '#d4ff5a', size: 22, follow: 0.2 });
          this.mood(b, 'smug', 0.7);
        }
        break;
      case 'swat':
        if (mine) {
          this.marks.pest.push({ x: e.x, y: e.y, vx: 380, vy: -520, rot: 0, t: 0 });
          fx.burst(e.x, e.y, 50, '#f0c8ff'); say(this.pick(SHOUTS.swat), { col: '#e9c8ff', size: 23, sub: pts });
        }
        break;
      case 'freshened':
        this.mood(b, 'queasy', 0.8);
        if (mine) {
          this.marks.pest.push({ x: e.x, y: e.y, vx: 200, vy: -300, rot: 0, t: 0 });
          for (let i = 0; i < 8; i++) fx.puff(e.x, e.y, { vx: fx.rnd(-200, 200), vy: fx.rnd(-200, 100), size: 18, pal: ['#f3c4ff', '#c77dff', '#fff'], life: 0.7 });
          fx.shake(0.3); this.gasShake = 0.5;
          say('DEODORISED!', { col: '#f0b8ff', size: 28, sub: 'gas & streak lost' });
        }
        break;
      case 'smash': {
        const g = e.g;
        if (mine) {
          fx.shards(e.x, e.y, g.w, g.plug.y1 - g.plug.y0, SHARDS[g.biome], 22);
          fx.burst(g.x + 30, b.y, 70); fx.parts[fx.parts.length - 1].front = false; fx.ring(e.x, e.y, 150);
          fx.shake(0.45); fx.kick = 10;
          say(this.pick(SHOUTS.smash), { col: '#ffe14d', size: 36, sub: pts, life: 1 });
        } else if (this.visible(b)) fx.shards(e.x, e.y, g.w, 60, SHARDS[g.biome], 5, 250);
        break;
      }
      case 'boom': {
        const g = e.g;
        if (mine) {
          fx.explode(e.x, e.y, 1.1); fx.shards(e.x, e.y, g.w, 100, SHARDS[g.biome], 18, 560);
          fx.shake(0.7); this.flash('#ffcf70', 0.45);
          say(this.pick(SHOUTS.boom), { col: '#ffb02e', size: 42, sub: pts, life: 1.1 });
          this.mood(b, 'shock', 0.6);
        }
        break;
      }
      case 'wreck':
        if (mine) {
          fx.explode(e.x, e.y, 1); fx.shards(e.x, e.y, e.g.w, 400, WRECK[e.g.biome], 30, 600);
          fx.shake(0.55); say(this.pick(SHOUTS.wreck), { col: '#ffcf5a', size: 36, sub: pts });
        }
        break;
      case 'nudge': case 'bonk':
        if (mine) { a.sq = -0.7; fx.sparkle(b.x, b.y + (e.side ?? -1) * 20, '#fff', 4, 120); }
        break;
      case 'shieldPop':
        fx.ring(b.x, b.y, 110, 'rgba(140,220,255,'); fx.sparkle(b.x, b.y, '#bff4ff', 14, 300);
        if (mine) { fx.shake(0.4); say('SAVED BY FIZZ!', { col: '#9fe3ff', size: 28 }); }
        break;
      case 'gassed':
        a.queasy = 1; this.mood(b, 'queasy', 1.4);
        if (!mine) this.chatter(b, ['*KOFF*', 'EURGH!', 'MY EYES!', 'WHY?!']);
        fx.stink(b.x, b.y - 20, 3);
        if (mine) { fx.shake(0.35); this.flash('#a8d84a', 0.4); say('YOU GOT GASSED!', { col: '#c9ec5a', size: 28, sub: 'multiplier down' }); }
        break;
      case 'dust':
        if (mine) {
          const again = this.time - (this.dustAt ?? -9) < 0.6 && this.time >= this.dustAt; this.dustAt = this.time;
          if (again) fx.word(e.x, e.y - 30, pts, { col: '#d4ff5a', size: 20 }); else say(this.pick(SHOUTS.dust), { col: '#d4ff5a', size: 32, sub: pts, life: 1.2 }); fx.sparkle(b.x, b.y, '#d4ff5a', 12, 260); this.mood(b, 'smug', 1.2); }
        break;
      case 'crash':
        a.flash = 0.12; a.spin = 0; a.sq = -1;
        if (this.visible(b) || mine) { fx.feathers(b.x, b.y, this.skin(b).body, mine ? 16 : 7); fx.burst(b.x + 14, b.y, mine ? 70 : 40, '#fff'); }
        if (mine) { fx.shake(0.75); this.flash('#ffffff', 0.55); this.zoomTo = 1; fx.word(b.x + 30, b.y - 50, this.pick(['BONK!', 'OOF!', 'THWACK!', 'DOINK!']), { size: 40, col: '#fff', life: 0.8, follow: this.world.battle ? 0.8 : 0 }); }
        else if (this.visible(b)) this.chatter(b, ['NOOO!', 'MY SPLEEN!', 'OOF!', 'LAG!']);
        break;
      case 'land':
        a.sq = -1;
        if (mine || this.visible(b)) for (let i = 0; i < (mine ? 6 : 2); i++) fx.puff(b.x + fx.rnd(-20, 20), T.skyU - 6, { vx: fx.rnd(-160, 160), vy: -30, size: 14, pal: SMOKE, life: 0.5, a: 0.8 });
        if (mine) { fx.shake(0.25); a.lastToot = 0.35; }
        break;
      case 'respawn':
        a.rot = 0; a.spin = 0; a.queasy = 0; fx.ring(b.x, b.y, 70); this.mood(b, 'happy', 0.5);
        break;
      case 'biome':
        if (mine) this.enterBiome(e.biome);
        break;
    }
  }

  chatter(b, lines) { // one heckling rival at a time
    if (this.time - (this.chatAt ?? -9) < 1.1 && this.time >= this.chatAt) return;
    this.chatAt = this.time;
    const a = this.A(b); a.say = this.pick(lines); a.sayT = 1.1;
  }
  enterBiome(i, quiet = false) {
    if (i === this.biome) return;
    this.prevBiome = this.biome; this.biome = i; this.fade = 0;
    scenery(i);
    if (!quiet) this.showBanner(VENUES[i].name, VENUES[i].sub, '#fff', 2.6);
  }
  showBanner(title, sub, col = '#fff', life = 2.4) { this.banner = { title, sub, col, life, age: 0, y: this.hudY(this.vh) }; }
  flash(col, a) { this.flashCol = col; this.flashA = a; }
  visible(b) { const x = b.x - (this.camX ?? 0); return x > -80 && x < this.vw + 80; }

  // ---------- per-frame ----------
  update(dt, rawDt = dt) {
    this.time += dt;
    const w = this.world, me = this.me;
    if (!w) return;
    const scroll = me && !me.alive && !w.battle ? 0 : w.frozen || this.still ? 0 : speedAt(w.t);
    this.fx.update(dt, scroll);
    this.fade = Math.min(1, this.fade + rawDt / 1.4);
    this.flashA = Math.max(0, (this.flashA ?? 0) - rawDt * 2.5);
    for (const k of ['scoreBump', 'gasBump', 'multBump', 'gasShake']) if (this[k] > 0) this[k] = Math.max(0, this[k] - rawDt * 4);
    if (this.banner && (this.banner.age += rawDt) > this.banner.life) this.banner = null;
    if (me) {
      this.shown = me.score - this.shown < 1 ? me.score : this.shown + (me.score - this.shown) * damp(14, rawDt);
      if (w.battle) { const g = w.course.gates[w.course.indexAt(xAt(w.t))]; if (g) this.enterBiome(g.biome); }
    }
    const zt = this.prefs.motion ? this.zoomTo : 1;
    this.zoom += (zt - this.zoom) * damp(4, rawDt);

    for (const p of this.marks.pest) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; p.rot += 18 * dt; }
    this.marks.pest = this.marks.pest.filter(p => p.t < 1.5);

    for (const b of w.birds) {
      const a = this.A(b);
      // springs
      const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
      for (let i = 0; i < n; i++) {
        a.sqv += (-T.springK * a.sq - T.springDamp * a.sqv) * h; a.sq += a.sqv * h;
        a.jigv += (-300 * a.jig - 9 * a.jigv) * h; a.jig += a.jigv * h;
        a.crestv += (-200 * a.crest - 10 * a.crestv) * h; a.crest += a.crestv * h;
      }
      a.moodT -= dt; a.flap = Math.max(0, a.flap - dt * 4); a.flash -= rawDt; a.sayT -= dt;
      if (a.beak > 0) a.beak -= dt;
      a.blinkAt -= dt; if (a.blinkAt < 0) { a.blink = 1; if (a.blinkAt < -0.12) { a.blink = 0; a.blinkAt = 1.5 + this.fx.r() * 3; } }
      a.strain += ((b.ripping ? 1 : 0) - a.strain) * damp(b.ripping ? 10 : 4, dt);
      a.queasy = Math.max(b.wobble > 0 ? 1 : 0, a.queasy - dt * 0.8);
      let target = b.vy < 0 ? T.tiltUpRad * clamp(-b.vy / 500) : T.tiltDownRad * clamp((b.vy - 250) / 500);
      if (b.ripping) target = clamp(b.vy / 900, -0.35, 0.35) - 0.05;
      if (w.frozen || this.still) target = Math.sin(this.time * 3) * 0.06;
      if (!b.alive) {
        if (!b.landed) a.spin += dt * 11;
        a.rot = b.landed ? Math.PI : a.spin;
        if (a.lastToot > 0 && (a.lastToot -= dt) <= 0) {
          this.fx.puff(b.x + 26, b.y - 6, { vx: 30, vy: -50, size: 10, life: 1.1, grow: 2.2 });
          this.fx.word(b.x + 50, b.y - 40, 'pfrrt…', { size: 18, col: '#eaffb0', life: 1, follow: 0, vy: -30 });
          this.onLastToot?.();
        }
      } else a.rot += (target - a.rot) * damp(b.vy < 0 ? 22 : T.tiltPerSec * 0.6, dt);
      a.wing = b.ripping ? 0.5 + Math.sin(this.time * 60) * 0.5 : a.flap > 0 ? Math.sin(a.flap * 18) * 1.0 : 0.25 + Math.sin(this.time * (this.still || w.frozen ? 22 : 8) + b.x) * (this.still || w.frozen ? 0.7 : 0.2);

      if (b.alive && (b.ripping || b.inferno > 0) && this.visible(b) && dt > 0) {
        a.emit -= dt;
        const mine = b === me;
        while (a.emit <= 0) {
          a.emit += (mine ? 0.03 : 0.07) / Math.max(0.5, this.fx.quality);
          const rx = b.x - 38, ry = b.y + 14;
          if (b.inferno > 0) { this.fx.flame(rx - 40, ry, 1, 380, Math.PI, 0.3); if (mine && this.fx.r() < 0.25) this.fx.puff(rx - 90, ry, { vx: -100, vy: -60, size: 12, pal: FIRE[3], life: 0.7, a: 0.35 }); }
          else this.fx.puff(rx, ry + this.fx.rnd(-5, 5), { vx: this.fx.rnd(-520, -260), vy: this.fx.rnd(-90, 90) - b.vy * 0.3, size: this.fx.rnd(11, 19) * (mine ? 1 : 0.75), grow: 2.4, life: this.fx.rnd(0.4, 0.7), pal: !mine && w.battle ? FOUL : this.fx.r() < 0.3 ? GAS2 : GAS, a: mine ? 0.95 : 0.6 });
          if (mine && this.fx.r() < 0.3) this.fx.add({ k: 'streak', x: b.x + this.fx.rnd(0, 300), y: b.y + this.fx.rnd(-120, 120), vx: -900, vy: 0, life: 0.25, size: 60, col: 'rgba(255,255,255,0.7)' });
        }
        if (mine && b.ripping) this.fx.trauma = Math.max(this.fx.trauma, 0.22);
      }
    }
  }

  // ---------- draw ----------
  draw(alpha = 1) {
    const c = this.c, w = this.world, me = this.me;
    if (!w) return;
    const ix = b => lerp(b.px, b.x, alpha), iy = b => lerp(b.py, b.y, alpha);
    const narrowK = this.vw < 700 ? 0.75 : 0.4;
    const focusX = w.battle ? xAt(Math.max(0, w.t)) + (me ? me.lead * narrowK : 0) : me ? ix(me) : xAt(w.t);
    let zoom = this.zoom, camX = focusX - this.vw * (w.battle ? this.anchor + 0.06 : this.anchor), camY = 0;
    let cx = this.vw * this.anchor, cy = T.skyU / 2;
    if (this.cam) {
      zoom = this.cam.zoom ?? 1;
      cx = this.vw / 2; cy = this.vh / 2 + this.top;
      camX = (this.cam.x ?? focusX) - cx + (this.cam.dx ?? 0);
      camY = (this.cam.y ?? (me ? iy(me) : cy)) - cy + (this.cam.dy ?? 0);
    }
    this.camX = camX;
    const k = this.scale * this.dpr;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;

    // shake
    const tr = this.fx.trauma * this.fx.trauma * this.prefs.shake, tt = this.time * 38;
    const shx = (Math.sin(tt) + Math.sin(tt * 1.7 + 1)) * 0.5 * tr * T.shakeMaxU + this.fx.kick * this.prefs.shake;
    const shy = (Math.sin(tt * 1.3 + 2) + Math.sin(tt * 2.1)) * 0.5 * tr * T.shakeMaxU;

    // backdrop (gentler zoom)
    const bz = this.cam ? 1 + (zoom - 1) * 0.35 : 1 + (zoom - 1) * 0.5 + 0.0;
    const pad = 1.04;
    c.setTransform(k, 0, 0, k, 0, -this.top * k);
    c.translate(this.vw / 2 + shx * 0.3, T.skyU / 2 + shy * 0.3); c.scale(bz * pad, bz * pad); c.translate(-this.vw / 2, -T.skyU / 2 - camY * 0.15);
    const m = this.cam ? 400 : 60, bt = this.top - m, bb = this.top + this.vh + m;
    if (this.fade < 1) {
      drawBackdrop(c, this.prevBiome, camX, this.vw, bt, bb, this.time);
      // Composite the incoming venue offscreen so its layers fade as one.
      const o = this.fadeCv ??= canvas(8, 8);
      if (o.width !== this.cv.width || o.height !== this.cv.height) { o.width = this.cv.width; o.height = this.cv.height; }
      const oc = o.getContext('2d');
      oc.setTransform(c.getTransform());
      drawBackdrop(oc, this.biome, camX, this.vw, bt, bb, this.time);
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = this.fade * this.fade * (3 - 2 * this.fade); c.drawImage(o, 0, 0); c.restore();
    } else drawBackdrop(c, this.biome, camX, this.vw, bt, bb, this.time);

    // world transform
    c.setTransform(k, 0, 0, k, 0, -this.top * k);
    c.translate(cx + shx, cy + shy);
    c.rotate(Math.sin(tt * 0.9) * tr * T.shakeMaxRad + (this.cam?.roll ?? 0));
    c.scale(zoom, zoom);
    c.translate(-cx, -cy - camY);
    const left = camX + cx - cx / zoom - 150, right = camX + cx + (this.vw - cx) / zoom + 150;
    const bottom = cy + camY + (this.top + this.vh - cy) / zoom + 50;

    const gs = w.course.gates, i0 = Math.max(0, w.course.indexAt(left) - 1);
    const vis = [];
    if (!this.bare) for (let i = i0; i < gs.length && gs[i].x < right; i++) vis.push(gs[i]);

    if (this.bestFlag && this.bestFlag > left && this.bestFlag < right) this.drawFlag(c, this.bestFlag - camX, 'BEST');

    for (const g of vis) this.drawGate(c, g, g.x - camX);
    if (this.finishX && this.finishX > left - 100 && this.finishX < right) this.drawFinish(c, this.finishX - camX);
    for (const g of vis) for (const it of g.items) {
      if (it.x < left || it.x > right) continue;
      if (me?.taken.has(it.id)) continue;
      if (it.gold !== undefined && w.goldOwner.has(it.gold)) continue;
      if (it.inside !== undefined && !me?.smashed.has(it.inside)) continue;
      drawItem(c, it.kind, it.x - camX, it.y, this.time, it.id);
    }
    if (!this.bare) for (const p of w.course.pests) {
      if (p.x < left) continue; if (p.x > right) break;
      if (me?.swatted.has(p.id)) continue;
      drawPest(c, p.x - camX, pestY(p, w.t), this.time + p.phase);
    }
    for (const p of this.marks.pest) { c.save(); c.translate(p.x - camX, p.y); c.rotate(p.rot); drawPest(c, 0, 0, this.time); c.restore(); }

    // lingering flock clouds
    for (const cl of w.clouds) {
      const u = cl.age / T.dustLifeSec, own = me && cl.owner === me.id;
      if (cl.blast) {
        if (cl.age < 0.4) { const k = cl.age / 0.4; circle(c, cl.x - camX, cl.y, cl.r * (0.4 + 0.6 * easeOut(k))); c.fillStyle = `rgba(200,240,90,${0.3 * (1 - k)})`; c.fill(); c.strokeStyle = `rgba(230,255,160,${0.9 * (1 - k)})`; c.lineWidth = 6; c.stroke(); }
        continue;
      }
      cl.v ??= (this.fx.r() * 4) | 0;
      const s = cl.r * (1.7 + u * 0.8);
      c.globalAlpha = (own ? 0.4 : 0.7) * (1 - u * u);
      c.drawImage(puffSprite(own ? GAS : FOUL, cl.v), cl.x - camX - s / 2, cl.y - s / 2, s, s);
    }
    c.globalAlpha = 1;

    this.fx.draw(c, camX, false);
    for (const b of w.birds) if (b !== me && b.x > left && b.x < right && !b.hidden) this.drawOne(c, b, ix(b) - camX, iy(b), false);
    if (me && !me.hidden) this.drawOne(c, me, ix(me) - camX, iy(me), true);

    // ground spans the zoomed view
    const gl = cx - cx / zoom - 60, gw = this.vw / zoom + 120;
    c.save(); c.translate(gl, 0);
    const gb = this.fade < 0.5 ? this.prevBiome : this.biome;
    drawGround(c, gb, camX + gl, gw, bottom);
    drawUndersoil(c, gb, camX + gl, gw, bottom);
    c.restore();

    this.fx.draw(c, camX, true);
    if (w.battle && !this.cam) for (const b of w.birds) { // off-screen rivals
      if (b === me || !b.alive) continue;
      const sx = b.x - camX, edge = sx < -10 ? 1 : sx > this.vw + 10 ? -1 : 0;
      if (!edge) continue;
      const ex = edge > 0 ? 8 : this.vw - 8;
      poly(c, [ex, b.y, ex + edge * 22, b.y - 15, ex + edge * 22, b.y + 15]); fillStroke(c, SEAT_COLORS[(b.color ?? 0) % 8], 3);
    }
    for (const g of vis) this.drawChatter(c, g, g.x - camX);
    this.fx.ceil = this.hud && !this.cam ? this.top + (w.battle ? 190 : 150) : 40;
    this.fx.drawWords(c, camX, this.cam ? 1e5 : this.vw);

    // screen space
    c.setTransform(k, 0, 0, k, 0, 0);
    this.drawOverlay(c);
  }

  drawGate(c, g, x) {
    const w = this.world, me = this.me, s = gateShift(g, w.t);
    if (me?.wrecked.has(g.i)) return;
    const top = g.top + s, bot = g.bottom + s;
    let wob = 0;
    const hitAt = this.marks.gate.get(g.i);
    if (hitAt !== undefined && this.time - hitAt < 0.3) wob = Math.sin((this.time - hitAt) * 40) * 2 * (1 - (this.time - hitAt) / 0.3);
    if (g.plug && !me?.smashed.has(g.i)) {
      const hot = me && me.gas >= T.ripMinGas && g.x - me.x < 420 && g.x > me.x - 40;
      drawPlug(c, g, x, g.plug.y0 + s - (g.plug.side <= 0 && g.plug.side ? 6 : 0), g.plug.y1 + s + (g.plug.side === 1 ? 6 : 0), this.time, hot);
      if (g.fuse) drawCandle(c, g.fuse.x - g.x + x, g.fuse.y + 4, this.time);
      else {
        const my = (g.plug.y0 + g.plug.y1) / 2 + s;
        c.save(); c.globalAlpha = 0.95; circle(c, x + g.w / 2, my, 17); fillStroke(c, 'rgba(43,26,46,0.72)', 2.5, '#fff3a0');
        text(c, '?', x + g.w / 2, my + 1, 24, '#fff3a0', { lw: 0 }); c.restore();
      }
    }
    drawPillar(c, g, x + wob, top, true);
    drawPillar(c, g, x - wob, bot, false);
    if (g.amp) { // motion chevrons
      const dir = Math.cos((w.t / T.movePeriodSec) * TAU + g.phase) > 0 ? 1 : -1;
      for (const [yy, d] of [[top - 50, dir], [bot + (g.snob ? 120 : 50), dir]]) {
        c.save(); c.translate(x + g.w / 2, yy); c.scale(1, d);
        for (let i = 0; i < 2; i++) { c.beginPath(); c.moveTo(-14, -8 + i * 14); c.lineTo(0, 4 + i * 14); c.lineTo(14, -8 + i * 14); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = 10; c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 5; c.stroke(); }
        c.restore();
      }
    }
    if (g.snob) {
      const m = this.marks.snob.get(g.i);
      drawSnob(c, g.biome, g.snob.look, x + g.w / 2, g.snob.y + s + 22, this.time, m ? this.time - m.t : -1, g.snob.line);
    }
  }

  drawChatter(c, g, x) {
    if (!g.snob || !this.me || this.me.wrecked.has(g.i) || this.quiet) return;
    const s = gateShift(g, this.world.t), y = g.snob.y + s, m = this.marks.snob.get(g.i);
    if (m) {
      const age = this.time - m.t;
      if (age < 1.3) {
        const sc = easeOutBack(clamp(age / 0.2));
        c.save(); c.translate(x + g.w / 2 + 10, Math.min(y + 92, T.skyU - 26)); c.scale(sc, sc); c.rotate(-0.06);
        bubble(c, 0, 0, m.line, 19, clamp((1.3 - age) / 0.3), true); c.restore();
      }
    } else {
      const d = g.x - this.me.x;
      if (d < 330 && d > 90 && g.snob.line % 3 !== 0 && this.me.alive) {
        const list = SNOB_IDLE[g.biome];
        bubble(c, x + g.w / 2, Math.min(y + 88, T.skyU - 20), list[g.snob.line % list.length], 15, clamp((330 - d) / 60) * clamp((d - 90) / 50));
      }
    }
  }

  drawFlag(c, x, label) {
    line(c, x, T.skyU, x, 60, 5, 'rgba(43,26,46,0.5)');
    c.save(); c.setLineDash([14, 12]); line(c, x, T.skyU, x, 60, 3, '#fff'); c.restore();
    const wv = Math.sin(this.time * 6) * 5;
    poly(c, [x, 64, x + 92, 74 + wv, x + 80, 88, x + 92, 104 + wv, x, 110]); fillStroke(c, '#ff5d73', 3.5);
    text(c, label, x + 42, 88, 22, '#fff');
  }
  drawFinish(c, x) {
    for (let y = -200, i = 0; y < T.skyU; y += 20, i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? INK : '#fff'; c.fillRect(x + j * 20, y, 20, 20); }
    rrect(c, x - 60, 70, 160, 50, 12); fillStroke(c, '#ff5d73', 4); text(c, 'FINISH', x + 20, 96, 32);
  }

  drawOne(c, b, x, y, mine) {
    const a = this.A(b), skin = this.skin(b);
    let mood = a.moodT > 0 ? a.mood : 'idle';
    if (!b.alive) mood = 'dead';
    else if (b.ripping) mood = 'rip';
    else if (b.wobble > 0) mood = 'queasy';
    else if (b.inferno > 0) mood = 'fire';
    else if (mood === 'idle' && b.vy > 560) mood = 'worry';
    else if (mood === 'idle' && a.idleMood) mood = a.idleMood;

    // eyes on the next snack or gate
    let look = [1, clamp(b.vy / 600, -0.6, 0.8)];
    const g = this.world.course.gates[b.next];
    if (g && b.alive) look = [1, clamp((g.cy - b.y) / 160, -1, 1)];
    if (a.look) look = a.look;

    const sq = clamp(a.sq, -1.2, 1.2) * T.squash;
    let sx = 1 - sq * 0.7, sy = 1 + sq;
    if (b.ripping) { sx = 1.14 + Math.sin(this.time * 70) * 0.03; sy = 0.92 + Math.cos(this.time * 55) * 0.03; x += Math.sin(this.time * 90) * 1.5; }
    if (!b.alive && b.landed) { sx = 1.15 - sq * 0.3; sy = 0.85 + sq * 0.3; }
    const blink = b.mercy > 0 && b.alive && b.inferno <= 0 && Math.floor(this.time * 14) % 2 === 0;

    c.save(); c.translate(x, y);
    if (b.inferno > 0 && b.alive) {
      const warn = b.inferno < T.infernoWarnSec && Math.floor(this.time * 10) % 2;
      if (!warn) {
        const gr = c.createRadialGradient(0, 0, 10, 0, 0, 90); gr.addColorStop(0, 'rgba(255,220,120,0.95)'); gr.addColorStop(0.5, 'rgba(255,140,40,0.5)'); gr.addColorStop(1, 'rgba(255,80,20,0)');
        c.fillStyle = gr; c.fillRect(-90, -90, 180, 180);
        // jet cone
        for (const [len, wd, col] of [[150, 30, '#ff5a1f'], [115, 21, '#ffa62b'], [75, 12, '#fff3a0']]) {
          const L = len * (b.ripping ? 1.4 : 1) * (0.85 + Math.sin(this.time * 50 + len) * 0.1 + Math.sin(this.time * 31) * 0.06);
          c.beginPath(); c.moveTo(10, 6 - wd * 1.1);
          c.quadraticCurveTo(-L * 0.5, 12 - wd * 1.2, -L, 14 + Math.sin(this.time * 40) * 6);
          c.quadraticCurveTo(-L * 0.5, 14 + wd * 1.3, 10, 8 + wd * 1.1);
          c.quadraticCurveTo(50, 6, 10, 6 - wd * 1.1);
          c.fillStyle = col; c.fill();
        }
      }
    }
    if (b.ripping && mine) { // bow shock
      c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 5; c.lineCap = 'round';
      for (let i = 0; i < 2; i++) { c.beginPath(); c.arc(4 + i * 12 + ((this.time * 60) % 12), 0, 44 + i * 6, -0.9, 0.9); c.globalAlpha = 0.7 - i * 0.3; c.stroke(); }
      c.globalAlpha = 1;
    }
    if (mine && this.world.battle && b.alive) { // keep yourself findable in a crowd
      circle(c, 0, 2, 47); c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 3; c.setLineDash([8, 9]); c.lineDashOffset = -this.time * 20; c.stroke(); c.setLineDash([]);
    }
    if (!mine && this.world.battle) c.globalAlpha = this.me && Math.abs(this.me.x - b.x) < 60 && Math.abs(this.me.y - b.y) < 50 ? 0.55 : 0.92;
    const sc = T.birdScale * (mine ? 1 : 0.86) * (a.scale ?? 1);
    drawBird(c, skin, HATS[b.hat ?? 0]?.id, {
      t: this.time + (b.seed ?? 0), sx, sy, rot: a.rot + (b.wobble > 0 ? Math.sin(this.time * 25) * 0.2 : 0), scale: sc, mood, wing: a.wing, look,
      bloat: clamp(b.gas / T.gasMax), jiggle: clamp(a.jig, -1.5, 1.5) + (b.ripping ? Math.sin(this.time * 80) * 0.8 : 0),
      blink: a.blink, crest: clamp(a.crest, -0.6, 0.6) - clamp(b.vy / 1500, -0.4, 0.4), tail: Math.sin(this.time * 10) * 0.1 + clamp(b.vy / 1200, -0.5, 0.5),
      strain: a.strain, queasy: a.queasy, flash: a.flash > 0 && this.prefs.flash > 0 ? 1 : 0, alpha: blink ? 0.45 : 1,
      beak: a.beak > 0 ? 0.8 : undefined,
    });
    c.globalAlpha = 1;
    if (b.shield && b.alive) {
      const r = 50 + Math.sin(this.time * 6) * 2;
      const gr = c.createRadialGradient(-10, -12, 4, 0, 0, r); gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.7, 'rgba(140,220,255,0.12)'); gr.addColorStop(1, 'rgba(140,220,255,0.55)');
      circle(c, 0, 0, r); c.fillStyle = gr; c.fill(); c.strokeStyle = 'rgba(230,250,255,0.9)'; c.lineWidth = 2.5; c.stroke();
      ellipse(c, -18, -22, 10, 5, -0.7); c.fillStyle = 'rgba(255,255,255,0.8)'; c.fill();
    }
    if (!b.alive && b.landed) dizzy(c, 0, -34, this.time);
    const crowd = !mine && this.world.birds.length > 4 && this.world.birds.some(o => o !== b && o.alive && Math.abs(o.x - b.x) < 90 && o.y < b.y && b.y - o.y < 70);
    if (!mine && this.world.battle && b.name && !this.hideNames && !crowd && b.alive && !(a.sayT > 0)) {
      c.font = `15px ${FONT}`;
      const tw = c.measureText(b.name).width + 14, ty = -50 - (b.hat ? 14 : 0);
      rrect(c, -tw / 2, ty - 11, tw, 22, 11); c.fillStyle = 'rgba(43,26,46,0.72)'; c.fill();
      text(c, b.name, 0, ty + 1, 15, SEAT_COLORS[(b.color ?? 0) % 8], { lw: 0 });
    }
    if (a.sayT > 0 && a.say) bubble(c, 10, -62, a.say, 16, clamp(a.sayT / 0.3), true);
    c.restore();
  }

  // ---------- overlay ----------
  drawOverlay(c) {
    const W = this.vw, H = this.vh, me = this.me;
    if (me?.inferno > 0) {
      const g = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(255,100,20,0)'); g.addColorStop(1, `rgba(255,90,20,${0.35 + Math.sin(this.time * 10) * 0.08})`);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    if (me && this.A(me).queasy > 0) {
      const g = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(140,200,40,0)'); g.addColorStop(1, `rgba(140,200,40,${0.5 * this.A(me).queasy})`);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    if (this.flashA > 0 && this.prefs.flash > 0) {
      c.globalAlpha = this.flashA * this.prefs.flash * 0.6; c.fillStyle = this.flashCol; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
    }
    if (this.hud && me) this.drawHud(c, W, H);
    if (this.banner) {
      const bn = this.banner, i = clamp(bn.age / 0.35), o = clamp((bn.life - bn.age) / 0.4);
      const y = this.cam ? H * 0.25 : bn.y;
      c.save(); c.globalAlpha = o; c.translate(W / 2, y); const s = easeOutBack(i) * Math.min(1, W / 620); c.scale(s, s); c.rotate(-0.03);
      c.font = `54px ${FONT}`; const tw = Math.max(300, c.measureText(bn.title).width + 80);
      rrect(c, -tw / 2, -44, tw, 96, 26); c.fillStyle = 'rgba(43,26,46,0.55)'; c.fill();
      text(c, bn.title, 0, -10, 54, bn.col, { shadow: 5 });
      text(c, bn.sub, 0, 32, 23, '#fff6d8');
      c.restore();
    }
    if (this.hint) this.drawHint(c, W, H);
    if (this.overlay) this.overlay(c, W, H);
  }
  hudY(H) {
    // Keep banners off the bird.
    const by = this.me ? this.me.y - this.top : H;
    return by < H * 0.45 && !this.portrait ? H - 215 : Math.max(H * 0.3, this.portrait ? 250 : 215);
  }

  drawHint(c, W, H) {
    const h = this.hint, s = Math.min(1, (W - 20) / 520);
    const pulse = 1 + Math.sin(this.time * 7) * 0.03;
    c.save(); c.translate(W / 2, this.top < -100 ? -this.top + T.skyU + 70 : H - 120 + 0); 
    if (this.top >= -100) c.translate(0, -10);
    c.globalAlpha = clamp(h.age / 0.2) * clamp(h.out ?? 1);
    c.scale(s * pulse, s * pulse);
    c.font = `28px ${FONT}`;
    const tw = c.measureText(h.text).width + 90;
    rrect(c, -tw / 2, -30, tw, 60, 30); fillStroke(c, 'rgba(43,26,46,0.82)', 3, '#d4ff5a');
    // key / finger glyph
    const gx = -tw / 2 + 36, down = h.hold ? (this.time % 1.4) < 1.0 : (this.time % 0.6) < 0.2;
    circle(c, gx, 0, 19); fillStroke(c, down ? '#d4ff5a' : '#fff', 3);
    if (h.hold) { c.beginPath(); c.arc(gx, 0, 24, -Math.PI / 2, -Math.PI / 2 + TAU * clamp((this.time % 1.4) / 1)); c.strokeStyle = '#d4ff5a'; c.lineWidth = 4; c.stroke(); }
    text(c, h.hold ? '•••' : '!', gx, down ? 2 : 0, h.hold ? 14 : 24, INK, { lw: 0 });
    text(c, h.text, 22, 2, 28, '#fff', { lw: 0 });
    c.restore();
  }

  drawHud(c, W, H) {
    const me = this.me, w = this.world, narrow = W < 700;
    const inset = this.safeTop ?? 0;
    const y0 = inset + (narrow ? (w.battle ? 92 : 70) : 52);
    // score
    const s = 1 + (this.scoreBump ?? 0) * 0.12;
    c.save(); c.translate(W / 2, y0); c.scale(s, s);
    text(c, String(Math.round(this.shown)), 0, 0, narrow ? 62 : 60, '#fff', { shadow: 5, lw: 11 });
    c.restore();
    if (me.mult > 1) {
      const m = 1 + (this.multBump ?? 0) * 0.6;
      c.font = `60px ${FONT}`;
      const off = c.measureText(String(Math.round(this.shown))).width / 2 + 44;
      c.save(); c.translate(W / 2 + off, y0 + 2); c.rotate(0.12); c.scale(m, m);
      star(c, 0, 0, 24, 34, 10, this.time); fillStroke(c, ['#fff', '#fff', '#7ee081', '#4cc9f0', '#ff9f43', '#ff5d9e'][me.mult], 4);
      text(c, '×' + me.mult, 0, 2, 26, '#fff');
      c.restore();
    }
    // gas gauge: three pips
    const gw = narrow ? 210 : 230, gx = W / 2 - gw / 2 + 14, gy = y0 + 44;
    const gxs = gx + (this.gasShake > 0 ? Math.sin(this.time * 80) * 5 : 0);
    const ready = me.gas >= T.ripMinGas || me.inferno > 0;
    rrect(c, gxs - 6, gy - 6, gw + 12, 30, 15); fillStroke(c, 'rgba(43,26,46,0.75)', 3);
    const seg = gw / 3;
    for (let i = 0; i < 3; i++) {
      const f = me.inferno > 0 ? 1 : clamp((me.gas - i * 33) / 33);
      const x = gxs + i * seg + 2;
      rrect(c, x, gy, seg - 4, 18, 9); c.fillStyle = 'rgba(255,255,255,0.15)'; c.fill();
      if (f > 0.02) {
        rrect(c, x, gy, Math.max(10, (seg - 4) * f), 18, 9);
        c.fillStyle = me.inferno > 0 ? '#ff9f1c' : f >= 1 || me.ripping ? '#b8ec4a' : '#7d9a4a'; c.fill();
        rrect(c, x + 5, gy + 3, Math.max(2, (seg - 14) * f), 5, 3); c.fillStyle = 'rgba(255,255,255,0.45)'; c.fill();
      }
    }
    const bump = 1 + Math.min(1, this.gasBump ?? 0) * 0.25;
    c.drawImage(puffSprite(ready ? GAS : SMOKE, 1), gxs - 22 - 24 * bump, gy + 9 - 24 * bump, 48 * bump, 48 * bump);
    text(c, 'GAS', gxs - 22, gy + 10, 15, '#fff', { lw: 4 });
    if (ready && !me.ripping && this.showRipHint) text(c, 'HOLD!', gxs + gw + 14, gy + 10, 20, '#d4ff5a', { align: 'left' });

    if (me.inferno > 0) {
      const f = me.inferno / T.infernoSec;
      rrect(c, gx, gy + 32, gw * f, 10, 5); fillStroke(c, '#ff7b1c', 3);
    }
    if (!w.battle) {
      const sub = this.best ? (me.score > this.best ? 'NEW BEST!' : `BEST ${this.best}`) : `${me.gates} ${me.gates === 1 ? 'gate' : 'gates'}`;
      if (me.inferno <= 0) text(c, sub, W / 2, gy + 44, 18, me.score > this.best && this.best ? '#ffe14d' : '#fff6d8', { lw: 5 });
    } else this.drawRace(c, W, H, gy + (me.inferno > 0 ? 62 : 50));
  }

  drawRace(c, W, H, y) {
    const w = this.world, me = this.me, narrow = W < 700;
    const left = Math.max(0, Math.ceil(T.heatSec - Math.max(0, w.t) - 0.02));
    const urgent = left <= 10 && w.t > 0;
    c.save(); c.translate(W / 2, y + 8);
    const p = urgent ? 1 + (1 - ((T.heatSec - w.t) % 1)) * 0.15 : 1; c.scale(p, p);
    text(c, `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, 0, 0, 28, urgent ? '#ff8a8a' : '#fff', { lw: 6 });
    c.restore();
    const list = [...w.birds].sort((a, b) => b.score - a.score);
    const rows = narrow ? list.slice(0, 4) : list.slice(0, 6);
    if (!rows.includes(me)) rows[rows.length - 1] = me;
    let rw = narrow ? 168 : 220, rh = narrow ? 25 : 30, x = 12 + (this.safeLeft ?? 0);
    let ry = narrow ? y + 34 : 84 + (this.safeTop ?? 0);
    const floor = T.skyU - this.top + 44, under = narrow && H - floor > 70;
    if (under) { rw = (W - 36) / 2; rh = 30; }
    c.save();
    if (narrow && !under) c.globalAlpha = 0.85;
    rows.forEach((b, i) => {
      if (under) { x = 12 + (i % 2) * (rw + 12); ry = floor + (i >> 1) * (rh + 2); }
      const rank = list.indexOf(b) + 1, mine = b === me;
      rrect(c, x, ry, rw, rh - 4, (rh - 4) / 2); c.fillStyle = mine ? 'rgba(255,246,216,0.95)' : 'rgba(43,26,46,0.62)'; c.fill();
      circle(c, x + rh / 2 - 2, ry + rh / 2 - 2, rh / 2 - 6); fillStroke(c, SEAT_COLORS[(b.color ?? 0) % 8], 2);
      text(c, String(rank), x + rh / 2 - 2, ry + rh / 2 - 1, rh * 0.45, INK, { lw: 0 });
      const fs = rh * 0.52;
      let name = mine ? 'You' : b.name ?? '?';
      const lim = under ? 12 : narrow ? 11 : 16;
      if (name.length > lim) name = name.slice(0, lim - 1) + '…';
      text(c, name, x + rh, ry + rh / 2 - 1, fs, mine ? INK : b.alive ? '#fff' : '#bbb', { align: 'left', lw: 0 });
      text(c, String(b.score), x + rw - 10, ry + rh / 2 - 1, fs, mine ? INK : '#ffe9a0', { align: 'right', lw: 0 });
      ry += rh;
    });
    c.restore();
  }
}
