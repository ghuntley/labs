// The striped curtain wall the helicopter crashes into. Driven by one value:
// 0 intact, 0..0.5 rippling like liquid, 0.5..1 burst open and burning.
import { THREE, rng } from './kit.js';
import { GLSL } from './city.js';
import { TUNE } from '../tuning.js';

// ext: {below, above, depth} wraps the rest of the tower in the same skin.
export function crashFacade(U, w, h, detail, ext) {
  const seg = detail > 1 ? 0.6 : detail > 0 ? 1 : 2;
  const g = new THREE.PlaneGeometry(w, h, Math.round(w / seg), Math.round(h / seg));
  const u = { ...U, uRip: { value: 0 }, uAmp: { value: 1 }, uHole: { value: 0 }, uBurn: { value: 0 }, uHalf: { value: new THREE.Vector2(w / 2, h / 2) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide,
    vertexShader: `uniform float uRip, uAmp, uTime; uniform vec2 uHalf; varying vec2 vP; varying vec3 vW; varying vec3 vN;
      float hgt(vec2 p){ if (uRip <= 0.) return 0.; float r = length(p); float front = uRip*34.;
        float env = (1.-smoothstep(front-6., front+2., r)) * exp(-r/22.) * step(0.001,uRip) * (1.-smoothstep(0.8,1.,max(abs(p.x)/uHalf.x, abs(p.y)/uHalf.y)));
        float wave = sin(r*0.75 - uRip*26.)*1.3 + sin(r*1.7 - uRip*40.)*0.35;
        float dent = -5.*exp(-r*r/30.)*smoothstep(0.,0.15,uRip);
        return (wave*env + dent)*uAmp; }
      void main(){ vP = position.xy; vec3 p = position; float e = 0.5;
        float c = hgt(p.xy); p.z += c;
        vN = normalize(mat3(modelMatrix)*vec3(hgt(p.xy-vec2(e,0))-hgt(p.xy+vec2(e,0)), hgt(p.xy-vec2(0,e))-hgt(p.xy+vec2(0,e)), 2.*e));
        vec4 w = modelMatrix*vec4(p,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${GLSL.NOISE}${GLSL.SKYFN}
      uniform float uTime, uHole, uBurn, uRip; varying vec2 vP; varying vec3 vW; varying vec3 vN;
      void main(){
        vec2 cell = vec2(2.0, 3.6); vec2 q = (vP+vec2(0.,1.))/cell; vec2 id = floor(q), f = fract(q);
        float rnd = h1(id+3.3); vec2 cc = (id+.5)*cell-vec2(0.,1.);
        float hr = length(cc*vec2(0.85,1.15)) + (rnd-.5)*3. + (vn(cc*0.25)-.5)*7.;
        float hole = uHole*12.;
        float jag = 0.;
        if (uHole > 0.) {
          // Glass goes pane by pane; the spandrels tear along a ragged line, and broken teeth of glass cling to the rim.
          float pr0 = length(vP*vec2(0.85,1.15)) + (vn(vP*0.25)-.5)*7.;
          jag = (vn(vP*1.7)-.5)*2.2 + (vn(vP*5.3)-.5)*0.8;
          float edge = min(min(f.x,1.-f.x)*cell.x, min(abs(f.y-0.3),1.-f.y)*cell.y);
          if (f.y < 0.3) { if (pr0 + jag*0.8 - 0.8 < hole) discard; }
          else if (hr < hole && !(edge < 0.15 + 0.9*vn(vP*2.4+rnd*7.) * smoothstep(hole-5., hole, hr))) discard;
          else if (pr0 + jag < hole - 1.5) discard;
        }
        vec3 V = normalize(cameraPosition-vW);
        vec3 N = normalize(vN + (vec3(h1(id+1.),h1(id+2.),h1(id+5.))-.5)*0.04);
        vec3 Rf = reflect(-V, N);
        float fres = 0.3+0.7*pow(1.-max(dot(N,V),0.),3.);
        vec3 refl = skyRefl(Rf);
        // mirrored skyline
        float az = atan(Rf.x, Rf.z); float col_i = floor(az*9.);
        float sky = 0.05+0.45*h1(vec2(col_i,1.));
        float blk = (1.-smoothstep(sky-0.01, sky+0.01, Rf.y + vP.y*0.004));
        float sideL = step(0.55, fract(az*9.));
        vec3 bc = mix(uAmbC*0.12, uSunC*0.2, sideL*step(0.3,h1(vec2(col_i,7.)))) * (0.7+0.5*step(0.5,fract(Rf.y*70.)));
        refl = mix(refl, bc, blk*0.85);
        refl += uSunC*pow(max(dot(Rf,uSun),0.),200.)*6.;
        vec3 inside = vec3(0.015,0.03,0.035) + vec3(0.16,0.2,0.18)*step(0.78,h1(vec2(floor(id.x/3.),id.y)))*smoothstep(0.3,1.,f.y);
        vec3 glassC = mix(inside, refl*vec3(0.55,0.85,0.88), fres);
        float ndl = max(dot(N,uSun),0.);
        vec3 lit = uAmbC*1.3 + uSunC*(0.25+ndl*0.9);
        vec2 aa = fwidth(q);
        float band = 1.-smoothstep(0.3-aa.y, 0.3+aa.y, f.y);
        float mull = 1.-smoothstep(0.02, 0.03+aa.x, min(f.x,1.-f.x));
        // shadow the spandrel throws on the glass below it
        glassC *= 1.-0.45*smoothstep(0.86,1.,f.y);
        vec3 col = mix(glassC, vec3(0.7,0.76,0.74)*lit*(0.85+0.25*smoothstep(0.,0.3,f.y)), band);
        col = mix(col, vec3(0.25,0.3,0.3)*lit, mull*(1.-band)*0.8);
        // cracks racing out from the impact
        float r = length(vP);
        float cr = uRip > 0. ? (1.-smoothstep(0., max(uRip*16., 0.001), r)) : 0.;
        float dmg = uHole > 0. ? 1.-smoothstep(hole, hole+6., hr) : 0.;
        float k = max(cr*0.7, dmg);
        if (k > 0.) { vec2 c2 = vP*1.3+rnd*9.; float l = abs(vn(c2)-.5)+abs(vn(c2*2.3)-.5); col = mix(col, vec3(0.7,0.8,0.8)*lit, (1.-smoothstep(0.02,0.06,l))*k*0.7); }
        // soot climbing above the breach and firelight on the rim
        if (uHole > 0.) {
          float up = max(vP.y,0.); float plume = (1.-smoothstep(4., 13.+up*0.2, abs(vP.x)))*(1.-smoothstep(5., 45., up))*step(0.,vP.y);
          float pr = length(vP*vec2(0.85,1.15)) + (vn(vP*0.25)-.5)*7.;
          float soot = max((1.-smoothstep(hole+1., hole+10., pr+jag))*1.3, plume*0.85) * (0.6+0.7*fbm(vP*vec2(0.35,0.15)));
          col *= 1.-clamp(soot,0.,0.92)*uHole;
          float rim = 1.-smoothstep(hole-2., hole+3., pr+jag);
          col += vec3(0.32,0.09,0.02)*uBurn*rim*rim*(0.5+0.5*vn(vec2(uTime*6., vP.x*0.3)))*(0.3+0.7*band);
        }
        col = fogged(col, vW);
        ${GLSL.OUT}
      }`,
  });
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
    const still = new THREE.ShaderMaterial({ uniforms: { ...u, uRip: { value: 0 }, uHole: { value: 0 }, uBurn: { value: 0 } }, vertexShader: mat.vertexShader, fragmentShader: mat.fragmentShader });
    const front = new THREE.ShaderMaterial({ uniforms: { ...u, uAmp: { value: 0 }, uRip: { value: 0 } }, vertexShader: mat.vertexShader, fragmentShader: mat.fragmentShader });
    const quad = (qw, qh, x, y, z, ry, m) => { const pg = new THREE.PlaneGeometry(qw, qh); pg.translate(0, y, 0); const o = new THREE.Mesh(pg, m); o.position.set(x, 0, z); o.rotation.y = ry; grp.add(o); };
    const lo = -h / 2 - ext.below, hi = h / 2 + ext.above, H = hi - lo, mid = (lo + hi) / 2, D = ext.depth;
    quad(w, ext.below, 0, -h / 2 - ext.below / 2, 0, 0, front); quad(w, ext.above, 0, h / 2 + ext.above / 2, 0, 0, front);
    quad(D, H, w / 2, mid, -D / 2, Math.PI / 2, still); quad(D, H, -w / 2, mid, -D / 2, -Math.PI / 2, still); quad(w, H, 0, mid, -D, Math.PI, still);
  }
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
