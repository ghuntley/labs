import { T, V, Parts, TAU, bright, group, mesh, canvasMap } from './art.js';
import { ALT, GATES, PAD, clamp } from './flight.js';
import { foil } from './suit.js';
import { Ribbon } from './effects.js';

const white=0xfffcf2, red=0xff3914, gold=0xf5ff23, ink=0x0c243b, steel=0x7891a4, blue=0x036ade;
const sides=[-1,1];
function chevron(p,x,y,z,angle,size,col) {
  for(const side of sides) {
    const a=angle+side*.88;
    p.box(col,x-Math.cos(a)*size*.47,y-Math.sin(a)*size*.47,z,size,size*.34,.18,0,0,a);
  }
}
function platform(root) {
  const p=new Parts(), lights=new Parts();
  p.box(ink,0,ALT-6,5,22,7,31);
  p.box(steel,0,ALT/2-8,24,42,ALT,53);
  p.box(steel,0,ALT-1.15,-9,6,.45,32);
  p.box(ink,0,ALT-.88,-9,5.1,.15,32);
  for (let i=0;i<8;i++) {
    for (const a of sides) {
      p.rod(steel,V(2.86*a,ALT-.83,1-3.2*i),V(2.86*a,ALT-1.33,-2-3.2*i),.22);
      lights.box(i<5?white:red,2.85*a,ALT-.52,-3.2*i,.34,.14,2.55);
    }
  }
  for (const a of sides) {
    p.box(ink,a*2.85,ALT-.74,-9,.48,.4,32);
    lights.box(white,a*2.32,ALT-.79,-9,.15,.03,32);
    for(let j=0;j<4;j++) {
      p.drum(ink,3.33*a,ALT+.34,2-7.8*j,.12,3.4,.12);
      lights.drum(red,3.33*a,ALT+2.11,2-7.8*j,.17,.3,.17);
    }
  }
  // The launch arrows lie flat on the catapult bed.
  const arrows=new Parts();
  for(let i=0;i<8;i++) for(const side of sides) arrows.box(gold,side*.59,ALT-.785,2-i*3.2,1.69,.04,.43,0,-side*.58);
  arrows.build(root,bright); p.build(root); lights.build(root,bright);
}
function barge(root) {
  const g=group(root), p=new Parts(), lamps=new Parts();
  g.position.set(PAD.x,0,-PAD.s);
  p.drum(ink,0,-1.7,0,24.6,3.36,24.6); p.drum(red,0,-1.36,0,24.7,.6,24.7);
  for(let i=0;i<6;i++) {
    const r=[24,21,17,12,8,4][i];
    lamps.drum(i===0?ink:i%2?white:red,0,-.06+.017*i,0,r,.1,r);
  }
  lamps.hoop(gold,0,.12,0,23,.21,Math.PI/2);
  for(let j=0;j<32;j++) {
    const a=TAU*j/32;
    lamps.box(white,Math.cos(a)*22,.09,Math.sin(a)*22,.87,.05,.24,0,-a);
  }
  for (const a of sides) for (const b of sides) {
    const x=21*a,z=18*b;
    p.drum(ink,x,-1.5,z,2,3.6,2);
    p.drum(white,x,2,z,.58,6,.58); lamps.drum(red,x,5,z,.6,1.5,.6);
    p.rod(ink,V(x,-1,z),V(x*.75,-1,z*.75),1);
  }
  for(let j=0;j<6;j++) {
    const x=(j%2?1:-1)*(48+j*13),z=j*34-90;
    p.ball(white,x,-2.2,z,3,2.4,9); p.box(white,x,.55,z,4,1.6,7); p.box(ink,x,1.7,z,3,.7,4);
    p.rod(ink,V(x,2,z),V(x,5,z),.11); p.box(red,x+.7,4.6,z,1.5,.8,.1);
  }
  p.build(g); lamps.build(g,bright);
  const shadow=mesh(g,new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:ink,transparent:true,opacity:.31,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;
  return p=>{
    shadow.visible=p.h<55;
    shadow.position.set(p.x-PAD.x-p.h*.28,.17,PAD.s-p.s);
    shadow.scale.set(3+.074*p.h,1.6+.05*p.h,1);
  };
}
function banner(root,g) {
  const p=new Parts();
  p.ball(red,0,g.r+32,0,11,13,11); p.ball(white,0,g.r+30,0,11.27,10.8,11.27);
  p.box(ink,0,g.r+14,0,4.1,2.1,4.1);
  for(const a of sides) {
    p.rod(ink,V(2*a,g.r+15,0),V(6*a,g.r+24,0),.18);
    p.rod(ink,V(2*a,g.r+14,0),V(14*a,g.r+7,0),.12);
    p.rod(ink,V(14*a,g.r+4,0),V(9*a,g.r-2,0),.11);
  }
  p.build(root);
  const map=canvasMap(512,c=>{
    c.fillStyle='#0c213a'; c.fillRect(0,0,512,512); c.scale(1,5.4);
    c.fillStyle='#edff19'; c.font='italic 900 70px sans-serif'; c.textAlign='center'; c.fillText('WINGLINE',256,74);
  });
  map.colorSpace=T.SRGBColorSpace;
  mesh(root,new T.PlaneGeometry(29,5.5),new T.MeshBasicMaterial({map}),0,g.r+5,0);
}
function drone(root,p,x,h,rotors) {
  p.ball(ink,x,h,0,2.5,1.11,1.53); p.ball(red,x,h+.46,0,2.3,.81,1.32);
  p.ball(gold,x,h,1.47,.38,.38,.38);
  for (const side of sides) {
    const a=x+side*3.6;
    p.rod(ink,V(x,h,0),V(a,h+.42,0),.23);
    p.drum(white,a,h+.61,0,.46,.81,.46);
    const m=new Parts().box(ink,0,0,0,4.83,.13,.45).box(steel,0,0,0,.42,.12,4.85).build(root);
    m.position.set(a,h+1.12,0); rotors.push(m);
  }
}
function diver(p,x,y,a,col) {
  // A head-in star. Link the hands and split the legs against the sky.
  const v=(u,h,z=0)=>V(x+Math.cos(a)*u-Math.sin(a)*h,y+Math.sin(a)*u+Math.cos(a)*h,z);
  const head=v(0,1.68),glass=v(0,1.68,.19);
  p.rod(col,v(0,-.98),v(0,1.03),.61);
  p.ball(white,head.x,head.y,0,.5,.49,.53); p.ball(ink,glass.x,glass.y,.28,.46,.31,.36);
  for(const s of sides) {
    p.rod(ink,v(0,.76),v(s*2.48,.26),.24); p.rod(col,v(s*1.3,.49),v(s*2.6,.29),.252);
    p.rod(ink,v(0,-.5),v(s*.84,-2.85),.31); p.rod(white,v(s*.84,-2.85),v(s*.94,-3.18),.29);
  }
}
function motors(root,g,p,rotors,smoke) {
  for (let i=0;i<5;i++) {
    const a=i*TAU/5, x=(g.r+5)*Math.cos(a), y=(g.r+5)*Math.sin(a);
    const rig=foil(root,i%2?red:blue,14,8,true); rig.position.set(x,y,0);
    p.hoop(ink,x,y,-1.17,2.7,.15); diver(p,x,y,0,red);
    const prop=new Parts().box(steel,0,0,0,4.9,.27,.17).box(white,0,0,0,.27,4.9,.17).build(root);
    prop.position.set(x,y,-1.19); rotors.push(prop);
    const ribbon=new Ribbon(root,i%2?0xff592d:0xffffff,35);
    // Ribbon vertices live in world space, independent of the motor transform.
    for(let j=0;j<ribbon.path.length;j++) {
      const u=j/(ribbon.path.length-1), b=a+u*1.73, r=g.r+5+u*4;
      ribbon.path[j].set(g.x+r*Math.cos(b),g.h+r*Math.sin(b),-g.s-1-u*92);
    }
    smoke.push(ribbon);
  }
}
function jet(parent,side) {
  const rig=group(parent), p=new Parts(), c=side<0?red:blue;
  p.ball(white,0,0,0,1.38,1.24,9.8); p.ball(c,0,.14,.5,1.41,.91,9.2);
  p.ball(ink,0,1.05,2.34,.98,1.13,2.72);
  p.ball(0x4f8ba8,0,1.32,2.28,.93,.88,2.52);
  p.drum(ink,0,0,-7.47,1.12,2,1.12,Math.PI/2); p.drum(0xff9518,0,0,-8.55,.78,.28,.78,Math.PI/2);
  for(const s of sides) {
    p.box(c,5.4*s,0,-.66,11.7,.34,3.35,0,.48*s);
    p.box(white,5.4*s,.055,.105,11.8,.38,.89,0,.48*s);
    p.box(ink,9.6*s,.02,-2.85,1.13,.45,3.59,0,.48*s);
    p.box(c,2.7*s,.6,-7,5.4,.29,2.12,0,.44*s);
    p.box(c,1.22*s,1.73,-6.1,.34,4.2,2.71,-.48,0,-.21*s);
    p.box(white,1.48*s,3,-6.78,.37,.43,2.81,-.48,0,-.21*s);
    p.drum(ink,1.34*s,.11,2,.67,2.4,.67,Math.PI/2);
  }
  p.build(rig);
  const smoke=new Ribbon(parent,c,32), whiteSmoke=new Ribbon(parent,white,32);
  return (g,dist,cam,t)=>{
    const x=g.x+side*(g.r+9.4+Math.max(dist,0)*.16), y=g.h+dist*.055, z=-g.s-dist*.76;
    rig.position.set(x,y,z); rig.rotation.set(-.05,-side*.193,side*.004*clamp(dist,-55,100));
    for(let i=0;i<32;i++) {
      const u=i*6;
      smoke.path[i].set(x+side*(1.7+u*.25),y+u*.08,z-8-u);
      whiteSmoke.path[i].set(x+side*(10.2+u*.25),y+u*.07+rig.rotation.z*side*10,z-u-1);
    }
    smoke.draw(cam,t,.94,3.6,.92); whiteSmoke.draw(cam,t,.59,2.24,.83);
  };
}
function gate(parent,g) {
  const root=group(parent), hoop=group(root), p=new Parts(true), rim=new Parts(), marks=new Parts();
  const r=g.r, rotors=[], smoke=[], planes=[];
  hoop.position.set(g.x,g.h,-g.s);
  const thin = g.kind==='jet'||g.kind==='diver'||g.kind==='motor';
  rim.hoop(ink,0,0,0,r+1.1,thin ? .52 : 1.23);
  rim.hoop(gold,0,0,.43,r+.12,.34);
  for (let i=0;i<8;i++) {
    const a=i*TAU/8;
    rim.hoop(i%2?0xff4616:white,0,0,.27,r+1.22,thin ? .52 : 1.15,0,a-.32,.64);
    if(!thin) rim.hoop(gold,0,0,1.45,r+1.21,.19,0,a-.09,.18);
    if (i%2===0) chevron(marks,(r-2.68)*Math.cos(a),(r-2.68)*Math.sin(a),.66,a+Math.PI,2.28,gold);
  }
  rim.build(hoop,bright);
  const arrows=marks.build(hoop,bright);
  // The four short arcs trace the actual Perfect radius in the scoring plane.
  const target=new Parts();
  for(let i=0;i<4;i++) target.hoop(white,0,0,0,r*.29,.18,0,i*TAU/4+.45,.68);
  const center=target.build(hoop,bright);
  if(g.kind==='banner') banner(hoop,g);
  if(g.kind==='drone') for(const side of sides) {
    drone(hoop,p,r*.85*side,r*1.16,rotors);
    p.rod(ink,V(.85*r*side,r*1.16,0),V(.73*r*side,.76*r,0),.14);
  }
  if(g.kind==='motor') motors(hoop,g,p,rotors,smoke);
  if(g.kind==='diver') for(let i=0;i<16;i++) {
    const a=TAU*i/16, d=r+2.38;
    diver(p,d*Math.cos(a),d*Math.sin(a),a+Math.PI/2,i%2?red:blue);
  }
  if(g.kind==='jet') for(const side of sides) planes.push(jet(root,side));
  if(p.indices.length) p.build(hoop);
  return (state,cam)=>{
    const dist=g.s-state.s, t=state.time;
    root.visible=dist> -22 && dist<455;
    if(!root.visible) return;
    center.visible=state.next===g.i && dist>9;
    arrows.scale.setScalar(1+.029*Math.sin(t*6));
    for(const m of rotors) {
      if(g.kind==='motor') m.rotation.z=t*47;
      else m.rotation.y=t*46;
    }
    for(const trail of smoke) trail.draw(cam,t,.63,2.16,.78);
    for(const fly of planes) fly(g,dist,cam,t);
  };
}
export function course(scene) {
  const root=group(scene), ramp=group(root), gates=GATES.map(g=>gate(root,g)), landing=barge(root);
  platform(ramp);
  return {root,draw(p,camera) {
    ramp.visible=p.s<50;
    for(const draw of gates) draw(p,camera);
    landing(p);
  }};
}
