// Close-up renderer for facial performance, driven by ../faces.mjs.
import * as THREE from '../../../../games/the-matrix/vendor/three.module.min.js';
import { RoomEnvironment } from '../../../../games/the-matrix/vendor/addons/environments/RoomEnvironment.js';
import { createCast } from '../../../../games/the-matrix/cast/index.js';
import { assets } from '../../../../games/the-matrix/app/assets.js';
import { Game, flush } from '../../../../games/the-matrix/core/game.js';
import { makeEnv } from '../../../../games/the-matrix/core/headless.js';
import { CHAPTERS } from '../../../../games/the-matrix/core/chapters.js';
import { createAudio } from '../../../../games/the-matrix/audio/index.js';
import { faceRig } from '../../../../games/the-matrix/anim/facerig.js';

const G = '../../../../games/the-matrix/';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.02, 50);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.45;
scene.background = new THREE.Color(0x34383a);
const key = new THREE.DirectionalLight(0xfff1e4, 2.6); key.position.set(1.6, 3.6, 3); key.target.position.set(0, 1.6, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -0.6, right: 0.6, top: 0.6, bottom: -0.6, near: 0.5, far: 10 }); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.004;
const rim = new THREE.DirectionalLight(0xcfe4ff, 1.4); rim.position.set(-3, 3, -3);
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.6); fill.position.set(-3, 1.5, 2.5);
scene.add(key, key.target, rim, fill);
const R = { THREE, renderer, scene, camera: cam, assets, tier: 'high', q: { tier: 'high', detail: 3, cloth: 0, crowd: 1, texSize: 1024, shadows: 2048, msaa: 4 }, settings: { flash: 1 } };
const cast = await createCast(R);
const anims = {};
const animAt = async (src = G) => (anims[src] ||= await (await import(src + 'anim/index.js')).createAnim({ tier: 'high', assets: { buffer: async p => { const r = await fetch(src + p); if (!r.ok) throw new Error(p); return r.arrayBuffer(); } } }));
const audio = createAudio({ capture: true, assets });
const out = document.createElement('canvas'); document.body.append(out);
const figs = {};
async function figure(id, slot = 0) {
  const k = id + slot;
  if (!figs[k]) { await cast.preload([id]); figs[k] = cast.create(id, { hero: true, seed: 1 + slot, lod: 0 }); scene.add(figs[k].root); figs[k].update(1 / 60, { camera: cam, dist: 1 }); await cast.ready(); }
  figs[k].root.visible = true; return figs[k];
}
const hide = () => { for (const k in figs) figs[k].root.visible = false; };
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion();
const FRAME = { face: [-0.02, -0.05, 0.78], mouth: [-0.068, 0, 0.3], eyes: [0.005, 0, 0.36], bust: [-0.15, -0.05, 1.8] };
function frame(f, kind = 'face', yaw = 0, fixed) {
  const [dy, dz, d] = FRAME[kind] || FRAME.face;
  f.root.updateMatrixWorld(true);
  const c = fixed || f.bones.eyeL.getWorldPosition(v).lerp(f.bones.eyeR.getWorldPosition(v2), 0.5).add(v2.set(0, dy, dz).applyQuaternion(f.bones.head.getWorldQuaternion(q))).clone();
  const a = yaw * Math.PI / 180;
  cam.position.set(c.x + Math.sin(a) * d, c.y + 0.01, c.z + Math.cos(a) * d); cam.lookAt(c); cam.updateMatrixWorld();
  return c;
}
function sheet(n, o) {
  const W = o.w || 400, H = o.h || W, cols = Math.min(n, o.cols || 6);
  out.width = cols * W; out.height = Math.ceil(n / cols) * H;
  renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
  const g = out.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, out.width, out.height);
  return (i, label) => {
    renderer.render(scene, cam);
    const x = (i % cols) * W, y = Math.floor(i / cols) * H; g.drawImage(renderer.domElement, x, y);
    if (label) { const s = Math.max(12, Math.round(W / 28)); g.font = `${s}px sans-serif`; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, W, s + 6); g.fillStyle = '#fff'; g.fillText(label, x + 4, y + s + 1); }
    g.strokeStyle = '#111'; g.strokeRect(x, y, W, H);
  };
}
async function linesOf(ch) {
  const act = ch === 'barks' ? '../combat' : CHAPTERS.find(c => c.id === ch).act;
  return (await import(`${G}acts/${act}/lines/${ch}.js`)).default;
}

// A speaker and a listener in the real simulation. o: {ch, id, cast, other, at, look, src, tune, data, base, emo, script}
async function stage(o) {
  hide();
  const anim = await animAt(o.src), keep = { ...anim.tuning };
  Object.assign(anim.tuning, o.tune || {});
  const lines = o.ch ? await linesOf(o.ch) : {};
  if (o.ch) await audio.loadChapter(o.ch);
  const g = new Game(makeEnv({ sets: { t: { id: 't', floor: 0, colliders: [], anchors: {}, bounds: [-60, -10, -60, 60, 60, 60] } }, combat: null,
    voice: (c, id) => audio.voiceDur(c, id), mouth: l => audio.mouth(l) }), { headless: true, quiet: true, seed: 7 });
  g.state = 'play'; g.lines = lines; g.chapter = { id: o.ch || 't' }; await g.stage('t');
  g.on('line', e => audio.say(e.chapter, e.line)); g.on('lineEnd', e => audio.stopVoice?.(e.line));
  const def = o.line || lines[o.id] || {};
  const who = o.cast || def.who || 'neo:casual';
  const a = g.spawn('a', who, [0, 0, 0, 0], { seed: o.seed ?? 3, data: { ...(o.data || {}) }, ...(o.base ? { base: o.base, mode: 'fixed' } : {}) });
  const at = o.at || [0.35, 0, 1.3];
  const b = g.spawn('b', o.other || 'trinity', [at[0], at[1], at[2], Math.PI + Math.atan2(at[0], at[2])], { seed: 5 });
  if (o.look !== false) { a.look(Array.isArray(o.look) ? o.look : b); b.look(a); }
  const fig = await figure(a.cast + ':' + a.costume); fig.setGlasses(!!o.glasses); fig.setFace({ blink: 0 }); fig.setMouth(0, 'sil');
  const figB = await figure(b.cast + ':' + b.costume, 1); figB.root.visible = false;
  const an = anim.bind(fig, a), anB = anim.bind(figB, b);
  const ctx = { g, world: g.world, ground: () => 0, dist: 1, held: {}, camera: cam };
  for (const [x, f] of [[a, fig], [b, figB]]) { f.root.position.fromArray(x.pos); f.root.rotation.set(0, x.yaw, 0); f.teleport?.(); }
  const step = async (dt = 1 / 60) => {
    g.step(dt); await flush();
    an.update(dt, a, ctx); anB.update(dt, b, ctx); fig.update(dt, ctx);
  };
  const say = () => { const l = { ...def, id: o.id, ...(o.emo ? { emo: o.emo } : {}) }; g.say(l, { actor: o.hear ? 'b' : 'a', wait: false }); };
  return { g, a, b, fig, an, step, say, def, end() { g.endLine(); Object.assign(anim.tuning, keep); an.dispose(); anB.dispose(); fig.setMouth(0, 'sil'); fig.setFace({ blink: 0 }); for (let i = 0; i < 40; i++) fig.update(1 / 30, ctx); } };
}

window.P = {
  // Static mixes: items [{label, vis:{vA:1}, face:{smile:1}, eye:[yaw,pitch]}]
  async shapes(o) {
    hide(); const f = await figure(o.cast || 'neo:casual'); f.setGlasses(false); f.root.position.set(0, 0, 0);
    const put = sheet(o.items.length, o), F = f.face;
    o.items.forEach((it, i) => {
      F.nextDart = 1e9; F.dart = [0, 0]; F.dartT = [0, 0];
      f.setFace({ ...(it.face || {}), blink: it.blink || 0 }); F.cur = { ...F.target };
      f.setMouth(0, 'sil'); F.vis = { ...(it.vis || {}) };
      faceRig(f).setGaze(it.eye?.[0] || 0, it.eye?.[1] || 0, it.eye?.[2] || 0);
      F.dirty = true; f.update(0, { camera: cam, dist: 1 });
      frame(f, it.frame || o.frame, it.yaw ?? o.yaw ?? 0); put(i, it.label);
    });
    faceRig(f).release(); F.vis = {}; f.setFace({ blink: 0 }); F.cur = {}; F.dirty = true; F.nextDart = 0.5; f.update(0.1, {});
    return out.toDataURL('image/jpeg', 0.9);
  },
  // Rows of the same situation under different builds. rows: [{label, src, tune, ...stage}], times: seconds after the line starts.
  async play(o) {
    const rows = o.rows || [{}], n = Math.max(...rows.map(r => (r.times || o.times).length));
    const cols = o.cols || n, put = sheet(n * rows.length, { ...o, cols });
    for (const [ri, r] of rows.entries()) {
      const c = { ...o, ...r }, S = await stage(c), times = c.times;
      for (let i = 0; i < 60; i++) await S.step();
      if (c.noblink) S.an.face.next = 1e9;
      if (c.id || c.line) S.say();
      const script = (c.script || []).slice();
      const fixed = c.fixed ? frame(S.fig, c.frame, c.yaw || 0) : null;
      let t = 0;
      for (const [i, tt] of times.entries()) {
        const T = Array.isArray(tt) ? tt[0] : tt;
        while (t < T - 1e-4) {
          while (script.length && script[0][0] <= t) {
            const [, what, arg] = script.shift();
            if (what === 'look') S.a.look(arg === 'b' ? S.b : arg); else if (what === 'emote') S.a.emote(...arg); else if (what === 'end') S.g.endLine(); else if (what === 'blink') S.an.face.blink(); else if (what === 'avert') S.an.avert(S.a.speaking || {});
          }
          if (c.noblink) { S.an.face.next = 1e9; S.an.face.bt = -1; }
          await S.step(); t += 1 / 60;
        }
        frame(S.fig, c.frame, c.yaw || 0, fixed);
        put(ri * n + i, `${i === 0 && c.label ? c.label + ' ' : ''}${Array.isArray(tt) ? tt[1] : T.toFixed(2)}`);
      }
      S.end();
    }
    return out.toDataURL('image/jpeg', 0.9);
  },
  // Frames of one performance, fetched one at a time for a video.
  async begin(o) {
    renderer.setSize(o.w || 640, o.h || 640, false); cam.aspect = (o.w || 640) / (o.h || 640); cam.updateProjectionMatrix();
    const S = (window.S = await stage(o)); S.o = o;
    for (let i = 0; i < 60; i++) await S.step();
    S.fixed = frame(S.fig, o.frame, o.yaw || 0); S.say();
    const ix = await (await fetch(`${G}assets/audio/voice/${o.ch}.json`)).json();
    return ix.lines[o.id].slice(0, 2);
  },
  async next(fps = 30) {
    const S = window.S; for (let i = 0; i < 60 / fps; i++) await S.step();
    frame(S.fig, S.o.frame, S.o.yaw || 0, S.fixed); renderer.render(scene, cam);
    return renderer.domElement.toDataURL('image/jpeg', 0.92);
  },
  stop() { window.S.end(); },
};
window.ready = true;
