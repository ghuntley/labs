import { T, V, canvasMap, mesh, random } from './art.js';
import { clamp } from './flight.js';

// A history of world-space nozzle positions, resampled in the camera plane.
// The two edge vertices carry a local coordinate for billowing smoke opacity.
let noise;
function smokeMap() {
  const rng = random(848);
  return canvasMap(128, (c, n) => {
    for (let i=0; i<n*n; i++) {
      c.fillStyle=`rgb(${rng()*255},${rng()*255},0)`; c.fillRect(i%n, Math.floor(i/n), 1, 1);
    }
  });
}
export class Ribbon {
  constructor(scene, color, count=44) {
    noise ??= smokeMap();
    this.path = Array.from({length:count},()=>V());
    this.tip=V(); this.side=V(); this.axis=V();
    const geo = new T.PlaneGeometry(1,1,1,count-1);
    this.pos = geo.attributes.position.setUsage(T.DynamicDrawUsage);
    this.u = { tint:{value:new T.Color(color).convertLinearToSRGB()}, tex:{value:noise}, strength:{value:1}, time:{value:0} };
    this.mesh=mesh(scene,geo,new T.ShaderMaterial({
      uniforms:this.u, transparent:true, side:T.DoubleSide, depthWrite:false, forceSinglePass:true,
      vertexShader:`varying vec2 v;
        void main(){v=vec2(uv.x*2.-1.,1.-uv.y);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 v; uniform float time,strength; uniform vec3 tint; uniform sampler2D tex;
        void main(){
          vec2 p=vec2(v.x*.023,v.y*.24-time*.16);
          vec2 f=texture2D(tex,p).rg*.52+texture2D(tex,2.1*p).rg*.31+texture2D(tex,4.2*p).rg*.17;
          float e=abs(v.x+(f.r-.5)*.48);
          float a=1.-smoothstep(.08,.71+f.g*.32,e);
          vec3 c=mix(tint,vec3(1.,.971,.9),clamp((f.g-.24)*.64+v.y*.39-v.x*.18,0.,1.));
          gl_FragColor=vec4(c,strength*a*(1.-v.y*v.y)*(.46+.65*f.r));
        }`,
    }));
    this.mesh.frustumCulled=false; this.mesh.visible=false;
  }
  follow(rig,index,cam,t,strength,wide) {
    const tip=this.tip.copy(rig.anchors[index]).applyMatrix4(rig.body.matrixWorld);
    const p=this.path;
    if(!this.mesh.visible || p[0].distanceToSquared(tip)>400 || t<this.last) {
      for(const v of p) v.copy(tip);
      this.last=t;
    }
    if(t-this.last>=.021) {
      for(let i=p.length-1;i>0;i--) p[i].copy(p[i-1]);
      this.last=t;
    }
    p[0].copy(tip);
    this.draw(cam,t,.067,wide,strength);
  }
  draw(cam,t,width,grow,strength) {
    const p=this.path, side=this.side, axis=this.axis, pos=this.pos;
    this.u.time.value=t; this.u.strength.value=strength; this.mesh.visible=true;
    for(let i=0;i<p.length;i++) {
      const f=i/(p.length-1), v=p[i];
      axis.subVectors(cam.position,v);
      side.subVectors(p[Math.min(i+1,p.length-1)],p[Math.max(i-1,0)]).cross(axis).normalize();
      const w=width+grow*Math.sqrt(f)*(.96+.079*Math.sin(f*41-t*8));
      pos.setXYZ(i*2,v.x-side.x*w,v.y-side.y*w,v.z-side.z*w);
      pos.setXYZ(i*2+1,v.x+side.x*w,v.y+side.y*w,v.z+side.z*w);
    }
    pos.needsUpdate=true;
  }
}

export function slipstream(camera) {
  const rand=random(192), count=145, p=new T.BufferAttribute(new Float32Array(count*6),3);
  const geo=new T.BufferGeometry(), lines=[];
  geo.setAttribute('position',p);
  const mat=new T.LineBasicMaterial({transparent:true,depthWrite:false,depthTest:false});
  const spray=new T.LineSegments(geo,mat); spray.frustumCulled=false; spray.renderOrder=10; camera.add(spray);
  for(let i=0;i<count;i++) {
    const theta=rand()*Math.PI*2, r=1.4+rand()*5;
    lines.push({x:Math.cos(theta)*r,y:Math.sin(theta)*r,offset:rand()*20});
  }
  const ripple=mesh(camera,new T.RingGeometry(.96,1,80), new T.MeshBasicMaterial({color:0xfffb99,transparent:true,depthWrite:false,depthTest:false}),0,0,-1);
  ripple.renderOrder=11;
  // Pooled embers run outwards from the pressure wave for half a second.
  const sparkCount=80, embers=new T.BufferGeometry();
  const sparks=new T.BufferAttribute(new Float32Array(sparkCount*6),3).setUsage(T.DynamicDrawUsage);
  embers.setAttribute('position',sparks);
  const gold=new T.LineBasicMaterial({color:0xffeb73,transparent:true,depthTest:false,depthWrite:false});
  const burst=new T.LineSegments(embers,gold);
  burst.frustumCulled=false; burst.renderOrder=12; camera.add(burst);
  return state=>{
    const force=state ? clamp((state.v-35)/55) : 0;
    spray.visible=force>0; ripple.visible=!!state?.flash;
    burst.visible=ripple.visible;
    if(ripple.visible) {
      const age=1-state.flash;
      ripple.scale.setScalar(.23+1.91*age); ripple.material.opacity=.51*state.flash;
      gold.opacity=state.flash;
      for(let i=0;i<sparkCount;i++) {
        const l=lines[i], radius=(.052+.15*age)*(1+l.offset*.055);
        sparks.setXYZ(2*i,l.x*radius,l.y*radius,-1);
        sparks.setXYZ(2*i+1,l.x*(radius+.021),l.y*(radius+.021),-1);
      }
      sparks.needsUpdate=true;
    }
    if(!spray.visible) return;
    mat.opacity=.036+.24*force**2;
    for(let i=0;i<count;i++) {
      const l=lines[i], z=-20+(state.s*.37+l.offset)%20;
      p.setXYZ(2*i,l.x,l.y,z); p.setXYZ(2*i+1,l.x,l.y,z-.45-force*1.4);
    }
    p.needsUpdate=true;
  };
}
