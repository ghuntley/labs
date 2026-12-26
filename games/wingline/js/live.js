import { exact, count } from '../../progress.js';
import { clamp, mix, pilot } from './flight.js';

export const records = {
  initial: { score: 0, streak: 0 }, legacy: () => null,
  valid: d => exact(d, 'score', 'streak') && count(d.score, 26840) && d.score % 10 === 0 && count(d.streak, 18),
  describe: d => `${d.score} points · ${d.streak} gate streak`,
};
const phases = ['exit','fly','chute','done'];
export function encode(p, run) {
  return { run, phase:phases.indexOf(p.phase), x:Math.round(p.x*100), s:Math.round(p.s*100),
    h:p.phase==='done'?0:Math.max(1,Math.round(p.h*100)), bank:Math.round(p.bank*1000), pitch:Math.round(p.pitch*1000),
    tuck:Math.round(p.tuck*100), open:Math.round(p.open*100), gates:p.gates, score:p.score };
}
const axes = ['x','h','s','bank','pitch','open','tuck'];
export class Stream {
  constructor(member) {
    this.seat=member.seatId; this.samples=[]; this.seq=-1;
    this.pose=Object.assign(pilot(),{name:member.name,seat:this.seat});
  }
  push(m,now) {
    if (!m.state || this.seq>=m.seq) return;
    this.seq=m.seq;
    this.samples.push({p:m.state,now});
    if(this.samples.length>6) this.samples.shift();
  }
  sample(now) {
    const t=now-110, frames=this.samples;
    while(frames.length>1 && frames[1].now<=t) frames.shift();
    const a=frames[0], b=frames[1];
    if(!a) return;
    const p=this.pose;
    const smooth=b && a.p.run===b.p.run && b.now-a.now<450;
    const u=smooth?clamp((t-a.now)/Math.max(b.now-a.now,1)):0;
    for(const key of axes) p[key]=(u?mix(a.p[key],b.p[key],u):a.p[key])/(key==='bank'||key==='pitch'?1000:100);
    p.phase=phases[a.p.phase]; p.score=a.p.score; p.run=a.p.run;
    return p;
  }
}
// A run never waits on a seat. Fence late handshakes on pause, leave SDK
// transport resumption alone and back off only on admission/room failure.
export class Field {
  constructor(client,status) {
    this.client=client; this.status=status; this.streams=new Map(); this.peers=[];
    this.errors=this.epoch=0;
    client.onStatus(s=>{if (['offline','retrying','closed'].includes(s)) this.clear();});
    window.addEventListener('offline',()=>this.clear());
    window.addEventListener('online',()=>this.join());
  }
  clear() {
    this.streams.clear(); this.online=false; this.peers.length=0; this.status(0);
  }
  receive({members},now=performance.now()) {
    const online=members.filter(m=>m.online), self=online.find(m=>m.playerId===this.client.playerId);
    if (!self) return this.clear();
    this.online=true;
    for (const id of this.streams.keys()) if (!online.some(m=>m.seatId===id)) this.streams.delete(id);
    for(const m of online) if(m!==self) {
      if(!this.streams.has(m.seatId)) this.streams.set(m.seatId,new Stream(m));
      this.streams.get(m.seatId).push(m,now);
    }
    this.status(online.length);
  }
  sample(now) {
    let n=0;
    for(const s of this.streams.values()) {
      const p=s.sample(now);
      if(p) this.peers[n++]=p;
    }
    this.peers.length=n; return this.peers;
  }
  play() { this.active=true; this.join(); }
  send(p,run) { if(this.online) this.room?.send(encode(p,run)); }
  leave() {
    this.active=false; this.epoch++; clearTimeout(this.timer); this.clear();
    this.room?.leave(); this.room=null;
  }
  async join() {
    if(!this.active || this.room || this.joining || this.stopped || document.hidden) return;
    this.joining=true;
    const epoch=this.epoch;
    let closed=false;
    const current=()=>epoch===this.epoch && !closed;
    const retry=(reason,after=0)=>{
      if(!current()) return;
      closed=true; this.room=null; this.clear();
      if(['policy','player_changed','replaced','unauthorized','forbidden','closed'].includes(reason)) {
        this.stopped=true; return;
      }
      const wait=Math.min(16000,820*2**this.errors++)+Math.random()*300;
      clearTimeout(this.timer); this.timer=setTimeout(()=>this.join(),Math.max(wait,after));
    };
    try {
      const room=await this.client.joinLive('gulf-v1',{
        onView:view=>{if(current()) this.receive(view);},onClose:reason=>retry(reason),
      });
      if(current()) { this.room=room; this.errors=0; }
      else if(!closed) room.leave();
    } catch(error) { retry(error.code,error.retryAfterMs); }
    finally { this.joining=false; if(this.epoch!==epoch) this.join(); }
  }
}
