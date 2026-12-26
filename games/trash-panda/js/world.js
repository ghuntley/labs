import { makeLevel, LOOT } from './levels.js';
import { clamp, TAU } from './ink.js';
import { sight, litBy, angleDiff } from './lighting.js';
import { tuning } from './tuning.js';

const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const towards=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const edge=(p,b)=>Math.hypot(Math.max(0,Math.abs(p.x-b.x)-b.w/2),Math.max(0,Math.abs(p.y-b.y)-b.h/2));
const decay=(v,dt)=>Math.max(0,v-dt);
const closest=(p,arr,limit,measure=dist)=>{
  let best=null;
  for(const obj of arr){const d=measure(p,obj);if(d<=limit){limit=d;best=obj;}}
  return best;
};
function move(obj,dx,dy,blocks,r=13){
  // Resolve one axis at a time, so skimming a fence or a bin doesn't stick.
  for(const axis of ['x','y']){
    obj[axis]+=axis==='x'?dx:dy;
    for(const b of blocks){
      if(Math.abs(obj.x-b.x)>=b.w/2+r || Math.abs(obj.y-b.y)>=b.h/2+r)continue;
      const span=(axis==='x'?b.w:b.h)/2+r;
      obj[axis]=b[axis]+(obj[axis]<b[axis]?-span:span);
    }
  }
}

// A small shared walkability grid is used only when a direct pursuit is obstructed.
class Paths {
  constructor(level){
    this.cols=Math.ceil(level.width/24);this.rows=Math.ceil(level.height/24);
    this.clear=new Uint8Array(this.cols*this.rows);
    for(let i=0;i<this.clear.length;i++){
      const p=this.at(i);
      this.clear[i]=!level.blocks.some(b=>Math.abs(p.x-b.x)<b.w/2+15&&Math.abs(p.y-b.y)<b.h/2+15);
    }
  }
  at(i){return {x:(i%this.cols)*24+12,y:Math.floor(i/this.cols)*24+12};}
  next(a,target,blocks){
    const start=Math.floor(a.y/24)*this.cols+Math.floor(a.x/24);
    const prev=new Int16Array(this.clear.length).fill(-1),queue=[start];
    let best=start,d=Infinity;prev[start]=start;
    for(let j=0;j<queue.length;j++){
      const u=queue[j],delta=dist(this.at(u),target);
      if(delta<d){best=u;d=delta;if(d<22)break;}
      for(const v of [u-1,u+1,u-this.cols,u+this.cols])if(this.clear[v]&&prev[v]===-1){prev[v]=u;queue.push(v);}
    }
    while(best!==start&&!sight(blocks,a,this.at(best),13))best=prev[best];
    return this.at(best);
  }
}

function actor({kind,route}){
  const dog=kind==='dog'||kind==='hound',rival=kind==='rival';
  const angle=towards(route[0],route[1]);
  return {kind,route,dog,rival,...route[0],index:1,angle,walk:0,sleep:dog,
    target:null,interest:0,lured:0,alert:0,notice:0,wait:0,think:0,waypoint:null,steal:0,prize:null,
    beam:dog||rival?null:{on:true,kind:'torch',r:kind==='security'?306:262,arc:kind==='security'?.93:.81,...route[0],angle}};
}
export class World {
  constructor(night,upgrades={},audio=()=>{},bank=()=>{},seed){
    this.level=makeLevel(night,seed);this.up=upgrades;this.sound=audio;this.bank=bank;
    this.time=0;this.left=this.level.seconds;this.score=0;this.caps=0;this.banked=0;this.streak=0;this.streakLeft=0;
    this.result=null;this.ending=0;this.shake=0;this.hitstop=0;this.flash=0;
    this.player={...this.level.start,angle:0,walk:0,speed:0,tail:Math.PI,tailV:0,inv:0,hearts:3,
      bag:[],load:0,max:4+(upgrades.pouch||0),cans:3+(upgrades.cans||0),canCD:0,seen:0,
      hidden:null,dash:0,cd:0,hideLock:0,step:0,prying:null};
    this.actors=this.level.patrols.map(actor);this.paths=new Paths(this.level);
    this.highBlocks=this.level.blocks.filter(b=>!b.stock); // A lob can clear a low bin.
    this.rings=[];this.bits=[];this.trails=[];this.texts=[];this.cans=[];this.loose=[];
    this.clearInput();
    this.context();
  }
  clearInput(){
    this.queued=null;
    this.rummageHeld=false;
    this.heldTarget=null;
    this.coverAngle=null;
  }
  context(){
    const p=this.player,blocks=this.level.blocks;
    // Check the nearest point on the footprint instead of the center, so walls
    // block a reach without the bin itself occluding the player's hands.
    const reachable=(b,range)=>edge(p,b)<=range&&sight(blocks,p,{
      x:clamp(p.x,b.x-b.w/2,b.x+b.w/2),y:clamp(p.y,b.y-b.h/2,b.y+b.h/2)
    });
    const {coverReachPx,rummageReachPx}=tuning;
    this.hideout=closest(p,blocks.filter(b=>b.hide&&reachable(b,coverReachPx)),coverReachPx,edge);
    this.bin=closest(p,this.level.bins.filter(b=>!b.open&&reachable(b,rummageReachPx)),rummageReachPx,edge);
    this.item=closest(p,this.loose.filter(item=>sight(blocks,p,item)),rummageReachPx);
    this.nearDen=dist(p,this.level.den)<65;
  }
  label(at,text,color='#ffde60',height=52,life=1.32,icon=null){
    this.texts.push({x:at.x,y:at.y-height,text,color,life,total:life,icon});
  }
  bitsAt(p,n,type='paper'){
    for(let i=0;i<n;i++)this.bits.push({x:p.x,y:p.y-18,vx:(Math.random()-.5)*205,vy:-70-Math.random()*145,
      spin:Math.random()*TAU,i,type,life:.55+Math.random()*.49});
  }
  ring(p,r,color='#cde4ff',loud=false,lure=false){
    this.rings.push({x:p.x,y:p.y,r,color,life:1,total:loud?.8:.45,loud});
    for(const a of this.actors){
      if(a.rival||(!lure&&a.lured>0))continue;
      if(dist(p,a)>r*(a.dog?1.35:1))continue;
      if(a.interest<=0||a.sleep)this.sound(a.dog?'bark':'gasp');
      a.sleep=false;a.target={x:p.x,y:p.y};a.interest=lure?5:loud?3.2:1.25;a.wait=0;a.think=0;
      if(lure){a.lured=4;a.alert=0;}
    }
  }
  value(id){
    const bonus=clamp(this.level.night-4,0,20)*.15;
    return Math.round(LOOT[id].value*(1+bonus));
  }
  grab(id,origin){
    const p=this.player,food=LOOT[id];
    if(p.load+food.weight>p.max)return false;
    p.load+=food.weight;p.bag.push(id);this.sound('loot');
    this.label(origin,`+$${this.value(id)} ${food.name.toUpperCase()}!`,'#ffdf5a',76,1.42,id);
    this.bitsAt(origin,11,'spark');return true;
  }
  missRummage(){
    if(!this.nearDen)this.label(this.player,'MOVE CLOSER','#f6ecc9',tuning.missLabelHeightPx,tuning.missLabelSec);
  }
  rummage(dt,pressed){
    const p=this.player;
    if(pressed&&!p.prying){
      this.heldTarget=this.item||this.bin;
      if(this.item){
        if(this.grab(this.item.id,this.item))this.loose.splice(this.loose.indexOf(this.item),1);
        else this.label(p,'BANK AT THE DEN','#67ffda');
        return;
      }
      if(this.bin){
        if(p.load===p.max){this.label(p,'POUCH FULL!','#67ffda');return;}
        p.prying=this.bin;this.sound('rattle');
      }else this.missRummage();
    }
    const b=p.prying;
    if(!b)return;
    if(edge(p,b)>tuning.pryReleasePx){b.pry=0;p.prying=null;return;}
    p.angle=towards(p,b);
    b.pry+=dt*(1+.2*(this.up.claws||0))/(b.kind==='dumpster'?.95:.66);
    if(b.pry<1)return;
    b.pry=0;b.open=true;b.hide=b.kind==='dumpster';b.wobble=.62;p.prying=null;
    this.sound('lid');this.bitsAt(b,17);this.shake=.085;
    this.ring(b,b.hide?313:229,'#ffd567',true);
    if(b.stock.length>1)this.label(b,'DOUBLE HAUL!','#76ffdc',111);
    b.stock.forEach((id,i)=>{
      if(this.grab(id,{x:b.x,y:b.y+26*i}))return;
      const a=towards(b,p)+i*.5;
      const drop={id,x:p.x,y:p.y};move(drop,Math.cos(a)*30,Math.sin(a)*30,this.level.blocks,7);
      this.loose.push(drop);this.label(p,'NO ROOM!','#ff9763',46);
    });
  }
  deposit(){
    const p=this.player;
    this.streak=this.streakLeft>0?Math.min(5,this.streak+1):1;this.streakLeft=22;
    const mult=1+(this.streak-1)*.25;
    const score=Math.round(p.bag.reduce((v,id)=>v+this.value(id),0)*mult);
    const caps=p.bag.reduce((v,id)=>v+LOOT[id].caps,0);
    this.score+=score;this.caps+=caps;this.banked+=p.bag.length;
    this.bank({score:this.score,caps,items:p.bag.length});
    this.texts=this.texts.filter(t=>dist(t,this.level.den)>235);
    this.label(this.level.den,`BANKED $${score}  ×${mult}`,'#71ffdd',135,1.8);
    this.label(this.level.den,`+${caps} CAP${caps===1?'':'S'}`,'#ffd55d',109,1.8,'caps');
    this.bitsAt(this.level.den,24,'spark');this.sound('stash');
    p.bag=[];p.load=0;
    if(this.banked>=this.level.goal)this.finish('clear');
  }
  // Only the newest *blocked* command can survive this step. Simultaneous
  // legal actions (e.g. moving, rolling and tossing) still work together.
  actionsForStep(dt,input){
    const p=this.player;
    // Only a fresh press can arm a hold after getting caught or pausing.
    this.rummageHeld=!!(input.rummageHeld&&(input.rummage||this.rummageHeld));
    const press=input.latest||(input.dash?'dash':input.toss?'toss':input.rummage?'rummage':null);
    const queued=press?null:this.queued;
    this.queued=null;
    const key=press||queued?.key;
    if(!key||p.hidden)return input;

    let waitSec,windowSec;
    if(key==='rummage'){
      if(!tuning.rummageBufferEnabled||p.prying)return input;
      windowSec=tuning.rummageBufferSec;
      waitSec=this.item||this.bin?p.dash:Infinity;
    }else{
      if(!tuning.actionBufferEnabled||(key==='toss'&&!p.cans))return input;
      // A buffered roll must never turn into a hide or vice versa.
      if(key==='dash'&&queued&&queued.cover!==this.hideout)return input;
      windowSec=tuning.actionBufferSec;
      waitSec=key==='toss'?p.canCD:Math.max(p.dash,this.hideout?0:p.cd);
    }
    // Cooldowns tick down before the move. Compare the actual time to
    // readiness, not a rounded number of simulation steps.
    const leftSec=queued?.leftSec??windowSec;
    if(!this.hitstop&&waitSec<=Math.min(dt,leftSec))return queued?{...input,[key]:true}:input;
    if(leftSec>=dt)this.queued={key,leftSec:leftSec-dt,cover:this.hideout};
    else if(key==='rummage'&&!p.dash)this.missRummage();
    return press?{...input,[key]:false}:input;
  }
  action(input){
    const p=this.player;
    if(input.dash&&!p.dash){
      if(this.hideout){
        this.clearInput();
        p.hidden=this.hideout;p.hideLock=tuning.coverLatchEnabled?0:tuning.legacyHideLockSec;
        if(Math.hypot(input.x,input.y)>tuning.coverExitRatio)this.coverAngle=Math.atan2(input.y,input.x);
        this.sound('dash');this.bitsAt(p,5,'leaves');
        if(p.prying){p.prying.pry=0;p.prying=null;}
        return;
      }
      if(!p.cd){
        if(p.prying){p.prying.pry=0;p.prying=null;}
        p.dash=tuning.dashDurationSec;p.cd=tuning.dashCooldownSec;this.sound('dash');
        if(p.seen>.6){this.hitstop=.048;this.shake=.095;this.label(p,'CLOSE CALL!','#ffcc4d');}
      }
    }
    if(input.toss&&!p.canCD){
      if(!p.cans){this.label(p,'OUT OF CANS','#ffc979');return;}
      p.cans--;p.canCD=tuning.tossCooldownSec;this.sound('dash');
      this.cans.push({x:p.x,y:p.y,vx:Math.cos(p.angle)*461,vy:Math.sin(p.angle)*461,t:0,z:10,bounces:0});
    }
  }
  movePlayer(dt,input){
    const p=this.player;
    for(const key of ['inv','cd','dash','canCD','hideLock','step'])p[key]=decay(p[key],dt);
    const strength=Math.min(1,Math.hypot(input.x,input.y));
    if(p.hidden){
      // Holding the approach direction is not an order to leave cover.
      const moving=strength>tuning.coverExitRatio;
      if(!moving)this.coverAngle=null;
      const turned=this.coverAngle===null||Math.abs(angleDiff(Math.atan2(input.y,input.x),this.coverAngle))>=tuning.coverTurnRad;
      const leave=moving&&(tuning.coverLatchEnabled?turned:!p.hideLock);
      if(!input.dash&&!leave)return;
      p.hidden=null;this.coverAngle=null;this.sound('dash');this.bitsAt(p,5,'leaves');
      input={...input,dash:false};
    }
    if(strength&&!p.dash)p.angle=Math.atan2(input.y,input.x);
    this.action(input);if(p.hidden)return;
    const target=this.item||this.bin;
    if(!this.rummageHeld||!target)this.heldTarget=null;
    const hold=this.rummageHeld&&target&&this.heldTarget!==target;
    if(!p.dash)this.rummage(dt,input.rummage||hold);
    const x=p.x,y=p.y;
    const speed=p.dash?tuning.dashSpeedPxPerSec:p.prying?0:
      strength*tuning.scurrySpeedPxPerSec*(1-p.load*tuning.loadPenaltyRatioPerSlot);
    move(p,Math.cos(p.angle)*speed*dt,Math.sin(p.angle)*speed*dt,this.level.blocks);
    p.speed=Math.hypot(p.x-x,p.y-y)/dt;p.walk+=p.speed*dt*.091;
    const delta=angleDiff(p.angle+Math.PI+.24*Math.sin(this.time*4+p.walk*.16),p.tail);
    p.tailV+=(delta*115-p.tailV*15)*dt;p.tail+=p.tailV*dt;
    if(p.dash){
      this.trails.push({x,y,angle:p.angle,life:.2});
    }else if(p.speed>3 && !p.step){
      const zone=this.level.zones.find(b=>edge(p,b)<2);
      const gravel=zone?.kind==='gravel',water=zone?.kind==='puddle',fast=strength>tuning.scurryThresholdRatio;
      const r=(gravel?(fast?241:111):water?102:fast?71:18)*(1+p.load*.085)*(1-.22*(this.up.paws||0));
      if(gravel||water||fast)this.ring(p,r,gravel?'#ffca79':water?'#8ae8ff':'#adbcd9',gravel);
      if(gravel||water)this.sound(gravel?'gravel':'splash');
      p.step=fast?(gravel?.26:.21):.44;
    }
    this.context();
    // A tap just outside reach can land on this move. Start the pry now,
    // without crediting it for time spent walking up to the bin.
    if(this.queued?.key==='rummage'&&!p.dash&&(this.bin||this.item)){
      this.queued=null;
      this.rummage(0,true);
    }
    if(this.nearDen&&p.bag.length)this.deposit();
  }
  projectiles(dt){
    for(const can of this.cans){
      const {x,y}=can;
      can.t+=dt;move(can,can.vx*dt,can.vy*dt,this.highBlocks,5);
      if(Math.abs(can.x-x-can.vx*dt)>.1)can.vx*=-.56;
      if(Math.abs(can.y-y-can.vy*dt)>.1)can.vy*=-.56;
      const start=[0,.42,.65][can.bounces],end=[.42,.65,.8][can.bounces];
      can.z=Math.sin(Math.PI*(can.t-start)/(end-start))*52/(1+can.bounces*1.5);
      if(can.t>=end){
        this.ring(can,can.bounces?255:490,'#ffb83b',true,true);this.sound('can');
        can.bounces++;can.vx*=.62;can.vy*=.62;
      }
    }
    this.cans=this.cans.filter(can=>can.bounces<3);
  }
  navigate(a,target,speed,dt){
    const blocks=this.level.blocks;
    a.think-=dt;
    if(a.think<=0){
      a.waypoint=sight(blocks,a,target,14)?null:this.paths.next(a,target,blocks);a.think=.35;
    }
    if(a.waypoint&&dist(a,a.waypoint)<6){a.waypoint=null;a.think=0;}
    const dir=towards(a,a.waypoint||target);
    a.angle+=angleDiff(dir,a.angle)*Math.min(1,dt*6);
    const x=a.x,y=a.y;
    move(a,Math.cos(dir)*speed*dt,Math.sin(dir)*speed*dt,blocks);
    a.walk+=Math.hypot(x-a.x,y-a.y)*.092;
  }
  rival(a,dt){
    const p=this.player;
    a.steal=decay(a.steal,dt);
    if(a.prize){
      // Stolen food can be intercepted, or recovered from the bandit's drop site.
      const escape=a.route[a.index];
      if(dist(a,escape)<28||a.steal<5||(a.steal<8.4&&dist(p,a)<26&&!p.hidden)){
        this.loose.push({x:a.x,y:a.y,id:a.prize,recovered:true});a.prize=null;
        this.label(a,'DROPPED!','#ffce56');a.index=(a.index+1)%a.route.length;
      }else this.navigate(a,escape,148,dt);
      return;
    }
    const loot=closest(a,this.loose.filter(item=>!item.recovered),860);
    const exposed=!p.hidden&&p.bag.length&&!p.inv&&!a.steal&&!p.dash;
    const target=loot||(exposed?p:a.route[a.index]);
    if(dist(a,target)>29){this.navigate(a,target,exposed?100:74,dt);return;}
    if(loot){a.prize=loot.id;this.loose.splice(this.loose.indexOf(loot),1);}
    else if(exposed){a.prize=p.bag.pop();p.load-=LOOT[a.prize].weight;this.shake=.11;}
    if(a.prize){this.label(a,'SNATCH!','#ff926a');this.sound('loot');a.steal=9;}
    a.index=(a.index+1)%a.route.length;a.think=0;
  }
  hazards(dt){
    const p=this.player,{blocks,lights,night}=this.level;
    const visible=!p.hidden&&!p.inv&&!p.dash;
    let danger=0,exposed=false;
    for(const l of lights){
      if(l.kind==='flood'){
        l.timer=decay(l.timer,dt);
        if(visible&&dist(l,p)<222&&sight(blocks,l,p)&&Math.abs(angleDiff(towards(l,p),l.angle))<l.arc*.58){
          if(!l.on){l.timer=3.9;this.sound('buzz');this.ring(l,270,'#bfeaff',true);}
          l.timer=Math.max(l.timer,2);
        }
        l.on=l.timer>0;
      }
      if(visible&&litBy(blocks,l,p)){
        exposed=true;
        if(l.kind==='flood')danger=.56;
        else if(l.kind==='porch')danger=Math.max(danger,.25);
      }
    }
    for(const a of this.actors){
      if(a.rival){this.rival(a,dt);continue;}
      const d=dist(a,p),los=visible&&sight(blocks,a,p);
      a.interest=decay(a.interest,dt);a.alert=decay(a.alert,dt);a.lured=decay(a.lured,dt);a.wait=decay(a.wait,dt);
      if(a.sleep){
        if(los&&d<56){a.sleep=false;this.sound('bark');}else continue;
      }
      const sees=los&&((a.dog?d<(a.kind==='hound'?204:160):d<65||litBy(blocks,a.beam,p))&&(!a.lured||d<43));
      a.notice=sees?Math.min(.45,a.notice+dt):decay(a.notice,dt*2);
      if(sees){
        if(a.notice>.26||a.alert||d<65){
          if(!a.alert){this.sound(a.dog?'bark':'gasp');a.think=0;}
          a.alert=1.15;a.interest=2.65;a.wait=0;a.target={x:p.x,y:p.y};
        }
        danger=Math.max(danger,(d<44?1.55:a.dog?.7:.79)*(exposed?1.32:1));
      }
      const target=a.interest?a.target:a.route[a.index];
      if(dist(a,target)<(a.interest?23:14)){
        if(!a.interest){a.index=(a.index+1)%a.route.length;a.wait=.9;a.think=0;}
        else if(!a.alert)a.angle+=dt*1.15;
      }else if(!a.wait){
        const speed=(a.dog?a.alert?142:101:a.alert?107:a.interest?83:49)*Math.min(1.42,1+.038*(night-1));
        this.navigate(a,target,speed,dt);
      }
      if(a.beam){
        const sweep=a.alert?0:Math.sin(this.time*1.83+a.index)*.68;
        Object.assign(a.beam,{x:a.x,y:a.y-12,angle:a.alert?towards(a,a.target):a.angle+sweep,alert:!!a.alert});
      }else if(!a.interest&&dist(a,a.route[0])<24)a.sleep=true;
    }
    p.seen=clamp(p.seen+dt*(danger?danger*(1-.16*(this.up.fur||0))*(p.speed<95?.85:1)*(1+Math.min(.4,.025*(night-1))):p.hidden?-1.5:-.52),0,1);
    if(p.seen>=1)this.caught();
  }
  caught(){
    this.clearInput();
    const p=this.player;
    p.hearts--;p.inv=2.3;p.seen=0;this.shake=.36;this.hitstop=.115;this.flash=.43;this.streakLeft=0;
    if(p.prying){p.prying.pry=0;p.prying=null;}
    if(p.bag.length){const id=p.bag.pop();p.load-=LOOT[id].weight;this.loose.push({x:p.x,y:p.y,id});}
    for(const a of this.actors){a.notice=0;a.alert=0;a.interest=0;a.think=0;}
    this.label(p,'BUSTED!','#ff6c70');this.sound('caught');this.bitsAt(p,15,'leaves');
    const shadow=closest(p,this.level.blocks.filter(b=>b.hide),360)||this.level.den;
    this.knock={x:Math.cos(towards(p,shadow))*380,y:Math.sin(towards(p,shadow))*380,time:.26};
    if(!p.hearts)this.finish('caught');
  }
  finish(reason){
    this.clearInput();
    this.result=reason;this.ending=reason==='clear'?1.55:.95;
    if(reason==='clear')this.player.seen=0;
    if(reason!=='caught')this.sound('sunrise');
  }
  updateEffects(dt){
    this.shake=decay(this.shake,dt);this.flash=decay(this.flash,dt);
    for(const b of this.level.bins)b.wobble=decay(b.wobble,dt);
    for(const bit of this.bits){bit.x+=bit.vx*dt;bit.y+=bit.vy*dt;bit.vy+=400*dt;bit.spin+=dt*6;bit.life-=dt;}
    for(const r of this.rings)r.life-=dt/r.total;
    for(const t of this.texts){t.y-=dt*24;t.life-=dt;}
    for(const t of this.trails)t.life-=dt;
    for(const key of ['bits','rings','texts','trails'])this[key]=this[key].filter(o=>o.life>0);
  }
  step(dt,input){
    if(!this.result&&!this.knock)input=this.actionsForStep(dt,input);
    if(this.hitstop){this.hitstop=decay(this.hitstop,dt);return;}
    this.time+=dt;this.updateEffects(dt);
    if(this.result){this.ending=decay(this.ending,dt);return;}
    this.left=decay(this.left,dt);this.streakLeft=decay(this.streakLeft,dt);
    if(!this.left){this.finish('sunrise');return;}
    if(this.knock){
      const k=this.knock;move(this.player,k.x*dt,k.y*dt,this.level.blocks);k.time-=dt;
      if(k.time<=0)this.knock=null;
    }else this.movePlayer(dt,input);
    if(!this.result){this.projectiles(dt);this.hazards(dt);this.context();}
  }
}
