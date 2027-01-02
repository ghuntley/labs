// Live audio: owns the session and maps game events to sounds.
import { audioSession } from '../../audio-session.js';
import { Synth } from './synth.js';

const CUES = { flash: 'glitch', freeze: 'glitch', vanish: 'cloak', burst: 'boom', emp: 'boom', jolt: 'crash', crash: 'crash', strike: 'dash', hurt: 'hurt', alarm: 'alarm', laser: 'laser', fold: 'jackout', whiteout: 'surge', void: 'jackout', jarre: 'glitch', amps: 'cloak', stars: 'surge', screen: 'glitch', crabdrop: 'crash', shatter: 'shatter', duelend: 'kill' };
export const CAPTIONS = { ring: 'A phone rings', gunshot: 'Gunshot', shotgun: 'Shotgun blast', blades: 'Blades slide out', bolts: 'Bolts slide back', buzzer: 'Door buzzer', bell: 'A bell tolls', crash: 'Crash', boom: 'Explosion', shatter: 'Glass shatters', alarm: 'Alarm', arrow: 'Arrow loosed', splash: 'Splash', truname: 'Three pure notes', slap: 'Slap', crunch: 'Crunch', crack: 'Crack', hangup: 'Line goes dead', fletcher: 'Dart fired', flip: 'Simstim switch' };

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.syn = null; this.mood = null; this.amb = null; this.last = {}; this.stepT = 0;
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (ctx, out) => { this.syn = new Synth(ctx, out); this.apply(); this.syn.setMood(this.mood); this.syn.setAmb(this.amb); } });
  }
  apply() { this.session.mute(this.prefs.muted); if (!this.syn) return; this.syn.music.gain.value = this.prefs.music * 0.8; this.syn.sfx.gain.value = this.prefs.sfx * 0.9; this.syn.amb.gain.value = this.prefs.sfx * 0.6; }
  setMood(m) { this.mood = m; this.syn?.setMood(m); }
  setAmb(a) { this.amb = a; this.syn?.setAmb(a); }
  play(n, o) {
    if (!this.syn || this.prefs.muted) return; const t = this.syn.c.currentTime;
    if (t - (this.last[n] ?? -1) < (n === 'deny' ? 0.25 : 0.04)) return; this.last[n] = t;
    try { this.syn.fx(n, o); } catch { /* audio is optional */ }
  }
  update(dt, g, level = 0.6) {
    if (!this.syn) return; this.syn.level += (level - this.syn.level) * Math.min(1, dt * 2);
    this.syn.schedule(this.syn.c.currentTime + 0.25);
    if (g && g.mode === 'play' && g.p.speed > 1 && !g.L.zeroG) { this.stepT -= dt * g.p.speed; if (this.stepT <= 0) { this.stepT = 1.5; this.play('step'); } }
  }
  event(e) {
    const P = (n, o) => this.play(n, o);
    switch (e.type) {
      case 'say': if (!e.voiced) P('next'); break; case 'chose': P('use'); break; case 'use': P('use'); break; case 'note': if (!e.look) P('note'); break;
      case 'deny': P('deny'); break; case 'goalDone': if (e.pts) P('done'); break; case 'gathered': P('good'); break;
      case 'swing': case 'foeSwing': P('swing'); break; case 'hit': P('hit', { v: e.heavy ? 1.2 : 0.8 }); break; case 'kill': P('kill'); break;
      case 'hurt': P('hurt'); break; case 'dash': P('dash'); break; case 'shoot': P('shoot'); break; case 'foeShot': P(e.f.d.beam ? 'laser' : 'gunshot', { v: 0.5 }); break;
      case 'wind': P('wind', { d: e.f.d.wind }); break; case 'perfect': P('perfect'); break; case 'cloak': P('cloak', { on: e.on }); break; case 'noticed': P('noticed'); break;
      case 'fail': P('fail'); break; case 'chapterEnd': P('chapter'); break; case 'run': P('jack'); break; case 'runEnd': P('jackout'); break;
      case 'taskEv': if (e.e.type !== 'done') P(e.e.type, { i: e.e.i }); break;
      case 'runEv': this.runEvent(e.e); break;
      case 'fx':
        if (e.name === 'sfx') P(e.v); else if (e.name === 'optic') P('optic');
        else if (e.name === 'hush') this.syn?.duckFor(2.5, 0.05);
        else if (e.name === 'dub') this.setMood('dub'); else if (e.name === 'jazz') this.setMood('jazz');
        else if (CUES[e.name] && e.v !== 0 && e.v !== 'off') P(CUES[e.name]);
        break;
    }
  }
  runEvent(e) {
    const m = { fire: 'fire', foeFire: 'foefire', bit: 'bit', gate: 'gate', miss: 'miss', kill: 'boom', breach: 'boom', hurt: 'hurt', bump: 'hit', boost: 'boost', near: 'near', dodge: 'near', roll: 'dash', deny: 'deny', fury: 'surge', finish: 'done' }[e.type];
    if (m) this.play(m, { i: e.combo || 0, v: e.type === 'kill' ? 0.6 : 1 });
  }
}
