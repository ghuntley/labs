import * as T from '../../skyspine/vendor/three.module.min.js';
import { clamp, dist2, height, random, TAU } from './desert.js';
import { BREACH, hotPoint, PITCH, point, SAMPLE, WAKE } from './arena.js';
import { atmosphere } from './landscape.js';

// Camera-facing billows, sand grains, spice glints and blow markers all
// share a single instanced plane. No per-sprite objects or draw calls.
class Spray {
  constructor(scene, uniforms) {
    const geo = new T.InstancedBufferGeometry(), plane = new T.PlaneGeometry(1,1);
    geo.index = plane.index; geo.attributes = plane.attributes;
    const attr = key => {
      const a = new T.InstancedBufferAttribute(new Float32Array(4096*4),4).setUsage(T.DynamicDrawUsage);
      geo.setAttribute(key,a); return a;
    };
    this.base = attr('base'); this.data = attr('data'); this.geo = geo;
    const mat = new T.ShaderMaterial({ uniforms, transparent:true, depthWrite:false,
      vertexShader:`
        attribute vec4 base,data;
        varying vec2 st;
        varying vec4 mode;
        varying float dist;
        void main(){
          vec4 p=viewMatrix*vec4(base.xyz,1.);
          dist=-p.z;
          p.xy+=position.xy*vec2(base.w,data.x);
          gl_Position=projectionMatrix*p;
          st=uv-.5;mode=data;
        }`,
      fragmentShader:`${atmosphere}
        varying vec2 st;
        varying vec4 mode;
        varying float dist;
        void main(){
          float d=length(st)*2., seed=mode.w, kind=mode.z;
          if (d>=1.) discard;
          vec3 col;
          float a=mode.y*min(1.,dist*.14);
          if(kind<.5){
            vec4 n=texture2D(grit,st*.46+vec2(seed,seed*.36+time*.035));
            float vol=fbm(n)-.38;
            float density=1.-smoothstep(.21,1.,d-vol*.64);
            col=mix(vec3(.68,.314,.118),vec3(1.13,.84,.442),sat(.58+st.y+vol));
            a*=density*(.5+vol)*(.72+.28*n.g);
          }else if(kind<1.5){
            float ray=max(0.,1.-95.*abs(st.x*st.y));
            col=mix(vec3(1.14,.404,.056),vec3(1.9,1.6,1.07),pow(1.-d,4.));
            a*=min(1.,pow(1.-d,3.)*(1.+ray*2.1));
          }else if(kind<2.5){
            col=mix(vec3(.45,.19,.061),vec3(1.35,.937,.485),fract(seed*19.));
            a*=1.-smoothstep(.36,.95,d);
          }else{
            float edge=abs(abs(st.x)+abs(st.y)-.29);
            col=vec3(1.37,1.11,.677);
            a*=1.-smoothstep(.028,.057,edge);
          }
          gl_FragColor=vec4(col,min(1.,a));
        }` });
    const mesh = new T.Mesh(geo,mat); mesh.frustumCulled = false; mesh.renderOrder = 4;
    scene.add(mesh);
  }
  put(x,y,z,w,h,a,kind,seed) {
    if (this.n === 4096) return;
    this.base.setXYZW(this.n,x,y,z,w);
    this.data.setXYZW(this.n++,h,a,kind,seed);
  }
  end() {
    this.geo.instanceCount = this.n;
    this.base.needsUpdate = this.data.needsUpdate = true;
  }
}

// Cross-sections of a trench. The dark, broad footprint is shadow, the
// two hot edges are the only lethal part of a rival's passage.
class Ribbons {
  constructor(scene, uniforms) {
    const geo = this.geo = new T.BufferGeometry();
    const floats = new Float32Array(8 * 166 * 7 * 6);
    const buf = this.buf = new T.InterleavedBuffer(floats,6).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('position',new T.InterleavedBufferAttribute(buf,3,0));
    geo.setAttribute('info',new T.InterleavedBufferAttribute(buf,3,3));
    this.idx = new T.BufferAttribute(new Uint16Array(8 * 166 * 36),1).setUsage(T.DynamicDrawUsage);
    geo.setIndex(this.idx);
    const mat = new T.ShaderMaterial({ uniforms, side:T.DoubleSide, transparent:true, depthWrite:false,
      vertexShader:`attribute vec3 info; varying vec3 st,pos;
        void main(){ pos=position; st=info; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader:`${atmosphere}
        varying vec3 st,pos;
        void main(){
          float x=abs(st.x), charge=abs(st.y);
          float n=fbm(texture2D(grit,pos.xz*.092+time*.067));
          float crest=abs(x-.598+(n-.5)*.16);
          float line=1.-smoothstep(.01,.183,crest);
          vec3 glow=st.y<0.?vec3(1.35,.82,.17):vec3(1.42,.28,.036);
          vec3 col=mix(vec3(.183,.054,.024),glow+line*vec3(.9,.59,.16),charge*line);
          float alpha=max(st.z*.46,charge*(.5+.5*line));
          alpha*=1.-smoothstep(.72,1.,x);
          gl_FragColor=vec4(mist(col,pos),alpha);
        }` });
    const mesh = new T.Mesh(geo,mat);
    mesh.frustumCulled=false; mesh.renderOrder=1; scene.add(mesh);
  }
  begin() { this.i = this.j = 0; }
  append(x,z,dx,dz,width,hot,shadow,connect) {
    for (let k=-3;k<=3;k++) {
      const t=k/3, X=x+dx*width*t, Z=z+dz*width*t;
      const y=height(X,Z)+.178+(Math.abs(k)===2 ? .46*Math.abs(hot) : 0);
      this.geo.attributes.position.setXYZ(this.i,X,y,Z);
      const j=this.i*6+3;
      this.buf.array[j]=t; this.buf.array[j+1]=hot; this.buf.array[j+2]=shadow;
      if (connect && k>-3) {
        const a=this.idx.array, i=this.i;
        a[this.j++]=i-8; a[this.j++]=i-7; a[this.j++]=i;
        a[this.j++]=i-8; a[this.j++]=i; a[this.j++]=i-1;
      }
      this.i++;
    }
  }
  draw(w, now, hero) {
    let prev=point(w,0);
    for (let i=1;i<w.count;i+=2) {
      const p=point(w,i);
      const x=prev.z-p.z, z=p.x-prev.x, d=Math.sqrt(x*x+z*z)||1;
      const heat=hotPoint(p,now) ? clamp((WAKE-now+p.time)*2.3) : 0;
      const shadow=clamp((w.length*PITCH-i*SAMPLE)*.25);
      if (!heat && !shadow && now-p.time>WAKE) break;
      this.append(p.x,p.z,x/d,z/d,6.95,hero ? -heat : heat,shadow,i>1);
      prev=p;
    }
    if (w.shock) {
      const f=1-w.shock/.85, r=BREACH*Math.sqrt(f);
      for (let i=0;i<=54;i++) {
        const a=TAU*i/54, x=Math.sin(a), z=Math.cos(a);
        this.append(w.blastX+x*r,w.blastZ+z*r,x,z,2.7,w.shock,0,i>0);
      }
    }
  }
  end() { this.geo.setDrawRange(0,this.j); this.idx.needsUpdate=this.buf.needsUpdate=true; }
}

export class Effects {
  constructor(scene, uniforms) {
    this.spray = new Spray(scene,uniforms); this.trails=new Ribbons(scene,uniforms);
    this.rand=random(473); this.cursor=0;
    this.pool=Array.from({ length: 1200 }, () => ({ life:0 }));
    this.dust=Array.from({length:1350}, () => [this.rand(),this.rand(),this.rand(),this.rand(),this.rand()]);
  }
  burst(w, force) {
    const rand=this.rand;
    for (let i=0;i<force*120;i++) {
      const a=TAU*rand(), s=(5+rand()*15)*force;
      const p=this.pool[this.cursor++ % this.pool.length];
      p.x=w.x; p.y=w.y; p.z=w.z; p.vx=Math.cos(a)*s; p.vz=Math.sin(a)*s;
      p.vy=(6+rand()*19)*force;
      p.age=0; p.life=.52+rand()*.81; p.seed=rand();
      p.type=i%3 ? i%2 ? 1 : 2 : 0;
    }
  }
  draw(world,dt) {
    const s=this.spray, now=world.time;
    s.n=0; this.trails.begin();
    for (const w of world.riders) {
      if (w.dead) continue;
      this.trails.draw(w,now,w===world.me);
      const plume=clamp((390-Math.sqrt(dist2(world.me.x,world.me.z,w)))/160);
      if (!plume) continue;
      const hard=Math.abs(w.bank)+(w.boost?.55:0);
      for (let i=0;i<62;i++) {
        const [u,b,c,k]=this.dust[i];
        const f=(now*.98+u)%1, wind=(i%2?1:-1)*(2.9+f*(3+8*b));
        const p=point(w,Math.floor(f*19));
        const h=height(p.x,p.z);
        if (p.y-h>4) continue;
        const x=p.x+wind*Math.cos(w.yaw), z=p.z+wind*Math.sin(w.yaw);
        const y=h+.34+f*(7+hard*6)*c;
        const size=(3.1+f*7)*(w.dive?.6:1);
        s.put(x,y,z,size,size*1.3,plume*(1-f)*.85,0,k);
        if (i<18) s.put(x,y+2*c,z,.115,.23,plume*(1-f),2,b);
      }
      if (w.dive) s.put(w.x,w.y+.87,w.z,4.6,3.4,plume,1,.9);
    }
    this.trails.end();
    for (const p of this.pool) {
      if (!p.life) continue;
      p.age+=dt;
      if (p.age>p.life) { p.life=0; continue; }
      p.x+=p.vx*dt; p.z+=p.vz*dt; p.vy-=28*dt; p.y+=p.vy*dt;
      const f=p.age/p.life, size=p.type===0 ? 2+10*f : p.type===1 ? 1.8 : .29;
      s.put(p.x,p.y,p.z,size,size*1.32,1-f,p.type,p.seed);
    }
    for (let i=0;i<world.spice.length;i++) {
      const p=world.spice[i];
      if (now<p.ready) continue;
      // Keep the diamond readable out to radar range; only nearby blows
      // spend twelve extra sprites. Both tiers fade before being culled.
      const d=Math.sqrt(dist2(world.me.x,world.me.z,p));
      if (d>=285) continue;
      const alpha=clamp((285-d)/105), size=1+d*.006;
      s.put(p.x,p.y+1.3,p.z,13,9,1.1*alpha,1,i);
      s.put(p.x,p.y+3.7+.3*Math.sin(now*2+i),p.z,2.33*size,3.22*size,alpha,3,i);
      const glints=clamp((94-d)/42);
      if (!glints) continue;
      for (let j=0;j<12;j++) {
        const [a,b,c,k]=this.dust[(i*12+j)%this.dust.length], f=(now*b+c)%1;
        s.put(p.x+6*a-3,p.y+f*4,p.z+6*k-3,1.47,2,glints*1.8*(1-f),1,a);
      }
    }
    s.end();
  }
  poster(x,y,z,r,time) {
    const s=this.spray;
    s.n=0; this.trails.begin(); this.trails.end();
    for (let i=0;i<this.dust.length;i++) {
      const [a,b,c,k,e]=this.dust[i];
      const t=(b+time*.044)%1, delta=(k-.5)*3.8;
      const px=x+r*(1.42+delta*(t+.59)+.38*t*t), pz=z+r*(c-.67)*2.8;
      const py=y+r*(-1.52+t*(2.11+e*1.85)*(.49+.32*delta));
      const size=r*(i<240 ? .63+1.12*c : .015+.047*c*c);
      s.put(px,py,pz,size,size*1.27,(1-t*t)*1.15,i<240 ? 0 : 2,a);
    }
    s.end();
  }
}
