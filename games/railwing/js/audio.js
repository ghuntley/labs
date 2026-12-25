// Procedural cockpit and trackside sounds. Start only on a user gesture.
export class Cockpit {
  enabled = true;
  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.ctx) this.build();
      if (this.ctx.state==='suspended') this.ctx.resume().catch(()=>{});
    } catch { this.enabled=false; }
  }
  build() {
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master=ctx.createGain(); this.master.gain.value=0; this.master.connect(ctx.destination);
    this.motor=ctx.createBiquadFilter(); this.motor.type='lowpass'; this.motor.connect(this.master);
    this.tones=[1,2.01,3,4.97].map((order,i)=>{
      const osc=ctx.createOscillator(), amp=ctx.createGain();
      osc.type=i===0?'sawtooth':'triangle'; amp.gain.value=[.095,.081,.049,.027][i];
      osc.connect(amp).connect(this.motor); osc.start();
      return {osc,order};
    });
    const samples=this.noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    const data=samples.getChannelData(0);
    for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
    this.wind=ctx.createGain(); this.wind.connect(this.master);
    const source=ctx.createBufferSource(), filter=ctx.createBiquadFilter();
    source.buffer=samples; source.loop=true; filter.frequency.value=1200;
    source.connect(filter).connect(this.wind); source.start();
  }
  mute() { this.master?.gain.setTargetAtTime(0,this.ctx.currentTime,.025); }
  update(f,train) {
    if (!this.master || !this.enabled) return;
    const now=this.ctx.currentTime, stalled=f.phase==='out';
    const cough=Math.min(1,f.sputter)*(.4+.32*Math.cos(now*31));
    const rpm=stalled?12:(29+f.throttle*.46)*(1-cough);
    this.master.gain.setTargetAtTime(.64,now,.08);
    for (const {osc,order} of this.tones) osc.frequency.setTargetAtTime((rpm+.42*Math.sin(now*26))*order,now,.042);
    this.motor.frequency.setTargetAtTime(stalled?44:rpm*9.5,now,.035);
    const gust=f.phase==='climb'?.14:Math.abs(f.wind)*.095;
    this.wind.gain.setTargetAtTime(.016+(train.speed+f.v)*.0017+gust,now,.085);
    const tie=Math.floor(train.distance/12);
    if (this.tie!==tie) {
      this.tie=tie;
      const gain=.086/(1+.28*f.h);
      this.blip(370,68,.071,gain); this.blip(276,52,.083,gain,.072);
    }
  }
  blip(start,end,duration,volume,delay=0,wave='triangle') {
    if (!this.master || !this.enabled) return;
    const ctx=this.ctx, now=ctx.currentTime+delay, source=ctx.createOscillator(), amp=ctx.createGain();
    source.type=wave; source.frequency.setValueAtTime(start,now);
    source.frequency.exponentialRampToValueAtTime(end,now+duration);
    amp.gain.setValueAtTime(0,now); amp.gain.linearRampToValueAtTime(volume,now+.005);
    amp.gain.exponentialRampToValueAtTime(.0001,now+duration);
    source.connect(amp).connect(this.master); source.start(now); source.stop(now+duration);
  }
  sweep(high,low,duration,volume,attack=.008) {
    const ctx=this.ctx, now=ctx.currentTime;
    const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), amp=ctx.createGain();
    src.buffer=this.noise; filter.type='bandpass'; filter.Q.value=.83;
    filter.frequency.setValueAtTime(high,now);
    filter.frequency.exponentialRampToValueAtTime(low,now+duration);
    amp.gain.setValueAtTime(0,now); amp.gain.linearRampToValueAtTime(volume,now+attack);
    amp.gain.exponentialRampToValueAtTime(.0001,now+duration);
    src.connect(filter).connect(amp).connect(this.master);
    src.start(now); src.stop(now+duration);
  }
  hit(event) {
    if (!this.master || !this.enabled) return;
    if (event==='touch'||event==='bounce') {
      this.sweep(2800,370,.36,.35);
      this.blip(1500,345,.29,.18); this.blip(197,39,.45,.52);
      this.blip(110,43,.34,.28,.071);
    } else if (event==='flock'||event==='strike') {
      this.blip(840,493,.18,.092,0,'sawtooth');
      this.blip(1180,687,.27,.067,.085,'sawtooth');
      if (event==='flock') return;
      this.sweep(1800,70,.55,.61); this.blip(248,37,.48,.53);
      for (const delay of [.09,.17,.29,.51,.59,.91]) this.blip(117,33,.127,.26,delay,'sawtooth');
    } else if (event==='lift') {
      this.sweep(260,1800,.96,.26,.25);
      for (const hz of [293,370,441]) this.blip(hz,hz*1.04,.87,.116,.03,'sawtooth');
    } else if (event==='ready') this.blip(784,1050,.21,.12);
    else if (event==='gantry') this.sweep(3400,110,.63,.52,.073);
    else if (event==='out') { this.sweep(930,85,.81,.48); this.blip(230,37,.5,.38); }
    else if (event==='near') {
      this.sweep(2100,320,.36,.23); this.blip(893,1840,.27,.19); this.blip(1710,1710,.47,.15,.097);
    } else {
      const hz=({ring:982,climb:1170,speed:1310,greaser:880,centerline:740,skim:609})[event];
      if (hz) { this.blip(hz,hz,.31,.18); this.blip(hz*1.5,hz*1.5,.41,.15,.065); }
    }
  }
}
