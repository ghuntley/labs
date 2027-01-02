// The picture tube of the Construct television. channel: 0 off, 1 city, 2 ruins, 3 static, 4 towers.
// The pictures are captures of the act's own sets (tests/the-matrix/training/tv.mjs), shown through
// an analogue signal and a curved tube with scanlines, phosphor grille and halation.
import * as THREE from '../../../vendor/three.module.min.js';
import { noise4 } from './tex.js';
import { TV_ATLAS, TV_SWITCH_S, TV_POWER_S, tvChannel, tvFrame } from '../broadcast.js';

const FRAG = /* glsl */`
uniform sampler2D tAtlas, tNoise;
uniform vec4 uTile, uMove, uState, uMisc;
uniform float uT, uAge, uGain;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;

float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 tileUv(vec2 p){
  p=(p-.5)/uMove.z+.5+uMove.xy;
  p=clamp(p,vec2(.004),vec2(.996));
  return uTile.xy+p*uTile.zw;
}
vec3 pic(vec2 p, float bias){ return texture2D(tAtlas,tileUv(p),bias).rgb; }
float luma(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
vec3 toYIQ(vec3 c){ return mat3(.299,.596,.211,.587,-.274,-.523,.114,-.322,.312)*c; }
vec3 toRGB(vec3 c){ return mat3(1.,1.,1.,.956,-.272,-1.106,.621,-.647,1.703)*c; }

vec3 snow(vec2 p){
  float f=floor(uT*30.);
  vec2 c=floor(p*vec2(320.,240.));
  float n=h1(c+f*vec2(17.3,41.7)), band=h1(vec2(floor(p.y*60.),f));
  return vec3(n*n*(.55+.6*band)*1.3+.04);
}

// What the broadcast carries, before the tube draws it.
vec3 signal(vec2 p){
  float look=uMove.w;
  if(look<.5||look>3.5){
    // Water and leaves shimmer a little, so the still does not sit dead.
    float w=smoothstep(.3,.2,p.y)*step(uMisc.w,.5);
    p.x+=w*.0025*sin(p.y*220.+uT*3.+texture2D(tNoise,p*2.+uT*.02).r*8.);
  }
  if(look>1.5&&look<2.5){
    float sky=smoothstep(.45,.7,p.y);
    p+=sky*(texture2D(tNoise,p*.8+vec2(uT*.015,0.)).ra-.5)*.012;
  }
  // Luma stays fairly sharp; chroma is smeared along the line.
  vec2 px=vec2(1./420.,0.);
  vec3 a=pic(p,0.);
  vec3 b=(pic(p-px*2.,1.)+pic(p-px*4.,1.5)+pic(p+px*1.5,1.))/3.;
  vec3 y=toYIQ(a); y.x=mix(y.x,toYIQ(pic(p-px,0.)).x,.35)+.12*(y.x-toYIQ(b).x);
  y.yz=toYIQ(b).yz*1.1;
  vec3 c=max(toRGB(y),0.);
  // convergence error toward the edges
  float cv=(p.x-.5)*.006;
  c.r=mix(c.r,pic(p+vec2(cv,0.),.5).r,.5); c.b=mix(c.b,pic(p-vec2(cv,0.),.5).b,.5);
  // halation
  vec3 g=pic(p,3.5)*.6+pic(p,5.)*.4;
  c+=max(g-.3,0.)*.4;
  float L=luma(c);
  if(look<.5){
    c=pow(max(mix(vec3(L),c,1.05)*vec3(.84,1.08,.98),0.),vec3(1.25))*1.1;
  } else if(look>3.5){
    c=pow(c,vec3(1.1))*1.3;
  } else if(look<2.5){
    float fl=uMisc.z;
    c=pow(c,vec3(1.05))*1.9;
    c+=vec3(.6,.78,1.)*fl*(.3+smoothstep(.35,.8,p.y)*1.1)*(L*4.+.08);
    c=mix(vec3(luma(c)),c,.9)*vec3(.85,1.02,1.05);
  } else {
    c=pow(c,vec3(1.1))*1.4*vec3(.92,1.04,1.);
  }
  if(look>3.5){
    // The city gives way to falling code.
    float k=smoothstep(.6,2.4,uAge);
    vec2 cell=vec2(48.,30.), id=floor(p*cell), f=fract(p*cell);
    float sp=.4+h1(vec2(id.x,1.))*.8, head=fract(h1(vec2(id.x,7.))+uT*sp*.5);
    float d=fract(head-(1.-id.y/cell.y));
    float trail=exp(-d*5.);
    vec2 gl=floor(f*vec2(5.,7.)); float glyph=step(.45,h1(gl+id*13.+floor(uT*6.*sp)))*step(.5,gl.x)*step(gl.x,3.5)*step(.5,gl.y)*step(gl.y,5.5);
    vec3 code=vec3(.15,1.,.45)*glyph*(trail*1.4+.12)*(L*2.5+.35);
    c=mix(c,c*vec3(.3,.8,.45)*.6+code,k*.85);
  }
  return c;
}

void main(){
  vec2 uv=vUv;
  float on=uState.x, sw=uState.y, isSnow=uState.z, flashK=uMisc.x;
  // curvature of the tube
  vec2 q=uv*2.-1.;
  q*=1.+.07*dot(q,q)*.5+vec2(.035,.05)*q.yx*q.yx;
  vec2 p=q*.5+.5;
  // rounded picture area
  vec2 e=abs(q)-vec2(.80,.74);
  float edge=length(max(e,0.))-.24;
  float mask=1.-smoothstep(-.03,.0,edge);

  // power on and off: the raster opens from a bright line
  float oy=max(.004,smoothstep(.25,1.,on)), ox=max(.004,smoothstep(0.,.35,on));
  vec2 r=(p-.5)/vec2(ox,oy)+.5;
  float inside=step(0.,r.x)*step(r.x,1.)*step(0.,r.y)*step(r.y,1.);

  const float LINES=200.;
  float line=floor(r.y*LINES), fr=floor(uT*30.);
  // line jitter and the occasional tracking slip
  float slip=smoothstep(.93,1.,sin(uT*.7)*sin(uT*1.9+1.));
  float jit=(h1(vec2(line,fr))-.5)*.0012+(sin(r.y*9.+uT*20.)*.004)*slip;
  jit+=(h1(vec2(floor(r.y*40.),fr))-.5)*.08*sw;
  vec2 s=vec2(r.x+jit*uMisc.y,r.y);
  s.y=fract(s.y+sw*.35*uMisc.y);

  vec3 c=vec3(0.);
  if(on>.001){
    c=isSnow>.5?snow(s)*.45:signal(s);
    if(isSnow<.5) c=mix(c,snow(s)*.6,sw*.8);
    // grain and a slow hum bar
    c+=(h1(floor(s*vec2(400.,200.))+fr*3.1)-.5)*(.012+c*.15);
    float bar=fract(r.y*.8-uT*.12);
    c*=1.-.08*smoothstep(.0,.15,bar)*smoothstep(.4,.15,bar);
    c*=1.+(h1(vec2(fr,1.))-.5)*.04*flashK;
    c=max(c,0.);
  }

  // scanlines: brighter beams spread wider. They fade out before they can shimmer.
  float ly=r.y*LINES, fw=fwidth(ly);
  float vis=1.-smoothstep(.3,.75,fw);
  float d=abs(fract(ly)-.5)*2.;
  vec3 wd=mix(vec3(6.),vec3(2.6),clamp(c,0.,1.));
  vec3 beam=exp(-d*d*wd)*sqrt(wd/3.14159)*1.05;
  c*=mix(vec3(1.),beam,vis*.8);
  // phosphor grille
  float gx=r.x*260.*3., gw=fwidth(gx);
  float gvis=1.-smoothstep(.3,.8,gw);
  float ph=fract(gx/3.);
  vec3 tri=clamp(1.5-abs(fract(ph-vec3(0.,.333,.667)+.5)-.5)*3.,0.,1.);
  c*=mix(vec3(1.),.6+tri*.8,gvis*.6);

  c*=inside;
  c*=1.+(1.-on)*2.5*flashK;
  c*=pow(clamp(16.*p.x*p.y*(1.-p.x)*(1.-p.y),0.,1.),.28);
  c=c*mask+vec3(.002,.004,.003)*mask*step(.001,on);

  // glass: dark phosphor when off, and the room reflected in the bulge
  vec3 n=normalize(vN), v=normalize(vV);
  vec3 nn=normalize(n+vec3(q*.35,0.));
  vec3 rf=reflect(-v,nn);
  float fres=.04+.5*pow(1.-max(dot(nn,v),0.),4.);
  float room=uState.w;
  float soft=smoothstep(.1,.9,rf.y*.8-rf.x*.4+.2);
  vec3 glass=vec3(.012,.016,.014)*(1.+.8*q.y)*(.3+room)*(1.-.8*on);
  vec3 refl=vec3(.9,.95,.95)*room*(fres*.4+soft*.012)*(1.-.5*on);
  gl_FragColor=vec4(c*uGain+glass*mask+refl*(.4+.6*mask),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function tvScreen(S) {
  const blank = new THREE.DataTexture(new Uint8Array([20, 24, 22, 255]), 1, 1); blank.needsUpdate = true;
  const lit = S.def.look === 'construct';
  const u = { tAtlas: { value: blank }, tNoise: { value: noise4() }, uTile: { value: new THREE.Vector4(0, 0, 1, 1) }, uMove: { value: new THREE.Vector4(0, 0, 1, 0) },
    uState: { value: new THREE.Vector4(0, 0, 0, lit ? 1 : 0.15) }, uMisc: { value: new THREE.Vector4(1, 1, 0, 0) }, uT: { value: 0 }, uAge: { value: 0 }, uGain: { value: lit ? 1.25 : 0.6 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, fragmentShader: FRAG,
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=vec2(uv.x,1.-uv.y); vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }' });
  mat.addEventListener('dispose', () => blank.dispose());
  let asked = false;
  // The atlas loads the first time a set with a working television is built.
  mat.userData.load = () => {
    if (asked) return Promise.resolve(); asked = true;
    return S.V.assets.texture(TV_ATLAS, { srgb: true }).then(t => { u.tAtlas.value = t; }, e => console.warn('tv', e));
  };

  let chan = 0, shown = 0, age = 0, power = 0, sw = 0, shot = -1;
  mat.userData.reset = () => { chan = shown = 0; age = power = sw = 0; shot = -1; };
  // draw(channel, time, dt, {shot, age}) — `shot` pins one picture of the channel and `age` is how
  // long it has been on, so the picture keeps step with the script.
  mat.userData.draw = (next, t, dt, o = {}) => {
    next = tvChannel(next);
    const set = S.V.settings || {};
    if (next !== chan) {
      if (next) { mat.userData.load(); if (chan && power > 0.5) sw = 1; shown = next; age = 0; shot = -1; }
      chan = next;
    }
    age = chan && o.age !== undefined ? o.age : age + dt;
    power = Math.min(1, Math.max(0, power + (chan ? dt : -dt) / TV_POWER_S));
    if (chan && o.age !== undefined) power = Math.max(power, Math.min(1, o.age / TV_POWER_S));
    sw = Math.max(0, sw - dt / TV_SWITCH_S);
    const f = tvFrame(shown, age, chan ? o.shot : shot);
    if (f) {
      if (f.shot !== shot) { if (shot >= 0) sw = Math.max(sw, 0.6); shot = f.shot; }
      u.uTile.value.fromArray(f.rect); u.uMove.value.set(f.x, f.y, f.zoom, f.look);
      u.uAge.value = f.age; u.uMisc.value.w = f.tile; u.uMisc.value.z = f.bolt * (set.flash ?? 1);
    }
    u.uT.value = t % 600;
    u.uState.value.x = power; u.uState.value.y = sw; u.uState.value.z = shown === 3 ? 1 : 0;
    u.uMisc.value.x = set.flash ?? 1; u.uMisc.value.y = set.motion ?? 1;
  };
  return mat;
}
