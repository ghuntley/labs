// Crowds of textured, skinned people derived from the folk cast.
// crowd() returns at once; bodies and motion stream in and every crowd using one pack shares a draw call.
import * as THREE from '../../vendor/three.module.min.js';
import { CHARACTERS } from '../../core/ids.js';
import { TUNE } from '../runtime/tuning.js';
import { rng } from '../runtime/face.js';
import { PEOPLE } from '../recipes.js';
import { readCrowd } from './pack.js';
import { decodeMotion, sample, turn, solve, STRIDE, B } from './rig.js';
import { Batch } from './batch.js';
import { KINDS, PALETTES, FOLK, ACTS, PACKED, TOOLS, TENSE } from './kinds.js';
import { crewFor, JOBS } from './crews.js';
import { survey, facing, arrange, wrap } from './layout.js';

const C = TUNE.crowd, BASE = 'assets/folk/crowd/';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const mix32 = (a, b) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return h >>> 0; };
const hash01 = (a, b) => mix32(a, b) / 4294967296;
const strHash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const MOVING = { walk: 1, panic: 1, run: 1, runcheer: 1 };
const HIDE = new Uint8Array(32); HIDE[B.prop_r] = 1;
const MOOD_ID = { idle: 1, walk: 2, cheer: 3, gasp: 4, dance: 5, panic: 6, applaud: 7, bow: 8, run: 9, runcheer: 10 };

const colors = new Map();
const lin = hex => { let c = colors.get(hex); if (!c) { const k = new THREE.Color(hex); colors.set(hex, (c = [k.r, k.g, k.b])); } return c; };

// ------------------------------------------------------------------ what each body can do
function repertoire(M, hold, K, look) {
  const key = `${hold}|${K.pack}|${K.fine ? 1 : 0}${K.rough ? 1 : 0}${K.work ? 1 : 0}${K.still ? 1 : 0}|${look.acts || ''}`;
  M.rep ||= {}; if (M.rep[key]) return M.rep[key];
  const get = n => (hold ? M.clips[`${n}@${hold}`] : M.clips[n]);
  const table = name => {
    const out = []; let tot = 0;
    for (const [n, w] of ACTS[name] || []) { const c = get(n); if (c) { tot += w; out.push([c, tot]); } }
    return tot ? { list: out, tot } : null;
  };
  const any = (...names) => { for (const n of names) { const t = table(n); if (t) return t; } return null; };
  const R = {};
  if (TOOLS[hold] && M.clips[hold]) { const base = repertoire(M, null, K, look); return (M.rep[key] = { ...base, idle: { list: [[M.clips[hold], 1]], tot: 1 }, tool: M.clips[hold] }); }
  R.idle = (look.acts && any(look.acts)) || (K.work ? any('work') : K.still ? any('guard') : null) || any('idle');
  if (!R.idle) { const c = Object.values(M.clips).find(c => (hold ? c.name.endsWith('@' + hold) : !c.name.includes('@'))) || Object.values(M.clips)[0]; R.idle = { list: [[c, 1]], tot: 1 }; }
  const plain = !K.work && !K.still;
  R.chat = any('chat') || R.idle; R.listen = any('listen') || R.idle;
  R.back = (plain && !hold && any('back')) || R.idle; R.uneasy = (plain && any('uneasy')) || R.idle;
  R.walk = any('walk') || R.idle;
  R.run = any('run', 'panic') || R.walk;
  R.runcheer = any('runcheer') || R.run;
  R.panic = any('panic') || R.run;
  R.cheer = (K.fine ? any('cheerFine') : K.rough || K.still ? any('cheerRough') : null) || any('cheer') || R.idle;
  R.cheerFar = (plain && !K.rough && any('cheerFar')) || R.cheer;
  R.gasp = any('gasp') || R.idle;
  R.dance = any('dance') || R.cheer;
  R.applaud = any('applaud') || R.cheer;
  R.bow = any('bow') || R.idle;
  return (M.rep[key] = R);
}
const choose = (T, u) => { const x = u * T.tot; for (const [c, w] of T.list) if (x < w) return c; return T.list[T.list.length - 1][0]; };

// ------------------------------------------------------------------ contact shadows
function blobs(max) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage), S = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('bA', A); g.setAttribute('bS', S); g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ uniforms: { uK: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.MultiplyBlending, premultipliedAlpha: true,
    vertexShader: `attribute vec4 bA; attribute vec2 bS; varying vec3 vB;
      void main(){ vB = vec3(position.xy, bS.x); vec4 mv = viewMatrix * vec4(bA.x + position.x * bA.w, bA.y, bA.z + position.y * bA.w, 1.); mv.xyz *= .996; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uK; varying vec3 vB;
      void main(){ float r = length(vB.xy); float a = 1. - smoothstep(.05, 1., r); a = a * a * (3. - 2. * a); gl_FragColor = vec4(mix(vec3(1.), vec3(.1, .08, .08), a * vB.z * uK), 1.); }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = -5; mesh.name = 'crowd_contacts'; mesh.userData.gfx = 'crowd'; mesh.visible = false; mesh.raycast = () => {};
  return { mesh, n: 0, max,
    add(x, y, z, r, a) { if (this.n >= max) return; const i = this.n++; A.array[i * 4] = x; A.array[i * 4 + 1] = y; A.array[i * 4 + 2] = z; A.array[i * 4 + 3] = r; S.array[i * 2] = a; },
    end(k) { g.instanceCount = this.n; mesh.visible = this.n > 0; mat.uniforms.uK.value = k; if (this.n) { A.clearUpdateRanges(); A.addUpdateRange(0, this.n * 4); A.needsUpdate = true; S.clearUpdateRanges(); S.addUpdateRange(0, this.n * 2); S.needsUpdate = true; } this.n = 0; },
    dispose() { mesh.removeFromParent(); g.dispose(); mat.dispose(); } };
}

const attached = (o, scene) => { while (o.parent) { if (!o.visible) return false; o = o.parent; } return o === scene; };

export function canCrowd(R, kind) { return !!(R?.assets?.buffer && R.scene && R.camera && (R.q?.level ?? 3) >= C.minLevel && KINDS[kind]); }

// fallback(n, o) makes the procedural crowd when assets fail.
export function createPeople(R, { moodName, fallback, common }) {
  const packs = new Map(), live = new Set(), pending = new Set();
  let motion = null, sets = null, shadow = null, off = null, epoch = 0, frame = 0;
  const track = p => { pending.add(p); p.catch(() => {}).finally(() => pending.delete(p)); return p; };
  const level = () => clamp(R.q?.level ?? 3, 0, 4);
  const pose = new Float32Array(STRIDE), pose2 = new Float32Array(STRIDE);
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere(), camPos = new THREE.Vector3(), camDir = new THREE.Vector3();

  function loadMotion() {
    return (motion ||= track(R.assets.buffer(BASE + 'motion.bin').then(readCrowd).then(m => { sets = {}; for (const k in m.sets) sets[k] = decodeMotion(m.sets[k], m.data.tracks); return sets; })));
  }
  function loadPack(name) {
    let e = packs.get(name);
    if (!e) {
      e = { used: epoch, batch: null }; const aniso = level() >= 3 ? 8 : 2;
      const fine = !!common && level() >= C.fineLevel;
      e.p = track(Promise.all([R.assets.buffer(BASE + name + '.bin').then(readCrowd), R.assets.texture(BASE + name + '_c.webp', { srgb: true, flipY: false, aniso }), R.assets.texture(BASE + name + '_m.webp', { srgb: false, flipY: false, aniso: 2 }), loadMotion(), fine ? common() : null])
        .then(([pack, c, m]) => (e.batch = new Batch(R, pack, c, m, C.caps[Math.max(1, level())], C.shadowMax[Math.max(1, level())], fine))));
      e.p.catch(err => { console.warn('folk crowd ' + name, err); e.failed = true; });
      packs.set(name, e);
    }
    e.used = epoch; return e;
  }
  function hook() {
    if (off) return;
    let failed = false;
    off = R.onBeforeRender ? R.onBeforeRender(f => { if (failed) return; try { draw(f); } catch (e) { failed = true; console.error('folk crowd', e); for (const p of packs.values()) p.batch?.hide(); } }) : () => {};
    shadow ||= blobs(1400); R.scene.add(shadow.mesh);
  }

  // ---------------------------------------------------------------- one frame of drawing
  const lists = new Map();
  function draw(f) {
    frame++;
    const cam = R.camera, L = Math.max(1, level());
    cam.updateMatrixWorld(); pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
    camPos.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(camDir);
    const zoom = 1 / (2 * Math.tan((cam.fov || 50) * Math.PI / 360));
    const shadows = L >= TUNE.crowdShadowLevel && (R.q?.shadows ?? 1) > 0;
    for (const l of lists.values()) l.length = 0;
    for (const c of live) {
      const st = c._st; if (!st.batch || !attached(c.object, R.scene)) continue;
      if (!st.laid) { if (st.g && (R.capture || (st.wait = (st.wait || 0) + 1) < 30)) continue; st.layout(); st.step(0); }
      st.frame(cam);
      let l = lists.get(st.batch); if (!l) lists.set(st.batch, (l = []));
      const X = st.xf, sight = st.sight;
      for (const M of st.members) {
        if (M.off || M.gone || !M.batch) continue;
        const wx = X.x + X.c * M.x + X.s * M.z, wz = X.z - X.s * M.x + X.c * M.z, wy = X.y + M.y;
        M.wx = wx; M.wy = wy; M.wz = wz;
        const dx = wx - camPos.x, dy = wy + M.h * 0.5 - camPos.y, dz = wz - camPos.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > C.farM[L]) continue;
        sph.center.set(wx, wy + M.h * 0.55, wz); sph.radius = M.h * 0.75 + (M.hold === 'pole' || M.hold === 'parasol' || M.hold === 'ladle' || M.hold === 'flag' ? 0.8 : 0);
        let vis = frustum.intersectsSphere(sph);
        if (vis && !st.exact) {
          // keep the lens and the line to the subject clear
          const hd = Math.hypot(dx, dz);
          if (hd < C.lensClearM && camPos.y < wy + M.h + 0.3 && camPos.y > wy - 0.5) vis = false;
          else if (sight) {
            const t = ((wx - camPos.x) * sight.x + (wz - camPos.z) * sight.z) / sight.len;
            if (t > 0 && t < sight.len - 0.6) {
              const px = camPos.x + sight.x / sight.len * t - wx, pz = camPos.z + sight.z / sight.len * t - wz, py = camPos.y + sight.y * (t / sight.len);
              const rr = C.sightClearM + 0.25 + t * 0.03;
              if (px * px + pz * pz < rr * rr && py < wy + M.h + 0.1 && py > wy - 0.2) vis = false;
            }
          }
          if (!vis) continue;
        }
        const cast = shadows && d < C.shadowM[L] && (vis || (dx * camDir.x + dz * camDir.z) > -6);
        if (!vis && !cast) continue;
        const frac = M.h / Math.max(d, 0.1) * zoom;
        // a little hysteresis keeps members from flickering between levels
        const hy = M.lvl === 0 ? 0.9 : 1.05, hy1 = M.lvl <= 1 ? 0.9 : 1.05;
        M.want = st.lod ?? (!vis ? 2 : frac > C.lod0Frac[L] * hy ? 0 : frac > C.lod1Frac[L] * hy1 ? 1 : 2);
        M.d = d; M.frac = frac; M.vis = vis; M.cast = cast; M.st = st;
        l.push(M);
      }
    }
    for (const [b, l] of lists) {
      if (!l.length) { b.hide(); continue; }
      l.sort((p, q) => p.d - q.d);
      let casters = 0;
      for (const M of l) {
        if (M.cast && ++casters > C.shadowMax[L]) M.cast = false;
        if (!M.vis && !M.cast) continue;
        const slow = M.frac < C.slowPoseFrac && !R.capture && M.posed && frame - M.posed < 3 && (frame + M.row) % 3;
        if (!slow) { M.st.pose(M, b); M.posed = frame; }
        if (M.vis && M.d < C.contactM[L]) {
          const fade = clamp((C.contactM[L] - M.d) / 10, 0, 1), lift = clamp(M.lift || 0, 0, 0.5);
          shadow.add(M.sx, M.wy + 0.03, M.sz, M.h * (M.wide ? 0.42 : 0.34), C.contact * fade * (1 - lift));
        }
      }
      b.draw(l.filter(M => M.vis || M.cast));
    }
    const k = R.look?.contact ?? 1; shadow?.end(k * (R.q?.shadows ? 0.85 : 1));
  }

  // ---------------------------------------------------------------- a crowd
  function create(n, o = {}) {
    n = Math.max(0, Math.min(2000, Math.floor(+n || 0)));
    const kind = KINDS[o.kind] ? o.kind : 'town', K = KINDS[kind], g = o.g || null, world = o.world || g?.world || null;
    const area = Array.isArray(o.area) && o.area.length >= 4 && o.area.every(Number.isFinite) ? [Math.min(o.area[0], o.area[2]), Math.min(o.area[1], o.area[3]), Math.max(o.area[0], o.area[2]), Math.max(o.area[1], o.area[3])] : [-5, -5, 5, 5];
    const y0 = +o.y || 0, L = Math.max(1, level());
    const seed = (o.seed ?? strHash(`${g?.chapter?.id || ''}/${o.stage || ''}/${kind}`)) + Math.floor(area[0] * 31 + area[1] * 17 + area[2] * 7 + n) | 0;
    const rand = rng(seed);
    const object = new THREE.Group(); object.name = 'crowd:' + kind;
    let face = null;
    if (typeof o.face === 'number' && Number.isFinite(o.face)) face = o.face;
    else if (o.face && typeof o.face === 'object') { const f = o.face, fx = f.x ?? f[0], fz = f.z ?? (f.length === 2 ? f[1] : f[2]); if (Number.isFinite(fx + fz)) face = [fx, fz]; }

    // how many really stand here
    const m2 = Math.max(0.01, (area[2] - area[0]) * (area[3] - area[1]));
    let mult = o.density ?? (g ? 1 + ((PACKED[g.chapter?.id] || 1) - 1) * C.density[L] : 1);
    let total = Math.round(n * mult);
    if (total > n) {
      let others = 0; for (const c of live) if (c._st.g === g) others += c._st.total;
      total = Math.max(n, Math.min(total, Math.floor(m2 * C.maxPerM2 * (K.gap < 0.7 ? 1 : 0.8)), C.maxTotal - others));
    }

    const mood0 = moodName(o.mood);
    const st = { g, K, kind, total, members: [], batch: null, laid: false, t: 0, mood: mood0, prev: mood0, moodT: -99, exact: !!o.exact, lod: o.lod,
      xf: { x: 0, y: 0, z: 0, c: 1, s: 0, yaw: 0 }, tense: false, shaken: false, carry: 0, carryV: 0, carryYaw: 0, carried: false, focus: null, sight: null, S: null, F: {}, near: [] };
    const alongX = area[2] - area[0] > area[3] - area[1];
    const speedK = K.h < 1.5 ? 0.72 : 1;
    // the first standing crew of workers on a stage also staffs its machinery
    let crew = null;
    if (K.work && g && n > 0 && mood0 === 'idle' && o.crew !== false && o.density === undefined && !o.exact && ![...live].some(c => c._st.g === g && c._st.crew)) {
      crew = crewFor(o.stage || g.stageId, world, area, y0, g.chapter?.id);
      if (crew) { const share = C.crewShare[L]; crew.posts = crew.posts.filter((p, i) => hash01(seed, i + 4000) < share); }
    }
    const base = total; if (crew) total += crew.posts.length;
    for (let i = 0; i < total; i++) {
      const s = mix32(seed, i + 1);
      st.members.push({ i, s, x: area[0] + rand() * (area[2] - area[0]), y: y0, z: area[1] + rand() * (area[3] - area[1]), yaw: 0, hx: 0, hy: y0, hz: 0, hyaw: 0,
        rate: 1 + (rand() - 0.5) * 2 * C.rateJitter, ph: rand(), v: 0.85 + rand() * 0.3, react: rand(), span: C.switchSec[0] + rand() * (C.switchSec[1] - C.switchSec[0]),
        dir: i % 2 ? 1 : -1, dist: rand() * 10, sp: 0, go: 0, turnT: 0, goal: 0, rank: 0, grp: -1, ly: 0, lp: 0, lw: 0, att: 0.55 + rand() * 0.45,
        off: false, placed: false, h: K.h, lvl: 3, posed: 0, delay: 0, mate: null, calm: false, swT: -99, was: null, post: crew && i >= base ? crew.posts[i - base] : null });
    }
    st.crew = crew;
    for (const M of st.members) { M.hx = M.x; M.hz = M.z; }

    const readXf = () => {
      object.updateWorldMatrix(true, false); const e = object.matrixWorld.elements, X = st.xf;
      const yaw = Math.atan2(e[8], e[10]); X.x = e[12]; X.y = e[13]; X.z = e[14]; X.yaw = yaw; X.c = Math.cos(yaw); X.s = Math.sin(yaw);
    };
    const toL = (p, out) => { const X = st.xf, dx = p[0] - X.x, dz = p[2] - X.z; out[0] = X.c * dx - X.s * dz; out[1] = p[1] - X.y; out[2] = X.s * dx + X.c * dz; return out; };

    // Who the crowd is watching.
    const cx = (area[0] + area[2]) / 2, cz = (area[1] + area[3]) / 2, half = Math.hypot(area[2] - area[0], area[3] - area[1]) / 2;
    const tmp = [0, 0, 0], rolled = [0, 0, 0, 0];
    // the ground the crowd covers now
    const span = () => { const W_ = st.roll; if (!W_) return area; for (let i = 0; i < 4; i++) rolled[i] = area[i]; const i = W_.ax ? 1 : 0; rolled[i] = W_.lo; rolled[i + 2] = W_.lo + W_.len; return rolled; };
    function findFocus() {
      if (o.look) { const f = o.look; return [f.x ?? f[0], f.y ?? f[1], f.z ?? f[2]]; }
      if (!g?.actors) return null;
      let best = null, bs = 0;
      const sub = g.cam?.subject, spk = g.line?.body;
      for (const a of g.actors.values()) {
        if (a.gone || (!a.visible && !a.mount)) continue;
        toL(a.pos, tmp);
        const A_ = span(), ex = Math.max(A_[0] - tmp[0], 0, tmp[0] - A_[2]), ez = Math.max(A_[1] - tmp[2], 0, tmp[2] - A_[3]), d = Math.hypot(ex, ez);
        if (d > C.lookRangeM * 1.5 || Math.abs(tmp[1] - y0) > 25) continue;
        const own = CHARACTERS[a.char]?.owner;
        let s = a === g.player ? 3 : own === 'cast' ? 2.2 : own === 'beasts' ? 1.2 : 0.4;
        if (a === spk) s += own === 'folk' ? 1.2 : 2.5; if (a === sub) s += 1.5;
        if (a.speed > 1) s += 0.6; if (a.move) s += 0.4;
        if (a === st.who) s += 0.8;
        if (d === 0 && a !== g.player) s *= 0.3; // someone standing among them
        s /= 1 + d / 25;
        if (s > bs) { bs = s; best = a; }
      }
      st.who = bs > 0.8 ? best : null;
      if (!st.who) return null;
      const e = st.who.visible ? st.who.eye : [st.who.pos[0], st.who.pos[1] + 1.8, st.who.pos[2]];
      return toL(e, [0, 0, 0]);
    }

    st.layout = () => {
      st.laid = true; readXf();
      const X = st.xf; st.carried = Math.hypot(X.x, X.z) > 0.01 || Math.abs(X.yaw) > 0.01;
      st.last = [X.x, X.z];
      st.S = survey(st.carried ? null : world, g, area, y0, { ...X }, { loose: st.carried });
      if (crew) for (const [x, z, r] of crew.avoid) st.S.blocks.push({ x, z, r });
      const placed = st.members.filter(M => M.placed);
      // a caller that rolls a strip of onlookers along a route by whole lengths of the area
      if (g && !o.exact && !st.carried && placed.length >= Math.min(n, 8) && placed.some(M => M.rolled && M.roll) && placed.every(M => M.rolled || M.roll === 0)) {
        const ax = alongX ? 0 : 2, len = alongX ? area[2] - area[0] : area[3] - area[1];
        const at = placed.map(M => (ax ? M.z : M.x));
        if (placed.every(M => Math.abs(M.roll / len - Math.round(M.roll / len)) < 0.02) && Math.max(...at) - Math.min(...at) <= len + 0.5) {
          st.roll = { ax, len, lo: Math.min(...at) - 0.25, at };
          for (const M of placed) { M.placed = false; if (ax) M.z = M.z0; else M.x = M.x0; }
        }
      }
      // a caller that scattered everyone at random inside the area gets the better arrangement
      const scattered = g && !o.exact && placed.length >= Math.min(n, 8) && placed.length >= n * 0.9 && placed.every(M => M.x >= area[0] - 0.01 && M.x <= area[2] + 0.01 && M.z >= area[1] - 0.01 && M.z <= area[3] + 0.01 && Math.abs(M.y - y0) < 0.01);
      if (scattered || st.roll) for (const M of placed) M.placed = false;
      st.scattered = !!scattered;
      st.focus = findFocus();
      st.F = facing(st.S, area, face, st.mood, st.focus, K);
      const free = st.members.filter(M => !M.placed && !M.post);
      if (placed.length && !scattered && !st.roll) for (const M of free) if (M.i >= n) M.off = true;
      const want = free.filter(M => !M.off);
      const spots = arrange(want.length, area, st.S, st.carried ? {} : st.F, { rand: rng(seed ^ 0x51ed), gap: K.gap, h: K.h, mood: st.carried ? 'panic' : st.mood, K });
      // shuffle so that looks and the caller's indices spread over the whole area
      const r2 = rng(seed ^ 0x77); for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(r2() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
      want.forEach((M, i) => {
        const p = spots[i];
        if (!p) { if (M.i < n && !st.S.ok) { M.hyaw = M.yaw = 0; return; } M.off = true; return; }
        [M.x, M.y, M.z, M.yaw, M.rank, M.grp] = p; M.hx = M.x; M.hy = M.y; M.hz = M.z; M.hyaw = M.yaw;
        if (st.mood === 'walk') M.dir = Math.cos(M.yaw - (alongX ? Math.PI / 2 : 0)) > 0 ? 1 : -1;
      });
      if (crew) {
        const taken = [];
        for (const M of st.members) {
          const p = M.post; if (!p) continue;
          const y = st.S.ok ? st.S.ground(p.x, p.z) : null;
          if (y === null || st.S.blocked(p.x, y, p.z, 0.25, K.h) || taken.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 0.6)) { M.off = true; continue; }
          taken.push(p); M.x = M.hx = p.x; M.y = M.hy = y; M.z = M.hz = p.z; M.yaw = M.hyaw = p.yaw; M.rank = -1;
          if (p.lane) { M.go = 1; M.lu = p.u; }
        }
      }
      if (st.roll) for (const M of st.members) if (!M.off) { M.home = st.roll.ax ? M.z : M.x; rollTo(M); }
      // neighbours to talk to
      const on = st.members.filter(M => !M.off);
      for (const M of on) {
        let best = null, bd = (K.gap * 2.6) ** 2, cnt = 0;
        for (const Q of on) { if (Q === M) continue; const d = (Q.x - M.x) ** 2 + (Q.z - M.z) ** 2; if (d < 2.2) cnt++; if (d < bd && (M.grp < 0 || Q.grp === M.grp)) { bd = d; best = Q; } }
        M.mate = best; M.crowdShade = clamp(cnt / 6, 0, 1);
        if (st.batch) st.batch.paint(M);
      }
      const knots = {}; for (const M of on) if (M.grp >= 0) (knots[M.grp] ||= []).push(M);
      for (const k in knots) knots[k].forEach((M, i, a) => { M.gi = i; M.gn = a.length; if (a.length < 2) M.grp = -1; });
      st.uneven = !!st.S.world && (!!st.S.world.terrain || on.some(M => Math.abs(M.y - y0) > 0.01));
      if (MOVING[st.mood]) for (const M of on) M.go = 1;
      st.shown = on.length;
      if (st.batch) arrangeLooks();
    };

    // Move a member to the copy of its spot inside the rolling window, clear of scenery there.
    function rollTo(M) {
      const W_ = st.roll, v = W_.lo + ((((M.home - W_.lo) % W_.len) + W_.len) % W_.len);
      let x = W_.ax ? M.hx0 ?? (M.hx0 = M.hx) : v, z = W_.ax ? v : M.hz0 ?? (M.hz0 = M.hz);
      M.gone = true;
      for (let k = 0; k < 6; k++) {
        const s = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.7, px = W_.ax ? x : x + s, pz = W_.ax ? z + s : z;
        const y = st.S.ground(px, pz);
        if (y !== null && !st.S.blocked(px, y, pz, 0.25, K.h)) { x = px; z = pz; M.y = M.hy = y; M.gone = false; break; }
      }
      M.x = M.hx = x; M.z = M.hz = z; M.yaw = M.hyaw; M.aside = false; M.posed = 0; M.swT = -99; M.snapCalm = true;
    }

    // Once both places and looks are known, children go to the front.
    // Only appearance moves between members, so the simulation stays the same whenever assets arrive.
    const LOOKF = ['parts', 'head', 'set', 'look', 'hold', 'rep', 'dyes', 'sy', 'sx_', 'h', 'wide', 'row', 'ni', 'batch', 'lvl', 'near', 'vbase'];
    function swapLooks(a, b) {
      for (const k of LOOKF) { const t = a[k]; a[k] = b[k]; b[k] = t; }
      for (const M of [a, b]) { st.batch.members[M.row] = M; if (M.near) M.near.who = M; M.posed = 0; st.batch.paint(M); }
      st.batch.sig = -1;
    }
    function arrangeLooks() {
      if (st.arranged || st.exact || o.lineup) return; st.arranged = true;
      const on = st.members.filter(M => !M.off && M.batch && !M.placed && !M.post);
      const front = on.filter(M => M.rank === 0 && !M.look.front);
      const kids = on.filter(M => M.look.front && M.rank > 0), room = Math.min(kids.length, Math.ceil(front.length / 5)), step = front.length / Math.max(1, room);
      kids.slice(0, room).forEach((M, i) => swapLooks(M, front[Math.floor(i * step)]));
    }

    // ------------------------------------------------------------ dressing
    function dress(batch) {
      const P = batch.pack, r = rng(seed ^ 0xa11ce);
      let looks = P.looks.map((l, i) => ({ ...l, i })).filter(l => (!l.k || l.k.includes(kind)) && sets[l.set]);
      if (o.only !== undefined) looks = looks.filter((l, i) => [].concat(o.only).includes(i));
      if (!looks.length) looks = P.looks.map((l, i) => ({ ...l, i })).filter(l => sets[l.set]);
      const all = looks;
      const walking = mood0 === 'walk' || mood0 === 'panic';
      const weight = l => (l.w ?? 1) * (walking ? l.walk ?? 1 : (l.stand ?? 1) * (l.walk > 1 && mood0 !== 'idle' ? 0.3 : 1));
      looks = looks.filter(l => weight(l) > 0 || o.only !== undefined);
      const tot = looks.reduce((s, l) => s + Math.max(weight(l), 1e-3), 0);
      // deal looks in proportion, shuffled, so small crowds stay mixed
      const deck = []; let acc = r();
      for (const l of looks) { acc += Math.max(weight(l), 1e-3) / tot * base; while (acc >= 1) { deck.push(l); acc -= 1; } }
      while (deck.length < base) deck.push(looks[Math.floor(r() * looks.length)]);
      for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
      const pick = a => a[Math.floor(r() * a.length)], turnOf = {};
      const next = (key, a) => { if (!a.length) return undefined; const k = (turnOf[key] ??= Math.floor(r() * 97)); turnOf[key]++; return a[k % a.length]; };
      if (batch.rows < batch.count + total) batch.growRows(batch.count + total + 32);
      const carriers = all.filter(l => l.walk > 1), hands = all.filter(l => !l.crew && !(l.walk > 1));
      const holding = name => { for (const l of all) for (const p of l.props) if (p >= 0 && P.parts[p].name === name) return [l, p]; return null; };
      st.members.forEach((M, i) => {
        if (batch.count >= 2000) { M.off = true; M.none = true; return; }
        let l = o.lineup ? looks[i % looks.length] : deck[i], prop, job = null;
        if (M.post) {
          job = JOBS[M.post.job]; const h = job.prop && holding(job.prop);
          if (h) [l, prop] = h; else if (job.carry && carriers.length) { l = pick(carriers); prop = pick(l.props); } else { l = pick(hands.length ? hands : looks); prop = -1; }
        } else prop = o.props === false ? -1 : pick(l.props) ?? -1;
        const S = sets[l.set];
        const head = next('h' + l.i, l.heads), wear = next('w' + l.i, l.wear) || [];
        if (o.prop) { const held = l.props.filter(p => p >= 0 && (o.prop === true || o.prop === 'all' || P.parts[p].name === o.prop)); prop = held.length ? held[i % held.length] : -1; }
        if (prop >= 0) { const h = P.parts[prop].hold; if (TOOLS[h] ? !S.clips[h] || walking : !Object.keys(S.clips).some(c => c.endsWith('@' + h))) prop = -1; }
        M.parts = [...l.body, ...(head !== undefined ? [head] : []), ...wear, ...(prop >= 0 ? [prop] : [])];
        M.head = head !== undefined ? P.parts[head] : null; M.set = S; M.look = l;
        M.hold = prop >= 0 ? P.parts[prop].hold : null;
        M.rep = repertoire(S, M.hold, K, job?.acts ? { acts: job.acts } : l);
        const refs = {}; for (const p of M.parts) Object.assign(refs, P.parts[p].refs || {});
        Object.assign(refs, P.parts[l.body[0]].refs || {});
        const folk = FOLK[l.folk] || PEOPLE[l.folk || K.folk] || PEOPLE.any, [skin, hair] = next('f' + (l.folk || K.folk), folk);
        const pals = PALETTES[l.pal || K.pal] || PALETTES.common, pc = l.pal === 'own' ? {} : next('p' + (l.pal || K.pal), pals);
        const dye = { skin, hair, a: '#8a3a3a', b: '#d8ccb0', c: '#4a5a7a', ...refs, ...pc, ...(l.dye || {}) };
        if (l.pal === 'own' && prop >= 0) Object.assign(dye, { ...pick(PALETTES.bright), ...refs, ...(l.dye || {}) });
        // cloth in a crowd is a little quieter and more varied than a hero's
        const tone = 0.86 + r() * 0.3, sat = C.saturation * (0.85 + r() * 0.3);
        const cloth = c => { const y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; return c.map(v => Math.max(0, (y + (v - y) * sat) * tone)); };
        M.dyes = [[1, 1, 1], lin(dye.skin), lin(dye.hair), ...['a', 'b', 'c'].map(k => cloth(lin(dye[k])))];
        const sz = (l.s || 1) * (K.still ? 1 + (r() - 0.5) * 0.03 : 1 + (r() - 0.5) * 2 * C.sizeJitter), gi = 1 + (r() - 0.5) * 2 * C.girthJitter;
        M.sy = sz; M.sx_ = sz * gi; M.h = S.height * sz; M.wide = l.set === 'woman' || l.set === 'stout';
        batch.add(M);
      });
      st.batch = batch;
      if (st.laid) arrangeLooks();
    }

    // ------------------------------------------------------------ motion
    // The clip a member plays in a mood at time t, and how long it has played.
    const pickA = { c: null, u: 0, age: 0 }, pickB = { c: null, u: 0, age: 0 }, pickC = { c: null, u: 0, age: 0 };
    function clipAt(M, mood, t, out, back = 0) {
      if (M.post) { if (MOVING[mood]) mood = 'idle'; if (M.post.lane && mood === 'idle') mood = 'walk'; }
      const act = mood;
      if (o.clip) { const c = M.set.clips[M.hold ? `${o.clip}@${M.hold}` : o.clip] || M.set.clips[o.clip]; if (c) { out.c = c; out.u = t / c.dur + (o.phase ?? M.ph); out.age = 99; return out; } }
      const id = MOOD_ID[mood] || 0;
      if (MOVING[mood]) {
        const c = choose(M.rep[act], hash01(M.s, id));
        out.c = c; out.age = 99; out.u = c.speed ? M.dist / (c.speed * c.dur * M.sy) : t / c.dur + M.ph; return out;
      }
      let T = M.rep[act], c;
      if (mood === 'idle' && !M.rep.tool) { if (st.tense) T = M.rep.uneasy; else if (M.rank >= 2) T = M.rep.back; }
      if (mood === 'cheer' && M.calm) T = M.rep.cheerFar;
      if (mood === 'idle' && M.grp >= 0 && !K.work && !st.tense) {
        // one speaks at a time in each knot
        const gt = t + M.grp * 3.1, now = Math.floor(gt / 5), ge = now - back;
        T = mix32(M.grp, ge) % M.gn === M.gi ? M.rep.chat : M.rep.listen;
        c = choose(T, hash01(M.s, ge)); out.age = gt - now * 5;
      } else {
        const span = mood === 'gasp' || mood === 'bow' ? 1e6 : mood === 'dance' ? M.span * 0.8 : M.span;
        const tt = t + M.ph * 50, now = Math.floor(tt / span);
        c = choose(T, hash01(M.s ^ (id * 7919), now - back)); out.age = tt - now * span;
      }
      out.c = c;
      // dancers keep one beat, loosely
      out.u = mood === 'dance' ? t / c.dur + (M.ph - 0.5) * 0.06 : t * M.rate / c.dur + M.ph;
      return out;
    }
    function evalMood(M, mood, t, out, w) {
      const a = clipAt(M, mood, t, pickA);
      const dst = w >= 1 ? out : pose2;
      if (a.age < C.switchBlendSec) {
        const b = clipAt(M, mood, t, pickB, 1);
        if (b.c !== a.c) { sample(M.set, b.c, b.u, dst); sample(M.set, a.c, a.u, dst, ease(a.age / C.switchBlendSec)); }
        else sample(M.set, a.c, a.u, dst);
      } else sample(M.set, a.c, a.u, dst);
      if (w < 1) blend(out, dst, w);
      return a.c;
    }
    function blend(A, Bp, w) {
      for (let k = 0; k < 4; k++) A[k] += (Bp[k] - A[k]) * w;
      for (let k = 4; k < STRIDE; k += 4) {
        const sg = A[k] * Bp[k] + A[k + 1] * Bp[k + 1] + A[k + 2] * Bp[k + 2] + A[k + 3] * Bp[k + 3] < 0 ? -1 : 1;
        let x = A[k] + (Bp[k] * sg - A[k]) * w, y = A[k + 1] + (Bp[k + 1] * sg - A[k + 1]) * w, z = A[k + 2] + (Bp[k + 2] * sg - A[k + 2]) * w, q = A[k + 3] + (Bp[k + 3] * sg - A[k + 3]) * w;
        const l = 1 / (Math.sqrt(x * x + y * y + z * z + q * q) || 1); A[k] = x * l; A[k + 1] = y * l; A[k + 2] = z * l; A[k + 3] = q * l;
      }
    }
    const blendOf = m => (m === 'gasp' ? C.gaspBlendSec : m === 'bow' ? C.blendSec * 1.8 : C.blendSec);

    st.pose = (M, b) => {
      const t = st.t, since = t - st.moodT - M.delay, bl = blendOf(st.mood);
      let clip;
      const sw = t - M.swT;
      if (since >= bl || st.prev === st.mood) {
        if (sw < C.switchBlendSec && M.was) {
          // excitement or wariness changed a moment ago
          const keep = [M.calm, st.tense]; [M.calm, st.tense] = M.was; evalMood(M, st.mood, t, pose, 1); [M.calm, st.tense] = keep;
          clip = evalMood(M, st.mood, t, pose, ease(sw / C.switchBlendSec));
        } else clip = evalMood(M, st.mood, t, pose, 1);
      }
      else if (since <= 0) clip = evalMood(M, st.prev, t, pose, 1);
      else { evalMood(M, st.prev, t, pose, 1); clip = evalMood(M, st.mood, t, pose, ease(since / bl)); }
      if (st.carry > 0.02 && !MOVING[st.mood]) {
        const c = clipAt(M, st.carryV < 2.2 ? 'walk' : st.mood === 'cheer' ? 'runcheer' : 'run', t, pickC);
        sample(M.set, c.c, c.u, pose, ease(st.carry)); if (st.carry > 0.5) clip = c.c;
      }
      // attention
      const lw = M.lw * (clip.look ?? 1);
      if (lw > 0.01) {
        const y = M.ly * lw, p = M.lp * lw;
        turn(pose, B.upperchest, y * 0.2, 0); turn(pose, B.neck, y * 0.35, p * 0.4); turn(pose, B.head, y * 0.45, p * 0.6);
      }
      const X = st.xf, yaw = M.yaw + X.yaw, px = M.wx, pz = M.wz;
      const WP = solve(M.set, pose, b.data, b.at(M), px, M.wy, pz, yaw, M.sx_, M.sy, M.rep.tool && clip !== M.rep.tool ? HIDE : null);
      const hx = WP[0] * M.sx_, hz = WP[2] * M.sx_, c = Math.cos(yaw), s = Math.sin(yaw);
      M.sx = px + c * hx + s * hz; M.sz = pz - s * hx + c * hz;
      M.lift = Math.max(0, Math.min(WP[B.foot_l * 3 + 1], WP[B.foot_r * 3 + 1]) - M.set.rest[B.foot_l * 3 + 1]) * 2;
      let blink = 0;
      if (M.lvl === 0 || M.want === 0) { const per = 3 + M.ph * 3, q = (t + M.ph * 17) % per; blink = q < 0.16 ? Math.sin(q / 0.16 * Math.PI) : 0; }
      b.face(M, clamp(pose[3] * 1.25, 0, 1), blink, M.wy);
    };

    // ------------------------------------------------------------ behaviour
    const Q = [0, 0, 0];
    function step(dt) {
      st.t += dt; readXf();
      const X = st.xf;
      // carried along by a parent
      if (dt > 0) {
        const dx = X.x - st.last[0], dz = X.z - st.last[1], v = Math.hypot(dx, dz) / dt;
        const on = v > C.carryMps && v < 60;
        if (on) { st.carryV += (v - st.carryV) * Math.min(1, dt * 4); st.carryYaw = wrap(Math.atan2(dx, dz) - X.yaw); if (!st.carried) { st.carried = true; st.S = survey(null, null, area, y0, { ...X }, { loose: true }); } }
        st.carry += ((on ? 1 : 0) - st.carry) * Math.min(1, dt * 5); if (st.carry < 0.01) st.carry = 0;
        st.last[0] = X.x; st.last[1] = X.z;
      }
      st.ft = (st.ft || 0) - dt;
      if (st.ft <= 0 || !st.seen) {
        st.ft = 0.25; const f = findFocus(); st.goal = f;
        // actors close enough to bump into
        st.near.length = 0;
        if (g?.actors && !st.carried) for (const a of g.actors.values()) {
          if (!a.visible || a.gone || a.mount) continue; toL(a.pos, tmp);
          const A_ = span();
          if (Math.abs(tmp[1] - y0) > 2.5 || (!st.roll && Math.hypot(tmp[0] - cx, tmp[2] - cz) > half + 4)) continue;
          if (tmp[0] < A_[0] - 3 || tmp[0] > A_[2] + 3 || tmp[2] < A_[1] - 3 || tmp[2] > A_[3] + 3) continue;
          st.near.push(a);
        }
      }
      if (st.who && !st.who.gone && !o.look) { const a = st.who; st.focus = toL(a.visible ? a.eye : [a.pos[0], a.pos[1] + 1.8, a.pos[2]], st.focus || [0, 0, 0]); }
      else st.focus = st.goal;
      const snap = !st.seen; st.seen = true;
      const wasTense = st.tense;
      st.tense = o.tense ?? (!!g && !K.work && !K.still && (TENSE.test(g.musicId || '') || st.shaken));
      // along a parade route, those far from the procession save their breath
      const route = !!g && !st.carried && Math.max(area[2] - area[0], area[3] - area[1]) > C.routeM && !!st.focus;
      const mood = st.mood, walk = mood === 'walk', run = mood === 'panic';
      if (st.roll) for (const M of st.members) { if (M.off || M.home === undefined) continue; const v = st.roll.ax ? M.hz : M.hx; if (v < st.roll.lo - 1.5 || v > st.roll.lo + st.roll.len + 1.5) rollTo(M); }
      const near = st.near.map(a => { toL(a.pos, tmp); return [tmp[0], tmp[2], (a.radius || 0.3) + C.avoidM * (a === g.player ? 1.3 : 1)]; });
      const watch = mood === 'walk' ? 0.5 : mood === 'panic' || mood === 'bow' ? 0 : mood === 'dance' ? 0.3 : K.work && mood === 'idle' ? 0.25 : mood === 'idle' ? 0.8 : 1;
      const kl = snap ? 1 : 1 - Math.exp(-C.lookRate * dt), kt = 1 - Math.exp(-C.turnRate * dt), kb = snap ? 1 : 1 - Math.exp(-C.bodyTurnRate * dt), ka = 1 - Math.exp(-C.avoidRate * dt);
      const lo = alongX ? area[0] : area[1], hi = alongX ? area[2] : area[3];
      for (const M of st.members) {
        if (M.off) continue;
        let calm = false;
        if (route && mood === 'cheer') { const d = Math.hypot(st.focus[0] - M.x, st.focus[2] - M.z) + M.ph * 8; calm = d > C.rouseM + (M.calm ? 0 : 4); }
        if (calm !== M.calm || wasTense !== st.tense) { if (!snap && !M.snapCalm && (calm !== M.calm || mood === 'idle')) { M.was = [M.calm, wasTense]; M.swT = st.t + M.react * 0.5; } M.calm = calm; }
        M.snapCalm = false;
        const active = st.t - st.moodT >= M.delay ? mood : st.prev;
        const mv = active === 'walk' ? 1 : active === 'panic' ? 2 : 0;
        if (M.post?.lane && (active === 'idle' || MOVING[active])) {
          // porters shuttle along their own lane
          const [x0, z0, x1, z1] = M.post.lane, len = Math.hypot(x1 - x0, z1 - z0), goal = Math.atan2(x1 - x0, z1 - z0) + (M.dir < 0 ? Math.PI : 0);
          const da = wrap(goal - M.yaw); M.yaw = wrap(M.yaw + da * (snap ? 1 : kt));
          const d = C.walkMps * speedK * M.v * clamp(1.2 - Math.abs(da) * 0.6, 0.1, 1) * dt;
          M.lu += d / len * M.dir; if (M.lu > 1 || M.lu < 0) { M.lu = clamp(M.lu, 0, 1); M.dir = -M.dir; }
          M.x = M.hx = x0 + (x1 - x0) * M.lu; M.z = M.hz = z0 + (z1 - z0) * M.lu; M.dist += d;
        } else if (mv && dt >= 0 && !M.post) {
          const sp = (mv === 2 ? C.runMps : C.walkMps) * speedK * M.v;
          M.go = Math.min(1, M.go + dt * 3);
          let goal;
          if (mv === 2) {
            M.turnT -= dt;
            if (M.turnT <= 0) {
              M.turns = (M.turns || 0) + 1; M.turnT = 0.7 + hash01(M.s, M.turns) * 1.3;
              const far = Math.hypot(M.x - M.hx, M.z - M.hz) > 4;
              goal = far ? Math.atan2(M.hx - M.x, M.hz - M.z) : M.yaw + (hash01(M.s, M.turns + 500) - 0.5) * 3.2;
              if (st.focus && !far && hash01(M.s, M.turns + 900) < 0.5) goal = Math.atan2(M.x - st.focus[0], M.z - st.focus[2]) + (hash01(M.s, M.turns + 77) - 0.5) * 1.5;
              M.goal = goal;
            }
            if (M.x < area[0] - 1 || M.x > area[2] + 1 || M.z < area[1] - 1 || M.z > area[3] + 1) { M.goal = Math.atan2(M.hx - M.x, M.hz - M.z); M.turnT = 0.8; }
            goal = M.goal;
          } else {
            const c = alongX ? M.x : M.z;
            if (c > hi - 0.3 && M.dir > 0) M.dir = -1; else if (c < lo + 0.3 && M.dir < 0) M.dir = 1;
            // hold a lane, drifting back to it
            const lane = alongX ? M.hz - M.z : M.hx - M.x, base = (alongX ? Math.PI / 2 : 0) + (M.dir < 0 ? Math.PI : 0);
            const side = clamp(lane * 0.8, -0.6, 0.6);
            goal = base + (alongX ? -side * M.dir : side * M.dir);
          }
          const da = wrap(goal - M.yaw); M.yaw = wrap(M.yaw + da * kt * (mv === 2 ? 1.3 : 0.8));
          const v = sp * M.go * clamp(1.2 - Math.abs(da) * 0.5, 0.3, 1), d = v * dt;
          Q[0] = M.x + Math.sin(M.yaw) * d; Q[1] = M.y; Q[2] = M.z + Math.cos(M.yaw) * d;
          if (st.S.ok && d > 0 && st.S.push(Q, 0.28, 1.4)) { if (mv === 1) { M.bump = (M.bump || 0) + dt; if (M.bump > 0.6) { M.dir = -M.dir; M.bump = 0; } } else M.turnT = Math.min(M.turnT, 0.05); }
          M.dist += Math.hypot(Q[0] - M.x, Q[2] - M.z); M.x = Q[0]; M.z = Q[2]; M.moved = true;
          if (st.S.ok && st.uneven) { const gy = st.S.ground(M.x, M.z, M.y); if (gy !== null) M.y = gy; }
        } else {
          M.go = Math.max(0, M.go - dt * 3);
          if (st.carry > 0.02) { M.dist += Math.min(st.carryV, C.runMps * 1.35) * M.v * dt; M.yaw = wrap(M.yaw + wrap(st.carryYaw + (M.ph - 0.5) * 0.3 - M.yaw) * kt); M.moved = true; }
        }
        // make way for actors
        if (near.length && !st.exact && !M.post) {
          for (const [ax, az, ar] of near) {
            let dx = M.x - ax, dz = M.z - az; const d = Math.hypot(dx, dz), rr = ar + 0.25;
            if (d < rr) { if (d < 1e-3) { dx = 1; dz = 0; } const k = (rr - d) / Math.max(d, 1e-3) * (snap ? 1 : ka); M.x += dx * k; M.z += dz * k; if (!mv) M.aside = true; }
          }
        }
        if (!mv && M.aside && !near.some(([ax, az, ar]) => Math.hypot(M.hx - ax, M.hz - az) < ar + 0.5)) {
          if (!M.moved) { M.x += (M.hx - M.x) * ka * 0.3; M.z += (M.hz - M.z) * ka * 0.3; }
          if (M.moved || Math.hypot(M.hx - M.x, M.hz - M.z) < 0.02) M.aside = false;
        }
        // attention
        let ty = 0, tp = 0, tw = 0, body = M.hyaw;
        const F = st.focus;
        if (F && watch > 0 && !M.post) {
          const dx = F[0] - M.x, dz = F[2] - M.z, d = Math.hypot(dx, dz);
          if (d < C.lookRangeM && d > 0.5) {
            const to = Math.atan2(dx, dz);
            let w = watch * M.att * clamp((C.lookRangeM - d) / 15, 0, 1);
            if (mood === 'idle' && !K.work) { // interest comes and goes
              const e = Math.floor((st.t + M.ph * 40) / (M.span * 0.7)); if (hash01(M.s, e + 300) > (M.grp >= 0 ? 0.35 : 0.75) && d > 6) w *= 0.15;
            }
            if (!mv && !K.still && !st.exact && st.carry < 0.1 && mood !== 'dance' && !(K.work && mood === 'idle')) {
              const rel = wrap(to - M.hyaw), lim = st.F.guessed || (st.F.yaw === undefined && !st.F.at) ? 3.2 : C.bodyTurnRad;
              if (!(mood === 'idle' && M.grp >= 0)) body = M.hyaw + clamp(rel, -lim, lim) * (mood === 'idle' ? 0.5 : 0.8) * clamp(w * 1.5, 0, 1);
            }
            ty = wrap(to - M.yaw); tp = clamp(-Math.atan2(F[1] - (M.y + K.h * 0.92), d), -C.lookMaxPitch, C.lookMaxPitch);
            if (Math.abs(ty) > 2.2) w = 0;
            ty = clamp(ty, -C.lookMaxYaw, C.lookMaxYaw); tw = w;
          }
        }
        if (!mv && st.carry < 0.1 && !(M.post?.lane && (active === 'idle' || MOVING[active]))) {
          if (active === 'dance') body = M.hyaw + Math.sin(st.t * 0.7 + M.ph * 6.28) * 0.5;
          if (M.moved && !snap) { M.yaw = wrap(M.yaw + wrap(body - M.yaw) * kt * 0.7); if (Math.abs(wrap(body - M.yaw)) < 0.02) { M.moved = false; M.hx = M.x; M.hz = M.z; } }
          else M.yaw = wrap(M.yaw + wrap(body - M.yaw) * kb);
        }
        if (tw > 0 || snap) { M.ly += (ty - M.ly) * kl; M.lp += (tp - M.lp) * kl; }
        M.lw += (tw - M.lw) * kl;
      }
    }

    st.step = step;

    // Line of sight to keep clear in close shots.
    st.frame = cam => {
      readXf(); st.sight = null;
      const c = g?.cam; if (!c || c.lensed || o.clear === false) return;
      const sub = c.subject || (c.mode === 'follow' ? g.player : null);
      if (!sub?.pos || !sub.visible) return;
      const e = sub.chest || sub.pos, dx = e[0] - camPos.x, dz = e[2] - camPos.z, len = Math.hypot(dx, dz);
      if (len < 0.5 || len > C.sightMaxM) return;
      st.sight = { x: dx, y: e[1] - camPos.y, z: dz, len };
    };

    let dead = false, fresh = true, old = null;
    const calls = [];
    const crowd = {
      object, count: n, kind, _st: st,
      get total() { return st.shown ?? total; },
      get loaded() { return !!st.batch || !!old; },
      get moodName() { return st.mood; },
      // Where member i stands: [x, y, z, yaw].
      at(i) { const M = st.members[i]; return M ? [M.x, M.y, M.z, M.yaw] : null; },
      set(i, pos, yaw = 0) {
        if (old) return old.set(i, pos, yaw);
        const M = st.members[i]; if (!M || !pos) return;
        const x = pos.x ?? pos[0], y = pos.y ?? pos[1], z = pos.z ?? pos[2]; if (!Number.isFinite(x + y + z)) return;
        if (fresh) calls.push([i, [x, y, z], yaw]);
        if (st.roll) {
          const W_ = st.roll; W_.at[i] = W_.ax ? z : x;
          // the window trails the furthest member
          let hi = -Infinity, lo = Infinity; for (const a of W_.at) { if (a > hi) hi = a; if (a < lo) lo = a; }
          W_.lo = clamp(W_.lo, hi - W_.len, lo); return;
        }
        if (!fresh && st.scattered && !st.driven && M.x0 !== undefined) {
          // the same, begun after the crowd was laid out
          const d = alongX ? x - M.x0 : z - M.z0, e = alongX ? z - M.z0 : x - M.x0, len = alongX ? area[2] - area[0] : area[3] - area[1];
          if (Math.abs(e) < 0.01 && Math.abs(d) > 1 && Math.abs(d / len - Math.round(d / len)) < 0.02) {
            const v = alongX ? x : z;
            st.roll = { ax: alongX ? 0 : 2, len, lo: 0, at: st.members.slice(0, n).map(Q2 => (alongX ? Q2.x0 : Q2.z0) ?? v) };
            st.roll.at[i] = v;
            let hi = -Infinity, mn = Infinity; for (const a of st.roll.at) { if (a > hi) hi = a; if (a < mn) mn = a; }
            st.roll.lo = d < 0 ? mn : hi - len;
            for (const Q2 of st.members) if (!Q2.off) { Q2.home = alongX ? Q2.hx : Q2.hz; rollTo(Q2); }
            return;
          }
        }
        if (fresh) { if (M.x0 === undefined) { M.x0 = x; M.z0 = z; M.roll = 0; } else { const d = alongX ? x - M.x0 : z - M.z0, e = alongX ? z - M.z0 : x - M.x0; M.rolled = Math.abs(e) < 0.01; M.roll = M.rolled ? d : 0.5; } }
        M.x = M.hx = x; M.y = M.hy = y; M.z = M.hz = z; M.yaw = M.hyaw = +yaw || 0; M.placed = true; M.off = !!M.none; M.moved = false; M.grp = -1;
        if (st.laid && !st.driven) { st.driven = true; for (const Q2 of st.members) if (Q2.i >= n && !Q2.placed) Q2.off = true; }
      },
      mood(name) {
        const m = moodName(name); if (old) old.mood(name);
        if (m === st.mood) return;
        if (fresh || !st.seen) { st.prev = st.mood = m; st.moodT = -99; if (st.laid && MOVING[m]) for (const M of st.members) M.go = 1; return; }
        if (st.mood === 'gasp' && m === 'idle') st.shaken = true; else if (m !== 'idle') st.shaken = false;
        st.prev = st.t - st.moodT < 0.15 ? st.prev : st.mood; st.mood = m; st.moodT = st.t;
        const F = st.focus, quick = m === 'gasp' || m === 'panic' ? 0.5 : 1;
        for (const M of st.members) M.delay = (M.react * C.reactSec + (F ? Math.min(0.5, Math.hypot(F[0] - M.x, F[2] - M.z) * C.reactPerM) : 0)) * quick;
      },
      // Point everyone's attention at [x, y, z]; null lets them choose again.
      look(p) { o = { ...o, look: p || null }; st.ft = 0; },
      update(dt) {
        if (dead) return; dt = clamp(+dt || 0, 0, 0.25); fresh = false; crowd.used = true;
        if (old) return old.update(dt);
        if (!st.laid) st.layout();
        step(dt);
      },
      dispose() {
        if (dead) return; dead = true; live.delete(crowd); object.removeFromParent(); old?.dispose();
        if (st.batch) { for (const M of st.members) st.batch.remove(M); const e = packs.get(K.pack); if (e) e.used = epoch; if (!st.batch.count) st.batch.hide(); st.batch = null; }
      },
    };
    if (total > 0) {
      hook(); live.add(crowd);
      const e = loadPack(K.pack);
      const fail = () => {
        if (dead) return; live.delete(crowd);
        old = fallback(n, { ...o, mood: st.mood }); object.add(old.object);
        for (const [i, p, y] of calls) old.set(i, p, y);
      };
      if (e.batch) dress(e.batch); else if (e.failed) fail(); else e.p.then(b => { if (!dead) dress(b); }, fail);
    }
    return crowd;
  }

  return {
    create, draw,
    preload(kinds) { return Promise.allSettled([].concat(kinds).filter(k => KINDS[k]).map(k => loadPack(KINDS[k].pack).p)); },
    async ready() { while (pending.size) await Promise.allSettled([...pending]); await null; },
    trim(keep = 1) {
      for (const c of [...live]) if (!c.object.parent && c.used) c.dispose();
      epoch++;
      for (const [k, e] of packs) {
        if (e.failed) { packs.delete(k); continue; }
        if (!e.batch || e.batch.count) continue;
        e.batch.free_(); e.batch.members = []; e.batch.free = []; lists.delete(e.batch);
        if (epoch - e.used > keep) { e.batch.dispose(); packs.delete(k); }
      }
    },
    stats() { const r = { crowds: live.size, members: 0, drawn: 0, tris: 0 }; for (const c of live) r.members += c.total; for (const e of packs.values()) if (e.batch) { r.drawn += e.batch.drawn; r.tris += e.batch.tris; } return r; },
    get size() { return live.size; },
  };
}
