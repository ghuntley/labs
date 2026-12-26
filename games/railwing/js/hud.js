import { clamp, LENGTH, CLEARANCE, FLARE_HEIGHT, MIN_ROLL, matched, ready, trim, multiplier, drones } from './flight.js';
import { GANTRY_REACH, underBridge } from './corridor.js';
import { tuning } from './tuning.js';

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
const tricks={ring:'Ring!',speed:'Speed ring!',near:'Near miss!',skim:'Deck skim!',greaser:'Greaser!',
  centerline:'Centerline!',climb:'Climb ring!'};
export function instruction(f) {
  const {cargo,gantry,flocks}=f.course;
  if (f.phase==='out') return [f.reason,f.reason==='Bird strike'?'Engine out':'Impact!','warn'];
  if (f.phase==='climb') return [f.age<1.16?'Liftoff!':`Clean pass ×${f.passes}`,`+${points(f.award)} pts · Aim for gold`,'good'];
  if (f.sputter>0) return ['Bird strike',`Add power · Steer ${f.kick>0?'left':'right'}`,'warn'];
  if (f.phase==='roll') {
    if (f.age<.87) return ['Touchdown!','Hold the centreline','good'];
    if (f.v<1.7) return ['Power up','Increase throttle','warn'];
    if (ready(f)) {
      const urgent=cargo ? cargo.s-f.s<29 : f.s>74;
      const hint=f.boost?'Boosting · Hold the centreline':touch()?'Tap Boost to climb':'Tap Space to climb';
      return [urgent?cargo?'High car!':'Runway end!':'Lift off',hint,urgent?'warn':'good'];
    }
    return ['Rollout',`${Math.floor(f.roll)} / ${MIN_ROLL} m  ·  Precision ×${multiplier(f)}`];
  }
  if (f.bounce>0) return ['Bounce!','Reduce speed · Flare','warn'];
  const flock=flocks.filter((g,i)=>!f.encounters[i] && g.s>=f.s && g.s-f.s<=27).sort((a,b)=>a.s-b.s)[0];
  if (flock && !f.passes) return ['Bird flock ahead',`${Math.ceil(flock.s-f.s)} m · Glide under`,'warn'];
  if (!matched(f)) {
    if (f.throttle > trim(f)+9 || f.throttle < trim(f)-14) {
      return ['Match speed',`${f.v>9.5?'Reduce':'Raise'} throttle to ${trim(f)}%`,'warn'];
    }
    return ['Match speed','Keep throttle in green'];
  }
  // Warn about the intercept, not the altitude several metres before it.
  const heightAt=s=>f.h+f.vy*Math.max(0,s-f.s)/f.v;
  for (const d of drones(f)) {
    if (d.s-f.s<15 && d.s>=f.s && Math.abs(f.x-d.x)<5 && Math.abs(d.h-heightAt(d.s)-1.16)<1.4) {
      return ['Drone!',d.h>=heightAt(d.s)+1.16?'Dive below':'Climb above','warn'];
    }
  }
  if (f.s<0 && f.h<1.9) return ['Pull up!',touch()?'Stick up':'W or ↑','warn'];
  if (flock && flock.s<0) return ['Bird flock ahead',`${Math.ceil(flock.s-f.s)} m · Glide under`,'warn'];
  if (gantry && f.s<=gantry.s && gantry.s-f.s<23) {
    const under=underBridge(f,gantry,heightAt(gantry.s-GANTRY_REACH));
    return ['Signal bridge',`${Math.ceil(gantry.s-f.s)} m · ${under?'Hold low':'Dive under or climb over'}`,under?'good':'warn'];
  }
  if (flock && f.h>FLARE_HEIGHT) return ['Bird flock ahead',`${Math.ceil(flock.s-f.s)} m · Drop to the deck`,'warn'];
  if (f.h<2.7 && Math.abs(f.x)>CLEARANCE) return [f.x>0?'Steer left':'Steer right','Line up both wheels','warn'];
  if (f.h<FLARE_HEIGHT) return [f.flaring?'Flaring':'Flare',f.flaring?'Ease onto the deck':touch()?'Hold flare for a soft landing':'Hold Space for a soft landing'];
  return ['On approach',Math.abs(f.x)>CLEARANCE ? 'Line up with the strip' : 'Glide onto the blue strip'];
}
export function instruments(f,train,cam,reduced) {
  el('hud').dataset.phase=f.phase;
  el('hud').dataset.camera=cam;
  text('cameraName',cameraNames[cam]);
  text('pass',two(f.course.leg+1));
  text('score',points(f.score));
  el('combo').hidden=!f.style && f.combo===1;
  text('combo',`${f.style?'+'+points(f.style)+' ':''}×${f.combo}`);
  const fx=f.effects.findLast(e=>e.points && f.time-e.at<1.18);
  const badge=el('bonus');
  badge.hidden=!fx || f.phase==='out' || f.sputter>0;
  if (!badge.hidden) text('bonus',`+${fx.points} ${tricks[fx.kind]}`);
  if (!badge.hidden && badge.dataset.trick!==fx.kind) {
    badge.dataset.trick=fx.kind;
    if (!reduced) badge.animate?.([{scale:'.53',opacity:0},{scale:'1.17',offset:.55},{scale:'1',opacity:1}],{duration:1000*tuning.motion.bonusPopSec});
  }
  if (!fx) delete badge.dataset.trick;
  text('speed',Math.round(3.6*(train.speed+f.v)));
  text('train',Math.round(train.speed*3.6));
  text('alt',f.h.toFixed(1));
  text('sink',f.phase==='roll'?`${Math.floor(f.roll)} m · ×${multiplier(f)}`:`${f.vy>0?'+':''}${f.vy.toFixed(1)} m/s`);
  const wind=el('wind'), shear=Math.abs(f.wind)>.85;
  wind.hidden=!f.passes || f.phase==='climb' || f.phase==='out';
  wind.classList.toggle('shear',shear);
  if (!wind.hidden) text('wind',`${shear?'Shear':'Wind'} ${f.wind<0?'←':'→'} ${Math.abs(f.wind).toFixed(1)} m/s`);
  text('offset',f.phase==='climb'?`×${multiplier(f)} precision`:
    Math.abs(f.x)<.05?'Centred':`${Math.abs(f.x).toFixed(2)} m ${f.x<0?'left':'right'}`);
  el('speed').classList.toggle('warn',!matched(f) && f.phase==='air');
  el('offset').classList.toggle('warn',Math.abs(f.x)>CLEARANCE && f.phase!=='climb');
  el('sink').classList.toggle('warn',f.vy < -1.95);
  el('needle').style.left=`${clamp(50+f.x*12/CLEARANCE,1,99)}%`;
  el('needle').style.rotate=`${-f.bank}rad`;
  const pct=`${100*clamp(f.s/LENGTH)}%`;
  el('progress').style.width=el('marker').style.left=pct;
  const cargo=f.course.cargo;
  el('guideRail').style.setProperty('--limit',`${100*(cargo?.s??LENGTH)/LENGTH}%`);
  text('distance',f.phase==='climb'?'Climb':f.s<0?`Deck in ${Math.ceil(-f.s)} m`:
    cargo?`High car ${Math.max(0,Math.ceil(cargo.s-f.s))} m`:`${Math.max(0,Math.ceil(LENGTH-f.s))} m left`);
  text('action',f.phase==='air'?'Flare':'Boost');
  el('boost').classList.toggle('ready',ready(f) || (f.phase==='air'&&f.h<FLARE_HEIGHT));
  el('lever').setAttribute('aria-valuenow',Math.round(f.throttle));
  el('handle').style.bottom=el('power').style.height=`${f.throttle}%`;
  el('zone').style.bottom=`${trim(f)-14}%`;
  text('pct',`${Math.round(f.throttle)}%`);
  const [callout,hint,kind='']=instruction(f);
  if (el('callout').textContent!==callout) {
    text('callout',callout);
    if (!reduced) el('callout').animate?.([{scale:'.84',opacity:.52},{scale:'1.07',offset:.6},{scale:'1',opacity:1}],{duration:1000*tuning.motion.cuePopSec});
  }
  text('hint',hint); el('cue').dataset.kind=kind;
}
export function presence(f,room,rivals,labels,live) {
  const count=room?.online ? room.peers.size+1 : 0;
  text('live',count ? `Live · ${count} ${count===1?'pilot':'pilots'}`:'Solo · Ghosts');
  el('live').classList.toggle('online',!!count);
  const board=[{...f,name:'You'},...live].sort((a,b)=>b.score-a.score);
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
  text('againLabel',f.reason && f.course.leg ? `Retry pass ${f.course.leg+1}` : 'Fly again');
  text('reason',f.reason||'Flight complete'); text('total',`${points(f.score)} pts`);
  text('chain',f.passes); text('pb',points(best)); text('roll',`${Math.floor(f.roll)} m`);
  const hints={
    'Train outran you':'Add throttle. The green band gives you a little extra speed over the train.',
    'Short of the deck':'Climb slightly to clear the back of the train before descending.',
    'Wheel off the edge':'Keep your alignment within 69 cm of centre until liftoff.',
    'Ran out of runway':'Tap Boost or Space as you reach 20 m. Take off before the yellow arrows end.',
    'Missed the runway':'Release the stick to descend. Aim for the white stripes at the back of the train.',
    'Hard landing':`Level the wings and hold Flare or Space below ${FLARE_HEIGHT} m to slow your descent.`,
    'Too fast on contact':'Move the throttle into the green and hold Flare just before touchdown.',
    'Bird strike':'Engine out! Let the plane glide below the V. Keep the propeller and canopy clear.',
    'High car strike':'Touch down near the rear stripes and boost as soon as you’ve rolled 20 m. Leave room to climb!',
    'Gantry strike':'Dive under the signal lights with level wings or climb right over the truss.',
    'Drone strike':'Watch for drones. Climb or dive to keep your wings clear.',
    'Off course':'Steer gently, then release to level the wings.',
  };
  text('tip',hints[f.reason]||'Your flight is in the logbook.');
}
