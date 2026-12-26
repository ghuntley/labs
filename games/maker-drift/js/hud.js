import { clamp, clearance, dist2, rocks, WALL } from './desert.js';
import { cutoff, hotPoint, PITCH, point, RECHARGE, ROUND } from './arena.js';

export const $ = id => document.getElementById(id);
export function text(id,value) {
  const el = $(id), str = String(value);
  if (el.textContent !== str) el.textContent = str;
}
export function clock(t) {
  const s = Math.max(0, Math.ceil(ROUND - t));
  return `${Math.floor(s/60)}:${String(s % 60).padStart(2,'0')}`;
}
function radar(world, ctx) {
  const w = world.me;
  ctx.clearRect(0,0,272,272);
  ctx.save(); ctx.translate(136,136);
  const dot = (x,z,r,color) => {
    ctx.beginPath(); ctx.arc(x,z,r,0,Math.PI*2); ctx.fillStyle = color; ctx.fill();
  };
  dot(0,0,133,'#21100fb3'); ctx.strokeStyle = '#ffe1aa99'; ctx.lineWidth = 2; ctx.stroke();
  ctx.clip(); ctx.rotate(-w.yaw); ctx.scale(1.23,1.23); ctx.translate(-w.x,-w.z);
  ctx.beginPath(); ctx.arc(0,0,WALL,0,2*Math.PI); ctx.strokeStyle = '#f8914b'; ctx.lineWidth = 6; ctx.stroke();
  for (const r of rocks) dot(r.x,r.z,r.r,'#ae8060');
  for (const p of world.spice) if (p.ready <= world.time && dist2(w.x,w.z,p)<114**2) dot(p.x,p.z,2.9,'#ffdf79');
  for (const o of world.riders) {
    if (o.dead) continue;
    ctx.beginPath();
    let start = true;
    for (let i = 2; i < o.count; i+=3) {
      const p = point(o,i);
      if (!hotPoint(p,world.time)) { start = true; continue; }
      if (start) ctx.moveTo(p.x,p.z); else ctx.lineTo(p.x,p.z);
      start = false;
    }
    ctx.strokeStyle = o === w ? '#ffce6975' : '#ff633a'; ctx.lineWidth = 3; ctx.stroke();
    if (o !== w) dot(o.x,o.z,5,o.bot ? '#ff9d5a' : '#a5ffff');
  }
  ctx.restore();
  ctx.fillStyle = '#fff5e1'; ctx.beginPath(); ctx.moveTo(136,119); ctx.lineTo(125,148); ctx.lineTo(136,143); ctx.lineTo(147,148); ctx.fill();
}

export class Hud {
  constructor() {
    this.map = $('map').getContext('2d');
    this.names = Array.from({length:7}, () => {
      const el = document.createElement('span');
      $('labels').append(el); return { el, x:0, y:0 };
    });
    this.reset();
  }
  reset() {
    this.until = this.ticker = this.flash = 0; this.next = this.list = -1;
    this.online = 0; this.previous = null;
    $('places').hidden = true;
    text('call',''); text('detail',''); text('assist',''); text('feed',''); text('live','Solo');
  }
  status(count) {
    this.online = count;
    text('live',count ? `${count} live` : 'Solo');
    $('live').classList.toggle('online',!!count);
  }
  say(now,call,detail,seconds) {
    this.until = now + seconds;
    text('call',call); text('detail',detail);
  }
  event(world, type, w, other, points) {
    const t = world.time;
    if (type === 'down') {
      text('feed',other ? `${other.name} cut off ${w.name}` : `${w.name} · Shield Wall`);
      this.ticker = t + 2.3;
    }
    if (w !== world.me) return;
    if (type === 'down') this.say(t,'Unseated',other ? `Cut off by ${other.name}` : 'Shield Wall',1.82);
    if (type === 'cut') this.say(t,`Cutoff +${points}`,`${other.name} · ${w.streak} KO streak`,1.58);
    if (type === 'breach') this.say(t,'Breach',points ? `Wake shattered +${points}` : 'Shockwave',.86);
    if (type === 'spice' && this.until <= t) this.say(t,'Spice +25','',.51);
    if (type === 'spawn') this.say(t,'Ride again','Stillsuit protected',.94);
    if (['down','cut','breach','surge'].includes(type)) this.flash = 1;
  }
  tags(world,view) {
    const m = world.me;
    let i = 0;
    for (const w of world.riders) {
      if (w===m || w.dead || w.dive || dist2(m.x,m.z,w)>205**2) continue;
      const p = view.projected.set(w.x,w.y+8.3,w.z).project(view.camera);
      if (p.z<0 || p.z>1 || Math.abs(p.x)>.96 || Math.abs(p.y)>.92) continue;
      const tag = this.names[i], el = tag.el;
      tag.x = clamp((p.x+1)*view.w/2,42,view.w-42);
      tag.y = (1-p.y)*view.h/2;
      for (let j=0;j<i;j++) {
        const prev = this.names[j];
        if (Math.abs(prev.x-tag.x)<85 && Math.abs(prev.y-tag.y)<24) tag.y = prev.y-25;
      }
      if (tag.y<73) continue;
      if (el.textContent!==w.name) el.textContent=w.name;
      el.classList.toggle('human',!w.bot); el.hidden=false;
      el.style.transform=`translate(${tag.x|0}px,${tag.y|0}px) translate(-50%,-100%)`;
      i++;
    }
    for (;i<7;i++) this.names[i].el.hidden=true;
  }
  draw(world,view,high,dt) {
    const w=world.me, t=world.time;
    this.flash = Math.max(0,this.flash-dt*2.25);
    $('flash').style.opacity=this.flash;
    this.tags(world,view);
    if (t<this.next && !w.dead && this.previous===w.dive) return;
    this.previous=w.dive; this.next=t+.071;
    radar(world,this.map);
    const hud=$('hud');
    hud.dataset.state=w.dead?'down':w.dive?'dive':w.shock?'breach':w.boost?'surge':'ride';
    hud.dataset.camera=high?'high':'chase';
    hud.dataset.life=w.life; hud.dataset.rises=w.rises;
    text('points',w.score); text('length',`${Math.round(w.length*PITCH)} m`);
    text('speed',`${w.dead ? 0 : Math.round(w.speed*3.6)} km/h`); text('kills',`${w.kills} KO`);
    text('timer',clock(t)); $('timer').classList.toggle('ending',t>=ROUND-10);
    $('gauge').firstElementChild.style.transform=`scaleX(${w.energy})`;
    $('surge').style.setProperty('--fill',`${100*w.energy}%`);
    $('dive').style.setProperty('--fill',`${100*clamp(1-(w.dive ? w.dive/1.7 : w.cooldown/RECHARGE))}%`);
    $('dive').classList.toggle('below',!!w.dive);
    text('diveLabel',w.dive?'Breach':w.cooldown ? `${w.cooldown.toFixed(1)}s` : 'Dive');
    if(t>this.until) { text('call',''); text('detail',''); }
    if(t>this.ticker) text('feed','');
    const dx=Math.sin(w.yaw), dz=-Math.cos(w.yaw);
    const danger = clearance(w.x+dx*23,w.z+dz*23)<10;
    const wake = !w.dive && !w.shield && cutoff(world,w,w.x+dx*16,w.z+dz*16,7.5);
    text('assist',w.dead ? '' : danger ? 'Shield Wall · Turn!' : w.dive ? 'Release to breach' :
      wake ? w.cooldown ? 'Wake · Turn!' : 'Wake · Dive!' : w.shield>0.75 ? 'Protected' : w.boost ? 'Spice surge' :
      w.air>3 ? 'Airborne' : view.uniforms.gust.value>.92 ? 'Coriolis gust' : '');
    if (this.list>t) return;
    this.list=t+.22;
    const ranked=world.riders.slice().sort((a,b)=>b.score-a.score);
    text('rank',`#${ranked.indexOf(w)+1}/${ranked.length}`);
    if (!$('places').hidden) $('places').replaceChildren(...ranked.map((o,i)=>{
      const li=document.createElement('li'), b=document.createElement('b');
      li.textContent=`${i+1} ${o.name}`; b.textContent=o.score;
      if (o===w) li.className='self';
      li.append(b); return li;
    }));
  }
}
