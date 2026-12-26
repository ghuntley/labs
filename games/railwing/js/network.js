import { clamp, mix, timetable } from './flight.js';

const axes = ['s','h','x','v','vx','vy','pitch','bank'];
export function encode(f, run) {
  const pose = { run, phase:f.phase, score:f.score, passes:f.passes };
  for (const k of axes) pose[k]=Math.round(f[k]*(k==='pitch'||k==='bank' ? 1000 : 100));
  return pose;
}
export function decode(state) {
  const pose = { ...state };
  for (const k of axes) pose[k]/=k==='pitch'||k==='bank' ? 1000 : 100;
  return pose;
}
export class Peer {
  constructor(name) { this.name=name; this.seq=-1; this.samples=[]; }
  push(member, now) {
    if (!member.state || member.seq<=this.seq) return;
    this.seq=member.seq;
    this.samples.push({ pose:decode(member.state), now });
    if (this.samples.length>6) this.samples.shift();
  }
  sample(now) {
    const t=now-110, frames=this.samples;
    while (frames.length>1 && frames[1].now<=t) frames.shift();
    const [a,b]=frames;
    if (!a) return;
    const p={ ...a.pose, name:this.name, live:true };
    // A climb still flies the old corridor. Keep rollout samples on deck
    // and cut, rather than blend, on takeoff, retry and the next final.
    p.leg=p.passes-(p.phase==='climb' ? 1 : 0);
    if (b && p.run===b.pose.run && p.passes===b.pose.passes && p.phase===b.pose.phase && Math.abs(p.s-b.pose.s)<12) {
      const u=clamp((t-a.now)/Math.max(1,b.now-a.now));
      for (const k of axes) p[k]=mix(p[k],b.pose[k],u);
    }
    return p;
  }
}

// The SDK resumes an existing seat. Only retry admission, and fence *both*
// callbacks and promises so a slow handshake can't resurrect a paused flight.
export class FlightRoom {
  constructor(client) {
    this.client=client;
    this.peers=new Map(); this.epoch=0; this.attempt=0;
    client.onStatus(status=>{
      if (status==='retrying'||status==='offline'||status==='closed') this.clear();
    });
    window.addEventListener('online',()=>this.join());
    window.addEventListener('offline',()=>this.clear());
  }
  clear() { this.start=null; this.peers.clear(); }
  get online() { return this.start!=null; }
  clock() {
    if (this.online) return Math.max(0,(this.client.now()-this.start)/1000);
  }
  train(clock=this.clock()) {
    if (clock!=null) return timetable(clock);
  }
  receive(view) {
    const others=new Set(), now=performance.now();
    const self=view.members.find(m=>m.playerId===this.client.playerId && m.online);
    if (!self) return this.clear();
    this.start=view.startsAt;
    for (const m of view.members) {
      if (!m.online || m.seatId===self.seatId) continue;
      others.add(m.seatId);
      if (!this.peers.has(m.seatId)) this.peers.set(m.seatId,new Peer(m.name));
      this.peers.get(m.seatId).push(m,now);
    }
    for (const id of this.peers.keys()) if (!others.has(id)) this.peers.delete(id);
  }
  field(now) { return [...this.peers.values()].map(p=>p.sample(now)).filter(Boolean); }
  play() { this.active=true; this.join(); }
  leave() {
    this.active=false; this.epoch++; clearTimeout(this.timer); this.clear();
    this.room?.leave(); this.room=null;
  }
  retry({code,retryAfterMs=0}) {
    if (['replaced','policy','player_changed','unauthorized','forbidden','closed'].includes(code)) this.stopped=true;
    // An offline hint can suppress retries, but mustn't veto a first join
    // or a valid snapshot: loopback works without an Internet connection.
    if (!this.active || this.stopped || navigator.onLine===false) return;
    const wait=Math.min(16000,850*2**this.attempt++)+Math.random()*300;
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>this.join(),Math.max(wait,retryAfterMs));
  }
  async join() {
    if (!this.active || this.stopped || this.room || this.joining || document.hidden) return;
    const epoch=this.epoch;
    let closed=false;
    const current=()=>epoch===this.epoch && !closed;
    this.joining=true;
    try {
      const handle=await this.client.joinLive('strip-v1',{
        onView:view=>{ if (current()) this.receive(view); },
        onClose:code=>{
          if (!current()) return;
          closed=true; this.room=null; this.clear(); this.retry({code});
        },
      });
      if (current()) { this.room=handle; this.attempt=0; }
      else if (!closed) handle.leave();
    } catch (err) {
      if (current()) { closed=true; this.clear(); this.retry(err); }
    } finally {
      this.joining=false;
      if (epoch!==this.epoch) this.join();
    }
  }
  send(f,run) { if (this.online) this.room?.send(encode(f,run)); }
}

// Offsets are relative to the hero aircraft, positive s is ahead. The same
// parametric formation works when the film clock is scrubbed backwards.
export function formation(f, time, offsets) {
  return offsets.map(({ x, s, h, bank=0, name, escort },i)=>{
    const a=time*1.2+i*3, along=f.s+s+Math.sin(a*.53)*2;
    let lateral=f.x+x+Math.sin(a)*.56;
    // The default escorts fan out around the uprights. Custom film slots
    // and live pilots retain their exact positions.
    const bridge=escort && f.course.gantry;
    if (bridge) {
      const side=Math.sign(x), clear=bridge.span+6;
      lateral+=side*Math.max(0,clear-side*lateral)*clamp((16-Math.abs(along-bridge.s))/12);
    }
    return { ...f, name:name || `Wing ${i+1}`, x:lateral, s:along,
      h:Math.max(.2,f.h+h+Math.sin(a*.82)*.42), bank:f.bank*.66+bank+.11*Math.cos(a),
      phase:'air',score:0 };
  });
}
export const wingmen=[{name:'Echo',x:-10.5,h:1.4,s:12,escort:true},{name:'Piper',x:11,h:2.1,s:18,escort:true}];
export const distantWingmen=wingmen.map(o=>({...o,s:o.s+17}));
