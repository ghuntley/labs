// Maps simulation events to sounds and drives the music.
import { T } from './tuning.js';
import { Synth } from './synth.js';
import { Music } from './music.js';
import { trainSignal, VEHICLES, itemX } from './course.js';

export class Sound {
  constructor() {
    this.synth = null;
    this.vol = { music: 0.7, sfx: 0.9 };
    this.last = {};
    this.gulps = 0; this.gulpAt = -9;
    this.rails = new Map();
    this.song = 0; this.level = 0;
    this.caption = null;
  }
  attach(ctx, out, { manual = false, rand } = {}) {
    this.ctx = ctx;
    this.synth = new Synth(ctx, out, rand);
    this.music = new Music(this.synth);
    this.music.level = this.level;
    this.applyVolume();
    this.music.start(this.song);
    if (this.muffled) this.music.muffle(true);
    if (!manual) this.timer = setInterval(() => { if (ctx.state === 'running') this.music.pump(); }, 40);
  }
  applyVolume() {
    if (!this.synth) return;
    this.synth.music.gain.value = this.vol.music * 0.9;
    this.synth.sfx.gain.value = this.vol.sfx * 0.9;
  }
  setVolume(music, sfx) { this.vol.music = music; this.vol.sfx = sfx; this.applyVolume(); }
  muffle(on) { this.muffled = on; this.music?.muffle(on); }
  get root() { return (this.music?.root ?? 60) + 12; }

  play(name, o = {}, gap = 0.03) {
    if (!this.synth) return;
    const now = this.synth.now;
    if (now - (this.last[name] ?? -9) < gap) return;
    this.last[name] = now;
    try { this.synth.play(name, o); } catch { /* never let audio break play */ }
  }
  say(text) { this.caption?.(text); }

  reset() { this.rails.clear(); this.gulps = 0; this.heartAt = 0; this.warned = false; }

  event(e, me) {
    const mine = e.frog === me;
    if (!mine) {
      // Nearby rivals are audible but quiet.
      if (!e.frog || Math.abs(e.frog.y - me.y) > 6) return;
      const pan = Math.max(-0.8, Math.min(0.8, (e.frog.x - me.x) / 6));
      if (e.type === 'jump' && e.kind === 'hop') this.play('hop', { v: 0.18, pan }, 0.12);
      else if (e.type === 'die' && (e.cause === 'water' || e.cause === 'swept')) this.play('splash', { big: false, v: 0.5 }, 0.3);
      else if (e.type === 'die') this.play('honk', { v: 0.5, pan }, 0.4);
      return;
    }
    const root = this.root;
    switch (e.type) {
      case 'jump':
        if (e.kind === 'hop') this.play('hop');
        else if (e.kind === 'leap') this.play('leap', { tiles: e.tiles });
        else if (e.kind === 'leapfrog') this.play('leap', { tiles: 3 });
        break;
      case 'land': this.play('land', { surface: e.surface, big: e.kind !== 'hop' }); break;
      case 'charge': this.play('charge'); break;
      case 'charged': this.play('charged', { tiles: e.tiles }); break;
      case 'refuse': this.play('refuse', {}, 0.12); break;
      case 'nospring': this.play('nospring', {}, 0.25); break;
      case 'spring': this.play('spring', {}, 0.2); break;
      case 'tongue': this.play('tongue'); break;
      case 'whiff': this.play('whiff', {}, 0.1); break;
      case 'grab': this.play('grab'); break;
      case 'flail': this.play('splash', { big: false }); break;
      case 'rescued': this.play('croak', { pitch: 1.3 }); break;
      case 'bonk': this.play('bonk'); break;
      case 'mult': this.play('mult', { m: e.mult, root: root - 12 }); break;
      case 'power': this.play('power', { kind: e.kind }); break;
      case 'aim': case 'steer': this.play('tick', {}, 0.05); break;
      case 'frenzyend': this.play('back'); break;
      case 'frenzywarn': this.play('warnTick'); this.say('Frenzy ending'); break;
      case 'pop': this.play('pop'); break;
      case 'gate': this.play('gate', { root: root - 12 }); break;
      case 'respawn': this.play('respawn'); break;
      case 'leapfrogged': this.play('croak', { pitch: 0.8, v: 0.7 }); break;
      case 'die':
        if (e.cause === 'car') { this.play('splat'); this.play('honk', { big: e.item?.tall }); }
        else if (e.cause === 'train') this.play('trainHit');
        else if (e.cause === 'heron') { this.play('squawk'); this.play('splat'); }
        else this.play('splash', { big: true });
        break;
      case 'score': {
        const now = this.synth?.now ?? 0;
        if (e.kind === 'fly') {
          this.gulps = now - this.gulpAt < 1.6 ? Math.min(9, this.gulps + 1) : 0;
          this.gulpAt = now;
          this.play('gulp', { n: this.gulps, root });
        } else if (e.kind === 'gold') this.play('gold', { root: root - 12 });
        else if (e.kind === 'near' || e.kind === 'close') {
          const pan = -(e.dir || 0) * 0.5;
          this.play('near', { close: e.kind === 'close', pan });
          if (e.item && e.item.kind !== 'train') this.play('honk', { pan: -pan, big: VEHICLES[e.item.kind]?.tall }, 0.5);
          this.play('stunt', { n: Math.min(6, e.chain), root }, 0.1);
        } else if (e.kind === 'leapfrog') this.play('leapfrog', { root });
        else if (e.kind === 'bowl') this.play('bowl', {}, 0.08);
        else this.play('stunt', { n: Math.min(6, e.chain), root }, 0.08);
        break;
      }
    }
  }

  // Per-frame ambience: crossing bells, horns, passing traffic, danger pulse.
  update(rally, dt) {
    const me = rally.player, t = rally.world.t, c = rally.course;
    const row = Math.round(me.y);
    this.song = c.row(row + 2).biome;
    const gap = me.useHeron ? me.y - me.heron : 99;
    this.level = me.frenzy > 0 ? 3 : me.mult >= 3 || gap < T.heronWarnTiles || this.racing ? 2 : 1;
    if (this.music) { this.music.setSong(this.song); this.music.level = this.level; }
    if (!me.alive) return;

    this.scan = (this.scan ?? 0) - dt;
    if (gap < T.heronWarnTiles && me.heronDelay <= 0) {
      if (!this.warned) { this.warned = true; this.play('squawk', { v: 0.6 }); this.say('Heron closing in behind you'); }
      this.heartAt = (this.heartAt ?? 0) - dt;
      if (this.heartAt <= 0) { this.play('heart'); this.heartAt = 0.45 + gap * 0.12; }
    } else if (gap > T.heronWarnTiles + 1.5) this.warned = false;

    if (this.scan > 0) return;
    this.scan = 0.1;
    for (let r = Math.max(0, row - 2); r <= row + 9; r++) {
      const lane = c.row(r);
      if (lane.type === 'rail') {
        const sig = trainSignal(lane, t);
        const st = this.rails.get(r) ?? { sig: 0, bell: 0 };
        const v = Math.max(0.25, 1 - Math.abs(r - row) / 10);
        if (sig > 0 && sig <= 1) {
          if (st.sig === 0) { this.say(`Crossing bell, train from the ${lane.dir > 0 ? 'left' : 'right'}`); }
          if (t >= st.bell) { this.play('bellXing', { v }, 0.2); st.bell = t + 0.4; }
          if (sig > 0.55 && st.sig <= 0.55) { this.play('horn', { v, pan: -lane.dir * 0.6 }, 0.8); this.say('Train horn'); }
        }
        if (sig === 2 && st.sig !== 2 && st.sig !== 0) this.play('rumble', { v }, 0.8);
        st.sig = sig;
        this.rails.set(r, st);
      } else if (lane.type === 'road' && Math.abs(r - row) <= 2 && lane.speed > 3) {
        for (const it of lane.items) {
          const dx = (itemX(lane, it, t) - me.x) * lane.dir;
          if (dx > -lane.speed * 0.25 && dx < -lane.speed * 0.25 + lane.speed * 0.1) this.play('pass', { v: Math.min(1, lane.speed / 6), pan: -lane.dir * 0.4 }, 0.35);
        }
      }
    }
    if (this.rails.size > 12) for (const r of this.rails.keys()) if (r < row - 4) this.rails.delete(r);
  }
  idle(song = 0) {
    this.song = song; this.level = 1;
    if (this.music) { this.music.setSong(song); this.music.level = 1; }
  }
}
