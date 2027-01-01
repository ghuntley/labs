// Minimal HDR pipeline: MSAA scene target, dual-filter bloom, grade + ACES.
import * as THREE from 'three';

const vs = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }';

export class Post {
  constructor(renderer) {
    this.r = renderer;
    const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type, samples: 4 });
    this.mips = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false }));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g);
    this.quad.frustumCulled = false;
    const sm = (fs, u, extra = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...extra });
    this.down = sm(`uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vU;
      vec3 s(vec2 o){ vec3 c=texture2D(t,vU+o*px).rgb; return clamp(c, vec3(0.), vec3(30.)); }
      void main(){ vec3 c=s(vec2(0))*.5+(s(vec2(1,1))+s(vec2(-1,1))+s(vec2(1,-1))+s(vec2(-1,-1)))*.125;
        if(first>.5){ float l=max(c.r,max(c.g,c.b)); float k=clamp(l-.9,0.,.6); k=k*k/.6*.5; c*=max(k,l-1.2)/max(l,1e-4); }
        gl_FragColor=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = sm(`uniform sampler2D t; uniform vec2 px; varying vec2 vU;
      void main(){ vec3 c=vec3(0); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ float w=float((2-abs(i))*(2-abs(j))); c+=texture2D(t,vU+vec2(i,j)*px).rgb*w; }
        gl_FragColor=vec4(c/16.,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.final = sm(`uniform sampler2D t, b; uniform float bloom, exposure, fade, vign, sat; uniform vec3 fadeCol; uniform vec3 tint; varying vec2 vU;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec3 c=texture2D(t,vU).rgb + texture2D(b,vU).rgb*bloom;
        c*=exposure*tint;
        float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,sat),0.);
        c=aces(c);
        vec2 q=vU-.5; c*=1.-vign*smoothstep(.25,.85,length(q*vec2(1.,.85)));
        c=mix(c,fadeCol,fade);
        c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
        gl_FragColor=vec4(c,1.); }`, {
      t: { value: this.scene.texture }, b: { value: this.mips[0].texture }, bloom: { value: 0.16 }, exposure: { value: 0.92 },
      fade: { value: 0 }, vign: { value: 0.35 }, sat: { value: 1.05 }, fadeCol: { value: new THREE.Color(0, 0, 0) }, tint: { value: new THREE.Color(1, 1, 1) },
    });
    this.u = this.final.uniforms;
  }
  setSize(w, h) {
    this.scene.setSize(w, h);
    this.mips.forEach((m, i) => m.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.quad, this.cam); }
  render(scene, camera) {
    const r = this.r;
    r.setRenderTarget(this.scene);
    r.render(scene, camera);
    let src = this.scene;
    this.mips.forEach((m, i) => {
      this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.first.value = i ? 0 : 1;
      this.pass(this.down, m); src = m;
    });
    r.autoClear = false;
    for (let i = this.mips.length - 1; i > 0; i--) {
      const m = this.mips[i];
      this.up.uniforms.t.value = m.texture; this.up.uniforms.px.value.set(1 / m.width, 1 / m.height);
      this.pass(this.up, this.mips[i - 1]);
    }
    r.autoClear = true;
    this.pass(this.final, null);
  }
  dispose() { this.scene.dispose(); this.mips.forEach((m) => m.dispose()); }
}
