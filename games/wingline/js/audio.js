import { clamp, speed } from './flight.js';

export class Audio {
  constructor(enabled) { this.enabled=enabled; }
  unlock() {
    if(!this.enabled || this.failed) return;
    try {
      if(!this.ctx) {
        const c=this.ctx=new (window.AudioContext||window.webkitAudioContext)();
        this.master=c.createGain(); this.master.gain.value=.66; this.master.connect(c.destination);
        this.buffer=c.createBuffer(1,2*c.sampleRate,c.sampleRate);
        const noise=this.buffer.getChannelData(0);
        for(let i=0;i<noise.length;i++) noise[i]=Math.random()*2-1;
        this.wind=c.createBufferSource(); this.wind.buffer=this.buffer; this.wind.loop=true;
        this.filter=c.createBiquadFilter(); this.filter.type='lowpass'; this.filter.Q.value=.25;
        this.air=c.createGain(); this.air.gain.value=0;
        this.wind.connect(this.filter).connect(this.air).connect(this.master); this.wind.start();
      }
      if(this.ctx.state!=='running') this.ctx.resume().catch(()=>{});
    } catch {this.failed=true;this.ctx=null;}
  }
  toggle() {
    this.enabled=!this.enabled; this.unlock();
    if(this.ctx) this.master.gain.setTargetAtTime(this.enabled ? .66 : 0,this.ctx.currentTime,.018);
  }
  drive(p) {
    if(!this.ctx) return;
    const t=this.ctx.currentTime, u=p?clamp(speed(p)/350):0;
    this.wind.playbackRate.setTargetAtTime(.51+u*.82,t,.16);
    this.filter.frequency.setTargetAtTime(260+u*u*2870,t,.075);
    this.air.gain.setTargetAtTime(.55*u,t,.08);
  }
  sound(kind,from,to,duration,level,delay=0,attack=.015) {
    if(!this.enabled || !this.ctx) return;
    const c=this.ctx, t=c.currentTime+delay, g=c.createGain();
    const source=kind==='noise'?c.createBufferSource():c.createOscillator();
    let freq;
    if(kind==='noise') {
      const filter=c.createBiquadFilter(); filter.type='bandpass'; filter.Q.value=.64;
      source.buffer=this.buffer; source.connect(filter).connect(g); freq=filter.frequency;
    } else { source.type=kind; source.connect(g); freq=source.frequency; }
    freq.setValueAtTime(from,t); freq.exponentialRampToValueAtTime(to,t+duration);
    g.gain.setValueAtTime(.0001,t); g.gain.linearRampToValueAtTime(level,t+attack);
    g.gain.exponentialRampToValueAtTime(.0001,t+duration); g.connect(this.master);
    source.start(t);source.stop(t+duration+.01);
  }
  jet() {
    this.sound('noise',3200,110,1.65,1.27,0,.64);
    this.sound('triangle',690,85,1.38,.18,0,.61);
  }
  event(p) {
    if(p.phase==='done') {
      this.sound('noise',460,77,.8,1);
      if(p.landing==='Splashdown') return this.sound('noise',4200,1280,1.25,.84);
      for (const r of [1,1.25,1.5,2]) this.sound('triangle',392*r,392*r,1.14,.23,(r-1)*.39);
    } else if(p.phase==='chute') {
      this.sound('noise',3900,330,.34,1.48); this.sound('sine',164,42,.48,.58);
      this.sound('noise',330,1250,1.37,.75,.07,.22);
    } else if(p.points) {
      const hz=440*Math.pow(2,Math.min(12,p.streak-1)/12);
      this.sound('sine',hz,hz,.53,.29); this.sound('sine',hz*1.5,hz*1.5,.5,.14,.067);
      this.sound('noise',2600,310,.48,.49);
      if(p.note==='Proximity'||p.note==='Jet flyby') this.sound('sawtooth',147,48,.32,.093);
    } else this.sound('triangle',135,45,.45,.35);
  }
}
