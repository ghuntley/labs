// Presentation of one hole in play: actors, effects, sound cues and camera.
import { Actor, Particles, Rig, drawPreview, clamp, ease } from './view.js';
import { K } from './fx.js';
import { FEEL } from './tuning.js';
import { compile, launch, step } from './physics.js';
import { COURSE } from './course.js';
import { v3 } from './gl.js';

const compiled = [];
export const courseAt = i => (compiled[i] ||= compile(COURSE[i]));

const CONFETTI = [[1.6, 0.5, 0.3], [1.6, 1.3, 0.4], [0.4, 1.3, 1.6], [1.3, 0.5, 1.5], [0.6, 1.6, 0.7]];

export class Stage {
  constructor(r, sound) {
    this.r = r; this.sound = sound;
    this.fx = new Particles(7);
    this.rig = new Rig();
    this.actors = [];
    this.time = 0; this.tick = 0; this.acc = 0;
    this.hits = {}; this.pulse = []; this.mass = 0; this.got = 0; this.comet = false;
    this.hitStop = 0; this.slow = 0; this.slowK = 1;
    this.flagLift = 0; this.flagV = 0;
    this.comfort = { shake: 0.6, flash: 0.6, motion: true };
    this.labels = []; this.ghosts = [];
    this.preview = null; this.previewOpts = {};
    this.extra = [];
    this.timeScale = 1;
    this.flashA = 0; this.flashC = [1, 1, 1];
    this.scene = {
      drawSolid: r => { for (const a of this.actors) a.drawSolid(r); },
      drawFx: r => this.drawFx(r),
    };
    this.camMode = 'auto';
  }

  load(i) {
    this.index = i; this.c = courseAt(i); this.def = COURSE[i];
    this.r.setCourse(this.c, i);
    this.r.setTilt(this.rig.yaw);
    this.fx.clear(); this.actors = []; this.hits = {}; this.pulse = []; this.labels = []; this.ghosts = []; this.extra = [];
    this.pillar = null; this.flagV = 0; this.flashA = 0; this.aber = 0; this.flyDist = 0; this.reticle = null; this.rig.trauma = 0;
    this.preview = null; this.got = 0; this.mass = 0; this.comet = false; this.hitStop = 0; this.slow = 0; this.flagLift = 0;
    this.me = null; this.focus = null; this.tick = 0; this.acc = 0;
    // framing box around the content that matters
    const c = this.c; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const inc = (x, y, m) => { x0 = Math.min(x0, x - m); x1 = Math.max(x1, x + m); y0 = Math.min(y0, y - m); y1 = Math.max(y1, y + m); };
    for (const s of c.islands) { inc(s.box[0], s.box[1], 30); inc(s.box[2], s.box[3], 30); }
    for (const b of c.bodies) { if (b.orbit) inc(b.orbit.cx, b.orbit.cy, b.orbit.radius + b.r * 2); else inc(b.x, b.y, Math.max(b.r * 2.6, b.grip * 0.8)); }
    for (const p of c.portals) { inc(p.ax, p.ay, 70); inc(p.bx, p.by, 70); }
    for (const g of [...c.gates, ...c.motes]) inc(g.x, g.y, 50);
    x0 = Math.max(x0 - 60, -c.hw); x1 = Math.min(x1 + 60, c.hw); y0 = Math.max(y0 - 50, -c.hh); y1 = Math.min(y1 + 50, c.hh);
    this.box = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2 };
    this.sound?.setTheme(this.def.theme);
    this.overview(true);
  }

  setLayout(portrait, inset) {
    this.rig.inset = inset;
    // In portrait the course runs up the screen with the tee at the bottom.
    const y = !portrait ? 0 : this.c && this.c.tee.x > this.c.cup.x ? Math.PI / 2 : -Math.PI / 2;
    this.rig.pitch = ((portrait ? FEEL.camPitchPortraitDeg : FEEL.camPitchDeg) * Math.PI) / 180;
    if (y !== this.rig.yaw) { this.rig.yaw = y; if (this.c) this.r.setTilt(y); }
  }

  addActor(ci, name) { const a = new Actor(ci, name); this.actors.push(a); return a; }
  removeActor(a) { this.actors = this.actors.filter(x => x !== a); }
  faceCup(x, y) { return Math.atan2(this.c.cup.y - y, this.c.cup.x - x); }

  overview(snap) { const b = this.box; this.rig.frame(this.r, b.x, b.y, b.hw, b.hh, snap); }

  // ------------------------------------------------------------ feedback
  cue(name, k, x, mine = true) {
    if (!this.sound || this.quiet) return;
    if (!mine && !['sink', 'horizon', 'comet', 'drive'].includes(name)) return;
    let pan = 0;
    if (x !== undefined && this.r.cam.inv) pan = clamp((this.r.project(x, 0).x / this.r.cw) * 2 - 1, -1, 1) * 0.6;
    this.sound.play(name, k, pan);
  }
  shake(a) { this.rig.shake(a); }
  stop(s) { if (this.comfort.motion) this.hitStop = Math.max(this.hitStop, s); }
  slowmo(s = FEEL.slowMoSec, k = FEEL.slowMoScale) { if (this.comfort.motion) { this.slow = s; this.slowK = k; } }
  flash(c, a) { this.flashC = c; this.flashA = Math.max(this.flashA, a * this.comfort.flash); }
  label(x, y, text, cls = '', z = 40) { this.labels.push({ x, y, z, text, cls, t: 0, life: 1.6 }); if (this.labels.length > 8) this.labels.shift(); }
  buzz(ms) { if (this.comfort.haptics && navigator.vibrate) try { navigator.vibrate(ms); } catch { } }

  onStrike(a, b, power) {
    a.strike(b, power);
    const mine = a === this.me, col = this.r.golfer(a.ci).color, dir = Math.atan2(b.vy, b.vx);
    if (b.club === 1) { this.cue('putt', power, b.x, mine); this.fx.burst(b.x, b.y, 6, 5, { dir, speed: 60, size: 4, c: [1, 1, 1], life: 0.3 }); return; }
    this.cue('drive', power, b.x, mine);
    this.fx.burst(b.x, b.y, 8, 10 + power * 14, { dir, spread: 1.1, speed: 260 + power * 300, size: 5, c: [col, [1.5, 1.5, 1.5]], life: 0.45, streak: true, up: 0.5 });
    this.fx.ring(b.x, b.y, 3, 8, 50 + power * 50, col, 0.4, 5);
    this.fx.add({ x: b.x, y: b.y, z: 10, size: 50 + power * 50, life: 0.12, c: [1.5, 1.4, 1.2], a: 0.4 + this.comfort.flash * 0.6, grow: 0.5 });
    if (!a.onPad) this.fx.burst(b.x, b.y, 4, 8, { dir, spread: 1, speed: 160, size: 4, c: [0.15, 0.4, 0.1], k: K.disc, life: 0.7, g: 500, up: 1.2, grow: 0 });
    if (mine) { this.shake(0.12 + power * 0.25); if (power > 0.6) this.stop(FEEL.hitStopSec * power); this.buzz(18); }
  }

  onEvent(a, e, b) {
    const mine = a === this.me, col = this.r.golfer(a.ci).color, z = a.z + 8;
    switch (e.type) {
      case 'land': {
        const k = clamp(e.v / 700, 0.2, 1); a.squash = 1;
        if (e.surface === 'sand') { this.cue('sand', k, e.x, mine); this.fx.burst(e.x, e.y, 4, 22, { speed: 130, up: 1.4, g: 380, size: 5, c: [0.8, 0.6, 0.35], k: K.disc, life: 0.7, grow: -0.3 }); }
        else if (e.surface === 'ice') { this.cue('ice', k, e.x, mine); this.fx.burst(e.x, e.y, 4, 14, { speed: 160, size: 6, c: [0.7, 1.2, 1.6], k: K.spark, life: 0.5 }); }
        else {
          this.cue('land', k, e.x, mine);
          this.fx.burst(e.x, e.y, 4, 12, { speed: 120, up: 1.3, g: 420, size: 3.5, c: [[0.2, 0.5, 0.12], [0.3, 0.2, 0.1]], k: K.disc, life: 0.6, grow: 0 });
          this.fx.burst(e.x, e.y, 6, 6, { speed: 50, size: 14, c: [0.5, 0.5, 0.45], a: 0.25, k: K.smoke, life: 0.7, grow: 1 });
        }
        this.fx.ring(e.x, e.y, 2, 6, 46, [1, 1, 0.9], 0.45, 3, 0.7);
        if (mine) { this.shake(0.1 * k + 0.05); this.buzz(10); }
        break;
      }
      case 'anchor':
        this.cue('anchor', 0, e.x, mine);
        this.fx.ring(e.x, e.y, 4, 60, 10, col, 0.35, 4); this.fx.ring(e.x, e.y, 4, 10, 44, col, 0.6, 2, 0.6);
        this.fx.burst(e.x, e.y, 8, 10, { speed: 120, size: 5, c: col, flat: true, life: 0.4 });
        break;
      case 'drop': this.cue('drop', 0, e.x, mine); this.fx.ring(e.x, e.y, z, 50, 6, [1.5, 1.5, 1.5], 0.25, 4); this.fx.burst(e.x, e.y, z, 12, { speed: 200, size: 5, c: [1.2, 1.2, 1.4], streak: true, life: 0.3 }); break;
      case 'bounce': case 'bump': {
        const k = clamp(e.v / 500, 0.1, 1);
        if (e.v < 25) break;
        this.hits[e.what + e.i] = 1;
        this.cue(e.type, k, e.x, mine);
        const cc = e.type === 'bump' ? [1.6, 0.4, 1.3] : [1.5, 1.1, 0.7];
        this.fx.burst(e.x, e.y, z, 6 + k * 12, { dir: Math.atan2(e.ny, e.nx), spread: 2.2, speed: 150 + k * 250, size: 4, c: cc, streak: true, life: 0.35 });
        if (e.type === 'bump') this.fx.ring(e.x, e.y, z, 10, 70, cc, 0.4, 5);
        if (mine) { this.shake(0.1 + k * 0.2); if (k > 0.5) this.stop(FEEL.hitStopSec * 0.7); this.buzz(12); }
        break;
      }
      case 'mote': {
        const m = this.c.motes[e.i];
        if (mine) { this.got |= 1 << e.i; this.moteChain = (this.moteChain || 0) + 1; this.cue('mote', this.moteChain - 1, e.x); this.label(m.x, m.y, '+50', 'mote'); }
        this.fx.burst(m.x, m.y, 14, mine ? 18 : 8, { speed: 200, size: 9, c: [0.5, 1.4, 1.8], k: K.spark, life: 0.6 });
        this.fx.ring(m.x, m.y, 10, 10, 60, [0.5, 1.3, 1.8], 0.4, 3);
        break;
      }
      case 'comet':
        this.cue('comet', 0, e.x);
        this.fx.burst(e.x, e.y, 18, 40, { speed: 320, size: 12, c: [[1.8, 1.3, 0.4], [1.8, 1.7, 1.2]], k: K.spark, life: 1 });
        this.fx.ring(e.x, e.y, 10, 10, 160, [1.8, 1.3, 0.4], 0.7, 6);
        if (mine) { this.comet = false; this.slowmo(0.4, 0.4); this.flash([1, 0.85, 0.5], 0.18); }
        break;
      case 'enter': this.fx.burst(e.x, e.y, 8, 16, { speed: 160, size: 7, c: [1.6, 0.8, 0.3], life: 0.4 }); this.fx.ring(e.x, e.y, 8, 50, 5, [1.6, 0.8, 0.3], 0.3, 5); break;
      case 'portal': this.cue('portal', 0, e.x, mine); this.fx.burst(e.x, e.y, 8, 20, { speed: 260, size: 7, c: [0.4, 0.9, 1.8], streak: true, life: 0.45 }); this.fx.ring(e.x, e.y, 8, 10, 90, [0.4, 0.9, 1.8], 0.5, 5); break;
      case 'gate': this.hits['gate' + e.i] = 1; this.cue('gate', 0, e.x, mine); this.fx.ring(e.x, e.y, 8, 30, 120, [0.4, 1.8, 1.2], 0.5, 6); this.fx.burst(e.x, e.y, z, 20, { speed: 300, size: 5, c: [0.4, 1.8, 1.2], streak: true, life: 0.5 }); if (mine) this.shake(0.2); break;
      case 'sling': {
        const T = this.r.T, cc = T.diskHot.map(v => v * 1.6);
        this.pulse[e.i] = Math.max(this.pulse[e.i] || 0, 0.5);
        this.fx.ring(e.x, e.y, z, 10, 90, cc, 0.5, 5);
        this.fx.burst(e.x, e.y, z, 18, { dir: Math.atan2(-b.vy, -b.vx), spread: 1.2, speed: 320, size: 5, c: [cc, T.disk.map(v => v * 2)], streak: true, life: 0.5 });
        a.boost = 1;
        if (mine) { this.cue('sling', e.k, e.x); this.label(e.x, e.y, e.k > 0.7 ? 'Mega slingshot!' : 'Slingshot!', 'hot'); this.shake(0.18); this.buzz(20); }
        break;
      }
      case 'skim': this.cue('skim', 0, e.x, mine); this.pulse[e.i] = 0.5; if (mine) { this.shake(0.15); } break;
      case 'dust': this.cue('dust', 0, e.x, mine); break;
      case 'lip': this.cue('lip', 0, e.x, mine); if (mine) this.label(e.x, e.y, 'Lipped out', 'bad'); break;
    }
  }

  onRest(a, b) {
    a.x = b.x; a.y = b.y;
    if (a === this.me) this.ghosts = [];
    this.keepGhost(a, 0.5);
  }
  keepGhost(a, alpha) {
    if (a.path.length > 2) this.ghosts.push({ path: a.path, c: this.r.golfer(a.ci).color, t: 0, a: alpha, mine: a === this.me });
    if (this.ghosts.length > 10) this.ghosts.shift();
  }
  onSink(a, b, grade) {
    const mine = a === this.me, { x, y } = this.c.cup;
    a.x = x; a.y = y; a.mode = 'sink'; a.t = 0; a.ball = null; a.g.cheer = 1; a.g.vis = Math.max(a.g.vis, mine ? 1 : 0);
    this.keepGhost(a, 0.8);
    this.cue('sink', mine ? grade : 0, x, mine);
    this.flagV = 260;
    const n = mine ? 30 + grade * 40 : 16;
    this.fx.burst(x, y, 10, n, { speed: 220 + grade * 60, up: 0.8, lift: 1.0, g: 420, drag: 1.5, size: 6, c: CONFETTI, k: K.diamond, life: 1.6 + grade * 0.4, grow: -0.2 });
    this.fx.burst(x, y, 10, 20, { speed: 300, size: 10, c: [1.8, 1.4, 0.6], k: K.spark, life: 0.8 });
    for (let i = 0; i <= (mine ? grade : 0); i++) this.fx.ring(x, y, 4 + i, 10, 90 + i * 70, [1.8, 1.3, 0.5], 0.6 + i * 0.25, 5);
    this.pillar = { t: 0, k: mine ? 1 + grade * 0.5 : 0.5 };
    if (mine) { this.shake(0.2 + grade * 0.12); this.stop(FEEL.hitStopSec); this.buzz(grade >= 2 ? [30, 40, 60] : 30); if (grade >= 2) this.flash([1, 0.9, 0.7], 0.12 * grade); }
  }
  onLost(a, b) {
    const mine = a === this.me;
    a.perish(b.cause, this.c, b); a.g.sad = 1; a.g.vis = Math.max(a.g.vis, mine ? 1 : 0); if (a.onPad && mine) a.pad = 1;
    this.keepGhost(a, 0.9);
    if (b.cause === 'horizon') {
      const o = this.c.bodies[b.hole];
      this.cue('horizon', 0, b.x, mine); this.pulse[b.hole] = 1.6;
      const rnd = this.fx.r;
      for (let i = 0; i < 40; i++) {
        const ang = rnd() * 6.28, rr = o.r * (1.3 + rnd() * 1.8);
        this.fx.add({ x: o.x, y: o.y, z: 6, life: 0.6 + rnd() * 0.7, size: 7, c: this.r.T.diskHot, well: { x: o.x, y: o.y, a: ang, r: rr, w: 3 * a.fate.dir, k: 1.8 } });
      }
      this.fx.ring(o.x, o.y, 4, o.r * 3, o.r, this.r.T.disk, 0.6, 6);
      if (mine) { this.shake(0.55); this.stop(FEEL.hitStopBigSec); this.buzz([40, 30, 80]); this.aber = 1; }
    } else if (b.cause === 'jet' || b.cause === 'star') {
      this.cue('zap', 0, b.x, mine);
      this.fx.burst(b.x, b.y, 10, 40, { speed: 380, size: 7, c: [[1.5, 1.2, 2], [2, 2, 2]], streak: true, life: 0.6 });
      this.fx.add({ x: b.x, y: b.y, z: 10, size: 120, life: 0.3, c: [1.2, 1, 2], a: 0.3 + this.comfort.flash });
      if (mine) { this.shake(0.45); this.stop(FEEL.hitStopBigSec); this.buzz(60); }
    } else {
      this.cue('lost', 0, b.x, mine);
      this.fx.burst(b.x, b.y, 10, 14, { speed: 90, size: 6, c: [0.8, 0.8, 1], life: 0.8 });
      if (mine) this.buzz(25);
    }
  }

  // ------------------------------------------------------------ frame
  // Returns simulation seconds to consume this frame.
  clock(dt) {
    if (this.hitStop > 0) { this.hitStop -= dt; return 0; }
    let k = this.timeScale;
    if (this.slow > 0) { this.slow -= dt; k *= this.slow > 0.2 ? this.slowK : this.slowK + (1 - this.slowK) * (1 - this.slow / 0.2); }
    return dt * k;
  }

  update(dt, alpha) {
    this.time += dt;
    for (const a of this.actors) a.update(dt, alpha);
    // Rivals sharing a lie with someone else keep out of the way until they swing.
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i]; if (!a.rival) continue;
      let crowded = false;
      if (a.mode === 'rest') for (let j = 0; j < i; j++) { const o = this.actors[j]; if (o.mode === 'rest' && !o.crowdTarget && Math.hypot(o.x - a.x, o.y - a.y) < 30) { crowded = true; break; } }
      a.crowdTarget = crowded;
      const goal = crowded ? 1 : 0;
      a.crowd = a.mode !== 'rest' ? 0 : a.crowd === undefined ? goal : a.crowd + (goal - a.crowd) * Math.min(1, dt * 8);
    }
    this.fx.update(dt);
    for (const k in this.hits) { this.hits[k] -= dt * 4; if (this.hits[k] <= 0) delete this.hits[k]; }
    for (let i = 0; i < this.pulse.length; i++) if (this.pulse[i]) this.pulse[i] = Math.max(0, this.pulse[i] - dt * 1.5);
    for (const l of this.labels) l.t += dt;
    this.labels = this.labels.filter(l => l.t < l.life);
    for (const g of this.ghosts) g.t += dt;
    this.ghosts = this.ghosts.filter(g => g.t < (g.mine ? 12 : 4));
    // flag hops out on a sink and when a ball is close
    let near = false;
    for (const a of this.actors) if (a.mode === 'fly' && Math.hypot(a.x - this.c.cup.x, a.y - this.c.cup.y) < 90) near = true;
    const target = near || this.actors.some(a => a.mode === 'sink' && a.t < 2.5) ? 46 : 0;
    this.flagV += ((target - this.flagLift) * 60 - this.flagV * 11) * dt; this.flagLift = Math.max(0, this.flagLift + this.flagV * dt);
    if (this.pillar) { this.pillar.t += dt; if (this.pillar.t > 1.5) this.pillar = null; }
    this.flashA = Math.max(0, this.flashA - dt * 1.5);
    this.aber = Math.max(0, (this.aber || 0) - dt * 1.2);
    // flight sparks
    const rnd = this.fx.r;
    for (const a of this.actors) if (a.mode === 'fly' && a.speed > 380 && rnd() < dt * 40) {
      this.fx.add({ x: a.x, y: a.y, z: a.z + 10, vx: (rnd() - 0.5) * 60, vy: (rnd() - 0.5) * 60, vz: (rnd() - 0.5) * 60, life: 0.5, size: 5, c: this.r.golfer(a.ci).color });
    }
    if (this.me && this.sound) {
      const b = this.me.ball;
      this.sound.motion(b && this.me.mode === 'fly' ? this.me.speed / 600 : 0, b ? b.well : 0.1, true);
    }
    this.updateCamera(dt);
  }

  updateCamera(dt) {
    const a = this.focus || this.me, B = this.box;
    if (this.camMode === 'auto' && a) {
      const full = this.rig.fit(this.r, B.x, B.y, B.hw, B.hh);
      if (a.mode === 'rest') {
        const d = Math.hypot(a.x - this.c.cup.x, a.y - this.c.cup.y);
        if (this.wide) this.overview();
        else if (d < 420 || a.club === 1) {
          const half = Math.max(FEEL.camPuttSpanU / 2, d / 2 + 150) * (a.club === 1 ? 0.62 : 1);
          const mx = (a.x + this.c.cup.x) / 2, my = (a.y + this.c.cup.y) / 2;
          this.rig.frame(this.r, mx, my, Math.max(half, Math.abs(a.x - mx) + 130), Math.max(half * 0.75, Math.abs(a.y - my) + 130));
          if (this.rig.goal.dist > full) this.overview();
        } else {
          // whole hole, nudged toward the remaining stretch
          const x0 = Math.min(B.x - B.hw, a.x - 120), x1 = Math.max(B.x + B.hw, a.x + 120), y0 = Math.min(B.y - B.hh, a.y - 120), y1 = Math.max(B.y + B.hh, a.y + 120);
          let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
          // On long holes, once under way, close in on what remains.
          const mx = (a.x + this.c.cup.x) / 2, my = (a.y + this.c.cup.y) / 2;
          const moved = Math.hypot(a.x - this.c.tee.x, a.y - this.c.tee.y) > 200;
          if (moved) {
            const tw = Math.max(420, Math.abs(a.x - mx) + 300), th = Math.max(340, Math.abs(a.y - my) + 260);
            if (tw < hw) { cx = clamp(mx, x0 + tw, x1 - tw); hw = tw; }
            if (th < hh) { cy = clamp(my, y0 + th, y1 - th); hh = th; }
          }
          this.rig.frame(this.r, cx, cy, hw, hh);
        }
      } else if (a.mode === 'fly' && a.ball && !this.wide && this.comfort.motion) {
        if (a.ball.club !== 1) {
          const b = a.ball, look = FEEL.camLookAhead * 2;
          const tx = a.x + b.vx * look, ty = a.y + b.vy * look;
          const gx = B.x + (tx - B.x) * 0.55, gy = B.y + (ty - B.y) * 0.55;
          const dist = Math.min(Math.max(this.rig.dist, full * 0.6), full) ;
          this.flyDist ||= clamp(this.rig.goal.dist, full * 0.62, full) * (this.rig.goal.dist >= full * 0.95 ? FEEL.camFlightZoom : 1);
          this.rig.goal.x = gx; this.rig.goal.y = gy; this.rig.goal.dist = Math.max(this.flyDist, Math.min(dist, full * 0.62));
          if (Math.hypot(a.x - this.c.cup.x, a.y - this.c.cup.y) > 2000) this.overview();
        }
      } else if (a.mode === 'sink') {
        this.rig.frame(this.r, this.c.cup.x, this.c.cup.y, 260, 200);
      }
      if (a.mode !== 'fly') this.flyDist = 0;
    } else if (this.camMode === 'overview') this.overview();
    this.rig.update(this.r, dt, this.comfort.shake);
  }

  drawFx(r) {
    const fx = r.fx;
    for (const g of this.ghosts) {
      const life = g.mine ? 12 : 4, al = g.a * 0.35 * clamp((life - g.t) / 2, 0, 1);
      const w = Math.max(1.5, r.cam.upp * 1.2);
      for (let i = 1; i < g.path.length; i++) { const p = g.path[i - 1], q = g.path[i]; if (p && q) fx.seg(p[0], p[1], 3, q[0], q[1], 3, w, w, g.c, al, al, K.hard, 0, true); }
    }
    for (const a of this.actors) a.drawFx(r, this.c);
    for (const e of this.extra) drawPreview(r, e.pv, e);
    if (this.preview) drawPreview(r, this.preview, this.previewOpts);
    if (this.pillar) {
      const t = this.pillar.t / 1.5, { x, y } = this.c.cup, k = this.pillar.k;
      fx.seg(x, y, 0, x, y, 900 * ease.out(Math.min(1, t * 3)), 40 * k * (1 - t), 10, [1.8, 1.3, 0.6], (1 - t) * 1.2, 0, K.ribbon);
    }
    if (this.reticle) this.drawReticle(r);
    this.fx.draw(fx);
  }
  drawReticle(r) {
    // power arc around the ball
    const { x, y, ang, p, col } = this.reticle, fx = r.fxTop, s = Math.max(1, r.cam.upp / 1.2);
    const R = 34 * s, n = 28;
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 0.8) / n;
      const a0 = ang + Math.PI * 0.25 + u0 * Math.PI * 1.5, a1 = ang + Math.PI * 0.25 + u1 * Math.PI * 1.5;
      const on = u0 < p;
      const c = on ? v3.mix([0.4, 1.4, 0.9], [1.8, 0.5, 0.25], u0) : [1, 1, 1];
      fx.seg(x + Math.cos(a0) * R, y + Math.sin(a0) * R, 5, x + Math.cos(a1) * R, y + Math.sin(a1) * R, 5, 3.5 * s, 3.5 * s, c, on ? 0.95 : 0.15, on ? 0.95 : 0.15, K.hard, 0.6, true);
    }
    // heading chevron
    const ca = Math.cos(ang), sa = Math.sin(ang), tip = 62 * s, back = 44 * s, wd = 11 * s;
    const P = (f, l) => [x + ca * f - sa * l, y + sa * f + ca * l, 5];
    const T = P(tip, 0), L = P(back, wd), Rr = P(back, -wd);
    fx.seg(...L, ...T, 3 * s, 3 * s, col, 1, 1, K.hard, 0.6, true); fx.seg(...Rr, ...T, 3 * s, 3 * s, col, 1, 1, K.hard, 0.6, true);
  }

  render() {
    const s = this.scene;
    s.time = this.time; s.tick = this.tick; s.mass = this.mass; s.got = this.got; s.comet = this.comet;
    s.hits = this.hits; s.pulse = this.pulse; s.flagLift = this.flagLift;
    s.flagScale = clamp(this.r.cam.upp / 1.15, 0.9, 1.8);
    s.beacon = clamp((this.r.cam.upp - 0.6) / 0.8, 0.15, 1);
    const P = this.r.post;
    P.flash = [this.flashC[0], this.flashC[1], this.flashC[2], this.flashA];
    P.abberr = (this.aber || 0) * 0.012 * this.comfort.flash;
    const sc = this.actorScale || clamp(0.45 + this.r.cam.upp * 0.68, 0.75, 1.85);
    for (const a of this.actors) a.scale = sc;
    this.r.render(s);
  }
}

// A ball flown from recorded parameters (rivals, attract mode, replays).
export class Flight {
  constructor(stage, actor, lie, shot) {
    this.stage = stage; this.actor = actor; this.shot = { ...shot };
    this.ball = launch(stage.c, lie, this.shot); this.ball.events = [];
    stage.onStrike(actor, this.ball, shot.p / 1000);
  }
  step() {
    const b = this.ball;
    if (b.state !== 'live') return false;
    step(this.stage.c, b);
    this.actor.sample(b);
    if (b.events.length) { for (const e of b.events) if (e.type !== 'rest' && e.type !== 'sunk' && e.type !== 'lost') this.stage.onEvent(this.actor, e, b); b.events.length = 0; }
    return b.state === 'live';
  }
}
