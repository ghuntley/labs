// HDR film pipeline: ambient occlusion, contact shadows, bounced and volumetric light, bloom,
// depth of field, ACES tone mapping and grade.
import * as THREE from './three.js';
import { U } from './materials.js';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.0,1.0); }`;
const pass = (fs, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 vUv;\n${fs}`, uniforms, depthTest: false, depthWrite: false, ...o });
const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });

// One invalid pixel from a mobile GPU must not spread through the bloom into black blocks.
const SAFE = `vec3 safe(vec3 c){ uvec3 e = floatBitsToUint(c) & uvec3(0x7f800000u); return any(equal(e, uvec3(0x7f800000u))) ? vec3(0.0) : c; }`;

export const GRADE = { exposure: 1, bloom: 0.06, sat: 1, contrast: 1, lift: [0, 0, 0], gain: [1, 1, 1], vig: 0.35, grain: 0.025, ca: 0.0015, streak: 0 };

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
    this.aoT = null;
    this.down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; ${SAFE}
      void main(){ vec3 c = safe(texture2D(t,vUv).rgb)*4.0; c += safe(texture2D(t,vUv+px*vec2(-1,-1)).rgb)+safe(texture2D(t,vUv+px*vec2(1,-1)).rgb)+safe(texture2D(t,vUv+px*vec2(-1,1)).rgb)+safe(texture2D(t,vUv+px*vec2(1,1)).rgb); c/=8.0;
        if (first>0.5){ c = min(c, vec3(40.0)); float l = max(c.r,max(c.g,c.b)); c *= smoothstep(0.6,2.0,l)*0.85+0.15; }
        gl_FragColor = vec4(c,1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = pass(`uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 c = vec3(0.0); for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) c += texture2D(t,vUv+px*vec2(i,j)).rgb*float((2-abs(i))*(2-abs(j)));
        gl_FragColor = vec4(c/16.0,1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    const LIN = `uniform sampler2D tD; uniform vec2 nf; float lz(vec2 uv){ float z = texture2D(tD,uv).r*2.0-1.0; return 2.0*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x)); }`;
    // One half-resolution pass gathers occlusion, contact shadows, bounced light and light scattered in the air.
    const NL = q.vol ? Math.min(8, Math.max(4, q.lights)) : 0; this.nl = NL;
    if (q.ao) {
      this.aoT = [rt(4, 4, { type }), rt(4, 4, { type })];
      this.ao = pass(`${LIN} ${SAFE} uniform vec2 proj; uniform vec2 px; uniform vec2 full; uniform sampler2D tC, tS, tN;
        uniform vec3 keyL; uniform float keyK, giK, volK, sunK, time; uniform vec3 sunC; uniform mat4 camW, shM;
        uniform vec4 lp[${NL}]; uniform vec3 lc[${NL}];
        // read depth at the centre of a full-resolution texel, or grazing surfaces stripe
        vec2 snap(vec2 uv){ return (floor(uv/full)+0.5)*full; }
        vec3 vp(vec2 uv){ uv = snap(uv); float z = lz(uv); return vec3((uv*2.0-1.0)*proj*z, -z); }
        void main(){ vec3 p = vp(vUv); float z = -p.z;
          float j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715))));
          float ao = 1.0; vec3 add = vec3(0.0);
          if (z < 80.0) {
            vec3 r = vp(vUv+vec2(full.x,0.0))-p, l = p-vp(vUv-vec2(full.x,0.0)), u = vp(vUv+vec2(0.0,full.y))-p, d = p-vp(vUv-vec2(0.0,full.y));
            vec3 n = normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(d.z)?u:d));
            float a = j*6.283, R = 0.7, sr = min(R/z/proj.y*0.5, 0.08), occ = 0.0; vec3 gi = vec3(0.0);
            for (int i=0;i<${q.ao};i++){ float f = (float(i)+0.5)/${q.ao}.0; float an = a+float(i)*2.39996;
              vec2 dir = vec2(cos(an),sin(an))*vec2(proj.y/proj.x,1.0);
              vec3 v = vp(vUv+dir*sqrt(f)*sr)-p; float d2 = dot(v,v);
              occ += max(dot(v,n)-0.03-z*0.004,0.0)/(d2+0.02)*max(1.0-d2/(R*R*2.0),0.0);
              ${q.gi ? `if (i % ${q.gi > 1 ? 2 : 3} == 0) { vec2 su = vUv+dir*(0.4+f)*min(sr*3.0,0.2); vec3 w = vp(su)-p; float e2 = dot(w,w)+0.05;
                gi += min(safe(texture2D(tC,su).rgb),vec3(6.0))*max(dot(n,w)*inversesqrt(e2),0.0)/(1.0+e2*0.5); }` : ''} }
            ao = clamp(1.0-occ*1.6/${q.ao}.0, 0.0, 1.0);
            ${q.gi ? `vec3 own = safe(texture2D(tC,vUv).rgb); own = own/(max(max(own.r,own.g),max(own.b,0.05))); add += gi*mix(vec3(0.5),own,0.6)*giK/${Math.ceil(q.ao / (q.gi > 1 ? 2 : 3))}.0;` : ''}
            ${q.contact ? `// contact shadows: a short march toward the key light
            if (keyK > 0.0 && z < 25.0 && dot(n,keyL) > 0.05) {
              float len = 0.35, st = len/${q.contact}.0, hit = 0.0; vec3 o = p+n*(0.02+z*0.003);
              for (int i=0;i<${q.contact};i++){ vec3 s = o+keyL*st*(float(i)+j); vec2 su = s.xy/(-s.z)/proj*0.5+0.5; float dz = -s.z-lz(snap(su));
                if (dz > 0.03+z*0.006 && dz < 0.25) { hit = 1.0-float(i)/${q.contact}.0*0.6; break; } }
              ao *= 1.0-hit*keyK*(1.0-smoothstep(15.0,25.0,z)); }` : ''}
            ao = mix(ao,1.0,smoothstep(40.0,80.0,z));
          }
          // volumetric light: closed-form in-scattering around each lamp
          vec3 rd = normalize(p); float far_ = min(length(p), 120.0);
          vec3 wp = (camW*vec4(p,1.0)).xyz, ro = camW[3].xyz, wd = normalize(wp-ro);
          float haze = 0.65+0.7*texture2D(tN, (ro.xz+wd.xz*min(far_,8.0))*0.05+time*0.004).r;
          for (int i=0;i<${NL};i++){ if (lp[i].w <= 0.0) continue;
            vec3 L = lp[i].xyz; float tc = dot(L,rd); vec3 c = L-rd*tc; float h = max(length(c),0.35);
            float s = (atan((far_-tc)/h)-atan(-tc/h))/h;
            float fall = 1.0-smoothstep(lp[i].w*0.25, lp[i].w, h);
            add += lc[i]*s*fall*volK*haze; }
          ${q.shafts ? `// sun shafts marched through the shadow map
          if (sunK > 0.0) { float len = min(far_, 45.0), st = len/${q.shafts}.0, acc = 0.0;
            for (int i=0;i<${q.shafts};i++){ vec4 sc = shM*vec4(ro+wd*st*(float(i)+j),1.0); sc.xyz/=sc.w;
              float lit = (sc.x<0.0||sc.x>1.0||sc.y<0.0||sc.y>1.0) ? 0.4 : step(sc.z-0.002, unpackRGBAToDepth(texture2D(tS,sc.xy)));
              acc += lit; }
            float g = 0.6, ct = dot(rd,keyL), ph = (1.0-g*g)/pow(1.0+g*g-2.0*g*ct,1.5)*0.08;
            add += sunC*sunK*acc*st*(0.2+min(ph,0.5))*haze*(1.0-0.5*smoothstep(60.0,400.0,z)); }` : ''}
          gl_FragColor = vec4(min(add,vec3(8.0)), ao); }`.replace('uniform sampler2D tD;', '#include <packing>\nuniform sampler2D tD;'),
        { tD: { value: this.main.depthTexture }, nf: { value: new THREE.Vector2() }, proj: { value: new THREE.Vector2() }, full: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, tC: { value: this.main.texture }, tS: { value: null }, tN: U.uNoise,
          keyL: { value: new THREE.Vector3(0, 1, 0) }, keyK: { value: 0 }, giK: { value: 0.5 }, volK: { value: 0 }, sunK: { value: 0 }, time: { value: 0 }, sunC: { value: new THREE.Vector3() }, camW: { value: new THREE.Matrix4() }, shM: { value: new THREE.Matrix4() },
          lp: { value: Array.from({ length: NL }, () => new THREE.Vector4()) }, lc: { value: Array.from({ length: NL }, () => new THREE.Vector3()) } });
      this.aoBlur = pass(`${LIN} uniform sampler2D t; uniform vec2 dir;
        void main(){ float z = lz(vUv), w = 0.0; vec4 s = vec4(0.0); for(int i=-3;i<=3;i++){ vec2 uv = vUv+dir*float(i); float k = exp(-abs(lz(uv)-z)*8.0/max(z*0.2,0.2))*(1.0-abs(float(i))*0.2)+1e-4; s += texture2D(t,uv)*k; w += k; } gl_FragColor = s/w; }`,
        { tD: { value: this.main.depthTexture }, nf: { value: new THREE.Vector2() }, t: { value: null }, dir: { value: new THREE.Vector2() } });
    }
    this.fin = pass(`${LIN} ${SAFE}
      uniform sampler2D t, tB, tA; uniform vec2 px; uniform float expo, bloom, sat, con, vig, grain, ca, time, streak, fade, flash, glitch, warp, night, hurt, speed, dof, focus, hasB, hasA, desat, ripple, ghost;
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
        float rad = length(cc*vec2(px.y/px.x,1.0));
        float ring = 0.0;
        if (ripple>0.0 && ripple<1.0){ float e = rad-ripple*1.3; ring = exp(-e*e*120.0)*(1.0-ripple); uv -= cc*ring*0.06; }
        if (night>0.0){ uv.y += (h(vec2(floor(time*12.0),1.0))-0.5)*0.0015*night; }
        vec3 c = fxaa(uv);
        if (ghost>0.0){ vec3 g = texture2D(t,uv+vec2(0.018*ghost*(1.0+sin(time*9.0)),0.004*ghost)).rgb + texture2D(t,uv-vec2(0.014*ghost,0.0)).rgb; c = mix(c, (c+g)/3.0*1.1, min(ghost,1.0)); }
        float k = ca + glitch*0.01 + speed*0.004;
        if (k>0.0){ vec2 o = cc*k*2.0; c.r = mix(c.r, texture2D(t,uv+o).r, 0.8); c.b = mix(c.b, texture2D(t,uv-o).b, 0.8); }
        ${q.lite ? '' : `
        if (speed>0.01){ vec3 s = c; for(int i=1;i<6;i++) s += texture2D(t,uv-cc*float(i)*0.012*speed).rgb; c = mix(c, s/6.0, smoothstep(0.1,0.5,length(cc))); }
        ${q.dof ? `if (dof>0.0){ float z = lz(uv); float coc = clamp((abs(z-focus)/focus-0.25)*0.8,0.0,1.0)*dof;
          if (coc>0.02){ vec3 s = c; float w = 1.0; float an = h(gl_FragCoord.xy)*6.28;
            for(int i=0;i<${q.dof};i++){ float f = (float(i)+0.5)/${q.dof}.0; an += 2.4; vec2 o = vec2(cos(an),sin(an))*sqrt(f)*coc*px*7.0*max(0.6,1.0/px.y/1080.0);
              float z2 = lz(uv+o); float ww = z2 < z-1.0 ? 0.2 : 1.0; s += min(texture2D(t,uv+o).rgb,vec3(12.0))*ww; w += ww; } c = s/w; } }` : ''}`}
        c = min(safe(c), vec3(60.0));
        if (hasA>0.5){ vec4 A = texture2D(tA,uv); float l0 = lum(c); c = c*mix(A.a, 1.0, smoothstep(1.0,4.0,l0)) + A.rgb; }
        if (hasB>0.5){ vec3 b = texture2D(tB,vUv).rgb; c += b*bloom;
          if (streak>0.0){ vec3 s = vec3(0.0); float j = h(gl_FragCoord.xy+17.0)-0.5; for(int i=-10;i<=10;i++){ float o = (float(i)+j)/11.0; s += min(max(texture2D(tB,vUv+vec2(o*0.08,0.0)).rgb-1.5,0.0),vec3(6.0))*(1.0-abs(o))*(1.0-abs(o)); } c += s*vec3(0.5,0.7,1.0)*streak*0.09; } }
        c *= expo;
        c = aces(c);
        c = c*gain + lift*(1.0-c);
        float l = lum(c); c = mix(vec3(l), c, sat*(1.0-desat));
        c = mix(c, c*tintC*1.6, tintK);
        if (night>0.0){ // the other timeline: silver film, keeping only the cold blue of its clues
          float e = night>0.999 ? 1.0 : 1.0-smoothstep(night*1.3-0.15, night*1.3, rad);
          float keep = smoothstep(0.08,0.3,c.b-c.r)*smoothstep(0.1,0.5,c.b);
          float g2 = lum(c); g2 = g2*g2*(3.0-2.0*g2)*0.6+g2*0.4;
          float fr = floor(time*14.0); float fl = 0.94+0.08*h(vec2(fr,7.0));
          float sc = step(0.9975,h(vec2(floor(uv.x*500.0),floor(time*6.0))))*0.05;
          vec3 film = vec3(g2)*vec3(0.92,0.97,1.06)*fl+0.012+sc+(h(floor(gl_FragCoord.xy*0.6)+fr)-0.5)*0.03;
          c = mix(c, mix(film, c*vec3(0.7,1.0,1.3), keep), e);
          if (night<0.999) c += vec3(0.4,0.7,1.0)*exp(-pow(abs(rad-night*1.3+0.07)*18.0,2.0))*0.5;
        }
        c += vec3(0.8,0.9,1.0)*ring*0.35;
        c = pow(max(c,0.0), vec3(1.0/2.2));
        c = clamp((c-0.5)*con+0.5, 0.0, 1.0);
        float v = (1.0-smoothstep(0.25,0.95,length(cc*vec2(1.0,0.85))));
        c *= mix(1.0-vig, 1.0, v);
        c = mix(c, vec3(0.6,0.02,0.02), hurt*(1.0-v)*0.9);
        c += flashC*flash;
        c += (h(gl_FragCoord.xy+fract(time*7.0)*100.0)-0.5)*grain;
        gl_FragColor = vec4(c*(1.0-fade), 1.0);
      }`, Object.fromEntries(Object.entries({ t: this.main.texture, tD: this.main.depthTexture, tB: null, tA: null, px: new THREE.Vector2(), nf: new THREE.Vector2(), expo: 1, bloom: 0.05, sat: 1, con: 1, vig: 0.3, grain: 0.02, ca: 0, time: 0, streak: 0, fade: 0, flash: 0, glitch: 0, warp: 0, night: 0, hurt: 0, speed: 0, dof: 0, focus: 5, hasB: 0, hasA: 0, desat: 0, tintK: 0, ripple: 0, ghost: 0,
      lift: new THREE.Vector3(), gain: new THREE.Vector3(1, 1, 1), flashC: new THREE.Vector3(1, 1, 1), tintC: new THREE.Vector3(1, 1, 1) }).map(([k, value]) => [k, { value }])));
  }
  setSize(w, h) {
    this.w = w; this.h = h; this.main.setSize(w, h);
    let mw = w, mh = h; for (const m of this.mips) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); m.setSize(mw, mh); }
    const dv = this.q.aoDiv || 2; if (this.aoT) for (const a of this.aoT) a.setSize(Math.max(2, Math.floor(w / dv)), Math.max(2, Math.floor(h / dv)));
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
    if (this.aoT && !fx.noAO) {
      const a = this.ao.uniforms, e = cam.projectionMatrix.elements, tw = 1 / this.aoT[0].width, th = 1 / this.aoT[0].height;
      a.nf.value.copy(u.nf.value); a.proj.value.set(1 / e[0], 1 / e[5]); a.px.value.set(tw, th); a.full.value.copy(u.px.value); a.time.value = time; a.camW.value.copy(cam.matrixWorld);
      this.draw(this.ao, this.aoT[0]);
      const b = this.aoBlur.uniforms; b.nf.value.copy(u.nf.value);
      b.t.value = this.aoT[0].texture; b.dir.value.set(tw, 0); this.draw(this.aoBlur, this.aoT[1]);
      b.t.value = this.aoT[1].texture; b.dir.value.set(0, th); this.draw(this.aoBlur, this.aoT[0]);
      u.tA.value = this.aoT[0].texture; u.hasA.value = 1;
    } else u.hasA.value = 0;
    u.expo.value = g.exposure * (fx.expo ?? 1); u.sat.value = g.sat; u.con.value = g.contrast; u.vig.value = Math.min(0.95, g.vig + (fx.vig || 0)); u.grain.value = g.grain; u.ca.value = g.ca; u.streak.value = g.streak;
    u.lift.value.fromArray(g.lift); u.gain.value.fromArray(g.gain); u.time.value = time;
    for (const k of ['fade', 'flash', 'glitch', 'warp', 'night', 'hurt', 'speed', 'desat', 'tintK', 'ripple', 'ghost']) u[k].value = fx[k] || 0;
    u.dof.value = this.q.dof ? fx.dof || 0 : 0; u.focus.value = fx.focus || 5;
    if (fx.flashC) u.flashC.value.fromArray(fx.flashC); if (fx.tintC) u.tintC.value.fromArray(fx.tintC);
    this.draw(this.fin, null);
  }
  dispose() { for (const t of [this.main, ...this.mips, ...(this.aoT || [])]) t.dispose(); for (const m of [this.down, this.up, this.ao, this.aoBlur, this.fin]) m?.dispose(); }
}
