// HDR frame, ink edges from depth, bloom, speed blur and the final grade.
import { THREE } from './kit.js';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

function pass(fs, uniforms, defines = {}) {
  return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 vUv;\n${fs}`, uniforms, defines, depthTest: false, depthWrite: false });
}

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const opt = { type: this.type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.opt = opt;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: true, samples: q.msaa || 0 });
    if (q.edges) { this.rt.depthTexture = new THREE.DepthTexture(4, 4); this.rt.depthTexture.type = THREE.UnsignedIntType; }
    this.mips = [];
    for (let i = 0; i < (q.bloom || 0); i++) this.mips.push(new THREE.WebGLRenderTarget(4, 4, opt));

    this.down = pass(`uniform sampler2D tSrc; uniform vec2 px; uniform float pre;
      void main(){ vec3 c = texture2D(tSrc, vUv).rgb*4.;
        c += texture2D(tSrc, vUv+px*vec2(-1,-1)).rgb + texture2D(tSrc, vUv+px*vec2(1,-1)).rgb + texture2D(tSrc, vUv+px*vec2(-1,1)).rgb + texture2D(tSrc, vUv+px*vec2(1,1)).rgb;
        c /= 8.; c = min(c, vec3(40.));
        if (pre > 0.) { float b = max(c.r, max(c.g, c.b)); float k = clamp(b-.7, 0., .6); k = k*k/.9; c *= max(k, b-1.)/max(b, 1e-4); }
        gl_FragColor = vec4(c, 1.); }`, { tSrc: { value: null }, px: { value: new THREE.Vector2() }, pre: { value: 0 } });
    this.up = pass(`uniform sampler2D tSrc; uniform vec2 px;
      void main(){ vec3 c = vec3(0);
        c += texture2D(tSrc, vUv+px*vec2(-2,0)).rgb + texture2D(tSrc, vUv+px*vec2(2,0)).rgb + texture2D(tSrc, vUv+px*vec2(0,-2)).rgb + texture2D(tSrc, vUv+px*vec2(0,2)).rgb;
        c += 2.*(texture2D(tSrc, vUv+px*vec2(-1,-1)).rgb + texture2D(tSrc, vUv+px*vec2(1,-1)).rgb + texture2D(tSrc, vUv+px*vec2(-1,1)).rgb + texture2D(tSrc, vUv+px*vec2(1,1)).rgb);
        gl_FragColor = vec4(c/12., 1.); }`, { tSrc: { value: null }, px: { value: new THREE.Vector2() } });
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;

    const U = v => ({ value: v });
    this.u = {
      tSrc: U(this.rt.texture), tBloom: U(this.mips[0]?.texture || null), tDepth: U(this.rt.depthTexture || null),
      px: U(new THREE.Vector2()), nf: U(new THREE.Vector2(0.3, 3000)), uTime: U(0),
      uBlur: U(0), uCenter: U(new THREE.Vector2(0.5, 0.55)), uCA: U(0), uBloom: U(0.5), uExposure: U(1),
      uFlash: U(new THREE.Vector4()), uFade: U(0), uEdge: U(new THREE.Vector4()), uVig: U(0.5),
      uShadow: U(new THREE.Vector3()), uHigh: U(new THREE.Vector3(1, 1, 1)), uSat: U(1), uVhs: U(0), uGrain: U(0.03),
      uInk: U(new THREE.Vector3(0, 0, 0.004)), uWarp: U(0), uHurt: U(0), uSiren: U(new THREE.Vector2()), uStreak: U(0), uStreakCol: U(new THREE.Vector3(1, 0.2, 0.2)),
    };
    const defs = {};
    if (q.edges) defs.EDGES = 1;
    if (q.bloom) defs.BLOOM = 1;
    defs.TAPS = q.taps || 1;
    this.final = pass(`
      uniform sampler2D tSrc, tBloom, tDepth; uniform vec2 px, nf, uCenter, uSiren;
      uniform float uTime, uBlur, uCA, uBloom, uExposure, uFade, uVig, uSat, uVhs, uGrain, uWarp, uHurt, uStreak;
      uniform vec4 uFlash, uEdge; uniform vec3 uShadow, uHigh, uInk, uStreakCol;
      float h(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
      float lin(vec2 uv){ float z = texture2D(tDepth, uv).x*2.-1.; return 2.*nf.x*nf.y/(nf.y+nf.x - z*(nf.y-nf.x)); }
      vec3 tone(vec3 x){ // ACES fit
        x *= uExposure; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
      void main(){
        vec2 uv = vUv;
        vec2 dc = uv - uCenter; float asp = px.y/px.x;
        vec2 da = dc*vec2(asp,1.); float r = length(da);
        if (uWarp > 0.) uv += dc * sin(r*18.-uTime*9.)*.012*uWarp;
        if (uVhs > 0.) { float l = floor(uv.y*240.); float j = h(vec2(l, floor(uTime*24.))); uv.x += (j-.5)*.002*uVhs + step(.985, h(vec2(floor(uv.y*30.), floor(uTime*8.))))*.01*uVhs; }
        vec3 c;
        float ca = uCA + uVhs*.004;
        #if TAPS > 1
        float bl = uBlur*smoothstep(.18,.75,r);
        if (bl > .001) {
          c = vec3(0); float jit = h(gl_FragCoord.xy+fract(uTime)*91.);
          for (int i=0;i<TAPS;i++){ float t=(float(i)+jit)/float(TAPS); vec2 o = dc*bl*t*.12;
            c.r += texture2D(tSrc, uv-o*(1.+ca*20.)).r; c.g += texture2D(tSrc, uv-o).g; c.b += texture2D(tSrc, uv-o*(1.-ca*20.)).b; }
          c /= float(TAPS);
        } else
        #endif
        if (ca > .0001) { vec2 o = dc*ca*(.3+r*2.) + vec2(uVhs*.003,0.); c = vec3(texture2D(tSrc, uv+o).r, texture2D(tSrc, uv).g, texture2D(tSrc, uv-o).b); }
        else c = texture2D(tSrc, uv).rgb;
        #ifdef EDGES
        { float w = max(1., 1./px.y/900.);
          vec2 e = px*w; float d0 = lin(uv);
          float a = lin(uv+vec2(e.x,0.)), b = lin(uv-vec2(e.x,0.)), f = lin(uv+vec2(0.,e.y)), g = lin(uv-vec2(0.,e.y));
          float lap = (abs(a+b-2.*d0) + abs(f+g-2.*d0))/d0;
          float edge = smoothstep(.06, .16, lap) * (1.-smoothstep(60., 260., d0));
          float bright = max(c.r,max(c.g,c.b));
          c = mix(c, uInk, edge*.85*(1.-smoothstep(1.,3.,bright))); }
        #endif
        #ifdef BLOOM
        c += texture2D(tBloom, uv).rgb*uBloom;
        #endif
        if (uStreak > 0.) {
          float an = atan(da.y, da.x)*70.; float s = floor(an);
          float rnd = h(vec2(s, 3.1)); float ph = r*.9 - uTime*(1.5+rnd*2.5) + rnd*7.;
          float sp = fract(ph); float on = step(.55, h(vec2(s, floor(ph))));
          float wd = .12+.3*h(vec2(s,9.));
          float line = on * step(.7, rnd) * smoothstep(0.,.25,sp)*smoothstep(.45,.25,sp) * smoothstep(wd,0.,abs(fract(an)-.5));
          c += uStreakCol*line*uStreak*smoothstep(.45,1.,r);
        }
        c = tone(c);
        float l = dot(c, vec3(.299,.587,.114));
        c = mix(vec3(l), c, uSat);
        c = c*mix(vec3(1), uHigh, smoothstep(.3,1.,l)) + uShadow*(1.-smoothstep(0.,.4,l));
        vec2 vq = vUv-.5; float vg = length(vq*vec2(1.,.85));
        c *= 1. - uVig*smoothstep(.35,.95,vg);
        float rim = smoothstep(.3,.85,vg);
        c += uEdge.rgb*uEdge.a*rim;
        c += vec3(1.,.05,.08)*uSiren.x*rim*smoothstep(.2,-.5,vq.x)*.5 + vec3(.1,.3,1.)*uSiren.y*rim*smoothstep(-.2,.5,vq.x)*.5;
        c = mix(c, vec3(.5,0.,.02)*(l+.3), uHurt*rim);
        c += uFlash.rgb*uFlash.a;
        if (uVhs > 0.) { c *= 1.-.18*uVhs*(.5+.5*sin(vUv.y*900.)); c = mix(c, c*vec3(.9,1.,1.1)+.02, uVhs*.6); }
        c = pow(max(c,0.), vec3(1./2.2));
        c += (h(gl_FragCoord.xy+fract(uTime*7.)*100.)-.5)*(uGrain+uVhs*.08);
        c *= 1.-uFade;
        gl_FragColor = vec4(c, 1.);
      }`, this.u, defs);
  }
  setSize(w, h) {
    this.w = w; this.h = h;
    this.rt.setSize(w, h);
    let mw = w, mh = h;
    for (const m of this.mips) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); m.setSize(mw, mh); }
    this.u.px.value.set(1 / w, 1 / h);
  }
  draw(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, camera) {
    const r = this.r;
    r.setRenderTarget(this.rt); r.render(scene, camera);
    if (this.mips.length) {
      let src = this.rt;
      this.mips.forEach((m, i) => { this.down.uniforms.tSrc.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.pre.value = i ? 0 : 1; this.draw(this.down, m); src = m; });
      const ac = r.autoClear; r.autoClear = false;
      for (let i = this.mips.length - 1; i > 0; i--) { const s = this.mips[i]; this.up.uniforms.tSrc.value = s.texture; this.up.uniforms.px.value.set(1 / s.width, 1 / s.height); this.draw(this.up, this.mips[i - 1]); }
      r.autoClear = ac;
    }
    this.u.nf.value.set(camera.near, camera.far);
    this.draw(this.final, null);
  }
  dispose() { this.rt.dispose(); this.mips.forEach(m => m.dispose()); }
}
