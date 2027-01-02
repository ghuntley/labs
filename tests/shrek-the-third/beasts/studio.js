// Character studio: renders turntables, expression sheets and animation strips into one contact sheet.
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
    texture: (p, o = {}) => new THREE.TextureLoader().loadAsync(G + p).then(t => { if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; if (o.flipY !== undefined) t.flipY = o.flipY; t.anisotropy = o.aniso ?? 4; return t; }) } };
globalThis.S3_HERO_PREVIEW = true; // show hero looks before a character's full wardrobe exists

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

let cast;
async function getCast() { if (!cast) cast = await (await import(G + 'app/cast.js')).createCast(R); return cast; }

function fakeActor(id, o = {}) {
  const [c, co] = id.split(':');
  return { id: 'a', cast: c, costume: co, pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, base: o.base || 'idle', act: null, speed: o.speed || 0, moveDir: [0, 0, 1], grounded: true, sneak: !!o.sneak, mode: 'ground',
    lookAt: o.look || null, lookPoint() { return this.lookAt; }, face: o.face || 'neutral', faceW: o.faceW ?? 1, talk: o.talk || 0, speaking: o.speaking || null, fx: o.fx || {}, squash: o.squash || 0, ik: o.ik || {}, flinch: null, scale: 1, data: o.data || {}, held: o.held || {}, seed: o.seed || 1, alive: true, timeScale: 1 };
}

// job: {cols, w, h, cells:[{cast, yaw, pitch, frame, clip, t, base, face, speed, held, fx, rider:{cast, socket, base}, label, ...}]}
window.run = async job => {
  const cols = job.cols || 4, w = job.w || 320, h = job.h || 400, rows = Math.ceil(job.cells.length / cols);
  out.width = cols * w; out.height = rows * h; renderer.setSize(w, h, false); cam.aspect = w / h;
  const ctx2 = out.getContext('2d'); const stats = [];
  if (job.q !== undefined) R.q.detail = job.q;
  const { CLIPS } = await import(G + 'core/vocab.js');
  if (job.pre) await (await import(job.pre)).default({ G, THREE, R, job });
  for (let i = 0; i < job.cells.length; i++) {
    const c = { ...job.all, ...job.cells[i] };
    const holder = new THREE.Group(); scene.add(holder);
    let target = [0, 1, 0], dist = 5, H = 1.8, dispose = () => {}, label = c.label ?? c.cast;
    floor.visible = !c.nofloor;
    if (c.module) {
      const mod = await import(c.module); const r = await mod.default({ THREE, R, c, holder, G });
      ({ target, dist, H } = { target, dist, H, ...r }); dispose = r.dispose || dispose; if (r.stats) stats.push(r.stats);
      light(H, [0, 0, 0]); aim(c.target || target, (c.dist || dist) * (c.zoom || 1), c.yaw ?? 0.4, c.pitch ?? 0.08, c.fov || 30);
    } else if (c.crowd) {
      const K = await getCast(); const cr = K.crowd(c.n || 60, { kind: c.crowd, anim: c.anim || 'idle', area: c.area || [-6, -6, 6, 6], seed: 3 }); holder.add(cr.object);
      for (let t = 0; t < (c.t ?? 1.3); t += 1 / 30) cr.update(1 / 30);
      H = 8; light(H); aim(c.target || [0, 0.8, 0], c.dist || 16, c.yaw ?? 0.5, c.pitch ?? 0.35, 40); dispose = () => cr.dispose(); label = c.label ?? `${c.crowd} ${c.anim || ''}`;
      stats.push({ crowd: c.crowd, count: cr.count });
    } else {
      const K = await getCast(); await K.preload([c.cast]);
      if (window.prep) await window.prep(c, await getCast());
      const a = fakeActor(c.cast, c); const t0 = performance.now();
      const f = K.create(c.cast, { seed: c.seed || 1, hero: true, actor: a, lod: c.lod ?? 0, generated: !!c.old }); holder.add(f.root); await K.ready();
      if (c.held) for (const [s, id] of Object.entries(c.held)) { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.8), new THREE.MeshStandardMaterial({ color: '#ccc', metalness: 1, roughness: 0.3 })); m.position.z = 0.3; g.add(m); f.attach(s, g); }
      H = f.height; const cx = { ground: (x, y, z) => (c.slope ? x * c.slope : 0), camera: cam, dist: 2, held: {}, V: null, g: null };
      const fr = c.frame || 'full';
      const place = () => {
        const hp = f.facePoint ? f.facePoint() : [0, H * 0.9, 0], fs = f.faceSize || H * 0.14;
        if (fr === 'face') { target = hp; dist = fs * 5.2; } else if (fr === 'bust') { target = [hp[0], hp[1] - fs * 0.9, hp[2]]; dist = fs * 10; }
        else { const ext = f.extent || H; target = [0, H * 0.5 + (c.lift || 0) * H, 0]; dist = ext * 2.25 * (w < h ? 1.0 : 1) / Math.min(1, (w / h) * 1.25); }
        if (c.target) target = c.target; aim(target, (c.dist || dist) * (c.zoom || 1), c.yaw ?? 0.4, c.pitch ?? 0.08, c.fov || 30);
      };
      place(); light(Math.max(H, f.extent || 0));
      const dt = 1 / 30, warm = c.warm ?? 1.0;
      if (c.still !== false) a.data.still = true;
      for (let t = 0; t < warm; t += dt) f.update(dt, a, cx);
      if (c.clip) {
        const meta = (K.clipMeta?.(c.clip)) || CLIPS[c.clip] || f.clipMeta?.(c.clip) || { dur: 1, hits: [] };
        const T = c.t ?? (c.u !== undefined ? c.u * meta.dur : meta.hits?.[0] ?? meta.dur * 0.5);
        a.act = { clip: c.clip, t: 0, dur: meta.dur, speed: 1, hold: true, loop: false, upper: !!meta.upper, fade: 0.12, seq: 1, hits: meta.hits || [] };
        for (let t = 0; t < T; t += dt) { a.act.t = Math.min(T, t); f.update(dt, a, cx); }
        a.act.t = T; f.update(dt, a, cx);
        label = c.label ?? `${c.clip} ${T.toFixed(2)}`;
      } else if (c.t) { for (let t = 0; t < c.t; t += dt) f.update(dt, a, cx); }
      if (fr !== 'full') { place(); f.update(0, a, cx); }
      let rider = null;
      if (c.rider) { // {cast, socket, base}
        const { CAST } = await import(G + 'core/vocab.js'), sock = c.rider.socket || 'seat', ra = fakeActor(c.rider.cast, { base: c.rider.base || (sock === 'carry' ? 'carried' : 'ride') });
        a.body = CAST[a.cast][2]; ra.mount = { on: a, socket: sock }; ra.mode = 'fixed';
        rider = K.create(c.rider.cast, { seed: 2, actor: ra, lod: 0, generated: !!c.old }); holder.add(rider.root); await K.ready(); f.root.updateMatrixWorld(true); f.socket(sock).getWorldPosition(rider.root.position);
        for (let t = 0; t < 0.6; t += dt) rider.update(dt, ra, cx);
      }
      stats.push({ cast: c.cast, ms: Math.round(performance.now() - t0), ...(f.stats?.() || {}) });
      dispose = () => { f.dispose(); rider?.dispose(); };
    }
    renderer.render(scene, cam);
    const x = (i % cols) * w, y = Math.floor(i / cols) * h; ctx2.drawImage(gl, x, y);
    if (label && !job.nolabel) { ctx2.font = '13px sans-serif'; const tw = ctx2.measureText(label).width; ctx2.fillStyle = 'rgba(0,0,0,.6)'; ctx2.fillRect(x, y, tw + 8, 18); ctx2.fillStyle = '#fff'; ctx2.fillText(label, x + 4, y + 13); }
    if (stats.length) Object.assign(stats[stats.length - 1], { calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
    dispose(); scene.remove(holder);
  }
  return stats;
};
window.ready = true;
