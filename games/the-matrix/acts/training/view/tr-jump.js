import { stage, THREE, TX, cumulusSky } from './kit.js';
import { buildCity } from './city.js';
import { surface } from './pbr.js';
import { TUNE } from '../tuning.js';

export async function build(ctx) {
  const S = await stage(ctx, 'tr-jump');
  S.ambient({ sky: 0xd8e8e4, ground: 0x50584e, hemi: 1.5, env: 0.6, fog: [0xc0ccc6, 0.0018], sun: { dir: [-0.4, 0.8, 0.5], color: 0xfff4e0, i: 1.8, r: 30, at: [0, 0, 10] } });
  cumulusSky(S, { sunDir: S.def.env.sun.dir, gain: S.fb ? 1 : 1.25, top: 0x6490aa, mid: 0xdce8e0, shade: 0x849ca6 });
  const low = [0.55, 0.8, -0.12], city = buildCity(S, [S.def.env.sun.dir, low]);

  // Elastic street. The simulation drives `dent`; the surface follows it so Neo stays on the asphalt.
  // Shape and shading are both drawn here so the stretch reads in shade as well as in sun.
  const seg = (S.q.detail ?? 2) < 2 ? 0.6 : 1, geo = S.keep(new THREE.PlaneGeometry(60, 24, Math.round(200 * seg), Math.round(80 * seg)).rotateX(-Math.PI / 2));
  const u = { uDent: { value: new THREE.Vector4(0, 0, 0, TUNE.dentRadiusM) }, uAge: { value: 99 }, uTex: { value: TX.noise4() } };
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 60, uv.getY(i) * 24);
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
  const mat = S.keep(surface('asphalt', { name: 'road', color: 0x4e5256, rough: 0.85, tile: 0.9, bump: 0.5, pom: 0.005, cut: false, fine: true, detail: S.tier, hook: { key: 'road', uniforms: u, vpars: shape + 'varying float vH;', pars: `${shape}\nuniform sampler2D uTex; varying float vH;`,
    vnormal: '{ vec2 p=position.xz; float e=.25; objectNormal=normalize(vec3(dentH(p-vec2(e,0.))-dentH(p+vec2(e,0.)),2.*e,dentH(p-vec2(0.,e))-dentH(p+vec2(0.,e)))); }',
    vert: `{ vec2 p=position.xz, d=p-uDent.xy; float q=length(d)/uDent.w;
          vH=dentH(p); transformed.y+=vH; transformed.xz-=d*.3*clamp(uDent.z/uDent.w,-.5,1.)*exp(-q*q*.5)*edgeK(p); }`,
    surf: `{ vec2 vP=pbP.xz; float n=texture2D(uTex,vP*.05).r, g=texture2D(uTex,mat2(.8,.6,-.6,.8)*vP*.23).g;
          vec3 c=mix(diffuseColor.rgb,vec3(.076,.084,.093),.5)*(.85+.25*n+.12*(g-.5));
          roughnessFactor*=.9+.2*n;
          float lz=abs(mod(vP.y+2.,4.)-2.), dash=step(.5,fract((vP.x+1.5)/6.))*step(abs(vP.y),9.);
          float paint=dash*(1.-smoothstep(.09,.11+fwidth(vP.y),lz))*(.6+.4*g);
          c=mix(c,vec3(.6),paint); roughnessFactor=mix(roughnessFactor,.6,paint);
          // Painted shading of the stretch: a dark throat, tension folds and a lit rim.
          vec2 d=vP-uDent.xy; float r=length(d), q=r/uDent.w, k=clamp(uDent.z/2.5,-.3,1.2);
          float st=smoothstep(.3,.9,q)*(1.-smoothstep(1.1,2.6,q));
          c*=1.-.45*max(k,0.)*(1.-smoothstep(.2,1.2,q));
          c*=1.+.3*k*folds(d,r)*st;
          c*=1.+.3*k*exp(-(q-1.35)*(q-1.35)*10.);
          c*=1.+clamp(vH,-.4,.4)*1.2*smoothstep(1.2,2.,q);
          diffuseColor.rgb=max(c,0.); }` } }));
  const road = new THREE.Mesh(geo, mat); road.position.set(0, -120, 20); road.receiveShadow = true; road.frustumCulled = false; road.userData.noGI = true; S.root.add(road);
  // Daylight rakes down the canyon for the landing, so the bowl takes light on one side.
  S.relight({ sun: { dir: low } }, c => c.dentAt);
  let on = false;
  S.onReset(() => { on = false; city.sun(0); u.uAge.value = 99; u.uDent.value.z = 0; });
  S.on((dt, rdt, g, c) => {
    const d = c.dent || 0; city.sun(c.dentAt ? 1 : 0);
    if (c.dentAt) { u.uDent.value.x = c.dentAt[0]; u.uDent.value.y = c.dentAt[1] - 20; if (!on) { on = true; u.uAge.value = 0; } }
    u.uDent.value.z = d; if (u.uAge.value < 99) u.uAge.value += dt;
  });
  return S.done();
}
