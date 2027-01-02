// The striped curtain wall the helicopter crashes into. Driven by one value:
// 0 intact, 0..0.5 rippling like liquid, 0.5..1 burst open and burning.
import { THREE, rng } from './kit.js';
import { GLSL } from './city.js';
import { cladding } from './cladding.js';
import { TUNE } from '../tuning.js';

const WAVE = `uniform float uRip, uAmp, uTime; uniform vec2 uHalf; varying vec2 vP; varying vec3 vT;
  float hgt(vec2 p){ if (uRip <= 0.) return 0.; float r = length(p); float front = uRip*34.;
    float env = (1.-smoothstep(front-6., front+2., r)) * exp(-r/22.) * step(0.001,uRip) * (1.-smoothstep(0.8,1.,max(abs(p.x)/uHalf.x, abs(p.y)/uHalf.y)));
    float wave = sin(r*0.75 - uRip*26.)*1.3 + sin(r*1.7 - uRip*40.)*0.35;
    float dent = -5.*exp(-r*r/30.)*smoothstep(0.,0.15,uRip);
    return (wave*env + dent)*uAmp; }`;

const SKIN = `uniform float uTime, uHole, uBurn, uRip; varying vec2 vP; varying vec3 vT;
void rsSkin(){
  vec2 cell = vec2(2.0, 3.6); vec2 q = (vP+vec2(0.,1.))/cell; vec2 id = floor(q), f = fract(q);
  vec2 aa = max(fwidth(q), vec2(0.001)); float px = max(aa.y*cell.y, 0.002), far = smoothstep(0.2, 0.8, max(aa.x, aa.y)), near = 1.-far;
  float rnd = h1(id+3.3); vec2 cc = (id+.5)*cell-vec2(0.,1.);
  float hr = length(cc*vec2(0.85,1.15)) + (rnd-.5)*3. + (vn(cc*0.25)-.5)*7.;
  float hole = uHole*12.;
  float jag = 0., pr0 = 1e3;
  if (uHole > 0.) {
    // Glass goes pane by pane; the spandrels tear along a ragged line, and broken teeth of glass cling to the rim.
    pr0 = length(vP*vec2(0.85,1.15)) + (vn(vP*0.25)-.5)*7.;
    jag = (vn(vP*1.7)-.5)*2.2 + (vn(vP*5.3)-.5)*0.8;
    float edge = min(min(f.x,1.-f.x)*cell.x, min(abs(f.y-0.3),1.-f.y)*cell.y);
    if (f.y < 0.3) { if (pr0 + jag*0.8 - 0.8 < hole) discard; }
    else if (hr < hole && !(edge < 0.15 + 0.9*vn(vP*2.4+rnd*7.) * smoothstep(hole-5., hole, hr))) discard;
    else if (pr0 + jag < hole - 1.5) discard;
  }
  vec3 N = rsN, V = rsV, L = rsW - uOff;
  vec3 T = normalize(vT - N*dot(vT,N)), B = cross(N, T);
  mat3 toW = mat3(T, B, N);
  float vis = shade(L, N), occ = canyon(L, N);
  rsSun = vis; rsAmb = occ*uSkin.y;
  // light thrown back by the sunlit towers across the avenue
  rsBounce = rsSunC*PI*0.24*(1.-max(dot(N,uSun),0.)); rsLamp = 0.25;

  float band = 1.-smoothstep(0.3-aa.y, 0.3+aa.y, f.y);
  float mull = (1.-smoothstep(0.02, 0.03+aa.x, min(f.x,1.-f.x)))*near;
  vec3 o = rsOrm(vP/5.), g = rsGrain(vP/4.);

  // pale coated spandrel panels, each with a rolled lip top and bottom
  float by = f.y/0.3;
  float joint = (1.-smoothstep(0.004, 0.008+aa.x, min(f.x,1.-f.x)))*near;
  vec3 sAlb = vec3(0.7,0.75,0.73)*(0.94+0.06*g.r)*(0.95+0.1*rnd)*(1.-0.5*joint);
  sAlb *= 1.-0.18*smoothstep(0.6,0.95,o.b)*(1.-by);
  float lip = (smoothstep(0.88,1.,by) - (1.-smoothstep(0.,0.12,by)))*near;
  vec3 sN = normalize(vec3(rsSlope(vP/4.)*0.15*near + vec2(0., lip*0.8), 1.));
  float sR = 0.4 + (o.g-0.5)*0.2;

  // coated glazing over offices
  vec3 Vt = vec3(dot(V,T), dot(V,B), max(dot(V,N),0.05));
  vec2 jit = (vec2(h1(id+1.),h1(id+2.))-.5)*0.04 + (f-vec2(.5,.65))*0.02*(rnd-0.4);
  vec3 gN = normalize(vec3(jit*near, 1.));
  float lit = step(0.78,h1(vec2(floor(id.x/3.),id.y)));
  vec3 inside = vec3(0.015,0.03,0.035) + vec3(0.16,0.2,0.18)*lit*smoothstep(0.3,1.,f.y);
  #if RS_Q > 0
  if (far < 0.99 && band < 1.) {
    vec2 room = vec2(6., 3.6), rq = (vP+vec2(0.,1.-1.08))/room, rid = floor(rq);
    vec3 ro = vec3(fract(rq)*2.-1., 1.), dd = vec3(-Vt.x/room.x*2., -Vt.y/room.y*2., -Vt.z/3.5)+vec3(1e-4,1e-4,0.);
    vec3 tt = (sign(dd)-ro)/dd; float t = min(min(tt.x,tt.y),tt.z); vec3 hp = ro+dd*t;
    float on = step(0.78,h1(rid));
    vec3 rc = mix(vec3(0.4)*(rsAmbC*0.3), vec3(0.22,0.27,0.24), on);
    if (t == tt.y) rc *= dd.y > 0. ? 1.3 + on*1.5*step(0.6,fract(hp.x*2.))*step(0.5,fract(hp.z*2.)) : 0.4;
    else rc *= (t == tt.x ? 0.75 : 0.9)*(hp.y < -0.45 ? 0.45 : 1.);
    rc *= mix(1., 0.5, clamp(1.-hp.z,0.,2.)*0.5);
    float bl = step(0.65, rnd)*step(1.-fract(rnd*7.)*0.5, f.y);
    rc = mix(rc, vec3(0.4,0.42,0.4)*(rsAmbC*0.6+on*0.15), bl*0.85);
    inside = mix(rc*vec3(0.5,0.7,0.72), inside, far);
  }
  #endif
  vec3 f0 = vec3(0.55,0.85,0.88)*0.38*uSkin.w;
  float under = smoothstep(0.86,1.,f.y)*near;

  float solid = max(band, mull);
  rsAlb = mix(vec3(0.), mix(vec3(0.3,0.34,0.34), sAlb, band), solid);
  rsMetal = mull*(1.-band);
  rsRough = mix(0.055+0.05*smoothstep(0.6,1.,o.b)*near, mix(0.35, sR, band), solid);
  rsRough = mix(rsRough, 0.3, far*0.6);
  rsF0 = mix(f0, vec3(0.04), solid);
  rsEmit = inside*(1.-solid)*(1.-0.45*under);
  rsAO = 1.-0.5*under*(1.-band);
  rsSun *= 1.-0.8*(1.-smoothstep(0.,0.06,1.-f.y))*(1.-band);
  vec3 n = normalize(mix(gN, sN, band));

  // cracks racing out from the impact
  float r = length(vP);
  float cr = uRip > 0. ? (1.-smoothstep(0., max(uRip*16., 0.001), r)) : 0.;
  float dmg = uHole > 0. ? 1.-smoothstep(hole, hole+6., hr) : 0.;
  float k = max(cr*0.7, dmg);
  if (k > 0.) {
    vec2 c2 = vP*1.3+rnd*9.; float l = abs(vn(c2)-.5)+abs(vn(c2*2.3)-.5); float c = (1.-smoothstep(0.02,0.06,l))*k*0.7;
    rsAlb = mix(rsAlb, vec3(0.6,0.68,0.68), c); rsRough = mix(rsRough, 0.5, c); rsF0 = mix(rsF0, vec3(0.04), c); rsEmit *= 1.-c; rsMetal *= 1.-c;
    n = normalize(n + vec3((vec2(vn(vP*3.), vn(vP*3.+7.))-0.5)*0.3*k*(1.-band), 0.));
  }
  // soot climbing above the breach and firelight on the rim
  if (uHole > 0.) {
    float up = max(vP.y,0.); float plume = (1.-smoothstep(4., 13.+up*0.2, abs(vP.x)))*(1.-smoothstep(5., 45., up))*step(0.,vP.y);
    float soot = clamp(max((1.-smoothstep(hole+1., hole+10., pr0+jag))*1.3, plume*0.85) * (0.6+0.7*fbm(vP*vec2(0.35,0.15))), 0., 0.92)*uHole;
    rsAlb = mix(rsAlb, vec3(0.02), soot); rsRough = mix(rsRough, 0.9, soot); rsF0 *= 1.-soot; rsMetal *= 1.-soot; rsEmit *= 1.-soot;
    float rim = 1.-smoothstep(hole-2., hole+3., pr0+jag);
    rsEmit += vec3(0.32,0.09,0.02)*uBurn*rim*rim*(0.5+0.5*vn(vec2(uTime*6., vP.x*0.3)))*(0.3+0.7*band);
  }
  if (!gl_FrontFacing) { rsAlb = vec3(0.03); rsRough = 0.9; rsMetal = 0.; rsF0 = vec3(0.02); rsEmit *= 0.2; n = vec3(0.,0.,1.); }
  rsNw = normalize(toW*n);
  if (rsRough < 0.6) { rsEnv = rsAround(L+N*0.5, reflect(-V, rsNw), rsRough, 0.3); rsEnvK = uSkin.x; }
}`;

// ext: {below, above, depth} wraps the rest of the tower in the same skin.
export function crashFacade(U, w, h, detail, ext, maps) {
  const seg = detail > 1 ? 0.6 : detail > 0 ? 1 : 2;
  const g = new THREE.PlaneGeometry(w, h, Math.round(w / seg), Math.round(h / seg));
  const u = { ...U, uRip: { value: 0 }, uAmp: { value: 1 }, uHole: { value: 0 }, uBurn: { value: 0 }, uHalf: { value: new THREE.Vector2(w / 2, h / 2) } };
  const skin = (uniforms, side) => cladding({
    key: 'rsCrash', name: 'crash_facade', uniforms, maps, side, defines: { RS_Q: Math.min(detail, 3) },
    vpars: WAVE,
    vnormal: '{ float e = 0.5; vec2 p = position.xy; objectNormal = normalize(vec3(hgt(p-vec2(e,0))-hgt(p+vec2(e,0)), hgt(p-vec2(0,e))-hgt(p+vec2(0,e)), 2.*e)); }',
    vmain: 'vP = position.xy; transformed.z += hgt(position.xy); vT = normalize(mat3(modelMatrix)*vec3(1.,0.,0.));',
    fpars: `${GLSL.NOISE}${GLSL.SKYFN}${GLSL.ENV}${SKIN}`,
  });
  const mat = skin(u, THREE.DoubleSide);
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
  // fire and smoke filling the breach
  const glowM = new THREE.ShaderMaterial({
    uniforms: { t: U.uTime, k: u.uBurn },
    vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `${GLSL.NOISE} uniform float t,k; varying vec2 vU; void main(){ vec2 p=(vU-.5)*2.; float r=length(p*vec2(0.95,1.1));
      vec2 q=vec2(p.x*3., p.y*2.4-t*0.9); float w=fbm(q+vec2(0.,t*0.3)); float f=fbm(q*1.8+w*2.2-vec2(0.,t*0.8));
      float e=clamp((1.1-r*1.3)*1.3*(f*1.8-0.55) - p.y*0.6,0.,1.4);
      vec3 smoke=vec3(0.03,0.025,0.022)*(0.5+w*1.5);
      vec3 c=mix(smoke, vec3(1.6,0.38,0.05), smoothstep(0.2,0.6,e)); c=mix(c, vec3(3.6,1.7,0.45), smoothstep(0.65,1.2,e));
      gl_FragColor=vec4(mix(smoke,c,min(k,1.2)), 1.); }`,
  });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glowM); back.position.z = -7; back.visible = false;

  // Slivers of glass flung outward. The effects library supplies the glittering cloud; these are the few
  // pieces large enough to read as glass, kept small so they sit inside the fireball.
  const n = Math.round(TUNE.shardCount * [0.25, 0.5, 0.75, 1, 1.2][detail]), r = rng(8), life = TUNE.shardLifeSec.toFixed(2);
  const ig = new THREE.InstancedBufferGeometry();
  ig.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.35, 0, 0.55, -0.2, 0, 0.1, 0.6, 0, -0.5, -0.35, 0, 0.1, 0.6, 0, -0.3, 0.25, 0], 3));
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const an = r() * 6.283, d = Math.sqrt(r()) * 11, x = Math.cos(an) * d * 1.15, y = Math.sin(an) * d * 0.85, k = r();
    // mostly small pieces, a handful larger
    a.set([x, y, TUNE.shardMinM + (TUNE.shardMaxM - TUNE.shardMinM) * k * k, r() * 6], i * 4);
    const s = 12 + r() * 24; b.set([Math.cos(an) * s * 0.8, Math.sin(an) * s * 0.7 + 5, 10 + r() * 18, r() * 0.3], i * 4);
  }
  ig.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); ig.setAttribute('b', new THREE.InstancedBufferAttribute(b, 4)); ig.instanceCount = n;
  const sm = new THREE.ShaderMaterial({
    uniforms: { ...U, uAge: { value: -1 } }, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 a, b; uniform float uAge; varying vec3 vW; varying vec3 vN; varying vec3 vF;
      mat3 rot(vec3 ax, float t){ float s=sin(t),c=cos(t),o=1.-c; return mat3(o*ax.x*ax.x+c,o*ax.x*ax.y+ax.z*s,o*ax.z*ax.x-ax.y*s, o*ax.x*ax.y-ax.z*s,o*ax.y*ax.y+c,o*ax.y*ax.z+ax.x*s, o*ax.z*ax.x+ax.y*s,o*ax.y*ax.z-ax.x*s,o*ax.z*ax.z+c); }
      void main(){ float t=uAge-b.w, end=${life}*(0.6+0.4*fract(a.w*7.13)); if(t<0.||t>end){ gl_Position=vec4(2,2,2,1); return; }
        mat3 m=rot(normalize(vec3(sin(a.w),cos(a.w*1.3),0.7)), a.w+t*(5.+a.w*1.5));
        // each piece has its own proportions, from chips to long splinters
        vec3 q=position*vec3(0.55+0.7*fract(a.w*3.71), 0.9+0.8*fract(a.w*5.37), 1.)*(a.z*(1.-smoothstep(end-0.6,end,t)));
        vec3 c=vec3(a.xy,0.)+b.xyz*(1.-exp(-t*1.1))/1.1+vec3(0.,-4.9*t*t,0.);
        vN=m*vec3(0,0,1); vF=vec3(0.,0.,6.)-c;
        vec4 w=modelMatrix*vec4(c+m*q,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${GLSL.NOISE}${GLSL.SKYFN} uniform float uAge; varying vec3 vW; varying vec3 vN; varying vec3 vF; void main(){ vec3 V=normalize(cameraPosition-vW); vec3 N=normalize(vN); if(dot(N,V)<0.) N=-N; vec3 R=reflect(-V,N);
      float fres=0.4+0.6*pow(1.-max(dot(N,V),0.),3.);
      float heat=max(0.,1.-uAge/2.)*(1.-smoothstep(8.,26.,length(vF)));
      vec3 col=mix(vec3(0.02,0.035,0.04), skyCol(R)*vec3(0.55,0.8,0.82), fres)+uSunC*pow(max(dot(R,uSun),0.),60.)*5.;
      col+=vec3(1.6,0.6,0.15)*heat*(0.25+0.75*abs(dot(N,normalize(vF))));
      ${GLSL.OUT} }`,
  });
  const shards = new THREE.Mesh(ig, sm); shards.frustumCulled = false; shards.visible = false;

  const grp = new THREE.Group(); grp.add(mesh, back, shards);
  if (ext) {
    const still = skin({ ...u, uRip: { value: 0 }, uHole: { value: 0 }, uBurn: { value: 0 } });
    const front = skin({ ...u, uAmp: { value: 0 }, uRip: { value: 0 } });
    const quad = (qw, qh, x, y, z, ry, m) => { const pg = new THREE.PlaneGeometry(qw, qh); pg.translate(0, y, 0); const o = new THREE.Mesh(pg, m); o.position.set(x, 0, z); o.rotation.y = ry; grp.add(o); };
    const lo = -h / 2 - ext.below, hi = h / 2 + ext.above, H = hi - lo, mid = (lo + hi) / 2, D = ext.depth;
    quad(w, ext.below, 0, -h / 2 - ext.below / 2, 0, 0, front); quad(w, ext.above, 0, h / 2 + ext.above / 2, 0, 0, front);
    quad(D, H, w / 2, mid, -D / 2, Math.PI / 2, still); quad(D, H, -w / 2, mid, -D / 2, -Math.PI / 2, still); quad(w, H, 0, mid, -D, Math.PI, still);
  }
  grp.traverse(o => { o.userData.noGI = true; if (o.material?.isMeshStandardMaterial) o.receiveShadow = true; });
  let age = -1, burst = false;
  return {
    group: grp,
    // returns true on the frame it bursts live
    set(v, dt, live) {
      let fired = false;
      u.uRip.value = v <= 0 ? 0 : Math.min(1, v / 0.5);
      const open = v >= 0.5;
      if (open && !burst) { burst = true; if (live && v < 0.9) { age = 0; fired = true; } else age = 99; }
      if (!open && burst) { burst = false; age = -1; }
      if (age >= 0) age += dt;
      u.uHole.value = open ? Math.min(1, 0.55 + age * 3) : 0;
      u.uAmp.value = open ? Math.max(0, 1 - age * 0.7) : 1; if (open) u.uRip.value = age < 2 ? 1 + age * 0.5 : 0;
      u.uBurn.value = open ? (age < 3 ? 1.2 - age * 0.15 : 0.75) : 0;
      back.visible = open; shards.visible = age >= 0 && age < TUNE.shardLifeSec + 0.5; sm.uniforms.uAge.value = age;
      return fired;
    },
    dispose() { g.dispose(); mat.dispose(); ig.dispose(); sm.dispose(); glowM.dispose(); },
  };
}
