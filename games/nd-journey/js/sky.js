// The cosmos behind everything: domain-warped nebula that loosens up with lift.
import { THREE } from './kit.js';

export function makeSky(octaves = 4) {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false,
    uniforms: {
      uTime: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uC: { value: new THREE.Color() },
      uHigh: { value: 0 }, uShift: { value: new THREE.Vector3() }, uPulse: { value: 0 }, uAspect: { value: 1.7 }, uRot: { value: new THREE.Matrix3() }, uWild: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime, uHigh, uPulse, uAspect, uWild; uniform vec3 uA, uB, uC, uShift; uniform mat3 uRot;
      float h(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<${octaves};i++){ s+=a*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
      vec3 hue(vec3 c, float a){ const vec3 k=vec3(.57735); float s=sin(a), co=cos(a); return c*co + cross(k,c)*s + k*dot(k,c)*(1.-co); }
      void main(){
        vec2 uv = vUv*vec2(uAspect,1.);
        vec3 rd = uRot*vec3(vUv*vec2(uAspect,1.)*.6, -1.);
        vec2 p = rd.xy*1.5 + rd.z*vec2(.7,.4) + uShift.xy;
        float t = uTime*.03;
        // slow vortex
        float r = length(uv); float an = atan(uv.y, uv.x);
        float tw = (0.25+uHigh*.55+uWild*.3)*sin(r*2.2 - uTime*.25)*.6 / (r+.6);
        p += .35*vec2(cos(an+tw*3.), sin(an+tw*3.))*(.4+uHigh);
        vec2 q = vec2(fbm(p+t), fbm(p+vec2(5.2,1.3)-t));
        vec2 w = vec2(fbm(p+3.*q+vec2(1.7,9.2)+t*1.5+uShift.z), fbm(p+3.*q+vec2(8.3,2.8)-t));
        float f = fbm(p+2.5*w);
        vec3 col = mix(uA, uB*.8, smoothstep(.3,.9,f));
        col = mix(col, uC, smoothstep(.55,1.15,length(q)*.7+w.x*.4)*.6);
        // contour ribbons, stronger when lifted
        float rib = sin((f*9.+w.y*5.-uTime*.4)*3.14159);
        float ribbons = smoothstep(.86,1.,rib)*(.015+.10*uHigh+.05*uWild);
        col += ribbons*mix(uC, vec3(1.),.3)*smoothstep(.3,.7,f);
        col *= .35+.75*f*f+.2*f;
        col = hue(max(col,0.), .5*sin(uShift.z*.8) + uHigh*.3*sin(uTime*.3+f*5.));
        float lum = dot(col, vec3(.299,.587,.114));
        col = mix(vec3(lum), col, .7+.55*uHigh);
        col *= .5+.3*uHigh;
        col += uC*uPulse*.12*smoothstep(1.6,.0,r);
        col *= 1.-.38*smoothstep(.5,1.9,r);
        gl_FragColor = vec4(sqrt(max(col,0.)),1.);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(quad);
  const cam = new THREE.Camera();
  const rt = new THREE.WebGLRenderTarget(16, 16, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const out = new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false,
    uniforms: { tSky: { value: rt.texture }, uTime: mat.uniforms.uTime, uAspect: mat.uniforms.uAspect, uRot: mat.uniforms.uRot, uShift: mat.uniforms.uShift, uC: mat.uniforms.uC },
    vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform sampler2D tSky; uniform float uTime, uAspect; uniform mat3 uRot; uniform vec3 uShift, uC;
      float h(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      void main(){
        vec3 col = texture2D(tSky, vUv*.5+.5).rgb; col *= col;
        vec3 rd = uRot*vec3(vUv*vec2(uAspect,1.)*.42, -1.);
        for(int i=0;i<2;i++){
          float fi=float(i), sc = 26.+fi*30.;
          vec2 sp = (vUv*vec2(uAspect,1.)*.5 + vec2(atan(rd.x,-rd.z), asin(clamp(rd.y/length(rd),-1.,1.)))*.5 + uShift.xy*(.01+.012*fi))*sc; vec2 id=floor(sp); vec2 g=fract(sp)-.5;
          float hh = h(id+fi*7.);
          if(hh>.8){ vec2 o = vec2(h(id+3.1),h(id+9.7))-.5; float d = length(g-o*.6);
            col += smoothstep(.10-.03*fi,0.,d)*(.5+.5*sin(uTime*(1.+hh*2.)+hh*90.))*mix(vec3(1.),uC,.4); }
        }
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(quad.geometry, out);
  mesh.frustumCulled = false; mesh.renderOrder = -100;
  return {
    mesh, u: mat.uniforms,
    size(w, h, k) { rt.setSize(Math.max(8, Math.round(w * k)), Math.max(8, Math.round(h * k))); mat.uniforms.uAspect.value = w / h; },
    draw(r) { const o = r.getRenderTarget(); r.setRenderTarget(rt); r.render(scene, cam); r.setRenderTarget(o); },
  };
}
