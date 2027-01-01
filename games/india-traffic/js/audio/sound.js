// Web Audio front end: effects, engines, sirens, ambience and the radio.
import { audioSession } from '../../../audio-session.js';
import { SFX, HORNS, LOOPS, level } from './sfx.js';
import { STATIONS, ADS, NEWS } from './radio.js';

const SR = 32000;
const ENGINE = { auto: ['putt', 0.8, 1.5], scooter: ['whine', 0.7, 1.3], bike: ['thump', 0.9, 1.9], copbike: ['thump', 0.9, 1.9], bus: ['diesel', 0.8, 1.0], truck: ['diesel', 0.75, 1.0], tow: ['diesel', 0.9, 1.1], tempo: ['diesel', 1.3, 1.2], sports: ['motor', 1.1, 2.2] };
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19];
const VARIANTS = { hit: 3, swing: 3, crash: 3, smash: 2, step: 3, moo: 3, yelp: 4, hurt: 2, blip: 6 };

export class Sound {
  constructor(settings, ui) {
    this.s = settings; this.ui = ui; this.ctx = null;
    this.cache = new Map(); this.songs = new Map(); this.waiting = new Map(); this.last = {};
    this.station = settings.station ?? 0; this.on = false; this.variant = {}; this.news = []; this.talkT = 20; this.talkI = Math.floor(Math.random() * 5);
    this.hornVoices = 0; this.loops = {}; this.chatter = null; this.intensity = 0; this.paused = false;
    this.session = audioSession({ gain: 0.9, muted: !settings.sound, connect: (ctx, out) => this.connect(ctx, out) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
    const g = (v, to = comp) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.sfx = g(0.8); this.amb = g(0.8); this.mus = g(0.5); this.duckG = g(1, this.mus);
    this.radioFilter = ctx.createBiquadFilter(); this.radioFilter.type = 'lowpass'; this.radioFilter.frequency.value = 16000; this.radioFilter.connect(this.duckG);
    this.radioG = g(1, this.radioFilter); this.chaseG = g(0, this.duckG);
    this.vol();
    try { this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); this.worker.onmessage = (e) => this.loaded(e.data); this.worker.onerror = () => { this.worker = null; for (const key of this.waiting.keys()) this.render(key.slice(0, -1), +key.slice(-1), key); }; } catch { this.worker = null; }
    this.loop('crowd', this.amb, 0); this.loop('wind', this.amb, 0); this.loop('skid', this.sfx, 0); this.loop('siren', this.sfx, 0); this.loop('rotor', this.sfx, 0);
    // warm the common effects while idle
    const warm = ['door', 'crash', 'whoosh', 'chime', 'checkpoint', 'hit', 'coin']; let i = 0;
    const next = () => { if (i < warm.length) { this.buffer(warm[i++], 0); setTimeout(next, 60); } }; setTimeout(next, 200);
    if (this.want) this.radio(true);
  }
  vol() {
    this.session.mute(!this.s.sound);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(this.paused ? 0 : 0.8 * this.s.sfxVol, t, 0.05);
    this.amb.gain.setTargetAtTime(this.paused ? 0 : 0.8 * this.s.sfxVol, t, 0.1);
    this.mus.gain.setTargetAtTime((this.paused ? 0.25 : 0.55) * this.s.musicVol, t, 0.1);
  }
  pause(p) { this.paused = p; this.vol(); }
  silence() {
    clearTimeout(this.rt); this.wasIn = false; this.radio(false);
    if (!this.ctx) return;
    for (const k in this.loops) this.setLoop(k, 0);
    this.hot = false; this.chaseG.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3); this.radioFilter.frequency.setTargetAtTime(16000, this.ctx.currentTime, 0.3);
  }

  toBuf(data, R, sr = SR) {
    const b = this.ctx.createBuffer(R ? 2 : 1, data.length, sr);
    b.copyToChannel ? b.copyToChannel(data, 0) : b.getChannelData(0).set(data);
    if (R) b.copyToChannel ? b.copyToChannel(R, 1) : b.getChannelData(1).set(R);
    return b;
  }
  buffer(name, v = 0) {
    const key = name + v; let b = this.cache.get(key);
    if (!b) {
      const fn = name.startsWith('h:') ? HORNS[name.slice(2)] || HORNS.car : name.startsWith('l:') ? LOOPS[name.slice(2)] : SFX[name];
      if (!fn) return null;
      const d = fn(SR, v); b = this.toBuf(name.startsWith('l:') ? level(d) : d); this.cache.set(key, b);
    }
    return b;
  }
  play(name, { vol = 1, rate = 1, pan = 0, v, vary = 0.06, delay = 0, gap = 0.04, dest } = {}) {
    if (!this.ctx || !this.s.sound || this.ctx.state !== 'running') return null;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] || -1) < gap) return null;
    this.last[name] = now;
    const n = VARIANTS[name] || 1;
    if (v === undefined) { v = Math.floor(Math.random() * n); if (n > 1 && v === this.last[name + 'v']) v = (v + 1) % n; this.last[name + 'v'] = v; }
    const src = this.ctx.createBufferSource(); src.buffer = this.buffer(name, v);
    src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
    const g = this.ctx.createGain(); g.gain.value = vol; src.connect(g);
    let out = g;
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); out = p; }
    out.connect(dest || this.sfx); src.start(now + delay);
    return src;
  }
  at(name, x, z, o = {}) {
    const L = this.ear; if (!L) return null;
    const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz), max = o.range || 70;
    if (d > max) return null;
    const k = (1 - d / max) ** 1.6, pan = d > 1 ? ((-Math.cos(L.yaw) * dx + Math.sin(L.yaw) * dz) / d) * 0.8 : 0;
    return this.play(name, { ...o, vol: (o.vol ?? 1) * k, pan });
  }
  loop(name, dest, vol) {
    const src = this.ctx.createBufferSource(); src.buffer = this.buffer('l:' + name); src.loop = true;
    const g = this.ctx.createGain(); g.gain.value = vol; src.connect(g); g.connect(dest); src.start(0, Math.random() * 0.5);
    return (this.loops[name] = { src, g });
  }
  setLoop(name, vol, rate) { const l = this.loops[name]; if (!l) return; const t = this.ctx.currentTime; l.g.gain.setTargetAtTime(vol, t, 0.08); if (rate) l.src.playbackRate.setTargetAtTime(rate, t, 0.05); }

  // ------------------------------------------------------------ radio
  song(id, v, cb) {
    const key = id + v;
    if (this.songs.has(key)) return cb(this.songs.get(key));
    const w = this.waiting.get(key); if (w) { w.push(cb); return; }
    this.waiting.set(key, [cb]);
    if (this.worker) this.worker.postMessage({ id, v, key });
    else this.render(id, v, key);
  }
  render(id, v, key) { import('./music.js').then((m) => setTimeout(() => this.loaded({ key, ...m.renderSong(id, v, SR) }), 50)).catch(() => this.waiting.delete(key)); }
  loaded({ key, L, R, sr }) {
    const b = this.toBuf(L, R, sr);
    this.songs.set(key, b);
    // keep memory bounded: at most four decoded songs
    for (const k of this.songs.keys()) { if (this.songs.size <= 4) break; if (k !== key && k !== this.curKey && k !== 'chase0') this.songs.delete(k); }
    const w = this.waiting.get(key) || []; this.waiting.delete(key); w.forEach((f) => f(b));
  }
  get info() { return STATIONS[this.station] || null; }
  radio(on) {
    this.want = on;
    if (!this.ctx) return;
    if (on === this.on) return;
    this.on = on;
    if (on) this.tune(this.station, true); else this.stopSong(0.4);
  }
  stopSong(f = 0.25) {
    this.req = (this.req || 0) + 1;
    if (this.cur) { const { src, g } = this.cur, t = this.ctx.currentTime; g.gain.setTargetAtTime(0, t, f / 3); src.stop(t + f * 1.5); this.cur = null; }
    if (this.chatter) this.radioG.gain.setTargetAtTime(1, this.ctx.currentTime, 0.1);
    this.chatter = null;
  }
  nextStation(d = 1) {
    const n = STATIONS.length + 1; // last slot is off
    this.tune((this.station + d + n) % n);
  }
  tune(i, quiet) {
    this.station = i; this.s.station = i;
    const st = STATIONS[i];
    this.ui.station?.(st, st ? st.songs[this.variant[st.id] || 0] : '');
    if (!this.ctx) return;
    this.stopSong(0.15);
    if (!quiet) this.play('static', { vol: 0.5 });
    if (!st || !this.on) return;
    const req = this.req, v = this.variant[st.id] || 0;
    this.song(st.id, v, (b) => {
      if (req !== this.req || !this.on) return;
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
      src.buffer = b; src.loop = true; src.connect(g); g.connect(this.radioG);
      g.gain.value = 0; g.gain.setTargetAtTime(1, this.ctx.currentTime, 0.08);
      // drop in mid-song like a real broadcast, on a bar line-ish offset
      const off = quiet || !this.fresh ? Math.floor(Math.random() * 8) * (b.duration / 16) : 0;
      this.fresh = false;
      src.start(0, off); this.cur = { src, g, t: 0, len: b.duration }; this.curKey = st.id + v;
      if (!quiet || Math.random() < 0.5) this.say(st.rj, st.hello[Math.floor(Math.random() * st.hello.length)], st, 0.5);
      this.talkT = 24 + Math.random() * 10;
    });
  }
  say(who, text, st, delay = 0) {
    this.ui.radio?.(who, text, st?.color || '#fff');
    const dur = Math.min(7, 2.5 + text.length * 0.045);
    this.chatter = { t: -delay, dur, next: 0, pitch: st?.pitch || 1 };
    return dur;
  }
  bulletin(key) { if (NEWS[key] && !this.news.includes(key)) { this.news.push(key); if (this.news.length > 3) this.news.shift(); this.talkT = Math.min(this.talkT, 5); } }
  radioTick(dt) {
    const st = this.info;
    if (this.chatter) {
      const c = this.chatter; c.t += dt;
      if (c.t > 0 && c.t < Math.min(c.dur, 3.2)) {
        c.next -= dt;
        if (c.next <= 0) { c.next = 0.07 + Math.random() * 0.09 + (Math.random() < 0.12 ? 0.18 : 0); this.play('blip', { vol: 0.16, rate: c.pitch * (0.9 + Math.random() * 0.3), dest: this.mus, vary: 0.05 }); }
      }
      this.radioG.gain.setTargetAtTime(c.t > 0 && c.t < c.dur ? 0.5 : 1, this.ctx.currentTime, 0.15);
      if (c.t > c.dur) { this.chatter = null; this.radioG.gain.setTargetAtTime(1, this.ctx.currentTime, 0.3); }
    }
    if (!this.on || !st || !this.cur) return;
    this.cur.t += dt; this.talkT -= dt;
    if (this.talkT <= 0 && !this.chatter) {
      this.talkT = 32 + Math.random() * 16; this.talkI++;
      const pick = (a) => a[Math.floor(Math.random() * a.length)];
      if (this.news.length) { this.play('jingle', { vol: 0.35, dest: this.mus, vary: 0 }); this.say('Kesarabad News', pick(NEWS[this.news.shift()]), { color: '#ff5252', pitch: 1.1 }, 0.9); }
      else if (this.talkI % 3 === 0) { const [who, text] = ADS[(this.talkI / 3 + Math.floor(this.adOff ??= Math.random() * 9)) % ADS.length]; this.play('jingle', { vol: 0.3, rate: 1.2, dest: this.mus }); this.say('Ad · ' + who, text, { color: '#ffe082', pitch: 1.2 }, 0.8); }
      else this.say(st.rj, st.talk[this.talkI % st.talk.length], st);
    }
    if (this.cur.t > this.cur.len * 2.2 && !this.chatter) { // rotate to the other track
      this.variant[st.id] = ((this.variant[st.id] || 0) + 1) % 2; this.fresh = true; this.tune(this.station, true);
    }
  }
  duck(a = 0.4, t = 1.5) { if (!this.ctx) return; const g = this.duckG.gain, n = this.ctx.currentTime; g.cancelScheduledValues(n); g.setTargetAtTime(a, n, 0.03); g.setTargetAtTime(1, n + t, 0.4); }

  // ------------------------------------------------------------ per frame
  update(g, dt, yaw) {
    if (!this.ctx) return;
    const p = g.player, c = p.car || (p.ride ? g.peers.get(p.ride)?.body : null);
    this.ear = { x: p.x, z: p.z, yaw };
    const inCar = !!c && !p.down;
    if (inCar !== !!this.wasIn) { this.wasIn = inCar; clearTimeout(this.rt); if (inCar) this.radio(true); else this.rt = setTimeout(() => this.radio(false), 1500); }
    // engine
    const kind = c ? (ENGINE[c.spec.key] || ['motor', 0.8, 1.6]) : null;
    if ((kind && kind[0]) !== this.engKind) {
      if (this.eng) { const e = this.eng; e.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); e.src.stop(this.ctx.currentTime + 0.3); this.eng = null; }
      this.engKind = kind && kind[0];
      if (kind) this.eng = this.loop(kind[0], this.sfx, 0);
    }
    if (c && this.eng) {
      const sp = Math.abs(c.v) / c.spec.top, gears = c.spec.bike || c.spec.heavy ? 4 : c.spec.key === 'auto' ? 3 : 5;
      const x = Math.min(0.999, sp) * gears, gear = Math.floor(x), rpm = sp >= 1 ? 1 : 0.25 + (x - gear) * 0.6 + gear * 0.06;
      this.rpm = (this.rpm || 0) + ((c.air ? 1 : rpm) - (this.rpm || 0)) * Math.min(1, dt * 10);
      const thr = Math.abs(c.throttle || (p.ride ? 0.6 : 0));
      const t = this.ctx.currentTime;
      this.eng.src.playbackRate.setTargetAtTime(kind[1] * (0.7 + this.rpm * kind[2] * 0.75) * (c.boost ? 1.1 : 1), t, 0.04);
      this.eng.g.gain.setTargetAtTime((c.wrecked ? 0 : 0.1 + thr * 0.08 + sp * 0.05) * (kind[0] === 'whine' ? 0.45 : 1), t, 0.06);
    }
    const sp = c ? Math.abs(c.v) : 0;
    this.setLoop('skid', p.car && !p.car.air && ((p.car.drift > 0.4 && p.car.slip > 3) || (p.car.braking && sp > 12)) ? 0.12 : 0);
    this.setLoop('wind', Math.min(0.25, Math.max(0, sp - 10) / 100));
    let crowd = 0; for (const o of g.traffic.cars) if (Math.abs(o.x - p.x) < 50 && Math.abs(o.z - p.z) < 50) crowd++;
    this.setLoop('crowd', 0.1 + Math.min(0.16, crowd * 0.006));
    let sd = 1e9; for (const u of g.police.units) if (u.siren) sd = Math.min(sd, Math.hypot(u.x - p.x, u.z - p.z));
    this.setLoop('siren', sd < 160 ? 0.11 * (1 - sd / 160) ** 1.5 : 0);
    const h = g.police.heli; this.setLoop('rotor', h ? Math.max(0, 0.5 * (1 - Math.hypot(h.x - p.x, h.z - p.z) / 200)) : 0);
    // pursuit layer
    const hot = (g.police.stars >= 2 && g.police.seen) || g.missions.step_?.t === 'chase' || g.missions.step_?.t === 'race';
    if (hot && !this.chase && !this.chaseLoading) { this.chaseLoading = true; this.song('chase', 0, (b) => { const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.chaseG); s.start(); this.chase = s; }); }
    if (hot !== this.hot) { this.hot = hot; const t = this.ctx.currentTime; this.chaseG.gain.setTargetAtTime(hot ? 0.75 : 0, t, hot ? 0.4 : 1.2); this.radioFilter.frequency.setTargetAtTime(hot ? 900 : 16000, t, 0.5); }
    // footsteps
    if (!p.car && !p.ride && p.ground && p.v > 2) { this.stepD = (this.stepD || 0) + p.v * dt; if (this.stepD > 2.1) { this.stepD = 0; this.play('step', { vol: 0.35 }); } }
    this.radioTick(dt);
  }

  horn(kind, o = {}, x, z) {
    const name = 'h:' + (HORNS[kind] ? kind : 'car'), v = o.v ?? Math.floor(Math.random() * 3);
    if (x === undefined) return this.play(name, { vol: 0.42, v, vary: 0.01, ...o });
    if (this.hornVoices > 5) return;
    const s = this.at(name, x, z, { vol: 0.3, v, range: 85, vary: 0.03, gap: 0.12, ...o });
    if (s) { this.hornVoices++; s.onended = () => this.hornVoices--; }
  }

  fx(type, d, g) {
    if (!this.ctx) return;
    const P = (n, o) => this.play(n, o);
    switch (type) {
      case 'honk':
        if (d.self) this.horn(g.has(1) && d.car ? 'truck' : d.kind, { v: d.car ? d.car.variant % 3 : 0 });
        else this.horn(d.kind || d.car?.spec.horn, { v: (d.car?.id || 0) % 3, vol: d.peer ? 0.5 : 0.3 }, d.x, d.z);
        break;
      case 'whistle': d.self ? P('whistle', { vol: 0.5 }) : this.at('whistle', d.x, d.z, { vol: 0.6 }); break;
      case 'enter': P('door'); break;
      case 'exit': case 'rideOn': case 'rideOff': P('door', { rate: 1.15 }); break;
      case 'deny': if (d.why) P('deny', { vol: 0.6, gap: 0.4 }); break;
      case 'crash': d.self ? P('crash', { v: d.k > 0.65 ? 2 : d.k > 0.35 ? 1 : 0, vol: 0.35 + d.k * 0.6, gap: 0.12 }) : this.at('crash', d.x, d.z, { v: 0, vol: 0.5 * d.k + 0.2, gap: 0.2 }); break;
      case 'nearMiss': P('whoosh', { vol: 0.5, rate: 1.3 }); break;
      case 'style': P('chime', { vol: 0.4, rate: 2 ** (SCALE[Math.min(8, d.combo - 1)] / 12), vary: 0 }); break;
      case 'bank': P('cash', { vol: 0.5 }); break;
      case 'styleLost': P('deny', { vol: 0.5, rate: 0.8 }); break;
      case 'boost': P('boost', { vol: 0.55 }); break;
      case 'launch': P('whoosh', { vol: 0.5, rate: 0.8 }); break;
      case 'land': P('land', { vol: Math.min(1, 0.3 + d.k / 15) }); break;
      case 'stunt': P('checkpoint', { rate: 1.2 }); this.bulletin('stunt'); break;
      case 'jump': P('jump'); break;
      case 'roll': P('whoosh', { vol: 0.3, rate: 1.5 }); break;
      case 'step': P('step', { vol: 0.7, rate: 0.8 }); break;
      case 'swing': P('swing', { vol: 0.6 }); break;
      case 'throw': this.at('swing', d.x, d.z, { vol: 0.5, rate: 1.4 }); break;
      case 'hit': P(d.heavy ? 'heavy' : 'hit', { vol: 0.7 }); if (Math.random() < 0.3) P('yelp', { vol: 0.3, rate: 0.8 }); break;
      case 'ko': P('ko', { vol: 0.75 }); break;
      case 'hurt': P('hurt', { vol: 0.7 }); break;
      case 'windup': this.at('windup', d.x, d.z, { vol: 0.6, range: 25 }); break;
      case 'alert': this.at('yelp', d.x, d.z, { vol: 0.6, rate: 0.75 }); break;
      case 'whiff': this.at('swing', d.x, d.z, { vol: 0.4 }); break;
      case 'splat': this.at('splat', d.x, d.z, { vol: 0.6 }); break;
      case 'clang': case 'targetHit': this.at('clang', d.x, d.z, { vol: 0.6, gap: 0.15 }); break;
      case 'thud': this.at('thud', d.x, d.z, { vol: 0.9 }); this.at('yelp', d.x, d.z, { vol: 0.6 }); break;
      case 'yelp': this.at('yelp', d.x, d.z, { vol: 0.45, gap: 0.5 }); break;
      case 'smash': this.at('smash', d.x, d.z, { vol: 0.7, v: d.kind === 'pots' ? 1 : 0 }); break;
      case 'wreck': this.at('crash', d.x, d.z, { v: 2, vol: 1, range: 120 }); break;
      case 'moo': this.at('moo', d.x, d.z, { v: d.angry ? 2 : d.happy ? 0 : 1, vol: 0.8, gap: 0.8 }); if (d.angry) this.bulletin('cow'); break;
      case 'pickup': P(d.kind === 'chai' ? 'chai' : d.kind === 'cash' ? 'coin' : 'pickup', { vol: 0.6 }); break;
      case 'kite': P('checkpoint', { rate: 1.3, vol: 0.7 }); break;
      case 'cash': if (!d.quiet && d.n > 0) P('coin', { vol: 0.5, gap: 0.2 }); break;
      case 'buy': case 'respray': case 'called': P('cash'); P('checkpoint', { vol: 0.5 }); break;
      case 'checkpoint': P('checkpoint', { vol: 0.7, vary: 0 }); break;
      case 'mango': if (d.mine) P('chime', { vol: 0.55, rate: 2 ** (SCALE[d.n % 8] / 12), vary: 0 }); break;
      case 'tick': P('tick', { vol: 0.6, rate: d.n < 4 ? 1.5 : 1 }); break;
      case 'heat': if (d.up) { P('heat', { vol: 0.6, vary: 0 }); if (d.stars === 1) this.bulletin('heat1'); if (d.stars === 3) this.bulletin('heat3'); if (d.stars === 5) this.bulletin('heat5'); } break;
      case 'escaped': P('escaped', { vol: 0.7, vary: 0 }); if (d.stars >= 2) this.bulletin('escaped'); break;
      case 'down': this.duck(0.2, 3); P(d.kind === 'busted' ? 'busted' : 'fail', { vary: 0 }); if (d.kind === 'busted') this.bulletin('busted'); break;
      case 'missionStart': this.duck(0.4, 1.2); P('start', { vol: 0.8, vary: 0 }); break;
      case 'missionPass': this.duck(0.15, 3.5); P('pass', { vol: 0.9, vary: 0 }); this.bulletin(d.m.id === 'stunt' ? 'single' : d.m.id); break;
      case 'missionFail': if (!g.player.down) { this.duck(0.3, 2); P('fail', { vol: 0.8, vary: 0 }); } break;
      case 'eventStart': P('jingle', { vol: 0.4 }); break;
      case 'eventEnd': if (d.pay) { this.duck(0.3, 2.5); P('pass', { vol: 0.6, vary: 0 }); this.bulletin(d.kind === 0 ? 'mango' : d.kind === 2 ? 'race' : ''); } break;
      case 'fare': if (d.stage === 2) P('cash'); else if (d.stage === 0) P('ui'); break;
      case 'shout': P('blip', { vol: 0.4, rate: 1.3 }); P('blip', { vol: 0.4, rate: 1.5, delay: 0.1, gap: 0 }); break;
      case 'roadblock': P('whistle', { vol: 0.3 }); break;
    }
  }
}
