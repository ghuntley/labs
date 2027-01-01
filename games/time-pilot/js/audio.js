// Maps game events to sound and keeps the score in step with play.
import { audioSession } from '../../audio-session.js';
import { Synth } from './synth.js';
import { Sequencer } from './music.js';
import { KIND, SHOTS } from './eras.js';

// Shared by live play and offline trailer rendering.
export function soundFor(e, game, st) {
  const pan = e.x !== undefined ? Math.max(-0.8, Math.min(0.8, (e.x - game.p.x) / 500)) : 0;
  const near = e.x === undefined || Math.hypot(e.x - game.p.x, e.y - game.p.y) < 800;
  switch (e.type) {
    case 'shoot': return ['shoot', { hot: e.hot }];
    case 'hit': return e.k === 9 || e.k === KIND.heavy || e.k === KIND.ace || e.k === KIND.rock ? ['hit', { pan, heavy: e.k === 9 }] : null;
    case 'kill':
      if (e.quiet || !near) return null;
      if (e.k === KIND.heavy) return ['bigBoom', { pan }];
      st.chain = game.time - (st.chainT ?? -9) < 1.2 ? (st.chain || 0) + 1 : 0; st.chainT = game.time;
      return ['boom', { pan, chain: st.chain }];
    case 'pop': return e.quiet || !near ? null : [e.k >= 10 ? 'pop' : 'boom', { pan }];
    case 'burst': return near ? ['boom', { pan }] : null;
    case 'squadron': return ['squadron', {}];
    case 'rescue': return e.mine ? ['rescue', { chain: e.k }] : null;
    case 'save': return ['rescue', { chain: 5 }];
    case 'roll': return ['roll', {}];
    case 'refuse': return ['refuse', {}];
    case 'graze': return ['graze', {}];
    case 'death': return ['death', {}];
    case 'peerDown': return near ? ['bigBoom', { pan }] : null;
    case 'shieldBreak': return ['shield', {}];
    case 'respawn': return ['respawn', {}];
    case 'overWarn': return ['overWarn', {}];
    case 'extraLife': return ['extraLife', {}];
    case 'charge': return ['charge', { pan }];
    case 'fire': return ['bossFire', { pan }];
    case 'enrage': return ['bigBoom', {}];
    case 'bossDown': return ['bossDown', {}];
    case 'link': return ['link', {}];
    case 'joined': return ['join', {}];
    case 'gameOver': return ['gameOver', {}];
    case 'phase':
      if (e.k === 2) return ['alarm', {}];
      if (e.k === 5) return ['warp', {}];
      if (e.k === 0 && e.v > 0 && game.time > 1) return ['arrive', {}];
      return null;
  }
  return null;
}

export function songFor(game) {
  const w = game.world;
  if (game.over) return [null, 0];
  switch (w.phase) {
    case 'warning': return [null, 0];
    case 'boss': return ['boss', 2];
    case 'clear': case 'warp': return [null, 0];
    case 'intro': return ['e' + (w.stage % 5), 1];
    default: return ['e' + (w.stage % 5), w.kills / w.quota > 0.3 || game.p.over > 0 ? 2 : 1];
  }
}

// Watches for newly fired hostile ordnance.
export function hostileSounds(game, out) {
  for (const s of game.world.shots) {
    if (s.heard) continue;
    s.heard = true;
    if (Math.hypot(s.x - game.p.x, s.y - game.p.y) > 600) continue;
    const id = SHOTS[s.k].id, pan = Math.max(-0.8, Math.min(0.8, (s.x - game.p.x) / 500));
    if (id === 'missile') out('missile', { pan }); else if (id !== 'bomb') out('enemyShot', { pan });
  }
}

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.st = {}; this.want = ['title', 1];
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (ctx, out) => this.connect(ctx, out) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    this.synth = new Synth(ctx, out);
    this.seq = new Sequencer(this.synth);
    // engine hum
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o2.type = 'sawtooth'; o.frequency.value = 55; o2.frequency.value = 55.7;
    f.type = 'lowpass'; f.frequency.value = 220; g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g); g.connect(this.synth.sfx); o.start(); o2.start();
    this.engine = { o, o2, f, g };
    this.apply();
    this.timer = setInterval(() => { if (this.prefs.music > 0 && !this.prefs.muted) this.seq.pump(); }, 30);
    this.seq.set(...this.want);
  }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.synth) return;
    const t = this.ctx.currentTime, p = this.prefs;
    this.synth.sfx.gain.setTargetAtTime(p.sfx, t, 0.02);
    this.synth.sfxVerb.gain.setTargetAtTime(0.25 * p.sfx, t, 0.02);
    this.synth.music.gain.setTargetAtTime(p.music * 1.5, t, 0.05);
    this.synth.musVerb.gain.setTargetAtTime(0.6 * p.music, t, 0.05);
  }
  play(name, o) { if (this.synth && !this.prefs.muted && this.prefs.sfx > 0 && this.ctx.state === 'running') this.synth.play(name, this.ctx.currentTime + (o?.delay || 0), o); }
  music(song, level = 2) { this.want = [song, level]; this.seq?.set(song, level); }
  event(e, game) {
    const r = soundFor(e, game, this.st);
    if (r) this.play(r[0], r[1]);
    if (e.type === 'bossDown') this.play('clear', { delay: 2.6 });
  }
  update(game, active) {
    if (!this.synth) return;
    const on = active && game?.p.alive;
    const t = this.ctx.currentTime, E = this.engine;
    const k = on ? (game.p.speed - 215) / 200 + Math.abs(game.p.bank) * 0.3 : 0;
    E.g.gain.setTargetAtTime(on ? 0.05 : 0, t, 0.1);
    if (on) { E.o.frequency.setTargetAtTime(55 + k * 30, t, 0.1); E.o2.frequency.setTargetAtTime(55.7 + k * 30, t, 0.1); E.f.frequency.setTargetAtTime(220 + k * 400, t, 0.1); }
    if (active && game) {
      hostileSounds(game, (n, o) => this.play(n, o));
      this.music(...songFor(game));
    }
  }
}
