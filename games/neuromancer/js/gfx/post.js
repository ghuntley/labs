// HDR film pipeline: ambient occlusion and contact shadows, volumetric light, bloom,
// depth of field, ACES tone mapping and grade.
import * as THREE from './three.js';
import { TONE, TONE_GLSL, METER } from './tone.js';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.0,1.0); }`;
const pass = (fs, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 vUv;\n${fs}`, uniforms, depthTest: false, depthWrite: false, ...o });
const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
const U = o => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));

// One invalid pixel from a mobile GPU must not spread through the bloom into black blocks.
const SAFE = `vec3 safe(vec3 c){ uvec3 e = floatBitsToUint(c) & uvec3(0x7f800000u); return any(equal(e, uvec3(0x7f800000u))) ? vec3(0.0) : c; }`;
const LIN = `uniform sampler2D tD; uniform vec2 nf; float lz(vec2 uv){ float z = texture2D(tD,uv).r*2.0-1.0; return 2.0*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x)); }`;
const IGN = `float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056,0.00583715)))); }`;
export const NVOL = 8;

export const GRADE = { exposure: 1, bloom: 0.06, sat: 1, contrast: 1, lift: [0, 0, 0], gain: [1, 1, 1], vig: 0.35, grain: 0.025, ca: 0.0015, streak: 0,
  ao: 1, sharp: 0.25, temp: 0, tint: 0, shadows: [1, 1, 1], highs: [1, 1, 1], meter: 1, clarity: TONE.clarity };

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const type = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.type = type;
    this.main = new THREE.WebGLRenderTarget(4, 4, { type, samples: q.msaa || 0 });
    this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    const D = this.main.depthTexture, v2 = () => new THREE.Vector2(), v3 = () => new THREE.Vector3();
    this.targets = [this.main]; const T = (o) => { const t = rt(4, 4, { type, ...o }); this.targets.push(t); return t; };
    this.mips = []; for (let i = 0; i < (q.bloom || 0); i++) this.mips.push(T());
    // 13-tap downsample; the first level weights by brightness to stop fireflies
    this.down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; ${SAFE}
      vec3 s(float x, float y){ return safe(texture2D(t,vUv+px*vec2(x,y)).rgb); }
      float kw(vec3 c){ return 1.0/(1.0+dot(c,vec3(0.3,0.6,0.1))); }
      void main(){
        ${q.bloom > 3 ? `vec3 a=s(-2.,-2.),b=s(0.,-2.),c=s(2.,-2.),d=s(-2.,0.),e=s(0.,0.),f=s(2.,0.),g=s(-2.,2.),h=s(0.,2.),i=s(2.,2.),j=s(-1.,-1.),k=s(1.,-1.),l=s(-1.,1.),m=s(1.,1.);
        vec3 o;
        if (first>0.5){ vec3 g0=(j+k+l+m)*.25,g1=(a+b+d+e)*.25,g2=(b+c+e+f)*.25,g3=(d+e+g+h)*.25,g4=(e+f+h+i)*.25;
          g0=min(g0,vec3(60.));g1=min(g1,vec3(60.));g2=min(g2,vec3(60.));g3=min(g3,vec3(60.));g4=min(g4,vec3(60.));
          float w0=kw(g0)*.5,w1=kw(g1)*.125,w2=kw(g2)*.125,w3=kw(g3)*.125,w4=kw(g4)*.125; o=(g0*w0+g1*w1+g2*w2+g3*w3+g4*w4)/(w0+w1+w2+w3+w4); }
        else o = e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125;`
        : `vec3 o = s(0.,0.)*4.0+s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.); o/=8.0; if (first>0.5) o=min(o,vec3(40.0));`}
        if (first>0.5){ float l = max(o.r,max(o.g,o.b)); o *= smoothstep(0.6,2.0,l)*0.85+0.15; }
        gl_FragColor = vec4(o,1.0); }`, U({ t: null, px: v2(), first: 0 }));
    this.up = pass(`uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 c = vec3(0.0); for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) c += texture2D(t,vUv+px*vec2(i,j)).rgb*float((2-abs(i))*(2-abs(j)));
        gl_FragColor = vec4(c/16.0,1.0); }`, U({ t: null, px: v2() }), { blending: THREE.AdditiveBlending, transparent: true });

    if (q.ao) {
      this.aoT = [T({ type: THREE.UnsignedByteType }), T({ type: THREE.UnsignedByteType })];
      const dirs = q.ao >= 12 ? 3 : 2, steps = q.ao >= 16 ? 5 : q.ao >= 12 ? 4 : 3;
      // horizon-based occlusion, plus a short screen-space march toward the key light for contact shadows
      this.ao = pass(`${LIN} ${IGN} uniform vec2 proj; uniform vec2 px; uniform vec4 key; uniform float frame; uniform float aoS;
        // positions must come from the centre of the depth texel read, or flat ground bands
        vec2 sn(vec2 uv){ return (floor(uv/px)+0.5)*px; }
        vec3 vp(vec2 uv){ uv = sn(uv); float z = lz(uv)/aoS; return vec3((uv*2.0-1.0)*proj*z, -z); }
        void main(){ vec2 c = sn(vUv+px*0.25); vec3 p = vp(c); float z = -p.z; if (z > 80.0) { gl_FragColor = vec4(1.0); return; }
          vec3 r = vp(c+vec2(px.x,0.0))-p, l = p-vp(c-vec2(px.x,0.0)), u = vp(c+vec2(0.0,px.y))-p, d = p-vp(c-vec2(0.0,px.y));
          vec3 n = normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(d.z)?u:d)); vec3 V = normalize(-p);
          float a = ign(gl_FragCoord.xy)*3.14159, j = ign(gl_FragCoord.yx+31.0);
          float R = clamp(z*0.12, 0.35, 1.6); float sr = min(R/z/proj.y*0.5, 0.12); vec2 asp = vec2(proj.y/proj.x,1.0);
          float vis = 0.0;
          for (int i=0;i<${dirs};i++){ float an = a+float(i)*3.14159/${dirs}.0; vec2 dir = vec2(cos(an),sin(an));
            vec3 dv = vec3(dir,0.0); vec3 ortho = dv-dot(dv,V)*V; vec3 axis = normalize(cross(ortho,V)); vec3 pn = n-axis*dot(n,axis); float pl = length(pn);
            float cn = clamp(dot(pn,V)/max(pl,1e-4),-1.0,1.0); float na = sign(dot(ortho,pn))*acos(cn);
            vec2 hc = vec2(-1.0);
            for (int s=0;s<${steps};s++){ float f = (float(s)+j)/${steps}.0; f = f*f*0.9+0.1*f; vec2 o = dir*asp*max(f*sr, px.y*1.5);
              vec3 h1 = vp(c+o)-p, h2 = vp(c-o)-p; float l1 = length(h1), l2 = length(h2);
              float c1 = mix(dot(h1,V)/max(l1,1e-4), -1.0, clamp((l1-R*0.6)/(R*0.8),0.0,1.0)), c2 = mix(dot(h2,V)/max(l2,1e-4), -1.0, clamp((l2-R*0.6)/(R*0.8),0.0,1.0));
              hc = max(hc, vec2(c1,c2)); }
            float h1a = na+min(acos(clamp(hc.x,-1.0,1.0))-na, 1.5708), h0a = na+max(-acos(clamp(hc.y,-1.0,1.0))-na, -1.5708);
            vis += pl*0.25*((cn+2.0*h0a*sin(na)-cos(2.0*h0a-na))+(cn+2.0*h1a*sin(na)-cos(2.0*h1a-na))); }
          float ao = clamp(vis/${dirs}.0,0.0,1.0); ao = mix(ao,1.0,smoothstep(40.0,80.0,z));
          float cs = 1.0;
          if (key.w>0.0 && z<30.0 && dot(n,key.xyz)>0.0){ float len = 0.25+z*0.02; vec3 st = key.xyz*len/10.0; vec3 q = p+n*0.02+st*j;
            for (int i=0;i<10;i++){ q += st; vec2 uv = (q.xy/(-q.z)/proj)*0.5+0.5; float dz = -q.z-lz(uv); if (dz>0.01 && dz<0.25){ cs = 1.0-key.w*(1.0-float(i)/12.0); break; } } }
          gl_FragColor = vec4(ao,cs,0.0,1.0); }`, U({ tD: D, nf: v2(), proj: v2(), px: v2(), key: new THREE.Vector4(0, 1, 0, 0), frame: 0, aoS: 1 }));
      this.aoBlur = pass(`${LIN} uniform sampler2D t; uniform vec2 dir;
        void main(){ float z = lz(vUv); vec2 s = vec2(0.0); float w = 0.0; for(int i=-3;i<=3;i++){ vec2 uv = vUv+dir*float(i); float k = exp(-abs(lz(uv)-z)*10.0/max(z*0.15,0.15))*(1.0-abs(float(i))*0.22); s += texture2D(t,uv).rg*k; w += k; } gl_FragColor = vec4(s/w,0.0,1.0); }`,
        U({ tD: D, nf: v2(), t: null, dir: v2() }));
    }
    if (q.vol) {
      this.volT = [T(), T()];
      const arr = () => Array.from({ length: NVOL }, () => new THREE.Vector4(0, 0, 0, 0));
      this.vol = pass(`${LIN} ${IGN} precision highp sampler3D;
        uniform sampler3D tV; uniform sampler2D tN; uniform mat4 invVP; uniform vec3 cam, lo, hi, sunD, sunC, amb; uniform vec4 P, Q, S; uniform vec4 lp[${NVOL}], lc[${NVOL}], ld[${NVOL}]; uniform int nl; uniform float time;
        float hg(float c, float g){ float g2=g*g; return (1.0-g2)/(12.566*pow(max(1.0+g2-2.0*g*c,1e-3),1.5)); }
        void main(){ float z = lz(vUv); vec4 w = invVP*vec4(vUv*2.0-1.0, 1.0, 1.0); vec3 rd = normalize(w.xyz/w.w-cam);
          vec4 w0 = invVP*vec4(0.0,0.0,1.0,1.0); vec3 fw = normalize(w0.xyz/w0.w-cam);
          float dist = min(z/max(dot(rd,fw),0.05), P.w);
          float j = ign(gl_FragCoord.xy+frame_());
          vec3 acc = vec3(0.0); float tr = 1.0; float prev = 0.0; float ph = hg(dot(rd,sunD),Q.x);
          for (int i=0;i<${q.vol};i++){ float f = (float(i)+j)/${q.vol}.0; float f1 = (float(i)+1.0)/${q.vol}.0; float t = dist*f*f, t1 = dist*f1*f1; float ds = t1-prev; prev = t1;
            vec3 p = cam+rd*t; vec3 uvw = (p-lo)/(hi-lo); if (Q.w>0.5) uvw.z = fract(uvw.z);
            vec4 v = texture(tV, clamp(uvw,0.0,1.0));
            float inside = step(0.0,min(min(uvw.x,uvw.y),uvw.z))*step(max(max(uvw.x,uvw.y),uvw.z),1.0);
            float dens = P.x*exp(-max(p.y-Q.z,0.0)*P.y);
            if (Q.y>0.0){ float n = texture2D(tN, p.xz*0.045+p.y*0.03+time*vec2(0.004,0.002)).r*0.6+texture2D(tN, p.zy*0.11-time*0.006).g*0.4; dens *= mix(1.0, n*2.0, Q.y); }
            if (S.x>0.0) dens *= smoothstep(0.0, S.x, t)*0.75+0.25;
            vec3 L = mix(amb, v.rgb, inside)*P.z + sunC*v.a*inside*ph; vec3 G = vec3(0.0);
            for (int k=0;k<${NVOL};k++){ if (k>=nl) break; vec3 d = lp[k].xyz-p; float d2 = dot(d,d); float r2 = lp[k].w*lp[k].w; if (d2>r2) continue;
              vec3 l = d*inversesqrt(d2); float a = 1.0-d2/r2; a *= a; if (ld[k].w>-1.5) a *= smoothstep(ld[k].w, mix(ld[k].w,1.0,0.6), dot(-l,ld[k].xyz));
              G += lc[k].rgb*a/(d2+lc[k].w)*hg(dot(rd,l),0.35); }
            // no lamp, however strong, may turn the air around it into a wall of glow
            if (S.y>0.0){ float m = max(G.r,max(G.g,G.b)); G /= 1.0+m/S.y; }
            L += G;
            float ext = exp(-dens*ds); acc += tr*L*(1.0-ext); tr *= ext; }
          gl_FragColor = vec4(min(acc,vec3(20.0)), tr); }`.replace('frame_()', '0.0'),
        U({ tD: D, nf: v2(), tV: null, tN: null, invVP: new THREE.Matrix4(), cam: v3(), lo: v3(), hi: v3(), sunD: v3(), sunC: v3(), amb: v3(), P: new THREE.Vector4(), Q: new THREE.Vector4(), S: new THREE.Vector4(), lp: arr(), lc: arr(), ld: arr(), nl: 0, time: 0 }));
      this.volBlur = pass(`${LIN} uniform sampler2D t; uniform vec2 px;
        void main(){ float z = lz(vUv); vec4 s = vec4(0.0); float w = 0.0;
          for (int i=-2;i<=2;i++) for (int j=-2;j<=2;j++){ vec2 uv = vUv+px*vec2(i,j)*0.75; float k = exp(-abs(lz(uv)-z)/max(z*0.08,0.1))+1e-3; s += texture2D(t,uv)*k; w += k; }
          gl_FragColor = s/w; }`, U({ tD: D, nf: v2(), t: null, px: v2() }));
    }
    if (q.dof && type === THREE.HalfFloatType) {
      this.dofT = [T(), T()];
      const N = q.dof > 1 ? 48 : q.dof < 1 ? 16 : 28;
      const COC = `uniform float focus, aper, band; float coc(float z){ float d = z-focus; d = sign(d)*max(abs(d)-(d>0.0?band:0.25),0.0); return clamp(d/max(z,0.1)*aper, -1.0, 1.0); }`;
      this.dofPre = pass(`${LIN} ${COC} ${SAFE} uniform sampler2D t; uniform vec2 px;
        void main(){ vec3 c = vec3(0.0); float cc = 0.0; for(int i=0;i<4;i++){ vec2 uv = vUv+px*vec2(i==0||i==2?-0.5:0.5, i<2?-0.5:0.5); c += min(safe(texture2D(t,uv).rgb),vec3(24.0)); float k = coc(lz(uv)); cc = abs(k)>abs(cc)?k:cc; }
          gl_FragColor = vec4(c*0.25, cc); }`, U({ tD: D, nf: v2(), t: this.main.texture, px: v2(), focus: 5, aper: 1, band: 0.25 }));
      this.dof = pass(`uniform sampler2D t; uniform vec2 px; uniform float maxR; ${IGN}
        void main(){ vec4 c0 = texture2D(t,vUv); vec3 bg = c0.rgb, fg = vec3(0.0); float bw = 1.0, fw = 0.0; float an = ign(gl_FragCoord.xy)*6.283; float r0 = abs(c0.a);
          for (int i=0;i<${N};i++){ float f = sqrt((float(i)+0.5)/${N}.0); an += 2.39996; vec2 o = vec2(cos(an),sin(an))*f; vec4 s = texture2D(t, vUv+o*maxR*px);
            float sr = abs(s.a);
            if (s.a<0.0){ float w = smoothstep(f-0.08,f,sr); fg += s.rgb*w; fw += w; }
            float w = smoothstep(f-0.08,f,min(sr, c0.a<0.0?sr:max(r0,0.0))); if (s.a>=0.0 || c0.a<0.0){ bg += s.rgb*w; bw += w; } }
          bg /= bw; float fa = clamp(fw/${N}.0*2.5,0.0,1.0); if (fw>0.0) fg /= fw;
          gl_FragColor = vec4(mix(bg,fg,fa), max(fa, smoothstep(0.03,0.2,r0))); }`, U({ t: null, px: v2(), maxR: 10 }));
    }
    if (!q.lite && type === THREE.HalfFloatType) {
      // a coarse map of brightness, and the exposure and range settled on for the frame
      this.meterT = [T(), T()]; this.meterT.forEach(t => t.setSize(METER[0], METER[1]));
      this.eyeT = [T({ magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter }), T({ magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter })]; this.eyeT.forEach(t => t.setSize(1, 1));
      this.meter = pass(`${SAFE} uniform sampler2D t, tV; uniform float hasV, expo;
        void main(){ float s = 0.0; for (int i=0;i<4;i++) for (int j=0;j<4;j++){ vec2 uv = vUv+(vec2(i,j)-1.5)/vec2(${METER[0] * 4}.0,${METER[1] * 4}.0);
          vec3 c = min(safe(texture2D(t,uv).rgb), vec3(16.0)); if (hasV>0.5){ vec4 v = texture2D(tV,uv); c = c*v.a+v.rgb; }
          s += log2(clamp(dot(c,vec3(0.2126,0.7152,0.0722))*expo, 0.002, 8.0)); }
          gl_FragColor = vec4(s/16.0, 0.0, 0.0, 1.0); }`, U({ t: this.main.texture, tV: null, hasV: 0, expo: 1 }));
      this.meterBlur = pass(`uniform sampler2D t; void main(){ float s = 0.0, w = 0.0; for (int i=-2;i<=2;i++) for (int j=-2;j<=2;j++){ float k = exp(-float(i*i+j*j)*0.35); s += texture2D(t, vUv+vec2(i,j)/vec2(${METER[0]}.0,${METER[1]}.0)).r*k; w += k; } gl_FragColor = vec4(s/w, texture2D(t,vUv).r, 0.0, 1.0); }`, U({ t: this.meterT[0].texture }));
      this.eye = pass(`uniform sampler2D t, prev; uniform float rate;
        void main(){ float s = 0.0, s2 = 0.0, w = 0.0;
          for (int i=0;i<${METER[0] / 2};i++) for (int j=0;j<${METER[1] / 2};j++){ vec2 uv = (vec2(i,j)+0.5)/vec2(${METER[0] / 2}.0,${METER[1] / 2}.0); float l = texture2D(t,uv).g;
            vec2 d = uv-0.5; float k = 1.0-0.7*smoothstep(0.1,0.6,length(d)); s += l*k; s2 += l*l*k; w += k; }
          float avg = s/w, sd = sqrt(max(s2/w-avg*avg,0.0));
          // shadows and highlights: the mean of what lies a deviation either side
          float lo = 0.0, lw = 0.0, hi = 0.0, hw = 0.0;
          for (int i=0;i<${METER[0] / 2};i++) for (int j=0;j<${METER[1] / 2};j++){ float l = texture2D(t,(vec2(i,j)+0.5)/vec2(${METER[0] / 2}.0,${METER[1] / 2}.0)).g;
            float a = step(l, avg-sd*1.0), b = step(avg+sd*1.0, l); lo += l*a; lw += a; hi += l*b; hw += b; }
          vec3 now = vec3(avg, lw>0.5 ? lo/lw : avg-sd*1.3, hw>0.5 ? hi/hw : avg+sd*1.3);
          vec3 was = texture2D(prev, vec2(0.5)).rgb;
          vec3 d = now-was; // steps of at least what a half float can hold, or slow drift stalls
          vec3 st = sign(d)*min(abs(d), max(abs(d)*rate, vec3(rate>0.0 ? 0.008 : 0.0)));
          gl_FragColor = vec4(rate>=1.0 ? now : was+st, 1.0); }`, U({ t: this.meterT[1].texture, prev: null, rate: 1 }));
      this.eyeAt = new THREE.Vector3(); this.eyeDir = new THREE.Vector3(); this.eyeFor = null; this.eyeI = 0;
    }
    this.fin = pass(`${LIN} ${SAFE} ${TONE_GLSL}
      uniform sampler2D tM, tE; uniform vec3 meter; uniform float expo0;
      uniform sampler2D t, tB, tA, tV, tF; uniform vec2 px; uniform float expo, bloom, sat, con, vig, grain, ca, time, streak, fade, flash, glitch, warp, night, hurt, speed, dof, hasB, hasA, hasV, desat, aoK, sharp;
      uniform vec3 lift, gain, flashC, tintC, wb, shad, high; uniform float tintK;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 aces(vec3 x){ x = mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777)*x;
        x = (x*(x+0.0245786)-0.000090537)/(x*(0.983729*x+0.4329510)+0.238081);
        return clamp(mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602)*x,0.0,1.0); }
      float lum(vec3 c){ return dot(c,vec3(0.299,0.587,0.114)); }
      float pl(vec3 c){ float l = lum(c); return l/(1.0+l); }
      vec3 fxaa(vec2 uv){
        vec3 m = safe(texture2D(t,uv).rgb);
        ${q.lite ? 'return m;' : q.msaa ? `
        if (sharp<=0.0) return m;
        vec3 n = safe(texture2D(t,uv+vec2(0.0,px.y)).rgb), s = safe(texture2D(t,uv-vec2(0.0,px.y)).rgb), e = safe(texture2D(t,uv+vec2(px.x,0.0)).rgb), w = safe(texture2D(t,uv-vec2(px.x,0.0)).rgb);
        vec3 lo = min(m,min(min(n,s),min(e,w))), hi = max(m,max(max(n,s),max(e,w)));
        return clamp(m+(m-(n+s+e+w)*0.25)*sharp*2.0, lo, hi);` : `
        float a = pl(safe(texture2D(t,uv+px*vec2(-1,-1)).rgb)), b = pl(safe(texture2D(t,uv+px*vec2(1,-1)).rgb)), c = pl(safe(texture2D(t,uv+px*vec2(-1,1)).rgb)), d = pl(safe(texture2D(t,uv+px*vec2(1,1)).rgb)), l = pl(m);
        float lo = min(l,min(min(a,b),min(c,d))), hi = max(l,max(max(a,b),max(c,d)));
        if (hi-lo < max(0.03,hi*0.12)) return m;
        vec2 dir = vec2(-((a+b)-(c+d)), (a+c)-(b+d)); float red = max((a+b+c+d)*0.03125, 1.0/128.0);
        dir = clamp(dir/(min(abs(dir.x),abs(dir.y))+red), -6.0, 6.0)*px;
        vec3 A = 0.5*(texture2D(t,uv-dir/6.0).rgb+texture2D(t,uv+dir/6.0).rgb), B = A*0.5+0.25*(texture2D(t,uv-dir*0.5).rgb+texture2D(t,uv+dir*0.5).rgb);
        float lb = pl(B); return safe((lb<lo||lb>hi)?A:B);`}
      }
      void main(){
        vec2 uv = vUv, cc = uv-0.5;
        if (glitch>0.0){ float row = floor(uv.y*40.0); float g = h(vec2(row, floor(time*24.0))); if (g < glitch*0.6) uv.x += (h(vec2(row,3.0+floor(time*30.0)))-0.5)*0.12*glitch; }
        if (warp>0.0){ uv += vec2(sin(uv.y*9.0+time*2.0), cos(uv.x*7.0+time*1.7))*0.006*warp; }
        vec3 c = fxaa(uv);
        float k = ca + glitch*0.01 + speed*0.004;
        if (k>0.0){ vec2 o = cc*k*2.0; c.r = mix(c.r, safe(texture2D(t,uv+o).rgb).r, 0.8); c.b = mix(c.b, safe(texture2D(t,uv-o).rgb).b, 0.8); }
        ${q.lite ? '' : `if (speed>0.01){ vec3 s = c; for(int i=1;i<8;i++) s += safe(texture2D(t,uv-cc*float(i)*0.009*speed).rgb); c = mix(c, s/8.0, smoothstep(0.1,0.5,length(cc))); }`}
        c = min(c, vec3(60.0));
        if (hasA>0.5){ vec2 ao = texture2D(tA,uv).rg; float o = mix(1.0, ao.r, aoK)*ao.g;
          // multi-bounce approximation keeps bright surfaces from going grey
          vec3 al = clamp(c/ (1.0+c), 0.0, 1.0); vec3 mb = max(vec3(o), ((o*(2.0404*al-0.3324)+(-4.7951*al+0.6417))*o+(2.7552*al+0.6903))*o);
          c *= mix(mb, vec3(1.0), smoothstep(1.0,4.0,lum(c))); }
        if (hasV>0.5){ vec4 v = texture2D(tV,uv); c = c*v.a+v.rgb; }
        if (dof>0.0){ vec4 f = texture2D(tF,uv); vec3 fc = f.rgb; if (hasA>0.5){ vec2 ao = texture2D(tA,uv).rg; fc *= mix(1.0, ao.r, aoK)*ao.g; } if (hasV>0.5){ vec4 v = texture2D(tV,uv); fc = fc*v.a+v.rgb; } c = mix(c, fc, f.a*min(dof*1.5,1.0)); }
        if (hasB>0.5){ vec3 b = texture2D(tB,vUv).rgb; c += b*bloom;
          if (streak>0.0){ vec3 s = vec3(0.0); float j = h(gl_FragCoord.xy+17.0)-0.5; for(int i=-10;i<=10;i++){ float o = (float(i)+j)/11.0; s += min(max(texture2D(tB,vUv+vec2(o*0.08,0.0)).rgb-1.5,0.0),vec3(6.0))*(1.0-abs(o))*(1.0-abs(o)); } c += s*vec3(0.5,0.7,1.0)*streak*0.09; } }
        if (meter.x>0.0){
          vec4 m = correct(texture2D(tE, vec2(0.5)).rgb, meter.x);
          float l = log2(clamp(dot(c,vec3(0.2126,0.7152,0.0722))*expo0, 0.002, 8.0));
          float d = l-texture2D(tM,uv).r; float local = meter.y*d/(1.0+abs(d)*0.8)*smoothstep(-7.0,-4.5,l);
          c = tone(c*expo0, m, local)/expo0;
        }
        c *= expo*wb;
        if (night>0.0){ float l = lum(c)*6.0; l = l/(1.0+l*0.6); c = mix(c, vec3(0.55,0.85,0.75)*l*(0.8+0.4*h(gl_FragCoord.xy+time)), night); }
        float v = (1.0-smoothstep(0.25,0.95,length(cc*vec2(1.0,0.85))));
        c = aces(c);
        { float l0 = lum(c); c *= mix(shad, high, smoothstep(0.05,0.6,l0)); }
        c = c*gain + lift*(1.0-c);
        float l = lum(c); c = mix(vec3(l), c, sat*(1.0-desat));
        c = mix(c, c*tintC*1.6, tintK);
        c = pow(max(c,0.0), vec3(1.0/2.2));
        c = clamp((c-0.5)*con+0.5, 0.0, 1.0);
        c *= mix(1.0-vig, 1.0, v);
        c = mix(c, vec3(0.6,0.02,0.02), hurt*(1.0-v)*0.9);
        c += flashC*flash;
        float gn = h(gl_FragCoord.xy+fract(time*7.0)*100.0)+h(gl_FragCoord.xy*1.37+fract(time*3.0)*50.0)-1.0;
        c += gn*grain*(1.0-0.6*l);
        gl_FragColor = vec4(c*(1.0-fade), 1.0);
      }`, U({ t: this.main.texture, tD: D, tB: null, tA: null, tV: null, tF: null, px: v2(), nf: v2(), expo: 1, bloom: 0.05, sat: 1, con: 1, vig: 0.3, grain: 0.02, ca: 0, time: 0, streak: 0, fade: 0, flash: 0, glitch: 0, warp: 0, night: 0, hurt: 0, speed: 0, dof: 0, hasB: 0, hasA: 0, hasV: 0, desat: 0, tintK: 0, aoK: 1, sharp: 0,
      tM: null, tE: null, meter: v3(), expo0: 1, lift: v3(), gain: new THREE.Vector3(1, 1, 1), flashC: new THREE.Vector3(1, 1, 1), tintC: new THREE.Vector3(1, 1, 1), wb: new THREE.Vector3(1, 1, 1), shad: new THREE.Vector3(1, 1, 1), high: new THREE.Vector3(1, 1, 1) }));
    this.env = null; // { vol, key } supplied by the world being drawn
  }
  setSize(w, h) {
    this.w = w; this.h = h; this.main.setSize(w, h);
    let mw = w, mh = h; for (const m of this.mips) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); m.setSize(mw, mh); }
    const half = (a, k = 2) => a && a.forEach(t => t.setSize(Math.max(2, Math.ceil(w / k)), Math.max(2, Math.ceil(h / k))));
    half(this.aoT); half(this.dofT); half(this.volT, this.q.vol > 16 ? 2 : 3);
  }
  draw(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(cam, g, fx, time, dt = 0) {
    const u = this.fin.uniforms, r = this.r, env = this.env || {};
    u.nf.value.set(cam.near, cam.far); u.px.value.set(1 / this.w, 1 / this.h);
    if (this.mips.length) {
      let src = this.main;
      this.mips.forEach((m, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.first.value = i ? 0 : 1; this.draw(this.down, m); src = m; });
      const ac = r.autoClear; r.autoClear = false;
      for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; this.up.uniforms.t.value = m.texture; this.up.uniforms.px.value.set(1 / m.width, 1 / m.height); this.draw(this.up, this.mips[i - 1]); }
      r.autoClear = ac;
      u.tB.value = this.mips[0].texture; u.hasB.value = 1; u.bloom.value = g.bloom * 3 / this.mips.length;
    }
    if (this.aoT && !fx.noAO && g.ao > 0) {
      const a = this.ao.uniforms, e = cam.projectionMatrix.elements;
      a.aoS.value = env.aoScale || 1; a.nf.value.copy(u.nf.value); a.proj.value.set(1 / e[0], 1 / e[5]); a.px.value.set(1 / this.w, 1 / this.h);
      if (env.key) { const k = _v.copy(env.key.dir).transformDirection(cam.matrixWorldInverse); a.key.value.set(k.x, k.y, k.z, env.key.k); } else a.key.value.w = 0;
      this.draw(this.ao, this.aoT[0]);
      const b = this.aoBlur.uniforms; b.nf.value.copy(u.nf.value);
      b.t.value = this.aoT[0].texture; b.dir.value.set(2 / this.w, 0); this.draw(this.aoBlur, this.aoT[1]);
      b.t.value = this.aoT[1].texture; b.dir.value.set(0, 2 / this.h); this.draw(this.aoBlur, this.aoT[0]);
      u.tA.value = this.aoT[0].texture; u.hasA.value = 1; u.aoK.value = g.ao;
    } else u.hasA.value = 0;
    const V = env.vol;
    if (this.volT && V && V.density > 0) {
      const a = this.vol.uniforms; a.nf.value.copy(u.nf.value);
      a.invVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); a.cam.value.setFromMatrixPosition(cam.matrixWorld);
      a.tV.value = V.tex; a.tN.value = V.noise; a.lo.value.fromArray(V.lo); a.hi.value.fromArray(V.hi); a.time.value = time;
      a.P.value.set(V.density, V.falloff || 0, V.amb ?? 1, V.far || 60); a.Q.value.set(V.g ?? 0.6, V.noiseK ?? 0.5, V.base || 0, V.wrap ? 1 : 0);
      a.S.value.set(V.clear || 0, V.cap || 0, 0, 0); a.sunD.value.copy(V.sunD); a.sunC.value.copy(V.sunC); a.amb.value.copy(V.out);
      const n = Math.min(NVOL, V.lights.length); a.nl.value = n;
      for (let i = 0; i < n; i++) { const l = V.lights[i]; a.lp.value[i].fromArray(l.p); a.lc.value[i].fromArray(l.c); a.ld.value[i].fromArray(l.d); }
      this.draw(this.vol, this.volT[0]);
      const b = this.volBlur.uniforms; b.nf.value.copy(u.nf.value); b.t.value = this.volT[0].texture; b.px.value.set(1 / this.volT[0].width, 1 / this.volT[0].height);
      this.draw(this.volBlur, this.volT[1]);
      u.tV.value = this.volT[1].texture; u.hasV.value = 1;
    } else u.hasV.value = 0;
    u.meter.value.set(0, 0, 0);
    const mk = (env.meter ?? (this.env ? 0.5 : 0)) * g.meter;
    if (this.meterT && mk > 0) {
      const m = this.meter.uniforms; m.tV.value = u.tV.value; m.hasV.value = u.hasV.value; m.expo.value = g.exposure;
      this.draw(this.meter, this.meterT[0]); this.draw(this.meterBlur, this.meterT[1]);
      // settle at once on a cut or in a new place, drift otherwise
      const p = _v.setFromMatrixPosition(cam.matrixWorld), d = cam.getWorldDirection(_w);
      const cut = this.eyeFor !== env || p.distanceTo(this.eyeAt) > (env.jump || 40) || d.dot(this.eyeDir) < 0.8 || fx.settle;
      this.eyeFor = env; this.eyeAt.copy(p); this.eyeDir.copy(d);
      const e = this.eye.uniforms; e.prev.value = this.eyeT[this.eyeI].texture; e.rate.value = cut ? 1 : 1 - Math.exp(-dt / TONE.adaptSec);
      this.eyeI ^= 1; this.draw(this.eye, this.eyeT[this.eyeI]);
      u.tM.value = this.meterT[1].texture; u.tE.value = this.eyeT[this.eyeI].texture; u.expo0.value = g.exposure;
      u.meter.value.set(mk, g.clarity * mk * (fx.dof > 0.5 ? 0.5 : 1) * (1 - (fx.night || 0)), 0);
    }
    u.dof.value = 0;
    // the middle tier keeps depth of field for close shots only
    if (this.dofT && fx.dof > (this.q.dof < 1 ? 0.5 : 0.01)) {
      const p = this.dofPre.uniforms; p.nf.value.copy(u.nf.value); p.px.value.set(1 / this.w, 1 / this.h); p.focus.value = fx.focus || 5; p.band.value = fx.band || 0.25; p.aper.value = 1.6 * fx.dof * Math.min(1.5, 40 / Math.max(cam.fov, 15)) ;
      this.draw(this.dofPre, this.dofT[0]);
      const d = this.dof.uniforms; d.t.value = this.dofT[0].texture; d.px.value.set(1 / this.dofT[0].width, 1 / this.dofT[0].height); d.maxR.value = this.h / 2 * 0.018;
      this.draw(this.dof, this.dofT[1]); u.tF.value = this.dofT[1].texture; u.dof.value = fx.dof;
    }
    u.expo.value = g.exposure * (fx.expo ?? 1); u.sat.value = g.sat; u.con.value = g.contrast; u.vig.value = g.vig; u.grain.value = g.grain; u.ca.value = g.ca; u.streak.value = g.streak; u.sharp.value = g.sharp;
    u.lift.value.fromArray(g.lift); u.gain.value.fromArray(g.gain); u.time.value = time; u.shad.value.fromArray(g.shadows); u.high.value.fromArray(g.highs);
    u.wb.value.set(1 + g.temp * 0.2, 1 - g.tint * 0.15, 1 - g.temp * 0.2);
    for (const k of ['fade', 'flash', 'glitch', 'warp', 'night', 'hurt', 'speed', 'desat', 'tintK']) u[k].value = fx[k] || 0;
    if (fx.flashC) u.flashC.value.fromArray(fx.flashC); if (fx.tintC) u.tintC.value.fromArray(fx.tintC);
    this.draw(this.fin, null);
  }
  dispose() { for (const t of this.targets) t.dispose(); for (const m of [this.down, this.up, this.ao, this.aoBlur, this.vol, this.volBlur, this.dofPre, this.dof, this.fin, this.meter, this.meterBlur, this.eye]) m?.dispose(); }
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
