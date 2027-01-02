// Turntable and expression viewer. Serve with: node tests/shrek/tools/serve.mjs 8400 tests/shrek/heroes
// then open http://localhost:8400/dev/viewer.html?who=shrek:vest
const G = '/games/shrek/';
const THREE = await import(G + 'vendor/three.module.min.js');
const { RoomEnvironment } = await import(G + 'vendor/addons/environments/RoomEnvironment.js');
const { assets: real } = await import(G + 'app/assets.js');
const WQ = new URLSearchParams(location.search);
// Work in progress: paths under wip/ come from a scratch folder.
const wipUrl = p => `/dev/${p}`;
const assets = !WQ.get('wip') ? real : { ...real,
  bytes: p => (p.startsWith('wip/') ? fetch(wipUrl(p)).then(r => r.arrayBuffer()) : real.bytes(p)),
  texture: (p, o = {}) => (p.startsWith('wip/') ? new THREE.TextureLoader().loadAsync(wipUrl(p)).then(t => { if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (o.flipY !== undefined) t.flipY = o.flipY; t.anisotropy = o.aniso ?? 4; return t; }) : real.texture(p, o)) };
const { createCast } = await import(G + 'app/cast.js');
const { createAnimator } = await import(G + 'anim/index.js');
const { CLIP_INFO } = await import(G + 'anim/info.js');
const { Actor, clipInfo } = await import(G + 'engine/actor.js');
const V = await import(G + 'engine/vocab.js');

const Q = new URLSearchParams(location.search), $ = id => document.getElementById(id), canvas = $('c');
const tier = Q.get('q') || 'high', level = ['min', 'low', 'medium', 'high', 'ultra'].indexOf(tier);
let R;
if (Q.get('gfx')) {
  const { createRenderer } = await import(G + 'gfx/index.js');
  R = await createRenderer(canvas, { tier, capture: true, assets, settings: {} });
  R.resize(innerWidth, innerHeight); R.beginSet?.({ id: 'viewer', floor: 0, light: Q.get('light'), bounds: [-20, -1, -20, 20, 20, 20], env: { sun: { elevation: 38, azimuth: 35 }, dapple: 0 } }); R.setLight(Q.get('light') || 'meadow_day', {}, 0);
} else {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(innerWidth, innerHeight, false); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 500);
  scene.background = new THREE.Color(0x6d7480);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.45;
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.01;
  const rim = new THREE.DirectionalLight(0xcfe0ff, 1.2); rim.position.set(-3, 3, -4);
  scene.add(sun, sun.target, rim, new THREE.HemisphereLight(0xdfe8ff, 0x4a4034, 0.5));
  R = { THREE, renderer, scene, camera, assets, settings: {}, tier, q: { level, shadows: 2048, tex: 1024, density: 1, cloth: true }, sun, sunDir: new THREE.Vector3(0.5, 0.8, 0.6).normalize(), time: 0, capture: !!Q.get('shot'),
    surface: m => m, render() { renderer.render(scene, camera); } };
}
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.9 }));
floor.receiveShadow = true;
if (Q.get('gfx')) { const root = new THREE.Group(); root.add(floor); R.scene.add(root); await R.endSet?.({ id: 'viewer', floor: 0, bounds: [-20, -1, -20, 20, 20, 20] }, root); await R.ready?.(); } else R.scene.add(floor);

const cast = await createCast(R), anim = await createAnimator(R);
const g = { warn: m => console.warn(m), clip: n => clipInfo(n, CLIP_INFO), later: fn => { fn(() => {}); return Promise.resolve(); }, mouthOf: () => S.open, world: { ground: () => ({ y: 0 }), terrain: null }, actors: new Map(), time: 0 };
g.spot = t => ({ pos: t.pos || t }); g.actor = a => a;
const S = window.S = { R, THREE, cast, g, figs: [], yaw: 0.5, pitch: 0.08, zoom: 1, mode: 'body', spin: false, open: 0, vis: null, face: null, facew: 1, manualFace: false, target: null };

function frameSun(h) {
  if (Q.get('gfx')) return;
  const c = R.sun.shadow.camera, e = h * 1.2; Object.assign(c, { left: -e, right: e, top: e, bottom: -e, near: 0.1, far: h * 12 }); c.updateProjectionMatrix();
  R.sun.position.copy(R.sunDir).multiplyScalar(h * 5); R.sun.shadow.normalBias = h * 0.004;
}
S.frameSun = frameSun;
S.clear = () => { for (const f of S.figs) { f.an.dispose(); f.fig.dispose(); } S.figs = []; g.actors.clear(); };
S.add = async (who, x = 0, o = {}) => {
  if (!Q.get('model') || o.live) await cast.preload([who]);
  let made = null;
  if (Q.get('model') && !o.live) {
    const { Figure } = await import(G + 'heroes/shared/index.js'), c = V.castInfo(who); let def = {};
    if (c.by === 'beasts') def = (await import(G + 'beasts/index.js')).beast(c.id, c.costume) || {};
    if (c.by === 'heroes') def = (await import(G + 'heroes/cast.js')).HEROES[c.id]?.(c.costume) || {};
    made = new Figure(R, who, { ...def, model: `wip/${Q.get('model')}.glb` }, { hero: true }); await made.ready;
  }
  const a = new Actor(g, who + S.figs.length, who, { data: { calm: true, still: true, ...(o.data || {}) }, seed: o.seed ?? 1, held: o.held });
  a.brain = () => true; a.pos = [x, 0, o.z || 0]; a.yaw = o.yaw || 0; g.actors.set(a.id, a);
  const fig = made || cast.create(who, { seed: o.seed ?? 1, hero: true }); R.scene.add(fig.root); await cast.ready(); await fig.ready;
  fig.setDetail?.(o.lod ?? 0);
  const held = {};
  for (const s in a.held) { const p = cast.prop(a.held[s]); if (p) { await cast.ready(); fig.attach(s, p); held[s] = { id: a.held[s], obj: p }; } }
  const f = { a, fig, held, an: fig.meta?.bust ? { update() {}, dispose() {} } : anim.bind(fig, a) }; S.figs.push(f); frameSun(Math.max(...S.figs.map(f => f.a.h)));
  return f;
};
S.show = async (who, o = {}) => {
  S.clear(); const f = await S.add(who, 0, o);
  if (o.rider) { const r = await S.add(o.rider, 0, { live: true, lod: o.lod }); r.a.attach(f.a, { socket: o.socket || 'seat', pose: o.socket === 'mouth' ? 'dangle' : 'ride' }); }
  return f;
};
S.step = (dt = 1 / 30, n = 1) => {
  for (let i = 0; i < n; i++) {
    g.time += dt; R.time = g.time; S.crowd?.update(dt);
    for (const { a, fig, an, held } of S.figs) {
      a.update(dt); if (S.manualFace) a.mouth = S.open;
      fig.root.position.fromArray(a.pos); fig.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
      if (a.mount) { const c = S.figs.find(f => f.a === a.mount.on); c.fig.root.updateMatrixWorld(true); c.fig.socket(a.mount.socket).getWorldPosition(fig.root.position); }
      const ctx = { ground: () => 0, camera: R.camera, dist: 2, g, world: g.world, actor: a, held, wind: S.wind };
      if (!S.tpose) an.update(dt, a, ctx);
      if (S.manualFace) { fig.setFace({ ...(S.face ? { [S.face]: S.facew } : {}), blink: S.blink || 0 }); fig.setMouth(S.open, S.vis, S.lips || null); fig.setGaze(S.gaze || null); }
      fig.update(dt, ctx);
    }
  }
};
S.cam = () => {
  const f = S.figs[0]; if (!f && !S.target) return;
  const { a, fig } = f || {}, cam = R.camera; let at, d;
  if (S.target) ({ at, d } = S.target);
  else if (S.mode === 'face') {
    const hb = fig.bones?.head, e = fig.eyeSpots?.[0];
    if (hb && e) { fig.root.updateMatrixWorld(true); at = hb.localToWorld(new THREE.Vector3(0, e.p.y, e.p.z)); const r = S.faceR || fig.meta?.faceR || a.info.head * 0.62; at.y -= r * 0.25; if (fig.meta?.faceAt) at = hb.localToWorld(new THREE.Vector3(...fig.meta.faceAt).sub(fig.J.head)); d = r * 4.6; }
    else { at = new THREE.Vector3(...a.eye); d = a.info.head * 3; }
  } else {
    let w = 0; for (const q of S.figs) w = Math.max(w, Math.abs(q.a.pos[0]));
    const h = Math.max(...S.figs.map(q => q.a.h)), span = fig.meta?.span || h;
    at = new THREE.Vector3(0, h * 0.5, fig.meta?.spanZ || 0); d = Math.max(span * 2.3, (w * 2 + h) * 1.25 / cam.aspect * 1.9 * 0.75);
  }
  d *= S.zoom; S.dist = d; cam.fov = 30; cam.aspect = canvas.width / canvas.height; cam.near = d * 0.02; cam.far = d * 20 + 100; cam.updateProjectionMatrix();
  const y = S.yaw + (S.mode === 'face' ? a.yaw : 0);
  cam.position.set(at.x + Math.sin(y) * Math.cos(S.pitch) * d, at.y + Math.sin(S.pitch) * d, at.z + Math.cos(y) * Math.cos(S.pitch) * d); cam.lookAt(at); cam.updateMatrixWorld();
};
S.draw = () => { S.cam(); const f = { dt: 1 / 30, rdt: 1 / 30, time: g.time, post: {}, focus: S.dist || 3, blur: 0, cut: true, figures: new Map(S.figs.map(f => [f.a, f])) }; R.render(f); if (Q.get('gfx')) { R.render({ ...f, cut: false }); R.render({ ...f, cut: false }); R.converge?.({ ...f, cut: false }, 8); } };
// Contact sheet of setups, returned as a data URL.
S.sheet = async (cells, cols, w, h) => {
  const out = document.createElement('canvas'); out.width = cols * w; out.height = Math.ceil(cells.length / cols) * h; const x = out.getContext('2d');
  if (R.resize && Q.get('gfx')) R.resize(w, h); else R.renderer.setSize(w, h, false);
  let i = 0;
  for (const c of cells) {
    await c.run(S); S.draw();
    x.drawImage(R.renderer.domElement, (i % cols) * w, Math.floor(i / cols) * h, w, h);
    if (c.label) { x.font = '13px sans-serif'; x.fillStyle = '#000a'; x.fillRect((i % cols) * w, Math.floor(i / cols) * h, x.measureText(c.label).width + 8, 18); x.fillStyle = '#fff'; x.fillText(c.label, (i % cols) * w + 4, Math.floor(i / cols) * h + 13); }
    i++;
  }
  return out.toDataURL('image/png');
};

// ---- interface
const opt = (el, list) => { el.innerHTML = list.map(v => `<option>${v}</option>`).join(''); };
if (Q.get('shot')) $('ui').classList.add('hidden');
else {
  opt($('who'), Object.entries(V.CAST).flatMap(([k, c]) => c.looks.map(l => `${k}:${l}`)));
  opt($('face'), V.FACES); opt($('vis'), V.VISEMES); opt($('clip'), ['idle', ...Object.keys({ ...V.CLIPS, ...CLIP_INFO })]); opt($('fx'), ['none', ...V.BODY_FX]);
  const who = Q.get('who') || 'shrek'; $('who').value = who.includes(':') ? who : `${who}:${V.CAST[who].looks[0]}`;
  const load = async () => { const f = await S.show($('who').value); f.fig.setDetail(-1); let t = 0; f.fig.root.traverse(m => { if (m.isMesh) t += m.geometry.drawRange.count / 3; }); $('info').textContent = `${f.fig.model?.name || 'stand-in'}\n${Math.round(t) || '-'} tris, ${Object.keys(f.fig.bones).length} bones\n${f.fig.face?.has.size || 0} shapes`; };
  $('who').onchange = load; await load();
  const face = () => { S.face = $('face').value; S.facew = +$('facew').value; S.open = +$('open').value; S.vis = $('vis').value; S.manualFace = S.face !== 'neutral' || S.open > 0; };
  for (const id of ['face', 'facew', 'open', 'vis']) $(id).oninput = face;
  $('clip').onchange = () => { const a = S.figs[0].a, c = $('clip').value; if (g.clip(c).loop) { a.halt(); a.pose(c); } else a.play(c, { loop: !g.clip(c).hold }); };
  $('speed').oninput = () => { S.figs[0].a.speed = +$('speed').value * S.figs[0].a.pace; };
  let lastFx; $('fx').onchange = () => { const f = S.figs[0].fig; if (lastFx) f.setFx(lastFx, 0); lastFx = $('fx').value; if (lastFx !== 'none') f.setFx(lastFx, 1); };
  $('lod').onchange = () => S.figs[0].fig.setDetail(+$('lod').value);
  $('bBody').onclick = () => { S.mode = 'body'; S.zoom = 1; }; $('bFace').onclick = () => { S.mode = 'face'; S.zoom = 1; }; $('bSpin').onclick = () => { S.spin = !S.spin; };
  let drag = null; canvas.onpointerdown = e => { drag = [e.clientX, e.clientY]; }; onpointerup = () => { drag = null; };
  onpointermove = e => { if (!drag) return; S.yaw -= (e.clientX - drag[0]) * 0.01; S.pitch = Math.max(-0.5, Math.min(1.4, S.pitch + (e.clientY - drag[1]) * 0.01)); drag = [e.clientX, e.clientY]; };
  canvas.onwheel = e => { S.zoom = Math.max(0.2, Math.min(5, S.zoom * (1 + Math.sign(e.deltaY) * 0.1))); };
  onresize = () => R.resize ? R.resize(innerWidth, innerHeight) : R.renderer.setSize(innerWidth, innerHeight, false);
  let last = performance.now();
  const loop = now => { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (S.spin) S.yaw += dt * 0.6; S.step(dt); S.draw(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
window.READY = true;
