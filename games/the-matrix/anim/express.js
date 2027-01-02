// Facial performance, mixed into Animator: feeling that gathers and fades through a line, brows and lids
// that move with the stressed words and the pitch of the voice, the answers of a listener, and the small
// movements of a face at rest. Fills this.face.perf, which face.js sends to the figure.
import { EMOTION_FACE } from '../core/vocab.js';
import { clamp, damp, smooth, noise } from './math.js';
import { stresses } from './act.js';
import { voiced, beatAt, beatIndex, phraseAt, pitchAt, SHAPES } from './lips.js';
import { TUNE as T } from './tuning.js';

// Richer expressions for each emotion, used when the figure has them: [expression, share].
const SHADE = {
  urgent: ['shout', 0.3], shouting: ['shout', 0.6], furious: ['shout', 0.35], desperate: ['worry', 0.9], confused: ['doubt', 0.8], sarcastic: ['contempt', 0.5],
  smug: ['contempt', 0.4], cold: ['contempt', 0.35], anxious: ['worry', 0.8], pleading: ['worry', 0.6], afraid: ['worry', 0.3], weary: ['tired', 0.8],
  amused: ['laugh', 0.3], joking: ['laugh', 0.25], determined: ['resolve', 0.7], commanding: ['resolve', 0.5], pained: ['wince', 0.6], tender: ['relief', 0.4],
};
// How feeling moves through a line: [at the start, at its height, at the end].
const ARC = { rise: [0.7, 1.08, 1], burst: [1.15, 0.9, 0.7], fall: [1, 0.85, 0.75], even: [0.85, 1, 0.9] };
const ARC_OF = { angry: 'rise', furious: 'rise', desperate: 'rise', triumphant: 'rise', awed: 'rise', pleading: 'rise', determined: 'rise', amused: 'rise', joking: 'rise',
  surprised: 'burst', confused: 'burst', shouting: 'burst', panicked: 'burst', disgusted: 'burst', weary: 'fall', sad: 'fall', pained: 'fall' };
// Expressions that hold the jaw open give way while words are being formed.
const GAPES = { rage: 0.55, surprise: 0.6, awe: 0.75, fear: 0.85, grief: 0.85, pain: 0.85, effort: 0.8 };
// How much of the plain expression each emotion keeps.
const KEEP = { desperate: 0.6, urgent: 0.7, confused: 0.8, reverent: 0.7, cold: 0.8 };
const GAPES2 = { shout: 0.5, laugh: 0.65, strain: 0.8 };
// How a listener's face answers what is said.
const ECHO = { amused: ['smile', 0.35], joking: ['smile', 0.4], warm: ['smile', 0.3], tender: ['smile', 0.25], sad: ['sad', 0.3], grieving: ['sad', 0.4], surprised: ['surprise', 0.3],
  angry: ['focus', 0.4], furious: ['fear', 0.3], menacing: ['fear', 0.25], panicked: ['fear', 0.3], awed: ['awe', 0.25], triumphant: ['smile', 0.35], confused: ['focus', 0.3],
  sarcastic: ['smirk', 0.25], urgent: ['focus', 0.35], desperate: ['sad', 0.25], pained: ['sad', 0.3], commanding: ['focus', 0.3], shouting: ['fear', 0.25],
  anxious: ['focus', 0.2], afraid: ['fear', 0.2], disgusted: ['disgust', 0.15], smug: ['focus', 0.2], pleading: ['sad', 0.2] };

// Manners of speaking. hold: actions kept through the line. beat: ways of marking a stressed word, used in turn.
// '1' after a name means this face's favoured side, '2' the other.
const MANNER = {
  plain: { hold: { browUp: 0.08 }, beat: [{ browUp: 0.7, widen: 0.25 }, { browOuter1: 0.8, browUp: 0.3 }, { browInner: 0.4, browUp: 0.4 }, { browDown: 0.3, squint: 0.2 }] },
  calm: { hold: { lid: 0.04 }, beat: [{ browUp: 0.5 }, { browOuter1: 0.6, browUp: 0.2 }, { browInner: 0.3, lid: 0.08 }] },
  warm: { hold: { cheek: 0.25, smileC: 0.2 }, beat: [{ browUp: 0.65, cheek: 0.2 }, { browInner: 0.45, browUp: 0.3 }, { cheek: 0.35, squint: 0.2, smileC1: 0.3 }] },
  soft: { hold: { browInner: 0.3, smileC: 0.12, lid: 0.06 }, beat: [{ browInner: 0.4, browUp: 0.3 }, { cheek: 0.25, browUp: 0.3 }] },
  merry: { hold: { cheek: 0.35, squint: 0.15, smileC: 0.25 }, beat: [{ browUp: 0.7, cheek: 0.3 }, { squint: 0.35, cheek: 0.4, smileC: 0.3 }, { browOuter1: 0.9, smileC1: 0.4 }] },
  wry: { hold: { browOuter1: 0.6, smileC1: 0.3, lid: 0.1 }, beat: [{ browOuter1: 0.5, browUp1: 0.5, smileC1: 0.3 }, { squint2: 0.4, sneer1: 0.2, browDown2: 0.3 }] },
  cold: { hold: { lid: 0.06, browDown: 0.08 }, beat: [{ browDown: 0.25, squint: 0.12 }, { browOuter1: 0.6 }, { widen: 0.2, browDown: 0.15 }] },
  threat: { hold: { browDown: 0.25, sneer1: 0.2, widen: 0.1 }, beat: [{ browDown: 0.4, sneer1: 0.35, widen: 0.25 }, { squint: 0.4, lipUp: 0.2 }] },
  hot: { hold: { browDown: 0.3, flare: 0.4, sneer1: 0.2 }, beat: [{ browDown: 0.5, sneer: 0.35, flare: 0.5, widen: 0.3 }, { browDown: 0.4, lipUp: 0.3, squint: 0.3, stretch: 0.3 }] },
  firm: { hold: { browDown: 0.08, widen: 0.1 }, beat: [{ browDown: 0.3, widen: 0.2 }, { browUp: 0.6, widen: 0.25 }, { browDown: 0.25, squint: 0.1, flare: 0.4 }] },
  haste: { hold: { browInner: 0.25, widen: 0.2, browUp: 0.15 }, beat: [{ browUp: 0.7, widen: 0.35 }, { browInner: 0.5, browDown: 0.2 }, { browDown: 0.35, widen: 0.3 }] },
  dread: { hold: { browInner: 0.4, widen: 0.3, stretch: 0.15 }, beat: [{ browInner: 0.5, browUp: 0.5, widen: 0.35 }, { stretch: 0.35, browInner: 0.4, squint: 0.2 }] },
  plea: { hold: { browInner: 0.5, widen: 0.3, browUp: 0.2 }, beat: [{ browInner: 0.5, browUp: 0.6, widen: 0.3 }, { stretch: 0.4, browInner: 0.4, browDown: 0.25 }] },
  fret: { hold: { browInner: 0.35 }, beat: [{ browInner: 0.5, browUp: 0.4 }, { squint: 0.3, browInner: 0.3, browDown: 0.2 }, { browUp: 0.6, widen: 0.2 }] },
  low: { hold: { browInner: 0.4, lid: 0.1, frown: 0.2 }, beat: [{ browInner: 0.5, chin: 0.3 }, { squint: 0.3, browInner: 0.4, frown: 0.3 }] },
  hurt: { hold: { squint: 0.3, browInner: 0.3, sneer1: 0.2 }, beat: [{ squint: 0.5, sneer: 0.3, stretch: 0.3 }, { browInner: 0.5, squint1: 0.5, lipUp1: 0.3 }] },
  spent: { hold: { lid: 0.15, browInner: 0.15 }, beat: [{ browUp: 0.5, browInner: 0.3 }, { lid: 0.12, frown: 0.25 }] },
  wonder: { hold: { browUp: 0.3, widen: 0.25 }, beat: [{ browUp: 0.6, widen: 0.35 }, { browInner: 0.4, browUp: 0.4 }] },
  doubt: { hold: { browOuter1: 0.6, browDown2: 0.25, squint2: 0.2 }, beat: [{ browUp: 0.7, widen: 0.2 }, { browDown: 0.35, squint: 0.35 }, { browUp1: 0.8, browOuter1: 0.5 }] },
  scorn: { hold: { sneer1: 0.35, squint: 0.2 }, beat: [{ sneer: 0.4, squint: 0.3, lipUp: 0.2 }, { browDown: 0.4, sneer1: 0.4 }] },
  hush: { hold: { browInner: 0.15, widen: 0.1 }, beat: [{ browUp: 0.45 }, { browInner: 0.35 }] },
};
const MANNER_OF = { neutral: 'plain', calm: 'calm', warm: 'warm', tender: 'soft', amused: 'merry', joking: 'merry', triumphant: 'merry', smug: 'wry', sarcastic: 'wry',
  cold: 'cold', menacing: 'threat', angry: 'hot', furious: 'hot', shouting: 'hot', determined: 'firm', commanding: 'firm', urgent: 'haste', afraid: 'dread', panicked: 'dread',
  desperate: 'plea', anxious: 'fret', pleading: 'fret', sad: 'low', grieving: 'low', pained: 'hurt', weary: 'spent', awed: 'wonder', surprised: 'wonder', reverent: 'wonder',
  confused: 'doubt', disgusted: 'scorn', whisper: 'hush' };
// On figures without single actions, the nearest expression for each.
const STANDIN = { browUp: ['surprise', 0.22], browOuter: ['surprise', 0.15], widen: ['surprise', 0.3], browInner: ['sad', 0.35], browDown: ['focus', 0.6], squint: ['focus', 0.4],
  cheek: ['smile', 0.3], smileC: ['smile', 0.4], sneer: ['disgust', 0.3], frown: ['sad', 0.3] };
// Small things a resting face does.
const IDLE = [{ press: 0.5, chin: 0.2 }, { browUp: 0.35 }, { squint: 0.3, browDown: 0.15 }, { smileC1: 0.2 }, { mouthLeft: 0.12, press: 0.3 }, { browInner: 0.25 }, { flare: 0.5 }];
const I_A = SHAPES.indexOf('A'), I_E = SHAPES.indexOf('E'), I_I = SHAPES.indexOf('I'), I_O = SHAPES.indexOf('O'), I_M = SHAPES.indexOf('M'), I_S = SHAPES.indexOf('S'), I_F = SHAPES.indexOf('F');
const NARROWS = /^(squint|lid|browDown)/;
const PARTS = /^(stretch|lipUp|lipDown|sneer|chin|smileC)/;
const hash = n => { const s = Math.sin(n * 91.7 + 17.3) * 43758.5453; return s - Math.floor(s); };

export const expressing = {
  faceLife(dt, a) {
    const F = this.face, S = this.pf, fig = this.fig;
    if (F.rich === undefined) { F.rich = !!(fig.faceChannels || (fig.face && typeof fig.face.lean === 'number')); F.wide = this.style.mouth ?? 1; F.brow = !!fig.face?.K?.morphs?.browUp; }
    const L = a.speaking && !this.dead && !a.speaking.bark ? a.speaking : null;
    const g = this.ctx.g, gl = g?.line;
    // listening counts whenever the eyes are on the speaker, even where the body keeps still
    const H = !L && gl && gl.actorRef && gl.actorRef !== a && (this.lisW > 0.1 || (a.lookAt === gl.actorRef && a.data?.listen !== false && !gl.bark)) ? gl : null;
    F.hears = !!H;
    const near = (this.ctx.dist ?? 0) < T.faceNearM;
    if (!F.perf && !L && !H && !(near && F.rich && T.faceIdle > 0)) return;
    const O = (F.perf ||= { gain: 1, x: {}, cur: {}, echo: null, echoW: 0, shade: null, shadeW: 0, of: null, linger: null, lingerW: 0, lingerT: 0,
      talk: 0, idleT: 3 + this.rand() * 6, idle: null, idleU: 0, after: 0, t: this.rand() * 100, line: null, salt: 0 });
    const X = O.x, C = O.cur; for (const k in X) X[k] = 0;
    O.shade = null; O.echo = null;
    if (!S || this.dead || !T.faceLife || this.lod > 0) { O.gain = 1; O.linger = null; for (const k in C) delete C[k]; F.slow = 1; return; }
    const k = (this.style.face ?? clamp(0.7 + this.style.gesture * 0.35, 0.7, 1.1)) * T.faceLifeGain, rich = F.rich, one = this.seed & 1 ? 'L' : 'R', two = one === 'L' ? 'R' : 'L';
    O.t += dt;
    const add = (set, w) => {
      if (w <= 0.005) return;
      for (const n in set) {
        const c = n[n.length - 1], key = c === '1' ? n.slice(0, -1) + one : c === '2' ? n.slice(0, -1) + two : n;
        X[key] = (X[key] || 0) + set[n] * w;
      }
    };
    const put = (n, w) => { if (w > 0.005) X[n] = (X[n] || 0) + w; };

    if (L) {
      if (O.line !== L) { O.line = L; O.salt = Math.floor(this.rand() * 97); }
      const V = voiced(L), tr = F.line === L ? F.track : V?.tr, st = S.line === L ? S.st : stresses(L);
      const rate = V ? V.rate : 1, t = V ? V.t / rate : L.t || 0;
      const emo = L.emo || 'neutral', int = L.int ?? 0.6, Mn = MANNER[MANNER_OF[emo] || 'plain'];
      // feeling gathers, bursts or fades through the line and peaks on its stresses
      const u = S.line === L ? S.arc : 0, A = ARC[ARC_OF[emo] || 'even'];
      const arc = u < 0.55 ? A[0] + (A[1] - A[0]) * smooth(u / 0.55) : A[1] + (A[2] - A[1]) * smooth((u - 0.55) / 0.45);
      const beat = beatAt(st.list, t, T.browLeadSec, T.browFallSec), bi = beatIndex(st.list, t);
      const ph = tr ? phraseAt(tr, t * rate) : null;
      const inWords = ph ? smooth((t * rate - ph.a + 0.15) / 0.15) * smooth((ph.b + 0.2 - t * rate) / 0.2) : 1;
      O.talk = damp(O.talk, inWords, 10, dt);
      const own = !L.face && EMOTION_FACE[emo] === a.face;
      const gape = own && GAPES[a.face] ? 1 - (1 - GAPES[a.face]) * O.talk * (1 - 0.5 * beat) : 1;
      O.gain = damp(O.gain, (arc + beat * 0.12) * gape * (own ? KEEP[emo] || 1 : 1), 10, dt);
      O.of = a.face;
      const sh = rich && own && SHADE[emo];
      if (sh) { O.shade = sh[0]; O.shadeW = sh[1] * (GAPES2[sh[0]] ? 1 - (1 - GAPES2[sh[0]]) * O.talk : 1); }
      if (own && a.face !== 'neutral') { O.linger = a.face; O.lingerW = (a.faceW ?? 1) * 0.45; O.lingerT = T.faceLingerSec; }
      O.after = 1; F.slow = emo === 'weary' || emo === 'sad' || emo === 'tender' ? 1.4 : 1;

      const amt = k * (0.7 + int * 0.7);
      add(Mn.hold, amt * (0.6 + 0.4 * arc) * (0.85 + 0.3 * noise(O.t * 0.7, 11)));
      if (bi >= 0 && beat > 0) {
        // not every stress reaches the brows, and no two in a row look alike
        const h = hash(bi + O.salt), pick = Mn.beat[(bi + O.salt + (h < 0.3 ? 1 : 0)) % Mn.beat.length];
        add(pick, Math.min(1.15, beat * 1.35 * amt) * (h < 0.12 ? 0.5 : 0.85 + 0.3 * h));
      }
      if (rich) X.emphasis = clamp(beat, 0, 1) * Math.min(1, k) * (0.5 + int * 0.6);
      // brows ride the pitch of the voice
      if (tr?.voiced) { const p = pitchAt(tr, t * rate + 0.05) / 6; if (p > 0) put('browUp', Math.min(1, p) * 0.45 * amt * O.talk); else put('browDown', Math.min(1, -p) * 0.12 * amt * O.talk); }
      // questions: the brows go up for a yes-or-no, down for a "why"
      const asks = ph && tr.voiced ? ph.ask : st.ask;
      if (asks) {
        const a0 = ph && tr.voiced ? ph.a / rate : 0, b0 = ph && tr.voiced ? ph.b / rate : L.dur || 1, w = smooth(((t - a0) / Math.max(0.3, b0 - a0) - 0.35) / 0.5);
        const wh = ph?.wh;
        if (wh) { put('browDown', 0.3 * w * k); put('squint', 0.2 * w * k); } else { put('browUp', 0.6 * w * k); put('widen', 0.2 * w * k); }
      }
      if (S.awayT > 0) { put('squint', 0.15); put('browInner', 0.2); }
      // between phrases the lips may press together
      if (tr && ph && t * rate > ph.b + 0.15 && t * rate < tr.end) put('press', 0.35 * k);
      // cheeks and lids follow the mouth
      if (rich && F.lipOn) { const w = F.lip; put('cheek', (w[I_E] + w[I_I] + w[I_S] * 0.6) * 0.18); put('widen', (w[I_A] + w[I_O]) * 0.08); put('press', w[I_M] * 0.3); }
      if (rich) X.asym = (this.seed & 1 ? 1 : -1) * (0.15 + 0.2 * beat);
    } else {
      O.line = null; O.talk = damp(O.talk, 0, 6, dt); F.slow = 1;
      // a held expression is never quite still
      const live = a.face && a.face !== 'neutral' && a.face !== 'sleep' && near ? 1 + 0.04 * (noise(O.t * 0.5, 5) + 0.3) : 1;
      O.gain = damp(O.gain, live, 4, dt); if (live === 1 && Math.abs(O.gain - 1) < 0.005) O.gain = 1;
      // the lips settle together after speaking
      if (O.after > 0) { O.after = Math.max(0, O.after - dt / 0.9); put('press', 0.4 * Math.sin(O.after * Math.PI) * k); }
      // what was felt fades after the line has ended
      if (O.linger) {
        O.lingerT -= dt;
        if (O.lingerT <= 0 || (a.face && a.face !== 'neutral')) O.linger = null;
        else { O.echo = O.linger; O.echoW = O.lingerW * smooth(O.lingerT / T.faceLingerSec); }
      }
      if (H && !O.linger) {
        const E = ECHO[H.emo], u = clamp((H.t || 0) / Math.max(0.5, H.dur || 1), 0, 1), grow = smooth((u - 0.2) / 0.5), int = H.int ?? 0.6;
        const V = voiced(H), t = (V ? V.t / V.rate : H.t || 0) - T.hearLagSec, st = stresses(H);
        // what the speaker leaned on lands a moment later
        const beat = beatAt(st.list, t, 0.2, 0.8), bi = beatIndex(st.list, t), h = hash(bi * 3.1 + this.seed);
        if (E && grow > 0) { O.echo = E[0]; O.echoW = Math.round(E[1] * grow * k * int * 1.4 * 40) / 40; }
        const hard = /angry|furious|menac|cold|commanding|shouting/.test(H.emo || ''), w = k * grow * (0.6 + int * 0.6);
        if (hard) { put('press', 0.3 * w); put('browDown', 0.18 * w); }
        else if (/sad|griev|desperate|pained|anxious|afraid|panick|plead/.test(H.emo || '')) { put('browInner', 0.35 * w); put('frown', 0.12 * w); }
        else if (/amused|joking|warm|tender|triumphant/.test(H.emo || '')) { put('cheek', 0.25 * w); put('smileC', 0.15 * w); }
        if (this.reply?.t > 0) put(/_no/.test(this.reply.clip.name) ? 'browDown' : 'browUp', 0.3);
        if (beat > 0 && h < 0.6) { const b = beat * k * (0.5 + int * 0.6); if (hard) { put('browDown', 0.25 * b); put('squint', 0.2 * b); } else if (h < 0.35) { put('browUp', 0.45 * b); put('widen', 0.12 * b); } else put('browInner', 0.3 * b); }
        // a question asked of you lifts the brows
        if (st.ask && H.actorRef.lookAt === a) put('browUp', 0.35 * k * smooth((u - 0.7) / 0.3));
      } else if (!H && rich && near && T.faceIdle > 0 && !this.gun && this.actW < 0.5 && a.face !== 'sleep' && a.data?.fidget !== false) {
        // at rest
        if (O.idle) {
          O.idleU += dt / O.idleLen;
          if (O.idleU >= 1) O.idle = null; else add(O.idle, Math.sin(O.idleU * Math.PI) ** 2 * T.faceIdle * k);
        } else if ((O.idleT -= dt * clamp(this.style.gaze ?? 1, 0.3, 1.3)) <= 0) {
          O.idle = IDLE[Math.floor(this.rand() * IDLE.length)]; O.idleU = 0; O.idleLen = 0.9 + this.rand() * 1.2; O.idleT = 4 + this.rand() * 8;
        }
      }
    }
    // the brows lift a little with a wide shift of the eyes
    const G = this.gz;
    if (G && rich && near && G.jolt > 0.3) put('browUp', (G.jolt - 0.3) * 0.4);

    // ease every channel, so nothing switches on or off
    for (const n in X) if (C[n] === undefined) C[n] = 0;
    for (const n in C) {
      const to = X[n] || 0, fast = n === 'emphasis' || n === 'asym' || n === 'cheek';
      let v = this.fresh ? to : damp(C[n], to, fast ? 30 : Math.abs(to) > Math.abs(C[n]) ? 22 : 7, dt);
      if (Math.abs(v) < 0.004 && !to) { delete C[n]; X[n] = 0; continue; }
      C[n] = v; X[n] = v;
    }
    if (rich) {
      // nothing pulls the lips apart while they meet
      const shut = F.lipOn ? Math.max(F.lip[I_M], F.lip[I_F]) : 0, W = F.w;
      const narrow = Math.min(0.6, (W.focus + W.angry + W.rage + W.effort + W.pain + W.grief + W.disgust) * 0.6);
      for (const n in X) {
        if (n === 'asym' || !X[n]) continue;
        let v = X[n] * (n.startsWith('browUp') || n.startsWith('browOuter') ? 1.25 : 1);
        if (shut > 0 && PARTS.test(n)) v *= 1 - shut;
        // eyes already narrowed by the expression underneath have little room left
        else if (narrow && NARROWS.test(n)) v *= 1 - narrow;
        X[n] = Math.min(1, v);
      }
      return;
    }
    // fold single actions into the expressions this figure has
    for (const n in X) X[n] = 0;
    for (const n in C) {
      const sided = /[LR]$/.test(n), b = sided ? n.slice(0, -1) : n, m = STANDIN[b]; if (!m) continue;
      if (F.brow && (b === 'browUp' || b === 'browOuter')) { X.browUp = Math.min(0.8, (X.browUp || 0) + C[n] * (sided ? 0.5 : 1)); continue; }
      X[m[0]] = Math.min(0.3, (X[m[0]] || 0) + C[n] * m[1] * (sided ? 0.5 : 1));
    }
  },
};
