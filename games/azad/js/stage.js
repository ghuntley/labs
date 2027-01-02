// Everything drawn in 3D: the hall, the board, the pieces and the people.
import * as THREE from './gfx/three.js';
import { Renderer, QUALITY } from './gfx/renderer.js';
import { loadModels, loadDetail, mesh } from './gfx/models.js';
import { Board, loadBoard, HL } from './gfx/board.js';
import { Pieces } from './gfx/pieces.js';
import { FX, beam, ringMesh } from './gfx/fx.js';
import { buildVenue } from './gfx/venues.js';
import { loadWear } from './gfx/shade.js';
import { loadDecals } from './gfx/decals.js';
import { Actor, loadCast } from './gfx/actors.js';
import { CAST, RIVALS } from './gfx/cast.js';
import { Rig } from './rig.js';
import { T, ON } from './tuning.js';
import * as E from '../core/engine.js';
import { KINDS, CARDS, COLORS, ELEMENTS, FIRE, SIGILS } from '../core/data.js';

export { HL, QUALITY };
const MUTE = { play() {} };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ALT = ['#0072b2', '#d55e00', '#f0e442', '#cc79a7', '#009e73', '#56b4e9', '#e69f00', '#f0f0f0', '#8c6bd8', '#999999'];
const CARD_FX = { rally: ['heal', 0x7fe08a], march: ['spell', 0xffc860], muster: ['spawn', 0xffd890], survey: ['spot', 0x9fe8ff], feint: ['spell', 0xc8a0ff], scorch: ['fire', 0xff6020], bulwark: ['earth', 0xc8b090],
  'e-fire': ['fire', 0xff6020], 'e-water': ['water', 0x3f9fff], 'e-earth': ['earth', 0xb08050], 'e-air': ['air', 0xc0fff4], 'e-life': ['bloom', 0x70ff70] };

export class Stage {
  constructor(canvas, prefs, sound) {
    this.canvas = canvas; this.prefs = prefs; this.sound = sound;
    this.r = new Renderer(canvas, prefs.quality === 'auto' ? null : prefs.quality);
    const q = this.r.q; document.body.dataset.quality = this.r.level;
    this.board = new Board(q); this.fx = new FX(q); this.pieces = new Pieces(this.board, this.fx, q);
    this.marks = new THREE.Group(); this.folk = new THREE.Group();
    this.r.scene.add(this.board.root, this.pieces.root, this.fx.root, this.marks, this.folk);
    this.rig = new Rig(); this.rig.ground = (x, z) => this.ground(x, z);
    this.actors = new Map(); this.venue = null; this.vkey = ''; this.time = 0; this.stop = 0; this.slow = 0; this.fade = 0; this.fadeTo = 0; this.flashA = 0; this.edgeA = 0;
    this.ray = new THREE.Raycaster(); this.focus = V3(); this.colors = COLORS; this.epoch = 0; this.beacons = []; this.loading = 0;
    this.path = []; this.apply();
  }
  async load() {
    this.castReady = loadCast().then(ok => (this.cast = ok));
    await Promise.all([loadModels('pieces.bin'), loadModels('props.bin'), loadModels('clutter.bin'), loadBoard(), loadDetail(), loadWear(), loadDecals()]);
  }
  apply() {
    const p = this.prefs; this.rig.shake = p.shake; this.pieces.flashK = p.flash; ON.bob = p.sway; ON.follow = p.follow;
    const cols = p.palette === 'clear' ? ALT : COLORS;
    if (cols !== this.colors) { this.colors = cols; this.board.setColors(cols); if (this.shown) { this.pieces.clear(); this.pieces.sync(this.shown, { snap: true }); this.board.sync(this.shown, true); } }
  }
  setQuality(level) {
    const l = QUALITY[level] ? level : this.r.auto; if (l === this.r.level) return;
    this.r.setQuality(l); const q = this.r.q; document.body.dataset.quality = l;
    this.board.q = this.pieces.q = q; this.fx.k = q.fx; this.pieces.wrecks.reset(); this.r.grade.uFx.value.set(0, 0, 0, this.fade);
    if (this.venue) this.rebuildVenue(q);
    if (this.shown) { const s = this.shown, ash = this.board.u.uAsh.value; this.pieces.clear(); this.board.set(s); this.board.u.uAsh.value = ash; this.pieces.sync(s, { snap: true }); }
  }
  /** Puts the same hall up again at another quality, without disturbing play. */
  async rebuildVenue(q) {
    const old = this.venue; old.cones.visible = !q.vol;
    const v = await buildVenue(old.id, old.R, q).catch(() => null); if (!v) return;
    if (this.venue !== old || this.r.q !== q) { v.dispose(); return; }
    old.dispose(); this.venue = v; this.vkey = v.id + ':' + v.R + ':' + this.r.level; this.r.scene.add(v.root); this.r.lamps = v.lamps; this.r.shafts = v.shafts; this.rig.inside = v.inside; this.emit();
  }
  resize(w, h) { this.w = w; this.h = h; this.r.resize(w, h, devicePixelRatio || 1); this.rig.aspect = w / h; }
  ground(x, z) { return this.board.g && this.board.root.visible ? this.board.groundAt(x, z) : 0; }
  color(o) { return this.colors[o] || '#ffffff'; }

  // ------------------------------------------------------------ places
  /** Puts up a hall around a board (or an empty floor). */
  async open(venue, s, { R = 12 } = {}) {
    const ep = ++this.epoch;
    this.clearMarks(); this.clearActors(); this.pieces.clear(); this.fx.clear(); this.shown = null; this.me = null; this.seats = [];
    this.rig.cine = null; this.rig.blend = 1; this.dof = 0; this.warm = 0; this.extra = [];
    if (s) { this.board.set(s); this.pieces.sync(s, { snap: true }); this.shown = s; R = this.board.radius; } else this.board.clear();
    const key = venue + ':' + Math.round(R) + ':' + this.r.level;
    if (key !== this.vkey) {
      const v = await buildVenue(venue, Math.round(R), this.r.q);
      if (ep !== this.epoch) { v.dispose(); return false; }
      await this.r.setLook(v.look);
      if (ep !== this.epoch) { v.dispose(); return false; }
      this.venue?.dispose(); this.venue = v; this.vkey = key; this.r.scene.add(v.root); this.r.lamps = v.lamps; this.r.shafts = v.shafts;
    }
    this.r.shadowR = Math.min(30, R + 5);
    const show = !!s && !this.venue.noBoard; this.board.root.visible = this.pieces.root.visible = show;
    if (s) this.board.u.uAsh.value = this.venue.ash ? 1 : 0;
    this.emit(); this.sound.place = venue; this.R = R;
    this.rig.inside = this.venue.inside; this.rig.reset(R, this.venue.roam, 0, this.venue.noBoard ? 4 : R + 2.2, this.venue.ceil);
    return true;
  }
  emit() {
    const list = this.venue ? this.venue.emit.slice() : [];
    if (this.shown && this.board.root.visible) {
      const burning = this.shown.ter.reduce((n, t) => n + (t === FIRE ? 1 : 0), 0), rate = 12 * Math.min(1, 14 / Math.max(1, burning)); // a whole board ablaze shares one budget
      this.shown.ter.forEach((t, c) => { if (t === FIRE) list.push({ kind: 'fire', p: this.board.pos(c), r: 0.7, rate, acc: (c * 0.618) % 1 }); });
    }
    this.fx.setEmitters(list.concat(this.extra || []));
  }
  sync(s, snap = false) {
    const sig = this.board.sig; this.shown = s; this.board.sync(s, snap); this.pieces.sync(s, { snap });
    if (sig !== this.board.sig) this.emit();
  }

  // ------------------------------------------------------------ people
  actor(key, who, o = {}) {
    let a = this.actors.get(key); if (a) return a;
    const drone = who === 'flere' || who === 'flereTrue' || who === 'ship';
    if (!drone && !this.cast) return null;
    a = new Actor(who, { lo: !this.r.q.detail && !o.hero, ...o }); a.key = key; a.role = o.role || who;
    this.folk.add(a.root); this.actors.set(key, a); return a;
  }
  dropActor(key) { const a = this.actors.get(key); if (a) { a.dispose(); this.actors.delete(key); } }
  clearActors() { for (const m of this.stools || []) { m.removeFromParent(); m.material.dispose(); } this.stools = []; for (const a of this.actors.values()) a.dispose(); this.actors.clear(); this.me = null; this.seats = []; }
  lookOf(p, i, ctx = {}) {
    if (p.who === 'gurgeh') return ctx.robe ? 'gurgehRobe' : 'gurgehPlay';
    if (p.who === 'nicosar') return ctx.war ? 'nicosarWar' : 'nicosar';
    if (CAST[p.who] || p.who === 'ship' || p.who === 'flere') return p.who;
    if (/Admiral|Commodore/.test(p.name)) return 'admiral';
    if (/Colonel|General|Marshal/.test(p.name)) return 'colonel';
    if (/Minister|Chancellor|Archbishop|Judge|Justicar/.test(p.name)) return 'minister';
    return RIVALS[i % RIVALS.length];
  }
  /** Stands every player at the edge of the board by their home. */
  seatPlayers(s, me, ctx = {}) {
    const home = s.homes[Math.max(0, me)], hx = this.board.X(home), hz = this.board.Z(home), hl = Math.hypot(hx, hz) || 1, d = this.R + 1.6;
    // stand just off the edge of the mosaic, on the side of one's own home
    let e = d; while (e > 2 && this.board.cellAt((hx / hl) * (e - 1.3), (hz / hl) * (e - 1.3)) < 0) e -= 0.2;
    this.rig.reset(this.R, this.venue.roam, (hx / hl) * e, (hz / hl) * e, this.venue.ceil);
    this.seats = [];
    const cap = this.r.q.people;
    s.pl.forEach((p, i) => {
      if (i !== me && this.seats.filter(Boolean).length >= cap) return;
      { // each player's high stoolseat stands at the rim
        const hx2 = this.board.X(s.homes[i]), hz2 = this.board.Z(s.homes[i]), an = Math.atan2(hz2, hx2) + 1.8 / d, m = mesh('stool', { tint: this.color(i) });
        m.position.set(Math.cos(an) * (d + 0.6), 0, Math.sin(an) * (d + 0.6)); m.rotation.y = Math.atan2(-m.position.x, -m.position.z); m.scale.setScalar(1.25);
        this.folk.add(m); (this.stools ||= []).push(m);
      }
      const a = this.actor('seat' + i, this.lookOf(p, i, ctx), { tint: this.color(i), i, hero: i === me || !!p.who, role: p.who || 'seat' + i });
      if (!a) return;
      const x = this.board.X(s.homes[i]), z = this.board.Z(s.homes[i]), l = Math.hypot(x, z) || 1;
      const at = i === me ? e : d; a.home = { x: (x / l) * at, z: (z / l) * at }; a.place(a.home.x, 0, a.home.z); a.faceTo(0, 0, true); a.seat = i;
      this.seats[i] = a; if (i === me) { a.manual = true; this.me = a; a.idle = 'idle'; }
    });
  }
  byRole(who) { for (const a of this.actors.values()) if (a.role === who) return a; return null; }

  // ------------------------------------------------------------ marks
  clearMarks() { for (const o of [...this.marks.children]) { this.marks.remove(o); o.material.dispose(); } this.beacons = []; }
  mark(list) { // [{c, color, beam}]
    const key = list.map(m => m.c + ':' + m.color + (m.beam ? 'b' : '')).join();
    if (key === this.markKey && this.beacons.length === list.length) return;
    this.clearMarks(); this.markKey = key;
    for (const m of list) {
      if (m.c < 0 || !this.board.g) continue;
      const o = m.beam ? beam(m.color, 0.55, 7, 0.7) : ringMesh(m.color, 0.1); this.board.pos(m.c, o.position); o.position.y += 0.07; o.userData.beam = !!m.beam;
      this.marks.add(o); this.beacons.push(o);
    }
  }

  // ------------------------------------------------------------ picking
  rayAt(x, y) { this.ray.setFromCamera({ x: (x / this.w) * 2 - 1, y: -(y / this.h) * 2 + 1 }, this.r.cam); return this.ray.ray; }
  pick(x, y, touch) {
    if (!this.board.g) return { c: -1, id: 0 };
    const ray = this.rayAt(x, y), c = this.board.pick(ray), v = this.pieces.pick(ray, touch ? T.pickTouchK : 1);
    return { c: v ? v.c : c, id: v ? v.id : 0, ground: c, miss: v ? v.miss : 1 };
  }
  project(c, up = 0) { const p = this.board.pos(c); p.y += up; p.project(this.r.cam); return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h, on: p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1 }; }

  // ------------------------------------------------------------ feel
  kick(a) { this.rig.addTrauma(a); }
  buzz(ms) { if (this.prefs.haptics && navigator.vibrate && this.touched) try { navigator.vibrate(ms); } catch { /* unsupported */ } }
  flash(a, col = 0xffffff) { this.flashA = Math.max(this.flashA, a * this.prefs.flash); this.r.grade.uFlashCol.value.set(col); }
  hitStop(ms) { if (ON.hitStop && this.pieces.speed > 0.5) this.stop = Math.max(this.stop, ms / 1000); }
  at(c, up = 0) { const p = this.board.pos(c); p.y += up; return p; }
  burst(c, col, big = 1) { const p = this.at(c, 0.8); this.fx.glow(p, col, 2.5 * big, 0.35); this.fx.ring(this.at(c), col, 0.3, 2.4 * big, 0.6); if (this.prefs.flash > 0) this.r.flash(this.at(c, 1.5), col, 25 * big * this.prefs.flash, 10, 0.4); }

  /** Plays one batch of events, then settles on view `v`. */
  async play(ev, v, { me = 0, on = () => {}, follow = false } = {}) {
    const ep = this.epoch, P = this.pieces, S = me < 0 ? MUTE : this.sound, before = this.shown, fast = P.speed < 0.5;
    const live = () => ep === this.epoch;
    const ensure = (id, c) => { if (P.map.has(id)) return; const p = E.piece(v, id); if (p) P.ensure({ ...p, c }); };
    const vol = o => (o === me || o === undefined ? 1 : fast ? 0.35 : 0.7);
    const look = c => { if (follow && c >= 0 && c !== undefined) this.rig.focus(this.board.X(c), this.board.Z(c), 0.35); };
    const done = new Set(); let cried = -1, heard = -1;
    const fell = (e, i, how) => {
      const was = P.map.get(e.id), fade = e.how === 'fade';
      if (was && !fade) this.board.scar(was.c, 0.6);
      if (was) { if (fade) this.fx.rise(was.g.position, 0x9fdf80, { n: 20 }); else if (ev[i - 1]?.t !== 'hit' && ev[i - 2]?.t !== 'hit' && cried !== this.time) { cried = this.time; S.play('kill', 0.6 * vol(e.o)); } P.kill(e.id, fade ? 'fade' : how); }
      if (e.o === me || ev.some(x => x.t === 'hit' && x.o === me)) { if (this.venue && !fast && heard !== this.time && Math.random() < 0.5) { heard = this.time; S.play(e.o === me ? 'gasp' : 'cheer', 0.6); } }
      on(e, 'die');
    };
    for (let i = 0; i < ev.length; i++) {
      if (!live()) return;
      const e = ev[i];
      if (done.has(i)) continue;
      switch (e.t) {
        case 'move': {
          ensure(e.id, e.from); if (!e.path.length) break;
          const to = e.path[e.path.length - 1]; look(to);
          const a = this.seats[e.o]; if (a && e.o !== me && !a.remote) this.attend(a, to);
          S.play('move', vol(e.o) * 0.8); await P.move(e.id, e.path); if (!live()) return; S.play('land', vol(e.o) * 0.8);
          // ground claimed in quick succession climbs a scale
          if (e.o === me && before && before.own[to] !== me && v.own[to] === me) { this.streak = this.time - (this.streakAt ?? -99) < T.streakS ? this.streak + 1 : 0; this.streakAt = this.time; S.play('claim', 0.7, this.streak); }
          if (v.crux[to] && before && before.own[to] !== e.o && v.own[to] === e.o) { S.play('crux', vol(e.o)); this.fx.pillar(this.at(to), this.color(e.o), 0.9, 9, 1.2); this.fx.ring(this.at(to), this.color(e.o), 0.5, 4, 0.8); on(e, 'crux'); }
          break;
        }
        case 'hit': {
          ensure(e.id, e.from); ensure(e.d, e.c); look(e.c);
          const a = this.seats[e.o]; if (a && e.o !== me && !a.remote) { this.attend(a, e.from); a.act('point'); }
          const D = P.map.get(e.d), A = P.map.get(e.id), mineHit = e.o === me || D?.o === me;
          if (e.r && e.r[0] && mineHit) S.play('dice', 0.6);
          S.play('swing', vol(e.o));
          await P.strike(e.id, e.d, () => {
            if (!live()) return;
            const col = this.color(e.o), p = this.at(e.c, 0.9), dir = this.at(e.c).sub(this.at(e.from)).normalize(); dir.y = 0.4;
            if (D) P.hurt(e.d, D.val - e.dmg / KINDS[D.k].mor);
            if (A && e.back) P.hurt(e.id, A.val - e.back / KINDS[A.k].mor, e.kill ? 0.3 : 0.7);
            if (e.dmg) this.board.scar(e.c, 0.12);
            this.fx.spark(p, e.dmg ? 0xffd8a0 : 0xa0c0ff, { n: 8 + e.dmg * 5, speed: 4 + e.dmg, dir }); this.fx.glow(p, col, 1.6 + e.dmg * 0.3, 0.25);
            if (this.prefs.flash > 0) this.r.flash(p, col, 18 * this.prefs.flash, 8, 0.3);
            S.play(e.kill ? 'kill' : 'hit', mineHit ? 1 : vol(e.o));
            if (mineHit) { this.hitStop(e.kill ? T.killStopMs : T.hitStopMs); this.kick(e.kill ? T.traumaKill : T.traumaHit * (0.5 + e.dmg / 5)); this.buzz(e.kill ? 60 : 25); if (D?.o === me && e.dmg) this.edgeA = Math.min(0.5, 0.15 + e.dmg * 0.06) * this.prefs.flash; }
            on(e, 'hit');
          }, e.o === me ? T.windupS : T.foeWindupS);
          break;
        }
        case 'die': {
          let how = 'die';
          for (let j = i - 1; j >= 0; j--) { const t = ev[j].t; if (t === 'trap') { how = 'blast'; break; } if (t === 'hit' || t === 'move' || t === 'card') break; }
          const shown = P.map.has(e.id); fell(e, i, how);
          if (shown && how === 'die' && !fast && ev[i + 1]?.t === 'move') await P.wait(T.killBeatS); // let the blow land before the victor steps in
          break;
        }
        case 'fall':
          S.play('fall'); this.kick(T.traumaBig); this.flash(0.25, this.color(e.o)); this.fx.pillar(this.at(e.c), this.color(e.o), 1.6, 16, 1.8, 2); this.fx.ring(this.at(e.c), this.color(e.o), 0.5, 10, 1.4);
          if (ON.slowMo && this.prefs.sway && !fast) this.slow = T.slowMoS; this.buzz(150); on(e, 'fall'); await P.wait(0.5); break;
        case 'turn': {
          const w = P.map.get(e.id); if (w) { const p = E.piece(v, e.id); if (p) P.dress(w, p); }
          S.play('turn', vol(e.o)); this.fx.rise(this.at(e.c), this.color(e.o), { n: 30, r: 0.8 }); this.fx.pillar(this.at(e.c), this.color(e.o), 0.7, 6, 0.9); on(e, 'turn'); await P.wait(0.35); break;
        }
        case 'trap':
          look(e.c); S.play('trap', e.o === me || e.v === me ? 1 : 0.5); this.burst(e.c, 0xff5030, 1.6); this.fx.spark(this.at(e.c, 0.5), 0xff7040, { n: 40, speed: 7 }); this.fx.pillar(this.at(e.c), this.color(e.o), 1.2, 8, 0.8);
          if (e.o === me || e.v === me) { this.kick(T.traumaKill); this.buzz(80); this.flash(0.12, 0xff6040); }
          on(e, 'trap'); await P.wait(ev[i + 1]?.t === 'die' ? T.trapKillS : 0.55); break;
        case 'lay': if (e.c >= 0) { S.play('lay'); this.fx.ring(this.at(e.c), this.color(e.o), 1.6, 0.3, 0.5); } on(e, 'lay'); break;
        case 'clear': S.play('spot'); this.fx.spark(this.at(e.c, 0.4), 0x9fe8ff, { n: 20 }); on(e, 'clear'); break;
        case 'card': {
          const card = CARDS[e.k], [snd, col] = CARD_FX[card.id] || ['spell', 0xffffff];
          S.play('card', vol(e.o)); S.play(snd, vol(e.o)); on(e, 'card');
          const a = this.seats[e.o]; if (a && e.o !== me) a.act('offer');
          if (e.c >= 0) {
            look(e.c); const p = this.at(e.c); this.burst(e.c, col, snd === 'fire' ? 1 : 1.8); this.fx.ring(p, col, 0.5, 3.4, 0.8);
            if (snd === 'fire') { for (const c of this.board.g.within(e.c, 1)) { this.board.scar(c, 0.5); this.fx.blaze(this.at(c)); this.fx.spark(this.at(c, 0.3), 0xff7020, { n: 14, speed: 4, g: -3, life: 0.9, size: 0.3 }); this.fx.puff(this.at(c), 0x302820, { n: 3, size: 1.2 }); } this.kick(0.3); }
            else if (snd === 'water') for (const c of this.board.g.within(e.c, 1)) { this.fx.spark(this.at(c, 0.2), 0x60b0ff, { n: 12, speed: 4, up: 2 }); this.fx.puff(this.at(c), 0xa0c8e0, { n: 2, size: 1.2, a: 0.3 }); }
            else if (snd === 'earth') { for (const c of this.board.g.within(e.c, 1)) this.fx.puff(this.at(c), 0x8a7058, { n: 5, size: 1.2 }); this.fx.shatter(p, [0x6a5040, 0x8a7058, 0x4a3c30], 22, 5, { size: 1.6, spread: 1.6, h: 0.3 }); this.kick(0.45); }
            else if (snd === 'air') this.fx.rise(p, col, { n: 60, r: 2.6, swirl: 7, speed: 2.5, size: 0.16 });
            else { this.fx.rise(p, col, { n: 40, r: card.kind === 'el' || card.id === 'rally' ? 2.4 : 0.8 }); this.fx.pillar(p, col, 0.8, 8, 1); if (card.id === 'survey') this.fx.ring(p, col, 0.5, 7, 1); }
          }
          // whatever the card destroys falls before the board settles
          let fellNow = false;
          for (let j = i + 1; j < ev.length && ev[j].t !== 'card' && ev[j].t !== 'hit' && ev[j].t !== 'trap'; j++) if (ev[j].t === 'die' && ev[j].how !== 'fade') {
            if (!fellNow) { fellNow = true; await P.wait(0.15); if (!live()) return; }
            done.add(j); fell(ev[j], j, snd === 'fire' ? 'burn' : 'die');
          }
          await P.wait(fellNow ? 0.3 : 0.45); if (live()) this.sync(v); break;
        }
        case 'add': { const p = E.piece(v, e.id); if (p && !P.map.has(e.id)) { const w = P.make(p); P.spawn(w); S.play('spawn', vol(e.o) * 0.7); } break; }
        case 'push': await P.push(e.id, e.c); break;
        case 'bloom': { const w = P.map.get(e.id), p = E.piece(v, e.id); if (w && p) { P.dress(w, p); w.grow = 0; } S.play('bloom', vol(e.o)); this.fx.rise(this.at(e.c), ELEMENTS[KINDS[e.k].el].color, { n: 40, r: 0.9 }); this.fx.ring(this.at(e.c), 0x80ff80, 0.3, 3, 0.8); on(e, 'bloom'); if (e.o === me) await P.wait(0.5); break; }
        case 'read': S.play('read'); on(e, 'read'); break;
        case 'guise': { const w = P.map.get(e.id); if (w) this.fx.puff(w.g.position, 0x8090a0, { n: 10 }); S.play('lay'); break; }
        case 'rest': S.play('heal', vol(P.map.get(e.id)?.o) * 0.7); this.fx.rise(this.at(e.c), 0x80e0a0, { n: 16 }); break;
        case 'merge': case 'split': { for (const id of e.gone || []) { const w = P.map.get(id); if (w) P.push(id, e.c); } S.play('spell', vol(e.o)); this.burst(e.c, this.color(e.o), 1.3); await P.wait(0.4); if (!live()) return; this.sync(v); const w = P.map.get(e.id); if (w) w.grow = 0; on(e, e.t); break; }
        case 'spot': S.play('spot'); this.fx.ring(this.at(e.c), 0xffffff, 0.3, 2.5, 0.6); on(e, 'spot'); break;
        case 'drain': P.hurt(e.id); this.fx.rise(this.at(e.c), 0x60b0ff, { n: 8 }); break;
        case 'pact': S.play('pact'); on(e, 'pact'); break;
        case 'betray': case 'dissolve': S.play('betray'); on(e, e.t); break;
        case 'out': S.play('fall', 0.6); on(e, 'out'); break;
        default: on(e, e.t);
      }
    }
    if (live()) this.sync(v);
  }
  /** A rival walks over to where they are playing. */
  attend(a, c) {
    const x = this.board.X(c), z = this.board.Z(c), dx = a.pos.x - x, dz = a.pos.z - z, d = Math.hypot(dx, dz) || 1;
    if (d > 7) { const k = Math.min(d - 4, 9); a.go(a.pos.x - (dx / d) * k, a.pos.z - (dz / d) * k, 3.2); } else a.faceTo(x, z);
  }

  // ------------------------------------------------------------ frame
  fadeOut(s = 0.25) { this.fadeTo = 1; this.fadeRate = 1 / s; return new Promise(r => { this.fadeDone?.(); this.fadeDone = r; setTimeout(() => { if (this.fadeDone === r) { this.fade = 1; this.fadeDone = null; r(); } }, s * 1000 + 400); }); }
  fadeIn(s = 0.4) { this.fadeTo = 0; this.fadeRate = 1 / s; }

  update(dt, inp) {
    this.time += dt;
    let k = 1;
    if (this.stop > 0) { this.stop -= dt; k = 0.05; } else if (this.slow > 0) { this.slow -= dt; k = T.slowMo + (1 - T.slowMo) * Math.max(0, 1 - this.slow / T.slowMoS) ** 2; }
    const g = dt * k, rig = this.rig;
    if (this.director) this.director(dt);
    const o = rig.update(dt, inp), cam = this.r.cam;
    cam.position.set(o.x, o.y, o.z); cam.up.set(0, 1, 0); cam.lookAt(o.tx, o.ty, o.tz); if (o.roll) cam.rotateZ(o.roll);
    if (Math.abs(cam.fov - o.fov) > 0.01) { cam.fov = o.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    if (this.me) {
      const a = this.me; a.pos.set(rig.x, rig.y, rig.z); a.vel.set(rig.vx, 0, rig.vz);
      if (Math.hypot(rig.vx, rig.vz) > 0.5) a.want = Math.atan2(rig.vx, rig.vz);
      a.root.visible = !(rig.mode === 'walk' && rig.first) || !!rig.cine;
    }
    for (const a of this.actors.values()) {
      if (a.talking && this.sound.voices.speaking) a.talk(true, this.sound.voices.mouth());
      // keep the lens clear of bystanders
      if (a !== this.me) a.root.visible = !a.hidden && Math.hypot(a.pos.x - o.x, a.pos.z - o.z) + Math.max(0, o.y - a.pos.y - 2) > 0.9;
      a.update(dt, a === this.me ? null : (x, z) => this.ground(x, z));
    }
    for (const b of this.beacons) { if (b.userData.beam) { b.material.uniforms.uT.value = this.time; b.material.uniforms.uA.value = 0.55 + 0.25 * Math.sin(this.time * 3); } else b.scale.setScalar(0.95 + Math.sin(this.time * 5) * 0.08); }
    this.board.update(g); this.pieces.update(g);
    const wr = this.pieces.wrecks.live.length, fell = this.pieces.fallen; if (wr !== this.wr || fell !== this.fell) { this.wr = wr; this.fell = fell; this.canvas.dataset.wrecks = wr; this.canvas.dataset.fallen = fell; } this.fx.update(this.stop > 0 ? dt * 0.5 : g, cam, this.r.h);
    if (this.venue) for (const f of this.venue.tick) f(this.time);
    // grade
    const st = (this.fadeRate || 3) * dt; this.fade = this.fade < this.fadeTo ? Math.min(this.fadeTo, this.fade + st) : Math.max(this.fadeTo, this.fade - st);
    if (this.fadeDone && this.fade >= 1) { const f = this.fadeDone; this.fadeDone = null; f(); }
    this.flashA = Math.max(0, this.flashA - dt * 1.5); this.edgeA = Math.max(0, this.edgeA - dt * 1.2);
    const G = this.r.grade; G.uFx.value.set(0, this.edgeA, this.flashA, this.fade);
    if (this.dof) G.uDof.value.set(Math.hypot(o.x - o.tx, o.y - o.ty, o.z - o.tz), this.dof, 0);
    // in play only the hall beyond the far side of the board softens
    else G.uDof.value.set(10, T.dofFar, Math.hypot(o.x, o.y, o.z) + (this.R || 12) * 0.9); G.uShift.value.w = this.warm || 0;
  }
  render(dt) { const o = this.rig.cam; this.focus.set(o.tx, 0, o.tz); this.r.render(dt, this.focus); }
}
export { SIGILS, V3 };
