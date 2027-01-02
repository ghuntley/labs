// Face harness. ?scene=./face.js[&head=m][&cast=<id>,<id>&manifest=/lib/cast/cast/cast.bin&light=neutral][&pack=/lib/face/demo.bin][&reel=/lib/face/reel.json][&view=face|mouth|wide][&yaw=0.3]
// Shots: an expression name, "expr@0.5", "pose:jawOpen=0.3+mouthFunnel=0.5", "phone:AA/mood", "at:<id>@1.25", "viseme:aa", "blink:expr@0.08".
// "<id>~shot" picks one of several cast figures; "mouth~shot" picks a view. Reel items may name `who`.
import { install, EXPRESSIONS } from '../runtime/face/index.js';
import { makeTrack, PHONES } from '../runtime/face/track.js';
import { MOODS, VISEMES } from '../runtime/core/rig.js';
import { portraitLight } from './face-light.js';

export default async (engine, params, { THREE }) => {
  const face = await install(engine);
  let fig, figs = null;
  if (params.get('cast')) {
    const cast = await (await import('../runtime/cast/index.js')).install(engine, { manifest: params.get('manifest') || '/lib/cast/cast/cast.bin', auto: false });
    const ids = params.get('cast').split(','); await cast.load(ids); figs = {};
    for (const id of ids) {
      const f = figs[id] = cast.create(id, { lod: 0, manual: true }); engine.scene.add(f.root);
      try { const { relaxedPose } = await import('../runtime/cast/rig.js'); const { BONE } = await import('../runtime/core/rig.js'); relaxedPose(f.pose, BONE); } catch { }
      f.update(0);
    }
    fig = figs[ids[0]];
  } else { fig = await (await import('./face-head.js')).devHead(engine, params.get('head') || 'm'); engine.scene.add(fig.root); }
  const eyeOf = f => f.eyeMid ? f.eyeMid.clone() : f.worldOf('eyeL').lerp(f.worldOf('eyeR'), 0.5);
  let eye = eyeOf(fig);
  const pack = params.get('pack'); if (pack) await face.load(pack);
  let reel = params.get('reel') ? await (await fetch(params.get('reel'))).json() : null;

  // ---- light: the engine's own for cast figures, a plain three-point setup otherwise
  const studio = figs && params.get('light') !== 'plain' ? portraitLight(engine, THREE) : null;
  if (!studio) {
    // ---- studio light
    const e = engine.env; e.sunDir.set(0.55, 0.55, 0.65).normalize(); e.sky = [0.55, 0.6, 0.7]; e.ground = [0.3, 0.25, 0.22]; e.exposure = 1.0;
    engine.scene.background = new THREE.Color(0.05, 0.055, 0.065);
    const fill = new THREE.DirectionalLight(0xc8d8ff, 0.45); fill.position.set(-1, 0.1, 0.8);
    const rim = new THREE.DirectionalLight(0xffe8d0, 0.9); rim.position.set(-0.9, 0.4, -0.8);
    engine.scene.add(fill, rim);
      e.sunIntensity = 0;
    const key = new THREE.DirectionalLight(new THREE.Color(1, 0.95, 0.9), 2.4); key.position.copy(eye).addScaledVector(e.sunDir, 3); key.target.position.copy(eye);
    key.castShadow = engine.q.shadow > 0; Object.assign(key.shadow.camera, { left: -0.3, right: 0.3, top: 0.3, bottom: -0.3, near: 2, far: 4 }); key.shadow.camera.updateProjectionMatrix();
    key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.003; key.shadow.radius = 4;
    engine.scene.add(key, key.target);
    if (engine.renderer?.isWebGLRenderer) {
      const pm = new (await import("../runtime/three.gl.js")).PMREMGenerator(engine.renderer), s = new THREE.Scene();
      s.background = new THREE.Color(0.12, 0.12, 0.13);
      const box = (x, y, z, w, h, k, col = [1, 1, 1]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
      box(3, 3, 3, 2.5, 2.5, 6, [1, 0.95, 0.9]); box(-4, 0.5, 3, 3, 4, 1.2, [0.8, 0.9, 1]); box(-3, 2, -4, 1, 4, 4); box(0, 5, 0, 4, 4, 1);
      engine.scene.environment = pm.fromScene(s, 0.02).texture; engine.scene.environmentIntensity = 0.6; pm.dispose();
    }

  }
  const cam = engine.camera; cam.near = 0.05; cam.far = 20;
  const VIEWS = { face: [0.34, -0.035], mouth: [0.13, -0.07], eyes: [0.12, 0], wide: [0.6, -0.1], tight: [0.26, -0.03], reel: [0.3, -0.035] };
  let curView = params.get('view') || 'face';
  function view(v = curView, yaw = +(params.get('yaw') ?? 0.28)) {
    const [size, dy] = VIEWS[v] || VIEWS.face; curView = v;
    cam.fov = 22; const d = size / 2 / Math.tan(cam.fov * Math.PI / 360), c = eye.clone(); c.y += dy; c.z -= 0.03;
    if (v === 'mouth' && fig.landmarks?.mouth) { c.y = fig.landmark('mouth').y; c.z = fig.landmark('mouth').z - 0.02; }
    cam.position.set(c.x + Math.sin(yaw) * d, c.y + 0.02, c.z + Math.cos(yaw) * d); cam.lookAt(c); cam.updateProjectionMatrix();
    studio?.set(params.get('light') || 'neutral', eye, 0.35);
  }
  function show(id) {
    if (!figs) return;
    const f = figs[id] || Object.values(figs)[id] || fig;
    for (const k in figs) figs[k].visible = figs[k] === f;
    if (f !== fig) { p?.dispose(); p = null; fig = f; fig.face = {}; fig.gaze = { yaw: 0, pitch: 0 }; fig.update(0); eye = eyeOf(fig); view(); engine.cut?.(); }
  }
  if (figs) show(Object.keys(figs)[0]);
  view();

  let p;
  const fresh = (o = {}) => { p?.dispose(); fig.face = {}; p = face.performer(fig, { seed: 'harness', mirror: false, speech: params.get('speech') || 'auto', ...o }); p.lookAt(cam.position.clone().lerp(new THREE.Vector3(eye.x, eye.y, eye.z + 1.2), 0.5)); return p; };
  fresh();
  const run = (sec, dt = 1 / 60) => { for (let t = 0; t < sec - 1e-6; t += dt) fig.update(dt); };

  // ---- reel: [{ id, at, mood?, look? }]
  let clock = 0, n = 0;
  function drive(t) {
    if (!reel) return;
    if (figs) { const nx = reel.items.find((i, j) => t < i.at + i.dur + Math.min(0.4, ((reel.items[j + 1]?.at ?? 1e9) - i.at - i.dur) * 0.3)) || reel.items.at(-1); if (nx.who !== undefined && (figs[nx.who] || Object.values(figs)[nx.who]) !== fig) { show(nx.who); fresh({ seed: params.get('seed') || 'reel' }); run(0.3); } }
    const it = reel.items.find(i => t >= i.at && t < i.at + i.dur + 0.05);
    if (it) { if (it.look && p.cur !== it) { p.cur = it; p.lookAt(new THREE.Vector3(eye.x + it.look[0], eye.y + it.look[1], eye.z + it.look[2])); } p.sync(it.id, t - it.at, it.opts); }
    else p.sync(null);
    for (const c of reel.cues || []) if (!c.done && t >= c.at) { c.done = true; if (c.look) p.lookAt(new THREE.Vector3(eye.x + c.look[0], eye.y + c.look[1], eye.z + c.look[2])); if (c.mood) p.setMood(c.mood, c.k, { hold: c.hold }); if (c.react) p.react(c.react, c.k); if (c.listen) p.listen(c.listen, c); if (c.view) view(c.view, c.yaw); }
  }

  const demo = {
    face, expressions: EXPRESSIONS, setReel(r) { reel = r; }, view, get fig() { return fig; }, get p() { return p; },
    shots() { const s = params.get('set') || 'moods'; return s === 'moods' ? MOODS : s === 'all' ? Object.keys(EXPRESSIONS) : s === 'phones' ? PHONES.slice(1, 36).map(x => 'phone:' + x) : s === 'visemes' ? VISEMES.slice(1).map(x => 'viseme:' + x) : s.split('|'); },
    async shot(name) {
      let v = params.get('view') || 'face';
      while (name.includes('~')) { const i = name.indexOf('~'), k = name.slice(0, i); name = name.slice(i + 1); if (VIEWS[k]) v = k; else show(k); }
      if (v !== curView) view(v);
      const [kind, arg] = name.includes(':') ? [name.slice(0, name.indexOf(':')), name.slice(name.indexOf(':') + 1)] : ['expr', name];
      fresh({ blink: 0, life: kind === 'at' ? 1 : 0 });
      if (kind === 'expr') { const [n, k] = arg.split('@'); p.away.left = 0; p.setMood(n, +(k ?? 1), { snap: true }); p.avert = () => {}; run(0.5); p.snapLook = true; for (const s of p.stack.values()) { s.age = 0; s.lv.fill(s.target); } fig.update(1 / 60); }
      else if (kind === 'blink') { const [n, t] = arg.split('@'); p.setMood(n, 1, { snap: true }); p.avert = () => {}; p.reset(); run(0.3); p.blink(); p.blinkSlow = 1; run(+t, 1 / 120); }
      else if (kind === 'pose') { p.pose(Object.fromEntries(arg.split('+').filter(Boolean).map(kv => { const [k, v] = kv.split('='); return [k, +(v ?? 1)]; }))); fig.update(0.016); }
      else if (kind === 'viseme') { p.pose({ [arg]: 1 }); fig.update(0.016); }
      else if (kind === 'phone') {
        const [ph, mood] = arg.split('/'); const vowel = /^(A|E|I|O|U)/.test(ph) && ph.length === 2;
        const segs = vowel ? [{ c: ph, t0: 0.2, t1: 0.6, amp: 0.8, stress: 1 }] : [{ c: 'AX', t0: 0.2, t1: 0.3, amp: 0.6 }, { c: ph, t0: 0.3, t1: 0.42, amp: 0.6 }, { c: 'AX', t0: 0.42, t1: 0.55, amp: 0.6 }];
        p.say('x', { track: makeTrack({ id: 'x', dur: 1, segs, expr: mood || 'neutral', k: mood ? 0.8 : 0, arousal: 0.45 }) }); p.avert = () => {}; p.away.on = false;
        p.sync('x', vowel ? 0.36 : 0.32); p.reset(); run(0.6);
      }
      else if (kind === 'at') { const [id, t] = arg.split('@'); p.avert = () => {}; for (let s = Math.max(0, t - 1.5); s <= +t; s += 1 / 30) { p.sync(id, s); fig.update(1 / 30); } }
      else if (kind === 'reel') { demo.seekTo(+arg, 1 / 30); }
    },
    seekTo(t, dt) { if (figs) show(reel?.items[0]?.who ?? Object.keys(figs)[0]); fresh({ seed: params.get('seed') || 'reel' }); for (const c of reel?.cues || []) c.done = false; n = 0; run(0.5); for (const end = Math.round(t / dt); n < end; n++) { drive(n * dt); fig.update(dt); } },
    frame(dt, want = true) { drive(n++ * dt); fig.update(dt); return want ? demo.grab() : null; },
    grab() { engine.render(0); return engine.impl.capture ? engine.impl.capture('image/jpeg', params.has('settle') ? { settle: +params.get('settle') } : {}) : engine.renderer.domElement.toDataURL('image/jpeg', 0.93); },
    update(dt) { if (!params.has('fixed')) { if (reel) { drive(clock); clock = (clock + dt) % (reel.dur || 30); } fig.update(dt); } },
  };
  if (!params.has('fixed') && !reel) { const loop = () => p.say(null, { text: 'Well, this is a pleasant surprise. I had almost given up on you! Shall we begin?', mood: 'amused', onEnd: () => setTimeout(loop, 1500) }); loop(); }
  fig.update(1 / 60);
  return demo;
};
