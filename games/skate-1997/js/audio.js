// Web Audio front end: buses, one-shots, continuous layers and the radio.
import { audioSession } from '../../audio-session.js';
import { cueFor, LEVEL, STINGERS, CAPTION } from './cues.js';

const SR = 32000;
export const STATIONS = [
  { id: 'punk', name: 'ZK-FM 97.7', track: 'The Bin Chickens · No Worries, No Future' },
  { id: 'breaks', name: 'Triple Z 102.1', track: 'DJ Sausage Roll · Smoko Break' },
  { id: 'hop', name: 'Chill 94.5', track: 'MC Flat White · Corner Store' },
  { id: null, name: 'Radio off', track: '' },
];

export class Audio {
  constructor(prefs) {
    this.prefs = prefs; this.bank = {}; this.raw = []; this.loops = {}; this.want = new Set(); this.last = {}; this.vi = {};
    this.station = prefs.station ?? 0; this.track = null; this.cur = null; this.intensity = 0; this.onCaption = null;
    this.session = audioSession({ gain: 0.9, muted: !!prefs.muted, connect: (ctx, out) => this.connect(ctx, out) });
    this.load();
  }
  load() {
    const take = d => { if (this.ctx) this.store(d); else this.raw.push(d); };
    try {
      this.worker = new Worker(new URL('./synth.worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => take(e.data);
      this.worker.onerror = () => { this.worker = null; this.fallback(take); };
      this.worker.postMessage({ bank: true });
      this.req = id => this.worker ? this.worker.postMessage({ song: id }) : this.fallbackSong(id, take);
    } catch { this.fallback(take); this.req = id => this.fallbackSong(id, take); }
    this.need(STATIONS[this.station]?.id);
  }
  async fallback(take) {
    if (this.fb) return; this.fb = true;
    const S = await import('./synth.js');
    for (const n of S.SFX_NAMES) { take({ kind: 'sfx', name: n, ch: [S.renderSfx(n)] }); await new Promise(r => setTimeout(r, 0)); }
    for (const n of S.LOOP_NAMES) { take({ kind: 'loop', name: n, ch: [S.renderLoop(n)] }); await new Promise(r => setTimeout(r, 0)); }
  }
  async fallbackSong(id, take) { const S = await import('./synth.js'); take({ kind: 'song', name: id, ch: S.renderSong(id) }); }
  need(id) { if (id && !this.want.has(id)) { this.want.add(id); this.req(id); } }
  store({ kind, name, ch }) {
    const b = this.ctx.createBuffer(ch.length, ch[0].length, SR);
    ch.forEach((c, i) => b.copyToChannel ? b.copyToChannel(c, i) : b.getChannelData(i).set(c));
    if (kind === 'sfx') (this.bank[name] ||= []).push(b);
    else if (kind === 'loop') this.makeLoop(name, b);
    else { this.bank['song:' + name] = [b]; this.syncMusic(); }
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
    const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.sfx = g(1, comp); this.music = g(1, comp); this.duckG = g(1, this.music); this.amb = g(1, this.sfx);
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 18000; this.muffle.connect(this.duckG);
    this.applyPrefs();
    for (const d of this.raw) this.store(d); this.raw = [];
  }
  applyPrefs() {
    this.session.mute(!!this.prefs.muted);
    if (!this.ctx) return;
    this.sfx.gain.value = this.prefs.sfx ?? 0.8; this.music.gain.value = (this.prefs.music ?? 0.6) * 0.7;
  }
  makeLoop(name, b) {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0;
    let tail = g; s.connect(g);
    const L = { s, g, v: 0 };
    if (this.ctx.createStereoPanner) { L.p = this.ctx.createStereoPanner(); g.connect(L.p); tail = L.p; }
    tail.connect(this.amb); s.start(0, Math.random() * b.duration); this.loops[name] = L;
  }
  loop(name, v, rate = 1, pan = 0) {
    const L = this.loops[name]; if (!L) return;
    const t = this.ctx.currentTime;
    if (Math.abs(v - L.v) > 0.004) { L.g.gain.setTargetAtTime(v, t, 0.06); L.v = v; }
    if (v > 0.001) { L.s.playbackRate.setTargetAtTime(rate, t, 0.05); if (L.p) L.p.pan.setTargetAtTime(pan, t, 0.1); }
  }
  quiet() { for (const k in this.loops) this.loop(k, 0); }

  play(name, gain = 1, rate = 1, pan = 0) {
    if (CAPTION[name] && this.onCaption) this.onCaption(CAPTION[name]);
    const set = this.bank[name]; if (!set || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    if (t - (this.last[name] || -1) < (name === 'gate' ? 0.15 : 0.04)) return;
    this.last[name] = t;
    const i = this.vi[name] = ((this.vi[name] || 0) + 1) % set.length;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = set[i];
    const vary = STINGERS.has(name) || name === 'coin' || name === 'bank' ? 0 : 0.06;
    s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
    g.gain.value = (LEVEL[name] ?? 0.5) * gain;
    s.connect(g);
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.sfx); } else g.connect(this.sfx);
    s.start();
    if (STINGERS.has(name)) this.duck(0.25, s.buffer.duration * 0.8); else if (gain * (LEVEL[name] ?? 0.5) > 0.45) this.duck(0.6, 0.3);
  }
  duck(k, hold) { const g = this.duckG.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(k, t, 0.03); g.setTargetAtTime(1, t + hold, 0.25); }

  // ----- radio -----
  setStation(i) { this.station = (i + STATIONS.length) % STATIONS.length; this.prefs.station = this.station; this.need(STATIONS[this.station].id); this.syncMusic(); return STATIONS[this.station]; }
  setMusic(mode) { if (this.mmode !== mode) { this.mmode = mode; this.syncMusic(); } } // 'radio' | 'chase' | 'off' | 'menu'
  syncMusic() {
    if (!this.ctx) return;
    const radio = STATIONS[this.station]?.id;
    const id = this.mmode === 'off' || !this.mmode ? null : this.mmode === 'chase' && radio ? 'chase' : this.mmode === 'menu' ? (radio ? 'hop' : null) : radio;
    this.muffle.frequency.setTargetAtTime(this.muffled ? 700 : 18000, this.ctx.currentTime, 0.15);
    if (id === this.track) return;
    const t = this.ctx.currentTime;
    if (id && !this.bank['song:' + id]) { this.need(id); return; }
    if (this.cur) { const c = this.cur; c.g.gain.setTargetAtTime(0, t, 0.25); c.s.stop(t + 1.5); this.cur = null; }
    this.track = id;
    if (!id) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.bank['song:' + id][0]; s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(1, t, 0.2);
    s.connect(g); g.connect(this.muffle); s.start(t, id === 'chase' ? 0 : (t * 7.3) % s.buffer.duration);
    this.cur = { s, g };
  }
  setMuffled(m) { if (this.muffled !== m) { this.muffled = m; this.syncMusic(); } }

  // ----- per frame -----
  panOf(g, x, z) { const dx = x - g.view.x, dz = z - g.view.z, d = Math.hypot(dx, dz) || 1; return -(dx * Math.cos(g.view.yaw) - dz * Math.sin(g.view.yaw)) / d; }
  event(e, g) {
    if (e.type === 'botfx') { const c = cueFor(e.e); if (c && g) { const d = Math.hypot(e.e.x - g.player.x, e.e.z - g.player.z); this.play(c[0], c[1] * 0.35 * Math.max(0, 1 - d / 30), c[2], this.panOf(g, e.e.x, e.e.z)); } return; }
    const c = cueFor(e); if (!c) return;
    let gain = c[1], pan = 0;
    if (g && (e.type === 'honk' || e.type === 'whistle')) { const d = Math.hypot(e.x - g.player.x, e.z - g.player.z); gain *= Math.max(0.1, 1 - d / 50); pan = this.panOf(g, e.x, e.z); }
    this.play(c[0], gain, c[2], pan);
    if (e.type === 'bank' && e.value > 3000) this.play('cheer', 0.8);
    if (e.type === 'passed') this.play('cheer', 1);
  }
  update(g) {
    if (!this.ctx) return;
    const p = g.player, sp = p.speed, k = Math.min(1, sp / 14);
    const ground = p.mode === 'ride' || p.mode === 'skitch', rough = p.surf === 'grass' || p.surf === 'sand';
    this.loop('roll', ground && !rough ? k * 0.5 + (sp > 0.5 ? 0.05 : 0) : 0, 0.6 + k * 0.9 + (p.surf === 'wood' ? -0.15 : 0));
    this.loop('rough', ground && rough ? k * 0.6 : 0, 0.8 + k * 0.4);
    const metal = p.mode === 'grind' && p.rail && p.rail.kind === 'rail';
    this.loop('grind', metal ? 0.3 : 0, 0.8 + k * 0.5);
    this.loop('scrape', (p.mode === 'grind' && !metal) || p.sliding ? 0.35 : 0, 0.8 + k * 0.4);
    this.loop('wind', Math.max(0, (sp - 9) / 14) * 0.4 + (p.mode === 'air' && p.bigAir ? 0.2 : 0), 0.8 + k * 0.5);
    let car = null, cd = 40, cop = null, pd = 120;
    for (const c of g.traffic.cars) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (c.siren && d < pd) { pd = d; cop = c; } if (d < cd && c.ai !== 'parked') { cd = d; car = c; } }
    this.loop('engine', car ? (1 - cd / 40) ** 2 * 0.22 : 0, car ? 0.7 + Math.abs(car.speed) / 14 : 1, car ? this.panOf(g, car.x, car.z) : 0);
    this.loop('siren', cop ? (1 - pd / 120) ** 1.5 * 0.13 : 0, cop && cop.kind === 'ranger' ? 1.25 : 1, cop ? this.panOf(g, cop.x, cop.z) * 0.8 : 0);
    if (cop && !this.hadSiren && this.onCaption) this.onCaption(CAPTION.siren);
    this.hadSiren = !!cop;
    const h = g.heat.heli; this.loop('heli', h ? 0.35 * Math.max(0, 1 - Math.hypot(h.x - p.x, h.z - p.z) / 120) : 0);
    const sea = Math.max(0, Math.min(1, (p.x - 150) / 50)), quay = Math.max(0, Math.min(1, (-p.z - 100) / 35));
    this.loop('surf', sea * 0.35 + quay * 0.12); this.loop('city', 0.16 * (1 - sea * 0.6));
    this.setMusic(g.heat.stars >= 2 ? 'chase' : 'radio');
    if (g.heat.stars >= 1) this.need('chase');
  }
}
