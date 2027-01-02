// Path-traced sets brought to life with depth parallax, haze, scattered light, a shallow lens and drifting motes.
import * as THREE from './three.js';
import { tex, dropTex, U, fsMat } from './core.js';

// mood per plate: motes colour, fall speed, count scale, glow pulse.
// f: depth held in focus (1 near). hz: depth haze [r,g,b,amount]. sh: light scattered through the air [x,y from top left,amount].
const MOOD = {
  vault: { c: [.5, .75, 1], v: .02, n: 1, pulse: .06, f: .15, hz: [.03, .05, .09, .2], sh: [.5, .62, .4] },
  hall: { c: [1, .9, .7], v: .01, n: .6, f: .3, hz: [.3, .28, .24, .18], sh: [.5, .45, .25] },
  tower: { c: [1, .95, .9], v: .005, n: .3, f: .5, hz: [.4, .45, .52, .12], sh: [.5, .1, .15] },
  office: { c: [1, .8, .55], v: .008, n: 1, f: .35, hz: [.3, .25, .2, .1], sh: [.55, .3, .2] },
  study: { c: [.7, .8, 1], v: .006, n: .6, f: .35, hz: [.08, .1, .16, .06], sh: [.55, .3, .3] },
  court: { c: [1, .85, .6], v: .01, n: 1, f: .18, hz: [.2, .12, .08, .18], sh: [.5, .25, .25] },
  council: { c: [.6, .85, 1], v: .015, n: .8, pulse: .04, f: .3, hz: [.12, .18, .25, .15], sh: [.5, .42, .3] },
  palace: { c: [1, .8, .5], v: .01, n: 1, pulse: .05, f: .15, hz: [.3, .2, .12, .2], sh: [.5, .5, .3] },
  terminus: { c: [1, .8, .6], v: .005, n: .3, f: .8, hz: [.2, .16, .22, .06], sh: [.5, .45, .15] },
  snow: { c: [.9, .95, 1], v: -.12, n: 2.5, wind: .03, f: .8, hz: [.5, .52, .56, .3], sh: [.5, .2, .1] },
  bridge: { c: [1, .8, .6], v: .004, n: .3, pulse: .03, f: .4, hz: [.06, .08, .12, .04], sh: [.4, .5, .25] },
  foundry: { c: [1, .5, .15], v: .08, n: 1.6, pulse: .12, f: .5, hz: [.25, .12, .05, .3], sh: [.6, .7, .5] },
  reactor: { c: [.4, .75, 1], v: .04, n: 1, pulse: .1, f: .45, hz: [.06, .14, .25, .3], sh: [.55, .55, .4] },
  ruins: { c: [1, .7, .45], v: .01, n: .8, wind: .02, f: .5, hz: [.4, .3, .22, .15], sh: [.3, .35, .25] },
};
export const PLATES = Object.keys(MOOD);

export class PlateView {
  constructor(gfx) {
    this.gfx = gfx; this.time = 0; this.look = { x: 0, y: 0 }; this.cur = { x: 0, y: 0 }; this.loaded = []; this.dark = 0; this.darkT = 0; this.motion = 1;
    this.mat = fsMat(`uniform sampler2D tA,tD; uniform vec2 uOff,uFit,uPan; uniform float uLift,uZoom,uTime,uPulse,uDark,uMix,uAsp,uN,uV,uWind; uniform vec3 uMote; uniform vec4 uHaze,uShaft,uLens;
      void main(){
        vec2 sv=vUv; float fadeB=1.;
        if(uLift>0.){ sv.y=(vUv.y-uLift)/(1.-uLift); fadeB=smoothstep(0.,.16,sv.y); sv.y=max(sv.y,0.); }
        vec2 uv=(sv-.5)*uFit/uZoom+.5+uPan;
        // parallax: march a few steps through the depth map
        vec2 o=uOff; vec2 q=uv; float d=texture2D(tD,q).r;
        for(int i=0;i<6;i++){ q=uv+o*(d-.35); d=mix(d,texture2D(tD,q).r,.6); }
        vec3 c=texture2D(tA,q).rgb;
        // depth of field: a soft disc that widens away from the plane of focus
        float coc=clamp((abs(d-uLens.x)-.2)*uLens.y,0.,1.);
        if(coc>.02){
          vec2 R=vec2(coc*uLens.z*.5625,coc*uLens.z); vec3 acc=c; float w=1.;
          for(int i=0;i<10;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/10.); vec2 p=q+vec2(cos(a),sin(a))*r*R;
            float k=clamp((abs(textureLod(tD,p,0.).r-uLens.x)-.08)*uLens.y,0.,1.)+.05; acc+=textureLod(tA,p,0.).rgb*k; w+=k; }
          c=acc/w;
        }
        float far=1.-d;
        // air between the eye and the far walls
        c=mix(c,uHaze.rgb,uHaze.a*.6*far*far);
        // light from the brightest source scattered through that air
        if(uShaft.z>0.){
          vec2 st=(uShaft.xy-q)*.05; vec2 p=q+st*.5; vec3 acc=vec3(0.); float w=1.;
          for(int i=0;i<8;i++){ p+=st; vec3 s=textureLod(tA,p,5.).rgb; acc+=max(s-.5,0.)*w; w*=.86; }
          c+=acc*uShaft.z*.16*(.3+.7*far)*(1.-clamp(luma(c),0.,1.));
        }
        float l=luma(c);
        // recover some highlight range for bloom
        c*=1.+smoothstep(.6,1.,l)*.6*(1.+uPulse*sin(uTime*7.)*sin(uTime*3.1)*4.);
        c*=mix(vec3(1.),vec3(.25,.3,.5),uDark*(.6+.4*smoothstep(.2,.8,l)));
        if(uN>0.){
          vec2 p=vUv*vec2(uAsp,1.);
          for(int k=0;k<3;k++){ float fk=float(k); float sc=6.+fk*7.;
            vec2 g=p*sc+vec2(uTime*uWind*sc+sin(uTime*.3+fk)*.3-uOff.x*sc*(3.-fk)*2., -uTime*uV*sc*(1.3-fk*.3));
            vec2 id=floor(g), f=fract(g)-.5; float h=hash(id+fk*17.);
            if(h<uN*.35){ vec2 j=vec2(hash(id+3.1),hash(id+7.7))-.5; j+=.15*vec2(sin(uTime+h*40.),cos(uTime*.8+h*30.));
              float r=length(f-j*.6); float tw=.5+.5*sin(uTime*1.5+h*90.);
              c+=uMote*smoothstep(.09-fk*.02,0.,r)*(.25+.5*tw)*(uV<-.05?1.6:.8); } }
        }
        gl_FragColor=vec4(c*uMix*fadeB,1.);
      }`, { tA: U(null), tD: U(null), uOff: U(new THREE.Vector2()), uFit: U(new THREE.Vector2(1, 1)), uPan: U(new THREE.Vector2()), uZoom: U(1.08), uLift: U(0), uTime: U(0), uPulse: U(0), uDark: U(0), uMix: U(1), uAsp: U(1), uN: U(0), uV: U(0), uWind: U(0), uMote: U(new THREE.Vector3()), uHaze: U(new THREE.Vector4()), uShaft: U(new THREE.Vector4()), uLens: U(new THREE.Vector4()) });
  }
  async show(name, seed = 0) {
    const id = this.want = (this.want || 0) + 1;
    const [A, D] = await Promise.all([tex(`p_${name}.webp`), tex(`p_${name}_d.webp`, { srgb: false })]);
    if (id !== this.want) return;
    this.loaded = [name, ...this.loaded.filter(n => n !== name)];
    for (const n of this.loaded.splice(4)) { dropTex(`p_${n}.webp`); dropTex(`p_${n}_d.webp`); }
    const u = this.mat.uniforms, M = MOOD[name];
    if (this.name !== name) this.t0 = this.time;
    this.name = name; this.seed = seed; u.tA.value = A; u.tD.value = D;
    u.uMote.value.set(...M.c); u.uV.value = M.v; u.uWind.value = M.wind || 0; u.uPulse.value = M.pulse || 0; u.uN.value = this.gfx.q.motes ? M.n * this.gfx.q.motes / 200 : 0;
    u.uHaze.value.set(...M.hz); u.uShaft.value.set(M.sh[0], 1 - M.sh[1], this.gfx.q.vol ? M.sh[2] : 0, 0); this.focus = M.f;
    this.darkT = 0;
  }
  update(dt) {
    this.time += dt; const t = this.time - (this.t0 || 0), u = this.mat.uniforms, k = 1 - Math.exp(-3 * dt);
    this.cur.x += (this.look.x - this.cur.x) * k; this.cur.y += (this.look.y - this.cur.y) * k;
    this.dark += (this.darkT - this.dark) * (1 - Math.exp(-2.5 * dt));
    // Above a reading sheet the set fills the upper part of the screen.
    const want = this.lift || 0;
    this.up = !want || !this.up || !dt ? want : this.up + (want - this.up) * k;
    const lift = this.up, asp = this.gfx.w / (this.gfx.h * (1 - lift)), ia = 16 / 9, m = this.motion, sh = this.shift || 0;
    u.uLift.value = lift;
    if (asp > ia) u.uFit.value.set(1, ia / asp); else u.uFit.value.set(asp / ia, 1);
    const ph = (this.seed || 0) * 1.3;
    const sx = (Math.sin(t * 0.11 + ph) * 0.6 + this.cur.x) * m, sy = (Math.cos(t * 0.09 + ph) * 0.3 + this.cur.y) * m;
    u.uOff.value.set(sx * 0.012, sy * 0.008);
    u.uZoom.value = this.zoom ?? 1.06 + sh * 0.9 + 0.05 * (1 - Math.exp(-t / 25)) * m + 0.02;
    const slack = (1 - u.uFit.value.x / u.uZoom.value) / 2;
    // Beside a reading column, slide the subject of the set toward the open side.
    u.uPan.value.set(sh ? -Math.min(sh, slack - 0.015) : asp < 1.2 ? Math.sin(t * 0.05 + ph) * slack * 0.5 * m + this.cur.x * slack * 0.4 : 0, 0);
    u.uLens.value.set(this.focus ?? .4, this.gfx.q.dof ? 2 * (this.gfx.dof ?? 1) : 0, .003, 0);
    u.uTime.value = this.time; u.uDark.value = this.dark; u.uAsp.value = asp;
  }
  render() { if (this.name) this.gfx.pass(this.mat, this.gfx.rt); }
}
