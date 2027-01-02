// People seen up close, built from MakeHuman bodies by tests/foundation/art/figures.py.
// Each has a few poses that share their vertices and blend on the CPU. They are lit
// like every other surface, with light carried under the skin and a sheen on cloth.
import * as THREE from './three.js';
import { tex, assetUrl, U, GLSL } from './core.js';
import { LIGHT, definesFor } from './pbr.js';

export function unpackFigures(buf) {
  const hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), o = 4 + hl;
  const out = {};
  for (const [name, m] of Object.entries(head)) {
    const n = m.nv, dq = new Int16Array(buf, o + m.pos, n * 3 * m.poses), qn = new Int8Array(buf, o + m.nrm, n * 3 * m.poses);
    const acc = new Int32Array(n * 3), keys = [];
    for (let k = 0; k < m.poses; k++) {
      const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
      for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) {
        const s = c * n + i, j = i * 3 + c; acc[s] += dq[k * n * 3 + s];
        pos[j] = m.q[c] + acc[s] / 16383 * m.q[c + 3]; nrm[j] = qn[k * n * 3 + s] / 127;
      }
      keys.push({ pos, nrm, marks: m.marks[k] });
    }
    const quv = new Uint16Array(buf, o + m.uv, n * 2), uv = new Float32Array(n * 2);
    for (let i = 0; i < n * 2; i++) uv[i] = quv[i] / 65535;
    out[name] = { n, keys, uv, attr: new Uint8Array(buf, o + m.attr, n * 4), idx: new Uint16Array(buf, o + m.idx, m.ni) };
  }
  return out;
}

let PACK = null;
export function loadFigures() {
  return PACK ||= Promise.all([
    fetch(assetUrl('figures.bin')).then(r => { if (!r.ok) throw new Error('Could not load figures'); return new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); }),
    tex('figures_c.webp', { srgb: false, aniso: 4 }), tex('figures_n.webp', { srgb: false, aniso: 4 }),
  ]).then(([buf, c, n]) => ({ figs: unpackFigures(buf), c, n })).catch(e => { PACK = null; throw e; });
}

const VERT = `
attribute vec4 aFig; varying vec3 vW, vN; varying vec2 vUv; varying vec3 vA; flat varying float vK;
void main(){
  vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; vUv=uv;
  vK=floor(aFig.x*255.+.5); vA=vec3(aFig.y,(aFig.zw*2.-1.)*4.);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
// kinds: 0 skin, 1 cloth, 2 hair, 3 eye, 4 leather, 5 marked skin
const FRAG = `${GLSL}${LIGHT}
uniform sampler2D tC, tN, tMark; uniform vec3 uTint, uMarkC; uniform float uMark;
varying vec3 vW, vN; varying vec2 vUv; varying vec3 vA; flat varying float vK;
vec3 lin(vec3 c){ return c*(c*(c*.305306011+.682171111)+.012522878); }
void main(){
  vec4 C=texture2D(tC,vUv); vec3 M=texture2D(tN,vUv).rgb;
  vec3 dpx=dFdx(vW), dpy=dFdy(vW); vec2 dux=dFdx(vUv), duy=dFdy(vUv);
  int k=int(vK+.5); bool skin=k==0||k==5;
  vec3 V=normalize(cameraPosition-vW), Ng=normalize(vN);
  if(!gl_FrontFacing&&k!=2) Ng=-Ng;
  vec3 dnx=dFdx(Ng), dny=dFdy(Ng);
  if(k==2&&C.a*(vA.y*.125+.5)<.25+.3*ign(gl_FragCoord.xy)) discard;
  vec3 alb=lin(C.rgb);
  // tangent frame from the derivatives of this pixel
  vec3 p2=cross(dpy,Ng), p1=cross(Ng,dpx);
  vec3 T=p2*dux.x+p1*duy.x, B=p2*dux.y+p1*duy.y;
  float inv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));
  vec2 nxy=(M.xy*2.-1.)*(skin?.35:k==3?0.:k==2?.5:1.);
  vec3 N=normalize(Ng*sqrt(max(1.-dot(nxy,nxy),.1))+(T*nxy.x+B*nxy.y)*inv);

  Surf s; s.Ng=Ng; s.N=N; s.metal=0.; s.sss=vec3(0.); s.sssK=0.; s.through=0.; s.sheen=0.; s.ao=M.z*mix(.25,1.,vA.x);
  if(skin){ s.rough=.55; s.sss=vec3(1.,.38,.22); s.sssK=.7; s.through=.2; }
  else if(k==1){ alb*=uTint; s.rough=.82; s.sheen=.7; s.sss=alb*2.; s.sssK=.25; s.through=.1; }
  else if(k==2){ s.rough=.6; s.sheen=.25; }
  else if(k==3){ s.rough=.12; s.ao*=.8; }
  else { s.rough=.4; }
  s.alb=alb;
  vec3 emit=vec3(0.);
  if(k==5&&uMark>0.&&abs(vA.y)<1.&&abs(vA.z)<1.){
    float m=textureLod(tMark,vA.yz*.5+.5,0.).r*uMark;
    emit=uMarkC*m; s.alb*=1.-.85*min(1.,m*1.5);
  }
  s.rough=sqrt(min(1.,s.rough*s.rough+min(.5*(dot(dnx,dnx)+dot(dny,dny)),.18)));
  float vis=sunShadow(vW,Ng)*mix(1.,s.ao,.5);
  float amb; vec3 c=shade(s,vW,V,vis,amb)+emit;
  amb*=1.-clamp(luma(emit)/max(luma(c),1e-4),0.,1.);
  gl_FragColor=vec4(min(c,vec3(60.)),amb);
}`;

export function figureMaterial(gfx, light, pack, { tint = [1, 1, 1], mark = null, markC = [1, 1, 1] } = {}) {
  const { PCF, LDR } = definesFor(gfx);
  return new THREE.ShaderMaterial({
    defines: { PCF, FIGURE: 1, ...(LDR ? { LDR } : {}) }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
    uniforms: { ...light.u, tC: U(pack.c), tN: U(pack.n), tMark: U(mark || pack.c), uTint: U(new THREE.Vector3(...tint)), uMarkC: U(new THREE.Vector3(...markC)), uMark: U(0) },
  });
}

const ease = t => t * t * (3 - 2 * t);
export function figure(F, mat) {
  const { keys, n } = F, geo = new THREE.BufferGeometry();
  const P = new THREE.BufferAttribute(keys[0].pos.slice(), 3), N = new THREE.BufferAttribute(keys[0].nrm.slice(), 3);
  geo.setAttribute('position', P); geo.setAttribute('normal', N);
  geo.setAttribute('uv', new THREE.BufferAttribute(F.uv, 2)); geo.setAttribute('aFig', new THREE.BufferAttribute(F.attr, 4, true));
  geo.setIndex(new THREE.BufferAttribute(F.idx, 1));
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.userData.cast = true;
  const f = {
    mesh, geo, at: 0, a: 0, b: 0, w: 0,
    pose(x) {
      x = Math.max(0, Math.min(keys.length - 1, x)); if (x === f.at) return; f.at = x;
      const a = Math.min(keys.length - 1, Math.floor(x)), b = Math.min(keys.length - 1, a + 1), w = ease(x - a); f.a = a; f.b = b; f.w = w;
      const A = keys[a], B = keys[b], p = P.array, q = N.array;
      for (let i = 0; i < n * 3; i++) { p[i] = A.pos[i] + (B.pos[i] - A.pos[i]) * w; q[i] = A.nrm[i] + (B.nrm[i] - A.nrm[i]) * w; }
      P.needsUpdate = N.needsUpdate = true;
    },
    mark(k, out = new THREE.Vector3()) {
      const A = keys[f.a].marks[k], B = keys[f.b].marks[k];
      return out.set(A[0] + (B[0] - A[0]) * f.w, A[1] + (B[1] - A[1]) * f.w, A[2] + (B[2] - A[2]) * f.w).applyMatrix4(mesh.matrixWorld);
    },
    dir(k, out = new THREE.Vector3()) {
      const A = keys[f.a].marks[k], B = keys[f.b].marks[k];
      return out.set(A[0] + (B[0] - A[0]) * f.w, A[1] + (B[1] - A[1]) * f.w, A[2] + (B[2] - A[2]) * f.w).transformDirection(mesh.matrixWorld);
    },
  };
  return f;
}
