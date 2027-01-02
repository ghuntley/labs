// Motion studio: renders strips of clips, gaits, speech and pairs, with and without the motion layer.
const G = '/games/shrek-the-third/';
const THREE = await import(G + 'vendor/three.module.min.js');
const { RoomEnvironment } = await import(G + 'vendor/addons/environments/RoomEnvironment.js');

const out = document.createElement('canvas'); document.body.appendChild(out);
const gl = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.45;
scene.background = new THREE.Color('#6d7480');
const sun = new THREE.DirectionalLight('#fff0dc', 2.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.01; scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight('#cfe0ff', 1.4); scene.add(rim);
scene.add(new THREE.HemisphereLight('#dfeaff', '#5a4a3a', 0.5));
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: '#7a7f86', roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 500);
const R = { THREE, renderer, scene, camera: cam, q: { detail: 3, crowd: 1, cloth: 1, shadows: 2048, tier: 'high' }, tier: 'high', settings: { flash: 1, motion: 1, shake: 1 }, shade: m => m, capture: true,
  assets: { url: p => G + p, buffer: p => fetch(G + p).then(r => r.arrayBuffer()), json: p => fetch(G + p).then(r => r.json()), gltf: async p => { const { GLTFLoader } = await import(G + 'vendor/addons/loaders/GLTFLoader.js'); const { MeshoptDecoder } = await import(G + 'vendor/addons/libs/meshopt_decoder.module.js'); return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(G + p); },
    texture: (p, o = {}) => new THREE.TextureLoader().loadAsync(G + p).then(t => { if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }) } };

function light(h, c = [0, 0, 0]) {
  sun.position.set(c[0] + h * 1.5, c[1] + h * 2.5, c[2] + h * 2); sun.target.position.set(...c);
  const s = sun.shadow.camera; s.left = s.bottom = -h * 1.5; s.right = s.top = h * 1.5; s.near = 0.01; s.far = h * 8; s.updateProjectionMatrix();
  sun.shadow.normalBias = h * 0.004;
  rim.position.set(-h * 2, h * 1.5, -h * 2);
}
function aim(target, dist, yaw, pitch = 0.08, fov = 30) {
  cam.fov = fov; cam.near = dist / 50; cam.far = dist * 20; cam.updateProjectionMatrix();
  cam.position.set(target[0] + Math.sin(yaw) * Math.cos(pitch) * dist, target[1] + Math.sin(pitch) * dist, target[2] + Math.cos(yaw) * Math.cos(pitch) * dist); cam.lookAt(...target); cam.updateMatrixWorld();
}


const { HOOKS } = await import(G + 'app/hooks.js');
const { CLIPS, CAST } = await import(G + 'core/vocab.js');
const { guessLips } = await import(G + 'audio/lips.js');
const { Actor } = await import(G + 'core/actor.js');
const eyeOf = Object.getOwnPropertyDescriptor(Actor.prototype, 'eye').get;
// the same framing as g.cam.frame in core/camera.js: [distance, look offset, fov, angle, lift]
const SHOTS = { ecu: [0.7, 0, 30, 0.25, 0.05], close: [1.25, -0.05, 32, 0.35, 0.05], medium: [2.4, -0.3, 38, 0.5, 0.05], low: [2.8, -0.3, 42, 0.5, -0.8], high: [4, -0.5, 42, 0.5, 1.8] };
const K = await (await import(G + 'app/cast.js')).createCast(R);
await K.ready();
const saved = { ...HOOKS };
const TUNE0 = { ...(K.motion.tune?.on || {}) };
const use = (on, off) => { for (const k of Object.keys(HOOKS)) delete HOOKS[k]; if (on) Object.assign(HOOKS, saved); if (K.motion.tune) { Object.assign(K.motion.tune.on, TUNE0); for (const k of off || []) K.motion.tune.on[k] = false; } K.motion.enable?.(on); if (on && off) for (const k of off) K.motion.tune.on[k] = false; };
// checker floor so sliding shows
{ const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#8a8f96'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#7c8188'; x.fillRect(0, 0, 32, 32); x.fillRect(32, 32, 32, 32);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(120, 120); t.colorSpace = THREE.SRGBColorSpace; floor.material.map = t; floor.material.color.set('#ffffff'); }

function actor(id, o = {}) {
  const [c, co] = id.split(':'), d = CAST[c];
  const real = new Actor({}, 'x', id);
  return { frame: real.frame, id: o.id || c, uid: o.seed || 1, cast: c, costume: co || d[3][0], body: d[2], height: d[1], radius: 0.3, pos: [...(o.pos || [0, 0, 0])], vel: [0, 0, 0], yaw: o.face ?? 0, pitch: 0, roll: 0, base: o.base || 'idle', act: null, speed: o.speed || 0, moveDir: [0, 0, 1], grounded: true, sneak: !!o.sneak, mode: o.mode || 'ground', visible: true,
    lookAt: o.look || null, lookPoint() { return this.lookAt; }, get eye() { return eyeOf.call(this); }, face: o.expr || 'neutral', faceW: 1, talk: 0, speaking: null, fx: o.fx || {}, squash: 0, ik: {}, flinch: null, scale: 1, data: { still: !o.live, ...(o.data || {}) }, held: o.held || {}, seed: o.seed || 1, alive: true, timeScale: 1, mount: null };
}
let seq = 0;
const play = (a, clip, o = {}) => { const m = CLIPS[clip] || K.beasts.clipMeta(clip); a.act = { clip, t: 0, dur: m.dur, speed: 1, hold: true, loop: false, upper: !!m.upper, fade: 0.12, seq: ++seq, hits: m.hits || [], ...o }; return a.act; };

// job: { w, h, n, rows: [{ cast, clip, base, raw, speed, say: {text, emo, int, dur}, pair: {...}, on, yaw, times, label, seed, data, held, crowd }] }
window.run = async job => {
  const w = job.w || 200, h = job.h || 240, n = job.n || 6, rows = job.rows;
  const cols = job.cols || n, lines = Math.ceil(rows.reduce((s, r) => s + (r.n || n), 0) / cols);
  out.width = cols * w; out.height = lines * h; renderer.setSize(w, h, false); cam.aspect = w / h;
  const g2 = out.getContext('2d'); let cell = 0; const stats = [];
  const shoot = label => {
    renderer.render(scene, cam); const x = (cell % cols) * w, y = Math.floor(cell / cols) * h; cell++; g2.drawImage(gl, x, y);
    if (label) { g2.font = '12px sans-serif'; const tw = g2.measureText(label).width; g2.fillStyle = 'rgba(0,0,0,.6)'; g2.fillRect(x, y, tw + 8, 16); g2.fillStyle = '#fff'; g2.fillText(label, x + 4, y + 12); }
  };
  for (const r0 of rows) {
    const r = { ...job.all, ...r0 }, N = r.n || n;
    use(r.on !== false, r.off); const tag = r.on === false ? 'old ' : r.off ? 'prev ' : '';
    const holder = new THREE.Group(); scene.add(holder);
    const dt = 1 / 30;
    if (r.crowd) {
      const cr = K.crowd(r.count || 60, { kind: r.crowd, anim: r.anim || 'idle', area: r.area || [-6, -6, 6, 6], seed: 3, ...(r.o || {}) }); holder.add(cr.object);
      for (let t = 0; t < (r.warm ?? 1.5); t += dt) cr.update(dt);
      if (r.then) cr.play(r.then);
      light(8); aim(r.target || [0, 0.9, 0], r.dist || 14, r.yaw ?? 0.4, r.pitch ?? 0.2, r.fov || 40);
      for (let i = 0; i < N; i++) { shoot(i ? `${(i * (r.gap ?? 0.25)).toFixed(2)}` : `${tag}${r.label || r.crowd + ' ' + (r.then || r.anim || '')}`); for (let t = 0; t < (r.gap ?? 0.25); t += dt) cr.update(dt); }
      stats.push({ crowd: r.crowd, count: cr.count, drawn: cr.drawn, tris: cr.tris, calls: renderer.info.render.calls });
      cr.dispose(); scene.remove(holder); continue;
    }
    const defs = [r, ...(r.with || [])];
    await K.preload(defs.map(d => d.cast));
    const g = { actors: new Map(), line: null, player: null, t: 0 }, V = { figs: new Map() };
    const cx = { ground: () => 0, camera: cam, dist: 2, held: {}, V, g };
    if (r.wall) { const { Collide } = await import(G + 'core/collide.js'); cx.world = g.world = new Collide({ colliders: r.wall.map(box => ({ box })) }); for (const b of r.wall) { const m = new THREE.Mesh(new THREE.BoxGeometry(b[3], b[4], b[5]), new THREE.MeshStandardMaterial({ color: '#8d7f70' })); m.position.set(b[0], b[1], b[2]); m.receiveShadow = true; holder.add(m); } }
    const figs = defs.map((d, i) => { const a = actor(d.cast, { ...d, id: d.cast + i, seed: d.seed || i + 1 }); const f = K.create(d.cast, { seed: a.seed, hero: true, actor: a, lod: 0 }); holder.add(f.root); g.actors.set(a.id, a); V.figs.set(a, { fig: f }); return { a, f, d }; });
    await K.ready();
    for (const { a, f, d } of figs) {
      if (d.held) for (const [s, id] of Object.entries(d.held)) { if (/crate|cake|tray|chest|barrel/.test(id)) { const sz = id === 'cake' || id === 'tray' ? [0.4, 0.4, 0.15] : [0.5, 0.4, 0.4]; const m = new THREE.Mesh(new THREE.BoxGeometry(...sz), new THREE.MeshStandardMaterial({ color: '#a07040' })); const o = new THREE.Group(), hst = new THREE.Group(); hst.add(m); o.add(hst);
        // placed between the hands, as world/carry.js does
        d._carry = () => { const p = f.socket(s).getWorldPosition(new THREE.Vector3()), q = f.socket(s === 'L' ? 'handR' : 'handL').getWorldPosition(new THREE.Vector3()); o.updateWorldMatrix(true, false); hst.position.copy(o.worldToLocal(p.lerp(q, 0.5))); hst.quaternion.copy(o.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(f.root.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)); }; f.attach(s, o); (d._held ||= {})[s] = { id, obj: o }; continue; } const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.8), new THREE.MeshStandardMaterial({ color: '#ccc', metalness: 1, roughness: 0.3 })); m.position.z = 0.3; const o = new THREE.Group(); o.add(m); f.attach(s, o); }
      if (d.box) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.5 * f.height / 1.7, d.box, 0.45 * f.height / 1.7), new THREE.MeshStandardMaterial({ color: '#6b4a32' })); b.position.set(a.pos[0], d.box / 2, a.pos[2] - 0.05); holder.add(b); }
      if (d.mount) { const host = figs[d.mount.on || 0].a; a.mount = { on: host, socket: d.mount.socket === undefined ? 'carry' : d.mount.socket, off: d.mount.off || [0, 0, 0], yaw: d.mount.yaw || 0 }; a.mode = 'fixed'; }
    }
    const A = figs[0];
    if (r.raw) { const B = K.motion.bank, c = B.clip(r.raw); if (!c) throw new Error('no raw clip ' + r.raw); const F = B.frame(); A.rawT = 0; HOOKS.pose = (f, P) => { B.fit(P, B.sample(c, A.rawT, F), f.rig); }; r.dur = c.d; }
    const tick = (s = dt) => {
      g.t += s; A.rawT += s;
      for (const { a, f, d } of figs) {
        if (a.act) a.act.t = Math.min(a.act.dur, a.act.t + s);
        if (a.speaking) { a.speaking.t += s; guessLips(a.speaking); a.talk = a.speaking.lips.open; if (a.speaking.t > a.speaking.dur) { a.speaking = null; a.talk = 0; if (g.line?.actorRef === a) g.line = null; } }
        if (d.script) for (const e of d.script) if (!e.done && g.t >= e.at) { e.done = 1; if (e.base) a.base = e.base; if (e.speed !== undefined) { if (d.accel) d.want = e.speed; else a.speed = e.speed; } if (e.clip) play(a, e.clip, { hold: !!e.hold }); if (e.stop) a.act = null; if (e.turn !== undefined) d.turnTo = e.turn; if (e.dir !== undefined) d.dir = e.dir; if (e.say) a.speaking = g.line = { id: e.say, t: 0, dur: 3, emo: e.say, int: 0.9, text: 'I really cannot believe you did that again. What were you thinking?', actorRef: a }; }
        if (d.want !== undefined) { const df = d.want - a.speed; a.speed += Math.sign(df) * Math.min(Math.abs(df), s * d.accel); }
        if (d.turnTo !== undefined) { const df = d.turnTo - a.yaw; a.yaw += Math.sign(df) * Math.min(Math.abs(df), s * (d.turnRate || 8)); }
        if (a.act && !a.act.hold && a.act.t >= a.act.dur) a.act = null;
        if (a.speed && !r.inplace && !a.mount) { const dir = (d.heading ?? a.yaw) + (d.dir || 0); a.moveDir = [Math.sin(dir), 0, Math.cos(dir)]; a.pos[0] += a.moveDir[0] * a.speed * s; a.pos[2] += a.moveDir[2] * a.speed * s; }
        if (a.mount) { const h = a.mount.on, hf = V.figs.get(h).fig; hf.root.updateMatrixWorld(true); const [rr, u, ff] = a.mount.off, c = Math.cos(h.yaw), sn = Math.sin(h.yaw); a.pos = [h.pos[0] - rr * c + ff * sn, h.pos[1] + u, h.pos[2] + rr * sn + ff * c]; if (a.mount.socket) { const p = hf.socket(a.mount.socket).getWorldPosition(new THREE.Vector3()); a.pos = [p.x, p.y, p.z]; } a.yaw = h.yaw + a.mount.yaw; a.speed = h.speed; }
        f.root.position.fromArray(a.pos); f.root.rotation.set(0, a.yaw, 0);
        cx.held = d._held || {}; f.update(s, a, cx); d._carry?.();
      }
      if (r.on !== false) K.frame(g, s, s, V);
    };
    for (const { d } of figs) if (d.script) d.script = d.script.map(e => ({ ...e }));
    const H = Math.max(...figs.map(x => x.f.height));
    const shot = SHOTS[r.frame];
    if (shot) { // a fixed shot aimed at actor.eye, as in the game
      const [d, dy, fov, ang, lift] = shot, k = A.a.frame, e = A.a.eye, y = A.a.yaw + (r.yaw ?? ang), look = [e[0], e[1] + dy * k, e[2]];
      const pos = [look[0] + Math.sin(y) * d * k, Math.max(0.25 * k, look[1] + lift * k), look[2] + Math.cos(y) * d * k];
      g.cine = true; g.cam = { mode: 'shot', kind: r.frame, subject: A.a, pos, look, fov, cuts: 1 };
    }
    const frameCam = () => {
      if (shot) { light(H * 1.3, [A.a.pos[0], 0, A.a.pos[2]]); cam.fov = g.cam.fov; cam.near = 0.02; cam.far = 100; cam.updateProjectionMatrix(); cam.position.fromArray(g.cam.pos); cam.lookAt(...g.cam.look); cam.updateMatrixWorld(); return; }
      let c = [A.a.pos[0], H * 0.52, A.a.pos[2]], dist = H * 2.5;
      if (figs.length > 1) { c = [0, H * 0.52, 0]; for (const x of figs) { c[0] += x.a.pos[0] / figs.length; c[2] += x.a.pos[2] / figs.length; } dist = H * 2.9; }
      if (r.frame === 'bust') { const p = A.f.facePoint(); c = [A.a.pos[0] + p[0], p[1] - H * 0.16, A.a.pos[2] + p[2]]; dist = H * 1.35; }
      light(H * 1.3, [c[0], 0, c[2]]); aim(r.target || c, (r.dist || dist) * (r.zoom || 1), r.yaw ?? 0.6, r.pitch ?? 0.1, 30);
    };
    frameCam();
    const warm = r.warm ?? (r.raw ? 0.1 : 0.8);
    const t0 = g.t; for (let t = 0; t < warm; t += dt) tick();
    A.rawT = 0;
    for (const { a, d } of figs) {
      if (d.clip) play(a, d.clip, d.hold === undefined ? {} : { hold: d.hold });
      if (d.say) { a.speaking = g.line = { id: d.say.id || 'x', t: 0, dur: d.say.dur || 4, emo: d.say.emo || 'neutral', int: d.say.int ?? 0.7, text: d.say.text || 'I really cannot believe you did that again. What were you thinking?', actorRef: a }; }
      if (d.lookAt !== undefined) { const o = figs[d.lookAt].a; a.lookAt = o; a.lookPoint = () => o.eye; }
    }
    const m = r.clip ? (CLIPS[r.clip] || K.beasts.clipMeta(r.clip)) : null;
    const dur = r.dur || (m ? m.dur : r.say ? (r.say.dur || 4) : r.speed ? 1.0 : 3);
    const times = r.times || Array.from({ length: N }, (_, i) => (r.from || 0) + (m ? (i + 0.5) / N : i / N) * dur);
    let t = 0; tick(0);
    times.forEach((T, i) => {
      while (t < T - 1e-4) { const s = Math.min(dt, T - t); tick(s); t += s; }
      frameCam();
      let note = T.toFixed(2);
      if (shot) { A.f.root.updateMatrixWorld(true); const p = A.f.root.localToWorld(new THREE.Vector3(...A.f.facePoint())), dy = p.y - A.a.eye[1]; note += `  ${dy >= 0 ? '+' : ''}${(dy * 100).toFixed(0)} cm`; (r._dy ||= []).push(+dy.toFixed(3)); }
      shoot(i ? note : `${tag}${r.label || `${r.cast} ${r.clip || r.raw || r.base || (r.say ? r.say.emo : r.speed ? 'v' + r.speed : 'idle')}`}`);
    });
    if (r._dy) stats.push({ row: tag + (r.label || r.cast), dy: r._dy });
    for (const x of figs) x.f.dispose();
    scene.remove(holder);
  }
  use(true);
  return stats;
};
window.ready = true;
