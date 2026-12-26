import { T, TAU, bake, beam, box, cyl, grid, group, mesh, oval, panel, polygon, surface } from './art.js';
import { clamp, DECK } from './flight.js';
import { windAt } from './corridor.js';
import { tuning } from './tuning.js';

// Reuse geometry and one instance buffer per moving part, including when
// several formations, dust columns and a particle burst are on screen.
function batch(scene, geometry, material, count) {
  const m = new T.InstancedMesh(geometry, material, count);
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(m);
  return m;
}
function put(m, pose, color) {
  pose.updateMatrix();
  if (color) m.setColorAt(m.count, color);
  m.setMatrixAt(m.count++, pose.matrix);
}
function upload(...meshes) {
  for (const m of meshes) {
    m.visible = !!m.count;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
}
function geese(scene) {
  const ink = 0x101626, grey = 0x514841, neck = 0x191925;
  const body = new T.Group();
  oval(body, grey, 0, 0, 0, .19, .16, .48, 8);
  oval(body, 0xffefcf, 0, -.075, -.06, .17, .117, .39, 8);
  beam(body, neck, [0,0,.27], [0,.12,.74], .137);
  oval(body, ink, 0, .13, .76, .106, .117, .17, 8);
  oval(body, 0xfff2da, 0, .097, .74, .112, .068, .09, 8);
  oval(body, 0xffa02a, 0, .1, .944, .071, .043, .14, 8);
  box(body, ink, 0, .03, -.46, .35, .055, .25);
  bake(body);
  const torso = body.children[0];
  const bodies = batch(scene, torso.geometry, torso.material, 32);
  const wing = new T.Group();
  // Swept primaries and a pale leading edge keep the silhouette legible
  // both against the sky and looking down onto the fields.
  const profile = [[0,0,.24,-.34],[.46,.17,.32,-.36],[.75,.18,.23,-.38],
    [.91,.12,.11,-.38],[1.08,.04,-.06,-.34],[1.27,-.07,-.31,-.36]];
  mesh(wing, grid(profile.length-1, 1, (i,j,u,v) => {
    const [x,y,a,b] = profile[i];
    return [x,y,j ? a : b,u,v];
  }), ink);
  for (let i=1;i<4;i++) {
    const [x,y,z] = profile[i], [a,b,c] = profile[i+1];
    beam(wing, 0xd7c697, [x,y,z], [a,b,c], .055);
  }
  bake(wing);
  const foil = wing.children[0];
  const wings = batch(scene, foil.geometry, foil.material, 64);
  const p = new T.Object3D();
  return (f, flocks) => {
    bodies.count = wings.count = 0;
    for (const flock of flocks) for (const b of flock.birds) {
      if (b.s < f.s - 24) continue;
      p.position.set(b.x,b.h,f.s-b.s);
      p.rotation.set(.07,b.heading,0,'YXZ');
      p.scale.setScalar(1);
      put(bodies,p);
      for (const side of [-1,1]) {
        p.scale.x = side;
        p.rotation.z = side * (.12 + Math.sin(b.flap)*.69);
        put(wings,p);
      }
    }
    upload(bodies,wings);
  };
}

function hoopPaint() {
  return surface(1024,1024,c=>{
    c.translate(512,512);
    const halo = c.createRadialGradient(0,0,330,0,0,510);
    for (const [stop,color] of [[0,'#ffd20000'],[.6,'#ffdc20bb'],[1,'#ff900000']]) halo.addColorStop(stop,color);
    c.fillStyle=halo; c.fillRect(-512,-512,1024,1024);
    const arc=(r,w,color,a=0,b=TAU)=>{
      c.lineWidth=w; c.strokeStyle=color; c.beginPath(); c.arc(0,0,r,a,b); c.stroke();
    };
    arc(430,44,'#9f4106'); arc(432,38,'#ff9400'); arc(426,27,'#ffdf11'); arc(418,7,'#ffffd9');
    for (let i=0;i<12;i++) {
      c.rotate(TAU/12);
      arc(441,8,'#fffba7',.06,.38);
      arc(426,39,'#fffde2',-.042,.042);
      if (i%3) continue;
      polygon(c,'#ad4205',355,0,431,-62,502,0,431,62);
      polygon(c,'#ffcd00',366,0,431,-53,491,0,431,53);
      polygon(c,'#ffffea',380,0,423,-13,431,-42,441,-13,477,0,441,13,431,42,423,13);
    }
  });
}
function hoop(scene,map) {
  const ring = group(scene);
  const face = new T.MeshBasicMaterial({map, side:T.DoubleSide, transparent:true, depthWrite:false});
  panel(ring,face,0,0,0,2.38,2.38);
  const rim = new T.MeshBasicMaterial({color:0xffaf03, transparent:true, depthWrite:false});
  mesh(ring,new T.TorusGeometry(1,.036,6,64),rim,0,0,-.045);
  return (f, gate, i, reduced)=>{
    if (!gate) { ring.visible=false; return; }
    const burst = f.effects.find(e=>e.s===gate.s && e.points), age = burst ? f.time-burst.at : 0;
    const distance = gate.s-f.s;
    ring.visible = (burst ? age<.56 : distance>-3) && (!gate.climb || f.phase==='climb' || f.phase==='roll');
    if (!ring.visible) return;
    ring.position.set(gate.x,gate.h,-distance);
    const motion=tuning.motion;
    ring.scale.setScalar(gate.radius*(reduced ? 1 : 1+age*motion.ringGrowthPerSec));
    ring.rotation.z = reduced ? 0 : motion.ringSpinRadPerSec*f.course.clock*(i%2?-1:1)+age*motion.ringBurstRadPerSec;
    face.opacity = rim.opacity = burst ? (1-age/.56)**2 : clamp(1+distance/3);
  };
}

function stripe() {
  const map=surface(256,64,c=>{
    c.fillStyle='#181e34'; c.fillRect(0,0,256,64);
    for (let j=-1;j<5;j++) polygon(c,'#ffc315',j*64,0,j*64+32,0,j*64-4,64,j*64-36,64);
  });
  return new T.MeshBasicMaterial({map});
}
function infrastructure(scene) {
  const steel=0x203450, silver=0x9fb2c3, paint=stripe();
  const red=new T.MeshBasicMaterial(), amber=new T.MeshBasicMaterial();
  const arch=group(scene), truss=group(arch), legs=group(arch);
  const crate=group(scene);
  // Truss depth is 1.65 m. The legs telescope with the clearance.
  for (const z of [-.41,.41]) {
    box(truss,steel,0,.12,z,18.6,.24,.23);
    box(truss,steel,0,1.51,z,18.6,.28,.25);
    for (let i=0;i<12;i++) beam(truss,silver,[i*1.5-9,i%2?.19:1.48,z],[i*1.5-7.5,i%2?1.48:.19,z],.14);
  }
  box(crate,0xc43a1b,0,2.2,0,3.36,4.4,11.88);
  for (const y of [.41,3.99]) panel(crate,paint,0,y,6.14,3.42,.65);
  for (const s of [-1,1]) {
    for (const z of [-.41,.41]) box(legs,steel,s*9,.5,z,.42,1,.35);
    box(legs,steel,4.9*s,.06,0,8,.08,1.37);
    for (let i=0;i<4;i++) box(legs,i%2?0xffffff:0xe33217,9*s,.55+i*.1,0,.52,.1,1.19);
    panel(truss,paint,s*4.5,.21,.55,9,.42);
    for (const x of [3,6.8]) {
      box(truss,0x101525,s*x,1,.52,1.08,1.46,.46);
      for (const [y,mat] of [[1.34,red],[.74,amber]]) cyl(truss,mat,s*x,y,.8,.26,.14,'z');
    }
    box(crate,0xe84520,s*.8,2.2,5.99,1.51,4.07,.1);
    for (let j=0;j<30;j++) box(crate,0xe6541c,1.68*s,2.2,j*.39-5.64,.11,4.16,.18);
    for (const x of [.34,1.27]) cyl(crate,silver,s*x,2.2,6.08,.048,3.91);
    box(crate,steel,s*1.38,4.44,5.74,.54,.13,.53);
    cyl(crate,red,1.38*s,4.62,5.74,.17,.31);
  }
  bake(legs); bake(truss); bake(crate);
  return (f,reduced)=>{
    const {gantry,cargo,clock}=f.course;
    // Cap each lamp at three flashes per second even when tuning live.
    const flash=Math.sin(clock*Math.min(3*TAU,tuning.motion.signalRadPerSec))>0;
    red.color.set(reduced||flash?0xff3020:0x9f1118);
    amber.color.set(reduced||!flash?0xffef39:0xb45000);
    arch.visible=!!gantry && f.s<gantry.s+9;
    if (arch.visible) {
      arch.position.z=f.s-gantry.s;
      truss.position.y=gantry.bottom;
      legs.position.y=-2; legs.scale.y=gantry.bottom+2;
    }
    crate.visible=!!cargo;
    if (cargo) crate.position.z=f.s-cargo.s-cargo.length/2;
  };
}

function weather(scene) {
  const socks=Array.from({length:5},(_,i)=>{
    const mast=group(scene,(i%2?1:-1)*13,-DECK);
    cyl(mast,0xf4f2dd,0,3.4,0,.076,6.8);
    const bag=group(mast,0,6.75);
    for (let j=0;j<5;j++) {
      const r=.49-.06*j;
      mesh(bag,new T.CylinderGeometry(r-.06,r,.63,10),j%2?0xffffff:0xff4714,.31+j*.62).rotation.z=-Math.PI/2;
    }
    bake(bag);
    return {mast,bag};
  });
  const map=surface(64,64,c=>{
    const g=c.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#ffe0a0'); g.addColorStop(.42,'#e9b76b99'); g.addColorStop(1,'#df9e4a00');
    c.fillStyle=g; c.fillRect(0,0,64,64);
  });
  const dust=batch(scene,new T.PlaneGeometry(),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.43}),180);
  const p=new T.Object3D();
  return (f,distance,camera)=>{
    const {clock,devils,leg}=f.course;
    for (const [i,{mast,bag}] of socks.entries()) {
      mast.visible=leg>0;
      if (!mast.visible) continue;
      mast.position.z=((distance+f.s+8192+i*52)%260)-200;
      const wind=windAt(f.course,0,f.s-mast.position.z);
      bag.rotation.set(0,.15*Math.sin(clock*4+i),-Math.PI/2+Math.atan(wind*4)+.1*Math.sin(clock*9+i));
    }
    dust.count=0;
    for (const d of devils) for (let i=0;i<60;i++) {
      const u=(i/60+clock*.39)%1, a=clock*6+i*.44;
      const r=.6+u*2.3+1.5*Math.exp(-u*19), size=(1+u*2)*Math.sin(u*Math.PI)**.35;
      p.position.set(d.x+Math.sin(a)*r+u*u*d.push, u*14-DECK, f.s-d.s+Math.cos(a)*r);
      p.quaternion.copy(camera.quaternion); p.rotateZ(.28*Math.sin(a));
      p.scale.set(size*2.1,size,1); put(dust,p);
    }
    upload(dust);
  };
}

export function obstacles(scene) {
  const birds=geese(scene), paint=hoopPaint(), rings=Array.from({length:3},()=>hoop(scene,paint));
  const steel=infrastructure(scene), wind=weather(scene);
  return (f,distance,camera,reduced)=>{
    birds(f,f.course.flocks);
    rings.forEach((draw,i)=>draw(f,f.course.rings[i],i,reduced));
    steel(f,reduced); wind(f,distance,camera);
  };
}

export function bursts(scene) {
  const quill=surface(64,128,c=>{
    polygon(c,'#fff',31,0,48,14,57,42,46,58,57,52,54,78,35,108,33,128,29,128,28,108,13,88,8,63,17,71,7,52,12,22);
    polygon(c,'#adb7c4',30,19,35,106,30,122);
  });
  const feathers=batch(scene,new T.PlaneGeometry(.42,1),new T.MeshBasicMaterial({map:quill,side:T.DoubleSide,alphaTest:.4}),72*3);
  const sparks=batch(scene,new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),80);
  const p=new T.Object3D(), color=new T.Color();
  return (f,camera,reduced)=>{
    feathers.count=sparks.count=0;
    if (reduced) return upload(feathers,sparks);
    for (const fx of f.effects) {
      const t=f.time-fx.at;
      if (fx.kind==='strike' && t<1.32) {
        for (let i=0;i<72;i++) {
          const a=i*2.4, u=1-Math.exp(-t*5), r=u*(2+i%11*.49);
          p.position.set(fx.x+r*Math.sin(a),fx.h+r*Math.cos(a)+u-3*t*t,f.s-fx.s+u*(i%9-3));
          p.quaternion.copy(camera.quaternion); p.rotateZ(a+t*(i%13-6)); p.rotateY(Math.sin(i+t*12));
          p.scale.setScalar((.35+i%5*.13)*clamp((1.32-t)*2));
          put(feathers,p,color.set(i%3?0xfff9dd:0x293049));
        }
      } else if (['ring','climb','speed'].includes(fx.kind) && t<.8) {
        for (let i=0;i<80;i++) {
          const a=i*2.4, r=4.9+t*(i%13-7);
          p.position.set(fx.x+r*Math.cos(a),fx.h+r*Math.sin(a)-t*t,f.s-fx.s-t*(i%18));
          p.rotation.set(0,0,a);
          const size=(.8-t)*(.11+i%5*.025);
          p.scale.set(size,size,size*3); put(sparks,p,color.set(i%2?0xffce06:0xffffd8));
        }
      }
    }
    upload(feathers,sparks);
  };
}
