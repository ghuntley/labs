// HDR film pipeline: ambient occlusion, contact shadows, bounced light, volumetric light,
// bloom, depth of field, ACES tone mapping and grade.
import * as THREE from './three.js';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.0,1.0); }`;
const pass = (fs, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 vUv;\n${fs}`, uniforms, depthTest: false, depthWrite: false, ...o });
const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });

// One invalid pixel from a mobile GPU must not spread through the bloom into black blocks.
const SAFE = `vec3 safe(vec3 c){ uvec3 e = floatBitsToUint(c) & uvec3(0x7f800000u); return any(equal(e, uvec3(0x7f800000u))) ? vec3(0.0) : c; }`;

export const GRADE = { exposure: 1, bloom: 0.05, sat: 1, contrast: 1, lift: [0, 0, 0], gain: [1, 1, 1], vig: 0.35, grain: 0.025, ca: 0.0015, streak: 0 };

const _v = new THREE.Vector3();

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
    this.mips = []; for (let i = 0; i < (q.bloom || 0); i++) this.mips.push(rt(4, 4, { type }));
    const aoType = q.gi ? type : THREE.UnsignedByteType;
    this.aoT = q.ao ? [rt(4, 4, { type: aoType }), rt(4, 4, { type: aoType })] : null;
    this.volT = q.vol ? [rt(4, 4, { type }), rt(4, 4, { type })] : null;
    this.aoScale = q.rich ? 2 : 3;
    this.down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; ${SAFE}
      void main(){ vec3 c = safe(texture2D(t,vUv).rgb)*4.0; c += safe(texture2D(t,vUv+px*vec2(-1,-1)).rgb)+safe(texture2D(t,vUv+px*vec2(1,-1)).rgb)+safe(texture2D(t,vUv+px*vec2(-1,1)).rgb)+safe(texture2D(t,vUv+px*vec2(1,1)).rgb); c/=8.0;
        if (first>0.5){ c = min(c, vec3(40.0)); float l = max(c.r,max(c.g,c.b)); c *= smoothstep(0.6,2.0,l)*0.85+0.15; }
        gl_FragColor = vec4(c,1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = pass(`uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 c = vec3(0.0); for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) c += texture2D(t,vUv+px*vec2(i,j)).rgb*float((2-abs(i))*(2-abs(j)));
        gl_FragColor = vec4(c/16.0,1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    const LIN = `uniform sampler2D tD; uniform vec2 nf; float lz(vec2 uv){ float z = texture2D(tD,uv).r*2.0-1.0; return 2.0*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x)); }`;
    const VIEW = `uniform vec2 proj; vec3 vp(vec2 uv){ float z = lz(uv); return vec3((uv*2.0-1.0)*proj*z, -z); }
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056,0.00583715)))); }`;
    if (q.ao) {
      // rgb: light bounced from nearby surfaces; a: visibility after occlusion and contact shadow
      this.ao = pass(`${LIN} ${VIEW} ${SAFE} uniform vec2 px; uniform sampler2D t; uniform vec4 key; uniform float scale;
        void main(){ vec3 p = vp(vUv); if (-p.z > 80.0*scale) { gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; }
          vec3 r = vp(vUv+vec2(px.x,0.0))-p, l = p-vp(vUv-vec2(px.x,0.0)), u = vp(vUv+vec2(0.0,px.y))-p, d = p-vp(vUv-vec2(0.0,px.y));
          vec3 n = normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(d.z)?u:d));
          float j = ign(gl_FragCoord.xy), a = j*6.283;
          float R = 0.7*scale, sr = min(R/(-p.z)/proj.y*0.5, 0.08), occ = 0.0; vec3 gi = vec3(0.0);
          for (int i=0;i<${q.ao};i++){ float f = (float(i)+0.5)/${q.ao}.0; float an = a+float(i)*2.39996;
            vec2 o = vec2(cos(an),sin(an))*sqrt(f)*sr*vec2(proj.y/proj.x,1.0); vec3 v = vp(vUv+o)-p; float d2 = dot(v,v);
            occ += max(dot(v,n)-0.02*scale-(-p.z)*0.002,0.0)/(d2+0.02*scale*scale)*max(1.0-d2/(R*R*2.0),0.0);
            ${q.gi ? `if (i % 2 == 0) { vec2 o2 = o*2.5; vec3 v2 = vp(vUv+o2)-p; float e2 = dot(v2,v2)+1e-4; float w = max(dot(v2,n)*inversesqrt(e2),0.0)/(1.0+e2/(R*R*4.0));
              gi += min(safe(texture2D(t, vUv+o2).rgb), vec3(4.0))*w; }` : ''} }
          float ao = clamp(1.0-occ*1.6*scale/${q.ao}.0, 0.0, 1.0);
          // contact shadow: a short march toward the key light through the depth buffer
          float cs = 1.0;
          float facing = dot(n, key.xyz);
          if (key.w > 0.0 && facing > 0.05) {
            float len = 0.35*scale, bias = 0.012*scale + (-p.z)*0.004; vec3 st = p + n*bias;
            for (int i=0;i<${q.contact};i++){ float f = (float(i)+j)/${q.contact}.0; vec3 s = st + key.xyz*len*f;
              vec2 suv = s.xy/(-s.z)/proj*0.5+0.5; vec3 o = vp(suv); float dz = o.z - s.z;
              // only what stands above this surface can shade it
              if (dz > bias && dz < 0.15*scale + (-p.z)*0.01 && dot(o-p, n) > bias*1.5) { cs = mix(1.0, 0.5 + 0.5*f, key.w*smoothstep(0.05,0.3,facing)); break; } }
          }
          float fade = smoothstep(40.0*scale,80.0*scale,-p.z);
          gl_FragColor = vec4(gi*2.0/${q.ao}.0*(1.0-fade), mix(ao*cs,1.0,fade)); }`,
        { tD: { value: this.main.depthTexture }, t: { value: this.main.texture }, nf: { value: new THREE.Vector2() }, proj: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, key: { value: new THREE.Vector4() }, scale: { value: 1 } });
    }
    if (q.ao || q.vol) this.aoBlur = pass(`${LIN} uniform sampler2D t; uniform vec2 dir;
        void main(){ float z = lz(vUv), w = 0.0; vec4 s = vec4(0.0); for(int i=-3;i<=3;i++){ vec2 uv = vUv+dir*float(i); float k = exp(-abs(lz(uv)-z)*8.0/max(z*0.2,0.2))*(1.0-abs(float(i))*0.2); s += texture2D(t,uv)*k; w += k; } gl_FragColor = s/w; }`,
        { tD: { value: this.main.depthTexture }, nf: { value: new THREE.Vector2() }, t: { value: null }, dir: { value: new THREE.Vector2() } });
    if (q.vol) {
      // Light scattered by haze: each lamp integrated in closed form along the view ray, the sun marched through its shadow map.
      this.vol = pass(`${LIN} ${VIEW} ${THREE.ShaderChunk.packing}
        uniform vec4 lp[${q.vol}]; uniform vec4 lc[${q.vol}]; uniform int nl; uniform mat4 camW, shM; uniform sampler2D tS, tN; uniform vec3 sunD, sunC; uniform vec4 vol; uniform float time;
        void main(){
          vec3 p = vp(vUv); float L = length(p); vec3 rd = p/L; L = min(L, vol.y);
          vec3 c = vec3(0.0);
          vec3 ro = camW[3].xyz, rw = mat3(camW)*rd;
          for (int i=0;i<${q.vol};i++){ if (i >= nl) break;
            vec3 l = lp[i].xyz; float t0 = dot(l, rd); vec3 h = l - rd*t0; float b = sqrt(dot(h,h) + lp[i].w);
            float I = (atan((L - t0)/b) - atan(-t0/b))/b;
            float tc = clamp(t0, 0.0, L); float dd = length(l - rd*tc);
            float win = clamp(1.0 - dd/lc[i].w, 0.0, 1.0);
            // lamps mostly throw their light downward
            vec3 rel = mat3(camW)*(rd*tc - l); float down = mix(1.0, 1.0-smoothstep(-0.4, 0.6, rel.y/max(length(rel),1e-3)), vol.w);
            c += lc[i].rgb*I*win*win*down; }
          vec3 mid = ro + rw*min(L, 8.0)*0.6;
          float haze = 0.65 + 0.7*texture2D(tN, mid.xz*0.05 + mid.y*0.03 + time*0.004).r;
          c *= vol.x*haze;
          ${q.volSteps ? `if (vol.z > 0.0) {
            float j = ign(gl_FragCoord.xy), acc = 0.0, M = min(L, 40.0);
            for (int i=0;i<${q.volSteps};i++){ float f = (float(i)+j)/${q.volSteps}.0; vec3 w = ro + rw*M*f*f;
              vec4 sc = shM*vec4(w,1.0); sc.xyz /= sc.w;
              float lit = (sc.x<0.0||sc.x>1.0||sc.y<0.0||sc.y>1.0) ? 1.0 : step(sc.z - 0.002, unpackRGBAToDepth(texture2D(tS, sc.xy)));
              acc += lit*2.0*f*exp(-max(w.y,0.0)*0.05); }
            float mu = dot(rw, sunD), g = 0.6; float ph = (1.0-g*g)/pow(1.0+g*g-2.0*g*mu, 1.5)*0.08;
            c += sunC*acc/${q.volSteps}.0*M*vol.z*(ph+0.02)*haze; }` : ''}
          gl_FragColor = vec4(min(c, vec3(8.0)), 1.0); }`,
        { tD: { value: this.main.depthTexture }, nf: { value: new THREE.Vector2() }, proj: { value: new THREE.Vector2() }, nl: { value: 0 },
          lp: { value: Array.from({ length: q.vol }, () => new THREE.Vector4()) }, lc: { value: Array.from({ length: q.vol }, () => new THREE.Vector4()) },
          camW: { value: new THREE.Matrix4() }, shM: { value: new THREE.Matrix4() }, tS: { value: null }, tN: { value: null }, sunD: { value: new THREE.Vector3() }, sunC: { value: new THREE.Vector3() }, vol: { value: new THREE.Vector4() }, time: { value: 0 } });
    }
    this.fin = pass(`${LIN}
      uniform sampler2D t, tB, tA, tV; uniform float hasV, giK, dofNear; uniform vec2 px; uniform float expo, bloom, sat, con, vig, grain, ca, time, streak, fade, flash, glitch, warp, night, hurt, speed, dof, focus, hasB, hasA, desat;
      uniform vec3 lift, gain, flashC, tintC; uniform float tintK;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 aces(vec3 x){ x = mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777)*x;
        x = (x*(x+0.0245786)-0.000090537)/(x*(0.983729*x+0.4329510)+0.238081);
        return clamp(mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602)*x,0.0,1.0); }
      float lum(vec3 c){ return dot(c,vec3(0.299,0.587,0.114)); }
      vec3 fxaa(vec2 uv){
        vec3 m = texture2D(t,uv).rgb;
        ${q.msaa || q.lite ? 'return m;' : `
        float a = lum(texture2D(t,uv+px*vec2(-1,-1)).rgb), b = lum(texture2D(t,uv+px*vec2(1,-1)).rgb), c = lum(texture2D(t,uv+px*vec2(-1,1)).rgb), d = lum(texture2D(t,uv+px*vec2(1,1)).rgb), l = lum(m);
        float lo = min(l,min(min(a,b),min(c,d))), hi = max(l,max(max(a,b),max(c,d)));
        if (hi-lo < max(0.03,hi*0.12)) return m;
        vec2 dir = vec2(-((a+b)-(c+d)), (a+c)-(b+d)); float red = max((a+b+c+d)*0.03125, 1.0/128.0);
        dir = clamp(dir/(min(abs(dir.x),abs(dir.y))+red), -6.0, 6.0)*px;
        vec3 A = 0.5*(texture2D(t,uv-dir/6.0).rgb+texture2D(t,uv+dir/6.0).rgb), B = A*0.5+0.25*(texture2D(t,uv-dir*0.5).rgb+texture2D(t,uv+dir*0.5).rgb);
        float lb = lum(B); return (lb<lo||lb>hi)?A:B;`}
      }
      void main(){
        vec2 uv = vUv, cc = uv-0.5;
        if (glitch>0.0){ float row = floor(uv.y*40.0); float g = h(vec2(row, floor(time*24.0))); if (g < glitch*0.6) uv.x += (h(vec2(row,3.0+floor(time*30.0)))-0.5)*0.12*glitch; }
        if (warp>0.0){ uv += vec2(sin(uv.y*9.0+time*2.0), cos(uv.x*7.0+time*1.7))*0.006*warp; }
        vec3 c = fxaa(uv);
        float k = ca + glitch*0.01 + speed*0.004;
        if (k>0.0){ vec2 o = cc*k*2.0; c.r = mix(c.r, texture2D(t,uv+o).r, 0.8); c.b = mix(c.b, texture2D(t,uv-o).b, 0.8); }
        ${q.lite ? '' : `
        if (speed>0.01){ vec3 s = c; for(int i=1;i<6;i++) s += texture2D(t,uv-cc*float(i)*0.012*speed).rgb; c = mix(c, s/6.0, smoothstep(0.1,0.5,length(cc))); }
        if (dof>0.0){ float z = lz(uv); float rel = (z-focus)/focus;
          float coc = clamp(((rel < 0.0 ? -rel*dofNear : rel)-0.25)*0.8,0.0,1.0)*dof;
          if (coc>0.02){ vec3 s = c; float w = 1.0; float an = h(gl_FragCoord.xy)*6.28;
            for(int i=0;i<${q.dof || 1};i++){ float f = (float(i)+0.5)/${q.dof || 1}.0; an += 2.4; vec2 o = vec2(cos(an),sin(an))*sqrt(f)*coc*px*7.0*(1.0/px.y/1080.0);
              float z2 = lz(uv+o); float ww = z2 < z-1.0 ? 0.2 : 1.0; s += min(texture2D(t,uv+o).rgb,vec3(12.0))*ww; w += ww; } c = s/w; } }`}
        c = min(c, vec3(60.0));
        if (hasA>0.5){ vec4 A = texture2D(tA,uv); float keep = smoothstep(1.0,4.0,lum(c));
          vec3 alb = c/max(max(c.r,max(c.g,c.b)),0.05);
          c = c*mix(A.a, 1.0, keep) + A.rgb*giK*mix(vec3(0.5), alb, 0.6)*(1.0-keep)*clamp(lum(c)*4.0+0.15,0.0,1.0); }
        if (hasV>0.5) c += texture2D(tV,uv).rgb;
        if (hasB>0.5){ vec3 b = texture2D(tB,vUv).rgb; c += b*bloom;
          if (streak>0.0){ vec3 s = vec3(0.0); float j = h(gl_FragCoord.xy+17.0)-0.5; for(int i=-10;i<=10;i++){ float o = (float(i)+j)/11.0; s += min(max(texture2D(tB,vUv+vec2(o*0.08,0.0)).rgb-1.5,0.0),vec3(6.0))*(1.0-abs(o))*(1.0-abs(o)); } c += s*vec3(0.5,0.7,1.0)*streak*0.09; } }
        c *= expo;
        if (night>0.0){ float l = lum(c)*6.0; l = l/(1.0+l*0.6); c = mix(c, vec3(0.55,0.85,0.75)*l*(0.8+0.4*h(gl_FragCoord.xy+time)), night); }
        c = aces(c);
        c = c*gain + lift*(1.0-c);
        float l = lum(c); c = mix(vec3(l), c, sat*(1.0-desat));
        c = mix(c, c*tintC*1.6, tintK);
        c = pow(max(c,0.0), vec3(1.0/2.2));
        c = clamp((c-0.5)*con+0.5, 0.0, 1.0);
        float v = (1.0-smoothstep(0.25,0.95,length(cc*vec2(1.0,0.85))));
        c *= mix(1.0-vig, 1.0, v);
        c = mix(c, vec3(0.6,0.02,0.02), hurt*(1.0-v)*0.9);
        c += flashC*flash;
        c += (h(gl_FragCoord.xy+fract(time*7.0)*100.0)-0.5)*grain;
        gl_FragColor = vec4(c*(1.0-fade), 1.0);
      }`, Object.fromEntries(Object.entries({ t: this.main.texture, tD: this.main.depthTexture, tB: null, tA: null, px: new THREE.Vector2(), nf: new THREE.Vector2(), expo: 1, bloom: 0.05, sat: 1, con: 1, vig: 0.3, grain: 0.02, ca: 0, time: 0, streak: 0, fade: 0, flash: 0, glitch: 0, warp: 0, night: 0, hurt: 0, speed: 0, dof: 0, focus: 5, hasB: 0, hasA: 0, tV: null, hasV: 0, giK: 0, dofNear: 1, desat: 0, tintK: 0,
      lift: new THREE.Vector3(), gain: new THREE.Vector3(1, 1, 1), flashC: new THREE.Vector3(1, 1, 1), tintC: new THREE.Vector3(1, 1, 1) }).map(([k, value]) => [k, { value }])));
  }
  setSize(w, h) {
    this.w = w; this.h = h; this.main.setSize(w, h);
    let mw = w, mh = h; for (const m of this.mips) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); m.setSize(mw, mh); }
    if (this.aoT) for (const a of this.aoT) a.setSize(Math.ceil(w / this.aoScale), Math.ceil(h / this.aoScale));
    if (this.volT) for (const a of this.volT) a.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
  }
  soften([A, B]) {
    const b = this.aoBlur.uniforms; b.nf.value.copy(this.fin.uniforms.nf.value);
    b.t.value = A.texture; b.dir.value.set(1 / A.width, 0); this.draw(this.aoBlur, B);
    b.t.value = B.texture; b.dir.value.set(0, 1 / A.height); this.draw(this.aoBlur, A);
    return A.texture;
  }
  draw(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(cam, g, fx, time) {
    const u = this.fin.uniforms, r = this.r;
    u.nf.value.set(cam.near, cam.far); u.px.value.set(1 / this.w, 1 / this.h);
    if (this.mips.length) {
      let src = this.main;
      this.mips.forEach((m, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.first.value = i ? 0 : 1; this.draw(this.down, m); src = m; });
      const ac = r.autoClear; r.autoClear = false;
      for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; this.up.uniforms.t.value = m.texture; this.up.uniforms.px.value.set(1 / m.width, 1 / m.height); this.draw(this.up, this.mips[i - 1]); }
      r.autoClear = ac;
      u.tB.value = this.mips[0].texture; u.hasB.value = 1; u.bloom.value = g.bloom * 3 / this.mips.length;
    }
    const e = cam.projectionMatrix.elements, L = this.light;
    if (this.aoT && !fx.noAO) {
      const a = this.ao.uniforms;
      a.nf.value.copy(u.nf.value); a.proj.value.set(1 / e[0], 1 / e[5]); a.px.value.set(this.aoScale / this.w, this.aoScale / this.h);
      if (L) { a.key.value.copy(L.key); a.scale.value = L.scale; } else a.key.value.w = 0;
      this.draw(this.ao, this.aoT[0]);
      u.tA.value = this.soften(this.aoT); u.hasA.value = 1; u.giK.value = L ? L.gi : 0;
    } else u.hasA.value = 0;
    if (this.volT && L && (L.vol.x > 0 || L.vol.z > 0)) {
      const v = this.vol.uniforms;
      v.nf.value.copy(u.nf.value); v.proj.value.set(1 / e[0], 1 / e[5]); v.camW.value.copy(cam.matrixWorld); v.time.value = time; v.tN.value = L.noise;
      v.vol.value.copy(L.vol); v.sunD.value.copy(L.sunDir); v.sunC.value.copy(L.sunCol);
      v.tS.value = L.shadowMap; if (L.shadowM) v.shM.value.copy(L.shadowM); if (!L.shadowMap) v.vol.value.z = 0;
      const n = Math.min(L.lamps.length, this.q.vol); v.nl.value = n;
      for (let i = 0; i < n; i++) { const l = L.lamps[i], p = _v.set(l.x, l.y, l.z).applyMatrix4(cam.matrixWorldInverse); v.lp.value[i].set(p.x, p.y, p.z, l.soft ?? 0.15); v.lc.value[i].set(l.c[0] * l.k, l.c[1] * l.k, l.c[2] * l.k, l.r); }
      this.draw(this.vol, this.volT[0]);
      u.tV.value = this.soften(this.volT); u.hasV.value = 1;
    } else u.hasV.value = 0;
    u.expo.value = g.exposure * (fx.expo ?? 1); u.sat.value = g.sat; u.con.value = g.contrast; u.vig.value = g.vig; u.grain.value = g.grain; u.ca.value = g.ca; u.streak.value = g.streak;
    u.lift.value.fromArray(g.lift); u.gain.value.fromArray(g.gain); u.time.value = time;
    for (const k of ['fade', 'flash', 'glitch', 'warp', 'night', 'hurt', 'speed', 'desat', 'tintK']) u[k].value = fx[k] || 0;
    u.dof.value = this.q.dof ? fx.dof || 0 : 0; u.focus.value = fx.focus || 5; u.dofNear.value = fx.dofNear ?? 1;
    if (fx.flashC) u.flashC.value.fromArray(fx.flashC); if (fx.tintC) u.tintC.value.fromArray(fx.tintC);
    this.draw(this.fin, null);
  }
  dispose() { for (const t of [this.main, ...this.mips, ...(this.aoT || []), ...(this.volT || [])]) t.dispose(); for (const m of [this.down, this.up, this.ao, this.aoBlur, this.vol, this.fin]) m?.dispose(); }
}
