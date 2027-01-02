// Maps game events to sound and keeps the score running.
import { audioSession } from '../../audio-session.js';
import { makeSynth } from './synth.js';
import { T } from './tuning.js';
import { STYLES, BIOMES } from './themes.js';

const FX = { growl: ['growl', 'A low growl, far off'], roar: ['roar', 'Something roars'], quake: ['quake', 'The ground shudders'], shift: ['shift', 'Walls grinding, shifting'], thunder: ['thunder', 'Thunder'],
  lightsout: ['power', 'The lights die'], lightson: ['power', 'Power returns'], sos: ['sos', 'Knocking in the walls: · · · — — — · · ·'], door: ['door', 'A door slams'], doors: ['door', 'Doors slam one after another'],
  phone: ['phone', 'A telephone rings'], static: ['static', 'Radio static'], whisper: ['whisper', 'Whispering'], heart: ['heart', 'A heartbeat'], chime: ['chime', 'A chime'], burn: ['fire', 'Flames catch'], red: ['wave'], white: ['chime'], creak: ['creak', 'Hinges creak'], knock: ['knock', 'Knocking'], shot: ['shot', 'A gunshot'], black: ['shift'], coin: ['coin', 'A coin rings on stone'], glass: ['glass', 'Glass shatters'], dropflare: ['falling', 'The light falls without a sound of landing'] };
const WORK = { haul: 'haul', knock: 'knock', burn: 'burn', climb: 'climb', crank: 'crank', tune: 'tune', dig: 'dig', breathe: 'dodge', pump: 'haul', cut: 'swipe' };
const ACT = { slam: 'slam', pull: 'slam', wave: 'shockwave', shoot: 'shot', cast: 'bolt', rain: 'bolt', volley: 'bolt', cross: 'bolt', blink: 'blink' };
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];

// Returns [sound, volume, pitch, extra, caption, delay, pan] cues for one event.
export function cuesFor(e, g) {
  const near = f => (f && g ? Math.max(0.15, 1 - Math.hypot(f.x - g.p.x, f.z - g.p.z) / 30) : 1);
  switch (e.type) {
    case 'swing': return [['swing', e.n > 2 ? 1.2 : 0.8, e.n > 2 ? 0.7 : 1 + e.n * 0.1]];
    case 'hit': return e.ally ? [['hit', 0.25]] : [[e.riposte ? 'riposte' : e.weak ? 'clank' : e.heavy ? 'heavy' : 'hit', 0.9]];
    case 'kill': return [[e.f.D.boss ? 'roar' : 'kill', 1]];
    case 'dodge': return [['dodge', 1]];
    case 'perfect': return [['perfect', 1]];
    case 'flash': return [['flash', 1]];
    case 'call': return [['call', 1, 1, e.far, e.far > 17 ? 'Your voice comes back as an echo' : 'Your call dies without an echo']];
    case 'flare': return [['flare', 1]];
    case 'hurt': return [['hurt', 1]];
    case 'down': return [['down', 1]];
    case 'respawn': case 'ward': case 'beacon': return [['chime', 1]];
    case 'wind': return [[e.f.mode === 'pull' ? 'pull' : 'wind', 0.8 * near(e.f), e.f.D.boss || e.f.D.armor ? 0.6 : 1]];
    case 'foeAct': return [[ACT[e.f.mode] || 'swipe', near(e.f)]];
    case 'blink': return [['blink', near(e)]];
    case 'hazard': return [['crack', 0.8, 1, 0, 'The floor cracks underfoot']];
    case 'tape': return [[e.laser ? 'laser' : 'tape', 1]];
    case 'measured': return [[e.step.laser ? 'laser' : 'measured', 1]];
    case 'workStart': return [['lift', 0.7]];
    case 'pulse': return [['pulse', 0.7, e.step.kind === 'knock' ? 1.5 : 1]];
    case 'beat': return e.grade === 'miss' ? [[WORK[e.step.kind] || 'knock', 0.4, 0.8], ['miss', 0.8]] : [[WORK[e.step.kind] || 'knock', 1], ['good', e.grade === 'perfect' ? 1 : 0.5, SCALE[Math.min(SCALE.length - 1, e.n)]]];
    case 'frameStart': return [['focus', 1]];
    case 'photo': return [['shutter', 1]];
    case 'staged': return [['staged', 0.8]];
    case 'follow': return e.carry ? [['lift', 1]] : [];
    case 'seekPulse': {
      const k = Math.max(0, Math.min(1, 1 - (e.d - T.seekNearM) / T.seekFarM)), a = Math.atan2(e.o.x - g.p.x, e.o.z - g.p.z) - (g.viewYaw ?? g.p.yaw), pan = -Math.sin(a) * 0.9, v = 0.35 + 0.9 * k;
      const side = Math.abs(pan) < 0.35 ? (Math.cos(a) > 0 ? 'ahead' : 'behind') : pan < 0 ? 'to the left' : 'to the right';
      if (e.sound === 'knock') return [0, 0.2, 0.4].map(d => ['knock', v * 0.7, 0.8, 0, d ? '' : `Knocking ${side}`, d, pan]);
      if (e.sound === 'cry') return [['cry', v, 1, 0, `Crying ${side}`, 0, pan]];
      return [['seek', v, Math.round(k * 12), 0, `A faint tone ${side}`, 0, pan]];
    }
    case 'noticed': return [['noticed', 1, 1, 0, 'Something turns toward you']];
    case 'caught': return [['hurt', 1]];
    case 'quake': return [['slam', 0.4 * near(e)]];
    case 'spawn': return [['spawn', 0.6]];
    case 'wave': return [[e.boss ? 'roar' : 'wave', 0.8, 1, 0, e.boss ? 'Something vast stirs' : '']];
    case 'used': return e.o.npc || e.o.frame ? [] : [[e.o.how === 'strike' ? 'heavy' : 'use', 1]];
    case 'useStart': return [['creak', 0.6]];
    case 'knock': return [['knock', 1]];
    case 'page': return [['page', 1]];
    case 'pickup': case 'give': return [['pickup', 0.8]];
    case 'stepDone': return [['step', 0.8]];
    case 'deny': return [['deny', 1]];
    case 'immune': return [['clank', 0.6, 0.5]];
    case 'peerfx': return e.k === 4 ? [['chime', 0.6]] : [];
    case 'fx': { const k = e.fx.split(':')[0], c = FX[k]; if (!c) return []; return k === 'doors' ? [0, 1, 2, 3, 4].map(i => ['door', 1 - i * 0.15, 1 - i * 0.05, 0, i ? '' : c[1], i * 0.35]) : [[c[0], 1, 1, 0, c[1]]]; }
  }
  return [];
}
export function moodFor(scene, L) {
  const out = L.rooms.find(r => r.out), look = scene.look || 'deep';
  const st = STYLES[L.rooms.find(r => !r.out && !r.isDoor)?.style];
  let amb = scene.amb || (scene.weather === 'rain' || look === 'storm' ? 'rain' : out ? BIOMES[out.biome].amb : st?.amb || 'room');
  if (amb === 'birds' && /night/.test(look)) amb = 'night';
  const music = scene.music || ({ deep: 'deep', vast: 'deep', vhs: 'dread', red: 'dread', dark: 'dread', dream: 'wonder', void: 'sorrow', warm: 'home', day: 'home', golden: 'home', interior: 'home', storm: 'dread' })[look] || 'night';
  return { amb, music };
}

const TUNED = new Set(['good', 'seek', 'pulse']);

export class Sound {
  constructor() {
    this.vol = { music: 0.7, sfx: 0.9, voice: 1 }; this.talk = false; this.syn = null; this.mode = null; this.bedKind = null; this.heat = 0; this.last = {};
    this.session = audioSession({ connect: (ctx, out) => { this.ctx = ctx; this.syn = makeSynth(ctx, out);
      // voices bypass the effects compressor so they stay clear and steady
      this.vox = ctx.createGain(); this.vox.connect(out); this.voxVerb = ctx.createGain(); this.voxVerb.gain.value = 0.5; this.voxVerb.connect(this.syn.verb);
      this.apply(); this.nextBar = 0; this.barI = 0; this.nextBeat = 0; setInterval(() => this.tick(), 200); const b = this.bedKind; this.bedKind = null; this.bed(b); } });
  }
  apply(glide = 0) {
    if (!this.syn) return;
    const set = (n, v) => this.syn.level(n, v, glide);
    const k = this.talk ? T.voiceDuck : 1;
    set(this.syn.mus, this.vol.music * T.musicGain * (this.duck ? 0.5 : 1) * k); set(this.syn.sfx, this.vol.sfx * (this.talk ? 0.6 : 1)); set(this.syn.amb, this.vol.sfx * 0.8 * (this.talk ? 0.6 : 1));
    this.vox.gain.value = this.vol.voice * 1.15;
  }
  // lower everything else while someone speaks
  under(on) { if (on !== this.talk) { this.talk = on; this.apply(on ? T.voiceDuckSec / 2 : T.voiceDuckSec * 2); } }
  setVol(k, v) { this.vol[k] = v; this.apply(); }
  mute(m) { this.session.mute(m); }
  play(n, v = 1, k = 1, extra, delay = 0, pan = 0) {
    if (!this.syn || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime; if (!delay && now - (this.last[n] || 0) < 0.04) return; this.last[n] = now;
    this.syn.play(n, v, TUNED.has(n) ? k : k * (0.94 + Math.random() * 0.12), extra, now + delay, pan);
  }
  music(m) { if (m !== this.mode) { this.mode = m; this.barI = 0; if (this.ctx) this.nextBar = Math.min(this.nextBar, this.ctx.currentTime + 0.5); } }
  bed(k) { if (k === this.bedKind) return; this.bedKind = k; if (!this.syn) return; this.stopBed?.(); this.stopBed = k ? this.syn.bed(k) : null; }
  tick() {
    if (!this.syn || this.ctx.state !== 'running' || !this.mode) return;
    const now = this.ctx.currentTime;
    if (now >= this.nextBar - 0.3) { const t = Math.max(now + 0.05, this.nextBar); this.nextBar = t + this.syn.bar(t, this.mode, this.barI++); }
    if (this.heat > 0 && now >= this.nextBeat - 0.3) { const t = Math.max(now + 0.05, this.nextBeat), len = 60 / 104 * 4; this.syn.pulse(t, this.syn.MODES[this.mode] || this.syn.MODES.deep, this.heat, len); this.nextBeat = t + len; }
    if (Math.random() < 0.03) this.syn.chirp(now + 0.1, this.bedKind);
  }
}
