// All sound, including the iOS playback-session primer, is synthesized locally.
const midi=n=>440*2**((n-69)/12);
const gestures=['pointerdown','touchstart','keydown'];
function silentMedia(){
  // A short mono PCM loop routes older iOS Web Audio through the media channel.
  const bytes=new Uint8Array(8044),v=new DataView(bytes.buffer);
  const text=(at,s)=>{for(let i=0;i<s.length;i++)bytes[at+i]=s.charCodeAt(i);};
  const u32=(at,n)=>v.setUint32(at,n,true),u16=(at,n)=>v.setUint16(at,n,true);
  text(0,'RIFF');u32(4,8036);text(8,'WAVEfmt ');u32(16,16);u16(20,1);u16(22,1);
  u32(24,8000);u32(28,8000);u16(32,1);u16(34,8);text(36,'data');u32(40,8000);bytes.fill(128,44);
  const el=new Audio('data:audio/wav;base64,'+btoa(String.fromCharCode(...bytes)));
  el.loop=true;el.setAttribute('playsinline','');return el;
}

export class AudioEngine {
  constructor(settings,onSuspended){
    this.settings=settings;this.onSuspended=onSuspended;this.ctx=null;this.tension=0;this.paused=false;
    this.unlock=this.unlock.bind(this);this.arm(true);
    this.ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
  }
  arm(enable){
    for(const name of gestures)window[enable?'addEventListener':'removeEventListener'](name,this.unlock,true);
  }
  unlock(){
    try {
      if(!this.ctx){
        const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
        if(this.ios){
          try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch{}
          this.primer=silentMedia();
        }
        const c=this.ctx=new AC({latencyHint:'interactive'});
        this.master=c.createGain();this.master.connect(c.destination);
        this.music=c.createGain();this.sfx=c.createGain();this.music.connect(this.master);this.sfx.connect(this.master);
        this.noise=c.createBuffer(1,c.sampleRate,c.sampleRate);
        const ch=this.noise.getChannelData(0);for(let i=0;i<ch.length;i++)ch[i]=Math.random()*2-1;
        c.onstatechange=()=>this.stateChanged();
        this.beat=0;this.next=c.currentTime+.06;this.mix();
        setInterval(()=>this.schedule(),55);
      }
      if(this.primer?.paused&&!this.settings.muted)this.primer.play().catch(()=>{});
      const c=this.ctx;
      if(c.state!=='running')c.resume().then(()=>this.stateChanged()).catch(()=>this.stateChanged());
      const source=c.createBufferSource();source.buffer=c.createBuffer(1,1,c.sampleRate);source.connect(c.destination);source.start();
      this.stateChanged();
    }catch{this.onSuspended(true);}
  }
  stateChanged(){
    const asleep=this.ctx.state!=='running';this.arm(asleep);this.onSuspended(asleep&&!this.settings.muted);
  }
  mix(){
    if(!this.ctx)return;
    const t=this.ctx.currentTime,s=this.settings;
    this.master.gain.setTargetAtTime(s.muted||document.hidden?0:.72,t,.015);
    this.sfx.gain.setTargetAtTime(s.sfx/100,t,.02);
    this.music.gain.setTargetAtTime(s.music/100*(this.paused?.38:1),t,.06);
    if(s.muted||document.hidden)this.primer?.pause();
    this.stateChanged();
  }
  tone(bus,f,t,d,vol,wave='sine',to=f,attack=.004){
    const c=this.ctx,o=c.createOscillator(),g=c.createGain();o.type=wave;
    o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+d);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+d);
    o.connect(g);g.connect(bus);o.start(t);o.stop(t+d+.02);
  }
  hiss(bus,t,d,vol,hz,q=.7){
    const c=this.ctx,n=c.createBufferSource(),filter=c.createBiquadFilter(),g=c.createGain();
    n.buffer=this.noise;filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=q;
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+d);
    n.connect(filter);filter.connect(g);g.connect(bus);n.start(t,Math.random()*.27);n.stop(t+d);
  }
  schedule(){
    const c=this.ctx;
    if(c.state!=='running'||document.hidden||this.settings.muted)return;
    if(this.next<c.currentTime)this.next=c.currentTime+.015;
    const bass=[[38,41,45,49],[43,46,50,44],[41,45,48,40],[45,48,52,39]];
    const harmony=[[53,57,60,64],[53,58,62,69],[52,57,60,67],[55,58,61,64]];
    const melody=[74,0,77,0,0,76,74,69,70,0,0,72,0,67,0,0,69,72,0,0,76,77,76,0,73,0,69,0,67,0,64,0];
    while(this.next<c.currentTime+.18){
      const t=this.next,i=this.beat%8,bar=Math.floor(this.beat/8)%4,delay=60/(103+this.tension*15);
      const pluck=(note,time,vol,len)=>{
        const f=midi(note);this.tone(this.music,f,time,len,vol);this.tone(this.music,f*2.01,time,len*.47,vol*.36);
        this.tone(this.music,f*3.97,time,.13,vol*.13);
      };
      if(!(i%2)){
        const f=midi(bass[bar][i/2]);
        this.tone(this.music,f*1.07,t,.48,.38,'triangle',f*.97);
        this.tone(this.music,f,t,.61,.24);this.hiss(this.music,t,.08,.09,610);
      }
      this.hiss(this.music,t,i%2?.08:.12,i%2?.053:.093,7600,1.2);
      if(i===2||i===6)this.hiss(this.music,t,.28,.16,3200,.5);
      if(i===1||i===6)harmony[bar].forEach((n,j)=>pluck(n,t+j*.017,.075,.68));
      const note=melody[this.beat%32];if(note&&this.beat%64<32)pluck(note,t,.107,.56);
      if(this.tension>.06){
        this.tone(this.music,midi(harmony[bar][i%4]+12),t,.23,.125*this.tension,'triangle');
        this.tone(this.music,105,t,.15,.22*this.tension,'sine',41);
      }
      this.next+=delay*(i%2?.4:.6);this.beat++;
    }
  }
  play(name){
    if(!this.ctx||this.settings.muted||!this.settings.sfx)return;
    const t=this.ctx.currentTime,b=this.sfx;
    const tone=(hz,at,d,v,to=hz,type='sine')=>this.tone(b,hz,t+at,d,v,type,to);
    const noise=(at,d,v,hz,q)=>this.hiss(b,t+at,d,v,hz,q);
    const chime=(notes,length)=>notes.forEach((n,i)=>{tone(midi(n),i*.09,length,.32);tone(midi(n)*2.01,i*.09,length*.39,.08);});
    switch(name){
      case 'ui':tone(500,0,.1,.17,720);break;
      case 'loot':for(let i=0;i<4;i++)tone(910+i*132,i*.05,.087,.21,1790+i*106,'triangle');break;
      case 'stash':chime([67,74,79,83],.52);break;
      case 'sunrise':chime([62,66,69,74,78,81],1.45);break;
      case 'lid':tone(194,0,.52,.34,96,'triangle');noise(0,.22,.38,2424);tone(524,0,.47,.19,481);tone(1003,.02,.33,.1);for(let i=0;i<7;i++)noise(.15+i*.034,.11,.13,3100+Math.random()*2100);break;
      case 'can':case 'rattle':{
        const f=name==='can'?960:404;
        for(let i=0;i<3;i++){tone(f+i*82,i*.06,.17,.16,f*.8,'triangle');noise(i*.06,.086,.21,4600);}break;
      }
      case 'buzz':tone(130,0,.26,.085,112,'sawtooth');noise(.01,.073,.31,3600);break;
      case 'bark':for(const a of [0,.19]){tone(265,a,.17,.25,86,'sawtooth');tone(435,a,.2,.17,182,'triangle');noise(a,.18,.28,925);}break;
      case 'gasp':noise(0,.34,.24,1620);tone(292,0,.28,.145,564,'triangle');break;
      case 'dash':noise(0,.25,.42,890);noise(.03,.14,.24,2400);break;
      case 'gravel':for(let i=0;i<5;i++)noise(i*.021,.08,.14,2200+Math.random()*2700);break;
      case 'splash':noise(0,.23,.18,890);tone(400,0,.1,.1,960);break;
      case 'caught':tone(310,0,.55,.33,65,'triangle');tone(204,.1,.6,.24,44,'triangle');noise(0,.4,.28,449);break;
    }
  }
}
