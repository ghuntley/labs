// A single looping noise bed through independently moving filters. The
// thumper, teeth, spice and pressure transients use short one-shot envelopes.
export class Audio {
  constructor(enabled) { this.enabled = enabled; }
  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.ctx) this.init();
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch { /* No audio device is a valid way to play. */ }
  }
  init() {
    const c = this.ctx = new AudioContext();
    this.master = c.createGain(); this.master.gain.value = .58;
    const limiter = c.createDynamicsCompressor();
    this.master.connect(limiter); limiter.connect(c.destination);
    const noise = this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random()*2-1;
    this.bass = this.layer('sine', 42);
    this.stone = this.layer('triangle', 61);
    this.wind = this.layer('bandpass', 463);
    this.sand = this.layer('highpass', 2600);
    this.next = 0;
  }
  layer(type, hz) {
    const c = this.ctx, gain = c.createGain(), hiss = type.endsWith('pass');
    gain.gain.value = 0; gain.connect(this.master);
    const source = hiss ? c.createBufferSource() : c.createOscillator();
    const node = hiss ? c.createBiquadFilter() : source;
    if (hiss) { source.buffer = this.noise; source.loop = true; source.connect(node); }
    node.type = type; node.frequency.value = hz;
    node.connect(gain); source.start();
    return { hz: node.frequency, volume: gain.gain };
  }
  sweep(type, from, to, volume, length, delay = 0) {
    const c = this.ctx, t = c.currentTime+delay, g = c.createGain();
    const src = type === 'noise' ? c.createBufferSource() : c.createOscillator();
    let filter = src;
    if (type === 'noise') {
      src.buffer = this.noise; filter = c.createBiquadFilter(); filter.type = 'lowpass'; src.connect(filter);
    } else src.type = type;
    filter.frequency.setValueAtTime(from,t); filter.frequency.exponentialRampToValueAtTime(to,t+length);
    g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(volume,t+.012);
    g.gain.exponentialRampToValueAtTime(.0001,t+length);
    filter.connect(g); g.connect(this.master); src.start(t); src.stop(t+length+.03);
  }
  hit(name) {
    if (!this.enabled || !this.sand) return;
    if (name === 'spice') {
      this.sweep('sine', 1272,1280,.23,.54); this.sweep('sine',2310,2306,.1,.39,.032);
    } else if (name === 'down' || name === 'breach' || name === 'cut') {
      this.sweep('sine',158,23,.85,1.32); this.sweep('noise',3450,80,.83,1.28);
      this.sweep('triangle',name==='cut'?487:78,42,.35,.69,.085);
    } else if (name === 'surge' || name === 'dive') {
      this.sweep('noise',name==='surge'?375:2604,name==='surge'?2950:75,.42,.86);
      this.sweep('sine',name==='surge'?51:182,name==='surge'?160:23,.41,.54);
    } else if (name === 'land' || name === 'spawn') this.sweep('noise',560,76,.62,.53);
  }
  drive(w) {
    if (!this.sand) return;
    const t = this.ctx.currentTime, live = w && !w.dead && this.enabled;
    const v = live ? w.speed/24 : 0, dig = live && !w.dive && w.air < 1;
    this.bass.hz.setTargetAtTime(27+v*12+Math.sin(t*4)*3,t,.085);
    this.stone.hz.setTargetAtTime(42+17*v+Math.cos(t*8)*4,t,.064);
    this.bass.volume.setTargetAtTime(.18*v,t,.045);
    this.stone.volume.setTargetAtTime(.061*v,t,.03);
    this.wind.volume.setTargetAtTime(live ? .25 : 0,t,.17);
    this.wind.hz.setTargetAtTime(live && w.dive ? 108 : 337+180*v+104*Math.cos(t*1.9),t,.08);
    this.sand.volume.setTargetAtTime(dig ? .032*v+.058*Math.abs(w.bank) : 0,t,.07);
    if (live && t >= this.next) {
      this.next = t+1.53/v;
      this.sweep('sine',94,31,.31,.38); this.sweep('noise',435,90,.19,.21,.04);
    }
  }
  toggle() {
    this.enabled = !this.enabled; this.unlock();
    if (this.master) this.master.gain.setTargetAtTime(this.enabled ? .58 : 0,this.ctx.currentTime,.025);
  }
}
