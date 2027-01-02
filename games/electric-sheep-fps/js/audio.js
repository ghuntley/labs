// Live audio: owns the session and maps game events to sounds.
import { audioSession } from '../../audio-session.js';
import { Synth } from './synth.js';
import { wrap } from '../core/util.js';

export const CAPTIONS = { radio: 'Radio static', chime: 'A gentle chime', panel: 'A small panel clicks open', tvon: 'Television comes on', tvoff: 'Television clicks off', rock: 'A stone strikes', faintv: 'A television, far off', alarm: 'Alarm', hangup: 'The line goes dead', knock: 'Knocking at the door', zap: 'Electrical crackle', powerdown: 'Power dies away', ring: 'Vidphone ringing', murmur: 'Murmuring voices', clatter: 'Something clatters to the floor', laser: 'Laser fire', door: 'A door opens', caw: 'A crow calls' };

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.syn = null; this.mood = null; this.amb = null; this.last = {};
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (ctx, out) => { this.syn = new Synth(ctx, out); this.apply(); this.syn.setMood(this.mood); this.syn.setAmb(this.amb); this.onReady?.(); } });
  }
  apply() { this.session.mute(this.prefs.muted); if (!this.syn) return; this.syn.music.gain.value = this.prefs.music * 0.7; this.syn.sfx.gain.value = this.prefs.sfx * 0.8; this.syn.amb.gain.value = this.prefs.sfx * 0.6; }
  setMood(m) { this.mood = m; this.syn?.setMood(m); }
  setAmb(a) { this.amb = a; this.syn?.setAmb(a); }
  play(n, o) {
    if (!this.syn || this.prefs.muted) return; const t = this.syn.c.currentTime;
    if (t - (this.last[n] ?? -1) < (n === 'hit' || n === 'impact' || n === 'bolt' ? 0.06 : n === 'wind' ? 0.15 : 0.03)) return; this.last[n] = t;
    try { this.syn.fx(n, o); } catch { /* audio is optional */ }
  }
  update(dt, level = 0.6) {
    if (!this.syn) return; this.syn.level += (level - this.syn.level) * Math.min(1, dt * 2);
    this.syn.schedule(this.syn.c.currentTime + 0.25);
  }
  // Loudness and side of something happening at x,z.
  at(sim, x, z, k = 1) { const p = sim.p, d = Math.hypot(x - p.x, z - p.z), a = wrap(Math.atan2(x - p.x, z - p.z) - p.yaw); return { v: k * Math.max(0.15, 1 - d / 45), pan: -Math.sin(a) * 0.8 }; }
  sim(e, sim) { const c = cue(e, sim, this); if (c) this.play(c[0], c[1]); }
}

// The sound for a simulation event.
export function cue(e, sim, S = Sound.prototype) {
  const at = (o, k) => S.at(sim, o.x, o.z, k);
  switch (e.t) {
    case 'fire': return [e.id];
    case 'hit': return e.by === 'me' ? [e.head ? 'head' : 'hit'] : null;
    case 'kill': { const d = e.f.d; if (d.fly || d.armor) return ['boom', at(e.f, d.fly ? 0.7 : 1)]; if (d.model || d.shade) return ['puff', { i: e.streak }]; return e.by === 'me' ? ['kill', { i: e.streak }] : ['thud', at(e.f)]; }
    case 'hurt': return ['hurt'];
    case 'wind': return e.f.d.soft ? null : ['wind', { ...at(e.f), d: e.f.wind }];
    case 'shoot': return e.b.stone ? ['swing', at(e.f)] : ['bolt', at(e.f, 0.8)];
    case 'impact': return [e.stone ? 'thud' : 'impact', at(e, 0.7)];
    case 'pop': case 'burst': return ['good', { v: 0.5 }];
    case 'allyfire': return ['laser', at(e.a, 0.35)];
    case 'peerfire': return ['laser', at(e, 0.35)];
    case 'swing': return ['swing', at(e.f)];
    case 'melee': return ['swing'];
    case 'slam': return ['boom', at(e.f, 0.8)];
    case 'charge': case 'phase': case 'summon': return ['roar', at(e.f)];
    case 'blink': return ['blink', at(e)];
    case 'stasis': return ['stasis'];
    case 'peerstasis': return ['stasis', { v: 0.5 }];
    case 'reload': return ['reload', { d: e.sec }];
    case 'swap': return ['swap'];
    case 'kit': return e.kit !== 'none' ? ['swap'] : null;
    case 'empty': return ['empty'];
    case 'dash': return ['dash'];
    case 'jump': return ['jump'];
    case 'land': return ['land', { v: Math.min(1, e.v / 6) }];
    case 'step': return ['step', { soft: !!sim.L.terrain, v: sim.p.sprint ? 1.3 : 1 }];
    case 'pickup': return ['heal'];
    case 'down': return ['fail'];
  }
  return null;
}
