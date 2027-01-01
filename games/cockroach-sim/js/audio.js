// Maps play to sound: effects, ambience beds and the adaptive score.
import { audioSession } from '../../audio-session.js';
import { Synth } from './synth.js';
import { Sequencer } from './music.js';
import { sweepAt } from './layout.js';
import { clamp } from './tuning.js';

const IMPACT = { trowel: 'clank', shoe: 'thud', arc: 'zap', tentacle: 'slap' };
const VOICE = { toad: 'croak', pigeon: 'coo', centipede: 'chitter', crab: 'snip' };
const SWEEP = { traffic: 'car', surge: 'surge', sprinkler: 'spray', current: 'current' };
const SIMPLE = { leap: 'leap', flutter: 'glide', glide: 'glide', dash: 'dash', climb: 'climb', mantle: 'climb', refuse: 'refuse', full: 'full', drink: 'drink', grab: 'grab', drop: 'drop',
  hiss: 'hiss', hurt: 'hurt', down: 'down', revived: 'rise', struggle: 'rise', reborn: 'rise', rescued: 'rise', heal: 'heal', nearmiss: 'nearmiss', perfect: 'perfect',
  secret: 'secret', frenzy: 'frenzy', clear: 'clear', late: 'late', overrun: 'late', exit: 'exit', molt: 'molt', joined: 'join', won: 'won', over: 'over', deliver: 'deliver',
  allyBank: 'ally', allyDeliver: 'ally', recover: 'crumb', blocked: 'nearmiss', sheltered: 'nearmiss', starve: 'refuse', peerDown: 'notice' };

// Returns [name, opts] or null. `yaw` is the listener heading.
export function soundFor(e, g, yaw = g.p.yaw) {
  const L = g.L;
  let o = {};
  if (e.x !== undefined && e.z !== undefined) {
    const dx = e.x - g.p.x, dz = e.z - g.p.z, d = Math.hypot(dx, dz);
    // screen right is (-cos, sin)
    o = { pan: d > 3 ? clamp(((-Math.cos(yaw) * dx + Math.sin(yaw) * dz) / d) * 0.8, -0.8, 0.8) : 0, d };
  }
  const far = (r, min = 0) => ({ pan: o.pan, k: clamp(1 - (o.d || 0) / r, min, 1) });
  switch (e.type) {
    case 'crumb': return ['crumb', { combo: e.combo, v: e.v }];
    case 'bank': return ['bank', { v: e.v }];
    case 'land': return e.v > 15 ? ['land', { k: clamp(e.v / 50, 0.3, 1) }] : null;
    case 'slam': return o.d < 45 ? ['warn', far(60, 0.3)] : null;
    case 'impact': return o.d < 110 ? [IMPACT[L.slam], far(110, 0.1)] : null;
    case 'notice': return e.mine ? [VOICE[L.hunter], far(80, 0.6)] : null;
    case 'wind': return e.mine || o.d < 30 ? ['wind', far(50, 0.5)] : null;
    case 'lunge': return e.mine || o.d < 30 ? ['lunge', far(50, 0.5)] : null;
    case 'allyHiss': return o.d < 50 ? ['hiss', far(60)] : null;
  }
  return SIMPLE[e.type] ? [SIMPLE[e.type], {}] : null;
}

export function songFor(g) {
  const c = g.colony;
  if (g.over) return [null, 0];
  if (c.phase === 'molt') return ['molt', 0];
  if (c.phase === 'migrate') return [g.L.id, 2];
  const hunted = c.hunters.some(h => h.target === g.me && h.state !== 'patrol' && h.state !== 'flee');
  return [g.L.id, hunted || c.frenzy > 0 || c.late ? 2 : 1];
}

// Watches continuous state for cues: footsteps, sweeps, wingbeats, heartbeat.
export function cues(g, st, dt, out) {
  const p = g.p, c = g.colony;
  if (st.stage !== g.stage) { st.stage = g.stage; st.sw = {}; }
  if ((p.ground || p.climb) && p.speed > 6 && !p.down) {
    st.step = (st.step || 0) + dt * p.speed;
    if (st.step > 2.6) { st.step = 0; out('step', { wet: p.surface === 'water' || g.L.swim, pan: (st.side = -(st.side || 0.2)) }); }
  }
  g.L.lanes.forEach((lane, i) => {
    const sw = sweepAt(lane, c.t, i);
    if (sw && st.sw[i] !== sw.n && c.phase === 'forage') {
      st.sw[i] = sw.n;
      const d = Math.abs((lane.axis === 'z' ? p.x : p.z) - lane.at);
      if (d < 120) out(SWEEP[g.L.sweep], { k: clamp(1.1 - d / 120, 0.25, 1) });
    }
  });
  st.beat = (st.beat || 0) - dt;
  if (!p.down && !p.out && c.phase === 'forage' && (p.shell <= 1 || (g.L.swim && p.breath < 0.25)) && st.beat <= 0) { st.beat = 1.1; out('low', {}); }
}

const DUCK = new Set(['hurt', 'down', 'deliver', 'clear', 'secret', 'frenzy', 'perfect']);
const BEDS = { glasshouse: ['bandpass', 2400, 0.012], avenue: ['lowpass', 260, 0.12], mainframe: ['lowpass', 180, 0.1], reef: ['lowpass', 320, 0.16] };

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.st = {}; this.want = ['title', 0];
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (ctx, out) => this.connect(ctx, out) });
  }
  connect(ctx, out) {
    this.ctx = ctx; this.synth = new Synth(ctx, out); this.seq = new Sequencer(this.synth);
    const loop = (type, f) => {
      const s = ctx.createBufferSource(); s.buffer = this.synth.noise; s.loop = true;
      const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; const g = this.synth.gain(0, this.synth.sfx);
      s.connect(b); b.connect(g); s.start(0, Math.random()); return { b, g };
    };
    this.bed = loop('lowpass', 300);
    // wing buzz
    const o = ctx.createOscillator(), am = ctx.createOscillator(), amg = this.synth.gain(0.5), f = ctx.createBiquadFilter(), g = this.synth.gain(0, this.synth.sfx), trem = this.synth.gain(0.5);
    o.type = 'sawtooth'; o.frequency.value = 95; am.frequency.value = 38; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 1.2;
    am.connect(amg); amg.connect(trem.gain); o.connect(f); f.connect(trem); trem.connect(g); o.start(); am.start();
    this.buzz = { o, g };
    this.apply();
    setInterval(() => { if (this.prefs.music > 0 && !this.prefs.muted && ctx.state === 'running') this.seq.pump(); }, 40);
    this.seq.set(...this.want);
  }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.synth) return;
    const t = this.ctx.currentTime, p = this.prefs;
    this.synth.sfx.gain.setTargetAtTime(p.sfx, t, 0.02); this.synth.sfxSend.gain.setTargetAtTime(0.3 * p.sfx, t, 0.02);
    this.synth.music.gain.setTargetAtTime(p.music * 0.6, t, 0.05); this.synth.musSend.gain.setTargetAtTime(0.35 * p.music, t, 0.05);
  }
  play(name, o) { if (this.synth && !this.prefs.muted && this.prefs.sfx > 0 && this.ctx.state === 'running') this.synth.play(name, this.ctx.currentTime + 0.005, o); }
  music(song, level = 1) { this.want = [song, level]; this.seq?.set(song, level); }
  event(e, g, yaw) {
    const r = soundFor(e, g, yaw); if (!r) return;
    this.play(...r);
    // Duck the score under the big moments.
    if (this.synth && DUCK.has(e.type)) { const d = this.synth.mus.gain, t = this.ctx.currentTime; d.cancelScheduledValues(t); d.setTargetAtTime(0.45, t, 0.03); d.setTargetAtTime(1, t + 0.7, 0.4); }
  }
  update(g, dt) {
    if (!this.synth) return;
    const t = this.ctx.currentTime;
    this.buzz.g.gain.setTargetAtTime(g?.p.gliding ? 0.05 : 0, t, 0.04);
    if (!g) { this.bed.g.gain.setTargetAtTime(0, t, 0.3); return; }
    const [type, f, v] = BEDS[g.L.id];
    if (this.bedId !== g.L.id) { this.bedId = g.L.id; this.bed.b.type = type; this.bed.b.frequency.value = f; }
    this.bed.g.gain.setTargetAtTime(v, t, 0.5);
    this.buzz.o.frequency.setTargetAtTime(90 + g.p.speed * 0.8, t, 0.1);
    cues(g, this.st, dt, (n, o) => this.play(n, o));
    // occasional birdsong in the glasshouse
    if (g.L.id === 'glasshouse' && (this.bird = (this.bird ?? 2) - dt) < 0 && !this.prefs.muted && this.prefs.sfx > 0) {
      this.bird = 2 + Math.random() * 5; const base = 2400 + Math.random() * 1500, pan = Math.random() * 1.6 - 0.8;
      for (let i = 0; i < 3 + ((Math.random() * 3) | 0); i++) this.synth.tone(t + i * 0.11, base, 0.08, { to: base * 1.3, vol: 0.015, pan, verb: 1 });
    }
    // Hold the tense layer briefly so it doesn't flutter.
    let [song, lvl] = songFor(g);
    if (lvl === 2) this.hold = 4; else if ((this.hold -= dt) > 0 && lvl === 1) lvl = 2;
    this.music(song, lvl);
  }
}
