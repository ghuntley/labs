import * as THREE from '../../../vendor/three.module.min.js';
import { setup, done, placeAll, part } from '../art/stage.js';
import { shared } from '../art/mat.js';
import { standIn, halos, motes } from '../art/dress.js';

export async function build(ctx) {
  const S = await setup(ctx, 'arr-show'), r = S.rand;
  placeAll(S.kit, S.root);

  // swirling nebula dome
  const dm = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uT: shared.time },
    vertexShader: 'varying vec3 vD; void main(){vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uT; varying vec3 vD;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fb(vec2 p){return n(p)*.5+n(p*2.1)*.3+n(p*4.3)*.2;}
    void main(){vec3 d=normalize(vD); vec2 uv=vec2(d.x+d.z*.6,d.y+d.z*.4)*3.;
      float a=fb(uv+vec2(uT*.03,0.)), b=fb(uv*1.7-vec2(uT*.02,.3));
      vec3 c=mix(vec3(.03,.02,.10),vec3(.16,.06,.28),smoothstep(-.3,.6,d.y+.3));
      c+=vec3(.5,.12,.4)*smoothstep(.45,.8,a)*.6+vec3(.1,.25,.6)*smoothstep(.5,.85,b)*.6;
      vec2 q=vec2(atan(d.z,d.x),asin(d.y))*90.; vec2 g=floor(q); float s=step(.97,h(g)); c+=s*(.6+.4*sin(uT*3.+h(g+1.)*40.))*1.5*smoothstep(.35,.0,length(fract(q)-.5));
      gl_FragColor=vec4(c,1.);}` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), dm); dome.renderOrder = -10; dome.userData.own = dome.userData.ownMat = true; S.add(dome);

  // furniture adrift around the stage
  const floaters = [];
  for (let i = 0; i < 26; i++) {
    const kind = i % 6, a = r.range(0, Math.PI * 2), d = r.range(15, 30);
    let x = Math.cos(a) * d, z = Math.sin(a) * d; if (z > 6 && Math.abs(x) < 14) x = Math.sign(x || 1) * r.range(15, 26);
    if (z < -8 && d < 21) { x *= 1.4; z *= 1.4; }
    const o = S.add(part(S.kit, 'lib_f' + kind, { shadow: false })); o.position.set(x, r.range(-3, 12), z); o.scale.setScalar(r.range(1.2, 2.2)); o.rotation.set(r.range(-0.4, 0.4), r() * 6, r.range(-0.4, 0.4));
    floaters.push({ o, y: o.position.y, p: r() * 6, s: r.range(-0.3, 0.3) });
  }
  // sweeping beams
  const bg = new THREE.CylinderGeometry(0.3, 3.5, 30, 20, 1, true).translate(0, -15, 0), beams = [];
  ['#ff70c0', '#70b0ff', '#c080ff', '#ffd070', '#70ffd0', '#ff90a0'].forEach((c, i) => {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(c) } },
      vertexShader: 'varying float vF,vY; void main(){vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); vY=-position.y/30.; gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'uniform vec3 c; varying float vF,vY; void main(){gl_FragColor=vec4(c*vF*vF*(1.-vY)*0.35,1.);}' });
    const b = new THREE.Mesh(bg, m), a = Math.PI * (0.15 + i * 0.14); b.position.set(Math.cos(a) * 16, 22, -Math.sin(a) * 16); b.renderOrder = 6; b.userData.ownMat = true; S.add(b); beams.push(b);
  });
  S.onDispose(() => bg.dispose());
  const cols = ['#ff70c0', '#70a0ff', '#c080ff', '#ffc070'];
  const L = cols.map((c, i) => S.light([Math.cos(i * 1.57) * 8, 7, Math.sin(i * 1.57) * 8], c, 60, 24, { haze: 0.5 }));
  S.light([0, 9, 6], '#fff0ff', 50, 26, { haze: 0 });
  S.tick((dt, t) => {
    for (const f of floaters) { f.o.position.y = f.y + Math.sin(t * 0.8 + f.p) * 0.6; f.o.rotation.y += f.s * dt; }
    beams.forEach((b, i) => { b.rotation.set(-0.45 + Math.sin(t * 0.9 + i) * 0.25, 0, (i - 2.5) * -0.12 + Math.sin(t * 0.7 + i * 2) * 0.35); });
    L.forEach((l, i) => l.set(50 + 20 * Math.sin(t * 4.4 * Math.PI / 2 + i * 1.6)));
  });
  halos(S, [[0, 8, -17, 6, '#ff80c8'], ...Array.from({ length: 7 }, (_, i) => { const a = Math.PI * (0.2 + 0.1 * i); return [Math.cos(a) * 17.6, 11.2, -Math.sin(a) * 17.6, 2.2, '#ffd0f0']; })], { k: 0.2 });
  motes(S, { n: 300, center: [0, 6, -4], size: [50, 20, 50], color: '#ffc0f0', px: 0.15, twinkle: 1, k: 1.2, vel: [0.2, 0.4, 0] });
  await standIn(S);
  return done(S);
}
