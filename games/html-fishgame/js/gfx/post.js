// HDR pipeline: multisampled scene target, bloom, tone mapping, grading.
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Post {
  constructor(renderer, o = {}) {
    this.r = renderer; this.levels = o.levels ?? 5;
    const ext = renderer.extensions;
    this.ok = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float');
    const type = this.ok ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type, samples: o.samples ?? 4, depthBuffer: true });
    this.mips = []; for (let i = 0; i < this.levels; i++) this.mips.push(new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false }));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 px;\n' + fs, uniforms: { tSrc: { value: null }, px: { value: new THREE.Vector2() }, ...u }, depthTest: false, depthWrite: false });
    this.down = mk(`uniform float first;
      vec3 s(vec2 o){ vec3 c = texture2D(tSrc, vUv + o * px).rgb; return clamp(c, 0.0, 40.0); }
      void main(){ vec3 c = s(vec2(0.0)) * 4.0 + s(vec2(-1.0,-1.0)) + s(vec2(1.0,-1.0)) + s(vec2(-1.0,1.0)) + s(vec2(1.0,1.0)); c /= 8.0;
        if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); float k = clamp(l - 0.8, 0.0, 1.0); k = k * k * 0.5; c *= max(k, l - 1.3) / max(l, 1e-4); if (!(c.r < 1e4)) c = vec3(0.0); }
        gl_FragColor = vec4(c, 1.0); }`, { first: { value: 0 } });
    this.up = mk(`void main(){ vec3 c = vec3(0.0);
        c += texture2D(tSrc, vUv + vec2(-1.0, 0.0) * px).rgb * 2.0 + texture2D(tSrc, vUv + vec2(1.0, 0.0) * px).rgb * 2.0 + texture2D(tSrc, vUv + vec2(0.0, 1.0) * px).rgb * 2.0 + texture2D(tSrc, vUv + vec2(0.0, -1.0) * px).rgb * 2.0;
        c += texture2D(tSrc, vUv + px).rgb + texture2D(tSrc, vUv - px).rgb + texture2D(tSrc, vUv + vec2(px.x, -px.y)).rgb + texture2D(tSrc, vUv + vec2(-px.x, px.y)).rgb;
        gl_FragColor = vec4(c / 12.0, 1.0); }`, {});
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.U = { tBloom: { value: null }, uExp: { value: 1 }, uBloom: { value: 0.05 }, uVig: { value: 0.35 }, uSat: { value: 1.18 }, uHurt: { value: 0 }, uFade: { value: 0 }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uTime: { value: 0 }, uSpeed: { value: 0 }, uDesat: { value: 0 }, uTintC: { value: new THREE.Vector4(1, 0.8, 0.3, 0) }, uAspect: { value: 1.7 } };
    this.fin = mk(`uniform sampler2D tBloom; uniform float uExp, uBloom, uVig, uSat, uHurt, uFade, uTime, uSpeed, uDesat, uAspect; uniform vec4 uFlash, uTintC;
      // ACES fit in a working space that keeps saturated colours from washing out
      vec3 aces(vec3 x){
        x = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * x;
        x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
        return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * x, 0.0, 1.0); }
      vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main(){
        vec2 q = vUv - 0.5; float r = length(q * vec2(uAspect, 1.0)) / (0.5 * length(vec2(uAspect, 1.0)));
        vec3 c = texture2D(tSrc, vUv).rgb;
        if (uSpeed > 0.01) { vec3 acc = c; for (int i = 1; i < 6; i++) acc += texture2D(tSrc, vUv - q * float(i) * 0.012 * uSpeed * r).rgb; c = acc / 6.0; }
        c = max(c, 0.0);
        c += texture2D(tBloom, vUv).rgb * uBloom;
        c = aces(c * uExp * 1.55);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = max(mix(vec3(l), c, uSat * (1.0 - uDesat)), 0.0);
        c = mix(c, c * uTintC.rgb * 1.3 + uTintC.rgb * 0.04, uTintC.a * smoothstep(0.3, 1.0, r));
        c *= 1.0 - uVig * smoothstep(0.45, 1.15, r);
        c = mix(c, vec3(0.75, 0.03, 0.02), uHurt * smoothstep(0.35, 1.05, r));
        c = mix(c, uFlash.rgb, uFlash.a);
        c *= 1.0 - uFade;
        c = srgb(clamp(c, 0.0, 1.0));
        float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uTime) * 43758.5453);
        gl_FragColor = vec4(c + (n - 0.5) / 255.0, 1.0);
      }`, this.U);
  }
  size(w, h) {
    this.rt.setSize(w, h); this.U.uAspect.value = w / h;
    let mw = w, mh = h; for (const m of this.mips) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); m.setSize(mw, mh); }
  }
  pass(mat, src, dst) { this.quad.material = mat; mat.uniforms.tSrc.value = src.texture; mat.uniforms.px.value.set(1 / src.width, 1 / src.height); this.r.setRenderTarget(dst); this.r.render(this.scene, this.cam); }
  begin() { this.r.setRenderTarget(this.rt); this.r.clear(); }
  end() {
    const r = this.r, ac = r.autoClear; r.autoClear = false;
    let src = this.rt;
    this.mips.forEach((m, i) => { this.down.uniforms.first.value = i ? 0 : 1; this.pass(this.down, src, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) this.pass(this.up, this.mips[i], this.mips[i - 1]);
    this.U.tBloom.value = this.mips[0].texture;
    this.pass(this.fin, this.rt, null);
    r.autoClear = ac;
  }
  dispose() { this.rt.dispose(); this.mips.forEach(m => m.dispose()); }
}
