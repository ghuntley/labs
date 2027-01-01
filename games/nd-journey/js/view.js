// Draws one cross-section of R^n, and, while the traveller is lifted, the
// reachable cross-section along the focused axis hovering over it.
import { THREE, Kit, G, shared, glowSprite, glowTex, canvasTex, litMaterial } from './kit.js';
import { T } from './tuning.js';
import { AXES, sliceScale, hidden2, onGround, rectDist } from './space.js';
import { route, legs, outlook, within } from './nav.js';
import { THEMES } from './themes.js';
import { makeSky } from './sky.js';
import { islandGeo, wallGeo, ghostGeo, floorMaterial, ghostMaterial, outline } from './islands.js';
import { makeCharacter, poseCharacter, mat as castMat } from './models.js';
import { makePlace, propSet, addProp, snackGeo, makeDonut, makePie, makeBuzzkill, badgeTex, glowMat } from './props.js';
import { makeFx } from './fx.js';
import { drawGlyph } from './glyphs.js';
import { hazardSlice } from './sim.js';
import { clamp, damp, lerp, rng, smooth, easeOut } from './util.js';

const S = T.stopU;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const W = (p, h = 0, out = V3()) => out.set(p[0], h, -p[1]);

// Each hidden axis leans its own way when slices slide past one another.
const FANS = [[0.5, 0.8, -0.3], [-0.5, 0.8, -0.3], [0, 0.85, -0.5], [0.8, 0.6, 0], [-0.8, 0.6, 0], [0.35, 0.7, -0.6], [-0.35, 0.7, -0.6]];
export const fanDir = k => { const f = FANS[(k - 2) % FANS.length]; return V3(f[0], f[1], f[2]).normalize(); };

const STAGE = [34, 22, 1, 10];
export const QUALITY = [
  { pr: 0.75, sky: 0.25, oct: 3, fx: 0.45, aa: false, props: 0.5, layers: 1 },
  { pr: 1.25, sky: 0.35, oct: 4, fx: 0.75, aa: true, props: 0.8, layers: 2 },
  { pr: 2, sky: 0.5, oct: 5, fx: 1, aa: true, props: 1, layers: 2 },
];

export class View {
  constructor(canvas, { quality = 2, preserve = false } = {}) {
    this.canvas = canvas; this.qi = quality; this.q = QUALITY[quality];
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.q.aa, powerPreference: 'high-performance', preserveDrawingBuffer: preserve, stencil: false });
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(40, 1, 0.5, 400);
    this.sky = makeSky(this.q.oct); this.scene.add(this.sky.mesh);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#402050', 1.5); this.sun = new THREE.DirectionalLight('#ffffff', 2.0);
    this.sun.position.set(-4, 10, 6); this.scene.add(this.hemi, this.sun);
    this.U = { uSun: { value: V3(-0.45, 0.8, 0.4).normalize() }, uSunC: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uRimC: { value: new THREE.Color() },
      uFog: { value: new THREE.Color() }, uGlowC: { value: new THREE.Color('#ff5fa2') }, uHero: { value: V3() }, uTime: shared.uTime, uHigh: { value: 0 }, uGlow: { value: 0 } };
    this.fx = makeFx(this.scene, this.q.fx);
    this.prefs = { shake: 1, flash: 1, motion: 1, guide: 2 };
    this.t = 0; this.high = 0; this.reveal = 0; this.trauma = 0; this.pulse = 0; this.kick = V3(); this.zoomKick = 0;
    this.target = V3(); this.camPos = V3(); this.fan = fanDir(2); this.fanK = 2; this.spread = 0;
    this.cine = null; this.scale = 1;
    this.lay = { gap: 1.0, lift: 0.55, lean: 0.35 };
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.labels = []; // screen-space tags for the HUD
    this.initShared();
    this.resize();
  }

  initShared() {
    // guide dots
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }), 160);
    this.dots.renderOrder = 30; this.dots.frustumCulled = false; this.dots.count = 0; this.scene.add(this.dots);
    this.dotHalo = new THREE.InstancedMesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: '#2a1030', transparent: true, opacity: 0.55, depthTest: false, depthWrite: false }), 160);
    this.dotHalo.instanceMatrix = this.dots.instanceMatrix; this.dotHalo.renderOrder = 29; this.dotHalo.frustumCulled = false; this.dotHalo.count = 0; this.scene.add(this.dotHalo);
    this.dots.setColorAt(0, new THREE.Color());
    // doorway marker
    const m = this.marker = new THREE.Group();
    const mm = this.markerMat = new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    this.markerRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.2, 40).rotateX(-Math.PI / 2), mm);
    const beamTex = canvasTex(4, 64, (g) => { const l = g.createLinearGradient(0, 0, 0, 64); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,255,255,.9)'); g.fillStyle = l; g.fillRect(0, 0, 4, 64); });
    this.beamTex = beamTex;
    this.markerBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 3, 32, 1, true).translate(0, 1.5, 0), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.chevrons = [0, 1, 2].map(i => { const c = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.6, 4), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, depthTest: false })); c.renderOrder = 31; m.add(c); return c; });
    m.add(this.markerRing, this.markerBeam); this.markerRing.renderOrder = 11; m.visible = false; this.scene.add(m);
    this.glyphTex = {};
    this.shadowTex = canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(20,0,30,.6)'); r.addColorStop(1, 'rgba(20,0,30,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    this.shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.snackG = snackGeo();
    this.snackM = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#7a4a00' });
  }

  padTex(k) {
    return this.glyphTex[k] ??= canvasTex(256, 256, (g, w) => {
      const a = AXES[k]; g.translate(w / 2, w / 2);
      const rr = (s, r) => { g.beginPath(); g.roundRect(-s, -s, s * 2, s * 2, r); };
      g.fillStyle = 'rgba(30,10,50,.55)'; rr(120, 44); g.fill();
      g.strokeStyle = a.color; g.lineWidth = 12; rr(112, 40); g.stroke();
      g.setLineDash([18, 16]); g.lineWidth = 5; rr(90, 28); g.stroke(); g.setLineDash([]);
      g.fillStyle = a.color; drawGlyph(g, a.glyph, 0, 0, 104);
      g.fillStyle = '#2a1030'; g.font = '900 54px Outfit, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (!['ring', 'moon', 'eye', 'bolt'].includes(a.glyph)) g.fillText(a.id, 0, a.glyph === 'triangle' || a.glyph === 'drop' ? 16 : 4);
    });
  }

  setQuality(i) { this.qi = i; this.q = QUALITY[i]; this.scale = 1; this.fx.scale = this.q.fx; this.resize(); }

  // Head shots for the crew picker, drawn once with the main renderer.
  portraits(n) {
    if (this.shots) return this.shots;
    const r = this.renderer, S2 = 192, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    scene.add(new THREE.HemisphereLight('#ffffff', '#8060a0', 1.5)); const d = new THREE.DirectionalLight('#fff0dd', 1.9); d.position.set(2, 4, 5); scene.add(d);
    cam.position.set(0.7, 1.95, 3.1); cam.lookAt(0, 1.68, 0);
    const rt = new THREE.WebGLRenderTarget(S2, S2, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const px = new Uint8Array(S2 * S2 * 4), cv = document.createElement('canvas'); cv.width = cv.height = S2; const g = cv.getContext('2d'), img = g.createImageData(S2, S2);
    const prevA = r.getClearAlpha(), prevC = r.getClearColor(new THREE.Color());
    r.setClearColor(0x000000, 0); this.shots = [];
    for (let i = 0; i < n; i++) {
      const ch = makeCharacter(i); for (let k = 0; k < 20; k++) poseCharacter(ch, { speed: 0, charge: -1 }, 0.05);
      ch.bong.visible = false; scene.add(ch.root);
      r.setRenderTarget(rt); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, S2, S2, px);
      for (let y = 0; y < S2; y++) img.data.set(px.subarray((S2 - 1 - y) * S2 * 4, (S2 - y) * S2 * 4), y * S2 * 4);
      g.putImageData(img, 0, 0); this.shots.push(cv.toDataURL()); scene.remove(ch.root);
    }
    r.setRenderTarget(null); r.setClearColor(prevC, prevA); rt.dispose();
    return this.shots;
  }

  resize(w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight) {
    this.w = w; this.h = h;
    const pr = Math.min(devicePixelRatio || 1, this.q.pr) * this.scale;
    this.renderer.setPixelRatio(this.fixedPR ?? pr);
    this.renderer.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    const v = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.sky.size(v.x, v.y, this.q.sky);
  }

  // ---------- building a course ----------
  clear() {
    for (const d of this.disposables ?? []) d.dispose();
    this.disposables = [];
    this.scene.remove(this.world); this.world = new THREE.Group(); this.scene.add(this.world);
    this.fx.clear(); this.run = null; this.labels = [];
    this.marker.visible = false; this.dots.count = this.dotHalo.count = 0;
  }
  own(x) { this.disposables.push(x); return x; }

  setTheme(id) {
    const th = this.th = THEMES[id] ?? THEMES.lounge; this.themeId = id;
    const u = this.sky.u; u.uA.value.set(th.sky[0]); u.uB.value.set(th.sky[1]); u.uC.value.set(th.sky[2]);
    this.U.uSunC.value.set(th.light).multiplyScalar(0.72); this.U.uAmb.value.set(th.amb).lerp(new THREE.Color('#ffffff'), 0.35).multiplyScalar(0.62);
    this.U.uRimC.value.set(th.rim); this.U.uFog.value.set(th.fog);
    this.hemi.color.set(th.amb).lerp(new THREE.Color('#ffffff'), 0.5); this.hemi.groundColor.set(th.under);
    this.sun.color.set(th.light); shared.uRim.value.set(th.rim);
  }

  load(run, me, o = {}) {
    this.clear();
    this.run = run; this.me = me; this.level = run.level;
    const L = run.level, spec = L.spec;
    this.setTheme(spec.theme ?? 'lounge');
    this.sky.u.uWild.value = clamp((L.n - 4) / 10);
    const th = this.th;
    this.floorMat = this.own(floorMaterial(th, this.U));
    this.ghosts = []; this.ghostPool = new Map();
    this.bodies = L.space.bodies.map((b, i) => this.makeBody(b, i));
    this.layerBodies();
    this.decorate();

    // landmarks
    this.marks = [['A', L.start, spec.from ?? 'couch', '#8ff5e0'], ['B', L.goal, spec.to ?? 'fridge', '#ffd23f']].map(([ch, p, place, col]) => this.makeMark(ch, p, place, col));

    // snacks
    this.snackMesh = new THREE.InstancedMesh(this.snackG, this.snackM, Math.max(1, L.snacks.length + 12));
    this.snackMesh.frustumCulled = false; this.snackMesh.count = 0; this.world.add(this.snackMesh); this.own(this.snackMesh);
    this.snackGlow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 1.7), this.own(new THREE.MeshBasicMaterial({ map: glowTex(), color: '#ffb830', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })), Math.max(1, L.snacks.length + 12));
    this.own(this.snackGlow.geometry); this.snackGlow.frustumCulled = false; this.snackGlow.renderOrder = 10; this.world.add(this.snackGlow);
    this.donuts = L.donuts.map((p, i) => { const g = new THREE.Group(), d = makeDonut(); g.add(d, glowSprite('#ffc020', 3.6, 0.8)); this.world.add(g); return { g, d, p, i }; });
    this.pie = null;
    if (run.prize) { const g = new THREE.Group(), d = makePie(); d.scale.setScalar(1.2); g.add(d, glowSprite('#ffdf70', 5, 0.9)); const beam = this.beam('#ffe27a', 0.9, 9, 0.35); g.add(beam); beam.position.y = -1; this.world.add(g); this.pie = { g, d }; }
    this.hazards = run.hazards.map((h, i) => {
      const z = makeBuzzkill(h.kind); this.world.add(z.root); this.own(z.mat);
      const sh = this.blob(2.4); const warn = new THREE.Mesh(this.own(new THREE.RingGeometry(0.8, 1, 6).rotateX(-Math.PI / 2)), this.own(new THREE.MeshBasicMaterial({ color: z.tint, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
      warn.renderOrder = 11; this.world.add(warn);
      return { ...z, h, i, sh, warn };
    });
    this.cast = new Map();
    for (const tr of run.travellers) this.actor(tr);
    this.cloudFx = 0;
    this.backdrop();
    this.fanK = me.focus; this.fan = fanDir(me.focus); this.spread = 0; this.reveal = 0; this.high = 0;
    W(me.p, 0, this.target); this.look = V3(); this.snapCam = true; this.routeKey = null; this.legs = [];
    this.intro = o.intro ?? 0; this.hideGuide = false; this.stage = null; this.quiet = false; this.sv = null; this.picks = null; this.near = null; this.nearKey = -1; this.lastGuide = null; this.guide = null; this.layerInfo = []; this.trauma = 0; this.kick.set(0, 0, 0);
    this.skyShift = V3(); this.hueT = 0;
  }

  beam(color, r, h, a) {
    const m = new THREE.Mesh(this.own(new THREE.CylinderGeometry(r, r, h, 24, 1, true).translate(0, h / 2, 0)), this.own(new THREE.MeshBasicMaterial({ map: this.beamTex, color, transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
    m.renderOrder = 12; return m;
  }
  blob(s) {
    this.blobMat ??= new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const m = new THREE.Mesh(this.shadowGeo, this.blobMat); m.scale.setScalar(s); m.renderOrder = 5; this.world.add(m); return m;
  }

  makeBody(b, i) {
    const th = this.th, grp = new THREE.Group();
    let geo;
    if (b.kind === 'wall') geo = wallGeo(b, th, 1.5);
    else if (b.role === 'shaft') geo = islandGeo(b, th, { top: new THREE.Color(th.top).lerp(new THREE.Color(AXES[b.axis].color), 0.35), side: AXES[b.axis].color, depth: 0.5, under: 1.0 });
    else if (b.role === 'hall') geo = islandGeo(b, th, { depth: 0.5, under: 0.9 });
    else geo = islandGeo(b, th, b.role === 'bridge' || b.role === 'nook' ? { side: b.axis >= 0 ? AXES[b.axis].color : th.side } : {});
    let fm = this.floorMat;
    if (b.kind === 'wall') fm = this.own(floorMaterial(th, this.U, { uAxisC: { value: new THREE.Color(b.axis >= 0 ? AXES[b.axis].color : th.wall2) } }));
    const mesh = new THREE.Mesh(this.own(geo), fm); grp.add(mesh);
    grp.position.set(b.cx, 0, -b.cy); grp.visible = false; this.world.add(grp);
    const o = { b, i, grp, mesh, y: 0, f: 0, thin: 0, thinV: 0 };
    if (b.role === 'shaft') {
      const pm = this.own(new THREE.MeshBasicMaterial({ map: this.padTex(b.axis), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
      const pad = new THREE.Mesh(this.own(new THREE.PlaneGeometry(b.hw * 1.8, b.hh * 1.8).rotateX(-Math.PI / 2)), pm);
      pad.position.y = 0.03; pad.renderOrder = 6; grp.add(pad); o.pad = pad;
    }
    if (b.kind === 'ground' && b.role === 'deep') {
      // inlaid border in the colours of the axes this floor runs deep in
      const k = b.spans; o.deep = k;
      const pts = outline(b.hw - 0.45, b.hh - 0.45, Math.max(0.3, b.r - 0.3), 4, 1.0);
      const dm = this.own(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      const inst = new THREE.InstancedMesh(this.own(new THREE.BoxGeometry(0.34, 0.05, 0.16)), dm, pts.length);
      const m4 = new THREE.Matrix4(), c = new THREE.Color();
      // resample evenly
      const per = []; let tot = 0; for (let j = 0; j < pts.length; j++) { const a = pts[j], d = pts[(j + 1) % pts.length]; const l = Math.hypot(d[0] - a[0], d[1] - a[1]); per.push(l); tot += l; }
      const cnt = Math.floor(tot / 0.9); let acc = 0, j = 0;
      for (let q = 0; q < cnt; q++) {
        const s = q / cnt * tot; while (acc + per[j] < s) acc += per[j++];
        const a = pts[j], d = pts[(j + 1) % pts.length], t = (s - acc) / (per[j] || 1);
        m4.makeRotationY(-Math.atan2(d[1] - a[1], d[0] - a[0])).setPosition(lerp(a[0], d[0], t), 0.02, lerp(a[1], d[1], t));
        inst.setMatrixAt(q, m4); inst.setColorAt(q, c.set(AXES[k[q % k.length]].color));
      }
      inst.count = cnt; grp.add(inst); this.own(inst);
    }
    return o;
  }
  // Overlapping floors sit a hair apart so they never fight.
  layerBodies() {
    const gs = this.bodies.filter(o => o.b.kind === 'ground');
    const rank = o => (o.b.role === 'shaft' ? 3 : o.b.role === 'hall' ? 0 : o.b.role === 'deep' ? 2 : 1);
    gs.forEach((o, i) => { o.y = rank(o) * 0.04 + (i % 4) * 0.008 - 0.06; if (o.b.role === 'shaft') o.y = 0.1; });
  }

  // Scenery stands on little saucers off the back rim, clear of anywhere a
  // foreseen floor could appear.
  decorate() {
    const L = this.level, th = this.th, set = propSet(th), R = rng(L.spec.seed ?? 1);
    const taken = [];
    const near = (b, c) => { let n = 0; for (let k = 2; k < L.n; k++) { const d = Math.max(0, b.lo[k] - c.hi[k], c.lo[k] - b.hi[k]); if (d > 0) { if (d > S * 2.1) return false; n++; } } return n <= 1; };
    for (const o of this.bodies) {
      const b = o.b;
      if (b.kind !== 'ground' || b.role === 'shaft' || b.role === 'hall' || b.role === 'bridge' || L.spec.parlour) continue;
      const k = new Kit(), g = new Kit();
      const nb = L.space.ground.filter(c => c !== b && near(b, c));
      const want = Math.max(1, Math.round(clamp(b.hw * b.hh / 9, 1, 4) * this.q.props));
      let got = 0;
      for (let t = 0; t < 30 && got < want; t++) {
        const side = R(), out = 1.5 + R() * 1.6;
        let x, y;
        if (side < 0.6) { x = b.cx + (R() * 2 - 1) * b.hw; y = b.y1 + out; }
        else if (side < 0.8) { x = b.x0 - out; y = b.cy + R() * b.hh; }
        else { x = b.x1 + out; y = b.cy + R() * b.hh; }
        if (nb.some(q => rectDist(q, x, y) < 1.6)) continue;
        if (taken.some(s => Math.hypot(s[0] - x, s[1] - y) < 3.4)) continue;
        if ([L.start, L.goal].some(m => Math.abs(m[0] - x) < 5 && y > m[1] - 2 && y < m[1] + 12)) continue;
        taken.push([x, y]); got++;
        const name = R.pick(set), sc = 0.9 + R() * 0.4, dy = -0.9 + R() * 1.3, lx = x - b.cx, lz = -(y - b.cy), rr = 1.15 * sc;
        k.cyl(th.top, lx, dy - 0.1, lz, rr, rr * 0.95, 0.2, 10); k.cyl(th.side, lx, dy - 0.36, lz, rr * 0.95, rr * 0.8, 0.34, 10); k.cone(th.under, lx, dy - 0.53 - rr * 0.8, lz, rr * 0.8, rr * 1.6, 10, Math.PI);
        const ry = (R() - 0.5) * 1.0;
        k.push(lx, dy, lz, ry, 0, 0, sc); g.push(lx, dy, lz, ry, 0, 0, sc);
        addProp(name, k, g, R, th); k.pop(); g.pop();
      }
      if (!k.empty) o.grp.add(new THREE.Mesh(this.own(k.geometry()), castMat()));
      if (!g.empty) o.grp.add(new THREE.Mesh(this.own(g.geometry()), glowMat()));
    }
  }

  dressParlour() {
    const A = this.marks[0];
    A.g.children[0].visible = false; A.g.position.set(0, 0, 0); A.model.position.set(-1.6, 0, -2.3); A.model.rotation.y = 0.2; A.model.scale.setScalar(1.05);
    for (const o of this.bodies) if (o.pad) o.pad.visible = false;
    const k = new Kit(), g = new Kit(), R = rng(8);
    k.cyl('#7b4bd1', 0.3, 0.03, 0.9, 2.6, 2.6, 0.04, 40); k.cyl('#f6b73c', 0.3, 0.05, 0.9, 2.2, 2.2, 0.04, 40); k.cyl('#d8452f', 0.3, 0.07, 0.9, 1.9, 1.9, 0.04, 40); k.cyl('#f6b73c', 0.3, 0.09, 0.9, 1.0, 1.0, 0.04, 32);
    for (const [n, x, z, ry, s] of [['plant', -4.6, -0.6, 0, 1.5], ['speaker', 2.6, -2.6, -0.4, 1.2], ['lava', -4.3, 1.3, 0, 1.3], ['beanbag', 3.6, -0.4, -0.8, 1.2], ['books', -2.6, 2.2, 0.5, 1], ['lava', 1.2, -3.2, 0, 1.1]]) {
      k.push(x, 0, z, ry, 0, 0, s); g.push(x, 0, z, ry, 0, 0, s); addProp(n, k, g, R, this.th); k.pop(); g.pop();
    }
    this.world.add(new THREE.Mesh(this.own(k.geometry()), castMat()), new THREE.Mesh(this.own(g.geometry()), glowMat()));
  }

  makeMark(ch, p, place, col) {
    const g = new THREE.Group(); W(p, 0, g.position); this.world.add(g);
    const model = makePlace(place);
    // Stand the landmark just behind its point, on a porch of its own.
    const cut = this.level.space.slice(p);
    let back = 2.2; const porch = new THREE.Group();
    let y = p[1]; while (y < p[1] + 6 && onGround(cut, p[0], y + 0.25)) y += 0.25;
    back = clamp(y - p[1] + 1.3, 2.4, 7.5);
    const th = this.th;
    const pb = { hw: 2.9, hh: 1.9, r: 1.2, seed: ch.charCodeAt(0) * 7 };
    const pm = new THREE.Mesh(this.own(islandGeo(pb, th, { top: th.trim, under: 2.2 })), this.floorMat);
    porch.add(pm); porch.position.set(0, -0.12, -back); model.position.set(0, 0, -back); model.scale.setScalar(ch === 'A' ? 0.95 : 1.1);
    g.add(porch, model);
    const ringM = this.own(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
    const ring = new THREE.Mesh(this.own(new THREE.RingGeometry(1.25, 1.6, 48).rotateX(-Math.PI / 2)), ringM); ring.position.y = 0.16; ring.renderOrder = 8; g.add(ring);
    const tex = this.own(canvasTex(128, 128, (c, w) => { c.fillStyle = col; c.globalAlpha = 0.9; c.font = '92px Shrikhand, Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, 64, 70); }));
    const letter = new THREE.Mesh(this.own(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), this.own(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9 })));
    letter.position.y = 0.15; letter.renderOrder = 8; g.add(letter);
    const badge = new THREE.Sprite(this.own(new THREE.SpriteMaterial({ map: this.own(badgeTex(ch, col)), transparent: true, depthTest: false, fog: false })));
    badge.scale.setScalar(ch === 'B' ? 2.3 : 1.6); badge.renderOrder = 40; badge.position.set(0, ch === 'B' ? 6.2 : 4.6, -back);
    const holder = new THREE.Group(); holder.add(badge); W(p, 0, holder.position); this.world.add(holder);
    let beam = null, glow = glowSprite(col, 7, 0.35); glow.position.set(0, 1.5, -back * 0.5); g.add(glow);
    if (ch === 'B') { beam = this.beam(col, 1.4, 16, 0.4); g.add(beam); }
    return { ch, p, g, model, ring, badge, holder, beam, back, col, glow };
  }

  actor(tr) {
    let a = this.cast.get(tr.id);
    if (a) return a;
    const ch = makeCharacter(tr.look);
    ch.root.scale.setScalar(1.25);
    this.world.add(ch.root);
    a = { tr, ch, sh: this.blob(1.7), vis: 1, pos: V3(), trail: 0, alpha: 1 };
    if (tr !== this.me) {
      // rivals get their own materials so they can fade to ghosts
      ch.root.traverse(m => { if (m.isMesh && m.material === castMat()) { m.material = a.mat ??= this.own(litMaterial({ transparent: true })); } });
    }
    this.cast.set(tr.id, a);
    return a;
  }
  dropActor(id) { const a = this.cast.get(id); if (!a) return; this.world.remove(a.ch.root, a.sh); this.cast.delete(id); }

  // Far scenery: a slowly turning projection of a real n-cube, and drifters.
  backdrop() {
    const n = Math.min(this.level.n, 6), R = rng((this.level.spec.seed ?? 3) + 5);
    const verts = [], edges = [];
    const N = 1 << n;
    for (let i = 0; i < N; i++) { verts.push(Array.from({ length: n }, (_, k) => (i >> k & 1 ? 1 : -1))); for (let k = 0; k < n; k++) if (!(i >> k & 1)) edges.push(i, i | 1 << k); }
    const g = this.own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setIndex(edges);
    const cols = new Float32Array(N * 3); const c = new THREE.Color();
    for (let i = 0; i < N; i++) { c.set(AXES[2 + (i % (this.level.n - 2))].color); cols.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const m = this.own(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: n > 5 ? 0.13 : n > 4 ? 0.2 : 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
    const cube = new THREE.LineSegments(g, m); cube.frustumCulled = false; this.world.add(cube);
    this.hyper = { cube, verts, n, tmp: new Array(n) };

    this.far = new THREE.Group(); this.world.add(this.far);
    const k = new Kit(), gl = new Kit(), th = this.th;
    // a ringed planet and a moon
    const pc = new THREE.Color(th.sky[2]).lerp(new THREE.Color(th.sky[1]), 0.4);
    k.add(G.sphere(32, 20), v => (Math.sin(v.y * 9 + Math.sin(v.x * 3) * 0.8) > 0.3 ? pc : pc.clone().lerp(new THREE.Color(th.sky[1]), 0.6)), -75, 30, -110, 24, 24, 24, 0.3, 0, 0.3);
    k.add(new THREE.RingGeometry(30, 42, 64, 1).toNonIndexed(), new THREE.Color(th.trim).lerp(pc, 0.5), -75, 30, -110, 1, 1, 1, -1.25, 0, 0.25);
    k.add(new THREE.RingGeometry(30, 42, 64, 1).toNonIndexed(), new THREE.Color(th.trim).lerp(pc, 0.5), -75, 30, -110, 1, 1, 1, Math.PI - 1.25, 0, -0.25);
    k.add(G.sphere(20, 14), th.wall, 95, -25, -90, 8);
    const cnt = Math.round(26 * this.q.props);
    for (let i = 0; i < cnt; i++) {
      const a = R() * 6.283, d = 50 + R() * 70, x = Math.cos(a) * d * 1.3, z = Math.sin(a) * d - 20, y = -50 + R() * 45, s = 1.5 + R() * 4;
      k.add(G.dode(), th.under, x, y, z, s, s * 0.8, s, R() * 3, R() * 3); k.cone(th.under, x, y - s, z, s * 0.9, s * 2, 7, Math.PI);
      k.cyl(th.side, x, y + s * 0.55, z, s * 0.95, s, s * 0.3, 7);
      if (i % 3 === 0) gl.add(G.octa(), AXES[2 + i % (this.level.n - 2)].color, x, y + s * 1.6, z, s * 0.3, s * 0.6, s * 0.3);
    }
    const fm = this.own(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(th.fog).multiplyScalar(0.5) }));
    this.far.add(new THREE.Mesh(this.own(k.geometry()), fm));
    if (!gl.empty) this.far.add(new THREE.Mesh(this.own(gl.geometry()), glowMat()));
  }

  // ---------- per-frame ----------
  // Offset on screen of a point q relative to the slice through p.
  // Returns NaN when q is off along some axis other than the focused one.
  project(q, p, out, h = 0) {
    W(q, h, out);
    let d = 0;
    for (let k = 2; k < q.length; k++) { const e = q[k] - p[k]; if (k === this.fanK) d = e / S; else if (Math.abs(e) > 0.5) return NaN; }
    this.offset(d, out);
    return d;
  }
  // Neighbouring slices hover in register just above the floor, each axis
  // leaning its own way, so that what you foresee lines up with where it lands.
  offset(d, out) {
    const m = Math.abs(d), e = easeOut(this.spread) * this.lay.gap, mag = (m <= 1 ? m : 1 + (m - 1) * 0.45) * e;
    out.x += this.fan.x * this.lay.lean * mag * Math.sign(d); out.z += this.fan.z * this.lay.lean * mag * Math.sign(d);
    out.y += this.lay.lift * mag;
    return out;
  }

  update(dt, alpha = 1) {
    this.t += dt; shared.uTime.value = this.t;
    const run = this.run; if (!run) return;
    const me = this.me, L = this.level;
    const p = this.p = this.p?.length === me.n ? this.p : new Array(me.n);
    for (let k = 0; k < me.n; k++) p[k] = lerp(me.prev[k], me.p[k], alpha);

    const lifted = me.lifted && !me.done || this.forceReveal;
    const fade = me.assist.free || run.hotbox > 0 || this.forceReveal ? 1 : clamp(me.lift / 1.2);
    this.reveal += ((lifted ? 1 : 0) * (0.35 + 0.65 * fade) - this.reveal) * damp(lifted ? 5 : 3, dt);
    if (lifted && fade < 1) this.reveal = Math.min(this.reveal, 0.35 + 0.65 * fade + 0.02);
    this.high += ((lifted ? 1 : 0) - this.high) * damp(2.5, dt);
    // refold when the focus changes
    const wantK = me.shift ? me.shift.k : me.focus;
    if (wantK !== this.fanK) {
      this.spread -= dt * 8;
      if (this.spread <= 0 || me.shift || this.reveal < 0.05) { this.spread = me.shift ? 1 : 0; this.fanK = wantK; this.fan = fanDir(wantK); }
    } else this.spread = this.reveal < 0.03 ? 0 : Math.min(1, this.spread + dt * 3);
    this._c ??= new THREE.Color();
    this.U.uGlowC.value.lerp(this._c.set(AXES[this.fanK].color), damp(6, dt));

    // route
    const showRoute = this.prefs.guide > 0 && !me.done;
    const maxSteps = this.prefs.guide > 1 ? (me.clean || run.hotbox > 0 ? T.guideCleanSteps : T.guideSteps) : 10;
    const key = me.node + ':' + maxSteps;
    if (key !== this.routeKey) { this.routeKey = key; this.legs = legs(L.nav, route(L.nav, me.node, maxSteps)); }

    W(p, 0, this.U.uHero.value);
    this.updateBodies(p, dt);
    this.updateGhosts(p, dt);
    this.updateThings(p, dt);
    this.updateCast(p, dt, alpha);
    this.updateGuide(p, dt, showRoute);
    this.updateCamera(p, dt);
    this.updateSky(p, dt);
    this.fx.update(dt);
  }

  updateBodies(p, dt) {
    for (const o of this.bodies) {
      const f = sliceScale(o.b, p);
      o.f = f; o.grp.visible = f > 0.01;
      if (!o.grp.visible) continue;
      const sy = o.b.kind === 'wall' ? 0.25 + 0.75 * f : 0.4 + 0.6 * f;
      o.grp.scale.set(f, f === 1 ? 1 : sy, f);
      if (o.b.kind === 'wall') {
        o.thinV += ((o.thin || 0) - o.thinV) * damp(8, dt);
        const u = o.mesh.material.uniforms; u.uThin.value = o.thinV; u.uThinC.value.set(AXES[this.fanK].color);
        o.grp.scale.y *= 1 - 0.6 * o.thinV;
      }
      // slices slide through along the fan as they wax and wane
      let off = 0;
      if (f < 1) { const k = this.fanK, b = o.b; off = p[k] < b.lo[k] ? b.lo[k] - p[k] : p[k] > b.hi[k] ? b.hi[k] - p[k] : 0; }
      o.grp.position.set(o.b.cx + this.fan.x * off * 0.8, o.y + this.fan.y * off * 0.8, -o.b.cy + this.fan.z * off * 0.8);
      if (o.pad) o.pad.material.opacity = (o.b.secret ? 0.12 : 0.3) + 0.7 * this.reveal * (0.85 + 0.15 * Math.sin(this.t * 4));
    }
  }

  ghostFor(o, slot) {
    const key = o.i * 8 + slot;
    let g = this.ghostPool.get(key);
    if (!g) {
      o.ggeo ??= this.own(ghostGeo(o.b, o.b.kind === 'wall'));
      g = new THREE.Mesh(o.ggeo, this.own(ghostMaterial(o.b))); g.renderOrder = 9;
      this.world.add(g); this.ghostPool.set(key, g);
    }
    g.visible = true; this.ghosts.push(g);
    return g;
  }

  // Reachable neighbourhood of the resting node, cached per region and axis.
  survey() {
    const me = this.me, nav = this.level.nav, k = this.fanK;
    if (me.node < 0) return null;
    const sv = this.sv;
    if (sv && sv.k === k && sv.here.has(me.node)) return sv;
    const o = outlook(nav, me.node, k, 4);
    const cells = set => { const a = []; for (const v of set) a.push((nav.pos[v * nav.n] + 0.5) * T.cellU, (nav.pos[v * nav.n + 1] + 0.5) * T.cellU); return a; };
    const touches = (b, a, pad = 0) => { for (let i = 0; i < a.length; i += 2) if (a[i] > b.x0 - pad && a[i] < b.x1 + pad && a[i + 1] > b.y0 - pad && a[i + 1] < b.y1 + pad) return true; return false; };
    const rest = o.rest = nav.at(me.node), hereC = cells(o.here);
    const inHere = b => sliceScale(b, rest) > 0.5;
    o.mine = this.bodies.filter(b => b.b.kind === 'ground' && inHere(b.b) && touches(b.b, hereC));
    const wallsHere = this.bodies.filter(b => b.b.kind === 'wall' && inHere(b.b) && touches(b.b, hereC, 2.2));
    o.layers = [];
    for (const dir of [1, -1]) o.sides[dir].forEach((set, i) => {
      const at = rest.slice(); at[k] += dir * (i + 1) * S;
      const c = cells(set), there = b => sliceScale(b, at) > 0.5;
      const ground = [], walls = [];
      for (const b of this.bodies) {
        if (!there(b.b) || inHere(b.b)) continue;
        if (b.b.kind === 'wall') { if (touches(b.b, c, 2.2) || touches(b.b, hereC, 0.5)) walls.push(b); }
        else if (touches(b.b, c)) ground.push(b);
      }
      const gone = wallsHere.filter(b => !there(b.b));
      o.layers.push({ d: dir * (i + 1), dir, stop: Math.round(at[k] / S), set, ground, walls, gone, at, fresh: ground.length + gone.length > 0 });
    });
    return this.sv = o;
  }

  // Which slices to foresee: toward the guided exit, else the first
  // worthwhile slice each way.
  pickLayers(sv) {
    const k = this.fanK, nx = this.legs.find(l => !l.walk);
    const out = [];
    if (nx && nx.axis === k && this.prefs.guide > 0) {
      const stop = Math.round(nx.to[k] / S);
      let L = sv.layers.find(l => l.stop === stop);
      if (!L) L = sv.layers.filter(l => l.dir === nx.dir).at(-1);
      if (L) { out.push([L, 1]); return out; }
    }
    for (const dir of [1, -1]) {
      const side = sv.layers.filter(l => l.dir === dir);
      const L = side.find(l => l.fresh) ?? side[0];
      if (L) out.push([L, 0]);
    }
    return out;
  }

  updateGhosts(p) {
    for (const g of this.ghosts) g.visible = false;
    this.ghosts.length = 0; this.layerInfo = [];
    for (const o of this.bodies) o.thin = 0;
    const vis = this.vis = this.reveal * easeOut(this.spread);
    if (vis < 0.02) return;
    const k = this.fanK, col = AXES[k].color;
    let picks;
    if (this.me.shift && this.picks && this.sv?.k === k) picks = this.picks;
    else { const sv = this.survey(); if (!sv) return; picks = this.picks = this.pickLayers(sv); }
    picks.forEach(([Ly, hot], slot) => {
      const d = Ly.stop - p[k] / S;
      if (Math.abs(d) < 0.03) return;
      const a = vis * clamp(Math.abs(d) * 1.5) * (hot ? 1 : picks.length > 1 ? 0.6 : 0.85);
      for (const o of Ly.ground) if (o.b.role !== 'shaft' || Ly.ground.length === 1 || !Ly.ground.some(g => g !== o && g.b.role !== 'shaft' && rectDist(g.b, o.b.cx, o.b.cy) < 0)) this.drawGhost(o, slot, d, col, a, hot, 1);
      for (const o of Ly.walls) this.drawGhost(o, slot, d, '#ff4a6a', a * 0.55, 0, 0.5);
      for (const o of Ly.gone) o.thin = Math.max(o.thin, a);
      this.layerInfo.push({ d, s: Ly.stop, hot, set: Ly.set, dir: Ly.dir });
    });
  }
  drawGhost(o, slot, d, col, a, hot, fill) {
    const g = this.ghostFor(o, slot);
    this.offset(d, g.position.set(o.b.cx, 0.12, -o.b.cy));
    const u = g.material.uniforms; u.uTime.value = this.t; u.uHot.value = hot; u.uC.value.set(col); u.uA.value = Math.min(1, a); u.uFill.value = fill;
  }
  // Is q inside one of the slices on display?
  shown(q) {
    for (let k = 2; k < q.length; k++) if (k !== this.fanK && Math.abs(q[k] - this.p[k]) > 1) return null;
    const s = q[this.fanK] / S;
    for (const l of this.layerInfo) if (Math.abs(l.s - s) < 0.5) return l;
    return null;
  }

  updateThings(p, dt) {
    const me = this.me, L = this.level, t = this.t, v = V3(), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = V3(), up = V3(0, 1, 0);
    const vis = this.reveal * easeOut(this.spread);
    this.labels.length = 0;
    // Where to draw a thing at q; returns scale (0 hidden).
    const place = (q, h, out, far = true) => {
      const d2 = hidden2(q, p);
      if (d2 < 4) {
        W(q, h, out);
        if (d2 > 0 && vis > 0.05 && !Number.isNaN(this.project(q, p, out, h))) return 1;
        W(q, h, out); return 1 - d2 / 4;
      }
      if (!far || vis < 0.05 || !this.shown(q)) return 0;
      const d = this.project(q, p, out, h);
      return Number.isNaN(d) ? 0 : 0.6 * vis;
    };
    this.place = place;

    for (const m of this.marks) {
      const d2 = hidden2(m.p, p), here = clamp(1 - d2 / (S * S * 0.3));
      m.g.visible = here > 0.02; m.g.scale.setScalar(Math.max(0.01, here));
      m.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.06); m.ring.rotation.y = t;
      let s = 1;
      if (here > 0.5) { W(m.p, 0, m.holder.position); }
      else {
        const d = this.project(m.p, p, v, 0);
        if (!Number.isNaN(d) && vis > 0.05 && this.shown(m.p)) { m.holder.position.copy(v); s = 0.8; }
        else { W(m.p, 0, m.holder.position); s = 0.62; }
      }
      const isB = m.ch === 'B';
      m.holder.visible = isB || here > 0.5;
      const bs = (isB ? 2.3 : 1.5) * s * (1 + Math.sin(t * 3) * 0.04);
      m.badge.scale.setScalar(bs); m.badge.position.y = (here > 0.5 ? (isB ? 6.4 : 4.4) : 3.2) + Math.sin(t * 2) * 0.2;
      m.badge.position.z = here > 0.5 ? -m.back : 0;
      m.badge.material.opacity = here > 0.5 ? 1 : 0.8;
      m.away = here <= 0.5;
      if (isB && m.away) this.labels.push({ kind: 'goal', pos: m.holder.position.clone().add(V3(0, m.badge.position.y - bs * 0.5 - 0.5, 0)), text: awayText(m.p, me.rest) });
      if (isB && here > 0.5 && Math.random() < dt * 14) { const a = Math.random() * 6.28; this.fx.glow.spawn(m.g.position.x + Math.cos(a) * 1.4, 0.2, m.g.position.z + Math.sin(a) * 1.4, { vy: 2 + Math.random() * 2, life: 1.4, s0: 0.16, c: '#ffe27a', tex: 2, vr: 3 }); }
    }

    let n = 0;
    const camQ = this.cam.quaternion;
    const put = (q, i, s, h = 0.75) => {
      const sc1 = place(q, h + Math.sin(t * 3 + i) * 0.12, v) * s; if (sc1 <= 0.02) return;
      qt.setFromAxisAngle(up, t * 2.5 + i * 0.7); sc.setScalar(sc1 * 1.15);
      m4.compose(v, qt, sc); this.snackMesh.setMatrixAt(n, m4);
      m4.compose(v, camQ, sc); this.snackGlow.setMatrixAt(n, m4); n++;
    };
    for (let i = 0; i < L.snacks.length; i++) if (!me.got[i]) put(L.snacks[i], i, 1);
    for (const d of me.drops) if (n < this.snackMesh.instanceMatrix.count && (d.t > 1.5 || Math.sin(d.t * 20) > 0)) put(d.p, n, 0.9);
    this.snackMesh.count = this.snackGlow.count = n; this.snackMesh.instanceMatrix.needsUpdate = this.snackGlow.instanceMatrix.needsUpdate = true;

    // Treasures a short detour away glint through from other slices.
    if (vis > 0.05 && !me.shift && me.node >= 0 && this.nearKey !== me.node && (this.nearT = (this.nearT ?? 0) - dt) <= 0) {
      this.nearKey = me.node; this.nearT = 0.3;
      const nav = L.nav; this.near = new Map();
      const goals = this.donuts.filter(d => !me.gotD[d.i]).map(d => [d.i, d.p]); if (this.run.prize && !this.run.prize.taken) goals.push(['pie', this.run.prize.p]);
      if (goals.length) { const w = within(nav, me.node, this.run.prize ? 50 : 30); for (const [id, q] of goals) { const via = w.via.get(nav.nearest(q)); if (via) this.near.set(id, via); } }
    }
    const glint = (id, q, h, out) => {
      let s = place(q, h, out);
      const via = vis > 0.05 && hidden2(q, p) >= 4 ? this.near?.get(id) : null;
      if (via) {
        if (s <= 0.02) { W(q, h + 0.6, out); s = 0.6 * vis; }
        if (via[0] !== this.fanK || !this.shown(q)) this.labels.push({ kind: 'loot', pos: out.clone().setY(out.y - 1.1), axis: via[0], dir: via[1], pie: id === 'pie' });
      }
      return s;
    };
    for (const d of this.donuts) {
      const s = me.gotD[d.i] ? 0 : glint(d.i, d.p, 1.2 + Math.sin(t * 2.5) * 0.15, d.g.position);
      d.g.visible = s > 0.02; if (!d.g.visible) continue;
      d.g.scale.setScalar(s * 1.2); d.d.rotation.set(0.3 * Math.sin(t), t * 2.2, 0);
    }
    if (this.pie) {
      const pr = this.run.prize, s = pr.taken ? 0 : glint('pie', pr.p, 1.3 + Math.sin(t * 3) * 0.15, this.pie.g.position);
      this.pie.g.visible = s > 0.02; this.pie.g.scale.setScalar(Math.max(0.01, s)); this.pie.d.rotation.set(0.5, t * 1.8, 0);
      if (!pr.taken && hidden2(pr.p, p) > 4 && !(vis > 0.05 && this.near?.has('pie'))) { const w = s > 0.02 ? this.pie.g.position.clone() : W(pr.p, 2); this.labels.push({ kind: 'pie', pos: w.add(V3(0, 1.6, 0)), text: 'Pie · ' + awayText(pr.p, me.rest) }); }
    }

    for (const z of this.hazards) {
      const h = z.h, r = hazardSlice(h, p), d2 = hidden2(h.p, p), dz = me.dazzle[z.i] > 0;
      let s = r / h.r;
      W(h.p, 0, v);
      const bobY = 1.25 + Math.sin(t * 3 + z.i) * 0.12;
      if (s > 0.03) { z.root.position.set(v.x, bobY, v.z); z.root.visible = true; }
      else {
        s = 0; z.root.visible = false;
        if (vis > 0.05 && this.shown(h.p)) { this.projectLoose(h.p, p, z.root.position, bobY); s = 0.6 * vis; z.root.visible = true; }
      }
      z.dz = lerp(z.dz ?? 0, dz ? 1 : 0, damp(10, dt));
      const ss = Math.max(0.01, s * h.r * (1 - z.dz * 0.45));
      z.body.scale.setScalar(ss); z.glow.scale.setScalar(3.6 * ss); z.glow.material.opacity = 0.5 * (1 - z.dz);
      const here = r > 0;
      z.sh.visible = here; z.sh.position.set(v.x, 0.14, v.z); z.sh.scale.setScalar(2.6 * Math.max(0.01, r));
      // face the hero, mostly toward the camera so the eye reads
      const yaw = Math.atan2(p[0] - h.p[0], -(p[1] - h.p[1]));
      z.body.rotation.y = (here ? clamp(yaw, -1.2, 1.2) * 0.6 * clamp(Math.cos(yaw) + 1.2, 0.3, 1) : 0) + (z.dz > 0.05 ? t * 12 * z.dz : 0);
      z.body.rotation.x = -0.35;
      z.body.rotation.z = Math.sin(t * 5 + z.i) * 0.08;
      // incoming warning
      const dh = Math.sqrt(d2), warn = !here && dh < h.rh + T.warnU && Math.hypot(h.p[0] - p[0], h.p[1] - p[1]) < 11 && onGround(this.level.space.slice(me.rest), h.p[0], h.p[1]);
      z.warn.visible = warn;
      if (warn) { const c = 1 - clamp((dh - h.rh) / T.warnU); z.warn.position.set(v.x, 0.16, v.z); z.warn.scale.setScalar(h.r * (1.5 - c * 0.6)); z.warn.material.opacity = 0.25 + c * 0.6; z.warn.rotation.y = t * 3; }
    }

    // shared smoke
    this.cloudFx -= dt;
    if (this.cloudFx <= 0) {
      this.cloudFx = 0.12;
      for (const c of this.run.clouds) {
        if (hidden2(c.p, p) > 25) continue;
        const a = Math.random() * 6.28, d = Math.random() * c.r * 0.8, mine = c.owner === me.id;
        this.fx.smoke.spawn(c.p[0] + Math.cos(a) * d, 0.4 + Math.random() * 1.2, -c.p[1] + Math.sin(a) * d, { vy: 0.4, vx: 0.3, life: 1.6, s0: 0.8, s1: 1.7, a: (mine ? 0.12 : 0.26) * clamp(c.t / 2), c: mine ? '#e8e0ff' : '#b8ffd9', c2: '#d8b8ff', tex: 1, fin: 0.3, curl: 1, vr: 0.5 });
      }
    }
  }
  projectLoose(q, p, out, h) { W(q, h, out); const d = (q[this.fanK] - p[this.fanK]) / S; this.offset(d, out); return d; }

  updateCast(p, dt, alpha) {
    const me = this.me;
    for (const tr of this.run.travellers) if (!this.cast.has(tr.id)) this.actor(tr);
    for (const tr of this.peers ?? []) { const a = this.actor(tr); a.tr = tr; }
    for (const [id, a] of this.cast) {
      const tr = a.tr, ch = a.ch, mine = tr === me;
      if (tr.gone) { this.dropActor(id); continue; }
      let s = 1;
      if (mine) W(p, 0, a.pos);
      else {
        const q = tr.p;
        const d2 = hidden2(q, p);
        if (d2 < S * S * 0.25) { W(q, 0, a.pos); s = 1 - d2 / (S * S * 0.25) * 0.6; a.ghost = 0; }
        else {
          const d = this.project(q, p, a.pos, 0), vis = this.reveal * easeOut(this.spread);
          if (!Number.isNaN(d) && vis > 0.1 && (this.shown(q) || Math.abs(d) < 1)) { s = 0.85; a.ghost = 1; }
          else { W(q, 0, a.pos); s = 0; a.ghost = 2; }
        }
        if (tr.done && !this.showDone) { a.doneT = (a.doneT ?? 0) + dt; if (a.doneT > 2.5) s = 0; } else a.doneT = 0;
      }
      a.vis = mine ? 1 : lerp(a.vis, s, damp(12, dt));
      ch.root.visible = a.vis > 0.03;
      a.sh.visible = ch.root.visible && !a.ghost;
      if (!mine && (this.peerTags !== false) && !(a.doneT > 2.5)) {
        const near = Math.hypot(tr.p[0] - p[0], tr.p[1] - p[1]);
        if (ch.root.visible || (near < 22 && a.ghost === 2 && tr.human)) this.labels.push({ kind: a.ghost ? 'peerAway' : 'peer', pos: a.pos.clone().add(V3(0, ch.root.visible ? 3.1 : 1.5, 0)), text: tr.name, sub: a.ghost ? awayText(tr.p, me.rest, true) : '', color: ch.c.robe });
      }
      if (!ch.root.visible) continue;
      const sp = tr.shift ? 0 : clamp(Math.hypot(tr.vx, tr.vy) / T.walkU);
      // hop through the shift
      let hop = 0;
      if (tr.shift) { const e = tr.shift.t / tr.shift.dur; hop = Math.sin(clamp(e) * Math.PI) * 0.9; }
      ch.root.position.copy(a.pos); ch.root.position.y += hop + 0.05;
      ch.root.scale.setScalar(1.25 * Math.max(0.01, a.vis));
      let want = Math.atan2(Math.cos(tr.face), -Math.sin(tr.face));
      if (tr.charge >= 0 || ch.hold > 0.3 || (tr.done) || ch.blow > 0.5) want = lerpAngle(want, 0.35, tr.done ? 1 : 0.75);
      if (a.faceLock !== undefined) want = a.faceLock;
      ch.root.rotation.y = a.yaw = a.yaw === undefined ? want : a.yaw + angDiff(a.yaw, want) * damp(14, dt);
      if (a.mat) { a.mat.opacity = a.ghost ? 0.5 : 0.92; a.mat.depthWrite = !a.ghost; }
      const blink = tr.mercy > 0 && !tr.done && this.prefs.flash > 0.05 && Math.sin(this.t * 40) > 0.3;
      ch.rig.visible = !blink || !mine;
      let look = 0;
      if (sp < 0.1 && mine) look = Math.sin(this.t * 0.7) * 0.5 * (tr.idle > 3 ? 1 : 0.3);
      poseCharacter(ch, { speed: sp, charge: tr.charge >= 0 ? tr.charge / T.ripFullSec : -1, air: !!tr.shift, stun: tr.stun > 0 && tr.cough <= 0, cough: tr.cough > 0, cheer: tr.done || a.cheer > 0, high: tr.lift > 0 || this.run.hotbox > 0, look }, dt);
      a.sh.position.set(a.pos.x, 0.13, a.pos.z); a.sh.scale.setScalar(1.8 * a.vis);
      if (mine) a.sh.visible = false; // the floor shader draws the hero's shadow
      // breath of particles
      a.trail -= dt;
      if (a.trail <= 0 && !a.ghost) {
        a.trail = 0.05;
        const x = ch.root.position.x, y = ch.root.position.y, z = ch.root.position.z;
        if (tr.shift) this.fx.glow.spawn(x + (Math.random() - 0.5), y + Math.random() * 2, z + (Math.random() - 0.5), { vy: 1, life: 0.5, s0: 0.3, c: AXES[tr.shift.k].color, tex: 2, vr: 5 });
        else if ((tr.boost > 0 || this.run.hotbox > 0) && sp > 0.3) this.fx.glow.spawn(x, y + 0.6 + Math.random(), z, { life: 0.6, s0: 0.35, s1: 0, c: new THREE.Color().setHSL((this.t * 1.5) % 1, 0.9, 0.6), a: 0.8 });
        else if (tr.charge >= 0 && Math.random() < 0.6) { const e = ch.ember.getWorldPosition(V3()); this.fx.glow.spawn(e.x, e.y, e.z, { vx: (Math.random() - 0.5) * 1.5, vy: 1.5 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 1.5, life: 0.4, s0: 0.09, c: '#ffb040', c2: '#ff4010' }); if (Math.random() < 0.3) this.fx.smoke.spawn(e.x, e.y, e.z, { vy: 1.2, life: 0.9, s0: 0.08, s1: 0.4, a: 0.35, tex: 1 }); }
        else if (sp > 0.6 && Math.random() < 0.25 && mine) this.fx.smoke.spawn(x, 0.15, z, { vy: 0.4, life: 0.5, s0: 0.15, s1: 0.45, a: 0.25, tex: 1, c: this.th.trim });
      }
    }
  }

  updateGuide(p, dt, show) {
    const me = this.me, vis = this.vis ?? 0;
    let n = 0; const m4 = new THREE.Matrix4(), v = V3(), c = new THREE.Color(), a = V3(), b = V3();
    this.marker.visible = false; this.guide = null;
    if (show && vis > 0.05 && !this.hideGuide && !me.shift) {
      const phase = (this.t * 1.6) % 1, spacing = 1.0;
      const dot = (pos, s, col) => { if (n >= 160) return; m4.makeScale(s, s, s).setPosition(pos); this.dots.setMatrixAt(n, m4); this.dots.setColorAt(n, c.set(col)); n++; };
      let seen = 0, run = 0;
      for (let li = 0; li < this.legs.length; li++) {
        const leg = this.legs[li];
        if (leg.walk) {
          const q0 = leg.pts[0];
          if (seen && !this.shown(q0)) break;
          const pts = li === 0 ? [[p[0], p[1]], ...leg.pts.slice(1)] : leg.pts;
          if (li === this.legs.length - 1 && hidden2(q0, this.level.goal) === 0 && Math.hypot(pts.at(-1)[0] - this.level.goal[0], pts.at(-1)[1] - this.level.goal[1]) < 2.5) pts.push(this.level.goal);
          const sm = smoothPath(pts), q = q0.slice(), col = seen ? '#fff6c0' : '#ffffff';
          let carry = phase * spacing + (li === 0 ? 0.6 : 0);
          for (let i = 0; i < sm.length - 1; i++) {
            const A = sm[i], B = sm[i + 1], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
            let s = carry;
            for (; s < len; s += spacing) {
              q[0] = lerp(A[0], B[0], s / len); q[1] = lerp(A[1], B[1], s / len);
              this.project(q, p, v, 0.3);
              dot(v, vis * (0.75 + 0.3 * Math.sin(this.t * 6 - run * 0.8)), col); run++;
            }
            carry = s - len;
          }
        } else {
          const from = li === 0 ? me.rest : leg.from;
          if (seen === 0) {
            const linked = leg.axis === this.fanK;
            this.guide = { leg, here: li === 0, from };
            W(from, 0.2, this.marker.position);
            this.showMarker(leg, vis);
            if (!linked) break;
          } else if (leg.axis !== this.fanK || !this.shown(leg.to)) {
            if (this.shown(leg.from)) { this.project(leg.from, p, v, 0.4); this.labels.push({ kind: 'next', pos: v.clone(), axis: leg.axis, dir: leg.dir, count: leg.count }); }
            break;
          }
          this.project(from, p, a, 0.3); this.project(leg.to, p, b, 0.3);
          if (seen > 0) for (let i = 0; i < 8; i++) { const an = i / 8 * 6.283 + this.t * 2; dot(v.set(b.x + Math.cos(an) * 0.7, b.y, b.z + Math.sin(an) * 0.7), vis, AXES[leg.axis].color); }
          if (++seen > 2) break;
        }
      }
    } else if (me.shift) this.guide = this.lastGuide;
    this.lastGuide = this.guide;
    this.dots.count = this.dotHalo.count = n; this.dots.instanceMatrix.needsUpdate = true; if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
  }

  showMarker(leg, vis) {
    const m = this.marker, col = AXES[leg.axis].color; m.visible = true;
    this.markerMat.color.set(col); this.markerMat.opacity = 0.95 * vis; this.markerBeam.material.color.set(col); this.markerBeam.material.opacity = 0.4 * vis;
    this.markerRing.scale.setScalar(1 + Math.sin(this.t * 6) * 0.08);
    const up = leg.dir > 0;
    this.chevrons.forEach((c, i) => {
      const ph = ((this.t * 1.2 + i / 3) % 1), h = up ? ph : 1 - ph;
      c.visible = !(this.guide?.here);
      c.position.set(0, 0.8 + h * 2.4, 0); c.rotation.set(up ? 0 : Math.PI, this.t * 2, 0);
      c.material.color.set(col); c.material.opacity = vis * Math.sin(ph * Math.PI);
    });
    this.labels.push({ kind: 'door', pos: m.position.clone().add(V3(0, 0.2, 1.6)), axis: leg.axis, dir: leg.dir, count: leg.count, here: !!this.guide?.here });
  }

  updateCamera(p, dt) {
    const me = this.me, asp = this.w / this.h;
    const hero = W(p, 0, V3());
    // look ahead along motion and toward the next doorway
    const look = V3(me.vx, 0, -me.vy).multiplyScalar(T.camLookU / T.walkU);
    const g = this.guide?.leg ?? (!me.done && this.legs[0]);
    if (g && this.reveal > 0.3) {
      const tgt = g.walk ? g.pts[g.pts.length - 1] : g.from;
      const d = W(tgt, 0).sub(hero); const l = d.length(); if (l > 0.01) look.addScaledVector(d, Math.min(l * 0.35, 4) / l);
      if (!g.walk) { // lean toward where the route continues beyond the doorway
        const after = this.legs[this.legs.indexOf(g) + 1];
        if (after?.walk) { const e = W(after.pts.at(-1), 0).sub(hero), el = e.length(); if (el > 0.01) look.addScaledVector(e, Math.min(el * 0.3, 4) / el); }
      }
    } else if (!me.done && this.legs[0]?.walk) {
      const d = W(this.legs[0].pts.at(-1), 0).sub(hero), l = d.length(); if (l > 0.01) look.addScaledVector(d, Math.min(l * 0.25, 3) / l);
    }
    if (this.snapCam) this.look.copy(look); else this.look.lerp(look, damp(2.2, dt));
    const want = hero.clone().add(this.look);
    if (this.snapCam) this.target.copy(want); else this.target.lerp(want, damp(T.camLerp, dt));
    this.snapCam = false;

    // fit roughly 24×15 units on landscape, fewer across on portrait
    const portrait = asp < 1;
    const halfW = portrait ? lerp(7.5, 10, clamp((asp - 0.45) / 0.55)) : 13.5, halfH = portrait ? 12 : 8.6;
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2));
    let dist = Math.max(halfH / tanV, halfW / (tanV * asp));
    dist = Math.min(dist, 60) * (1 + this.reveal * 0.12 * (this.prefs.motion ? 1 : 0.5)) * (1 + this.zoomKick) * (me.charge >= 0 && this.prefs.motion ? 1 - 0.05 * clamp(me.charge / T.ripFullSec) : 1);
    this.dist = this.dist && !this.snapDist ? lerp(this.dist, dist, damp(4, dt)) : dist;
    this.zoomKick *= Math.exp(-5 * dt); this.kick.multiplyScalar(Math.exp(-7 * dt));
    const pitch = portrait ? 0.98 : 0.86; // radians above the floor
    let yaw = 0;
    if (this.prefs.motion) yaw = Math.sin(this.t * 0.25) * 0.03 * this.high;
    const off = V3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(this.dist);
    const tgt = this.target.clone();
    this.camPos.copy(tgt).add(off).add(this.kick);
    let lookAt = tgt;
    if (this.intro > 0) { // sweep in from B
      this.intro = Math.max(0, this.intro - dt / (this.introDur ?? 2.4));
      const e = smooth(this.intro), far = W(this.level.goal, 0).lerp(tgt, 0.35);
      lookAt = tgt.clone().lerp(far, e); this.camPos.add(V3(8 * e, 14 * e, 6 * e)).add(far.clone().sub(tgt).multiplyScalar(e));
    }
    if (this.cine) { const c = this.cine(this, dt, hero); if (c) { this.camPos.copy(c.pos); lookAt = c.at; if (c.fov && c.fov !== this.cam.fov) { this.cam.fov = c.fov; this.cam.updateProjectionMatrix(); } } }
    this.cam.position.copy(this.camPos); this.cam.up.set(0, 1, 0); this.cam.lookAt(lookAt);
    // Slide the picture clear of the HUD without turning the camera.
    const [ox, oy] = this.cine || !this.inset ? [0, 0] : this.inset;
    if (ox !== this._ox || oy !== this._oy || this._ow !== this.w || this._oh !== this.h) {
      this._ox = ox; this._oy = oy; this._ow = this.w; this._oh = this.h;
      if (ox || oy) this.cam.setViewOffset(this.w, this.h, ox * this.w, oy * this.h, this.w, this.h); else this.cam.clearViewOffset();
    }
    // trauma shake
    this.trauma = Math.max(0, this.trauma - T.shakeDecay * dt);
    const sh = this.trauma * this.trauma * this.prefs.shake * (T.feel.shake ? 1 : 0);
    if (sh > 0.001) {
      const t = this.t * 38;
      this.cam.translateX((Math.sin(t) + Math.sin(t * 1.7)) * 0.5 * sh * T.shakeU * 1.6); this.cam.translateY((Math.sin(t * 1.3 + 2) + Math.sin(t * 2.1)) * 0.5 * sh * T.shakeU * 1.6);
      this.cam.rotateZ(Math.sin(t * 0.9) * sh * 0.03);
    }
    this.cam.updateMatrixWorld();
  }

  updateSky(p, dt) {
    const u = this.sky.u, mo = this.prefs.motion ? 1 : 0.15;
    // The sky itself slides as you travel the hidden axes.
    let sx = 0, sy = 0, sz = 0;
    for (let k = 2; k < p.length; k++) { const a = k * 2.4; sx += Math.cos(a) * p[k] * 0.06; sy += Math.sin(a) * p[k] * 0.06; sz += p[k] * 0.12 * (k % 2 ? 1 : -1); }
    u.uShift.value.set(sx + this.target.x * 0.01, sy - this.target.z * 0.01, sz);
    this.skyT = (this.skyT ?? 0) + dt * mo * (1 + this.high * 1.5);
    u.uTime.value = this.skyT; u.uHigh.value = this.high * (0.4 + 0.6 * Math.max(this.prefs.motion, 0.3));
    this.pulse = Math.max(0, this.pulse - dt * 1.8); u.uPulse.value = this.pulse * this.prefs.flash;
    u.uRot.value.setFromMatrix4(this.cam.matrixWorld);
    this.U.uHigh.value = this.high; this.U.uGlow.value = this.pulse * this.prefs.flash + this.high * 0.15;

    const H = this.hyper, arr = H.cube.geometry.attributes.position.array, t = this.skyT * 0.25 + sz * 0.5;
    for (let i = 0; i < H.verts.length; i++) {
      const v = H.tmp; for (let k = 0; k < H.n; k++) v[k] = H.verts[i][k];
      for (let k = 0; k < H.n; k++) { const a = k, b = (k + 1 + (k >> 1)) % H.n; if (a === b) continue; const an = t * (0.5 + k * 0.13) + k, c = Math.cos(an), s = Math.sin(an), x = v[a], y = v[b]; v[a] = x * c - y * s; v[b] = x * s + y * c; }
      let x = v[0], y = v[1], z = v[2], w = 1;
      for (let k = H.n - 1; k >= 3; k--) { const f = 2.6 / (3.4 - v[k] * 0.8); w *= f; }
      w = Math.pow(w, 1.6 / Math.max(1, H.n - 3) ) ;
      const sc = 15 * w * (H.n > 5 ? 0.8 : 1);
      arr[i * 3] = x * sc; arr[i * 3 + 1] = y * sc; arr[i * 3 + 2] = z * sc;
    }
    H.cube.geometry.attributes.position.needsUpdate = true;
    // Keep the backdrop pinned in view space so any camera finds it.
    const bd = this.bd ??= { a: V3(), f: V3() };
    this.cam.getWorldDirection(bd.f);
    const asp = Math.min(1.8, this.cam.aspect), cs = this.stage ?? STAGE;
    H.cube.position.copy(this.cam.position).add(bd.a.set(cs[0] * asp, cs[1], -120).applyQuaternion(this.cam.quaternion));
    H.cube.scale.setScalar(cs[2]);
    this.far.position.copy(this.cam.position).addScaledVector(bd.f, 60); this.far.position.x -= this.cam.position.x * 0.1 + sx * 20; this.far.position.y += cs[3] + sy * 6;
  }

  render() {
    this.sky.draw(this.renderer);
    this.renderer.render(this.scene, this.cam);
  }

  toScreen(v, out = {}) {
    const q = (this._v ??= V3()).copy(v).project(this.cam);
    out.x = (q.x * 0.5 + 0.5) * this.w; out.y = (-q.y * 0.5 + 0.5) * this.h; out.behind = q.z > 1; return out;
  }

  shake(a) { this.trauma = Math.min(1, this.trauma + a); }

  // ---------- reactions ----------
  onEvent(e) {
    const tr = e.who; if (!tr || !this.run) return;
    const a = this.cast.get(tr.id); if (!a) return;
    const mine = tr === this.me;
    if (!mine && (!a.ch.root.visible || a.ghost)) return;
    const P = a.ch.root.position, fx = this.fx, ch = a.ch;
    const fwd = V3(Math.sin(a.yaw ?? 0), 0, Math.cos(a.yaw ?? 0));
    switch (e.type) {
      case 'inhale': ch.sqv -= 1.5; break;
      case 'exhale': {
        ch.blow = 1; ch.sqv += 3 * e.power + 1;
        const hx = P.x + fwd.x * 0.5, hy = P.y + 2.0, hz = P.z + fwd.z * 0.5;
        const col = e.grade === 'clean' ? '#ffe9a8' : e.grade === 'cough' ? '#cfc6c0' : '#f6eeff';
        const c2 = AXES[tr.focus]?.color ?? '#c8b8ff';
        const n = (mine ? 18 : 8) * (0.4 + e.power);
        if (this.quiet) { // close-up: blow it up and away from the face
          for (let i = 0; i < 22; i++) fx.smoke.spawn(hx + 0.2, hy + 0.3, hz, { vx: 1.5 + Math.random() * 2.5 + i * 0.08, vy: 1.5 + Math.random() * 2.2, vz: -0.5 - Math.random(), life: 2.2 + Math.random(), s0: 0.15, s1: 1.1 + Math.random() * 0.8, a: 0.32, c: '#f6e6ff', c2: i % 2 ? '#ff9ad5' : '#9be8ff', drag: 1.1, tex: 1, fin: 0.25, curl: 1.5, vr: 0.6 });
          fx.ring(P.x, 0.25, P.z, c2, 0.5, 9, 1.2); this.pulse = 0.6; break;
        }
        fx.puff(hx, hy + 0.2, hz, n, { vx: fwd.x * 3 + 1.5, vy: 3.2, vz: fwd.z * 2 - 1, speed: 2.6 * (0.6 + e.power), s0: 0.25, s1: 0.9 + e.power * 0.8, life: 1.0 + e.power * 0.7, a: mine ? 0.36 : 0.25, c: col, c2, drag: 2.0 });
        if (mine) for (let i = 0; i < 16 * e.power; i++) { const an = i / (16 * e.power) * 6.283; fx.smoke.spawn(P.x + Math.cos(an) * 0.8, 0.4, P.z + Math.sin(an) * 0.8, { vx: Math.cos(an) * 9, vz: Math.sin(an) * 9, vy: 0.3, life: 1.1, s0: 0.4, s1: 1.5, a: 0.3, c: col, c2, drag: 3, tex: 1, fin: 0.1 }); }
        if (e.grade === 'cough') { fx.puff(hx, hy, hz, 14, { speed: 4, vy: 1, s1: 1.6, c: '#bdb5b0', c2: '#8a8090', a: 0.55 }); if (mine) this.shake(0.45); }
        else for (let i = 0; i < (e.grade === 'clean' ? 3 : 1); i++) fx.smoke.spawn(hx, hy + 0.2, hz, { vx: fwd.x * (2 + i), vy: 2.2 + i * 0.9, vz: fwd.z * (2 + i), life: 1.3, s0: 0.25, s1: 1.0 + i * 0.2, tex: 3, a: 0.7, c: col, c2, drag: 1.2 });
        if (mine) {
          fx.ring(P.x, 0.25, P.z, c2, 0.5, 6 + e.power * 10, 0.7);
          this.pulse = Math.max(this.pulse, 0.4 + e.power * 0.6);
          if (e.grade === 'clean') { fx.burst(hx, hy + 0.4, hz, 26, ['#ffe27a', '#ff7ac0', '#7dffe0', '#b48cff'], { speed: 9, life: 0.9, size: 0.24, g: 1, tex: 2 }); fx.ring(P.x, 0.3, P.z, '#ffe27a', 0.5, 20, 1.0); this.zoomKick = 0.06; this.shake(0.25); }
        }
        break;
      }
      case 'shift': {
        const col = AXES[e.axis].color; ch.sqv += 4;
        fx.ring(P.x, 0.25, P.z, col, 0.4, 3.5, 0.45);
        fx.burst(P.x, 1, P.z, mine ? 22 : 8, [col, '#ffffff'], { speed: 5, life: 0.5, g: 0 });
        if (mine) { this.kick.addScaledVector(this.fan, -e.dir * 1.6 * (this.prefs.motion ? 1 : 0)); this.pulse = Math.max(this.pulse, 0.35); }
        break;
      }
      case 'land': ch.sqv -= 4; fx.ring(P.x, 0.25, P.z, AXES[e.axis].color, 2.5, 0.6, 0.3); if (mine) fx.puff(P.x, 0.2, P.z, 6, { speed: 2.5, vy: 0.3, s1: 0.7, life: 0.6, a: 0.3 }); break;
      case 'refuse': if (mine) { ch.sqv -= 2; if (e.why === 'blocked') this.shake(0.12); } break;
      case 'snack': { const q = this.level.snacks[e.i]; if (mine || Math.random() < 0.3) fx.burst(q[0], 0.8, -q[1], mine ? 8 : 4, ['#ffd45a', '#fff3c0'], { speed: 4, life: 0.4, size: 0.2 }); break; }
      case 'regain': fx.burst(e.p[0], 0.8, -e.p[1], 6, '#ffd45a', { speed: 4, life: 0.4 }); break;
      case 'donut': { const q = this.level.donuts[e.i]; fx.burst(q[0], 1.2, -q[1], 50, ['#ffcf2e', '#ff7ac0', '#7dffe0', '#ffffff'], { speed: 10, life: 1, size: 0.35 }); fx.ring(q[0], 0.3, -q[1], '#ffcf2e', 0.5, 8, 0.7); if (mine) { this.shake(0.3); this.pulse = 1; } break; }
      case 'bonk': ch.sqv -= 6; fx.burst(P.x, 1.5, P.z, 26, ['#ff4f6a', '#ffffff', '#ffd45a'], { speed: 9, life: 0.6, size: 0.32 }); fx.ring(P.x, 1.2, P.z, '#ff4f6a', 0.5, 4, 0.35, true); if (mine) this.shake(0.6); break;
      case 'shove': { const z = this.hazards[e.i]; if (z && mine) fx.burst(z.root.position.x, 1.3, z.root.position.z, 14, '#e8e0ff', { speed: 5, life: 0.5 }); break; }
      case 'contact': fx.burst(P.x, 1.5, P.z, 16, ['#b8ffd9', '#ffffff'], { speed: 4, life: 0.8, g: -1 }); break;
      case 'arrive': {
        ch.sqv += 5;
        const n = mine ? 120 : 40;
        fx.burst(P.x, 2, P.z, n, ['#ffd23f', '#ff5fa2', '#35d6c4', '#9b7bff', '#7ee05a'], { speed: 14, life: 1.6, size: 0.4, g: 7, drag: 2, up: 1.4 });
        for (let i = 0; i < (mine ? 3 : 1); i++) fx.ring(P.x, 0.3 + i * 0.1, P.z, ['#ffd23f', '#ff5fa2', '#35d6c4'][i], 0.5, 8 + i * 6, 0.7 + i * 0.3);
        if (mine) { this.shake(0.4); this.pulse = 1; }
        break;
      }
    }
  }
}

const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const lerpAngle = (a, b, t) => a + angDiff(a, b) * t;

// "W+2 · V−1": how far away q sits on each hidden axis.
export function awayText(q, p, short) {
  const out = [];
  for (let k = 2; k < q.length; k++) { const d = Math.round((q[k] - p[k]) / S); if (d) out.push(`${AXES[k].id}${d > 0 ? '+' : '−'}${Math.abs(d)}`); }
  if (short && out.length > 2) return out.slice(0, 2).join(' ') + ' …';
  return out.length > 4 ? out.slice(0, 3).join(' · ') + ` +${out.length - 3} more` : out.join(' · ');
}

function smoothPath(pts) {
  if (pts.length < 3) return pts;
  // drop collinear points, then cut corners
  let a = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = a[a.length - 1], q = pts[i], r = pts[i + 1];
    if (Math.abs((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0])) > 1e-6) a.push(q);
  }
  a.push(pts[pts.length - 1]);
  for (let it = 0; it < 2; it++) {
    const b = [a[0]];
    for (let i = 0; i < a.length - 1; i++) {
      const p = a[i], q = a[i + 1], d = Math.hypot(q[0] - p[0], q[1] - p[1]), t = Math.min(0.25, 1.2 / (d || 1));
      if (i > 0) b.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t)]);
      if (i < a.length - 2) b.push([lerp(q[0], p[0], t), lerp(q[1], p[1], t)]);
    }
    b.push(a[a.length - 1]); a = b;
  }
  return a;
}
