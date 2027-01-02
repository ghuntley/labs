import { stage, THREE, TX, instances, cumulusSky } from './kit.js';
import { TUNE } from '../tuning.js';

export async function build(ctx) {
  const S = await stage(ctx, 'tr-jump');
  S.ambient({ sky: 0xd8e8e4, ground: 0x50584e, hemi: 1.5, env: 0.6, fog: [0xc0ccc6, 0.0018], sun: { dir: [-0.4, 0.8, 0.5], color: 0xfff4e0, i: 1.8, r: 30, at: [0, 0, 10] } });
  cumulusSky(S, { sunDir: S.def.env.sun.dir, gain: S.fb ? 1 : 1.25 });
  const r = TX.rng(2), cars = []; for (let i = 0; i < 24; i++) { const s = i % 2 ? 1 : -1; cars.push({ p: [s * (45 + r() * 200), -120, 20 + (r() < .5 ? -5 : 5)], yaw: Math.PI / 2 }); }
  for (let i = 0; i < 14; i++) cars.push({ p: [(i % 2 ? 1 : -1) * (34 + (i >> 1) * 7 + r() * 2), -120, i % 2 ? 9.4 : 30.6], yaw: i % 2 ? Math.PI / 2 : -Math.PI / 2 });
  const fleet = instances(S, 'car', cars), body = fleet.children.find(m => m.material.name === 'carpaint');
  if (body) { const c = new THREE.Color(); cars.forEach((_, i) => body.setColorAt(i, c.set([0xffffff, 0x606060, 0xffd890, 0xc0d0ff, 0x90a890][i % 5]))); }

  // Elastic street. The simulation drives `dent`; the surface follows it so Neo stays on the asphalt.
  // Shape and shading are both drawn here so the stretch reads in shade as well as in sun.
  const seg = (S.q.detail ?? 2) < 2 ? 0.6 : 1, geo = S.keep(new THREE.PlaneGeometry(60, 24, Math.round(200 * seg), Math.round(80 * seg)).rotateX(-Math.PI / 2));
  const u = { uDent: { value: new THREE.Vector4(0, 0, 0, TUNE.dentRadiusM) }, uAge: { value: 99 }, uTex: { value: TX.noise4() } };
  const mat = S.keep(new THREE.MeshStandardMaterial({ color: 0x4e5256, roughness: 0.85, metalness: 0 }));
  const shape = `uniform vec4 uDent; uniform float uAge;
    float edgeK(vec2 p){ vec2 e=(vec2(30.,12.)-abs(p))/3.; return smoothstep(0.,1.,min(e.x,e.y)); }
    float folds(vec2 d, float r){ float a=atan(d.y,d.x+1e-4); return sin(a*7.+sin(a*2.+1.)*2.)*.55+sin(a*13.+sin(a*5.)*1.2)*.3+sin(a*29.+r*.4)*.15; }
    float dentH(vec2 p){
      vec2 d=p-uDent.xy; float r=length(d), q=r/uDent.w, k=uDent.z;
      float bowl=-k/(1.+q*q*q*q*2.6);                       // flat enough under a body, steep at the rim
      float lip=k*.1*exp(-(q-1.35)*(q-1.35)*8.);
      float fold=max(k,0.)*.045*folds(d,r)*smoothstep(.35,.8,q)*(1.-smoothstep(1.,2.4,q));
      float f=r-uAge*8.; float ring=.28*sin(f*1.7)*exp(-f*f*.12-uAge*1.1)*step(0.,uAge);
      return (bowl+lip+fold+ring)*edgeK(p); }`;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = `${shape}\nvarying vec2 vP; varying float vH;\n` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        { vec2 p=position.xz; float e=.25; objectNormal=normalize(vec3(dentH(p-vec2(e,0.))-dentH(p+vec2(e,0.)),2.*e,dentH(p-vec2(0.,e))-dentH(p+vec2(0.,e)))); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec2 p=position.xz, d=p-uDent.xy; float q=length(d)/uDent.w; vH=dentH(p); vP=p;
          transformed.y+=vH; transformed.xz-=d*.3*clamp(uDent.z/uDent.w,-.5,1.)*exp(-q*q*.5)*edgeK(p); }`);
    sh.fragmentShader = `${shape}\nuniform sampler2D uTex; varying vec2 vP; varying float vH;\n` + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        { float n=texture2D(uTex,vP*.05).r, g=texture2D(uTex,mat2(.8,.6,-.6,.8)*vP*.23).g;
          vec2 hp=floor(vP*90.); float g2=fract(sin(dot(mod(hp,311.),vec2(12.9898,78.233)))*43758.5453); g2=mix(g2,.5,smoothstep(.004,.02,fwidth(vP.x)));
          vec3 c=diffuseColor.rgb*(.85+.25*n+.12*(g-.5)+.3*(g2-.5));
          float lz=abs(mod(vP.y+2.,4.)-2.), dash=step(.5,fract(vP.x/6.))*step(abs(vP.y),9.);
          c=mix(c,vec3(.6),dash*(1.-smoothstep(.09,.11+fwidth(vP.y),lz))*(.6+.4*g));
          // Painted shading of the stretch: a dark throat, tension folds and a lit rim.
          vec2 d=vP-uDent.xy; float r=length(d), q=r/uDent.w, k=clamp(uDent.z/2.5,-.3,1.2);
          float st=smoothstep(.3,.9,q)*(1.-smoothstep(1.1,2.6,q));
          c*=1.-.45*max(k,0.)*(1.-smoothstep(.2,1.2,q));
          c*=1.+.3*k*folds(d,r)*st;
          c*=1.+.3*k*exp(-(q-1.35)*(q-1.35)*10.);
          c*=1.+clamp(vH,-.4,.4)*1.2*smoothstep(1.2,2.,q);
          diffuseColor.rgb=max(c,0.); }`);
  };
  mat.customProgramCacheKey = () => 'tr-rubber';
  const road = new THREE.Mesh(geo, mat); road.position.set(0, -120, 20); road.receiveShadow = true; road.frustumCulled = false; road.userData.noGI = true; S.root.add(road);
  // Daylight rakes down the canyon for the landing, so the bowl takes light on one side.
  S.relight({ sun: { dir: [0.55, 0.8, -0.12] } }, c => c.dentAt);
  let on = false;
  S.onReset(() => { on = false; u.uAge.value = 99; u.uDent.value.z = 0; });
  S.on((dt, rdt, g, c) => {
    const d = c.dent || 0;
    if (c.dentAt) { u.uDent.value.x = c.dentAt[0]; u.uDent.value.y = c.dentAt[1] - 20; if (!on) { on = true; u.uAge.value = 0; } }
    u.uDent.value.z = d; if (u.uAge.value < 99) u.uAge.value += dt;
  });
  return S.done();
}
