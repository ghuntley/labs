// HDR bloom, filmic grade and vignette.
import * as THREE from 'three';

const VS = `varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export class Post {
  constructor(renderer, q) {
    this.r = renderer;
    const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type, samples: q.msaa, depthBuffer: true });
    this.mips = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false }));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    // Each tap is sanitised so one stray NaN or Inf pixel cannot bloom across the frame.
    this.down = mk(`uniform sampler2D t; uniform vec2 px; uniform float th; varying vec2 vU;
      float ok(float x){ return x>=0. ? (x<30. ? x : 30.) : 0.; }
      vec3 tap(vec2 o){ vec3 c=texture2D(t,vU+px*o).rgb; return vec3(ok(c.r),ok(c.g),ok(c.b)); }
      void main(){ vec3 c=tap(vec2(0.))*.5; c+=(tap(vec2(1,1))+tap(vec2(-1,1))+tap(vec2(1,-1))+tap(vec2(-1,-1)))*.125;
      if(th>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(th,th*2.2,l); } gl_FragColor=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.up = mk(`uniform sampler2D t; uniform vec2 px; varying vec2 vU;
      void main(){ vec3 c=vec3(0.); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ float w=(i==0?2.:1.)*(j==0?2.:1.); c+=texture2D(t,vU+px*vec2(i,j)).rgb*w; } gl_FragColor=vec4(c/16.,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.u = { t: { value: this.scene.texture }, b: { value: this.mips[0].texture }, bloom: { value: 0.32 }, expo: { value: 1.1 }, hurt: { value: 0 }, desat: { value: 0 }, fade: { value: 0 },
      lift: { value: new THREE.Color(0.02, 0.0, 0.03) }, gain: { value: new THREE.Color(1, 1, 1) }, vig: { value: 0.5 }, time: { value: 0 }, pulse: { value: new THREE.Vector4() }, aspect: { value: 1.7 } };
    this.fin = mk(`uniform sampler2D t,b; uniform float bloom,expo,hurt,desat,fade,vig,time,aspect; uniform vec3 lift,gain; uniform vec4 pulse; varying vec2 vU;
      float ok(float x){ return x>=0. ? (x<1000. ? x : 1000.) : 0.; }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 q=vU-.5; float r=length(q*vec2(aspect,1.))/ (aspect*.62);
        vec3 c=texture2D(t,vU).rgb; c=vec3(ok(c.r),ok(c.g),ok(c.b)); c+=texture2D(b,vU).rgb*bloom;
        c*=expo*gain; c=aces(c);
        float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,1.05-desat); c+=lift*(1.-l);
        c*=1.-vig*smoothstep(.45,1.25,r);
        float e=smoothstep(.5,1.2,r);
        c=mix(c,vec3(.55,0.,.04),clamp(hurt*e,0.,.85)); c+=pulse.rgb*pulse.a*e;
        c=pow(max(c,0.),vec3(1./2.2));
        c+=(fract(sin(dot(gl_FragCoord.xy+time,vec2(12.9898,78.233)))*43758.5453)-.5)/128.;
        gl_FragColor=vec4(c*(1.-fade),1.); }`, this.u);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fin); this.quad.frustumCulled = false;
    this.th = hdr ? 1.3 : 0.85;
  }
  size(w, h) {
    this.scene.setSize(w, h); this.u.aspect.value = w / h;
    this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.quad, this.cam); }
  render(scene, cam) {
    const r = this.r;
    r.setRenderTarget(this.scene); r.render(scene, cam);
    let src = this.scene;
    this.mips.forEach((m, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.th.value = i ? 0 : this.th; this.pass(this.down, m); src = m; });
    r.autoClear = false;
    for (let i = this.mips.length - 1; i > 0; i--) { const s = this.mips[i]; this.up.uniforms.t.value = s.texture; this.up.uniforms.px.value.set(1 / s.width, 1 / s.height); this.pass(this.up, this.mips[i - 1]); }
    r.autoClear = true;
    this.pass(this.fin, null);
  }
  dispose() { this.scene.dispose(); this.mips.forEach((m) => m.dispose()); }
}
