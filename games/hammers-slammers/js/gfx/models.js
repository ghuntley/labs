// Vehicle rigs and the weathered PBR material shared by every modelled surface.
import * as THREE from './three.js';
import { std, FACE, FRAME, surfCode, pomCode, pomTier, glf } from './shade.js';
import { cfg } from './assets.js';
import { SURFACES } from './surfaces.js';

// Camouflage schemes: base, two pattern colours, skirt, accent, pattern scale.
export const CAMO = {
  standard: ['#7d7a5c', '#4f5a3a', '#8f8466', '#3c3d3a', '#c8a020'],
  jungle: ['#4c5a34', '#2f3a24', '#7a7444', '#33362e', '#c8a020'],
  weststar: ['#6f7a4a', '#4a5632', '#8a8a5a', '#3a3c36', '#c8a020'],
  swamp: ['#8a7448', '#5e4c30', '#a08a5a', '#3e3a32', '#b03020'],
  desert: ['#b09a70', '#8a7050', '#c4b088', '#4a443a', '#b03020'],
  polar: ['#c8ccd0', '#9aa0a8', '#dfe2e4', '#50545a', '#c03028'],
  urban: ['#7c7e80', '#55585c', '#a0a2a2', '#34363a', '#c8a020'],
  forest: ['#5e6a40', '#3a4428', '#8a8458', '#363830', '#c8a020'],
  oltenia: ['#8a8c9a', '#5a5c70', '#b4b4c0', '#3a3a44', '#c8a020'],
  plattner: ['#8a8a60', '#56643a', '#b0aa80', '#3a3a32', '#c8a020'],
  friesland: ['#b8bcc0', '#6a7078', '#d8dadc', '#40444a', '#d02020'],
  tanner: ['#6a7890', '#3e4a66', '#9aa4b8', '#30343e', '#c8a020'],
  // opposing forces
  foeA: ['#5a5048', '#3a3430', '#6e6258', '#2a2826', '#d03a20'],
  foeB: ['#4a4e58', '#2e3038', '#666a74', '#26282c', '#e06020'],
  foeC: ['#6e3a30', '#3e2a26', '#8a5a48', '#2a2422', '#f0c040'],
  foeD: ['#8a7a62', '#5a4a3a', '#3e3a34', '#2e2a26', '#e04030'],
  militia: ['#5c6450', '#4a5240', '#6c7058', '#33352e', '#40a0e0'],
};

// Per surface kind (order of kit.py): scanned surface, metres per tile, relief depth (m), normal strength, albedo detail.
const KINDS = [
  ['armor', 4.4, 0.025, 0.55, 0.6], // 0 paint
  ['steel', 1.6, 0, 0.5, 0.5], // 1 plain
  ['steel', 1.4, 0.01, 0.8, 0.8], // 2 metal
  ['steel', 2, 0, 0, 0], // 3 glow
  ['steel', 2, 0, 0.08, 0], // 4 glass
  ['armor', 3.2, 0.02, 0.8, 0.6], // 5 accent
  ['tread', 0.9, 0.05, 1.2, 1], // 6 track
  ['concrete', 5, 0.06, 1.1, 1], // 7 concrete
  ['cloth', 1.3, 0.03, 0.9, 0.8], // 8 cloth
  ['tread', 1.6, 0.02, 0.7, 0.8], // 9 skirt
  ['masonry', 4.5, 0.16, 1.2, 1], // 10
  ['plaster', 4, 0.03, 1.0, 1], // 11
  ['wood', 3, 0.05, 1.1, 1], // 12
  ['tiles', 3.5, 0.14, 1.2, 1], // 13
  ['slate', 3.5, 0.08, 1.2, 1], // 14
  ['sheet', 4, 0.08, 1.2, 1], // 15
  ['thatch', 3, 0.16, 1.2, 1], // 16
  ['brick', 3.2, 0.07, 1.2, 1], // 17
  ['bark', 2.5, 0.1, 1.3, 1], // 18
  ['rust', 3, 0.02, 1.0, 1], // 19
  ['asphalt', 5, 0.04, 1.0, 1], // 20
  ['plaster', 0.5, 0, 0.3, 0.3], // 21 skin
];
export const layer = n => SURFACES.indexOf(n);
const TABLE = `const vec4 KT[${KINDS.length}]=vec4[${KINDS.length}](${KINDS.map(k => `vec4(${[layer(k[0]), 1 / k[1], k[2], k[3]].map(glf).join(',')})`).join(',')});
const float KD[${KINDS.length}]=float[${KINDS.length}](${KINDS.map(k => glf(k[4])).join(',')});`;

const VARY = 'varying vec3 vS; varying vec3 vL; varying vec3 vLN; varying vec4 vF; varying vec4 vX; varying vec3 vLV; varying vec3 vLL; varying vec3 vT; varying vec3 vB;';

export function hullMaterial(scheme = 'standard', o = {}) {
  const c = CAMO[scheme] || CAMO.standard, C = h => ({ value: new THREE.Color(h) });
  const seed = o.seed ?? Math.random(), prop = !!o.prop, tier = pomTier();
  const pom = tier.steps > 0 && (prop || cfg.pom > 1);
  const range = prop ? tier.range : tier.range * 0.6;
  const u = { uC0: C(c[0]), uC1: C(c[1]), uC2: C(c[2]), uC3: C(c[3]), uC4: C(c[4]), uDust: C(o.dust || '#6a5a44'), uState: { value: new THREE.Vector4(0, 0, 0, seed) }, uTile: { value: o.tile || 1 } };
  // uState: x hit flash, y char, z heat glow, w seed
  const m = std({ vertexColors: true, roughness: 0.6, metalness: 0.2 }, {
    key: `hull${prop ? 'p' : 'v'}${cfg.pom}`, uniforms: u, rim: prop ? 0.25 : 1,
    vhead: 'attribute vec3 surf; attribute vec4 face, aux; uniform vec3 uSunDir;' + VARY + FACE,
    vbegin: `vS=surf; vL=position; vLN=normal; vF=face; vX=aux;
      { mat4 M=modelMatrix;
      #ifdef USE_INSTANCING
      M=modelMatrix*instanceMatrix;
      #endif
      mat3 R3=mat3(M); vec3 s2=vec3(dot(R3[0],R3[0]),dot(R3[1],R3[1]),dot(R3[2],R3[2]));
      vec3 wp=(M*vec4(position,1.)).xyz;
      vLV=((cameraPosition-wp)*R3)/max(s2,vec3(1e-6)); vLL=(uSunDir*R3)/max(s2,vec3(1e-6));
      vec3 T,B; faceFrame(normalize(normal),T,B);
      vT=mat3(viewMatrix)*(R3*T); vB=mat3(viewMatrix)*(R3*B); }`,
    fhead: `uniform sampler2D tCamo, tWear, tMarks; uniform vec3 uC0,uC1,uC2,uC3,uC4,uDust; uniform vec4 uState; uniform float uTile; ${VARY}
      ${FRAME} ${surfCode()} ${TABLE}
      ${cfg.lean ? '#define TG(t,u,a,b) texture2D(t,u)' : '#define TG(t,u,a,b) textureGrad(t,u,a,b)'}
 ${pom ? pomCode('sA(uv).a', 'pom', prop ? 1 : 0.6) : ''}`,
    fcolor: `
      int ki=int(floor(vS.x+.5)); float kind=float(ki); vec4 kt=KT[ki];
      vec3 ln=normalize(vLN), an=abs(ln);
      vec3 fT,fB; faceFrame(ln,fT,fB);
      bool framed=abs(vF.z)>.01; vec2 fsz=abs(vF.zw);
      vec2 fp; // metres in the surface frame
      if(framed) fp=vF.xy;
      else { // box projection that keeps the same handedness
        if(an.x>an.y&&an.x>an.z){ fT=vec3(0.,0.,-sign(ln.x)); fB=vec3(0.,1.,0.); }
        else if(an.y>an.z){ fT=vec3(1.,0.,0.); fB=vec3(0.,0.,-1.); }
        else { fT=vec3(sign(ln.z),0.,0.); fB=vec3(0.,1.,0.); }
        fp=vec2(dot(vL,fT),dot(vL,fB)); }
      vec2 tuv=fp;
      vec3 lv=normalize(vLV); vec3 vt=vec3(dot(lv,fT),dot(lv,fB),dot(lv,ln));
      sL=kt.x; sK=kt.y/uTile; sOff=(framed?(vec2(dot(vL,fT),dot(vL,fB))-fp)*vec2(1.,-1.)*sK:vec2(0.))+uState.w;
      vec2 gdx=dFdx(fp), gdy=dFdy(fp); vec3 lx=dFdx(vL), ly=dFdy(vL); sDx=gdx*sK; sDy=gdy*sK;
      float dist=length(vW-cameraPosition);
      float edgeD=framed&&vF.w>0.?min(min(fp.x,fp.y),min(fsz.x-fp.x,fsz.y-fp.y)):9.;
      float relief=0.;
      ${pom ? `{ float depth=kt.z*uTile*(1.-smoothstep(${glf(range * 0.6)},${glf(range)},dist));
        if(framed) depth=min(depth,min(fsz.x,fsz.y)*.12);
        if(depth>.004&&vt.z>0.){
          float sag=0.;
          ${prop ? 'if(!framed&&vX.w>.02&&kt.z>.05) sag=.5*min(vX.w,2.)*depth;' : ''}
          vec4 hit=pomMarch(fp,pomShift(vt,depth),vt.z,sag);
          ${prop ? `if(hit.w<.5) discard;
          if(vF.z>0.&&kt.z>.05&&pomClip(hit.xy,vec2(0.),fsz)) discard;` : ''}
          fp=hit.xy; relief=hit.z;
          gSun=pomShadow(hit.xyz,vec3(dot(vLL,fT),dot(vLL,fB),dot(vLL,ln))/length(vLL),depth);
        } }` : ''}
      vec4 sa=sA(fp), sn=sN(fp);
      vec3 det=mix(vec3(1.),sAlb(sa),KD[ki]); vec2 bn=(sn.xy*2.-1.)*kt.w;
      float hgt=sa.a;
      vec3 wr=TG(tWear,tuv*.23+uState.w,gdx*.23,gdy*.23).rgb; vec3 wr2=TG(tWear,tuv*.9,gdx*.9,gdy*.9).rgb;
      // edge wear: chamfers and the borders of flat plates, broken up by noise
      float ew=${prop ? '.22' : '.07'};
      float edge=max(vX.x,framed?1.-smoothstep(0.,ew*(.4+1.2*wr2.b),edgeD):0.);
      edge*=smoothstep(.25,.6,wr2.b*.6+wr.r*.5+vX.x*.25);
      float rgh=sn.z, met=0.; vec3 emi=vec3(0.); vec3 base=vColor;
      bool hard=true;
      if(ki==0||ki==5){
        vec3 cc=uC4;
        if(ki==0){ ${cfg.lean ? 'vec3 cm=texture2D(tCamo,tuv*.075+uState.w*3.1).rgb; ' : `vec3 bw=pow(an,vec3(6.)); bw/=bw.x+bw.y+bw.z; vec3 cp=vL*.075+uState.w*3.1; vec3 cx=lx*.075, cy=ly*.075;
          vec3 cm=TG(tCamo,cp.zy,cx.zy,cy.zy).rgb*bw.x+TG(tCamo,cp.xz,cx.xz,cy.xz).rgb*bw.y+TG(tCamo,cp.xy,cx.xy,cy.xy).rgb*bw.z; `}
          cc=mix(uC0,uC1,smoothstep(.52,.55,cm.r)); cc=mix(cc,uC2,smoothstep(.6,.63,cm.g)); cc*=vColor.r/.578; }
        ${prop ? '' : `if(vX.y>0.&&vX.y<1.&&vX.z>0.&&vX.z<1.){ float id=floor(fract(uState.w*7.13)*16.); vec2 cell=vec2(mod(id,4.),floor(id/4.));
          vec3 mk=TG(tMarks,(cell+vec2(vX.y,1.-vX.z))/4.,gdx*.3,gdy*.3).rgb; cc=mix(cc,uC4,mk.g); cc=mix(cc,vec3(.75,.72,.65),mk.r*.9); }`}
        base=cc*det*(.84+.28*wr.r);
        float chip=clamp(max(sn.a*.8,wr.g*smoothstep(.35,.8,wr.r+.2)*.7)+edge*.75,0.,1.);
        chip=smoothstep(.35,.7,chip);
        base=mix(base,vec3(.3,.29,.27),chip*.8); rgh=mix(rgh+.06+(wr2.b-.5)*.12,.38,chip); met=mix(.1,.9,chip);
      }
      else if(ki==1){ rgh=.62+(sn.z-.4)*.6+(wr2.b-.5)*.1; base*=det*(.85+.3*wr.r); base=mix(base,base*1.5+.03,edge*.5); }
      else if(ki==2){ base=base*det*1.5; met=sn.a*.85; rgh=mix(rgh,.25,edge*.6); base+=edge*.08; }
      else if(ki==3){ emi=base*4.; base*=.2; hard=false; rgh=.5; }
      else if(ki==4){ rgh=.07+wr.r*.1; met=.6; hard=false; float lum=dot(base,vec3(.33)); if(lum>.2){ gSSS=vec4(base*1.4,1.); met=.3; rgh=.12; } }
      else if(ki==6){ float tr=smoothstep(.3,.5,abs(fract((vL.z+vL.y)*3.)-.5)*2.); base=base*det*1.6*(.6+.6*tr); bn.y+=(tr-.5)*.5; rgh=mix(.75,rgh,tr); met=mix(.3,sn.a,tr); }
      else if(ki==8){ base*=det*(.85+.3*wr.r); gSSS=vec4(base,.35); }
      else if(ki==9){ base=uC3*(vColor.r/.3)*det*(.85+.3*wr.r); float sc=clamp(wr.g*.6+edge,0.,1.); base=mix(base*1.3,vec3(.34),sc*.7); met=mix(.55,1.,sc); rgh=mix(rgh,.35,sc); }
      else if(ki==21){ base*=det; rgh=.5; gSSS=vec4(base*vec3(1.3,.6,.4),.9); }
      else {
        base*=det;
        if(ki==15||ki==19){ met=sn.a; base*=1.+met*.4; }
        else if(ki==7||ki==10||ki==11||ki==17){ base=mix(base,base*1.35+.02,edge*.6); }
        if(ki==12) base=mix(base,base*1.3,edge*.5);
        if(ki==16) gSSS=vec4(base,.3);
      }
      if(hard){
        // weathering: rain streaks down walls, grime in recesses, growth or dust on top
        float wall=1.-smoothstep(.5,.8,an.y);
        float streak=TG(tNoise,vec2(tuv.x*.35,tuv.y*.025)+uState.w,gdx*.1,gdy*.1).b;
        float cav=(1.-vS.y)*.8+(1.-hgt)*.35;
        ${prop ? `base*=1.-wall*smoothstep(.45,.8,streak)*.35;
        if(framed&&vF.w>0.) base*=1.-wall*(1.-smoothstep(0.,3.,fsz.y-fp.y))*streak*.3;
        float grow=uMoss.a*smoothstep(.35,.75,TG(tNoise,tuv*.11,gdx*.11,gdy*.11).r*.7+(1.-hgt)*.3+smoothstep(3.,0.,vS.z)*.25)*(ki==7||ki>=10?1.:.3)*(.35+.65*smoothstep(.2,.8,ln.y));
        base=mix(base,uMoss.rgb*(.6+.8*hgt),grow); rgh=mix(rgh,.95,grow); met*=1.-grow;`
        : `base*=1.-wall*smoothstep(.5,.85,streak)*.22;`}
        base*=1.-clamp(cav,0.,1.)*.2;
        float dust=smoothstep(2.6,0.,vS.z)*(.45+.55*wr.r);
        base=mix(base,uDust,dust*.55); rgh=mix(rgh,.9,dust*.6); met*=1.-dust*.7;
        rgh=mix(rgh,rgh*.55,uWet); base*=1.-uWet*.2*(1.-met);
      }
      float ch=uState.y;
      ${prop ? '' : `if(ch>0.&&ch<.5&&hard){ // battle damage: blast scars that spread as armour fails
        float sc=TG(tNoise,tuv*.21+uState.w*5.,gdx*.21,gdy*.21).g; float scar=smoothstep(.78-ch*.6,.84-ch*.6,sc+(wr2.b-.5)*.15);
        base=mix(base,vec3(.02,.018,.016),scar*.9); rgh=mix(rgh,.9,scar); met*=1.-scar; bn+=(wr2.bg-.5)*scar; ch*=.5; }`}
      base=mix(base,vec3(.025,.022,.02)*(.5+wr.r)*det,ch); rgh=mix(rgh,.85,ch); met*=1.-ch*.6; emi*=1.-ch;
      if(uState.z>0.){ float gl=TG(tNoise,tuv*.12+uState.w,gdx*.12,gdy*.12).r; emi+=vec3(1.,.28,.04)*uState.y*smoothstep(.6,.75,gl)*smoothstep(.55,.8,wr.r+ (1.-hgt)*.2)*uState.z*2.5; }
      gAO=vS.y*(.85+.15*hgt)*(1.-relief*.2);
      diffuseColor.rgb=base;`,
    frough: 'roughnessFactor=clamp(rgh,.05,1.);',
    fmetal: 'metalnessFactor=met;',
    fnormal: `{ vec3 T=vT, B=vB; ${cfg.lean ? '' : 'if(!framed){ uvFrame(-vViewPosition,normal,tuv,T,B); }'}
      T=normalize(T-normal*dot(normal,T)+1e-6); B=normalize(B-normal*dot(normal,B)+1e-6);
      normal=bumpN(T,B,normal,bn); }`,
    femit: 'totalEmissiveRadiance=emi+vec3(1.,.75,.5)*uState.x;',
    flight: 'reflectedLight.directDiffuse*=mix(.6,1.,vS.y);',
  });
  m.userData.u = u;
  return m;
}

export class Rig {
  constructor(lib, name, scheme, o = {}) {
    const R = this.R = lib.rigs[name] || lib.rigs.t11; this.lib = lib;
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.mat = hullMaterial(scheme, o);
    const mk = (g, parent) => { const m = new THREE.Mesh(lib.geo[g], this.mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
    this.hull = mk(R.hull, this.body);
    this.turret = new THREE.Group(); this.body.add(this.turret);
    if (R.turret) { this.turret.position.fromArray(R.tp); this.tmesh = mk(R.turret, this.turret); }
    this.gun = new THREE.Group(); this.turret.add(this.gun);
    if (R.gun) { this.gun.position.fromArray(R.gp); this.gmesh = mk(R.gun, this.gun); }
    this.muzzleL = new THREE.Vector3().fromArray(R.muzzle || [0, 2, -2]);
    if (!R.gun) this.body.add(this.gun);
    this.scale = o.scale || 1; this.root.scale.setScalar(this.scale);
  }
  get state() { return this.mat.userData.u.uState.value; }
  muzzle(out) { this.root.updateMatrixWorld(); return out.copy(this.muzzleL).applyMatrix4(this.gun.matrixWorld); }
  pose(tyaw, pitch, recoil) {
    if (this.R.turret) this.turret.rotation.y = tyaw;
    if (this.R.gun) { this.gun.rotation.x = Math.max(pitch, this.R.rest || -1); this.gmesh.position.z = recoil * recoil * 0.7; }
  }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); }
}
