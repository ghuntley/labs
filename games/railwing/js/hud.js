import { clamp, LENGTH, CLEARANCE, MIN_ROLL, matched, ready, trim, multiplier, drones } from './flight.js';

export const el=id=>document.getElementById(id);
export function text(id,value) {
  const node=el(id), str=String(value);
  if (node.textContent!==str) node.textContent=str;
}
export const points=n=>n.toLocaleString('en-US');
// Remote snapshots carry pitch, not a private simulation clock. The
// tailwheel settles at .165 radians after the initial main-wheel contact.
const phaseName=f=>f.phase==='roll'?(f.pitch<.163?'Touchdown':'Rollout'):f.phase==='climb'?'Liftoff':'Final';
const two=n=>String(n).padStart(2,'0');
const touch=()=>matchMedia('(pointer:coarse),(max-width:800px)').matches;
const cameraNames={chase:'Chase',tail:'Tail',wheel:'Underbelly',side:'Side profile'};
export function instruction(f) {
  if (f.phase==='climb') return [f.age<1.16?'Liftoff!':`Clean pass ×${f.passes}`,`+${points(f.award)} pts`,'good'];
  if (f.phase==='roll') {
    if (f.age<.87) return ['Touchdown!','Hold the centreline','good'];
    if (f.v<1.7) return ['Power up','Increase throttle','warn'];
    if (ready(f)) return [f.s>74?'Runway end!':'Lift off',touch()?'Hold boost to climb':'Hold Space to climb',f.s>74?'warn':'good'];
    return ['Rollout',`${Math.floor(f.roll)} / ${MIN_ROLL} m  ·  Precision ×${multiplier(f)}`];
  }
  if (f.bounce>0) return ['Bounce!','Reduce speed · Flare','warn'];
  if (!matched(f)) {
    if (f.throttle > trim(f)+9 || f.throttle < trim(f)-14) {
      return ['Match speed',`${f.v>9.5?'Reduce':'Raise'} throttle to ${trim(f)}%`,'warn'];
    }
    return ['Match speed','Keep throttle in green'];
  }
  for (const d of drones(f)) {
    if (d.s-f.s<15 && d.s>=f.s && Math.abs(f.x-d.x)<5 && Math.abs(d.h-f.h-1.16)<1.4) {
      return ['Drone!',d.h>=f.h+1.16?'Dive below':'Climb above','warn'];
    }
  }
  if (f.s<0 && f.h<1.9) return ['Pull up!',touch()?'Stick up':'W or ↑','warn'];
  if (f.h<2.7 && Math.abs(f.x)>CLEARANCE) return [f.x>0?'Steer left':'Steer right','Line up both wheels','warn'];
  if (f.h<2.4) return [f.flaring?'Flaring':'Flare',f.flaring?'Ease onto the deck':touch()?'Hold flare for a soft landing':'Hold Space for a soft landing'];
  return ['On approach',Math.abs(f.x)>CLEARANCE ? 'Line up with the strip' : 'Glide onto the blue strip'];
}
export function instruments(f,train,cam) {
  el('hud').dataset.phase=f.phase;
  el('hud').dataset.camera=cam;
  text('cameraName',cameraNames[cam]);
  text('pass',two(f.passes+(f.phase==='climb'?0:1)));
  text('score',points(f.score));
  text('speed',Math.round(3.6*(train.speed+f.v)));
  text('train',Math.round(train.speed*3.6));
  text('alt',f.h.toFixed(1));
  text('sink',f.phase==='roll'?`${Math.floor(f.roll)} m · ×${multiplier(f)}`:`${f.vy>0?'+':''}${f.vy.toFixed(1)} m/s`);
  el('wind').hidden=!f.passes || f.phase==='climb';
  if (!el('wind').hidden) text('wind',`Wind ${f.wind<0?'←':'→'} ${Math.abs(f.wind).toFixed(1)} m/s`);
  text('offset',f.phase==='climb'?`×${multiplier(f)} precision`:
    Math.abs(f.x)<.05?'Centred':`${Math.abs(f.x).toFixed(2)} m ${f.x<0?'left':'right'}`);
  el('speed').classList.toggle('warn',!matched(f) && f.phase==='air');
  el('offset').classList.toggle('warn',Math.abs(f.x)>CLEARANCE && f.phase!=='climb');
  el('sink').classList.toggle('warn',f.vy < -1.95);
  el('needle').style.left=`${clamp(50+f.x*12/CLEARANCE,1,99)}%`;
  el('needle').style.rotate=`${-f.bank}rad`;
  const pct=`${100*clamp(f.s/LENGTH)}%`;
  el('progress').style.width=el('marker').style.left=pct;
  text('distance',f.phase==='climb'?'Clear':f.s<0?`Deck in ${Math.ceil(-f.s)} m`:`${Math.ceil(LENGTH-f.s)} m left`);
  text('action',f.phase==='air'?'Flare':'Boost');
  el('boost').classList.toggle('ready',ready(f) || (f.phase==='air'&&f.h<2.4));
  el('lever').setAttribute('aria-valuenow',Math.round(f.throttle));
  el('handle').style.bottom=el('power').style.height=`${f.throttle}%`;
  el('zone').style.bottom=`${trim(f)-14}%`;
  text('pct',`${Math.round(f.throttle)}%`);
  const [callout,hint,kind='']=instruction(f);
  if (el('callout').textContent!==callout) {
    text('callout',callout);
    el('callout').animate?.([{scale:'.84',opacity:.52},{scale:'1.07',offset:.6},{scale:'1',opacity:1}],{duration:215});
  }
  text('hint',hint); el('cue').dataset.kind=kind;
}
export function presence(f,room,rivals,labels) {
  const count=room?.online ? room.peers.size+1 : 0;
  text('live',count ? `Live · ${count} ${count===1?'pilot':'pilots'}`:'Solo · Ghosts');
  el('live').classList.toggle('online',!!count);
  const board=[{...f,name:'You'},...rivals.filter(p=>p.live)].sort((a,b)=>b.score-a.score);
  const pilots=el('pilots');
  while (pilots.childElementCount>board.length) pilots.lastChild.remove();
  board.forEach((p,i)=>{
    let li=pilots.children[i];
    if (!li) {
      li=document.createElement('li'); li.append(document.createElement('span'),document.createElement('b')); pilots.append(li);
    }
    const name=`${i+1}  ${p.name}`;
    if (li.firstChild.textContent!==name) li.firstChild.textContent=name;
    if (li.lastChild.textContent!==points(p.score)) li.lastChild.textContent=points(p.score);
    li.classList.toggle('me',!p.live);
  });
  const root=el('labels');
  while (root.childElementCount>labels.length) root.lastChild.remove();
  labels.forEach((pos,i)=>{
    const p=rivals[i];
    const label=root.children[i]||root.appendChild(document.createElement('span'));
    label.hidden=!pos;
    if (!pos) return;
    const caption=p?`${p.name} · ${p.live?phaseName(p):'Ghost'}`:'Drone';
    if (label.textContent!==caption) label.textContent=caption;
    label.classList.toggle('danger',!p);
    label.style.transform=`translate3d(${pos.x}px,${pos.y}px,0)`;
  });
}
export function showResult(f,best) {
  text('reason',f.reason||'Flight complete'); text('total',`${points(f.score)} pts`);
  text('chain',f.passes); text('pb',points(best)); text('roll',`${Math.floor(f.roll)} m`);
  const hints={
    'Train outran you':'Add throttle. The green band gives you a little extra speed over the train.',
    'Short of the deck':'Climb slightly to clear the back of the train before descending.',
    'Wheel off the edge':'Keep your alignment within 69 cm of centre until liftoff.',
    'Ran out of runway':'Hold Boost or Space once you’ve rolled 20 m. Take off before the yellow arrows end.',
    'Missed the runway':'Release the stick to descend. Aim for the white stripes at the back of the train.',
    'Hard landing':'Level the wings and hold Flare or Space below 2 m to slow your descent.',
    'Too fast on contact':'Move the throttle into the green and hold Flare just before touchdown.',
    'Drone strike':'Watch for drones. Climb or dive to keep your wings clear.',
    'Off course':'Steer gently, then release to level the wings.',
  };
  text('tip',hints[f.reason]||'Your flight is in the logbook.');
}
