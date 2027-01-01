// Renderer, camera and every bit of presentation driven by sim events.
import * as THREE from 'three';
import { T } from './tuning.js';
import { U, toyMaterial, Kit, G } from './kit.js';
import { FrogRig, dampF as damp } from './frog.js';
import { Scenery, WATER_Y } from './world.js';
import { Particles, SHAPE } from './fx.js';
import { LOOKS } from './scenery.js';
import { heronGeos, model } from './models.js';
import { SKINS } from './skins.js';
import { HALF, clamp, isWater, rng, itemX, nextVehicle, timeToHit, vehicleAt } from './course.js';
import { DIRS, arc } from './sim.js';

export const YAW = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };
const QUALITY = {
  low: { ratio: 0.85, maxPx: 900_000, shadow: 0, density: 0.5 },
  medium: { ratio: 1.25, maxPx: 1_600_000, shadow: 1024, density: 0.8 },
  high: { ratio: 2, maxPx: 3_700_000, shadow: 2048, density: 1 },
};
const col = new THREE.Color();
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3();

export function surfaceY(lane) {
  if (!lane) return 0;
  if (lane.type === 'river') return WATER_Y + (lane.items[0]?.kind === 'log' ? 0.36 : lane.items[0]?.kind === 'turtles' ? 0.3 : lane.items[0]?.kind === 'floe' ? 0.21 : 0.24);
  if (lane.type === 'pond') return WATER_Y + 0.1;
  if (lane.type === 'road') return -0.04;
  if (lane.type === 'rail') return 0.1;
  return 0;
}

function detectSoftware(gl) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return /swiftshader|llvmpipe|software|softpipe/i.test(String(name));
  } catch { return false; }
}

export class View {
  constructor(canvas, { quality = 'auto', capture = false, overlay = null } = {}) {
    this.canvas = canvas;
    this.capture = capture;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: capture, stencil: false }));
    this.software = detectSoftware(r.getContext());
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xcdeeff, 30, 80);
    this.scene.background = new THREE.Color(0xcdeeff);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.3, 220);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: new THREE.Color() }, uLow: { value: this.scene.fog.color }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uNight: { value: 0 }, uTime: U.uTime },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uTop, uLow, uSun, uSunC; uniform float uNight, uTime; varying vec3 vD;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec3 d = normalize(vD); float y = max(d.y, 0.0);
          vec3 c = mix(uLow, uTop, pow(smoothstep(0.0, 0.6, y), 0.7));
          float s = max(dot(d, normalize(vec3(uSun.x, 0.35, -0.6))), 0.0);
          c += uSunC * (pow(s, 8.0) * 0.25 + smoothstep(0.9975, 0.998, s) * 0.8) * (1.0 - uNight * 0.5);
          vec2 uv = d.xz / (y + 0.12);
          float cl = n(uv * 1.3 + uTime * 0.01) * 0.6 + n(uv * 3.1) * 0.3 + n(uv * 7.0) * 0.1;
          cl = smoothstep(0.52, 0.7, cl) * smoothstep(0.02, 0.2, y);
          c = mix(c, mix(vec3(1.0), uLow * 1.6, uNight), cl * (0.85 - uNight * 0.5));
          vec2 g = floor(d.xz / (y + 0.3) * 90.0);
          c += step(0.996, h(g)) * uNight * smoothstep(0.1, 0.4, y);
          // Rolling far hills.
          float a = atan(d.z, d.x);
          float hill = 0.035 + 0.03 * sin(a * 5.0) + 0.02 * sin(a * 13.0 + 1.0) + 0.012 * sin(a * 29.0);
          c = mix(c, mix(uLow, uTop, 0.35) * 0.92, smoothstep(hill + 0.004, hill, d.y) * step(-0.2, d.y) * 0.8);
          c = mix(c, uLow, smoothstep(0.03, -0.02, d.y));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 1.5);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -17; sc.right = 17; sc.top = 17; sc.bottom = -17; sc.near = 1; sc.far = 70;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 2;
    this.scene.add(this.hemi, this.sun, this.sun.target);

    this.mat = toyMaterial({ rim: 0.8 });
    this.rand = rng(1234);
    this.fx = new Particles(this.scene, this.rand);
    this.scenery = new Scenery(this.scene, this.mat);
    this.rigs = new Map();
    this.overlay = overlay;
    this.settings = { shake: 1, flash: 1, motion: 1 };
    this.cam = { x: 0, row: 0, kick: 0, zoom: 1, mode: 'play', orbit: 0 };
    this.trauma = 0;
    this.time = 0;
    this.look = null;
    this.scale = 1; // adaptive resolution
    this.halfSpan = 20; this.cx = 0;
    this.makeHelpers();
    this.hooks = this.makeHooks();
    this.setQuality(quality);
  }

  setQuality(q) {
    this.qualityName = q;
    const mobile = Math.min(screen.width, screen.height) < 700;
    const auto = this.capture ? 'high' : this.software ? 'low' : mobile ? 'medium' : 'high';
    const Q = (this.q = QUALITY[q === 'auto' ? auto : q] ?? QUALITY.medium);
    const shadows = Q.shadow > 0;
    if (this.sun.castShadow !== shadows) {
      this.sun.castShadow = shadows;
      this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    }
    if (shadows && this.sun.shadow.mapSize.x !== Q.shadow) {
      this.sun.shadow.mapSize.set(Q.shadow, Q.shadow);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    if (this.scenery.density !== Q.density || this.scenery.shadows !== shadows) {
      this.scenery.density = Q.density;
      this.scenery.shadows = shadows;
      this.scenery.clear();
    }
    this.fx.density = Q.density;
    this.scale = this.software && !this.capture && q === 'auto' ? 0.6 : 1;
    this.resize();
  }

  resize(w = window.innerWidth, h = window.innerHeight) {
    this.w = w; this.h = h;
    let ratio = Math.min(window.devicePixelRatio || 1, this.q.ratio);
    if (this.capture) ratio = 1;
    else {
      ratio = Math.min(ratio, Math.sqrt(this.q.maxPx / (w * h)));
      ratio *= this.scale;
    }
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  adapt(dt) {
    if (this.capture || this.qualityName !== 'auto') return;
    this.avg = this.avg ? this.avg + (dt - this.avg) * 0.05 : dt;
    this.adaptT = (this.adaptT ?? 0) + dt;
    if (this.adaptT < 2) return;
    if (this.avg > 1 / 40 && this.scale > 0.55) { this.scale = Math.max(0.55, this.scale - 0.15); this.adaptT = 0; this.resize(); }
    else if (this.avg < 1 / 57 && this.scale < 1 && this.adaptT > 6 && !this.software) { this.scale = Math.min(1, this.scale + 0.1); this.adaptT = 0; this.resize(); }
  }

  // ------------------------------------------------------------ helpers
  makeHelpers() {
    const add = (geo, mat, order = 4) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; m.visible = false; m.frustumCulled = false; this.scene.add(m); return m; };
    const basic = (color, opacity = 1, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, ...extra });
    // Landing marker: a ring plus either a dot (safe) or a cross (danger).
    const flat = g => g.rotateX(-Math.PI / 2);
    this.markMat = basic(0xffffff, 0.95, { depthTest: false });
    this.marker = new THREE.Group();
    const ring = new THREE.Mesh(flat(new THREE.RingGeometry(0.36, 0.5, 28)), this.markMat);
    const fill = new THREE.Mesh(flat(new THREE.CircleGeometry(0.36, 24)), (this.fillMat = basic(0xffffff, 0.3, { depthTest: false })));
    this.markDot = new THREE.Mesh(flat(new THREE.CircleGeometry(0.13, 16)), this.markMat);
    this.markX = new THREE.Group();
    for (const a of [-0.78, 0.78]) { const b = new THREE.Mesh(flat(new THREE.PlaneGeometry(0.56, 0.12)), this.markMat); b.rotation.y = a; this.markX.add(b); }
    this.marker.add(fill, ring, this.markDot, this.markX);
    this.marker.traverse(o => (o.renderOrder = 8));
    this.marker.visible = false;
    this.scene.add(this.marker);
    this.dots = Array.from({ length: 9 }, () => add(new THREE.SphereGeometry(0.07, 8, 6), this.markMat, 8));

    // Tongue.
    const tg = new THREE.CylinderGeometry(0.055, 0.07, 1, 8, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    this.tongueMat = new THREE.MeshLambertMaterial({ color: 0xff5a8a, emissive: 0x801030 });
    this.tongueGeo = tg;
    this.tipGeo = new THREE.SphereGeometry(0.11, 10, 8);

    this.halo = add(flat(new THREE.RingGeometry(0.5, 0.6, 32)), basic(0xffffff, 0.8), 3);
    // A chevron over the player whenever tall traffic hides them.
    const chev = new THREE.Shape([new THREE.Vector2(-0.3, 0.2), new THREE.Vector2(0, -0.15), new THREE.Vector2(0.3, 0.2), new THREE.Vector2(0.3, 0.42), new THREE.Vector2(0, 0.1), new THREE.Vector2(-0.3, 0.42)]);
    this.ghost = add(new THREE.ShapeGeometry(chev), basic(0xffffff, 0.95, { depthTest: false, side: THREE.DoubleSide }), 9);

    // Shield bubble.
    this.bubble = add(new THREE.SphereGeometry(0.62, 20, 14), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: U.uTime },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'uniform float uTime; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.-abs(dot(vN,vV)),2.); vec3 c = .6+.4*cos(uTime*2.+f*5.+vN.y*3.+vec3(0.,2.,4.)); float s = smoothstep(.93,.97,dot(vN,normalize(vec3(-.5,.6,.6)))); gl_FragColor = vec4(mix(vec3(.6,.9,1.),c,.5)+s, f*.8+.08+s); }',
    }), 6);

    // Target brackets for whatever the tongue would take.
    const br = new Kit();
    for (let i = 0; i < 4; i++) br.add(G.torus(0.12, 4, 6, 0.9), 0xffffff, 0, 0, 0, 0.42, 0.42, 0.42, 0, 0, i * Math.PI / 2 + 0.33);
    this.reticle = add(br.build(), basic(0xffe23d, 0.95, { depthTest: false }), 8);

    // Heron shadow line.
    this.danger = add(flat(new THREE.PlaneGeometry(80, 14)).translate(0, 0, 7), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, uniforms: { uTime: U.uTime, uA: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uTime; uniform float uA; varying vec3 vP;
        void main(){ float d = vP.z; float edge = sin(vP.x*2.2+uTime*3.)*.12 + sin(vP.x*5.1-uTime*2.)*.06;
        float a = smoothstep(-0.1+edge, 0.5+edge, d); float stripes = step(.5, fract((vP.x + d)*0.8 - uTime*.8));
        float lip = smoothstep(.55,.0,abs(d-.25-edge));
        vec3 c = mix(vec3(.16,.05,.22), vec3(1.,.25,.3), lip*.9);
        gl_FragColor = vec4(c, (a*(.42+.06*stripes) + lip*.35)*uA); }`,
    }), 1);
    this.danger.material.depthTest = true;

    // Heron.
    const hg = heronGeos();
    this.heron = new THREE.Group();
    const hm = (g, p = this.heron) => { const m = new THREE.Mesh(g, this.mat); m.castShadow = true; p.add(m); return m; };
    this.heronBody = new THREE.Group(); this.heron.add(this.heronBody);
    hm(hg.body, this.heronBody);
    this.heronNeck = Array.from({ length: 9 }, () => hm(hg.neck));
    this.heronHead = hm(hg.head);
    this.heronWings = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.6, 0.3, -0.2); p.scale.x = s; this.heronBody.add(p); const w = hm(hg.wing, p); return w; });
    this.heron.visible = false;
    this.scene.add(this.heron);
    this.heronX = 0; this.peck = 0;

    // Personal best flag.
    this.flag = new THREE.Group();
    const fg = model('bestflag', k => {
      k.cyl(0xffffff, 0, 1.1, 0, 0.04, 2.2, 1, 6);
      k.ball(0xffd21f, 0, 2.25, 0, 0.09);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.box((i + j) % 2 ? 0x2a2a3a : 0xffd21f, 0.14 + i * 0.2, 2.05 - j * 0.2, 0, 0.2, 0.2, 0.03);
    });
    const fm = new THREE.Mesh(fg, this.mat); fm.castShadow = true;
    this.flag.add(fm);
    const line = new THREE.Mesh(flat(new THREE.PlaneGeometry(11, 0.12)), basic(0xffd21f, 0.7));
    line.position.set(HALF + 0.9, 0.16, 0);
    this.flag.add(line);
    this.flag.visible = false;
    this.scene.add(this.flag);
  }

  makeHooks() {
    const fx = this.fx;
    const put = (layer, x, y, z, s, c, a, shape, rot = 0) => { col.set(c); layer.put(x, y, z, s, col.r, col.g, col.b, a, shape, rot); };
    this.put = put;
    return {
      hotAnchor: -1,
      shadowCar: (x, z, len) => {
        const a = this.sun.castShadow ? 0.22 : 0.4;
        const n = Math.max(1, Math.round(len / 0.9));
        for (let i = 0; i < n; i++) fx.flat.put(x - len / 2 + (i + 0.5) * (len / n), -0.02, z + 0.05, 1.35, 0.02, 0.02, 0.06, a, SHAPE.soft);
      },
      pool: l => put(fx.flatGlow, l[0], 0.03, l[1], l[3], l[2], 0.3 * (l[4] ?? 1), SHAPE.glow),
      headlight: (x, z) => { put(fx.flatGlow, x, 0.0, z, 2.3, 0xffe2a0, 0.32, SHAPE.glow); },
      wake: (x, z, len, dir) => {
        const y = WATER_Y + 0.02;
        fx.flat.put(x - dir * (len / 2 + 0.3), y, z, 1.1, 1, 1, 1, 0.22, SHAPE.soft);
        fx.flat.put(x + dir * (len / 2), y, z, 0.95, 1, 1, 1, 0.3, SHAPE.soft);
      },
      bubbles: (x, z, len, dt) => {
        if (this.rand() < dt * 14) fx.emit({ x: x + (this.rand() - 0.5) * len, y: WATER_Y + 0.05, z: z + (this.rand() - 0.5) * 0.6, vy: 0.8, size: 0.16, size1: 0.05, life: 0.4, color: 0xffffff, a: 0.9 });
      },
      train: (x, z, lane, dt) => {
        if (Math.abs(x - this.cx) > 30) return;
        if (lane.biome !== 2 && lane.biome !== 3 && this.rand() < dt * 40) fx.emit({ x: x - lane.dir * 0.6, y: 2.1, z, vx: -lane.dir * 2, vy: 2.5, vz: (this.rand() - 0.5), size: 0.5, size1: 1.5, life: 0.9, color: 0xf0f0f0, a: 0.7, drag: 1 });
        if (this.rand() < dt * 30) fx.emit({ x, y: 0.2, z: z + (this.rand() < 0.5 ? -0.5 : 0.5), vx: lane.dir * 6, vy: 1, vz: (this.rand() - 0.5) * 3, size: 0.4, size1: 0.9, life: 0.5, color: 0xd8cfc0, a: 0.5, drag: 2 });
      },
      signal: (row, z, sig, lane, clock) => {
        const W = HALF + 0.5;
        for (const s of [-1, 1]) {
          if (s < 0 && this.scenery.course.row(row - 1).type === 'rail') continue;
          for (const i of [-1, 1]) {
            const on = sig > 0 && (Math.floor(clock * 6) % 2 === 0) === (i > 0);
            const x = s * (W + 0.7) + i * 0.16;
            if (on) { put(fx.glow, x, 1.45, z + 0.52, 1.5, 0xff2010, 0.9, SHAPE.glow); put(fx.alpha, x, 1.45, z + 0.52, 0.24, 0xff6040, 1, SHAPE.puff); }
            else put(fx.alpha, x, 1.45, z + 0.5, 0.18, 0x501010, 1, SHAPE.puff);
          }
        }
        if (sig > 0) {
          const pulse = 0.5 + 0.5 * Math.sin(clock * 18);
          const k = sig >= 2 ? 0.5 : 0.25 + sig * 0.5;
          for (let x = -HALF; x <= HALF; x += 1) put(fx.flatGlow, x, 0.17, z, 1.5, 0xff2a10, (0.18 + pulse * 0.22) * k * 1.6, SHAPE.glow);
        }
      },
      pickup: (kind, x, y, z, gx, gz, t) => {
        if (kind === 'fly') { put(fx.glow, x, y, z, 0.75, 0xc8ff3a, 0.35 + 0.15 * Math.sin(t * 8), SHAPE.glow); fx.flat.put(gx, 0.02, gz, 0.4, 0, 0, 0, 0.18, SHAPE.soft); return; }
        const c = kind === 'gold' ? 0xffc21f : kind === 'frenzy' ? 0xff4a6a : 0x5ac8ff;
        put(fx.glow, x, y, z, 1.9 + Math.sin(t * 5) * 0.2, c, 0.6, SHAPE.glow);
        put(fx.flatGlow, gx, 0.05, gz, 1.6, c, 0.5, SHAPE.glow);
        put(fx.flat, gx, 0.06, gz, 0.9 + (t % 1) * 0.6, c, 0.8 * (1 - (t % 1)), SHAPE.ring);
        if (kind === 'bubble') { put(fx.alpha, x, y, z, 0.72, 0xbfeaff, 0.75, SHAPE.ring); put(fx.alpha, x, y, z, 0.7, 0x9adfff, 0.25, SHAPE.puff); put(fx.alpha, x - 0.12, y + 0.14, z + 0.1, 0.14, 0xffffff, 0.9, SHAPE.puff); }
        for (let i = 0; i < 3; i++) { const a = t * 3 + i * 2.09; put(fx.glow, x + Math.cos(a) * 0.5, y + Math.sin(a * 1.3) * 0.3, z + Math.sin(a) * 0.5, 0.3, c, 1, SHAPE.star, t * 2); }
      },
      anchorGlow: (p, hot) => { put(fx.glow, p.x, p.y, p.z, 1.5 + hot, 0xffb02a, 0.35 + hot * 0.4, SHAPE.glow); },
    };
  }

  // ------------------------------------------------------------ session
  attach(rally, { best = 0 } = {}) {
    for (const r of this.rigs.values()) this.dropRig(r);
    this.rigs.clear();
    this.rally = rally;
    this.scenery.setCourse(rally.course);
    this.scenery.knocked.clear();
    this.fx.clear();
    this.trauma = 0;
    this.best = best;
    this.snapCam = true;
    this.look = null;
    this.overlay?.clear();
  }
  dropRig(r) {
    r.rig.dispose();
    if (r.tongue) this.scene.remove(r.tongue, r.tip);
    this.overlay?.drop(r);
  }
  rigFor(f) {
    let r = this.rigs.get(f.id);
    if (!r) {
      const rig = new FrogRig(f.skin, this.scene);
      rig.yaw = YAW[f.face] ?? Math.PI;
      r = { rig, f, y: 0, seen: true, tongue: null, tip: null, flashT: 0 };
      this.rigs.set(f.id, r);
    }
    r.f = f;
    return r;
  }

  // ------------------------------------------------------------ events
  onEvent(e) {
    const f = e.frog;
    if (!f || !this.rally) return;
    const me = f === this.rally.player;
    const r = this.rigs.get(f.id);
    const near = Math.abs(f.y - this.cam.row) < 16;
    if (!near && !me) return;
    const x = f.x, z = -f.y, lane = this.rally.course.row(Math.round(f.y));
    const L = LOOKS[lane.biome];
    const dustC = [0xf0e6c8, 0xe8c890, 0xa8a8d0, 0xffffff, 0xf8dca8][lane.biome];
    const fx = this.fx;
    switch (e.type) {
      case 'jump':
        if (!r) break;
        r.rig.kick(-T.takeoffKick * (e.kind === 'hop' ? 1 : 1.6));
        if (e.kind !== 'hop') { fx.dust(x, z, dustC, 8, 1.2); if (me) this.cam.kick = 1; }
        else if (me && !isWater(lane)) fx.dust(x, z, dustC, 2, 0.7);
        break;
      case 'land': {
        if (!r) break;
        const big = e.kind !== 'hop';
        r.rig.kick(T.landKick * (big ? 1.65 : 1));
        const y = surfaceY(lane);
        if (isWater(lane)) {
          const o = e.ride && this.scenery.find(lane.row, e.ride);
          if (o) o.dip = 1;
          fx.ring(x, WATER_Y + 0.03, z, 0.6, big ? 2.4 : 1.6, 0xffffff, 0.55, 0.7);
          if (big) fx.burst(8, x, y, z, { color: 0xe0f8ff, speed: 2.2, up: 3, grav: 14, size: 0.14, size1: 0.05, life: 0.45 });
        } else if (me || big) fx.dust(x, z, dustC, big ? 10 : 4, big ? 1.4 : 0.8);
        if (big && me) { this.shake(e.kind === 'leap' ? 0.12 + (e.tiles ?? 2) * 0.04 : 0.1); fx.ring(x, y + 0.05, z, 0.5, 2.2, 0xffffff, 0.3, 0.6); }
        if (lane.biome === 1 && big && lane.type === 'grass') fx.burst(6, x, 0.2, z, { color: L.flowers, speed: 2.5, up: 3.5, grav: 7, drag: 2, size: 0.22, size1: 0.18, life: 0.9, shape: SHAPE.leaf, vr: 8 });
        break;
      }
      case 'refuse': if (r) { r.rig.kick(3); r.bonkT = 0.18; } break;
      case 'nospring': if (r) r.rig.wobble = 0.5; break;
      case 'charged': if (r && me) { r.rig.kick(-2.5); fx.ring(x, surfaceY(lane) + 0.06, z, 1.3, 0.5, e.tiles === 4 ? 0xff7a2a : 0xffe23d, 0.22, 0.9); } break;
      case 'tongue': if (r) r.rig.kick(-2); break;
      case 'grab': if (r) { r.rig.kick(-4); if (e.kind !== 'rescue') fx.sparkle(e.x, 1, -e.row, 0xffd21f, 6, 2); } break;
      case 'flail': fx.splash(x, WATER_Y, z, 0.8); if (me) this.shake(0.2); break;
      case 'rescued': if (r) { r.rig.wobble = 1; fx.sparkle(x, 0.8, z, 0x9ae8ff, 8); } break;
      case 'bonk':
        if (r) { r.rig.kick(8); r.rig.wobble = 1; r.dizzy = 0.8; }
        fx.sparkle(e.x, 1, -e.row + 0.4, 0xffffff, 8, 4);
        if (me) this.shake(0.35);
        break;
      case 'score': this.onScore(e, r, me); break;
      case 'mult': if (me) { fx.ring(x, 0.1, z, 0.6, 3, 0xffd21f, 0.45, 1, true); } break;
      case 'leapfrogged': if (r) { r.rig.kick(9); r.rig.wobble = 0.6; } break;
      case 'power':
        fx.sparkle(x, 0.8, z, e.kind === 'frenzy' ? 0xff5a6a : 0x7ad8ff, 18, 5);
        fx.ring(x, 0.1, z, 0.5, 4, e.kind === 'frenzy' ? 0xff5a6a : 0x7ad8ff, 0.5, 1, true);
        if (r) r.rig.kick(-8);
        if (me) this.shake(0.25);
        break;
      case 'pop': fx.burst(14, x, 0.5, z, { color: [0xbfeaff, 0xffffff, 0xffc8f0], speed: 4, up: 2, drag: 4, size: 0.2, size1: 0, life: 0.4 }); if (me) this.shake(0.3); break;
      case 'gate':
        if (r) r.rig.cheer = 1.2;
        if (me) {
          for (const s of [-1, 1]) fx.confetti(s * 5, 3, -f.row, 40);
          fx.confetti(x, 1, z, 30);
          this.shake(0.2);
        }
        break;
      case 'die': this.onDie(e, r, me, x, z); break;
      case 'respawn':
        if (r) { r.rig.dead = null; r.rig.resetScarf(); r.rig.kick(-8); r.drop = 1; r.rig.setVisible(true); }
        fx.sparkle(f.x, 0.5, -f.row, 0xffffff, 10, 3);
        fx.ring(f.x, 0.08, -f.row, 0.4, 2, 0xffffff, 0.4);
        break;
      case 'out': if (r && !me) r.rig.setVisible(false); break;
    }
  }

  onScore(e, r, me) {
    const f = e.frog, x = f.x, z = -f.y, fx = this.fx;
    switch (e.kind) {
      case 'fly':
        fx.sparkle(e.x, 0.7, -e.row, 0xd8ff5a, me ? 6 : 3, 2.2);
        if (r) { r.rig.croak = 1; r.gulp = 0.25; }
        break;
      case 'gold':
        fx.sparkle(e.x, 1, -e.row, 0xffc21f, 26, 6); fx.ring(e.x, 0.15, -e.row, 0.5, 5, 0xffc21f, 0.6, 1, true);
        if (r) { r.rig.cheer = 0.8; r.rig.croak = 1; }
        if (me) this.shake(0.25);
        break;
      case 'near': case 'close': {
        if (r) { r.rig.twirl = (e.dir || 1) * Math.PI * 2 * (e.kind === 'close' ? 1 : 0); r.startle = 0.6; r.rig.kick(-6); r.rig.wobble = 0.7; }
        const o = e.item && this.scenery.find(e.lane, e.item);
        if (o) o.honk = 0.4;
        // Sweat drops and speed lines.
        fx.burst(me ? 7 : 3, x, 0.8, z, { color: [0x9ae0ff, 0xffffff], speed: 2.4, up: 3.5, grav: 12, size: 0.16, size1: 0.08, life: 0.5 });
        if (me) {
          for (let i = 0; i < 6; i++) fx.emit({ x: x - e.dir * (1 + i * 0.3), y: 0.2 + i * 0.13, z: -e.lane + (this.rand() - 0.5) * 0.6, vx: e.dir * 14, size: 0.5, size1: 0.1, life: 0.25, color: 0xffffff, a: 0.8, shape: SHAPE.leaf, rot: 0 });
          this.shake(e.kind === 'close' ? 0.22 : 0.1);
        }
        break;
      }
      case 'vault': case 'perfect': case 'grab':
        if (me) fx.sparkle(x, 0.6, z, e.kind === 'perfect' ? 0x7affc8 : 0xffe066, 8, 3);
        if (e.kind === 'perfect') fx.ring(x, surfaceY(this.rally.course.row(f.row)) + 0.05, z, 0.4, 2, 0x7affc8, 0.45, 1);
        break;
      case 'leapfrog':
        fx.sparkle(x, 0.8, z, 0xff8ad0, me ? 14 : 6, 4);
        if (r) r.rig.cheer = 0.5;
        if (e.rival && this.rigs.get(e.rival.id) && !e.rival.world) { const o = this.rigs.get(e.rival.id); o.rig.kick(9); o.rig.wobble = 0.6; }
        break;
      case 'bowl':
        this.scenery.knock(e.lane, e.item, 1);
        fx.sparkle(x, 0.8, -e.lane, 0xff7a4a, 12, 6);
        fx.burst(10, x, 0.5, -e.lane, { color: [0xffffff, 0xffd21f, 0xff5a4a], speed: 6, up: 5, grav: 14, size: 0.2, size1: 0.1, life: 0.6, shape: SHAPE.confetti, vr: 10 });
        if (me) this.shake(0.3);
        break;
    }
  }

  onDie(e, r, me, x, z) {
    const fx = this.fx;
    if (r) { r.rig.dead = e.cause; r.rig.deadT = 0; r.deathX = x; r.deathZ = z; r.deathDir = e.dir || 1; r.rig.wobble = 0; }
    const skin = SKINS[e.frog.skin] ?? SKINS[0];
    if (e.cause === 'car') {
      fx.burst(me ? 14 : 6, x, 0.3, z, { color: [0xffffff, 0xffe066], speed: 5, up: 3, drag: 3, grav: 6, size: 0.4, size1: 0, life: 0.5, shape: SHAPE.star, layer: 'glow', vr: 6 });
      fx.dust(x, z, 0xffffff, 10, 1.6);
      const o = e.item && this.scenery.find(Math.round(e.frog.y), e.item);
      if (o) o.honk = 0.5;
    } else if (e.cause === 'water' || e.cause === 'swept') {
      fx.splash(x, WATER_Y, z, me ? 1.5 : 1);
    } else if (e.cause === 'train') {
      fx.burst(16, x, 0.6, z, { color: [0xffffff, skin.body, 0xffe066], speed: 7, up: 6, grav: 10, size: 0.4, size1: 0, life: 0.7, shape: SHAPE.star, layer: 'glow' });
    } else if (e.cause === 'heron') {
      if (me) this.peck = 1;
      fx.burst(14, x, 0.8, z, { color: [0xffffff, 0xc8d2e4, 0x7f93b8], speed: 3, up: 4, grav: 3, drag: 2, size: 0.35, size1: 0.25, life: 1.2, shape: SHAPE.leaf, vr: 5 });
    }
    if (me) { this.shake(e.cause === 'train' ? 0.8 : e.cause === 'water' ? 0.35 : 0.6); if (r) r.flashT = 0.12; }
  }

  shake(a) { if (T.feel.shake) this.trauma = Math.min(1, this.trauma + a); }

  // ------------------------------------------------------------ frame
  draw(dt) {
    const rally = this.rally;
    if (!rally) return;
    this.time += dt;
    U.uTime.value = this.time;
    const me = rally.player;
    if (this.scenery.course !== rally.course) { this.attachKeep(rally); }
    this.updateCamera(dt, me);
    const t = rally.world.t;

    // Movers and static rows within view.
    const ahead = this.cam.mode === 'play' ? this.viewAhead : this.cam.mode === 'title' ? 16 : this.cam.ahead ?? 40;
    const behind = this.cam.mode === 'play' ? 9 : this.cam.mode === 'title' ? 34 : this.cam.behind ?? 16;
    const focus = Math.floor(this.cam.row);
    this.scenery.sync(focus - behind, focus + ahead, this.snapBuilt && !this.capture ? 1 : 99);
    this.snapBuilt = true;

    this.fx.enabled = T.feel.particles;
    this.fx.begin();

    // Tongue target for the local player.
    let target = null;
    if (this.cam.mode === 'play' && me.alive && !me.tongue && me.state !== 'air') target = me.tongueTarget();
    this.target = target;
    this.hooks.hotAnchor = target?.kind === 'anchor' ? target.row : -1;
    this.scenery.animate(t, dt, this, me, this.hooks);

    for (const r of this.rigs.values()) r.seen = false;
    for (const f of rally.world.frogs) {
      if (f !== me && Math.abs(f.y - this.cam.row) > 26) continue;
      this.poseFrog(this.rigFor(f), f, dt, f === me);
    }
    for (const f of rally.world.remote) {
      if (Math.abs(f.y - this.cam.row) > 30) continue;
      this.poseFrog(this.rigFor(f), f, dt, false);
    }
    for (const [id, r] of this.rigs) if (!r.seen) { this.dropRig(r); this.rigs.delete(id); }

    this.drawHelpers(dt, me, target);
    this.drawHeron(dt, me);
    this.ambient(dt);
    this.fx.update(dt);
    this.fx.end();
    if (!this.noRender) this.renderer.render(this.scene, this.camera);
    this.overlay?.update(this, dt);
  }
  attachKeep(rally) {
    for (const r of this.rigs.values()) this.dropRig(r);
    this.rigs.clear();
    this.scenery.setCourse(rally.course);
    this.fx.clear();
    this.snapCam = true;
    this.snapBuilt = false;
  }

  applyLook(dt, row) {
    const c = this.rally.course;
    // Blend across the eight rows around each gate.
    const a = LOOKS[c.row(Math.floor(row) - 3).biome], b = LOOKS[c.row(Math.floor(row) + 5).biome];
    let k = 0;
    if (a !== b) { for (let i = -3; i <= 5; i++) if (LOOKS[c.row(Math.floor(row) + i).biome] === b) { k = (5 - i) / 8 + ((row % 1) / 8); break; } }
    k = clamp(k, 0, 1);
    const S = (this.look ??= { fog: new THREE.Color(), sun: new THREE.Color(), sky: new THREE.Color(), gnd: new THREE.Color(), dir: new THREE.Vector3(), rim: new THREE.Color(), top: new THREE.Color(), sunI: 0, hemiI: 0, glow: 0, night: 0, init: false });
    const rate = S.init ? 1 - Math.exp(-4 * dt) : 1;
    S.init = true;
    const mixc = (out, p, q) => out.lerp(col.set(p).lerp(new THREE.Color(q), k), rate);
    mixc(S.fog, a.fog, b.fog); mixc(S.top, a.sky, b.sky); mixc(S.sun, a.sun, b.sun); mixc(S.sky, a.hemi[0], b.hemi[0]); mixc(S.gnd, a.hemi[1], b.hemi[1]);
    S.rim.lerp(col.setRGB(...a.rim).lerp(new THREE.Color().setRGB(...b.rim), k), rate);
    for (const key of ['sunI', 'hemiI', 'glow', 'night']) S[key] += (a[key] + (b[key] - a[key]) * k - S[key]) * rate;
    S.dir.lerp(V1.set(...a.sunDir).lerp(V2.set(...b.sunDir), k).normalize(), rate);
    this.scene.fog.color.copy(S.fog);
    this.scene.background.copy(S.fog);
    this.sun.color.copy(S.sun); this.sun.intensity = S.sunI;
    this.hemi.color.copy(S.sky); this.hemi.groundColor.copy(S.gnd); this.hemi.intensity = S.hemiI;
    U.uRim.value.copy(S.rim);
    const su = this.sky.material.uniforms;
    su.uTop.value.copy(S.top); su.uSun.value.copy(S.dir); su.uSunC.value.copy(S.sun); su.uNight.value = S.night;
    U.uGlow.value = S.glow;
  }

  updateCamera(dt, me) {
    const cam = this.cam, C = this.camera;
    const aspect = this.w / this.h;
    let tx = me.x, trow = me.state === 'air' && me.move ? me.move.r0 + (me.move.r1 - me.move.r0) * Math.min(1, me.move.u * 1.15) : me.y;
    if (me.state === 'dead' || me.state === 'out') trow = cam.trow ?? me.y;
    cam.trow = trow;

    if (cam.mode !== 'title' && C.view?.enabled) C.clearViewOffset();
    if (cam.mode === 'play') {
      // Fit the field. Portrait screens follow the frog more closely.
      const portrait = aspect < 1;
      C.fov = portrait ? 50 : 38;
      const pitch = portrait ? 0.98 : 0.86; // radians above the ground
      const visW = portrait ? 9.6 : aspect < 1.4 ? 13.5 : 15.5;
      const visH = portrait ? 15 : 12.5;
      const tv = Math.tan(THREE.MathUtils.degToRad(C.fov / 2));
      const dW = visW / 2 / (tv * aspect), dH = (visH * Math.sin(pitch)) / 2 / tv;
      let dist = clamp(Math.max(dW, dH), 12, 30) * cam.zoom;
      const halfVis = dist * tv * aspect;
      const slack = Math.max(0, HALF + 1.2 - halfVis);
      tx = portrait || slack > 0 ? clamp(tx, -slack - 0.5, slack + 0.5) : tx * 0.18;
      // Ease back as the heron closes so the threat stays in frame.
      const threat = me.useHeron && !this.hideHeron ? clamp(1 - (me.y - me.heron - 2) / 6, 0, 1) : 0;
      cam.threat = this.snapCam ? threat : damp(cam.threat ?? 0, threat, 2, dt);
      const look = (portrait ? 2.2 : T.camLookAheadTiles) + (this.lookAhead ?? 0) - cam.threat * 2.2;
      if (this.snapCam) { cam.x = tx; cam.row = trow; this.snapCam = false; this.snapBuilt = false; }
      cam.x = damp(cam.x, tx, T.camSideRate, dt);
      cam.row = damp(cam.row, trow, Math.abs(trow - cam.row) > 8 ? 3 : T.camFollowRate, dt);
      cam.kick = damp(cam.kick, 0, 5, dt);
      const frenzy = me.frenzy > 0 ? 1 : 0;
      cam.fz = damp(cam.fz ?? 0, frenzy, 3, dt);
      dist *= 1 + cam.threat * 0.08 + (cam.kick * 0.025 + cam.fz * 0.07) * this.settings.motion;
      const yaw = 0.1; // a slight three-quarter turn gives the toys depth
      const cz = -(cam.row + look);
      C.position.set(cam.x + Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, cz + Math.cos(yaw) * Math.cos(pitch) * dist);
      C.up.set(0, 1, 0);
      C.lookAt(cam.x, 0, cz);
      this.halfSpan = halfVis * 1.5 + 3;
      this.viewAhead = Math.ceil(clamp(dist * 1.25, 18, 34));
      this.scene.fog.near = dist * 1.25; this.scene.fog.far = dist * 2.5;
      this.cx = cam.x;
    } else if (cam.mode === 'title') {
      // Low tracking shot from up the road, looking back at the oncoming pack.
      if (this.snapCam) { cam.x = tx; cam.row = trow; this.snapCam = false; this.snapBuilt = false; }
      cam.x = damp(cam.x, tx * 0.6, 1.5, dt);
      cam.row = damp(cam.row, trow, 2.2, dt);
      cam.orbit += dt * this.settings.motion;
      const portrait = aspect < 1;
      C.fov = portrait ? 58 : 40;
      const ang = 0.42 + Math.sin(cam.orbit * 0.1) * 0.22;
      const dist = portrait ? 9 : 7.2;
      const cz = -cam.row;
      const cx = cam.x + Math.sin(ang) * dist, czc = cz - Math.cos(ang) * dist;
      C.position.set(cx, (portrait ? 6 : 4.8) + Math.sin(cam.orbit * 0.23) * 0.25, czc);
      C.up.set(0, 1, 0);
      C.lookAt(cam.x, 0.5, cz);
      // Push the subject clear of the menu.
      if (portrait) C.setViewOffset(this.w, this.h, 0, this.h * 0.27, this.w, this.h);
      else C.setViewOffset(this.w, this.h, -this.w * 0.2, -this.h * 0.04, this.w, this.h);
      this.halfSpan = 26; this.cx = cam.x;
      this.scene.fog.near = 16; this.scene.fog.far = 58;
    } else if (cam.custom) {
      cam.custom(C, this, dt, me);
      this.snapCam = false;
    }

    // Trauma shake.
    this.trauma = Math.max(0, this.trauma - T.shakeDecayPerSec * dt);
    const s = this.trauma * this.trauma * this.settings.shake;
    if (s > 0.0001) {
      const t = this.time * 38;
      C.position.x += (Math.sin(t) + Math.sin(t * 1.7) * 0.5) * T.shakeMaxTiles * s;
      C.position.y += (Math.sin(t * 1.3 + 2) + Math.sin(t * 2.1) * 0.5) * T.shakeMaxTiles * s;
      C.rotateZ(Math.sin(t * 0.9) * THREE.MathUtils.degToRad(T.shakeMaxRollDeg) * s);
    }
    C.updateProjectionMatrix();
    C.updateMatrixWorld();

    this.applyLook(dt, cam.row);
    this.sky.position.copy(C.position);
    this.sky.visible = cam.mode !== 'play';
    // Keep the shadow frustum snapped to texels to avoid shimmering.
    const S = this.look;
    const fz = -(cam.row + 5);
    const texel = 34 / (this.q.shadow || 1024);
    const fx_ = Math.round(cam.x / texel) * texel, fzz = Math.round(fz / texel) * texel;
    this.sun.target.position.set(fx_, 0, fzz);
    this.sun.position.set(fx_ + S.dir.x * 30, S.dir.y * 30, fzz + S.dir.z * 30);
  }

  poseFrog(r, f, dt, me) {
    r.seen = true;
    const rig = r.rig;
    if (rig.skin !== f.skin && !me) rig.setSkin(f.skin);
    const course = this.rally.course;
    const lane = course.row(Math.round(f.y));
    let x = f.x, z = -f.y, y;
    const p = { x, y: 0, z, yaw: YAW[f.face] ?? Math.PI, ext: 0, scale: me ? 1.08 : 0.98, lookUp: this.cam.mode === 'play' ? 0.55 : 0.15 };

    // Ground height eases between surfaces.
    let gy = surfaceY(lane);
    if (f.state === 'air' && f.move) {
      const a = surfaceY(course.row(Math.round(f.move.r0))), b = surfaceY(course.row(f.move.r1));
      gy = a + (b - a) * f.move.u;
      r.y = gy;
    } else r.y = r.init ? damp(r.y, gy, 20, dt) : gy;
    r.init = true;
    y = r.y + (f.h || 0);

    for (const k of ['startle', 'dizzy', 'gulp', 'bonkT', 'emote']) if (r[k] > 0) r[k] = Math.max(0, r[k] - dt);

    if (f.state === 'dead' || f.state === 'out') {
      if (!rig.dead) { rig.dead = f.cause || 'car'; rig.deadT = 0; r.deathX = x; r.deathZ = z; r.deathDir = f.hitDir || 1; }
      const t = rig.deadT;
      p.x = r.deathX; p.z = r.deathZ; p.y = r.y;
      if (rig.dead === 'car') { p.y = 0.0; p.x += r.deathDir * Math.min(0.5, t * 3); }
      else if (rig.dead === 'train') { p.x += r.deathDir * t * 16; p.y = t * 14; p.z -= t * 6; p.flip = t * 20; p.ext = 1; }
      else if (rig.dead === 'heron') { p.y = Math.max(0, t - 0.15) * 12; p.ext = 1; p.panic = true; if (t > 0.5) rig.setVisible(false); }
      else { p.y = WATER_Y - 0.25 - t * 0.9; p.panic = true; p.ext = 0.3; if (t > 0.6) rig.setVisible(false); }
      if (f.state === 'out' && t > 2.5) rig.setVisible(false);
    } else {
      if (rig.dead) { rig.dead = null; rig.setVisible(true); rig.resetScarf(); }
      if (r.drop > 0) { r.drop = Math.max(0, r.drop - dt * 3.5); y += r.drop * r.drop * 3; if (r.drop === 0) rig.kick(8); }
      p.y = y;
      if (f.state === 'air' && f.move) {
        const u = f.move.u, kind = f.move.kind;
        p.ext = Math.sin(Math.min(1, u * 1.1) * Math.PI) * (kind === 'hop' ? 0.75 : 1);
        p.pitch = (u - 0.4) * (kind === 'hop' ? 0.5 : 0.9);
        if (kind === 'zip') { p.pitch = -0.2; p.ext = 1; }
        if ((kind === 'leap' && (f.move.tiles ?? 0) >= 4) || kind === 'leapfrog' || (kind === 'zip' && f.move.grab === 'rival')) {
          const e = clamp((u - 0.1) / 0.75, 0, 1);
          p.flip = (kind === 'leap' ? 1 : -1) * e * e * (3 - 2 * e) * Math.PI * 2 * (this.settings.motion > 0 ? 1 : 0);
          if (kind !== 'leap') { p.flip = 0; p.turn = e * Math.PI * 2; }
        }
        if (kind === 'bonk') { p.flip = -u * 3; p.panic = true; }
        if (me && kind !== 'hop' && this.rand() < 0.7) this.fx.emit({ x, y: y + 0.3, z, size: 0.3, size1: 0, life: 0.25, color: f.frenzy > 0 ? 0xff6a4a : 0xffffff, a: 0.35, layer: 'alpha' });
      } else if (f.state === 'charge') {
        p.charge = 0.35 + 0.65 * clamp(f.charge / T.leapCharge2Sec, 0, 1);
        p.puff = p.charge;
        p.look = [0, 0.2];
      } else if (f.state === 'flail') {
        p.y = WATER_Y - 0.28 + Math.sin(this.time * 20) * 0.04;
        p.panic = true; p.wide = 1; p.tilt = Math.sin(this.time * 16) * 0.2;
        if (this.rand() < dt * 20) this.fx.emit({ x: x + (this.rand() - 0.5) * 0.6, y: WATER_Y, z, vx: (this.rand() - 0.5) * 2, vy: 3, vz: (this.rand() - 0.5) * 2, grav: 14, size: 0.14, size1: 0.05, life: 0.4, color: 0xe0f8ff });
      } else {
        // Idle life: after a while, look about, croak, do a little hop.
        const idle = f.idleT || 0;
        if (idle > 4) {
          const c = (idle - 4) % 5;
          if (c < 1.5) p.look = [Math.sin(c * 4) * 0.9, 0.1];
          else if (c > 2.5 && c < 2.55 && !rig.croak) rig.croak = 1;
          else if (c > 3.6 && c < 4.0) { const u = (c - 3.6) / 0.4; p.y += arc(u) * 0.35; p.turn = u * Math.PI * 2; p.ext = 0.5; }
        }
        if (f.ride && lane.type === 'river') p.roll = Math.sin(this.time * 2 + 1) * 0.05;
      }
      if (r.bonkT > 0) { const [dx, dr] = DIRS[f.face]; const k = Math.sin((r.bonkT / 0.18) * Math.PI) * 0.15; p.x += dx * k; p.z -= dr * k; }
      if (r.startle > 0) { p.wide = 1; p.y += Math.sin((r.startle / 0.6) * Math.PI) * 0.25 * (f.state === 'air' ? 0 : 1); }
      if (r.gulp > 0) p.puff = 1;
      if (r.emote > 0) { p.cheer = true; p.y += Math.abs(Math.sin(r.emote * 9)) * 0.3; }
      if (f.tongue) p.mouth = 1;
      // Eyes follow threats and treats.
      if (me && !p.look && f.state !== 'air') {
        const tg = this.glance;
        if (tg) {
          const dx = tg.x - x, dz = -tg.row - z;
          const yaw = rig.yaw;
          const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
          p.look = [clamp(Math.atan2(lx, Math.max(0.2, lz)), -0.9, 0.9), 0.15];
        }
      }
      if (f.shield > 0 && !f.frenzy && f.state !== 'flail') {
        const on = Math.floor(f.shield * 10) % 2 === 0;
        p.flash = [1, 1, 1, (on ? 0.4 : 0.05) * (0.25 + 0.75 * this.settings.flash)];
      }
      if (f.frenzy > 0) {
        const warn = f.frenzy < T.frenzyWarnSec && Math.floor(f.frenzy * 8) % 2;
        col.setHSL((this.time * 1.5) % 1, 1, 0.5);
        if (!warn) p.flash = [col.r, col.g, col.b, 0.22 * Math.max(0.4, this.settings.flash)];
        p.scale *= 1.3 + Math.sin(this.time * 18) * 0.04;
        this.fx.flatGlow.put(x, r.y + 0.08, z, 3.2, col.r, col.g, col.b, 0.8, SHAPE.glow);
        this.fx.flat.put(x, r.y + 0.09, z, 1.7 + Math.sin(this.time * 14) * 0.15, col.r, col.g, col.b, 0.95, SHAPE.ring);
        for (let i = 0; i < 4; i++) { const a = this.time * 7 + i * 1.571; this.fx.alpha.put(x + Math.cos(a) * 0.75, p.y + 0.5 + Math.sin(a * 2) * 0.2, z + Math.sin(a) * 0.75, 0.34, 1, 0.75, 0.1, 1, SHAPE.star, a); }
        if (this.rand() < dt * 40) this.fx.emit({ x: x + (this.rand() - 0.5) * 0.6, y: p.y + 0.3, z: z + 0.2, vy: 2, size: 0.4, size1: 0, life: 0.4, color: col.getHex(), layer: 'glow', shape: SHAPE.star });
      }
      if (this.poseHook) this.poseHook(p, f, r);
    }
    if (r.flashT > 0) { r.flashT -= dt; p.flash = [1, 1, 1, 0.85 * this.settings.flash]; }
    rig.update(dt, p);
    r.pos = r.pos || new THREE.Vector3();
    r.pos.set(p.x, p.y, p.z);

    if (rig.root.visible && f.state !== 'flail' && !(rig.dead && rig.dead !== 'car')) {
      const h = Math.max(0, p.y - r.y);
      this.fx.flat.put(p.x, (isWater(lane) && h > 0.3 && !f.ride ? Math.max(WATER_Y, r.y) : r.y) + 0.04, p.z, 1.15 * Math.max(0.5, 1 - h * 0.25), 0.03, 0.02, 0.08, (this.sun.castShadow ? 0.3 : 0.45) * Math.max(0.4, 1 - h * 0.3), SHAPE.soft);
    }
    if (r.dizzy > 0 || (rig.dead === 'car' && rig.deadT < 1.5)) {
      for (let i = 0; i < 3; i++) { const a = this.time * 7 + i * 2.1; this.put(this.fx.alpha, p.x + Math.cos(a) * 0.4, p.y + (rig.dead ? 0.5 : 1.05), p.z + Math.sin(a) * 0.4, 0.3, 0xffd21f, 1, SHAPE.star, a); }
    }
    this.drawTongue(r, f, p);
  }

  drawTongue(r, f, p) {
    const tg = f.tongue;
    if (!tg) { if (r.tongue) r.tongue.visible = r.tip.visible = false; return; }
    if (!r.tongue) {
      r.tongue = new THREE.Mesh(this.tongueGeo, this.tongueMat);
      r.tip = new THREE.Mesh(this.tipGeo, this.tongueMat);
      r.tongue.frustumCulled = false;
      this.scene.add(r.tongue, r.tip);
    }
    let k;
    if (tg.kind === 'grab') k = Math.min(1, tg.t / 0.06);
    else k = tg.t < T.tongueOutSec ? tg.t / T.tongueOutSec : Math.max(0, 1 - (tg.t - T.tongueOutSec) / T.tongueBackSec);
    k = Math.max(0.05, tg.kind === 'grab' ? k : 1 - (1 - k) * (1 - k));
    const from = V1.set(p.x + Math.sin(r.rig.yaw) * 0.3, p.y + 0.42, p.z + Math.cos(r.rig.yaw) * 0.3);
    let ty = tg.kind === 'fly' ? 0.7 : tg.kind === 'whiff' ? p.y + 0.45 : 0.3;
    if (tg.grab?.kind === 'anchor' || tg.anchor) ty = 1.5;
    // Face the target with the mouth.
    const to = V2.set(tg.x, ty, -tg.row);
    const dirx = to.x - p.x, dirz = to.z - p.z, dl = Math.hypot(dirx, dirz) || 1;
    from.set(p.x + (dirx / dl) * 0.3, p.y + 0.42, p.z + (dirz / dl) * 0.3);
    to.lerpVectors(from, to, k);
    const len = from.distanceTo(to);
    r.tongue.visible = r.tip.visible = len > 0.05;
    r.tongue.position.copy(from);
    r.tongue.lookAt(to);
    const wob = 1 + Math.sin(tg.t * 60) * 0.25;
    r.tongue.scale.set(wob * 1.2, wob * 1.2, len);
    r.tip.position.copy(to);
  }

  drawHelpers(dt, me, target) {
    const r = this.rigs.get(me.id);
    const show = this.cam.mode === 'play' && r && me.alive;
    this.halo.visible = !!show && me.state !== 'flail' && this.cam.mode === 'play';
    if (this.halo.visible) {
      this.halo.position.set(r.pos.x, r.y + 0.05, r.pos.z);
      const s = 1 + Math.sin(this.time * 5) * 0.05;
      this.halo.scale.setScalar(s * (me.state === 'air' ? 0.8 : 1));
    }
    // Leap preview.
    const pv = show && me.leapPreview ? me.leapPreview() : null;
    this.preview = pv;
    this.marker.visible = !!pv;
    for (const d of this.dots) d.visible = false;
    if (pv) {
      const c = !pv.ok || pv.danger ? 0xff3b3b : 0x5aff8a;
      this.markMat.color.set(c); this.fillMat.color.set(c);
      this.markX.visible = !!(!pv.ok || pv.danger); this.markDot.visible = !this.markX.visible;
      const ty = this.markX.visible && isWater(pv.lane) ? WATER_Y + 0.08 : surfaceY(pv.lane) + 0.08;
      if (!this.markPos || this.markRow !== pv.row) { this.markPop = 1.35; }
      this.markRow = pv.row;
      this.markPos = damp(this.markPos ?? pv.x, pv.x, 30, dt);
      this.markY = ty;
      this.markZ = this.markZ === undefined || Math.abs(this.markZ + pv.row) > 5 ? -pv.row : damp(this.markZ, -pv.row, 30, dt);
      this.markPop = damp(this.markPop, 1, 18, dt);
      this.marker.position.set(this.markPos, ty, this.markZ);
      this.marker.scale.setScalar(this.markPop);
      const hgt = T.leapHeightBaseTiles + T.leapHeightPerTileTiles * pv.tiles;
      this.dots.forEach((d, i) => {
        const u = (i + 1) / (this.dots.length + 1);
        d.visible = true;
        d.position.set(me.x + (pv.x - me.x) * u, r.y + (ty - r.y) * u + arc(u) * hgt + 0.2, -me.row + (-pv.row + me.row) * u);
        d.scale.setScalar(0.7 + 0.5 * Math.sin(this.time * 12 - i));
      });
    } else { this.markPos = undefined; this.markZ = undefined; this.markRow = null; }

    // Reticle.
    this.reticle.visible = !!(show && target && this.cam.mode === 'play');
    this.glance = target;
    if (this.reticle.visible) {
      const grab = !target.id;
      let y = grab ? 0.35 : 0.75, x = target.x, z = -target.row;
      if (target.kind === 'anchor') { y = 1.5; z -= 0.18; }
      if (target.kind === 'rival') { x = target.rival.x; z = -target.rival.row; y = 0.5; }
      this.reticle.position.set(x, y, z);
      this.reticle.quaternion.copy(this.camera.quaternion);
      this.reticle.rotateZ(this.time * (grab ? 3 : 1.5));
      this.reticle.scale.setScalar((grab ? 1.35 : target.kind === 'fly' ? 0.8 : 1.2) * (1 + Math.sin(this.time * 10) * 0.08));
      this.reticle.material.color.set(target.kind === 'rescue' ? 0x5affff : grab ? 0xffe23d : 0xffffff);
      this.reticle.material.opacity = grab ? 1 : 0.7;
    }
    if (show && !target && me.state === 'idle') {
      // Watch the next car coming.
      const ahead = this.rally.course.row(me.row + 1);
      if (ahead.type === 'road' && timeToHit(ahead, me.x, this.rally.world.t, 1.5) < 1.5) {
        const v = nextVehicle(ahead, me.x, this.rally.world.t);
        if (v) this.glance = { x: itemX(ahead, v, this.rally.world.t), row: me.row + 1 };
      }
    }
    this.bubble.visible = !!(r && me.bubble && me.alive);
    if (this.bubble.visible) { this.bubble.position.set(r.pos.x, r.pos.y + 0.42, r.pos.z); this.bubble.scale.setScalar(1 + Math.sin(this.time * 6) * 0.04); }

    let hidden = false;
    if (show && this.cam.mode === 'play' && me.h < 0.8) {
      for (let d = 1; d <= 2 && !hidden; d++) {
        const ln = this.rally.course.row(Math.round(me.y) - d);
        if (ln.type !== 'road' && ln.type !== 'rail') continue;
        const v = vehicleAt(ln, me.x + 0.1 * d, this.rally.world.t, 0);
        if (v?.tall && !this.scenery.knocked.has(ln.row * 64 + v.i)) hidden = true;
      }
    }
    this.ghost.visible = hidden;
    if (hidden) {
      this.ghost.position.set(r.pos.x, r.pos.y + 1.5 + Math.sin(this.time * 10) * 0.1, r.pos.z);
      this.ghost.quaternion.copy(this.camera.quaternion);
      this.ghost.material.color.set(SKINS[me.skin]?.body ?? 0xffffff);
    }
    // Spring pips trail the frog whenever some are spent.
    if (show && this.cam.mode === 'play' && me.frenzy <= 0) {
      for (let i = 0; i < T.springPips; i++) {
        const fillA = clamp(me.spring - i, 0, 1);
        const px = r.pos.x + (i - 1) * 0.26, pz = r.pos.z + 0.72, py = r.y + 0.12;
        if (me.spring >= T.springPips && me.state !== 'charge') continue;
        this.fx.alpha.put(px, py, pz, 0.24, 0.08, 0.06, 0.15, 0.7, SHAPE.puff);
        if (fillA >= 1) this.put(this.fx.alpha, px, py, pz, 0.19, 0xffd21f, 1, SHAPE.puff);
        else this.put(this.fx.alpha, px, py, pz, 0.17 * fillA, 0xffffff, 0.6, SHAPE.puff);
      }
    }
    if (show && me.state === 'charge') {
      const k = clamp(me.charge / T.leapCharge2Sec, 0, 1);
      this.put(this.fx.flatGlow, r.pos.x, r.y + 0.06, r.pos.z, 1.4 + k, k >= 1 ? 0xff7a2a : 0xffc21f, 0.5 + k * 0.4, SHAPE.glow);
    }

    this.flag.visible = this.best > 5 && Math.abs(this.best - this.cam.row) < 30 && this.cam.mode === 'play';
    if (this.flag.visible) this.flag.position.set(-HALF - 0.9, 0, -this.best);
  }

  // Ground row at the bottom edge of the screen.
  bottomRow() {
    V1.set(0, -1, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    const k = -this.camera.position.y / V1.y;
    return -(this.camera.position.z + V1.z * k);
  }
  drawHeron(dt, me) {
    const on = me.useHeron && this.cam.mode !== 'title' && !this.hideHeron && me.heron > -100;
    const gap = me.y - me.heron;
    const vis = on && gap < 14;
    this.danger.visible = vis;
    if (!vis) { this.heron.visible = false; return; }
    const close = clamp(1 - (gap - 1) / 7, 0, 1);
    const play = this.cam.mode === 'play';
    const floor = play ? this.bottomRow() : me.heron - 5;
    // Before the true line scrolls into view, a creeping shadow warns of it.
    const edge = -(play ? Math.max(me.heron, Math.min(floor + close * 1.2 - 0.4, me.y - 3)) : me.heron);
    this.danger.position.set(0, 0.2, edge - 0.3);
    this.danger.material.uniforms.uA.value = (me.heron < floor && play ? 0.5 * close + 0.15 : 0.6 + close * 0.4);
    const t = this.time;
    this.peck = Math.max(0, this.peck - dt * 1.4);
    const strike = Math.sin(clamp(this.peck, 0, 1) * Math.PI);
    // She stalks from the side with more room, never over the frog.
    if (this.heronSide === undefined || Math.abs(me.x) > 2.5) this.heronSide = me.x > 0 ? -1 : 1;
    const tx = me.x + this.heronSide * 1.9 + Math.sin(t * 0.7) * 0.4;
    this.heronX = Math.abs(tx - this.heronX) > 9 ? tx : damp(this.heronX, tx, 1.8, dt);
    const S = 0.6;
    // Beak tip hovers just behind the line.
    let headZ = -me.heron + 0.6;
    if (play) headZ = Math.min(headZ, -(floor - 1.2 + close * 3.4));
    headZ = Math.max(headZ, -me.y + 1.9);
    this.heronZ = this.heronZ === undefined || Math.abs(this.heronZ - headZ) > 8 ? headZ : damp(this.heronZ, headZ, 5, dt);
    this.heron.visible = close > 0.02 || this.peck > 0;
    const rr = this.rigs.get(me.id);
    const lunge = this.peck > 0 ? Math.min(1, strike * 1.6 + (this.peck < 0.5 ? this.peck * 2 : 0)) : 0;
    const dx = rr?.deathX ?? me.x, dz = rr?.deathZ ?? -me.y;
    const hx = this.heronX + (dx + this.heronSide * 0.8 - this.heronX) * lunge;
    const hz = this.heronZ + 3.1 * S + (dz + 3.6 - this.heronZ - 3.1 * S) * lunge, bob = Math.sin(t * 7) * 0.15;
    this.heron.scale.setScalar(S);
    this.heron.position.set(hx, 0.3, hz);
    this.heron.rotation.y = this.heronSide * 0.35 * (1 - strike);
    this.heronBody.position.set(0, 1.5 + bob, 0);
    this.heronBody.rotation.x = -0.1;
    const flap = Math.sin(t * 8) * 0.55;
    this.heronWings.forEach(w => { w.rotation.z = 0.15 + flap; });
    const jab = Math.max(0, Math.sin(t * 3.2)) ** 6 * close;
    const head = V1.set(0, 1.9 + bob - jab * 0.5, -3.1 - jab * 0.9);
    this.heron.updateMatrixWorld();
    if (strike > 0) {
      V2.set(dx, 1.0, dz + 0.9);
      head.lerp(this.heron.worldToLocal(V2), strike);
    }
    const by = 1.7 + bob, bz = -1.1, n = this.heronNeck.length;
    const len = Math.hypot(head.x, head.y - by, head.z - bz);
    this.heronNeck.forEach((m, i) => {
      const u = (i + 0.5) / n, bow = Math.sin(u * Math.PI) * (1 - strike);
      m.position.set(head.x * u, by + (head.y - by) * u + bow * 0.45, bz + (head.z - bz) * u);
      const s = 0.36 - u * 0.12;
      m.scale.set(s, s, Math.max(s, (len / n) * 0.75));
      m.lookAt(this.heron.localToWorld(V2.copy(head)));
    });
    this.heronHead.position.copy(head);
    this.heronHead.rotation.set(-0.25 - jab * 0.3 - strike * 0.3, 0, Math.sin(t * 2) * 0.1);
    this.heronHead.scale.setScalar(1.3);
  }

  ambient(dt) {
    if (!this.settings.motion || dt <= 0) return;
    const b = this.rally.course.row(Math.floor(this.cam.row)).biome;
    const R = this.rand, fx = this.fx;
    const x = this.cam.x + (R() - 0.5) * 30, z = -(this.cam.row + R() * 22 - 5);
    const rate = [3, 9, 2, 26, 4][b] * this.q.density;
    this.ambT = (this.ambT ?? 0) + dt * rate;
    while (this.ambT > 1) {
      this.ambT--;
      if (b === 0) fx.emit({ x, y: 0.5 + R() * 2, z, vx: 0.6, vy: 0.15, vz: 0.2, size: 0.12, size1: 0.1, life: 4, color: 0xffffe0, a: 0.8, hold: 0.6 });
      else if (b === 1) fx.emit({ x, y: 6, z, vx: 1.2, vy: -1.3, vz: 0.4, size: 0.26, size1: 0.24, life: 4.5, color: LOOKS[1].flowers[Math.floor(R() * 4)], shape: SHAPE.leaf, vr: 3, hold: 0.8 });
      else if (b === 2) fx.emit({ x, y: 0.5 + R() * 3, z, vy: 0.3, vx: 0.2, size: 0.25, size1: 0, life: 3, color: LOOKS[2].flowers[Math.floor(R() * 4)], layer: 'glow', shape: SHAPE.glow, a: 0.8 });
      else if (b === 3) fx.emit({ x, y: 7, z, vx: 0.5 + R() * 0.4, vy: -1.8 - R(), vz: 0.3, size: 0.1 + R() * 0.08, size1: 0.1, life: 4, color: 0xffffff, a: 0.9, hold: 0.8 });
      else fx.emit({ x: x - 8, y: 0.2 + R() * 1.2, z, vx: 5 + R() * 3, vy: 0.1, size: 0.5, size1: 1.2, life: 2.5, color: 0xffe0b0, a: 0.16 });
    }
  }

  project(x, y, z, out = {}) {
    V1.set(x, y, z).project(this.camera);
    out.x = (V1.x * 0.5 + 0.5) * this.w;
    out.y = (-V1.y * 0.5 + 0.5) * this.h;
    out.on = V1.z < 1 && V1.z > -1 && Math.abs(V1.x) < 1.05 && Math.abs(V1.y) < 1.05;
    out.behind = V1.z > 1;
    return out;
  }
}
