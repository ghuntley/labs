// Engine orders, wind and short contact cues only. Start on a user gesture.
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
    const samples=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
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
    const now=this.ctx.currentTime, rpm=29+f.throttle*.46;
    this.master.gain.setTargetAtTime(.64,now,.08);
    for (const {osc,order} of this.tones) osc.frequency.setTargetAtTime((rpm+.42*Math.sin(now*26))*order,now,.088);
    this.motor.frequency.setTargetAtTime(rpm*9.5,now,.1);
    this.wind.gain.setTargetAtTime(.016+(train.speed+f.v)*.0017,now,.11);
    const tie=Math.floor(train.distance/12);
    if (this.tie!==tie) {
      this.tie=tie;
      const gain=.086/(1+.28*f.h);
      this.blip(370,68,.071,gain); this.blip(276,52,.083,gain,.072);
    }
  }
  blip(start,end,duration,volume,delay=0) {
    if (!this.master || !this.enabled) return;
    const ctx=this.ctx, now=ctx.currentTime+delay, source=ctx.createOscillator(), amp=ctx.createGain();
    source.type='triangle'; source.frequency.setValueAtTime(start,now);
    source.frequency.exponentialRampToValueAtTime(end,now+duration);
    amp.gain.setValueAtTime(0,now); amp.gain.linearRampToValueAtTime(volume,now+.005);
    amp.gain.exponentialRampToValueAtTime(.0001,now+duration);
    source.connect(amp).connect(this.master); source.start(now); source.stop(now+duration);
  }
  hit(event) {
    if (event==='touch'||event==='bounce') {
      this.blip(1500,345,.29,.18); this.blip(210,42,.38,.36);
    } else if (event==='lift') {
      [588,880,1318].forEach((hz,i)=>this.blip(hz,hz,.46,.18,i*.086));
    } else if (event==='ready') this.blip(784,1050,.21,.12);
    else if (event==='out') this.blip(230,37,.5,.4);
  }
}
