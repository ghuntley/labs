// Reads motion capture (BVH, FBX, glTF) into world-space joint tracks at 30 fps.
// Sources are cached under $S2_MOCAP (default /tmp/src). FBX and glTF need `npm i --prefix /tmp/pw three@0.188.0`.
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import * as THREE from '../../../../games/shrek-2/vendor/three.module.min.js';

export const SRC = process.env.S2_MOCAP || '/tmp/src';
export const FPS = 30;
const THREE_DIR = process.env.S2_THREE || '/tmp/pw/node_modules/three';

// ---------------------------------------------------------------- fetching
const RB = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/0943055db6ec570bcef9f2c8b41c9e5467c808f9/Assets/Animations/';
const CMU = 'https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/';
const curl = (url, out) => { mkdirSync(dirname(out), { recursive: true }); execFileSync('curl', ['-sfL', '--retry', '3', '-m', '300', '-o', out, url]); };

let s100idx = null;
function s100Index() {
  if (s100idx) return s100idx;
  const f = join(SRC, 's100/index.json');
  if (!existsSync(f)) {
    const page = join(SRC, 's100/page.html'); curl('https://www.ianxmason.com/100style/', page);
    const d = {}; for (const m of readFileSync(page, 'utf8').matchAll(/<a href="https:\/\/drive\.google\.com\/uc\?id=([^&"]+)&amp;export=download"[^>]*>([^<]+)<\/a>/g)) d[m[2].trim()] = m[1];
    writeFileSync(f, JSON.stringify(d));
  }
  return (s100idx = JSON.parse(readFileSync(f, 'utf8')));
}
export function s100File(name) {
  const f = join(SRC, 's100', name);
  if (!existsSync(f)) curl(`https://drive.usercontent.google.com/download?id=${s100Index()[name]}&export=download&confirm=t`, f);
  return f;
}
let cuts = null;
export function s100Cut(name) {
  if (!cuts) {
    const [h, ...rows] = readFileSync(s100File('Frame_Cuts.csv'), 'utf8').trim().split(/\r?\n/).map(r => r.split(','));
    cuts = {}; for (const r of rows) for (let i = 1; i < h.length; i += 2) if (r[i] !== 'N/A') cuts[`${r[0]}_${h[i].replace('_START', '')}`] = [+r[i] / 60, +r[i + 1] / 60];
  }
  return cuts[name];
}
function pathOf(src) {
  const [kind, name] = [src.slice(0, src.indexOf(':')), src.slice(src.indexOf(':') + 1)];
  let f;
  if (kind === 'cmu') { f = join(SRC, 'cmu', name + '.bvh'); if (!existsSync(f)) curl(`${CMU}${name.split('_')[0].padStart(3, '0')}/${name}.bvh`, f); }
  else if (kind === 's100') f = s100File(name + '.bvh');
  else if (kind === 'accad') {
    const set = name.split('_')[0]; f = join(SRC, 'accad', set, name + '.bvh');
    if (!existsSync(f)) { const z = join(SRC, 'accad', set + '.zip'); curl(`https://accad.osu.edu/sites/accad.osu.edu/files/${set}_bvh.zip`, z); execFileSync('unzip', ['-qoj', z, '-d', join(SRC, 'accad', set)]); }
  } else if (kind === 'rb') {
    f = join(SRC, 'rb', name + '.fbx');
    if (!existsSync(f)) {
      let ok = false;
      for (const d of ['static', 'xyz', 'xy']) { try { curl(`${RB}all_animations_max_motextr_${d}/${encodeURIComponent(name.replace(/finger_nail|stretch_arms$|social_loafing/, m => (m === 'stretch_arms' && !name.includes('table') ? m : m.replace('_', ' '))))}.max.fbx`, f); ok = true; break; } catch { /* next folder */ } }
      if (!ok) throw new Error('cannot fetch ' + src);
    }
  } else if (kind === 'ual') {
    const i = name[0]; f = join(SRC, `ual${i}.glb`);
    if (!existsSync(f)) curl(`https://cdn.jsdelivr.net/npm/metaverse-avatar@0.1.2/anims/UAL${i}_Standard.glb`, f);
  } else throw new Error('unknown source ' + src);
  return { kind, name, f };
}
export const list = kind => readdirSync(join(SRC, kind)).filter(n => /\.(bvh|fbx)$/.test(n)).map(n => `${kind}:${n.replace(/\.\w+$/, '')}`);

// ---------------------------------------------------------------- skeletons
// Canonical joints: hips spine chest neck head, and per side clav arm fore hand thigh shin foot toe.
export const JOINTS = ['hips', 'chest', 'neck', 'head', ...['L', 'R'].flatMap(s => ['clav', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe'].map(j => j + s))];
const sides = (fn) => Object.assign({}, fn('L', 'Left', 'l'), fn('R', 'Right', 'r'));
const MAPS = {
  cmu: { hips: 'Hips', chest: 'Spine1', neck: 'Neck', head: 'Head', ...sides((s, w) => ({ ['clav' + s]: w + 'Shoulder', ['arm' + s]: w + 'Arm', ['fore' + s]: w + 'ForeArm', ['hand' + s]: w + 'Hand', ['thigh' + s]: w + 'UpLeg', ['shin' + s]: w + 'Leg', ['foot' + s]: w + 'Foot', ['toe' + s]: w + 'ToeBase' })) },
  accad: { hips: 'Hips', chest: 'Spine1', neck: 'Neck', head: 'Head', ...sides((s, w) => ({ ['clav' + s]: w + 'Shoulder', ['arm' + s]: w + 'Arm', ['fore' + s]: w + 'ForeArm', ['hand' + s]: w + 'Hand', ['thigh' + s]: w + 'UpLeg', ['shin' + s]: w + 'Leg', ['foot' + s]: w + 'Foot', ['toe' + s]: w + 'ToeBase' })) },
  s100: { hips: 'Hips', chest: 'Chest4', neck: 'Neck', head: 'Head', ...sides((s, w) => ({ ['clav' + s]: w + 'Collar', ['arm' + s]: w + 'Shoulder', ['fore' + s]: w + 'Elbow', ['hand' + s]: w + 'Wrist', ['thigh' + s]: w + 'Hip', ['shin' + s]: w + 'Knee', ['foot' + s]: w + 'Ankle', ['toe' + s]: w + 'Toe' })) },
  rb: { hips: 'Bip01_Pelvis', chest: 'Bip01_Spine2', neck: 'Bip01_Neck', head: 'Bip01_Head', ...sides(s => ({ ['clav' + s]: `Bip01_${s}_Clavicle`, ['arm' + s]: `Bip01_${s}_UpperArm`, ['fore' + s]: `Bip01_${s}_Forearm`, ['hand' + s]: `Bip01_${s}_Hand`, ['thigh' + s]: `Bip01_${s}_Thigh`, ['shin' + s]: `Bip01_${s}_Calf`, ['foot' + s]: `Bip01_${s}_Foot`, ['toe' + s]: `Bip01_${s}_Toe0`,
    ['i1' + s]: `Bip01_${s}_Finger1`, ['i2' + s]: `Bip01_${s}_Finger11`, ['i3' + s]: `Bip01_${s}_Finger12`, ['m1' + s]: `Bip01_${s}_Finger2`, ['m2' + s]: `Bip01_${s}_Finger21`, ['m3' + s]: `Bip01_${s}_Finger22`, ['p1' + s]: `Bip01_${s}_Finger4` })) },
  ual: { hips: 'pelvis', chest: 'spine_03', neck: 'neck_01', head: 'Head', ...sides((s, w, l) => ({ ['clav' + s]: `clavicle_${l}`, ['arm' + s]: `upperarm_${l}`, ['fore' + s]: `lowerarm_${l}`, ['hand' + s]: `hand_${l}`, ['thigh' + s]: `thigh_${l}`, ['shin' + s]: `calf_${l}`, ['foot' + s]: `foot_${l}`, ['toe' + s]: `ball_${l}`,
    ['i1' + s]: `index_01_${l}`, ['i2' + s]: `index_02_${l}`, ['i3' + s]: `index_03_${l}`, ['m1' + s]: `middle_01_${l}`, ['m2' + s]: `middle_02_${l}`, ['m3' + s]: `middle_03_${l}`, ['p1' + s]: `pinky_01_${l}` })) },
};
// Metres per source unit.
const UNIT = { cmu: 0.056444, accad: 0.01, s100: 0.01, rb: 0.01, ual: 1 };

// A take: { n, fps, P: {joint: Float32Array n*3}, Q: {joint: Float32Array n*4} } in metres, Y up.
function blank(keys, n) { const t = { n, fps: FPS, P: {}, Q: {} }; for (const k of keys) { t.P[k] = new Float32Array(n * 3); t.Q[k] = new Float32Array(n * 4); } return t; }

function parseBvh(text) {
  const cut = text.indexOf('MOTION'), tok = text.slice(0, cut).split(/\s+/).filter(Boolean);
  const J = [], stack = []; let i = 0, ch = 0, end = false;
  while (i < tok.length) {
    const t = tok[i];
    if (t === 'ROOT' || t === 'JOINT') { J.push({ name: tok[i + 1], parent: stack.length ? stack.at(-1) : -1, off: [0, 0, 0], ch: [], at: ch }); stack.push(J.length - 1); end = false; i += 2; }
    else if (t === 'End') { end = true; i += 2; }
    else if (t === '}') { if (end) end = false; else stack.pop(); i++; }
    else if (t === 'OFFSET') { const o = [+tok[i + 1], +tok[i + 2], +tok[i + 3]]; if (end) J[stack.at(-1)].end = o; else J[stack.at(-1)].off = o; i += 4; }
    else if (t === 'CHANNELS') { const n = +tok[i + 1], j = J[stack.at(-1)]; j.ch = tok.slice(i + 2, i + 2 + n); j.at = ch; ch += n; i += 2 + n; }
    else i++;
  }
  const lines = text.slice(cut).split(/\r?\n|\r/).slice(1).filter(l => l.trim());
  const n = +lines[0].split(':')[1], dt = +lines[1].split(':')[1];
  return { J, n, dt, row: k => lines[k + 2].trim().split(/\s+/).map(Number) };
}
const AX = { X: new THREE.Vector3(1, 0, 0), Y: new THREE.Vector3(0, 1, 0), Z: new THREE.Vector3(0, 0, 1) };
function bvhPose(B, row) {
  const P = [], Q = [], q = new THREE.Quaternion();
  B.J.forEach((j, k) => {
    const l = new THREE.Quaternion(), p = new THREE.Vector3(...j.off);
    if (row) j.ch.forEach((c, m) => { const v = row[j.at + m]; if (c.endsWith('position')) p['xyz'['XYZ'.indexOf(c[0])]] = v; else l.multiply(q.setFromAxisAngle(AX[c[0]], (v * Math.PI) / 180)); });
    if (j.parent < 0) { P.push(p); Q.push(l); } else { P.push(p.applyQuaternion(Q[j.parent]).add(P[j.parent])); Q.push(l.premultiply(Q[j.parent])); }
  });
  return { P, Q };
}
function put(t, k, f, p, q, u) { t.P[k][f * 3] = p.x * u; t.P[k][f * 3 + 1] = p.y * u; t.P[k][f * 3 + 2] = p.z * u; q.toArray(t.Q[k], f * 4); }

// CMU subjects captured at 60 Hz although the files say 120.
const CMU60 = new Set([60, 61, 79, 80, 93, 103, 141, 143]);
function readBvh(kind, f, from, to) {
  const B = parseBvh(readFileSync(f, 'latin1'));
  if (kind === 'cmu' && CMU60.has(parseInt(f.split('/').pop()))) B.dt = 1 / 60;
  const map = MAPS[kind], idx = Object.fromEntries(B.J.map((j, i) => [j.name, i]));
  const grab = (t, i, pose) => { for (const k in map) put(t, k, i, pose.P[idx[map[k]]], pose.Q[idx[map[k]]], UNIT[kind]); };
  const skip = kind === 'cmu' ? 1 : 0, a = Math.max(skip, Math.round((from || 0) / B.dt)), b = Math.min(B.n - 1, to ? Math.round(to / B.dt) : B.n - 1);
  const n = Math.max(2, Math.floor(((b - a) * B.dt) * FPS) + 1), t = blank(Object.keys(map), n);
  for (let i = 0; i < n; i++) grab(t, i, bvhPose(B, B.row(Math.min(b, a + Math.round(i / FPS / B.dt)))));
  t.rest = blank(Object.keys(map), 1); grab(t.rest, 0, bvhPose(B, kind === 'cmu' ? B.row(0) : null));
  return t;
}

let T3 = null;
async function three() {
  if (T3) return T3;
  globalThis.self ||= globalThis; globalThis.window ||= globalThis;
  const T = await import(join(THREE_DIR, 'build/three.module.js'));
  const { FBXLoader } = await import(join(THREE_DIR, 'examples/jsm/loaders/FBXLoader.js'));
  const { GLTFLoader } = await import(join(THREE_DIR, 'examples/jsm/loaders/GLTFLoader.js'));
  return (T3 = { T, FBXLoader, GLTFLoader, glb: {} });
}
const ab = f => { const b = readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
async function readScene(kind, f, clipName, from, to) {
  const { T, FBXLoader, GLTFLoader, glb } = await three();
  let root, clips;
  if (kind === 'rb') { root = new FBXLoader().parse(ab(f), ''); clips = root.animations; }
  else { const g = (glb[f] ||= await new GLTFLoader().parseAsync(ab(f), '')); root = g.scene; clips = g.animations; }
  const map = MAPS[kind], nodes = {}; for (const k in map) { nodes[k] = root.getObjectByName(map[k]); if (!nodes[k]) throw new Error(`${f}: no ${map[k]}`); }
  const p = new T.Vector3(), q = new T.Quaternion();
  const sample = (clip, a, b) => {
    const mixer = new T.AnimationMixer(root), act = mixer.clipAction(clip); act.setLoop(T.LoopOnce); act.clampWhenFinished = true; act.play();
    const n = Math.max(1, Math.floor((b - a) * FPS + 1e-3) + 1), t = blank(Object.keys(map), n);
    for (let i = 0; i < n; i++) { mixer.setTime(Math.min(clip.duration, a + i / FPS)); root.updateMatrixWorld(true); for (const k in nodes) put(t, k, i, nodes[k].getWorldPosition(p), nodes[k].getWorldQuaternion(q), UNIT[kind]); }
    mixer.stopAllAction(); mixer.uncacheRoot(root); return t;
  };
  const clip = clipName ? clips.find(c => c.name === clipName) : clips[0];
  if (!clip) throw new Error(`${f}: no clip ${clipName}`);
  const t = sample(clip, from || 0, Math.min(clip.duration, to || clip.duration));
  if (kind === 'ual') t.rest = sample(clips.find(c => c.name === 'A_TPose'), 0, 0);
  return t;
}

// Raw take for 'kind:name', optionally only the span [from, to] seconds.
export async function raw(src, from, to) {
  const { kind, name, f } = pathOf(src);
  const t = kind === 'rb' ? await readScene(kind, f, null, from, to) : kind === 'ual' ? await readScene(kind, f, name.slice(2), from, to) : readBvh(kind, f, from, to);
  t.kind = kind; t.src = src; t.name = name;
  return t;
}
