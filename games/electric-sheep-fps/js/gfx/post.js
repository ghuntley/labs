// HDR film pipeline: ambient occlusion, contact shadows, volumetric light, bloom, depth of field, ACES tone mapping and grade.
import * as THREE from './three.js';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.0,1.0); }`;
const pass = (fs, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 vUv;\n${fs}`, uniforms, depthTest: false, depthWrite: false, ...o });
export const D0 = 0.05;
const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });

// One invalid pixel from a mobile GPU must not spread through the bloom into black blocks.
const SAFE = `vec3 safe(vec3 c){ uvec3 e = floatBitsToUint(c) & uvec3(0x7f800000u); return any(equal(e, uvec3(0x7f800000u))) ? vec3(0.0) : clamp(c, vec3(0.0), vec3(60.0)); }`;

export const GRADE = { exposure: 1, bloom: 0.06, sat: 1, contrast: 1, lift: [0, 0, 0], gain: [1, 1, 1], vig: 0.35, grain: 0.025, ca: 0.0015, streak: 0, rays: 0.5 };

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
    this.aoT = q.ao ? [rt(4, 4, { type: THREE.UnsignedByteType }), rt(4, 4, { type: THREE.UnsignedByteType })] : null;
    this.volT = q.vol ? rt(4, 4, { type }) : null; this.volScale = q.volScale || 0.25;
    this.down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; ${SAFE}
      void main(){ vec3 c = safe(texture2D(t,vUv).rgb)*4.0; c += safe(texture2D(t,vUv+px*vec2(-1,-1)).rgb)+safe(texture2D(t,vUv+px*vec2(1,-1)).rgb)+safe(texture2D(t,vUv+px*vec2(-1,1)).rgb)+safe(texture2D(t,vUv+px*vec2(1,1)).rgb); c/=8.0;
        if (first>0.5){ c = min(c, vec3(24.0)); float l = max(c.r,max(c.g,c.b)); c *= smoothstep(0.6,2.0,l)*0.85+0.15; }
        gl_FragColor = vec4(c,1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = pass(`uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 c = vec3(0.0); for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) c += texture2D(t,vUv+px*vec2(i,j)).rgb*float((2-abs(i))*(2-abs(j)));
        gl_FragColor = vec4(c/16.0,1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    // The nearest slice of the depth buffer belongs to the first-person hands.
    const LIN = `uniform sampler2D tD; uniform vec2 nf; float lz(vec2 uv){ float raw = texture2D(tD,uv).r; if (raw < ${D0 - 0.001}) return 0.0; float z = (raw-${D0})/${1 - D0}*2.0-1.0; return 2.0*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x)); }`;
    if (q.ao) {
      this.ao = pass(`${LIN} uniform vec2 proj; uniform vec2 px; uniform float nearCut; uniform vec4 sunV, lampV;
        vec3 vp(vec2 uv){ float z = lz(uv); return vec3((uv*2.0-1.0)*proj*z, -z); }
        void main(){ vec3 p = vp(vUv); if (-p.z > 80.0 || -p.z <= 0.0) { gl_FragColor = vec4(1.0); return; }
          vec3 r = vp(vUv+vec2(px.x,0.0))-p, l = p-vp(vUv-vec2(px.x,0.0)), u = vp(vUv+vec2(0.0,px.y))-p, d = p-vp(vUv-vec2(0.0,px.y));
          vec3 n = normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(d.z)?u:d));
          float a = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715))))*6.283;
          float R = 0.5, sr = min(R/(-p.z)/proj.y*0.5, 0.08), occ = 0.0;
          for (int i=0;i<${q.ao};i++){ float f = (float(i)+0.5)/${q.ao}.0; float an = a+float(i)*2.39996;
            vec2 o = vec2(cos(an),sin(an))*sqrt(f)*sr*vec2(proj.y/proj.x,1.0); vec3 q = vp(vUv+o); if (q.z >= 0.0) continue; vec3 v = q-p; float d2 = dot(v,v);
            occ += max(dot(v,n)-0.02-(-p.z)*0.002,0.0)/(d2+0.02)*max(1.0-d2/(R*R*2.0),0.0); }
          float ao = clamp(1.0-occ*0.75/${q.ao}.0, 0.35, 1.0), cs = 1.0;
          ${q.contact ? `// contact shadows: a short march toward the light catches what the shadow map misses
          vec3 ld = sunV.w > 0.0 ? sunV.xyz : normalize(lampV.xyz-p+vec3(0.0,0.5,0.0)); float lk = max(sunV.w, lampV.w);
          if (lk > 0.0 && -p.z < 25.0 && dot(n,ld) > 0.1) { float j = fract(a*0.159); vec3 o = p+n*0.02;
            for (int i=0;i<${q.contact};i++){ vec3 s = o+ld*((float(i)+j)/${q.contact}.0*0.35); vec2 uv = s.xy/(-s.z)/proj*0.5+0.5; float dz = -s.z-lz(uv);
              if (dz > 0.015 && dz < 0.25 && -s.z-dz > 0.0) { cs = 1.0-lk*(1.0-smoothstep(15.0,25.0,-p.z)); break; } } }` : ''}
          gl_FragColor = vec4(mix(ao,1.0,smoothstep(40.0,80.0,-p.z)),cs,0.0,1.0); }`,
        { sunV: { value: new THREE.Vector4() }, lampV: { value: new THREE.Vector4() }, nearCut: { value: 0 }, tD: { value: this.main.depthTexture }, nf: { value: new THREE.Vector2() }, proj: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() } });
      this.aoBlur = pass(`${LIN} uniform sampler2D t; uniform vec2 dir;
        void main(){ float z = lz(vUv), w = 0.0; vec2 s = vec2(0.0); for(int i=-3;i<=3;i++){ vec2 uv = vUv+dir*float(i); float k = exp(-abs(lz(uv)-z)*8.0/max(z*0.2,0.2))*(1.0-abs(float(i))*0.2); s += texture2D(t,uv).rg*k; w += k; } gl_FragColor = vec4(s/w,0.0,1.0); }`,
        { tD: { value: this.main.depthTexture }, nf: { value: new THREE.Vector2() }, t: { value: null }, dir: { value: new THREE.Vector2() } });
    }
    if (q.vol) this.vol = pass(`${LIN} ${SAFE} uniform sampler2D t, tS; uniform vec2 proj; uniform mat4 camW, shM; uniform vec4 sunV, sunS; uniform vec3 sunC; uniform float dens, time, hasS; uniform vec4 lp[4]; uniform vec3 lc[4];
      float h(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056,0.00583715)))); }
      void main(){ float z0 = lz(vUv); if (z0 <= 0.0) { gl_FragColor = vec4(0.0,0.0,0.0,1.0); return; } float z = min(z0, 60.0); vec3 ray = vec3((vUv*2.0-1.0)*proj, -1.0); float len = length(ray)*z; vec3 dv = normalize(ray);
        vec3 dw = mat3(camW)*dv, ow = camW[3].xyz; float j = h(gl_FragCoord.xy); vec3 acc = vec3(0.0);
        // sunlight scattered in the dust, shadowed by whatever stands in it
        if (sunC.r+sunC.g > 0.0) {
          float mu = dot(dv, sunV.xyz), g = 0.6, ph = (1.0-g*g)/pow(1.0+g*g-2.0*g*mu,1.5)*0.08+0.03;
          if (hasS > 0.5) { float L = min(len, 40.0), lit = 0.0;
            for (int i=0;i<${q.vol};i++){ float f = (float(i)+j)/${q.vol}.0; vec3 w = ow+dw*(f*f*L); vec4 sc = shM*vec4(w,1.0); sc.xyz /= sc.w;
              float inside = step(0.0,sc.x)*step(sc.x,1.0)*step(0.0,sc.y)*step(sc.y,1.0);
              vec4 pk = texture2D(tS, sc.xy); float sd = dot(pk, vec4(vec3(1.0,1.0/256.0,1.0/65536.0)*(255.0/256.0),1.0/16777216.0));
              lit += mix(1.0, step(sc.z-0.002, sd), inside)*max(2.0*f,0.02); }
            acc += sunC*ph*(lit/${q.vol}.0)*L*dens; }
          else acc += sunC*ph*min(len,40.0)*dens*0.6;
          // shafts fanning out from the sun past rooftops
          if (sunS.z > 0.0) { vec2 d = (sunS.xy-vUv)/${q.vol}.0; vec2 uv = vUv+d*j; float s = 0.0, wgt = 1.0;
            for (int i=0;i<${q.vol};i++){ uv += d*0.8; s += step(400.0, lz(uv))*wgt; wgt *= 0.93; }
            float fall = exp(-length((vUv-sunS.xy)*vec2(1.6,1.0))*2.5); acc += sunC*(s/${q.vol}.0)*fall*sunS.z*0.12; }
        }
        // halos of lit air around the nearest lamps
        for (int i=0;i<4;i++){ if (lp[i].w <= 0.0) continue; vec3 L = lp[i].xyz; float b = dot(L,dv), c = max(dot(L,L)-b*b,0.05), s = sqrt(c);
          float I = (atan((len-b)/s)-atan(-b/s))/s; acc += lc[i]*I*exp(-c/(lp[i].w*lp[i].w))*dens*6.0; }
        gl_FragColor = vec4(min(acc,vec3(4.0)),1.0); }`,
      { tD: { value: this.main.depthTexture }, nf: { value: new THREE.Vector2() }, t: { value: this.main.texture }, tS: { value: null }, proj: { value: new THREE.Vector2() }, camW: { value: new THREE.Matrix4() }, shM: { value: new THREE.Matrix4() },
        sunV: { value: new THREE.Vector4() }, sunS: { value: new THREE.Vector4() }, sunC: { value: new THREE.Vector3() }, dens: { value: 0.01 }, time: { value: 0 }, hasS: { value: 0 },
        lp: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, lc: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } });
    this.fin = pass(`${LIN} ${SAFE}
      uniform sampler2D t, tB, tA, tV; uniform float volK, nearCut; uniform vec2 px; uniform float expo, bloom, sat, con, vig, grain, ca, time, streak, fade, flash, glitch, warp, night, hurt, speed, dof, focus, hasB, hasA, desat;
      uniform vec3 lift, gain, flashC, tintC; uniform float tintK;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 aces(vec3 x){ x = mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777)*x;
        x = (x*(x+0.0245786)-0.000090537)/(x*(0.983729*x+0.4329510)+0.238081);
        return clamp(mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602)*x,0.0,1.0); }
      float lum(vec3 c){ return dot(c,vec3(0.299,0.587,0.114)); }
      vec3 px_(vec2 uv){ return safe(texture2D(t,uv).rgb); }
      vec3 fxaa(vec2 uv){
        vec3 m = px_(uv);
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
        if (k>0.0){ vec2 o = cc*k*2.0; c.r = mix(c.r, px_(uv+o).r, 0.8); c.b = mix(c.b, px_(uv-o).b, 0.8); }
        ${q.lite ? '' : `
        if (speed>0.01){ vec3 s = c; for(int i=1;i<6;i++) s += px_(uv-cc*float(i)*0.012*speed).rgb; c = mix(c, s/6.0, smoothstep(0.1,0.5,length(cc))); }
        if (dof>0.0){ float z = lz(uv); float rel = (z-focus)/max(focus,0.5); float coc = z <= 0.0 ? 0.0 : (rel > 0.0 ? clamp((rel-0.3)*0.7,0.0,1.0) : clamp((-rel-0.35)*1.6,0.0,1.0)*0.8)*dof;
          if (coc>0.02){ vec3 s = c; float w = 1.0; float an = h(gl_FragCoord.xy)*6.28;
            for(int i=0;i<${q.dofN || 12};i++){ float f = (float(i)+0.5)/${q.dofN || 12}.0; an += 2.4; vec2 o = vec2(cos(an),sin(an))*sqrt(f)*coc*px*7.0*(1.0/px.y/1080.0);
              float z2 = lz(uv+o); float ww = z2 <= 0.0 ? 0.0 : z2 < z-max(0.5,z*0.15) ? 0.15 : 1.0; s += min(px_(uv+o),vec3(12.0))*ww; w += ww; } c = s/w; } }`}
        c = min(c, vec3(60.0));
        if (hasA>0.5 && lz(uv) > 0.0){ vec2 ao = texture2D(tA,uv).rg; c *= mix(ao.r*ao.g, 1.0, smoothstep(1.0,4.0,lum(c))); }
        if (volK>0.0 && lz(uv) > 0.0){ vec2 o = px*3.0; c += (texture2D(tV,uv+o).rgb+texture2D(tV,uv-o).rgb+texture2D(tV,uv+vec2(o.x,-o.y)).rgb+texture2D(tV,uv+vec2(-o.x,o.y)).rgb)*0.25*volK; }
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
      }`, Object.fromEntries(Object.entries({ t: this.main.texture, tD: this.main.depthTexture, tB: null, tA: null, tV: null, volK: 0, nearCut: 0, px: new THREE.Vector2(), nf: new THREE.Vector2(), expo: 1, bloom: 0.05, sat: 1, con: 1, vig: 0.3, grain: 0.02, ca: 0, time: 0, streak: 0, fade: 0, flash: 0, glitch: 0, warp: 0, night: 0, hurt: 0, speed: 0, dof: 0, focus: 5, hasB: 0, hasA: 0, desat: 0, tintK: 0,
      lift: new THREE.Vector3(), gain: new THREE.Vector3(1, 1, 1), flashC: new THREE.Vector3(1, 1, 1), tintC: new THREE.Vector3(1, 1, 1) }).map(([k, value]) => [k, { value }])));
  }
  setSize(w, h) {
    this.w = w; this.h = h; this.main.setSize(w, h);
    let mw = w, mh = h; for (const m of this.mips) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); m.setSize(mw, mh); }
    if (this.aoT) for (const a of this.aoT) a.setSize(w >> 1, h >> 1);
    if (this.volT) this.volT.setSize(Math.max(2, Math.round(w * this.volScale)), Math.max(2, Math.round(h * this.volScale)));
  }
  draw(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(cam, g, fx, time, L = null) {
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
      const a = this.ao.uniforms, e = cam.projectionMatrix.elements;
      a.nf.value.copy(u.nf.value); a.nearCut.value = fx.aoCut || 0; if (L) { a.sunV.value.copy(L.sunV); a.lampV.value.copy(L.lampV); } else a.sunV.value.w = a.lampV.value.w = 0; a.proj.value.set(1 / e[0], 1 / e[5]); a.px.value.set(2 / this.w, 2 / this.h);
      this.draw(this.ao, this.aoT[0]);
      const b = this.aoBlur.uniforms; b.nf.value.copy(u.nf.value);
      b.t.value = this.aoT[0].texture; b.dir.value.set(2 / this.w, 0); this.draw(this.aoBlur, this.aoT[1]);
      b.t.value = this.aoT[1].texture; b.dir.value.set(0, 2 / this.h); this.draw(this.aoBlur, this.aoT[0]);
      u.tA.value = this.aoT[0].texture; u.hasA.value = 1;
    } else u.hasA.value = 0;
    u.volK.value = 0; u.nearCut.value = fx.aoCut || 0;
    if (this.volT && L && L.dens > 0) {
      const v = this.vol.uniforms, e = cam.projectionMatrix.elements;
      v.nf.value.copy(u.nf.value); v.proj.value.set(1 / e[0], 1 / e[5]); v.camW.value.copy(cam.matrixWorld); v.sunV.value.copy(L.sunV); v.sunS.value.copy(L.sunS); v.sunC.value.copy(L.sunC); v.dens.value = L.dens;
      v.hasS.value = L.shadow ? 1 : 0; v.tS.value = L.shadow || null; if (L.shadow) v.shM.value.copy(L.shM);
      for (let i = 0; i < 4; i++) { const l = L.lamps[i]; if (l) { v.lp.value[i].set(l.x, l.y, l.z, l.r); v.lc.value[i].set(l.c[0] * l.k, l.c[1] * l.k, l.c[2] * l.k); } else v.lp.value[i].w = 0; }
      this.draw(this.vol, this.volT); u.tV.value = this.volT.texture; u.volK.value = g.rays;
    }
    u.expo.value = g.exposure * (fx.expo ?? 1); u.sat.value = g.sat; u.con.value = g.contrast; u.vig.value = g.vig; u.grain.value = g.grain; u.ca.value = g.ca; u.streak.value = g.streak;
    u.lift.value.fromArray(g.lift); u.gain.value.fromArray(g.gain); u.time.value = time;
    for (const k of ['fade', 'flash', 'glitch', 'warp', 'night', 'hurt', 'speed', 'desat', 'tintK']) u[k].value = fx[k] || 0;
    u.dof.value = this.q.dof ? fx.dof || 0 : 0; u.focus.value = fx.focus || 5;
    if (fx.flashC) u.flashC.value.fromArray(fx.flashC); if (fx.tintC) u.tintC.value.fromArray(fx.tintC);
    this.draw(this.fin, null);
  }
  dispose() { for (const t of [this.main, this.volT, ...this.mips, ...(this.aoT || [])]) t?.dispose(); for (const m of [this.down, this.up, this.ao, this.aoBlur, this.vol, this.fin]) m?.dispose(); }
}
