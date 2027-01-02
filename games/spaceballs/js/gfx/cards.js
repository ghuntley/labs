// Light cards: soft pools, halos and washes of light laid into a set. Every card of a set is one draw call,
// and they cost no real lights, so they carry the glow of fixtures on every tier.
import * as THREE from './three.js';
import { U } from './materials.js';

// kind: 0 round pool, 1 soft rectangle, 2 wash fading along +v, 3 camera-facing halo, 4 cone from the apex at v=1
export const CARD = { pool: 0, rect: 1, wash: 2, halo: 3, cone: 4 };

export function cardMesh(list) {
  const n = list.length, g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const C = new Float32Array(n * 3), X = new Float32Array(n * 3), Y = new Float32Array(n * 3), K = new Float32Array(n * 4), F = new Float32Array(n * 2);
  list.forEach((d, i) => { C.set(d.c, i * 3); X.set(d.ax, i * 3); Y.set(d.ay, i * 3); K.set([d.col.r, d.col.g, d.col.b, d.kind], i * 4); F.set([d.flicker || 0, (i * 0.618) % 1], i * 2); });
  const at = (k, a, s) => g.setAttribute(k, new THREE.InstancedBufferAttribute(a, s));
  at('iC', C, 3); at('iX', X, 3); at('iY', Y, 3); at('iK', K, 4); at('iF', F, 2); g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uGlow: U.uGlow, uK: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: `attribute vec3 iC, iX, iY; attribute vec4 iK; attribute vec2 iF; uniform float uTime; varying vec2 vP; varying vec4 vK; varying float vA;
      void main(){ vP=position.xy; vK=iK; vec4 mv;
        if(iK.w>2.5&&iK.w<3.5){ mv=modelViewMatrix*vec4(iC,1.); float r=length(iX); mv.xyz+=normalize(-mv.xyz)*min(r*.5,-mv.z*.5); mv.xy+=position.xy*vec2(r,length(iY)); vA=smoothstep(r*.5,r*2.,-mv.z); }
        else { mv=modelViewMatrix*vec4(iC+iX*position.x+iY*position.y,1.); vA=1.; }
        float t=uTime+iF.y*50.;
        if(iF.x>0.) vA*= iF.x<1.5 ? .85+.15*sin(t*11.)*sin(t*6.7+1.) : iF.x<2.5 ? .55+.45*sin(uTime*3.) : (fract(sin(floor(t*9.)*12.9898)*43758.5)>.93?.25:1.);
        gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uGlow, uK; varying vec2 vP; varying vec4 vK; varying float vA;
      void main(){ float a; float k=vK.w;
        if(k<.5){ a=max(1.-length(vP),0.); a=a*a*(3.-2.*a); a*=a; }
        else if(k<1.5){ vec2 q=max(abs(vP)-.45,0.)/.55; a=max(1.-length(q),0.); a*=a; }
        else if(k<2.5){ float v=vP.y*.5+.5; a=v*v*smoothstep(1.,.94,v)*smoothstep(1.,.5,abs(vP.x)); }
        else if(k<3.5){ float r=length(vP); a=pow(max(1.-r,0.),3.)+.5*exp(-r*r*30.)*max(1.-r,0.); }
        else { float v=vP.y*.5+.5; float w=mix(1.,.12,v); a=max(1.-abs(vP.x)/w,0.); a=a*a*v*smoothstep(1.,.9,v); }
        gl_FragColor=vec4(vK.rgb*a*vA*uK*min(uGlow,1.5),1.); }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 6; m.userData.own = m.userData.ownMat = true;
  return m;
}
