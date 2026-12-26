import { AudioEngine } from './audio.js';
import { Input } from './input.js';
import { tuning } from './tuning.js';
import { World } from './world.js';
import { Renderer } from './render.js';
import { TitleScene, titleLayout } from './title.js';
import { UPGRADES, nightName, raidBoard, raidScore } from './levels.js';
import { createProgress, read, storage, count } from '../../progress.js';
import { paintIcon, clamp } from './ink.js';

const $=id=>document.getElementById(id);
const canvas=$('scene'), c=canvas.getContext('2d',{alpha:false});
const progress=createProgress('trash-panda');
const save=structuredClone(progress.data);
const local=read('trash-panda:audio');
const prefs={muted:!!local?.muted,music:count(local?.music,100)?local.music:48,sfx:count(local?.sfx,100)?local.sfx:76};
function saveAudio(){storage.set('trash-panda:audio',JSON.stringify(prefs));}
const money=n=>'$'+n.toLocaleString('en-US');
const icon=name=>`<canvas aria-hidden="true" data-icon="${name}"></canvas>`;
const button=(label,action,style='blue')=>`<button class="${style==='text'?'text':`big ${style}`}" data-action="${action}"><strong>${label}</strong></button>`;
const row=(name,value)=>`<div class="result-line"><span>${name}</span><b>${value}</b></div>`;
function icons(){document.querySelectorAll('[data-icon]').forEach(el=>paintIcon(el));}

let state='title',returnTo='title',selectedNight=save.night;
let width,height,dpr,world,renderer,poster=new TitleScene(),dirty=true;
const audio=new AudioEngine(prefs,asleep=>{$('unlock').hidden=!asleep;});
const input=new Input(command,()=>state==='playing');
const systemMotion=matchMedia('(prefers-reduced-motion: reduce)');
const motionKey='trash-panda:reduce-motion';
const motionOption='<button class="motion" data-action="motion">Reduce motion &amp; flashes <b aria-hidden="true"></b></button>';
let preferReduced=read(motionKey)===true,reduced=false;
function updateMotion(){
  const next=systemMotion.matches||preferReduced;
  if(reduced!==next)dirty=true;
  reduced=next;
  document.body.classList.toggle('reduced',reduced);
  const option=document.querySelector('[data-action="motion"]');
  if(option){
    option.disabled=systemMotion.matches;
    option.setAttribute('aria-pressed',String(reduced));
    option.lastElementChild.textContent=systemMotion.matches?'On (system)':reduced?'On':'Off';
  }
}
systemMotion.addEventListener('change',updateMotion);
function updateAudioUI(){
  document.querySelectorAll('[data-action="mute"]').forEach(el=>{
    el.setAttribute('aria-label',prefs.muted?'Unmute':'Mute');el.setAttribute('aria-pressed',String(prefs.muted));
    if(el.firstElementChild?.tagName==='CANVAS'){
      el.firstElementChild.dataset.icon=prefs.muted?'mute':'sound';paintIcon(el.firstElementChild);
    }else el.firstElementChild.textContent=prefs.muted?'Unmute':'Mute';
  });
  document.querySelectorAll('[data-level]').forEach(el=>{
    const val=prefs[el.dataset.level];el.value=val;el.style.setProperty('--val',`${val}%`);
  });
  if(prefs.muted)$('unlock').hidden=true;
}
document.addEventListener('input',e=>{
  const key=e.target.dataset.level;if(key!=='music'&&key!=='sfx')return;
  prefs[key]=Number(e.target.value);if(prefs.muted){prefs.muted=false;audio.unlock();}
  updateAudioUI();audio.mix();saveAudio();
});
document.addEventListener('change',e=>{if(e.target.dataset.level==='sfx')audio.play('loot');});
document.addEventListener('click',e=>{
  const btn=e.composedPath().find(n=>n.matches?.('[data-action]'));if(!btn||btn.disabled)return;
  if(btn.dataset.action!=='mute')audio.play('ui');command(btn.dataset.action);
});
function updateStats(){
  $('best').textContent=money(save.best);$('night-num').textContent=selectedNight;
  $('night-pick').disabled=save.night<2;$('night-pick').title='Change starting night';
  for(const el of document.querySelectorAll('[data-caps]'))el.textContent=save.caps;
}
function clearControls(){input.clear();world?.clearInput();}
function resize(){
  width=$('game').clientWidth;height=$('game').clientHeight;dpr=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);c.setTransform(dpr,0,0,dpr,0,0);
  if(world)renderer.resize(width,height,dpr);
  else poster.resize(titleLayout(width,height),dpr);
  clearControls();dirty=true;
}
window.addEventListener('resize',resize);
window.addEventListener('pageshow',()=>{if(audio.ctx)audio.stateChanged();});
function transition(next){
  state=next;document.body.dataset.state=next;clearControls();
  if(next==='playing'){prev=performance.now();accumulator=0;}
  if(!document.activeElement?.closest('#labs-panel'))document.activeElement?.blur();
  $('title').hidden=!!world;$('title').inert=state!=='title';
  $('hud').hidden=state!=='playing';$('overlay').hidden=state==='playing'||state==='title';
  audio.paused=!$('overlay').hidden;audio.tension=0;audio.mix();
}
function menu(){
  world=null;renderer=null;poster=new TitleScene();transition('title');updateStats();resize();progress.menu();
}
function start(night){
  selectedNight=night;
  progress.start(raidBoard(night));
  world=new World(night,save.upgrades,name=>audio.play(name),({score,items,caps})=>{
    save.best=Math.max(save.best,score);save.total+=items;save.caps+=caps;
    progress.checkpoint(save);updateStats();
  });
  poster=null;renderer=new Renderer(world.level);
  transition('playing');resize();
  $('night-name').textContent=`Night ${night} · ${world.level.name}`;
  $('objective').textContent=`Bring ${world.level.goal} items to the den before 5:00 AM`;
  $('announcement').style.opacity=1;hud();
}
function dialog(newState,caption,title,content,buttons){
  transition(newState);$('eyebrow').textContent=caption;$('heading').textContent=title;
  $('content').innerHTML=content;$('buttons').innerHTML=buttons;icons();updateAudioUI();updateMotion();
}
function pause(){
  if(!world||world.result)return;
  dialog('paused',`Night ${world.level.night} · ${world.level.name}`,'Raid paused',
    row('Loot banked',`${world.banked} / ${world.level.goal}`)+$('title-footer').querySelector('.mixer').outerHTML+motionOption,
    button('Resume','resume','gold')+button('How to play','help')+button('Mute','mute','text')+button('End raid','quit','text'));
}
function help(){
  returnTo=state;
  const touch=document.body.classList.contains('touch');
  const tip=(name,msg)=>`<div class="help-line">${icon(name)}<span>${msg}</span></div>`;
  dialog('help','Midnight field guide','How to play',
    tip('paw',touch?'<b>Tilt the stick</b> to sneak. Push to scurry. Avoid gravel and the light!':'<b>WASD / Arrows</b> to scurry. Hold <b>Shift</b> to sneak. Avoid gravel and the light!')+
    tip('bag',`<b>${touch?'Tap Rummage':'E / Space'}</b> as you reach a sparkling bin or loose loot. Heavy snacks use two slots.`)+
    tip('moon',`Return to the glowing <b>DEN</b> to bank loot. Meet your goal before <b>5 AM</b>. Quick returns boost your score.`)+
    tip('dash',`<b>${touch?'Dash / Hide':'F / K'}</b> to roll or hide by a bush, car or open dumpster. Turn, move again or tap again to leave.`)+
    tip('can',`<b>${touch?'Toss':'Q'}</b> throws a can ahead to distract patrols. Get spotted three times and the raid ends.`)+
    (touch?'':tip('speaker','<b>P / Esc</b> to pause. <b>M</b> to mute.'))+motionOption,
    button('Got it','back','gold'));
}
function shop(){
  if(state!=='shop')returnTo=state;
  const items=UPGRADES.map(({id,name,icon:symbol,prices,desc})=>{
    const lvl=save.upgrades[id]||0,price=prices[lvl];
    return `<div class="item">${icon(symbol)}<div><b>${name} · ${lvl}/${prices.length}</b><small>${desc}</small></div><button class="buy" data-action="buy:${id}" aria-label="Buy ${name}" ${!price||price>save.caps?'disabled':''}>${price?icon('cap')+price:'MAX'}</button></div>`;
  }).join('');
  dialog('shop',`${save.total} loot banked · Night ${save.night} unlocked`,'Den Shop',
    `<div class="balance">${icon('cap')} ${save.caps} Shiny Bottlecaps</div>`+items,button('Back','back','gold'));
}
// Settle on the simulation transition, not when the shop reopens results.
function settle(){
  const night=world.level.night;
  if(world.result==='clear'){
    selectedNight=Math.min(100_000,night+1);
    save.night=Math.max(save.night,selectedNight);
    updateStats();
  }
  progress.finish(raidScore(night,world.result,world.score),save);
}
function result(){
  const l=world.level,won=world.result==='clear';
  dialog('results',`Night ${l.night} · ${l.name}`,won?'Haul complete!':world.result==='caught'?'Busted!':'Sunrise!',
    row('Loot banked',`${world.banked} / ${l.goal}`)+row('Shiny Bottlecaps',`+${world.caps}`)+row('Score',money(world.score))+row(won?'Up next':'Banked loot is safe',won?nightName(l.night+1):`Best ${money(save.best)}`),
    button(won?'Next night':'Retry',won?'next':'retry','gold')+button('Den shop','shop')+button('Main menu','quit','text'));
}
function command(action){
  if(action==='unlock'){audio.unlock();return;}
  if(action==='motion'){
    preferReduced=!preferReduced;storage.set(motionKey,JSON.stringify(preferReduced));updateMotion();return;
  }
  if(action==='mute'){
    prefs.muted=!prefs.muted;if(!prefs.muted)audio.unlock();audio.mix();updateAudioUI();saveAudio();return;
  }
  if(action==='pause'){
    if(state==='playing')pause();else if(state==='paused')command('resume');else if(state==='help'||state==='shop')command('back');
    return;
  }
  if(action==='enter'){
    if(state==='title')command('play');else if(state==='paused')command('resume');else if(state==='results')command(world.result==='clear'?'next':'retry');
    return;
  }
  if(action==='back'){
    if(returnTo==='results')result();else if(returnTo==='paused')pause();else transition('title');return;
  }
  if(action.startsWith('buy:')&&state==='shop'){
    const u=UPGRADES.find(u=>u.id===action.slice(4)),lvl=save.upgrades[u.id]||0,cost=u.prices[lvl];
    if(cost&&save.caps>=cost){save.caps-=cost;save.upgrades[u.id]=lvl+1;progress.checkpoint(save);audio.play('stash');updateStats();shop();}
    return;
  }
  switch(action){
    case 'choose':selectedNight=selectedNight%save.night+1;updateStats();break;
    case 'play':start(selectedNight);break;
    case 'shop':shop();break;
    case 'help':help();break;
    case 'resume':if(state==='paused')transition('playing');break;
    case 'retry':start(world.level.night);break;
    case 'next':start(selectedNight);break;
    case 'quit':menu();break;
  }
}
for(const event of ['blur','pagehide'])window.addEventListener(event,()=>{clearControls();if(state==='playing')pause();});
window.addEventListener('pageshow',()=>{prev=performance.now();});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&state==='playing')pause();audio.mix();
  if(!document.hidden&&audio.ctx){audio.stateChanged();if(audio.ios)audio.arm(true);}
});
const put=(el,value)=>{if(el.textContent!==String(value))el.textContent=value;};
function hud(){
  const p=world.player,l=world.level;
  if($('hearts').dataset.n!==String(p.hearts)){
    $('hearts').dataset.n=p.hearts;$('hearts').innerHTML=icon('heart').repeat(p.hearts)+icon('empty').repeat(3-p.hearts);icons();
    $('hearts').setAttribute('aria-label',`${p.hearts} hearts`);
  }
  put($('money'),money(world.score));put($('bag'),`${p.load}/${p.max}`);put($('tins'),p.cans);put($('can-count'),p.cans);
  const minutes=Math.floor(180*(1-world.left/l.seconds));
  put($('clock'),`${2+Math.floor(minutes/60)}:${String(minutes%60).padStart(2,'0')} AM`);
  $('time-left').style.width=world.left/l.seconds*100+'%';put($('goal'),`N${l.night} · ${world.banked}/${l.goal} BANKED`);
  $('clock').style.color=world.left<18?'#ff8863':'';
  $('announcement').style.opacity=world.time<3.5&&!p.load&&!world.banked&&!p.seen&&!p.hidden&&!p.prying?1:0;
  const ready=!!(world.bin||world.item)&&!p.hidden;
  $('rummage').classList.toggle('ready',ready);
  put($('rummage').lastElementChild,world.item?'Grab':'Rummage');
  put($('dash').lastElementChild,p.hidden?'Exit':world.hideout?'Hide':'Dash');
  $('dash').classList.toggle('ready',!!world.hideout);$('dash').classList.toggle('cool',p.cd>0&&!world.hideout);
  $('toss').classList.toggle('cool',!p.cans||p.canCD>0);
  let hint='<b>WASD</b> Move　 <b>Shift</b> Sneak　 <b>E</b> Rummage　 <b>F</b> Dash / Hide　 <b>Q</b> Toss';
  if(p.hidden)hint='Safe in the shadows · <b>Turn</b>, <b>move again</b> or press <b>F</b> to leave';
  else if(p.seen>.05)hint='<b>Spotted!</b> Break line of sight or hide';
  else if(p.prying)hint='Prying the lid…';
  else if(p.load)hint='<b>Follow the teal arrow</b> to bank loot at the den';
  else if(world.item||world.bin)hint=`<b>E / Space</b> ${world.item?'Grab loot':'Rummage'} · Watch for flashlights!`;
  else if(world.hideout)hint='<b>F</b> Hide in the shadows';
  if($('hint').dataset.hint!==hint){$('hint').dataset.hint=hint;$('hint').innerHTML=hint;}
  audio.tension=Math.max(p.seen,world.actors.some(a=>a.alert) ? .72 : 0);
}

// Never expose mutable simulation, audio or storage objects to an inspector.
function snapshot(){
  const p=world?.player,l=world?.level;
  const point=({x,y})=>({x:+x.toFixed(2),y:+y.toFixed(2)});
  return Object.freeze({state,night:l?.night??selectedNight,score:world?.score??0,best:save.best,highestNight:save.night,
    caps:save.caps,totalLoot:save.total,upgrades:{...save.upgrades},...prefs,reducedMotion:reduced,audio:audio.ctx?.state??'locked',
    remaining:world?.left,banked:world?.banked,goal:l?.goal,den:l&&point(l.den),result:world?.result,
    player:p?{...point(p),angle:p.angle,load:p.load,capacity:p.max,bag:[...p.bag],hearts:p.hearts,cans:p.cans,
      detection:p.seen,hidden:!!p.hidden,dashing:!!p.dash,rummaging:!!p.prying,nearBin:!!world.bin,hideout:world.hideout?.kind??null}:null,
    bins:l?.bins.map(b=>({...point(b),kind:b.kind,open:b.open})),actors:world?.actors.map(a=>({...point(a),kind:a.kind,alert:a.alert,sleeping:a.sleep})),
    loose:world?.loose.map(o=>({...o})),time:world?.time});
}
Object.defineProperty(window,'__trashPanda',{get:snapshot});
icons();updateStats();updateAudioUI();updateMotion();resize();
let prev=performance.now(),accumulator=0,posterTime=0;
function frame(now){
  const dt=clamp((now-prev)/1000,0,tuning.maxCatchUpSec);prev=now;
  if(state==='playing'){
    const previous=world.result;
    accumulator+=dt;
    const tick=tuning.stepSec;
    while(accumulator>=tick){world.step(tick,input.sample());accumulator-=tick;}
    if(world.result&&!previous)settle();
    renderer.draw(c,world,dt,reduced);hud();
    if(world.result&&!world.ending){result();progress.menu();}
  }else if((state==='title'&&!reduced)||dirty){
    if(world)renderer.draw(c,world,0,reduced);
    else {if(!reduced)posterTime+=dt;poster.draw(c,posterTime);}
  }
  dirty=false;
  requestAnimationFrame(frame);
}
document.body.dataset.state=state;
new ResizeObserver(()=>{if(!world)resize();}).observe($('title-nav'));
requestAnimationFrame(frame);
progress.mount({
  hosts: [document.querySelector('#title-nav a'),$('buttons')],
  boards: {
    'night-1-v1':'Night 1 · loot','night-2-v1':'Night 2 · loot',
    'night-3-v1':'Night 3 · loot','night-4-v1':'Night 4 · loot','endless-night-v1':'Endless · highest clear',
  },
  formatScore: (n,id)=>id==='endless-night-v1'?`Night ${n}`:money(n),
  describe: d=>`Night ${d.night} unlocked · best ${money(d.best)} · ${d.total} loot · ${d.caps} caps`,
  apply(d){
    Object.assign(save,structuredClone(d));
    selectedNight=save.night;
    updateStats();
    // Never offer Retry/Next for a raid that this copy hasn't unlocked.
    if(world)menu();else if(state==='shop')shop();
  },
});
