// HDR scene target, bloom chain, then tone map, grade and vignette.
import * as THREE from 'three';

const vs = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Post {
  constructor(r, quality) {
    this.r = r; this.q = quality;
    const hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type, samples: quality > 1 ? 4 : 0 });
    this.mips = Array.from({ length: quality > 1 ? 5 : quality ? 4 : 0 }, () => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false }));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    const mk = (fs, u, add) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...(add ? { blending: THREE.AdditiveBlending, transparent: true } : {}) });
    this.down = mk(`uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vU;
      vec3 s(vec2 o){ return min(texture2D(t,vU+o*px).rgb, vec3(24.)); }
      void main(){ vec3 c=s(vec2(0))*.4+(s(vec2(1,1))+s(vec2(-1,1))+s(vec2(1,-1))+s(vec2(-1,-1)))*.15;
        if(first>.5){ float l=max(c.r,max(c.g,c.b)); float k=clamp((l-1.)/1.5,0.,1.); c*=k*k*(3.-2.*k)*.6+max(l-2.,0.)/max(l,.001)*.6; }
        gl_FragColor=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = mk(`uniform sampler2D t; uniform vec2 px; varying vec2 vU;
      void main(){ vec3 c=vec3(0); c+=texture2D(t,vU+px*vec2(1,0)).rgb+texture2D(t,vU+px*vec2(-1,0)).rgb+texture2D(t,vU+px*vec2(0,1)).rgb+texture2D(t,vU+px*vec2(0,-1)).rgb;
        c*=2.; c+=texture2D(t,vU+px).rgb+texture2D(t,vU-px).rgb+texture2D(t,vU+px*vec2(1,-1)).rgb+texture2D(t,vU+px*vec2(-1,1)).rgb; gl_FragColor=vec4(c/12.,1.); }`,
    { t: { value: null }, px: { value: new THREE.Vector2() } }, true);
    this.fin = mk(`uniform sampler2D t,b; uniform float bloom,expo,hurt,flash,fade,aberr,sat,time,boost; uniform vec3 flashC,boostC; varying vec2 vU;
      vec3 tm(vec3 x){ // gentle filmic shoulder that keeps saturated toy colours
        float l=max(x.r,max(x.g,x.b)); vec3 a=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
        vec3 n=x/(1.+max(l-0.8,0.)*.6); n=mix(n,vec3(1.),smoothstep(2.,8.,l)*.5); return mix(a,clamp(n,0.,1.),.35); }
      void main(){ vec2 d=vU-.5; float r2=dot(d,d); vec3 c;
        if(aberr>.001){ vec2 o=d*aberr*.02; c=vec3(texture2D(t,vU+o).r,texture2D(t,vU).g,texture2D(t,vU-o).b);} else c=texture2D(t,vU).rgb;
        c+=texture2D(b,vU).rgb*bloom; c*=expo;
        float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,sat),0.);
        c=tm(c);
        c*=1.-.38*smoothstep(.12,.75,r2*1.3);
        float edge=smoothstep(.1,.5,r2);
        c=mix(c,vec3(.9,.05,.12),hurt*edge*.75);
        c+=boostC*boost*edge*.5;
        c+=flashC*flash;
        c*=1.-fade;
        c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
        gl_FragColor=vec4(c,1.); }`, {
      t: { value: this.rt.texture }, b: { value: this.mips[0]?.texture || null }, bloom: { value: this.mips.length ? 0.5 : 0 }, expo: { value: 1 }, hurt: { value: 0 }, flash: { value: 0 }, fade: { value: 0 },
      aberr: { value: 0 }, sat: { value: 1.12 }, time: { value: 0 }, boost: { value: 0 }, flashC: { value: new THREE.Color(1, 1, 1) }, boostC: { value: new THREE.Color(1, 0.8, 0.3) },
    });
    this.u = this.fin.uniforms;
  }
  setSize(w, h) { this.rt.setSize(w, h); this.mips.forEach((m, i) => m.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)))); }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.quad, this.cam); }
  render(scene, cam) {
    const r = this.r; r.setRenderTarget(this.rt); r.render(scene, cam);
    let src = this.rt;
    this.mips.forEach((m, i) => { const u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i ? 0 : 1; this.pass(m, m); src = m; });
    r.autoClear = false;
    for (let i = this.mips.length - 1; i > 0; i--) { const s = this.mips[i]; this.up.uniforms.t.value = s.texture; this.up.uniforms.px.value.set(1 / s.width, 1 / s.height); this.pass(this.up, this.mips[i - 1]); }
    r.autoClear = true;
    this.pass(this.fin, null);
  }
}
