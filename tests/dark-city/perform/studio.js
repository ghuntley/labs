// A plain studio for judging speech, faces and motion. Driven by shoot.mjs, or by hand:
//   dev.html?line=limbo/warning.1&id=schreber&view=face      dev.html?id=john&pose=sit&act=nod
import * as THREE from '/games/dark-city/js/vendor/three.js';
import { createCast } from '/games/dark-city/js/cast/index.js';
import { createPerform } from '/games/dark-city/js/perform/index.js';
import { tier } from '/games/dark-city/js/core/quality.js';
import { hash } from '/games/dark-city/js/core/util.js';
import { parsePack, decodeAudio } from '/games/dark-city/js/app/voice.js';
import { lipTrack, lipsAt } from '/games/dark-city/js/core/lips.js';
import { lines } from '/games/dark-city/js/story/index.js';
import { World, solid } from '/games/dark-city/js/core/world.js';
import { TUNE } from '/games/dark-city/js/perform/tuning.js';

const Q = new URLSearchParams(location.search);
const cv = document.getElementById('gl'), out = document.getElementById('out'), g2 = out.getContext('2d');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.03, 60);
scene.background = new THREE.Color(0x1c1e21);
const key = new THREE.DirectionalLight(0xfff0e0, 2.4); key.position.set(-2.2, 4, 3); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 20 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.01;
const rim = new THREE.DirectionalLight(0xa0c0ff, 1.3); rim.position.set(3, 3, -4);
scene.add(key, key.target, rim, new THREE.HemisphereLight(0xc0c8d0, 0x302820, 0.7));
{
  const env = new THREE.Scene(); env.background = new THREE.Color(0x404448);
  for (const [x, y, z, c] of [[-4, 4, 4, 6], [4, 2, -3, 3], [0, 6, 0, 2]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(c, c, c) })); b.position.set(x, y, z); env.add(b); }
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(env, 0.04).texture; scene.environmentIntensity = 0.5;
}
{
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#4a4a4c'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#55555a'; x.fillRect(0, 0, 128, 128); x.fillRect(128, 128, 128, 128);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 60); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
}
const R = { THREE, renderer, scene, camera, world: scene, q: tier(Q.get('q') || 'high'), capture: true, settings: { shake: 1, flash: 1, motion: 1 } };
const cast = await createCast(R, { props: false });
const perform = await createPerform(R, { cast });
const TALK = { angry: 'talkAngry', furious: 'talkAngry', defiant: 'talkAngry', sad: 'talkSad', grief: 'talkSad', guilty: 'talkSad', weary: 'talkSad', anxious: 'talkNervous', fear: 'talkNervous', panic: 'talkNervous', pleading: 'talkNervous', manic: 'talkAngry' };
const VOICE = { boy: 'john_boy', vendor: 'man', announcer: 'man', chorus: 'wall' };

const packs = {}, actx = new OfflineAudioContext(1, 24000, 24000);
async function line(ref) {
  const [ch, id] = ref.split('/'), l = Object.values(lines(ch)).flat().find(x => x.id === id || x.key === id);
  if (!l) throw new Error('no line ' + ref);
  const pk = packs[ch] ||= parsePack(await (await fetch(`/games/dark-city/assets/voice/${ch}.bin`)).arrayBuffer());
  const e = pk.index[l.key], buf = await decodeAudio(actx, pk.buf.slice(pk.base + e[0], pk.base + e[0] + e[1]));
  return { l, ch, buf, env: lipTrack(buf.getChannelData(0), buf.sampleRate), dur: e[2] / 100, bytes: [pk.base + e[0], e[1]] };
}

let S = null;
function clear() { if (!S) return; perform.clear(); for (const r of S.recs) r.fig.dispose(); S.root.removeFromParent(); S = null; }

// spec: { figs: [{ id, at, yaw, s, hold, act, actAt, path, script }], lines: [[ref, who, start]], props: [[w,h,d,x,y,z,yaw]], view, ang, zoom, on, warm }
async function setup(spec) {
  clear();
  const root = new THREE.Group(); scene.add(root);
  const L = [];
  let t = spec.lead ?? 0.5;
  for (const [ref, who = 0, at] of spec.lines || []) { const x = await line(ref); x.who = who; x.at = at ?? t; t = x.at + x.dur + (spec.gap ?? 0.4); L.push(x); }
  const figs = spec.figs || [{ id: spec.id || VOICE[L[0]?.l.who] || L[0]?.l.who || 'john', s: spec.s, act: spec.act, actAt: spec.actAt, hold: spec.hold, move: spec.move, actOpts: spec.actOpts, script: spec.script, at: spec.pos }];
  TUNE.autoFit = TUNE.footLock = spec.nofit ? 0 : 1;
  const g = { chapter: { id: L[0]?.ch || spec.ch || 'waking' }, actors: new Map(), line: null, cam: { talk: null }, things: {}, over: [], time: 0, scene: {}, kit: { interior: true }, me: null,
    speakerOf(l) { for (const a of this.actors.values()) if (a.model.split('_')[0] === l.who.split('_')[0]) return a; return null; },
    partner(a) { for (const o of this.actors.values()) if (o !== a) return o; return null; },
    actor(id) { return this.actors.get(id); }, aim(x) { return Array.isArray(x) ? x : this.actors.get(x)?.face(); }, pos(x) { return Array.isArray(x) ? x : this.actors.get(x)?.p; } };
  if (spec.ground) {
    g.world = new World();
    if (spec.ramp) { const [z0, len, rise] = spec.ramp; g.world.add(solid(0, 0, z0 + len / 2, 4, rise, len, { ramp: rise })); g.world.add(solid(0, 0, z0 + len + 5, 4, rise, 10)); }
    else for (const [w, h, d, x, y, z] of spec.props || []) g.world.add(solid(x, y - h / 2, z, w, h, d));
  }
  const stage = { figs: new Map(), things: new Map(), root, R, cast, g, rig: { mode: 'shot', key: 's1' }, shot: { subject: null, others: [] } };
  S = { spec, root, recs: [], L, g, stage, t: 0, end: spec.dur || (L.length ? t + 0.3 : 3), cam: null };
  await perform.load({ chapter: g.chapter.id, scene: 'studio', set: 'studio', game: g, models: figs.map(f => f.id) });
  for (const [w, h, d, x, y, z, yaw = 0, col = 0x6a5a48] of spec.props || []) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 })); m.position.set(x, y, z); m.rotation.y = yaw; m.castShadow = m.receiveShadow = true; root.add(m);
  }
  for (const [i, f] of figs.entries()) {
    const fig = await cast.create(f.id, { hero: true, seed: f.seed || `${f.id}:${i}` });
    const at = f.at || [0, 0, 0]; fig.root.position.set(...at); fig.root.rotation.y = f.yaw || 0; root.add(fig.root);
    if (f.hold) fig.hold(f.hold);
    const a = { id: f.name || 'a' + i, model: f.id, p: at.slice(), yaw: f.yaw || 0, h: fig.height, show: true, pose: f.s?.pose || null, overlay: f.s?.overlay || null, mood: f.s?.mood || 'calm', baseMood: f.s?.mood || 'calm', moodT: 0,
      alien: !!fig.def.alien, speed: 0, asleep: !!f.s?.asleep, touch: f.s?.touch || null, lookAt: null, held: f.hold || null, ground: true, v: [0, 0, 0],
      face() { const k = /^sit/.test(this.pose || '') ? 0.68 : 0.92; return [this.p[0], this.p[1] + this.h * k, this.p[2]]; }, head() { return this.face(); } };
    g.actors.set(a.id, a); if (!i) g.me = a;
    const r = { f, fig, a, s: { speed: 0, moodK: 1, ...(f.s || {}) }, sp: {}, info: null, done: new Set() }; r.info = { a, g, fig, stage };
    stage.figs.set(a.id, r); S.recs.push(r);
  }
  await perform.attach({ THREE, R, root, cast, game: g, stage, perform, kit: g.kit });
  for (const r of S.recs) r.fig.teleport();
  for (let i = 0; i < (spec.warm ?? 30); i++) step(1 / 30, true);
  return { end: S.end, lines: L.map(x => ({ at: x.at, dur: x.dur, ch: x.ch, bytes: x.bytes, text: x.l.text, mood: x.l.mood, dir: x.l.dir })) };
}

function step(dt, warm) {
  const { g, recs, L } = S; if (!warm) S.t += dt; g.time += dt;
  const cur = warm ? null : L.find(x => S.t >= x.at && S.t < x.at + x.dur), who = cur && recs[cur.who];
  if (cur && g.line?.x !== cur) { g.line = { x: cur, l: cur.l, a: who.a, t: 0, dur: cur.dur, voiced: true, inner: cur.l.fx === 'mind' }; who.a.mood = cur.l.mood; who.a.moodT = 6; g.cam.talk = { a: who.a, i: L.indexOf(cur), lines: L.map(x => x.l) }; }
  if (!cur) g.line = null; else g.line.t = S.t - cur.at;
  for (const r of recs) {
    const { a, s, f, fig } = r, ln = g.line, speaking = ln && ln.a === a && !ln.inner;
    for (const [k, e] of (f.script || []).entries()) if (!warm && S.t >= e.t && !r.done.has(k)) {
      r.done.add(k);
      if (e.s) { Object.assign(f.s ||= {}, e.s); Object.assign(s, e.s); if ('pose' in e.s) a.pose = e.s.pose; if ('touch' in e.s) a.touch = e.s.touch; if ('mood' in e.s) a.mood = a.baseMood = e.s.mood; }
      if (e.act) fig.act(e.act, e.o || {});
      if (e.move !== undefined) f.move = e.move;
      if (e.turn !== undefined) f.turn = e.turn;
    }
    if (f.act && !warm && !r.acted && S.t >= (f.actAt ?? 0.2)) { r.acted = true; fig.act(f.act, f.actOpts || {}); }
    if (f.turn !== undefined) { const d = Math.atan2(Math.sin(f.turn - a.yaw), Math.cos(f.turn - a.yaw)); a.yaw += Math.max(-5 * dt, Math.min(5 * dt, d)); }
    const sp = !warm && f.move ? f.move : 0; a.speed = s.speed = sp || f.s?.speed || 0;
    if (sp) { a.p[0] += Math.sin(a.yaw) * sp * dt; a.p[2] += Math.cos(a.yaw) * sp * dt; }
    if (g.world) a.p[1] = g.world.floor(a.p[0], a.p[2], a.p[1], 0.45);
    fig.root.position.set(...a.p); fig.root.rotation.y = a.yaw;
    if (a.moodT > 0 && (a.moodT -= dt) <= 0) a.mood = a.baseMood;
    let pose = a.pose;
    if (!pose && speaking && a.speed < 0.2 && !a.asleep) pose = a.alien ? 'talk' : TALK[a.mood] || (hash(ln.l.id) % 2 ? 'talk' : 'talk2');
    else if (pose === 'sit' && speaking) pose = 'sitTalk';
    s.pose = pose; s.mood = a.mood; s.moodK = f.s?.moodK ?? 1; s.gait = s.speed ? f.s?.gait || 'walk' : null;
    const o = g.partner(a);
    s.look = f.s?.look !== undefined ? f.s.look : o ? o.face() : S.spec.look !== undefined ? S.spec.look : [a.p[0] + 0.5, a.h * 0.92, a.p[2] + 2];
    s.talk = speaking ? 1 : 0; s.lips = speaking ? lipsAt(cur.env, ln.t, r.lips ||= {}) : null;
    if (ln) Object.assign(r.sp, { key: ln.l.key, id: ln.l.id, ch: cur.ch, text: ln.l.text, mood: ln.l.mood, dir: ln.l.dir, fx: ln.l.fx, t: ln.t, dur: ln.dur, voiced: true, over: false, inner: ln.inner, a: ln.a, fig: who.fig, next: L[L.indexOf(cur) + 1]?.l || null });
    s.line = ln && ln.a === a ? r.sp : null; s.heard = ln && ln.a !== a && !ln.inner ? r.sp : null;
    s.touch = a.touch; s.actor = a; s.game = g; s.cine = true; s.subject = r === recs[S.spec.on || 0];
    perform.drive(dt, s, r.info);
    fig.update(dt, s);
  }
  perform.update(dt, g, S.stage);
}

function frame(w, h, on) {
  const sp = S.spec, r = S.recs[on ?? sp.on ?? 0], f = r.fig, view = sp.view || (S.L.length ? 'face' : 'body'), z = sp.zoom || 1;
  const ang = (sp.ang ?? (view === 'face' || view === 'mouth' ? 0.2 : 0.5)) + (sp.abs ? 0 : r.a.yaw);
  let c, d;
  if (view === 'face' || view === 'mouth' || view === 'bust') {
    const p = f.bone(view === 'mouth' ? 'mouth' : 'head'); if (view === 'face') p.y -= 0.03; if (view === 'bust') p.y -= 0.22;
    c = S.cam && !sp.track ? S.cam.lerp(p, 0.04) : (S.cam = p.clone()); d = { face: 0.62, mouth: 0.3, bust: 1.5 }[view] * z;
  } else if (view === 'mid') { c = f.bone('hips'); c.y += 0.3; d = 2.6 * z; }
  else if (view === 'hand' || view === 'handL') { c = f.bone(view === 'hand' ? 'handR' : 'handL'); d = 1.0 * z; }
  else if (view === 'feet') { c = f.root.position.clone(); c.y += 0.25; d = 2.2 * z; }
  else {
    c = f.root.position.clone(); if (S.recs.length > 1 && !sp.solo && !sp.each) { c.set(0, 0, 0); for (const q of S.recs) c.add(q.fig.root.position); c.divideScalar(S.recs.length); }
    c.y += sp.cy ?? Math.max(f.height, 1.5) * 0.5; d = Math.max(f.height, 1.5) * 2.3 * z;
  }
  if (sp.c) c = new THREE.Vector3(...sp.c);
  camera.aspect = w / h; camera.fov = sp.fov || 30;
  camera.position.set(c.x + Math.sin(ang) * d, c.y + d * (sp.el ?? 0.06), c.z + Math.cos(ang) * d); camera.lookAt(c); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  key.target.position.copy(f.root.position); key.position.copy(f.root.position).add(new THREE.Vector3(-2.2, 4, 3));
}

function draw(w, h, on) { if (cv.width !== w || cv.height !== h) renderer.setSize(w, h, false); frame(w, h, on); renderer.render(scene, camera); }
function label(t, x, y) { g2.font = '13px sans-serif'; const w = g2.measureText(t).width; g2.fillStyle = 'rgba(0,0,0,.6)'; g2.fillRect(x, y, w + 8, 17); g2.fillStyle = '#fff'; g2.fillText(t, x + 4, y + 13); }

// A sheet of frames. times: seconds into the scene, or n evenly spaced.
async function strip(spec, o = {}) {
  const info = await setup(spec), w = o.w || 240, h = o.h || 240;
  if (spec.each) { // one tile per figure
    const n = S.recs.length, cols = spec.cols || Math.min(n, 8); out.width = w * cols; out.height = h * Math.ceil(n / cols);
    while (S.t < (spec.at ?? 0.5)) step(1 / 30);
    S.recs.forEach((r, i) => {
      S.recs.forEach((q, j) => { q.fig.root.visible = i === j; }); draw(w, h, i);
      const x = (i % cols) * w, y = Math.floor(i / cols) * h; g2.drawImage(cv, x, y); label(spec.labels?.[i] || r.fig.cur?.name || '', x, y);
    });
    return { img: out.toDataURL('image/jpeg', 0.9), info };
  }
  let times = o.times || spec.times;
  if (!times) { const n = o.n || spec.n || 8, a = spec.from ?? 0, b = spec.to ?? S.end; times = Array.from({ length: n }, (_, i) => a + (b - a) * (n > 1 ? i / (n - 1) : 0)); }
  const cols = o.cols || spec.cols || Math.min(times.length, 8), rows = Math.ceil(times.length / cols);
  out.width = w * cols; out.height = h * rows; g2.fillStyle = '#000'; g2.fillRect(0, 0, out.width, out.height);
  frame(w, h);
  for (const [i, t] of times.entries()) {
    while (S.t < t - 1e-4) step(Math.min(1 / 30, t - S.t));
    const f = S.recs[spec.on || 0].fig;
    if (spec.shapes) { const O = new Float32Array(f.kit.shapes.length); for (const [k, v] of Object.entries(spec.shapes[i] || {})) if (f.kit.S[k] != null) O[f.kit.S[k]] = v; f.showFace(O); }
    draw(w, h);
    const x = (i % cols) * w, y = Math.floor(i / cols) * h; g2.drawImage(cv, x, y);
    label(spec.labels?.[i] ?? `${spec.name ? spec.name + ' ' : ''}${t.toFixed(2)}`, x, y);
  }
  return { img: out.toDataURL('image/jpeg', 0.9), info };
}

// Frames for a clip, handed back in batches.
let clip = null;
async function begin(spec, o = {}) { const info = await setup(spec); clip = { w: o.w || 480, h: o.h || 480, fps: o.fps || 25 }; out.width = clip.w; out.height = clip.h; frame(clip.w, clip.h); return info; }
function more(n) {
  const res = [];
  for (let i = 0; i < n && S.t < S.end; i++) {
    step(1 / clip.fps); draw(clip.w, clip.h); g2.drawImage(cv, 0, 0);
    const ln = S.g.line; if (ln) label(`${ln.l.who} · ${ln.l.mood} · ${ln.l.dir}`.slice(0, 70), 0, clip.h - 17); else if (S.spec.name) label(S.spec.name, 0, 0);
    res.push(out.toDataURL('image/jpeg', 0.88));
  }
  return res;
}

window.studio = { setup, step, draw, strip, begin, more, clear, cast, perform, R, get S() { return S; } };

if (!Q.has('shot')) {
  const spec = { id: Q.get('id') || undefined, view: Q.get('view') || undefined, s: { pose: Q.get('pose'), mood: Q.get('mood') || 'calm' }, act: Q.get('act'), lines: Q.has('line') ? [[Q.get('line')]] : [] };
  if (!spec.lines.length) spec.dur = 6;
  const ui = document.getElementById('ui'), inp = document.createElement('input'), go = document.createElement('button'); inp.value = Q.get('line') || 'limbo/warning.1'; inp.size = 24; go.textContent = 'Speak'; ui.append(inp, go);
  let ac = null, token = 0;
  const play = async () => {
    const my = ++token; await setup(spec); out.width = out.height = 640;
    if (ac && S.L[0]) { const src = ac.createBufferSource(); src.buffer = S.L[0].buf; src.connect(ac.destination); src.start(ac.currentTime + S.L[0].at); }
    let last = performance.now();
    const tick = now => { if (my !== token) return; step(Math.min(0.05, (now - last) / 1000)); last = now; draw(640, 640); g2.drawImage(cv, 0, 0); if (S.t < S.end) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  };
  go.onclick = () => { ac ||= new AudioContext(); spec.lines = [[inp.value]]; spec.dur = 0; spec.id = undefined; play(); };
  play();
}
