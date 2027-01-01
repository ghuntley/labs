// The living stage: actors, camera, effects, script playback and drawing.
import { T } from './tuning.js';
import { W, H, canvas, ell, line, glow, lin, rect, text as drawText, poly, blob, mix, css, TAU, rng, sky, stars, moon, cloud, sea, ridge, streak, haze, vignette, grain } from './paint.js';
import { SCENES } from './scenes.js';
import { LOOKS, drawPerson, drawMonkey, drawGull, drawParrot, peerLook, headTop, coatColor } from './cast.js';
import { icon, lamp, star, rowboat, galleon, fogBank } from './props.js';
import { GEO, ROOMS, scaleAt, clampFloor } from './world.js';
import * as S from './state.js';
import { CAST, ITEMS, GOALS, SPOTS, context, perform, visible, findSpot, intro, solved } from './story.js';
import { walker, walkTo, halt, stepWalker, lineSeconds, approach, clamp, easeOut, easeInOut, backOut } from './motion.js';
import { createDuel, improvising, attack, attackOptions, foeAttack, defend, defendOptions, seeded } from './duel.js';

const CRITTER = { figaro: [drawMonkey, 150, 60], duchess: [drawGull, 100, 50], custard: [drawParrot, 100, 40] };
export const DEEDS = ['Won a cutlass', 'Out-talked Lorenzo Pike', 'Became Champion of Gibber Isle', 'Opened the Grinning Gate', 'Claimed the Grinning Idol', 'Woke the wisp lantern', 'Boarded The Sore Loser', 'Banished Captain Gloam'];
const CAPTAIN_HAT = { hatC: '#8a2a30', plume: '#ffd040', trim: '#f0c040' };
const IDLE = ['I wonder if pirates get dental.', 'Standing still. Very piratey. Menacing, even.', 'My feet hurt. Heroically.', 'Is it me, or is that moon following us?', 'Note to self: invest in a hat.'];

export class Stage {
  constructor(cv, ui, audio, settings) {
    this.cv = cv; this.g = cv.getContext('2d'); this.ui = ui; this.audio = audio; this.set = settings;
    this.t = 0; this.rand = seeded(Date.now() & 0xffff); this.bgs = new Map();
    this.parts = []; this.flyers = []; this.actors = {}; this.peers = [];
    this.cam = { x: W / 2, y: H / 2, z: 1, tz: 1, fx: null, free: 0 };
    this.trauma = 0; this.flash = 0; this.flashC = '#fff'; this.fade = 0; this.fadeTo = 0; this.stop = 0;
    this.view = { x: 0, y: 0, w: W, h: H, dpr: 1 };
    this.mode = 'title'; this.line = null; this.busy = false; this.queue = []; this.waits = [];
    this.room = 'docks'; this.reveal = 0; this.cardT = null; this.idle = 0; this.misses = 0; this.prefer = -1;
    this.layer = canvas(700, 800);
    this.load(S.fresh());
    this.enter('docks', 560, 800, 1);
  }

  // ---------- setup ----------
  load(state) {
    this.token = (this.token || 0) + 1;
    this.state = S.pack(state); this.ctx = context(this.state);
    this.has = f => S.has(this.state, f);
    this.line = null; this.busy = false; this.waits = []; this.duel = null; this.pending = null; this.dawn = false; this.cine = null;
    this.parts = []; this.flyers = []; this.prefer = -1; this.beam = 0; this.white = false; this.fireworks = false; this.cineLock = false; this.with = null; this.lastSpeaker = null; this.prompt = null; this.choosing = null; this.bubble = null; this.afterDuel = null; this.hideIdol = false; this.stuck = 0; this.jaw = 0; this.cardT = null; this.skipping = false; this.clock = this.state.secs;
    if (this.token > 1) this.ui.choices(null);
  }
  get ned() { return this.actors.ned; }
  bg(room) {
    let c = this.bgs.get(room);
    if (c) { this.bgs.delete(room); this.bgs.set(room, c); return c; }
    const k = this.bgScale || 1;
    c = canvas(W * k, H * k); const g = c.getContext('2d'); g.scale(k, k);
    SCENES[room].paint(g, this.has);
    this.bgs.set(room, c);
    if (this.bgs.size > 4) this.bgs.delete(this.bgs.keys().next().value);
    return c;
  }
  actor(id, x, y, dir) {
    const a = Object.assign(walker(x, y, dir), { id, pose: 'idle', poseT: 0, mood: '', talk: false, alpha: 1, seed: id.length * 1.7 + x * 0.01, k: 0, lift: 0 });
    this.actors[id] = a; return a;
  }
  enter(room, x, y, dir = 1) {
    this.room = room; this.gateT = null; this.actors = {}; this.parts = []; this.hover = null;
    for (const [id, [cx, cy, cd]] of Object.entries(GEO[room].cast)) this.actor(id, cx, cy, cd);
    this.actor('ned', x, y, dir);
    if (room === 'ship' && this.has('beaten')) Object.assign(this.actors.gloam, { pose: 'yield', hold: true, mood: 'sad' });
    this.cam.liftY = this.cam.applied = 0; this.cam.x = x; this.cam.y = H / 2; this.cam.z = this.cam.tz = 1; this.cam.fx = null; this.cam.free = 0;
    this.clampCam();
    this.bg(room);
  }
  scaleOf(a) { return (SCENES[this.room].castScale?.[a.id] || scaleAt(this.room, a.y)) * (LOOKS[a.id]?.h || 1); }
  heightOf(a) { const c = CRITTER[a.id]; return (c ? c[1] : headTop(LOOKS[a.id] || peerLook(a.look || 0)) + (a.id === 'gloam' ? 16 : 0)) * this.scaleOf(a); }

  // ---------- flow ----------
  async start(state, { skipIntro = false } = {}) {
    this.load(state); this.mode = 'play';
    const room = ROOMS[this.state.room];
    this.enter(room, ...(this.has('intro') ? GEO[room].start : [250, 800]), 1);
    this.fade = 1; this.fadeTo = 0;
    this.music();
    this.ui.changed();
    if (!this.has('intro')) { if (skipIntro) this.skipping = true; await this.run(intro(this.ctx), { skippable: true }); }
    else if (this.has('beaten')) { this.ned.x = 860; halt(this.ned); }
  }
  music(id) { this.audio.music(id || (this.dawn ? 'dawn' : this.room)); }

  async run(gen, { quiet = false, skippable = false } = {}) {
    const tok = this.token; this.skippable = skippable; this.lines = 0;
    this.busy = true; this.idle = 0; this.ui.changed();
    const before = solved(this.state);
    let input;
    try {
      for (;;) {
        const { value: c, done } = gen.next(input);
        if (done) break;
        input = undefined;
        if (!c) continue;
        input = await this.exec(c);
        if (tok !== this.token) return;
      }
    } catch (e) { console.error(e); this.ui.choices(null); this.choosing = null; this.duel = null; this.ui.duel?.(null); }
    if (tok !== this.token) return;
    this.busy = false; this.line = null; this.skipping = false; this.cam.tz = 1; this.cam.fx = null;
    for (const a of Object.values(this.actors)) { a.talk = false; if (!a.hold) { a.pose = 'idle'; a.mood = ''; } }
    const gained = solved(this.state) & ~before;
    if (gained) { this.prefer = 31 - Math.clz32(gained); this.misses = 0; this.stuck = 0; }
    if (!quiet || solved(this.state) !== before) this.save();
    this.ui.changed();
  }
  save() { if (this.mode !== 'play' && this.mode !== 'end') return; this.state.secs = Math.min(359999, Math.floor(this.clock)); this.ui.save?.(S.pack(this.state)); }

  sleep(sec) { return this.skipping || sec <= 0 ? Promise.resolve() : new Promise(r => this.waits.push({ t: sec, r })); }
  until(fn) { return this.skipping ? Promise.resolve() : new Promise(r => this.waits.push({ fn, r })); }

  async exec(c) {
    const a = this.actors[c.who];
    switch (c.t) {
      case 'say': return this.say(c.who, c.text, c.mood);
      case 'wait': return this.sleep(c.sec);
      case 'walk': if (!a) return; if (this.skipping) { a.x = c.x; a.y = c.y; halt(a); return; } walkTo(a, c.x, c.y, c.run); return this.until(() => !a.moving);
      case 'face': if (a) a.dir = c.dir; return;
      case 'pose':
        if (!a || this.skipping) return;
        a.pose = c.pose; a.poseT = 0; if (c.mood) a.mood = c.mood;
        if (c.pose === 'laugh' && c.who === 'figaro') { a.holdFor = 3.2; return; }
        await this.sleep(c.sec); if (c.pose !== 'laugh' || c.sec > 0.5) a.pose = 'idle';
        return;
      case 'go': return this.travel(c);
      case 'choose': {
        this.skipping = false; this.skippable = false; this.lines = 0;
        const tok = this.token;
        const id = await new Promise(r => { this.choosing = r; this.ui.choices(c.options, v => { if (tok !== this.token) return; this.choosing = null; this.ui.choices(null); r(v); }); });
        return id;
      }
      case 'duel': return this.runDuel(c.foe);
      case 'fx': return this.fx(c);
    }
  }

  say(who, text, mood, { dur, side } = {}) {
    if (this.skipping) return Promise.resolve();
    const a = this.actors[who];
    if (a) {
      a.talk = true; if (!a.hold || mood) a.mood = mood || (a.hold ? a.mood : '');
      const other = who === 'ned' ? this.partner() : this.ned;
      if (other && other !== a && !a.moving && !this.duel && Math.abs(other.x - a.x) > 30 && (who !== 'ned' || this.with)) a.dir = other.x > a.x ? 1 : -1;
      if (this.view.w / this.view.h < 1.5) this.cam.fx = this.with || this.cineLock ? (a.x + this.ned.x) / 2 : a.x;
    }
    if (who === 'ned' && this.with && this.actors[this.with]) this.actors[this.with].dir = CRITTER[this.with] && this.with !== 'figaro' ? this.actors[this.with].dir : (this.ned.x > this.actors[this.with].x ? 1 : -1);
    this.audio.speak(text, CAST[who]?.voice ?? 200);
    if (who === 'duchess' && /W+A*R*K/i.test(text) && text.length > 5) this.audio.play('squawk');
    if (++this.lines > 3) this.skippable = true;
    this.ui.said?.(who, text);
    return new Promise(r => { this.line = { who, text, t: 0, dur: dur || lineSeconds(text, this.set.speed), done: r, side }; });
  }
  partner() { return this.actors[this.with] || this.actors[this.lastSpeaker]; }
  endLine() {
    const l = this.line; if (!l) return;
    const a = this.actors[l.who];
    if (a) { a.talk = false; if (!a.hold) a.mood = ''; }
    if (l.who !== 'ned') this.lastSpeaker = l.who;
    this.line = null; l.done();
  }
  // Player asks to move on. Returns true if it was consumed.
  advance() {
    if (this.cardT && this.cardT.t > 0.3 && this.cardT.skip) { this.cardT.t = Math.max(this.cardT.t, this.cardT.dur - 0.3); return true; }
    if (!this.line) return false;
    if (this.line.t * 1000 >= T.lineGuardMs) this.endLine();
    return true;
  }
  skipScene() { if (!this.busy || this.choosing || this.duel) return; this.skipping = true; this.endLine(); this.cardT = null; for (const w of this.waits) w.r(); this.waits = []; }

  async travel({ room, x, y, dir }) {
    if (!this.skipping) { this.audio.play(room === 'tavern' || room === 'shop' || this.room === 'tavern' || this.room === 'shop' ? 'door' : 'page'); this.fadeTo = 1; await this.until(() => this.fade >= 0.99); }
    this.with = null; this.enter(room, x, y, dir); this.fadeTo = 0;
    if (this.skipping) this.fade = 0;
    this.music(); this.ui.changed(); this.ui.entered?.(room);
  }

  fastTravel(room) {
    if (!this.free) return;
    const ctx = this.ctx; this.pending = null; halt(this.ned);
    this.run((function* () { ctx.s.room = ROOMS.indexOf(room); yield { t: 'go', room, x: GEO[room].start[0], y: GEO[room].start[1], dir: 1 }; })());
  }

  // ---------- player intent ----------
  spots() {
    return visible(this.ctx).map(s => {
      if (!s.actor) return s;
      const a = this.actors[s.actor]; if (!a || a.alpha < 0.5) return null;
      if (s.box) return s;
      const sc = this.scaleOf(a), c = CRITTER[s.actor], h = c ? c[1] * sc : (headTop(LOOKS[s.actor]) - 40) * sc, w = (c ? c[2] * 1.5 : 120 * Math.max(1, LOOKS[s.actor].wide)) * sc;
      return { ...s, box: [a.x - w / 2, a.y - h - (s.actor === 'custard' ? -10 : 0), w, h + (s.actor === 'custard' ? 30 : 0)] };
    }).filter(Boolean);
  }
  standFor(s) {
    if (s.at) return clampFloor(this.room, ...s.at);
    if (s.actor) { const a = this.actors[s.actor], side = this.ned.x < a.x ? -1 : 1, gap = a.id === 'gloam' ? 230 : 175; let p = clampFloor(this.room, a.x + side * gap, a.y + 12); if (Math.abs(p[0] - a.x) < 110) p = clampFloor(this.room, a.x - side * gap, a.y + 12); return p; }
    return clampFloor(this.room, s.box[0] + s.box[2] / 2, s.box[1] + s.box[3] + 40);
  }
  get free() { return this.mode === 'play' && !this.busy && !this.locked; }
  walk(x, y, run) {
    if (!this.free) return;
    this.pending = null; this.idle = 0;
    const [tx, ty] = clampFloor(this.room, x, y);
    walkTo(this.ned, tx, ty, run);
    this.marker = { x: tx, y: ty, t: 0 };
    this.cam.free = 0;
  }
  async act(intent, { now = false } = {}) {
    if (!this.free) return false;
    this.idle = 0; this.cam.free = 0;
    const s = intent.spot && findSpot(this.ctx, intent.spot);
    if (intent.spot && !s) return false;
    const go = () => {
      this.pending = null;
      if (s) {
        const cx = s.actor ? this.actors[s.actor].x : s.box[0] + s.box[2] / 2;
        if (Math.abs(cx - this.ned.x) > 20) this.ned.dir = cx > this.ned.x ? 1 : -1;
        this.with = s.actor || null; this.focus = s;
      } else { this.with = null; this.focus = null; }
      this.ned.item = intent.a === 'use' && s ? intent.item : null;
      this.run(perform(this.ctx, intent), { quiet: intent.a === 'look' }).then(() => { this.with = null; this.ned.item = null; });
    };
    const remote = !s || intent.a === 'look' || s.far || (s.verb === 'Look at' && intent.a === 'act');
    if (remote) { if (s && !now) halt(this.ned); go(); return true; }
    const [x, y] = this.standFor(s);
    if (now) { if (s.exit || Math.hypot(x - this.ned.x, y - this.ned.y) < 5) { halt(this.ned); go(); return true; } }
    walkTo(this.ned, x, y, now || intent.run);
    this.pending = go;
    if (!this.ned.moving) go();
    return true;
  }

  // ---------- effects ----------
  burst(x, y, n, o = {}) {
    const { c = '#ffd870', sp = 300, life = 0.8, size = 6, g = 500, kind = 'spark', up = 0, drag = 1.5 } = o;
    for (let i = 0; i < n; i++) {
      const a = this.rand() * TAU, v = sp * (0.3 + this.rand() * 0.7);
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, life: life * (0.6 + this.rand() * 0.6), t: 0, size: size * (0.6 + this.rand() * 0.8), c: Array.isArray(c) ? c[i % c.length] : c, g, kind, drag, rot: this.rand() * 6 });
    }
    if (this.parts.length > 500) this.parts.splice(0, this.parts.length - 500);
  }
  shake(v) { this.trauma = Math.min(1, this.trauma + v); }
  blink(a = 0.5, c = '#ffffff') { this.flash = Math.max(this.flash, a); this.flashC = c; }
  sfx(n, o) { if (!this.skipping) this.audio.play(n, o); }
  spotCenter(id) {
    const a = this.actors[id]; if (a) return [a.x, a.y - this.heightOf(a) * 0.6];
    const s = SPOTS[this.room].find(q => q.id === id); return s?.box ? [s.box[0] + s.box[2] / 2, s.box[1] + s.box[3] / 2] : [this.ned.x, this.ned.y - 200];
  }
  async card(title, sub, dur = T.bannerSec) {
    if (this.skipping) return;
    this.cardT = { title, sub, t: 0, dur, skip: true };
    await this.until(() => !this.cardT || this.cardT.t >= this.cardT.dur);
    this.cardT = null;
  }

  async fx(c) {
    const ned = this.ned, sk = this.skipping;
    switch (c.name) {
      case 'card': this.sfx('bell', { vol: 0.6 }); return this.card(c.title, c.sub);
      case 'place': { const a = this.actors[c.who]; Object.assign(a, { x: c.x, y: c.y, dir: c.dir }); halt(a); return; }
      case 'thunder': this.sfx('thunder'); this.blink(0.7, '#d8fff4'); this.shake(0.5); this.music('ship'); await this.sleep(0.25); this.blink(0.5, '#d8fff4'); return this.sleep(0.9);
      case 'appear': {
        const a = this.actor(c.who, c.x, c.y, c.dir); this.with = c.who; ned.dir = c.x > ned.x ? 1 : -1;
        if (sk) return;
        a.alpha = 0; a.fadeIn = 1; this.sfx('ghost'); this.burst(c.x, c.y - 180, 50, { c: ['#7dffc8', '#d0fff0', '#40c0b0'], sp: 380, g: -100, life: 1.2 });
        ned.pose = 'recoil'; ned.noSword = true; await this.sleep(0.7); ned.pose = 'idle'; ned.noSword = false; return this.sleep(0.5);
      }
      case 'vanish': {
        const a = this.actors[c.who]; if (!a) return;
        this.with = null; this.lastSpeaker = null;
        if (!sk) { this.sfx('ghost', { rate: 1.3 }); this.burst(a.x, a.y - 200, 60, { c: ['#7dffc8', '#d0fff0'], sp: 420, g: -200, life: 1.2 }); a.fadeIn = -1.4; await this.sleep(0.8); }
        delete this.actors[c.who]; if (this.room === 'docks') { this.music(); this.with = 'tully'; } return;
      }
      case 'toss': {
        const a = this.actors[c.from]; a.pose = 'point'; this.sfx('swish');
        if (!sk) { this.flyers.push({ item: c.item, x0: a.x - 60, y0: a.y - 280, x1: c.x, y1: c.y, t: 0, dur: 0.7, arc: 160, world: true }); await this.sleep(0.7); }
        a.pose = 'idle'; return;
      }
      case 'freeze': this.sfx('freeze'); this.burst(c.x, c.y, 30, { c: ['#c0fff8', '#80e8ff'], sp: 240, g: 200 }); return this.sleep(0.4);
      case 'goal': if (sk) return; this.sfx('goal', { rate: 1 + c.n * 0.12 }); this.ui.toast(GOALS[c.n].text, 'goal', c.n); return;
      case 'goals': this.ui.goals?.(); return;
      case 'reveal': if (sk) return; this.cam.fx = c.x; await this.sleep(this.view.w / this.view.h < 1.5 ? 1.4 : 0.3); this.cam.fx = null; return;
      case 'gain': {
        const [x, y] = c.from ? this.spotCenter(c.from) : [ned.x, ned.y - 220];
        this.sfx('pick'); this.ui.toast(ITEMS[c.item].name, 'item', c.item);
        if (!sk) { this.burst(x, y, 18, { sp: 220, g: 100, life: 0.6 }); this.flyers.push({ item: c.item, x0: x, y0: y, t: 0, dur: T.pickupFlySec + 0.25 }); this.ui.hold?.(c.item); }
        this.ui.changed(); return this.sleep(0.35);
      }
      case 'coin': this.sfx('coin'); this.burst(c.x, c.y, 22, { c: ['#ffe070', '#fff6c0'], sp: 260, g: 300 }); this.ui.toast(`Lost doubloon ${c.n} of 5`, 'coin', 'coin'); this.ui.changed(); return;
      case 'deed': this.sfx('deed'); this.ui.toast(DEEDS[c.n], 'deed'); this.ui.deed?.(c.n); if (!ned.hold) { ned.pose = 'cheer'; ned.holdFor = 1.1; } this.burst(ned.x, ned.y - 300, 36, { c: ['#ffd870', '#ff8a70', '#80e8ff', '#fff'], sp: 420, g: 500, life: 1.2, kind: 'confetti', up: 200 }); return this.sleep(0.5);
      case 'learned': this.sfx('learned'); this.ui.toast(c.text, 'learn'); return;
      case 'secret': this.sfx('secret'); this.ui.toast(`Gloam's shameful secret ${c.n} of 3`, 'learn'); this.ui.changed(); this.burst(ned.x, ned.y - 320, 20, { c: '#c8ff9a', sp: 200, g: -50 }); return this.sleep(0.4);
      case 'nope': this.misses++; this.sfx('nope'); return;
      case 'ouch': this.sfx('ouch'); this.shake(0.25); ned.pose = 'recoil'; ned.noSword = true; ned.holdFor = 0.6; return;
      case 'thud': this.sfx('thud'); this.shake(0.35); this.burst(ned.x, ned.y, 12, { c: '#c8a888', sp: 160, g: -20, kind: 'puff', size: 16 }); return;
      case 'knock': this.sfx('knock'); return;
      case 'crunch': this.sfx('crunch'); return this.sleep(0.4);
      case 'creak': this.sfx('creak'); this.sfx('freeze', { vol: 0.5 }); this.burst(900, 680, 40, { c: ['#c0f0ff', '#ffffff'], sp: 300, g: 600, kind: 'confetti' }); return this.sleep(0.5);
      case 'flap': { const d = this.actors.duchess; d.pose = 'flap'; d.holdFor = 1.2; this.sfx('flap'); this.sfx('squawk'); this.burst(d.x, d.y - 50, 10, { c: '#ffffff', sp: 150, g: 60, kind: 'confetti', life: 1.4 }); return this.sleep(0.6); }
      case 'tickle': this.sfx('tickle'); return this.sleep(0.4);
      case 'laugh': this.sfx('laugh'); this.actors.figaro.holdFor = 4; return;
      case 'gate': this.with = null; this.gateT = sk ? null : 0; this.sfx('rumble'); this.shake(0.7); this.cam.fx = 900; this.burst(900, 640, 50, { c: '#b8b098', sp: 300, g: 100, kind: 'puff', size: 26, life: 1.4 }); this.blink(0.3, '#ffe0a0'); await this.sleep(1.8); this.burst(900, 600, 40, { sp: 300, g: 0, life: 1.2 }); this.cam.fx = null; return;
      case 'snap': this.sfx('chomp'); this.shake(0.5); this.jaw = 1; ned.pose = 'recoil'; ned.noSword = true; await this.sleep(0.5); ned.pose = 'idle'; return;
      case 'crank': this.sfx('crank'); return this.sleep(1.1);
      case 'charge': this.sfx('charge'); for (let i = 0; i < 4; i++) { this.burst(c.x, c.y, 24, { c: ['#cfe8ff', '#70ffc8', '#fff'], sp: 200 + i * 80, g: -80, life: 1.2 }); await this.sleep(0.35); } this.blink(0.4, '#d0fff0'); return;
      case 'orb': this.sfx('magic'); this.burst(1325, 524, 24, { c: ['#e0b0ff', '#ffffff'], sp: 160, g: -60, life: 1 }); return;
      case 'spin': this.sfx('spin'); return this.sleep(0.5);
      case 'clash': this.sfx('swish'); await this.sleep(0.12); this.audio.vary('clash', 3); this.burst(ned.x + ned.dir * 120, ned.y - 200, 16, { sp: 300 }); return;
      case 'sail': return this.sailAway();
      case 'snatch': {
        this.sfx('magic', { rate: 0.7 }); const gl = this.actors.gloam; gl.pose = 'point'; this.with = 'gloam';
        if (!sk) { this.hideIdol = true; this.flyers.push({ item: 'idol', x0: ned.x + 40, y0: ned.y - 200, x1: c.x, y1: c.y, t: 0, dur: 1.3, arc: 260, world: true, trail: '#7dffc8' }); await this.sleep(1.3); this.hideIdol = false; }
        this.burst(c.x, c.y, 30, { c: '#7dffc8', sp: 260, g: 0 }); this.sfx('freeze'); gl.pose = 'idle'; return;
      }
      case 'defeat': { const gl = this.actors.gloam; gl.pose = 'yield'; gl.hold = true; gl.mood = 'sad'; this.sfx('chomp'); this.sfx('freeze', { rate: 0.7 }); this.shake(0.5); this.burst(1370, 570, 50, { c: ['#7dffc8', '#ffe070'], sp: 380, g: 300, life: 1 }); this.burst(1280, 740, 20, { sp: 200 }); walkTo(ned, 860, 830); return this.sleep(0.8); }
      case 'banish': {
        const gl = this.actors.gloam; this.audio.music(null);
        walkTo(ned, 900, 810); if (sk) { ned.x = 900; halt(ned); } await this.until(() => !ned.moving); ned.dir = 1;
        ned.pose = 'aloft'; ned.hold = true; ned.mood = 'grin'; this.sfx('banish'); this.beam = 0.01; this.cam.tz = 1.08;
        gl.hold = true; gl.pose = 'laugh'; gl.mood = 'laugh';
        for (let i = 0; i < 10 && !this.skipping; i++) { this.burst(gl.x, gl.y - 200, 14, { c: ['#ffe070', '#fff6c0', '#7dffc8'], sp: 300, g: -100, life: 1 }); this.shake(0.15); await this.sleep(0.22); }
        this.sfx('laugh', { rate: 0.6 }); return;
      }
      case 'dawn': this.ui.deed?.(7); this.white = true; this.fadeTo = 1; await this.until(() => this.fade >= 0.99); this.beam = 0; this.dawn = true; return;
      case 'epilogue': {
        this.dawn = true; this.music('dawn');
        const put = (id, x, y, d) => this.actor(id, x, y, d);
        Object.assign(this.actors.tully, { x: 900, y: 800, dir: -1 }); halt(this.actors.tully);
        put('isolde', 500, 790, 1); put('mags', 320, 770, 1); put('figaro', 1050, 850, -1); put('lorenzo', 1190, 770, -1); put('saffron', 1360, 800, -1);
        this.ned.dir = 1; this.cam.x = 760; this.cineLock = true; this.ui.changed(); this.fadeTo = 0; this.fireworks = 7;
        await this.sleep(1.2); return;
      }
      case 'hat': this.ned.hat = true; this.sfx('deed'); this.burst(ned.x, ned.y - 330, 40, { c: ['#ffd870', '#ff8a70', '#80e8ff'], sp: 400, g: 400, kind: 'confetti', life: 1.5 }); ned.pose = 'cheer'; ned.holdFor = 1.2; return this.sleep(0.8);
      case 'steal': {
        const f = this.actors.figaro; this.sfx('swish');
        if (!sk) { f.jump = { x0: f.x, y0: f.y, x1: ned.x + 90, y1: 850, t: 0, dur: 0.6 }; f.dir = -1; await this.sleep(0.6); }
        f.x = ned.x + 110; f.y = 850; halt(f); ned.hat = false; f.bigHat = true; this.sfx('pop'); this.sfx('laugh', { vol: 0.7 }); f.pose = 'laugh'; f.hold = true; return this.sleep(0.5);
      }
      case 'end': this.cineLock = false; await this.sleep(1); this.mode = 'end'; this.save(); this.ui.ended(); return;
    }
  }

  async sailAway() {
    if (this.skipping) { this.ui.deed?.(6); return; }
    this.ui.deed?.(6);
    this.fadeTo = 1; await this.until(() => this.fade >= 0.99);
    this.cine = { t: 0, dur: 5 }; this.fadeTo = 0; this.music('ship'); this.sfx('splash'); this.ui.changed();
    await this.until(() => this.cine.t >= this.cine.dur);
    this.fadeTo = 1; await this.until(() => this.fade >= 0.99);
    this.cine = null;
  }

  // ---------- story duels ----------
  duelSpots() { return { tavern: [640, 810], point: [760, 810], ship: [720, 820] }[this.room] || [700, 810]; }
  async runDuel(foeId) {
    this.skipping = false;
    const ned = this.ned, foe = this.actors[foeId], home = [foe.x, foe.y, foe.dir];
    const d = this.duel = createDuel(foeId, this.state, { seed: Math.floor(this.rand() * 1e9), assist: !!this.set.assist, secrets: S.secrets(this.state) });
    const [cx, cy] = this.duelSpots(), narrowView = this.view.w < this.view.h * 1.2, gap = (foeId === 'gloam' ? 250 : 205) - (narrowView ? 30 : 0);
    d.cx = cx; d.cy = cy; d.gap = gap; d.shift = 0; d.foeA = foe;
    this.music('duel'); this.ui.changed(); this.ui.duel?.(d);
    walkTo(ned, cx - gap, cy, true); walkTo(foe, cx + gap, cy, true);
    await this.until(() => !ned.moving && !foe.moving);
    ned.dir = 1; foe.dir = -1; ned.pose = foe.pose = 'guard'; ned.hold = foe.hold = true;
    this.cam.tz = Math.min(T.duelZoom, this.view.w / this.baseScale() / (gap * 2 + 330)); this.cam.fx = cx;
    this.sfx('swish'); await this.sleep(0.15); this.clash(1);
    await this.card(foeId === 'gloam' ? 'The Last Laugh' : `Ned vs. ${d.foe.name}`, foeId === 'gloam' ? 'Strike at what he hides' : foeId === 'isolde' ? 'Hear the plain insult beneath the lace' : `First to ${d.foe.toWin}. Learn their lines, then use them.`, 2.2);
    const ask = (opts, kind) => new Promise(r => { this.choosing = r; this.ui.choices(opts, v => { this.choosing = null; this.ui.choices(null); r(v); }, kind); });
    const tok = this.token;
    while (!d.over) {
      if (d.turn === 'ned') {
        const id = await ask(attackOptions(d), 'attack'); if (tok !== this.token) return;
        const r = attack(d, id);
        await this.exchange(ned, foe, r.jab, r.reply, r.result === 'hit' ? 'att' : r.result === 'countered' ? 'wall' : 'def', r);
      } else {
        const q = foeAttack(d);
        foe.pose = 'thrust'; foe.k = 0.3; this.sfx('swish');
        await this.say(foeId, q.jab, 'angry');
        if (q.learned >= 0) this.ui.toast('New insult overheard', 'learn');
        foe.pose = 'guard';
        this.prompt = q.jab;
        d.improv = improvising(d);
        const id = await ask(defendOptions(d), 'defend'); if (tok !== this.token) return;
        this.prompt = null;
        const r = defend(d, id);
        await this.exchange(foe, ned, null, r.reply, r.result === 'parry' ? 'def' : 'att', r);
      }
      if (tok !== this.token) return;
    }
    const won = d.over === 'won', [w, l] = won ? [ned, foe] : [foe, ned];
    this.clash(2); l.pose = 'yield'; w.pose = won ? 'cheer' : 'guard'; w.mood = 'grin';
    this.audio.music(null); this.sfx(won ? 'win' : 'lose');
    if (won) this.burst(l.x, l.y - 250, 50, { c: ['#ffd870', '#ffffff', '#ff8a70'], sp: 450, g: 500, kind: 'confetti', life: 1.4 });
    this.ui.duel?.(d);
    await this.card(won ? 'Victory!' : 'Defeated!', won ? `${d.foe.name} is lost for words` : 'But every line you heard is yours to keep', 2.2);
    for (const a of [ned, foe]) { a.hold = false; a.pose = 'idle'; a.mood = ''; a.k = 0; }
    this.duel = null; this.prompt = null; this.cam.tz = 1; this.cam.fx = null; this.ui.duel?.(null); this.music();
    if (!(won && foeId === 'gloam')) { walkTo(foe, home[0], home[1]); this.afterDuel = { a: foe, dir: home[2] }; } else { foe.x = 1130; foe.y = 800; halt(foe); this.burst(1130, 620, 30, { c: '#7dffc8', sp: 300, g: 0 }); }
    this.ui.changed();
    return d.over;
  }
  async exchange(att, def, jab, reply, res, r) {
    const d = this.duel;
    if (jab) { att.pose = 'thrust'; att.k = 0.4; this.sfx('swish'); await this.say(att.id, jab, r.secret ? 'smug' : 'angry'); if (this.duel !== d) return; }
    await this.say(def.id, reply, res === 'att' ? 'hurt' : 'smug', { dur: Math.min(3.2, lineSeconds(reply, this.set.speed)) });
    if (res === 'att') {
      att.pose = 'thrust'; att.k = 1; def.pose = 'recoil'; this.clash(r.secret ? 2 : 1.2);
      d.shift = clamp(d.shift + (att === this.ned ? 1 : -1) * T.duelStepPx, -T.duelMaxShiftPx, T.duelMaxShiftPx);
    } else if (res === 'wall') { att.pose = 'thrust'; att.k = 1; await this.sleep(0.15); this.clash(0.6); att.pose = 'recoil'; def.mood = 'smug'; }
    else {
      att.pose = 'thrust'; att.k = 1; def.pose = 'parry'; await this.sleep(0.12); this.clash(0.8); await this.sleep(0.25);
      def.pose = 'thrust'; def.k = 1; att.pose = 'recoil'; this.clash(1);
      if (r.result === 'parry') d.shift = clamp(d.shift + (def === this.ned ? 1 : -1) * T.duelStepPx, -T.duelMaxShiftPx, T.duelMaxShiftPx);
    }
    if (r.learned >= 0) this.ui.toast('New comeback learned', 'learn');
    this.ui.duel?.(d);
    await this.sleep(T.clashSec);
    for (const a of [att, def]) { a.pose = 'guard'; a.k = 0; a.mood = ''; }
  }
  clash(p = 1, x, y) {
    const d = this.duel || this.live;
    if (x === undefined) { if (!d) return; const a = d.foeA || d.b, n = d.a || this.ned; x = (a.x + n.x) / 2; y = n.y - 215 * this.scaleOf(n); }
    this.audio.vary('clash', 3, { vol: 0.6 + p * 0.3 });
    this.burst(x, y, Math.round(14 * p), { c: ['#fff6c0', '#ffd060', '#ffffff'], sp: 420 * p, g: 500, life: 0.45, size: 5 });
    this.parts.push({ x, y, vx: 0, vy: 0, life: 0.18, t: 0, size: 60 * p, c: '#fff6d0', g: 0, kind: 'star', drag: 0, rot: this.rand() * 3 });
    this.stop = T.hitStopSec * p; this.shake(0.18 * p);
  }

  // ---------- per-frame ----------
  update(dt) {
    this.t += dt;
    if (this.mode === 'play' && !this.paused) { this.clock += dt; this.stuck = (this.stuck || 0) + dt; }
    if (this.white && this.dawn && this.fade === 0 && !this.fadeTo) this.white = false;
    this.fade = this.fadeTo > this.fade ? Math.min(this.fadeTo, this.fade + dt / T.fadeSec) : Math.max(this.fadeTo, this.fade - dt / T.fadeSec);
    this.trauma = Math.max(0, this.trauma - T.shakeDecay * dt); this.flash = Math.max(0, this.flash - dt * 2.2);
    if (this.cardT) this.cardT.t += dt;
    if (this.cine) this.cine.t += dt;
    if (this.stop > 0) { this.stop -= dt; dt *= 0.15; }
    if (this.line) { this.line.t += dt; if (this.line.t >= this.line.dur && !(this.set.manual && !this.line.auto)) this.endLine(); }
    for (const a of Object.values(this.actors)) {
      a.poseT += dt;
      if (stepWalker(a, this.room, dt) && a.id === 'ned') { this.audio.vary('step', 3, { vol: a.run ? 1.3 : 1 }); if (a.run || this.rand() < 0.3) this.burst(a.x, a.y, 1, { c: '#d8c0a8', sp: 40, g: -30, kind: 'puff', size: 9, life: 0.5 }); }
      if (a.holdFor > 0 && (a.holdFor -= dt) <= 0) { a.pose = 'idle'; a.noSword = false; }
      if (a.fadeIn) { a.alpha = clamp(a.alpha + a.fadeIn * dt, 0, 1); if (a.alpha === 1 && a.fadeIn > 0) a.fadeIn = 0; }
      if (a.jump) { const j = a.jump; j.t += dt; const u = Math.min(1, j.t / j.dur); a.x = j.x0 + (j.x1 - j.x0) * u; a.y = j.y0 + (j.y1 - j.y0) * u; a.lift = Math.sin(u * Math.PI) * 260; if (u === 1) a.jump = null; }
    }
    if (this.afterDuel && !this.afterDuel.a.moving) { this.afterDuel.a.dir = this.afterDuel.dir; this.afterDuel = null; }
    const d = this.duel;
    if (d && d.foeA.hold && !d.over) { const n = this.ned, f = d.foeA; n.x = approach(n.x, d.cx - d.gap + d.shift, 8, dt); f.x = approach(f.x, d.cx + d.gap + d.shift, 8, dt); this.cam.fx = d.cx + d.shift; }
    if (this.pending && !this.ned.moving && this.free) this.pending();
    if (this.marker && (this.marker.t += dt) > 0.6) this.marker = null;
    if (this.jaw > 0) this.jaw = Math.max(0, this.jaw - dt * 1.8);
    if (this.beam) this.beam += dt;
    if (this.gateT != null && (this.gateT += dt) > 1.6) this.gateT = null;
    if (this.fireworks > 0 && this.dawn && (this.fwT = (this.fwT || 0) - dt) <= 0) { this.fireworks--; this.fwT = 0.7 + this.rand() * 1.2; this.firework(); }
    for (const p of this.parts) { p.t += dt; p.vy += p.g * dt; const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 8; }
    this.parts = this.parts.filter(p => p.t < p.life);
    for (const f of this.flyers) { f.t += dt; if (f.trail && this.rand() < 0.8) { const [x, y] = this.flyPos(f); this.burst(x, y, 1, { c: f.trail, sp: 40, g: 0, life: 0.5 }); } if (f.t >= f.dur && !f.world) this.ui.landed?.(f.item); }
    this.flyers = this.flyers.filter(f => f.t < f.dur);
    if (this.waits.length) { const due = []; this.waits = this.waits.filter(w => { if (w.fn ? w.fn() : (w.t -= dt) <= 0) { due.push(w); return false; } return true; }); due.forEach(w => w.r()); }
    // idle musing and a gentle nudge toward the hint button
    if (this.free && !this.ned.moving) {
      this.idle += dt;
      if (this.idle > T.idleJokeSec) { this.idle = 0; this.mutter(IDLE[Math.floor(this.rand() * IDLE.length)]); }
      if ((this.stuck > T.hintNudgeSec || this.misses >= T.hintNudgeMisses) && !this.nudged) { this.nudged = true; this.ui.nudge?.(); }
    }
    if (this.stuck < 1) this.nudged = false;
    if (this.bubble && (this.bubble.t += dt) > this.bubble.dur) this.bubble = null;
    // Company fades back whenever a scene is playing out.
    const hide = this.mode !== 'play' || this.dawn || this.duel || this.choosing || (this.busy && (this.with || this.skippable)) || this.hidePeers;
    this.peersShown = approach(this.peersShown ?? 1, hide ? 0 : 1, hide ? 8 : 3, dt);
    this.updateCam(dt);
  }
  mutter(text, who = 'ned') { this.bubble = { who, text, t: 0, dur: lineSeconds(text, this.set.speed) }; }
  firework(x = 500 + this.rand() * 700, y = 100 + this.rand() * 180) {
    const c = [['#ffd870', '#ff7a90'], ['#80e8ff', '#ffffff'], ['#c8ff90', '#ffe070'], ['#ff9af0', '#ffd0a0']][Math.floor(this.rand() * 4)];
    this.burst(x, y, 46, { c, sp: 330, g: 120, life: 1.4, size: 6, drag: 2 }); this.audio.play('firework', { vol: 0.35, vary: 0.15 });
  }

  // ---------- camera ----------
  resize(w, h, dpr, view) {
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.view = { ...view, dpr, cw: w, ch: h };
    const k = this.forceBg || clamp(Math.ceil((this.baseScale() * dpr) * 4) / 4, 0.75, 1.5);
    if (k !== this.bgScale && !(this.keepBg && this.bgScale)) { this.bgScale = k; this.bgs.clear(); this.dawnCv = null; }
    this.clampCam();
  }
  baseScale() { const v = this.view; return Math.max(v.w / W, v.h / H) * (v.fit || 1); }
  get scale() { return this.baseScale() * this.cam.z; }
  clampCam() {
    const s = this.scale, hw = this.view.w / s / 2, hh = this.view.h / s / 2;
    this.cam.x = hw * 2 >= W ? W / 2 : clamp(this.cam.x, hw, W - hw);
    const y = this.cam.y - (this.cam.applied || 0);
    this.cam.applied = this.cam.liftY || 0;
    this.cam.y = (hh * 2 >= H ? this.restY(hh) : clamp(y, hh, H - hh)) + this.cam.applied;
  }
  // When pulled back past the edges of the set, sit the floor near the bottom.
  restY(hh) { return this.duel || this.cam.z < 0.99 ? Math.min(H / 2, H - hh + 10) : H / 2; }
  updateCam(dt) {
    const c = this.cam;
    c.z = approach(c.z, this.mode === 'title' ? 1.06 : c.tz, T.zoomRate, dt);
    let tx = c.fx ?? this.ned.x + this.ned.dir * T.camLookAhead * (this.ned.moving ? 1 : 0.3);
    if (this.mode === 'title') tx = W / 2 + Math.sin(this.t * 0.1) * 300;
    if (c.free > 0 && c.fx == null) { c.free -= dt; tx = c.x; }
    if (this.camLock) { Object.assign(c, this.camLock); c.liftY = c.applied = 0; return; }
    c.x = approach(c.x, tx, this.mode === 'title' ? 1 : T.camFollow * (this.ned.moving ? 0.7 : 1), dt);
    const narrow = this.view.h / this.baseScale() < H - 1;
    // While choices cover the lower screen, slide the picture up so faces stay in view.
    const s = this.scale, hh = this.view.h / s / 2, ty = c.tz > 1.01 ? this.ned.y - 190 : narrow ? H : H / 2;
    const y0 = hh * 2 >= H ? this.restY(hh) : clamp(ty, hh, H - hh);
    let want = 0;
    if (this.cover > 0 && this.choosing) {
      const feet = (this.ned.y - 90 - y0) * s + this.view.h / 2, limit = this.view.h - this.cover;
      const headroom = (this.ned.y - 420 - y0) * s + this.view.h / 2 - (this.safeTop || 0);
      want = clamp(feet - limit, 0, Math.max(0, headroom)) / s;
    }
    c.liftY = approach(c.liftY || 0, want, 7, dt); if (c.liftY < 0.5 && !want) c.liftY = 0;
    c.y = approach(c.y - (c.applied || 0), y0, 4, dt); c.applied = 0;
    this.clampCam();
  }
  pan(dx) { this.cam.x -= dx / this.scale; this.cam.free = 4; this.clampCam(); }
  get pannable() { return this.view.w / this.scale < W - 20; }
  toWorld(px, py) { const s = this.scale, v = this.view; return [(px - v.x - v.w / 2) / s + this.cam.x, (py - v.y - v.h / 2) / s + this.cam.y]; }
  toScreen(x, y) { const s = this.scale, v = this.view; return [(x - this.cam.x) * s + v.x + v.w / 2, (y - this.cam.y) * s + v.y + v.h / 2]; }

  // ---------- drawing ----------
  draw() {
    const g = this.g, v = this.view;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#120c20'; g.fillRect(0, 0, this.cv.width, this.cv.height);
    g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    g.save(); g.beginPath(); g.rect(v.x, v.y, v.w, v.h); g.clip();
    const s = this.scale * v.dpr, sh = this.trauma * this.trauma * T.shakeMaxPx * this.set.shake;
    const ox = sh ? (Math.sin(this.t * 71) + Math.sin(this.t * 43)) * 0.5 * sh : 0, oy = sh ? Math.sin(this.t * 59) * sh : 0;
    const z = sh ? 1.02 : 1;
    g.setTransform(s * z, 0, 0, s * z, (v.x + v.w / 2) * v.dpr - (this.cam.x - ox) * s * z, (v.y + v.h / 2) * v.dpr - (this.cam.y - oy) * s * z);
    if (this.cine) this.drawVoyage(g); else this.drawRoom(g);
    g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    if (this.flash > 0 && this.set.flash > 0) { g.globalAlpha = Math.min(0.85, this.flash * this.set.flash); g.fillStyle = this.flashC; g.fillRect(v.x, v.y, v.w, v.h); g.globalAlpha = 1; }
    if (this.mode !== 'title' && !this.cine) this.drawOverlay(g);
    if (this.fade > 0) { g.fillStyle = this.white ? `rgba(255,246,220,${this.fade})` : `rgba(14,8,26,${this.fade})`; g.fillRect(v.x, v.y, v.w, v.h); }
    if (this.cardT) this.drawCard(g);
    this.post?.(g);
    g.restore();
    // pickups fly over the interface
    for (const f of this.flyers) if (!f.world) {
      const u = f.t / f.dur, [x0, y0] = this.toScreen(f.x0, f.y0), [x1, y1] = this.ui.slot?.(f.item) || [v.x + v.w / 2, v.y + v.h];
      const lift = Math.min(1, u / 0.35), m = easeInOut(clamp((u - 0.35) / 0.65, 0, 1));
      const x = x0 + (x1 - x0) * m, y = y0 - 50 * easeOut(lift) * (1 - m) + (y1 - y0) * m - Math.sin(m * Math.PI) * 60, size = (40 + 50 * backOut(lift)) * (1 - m * 0.5) * clamp(v.h / 700, 0.7, 1.3);
      lamp(g, x, y, size, '#ffd870', 0.6); icon(g, f.item, x, y, size, Math.sin(u * 9) * 0.2);
    }
  }
  idolAt(n) { const s = this.scaleOf(n); return [n.x + n.dir * 82 * s, n.y - 290 * s]; }
  flyPos(f) { const u = clamp(f.t / f.dur, 0, 1); return [f.x0 + (f.x1 - f.x0) * u, f.y0 + (f.y1 - f.y0) * u - Math.sin(u * Math.PI) * f.arc]; }

  drawRoom(g) {
    const sc = SCENES[this.room], t = this.t * (this.set.calm ? 0.5 : 1);
    const has = this.mode === 'title' ? () => false : this.hideIdol ? (f => f !== 'boarded' && this.has(f)) : this.dawn ? (f => f === 'won' || f === 'gauntlet' || f === 'sardine' || this.has(f)) : this.has;
    if (this.cam.liftY) { g.fillStyle = lin(g, 0, H - 2, 0, H + 200, ['#1c1226', '#120c20']); g.fillRect(0, H - 2, W, 600); }
    if (this.cam.z < 0.999) { // pulled back: extend the set softly above and below
      const bg = this.bg(this.room), k = bg.width / W;
      g.drawImage(bg, 0, 0, bg.width, 6 * k, 0, -900, W, 902); g.fillStyle = lin(g, 0, -500, 0, 0, ['rgba(18,12,32,1)', 'rgba(18,12,32,0.2)']); g.fillRect(0, -900, W, 902);
      g.fillStyle = '#120c20'; g.fillRect(0, H - 2, W, 600);
    }
    if (this.dawn && this.room === 'docks') this.drawDawn(g); else g.drawImage(this.bg(this.room), 0, 0, W, H);
    sc.back?.(g, t, has, this); sc.props?.(g, t, has);
    if (this.jaw > 0) { const y = 520 + 120 * Math.sin(this.jaw * Math.PI); blob(g, [[740, 500], [1060, 500], [1050, y], [900, y + 20], [750, y]], '#8a9078', true, 0.5); for (let i = 0; i < 10; i++) poly(g, [[752 + i * 30, y], [767 + i * 30, y + 34], [782 + i * 30, y]], '#e0dcc0'); }
    if (this.mode === 'play') for (const s of SPOTS[this.room]) if (s.coin && (!s.when || s.when(this.ctx))) this.drawCoin(g, ...s.coin);
    if (this.marker) { const u = this.marker.t / 0.6; g.strokeStyle = `rgba(255,240,200,${0.8 * (1 - u)})`; g.lineWidth = 3; g.beginPath(); g.ellipse(this.marker.x, this.marker.y, 10 + u * 26, (10 + u * 26) * 0.3, 0, 0, TAU); g.stroke(); }
    const list = Object.values(this.actors).filter(a => !(this.mode === 'title' && a.id === 'ned'));
    if (this.peersShown > 0.02) for (const p of this.peers) if (p.room === this.room) list.push(p);
    const behind = sc.behind || [];
    list.sort((a, b) => (behind.includes(b.id) - behind.includes(a.id)) || a.y - b.y);
    if (this.beam && this.actors.gloam) {
      const k = Math.min(1, this.beam * 2), [ix, iy] = this.idolAt(this.ned);
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + this.t * 0.4, R = 900; poly(g, [[ix, iy], [ix + Math.cos(a) * R, iy + Math.sin(a) * R], [ix + Math.cos(a + 0.16) * R, iy + Math.sin(a + 0.16) * R]], lin(g, ix, iy, ix + Math.cos(a) * 600, iy + Math.sin(a) * 600, [`rgba(255,210,100,${0.3 * k})`, 'rgba(255,210,100,0)'])); }
      g.restore(); lamp(g, ix, iy, 320 * k, '#ffc840', 0.9);
    }
    let mid = !sc.mid;
    for (const a of list) { if (!mid && !behind.includes(a.id)) { sc.mid(g, t, has); mid = true; } this.drawActor(g, a); }
    if (!mid) sc.mid(g, t, has);
    if (this.beam && this.actors.gloam) {
      const n = this.ned, gl = this.actors.gloam, k = Math.min(1, this.beam * 2), [ix, iy] = this.idolAt(n);
      lamp(g, ix, iy, 120 * k, '#ffd870', 0.5); lamp(g, gl.x, gl.y - 200, 260, '#ffb040', 0.45 * k);
    }
    for (const f of this.flyers) if (f.world) { const [x, y] = this.flyPos(f); icon(g, f.item, x, y, 70, f.t * 9); }
    this.drawParts(g);
    sc.front?.(g, t, has);
  }
  drawDawn(g) {
    if (!this.dawnCv) { const k = this.bgScale || 1; this.dawnCv = canvas(W * k, H * k); const q = this.dawnCv.getContext('2d'); q.scale(k, k); SCENES.docks.paint(q, this.has, true); }
    g.drawImage(this.dawnCv, 0, 0, W, H);
  }
  drawCoin(g, x, y) {
    const u = (this.t + x * 0.01) % T.coinGlintEverySec;
    ell(g, x, y + 6, 11, 4, 'rgba(20,10,20,0.4)'); ell(g, x, y + 2, 10, 5, '#b87a18'); ell(g, x, y, 10, 5, '#ffd34a'); ell(g, x - 2, y - 1, 4, 2, '#fff3b0');
    if (u < 0.6) { const k = Math.sin(u / 0.6 * Math.PI); star(g, x + 4, y - 4, 16 * k, '#fffbe0'); lamp(g, x, y, 30, '#ffd860', 0.6 * k); }
  }
  drawActor(g, a) {
    if (a.alpha <= 0) return;
    const sc = this.scaleOf(a), t = this.t + a.seed, c = CRITTER[a.id];
    const st = { t, pose: a.pose, talk: a.talk || a.sayT > 0, mood: a.mood, walkAmt: a.walkAmt, phase: a.phase, k: a.k, noSword: a.noSword, look: 0, blend: (a.blend ||= {}) };
    if (a.id === 'lorenzo' && this.has('lorenzo') && !this.dawn) st.hat = null;
    if (a.id === 'ned' && a.hat) { st.hat = 'tricorn'; st.hatLook = CAPTAIN_HAT; }
    if (a.id === 'ned' && a.pose === 'aloft') st.prop = (q, x, y) => icon(q, 'idol', x + 8, y - 34, 92, 0.1);
    else if (a.id === 'ned' && a.item && (a.pose === 'give' || a.pose === 'reach')) st.prop = (q, x, y) => icon(q, a.item, x + 16, y - 10, 62, a.item === 'feather' ? Math.sin(t * 22) * 0.3 : 0.15);
    const wr = a.id === 'gloam' && this.beam ? Math.max(0.55, 1 - this.beam * 0.07) : 1;
    g.save(); g.translate(a.x + (wr < 1 ? Math.sin(this.t * 40) * 4 : 0), a.y - (a.lift || 0) - (1 - wr) * 200); g.scale(sc * a.dir * wr * (wr < 1 ? 1 + Math.sin(this.t * 9) * 0.08 : 1), sc * wr);
    if (a.peer) g.globalAlpha = a.alpha * this.peersShown * 0.95;
    if (c) {
      if (a.id === 'custard') st.ghost = 1;
      if (a.bigHat) st.bigHat = CAPTAIN_HAT;
      c[0](g, st);
    } else if (a.id === 'gloam') {
      const L = this.layer, q = L.getContext('2d');
      q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, L.width, L.height); q.setTransform(1.25, 0, 0, 1.25, 350, 720);
      lamp(g, 0, -220, 260, '#40ffc0', 0.28 * a.alpha);
      drawPerson(q, LOOKS.gloam, st);
      q.globalCompositeOperation = 'destination-out'; q.fillStyle = lin(q, 0, -90, 0, 10, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.85)']); q.fillRect(-280, -90, 560, 160); q.globalCompositeOperation = 'source-over';
      g.globalAlpha = 0.93 * a.alpha * (this.beam ? Math.max(0.3, 1 - this.beam * 0.12) : 1);
      g.drawImage(L, -280, -576, 560, 640);
    } else drawPerson(g, LOOKS[a.id] || peerLook(a.look), st);
    g.restore();
  }
  drawParts(g) {
    for (const p of this.parts) {
      const u = p.t / p.life, k = 1 - u;
      if (p.kind === 'spark') { lamp(g, p.x, p.y, p.size * 3.2 * (0.4 + k), p.c, 0.9 * k + 0.1); g.fillStyle = p.c; g.globalAlpha = k; g.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); g.globalAlpha = 1; }
      else if (p.kind === 'puff') { g.globalAlpha = 0.35 * k; ell(g, p.x, p.y, p.size * (1 + u), p.size * (0.8 + u), p.c); g.globalAlpha = 1; }
      else if (p.kind === 'star') { g.globalAlpha = k * (0.4 + 0.6 * this.set.flash); g.save(); g.translate(p.x, p.y); g.rotate(p.rot); star(g, 0, 0, p.size * (1.3 - u * 0.5), p.c); g.rotate(0.78); star(g, 0, 0, p.size * 0.7, '#ffffff'); g.restore(); g.globalAlpha = 1; }
      else { g.globalAlpha = Math.min(1, k * 2); g.save(); g.translate(p.x, p.y); g.rotate(p.rot); rect(g, -p.size / 2, -p.size / 4, p.size, p.size / 2 * (0.4 + Math.abs(Math.sin(p.rot))), p.c); g.restore(); g.globalAlpha = 1; }
    }
  }
  drawVoyage(g) {
    const u = this.cine.t / this.cine.dur, t = this.t;
    if (!this.voyage) {
      const c = (this.voyage = canvas(W, H)), q = c.getContext('2d'), r = rng(77);
      sky(q, [[0, '#060a22'], [0.55, '#1c2a5c'], [1, '#3e8a8a']], 560); stars(q, r, 260, 420);
      moon(q, r, 430, 210, 105, '#f0ffe8', '#70e0c8');
      cloud(q, r, 700, 380, 520, 90, { base: '#2a4a78', light: '#7ad0c8', dark: '#121a40', lx: -0.8 });
      cloud(q, r, 180, 450, 420, 70, { base: '#2a4a78', light: '#7ad0c8', dark: '#121a40', lx: 0.8 });
      cloud(q, r, 1350, 300, 460, 80, { base: '#24406a', light: '#6ac0c0', dark: '#101838', lx: -0.8 });
      for (let i = 0; i < 6; i++) streak(q, r, r() * W, 250 + r() * 250, 400, '#5ab0b8', 0.3, 8);
      ridge(q, r, [[-10, 470], [80, 440], [160, 480], [260, 520], [330, 556]], '#141c40', 5, 560);
      for (let i = 0; i < 14; i++) { const x = r() * 220, y = 520 + r() * 30; ell(q, x, y, 2.5, 2.5, '#ffc870'); glow(q, x, y, 10, '#ffa040', 0.6); }
      sea(q, r, 552, H, ['#4aa8a0', '#1e5a78', '#10284e', '#0a1430'], { gx: 430, glint: '#d0fff0', spread: 170, n: 400 });
      haze(q, 800, 552, 1000, '#80e0d0', 0.35, 0.05);
      vignette(q, 0.6, '#040818'); grain(q);
    }
    g.drawImage(this.voyage, 0, 0);
    for (let i = 0; i < 60; i++) { const y = 560 + ((i * 37) % 330), x = ((i * 211 + t * (20 + (y - 540) * 0.3)) % 1700) - 50; g.fillStyle = `rgba(180,255,240,${0.08 + 0.2 * Math.abs(Math.sin(t + i))})`; g.fillRect(x, y, 30 + (y - 540) * 0.3, 2.5); }
    galleon(g, 1230 - u * 60, 610 + Math.sin(t) * 4, 1.3 + u * 0.2, { t });
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(110,255,210,${0.25 * Math.abs(Math.sin(t * 2 + i))})`; g.fillRect(1000 + ((i * 97) % 420), 625 + ((i * 53) % 120), 50, 3); }
    fogBank(g, t * 3, 590, { a: 0.55, h: 130 });
    const bx = 250 + easeInOut(u) * 620, by = 760 + Math.sin(t * 3) * 6;
    g.save(); g.beginPath(); g.rect(0, 0, W, by - 20); g.clip(); g.translate(bx - 20, by + 40); g.scale(0.75, 0.75); drawPerson(g, LOOKS.ned, { t, pose: 'reach', reachY: 30 + Math.sin(t * 5) * 14 }); g.restore();
    rowboat(g, bx, by + 20, 1.3, '#b8503a');
    line(g, [[bx + 150, by - 40], [bx + 160, by - 190]], '#3a2a2a', 6);
    lamp(g, bx + 160, by - 190, 420 + Math.sin(t * 5) * 20, '#60ffc8', 0.55); icon(g, 'wisp', bx + 160, by - 180, 70);
    for (let i = 0; i < 5; i++) { const k = (t * 0.8 + i / 5) % 1; g.strokeStyle = `rgba(200,255,240,${0.5 * (1 - k)})`; g.lineWidth = 3; g.beginPath(); g.ellipse(bx - 150 - k * 160, by + 26, 30 + k * 60, 5 + k * 6, 0, 0, TAU); g.stroke(); }
    fogBank(g, t * 5, 830, { a: 0.35, h: 120, seed: 9, speed: -30 });
  }

  // ---------- screen-space overlay ----------
  get ui1() { return clamp(Math.min(this.view.w / 1100, this.view.h / 640), 0.72, 1.5) * (this.set.big ? 1.22 : 1); }
  drawOverlay(g) {
    const v = this.view, k = this.ui1;
    this.edges = [];
    // hover and reveal markers
    if (this.free) {
      const spots = this.spots();
      if (this.reveal > 0 || this.set.markers) for (const s of spots) {
        if (s.coin) continue;
        const [x, y] = this.toScreen(s.box[0] + s.box[2] / 2, s.box[1] + Math.min(s.box[3] / 2, s.actor ? 60 : 9999));
        const a = this.reveal > 0 ? Math.min(1, this.reveal * 3) : 0.55, r = (this.reveal > 0 ? 9 : 5) * k * (1 + Math.sin(this.t * 5 + x) * 0.12);
        g.globalAlpha = a; this.markerDot(g, x, y, r, s); g.globalAlpha = 1;
        if (this.reveal > 0) this.tag(g, s.name, x, y + r + 12 * k, 0.85);
      }
      if (this.hover && !this.reveal) { const s = spots.find(q => q.id === this.hover); if (s) { const [x, y] = this.toScreen(...this.anchor(s)); this.markerDot(g, x, y, 8 * k * (1 + Math.sin(this.t * 8) * 0.1), s); } }
      if (this.pannable) for (const s of spots) if (s.exit) {
        const [x, y] = this.toScreen(s.box[0] + s.box[2] / 2, s.box[1] + s.box[3] * 0.6);
        if (x < v.x - 10 || x > v.x + v.w + 10) this.edge(g, s, x < v.x ? -1 : 1, clamp(y, v.y + 90, v.y + v.h - 60));
      }
    }
    // name tags for other pirates
    if (this.peersShown > 0.5) for (const p of this.peers) if (p.room === this.room) {
      const [x, y] = this.toScreen(p.x, p.y - this.heightOf(p) - 6);
      if (p.sayT > 0 && p.words) this.speech(g, p.words, x, y, coatColor(p.look), 0.8, true);
      else if (!this.busy || p.dueling) this.tag(g, p.name, x, y, 0.8, p);
    }
    const l = this.line || this.bubble;
    if (l && !this.ui.dockSpeech) {
      const a = this.actors[l.who];
      let x = v.x + v.w / 2, y = v.y + v.h * 0.3;
      if (a) {
        let top = a.y - this.heightOf(a) - (a.lift || 0);
        // Keep the words above every head they would otherwise cross.
        for (const o of Object.values(this.actors)) {
          if (o === a || o.alpha < 0.5 || Math.abs(o.x - a.x) > (this.dawn ? 700 : this.duel ? 480 : 320)) continue;
          const ot = o.y - this.heightOf(o) + 20;
          if (ot > top - 260 || this.dawn) top = Math.min(top, ot);
        }
        [x, y] = this.toScreen(a.x, top);
      }
      else if (l.side) [x, y] = this.toScreen(...l.side);
      this.speech(g, l.text, x, y, CAST[l.who]?.color || '#fff', 1, !this.line, l.t);
    }
  }
  anchor(s) { return s.actor && !SPOTS[this.room].find(q => q.id === s.id).box ? [s.box[0] + s.box[2] / 2, s.box[1] + 10] : [s.box[0] + s.box[2] / 2, s.box[1] + s.box[3] / 2]; }
  markerDot(g, x, y, r, s) {
    g.save(); g.translate(x, y); g.lineWidth = 2.5; g.strokeStyle = 'rgba(30,15,40,0.9)'; g.fillStyle = s.exit ? '#9ff0d0' : s.actor ? '#ffd0e0' : '#ffe08a';
    g.beginPath();
    if (s.exit) { g.moveTo(-r, -r * 0.2); g.lineTo(0, -r * 1.2); g.lineTo(r, -r * 0.2); g.lineTo(r * 0.45, -r * 0.2); g.lineTo(r * 0.45, r); g.lineTo(-r * 0.45, r); g.lineTo(-r * 0.45, -r * 0.2); g.closePath(); }
    else if (s.actor) { g.ellipse(0, 0, r * 1.25, r, 0, 0, TAU); }
    else { g.moveTo(0, -r * 1.2); g.lineTo(r, 0); g.lineTo(0, r * 1.2); g.lineTo(-r, 0); g.closePath(); }
    g.stroke(); g.fill(); g.restore();
  }
  edge(g, s, dir, y) {
    const v = this.view, list = this.edges;
    let yy = y; for (const e of list) if (e.dir === dir && Math.abs(e.y - yy) < 50) yy = e.y + 52;
    const x = dir < 0 ? v.x + 26 : v.x + v.w - 26;
    list.push({ id: s.id, x, y: yy, dir });
    g.fillStyle = 'rgba(25,15,40,0.75)'; g.beginPath(); g.arc(x, yy, 21, 0, TAU); g.fill(); g.strokeStyle = '#9ff0d0'; g.lineWidth = 2; g.stroke();
    line(g, [[x - dir * 5, yy - 9], [x + dir * 6, yy], [x - dir * 5, yy + 9]], '#9ff0d0', 4);
    g.font = `700 14px "Alegreya Sans", sans-serif`; const w = g.measureText(s.name).width;
    this.tag(g, s.name, dir < 0 ? v.x + w / 2 + 12 : v.x + v.w - w / 2 - 12, yy + 34, 0.8, null, 14);
  }
  tag(g, str, x, y, k = 1, p, px) {
    const size = px || Math.round(17 * this.ui1 * k + 2);
    g.font = `700 ${size}px "Alegreya Sans", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(str).width + (p ? 26 : 14), h = size + 8;
    x = clamp(x, this.view.x + w / 2 + 2, this.view.x + this.view.w - w / 2 - 2);
    g.fillStyle = 'rgba(24,14,36,0.72)'; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, h / 2); g.fill();
    if (p) { g.fillStyle = coatColor(p.look); g.beginPath(); if (p.bot) g.rect(x - w / 2 + 8, y - 4, 8, 8); else g.arc(x - w / 2 + 12, y, 5, 0, TAU); g.fill(); }
    g.fillStyle = '#fff4dc'; g.fillText(str, x + (p ? 7 : 0), y + 1);
  }
  wrap(g, str, max) {
    const words = str.split(' '), lines = []; let cur = '';
    for (const w of words) { const n = cur ? cur + ' ' + w : w; if (cur && g.measureText(n).width > max) { lines.push(cur); cur = w; } else cur = n; }
    if (cur) lines.push(cur);
    // balance two-line and three-line breaks
    if (lines.length > 1) { const target = g.measureText(str).width / lines.length * 1.08; if (target < max) { const out = []; cur = ''; for (const w of words) { const n = cur ? cur + ' ' + w : w; if (cur && g.measureText(n).width > target && out.length < lines.length - 1) { out.push(cur); cur = w; } else cur = n; } out.push(cur); return out; } }
    return lines;
  }
  speech(g, str, x, y, color, k = 1, minor = false, t = 1) {
    const v = this.view, size = Math.round(clamp(28 * this.ui1, 19, 44) * k * (this.speechK || 1)), lh = size * 1.18;
    g.font = `800 ${size}px "Alegreya Sans", "Trebuchet MS", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    const lines = this.wrap(g, str, Math.min(v.w - 36, size * 21)), w = Math.max(...lines.map(l => g.measureText(l).width)), h = lines.length * lh;
    const cx = clamp(x, v.x + w / 2 + 14, v.x + v.w - w / 2 - 14), top = clamp(y - h - 8, v.y + (this.safeTop || 10) + 4, v.y + v.h - h - 10);
    const pop = minor ? 1 : 0.92 + 0.08 * easeOut(Math.min(1, t * 8));
    g.save(); g.translate(cx, top + h / 2); g.scale(pop, pop);
    if (this.set.backdrop || minor) { g.fillStyle = minor ? 'rgba(20,12,30,0.6)' : 'rgba(20,12,30,0.78)'; g.beginPath(); g.roundRect(-w / 2 - 12, -h / 2 - 6, w + 24, h + 12, 12); g.fill(); }
    lines.forEach((l, i) => {
      const ly = -h / 2 + (i + 0.8) * lh;
      g.strokeStyle = 'rgba(22,10,30,0.95)'; g.lineWidth = Math.max(4, size * 0.24); g.strokeText(l, 0, ly);
      g.fillStyle = minor ? css(mix(color, '#ffffff', 0.45)) : color; g.fillText(l, 0, ly);
    });
    g.restore();
  }
  drawCard(g) {
    const c = this.cardT, v = this.view, u = c.t / c.dur, a = Math.min(1, c.t * 4, (c.dur - c.t) * 3), k = clamp(v.w / 1280, 0.5, 1.5);
    const y = v.y + v.h * 0.4;
    g.save(); g.globalAlpha = clamp(a, 0, 1);
    g.fillStyle = lin(g, v.x, 0, v.x + v.w, 0, ['rgba(20,10,30,0)', 'rgba(20,10,30,0.78)', 'rgba(20,10,30,0.78)', 'rgba(20,10,30,0)']); g.fillRect(v.x, y - 80 * k, v.w, 160 * k);
    const w = Math.min(v.w * 0.42, 420 * k) * easeOut(Math.min(1, c.t * 2.5));
    for (const s of [-1, 1]) { rect(g, v.x + v.w / 2 - w, y + s * 74 * k, w * 2, 2, 'rgba(255,214,130,0.8)'); }
    g.translate(v.x + v.w / 2, y); const sc = (1.15 - 0.15 * easeOut(Math.min(1, c.t * 3))) * (1 + u * 0.03); g.scale(sc, sc);
    let size = 68 * Math.max(k, 0.62); g.font = `800 ${size}px Eczar, Georgia, serif`; const tw = g.measureText(c.title).width; if (tw > v.w - 30) size *= (v.w - 30) / tw;
    drawText(g, c.title, 0, -8 * k, size, '#ffd98a', { stroke: '#2a1030', sw: 8 });
    g.font = `700 ${Math.max(15, 25 * k)}px "Alegreya Sans", sans-serif`; g.fillStyle = '#fff4dc'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(c.sub, 0, 44 * Math.max(k, 0.7), v.w - 24);
    g.restore();
  }
}
