// One-off fittings of the rebuilt rooms.
import * as THREE from '../../gfx/three.js';
import { patch, unlit } from '../../gfx/materials.js';
import { own } from '../../gfx/props.js';
import { Geo } from '../../gfx/mesh.js';

// The shallow dome over the assembly, set with rings of small lamps.
export function dome(v, e) {
  const G = new Geo(), n = 64, rise = e.r * 0.38;
  G.grid(n, 16, (i, j) => {
    const a = i / n * Math.PI * 2, t = j / 16, r = e.r * Math.cos(t * Math.PI / 2), y = rise * Math.sin(t * Math.PI / 2);
    const nx = -Math.sin(a) * Math.cos(t * Math.PI / 2) * rise, ny = -Math.sin(t * Math.PI / 2) * e.r, nz = -Math.cos(a) * Math.cos(t * Math.PI / 2) * rise, l = Math.hypot(nx, ny, nz);
    return [[Math.sin(a) * r, y, Math.cos(a) * r], [nx / l, ny / l, nz / l], [i / n, t]];
  });
  const mat = patch(new THREE.MeshStandardMaterial({ color: e.fut ? 0x58647a : 0x6e6458, roughness: 0.8 }), 'rooms_dome', {
    uniforms: { uLampC: { value: new THREE.Color(e.fut ? 0x90c0ff : 0xffd8a0) } }, vhead: '\nvarying vec2 vD;', vbegin: 'vD=uv;', fhead: 'varying vec2 vD; uniform vec3 uLampC; float lampD;',
    color: `{ float row=floor(vD.y*9.); float cnt=floor(48.*(1.-row/10.)); vec2 g=vec2(fract(vD.x*cnt+row*.5)-.5,fract(vD.y*9.)-.5);
      float d=length(g*vec2(1.,1.3)); lampD=(1.-smoothstep(.06,.12,d))*step(row,8.)+(1.-smoothstep(.0,.5,d))*.12;
      float rib=1.-smoothstep(.0,.06,abs(fract(vD.y*9.)-.0)); diffuseColor.rgb*=.55+.45*(1.-vD.y*.5)-rib*.2; }`,
    light: 'totalEmissiveRadiance=uLampC*(lampD*5.+.18*exp(-vD.y*5.));',
  });
  const m = own(G.build(), mat, v.root); m.position.set(e.x, e.y, e.z);
}

// The great screens beside the rostrum show a slow turning world.
export async function hallScreen() {
  return unlit('rooms_hallscreen', `{ vec2 p=(vQ-.5)*vec2(1.72,1.); float r=length(p);
    vec3 c=mix(vec3(.02,.06,.14),vec3(.05,.14,.3),vQ.y);
    float R=.36; vec2 q=p/R; float d=length(q);
    if(d<1.){ float z=sqrt(1.-d*d); vec3 n=vec3(q,z); float a=uTime*.1; n.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*n.xz;
      vec2 g=vec2(atan(n.z,n.x)/6.2832*16.,asin(n.y)/3.1416*8.); vec2 f=abs(fract(g)-.5);
      float l=smoothstep(.44,.5,max(f.x,f.y)); float land=smoothstep(.5,.56,texture2D(uNoise,vec2(atan(n.z,n.x)/6.2832,n.y*.5)).r);
      c+=vec3(.3,.6,1.)*(l*.5+land*.35+pow(1.-z,3.)*.8); }
    c+=vec3(.9,.7,.35)*(1.-smoothstep(.004,.01,abs(r-.41)))*.8;
    float side=step(.5,abs(p.x))*step(abs(p.x),.78)*step(abs(p.y),.3);
    float row=floor(p.y*20.); c+=vec3(.5,.7,1.)*side*step(.5,fract(p.y*20.))*step(fract(abs(p.x)*3.6),fract(sin(row*7.3)*437.5))*.25;
    diffuseColor.rgb=c*vColor.rgb*1.2; }`);
}
