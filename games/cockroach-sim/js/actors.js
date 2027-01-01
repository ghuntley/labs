// Everything in the scene that mirrors game state.
import * as THREE from 'three';
import { RoachModel, COATS } from './model.js';
import { makeHunter, makeSlam, crumbGeo, feastModel, glowMat } from './critters.js';
import { Fx, decal, beacon } from './fx.js';
import { makeCar } from './car.js';
import { merge, tint, tube, sphG, lathe, rock, mat4, V } from './geo.js';
import { findPath } from './nav.js';
import { softDot, once, noiseTex } from './tex.js';
import { patch, G } from './atmos.js';
import { sweepAt, groundAt, SWEEP_HALF_LEN } from './layout.js';
import { T, F, clamp, ease, lerp, wrap, rng, smooth } from './tuning.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = V(), _s = V(), _e = new THREE.Euler(), _c = new THREE.Color();
const DANGER = 0xff4a2a, GOLD = 0xffb84a, HOME = 0x6fc8ff;
const DUST = { glasshouse: 0x8a7458, avenue: 0x8a8078, mainframe: 0x8090b0, reef: 0xb8b0a0 };
const CAR_COLORS = [0xc01018, 0xe8b018, 0x1850c0];

function shadowBlob(size) {
  const m = once('blobM', () => new THREE.MeshBasicMaterial({ map: softDot(), color: 0, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  const o = new THREE.Mesh(once('blobG', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), m); o.scale.set(size, 1, size); o.renderOrder = 2; return o;
}
function halo(color, k, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity, fog: false }));
  s.scale.setScalar(size); s.renderOrder = 7; return s;
}

export class Actors {
  constructor(view) {
    this.view = view;
    this.fx = new Fx(view.scene, view.q.density);
    this.root = new THREE.Group(); view.scene.add(this.root);
    this.hero = null; this.mates = new Map();
    this.flash = 0; this.rear = 0; this.eat = 0;
    view.onUnload = () => this.clear();
  }
  get phys() { return this.view.q.shadow >= 2048; }

  clear() {
    if (!this.world) return;
    this.root.remove(this.world);
    this.world.traverse(o => { if (o.userData.own) { o.geometry?.dispose(); } if (o.userData.u || o.isSprite) o.material.dispose(); if (o.userData.dispose) o.userData.dispose(); });
    for (const d of this.trash) d.dispose?.();
    this.world = null; this.mates.clear();
    if (this.hero) { this.root.remove(this.hero.group, this.heroShadow); this.hero = null; }
    this.fx.clear();
  }

  build(game) {
    this.clear();
    const L = (this.L = game.L), W = (this.world = new THREE.Group()); this.root.add(W);
    this.trash = []; this.game = game; this.stage = game.stage;
    const own = x => (this.trash.push(x), x);
    this.dustCol = DUST[L.id];

    // crumbs
    const cg = crumbGeo(L.crumb);
    const cm = own(patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, side: THREE.DoubleSide, emissive: 0x5a3a10, emissiveIntensity: 0.8 })));
    this.crumbs = new THREE.InstancedMesh(cg, cm, 80); this.crumbs.frustumCulled = false; this.crumbs.castShadow = true; W.add(this.crumbs);
    this.crumbs.setColorAt(0, _c.set(1, 1, 1));
    // glints so food reads at distance
    const gg = own(new THREE.BufferGeometry());
    this.glintP = new Float32Array(80 * 3); this.glintC = new Float32Array(80 * 3);
    gg.setAttribute('position', new THREE.BufferAttribute(this.glintP, 3)); gg.setAttribute('color', new THREE.BufferAttribute(this.glintC, 3));
    this.glints = new THREE.Points(gg, own(new THREE.PointsMaterial({ map: softDot(), size: 3.6, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 })));
    this.glints.frustumCulled = false; this.glints.renderOrder = 7; W.add(this.glints);
    this.crumbK = []; this.flying = [];

    this.feasts = L.feasts.map(() => {
      const g = new THREE.Group(), m = feastModel(L.feast), d = decal(GOLD, 2, true), b = beacon(GOLD, 2.2, 40), sh = shadowBlob(11);
      d.scale.setScalar(6.5); d.position.y = 0.2; d.material.uniforms.uCol.value.multiplyScalar(1.2);
      g.add(m, d, b, sh); W.add(g); return { g, m, d, b, x: 0, z: 0, y: 0, on: false, roll: 0 };
    });

    // drops
    this.drops = L.drops.map((d, i) => {
      const g = new THREE.Group(); g.position.set(d.x, d.y, d.z); W.add(g);
      if (L.swim) {
        const vent = new THREE.Mesh(once('ventG', () => rock(4, 2, 0.3).scale(3, 1.2, 3)), once('ventM', () => patch(new THREE.MeshStandardMaterial({ color: 0x6a6460, roughness: 0.9 })))); g.add(vent);
        const bub = new THREE.Group(); g.add(bub);
        const bm = once('bubM', () => new THREE.MeshStandardMaterial({ color: 0xcff4ff, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.35, emissive: 0x3a8aa0, depthWrite: false }));
        for (let j = 0; j < 9; j++) { const s = new THREE.Mesh(once('bubG', () => sphG(1, 12, 8)), bm); bub.add(s); }
        const h = halo(0x80e0ff, 1.5, 9, 0.6); h.position.y = 3; bub.add(h);
        return { g, core: bub, bub: true };
      }
      const col = { dew: 0xa8e0ff, soda: 0xd88a30, coolant: 0x50d8c0 }[L.drop];
      const core = new THREE.Mesh(once('dropG', () => lathe(Array.from({ length: 13 }, (_, i) => { const u = i / 12; return [0.95 * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88)) ** 0.8 * (1 - u * 0.45) * (i === 0 || i === 12 ? 0 : 1), u * 2.0]; }), 20)),
        once('dropM' + L.drop, () => new THREE.MeshStandardMaterial({ color: col, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.7, emissive: new THREE.Color(col).multiplyScalar(0.25) })));
      const h = halo(col, 1.0, 6, 0.4); h.position.y = 1.2; core.add(h); g.add(core);
      return { g, core };
    });

    // secret: a golden egg case
    this.secret = new THREE.Group(); this.secret.position.set(L.secret.x, L.secret.y + 2.5, L.secret.z);
    const egg = new THREE.Mesh(once('eggG', () => { const g = new THREE.CapsuleGeometry(1, 1.8, 6, 16).rotateZ(Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.06 * Math.sin(p.getX(i) * 9); p.setY(i, p.getY(i) * k * 1.1); p.setZ(i, p.getZ(i) * k * 0.8); } g.computeVertexNormals(); return g; }),
      once('eggM', () => new THREE.MeshStandardMaterial({ color: 0xffc040, metalness: 1, roughness: 0.25, emissive: 0x805000 })));
    this.secret.add(egg, halo(0xffc040, 2, 10, 0.7)); W.add(this.secret);

    this.buildNest(L); this.buildExit(L); this.buildSnares(L);

    this.hunters = []; this.slams = new Map();
    this.sweeps = L.lanes.map((lane, i) => this.buildSweep(L, lane, i));

    // scent trail guiding home
    const tg = own(new THREE.BufferGeometry()); this.trailP = new Float32Array(40 * 3); this.trailC = new Float32Array(40 * 3);
    tg.setAttribute('position', new THREE.BufferAttribute(this.trailP, 3)); tg.setAttribute('color', new THREE.BufferAttribute(this.trailC, 3));
    this.trail = new THREE.Points(tg, own(new THREE.PointsMaterial({ map: softDot(), size: 1.5, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.trail.frustumCulled = false; this.trail.renderOrder = 7; W.add(this.trail);

    this.setHero(game.self?.coat ?? 0);
  }

  setHero(coat) {
    if (this.hero && this.hero.coat === coat) return;
    if (this.hero) this.root.remove(this.hero.group, this.heroShadow);
    this.hero = new RoachModel(coat, { hero: true, physical: this.phys });
    this.heroShadow = shadowBlob(6);
    this.addLoad(this.hero);
    this.root.add(this.hero.group, this.heroShadow);
  }
  addLoad(model) {
    const m = once('loadM', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide, emissive: 0x3a2408 }));
    const im = new THREE.InstancedMesh(crumbGeo(this.L.crumb), m, 8); im.count = 0; im.frustumCulled = false;
    for (let i = 0; i < 8; i++) { _e.set(i, i * 2.4, i * 0.7); _q.setFromEuler(_e); _p.set(Math.cos(i * 2.4) * 0.3 * (i % 4 ? 1 : 0), -0.2 + (i >> 2) * 0.25 + (i % 2) * 0.08, (i % 4) * 0.4 - 0.6); im.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(this.L.crumb === 'fries' ? 0.26 : 0.32))); }
    model.load.add(im); model.loadMesh = im;
  }

  buildNest(L) {
    const st = this.view.kit.nestStyle || { glow: GOLD, mound: 0x5a4030 };
    const g = (this.nest = new THREE.Group()); g.position.set(L.nest.x, L.base(L.nest.x, L.nest.z), L.nest.z); this.world.add(g);
    const r = rng(7 + L.index), list = [];
    // a ring of gathered bedding, open toward the arena
    const bits = { glasshouse: [0x4a3624, 0x6a5236, 0x54482a], avenue: [0x6a6050, 0x807868, 0x5a4634], mainframe: [0x5a5048, 0x4a4a50, 0x6a5848], reef: [0xa89880, 0xb89888, 0x7a7068] }[L.id];
    for (let i = 0; i < 110; i++) {
      const a = (r() - 0.5) * 3.6, d = T.nestRadiusCm + 0.5 + r() * 4, x = Math.sin(a) * d, z = Math.cos(a) * d;
      const len = 2 + r() * 3.5, mound = (1 - Math.abs(a) / 2) * (1 - Math.abs(d - T.nestRadiusCm - 2.5) / 2.5), y = 0.15 + r() * 1.6 * mound;
      const b = i % 4 ? tube([[-len / 2, 0, 0], [0, 0.25, 0.2], [len / 2, 0, 0]], 0.08 + r() * 0.1, 3, 4) : rock(i, 1, 0.3).scale(0.6, 0.35, 0.5);
      list.push(tint(b.applyMatrix4(mat4(x, y, z, (r() - 0.5) * 0.4, a + (r() - 0.5) * 1.6, (r() - 0.5) * 0.4)), (px, py, pz, a1, b1, c1, c) => c.set(bits[i % 3])));
    }
    const bed = new THREE.Mesh(merge(list), patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }))); bed.receiveShadow = true; bed.castShadow = true;
    this.trash.push(bed.geometry, bed.material); g.add(bed);
    // larder pile grows with stock
    this.larder = new THREE.InstancedMesh(crumbGeo(L.crumb), once('loadM', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide, emissive: 0x3a2408 })), 60);
    for (let i = 0; i < 60; i++) { const t = i / 60, a = i * 2.4, d = 4.5 * (1 - t) * Math.sqrt(r() * 0.5 + 0.5); _e.set(r() * 3, r() * 3, r() * 3); _q.setFromEuler(_e); this.larder.setMatrixAt(i, _m.compose(_p.set(Math.cos(a) * d, 0.5 + t * 4, 6 + Math.sin(a) * d * 0.7), _q, _s.setScalar(1.1))); }
    this.larder.count = 0; this.larder.frustumCulled = false; this.larder.castShadow = true; g.add(this.larder);
    this.nestRing = decal(st.glow, 2, true); this.nestRing.scale.setScalar(T.nestRadiusCm); this.nestRing.position.y = 0.25; g.add(this.nestRing);
    this.nestBeam = beacon(st.glow, 5, 70); g.add(this.nestBeam);
    const h = halo(st.glow, 1.0, 18, 0.22); h.position.set(0, 3, 5); g.add(h);
  }
  buildExit(L) {
    const g = (this.exit = new THREE.Group()); g.position.set(L.exit.x, L.base(L.exit.x, L.exit.z), L.exit.z); this.world.add(g);
    this.exitRing = decal(HOME, 2, true); this.exitRing.scale.setScalar(T.exitRadiusCm); this.exitRing.position.y = 0.4;
    this.exitBeam = beacon(HOME, 7, 160); this.exitBeam.material.uniforms.uCol.value.multiplyScalar(1.5);
    g.add(this.exitRing, this.exitBeam);
  }
  buildSnares(L) {
    const K = this.view.kit;
    this.snares = L.snares.map((q, i) => {
      const g = new THREE.Group(); g.position.set(q.x, q.y, q.z); this.world.add(g);
      const col = { sap: 0xd88a10, gum: 0xf08ab0, paste: 0x9aa0a8, anemone: 0xc04080 }[q.kind];
      const geo = K.blob(q.rx, q.rz, i + 3, 0.12, 5), p = geo.attributes.position;
      for (let j = 0; j < p.count; j++) { const d = Math.hypot(p.getX(j) / q.rx, p.getZ(j) / q.rz); p.setY(j, 0.1 + Math.max(0, 1 - d * d) * 0.7); }
      geo.computeVertexNormals();
      const m = patch(new THREE.MeshStandardMaterial({ color: col, roughness: q.kind === 'paste' ? 0.5 : 0.12, metalness: q.kind === 'paste' ? 0.5 : 0.1, transparent: true, opacity: 0.88, emissive: new THREE.Color(col).multiplyScalar(0.12) }));
      this.trash.push(geo, m);
      const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; g.add(mesh);
      const r = rng(i + 50), list = [];
      if (q.kind === 'anemone') {
        for (let j = 0; j < 60; j++) {
          const a = r() * 6.28, d = Math.sqrt(r()) * 0.95, x = Math.cos(a) * d * q.rx, z = Math.sin(a) * d * q.rz, h = 2 + r() * 2.5;
          const t = tube([[x, 0, z], [x * 1.05, h * 0.6, z * 1.05], [x * 1.2, h, z * 1.2]], u => 0.35 - u * 0.15, 4, 5, { color: (u, c) => c.setRGB(0.5 + u * 0.5, 0.15 + u * u * 0.7, 0.4 + u * 0.4) });
          list.push(t);
        }
      } else for (let j = 0; j < 9; j++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.8; list.push(tint(sphG(0.3 + r() * 0.5, 8, 6).scale(1, 0.6, 1).translate(Math.cos(a) * d * q.rx, 0.6 - d * 0.4, Math.sin(a) * d * q.rz), (x, y, z, a1, b, c, cc) => cc.set(col).multiplyScalar(1.2))); }
      const extra = new THREE.Mesh(merge(list), patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, emissive: new THREE.Color(col).multiplyScalar(0.15) }),
        q.kind === 'anemone' ? { key: 'anem', vert: 'transformed.x += sin(uTime*2.+position.z*.8+position.x)*position.y*.18; transformed.z += cos(uTime*1.7+position.x*.7)*position.y*.15;' } : {}));
      this.trash.push(extra.geometry, extra.material); g.add(extra);
      return g;
    });
  }

  buildSweep(L, lane, i) {
    const g = new THREE.Group(); this.world.add(g);
    const len = Math.min(Math.abs(lane.to - lane.from), 280), dir = Math.sign(lane.to - lane.from);
    const warn = decal(lane.push ? 0x9ad8ff : DANGER, 1, false);
    warn.scale.set(lane.width / 2, 1, len / 2); warn.material.uniforms.uAsp.value = len / lane.width;
    // decal q.y runs from local -z (0) to +z (1)
    if (lane.axis === 'z') { warn.position.set(lane.at, 0.3, 0); warn.rotation.y = dir > 0 ? 0 : Math.PI; }
    else { warn.position.set(0, 0.3, lane.at); warn.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
    warn.visible = false; this.world.add(warn);
    const S = { g, warn, lane, i, n: -1, body: null };
    if (L.sweep === 'traffic') {
      S.cars = CAR_COLORS.map(c => { const car = makeCar(c, { physical: this.phys }); car.visible = false; g.add(car); return car; });
    } else if (L.sweep === 'surge') {
      const m = glowMat(0x50b0ff, 3); this.trash.push(m);
      const list = [], r = rng(3);
      for (let b = 0; b < 7; b++) { const pts = []; for (let j = 0; j <= 10; j++) pts.push([(r() - 0.5) * lane.width, 0.5 + r() * 5 * Math.sin((j / 10) * 3.14), (j / 10 - 0.5) * SWEEP_HALF_LEN * 2]); list.push(tube(pts, 0.18, 20, 3, { tension: 0 })); }
      S.body = new THREE.Mesh(merge(list), m); this.trash.push(S.body.geometry); g.add(S.body);
      const h = halo(0x4090ff, 1.5, 22, 0.5); h.position.y = 3; g.add(h);
      const core = new THREE.Mesh(once('surgeG', () => sphG(1, 12, 8)), glowMat(0xa0d8ff, 1.2, { opacity: 0.5 })); core.scale.set(lane.width * 0.3, 1, 6); core.position.y = 1; this.trash.push(core.material); g.add(core);
    } else {
      // a travelling curtain of spray or current
      const water = L.sweep === 'sprinkler';
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uTime: G.uTime, uNoise: { value: noiseTex() }, uCol: { value: new THREE.Color(water ? 0xcfe8ff : 0x80d0ff).multiplyScalar(water ? 0.28 : 0.3) } },
        vertexShader: `varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vF=smoothstep(4.,25.,-mv.z); gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `uniform float uTime; uniform sampler2D uNoise; uniform vec3 uCol; varying vec2 vUv; varying float vF;
          void main(){ float n=texture2D(uNoise, vec2(vUv.x*.6-uTime*1.5, vUv.y*${water ? '1.5+uTime*.8' : '2.5'})).g; float n2=texture2D(uNoise, vec2(vUv.x*1.3-uTime*2.2, vUv.y*4.)).b;
          float e=sin(vUv.x*3.1416)*smoothstep(0.,.1,vUv.y)*smoothstep(1.,.3,vUv.y); gl_FragColor=vec4(uCol*e*vF*smoothstep(.35,.75,n*.7+n2*.5),1.); }` });
      const list = []; for (let j = 0; j < 4; j++) list.push(new THREE.PlaneGeometry(SWEEP_HALF_LEN * 2.6, water ? 16 : 22).rotateY(Math.PI / 2).translate((j / 3 - 0.5) * lane.width, water ? 8 : 11, 0));
      S.body = new THREE.Mesh(merge(list), m); this.trash.push(m, S.body.geometry); S.body.renderOrder = 6; g.add(S.body);
    }
    g.rotation.y = lane.axis === 'z' ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    g.visible = false;
    return S;
  }

  // ------------------------------------------------------------------ per frame
  update(game, dt, alpha = 1) {
    if (!this.world || this.stage !== game.stage || this.game !== game) this.build(game);
    const c = game.colony, L = this.L, p = game.p, t = this.view.time, me = game.self;
    const cam = this.view.camera;
    this.fx.setScale(this.view.ph / (2 * Math.tan((cam.fov * Math.PI) / 360)));
    if (me && me.coat !== this.hero.coat) this.setHero(me.coat);

    // hero
    this.flash = Math.max(0, this.flash - dt * 5); this.rear = Math.max(0, this.rear - dt * 2.2); this.eat = Math.max(0, this.eat - dt * 4);
    const hx = lerp(p.px, p.x, alpha), hy = lerp(p.py, p.y, alpha), hz = lerp(p.pz, p.z, alpha), hyaw = p.pyaw + wrap(p.yaw - p.pyaw) * alpha;
    this.heroAt = { x: hx, y: hy, z: hz, yaw: hyaw };
    const blink = p.mercy > 0 && !p.down && this.view.opts.flash > 0 ? (Math.sin(t * 40) > 0.3 ? 0.25 : 0) : 0;
    this.hero.setVisible(!p.out && !this.hideHero);
    this.hero.update(dt, { x: hx, y: hy, z: hz, yaw: hyaw, speed: p.speed, vx: p.vx, vy: p.vy, vz: p.vz, air: !p.ground && !p.climb, glide: p.gliding, dash: p.dashT > 0,
      climb: p.climb, climbDir: p.speed > 2 ? p.climbDir : 0, down: p.down, turn: p.turn, flash: Math.max(this.flash * this.view.opts.flash, blink * 0.5), glow: c.frenzy > 0 ? 0.5 + Math.sin(t * 10) * 0.2 : 0,
      rear: Math.sin(this.rear * Math.PI), hiss: this.rear, eat: Math.max(this.eat, me?.haul >= 0 ? 0.6 : 0), alert: this.alert || 0, lookAt: this.lookAt });
    this.hero.loadMesh.count = p.down ? 0 : Math.min(8, Math.ceil((me?.carry ?? 0) / 2));
    this.placeShadow(this.heroShadow, hx, hy, hz, !p.out && !p.climb && !this.hideHero);
    this.view.heroPos.set(hx, hy, hz); G.uPush.value.set(hx, hy, hz, this.view.override || this.hideHero ? 0 : 1);
    if (dt > 0 && p.ground && p.speed > 34 && Math.random() < dt * 30) this.fx.burst(hx, hy + 0.2, hz, { n: 1, dust: true, color: this.dustCol, speed: 3, up: 2, life: 0.6, size: 0.8, grow: 2.5, grav: -1, alpha: 0.25 });
    if (dt > 0 && p.surface === 'water' && p.speed > 8 && Math.random() < dt * 8) this.fx.ring(hx, 0, hz, { color: 0xbfd8ff, k: 0.5, r1: 5, dur: 0.7 });
    if (dt > 0 && c.frenzy > 0 && Math.random() < dt * 25) this.fx.burst(hx, hy + 1, hz, { n: 1, color: GOLD, speed: 3, up: 4, life: 0.7, size: 0.5, grav: -2, spread: 1.5 });

    // nestmates
    const seen = new Set();
    for (const o of game.others()) {
      seen.add(o.id);
      const mem = c.members.get(o.id), coat = o.coat ?? mem?.coat ?? 1;
      let M = this.mates.get(o.id);
      if (M && M.model.coat !== coat) { this.world.remove(M.model.group, M.sh); M = null; }
      if (!M) { M = { model: new RoachModel(coat % COATS.length, { hero: false }), sh: shadowBlob(6) }; this.addLoad(M.model); this.world.add(M.model.group, M.sh); this.mates.set(o.id, M); }
      const far = Math.hypot(o.x - cam.position.x, o.z - cam.position.z);
      const vis = !o.out && far < 260;
      M.model.setVisible(vis); this.placeShadow(M.sh, o.x, o.y, o.z, vis && !o.climb);
      M.acc = (M.acc || 0) + dt;
      if (!vis || (far > 90 && (M.skip = !M.skip))) continue;
      const bot = o.px !== undefined && !game.coop;
      M.model.update(M.acc, { x: bot ? lerp(o.px, o.x, alpha) : o.x, y: bot ? lerp(o.py, o.y, alpha) : o.y, z: bot ? lerp(o.pz, o.z, alpha) : o.z, yaw: o.yaw, speed: o.speed, vx: o.vx, vy: o.vy || 0, vz: o.vz,
        air: o.air ?? (!o.ground && !o.climb), glide: o.gliding, dash: o.dash ?? o.dashT > 0, climb: o.climb, down: o.down, turn: o.turn || 0 });
      M.acc = 0;
      M.model.loadMesh.count = o.down ? 0 : Math.min(8, Math.ceil((mem?.carry ?? 0) / 2));
    }
    for (const [id, M] of this.mates) if (!seen.has(id)) { this.world.remove(M.model.group, M.sh); this.mates.delete(id); }

    // crumbs
    let n = 0;
    const put = (x, y, z, s, i, rich, glint = 1) => {
      if (n >= 80) return;
      _e.set(0.3 * Math.sin(t * 2 + i), t * 1.5 + i, 0); _q.setFromEuler(_e);
      this.crumbs.setMatrixAt(n, _m.compose(_p.set(x, y, z), _q, _s.setScalar(s)));
      this.crumbs.setColorAt(n, rich ? _c.setRGB(1.5, 1.15, 0.5) : _c.setRGB(1, 1, 1));
      this.glintP[n * 3] = x; this.glintP[n * 3 + 1] = y; this.glintP[n * 3 + 2] = z;
      const tw = (0.55 + 0.45 * Math.sin(t * 3 + i * 1.7)) * glint;
      this.glintC[n * 3] = 1.0 * tw; this.glintC[n * 3 + 1] = (rich ? 0.6 : 0.75) * tw; this.glintC[n * 3 + 2] = (rich ? 0.15 : 0.4) * tw;
      n++;
    };
    const full = me && me.carry >= p.cap;
    c.crumbs.forEach((k, i) => {
      const on = k.wait <= 0;
      let s = this.crumbK[i] ?? (on ? 1 : 0);
      s = on ? Math.min(1, s + dt * 3) : 0; this.crumbK[i] = s;
      if (!on) return;
      const sp = L.spots[k.spot]; if (!sp) return;
      // Crumbs lean in as the roach nears.
      let cx = sp.x, cz = sp.z;
      if (F.magnet && !full && Math.abs(sp.y - hy) < 4) { const d = Math.hypot(hx - cx, hz - cz); if (d < T.magnetRadiusCm) { const pull = (1 - d / T.magnetRadiusCm) * 0.8; cx += (hx - cx) * pull; cz += (hz - cz) * pull; } }
      put(cx, sp.y + 1.1 + Math.sin(t * 2.5 + i) * 0.25, cz, (sp.v > 1 ? 1.15 : 0.85) * s, i, sp.v > 1, full ? 0.3 : 1);
    });
    for (const l of game.loose) put(l.x, l.y + 1 + Math.abs(Math.sin(Math.min(l.t, 0.8) * 8)) * Math.max(0, 3 - l.t * 4), l.z, 0.9, l.x, false);
    this.flying = this.flying.filter(f => (f.t += dt * 7) < 1);
    for (const f of this.flying) { const e = f.t * f.t; put(lerp(f.x, hx, e), lerp(f.y + 1.3, hy + 1, e) + Math.sin(f.t * 3.14) * 1.5, lerp(f.z, hz, e), 1 - e * 0.6, 0, f.v > 1, 0.5); }
    this.crumbs.count = n; this.crumbs.instanceMatrix.needsUpdate = true; this.crumbs.instanceColor.needsUpdate = true;
    this.glints.geometry.setDrawRange(0, n); this.glints.geometry.attributes.position.needsUpdate = this.glints.geometry.attributes.color.needsUpdate = true;

    // feasts
    c.feasts.forEach((f, i) => {
      const F = this.feasts[i]; if (!F) return;
      F.g.visible = f.on;
      if (!f.on) { F.on = false; return; }
      if (!F.on || Math.hypot(f.x - F.x, f.z - F.z) > 20) { F.x = f.x; F.y = f.y; F.z = f.z; F.on = true; F.born = 0; }
      F.born = Math.min(1, F.born + dt * 2.5);
      const k = game.coop ? ease(12, dt) : 1, nx = lerp(F.x, f.x, k), nz = lerp(F.z, f.z, k), mv = Math.hypot(nx - F.x, nz - F.z);
      if (mv > 0.001) { F.roll += mv * 0.3; F.m.rotation.y += wrap(Math.atan2(nx - F.x, nz - F.z) - F.m.rotation.y) * ease(6, dt); if (Math.random() < dt * 10) this.fx.burst(nx, f.y + 0.3, nz, { n: 1, dust: true, color: this.dustCol, speed: 3, life: 0.7, size: 1.2, grow: 2.5, grav: -1, alpha: 0.3, spread: 2 }); }
      F.x = nx; F.z = nz; F.y = lerp(F.y, f.y, ease(10, dt));
      F.g.position.set(F.x, F.y, F.z);
      const held = f.haulers.length > 0;
      F.m.position.y = held ? Math.abs(Math.sin(F.roll * 2)) * 0.4 : 0; F.m.rotation.z = held ? Math.sin(F.roll * 2) * 0.08 : 0;
      if (!held) F.m.rotation.y += dt * 0.4;
      F.m.scale.setScalar(0.3 + 0.7 * (1 - (1 - F.born) ** 3));
      const live = c.phase === 'forage';
      F.d.material.uniforms.uT.value = t; F.d.material.uniforms.uA.value = live ? (held ? 0.2 : 0.55) : 0.1;
      F.b.material.uniforms.uT.value = t; F.b.material.uniforms.uA.value = live && !held ? 0.35 : 0;
    });

    game.drops.forEach((d, i) => {
      const D = this.drops[i]; if (!D) return;
      D.core.visible = d.wait <= 0;
      if (D.bub) D.core.children.forEach((b, j) => { if (b.isSprite) return; const u = (t * 0.45 + j / 9) % 1; b.position.set(Math.sin(u * 9 + j) * 0.8, 1 + u * 22, Math.cos(u * 7 + j * 2) * 0.8); b.scale.setScalar(0.4 + ((j * 0.37) % 1) * 0.7 + u * 0.4); });
      else { const w = Math.sin(t * 3 + i) * 0.05; D.core.scale.set(1 + w, 1 - w, 1 + w); D.core.position.y = 0.2 + Math.sin(t * 2 + i) * 0.15; }
    });
    this.secret.visible = !game.secrets.has(game.stage);
    this.secret.rotation.y = t * 1.5; this.secret.position.y = L.secret.y + 2.5 + Math.sin(t * 2) * 0.4;

    // nest & exit
    this.larder.count = Math.round(clamp(c.stock / Math.max(1, c.goal), 0, 1) * 60);
    const carryK = me ? me.carry / p.cap : 0, wantHome = c.phase === 'forage' && (carryK > 0.5 || me?.haul >= 0);
    const dHome = Math.hypot(p.x - L.nest.x, p.z - L.nest.z);
    this.nestRing.material.uniforms.uT.value = t; this.nestRing.material.uniforms.uA.value = (wantHome ? 0.8 : 0.3) * (0.35 + 0.65 * smooth(4, 20, dHome));
    this.nestBeam.material.uniforms.uT.value = t;
    this.homeK = lerp(this.homeK || 0, wantHome ? 0.6 : 0.12, ease(3, dt));
    this.nestBeam.material.uniforms.uA.value = this.homeK * smooth(10, 40, dHome);
    const mig = c.phase === 'migrate';
    this.exitK = lerp(this.exitK || 0, mig ? 1 : 0, ease(3, dt));
    this.exit.visible = this.exitK > 0.01;
    this.exitRing.material.uniforms.uT.value = this.exitBeam.material.uniforms.uT.value = t * 1.5;
    this.exitRing.material.uniforms.uA.value = this.exitBeam.material.uniforms.uA.value = this.exitK;
    if (mig && Math.random() < dt * 20) this.fx.burst(L.exit.x, 0.5, L.exit.z, { n: 1, color: HOME, speed: 2, up: 14, life: 1.6, size: 0.8, grav: 0, drag: 0.5, spread: 8 });

    this.updateTrail(game, dt, t, mig ? L.exit : (carryK >= 1 || me?.haul >= 0 || this.guide) && c.phase === 'forage' ? L.nest : null, mig ? HOME : GOLD);
    this.updateHunters(game, dt, t);
    this.updateSlams(game, dt, t);
    this.updateSweeps(game, dt, t);
    this.fx.update(dt);
  }

  placeShadow(sh, x, y, z, vis) {
    sh.visible = vis; if (!vis) return;
    const g = groundAt(this.L, x, z, y, 0.5), h = y - g;
    sh.position.set(x, g + 0.08, z); sh.scale.setScalar(Math.max(2.5, 6.5 - h * 0.15) * (h > 30 ? 0 : 1));
  }

  updateTrail(game, dt, t, target, color) {
    this.trail.visible = !!target && !this.noTrail;
    if (!this.trail.visible) { this.trailPath = null; return; }
    const p = game.p;
    this.trailT = (this.trailT || 0) - dt;
    if (!this.trailPath || this.trailT <= 0 || this.trailTarget !== target) {
      this.trailT = 0.6; this.trailTarget = target;
      this.trailPath = [{ x: p.x, z: p.z }, ...findPath(this.L, p.x, p.z, target.x, target.z)];
    }
    _c.set(color);
    const path = this.trailPath; let seg = 0, acc = 0, n = 0;
    const gap = 5, off = (t * 12) % gap;
    for (let d = 6 + off; n < 40; d += gap) {
      while (seg < path.length - 1) { const a = path[seg], b = path[seg + 1], l = Math.hypot(b.x - a.x, b.z - a.z); if (acc + l >= d) break; acc += l; seg++; }
      if (seg >= path.length - 1) break;
      const a = path[seg], b = path[seg + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, u = (d - acc) / l;
      const x = lerp(a.x, b.x, u), z = lerp(a.z, b.z, u);
      this.trailP.set([x, this.L.base(x, z) + 0.8 + Math.sin(d * 0.2 - t * 4) * 0.3, z], n * 3);
      const k = smooth(6, 16, d) * (1 - smooth(90, 180, d)) * 1.3;
      this.trailC.set([_c.r * k, _c.g * k, _c.b * k], n * 3); n++;
    }
    this.trail.geometry.setDrawRange(0, n); this.trail.geometry.attributes.position.needsUpdate = this.trail.geometry.attributes.color.needsUpdate = true;
  }

  updateHunters(game, dt, t) {
    const c = game.colony;
    this.alert = 0;
    while (this.hunters.length > c.hunters.length) { const H = this.hunters.pop(); this.world.remove(H.m.g, H.lane, H.sh); }
    c.hunters.forEach((h, i) => {
      let H = this.hunters[i];
      if (!H) {
        H = this.hunters[i] = { m: makeHunter(this.L.hunter), x: h.x, y: h.y, z: h.z, yaw: h.yaw, sp: 0, lane: decal(DANGER, 1), sh: shadowBlob(16) };
        this.world.add(H.m.g, H.lane, H.sh);
      }
      const k = game.coop ? ease(h.state === 'lunge' ? 25 : 10, dt) : 1;
      const nx = lerp(H.x, h.x, k), nz = lerp(H.z, h.z, k);
      if (dt > 0) H.sp = lerp(H.sp, Math.min(60, Math.hypot(nx - H.x, nz - H.z) / dt), ease(8, dt));
      H.x = nx; H.z = nz; H.y = lerp(H.y, h.y, ease(12, dt)); H.yaw += wrap(h.yaw - H.yaw) * (game.coop ? ease(12, dt) : 1);
      H.m.g.position.set(H.x, H.y, H.z); H.m.g.rotation.y = H.yaw;
      const kk = h.state === 'wind' ? clamp(h.st / T.hunterWindSec, 0, 1) : h.state === 'lunge' ? clamp(h.st / T.hunterLungeSec, 0, 1) : 0;
      H.m.update(dt, { state: h.state, k: kk, t: h.st, speed: h.state === 'lunge' ? 0 : H.sp, time: t + i * 3 });
      H.sh.position.set(H.x, H.y + 0.1, H.z);
      const hunting = h.target === game.me && ['notice', 'chase', 'wind', 'lunge'].includes(h.state);
      if (hunting) this.alert = 1;
      H.lane.visible = h.state === 'wind';
      if (H.lane.visible) {
        const dx = h.lx - h.x, dz = h.lz - h.z, len = Math.max(4, Math.hypot(dx, dz)) + 3;
        H.lane.position.set(h.x + Math.sin(Math.atan2(dx, dz)) * len / 2, H.y + 0.3, h.z + Math.cos(Math.atan2(dx, dz)) * len / 2);
        H.lane.rotation.y = Math.atan2(dx, dz); H.lane.scale.set(T.hunterHitCm, 1, len / 2);
        const u = H.lane.material.uniforms; u.uK.value = kk; u.uT.value = t; u.uAsp.value = len / (T.hunterHitCm * 2); u.uA.value = 0.7;
      }
    });
  }

  updateSlams(game, dt, t) {
    const c = game.colony, live = new Set();
    for (const s of c.slams) {
      live.add(s.id);
      let S = this.slams.get(s.id);
      if (!S) {
        S = { m: makeSlam(this.L.slam, s.r), d: decal(DANGER, 0), hit: s.t > s.warn + 0.2 };
        S.d.scale.setScalar(s.r); S.d.position.set(s.x, s.y + 0.3, s.z);
        S.m.g.position.set(s.x, s.y, s.z); S.m.g.rotation.y = s.a;
        this.world.add(S.m.g, S.d); this.slams.set(s.id, S);
      }
      const k = clamp(s.t / s.warn, 0, 1), after = s.t - s.warn;
      S.m.set(k, after);
      const u = S.d.material.uniforms; u.uK.value = k; u.uT.value = t; u.uA.value = after < 0 ? 0.5 + 0.35 * k : Math.max(0, 0.6 - after * 2);
      if (after >= 0 && !S.hit) {
        S.hit = true;
        const d = Math.hypot(s.x - game.p.x, s.z - game.p.z);
        this.view.addTrauma(clamp(1 - d / 60, 0, 1) * 0.6);
        if (this.L.slam === 'arc') { this.fx.burst(s.x, s.y + 1, s.z, { n: 40, color: 0x70b0ff, k: 5, speed: 40, life: 0.5, size: 0.5, grav: 50 }); this.fx.ring(s.x, s.y, s.z, { color: 0x60a0ff, k: 4, r1: s.r * 1.8, dur: 0.4 }); }
        else {
          this.fx.burst(s.x, s.y + 1, s.z, { n: 26, dust: true, color: this.dustCol, speed: 22, flat: true, up: 3, life: 1.1, size: 3, grow: 2.6, grav: -1, drag: 3, alpha: 0.5, spread: s.r * 0.8 });
          this.fx.burst(s.x, s.y + 1, s.z, { n: 18, dust: true, color: 0x3a3028, speed: 26, up: 14, life: 0.8, size: 0.6, grow: 1, grav: 70, drag: 0.5, spread: s.r * 0.6 });
          this.fx.ring(s.x, s.y, s.z, { color: 0xffd0a0, k: 0.5, r0: s.r * 0.6, r1: s.r * 1.6, dur: 0.35 });
        }
        this.onImpact?.(s, d);
      }
    }
    for (const [id, S] of this.slams) if (!live.has(id)) { this.world.remove(S.m.g, S.d); S.d.material.dispose(); S.m.dispose?.(); this.slams.delete(id); }
  }

  updateSweeps(game, dt, t) {
    const c = game.colony;
    for (const S of this.sweeps) {
      const lane = S.lane, sw = sweepAt(lane, c.t, S.i);
      let pos = sw?.pos, show = !!sw?.live;
      // Traffic is visible on its approach, before it can hurt.
      if (S.cars && sw && !sw.live) { pos = lane.from - sw.dir * (1 - sw.warn) * T.sweepWarnSec * lane.speed; show = true; }
      S.g.visible = show; S.sw = sw;
      const u = S.warn.material.uniforms;
      const active = sw && c.phase === 'forage';
      S.warn.visible = !!active && (!lane.push || !sw.live);
      if (S.warn.visible) { u.uT.value = t; u.uK.value = sw.live ? 1 : sw.warn; u.uA.value = (lane.push ? 0.3 : 0.55) * (sw.live ? 0.3 : 0.5 + 0.5 * sw.warn); }
      if (!show) continue;
      if (lane.axis === 'z') S.g.position.set(lane.at, 0, pos); else S.g.position.set(pos, 0, lane.at);
      if (S.cars) {
        S.cars.forEach((car, i) => (car.visible = i === sw.n % S.cars.length));
        for (const w of S.cars[sw.n % S.cars.length].userData.wheels) w.rotation.x += (dt * lane.speed) / 9;
        const d = Math.hypot(S.g.position.x - game.p.x, S.g.position.z - game.p.z);
        if (d < 90) this.view.trauma = Math.max(this.view.trauma, (1 - d / 90) * 0.45);
      } else if (this.L.sweep === 'surge') {
        S.body.rotation.z = 0; S.body.scale.x = Math.sin(t * 60) > 0 ? 1 : -1; S.body.scale.y = 0.7 + Math.random() * 0.6;
        if (dt > 0) this.fx.burst(S.g.position.x, 1, S.g.position.z, { n: 3, color: 0x60b0ff, k: 5, speed: 25, life: 0.35, size: 0.5, grav: 40, spread: 5 });
      } else if (dt > 0) {
        const dir = lane.axis === 'z' ? [0, 0.1, sw.dir] : [sw.dir, 0.1, 0];
        this.fx.burst(S.g.position.x, 1, S.g.position.z, { n: 3, color: 0xcfeaff, k: 1.2, speed: lane.speed, dir, life: 0.5, size: this.L.sweep === 'sprinkler' ? 0.35 : 0.6, grav: this.L.sweep === 'sprinkler' ? 30 : 0, drag: 0.5, spread: lane.width * 0.6, tall: 12, alpha: 0.7 });
      }
    }
  }

  // ------------------------------------------------------------------ reactions
  event(e, game) {
    const fx = this.fx, p = game.p, v = this.view;
    switch (e.type) {
      case 'crumb':
        this.flying.push({ x: e.x, y: e.y, z: e.z, v: e.v, t: 0 }); this.eat = 1; this.hero?.squash(1.5);
        fx.burst(e.x, e.y + 1.3, e.z, { n: 8 + e.v * 4, color: GOLD, speed: 9, life: 0.4, size: 0.45, grav: 10 });
        break;
      case 'recover': fx.burst(e.x, e.y + 1, e.z, { n: 8, color: GOLD, speed: 8, life: 0.4 }); break;
      case 'bank': case 'deliver': {
        const big = e.type === 'deliver', n = this.L.nest, y = this.L.base(n.x, n.z);
        fx.burst(p.x, p.y + 1.5, p.z, { n: big ? 70 : 14 + e.v * 2, color: GOLD, speed: big ? 26 : 14, up: 10, life: 1, size: 0.7, grav: 25, spread: 2 });
        fx.ring(n.x, y, n.z, { color: GOLD, r1: big ? 26 : 14, dur: 0.7, k: 2.5 });
        if (big) { fx.ring(n.x, y, n.z, { color: 0xffffff, r1: 16, dur: 0.45 }); v.addTrauma(0.25); }
        this.hero?.squash(4);
        break;
      }
      case 'allyBank': case 'allyDeliver': fx.burst(e.x, 2, e.z, { n: e.type === 'allyDeliver' ? 40 : 10, color: GOLD, speed: 12, up: 8, life: 0.8, size: 0.6 }); break;
      case 'leap': this.hero?.squash(5); fx.burst(e.x, e.y + 0.2, e.z, { n: 5, dust: true, color: this.dustCol, speed: 6, flat: true, life: 0.5, size: 0.8, grow: 2.2, grav: 0, alpha: 0.3 }); break;
      case 'land': this.hero?.squash(-clamp(e.v * 0.12, 2, 7)); fx.burst(e.x, e.y + 0.2, e.z, { n: 8, dust: true, color: this.dustCol, speed: 9, flat: true, life: 0.6, size: 1, grow: 2.4, grav: 0, drag: 4, alpha: 0.35 }); break;
      case 'mantle': this.hero?.squash(-3); break;
      case 'dash':
        this.hero?.squash(4);
        fx.burst(e.x, e.y + 0.4, e.z, { n: 10, dust: true, color: this.dustCol, speed: 14, dir: [-Math.sin(p.yaw), 0.2, -Math.cos(p.yaw)], life: 0.6, size: 1, grow: 2.6, grav: 0, drag: 4, alpha: 0.35 });
        break;
      case 'drink': fx.burst(e.x, e.y + 1.5, e.z, { n: 22, color: 0x80d8ff, speed: 12, up: 6, life: 0.7, size: 0.5 }); fx.ring(e.x, e.y, e.z, { color: 0x80d8ff, r1: 8 }); this.hero?.squash(4); break;
      case 'grab': fx.ring(e.x, e.y, e.z, { color: GOLD, r0: 8, r1: 3, dur: 0.3 }); this.hero?.squash(-3); break;
      case 'hiss': this.rear = 1; fx.ring(e.x, e.y, e.z, { color: 0xffe0c0, k: 1.6, r1: T.hissRadiusCm * (e.strong ? 1.5 : 1), dur: 0.5 }); fx.ring(e.x, e.y + 1, e.z, { color: 0xff9060, k: 1.2, r1: T.hissRadiusCm * 0.7, dur: 0.4 }); break;
      case 'allyHiss': fx.ring(e.x, this.L.base(e.x, e.z), e.z, { color: 0xffe0c0, k: 1.2, r1: T.hissRadiusCm, dur: 0.5 }); break;
      case 'hurt':
        this.flash = 1; v.hurtK = 1; v.addTrauma(0.35 + e.v * 0.15); this.hero?.squash(-8);
        fx.burst(e.x, e.y + 1, e.z, { n: 18, color: 0xff6030, speed: 18, life: 0.5, size: 0.5, grav: 30 });
        break;
      case 'down': v.addTrauma(0.5); fx.ring(e.x, e.y, e.z, { color: 0xff4020, r1: 12, dur: 0.6, k: 3 }); break;
      case 'perfect': fx.ring(e.x, e.y, e.z, { color: 0x80e0ff, r1: 10, dur: 0.5, k: 3 }); fx.burst(e.x, e.y + 1, e.z, { n: 24, color: 0x80e0ff, speed: 16, life: 0.6, grav: 0, drag: 4 }); break;
      case 'nearmiss': fx.burst(e.x, e.y + 1, e.z, { n: 10, color: 0xc0e8ff, speed: 10, life: 0.4, grav: 0, drag: 4 }); break;
      case 'revived': case 'struggle': case 'reborn': case 'heal':
        fx.burst(p.x, p.y + 1, p.z, { n: e.type === 'heal' ? 10 : 30, color: 0x70ffa0, speed: 8, up: 6, life: 0.9, grav: -4, spread: 2 });
        if (e.type !== 'heal') { fx.ring(p.x, p.y, p.z, { color: 0x70ffa0, r1: 10 }); this.hero?.squash(6); }
        break;
      case 'rescued': fx.burst(e.x, this.L.base(e.x, e.z) + 1, e.z, { n: 30, color: 0x70ffa0, speed: 10, up: 6, life: 0.9, grav: -4 }); break;
      case 'secret': fx.burst(e.x, e.y + 2.5, e.z, { n: 60, color: 0xffd040, k: 4, speed: 22, life: 1.2, size: 0.8, grav: 10 }); fx.ring(e.x, e.y, e.z, { color: 0xffd040, r1: 18, dur: 0.8, k: 3 }); break;
      case 'frenzy': case 'clear': fx.burst(p.x, p.y + 2, p.z, { n: 80, color: e.type === 'clear' ? HOME : GOLD, k: 4, speed: 30, up: 12, life: 1.4, size: 0.8, grav: 18 }); fx.ring(p.x, p.y, p.z, { color: GOLD, r1: 30, dur: 0.9, k: 3 }); break;
      case 'exit': fx.burst(e.x, e.y + 1, e.z, { n: 50, color: HOME, speed: 10, up: 20, life: 1.2, grav: 0, spread: 3 }); break;
      case 'stage': this.hero?.resetPose(); break;
    }
  }
}
