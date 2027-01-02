// A plain lit stage for judging motion on the real characters. Driven by ../film.mjs.
const G = '/games/shrek/';
const THREE = await import(G + 'vendor/three.module.min.js');
const { RoomEnvironment } = await import(G + 'vendor/addons/environments/RoomEnvironment.js');
const { assets } = await import(G + 'app/assets.js');
const { createCast } = await import(G + 'app/cast.js');
const { Actor, clipInfo } = await import(G + 'engine/actor.js');
const { speak } = await import(G + 'engine/speech.js');

const canvas = document.getElementById('c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 0.05, 200);
scene.background = new THREE.Color(0x8a9099);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.6;
const sun = new THREE.DirectionalLight(0xfff0dc, 2.4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.01;
const rim = new THREE.DirectionalLight(0xcfe0ff, 1.0); rim.position.set(-3, 3, -4);
scene.add(sun, sun.target, rim, new THREE.HemisphereLight(0xdfe8ff, 0x4a4034, 0.6));
const R = { THREE, renderer, scene, camera, assets, settings: {}, tier: 'low', q: { level: 1, shadows: 1024, tex: 512, density: 1, cloth: true }, sun, sunDir: new THREE.Vector3(0.5, 0.8, 0.6).normalize(), time: 0, capture: true, surface: m => m, render() { renderer.render(scene, camera); } };
const tc = document.createElement('canvas'); tc.width = tc.height = 128; const tx = tc.getContext('2d');
tx.fillStyle = '#8d8a84'; tx.fillRect(0, 0, 128, 128); tx.fillStyle = '#7f7c76'; tx.fillRect(0, 0, 64, 64); tx.fillRect(64, 64, 64, 64);
const tex = new THREE.CanvasTexture(tc); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(80, 80); tex.colorSpace = THREE.SRGBColorSpace;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 })); floor.receiveShadow = true; scene.add(floor);

const cast = await createCast(R), libs = {};
async function lib(v) {
  if (libs[v]) return libs[v];
  const dir = v === 'old' ? '_old' : 'anim', M = await import(`${G}${dir}/index.js`), { CLIP_INFO } = await import(`${G}${dir}/info.js`), C = await import(`${G}${dir}/clips.js`);
  let l = await M.loadLibrary(v === 'old' ? { bytes: p => assets.bytes(p.replace('assets/anim/', '_old/assets/')) } : assets);
  if (v !== 'old' && location.search.includes('extra')) { const x = await M.decode(await (await fetch('/extra.bin')).arrayBuffer()); l = M.merge(l, x); }
  return libs[v] = { M, C, info: CLIP_INFO, lib: l, anim: await M.createAnimator(R, l) };
}
const g = { warn: m => console.warn(m), clip: n => clipInfo(n, cur.info), later: fn => { fn(() => {}); return Promise.resolve(); }, mouthOf: L => (L.lips ? L.lips.jaw : 0.5), world: { ground: () => ({ y: 0 }), terrain: null, route: (a, b) => [[...b]], push: () => false }, actors: new Map(), props: new Map(), clock: 0, time: 0, line: null };
g.spot = t => ({ pos: t.pos || t }); g.actor = a => (typeof a === 'string' ? g.actors.get(a) : a);
let cur, figs = [], props = [];
const pool = new Map();
async function add(who, o = {}) {
  await cast.preload([who]);
  const a = new Actor(g, o.id || who.split(':')[0] + (figs.length ? figs.length : ''), who, { data: { calm: true, ...(o.live ? {} : { still: true }), ...(o.data || {}) }, seed: o.seed ?? 1, held: o.held ? { handR: o.held } : {} });
  a.uid = figs.length + 1; a.brain = () => true; a.pos = [o.x || 0, o.y || 0, o.z || 0]; a.yaw = o.yaw || 0; g.actors.set(a.id, a);
  const key = who + '#' + figs.length; let fig = pool.get(key);
  if (!fig) { fig = cast.create(who, { seed: 1 }); await cast.ready(); await fig.ready; fig.setDetail?.(1); pool.set(key, fig); }
  scene.add(fig.root); fig.teleport?.();
  const held = {};
  for (const s in a.held) { const p = cast.prop(a.held[s]); if (p) { await cast.ready(); fig.attach(s, p); held[s] = { id: a.held[s], obj: p }; } }
  const f = { a, fig, held, an: cur.anim.bind(fig, a) }; figs.push(f); return f;
}
function clear() { for (const f of figs) { f.an.dispose(); for (const s in f.held) f.held[s].obj.removeFromParent(); scene.remove(f.fig.root); } for (const p of props) scene.remove(p); figs = []; props = []; g.actors.clear(); g.line = null; g.clock = g.time = 0; }
function step(dt = 1 / 30, n = 1, each) {
  for (let i = 0; i < n; i++) {
    g.clock += dt; g.time = R.time = g.clock; each?.(dt);
    for (const { a } of figs) if (a.line) { a.line.t += dt; speak(a.line); }
    for (const { a, fig, an, held } of figs) {
      a.update(dt);
      fig.root.position.fromArray(a.pos); fig.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ'); fig.root.scale.setScalar(1);
      if (a.mount?.socket && a.mount.snap !== false) { const c = figs.find(f => f.a === a.mount.on); if (c && (c.fig.hasSocket?.(a.mount.socket) || (c.fig.bones?.hips && !c.fig.animate && /^(shoulder|back|chest|head|hand[LR])$/.test(a.mount.socket)))) { c.fig.root.updateMatrixWorld(true); c.fig.socket(a.mount.socket).getWorldPosition(fig.root.position);
        if (a.mount.socket === 'shoulder' && c.fig.girth > 0.5) { const k = c.fig.girth * a.mount.on.h * 0.06; fig.root.position.x -= Math.cos(a.mount.on.yaw) * k; fig.root.position.z += Math.sin(a.mount.on.yaw) * k; } } }
      const ctx = { ground: () => 0, camera, dist: 3, g, world: g.world, actor: a, held, figure: b => figs.find(f => f.a === b)?.fig };
      an.update(dt, a, ctx); fig.update(dt, ctx);
    }
  }
}
function shoot(at, h, yaw, pitch = 0.12) {
  const d = h / 2 / Math.tan(14 / 57.3);
  camera.aspect = canvas.width / canvas.height; camera.updateProjectionMatrix();
  camera.position.set(at[0] + Math.sin(yaw) * Math.cos(pitch) * d, at[1] + Math.sin(pitch) * d, at[2] + Math.cos(yaw) * Math.cos(pitch) * d); camera.lookAt(...at); camera.updateMatrixWorld();
  const c = sun.shadow.camera, e = h; Object.assign(c, { left: -e, right: e, top: e, bottom: -e, near: 0.1, far: h * 12 }); c.updateProjectionMatrix();
  sun.target.position.set(...at); sun.position.copy(R.sunDir).multiplyScalar(h * 5).add(sun.target.position);
  renderer.render(scene, camera);
}
const box = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: 0x6b5a48, roughness: 0.8 })); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); props.push(m); return m; };
const line = (a, mood = 'neutral', text = 'Well now, what exactly do you think you are doing in my swamp? Nobody invited you!', dur = 5) => { const L = { id: 'x.' + mood, text, mood, power: 0.75, t: 0, dur, by: a, stress: 'swamp' }; a.line = L; g.line = L; speak(L); return L; };

// row: "who/clip[/held]" or { who, clip, ... }. clip '@name' plays a raw library clip, 'say:mood' talks.
async function row(spec, v, o, put) {
  cur = await lib(v); clear();
  const S = typeof spec === 'string' ? (([who, clip, held]) => ({ who, clip, held }))(spec.split('/')) : spec;
  const n = S.n || o.n, f = await add(S.who, S), a = f.a; let clip = S.clip || 'idle';
  if (clip[0] === '@') { const c = cur.lib.clips[clip.slice(1)]; if (!c) { console.warn('no ' + clip); return; } const d = cur.M.defOf('idle') && cur.C.DEFS; d[clip] = { src: clip.slice(1), raw: true, nolook: true }; cur.info[clip] = { dur: c.d, hit: c.h ?? c.d / 2, loop: !!c.l, hold: !c.l }; }
  const m = g.clip(clip), h = a.h;
  let dur = S.dur || (m.loop ? Math.min(m.dur, 3) : m.dur), each = null, view = { at: [0, h * 0.55, 0], h: h * 1.45, yaw: S.yaw ?? o.yaw, pitch: S.pitch ?? 0.12 };
  if (S.zoom) view.h /= S.zoom;
  if (/^(sit|sit_table|sit_down|ride)$/.test(clip) && !S.setup) { const s = 0.5 * (f.an.S?.leg || 0.8); box(0.5 * h / 1.8, s, 0.45 * h / 1.8, 0, s / 2, -0.05); a.data.seat = s; }
  if (/^(lie|sleep|stargaze|knock|sit_ground|collapse|faint)/.test(clip)) { view.at = [0, h * 0.25, 0]; view.pitch = S.pitch ?? 0.5; }
  const api = { f, a, g, add, step, box, line, view, THREE, cur, figs, S, set each(e) { each = e; }, set dur(d) { dur = d; } };
  if (S.setup) await new Function('X', `with(X){return (async()=>{${S.setup}})()}`)(api);
  if (clip.startsWith('say:')) { step(1 / 30, 20); if (S.gaze) a.look(S.gaze); line(a, clip.slice(4), S.text, dur = S.dur || 5); }
  else if (m.loop) {
    a.pose(clip); const sp = S.speed ?? ({ walk: 1.6, run: 5, sneak: 1.1, sprint: 7 }[clip] || (/^(strut|stomp|tiptoe|march|trudge|limp|reel|skip|balance|carry_walk)$/.test(clip) ? 1.4 : clip === 'scamper' ? 4 : 0));
    if (sp) { a.speed = sp * a.pace; dur = S.dur || (sp > 3 ? 0.7 : 1.1); }
    if (!S.setup) { f.an.reset(); step(1 / 30, 30); }
  } else { step(1 / 30, 12, each); a.play(clip, { hold: true, ...(S.o || {}) }); }
  if (S.setup && m.loop && !S.raw) step(1 / 30, 20, each);
  let t = 0;
  for (let i = 0; i < n; i++) {
    const at = S.at ? S.at[i] : m.loop || clip.startsWith('say:') || S.setup ? (i / n) * dur : (0.06 + 0.86 * i / Math.max(1, n - 1)) * dur;
    const k = Math.round((at - t) * 30); if (k > 0) step(1 / 30, k, each); t += Math.max(0, k) / 30;
    if (S.track) view.at = [a.pos[0], view.at[1], a.pos[2]];
    shoot(view.at, view.h, view.yaw, view.pitch); put(i, t);
  }
}
window.film = async (rows, o) => {
  const vers = o.old ? ['old', 'new'] : ['new'], per = o.per || 1, w = o.w, h = o.h;
  renderer.setSize(w, h, false);
  const lines = rows.flatMap(r => vers.map(v => [r, v]));
  const out = document.createElement('canvas'); out.width = per * o.n * w + (per - 1) * 6; out.height = Math.ceil(lines.length / per) * h; const x = out.getContext('2d');
  x.fillStyle = '#222'; x.fillRect(0, 0, out.width, out.height);
  for (const [j, [r, v]] of lines.entries()) {
    const X = (j % per) * (o.n * w + 6), Y = Math.floor(j / per) * h;
    try { await row(r, v, o, (i, t) => { x.drawImage(canvas, X + i * w, Y, w, h); x.font = '11px sans-serif'; const lab = i ? t.toFixed(2) : `${o.old ? v + ' ' : ''}${typeof r === 'string' ? r : r.label || r.who + '/' + r.clip}`; x.fillStyle = '#000a'; x.fillRect(X + i * w, Y, x.measureText(lab).width + 6, 14); x.fillStyle = v === 'old' ? '#f99' : '#ff8'; x.fillText(lab, X + i * w + 3, Y + 11); }); }
    catch (e) { console.error(String(r.clip || r), e.stack); }
  }
  return out.toDataURL('image/jpeg', 0.88);
};
window.READY = true;
