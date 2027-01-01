// HDR post: bloom, speed blur, filmic grade, vignette.
import { THREE } from './kit.js';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class Post {
  constructor(renderer, samples = 4) {
    this.r = renderer;
    const hdr = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
    this.mips = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, hdr));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false;
    const mk = (fs, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...extra });
    this.down = mk(`uniform sampler2D src; uniform vec2 px; uniform float first; varying vec2 vUv;
      vec3 s(vec2 o){ return texture2D(src, vUv + o * px).rgb; }
      void main(){
        vec3 c = s(vec2(0)) * 0.5 + (s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1))) * 0.125;
        if (first > 0.5) { c = clamp(c, vec3(0.0), vec3(30.0)); float l = max(c.r, max(c.g, c.b)); float k = clamp(l - 1.3, 0.0, 1.0); k = k * k / 2.0; c *= max(k, l - 1.8) / max(l, 1e-4); }
        gl_FragColor = vec4(c, 1.0); }`, { src: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = mk(`uniform sampler2D src; uniform vec2 px; varying vec2 vUv;
      vec3 s(vec2 o){ return texture2D(src, vUv + o * px).rgb; }
      void main(){ vec3 c = (s(vec2(-1,0)) + s(vec2(1,0)) + s(vec2(0,-1)) + s(vec2(0,1))) * 2.0 + s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1));
        gl_FragColor = vec4(c / 12.0, 1.0); }`, { src: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.final = mk(`uniform sampler2D src, bloom; uniform float exposure, bloomK, speed, hurt, flash, time, fade, aspect; uniform vec2 dir, focus; uniform vec3 tint; varying vec2 vUv;
      vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      void main(){
        vec2 uv = vUv; vec2 cc = uv - 0.5; float rr = length(cc * vec2(aspect, 1.0));
        vec3 c = texture2D(src, uv).rgb;
        if (speed > 0.01) {
          float edge = smoothstep(0.25, 0.85, length((uv - focus) * vec2(aspect, 1.0)));
          vec2 st = dir * speed * edge * 0.022;
          vec3 acc = c; for (int i = 1; i < 7; i++) acc += texture2D(src, uv - st * float(i) / 6.0).rgb;
          c = acc / 7.0;
          c.r = mix(c.r, texture2D(src, uv + cc * 0.006 * speed).r, edge);
        }
        c += texture2D(bloom, uv).rgb * bloomK;
        c *= exposure * tint;
        c = aces(c * 0.8);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, 1.08);
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.25);
        c *= 1.0 - smoothstep(0.45, 1.25, rr) * 0.38;
        c = mix(c, vec3(0.8, 0.05, 0.03), hurt * smoothstep(0.35, 1.0, rr) * 0.7);
        c += flash;
        c *= fade;
        c = pow(max(c, 0.0), vec3(1.0 / 2.2));
        float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + time) * 43758.5453);
        gl_FragColor = vec4(c + (n - 0.5) / 255.0, 1.0); }`, {
      src: { value: this.scene.texture }, bloom: { value: this.mips[0].texture }, exposure: { value: 1 }, bloomK: { value: 0.22 }, speed: { value: 0 }, hurt: { value: 0 }, flash: { value: 0 },
      time: { value: 0 }, fade: { value: 1 }, aspect: { value: 1 }, dir: { value: new THREE.Vector2() }, focus: { value: new THREE.Vector2(0.5, 0.5) }, tint: { value: new THREE.Vector3(1, 1, 1) } });
    this.u = this.final.uniforms;
  }
  size(w, h) {
    this.scene.setSize(w, h);
    this.mips.forEach((m, i) => m.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
    this.u.aspect.value = w / h;
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.quad, this.cam); }
  render(scene, cam) {
    const r = this.r;
    r.setRenderTarget(this.scene); r.render(scene, cam);
    let src = this.scene;
    this.mips.forEach((m, i) => {
      this.down.uniforms.src.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.first.value = i ? 0 : 1;
      this.pass(this.down, m); src = m;
    });
    r.autoClear = false;
    for (let i = this.mips.length - 1; i > 0; i--) {
      const m = this.mips[i];
      this.up.uniforms.src.value = m.texture; this.up.uniforms.px.value.set(1 / m.width, 1 / m.height);
      this.pass(this.up, this.mips[i - 1]);
    }
    r.autoClear = true;
    this.pass(this.final, null);
  }
  dispose() { this.scene.dispose(); this.mips.forEach(m => m.dispose()); }
}
