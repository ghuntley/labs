// Drives a face: mixes expressions, lip sync, blinks and gaze into shape weights and applies them.
import * as THREE from '../../vendor/three.module.min.js';
import { EXPRESSIONS, VISEME_SHAPES, LIP_RECIPES, FALLBACK, MOUTH, CHANNELS, expand } from './expressions.js';
import { TUNE, SWITCH } from './tune.js';
import { clamp, follow, random } from '../../engine/math.js';

const VIS_TEXT = { a: 'A', e: 'E', i: 'I', y: 'I', o: 'O', u: 'U', w: 'U', q: 'U', m: 'M', b: 'M', p: 'M', f: 'F', v: 'F', l: 'L', t: 'L', d: 'L', n: 'L', s: 'E', r: 'O' };
// Mouth shape guessed from text when no recorded visemes exist.
export function guessViseme(line, prev = 'A') {
  const txt = line?.text || ''; if (!txt) return 'A';
  const ch = (txt[Math.floor(clamp(line.t / Math.max(0.1, line.dur - 0.2)) * txt.length)] || ' ').toLowerCase();
  return VIS_TEXT[ch] || (/[a-z]/.test(ch) ? (prev === 'rest' ? 'E' : prev) : 'rest');
}

// Sparse CPU blend of shape keys into one instance's vertex buffers.
export class Morpher {
  constructor(part, geo) {
    this.part = part; this.n = part.nmov; this.geo = geo;
    this.pos = geo.attributes.position; this.nrm = geo.attributes.normal;
    const idx = part.index, [o, c] = part.lods[0], tris = [];
    for (let i = o; i < o + c; i += 3) if (idx[i] < this.n || idx[i + 1] < this.n || idx[i + 2] < this.n) tris.push(idx[i], idx[i + 1], idx[i + 2]);
    // vertices split along texture seams share one normal
    if (!part.weld) {
      const seen = new Map(), w = new Uint32Array(this.n), P = part.pos;
      for (let i = 0; i < this.n; i++) { const key = Math.round(P[i * 3] * 2e4) + ',' + Math.round(P[i * 3 + 1] * 2e4) + ',' + Math.round(P[i * 3 + 2] * 2e4); const j = seen.get(key); if (j === undefined) { seen.set(key, i); w[i] = i; } else w[i] = j; }
      part.weld = w;
    }
    this.weld = part.weld; this.tris = Uint32Array.from(tris, i => (i < this.n ? this.weld[i] : i));
    if (!part.restN) { part.restN = new Float32Array(this.n * 3); this.accum(part.pos, part.restN); }
    this.tmp = new Float32Array(this.n * 3); this.last = {}; this.lids = part.lids;
  }
  accum(P, out) {
    out.fill(0); const T = this.tris, n = this.n;
    for (let i = 0; i < T.length; i += 3) {
      const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      if (T[i] < n) { out[a] += x; out[a + 1] += y; out[a + 2] += z; }
      if (T[i + 1] < n) { out[b] += x; out[b + 1] += y; out[b + 2] += z; }
      if (T[i + 2] < n) { out[c] += x; out[c + 1] += y; out[c + 2] += z; }
    }
    const W = this.weld;
    for (let v = 0, i = 0; v < n; v++, i += 3) {
      if (W[v] !== v) { const j = W[v] * 3; out[i] = out[j]; out[i + 1] = out[j + 1]; out[i + 2] = out[j + 2]; continue; }
      const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1; out[i] /= l; out[i + 1] /= l; out[i + 2] /= l;
    }
  }
  apply(W) {
    const S = this.part.shapes; let dirty = !this.done;
    if (!dirty) for (const k in S) if (Math.abs((W[k] || 0) - (this.last[k] || 0)) > 0.004) { dirty = true; break; }
    if (!dirty) return;
    this.done = true;
    const P = this.pos.array, N = this.nrm.array, n3 = this.n * 3, R0 = this.part.pos, N0 = this.part.nrm;
    P.set(R0.subarray(0, n3));
    for (const k in S) {
      const w = W[k] || 0; this.last[k] = w; if (Math.abs(w) < 0.004) continue;
      const { idx, del } = S[k];
      for (let j = 0, m = idx.length; j < m; j++) { const i = idx[j] * 3, d = j * 3; P[i] += del[d] * w; P[i + 1] += del[d + 1] * w; P[i + 2] += del[d + 2] * w; }
    }
    // keep eyelids outside the eyeballs while they travel
    if (this.lids) for (const [cx, cy, cz, r] of this.lids) {
      const r2 = r * r, lim = r * 1.6;
      for (let i = 0; i < n3; i += 3) {
        const x = P[i] - cx; if (x > lim || x < -lim) continue;
        const y = P[i + 1] - cy, z = P[i + 2] - cz, d2 = x * x + y * y + z * z;
        if (d2 < r2 && d2 > 1e-12) {
          const ox = R0[i] - cx, oy = R0[i + 1] - cy, oz = R0[i + 2] - cz, o2 = ox * ox + oy * oy + oz * oz, want = Math.min(r2, o2);
          if (d2 < want) { const s = Math.sqrt(want / d2); P[i] = cx + x * s; P[i + 1] = cy + y * s; P[i + 2] = cz + z * s; }
        }
      }
    }
    this.accum(P, this.tmp); const T = this.tmp, B = this.part.restN;
    for (let i = 0; i < n3; i += 3) {
      const x = N0[i] + T[i] - B[i], y = N0[i + 1] + T[i + 1] - B[i + 1], z = N0[i + 2] + T[i + 2] - B[i + 2], l = 1 / (Math.hypot(x, y, z) || 1);
      N[i] = x * l; N[i + 1] = y * l; N[i + 2] = z * l;
    }
    for (const a of [this.pos, this.nrm]) { a.clearUpdateRanges(); a.addUpdateRange(0, n3); a.needsUpdate = true; }
  }
}

const v = new THREE.Vector3(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
const PARTING = /^(jawOpen|gape|upperUp|lowerDown|funnel|tongue)/;
const LIP_NAMES = Object.keys(LIP_RECIPES);
// Lids fall fast and rise more slowly.
const blinkCurve = u => { u = clamp(u); return u < 0.35 ? Math.sin(u / 0.35 * Math.PI / 2) : Math.cos((u - 0.35) / 0.65 * Math.PI / 2); };

export class FaceDriver {
  // o: { shapes: Set of available names, over: per-character recipe overrides, eyes: [{bone, max}], head, gain, seed, rest }
  constructor(o = {}) {
    this.has = o.shapes || new Set(); this.over = o.over || {}; this.gain = o.gain ?? 1; this.rest = o.rest ? expand(o.rest) : null;
    this.eyes = o.eyes || []; this.head = o.head; this.rand = random(o.seed || 1);
    this.cache = {}; this.target = {}; this.cur = {}; this.W = {}; this.ch = { ears: 0, earSplit: 0, blush: 0, tears: 0, pupil: 0, gazeX: 0, gazeY: 0 };
    this.vis = {}; this.viseme = 'rest'; this.open = 0; this.openT = 0; this.talk = 0;
    this.blinkIn = null; this.blinkT = this.rand.range(...TUNE.blinkEverySec); this.blink = 0;
    this.gaze = null; this.yaw = 0; this.pitch = 0; this.dart = [0, 0]; this.dartT = 1; this.fresh = true; this.extra = {};
    this.manual = null; this.eyeMax = o.eyeMax || [TUNE.eyeYawMaxRad, TUNE.eyePitchMaxRad];
    this.mouthGain = o.mouthGain ?? 1; this.visemes = o.visemes || {}; this.lipOver = o.lips || {}; this.act = o.act ?? 1;
    this.lips = null; this.lw = {}; this.beat = 0; this.tone = 0; this.side = this.rand() < 0.5 ? 1 : -1; this.phrase = -1; this.track = null;
    this.glance = [0, 0]; this.glanceT = 0; this.sac = null; this.clock = this.rand() * 10; this.ownBlink = -1; this.conv = 0; this.converge = !!o.converge;
  }
  recipe(name) {
    let r = this.cache[name];
    if (!r) {
      const { replace, ...o } = this.over[name] || {};
      const base = replace ? {} : EXPRESSIONS[name] || (this.has.has(name) ? { [name]: 1 } : {});
      r = this.cache[name] = this.fold(expand({ ...base, ...o }));
    }
    return r;
  }
  fold(w) {
    const out = {};
    for (const k in w) {
      if (this.has.has(k) || CHANNELS.has(k)) { out[k] = (out[k] || 0) + w[k]; continue; }
      const f = FALLBACK[k]; if (f && this.has.has(f[0])) out[f[0]] = (out[f[0]] || 0) + w[k] * f[1];
    }
    return out;
  }
  setFace(w) {
    const T = this.target = {}; let given = null;
    if (typeof w === 'string') w = { [w]: 1 };
    for (const k in w || {}) {
      if (k === 'blink') { given = w.blink; continue; }
      const a = w[k]; if (!a) continue;
      const r = this.recipe(k); for (const s in r) T[s] = (T[s] || 0) + r[s] * a * this.gain;
    }
    this.blinkIn = given; this.asleep = (w?.sleep || 0) > 0.5;
  }
  setMouth(open, vis, lips) { this.openT = clamp(open || 0); this.visIn = vis; this.lips = lips?.w ? lips : null; }
  lipRecipe(s) {
    const c = (this.lcache ||= {}); if (c[s]) return c[s];
    const [old, rec] = LIP_RECIPES[s], own = this.visemes[old];
    // overrides written for the older visemes shift the newer recipes by the same amount
    const r = { ...rec };
    if (own) for (const k in own) r[k] = Math.max(0, (rec[k] || 0) + own[k] - (VISEME_SHAPES[old][k] || 0));
    return (c[s] = this.fold(expand({ ...r, ...this.lipOver[s] })));
  }

  // Coarticulated speech: every lip shape in play adds its recipe, closures win over whatever the expression holds open,
  // and stressed syllables lift the brows, cheeks and lids in the manner of the mood.
  speak(W, C, L, dt, ease, snap, sour, actor) {
    const lw = this.lw, act = this.act;
    const beat = (this.beat = ease(this.beat, L ? L.stress || 0 : 0, 18)), tone = (this.tone = ease(this.tone, L ? L.pitch || 0 : 0, 8));
    const gain = TUNE.lipGain * this.mouthGain * (1 + TUNE.lipStressGain * beat);
    const shut = L ? clamp(L.w.PP || 0) : 0, bite = L ? clamp(L.w.FF || 0) : 0, round = L ? clamp(L.round || 0) : 0, wide = L ? clamp(L.wide || 0) : 0;
    const jaw = L ? clamp(L.jaw || 0) : 0;
    if (L) for (const k in W) {
      if (PARTING.test(k)) W[k] *= (1 - shut) * (1 - 0.8 * bite);
      else if (k.startsWith('smile') || k === 'stretch') W[k] *= 1 - 0.75 * round;
      else if (k === 'pucker') W[k] *= 1 - 0.8 * wide;
    }
    let live = false;
    for (const s of LIP_NAMES) {
      const g = L ? L.w[s] || 0 : 0; let c = lw[s] || 0; if (!g && !c) continue;
      c = snap ? g : ease(c, g, L ? (s === 'PP' || s === 'FF' ? TUNE.lipRate * 1.5 : TUNE.lipRate) : TUNE.lipReleaseRate);
      if (c < 0.003 && !g) { delete lw[s]; continue; }
      lw[s] = c; live = true;
      const r = this.lipRecipe(s), hard = s === 'PP' || s === 'FF', k = hard ? c : c * gain;
      for (const n in r) {
        let w = r[n] * k;
        if (n.startsWith('smile')) w *= 1 - sour;
        else if (n.startsWith('upperUp')) w *= 1 + TUNE.lipAsym * (n.endsWith('L') ? this.side : -this.side);
        W[n] = (W[n] || 0) + w;
      }
    }
    this.live = live;
    if (this.talk < 0.01 || !act) return;
    const add = (n, w) => { if (w > 0.002 && this.has.has(n)) W[n] = (W[n] || 0) + w * act; };
    const both = (n, w, lean = 0) => { add(n + 'L', w * (1 + lean * this.side)); add(n + 'R', w * (1 - lean * this.side)); };
    const cross = clamp(Math.min(C.browDownL || 0, C.browDownR || 0)), sad = clamp(Math.min(C.browInL || 0, C.browInR || 0)), glad = clamp(((C.smileL || 0) + (C.smileR || 0)) / 2);
    const lift = beat * TUNE.lipBeatBrow + Math.max(0, tone) * TUNE.lipPitchBrow;
    both('browUp', lift * (1 - cross) * (1 - 0.6 * sad), 0.25);
    both('browDown', beat * TUNE.lipBeatBrow * 0.7 * cross);
    both('browIn', beat * TUNE.lipBeatBrow * 0.8 * sad * (1 - cross));
    both('wide', beat * TUNE.lipBeatLid * (1 - cross) * (1 - glad * 0.7));
    both('squint', beat * TUNE.lipBeatLid * Math.max(cross, glad * 0.6));
    both('cheek', (beat * TUNE.lipBeatCheek + wide * 0.2) * (0.4 + glad));
    both('sneer', (beat * 0.3 + jaw * 0.15) * cross);
    // a wide shout squares the mouth; sorrow and anger keep their corners down
    if (this.has.has('gape')) add('gape', clamp((jaw * (L?.loud || 0) - 0.6) * 2) * 0.5 * Math.max(cross, (C.gape || 0) > 0.1 ? 1 : 0));
    this.ch.ears += (beat * 0.3 - cross * beat * 0.5) * act;
    // glances away at the start of a phrase, and a blink with them
    const T = actor?.line?.speech;
    if (L && T?.phrases) {
      if (T !== this.track) { this.track = T; this.phrase = -1; this.side = this.rand() < 0.5 ? 1 : -1; }
      let i = -1; for (let j = 0; j < T.phrases.length; j++) if (L.t >= T.phrases[j].t0 - 0.05) i = j;
      if (i > this.phrase) {
        this.phrase = i;
        if (!snap && SWITCH.darts && this.rand() < TUNE.lipGlanceChance * Math.min(1, act)) {
          const r = TUNE.lipGlanceRad, d = this.rand() < 0.5 ? -1 : 1;
          this.glance = [d * r * this.rand.range(0.6, 1.1), r * (sad > 0.4 ? -0.6 : this.rand.range(-0.2, 0.5))]; this.glanceT = this.rand.range(...TUNE.lipGlanceSec);
          if (this.rand() < 0.6) this.ownBlink = 0;
        }
      }
    }
  }
  setGaze(p) { this.gaze = p || null; }

  update(dt, actor) {
    const snap = this.fresh; this.fresh = false;
    const ease = (a, b, r) => (snap ? b : follow(a, b, r, dt));
    // expression
    const C = this.cur, T = this.target;
    for (const k in T) if (C[k] === undefined) C[k] = 0;
    for (const k in C) { C[k] = ease(C[k], T[k] || 0, TUNE.faceRate * 1.6); if (C[k] === 0 || (Math.abs(C[k]) < 0.003 && !T[k])) delete C[k]; }
    // speech
    let vis = this.visIn, open = this.openT;
    const speaking = !!actor?.line, L = this.lips;
    if (L) { vis = 'rest'; open = L.jaw || 0; }
    else if (!vis || (vis === 'rest' && open > 0.05 && !speaking)) vis = open > 0.03 ? (speaking ? guessViseme(actor.line, this.viseme) : 'A') : 'rest';
    if (!VISEME_SHAPES[vis]) vis = VISEME_SHAPES[String(vis).toUpperCase()] ? String(vis).toUpperCase() : 'A';
    this.viseme = vis;
    const closed = vis === 'M' || vis === 'F';
    const amt = vis === 'rest' ? 0 : closed ? Math.max(0.7, open) : clamp(open * 1.25) * this.mouthGain;
    this.open = ease(this.open, open, open > this.open ? TUNE.mouthOpenRate : TUNE.mouthCloseRate);
    this.talk = ease(this.talk, speaking || L || open > 0.05 ? 1 : 0, speaking || L ? 10 : 5);
    for (const k in VISEME_SHAPES) { if (k === 'rest') continue; const g = k === vis ? amt : 0, c = ease(this.vis[k] || 0, g, TUNE.visemeRate); if (c < 0.003 && !g) delete this.vis[k]; else this.vis[k] = c; }

    const W = this.W = {};
    // a resting or spoken smile gives way to frowns and other strong feeling
    const sour = clamp(Math.max(Math.min(C.frownL || 0, C.frownR || 0), Math.min(C.browDownL || 0, C.browDownR || 0) * 0.8, (C.wideL || 0) * 0.8, (C.gape || 0)) * 2);
    if (this.rest) {
      for (const k in this.rest) W[k] = this.rest[k] * (/^(smile|cheek)/.test(k) ? 1 - sour : 1);
    }
    for (const k in this.ch) this.ch[k] = 0;
    const duck = 1 - (1 - TUNE.talkDuck) * this.talk;
    for (const k in C) {
      if (CHANNELS.has(k)) { this.ch[k] += C[k]; continue; }
      let w = C[k];
      if (this.talk > 0.01 && MOUTH.test(k)) w *= k === 'jawOpen' || k === 'gape' ? (speaking || L ? 1 - (L ? 0.85 : 0.75) * this.talk : 1) : /pucker|funnel|press/.test(k) ? 1 - 0.8 * this.talk : duck;
      W[k] = (W[k] || 0) + w;
    }
    for (const k in this.vis) { const r = (this.vcache ||= {})[k] ||= this.fold(expand({ ...VISEME_SHAPES[k], ...this.visemes[k] })); for (const s in r) W[s] = (W[s] || 0) + r[s] * this.vis[k] * (s.startsWith('smile') ? 1 - sour : 1); }
    if (L || this.live || this.beat > 0.01) this.speak(W, C, L, dt, ease, snap, sour, actor);

    // gaze
    this.clock += dt;
    this.look(dt, ease, snap);

    // blinks
    let b = this.blinkIn;
    if (b === null || b === undefined) {
      b = 0;
      if (SWITCH.autoBlink) {
        this.blinkT -= dt;
        if (this.blinkT < 0) { b = blinkCurve(-this.blinkT / TUNE.blinkSec); if (this.blinkT < -TUNE.blinkSec) this.blinkT = this.rand() < TUNE.doubleBlinkChance ? 0.12 : this.rand.range(...TUNE.blinkEverySec); }
      }
    }
    // blinks that come with a turn of the eyes or a new phrase
    if (this.ownBlink >= 0) {
      this.ownBlink += dt; const u = this.ownBlink / TUNE.blinkSec;
      if (u >= 1 || this.asleep) this.ownBlink = -1; else b = Math.max(b, blinkCurve(u));
    }
    this.blink = b;

    const lf = TUNE.lidFollow * (1 - b);
    if (this.pitch > 0) W.lookUp = (W.lookUp || 0) + clamp(this.pitch / 0.35) * lf; else W.lookDown = (W.lookDown || 0) + clamp(-this.pitch / 0.4) * lf;
    if (Math.abs(this.yaw) > 0.01) W[this.yaw > 0 ? 'lookL' : 'lookR'] = clamp(Math.abs(this.yaw) / 0.5);

    for (const k in this.extra) W[k] = (W[k] || 0) + this.extra[k];
    for (const s of 'LR') {
      const k = 'blink' + s, base = clamp(W[k] || 0), sq = clamp(W['squint' + s] || 0);
      const tot = base + (1 - base) * b;
      W[k] = clamp(tot - (base > 0 ? sq * 0.25 * (1 - b) : 0));
      if (W[k] > 0.5) { const f = 1 - (W[k] - 0.5) * 2; for (const o of ['wide' + s, 'squint' + s]) if (W[o]) W[o] *= f; }
    }
    const shut = Math.max(W.blinkL, W.blinkR); if (shut > 0.3) for (const o of ['lookUp', 'lookDown', 'lookL', 'lookR']) if (W[o]) W[o] *= 1 - shut;
    for (const k in W) W[k] = clamp(W[k], -0.5, k === 'jawOpen' ? 1.25 : k === 'nose' || k === 'inflate' ? 3 : 1.15);
    if (W.jawOpen > 0.6 && !this.has.has('gape')) for (const k of ['lowerDown', 'stretch']) if (W[k]) W[k] *= 1 - (W.jawOpen - 0.6);
    if (this.manual) this.W = { ...this.manual };
    return this.W;
  }

  look(dt, ease, snap) {
    let ty = this.ch.gazeX * 0.5, tp = this.ch.gazeY * 0.4, conv = 0;
    if (SWITCH.darts && !this.asleep) {
      this.dartT -= dt;
      if (this.dartT <= 0) {
        // held on a face, the eyes hop between the other person's eyes and mouth
        if (this.gaze) { const r = TUNE.dartHeldRad, p = [[-1, 0.3], [1, 0.3], [0, -1.1], [0, 0]][Math.floor(this.rand() * 4)]; this.dart = [p[0] * r + this.rand.range(-0.3, 0.3) * r, p[1] * r]; }
        else { const r = TUNE.dartRad * (this.rand() < 0.25 ? 3 : 1); this.dart = [this.rand.range(-r, r), this.rand.range(-r, r) * 0.6]; }
        this.dartT = this.rand.range(...TUNE.dartEverySec);
      }
    } else this.dart = [0, 0];
    if (this.glanceT > 0) { this.glanceT -= dt; if (this.glanceT <= 0) this.glance = [0, 0]; }
    if (this.gaze && this.head) {
      const g = this.gaze; v.set(g.x ?? g[0], g.y ?? g[1], g.z ?? g[2]);
      this.head.updateWorldMatrix(true, false); this.head.worldToLocal(v);
      if (this.eyes[0]) { v.y -= this.eyes[0].position.y; v.z -= this.eyes[0].position.z; }
      const d = Math.hypot(v.x, v.z);
      if (v.z > -d * 0.2) {
        ty = Math.atan2(v.x, v.z) + ty * 0.3; tp = Math.atan2(v.y, d) + tp * 0.3;
        if (this.eyes[0] && this.converge) conv = Math.min(TUNE.convergeMaxRad, Math.atan2(Math.abs(this.eyes[0].position.x), Math.max(d, 0.1)));
      }
    }
    ty = clamp(ty + this.dart[0] + this.glance[0], -this.eyeMax[0], this.eyeMax[0]); tp = clamp(tp + this.dart[1] + this.glance[1], -this.eyeMax[1], this.eyeMax[1]);
    // saccades: quick jumps whose length grows with the angle, then smooth pursuit
    const far = Math.hypot(ty - this.yaw, tp - this.pitch);
    if (snap) { this.yaw = ty; this.pitch = tp; this.sac = null; }
    else {
      if (!this.sac && far > 0.06) {
        this.sac = { y: this.yaw, p: this.pitch, t: 0, d: TUNE.saccadeBaseSec + TUNE.saccadeSecPerRad * far };
        if (far > TUNE.saccadeBlinkRad && this.ownBlink < 0 && SWITCH.autoBlink && this.rand() < 0.5) this.ownBlink = 0;
      }
      if (this.sac) {
        const s = this.sac; s.t += dt; const u = clamp(s.t / s.d), k = u * u * (3 - 2 * u);
        this.yaw = s.y + (ty - s.y) * k; this.pitch = s.p + (tp - s.p) * k; if (u >= 1) this.sac = null;
      } else { this.yaw = ease(this.yaw, ty, TUNE.eyeRate * 1.4); this.pitch = ease(this.pitch, tp, TUNE.eyeRate * 1.4); }
    }
    this.conv = ease(this.conv, conv, 12);
    const dr = SWITCH.darts && !this.asleep ? TUNE.driftRad : 0, ph = this.clock * TUNE.driftHz * 6.283;
    const dy = dr * (Math.sin(ph) + 0.5 * Math.sin(ph * 2.7 + 1)), dp = dr * 0.7 * Math.sin(ph * 1.3 + 2);
    for (const e of this.eyes) e.quaternion.setFromEuler(eu.set(-this.pitch - dp, this.yaw + dy + (e.userData.conv || 0) - Math.sign(e.position.x) * this.conv, 0, 'YXZ'));
  }
}
