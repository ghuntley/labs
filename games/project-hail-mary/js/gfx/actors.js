// Everyone who appears on stage, behind one interface: people, Rocky and his class.
import * as THREE from 'three';
import { Person, B, loadPeople, loadCast, trimCast, setCastDetail } from './people.js';
import { lipInfo } from './lips.js';
import { Rocky, Kid } from './rocky.js';
import { loadCreature } from './creature-skin.js';
import { model } from './models.js';
import { angDiff, hash, rng } from '../util.js';
import { T } from '../../core/tuning.js';

const SUIT = { suit: '#7f9cc0', trim: '#2a3c5c' };
const BLUE = { cast: 'gracesuit', ...SUIT, iris: '#4a6a80', tag: { name: 'GRACE', flag: 'us' } };
const crew = (cast, skin, iris, name, flag) => ({ cast, ...SUIT, skin, iris, tag: { name, flag } });
export const LOOKS = {
  grace: BLUE,
  yaosuit: { ...BLUE, tag: { name: '姚', flag: 'cn' } },
  hurt: { ...BLUE, suit: '#748aa6', bandage: 1, grime: 0.6, limp: 1, face: [0.5, 0.3, 0.4] },
  toga: { cast: 'gracetoga', iris: '#4a6a80' },
  teacher: { cast: 'grace', iris: '#4a6a80' },
  casual: { cast: 'grace', iris: '#4a6a80', tint: [1.25, 0.95, 0.8] },
  hazmat: { cast: 'gracesuit', suit: '#d8b020', trim: '#30343a', gloves: 1, iris: '#4a6a80', wear: ['hood'], noHair: 1 },
  yellow: { cast: 'gracesuit', suit: '#d0a428', trim: '#a8821c', stripe: 1, iris: '#4a6a80' },
  eva: { cast: 'gracesuit', suit: '#cfcbc2', trim: '#c8602a', gloves: 1, iris: '#4a6a80', wear: ['helmet', 'evashell'], noHair: 1 },
  parka: { cast: 'gracesuit', suit: '#b8482a', trim: '#2a2a30', gloves: 1, iris: '#4a6a80', wear: ['parka'], hood: '#b8482a', noHair: 1 },
  prisoner: { cast: 'gracesuit', suit: '#8a8a80', iris: '#4a6a80' },
  old: { cast: 'graceold', iris: '#5a7080', wear: ['cane'], slow: 1 },
  stratt: { cast: 'stratt', iris: '#5a6a50', rest: 'cold' },
  strattparka: { cast: 'stratt', iris: '#5a6a50', rest: 'cold', wear: ['parka'], hood: '#2a3448', noHair: 1 },
  robe: { cast: 'stratt', iris: '#5a6a50', rest: 'cold', tint: [5, 4.2, 4.6, 0.5] },
  leclercparka: { cast: 'leclerc', wear: ['parka'], hood: '#3a5a40', noHair: 1 },
  yao: crew('yao', '#c49a78', undefined, '姚', 'cn'), ilyukhina: crew('ilyukhina', '#d0a088', '#4a6a70', 'ИЛЮХИНА', 'ru'), dubois: crew('dubois', '#6a4630', undefined, 'DUBOIS', 'us'), shapiro: crew('shapiro', '#d0a088', undefined, 'SHAPIRO', 'us'),
  dimitri: { cast: 'dimitri', suit: '#5a6a48', trim: '#8a2a24', iris: '#5a7080', rest: 'warm' },
  redell: { cast: 'redell', suit: '#d06a20', skin: '#c49a78' },
  lokken: { cast: 'lokken', iris: '#4a6a90', rest: 'cold' },
  voigt: { cast: 'voigt', rest: 'stern' }, judge: { cast: 'judge', rest: 'stern' }, easton: { cast: 'easton', rest: 'stern' },
  rocky: { rocky: 'rocky' }, ball: { rocky: 'ball' }, burnt: { rocky: 'burnt' }, party: { rocky: 'party' }, scarred: { rocky: 'scarred' },
  kids: { kids: 1 },
};
const lookOf = k => LOOKS[k] || { cast: k };

export const loadActors = (q = { detail: 1 }) => { setCastDetail({ smooth: !!q.detail, hair: q.gi ? 1 : 0.5 }); return loadPeople(); };
/** Fetch the bodies a scene needs. */
export function preload(keys) {
  const ids = [...new Set(keys.map(k => lookOf(k).cast).filter(Boolean))];
  trimCast([...ids, 'gracesuit'], 8);
  if (ready.size > 10) for (const k of ready.keys()) if (!ids.includes(k)) ready.delete(k);
  return Promise.all([keys.some(k => lookOf(k).rocky || lookOf(k).kids) ? loadCreature(keys.includes('party')) : null, ...ids.map(id => loadCast(id).then(d => { ready.set(id, d); }, e => console.warn(e)))]);
}
const ready = new Map();

// line mood -> [expression, talking clip]
const MOODS = {
  firm: ['stern', 'talk'], eager: ['warm', 'excited'], joy: ['grin', 'excited'], confuse: ['doubt', 'talk2'], curious: ['awe', 'talk'], fond: ['warm', 'relaxed'], sad: ['sad', 'sad'],
  relief: ['warm', 'relaxed'], realize: ['shock', 'talk'], joke: ['grin', 'relaxed'], warm: ['warm', 'relaxed'], weary: ['tired', 'sad'], shock: ['shock', 'nervous'], muse: ['doubt', 'think'],
  dry: ['smug', 'talk2'], tense: ['nervous', 'nervous'], wry: ['smug', 'relaxed'], nervous: ['nervous', 'nervous'], flat: ['neutral', 'talk'], worry: ['nervous', 'nervous'], lively: ['warm', 'excited'],
  grave: ['stern', 'talk2'], awe: ['awe', 'talk'], excite: ['grin', 'excited'], annoy: ['wary', 'angry'], content: ['warm', 'relaxed'], calm: ['calm', 'relaxed'], cold: ['cold', 'idle2'],
  proud: ['smug', 'talk'], fear: ['fear', 'nervous'], wistful: ['sad', 'sad'], urgent: ['fear', 'excited'], panic: ['fear', 'nervous'], formal: ['neutral', 'talk2'], bitter: ['wary', 'angry'],
  tease: ['smug', 'relaxed'], shy: ['nervous', 'talk2'], disgust: ['disgust', 'angry'], tell: ['calm', 'talk'], surprise: ['shock', 'talk'], sly: ['smug', 'relaxed'], plead: ['sad', 'nervous'],
  angry: ['angry', 'angry'], smug: ['smug', 'relaxed'], guilt: ['sad', 'sad'], despair: ['grief', 'sad'], pain: ['pain', 'sad'], indig: ['angry', 'angry'], mystery: ['wary', 'talk2'],
  fury: ['angry', 'angry'], command: ['stern', 'angry'], sneer: ['disgust', 'angry'], shout: ['angry', 'angry'],
};
const SOFT = new Set(['realize', 'curious', 'firm', 'grave', 'wistful', 'dry', 'shy', 'muse', 'worry']);

/**
 * Called whenever the speaker in a scene changes. d: the Diorama (d.actors, d.line = { who, text, mood }).
 * s: the speaking actor, or null for narration. quiet: only restating who has the floor.
 */
export function attend(d, s, quiet) {
  if (quiet) return;
  const L = d.line || {}, feel = L.mood || s?.feeling || '';
  for (const a of d.actors.values()) {
    if (a === s) { a.hearing = null; continue; }
    if (s) a.hear(feel, L.text || '', s);
    else a.overhear(feel, L.who);
  }
}

// What a listener shows on hearing each kind of line: [expression, strength, clip, head movement]
const ECHO = {
  grin: ['warm', 0.7, 'listen2', 'nod'], warm: ['warm', 0.55, 'listen2', 'nod'], smug: ['doubt', 0.4, 'listen', ''], calm: ['calm', 0.6, 'listen2', 'nod'],
  angry: ['wary', 0.7, 'listenwary', ''], stern: ['cold', 0.5, 'listen', 'nod'], cold: ['wary', 0.4, 'listen', ''], wary: ['wary', 0.5, 'listenwary', ''],
  sad: ['sad', 0.5, 'listen', ''], grief: ['sad', 0.7, 'listen', ''], tired: ['sad', 0.3, 'listen', 'nod'], pain: ['nervous', 0.6, 'listenwary', ''],
  fear: ['nervous', 0.7, 'listenwary', ''], nervous: ['nervous', 0.45, 'listenwary', ''], shock: ['shock', 0.5, 'listen', ''], awe: ['awe', 0.45, 'listen', ''],
  doubt: ['doubt', 0.45, 'listen', ''], disgust: ['disgust', 0.4, 'listen', 'shake'],
};
const TALKS = { talk: ['talk', 'talk3', 'talk2'], talk2: ['talk2', 'talk3', 'talk'], relaxed: ['relaxed', 'talk4'] };
const IDLES = ['idle', 'idle2', 'idle3', 'idle4'];
const ACTING = { reactS: 0.35, holdS: 5, fidgetS: 14, fidgetVarS: 12 };

let blobMat;
function blob(r) {
  if (!blobMat) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    blobMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), blobMat); m.position.y = 0.02; m.renderOrder = 2; m.userData.ownGeo = true; return m;
}

export class Actor {
  /** o: { scale, shadow, far, kids: [[x,y,z]], ground } */
  constructor(key, o = {}) {
    const L = this.L = lookOf(key); this.key = key; this.o = o;
    this.root = new THREE.Group(); this.pos = this.root.position; this.yaw = 0; this.goalYaw = 0; this.to = null; this.poseName = 'stand'; this.talking = false; this.spot = null;
    const seed = (hash(key + (o.seed || '')) % 1000) / 1000;
    if (L.rocky) {
      this.kind = 'rocky'; this.r = new Rocky(L.rocky, { seed: seed * 5, scale: o.scale || 1, shadow: o.shadow }); this.root.add(this.r.root); this.height = (L.rocky === 'ball' ? 1.3 : 0.8) * (o.scale || 1);
      this.r.setPose('stand', true);
    } else if (L.kids) {
      this.kind = 'kids'; const R = rng(7), cols = ['#8a6a4a', '#7a5040', '#6a6a58', '#9a7a50', '#5a4a48', '#a06a48'];
      this.kids = (o.kids || [[0, 0, 0], [0.8, 0, -0.4], [-0.8, 0, -0.4]]).map(([x, y, z], i) => { const k = new Kid(cols[i % cols.length], R() * 3 + i); k.root.position.set(x, y, z); k.root.scale.setScalar(R.r(0.5, 0.68)); k.root.rotation.y = R.r(-0.5, 0.5); this.root.add(k.root); return k; });
      this.height = 0.6; this.raiseT = 0;
    } else {
      this.kind = 'person';
      const d = ready.get(L.cast);
      if (d) {
        this.p = new Person(d, { ...L, seed: seed + 0.01, scale: o.scale || 1, shadow: o.shadow, far: o.far });
        this.root.add(this.p.root); this.height = this.p.height * (o.scale || 1);
        if (L.face) this.p.u.uFace.value.set(...L.face, 0);
        if (o.far) this.p.far = true;
        this.idle = L.rest === 'cold' || L.rest === 'stern' ? 'idle2' : IDLES[Math.floor(seed * 4) % 4]; this.p.play(this.idle, 0);
        this.fidget = ACTING.fidgetS * (0.5 + seed); this.turns = 0;
        if (L.rest) this.p.emote(L.rest, 0.6);
        for (const w of L.wear || []) this.wear(w);
      } else this.height = 1.75;
    }
    if (this.kind !== 'kids' && o.blob !== false) { this.blob = blob(this.kind === 'rocky' ? 0.75 : 0.45); this.root.add(this.blob); }
  }

  wear(w) {
    const p = this.p, m = p.d.m, eye = m.eyes[0], head = p.d.restP[B.head];
    const on = (b, obj, x, y, z, s = 1) => { obj.position.set(x, y, z); obj.scale.setScalar(s); p.mount(b).add(obj); return obj; };
    const hx = 0, hy = eye[1] - head.y - 0.02, hz = eye[2] - head.z - 0.085;
    if (w === 'helmet') on(B.head, model('helmet'), hx, hy, hz + 0.01);
    else if (w === 'hood') on(B.head, model('hood'), hx, hy - 0.01, hz + 0.02);
    else if (w === 'parka') on(B.head, model('parka', { tint: this.L.hood }), hx, hy, hz);
    else if (w === 'evashell') on(B.chest, model('evashell'), 0, -0.06, 0.02);
    else if (w === 'cane') { this.cane = model('cane'); this.root.add(this.cane); p.gesture('cane'); }
  }

  place(x, y, z, yaw) { this.pos.set(x, y, z); if (yaw !== undefined) this.yaw = this.goalYaw = yaw; this.root.rotation.y = this.yaw; this.r?.plant(); return this; }
  face(x, z, snap) { if (Math.hypot(x - this.pos.x, z - this.pos.z) < 0.01) return; this.goalYaw = Math.atan2(x - this.pos.x, z - this.pos.z); if (snap) { this.yaw = this.goalYaw; this.root.rotation.y = this.yaw; } }
  turnTo(yaw, snap) { this.goalYaw = yaw; if (snap) { this.yaw = yaw; this.root.rotation.y = yaw; } }
  get moving() { return !!this.to; }
  go(x, y, z, speed) {
    this.stop();
    if (Math.hypot(x - this.pos.x, z - this.pos.z) < 0.05 && Math.abs(y - this.pos.y) < 0.05) return Promise.resolve();
    const slow = this.L.slow;
    return new Promise(res => {
      this.to = { v: new THREE.Vector3(x, y, z), res, speed: speed || (this.poseName === 'float' ? T.floatMps : this.r ? 1.6 : slow || this.L.limp ? 0.85 : T.walkMps) };
      if (this.p && this.poseName !== 'float' && this.poseName !== 'climb') { this.p.setPose(null); const c = slow ? 'walkslow' : this.L.limp ? 'walkhurt' : 'walk'; this.p.play(c, 0.25); this.p.rate = this.to.speed / ((this.p.info(c).speed || 1.4) * this.p.k); }
    });
  }
  stop() { const t = this.to; if (!t) return; this.to = null; if (this.p) { this.p.rate = 1; this.applyPose(false); } t.res(); }
  land() { if (this.to) { this.pos.copy(this.to.v); this.stop(); } }

  /** Held poses from the script. */
  pose(name, snap) { this.poseName = name || 'stand'; this.applyPose(snap); }
  applyPose(snap) {
    const n = this.poseName, p = this.p;
    if (this.r) { this.r.setPose(n === 'stand' && this.airborne ? 'float' : n, snap); return; }
    if (!p) return;
    p.closed = false;
    if (n === 'sit') { p.setPose(null, snap); p.play(this.seated(), snap ? 0 : 0.5); }
    else if (n === 'stand' || n === 'idle') { p.setPose(null, snap); p.play(this.resting(), snap ? 0 : 0.5); }
    else p.setPose(n, snap);
    if (this.blob) this.blob.visible = n !== 'float' && n !== 'lie' && !this.airborne;
  }
  resting() { return this.talking ? this.talkClip || 'talk' : this.spot?.idle || this.hearing?.clip || this.idle; }
  seated() {
    const c = this.spot?.clip || 'sit';
    if (c === 'table') return this.pondering ? 'tablethink' : c;
    if (c !== 'sit') return c;
    return this.pondering ? 'sitthink' : this.idle === 'idle3' || this.idle === 'idle4' ? 'sit2' : 'sit';
  }
  /** Take in what someone else is saying. */
  hear(feel, text, from) {
    const e = ECHO[MOODS[feel]?.[0]];
    if (this.r) { if (e && this.r.hear) this.r.hear(feel); return; }
    if (!this.p) return;
    const p = this.p, cold = this.L.rest === 'cold' || this.L.rest === 'stern';
    const [ex, k, clip, mv] = e || [this.L.rest || 'calm', 0.4, 'listen', 'nod'];
    this.hearing = { clip: cold ? 'listen' : clip, wait: ACTING.reactS + p.rand() * 0.5, ex: cold && (ex === 'warm' || ex === 'shock') ? 'doubt' : ex, k: cold ? k * 0.6 : k,
      mv: mv && p.rand() < (cold ? 0.25 : 0.5) ? mv : /^(no|nope)\b/i.test(text) && p.rand() < 0.3 ? 'shake' : '', left: ACTING.holdS + text.length / 16 };
  }
  /** Narration is Grace remembering, so his face follows it. */
  overhear(feel, who) {
    this.hearing = null;
    if (!this.p || this.talking) return;
    const m = MOODS[feel];
    if (this.id === 'grace' && m && who === 'narr') { this.p.emote(m[0], SOFT.has(feel) ? 0.3 : 0.45); this.musing = ACTING.holdS * 1.5; }
    if (!this.to && this.poseName === 'stand') this.p.play(this.resting(), 0.8);
  }
  get fixed() { return this.poseName !== 'stand' && this.poseName !== 'float' || !!this.spot?.lock; }

  act(g, hold) {
    if (this.r) return this.r.gesture(g, hold);
    if (this.kids) { this.raiseT = hold || 4; this.kids.forEach((k, i) => { k.want = i % 5 === 4 ? 0 : 1; }); return; }
    if (this.p) { this.p.gesture(g, hold); if (g === 'weep') this.p.emote('grief', 0.8); }
  }
  mood(m) {
    this.feeling = m || '';
    if (this.r) return this.r.emote(m);
    if (!this.p) return;
    const [e, c] = MOODS[m] || [this.L.rest || 'calm', 'talk'];
    this.hearing = null; this.musing = 0;
    this.p.emote(e, SOFT.has(m) ? 0.55 : 0.85);
    const set = TALKS[c], pick = set ? set[(this.turns++ + Math.floor(this.p.rand() * 2)) % set.length] : c;
    this.talkClip = this.L.rest === 'cold' && set ? (this.turns % 2 ? 'talk2' : 'idle2') : pick;
    this.pondering = c === 'think';
    if (this.poseName === 'sit' && !this.to) this.p.play(this.seated(), 0.6);
  }
  calm() { if (this.r) this.r.emote(''); else if (this.p) this.p.emote(this.L.rest || 'neutral', 0.6); }
  /** voice: { dur, key, pack, mood, time(), level(), done(), env(), pcm() } */
  say(text, dur, voice) {
    this.talking = !!text; this.line = text ? { text, key: voice?.key || null, time: () => (voice ? voice.time() : this.p?.speech?.t || 0) } : null;
    if (this.r) this.r.say(text, dur, voice);
    else if (this.kids) { this.raiseT = 1.5; this.kids.forEach((k, i) => { k.want = i % 3 === 0 ? 1 : 0; }); }
    else if (this.p) {
      this.p.say(text, dur, voice);
      const hint = text ? lipInfo(voice?.key)?.hint : '';
      if (hint === 'laugh') this.talkClip = 'laugh'; else if (hint === 'shout') this.talkClip = 'angry'; else if (hint === 'silent' || hint === 'whisper') this.talkClip = hint === 'silent' ? 'think' : this.idle;
      if (hint === 'gasp') this.p.react('shock', 0.7);
      if (text && /^(yes|yeah|yep|right|okay|exactly|sure)\b/i.test(text)) this.p.nod('nod', 0.8); else if (text && /^(no|nope)\b/i.test(text)) this.p.nod('shake', 0.8);
      if (!text) { this.pondering = false; this.musing = ACTING.holdS; if (this.poseName === 'sit') this.p.play(this.seated(), 0.8); }
      if (!this.to && this.poseName === 'stand') this.p.play(this.resting(), 0.5);
      else if (this.poseName === 'float') { this.p.restClip = 'idle'; this.p.play(text ? this.talkClip || 'talk' : 'idle', 0.5); }
    }
  }
  sing(dur) { if (this.r) this.r.sing(dur); else if (this.kids) { this.raiseT = Math.max(this.raiseT, dur + 0.5); this.kids.forEach((k, i) => { if (i % 3 === 0) k.want = 1; }); } }
  lookAt(v) { if (this.p) this.p.gaze = v ? v.clone() : null; if (this.r) this.r.target = v ? v.clone() : null; }
  head(out = new THREE.Vector3()) {
    if (this.r) { this.r.faceWorld(out); out.y += 0.1; return out; }
    if (this.p && this.p.wp[B.head].y > 0) { this.p.boneWorld(B.head, out); out.y += 0.08; return out; }
    return out.copy(this.pos).setY(this.pos.y + this.height * 0.92);
  }
  snap() { this.yaw = this.goalYaw; this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true); this.p?.snap(); this.r?.snap(); this.update(0.016); }

  update(dt) {
    if (this.to) {
      const t = this.to, d = _v.subVectors(t.v, this.pos), len = d.length(), s = t.speed * dt;
      if (Math.hypot(d.x, d.z) > 0.05) this.goalYaw = Math.atan2(d.x, d.z);
      if (len <= s) { this.pos.copy(t.v); this.stop(); } else this.pos.addScaledVector(d, s / len);
    }
    this.yaw += angDiff(this.yaw, this.goalYaw) * (1 - Math.exp(-T.turnPerS * dt));
    this.root.rotation.y = this.yaw;
    if (this.p) {
      if (this.talking && !this.p.speech && this.autoQuiet) this.say(null);
      const H = this.hearing, free = !this.to && !this.talking && this.poseName === 'stand';
      if (H) {
        if (H.wait > 0 && (H.wait -= dt) <= 0) { this.p.emote(H.ex, H.k); if (H.mv) this.p.nod(H.mv, 0.7); if (free) this.p.play(this.resting(), 0.7); }
        if ((H.left -= dt) <= 0) { this.hearing = null; this.calm(); if (free) this.p.play(this.resting(), 0.8); }
      } else if (this.musing > 0 && (this.musing -= dt) <= 0 && !this.talking) this.calm();
      // left alone, people shift their weight and look about
      if (free && !H && !this.spot?.idle && !this.cane && (this.fidget -= dt) <= 0) {
        this.fidget = ACTING.fidgetS + this.p.rand() * ACTING.fidgetVarS;
        this.idle = this.p.rand() < 0.25 && this.idle !== 'look' ? 'look' : IDLES[Math.floor(this.p.rand() * 4)];
        this.p.play(this.idle, 1.0);
      }
      this.p.update(dt);
      if (this.cane) {
        const on = this.poseName === 'stand';
        this.cane.visible = on;
        if (on) {
          if (this.p.gestT <= 0) this.p.gesture('cane');
          const h = this.root.worldToLocal(this.p.boneWorld(B.rHand, _v));
          this.cane.position.set(h.x - 0.01, Math.max(h.y - 0.08, 0.6), h.z + 0.0); this.cane.scale.y = this.cane.position.y / 0.9;
        } else if (this.p.gestName === 'cane') this.p.gestT = 0;
      }
    } else if (this.r) this.r.update(dt);
    else if (this.kids) { if (this.raiseT > 0 && (this.raiseT -= dt) <= 0) for (const k of this.kids) k.want = 0; for (const k of this.kids) k.update(dt); }
  }
  dispose() { this.stop(); this.p?.dispose(); this.r?.dispose(); this.blob?.geometry.dispose(); this.root.removeFromParent(); }
}
const _v = new THREE.Vector3();
