import { T, group, mesh, surface } from './art.js';
import { aircraft, quadcopter } from './aircraft.js';
import { prairie } from './prairie.js';
import { freight, aircraftShadow } from './freight.js';
import { clamp, drones } from './flight.js';
import { corridor } from './corridor.js';
import { bursts, obstacles } from './obstacles.js';
import { tuning } from './tuning.js';

function trails(scene, color) {
  const count = 28;
  const geo = new T.BufferGeometry(), pos = new T.BufferAttribute(new Float32Array(count * 6), 3);
  const colors = [], indices = [], tint = new T.Color(color);
  for (let i=0;i<count;i++) {
    for (let j=0;j<2;j++) colors.push(tint.r,tint.g,tint.b,.61 * (1-i/count)**1.6);
    const k = i*2;
    if (i) indices.push(k-2,k,k-1,k-1,k,k+1);
  }
  geo.setIndex(indices); geo.setAttribute('position',pos);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4));
  const m = mesh(scene,geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false}));
  m.frustumCulled=false;
  const tip = new T.Vector3();
  return (root,side,f,time) => {
    tip.set(side*4.61,1.17,-.08).applyQuaternion(root.quaternion).add(root.position);
    for (let i=0;i<count;i++) {
      const t = i/count, w = (.059 + .36*t) * (f.phase==='climb' ? 1.6 : 1);
      const x = tip.x - f.vx*t + t*Math.sin(t*17+time*4)*.26;
      const y = tip.y - (f.vy || 0)*t*.76 + t*Math.cos(t*16+time*5)*.36;
      for (let j=0;j<2;j++) pos.setXYZ(i*2+j,x+(j-.5)*w,y+(j-.5)*w*1.53,tip.z+t*35);
    }
    pos.needsUpdate=true;
  };
}
function planeRig(scene, index) {
  const p = group(scene), model = aircraft(p,index < 0 ? 0 : 1+index%3);
  const stream = group(p), smoke = [trails(stream,0xffffff),trails(stream,index<0 ? 0xffe992 : 0xb1e6ff)];
  // Keep a rival in the correct place even if it passes directly through
  // the chase camera. Never change a material on the shared plane template.
  let translucent=false;
  const parts=[];
  function ghost(fade) {
    if (!parts.length) model.root.traverse(m=>{
      if (!m.isMesh) return;
      const mat=m.material.clone(); mat.transparent=true; mat.depthWrite=false;
      parts.push({m,original:m.material,mat});
    });
    for (const {m,mat,original} of parts) {
      mat.opacity=original.opacity*fade;
      m.material=fade<1?mat:original;
    }
    translucent=fade<1;
  }
  return { p, draw(f,t,z=0,show=true,fade=1) {
    if (translucent || fade<1) ghost(fade);
    model.pose(f,t,z);
    stream.visible=show;
    if (show) smoke.forEach((update,i)=>update(model.root,i?1:-1,f,t));
  } };
}
function tyreSmoke(scene) {
  const map=surface(64,64,c=>{
    const gradient=c.createRadialGradient(32,32,0,32,32,32);
    gradient.addColorStop(0,'#fafafa'); gradient.addColorStop(1,'#d9e9ff00');
    c.fillStyle=gradient; c.fillRect(0,0,64,64);
  });
  const clouds=Array.from({length:12},()=>{
    const m=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false}));
    scene.add(m); return m;
  });
  return (f,reduced)=>{
    for (let i=0;i<clouds.length;i++) {
      const m=clouds[i], age=(f.phase==='roll'?f.age:.85-f.bounce)-Math.floor(i/2)*.034;
      m.visible=!reduced && (f.phase==='roll'||f.bounce>0) && age>=0 && age<.85;
      if (!m.visible) continue;
      const side=i%2?1:-1;
      m.position.set(f.x+side*(.9+age*1.26),.09+age*(.65+i*.08),-.72+age*(6+i*.58));
      m.scale.setScalar(.74+age*2.59);
      m.material.opacity=.9*(1-age/.85)**1.4;
    }
  };
}
export function hero(t) {
  // An escort above the far fields, clear of the wordmark and pilot.
  const course=corridor(0,t);
  course.rings=[];
  for (const b of course.flocks[0].birds) {
    const x=b.x, z=b.s+6;
    b.x=-32+.58*x-.82*z; b.s=33+.82*x+.58*z;
    b.h+=2.7; b.heading+=.95;
  }
  return { course, effects:[], x:1.53 + .22*Math.sin(t*.49), s:10+Math.sin(t*.26)*1.65, h:1.62+.143*Math.sin(t*.83),
    vx:0, pitch:.13+Math.sin(t*.73)*.022, bank:-.34+Math.sin(t*.55)*.052, phase:'air' };
}
export function createView(canvas, film) {
  let gl;
  try { gl = canvas.getContext('webgl2', { antialias:true, alpha:false, preserveDrawingBuffer:film }); } catch {}
  gl ||= canvas.getContext('webgl2');
  if (!gl || gl.isContextLost()) throw Error('WebGL 2 unavailable');
  const renderer = new T.WebGLRenderer({ canvas, context:gl });
  renderer.localClippingEnabled=true;
  renderer.debug.onShaderError=(ctx,program,vs,fs)=>{
    throw Error(ctx.getProgramInfoLog(program)+ctx.getShaderInfoLog(vs)+ctx.getShaderInfoLog(fs));
  };
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(46,1,.075,1500);
  scene.fog=new T.FogExp2(0xc5deee,.00274);
  const sun = new T.DirectionalLight(0xfff0cb,2.32);
  sun.position.set(-.76,1,.41);
  scene.add(sun, new T.HemisphereLight(0xf1f6ff,0xd9c1bb,1.92));
  const land = prairie(scene), train = freight(scene), shadow = aircraftShadow(scene), contact = tyreSmoke(scene);
  const pilot = planeRig(scene,-1), others = [], hazards = [], vector = new T.Vector3();
  const crossing=obstacles(scene), particles=bursts(scene);
  const limit = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
  let w, h, budget=1760000, slowSec=0;
  function resize(dt) {
    const width=canvas.clientWidth || 1, height=canvas.clientHeight || 1;
    const {slowStepSec,stallStepSec,resizeDelaySec}=tuning.rendering;
    slowSec = Math.max(0,slowSec+(dt>slowStepSec ? dt : -dt));
    const reduce = !film && tuning.rendering.enabled && slowSec>=resizeDelaySec && budget>420000;
    if (!reduce && width===w && height===h) return;
    if (reduce) { budget=Math.max(420000,budget*(dt>stallStepSec ? .5 : .72)); slowSec=0; }
    w=width; h=height;
    const ratio = Math.min(film ? 1 : Math.min(devicePixelRatio,2,Math.sqrt(budget/w/h)),limit/Math.max(w,h));
    renderer.setDrawingBufferSize(w,h,ratio);
    camera.aspect=w/h;
  }
  function frame(f,mode,t,reduced) {
    const motion=tuning.motion;
    const a = camera.aspect, narrow=a<1, x=f.x, y=f.h+1.38;
    let cx=.5, cy=.5;
    const look = (px,py,pz,tx,ty,tz,fov) => {
      camera.position.set(px,py,pz); camera.lookAt(tx,ty,tz); camera.fov=fov;
    };
    if (mode==='hero') {
      const angle=.956 + .031*Math.sin(t*.31);
      cx=narrow ? .482 : .705; cy=narrow ? .51 : .488;
      const lens = narrow ? Math.min(.90,a*1.083) : Math.min(1.36,a*.594);
      const d = 11.1;
      look(x+d*Math.sin(angle),y+d*(narrow ? .29 : .131),d*Math.cos(angle),x,y,0,2*Math.atan(.5/lens)*180/Math.PI);
    } else if (mode==='side') {
      const d=Math.max(20,12/a);
      look(x+d,y+2.23,6,x,y-1.02,-1,narrow?54:35);
    } else if (mode==='wheel') {
      // A lens just forward of the right main, looking back across the gear.
      look(x+1.58,f.h+.658,-2.23,x+.38,f.h+.53,-.32,narrow?98:78);
    } else if (mode==='tail') {
      look(x,y+1.65,2.72,x,y-.57,-5.2,narrow?87:65);
    } else if (mode==='deck') {
      look(.66,.31,-7,x,y-.14,0,narrow?83:56);
    } else {
      const lift=f.phase==='climb' ? clamp(f.age/motion.pullbackSec) : 0;
      const reach=Math.max(13,9.9/a)+(reduced?0:lift*motion.pullbackM);
      const high=clamp(f.h/8), angle=.23+high*.103-.39*lift;
      cy=narrow ? .54 : .62;
      look(x*.81-f.vx*.22,y+reach*angle,reach,x*.97,y,0,(narrow?69:49)+(reduced?0:lift*motion.climbFovDeg));
      if (!reduced) camera.rotateZ(-f.bank*motion.bankRatio);
    }
    if (mode!=='hero' && !reduced) {
      const strike=f.effects.findLast(e=>e.kind==='strike');
      const hit=strike ? clamp(1-(f.time-strike.at)/motion.strikeDecaySec) : 0;
      const bump=f.phase==='roll' ? Math.exp(-f.age*motion.touchdownDecayPerSec) : f.phase==='out' ? motion.crashRatio : 0;
      const shake=motion.strikeShakeM*hit+motion.touchdownShakeM*bump+motion.windShakeSec*Math.abs(f.wind);
      camera.position.x+=shake*Math.sin(t*motion.shakeXRadPerSec);
      camera.position.y+=shake*Math.cos(t*motion.shakeYRadPerSec);
      camera.rotateZ(shake*motion.rollRadPerM*Math.sin(t*motion.shakeRollRadPerSec));
      if (f.phase==='climb') camera.fov+=motion.liftKickDeg*Math.sin(Math.PI*clamp(f.age/motion.liftKickSec));
    }
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8]=1-cx*2;
    camera.projectionMatrix.elements[9]=cy*2-1;
  }
  function project(x,y,z) {
    vector.set(x,y,z).project(camera);
    return vector.z<1 && vector.z>0 && Math.abs(vector.x)<1-80/w && Math.abs(vector.y)<1 ?
      { x:(vector.x+1)*w/2, y:(1-vector.y)*h/2 } : null;
  }
  function draw(f,mode,time,distance,rivals=[],dt=0,reduced=!tuning.motion.enabled) {
    resize(dt); frame(f,mode,time,reduced);
    pilot.draw(f,time,0,!reduced && (f.phase==='climb'||!!f.sputter||Math.abs(f.bank)>.18||f.flaring));
    shadow(f); contact(f,reduced); train(f);
    land(distance+f.s,camera,time);
    others.forEach(o=>o.p.visible=false);
    rivals.forEach((r,i)=>{
      const o=others[i] ??= planeRig(scene,i);
      const z=f.s-r.s;
      const near=Math.hypot((r.x-f.x)*.66,r.h-f.h,z*.48);
      const inLens=mode==='chase' && z>1 && Math.abs(r.x-f.x)<4.5 && Math.abs(r.h-f.h)<5;
      const fade=!r.live ? 1 : inLens ? .12 : clamp((near-1.3)/1.7,.11,1);
      o.p.visible=true;
      o.draw(r,time,z,!reduced && fade>.5,fade);
    });
    hazards.forEach(m=>m.visible=false);
    const obstacles=drones(f);
    obstacles.forEach((r,i)=>{
      const m=hazards[i] ??= quadcopter(scene);
      m.visible=true; m.position.set(r.x,r.h,f.s-r.s); m.rotation.z=.19*Math.sin(time*4);
    });
    crossing(f,distance,camera,reduced); particles(f,camera,reduced);
    renderer.render(scene,camera);
    if (film) return;
    return [ ...rivals.map((r,i)=>others[i].p.visible && project(r.x,r.h+2.94,f.s-r.s)),
      ...obstacles.map(r=>project(r.x,r.h+1.13,f.s-r.s)) ];
  }
  return { draw, dispose:()=>renderer.dispose() };
}
