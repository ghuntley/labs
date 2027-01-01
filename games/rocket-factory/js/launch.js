// The payoff: a scripted ~30 second launch, from rollout to orbit.
import * as THREE from 'three';
import { PAD, GARAGE, makeFlame } from './complex.js';
import { CAR_MOUNT_Y } from './models.js';
import { shared } from './geo.js';
import { feel as F } from './tuning.js';

export const LAUNCH = { load: 0, count: 4.5, ignite: 7.5, lift: 8.6, clouds: 13.2, stage: 17.2, fairing: 19.6, orbit: 21.5, end: 30 };
const L = LAUNCH;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const ease = (u) => u * u * (3 - 2 * u);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SPACE = V(0, 6000, 0);

const NOISE = `
float h31(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<OCT;i++){ s+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }`;

function buildSpace(octaves, renderer) {
  const g = new THREE.Group();
  g.position.copy(SPACE);
  const sun = V(0.8, 0.42, 0.42).normalize();
  const R = 1400;
  const vs = 'varying vec3 vN; varying vec3 vP; varying vec3 vW; void main(){ vP=normalize(position); vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
  const earth = new THREE.Mesh(new THREE.SphereGeometry(R, 128, 96), new THREE.ShaderMaterial({
    defines: { OCT: octaves },
    uniforms: { uSun: { value: sun }, uTime: shared.uTime },
    vertexShader: vs,
    fragmentShader: `uniform vec3 uSun; uniform float uTime; varying vec3 vN; varying vec3 vP; varying vec3 vW; ${NOISE}
      void main(){
        vec3 q=vP+vec3(.31,.17,.05);
        vec3 p=q*7.;
        vec3 warp=vec3(fbm(p*.8),fbm(p*.8+5.2),fbm(p*.8+9.1))-.5;
        float h=fbm(p+warp*1.6);
        float land=smoothstep(.50,.508,h);
        vec3 n=normalize(vN), v=normalize(cameraPosition-vW);
        float d=dot(n,uSun), lit=smoothstep(-.1,.6,d);
        vec3 sea=mix(vec3(.003,.014,.05),vec3(.006,.04,.11),smoothstep(.36,.49,h));
        sea=mix(sea,vec3(.02,.16,.2),smoothstep(.488,.503,h));
        float dry=fbm(p*2.5+4.), relief=fbm(p*9.);
        vec3 gr=mix(vec3(.035,.075,.025),vec3(.13,.12,.05),smoothstep(.42,.52,dry));
        gr=mix(gr,vec3(.36,.26,.15),smoothstep(.5,.6,dry));
        gr*=.7+.6*relief;
        gr=mix(gr,vec3(.75,.75,.78),smoothstep(.64,.7,h+relief*.08));
        vec3 c=mix(sea,gr,land);
        vec3 cp=q*9.+vec3(uTime*.003,0.,uTime*.001);
        vec3 cw=vec3(fbm(cp*.7+1.3),fbm(cp*.7+7.7),0.)-.5;
        float cn=fbm(cp*vec3(1.,1.8,1.)+cw*2.2);
        float cl=smoothstep(.53,.74,cn)*.9;
        float sh=smoothstep(.53,.74,fbm((cp+uSun*.08)*vec3(1.,1.8,1.)+cw*2.2));
        float spec=pow(max(dot(reflect(-uSun,n),v),0.),90.)*(1.-land);
        float spec2=pow(max(dot(reflect(-uSun,n),v),0.),12.)*(1.-land);
        vec3 col=c*(1.-sh*.45)*(lit*1.5)+ (vec3(1.,.85,.65)*spec*1.2+vec3(.03,.04,.05)*spec2)*lit;
        col=mix(col,vec3(1.,.98,.96)*lit*.95,cl);
        col+=vec3(1.,.4,.15)*exp(-abs(d-.02)*10.)*.10;
        float city=smoothstep(.62,.8,n3(vP*900.))*land*(1.-cl)*smoothstep(.0,-.15,d)*smoothstep(.5,.6,relief);
        col+=vec3(1.,.6,.25)*city*.5;
        float rim=pow(1.-max(dot(n,v),0.),4.);
        col+=vec3(.008,.025,.07)*lit;
        col=mix(col,vec3(.15,.38,.95)*(lit+.02),clamp(rim*.9,0.,1.));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  // Horizon sits about 14 degrees below eye level when looking toward -z.
  earth.position.set(0, -Math.cos(0.42), -Math.sin(0.42)).multiplyScalar(R / Math.sin(0.93));
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.035, 128, 96), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uSun: { value: sun } },
    vertexShader: vs,
    fragmentShader: `uniform vec3 uSun; varying vec3 vN; varying vec3 vW; void main(){ vec3 v=normalize(cameraPosition-vW); float f=clamp(-dot(normalize(vN),v)*3.9,0.,1.);
      float l=smoothstep(-.3,.5,dot(normalize(vN),uSun)); gl_FragColor=vec4(vec3(.18,.45,1.)*pow(f,3.)*1.5*(l+.04),1.); }`,
  }));
  atmo.position.copy(earth.position);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(34, 48, 32), new THREE.ShaderMaterial({
    defines: { OCT: 5 }, uniforms: { uSun: { value: sun } }, vertexShader: vs,
    fragmentShader: `uniform vec3 uSun; varying vec3 vN; varying vec3 vP; varying vec3 vW; ${NOISE}
      void main(){ float h=fbm(vP*3.); float c2=fbm(vP*14.); vec3 c=mix(vec3(.16,.155,.15),vec3(.55,.53,.5),smoothstep(.38,.62,h))*(.75+.5*c2); gl_FragColor=vec4(c*smoothstep(-.05,.6,dot(normalize(vN),uSun))*1.2+.003,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }));
  moon.position.set(-520, 180, -1300);
  g.add(earth, atmo, moon);

  // Reflection environment: black sky, blue planet below, hard sun.
  let env = null;
  if (renderer) {
    const s = new THREE.Scene(), sg = new THREE.SphereGeometry(10, 48, 24), col = [], c = new THREE.Color(), dir = V();
    for (let i = 0; i < sg.attributes.position.count; i++) {
      dir.fromBufferAttribute(sg.attributes.position, i).normalize();
      const e = 1 - THREE.MathUtils.smoothstep(dir.y, -0.45, -0.2);
      c.setRGB(0.02, 0.025, 0.04).lerp(new THREE.Color(0.12, 0.2, 0.4), e);
      c.addScalar(Math.exp(-(((dir.y + 0.25) / 0.06) ** 2)) * 0.5);
      col.push(c.r, c.g, c.b);
    }
    sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    s.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const lampM = new THREE.Mesh(new THREE.SphereGeometry(1.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 13, 12) }));
    lampM.position.copy(sun).multiplyScalar(8); s.add(lampM);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.7, 3), side: THREE.DoubleSide }));
    strip.position.set(-3, 7, -3); strip.lookAt(0, 0, 0); s.add(strip);
    const pm = new THREE.PMREMGenerator(renderer);
    env = pm.fromScene(s, 0.03).texture; pm.dispose();
  }
  g.userData = { earth, sun, env };
  g.visible = false;
  return g;
}

export class LaunchShow {
  constructor(view, hooks = {}) {
    this.v = view; this.c = view.complex; this.hooks = hooks;
    this.t = 0; this.fired = new Set(); this.acc = 0;
    this.cam = { pos: V(), at: V(), fov: 45, roll: 0 };
  }
  start(from = 0) {
    const v = this.v, c = this.c;
    v.space ||= buildSpace(v.q.fx < 0.3 ? 3 : v.q.fx < 0.8 ? 5 : 6, v.q.lite ? null : v.renderer);
    if (!v.space.parent) v.scene.add(v.space);
    this.saved = { sun: v.sun.color.clone(), si: v.sun.intensity, hi: v.hemi.intensity, env: v.scene.environmentIntensity, fog: [v.scene.fog.near, v.scene.fog.far], hc: v.hemi.color.clone(), hg: v.hemi.groundColor.clone() };
    v.cinematic = true; v.inSpace = false; v.override = this.cam;
    v.overlay.visible = false; v.badges.visible = false;
    c.reset();
    c.setStage(5); c.setCar(5); c.parkCar(false);
    for (const f of c.fairing) f.visible = false;
    this.base = c.root.position.clone().add(PAD);
    this.t = 0; this.fired.clear(); this.shift = 0; this.frameShift = 0;
    this.flame2 ||= makeFlame();
    this.flame2.visible = false;
    this.done = false;
    if (from > 0) this.seek(from);
  }
  seek(t) {
    // Fast-forward, simulating only the last moments for particles.
    const warm = Math.max(this.t, t - 2.5);
    this.silent = true;
    while (this.t < warm) this.update(Math.min(0.25, warm - this.t), true);
    this.silent = false;
    this.mute = true;
    while (this.t < t - 1e-6) { const d = Math.min(1 / 20, t - this.t); this.update(d); this.v.smoke.update(d); this.v.sparks.update(d); }
    this.mute = false;
  }
  cue(name, at) {
    if (this.t >= at && !this.fired.has(name)) { this.fired.add(name); if (!this.silent) this.hooks.cue?.(name, !!this.mute); }
  }
  alt(t) { const u = Math.max(0, t - L.lift); return 2.2 * u * u + 0.55 * u * u * u; }

  enterSpace() {
    const v = this.v, c = this.c;
    v.inSpace = true;
    v.smoke.clear(); v.sparks.clear();
    v.world.root.visible = false; v.factory.visible = false; v.hideFactory = true;
    for (const ch of c.root.children) ch.visible = ch === c.light;
    v.space.visible = true;
    v.scene.add(c.rocket);
    c.rocket.visible = true;
    c.rocket.position.copy(SPACE); c.rocket.rotation.set(0, 0, -1.15);
    c.rocket.updateMatrixWorld(true);
    v.sky.material.uniforms.uSpace.value = 1;
    v.sky.material.uniforms.uSun.value.copy(v.space.userData.sun);
    v.sun.color.set('#fff4e6'); v.sun.intensity = 3.4;
    v.sun.target.position.copy(SPACE); v.sun.position.copy(SPACE).addScaledVector(v.space.userData.sun, 80);
    v.hemi.color.set('#6070a0'); v.hemi.groundColor.set('#34508a'); v.hemi.intensity = v.q.lite ? 1.6 : 0.55;
    if (v.space.userData.env) { v.scene.environment = v.space.userData.env; v.scene.environmentIntensity = 0.9; }
    v.scene.fog.near = 1e5; v.scene.fog.far = 2e5;
    c.light.intensity = 0;
    this.flame2.position.set(0, 7.7, 0); c.upper.add(this.flame2);
  }

  update(dt, dry = false) {
    const v = this.v, c = this.c, cam = this.cam;
    this.t += dt;
    const t = this.t;
    this.cue('load', 0.01);
    this.cue('3', L.count); this.cue('2', L.count + 1); this.cue('1', L.count + 2);
    this.cue('ignite', L.ignite); this.cue('lift', L.lift); this.cue('stage', L.stage); this.cue('fairing', L.fairing); this.cue('orbit', L.orbit);
    if (t >= L.clouds + 2.2 && !v.inSpace) this.enterSpace();
    const B = this.base;
    let fade = 0, fadeCol = 1;

    if (!v.inSpace) {
      // --- loading the car
      const u = ease(seg(t, 0.6, 3.4));
      if (t < 3.4) {
        const top = V(PAD.x, PAD.y + CAR_MOUNT_Y, PAD.z), g0 = V(GARAGE.x, 0.54, GARAGE.z);
        const lift = ease(seg(t, 0.4, 2.6)), slide = ease(seg(t, 1.6, 3.4));
        c.car.position.set(g0.x + (top.x - g0.x) * slide, g0.y + (top.y - g0.y) * lift + Math.sin(u * Math.PI) * 1.5, g0.z + (top.z - g0.z) * slide);
        c.car.rotation.y = -Math.PI / 4 + (0.6 + Math.PI / 4) * ease(seg(t, 0.6, 3.2)) + Math.sin(u * Math.PI) * 0.6;
        c.carTilt.rotation.z = 1.05 * ease(seg(t, 2.2, 3.4));
        c.carTilt.position.set(0.25 * slide, -0.2 * slide, 0);
        if (!dry && t > 0.4) for (let i = 0; i < 2; i++) {
          const w = c.car.getWorldPosition(V());
          v.sparks.add({ x: w.x + (Math.random() - 0.5) * 1.6, y: w.y, z: w.z + (Math.random() - 0.5), vy: -3 - Math.random() * 2, life: 0.5, s0: 0.16, s1: 0.02, r: 0.6, g: 1.8, b: 3 });
        }
      } else if (c.car.parent !== c.upper) c.parkCar(true);
      const close = ease(seg(t, 3.3, 4.3));
      c.fairing.forEach((f, i) => { f.visible = t > 3.2; const s = i ? -1 : 1; f.position.x = s * (1 - close) * 3; });
      this.cue('close', 4.25);
      for (const a of c.arms) a.rotation.y = a.userData.base + ease(seg(t, L.count + 0.5, L.ignite)) * 1.5;

      // --- ascent
      const h = this.alt(t);
      c.rocket.position.set(PAD.x + h * h * 0.0004, PAD.y + h, PAD.z);
      c.rocket.rotation.z = -Math.min(0.3, h * 0.0012);
      const burn = seg(t, L.ignite, L.ignite + 0.8);
      c.flame.visible = burn > 0;
      const fl = 0.9 + Math.sin(t * 60) * 0.06 + Math.sin(t * 37) * 0.05;
      c.flame.scale.set(burn * (1 + h * 0.004), Math.max(0.01, burn * fl * Math.min(1.6, 0.35 + h * 0.08)), burn * (1 + h * 0.004));
      for (const f of c.flame.children) f.material.uniforms.uT.value = t;
      c.light.position.set(c.rocket.position.x + 1.5, Math.max(3, c.rocket.position.y - 3), c.rocket.position.z + 3);
      c.light.intensity = burn * 160 * fl * (0.4 + 0.6 * v.flash);
      const R = c.rocket.getWorldPosition(V());

      if (!dry) {
        const q = Math.max(0.45, v.q.fx);
        this.acc += dt * 60 * q;
        const n = Math.floor(this.acc); this.acc -= n;
        for (let i = 0; i < n; i++) {
          const r = Math.random;
          if (t > L.count - 1 && t < L.ignite && i % 3 === 0) { // venting
            const a = r() * 6.28;
            v.smoke.add({ x: R.x + Math.cos(a) * 1.3, y: R.y + 9, z: R.z + Math.sin(a) * 1.3, vx: Math.cos(a) * 1.5, vy: -1.2, vz: Math.sin(a) * 1.5, life: 1.8, s0: 0.3, s1: 1.3, r: 0.95, g: 0.95, b: 1, a: 0.5, drag: 1 });
          }
          if (burn > 0 && h < 45) {
            for (let k = 0; k < (h < 15 || i % 2 ? 1 : 0); k++) {
              // Two opposed plumes out of the flame trench, plus a skirt.
              const side = r() < 0.5 ? -0.5 : Math.PI - 0.5, a = side + (r() - 0.5) * (r() < 0.8 ? 0.9 : 2.4), s = 8 + r() * 16, g = 0.34 + r() * 0.3;
              v.smoke.add({ x: B.x + Math.cos(a) * 2, y: 1 + r() * 1.5, z: B.z + Math.sin(a) * 2, vx: Math.cos(a) * s, vy: 0.5 + r() * 3.5, vz: Math.sin(a) * s, life: 3.5 + r() * 3, s0: 1.2 + r() * 0.8, s1: 3.5 + r() * 3.5,
                r: 1.5, g: 0.6, b: 0.22, r1: g, g1: g * 0.93, b1: g * 0.86, ck: 5, a: 0.95, drag: 1.7, grav: -0.6, hold: true });
            }
          }
          if (burn > 0 && h > 4) {
            for (let k = 0; k < 2; k++) {
              const back = (r() * dt * (4.4 * (t - L.lift) + 1.65 * (t - L.lift) ** 2));
              v.smoke.add({ x: R.x + (r() - 0.5) * 1.5, y: R.y - 6 - back, z: R.z + (r() - 0.5) * 1.5, vx: (r() - 0.5) * 3, vy: -2, vz: (r() - 0.5) * 3, life: 5, s0: 2.2, s1: 6 + r() * 3,
                r: 1.5, g: 0.65, b: 0.25, r1: 0.62, g1: 0.6, b1: 0.6, ck: 9, a: 0.85, drag: 1, hold: true });
            }
          }
          if (burn > 0 && i % 2 === 0) v.sparks.add({ x: R.x, y: R.y - 1, z: R.z, vx: (r() - 0.5) * 14, vy: -10 - r() * 15, vz: (r() - 0.5) * 14, life: 0.7, s0: 0.35, s1: 0.05, r: 4, g: 1.8, b: 0.5, drag: 1, floor: 0.5 });
        }
        // cloud deck to punch through
        if (t > L.clouds - 2.5 && !this.deck) {
          this.deck = true;
          const top = this.alt(L.clouds + 2.0);
          for (let i = 0; i < 220 * q; i++) {
            const a = Math.random() * 6.28, d = 10 + Math.random() * 110;
            v.smoke.add({ x: B.x + top * top * 0.0004 + Math.cos(a) * d, y: top - 30 + Math.random() * 50, z: B.z + Math.sin(a) * d, life: 8, s0: 10 + Math.random() * 18, r: 1, g: 0.97, b: 0.94, a: 1, hold: true, fin: 3 });
          }
        }
        if (burn > 0) {
          v.sparks.glow(R.x, R.y - 3, R.z, 7 * fl, 1.4, 0.55, 0.15, 0.4 * burn);
          v.sparks.glow(R.x, R.y - 1.2, R.z, 2.6, 2.4, 1.6, 0.9, 0.7 * burn);
          if (h < 30) v.sparks.glow(B.x, 2, B.z, 12, 1.4, 0.5, 0.12, 0.35 * burn * (1 - h / 30));
        }
      }
      if (F.on.shake && t > L.ignite && t < L.lift + 4) v.trauma = Math.max(v.trauma, (t < L.lift ? 0.73 : 1) * F.traumaIgnition * (1 - seg(t, L.lift + 1.5, L.lift + 4) * 0.7));
      else if (t >= L.lift) v.trauma = Math.max(v.trauma, 0.22);

      // --- cameras
      const portrait = v.w < v.h ? 1.5 : 1;
      if (t < L.count) {
        const k = ease(seg(t, 0, L.count));
        const carW = c.car.getWorldPosition(V());
        const a = 0.15 + k * 0.4, d = (4.6 + k * k * 23.4) * portrait;
        cam.at.copy(carW).add(V(0, 0.4, 0)).lerp(V(B.x, B.y + 8, B.z), ease(seg(t, 2.8, 4.5)));
        cam.pos.set(cam.at.x + Math.sin(a) * d, cam.at.y + 1.9 + k * 2, cam.at.z + Math.cos(a) * d);
        cam.fov = 42;
      } else if (t < L.lift + 2.2) {
        const k = seg(t, L.count, L.lift + 2.2);
        const a = 0.35 + k * 0.35, d = (30 - k * 6) * portrait;
        cam.pos.set(B.x + Math.sin(a) * d, 6.5 + k * 2, B.z + Math.cos(a) * d);
        cam.at.set(R.x, R.y + 8.5 - k * 2, R.z);
        cam.fov = 50;
      } else {
        const k = seg(t, L.lift + 2.2, L.clouds + 2.2);
        const a = 2.2 + k * 1.3, d = (26 + k * 8) * portrait;
        cam.pos.set(R.x + Math.sin(a) * d, R.y + 16 - k * 22, R.z + Math.cos(a) * d);
        cam.at.set(R.x, R.y + 7, R.z);
        cam.fov = 55;
      }
      // Clear any machines standing between the lens and the subject.
      const cp = cam.pos, ca = cam.at;
      v.cutaway = cp.y > 14 ? null : (x, z) => {
        const dx = ca.x - cp.x, dz = ca.z - cp.z, l2 = dx * dx + dz * dz;
        const u2 = clamp(((x - cp.x) * dx + (z - cp.z) * dz) / l2, -0.2, 1);
        return Math.hypot(x - cp.x - dx * u2, z - cp.z - dz * u2) < 4.5;
      };
      const sp = seg(t, L.clouds, L.clouds + 2.2);
      v.sky.material.uniforms.uSpace.value = sp * 0.5;
      v.scene.fog.far = 520 + h * 6; v.scene.fog.near = 90 + h * 2;
      fade = ease(seg(t, L.clouds + 1.5, L.clouds + 2.2));
    } else {
      // --- space
      const t0 = L.clouds + 2.2;
      fade = 1 - ease(seg(t, t0, t0 + 0.8));
      const sep = Math.max(0, t - L.stage), fair = Math.max(0, t - L.fairing);
      c.lower.position.set(-sep * 0.5, -sep * sep * 1.6 - sep * 1.5, sep * 0.3);
      c.lower.rotation.z = sep * 0.12;
      c.flame.visible = t < L.stage;
      c.flame.scale.set(0.9, 1.0, 0.9);
      c.flame.children[0].material.uniforms.uA.value = 0.45; c.flame.children[1].material.uniforms.uA.value = 0.5;
      for (const f of [...c.flame.children, ...this.flame2.children]) f.material.uniforms.uT.value = t;
      const b2 = seg(t, L.stage + 0.5, L.stage + 1) * (1 - seg(t, L.orbit - 0.6, L.orbit));
      this.flame2.visible = b2 > 0.01;
      this.flame2.scale.set(1.3 * b2, 1.1 * b2, 1.3 * b2);
      c.fairing.forEach((f, i) => {
        const s = i ? -1 : 1;
        f.position.set(s * (fair * 2.2 + fair * fair * 0.8), -fair * fair * 1.2, 0);
        // rotate about the fairing's own middle
        const ang = -s * fair * 0.5;
        f.rotation.z = ang;
        f.position.x += Math.sin(ang) * 15; f.position.y += 15 - Math.cos(ang) * 15;
        f.visible = fair < 6;
      });
      c.lower.visible = sep < 6;
      if (!dry && sep > 0 && !this.sepFx) { this.sepFx = true; this.puff(c.rocket.localToWorld(V(0, 8.5, 0)), 26); }
      if (!dry && fair > 0 && !this.fairFx) { this.fairFx = true; this.puff(c.rocket.localToWorld(V(0, 14, 0)), 18); }
      if (dry) { if (sep > 0) this.sepFx = true; if (fair > 0) this.fairFx = true; }

      // release the car
      const rel = Math.max(0, t - (L.orbit - 0.8));
      const mountW = c.rocket.localToWorld(V(0, CAR_MOUNT_Y, 0));
      if (rel > 0) {
        if (c.car.parent !== v.scene) { v.scene.attach(c.car); this.carFrom = { p: c.car.position.clone(), q: c.car.quaternion.clone() }; }
        const k = ease(clamp(rel / 4));
        const drift = V(6, 3.5, 2).multiplyScalar(k);
        c.car.position.copy(this.carFrom.p).add(drift);
        c.car.position.y += Math.sin(t * 0.8) * 0.08;
        const target = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.10 + 0.05 * Math.sin(t * 0.5), -0.75 + Math.sin(rel * 0.12) * 0.5, 0.08 + 0.04 * Math.sin(t * 0.7), 'YXZ'));
        c.car.quaternion.copy(this.carFrom.q).slerp(target, k);
        c.carTilt.rotation.z = 1.05 * (1 - k);
        c.carTilt.position.set(0.25 * (1 - k), -0.2 - 0.2 * k, 0);
        // upper stage falls behind
        const away = rel * rel * 0.5;
        c.upper.position.y = -away - rel;
        c.upper.visible = rel < 8;
      }
      v.space.userData.earth.rotation.y = t * 0.004;
      const portrait = v.w < v.h ? 1.6 : 1;
      if (t < L.fairing - 0.4) {
        const k = seg(t, t0, L.fairing);
        const mid = c.rocket.localToWorld(V(0, 9, 0));
        cam.at.copy(mid);
        cam.pos.copy(mid).add(V(-12 + k * 14, 5 - k * 2, 22 * portrait));
        cam.fov = 50;
      } else if (t < L.orbit) {
        const k = seg(t, L.fairing - 0.4, L.orbit);
        cam.at.copy(mountW);
        cam.pos.copy(mountW).add(V(5 - k * 6, 3, 8.5 * portrait));
        cam.fov = 45;
      } else {
        const k = (t - L.orbit) / (L.end - L.orbit), e = ease(clamp(k));
        // Sweep in, then drift gently so the planet stays in frame.
        const a = -0.75 + e * 1.15 + (k > 1 ? Math.sin((k - 1) * 1.2) * 0.35 : 0), d = (7.5 - ease(clamp(k * 1.3)) * 3.3) * portrait;
        const carW = c.car.position;
        this.frameShift = (this.frameShift || 0) + ((this.shift || 0) - (this.frameShift || 0)) * (1 - Math.exp(-2.5 * Math.max(dt, 0)));
        cam.at.copy(carW).add(V(0, 0.05, 0));
        cam.pos.set(carW.x + Math.sin(a) * d, carW.y + d * (0.36 - 0.14 * e), carW.z + Math.cos(a) * d);
        if (this.frameShift > 0.001) {
          const right = V(Math.cos(a), 0, -Math.sin(a));
          if (v.w > v.h) cam.at.addScaledVector(right, this.frameShift * d * 0.3); else cam.at.y -= this.frameShift * d * 0.28;
        }
        cam.fov = 42;
        cam.roll = Math.sin(Math.min(k, 1) * 3.14) * 0.05;
      }
      if (t < L.orbit) cam.roll = 0;
    }
    // With flashes reduced the cut dips to a dim tone instead of white.
    this.setFade(fade, v.flash < 0.5 ? 0.05 : fadeCol);
    if (t >= L.end && !this.done) { this.done = true; this.hooks.cue?.('end', false); }
  }
  puff(p, n) {
    for (let i = 0; i < n; i++) {
      const d = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(3 + Math.random() * 5);
      this.v.smoke.add({ x: p.x, y: p.y, z: p.z, vx: d.x, vy: d.y, vz: d.z, life: 1.1, s0: 0.25, s1: 1.1, r: 0.9, g: 0.9, b: 1, a: 0.35, drag: 2.5 });
      this.v.sparks.add({ x: p.x, y: p.y, z: p.z, vx: d.x * 2, vy: d.y * 2, vz: d.z * 2, life: 0.6, s0: 0.15, s1: 0.02, r: 3, g: 2.4, b: 1.6 });
    }
  }
  setFade(f, w = 1) {
    this.fade = f;
    if (this.v.post) { this.v.post.u.fade.value = f; this.v.post.u.fadeCol.value.setScalar(w); }
    else this.hooks.fade?.(f);
  }
  stop() {
    const v = this.v, c = this.c, s = this.saved;
    if (!s) return;
    this.saved = null;
    v.smoke.clear(); v.sparks.clear();
    v.space.visible = false;
    v.world.root.visible = true; v.factory.visible = true; v.hideFactory = false;
    for (const ch of c.root.children) ch.visible = true;
    this.flame2.removeFromParent();
    c.reset();
    v.sky.material.uniforms.uSpace.value = 0;
    v.sky.material.uniforms.uSun.value.copy(v.sunDir);
    v.sun.color.copy(s.sun); v.sun.intensity = s.si; v.hemi.intensity = s.hi; v.hemi.color.copy(s.hc); v.hemi.groundColor.copy(s.hg);
    v.scene.environmentIntensity = s.env; if (v.env) v.scene.environment = v.env;
    [v.scene.fog.near, v.scene.fog.far] = s.fog;
    v.cutaway = null; v.cinematic = false; v.inSpace = false; v.override = null; v.trauma = 0;
    v.overlay.visible = true; v.badges.visible = true;
    this.deck = this.sepFx = this.fairFx = false;
    c.flame.children[0].material.uniforms.uA.value = 1; c.flame.children[1].material.uniforms.uA.value = 1.2;
    this.cam.roll = 0;
    this.setFade(0);
    v.syncComplex(false);
  }
}
