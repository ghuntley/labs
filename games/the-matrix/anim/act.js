// Performance in conversation, mixed into Animator: which take of a line's gestures to use, landing
// gestures on stressed words, listening, glances away, shifts of weight and feeling that moves through a face.
import { clamp, damp, smooth, qaxis, qmul, qeuler, qrot, wobble } from './math.js';
import { CH, Pose, HIPS, SPINE, CHEST, UCHEST, NECK, HEAD } from './skeleton.js';
import { MASKS, additive, layer } from './blend.js';
import { EMO_TALK } from './style.js';
import { TUNE as T } from './tuning.js';
import { voiced, phraseAt, pitchAt } from './lips.js';

const _q = new Float64Array(4), _v = new Float64Array(3);
const WEAK = new Set('a an the of to in on at is it and or but for as be by we i you he she they me my your his her its our that this with from was are am do so if have has had been will would there their them then than just'.split(' '));
const STRONG = /^(never|always|nothing|everything|everyone|nobody|must|can't|cannot|won't|don't|believe|free|truth|real|now|why|what|how|stop|kill|die|dead|choice|fate|impossible|only|all|no|not|yes|listen|look)$/;
const STRESS = new WeakMap();

// Where the stressed words of a line fall: { list: [{t, k}], starts, ask, cry }, times in seconds.
export function stresses(L) {
  let r = STRESS.get(L); const V = voiced(L);
  if (r && (r.heard || !V)) return r;
  if (V) {
    // heard in the recording itself
    const text = String(L.text || ''), k = 1 / V.rate;
    STRESS.set(L, r = { heard: true, list: V.tr.beats.map(b => ({ t: b.t * k, k: b.k })), starts: V.tr.phrases.map(p => p.a * k), ask: /\?\s*["'”’)]?$/.test(text), cry: /!\s*["'”’)]?$/.test(text) });
    return r;
  }
  const text = String(L.text || ''), n = Math.max(1, text.length), dur = Math.max(0.3, (L.dur || 1) - 0.2), out = [], starts = [0], words = [];
  const re = /[A-Za-z']+/g; let m;
  while ((m = re.exec(text))) words.push({ w: m[0], i: m.index });
  const cand = words.map((o, j) => {
    const w = o.w.toLowerCase(), after = text.slice(o.i + o.w.length, words[j + 1]?.i ?? text.length);
    let k = WEAK.has(w) ? 0.1 : 0.3 + Math.min(0.4, w.length * 0.05);
    if (STRONG.test(w)) k += 0.35;
    if (o.w.length > 1 && o.w === o.w.toUpperCase()) k += 0.4;
    if (/[.!?]/.test(after)) k += 0.25; else if (/[,;:—]/.test(after)) k += 0.12;
    if (/!/.test(after)) k += 0.2;
    if (/[.!?,;:]/.test(after) && words[j + 1]) starts.push((words[j + 1].i / n) * dur);
    return { t: ((o.i + o.w.length * 0.35) / n) * dur, k };
  });
  // the strongest words claim their stretch of the line first
  for (const c of cand.slice().sort((a, b) => b.k - a.k)) {
    if (c.k < 0.55 && out.length) break;
    if (out.every(o => Math.abs(o.t - c.t) >= T.stressGapSec)) out.push({ t: c.t, k: clamp(c.k, 0.5, 1) });
  }
  out.sort((a, b) => a.t - b.t);
  STRESS.set(L, r = { list: out, starts, ask: /\?\s*["'”’)]?$/.test(text), cry: /!\s*["'”’)]?$/.test(text) });
  return r;
}

const AVERT = { sad: 1.6, grieving: 1.8, anxious: 1.6, afraid: 1.3, confused: 1.6, weary: 1.3, pleading: 0.7, angry: 0.5, furious: 0.3, menacing: 0.3, commanding: 0.4, determined: 0.6, cold: 0.4 };
const LISTEN = { angry: 'angry', nervous: 'nervous', sad: 'sad', intense: 'intense', calm: 'calm', sure: 'sure', cool: 'calm' };
const AGREE = /^(warm|tender|amused|joking|calm|neutral|reverent|awed|determined|triumphant|commanding|sad)$/;
const DOUBT = /^(sarcastic|smug|angry|disgusted|confused|menacing)$/;
const ALT = { sure: 'calm', cool: '', nervous: 'intense', sad: 'calm', explain: '' };
const HELD_ARMS = /arms_crossed|hands_hips/;
const mask = f => Float32Array.from(MASKS.talk, f);
const HEAR = mask((v, i) => (i >= 6 ? v * 0.45 : i >= 4 ? 0.9 : v));
const HEAR_HEAD = mask((v, i) => (i >= 6 ? 0 : i >= 4 ? 0.9 : v));
const HEAR_FULL = mask((v, i) => (i >= 6 ? 1 : i >= 4 ? 0.8 : v));
const REPLY = mask((v, i) => (i >= 6 ? 0.3 : i >= 4 ? 1 : v));
const hasIK = a => !!(a.ik && (a.ik.handL || a.ik.handR));

// Mean pose of a loop, the centre its motion is measured from.
function meanOf(c) {
  if (c.mean) return c.mean;
  const m = c.frame(0, new Pose()), t = new Pose(), N = 12;
  for (let i = 1; i < N; i++) m.blend(c.frame(Math.floor((i * c.n) / N), t), 1 / (i + 1));
  return (c.mean = m);
}
const wrapT = (t, d) => ((t % d) + d) % d;

export const acting = {
  // Every take of a conversational family.
  takes(pre, fam) {
    const key = pre + '|' + fam, C = (this.lib.talks ||= {});
    if (C[key]) return C[key];
    const base = fam ? `${pre}_${fam}` : pre, l = [];
    for (let i = 1; i < 7; i++) { const c = this.clip(i === 1 ? base : fam ? base + i : `${pre}_${i}`); if (c) l.push(c); }
    return (C[key] = l);
  },
  chooseTalk(L, baseName) {
    let fam = EMO_TALK[L.emo] ?? '';
    if (!fam && this.style.talk) fam = this.style.talk;
    if (fam === 'calm' && this.style.talk === 'sure') fam = 'sure';
    if ((L.int ?? 0.6) < 0.35 && fam !== 'sad') fam = 'calm';
    const seated = /^sit/.test(baseName) || this.posture === 'sit' || this.posture === 'sitbound', fem = this.build === 'f';
    // characters given `explain` present long, measured lines to a room
    if (!seated && (!fam || fam === 'sure' || fam === 'calm') && (L.dur || 0) > 4 && this.style.explain && this.rand() < this.style.explain) fam = 'explain';
    const alt = ALT[fam] ?? '', s = seated ? 'sit_' : '', pre = s + (fem ? 'talk_f' : 'talk');
    const tries = [[pre, fam], [pre, alt]];
    if (fem && (fam === 'angry' || fam === 'intense')) tries.push([s + 'talk', fam]);
    tries.push([pre, ''], [s + 'talk', fam], [s + 'talk', ''], ['talk', '']);
    for (const [p, f] of tries) {
      let l = this.takes(p, f); if (!l.length) continue;
      if (!T.variety) return l[0];
      // each character leans on a few favourite takes
      const own = l.length > 3 ? l.filter((_, i) => (i + this.seed) % 3 !== 0) : l;
      let c = this.vary('talk' + p + f, own);
      // of two candidates, the one whose rhythm suits the line
      if (T.stressSync && own.length > 2 && L.text) {
        const o = own[(own.indexOf(c) + 1 + Math.floor(this.rand() * (own.length - 1))) % own.length];
        if (o !== this.lastTalk && this.fitTalk(o, L).score > this.fitTalk(c, L).score + 0.4) this.seen['talk' + p + f] = c = o;
      }
      return (this.lastTalk = c);
    }
    return null;
  },
  // Start a take where its gestures meet the most stressed words of the line.
  alignTalk(c, L) {
    const F = T.stressSync && this.fitTalk(c, L);
    return F && F.score > 0 ? F.t : this.rand() * c.dur;
  },
  fitTalk(c, L) {
    const b = c.m.beats, S = stresses(L).list, now = L.t || 0;
    const soon = S.filter(s => s.t > now + 0.15).slice(0, 3);
    if (!b?.length || !soon.length) return { t: 0, score: 0 };
    let best = 0, bs = -1;
    for (const first of soon) for (const beat of b) {
      const t0 = beat - (first.t - now); let sc = 0;
      for (const s of S) {
        if (s.t < now) continue;
        const at = wrapT(t0 + s.t - now, c.dur); let d = 9;
        for (const x of b) { const e = Math.abs(x - at); d = Math.min(d, e, c.dur - e); }
        sc += s.k * Math.max(0, 1 - d / 0.7) * (s === soon[0] ? 2 : 1 / (1 + (s.t - now) * 0.3));
      }
      if (sc > bs) { bs = sc; best = t0; }
    }
    return { t: wrapT(best, c.dur), score: Math.max(0.01, bs) };
  },
  // Hurry or hold the take a little so later gestures meet later stresses.
  talkRate(L, dt) {
    const c = this.upClip, b = c?.m.beats; let r = 1;
    if (T.stressSync && L && b?.length && c === this.talkClip) {
      const S = stresses(L).list; let next = null;
      for (let i = 0; i < S.length; i++) if (S[i].t > L.t + 0.08) { next = S[i]; break; }
      if (next) {
        const t = wrapT(this.upT, c.dur); let gap = b[0] + c.dur - t;
        for (let i = 0; i < b.length; i++) if (b[i] > t + 0.05) { gap = b[i] - t; break; }
        const want = next.t - L.t;
        // a gesture too far off to meet is left alone
        if (Math.abs(gap - want) < 1) r = clamp(gap / want, 0.7, 1.4);
      }
    }
    return (this.upRate = damp(this.upRate || 1, r, 8, dt));
  },

  // The take this actor listens with, or null.
  listenFor(dt, a, baseName, free, seated) {
    const g = this.ctx.g, L = g?.line, who = L?.actorRef, d = a.data;
    const can = T.listening && this.lod < 2 && (free || seated) && !this.gun && !this.moving && !this.aiming && d?.gestures !== false && d?.listen !== false && !hasIK(a) && a.alive !== false && a.face !== 'sleep' && !(a.f && g?.combat?.enc);
    if (!can) { this.hearHold = 0; return null; }
    let on = !!who && who !== a && !a.speaking && !!who.pos && !!a.pos && !L.bark && !L.radio && Math.hypot(who.pos[0] - a.pos[0], who.pos[2] - a.pos[2]) < T.glanceRangeM && Math.abs(who.pos[1] - a.pos[1]) < 2.5;
    if (on && a.lookAt && a.lookAt !== who) on = false;
    if (on && !a.lookAt && d?.glance === false) on = false;
    if (!on) {
      // the manner outlasts the pause between lines
      this.hearHold = (this.hearHold || 0) - dt;
      return this.hearHold > 0 && !a.speaking ? this.hearClip : null;
    }
    this.hearHold = T.listenHoldSec;
    if (this.heard !== L) {
      this.heard = L;
      const fam = LISTEN[EMO_TALK[L.emo] ?? ''] || '', pre = this.build === 'f' ? 'listen_f' : 'listen';
      if (!this.hearClip || (fam !== this.hearFam && this.rand() < (fam ? 0.8 : 0.6)) || this.rand() < 0.12) {
        let l = fam ? this.takes(pre, fam) : [];
        if (!l.length || (fam === 'calm' && this.rand() < 0.5)) l = this.takes(pre, '');
        this.hearClip = l.length ? this.vary('hear', l) : null; this.hearFam = fam;
        if (!fam && pre === 'listen' && this.style.gesture >= 0.6 && (L.dur || 0) > 3 && this.rand() < 0.12) this.hearClip = this.clip('listen_think') || this.hearClip;
      }
      // an answer somewhere in the second half of the line
      const emo = L.emo || 'neutral', k = clamp(this.style.gesture, 0.2, 1.2);
      this.reply = null;
      if ((L.dur || 0) > 1.6 && this.rand() < T.replyChance * k) {
        const kind = AGREE.test(emo) ? 'yes' : DOUBT.test(emo) && this.rand() < 0.5 ? 'no' : null;
        const l = kind && this.takes(this.build === 'f' ? 'hear_f' : 'hear', kind);
        if (l?.length) this.reply = { clip: this.vary('reply', l), at: L.dur * (0.4 + this.rand() * 0.4), line: L, t: -1 };
      }
    }
    return this.hearClip;
  },
  // Listening rides on the listener's own posture, or replaces it for those with no strong bearing of their own.
  mixListen(dt, a, P, want, seated, baseName) {
    const k = dt / T.listenFadeSec;
    if (want && want !== this.lisClip) {
      if (!this.lisClip || this.lisW < 0.02) {
        this.lisClip = want; this.lisT = this.rand() * want.dur;
        const own = !seated && !HELD_ARMS.test(baseName) && baseName === this.style.idle && !this.style.keepArms && this.style.gesture >= 0.6 && !(a.held && (a.held.handL || a.held.handR)) && a.data?.fidget !== false;
        this.lisFull = own; this.lisMask = own ? HEAR_FULL : seated || HELD_ARMS.test(baseName) || this.style.keepArms || (a.held && (a.held.handL || a.held.handR)) ? HEAR_HEAD : HEAR;
      } else want = null;
    }
    const w = want ? (this.lisFull ? 1 : clamp(0.35 + this.style.gesture * 0.65, 0.3, 1)) * T.listenWeight : 0;
    this.lisW = this.fresh ? w : (this.lisW || 0) + clamp(w - (this.lisW || 0), -k * (a.speaking ? 2 : 1), k);
    if (this.lisClip && this.lisW > 0.001) {
      this.lisT += dt * this.pace; this.lisClip.sample(this.lisT, this.tmp3, false);
      const W = smooth(this.lisW);
      if (this.lisFull) { const look = P.c[CH.look]; layer(P, this.tmp3, W, this.lisMask, 0.3); P.c[CH.look] = look; }
      else additive(P, this.tmp3, meanOf(this.lisClip), W, this.lisMask);
    }
    const R = this.reply;
    if (R) {
      if (R.t < 0) { if (this.ctx.g?.line !== R.line) this.reply = null; else if (R.line.t >= R.at) { R.t = 0; R.ref = R.clip.frame(0, this.replyRef ||= new Pose()); } }
      else {
        R.t += dt;
        if (R.t >= R.clip.dur) this.reply = null;
        else { R.clip.sample(R.t, this.tmp3, false); R.w = clamp(0.5 + this.style.gesture * 0.6, 0.5, 1.1) * (a.speaking || this.moving || this.gun ? (R.out = Math.max(0, (R.out ?? 1) - dt * 4)) : R.out ?? 1); additive(P, this.tmp3, R.ref, R.w, REPLY); }
      }
    }
  },

  // Per-frame performance state: emphasis, gaze aversion, a tilt of the head.
  perform(dt, a, P, dead) {
    const S = (this.pf ||= { sp: new Float32Array(2), emph: 0, i: 0, line: null, st: null, awayT: 0, ay: 0, ap: 0, wy: 0, wp: 0, shift: 0, shiftTo: 0, shiftT: 2.5 + this.rand() * 4, tilt: 0, tiltTo: 0, arc: 0, nod: 0, beat: 0 });
    const L = a.speaking && !dead ? a.speaking : null, k = clamp(this.style.gesture, 0.25, 1.2), d = a.data;
    const roam = d?.glance !== false && d?.avert !== false && T.avertChance > 0;
    if (L && L !== S.line) {
      S.line = L; S.i = 0; S.st = stresses(L); S.ph = 0;
      while (S.ph < S.st.starts.length && S.st.starts[S.ph] <= (L.t || 0) + 0.25) S.ph++;
      while (S.i < S.st.list.length && S.st.list[S.i].t < (L.t || 0) - 0.1) S.i++;
      S.tiltTo = (this.rand() - 0.5) * 2 * T.speechTiltRad * k;
      if (this.rand() < 0.5) this.face.blink();
      // speakers often look away as they begin a thought
      if (roam && (L.dur || 0) > 2 && this.rand() < T.avertChance * (AVERT[L.emo] ?? 1) * (this.style.gaze ?? 1)) this.avert(L);
      // and sometimes shift their weight with it
      if (this.rand() < 0.3) S.shiftT = Math.min(S.shiftT, 0.2);
    } else if (!L && S.line) { S.line = null; S.tiltTo = 0; S.awayT = 0; }
    if (L) {
      if (!S.st.heard && voiced(L)) S.st = stresses(L);
      const list = S.st.list; let hit = 0;
      while (S.i < list.length && list[S.i].t <= (L.t || 0) + 0.08) { hit = list[S.i].k; S.i++; }
      if (hit) { S.sp[1] += hit * 22 * (0.55 + (L.int ?? 0.6) * 0.7); if (this.rand() < 0.35) S.tiltTo = (this.rand() - 0.5) * 2 * T.speechTiltRad * k; }
      // and again where a new phrase begins
      const st = S.st.starts; let fresh = false;
      while (S.ph < st.length && st[S.ph] <= (L.t || 0) + 0.25) { if (S.ph > 0) fresh = true; S.ph++; }
      if (fresh) {
        const odds = (AVERT[L.emo] ?? 1) * (this.style.gaze ?? 1);
        if (roam && S.awayT <= 0 && L.dur - L.t > 1.2 && this.rand() < T.avertChance * 0.8 * odds) this.avert(L);
        if (this.rand() < 0.55) this.face.blink();
      } else if (roam && S.awayT <= 0 && L.dur - L.t > 1.4 && this.rand() < dt * 0.06 * (AVERT[L.emo] ?? 1) * (this.style.gaze ?? 1)) this.avert(L);
      S.arc = clamp((L.t || 0) / Math.max(0.5, L.dur || 1), 0, 1);
    }
    // emphasis: a quick push that settles
    S.emph = clamp(wobble(S.sp, 0, 0, 13, 0.65, dt), -0.4, 1.3);
    if (S.awayT > 0) { S.awayT -= dt; if (L && L.dur - L.t < 0.6) S.awayT = 0; if (S.awayT <= 0 && this.rand() < 0.5) this.face.blink(); }
    const on = S.awayT > 0 && a.lookAt && !Array.isArray(a.lookAt) ? 1 : 0;
    S.ay = damp(S.ay, S.wy * on, 8, dt); S.ap = damp(S.ap, S.wp * on, 8, dt);
    S.tilt = damp(S.tilt, S.tiltTo, 3, dt);

    // the head follows the melody of the voice: up as pitch rises and before a phrase, down as a statement closes
    const V = L && !this.link && !this.partner && !this.shifted && !/chok|struggl|held|grab|bound/.test(this.baseName || '') && voiced(L); let lift = 0, sway = 0, draw = 0;
    if (V) {
      const tr = V.tr, t = V.t + 0.08, ph = phraseAt(tr, t);
      if (ph) {
        const u = clamp((t - ph.a) / Math.max(0.4, ph.b - ph.a), 0, 1), inside = smooth((t - ph.a + 0.3) / 0.3) * smooth((ph.b + 0.5 - t) / 0.5);
        lift = clamp(pitchAt(tr, t) / 5, -1, 1) * 0.6 + (0.4 - 0.8 * u) * (ph.ask && !ph.wh ? -0.6 : 1) * inside;
        const n = tr.phrases.indexOf(ph);
        sway = ((n + this.seed) & 1 ? 1 : -1) * inside * (0.5 + 0.5 * Math.sin(u * Math.PI));
        // breath drawn in the pause before a phrase
        const nx = t > ph.b ? tr.phrases[n + 1] : n > 0 ? ph : null;
        if (nx) draw = t < nx.a ? smooth((t - nx.a + 0.4) / 0.4) : 1 - smooth((t - nx.a) / 0.8);
      }
    }
    const hk = k * (L ? 0.6 + (L.int ?? 0.6) * 0.6 : 1);
    S.lift = damp(S.lift || 0, lift * hk, 7, dt); S.sway = damp(S.sway || 0, sway * hk, 3, dt); S.draw = damp(S.draw || 0, draw, 8, dt);

    const free = !dead && this.actW < 0.5 && !this.strainOn && !this.gun && !this.aiming && d?.gestures !== false && (this.posture === 'stand' || this.posture === 'sit');
    S.beat = damp(S.beat, free ? S.emph * k : 0, 30, dt);
    S.free = damp(S.free ?? (free ? 1 : 0), free ? 1 : 0, 6, dt);
    const e = S.beat, tilt = free ? S.tilt : 0, mel = T.speechHeadRad * S.free;
    S.nod = e * T.stressNodRad - S.lift * mel;
    S.turn = S.sway * mel * 1.2;
    if (Math.abs(e) < 0.01 && Math.abs(tilt) < 0.002 && Math.abs(S.nod) + Math.abs(S.turn) + S.draw * S.free * 0.02 < 0.002) return;
    const sk = this.sk;
    qaxis(_q, 0, 1, 0, 0, e * T.stressLeanRad - S.draw * S.free * T.speechBreathRad); qmul(P.q, CHEST * 4, P.q, CHEST * 4, _q, 0);
    qeuler(_q, 0, S.nod, S.turn, tilt + S.turn * 0.6); qmul(P.q, HEAD * 4, P.q, HEAD * 4, _q, 0);
    sk.fk(P, CHEST, 14);
    // the hands beat down with the word
    if (this.upW > 0.2 && this.upClip === this.talkClip && Math.abs(e) > 0.02 && this.layerW < 0.3 && !hasIK(a)) {
      qrot(_v, 0, sk.wq, UCHEST * 4, 1, 0, 0);
      for (let i = 0; i < 2; i++) {
        const Lm = sk.limbs[i], w = this.upMask ? this.upMask[Lm.l] : 1;
        if (w < 0.3 || (this.propW > 0.1 && (this.propSide === i || this.propSide === 2))) continue;
        // only hands held out in front take part
        const up = smooth((sk.wp[Lm.e * 3 + 1] - sk.wp[1]) / (0.15 * this.k)); if (up <= 0) continue;
        qaxis(_q, 0, _v[0], _v[1], _v[2], e * T.stressBeatRad * this.upW * w * up); sk.addWorld(P, Lm.l, _q); sk.fkLimb(P, Lm);
      }
    }
  },
  avert(L) {
    const S = this.pf, low = /sad|griev|anxious|afraid|weary|plead/.test(L.emo || '');
    const shot = this.inShot(this.actor || {}), k = T.avertRad * (shot ? T.shotAvert : 1);
    let side = this.rand() < 0.5 ? -1 : 1;
    // in a framed shot the glance goes toward the open side of the face
    if (shot) { const c = this.camSide(); if (Math.abs(c) > 0.15 && Math.abs(c) < 2) side = Math.sign(c); }
    S.awayT = 0.5 + this.rand() * 0.8;
    S.wy = side * k * (0.6 + this.rand() * 0.6);
    S.wp = low ? -k * 0.8 : (this.rand() - 0.4) * k * 0.6;
  },
  // Weight moving from one leg to the other while standing about. Returns true when the hips moved.
  weightShift(dt, a, P) {
    const S = this.pf; if (!S || !T.weightShiftM) return false;
    const d = a.data, ok = this.standing && !this.gun && !this.aiming && !this.turning && this.posture === 'stand' && /^(idle|talk|listen|arms_crossed|hands_hips)/.test(this.baseName || '')
      && d?.shift !== false && d?.fidget !== false && d?.sway !== false && !hasIK(a) && !this.actClip && a.alive !== false;
    const amt = T.weightShiftM * (this.style.sway ?? clamp(this.style.gesture, 0.2, 1.2));
    if (ok) {
      S.shiftT -= dt;
      if (S.shiftT <= 0) { S.shiftT = T.weightShiftEverySec * (0.6 + this.rand() * 0.9); S.shiftTo = S.shiftTo ? (this.rand() < 0.6 ? -S.shiftTo : 0) : this.rand() < 0.5 ? -1 : 1; }
    }
    S.shift = damp(S.shift, ok ? S.shiftTo : 0, ok ? 2.2 : 6, dt);
    if (Math.abs(S.shift) < 0.01) return false;
    const x = S.shift * amt * this.k, r = S.shift * amt * 1.5;
    qrot(_v, 0, this.sk.wq, 0, 1, 0, 0); const l = Math.hypot(_v[0], _v[2]) || 1;
    P.p[0] += (_v[0] / l) * x; P.p[2] += (_v[2] / l) * x; P.p[1] -= Math.abs(x) * 0.3;
    // the hip over the loaded leg rises and the shoulders answer the other way
    qaxis(_q, 0, 0, 0, 1, r); qmul(P.q, HIPS * 4, P.q, HIPS * 4, _q, 0);
    qaxis(_q, 0, 0, 0, 1, -r * 0.8); qmul(P.q, SPINE * 4, P.q, SPINE * 4, _q, 0); qmul(P.q, CHEST * 4, P.q, CHEST * 4, _q, 0);
    qaxis(_q, 0, 0, 0, 1, r * 0.5); qmul(P.q, NECK * 4, P.q, NECK * 4, _q, 0);
    this.sk.fk(P);
    return true;
  },
};
