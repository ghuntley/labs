import { createProgress, lifecycle, storage } from '../../progress.js';
import { Field, records } from './live.js';
import { GATES, TITLES, PAD, colors, pilot, step, canPull, late, speed, multiplier, STEP, clamp } from './flight.js';
import { controls } from './input.js';
import { Audio } from './audio.js';

const $=id=>document.getElementById(id);
const text=(id,s)=>{const node=$(id); if(node.textContent!==s) node.textContent=s;};
const progress=createProgress('wingline',records), audio=new Audio(storage.get('wingline.mute')!=='1');
const {input,clear}=controls(command,()=>audio.unlock());
const ticks=GATES.map(()=>$('ticks').appendChild(document.createElement('i')));
const labels=Array.from({length:7},(_,i)=>{
  const label=$('labels').appendChild(document.createElement('span'));
  label.style.borderColor=`#${colors[i+5].toString(16).padStart(6,'0')}`;
  return label;
});
const nobody=[];
let p,view,field,screen,last,elapsed,lastSend,reset,lastHud,notice;
let run=0,queued=false,stopped=false;

function soundIcon() {
  $('sound').setAttribute('aria-pressed',String(audio.enabled));
  $('sound').querySelector('use').setAttribute('href',audio.enabled?'#volume':'#muted');
}
function status(count) {
  text('live',count?`${count} live`:'Solo'); $('live').classList.toggle('online',count>0);
  if(!count) for(const label of labels) label.hidden=true;
}
function record(d) { text('record',d.score?`Best ${d.score.toLocaleString()}`:''); }
function show(name) {
  screen=document.body.dataset.screen=name;
  for(const id of ['title','hud','paused','result']) $(id).hidden=id!==(name==='play'?'hud':name);
  $('pause').hidden=$('retry').hidden=name!=='play'; $('records').hidden=name!=='title';
  clear(); last=0; lastHud=-Infinity;
  if(name==='play') $('hud').dataset.phase=p.phase;
  if(name!=='play') {field?.leave();audio.drive(null);}
  else {audio.unlock();field?.play();}
  if(name==='title'||name==='result') {progress.menu();record(progress.data);}
  if(name==='title' && view && view.quality<1) {view.quality=1;view.resize();}
}
function start() {
  if(!view) {queued=true;$('play').setAttribute('aria-busy','true');return;}
  p=pilot(); run++; elapsed=0;lastSend=-Infinity;reset=true;
  for(const tick of ticks) tick.className='';
  progress.start('score-v1'); show('play');
  audio.sound('noise',220,2800,1.1,.61,0,.42);
  if(document.hidden) suspend();
}
function finish() {
  if(screen!=='play') return;
  const best={score:Math.max(p.score,progress.data.score),streak:Math.max(p.best,progress.data.streak)};
  text('resultLabel',`${p.landing} · ${p.error.toFixed(1)} m off centre`);
  text('total',`${p.score} pts`);
  text('summary',`${p.gates}/18 gates · ${p.perfect} perfect · ${p.best} streak · ${Math.round(p.peak)} km/h`);
  text('best',`${best.score>progress.data.score?'New best':'Personal best'} · ${best.score} pts`);
  progress.finish(p.score||null,best); show('result');
}
function command(id) {
  if(id==='close') return $('guide').close();
  if(stopped || document.querySelector('dialog[open]')) return;
  if(id==='sound') { audio.toggle();storage.set('wingline.mute',audio.enabled?'0':'1');soundIcon(); }
  if(id==='help'||id==='guidePlay') $('guide').showModal();
  if(id==='records'||id==='scores') {
    if($('labs-open')) return $('labs-open').click();
    text('notice','Leaderboard unavailable. You can still jump.');$('notice').hidden=false;
    clearTimeout(notice);notice=setTimeout(()=>{$('notice').hidden=true;},2200);
  }
  if((id==='play' && screen==='title') || (id==='again' && screen==='result') ||
    (id==='retry' && screen!=='title')) start();
  if(id==='pause' && screen==='play') {
    text('split',`${p.gates}/18 gates · ${p.score} pts`);show('paused');
  }
  if(id==='resume' && screen==='paused' && !document.hidden) show('play');
  if((id==='quit' && screen==='paused') || (id==='home' && screen==='result')) show('title');
}
function suspend() {command('pause');clear();audio.drive(null);last=0;}
function position(node,x,y) { node.style.transform=`translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-50%)`; }
function hud(peers) {
  const g=GATES[p.next], chute=p.phase==='chute', w=view.w, h=view.h;
  const target=$('target');
  const point=g?view.project(g.x,g.h+g.r+3,g.s):view.project(PAD.x,3,PAD.s);
  target.hidden=(g?g.s-p.s<26:PAD.s-p.s<10);
  if(!target.hidden) {
    const px=(point.x+1)*w/2, py=(1-point.y)*h/2-15;
    position(target,clamp(px,42,w-42),clamp(py,Math.min(h*.28,135),h*.72));
  }
  // Pilots can join mid-run. Keep an off-camera callsign and gap even when
  // the mesh is behind us, or the other pilot is still on the ramp.
  let edge=0;
  for(let i=0;i<labels.length;i++) {
    const label=labels[i], peer=peers[i];
    label.hidden=!peer;
    if(!peer) continue;
    const at=view.project(peer.x,peer.h+1+peer.open*5,peer.s);
    const distance=peer.s-p.s;
    if(distance<1 || distance>500 || at.z>1 || Math.abs(at.x)>.92 || Math.abs(at.y)>.72) {
      position(label,82,Math.max(85,h*.2)+edge++*19);
      if(lastHud===-Infinity || p.time-lastHud>=.058 || !label.textContent) {
        label.textContent=`${peer.name}  ${distance<0?'−':'+'}${Math.round(Math.abs(distance))} m`;
      }
    } else {
      if(label.textContent!==peer.name) label.textContent=peer.name;
      position(label,clamp((at.x+1)*w/2,58,w-58),(1-at.y)*h/2-14);
    }
  }
  $('flash').style.opacity=p.hit;
  const age=p.time-p.stamp;
  $('callout').hidden=age>1.18;
  if(age<1.19) $('callout').style.opacity=clamp((1.18-age)*4);
  if(p.time-lastHud<.058) return;
  lastHud=p.time;
  $('hud').dataset.phase=p.phase;
  text('range',`${Math.round((g?.s??PAD.s)-p.s)} m`);
  text('points',String(p.score));text('multi',`×${multiplier(p)}`);
  text('count',`${String(Math.min(18,p.next+1)).padStart(2,'0')} / 18`);
  text('section',g?TITLES[g.kind]:chute?'Landing zone':'Pull zone');
  text('speed',String(Math.round(speed(p)))); text('alt',String(Math.round(p.h)));
  text('note',p.note);text('award',p.points?`+${p.points}`:'');
  if(g) ticks[p.next].className='next';
  const label=chute?'Flare':'Chute';
  text('pullLabel',label); $('pull').classList.toggle('ready',canPull(p)||(chute&&p.h<=16));
  $('boost').style.setProperty('--fill',`${Math.round(p.energy*100)}%`);
  $('boost').hidden=chute;
  let prompt='';
  if(canPull(p)) prompt=late(p)?'Late pull · Deploy now!':'Deploy canopy · Space';
  else if(chute) {
    const dx=PAD.x-p.x;
    prompt=p.h<=16?p.flare?'Flaring':'Hold flare!':Math.abs(dx)>2?`${dx<0?'← Left':'Right →'} · ${Math.round(Math.abs(dx))} m`:'On line';
  } else if(input.pull) prompt='Chute unlocks after gate 18';
  else if(p.spent) prompt='Recharging';
  if(canPull(p) && !late(p) && $('stick').offsetWidth) prompt='Tap Chute to deploy';
  text('prompt',prompt);
}
function frame(now) {
  if(screen==='title') {
    if(!last || now-last>(view.soft?165:32)) {view.poster(now/1000);last=now;}
    return;
  }
  if(screen!=='play') return;
  const dt=last?Math.min(.5,(now-last)/1000):0; last=now;
  const peers=field?.sample(now)??nobody;
  elapsed+=dt;
  while(elapsed>=STEP) {
    const held=input.pull, prev=p.next, jet=p.jet;
    if(input.tap) input.pull=true;
    step(p,input);input.pull=held;input.tap=false;elapsed-=STEP;
    if(p.jet!==jet) audio.jet();
    if(p.next!==prev) ticks[prev].className=p.streak?'made':'miss';
    if(p.time===p.stamp) {audio.event(p);lastHud=-Infinity;}
    if(p.phase==='done') break;
  }
  if(now-lastSend>=100 || p.phase==='done') {field?.send(p,run);lastSend=now;}
  view.adapt(dt);view.draw(p,peers,dt,reset);reset=false;
  hud(peers);audio.drive(p);
  if(p.phase==='done') finish();
}
function fail(error) {
  console.error(error);suspend();stopped=true;show('title');
  text('notice','WebGL 2 is required. Tap Jump in to reload.'); $('notice').hidden=false;
  $('play').onclick=()=>location.reload();
}
async function init() {
  show('title');soundIcon();status(0);
  const {View}=await import('./view.js');
  view=new View($('scene'));view.poster(0);
  $('scene').dataset.engine='webgl2';$('play').removeAttribute('aria-busy');
  $('scene').addEventListener('webglcontextlost',e=>{e.preventDefault();suspend();});
  $('scene').addEventListener('webglcontextrestored',()=>{last=0;});
  lifecycle(suspend,()=>{last=0;});
  window.addEventListener('resize',()=>{
    view.resize();last=0;
    if(screen==='result'||screen==='paused') view.draw(p,nobody,0,false);
  });
  function loop(now) {
    try {if(!document.hidden) frame(now);} catch(e) {fail(e);return;}
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  if(queued) start();
  progress.mount({hosts:[$('host')],boards:{'score-v1':'Best jump · points'},describe:records.describe,apply:record,
    ready(client) {field=new Field(client,status);if(screen==='play') field.play();}});
}
init().catch(fail);
