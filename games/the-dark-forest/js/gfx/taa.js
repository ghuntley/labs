// Temporal antialiasing. Each frame is drawn a fraction of a pixel off and blended into the frames
// before it, which are carried along with the camera and with the few bodies that move through the view.

export const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
export const JITTER = Array.from({ length: 8 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

export const MOVERS = 3;
export const TAA_GLSL = `
uniform sampler2D tSrc, tHist; uniform vec2 uPx; uniform mat4 uInvVP, uPrevVP; uniform vec4 uT; // blend, reset, unused, unused
uniform vec4 uMov[${MOVERS}]; uniform vec4 uMovD[${MOVERS}]; // centre, radius; motion, half height of the upright core
vec3 ycc(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)), dot(c,vec3(.5,0.,-.5)), dot(c,vec3(-.25,.5,-.25))); }
vec3 rgb(vec3 c){ return vec3(c.x+c.y-c.z, c.x+c.z, c.x-c.y-c.z); }
// Catmull-Rom in five taps keeps the history sharp
vec3 hist(vec2 uv){
  vec2 sz=1./uPx, p=uv*sz, c=floor(p-.5)+.5, f=p-c;
  vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w12=w1+w2;
  vec2 t0=(c-1.)*uPx, t3=(c+2.)*uPx, t12=(c+w2/w12)*uPx;
  vec3 r=texture2D(tHist,vec2(t12.x,t0.y)).rgb*(w12.x*w0.y)+texture2D(tHist,vec2(t0.x,t12.y)).rgb*(w0.x*w12.y)+texture2D(tHist,t12).rgb*(w12.x*w12.y)
    +texture2D(tHist,vec2(t3.x,t12.y)).rgb*(w3.x*w12.y)+texture2D(tHist,vec2(t12.x,t3.y)).rgb*(w12.x*w3.y);
  return max(r/(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y),0.);
}
vec3 clipBox(vec3 lo, vec3 hi, vec3 c){ vec3 m=.5*(hi+lo), e=.5*(hi-lo)+1e-4, v=c-m, a=abs(v/e); float k=max(a.x,max(a.y,a.z)); return k>1.?m+v/k:c; }
void main(){
  vec3 c0=texture2D(tSrc,vUv).rgb;
  if(uT.y>.5){ gl_FragColor=vec4(c0,1.); return; }
  vec3 m1=vec3(0.), m2=vec3(0.), lo=vec3(9.), hi=vec3(-9.);
  float zn=1.; vec2 zo=vec2(0.);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 o=vec2(i,j)*uPx; vec3 s=ycc(texture2D(tSrc,vUv+o).rgb);
    m1+=s; m2+=s*s; lo=min(lo,s); hi=max(hi,s);
    if(i==0||j==0){ float z=texture2D(tDepth,vUv+o).x; if(z<zn){ zn=z; zo=o; } }
  }
  m1/=9.; vec3 sd=sqrt(max(m2/9.-m1*m1,0.));
  vec4 w=uInvVP*vec4((vUv+zo)*2.-1., zn*2.-1., 1.); w/=w.w;
  float moving=0.;
  for(int i=0;i<${MOVERS};i++){ if(uMov[i].w>0.){ vec3 o=w.xyz-uMov[i].xyz; o.y-=clamp(o.y,-uMovD[i].w,uMovD[i].w); if(dot(o,o)<uMov[i].w*uMov[i].w){ w.xyz-=uMovD[i].xyz; moving=1.; break; } } }
  vec4 q=uPrevVP*w; vec2 vel=(q.xy/q.w*.5+.5)-(vUv+zo); vec2 uv=vUv+vel;
  if(q.w<=0.||uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.){ gl_FragColor=vec4(c0,1.); return; }
  float sp=length(vel/uPx);
  float g=mix(1.4,.85,sat(sp/12.+moving));
  vec3 h=ycc(hist(uv));
  vec3 hc=clipBox(max(lo,m1-sd*g),min(hi,m1+sd*g),h);
  float k=mix(uT.x,uT.x*2.,sat(sp/20.));
  k=max(k,moving*uT.z);
  gl_FragColor=vec4(sat3(rgb(mix(hc,ycc(c0),k))),1.);
}`;

// Follows a few moving bodies so that their pixels are carried with them.
export class Movers {
  constructor(V3) { this.V3 = V3; this.seen = new Map(); this.list = []; }
  begin() { this.list.length = 0; this.n = (this.n || 0) + 1; }
  add(key, x, y, z, r, h = 0) {
    let m = this.seen.get(key);
    if (!m) this.seen.set(key, m = { p: this.V3(x, y, z), d: this.V3(), r, n: 0 });
    if (m.n === this.n - 1) m.d.set(x - m.p.x, y - m.p.y, z - m.p.z); else m.d.set(0, 0, 0);
    m.p.set(x, y, z); m.r = r; m.h = h; m.n = this.n;
    if (m.d.lengthSq() > 1e-8 && m.d.length() < (r + h) * 4 && this.list.length < MOVERS) this.list.push(m);
  }
  clear() { this.seen.clear(); this.list.length = 0; }
}
