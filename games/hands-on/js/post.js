import * as THREE from '../../skyspine/vendor/three.module.min.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

/** HDR scene -> bloom -> tone map, grade, vignette. */
export class Post {
  constructor(renderer, { samples = 4, levels = 5 } = {}) {
    this.r = renderer; this.levels = levels;
    const ext = renderer.extensions;
    const type = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.hdr = new THREE.WebGLRenderTarget(4, 4, { type, samples, depthBuffer: true });
    this.mips = Array.from({ length: levels }, () => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false }));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const mk = (fs, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv; uniform sampler2D tex; uniform vec2 px;\n' + fs, uniforms: { tex: { value: null }, px: { value: new THREE.Vector2() }, ...uniforms }, depthTest: false, depthWrite: false, ...extra });
    this.down = mk(`uniform float first;
      vec3 s(vec2 o){ vec3 c = texture2D(tex, vUv + o*px).rgb; return min(c, vec3(30.)); }
      void main(){
        vec3 c = s(vec2(0.))*4. + s(vec2(-1.,-1.)) + s(vec2(1.,-1.)) + s(vec2(-1.,1.)) + s(vec2(1.,1.));
        c /= 8.;
        if (first > .5) { float l = max(c.r, max(c.g, c.b)); float k = clamp(l - 1.1, 0., 1.); k = k*k*.5; c *= max(k, l - 1.6) / max(l, 1e-4); }
        gl_FragColor = vec4(c, 1.);
      }`, { first: { value: 0 } });
    this.up = mk(`void main(){
        vec3 c = vec3(0.);
        c += texture2D(tex, vUv + vec2(-1.,0.)*px).rgb*2.; c += texture2D(tex, vUv + vec2(1.,0.)*px).rgb*2.;
        c += texture2D(tex, vUv + vec2(0.,-1.)*px).rgb*2.; c += texture2D(tex, vUv + vec2(0.,1.)*px).rgb*2.;
        c += texture2D(tex, vUv + vec2(-.7,-.7)*px).rgb; c += texture2D(tex, vUv + vec2(.7,-.7)*px).rgb;
        c += texture2D(tex, vUv + vec2(-.7,.7)*px).rgb; c += texture2D(tex, vUv + vec2(.7,.7)*px).rgb;
        gl_FragColor = vec4(c/12., 1.);
      }`, {}, { blending: THREE.AdditiveBlending, transparent: true });
    this.final = mk(`uniform sampler2D bloom; uniform float bloomK, exposure, vignette, time, fade, sat, slow, flash; uniform vec3 flashC; uniform vec2 res;
      vec3 aces(vec3 x){ // ACES fitted (Narkowicz) with a gentle toe
        x *= 0.8; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        vec2 d = vUv - .5; float r2 = dot(d, d);
        vec3 c = texture2D(tex, vUv).rgb;
        if (slow > .001) { vec2 o = d*r2*.02*slow; c.r = texture2D(tex, vUv+o).r; c.b = texture2D(tex, vUv-o).b; }
        c += texture2D(bloom, vUv).rgb * bloomK;
        c *= exposure;
        c = aces(c);
        float l = dot(c, vec3(.2126,.7152,.0722));
        c = mix(vec3(l), c, sat);
        // split tone: cool shadows, warm highlights
        c += vec3(-.004,.004,.014)*(1.-l)*(1.-l) + vec3(.012,.004,-.01)*l;
        c = mix(c, c*vec3(.92,1.,1.1), slow*.6);
        c *= 1. - vignette*smoothstep(.1, .75, r2*1.6) ;
        c *= 1. - slow*.35*smoothstep(.08,.5,r2);
        c += flashC*flash;
        c = pow(max(c, 0.), vec3(1./2.2));
        c += (hash(vUv*res + fract(time)*91.) - .5) * (2.5/255.);
        gl_FragColor = vec4(c*fade, 1.);
      }`, { bloom: { value: null }, bloomK: { value: 0.22 }, exposure: { value: 1 }, vignette: { value: 0.45 }, time: { value: 0 }, fade: { value: 1 }, sat: { value: 0.98 }, slow: { value: 0 }, flash: { value: 0 }, flashC: { value: new THREE.Color(1, 0.9, 0.8) }, res: { value: new THREE.Vector2() } });
    this.u = this.final.uniforms;
  }
  setSize(w, h) {
    this.hdr.setSize(w, h); this.u.res.value.set(w, h);
    let mw = w >> 1, mh = h >> 1;
    for (const m of this.mips) { m.setSize(Math.max(1, mw), Math.max(1, mh)); mw >>= 1; mh >>= 1; }
  }
  pass(mat, src, dst) {
    this.quad.material = mat; mat.uniforms.tex.value = src.texture; mat.uniforms.px.value.set(1 / src.width, 1 / src.height);
    this.r.setRenderTarget(dst); this.r.render(this.scene, this.cam);
  }
  render(scene, camera) {
    const r = this.r;
    r.setRenderTarget(this.hdr); r.clear(); r.render(scene, camera);
    let src = this.hdr;
    this.mips.forEach((m, i) => { this.down.uniforms.first.value = i ? 0 : 1; this.pass(this.down, src, m); src = m; });
    const ac = r.autoClear; r.autoClear = false;
    for (let i = this.levels - 1; i > 0; i--) this.pass(this.up, this.mips[i], this.mips[i - 1]);
    r.autoClear = ac;
    this.u.bloom.value = this.mips[0].texture;
    this.pass(this.final, this.hdr, null);
  }
  dispose() { this.hdr.dispose(); this.mips.forEach(m => m.dispose()); }
}
