// Small bright sources that open into soft discs when a long lens throws them out of focus.
// The renderer's own blur stops well short of the discs a fast cinema lens draws, so these are
// sized here from the shot's focus, aperture and field of view.
import * as THREE from '../../../vendor/three.module.min.js';

// list: [[x, y, z, color, strength = 1, radius = 0.04], ...]
//   boost  exaggeration over a physical lens     max  largest disc radius as a share of frame height
export function bokeh(S, list, { boost = 3, max = 0.06, gain = 1, flicker = 0 } = {}) {
  if (!list.length || S.tier < 1) return { set() {} };
  const n = list.length, P = new Float32Array(n * 4), C = new Float32Array(n * 4), c = new THREE.Color();
  list.forEach(([x, y, z, col, k = 1, r = 0.04], i) => { c.set(col); P.set([x, y, z, r], i * 4); C.set([c.r * k, c.g * k, c.b * k, i * 1.618], i * 4); });
  const geo = S.keep(new THREE.InstancedBufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('bP', new THREE.InstancedBufferAttribute(P, 4)); geo.setAttribute('bC', new THREE.InstancedBufferAttribute(C, 4)); geo.instanceCount = n;
  const u = { lens: { value: new THREE.Vector4(5, 0, max, 0) }, gain: { value: gain }, fl: { value: flicker } };
  const m = S.keep(new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute vec4 bP, bC; uniform vec4 lens; uniform float gain, fl; varying vec2 vQ; varying vec3 vC; varying float vK;
    void main(){
      vec4 v=viewMatrix*modelMatrix*vec4(bP.xyz,1.); float d=max(-v.z,.05);
      float sharp=bP.w*projectionMatrix[1][1]*.5/d;               // radius as a share of frame height
      float coc=min(lens.w,lens.y*abs(1.-lens.x/d));
      float r=sqrt(sharp*sharp+coc*coc); vK=smoothstep(.3,1.,coc/max(r,1e-5));
      float spread=mix(2.2,1.08,vK);
      v.xy+=position.xy*r*spread*2.*d/projectionMatrix[1][1];
      v.z+=min(.15,d*.05);
      vQ=position.xy*spread;
      float e=mix(1.,clamp(sqrt(sharp/r)*2.2,.35,1.),vK);
      vC=bC.rgb*gain*e*(1.-fl*(.5+.5*sin(lens.z*7.+bC.w*9.)*sin(lens.z*3.1+bC.w)));
      gl_Position=projectionMatrix*v; }`,
    fragmentShader: `varying vec2 vQ; varying vec3 vC; varying float vK;
    void main(){ float r=length(vQ);
      float halo=exp(-r*r*1.6)*(1.-smoothstep(1.4,2.2,r));
      float disc=(1.-smoothstep(.86,1.,r))*(.82+.3*smoothstep(.55,.95,r));
      gl_FragColor=vec4(vC*mix(halo,disc,vK),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  m.userData.atmosphere = false;
  const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.userData.noGI = true; mesh.userData.atmosphere = false; S.root.add(mesh);
  let k = 1;
  S.on((dt, rdt, g) => {
    const cam = S.R.camera, C = g.cam, ap = C.mode === 'follow' ? 0 : (C.aperture || 0) * (S.V.settings?.dof ?? 1);
    const focal = 0.012 / Math.tan(cam.fov * Math.PI / 360), A = focal / (1.2 / Math.max(ap, 0.05)), f = Math.max(C.focus || 5, focal * 2);
    u.lens.value.set(f, ap > 0.02 ? A * focal / (f - focal) / 0.024 * 0.5 * boost : 0, S.t, max);
    u.gain.value = gain * k / (S.fb ? 1 : Math.max(0.3, S.R.steadyExposure || 1));
  });
  return { mesh, set(v) { k = v; mesh.visible = v > 0.001; } };
}
