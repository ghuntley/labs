import * as T from '../vendor/three.module.min.js';

const vertexShader = `varying vec2 st;
  void main() {
    st = position.xy * .5 + .5;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

// Scene radiance, not display white. Average *after* the soft threshold so
// small bright windows survive the downsample without lighting up the sky.
const extract = `
  vec3 bright(vec2 offset) {
    vec3 c = texture2D(source, st + stepUV * offset).rgb;
    float b = max(max(c.r,c.g),c.b);
    return min(c,vec3(7.)) * smoothstep(1.22,2.65,b);
  }
  void main() {
    gl_FragColor = vec4(.25 * (bright(vec2(-1,-1)) + bright(vec2(1,-1)) +
      bright(vec2(1,1)) + bright(vec2(-1,1))), 1.);
  }`;

// Nine-tap separable Gaussian using five bilinear reads per axis.
const blur = `
  void main() {
    vec3 c = texture2D(source,st).rgb * .227027;
    vec2 a = stepUV * 1.384615, b = stepUV * 3.230769;
    c += .316216 * (texture2D(source,st+a).rgb + texture2D(source,st-a).rgb);
    c += .070270 * (texture2D(source,st+b).rgb + texture2D(source,st-b).rgb);
    gl_FragColor = vec4(c,1.);
  }`;

const composite = `uniform sampler2D glow;
  void main() {
    gl_FragColor = vec4(texture2D(source,st).rgb + .265*texture2D(glow,st).rgb,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function bloom(renderer, compact) {
  // Half float is filterable in WebGL2 but not always renderable. On those
  // devices three applies the same ACES/sRGB transform directly to screen.
  const gl = renderer.getContext();
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  const target = depthBuffer => new T.WebGLRenderTarget(1, 1, { depthBuffer, type: T.HalfFloatType });
  const main = target(true), a = target(false), b = target(false);
  const camera = new T.Camera(), shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  function pass(code, source) {
    const quad = new T.Mesh(shape, new T.ShaderMaterial({
      depthTest: false, depthWrite: false, vertexShader,
      uniforms: { source: { value: source.texture }, stepUV: { value: new T.Vector2() } },
      fragmentShader: 'varying vec2 st; uniform vec2 stepUV; uniform sampler2D source;\n' + code,
    }));
    quad.frustumCulled = false;
    return quad;
  }
  const highlights = pass(extract, main), x = pass(blur, a), y = pass(blur, b), output = pass(composite, main);
  output.material.uniforms.glow = { value: a.texture };
  function draw(quad, destination) {
    renderer.setRenderTarget(destination);
    renderer.render(quad, camera);
  }
  return {
    main,
    resize(w, h) {
      main.setSize(w,h);
      const scale = Math.min(.25, (compact ? 196 : 368) / Math.max(w,h));
      const u = Math.max(1, Math.round(w*scale)), v = Math.max(1, Math.round(h*scale));
      a.setSize(u,v); b.setSize(u,v);
      highlights.material.uniforms.stepUV.value.set(.25/u,.25/v);
      x.material.uniforms.stepUV.value.set(1/u,0);
      y.material.uniforms.stepUV.value.set(0,1/v);
    },
    finish() {
      draw(highlights,a); draw(x,b); draw(y,a); draw(output,null);
    },
    dispose() {
      for (const t of [main,a,b]) t.dispose();
      for (const quad of [highlights,x,y,output]) quad.material.dispose();
      shape.dispose();
    },
  };
}
