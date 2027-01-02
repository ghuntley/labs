// Facial performance: emotion that builds and settles over a line, brows and cheeks on stressed words,
// eyes that lead the head and wander while thinking, blinks on changes of thought.
import { clamp, damp, smooth, lerp } from '../core/math.js';
import { MOODS } from '../core/ids.js';
import { ANIM as T } from './tuning.js';
import { Lips, stressAt, clauseAt, wordAt } from './speech.js';

const EXTRA = { wink: 'smirk', yawn: 'bored', puff: 'effort', blow: 'kiss', roar: 'rage', dizzy: 'confused', sleepy: 'bored', embarrassed: 'sad' };
const nz = (t, s) => Math.sin(t * 1.3 + s * 7.1) * 0.5 + Math.sin(t * 2.17 + s * 3.3) * 0.3 + Math.sin(t * 3.71 + s * 1.9) * 0.2;

// How each mood plays out over a line.
// arc: 'build' grows to the end, 'burst' peaks at once and eases, 'swell' peaks mid-line, 'hold'.
// to: [expression, weight] the face drifts toward by the end. with: [expression, weight] mixed in throughout.
// acc: what a stressed word does. look: chance of glancing away. blink: rate.
const P = {};
const def = (moods, o) => { for (const m of moods.split(' ')) P[m] = { arc: 'swell', acc: 'up', look: 0.5, blink: 1, gain: 1, ...o }; };
def('neutral calm', { arc: 'hold', with: ['smile', 0.12] });
def('warm', { arc: 'build', to: ['love', 0.25], acc: 'smile', look: 0.3, blink: 0.8 });
def('tender', { arc: 'build', with: ['smile', 0.2], acc: 'soft', look: 0.35, blink: 0.7, gain: 0.85 });
def('cheerful', { to: ['grin', 0.35], acc: 'smile', gain: 1.1 });
def('excited', { arc: 'build', with: ['surprise', 0.15], acc: 'wide', gain: 1.15, blink: 1.2, look: 0.3 });
def('amused', { to: ['laugh', 0.35], with: ['smirk', 0.25], acc: 'smile' });
def('joking', { to: ['laugh', 0.4], with: ['smirk', 0.3], acc: 'one', gain: 1.1 });
def('triumphant', { arc: 'build', with: ['smirk', 0.2], to: ['laugh', 0.25], acc: 'wide', gain: 1.15 });
def('smug', { to: ['grin', 0.15], acc: 'one', look: 0.4, blink: 0.7 });
def('sly', { arc: 'build', to: ['smirk', 0.35], acc: 'narrow', look: 0.6, blink: 0.6, gain: 0.9 });
def('sarcastic', { with: ['bored', 0.35], to: ['bored', 0.2], acc: 'one', look: 0.7, roll: 1 });
def('flirty', { with: ['love', 0.35], acc: 'one', look: 0.4, blink: 0.6 });
def('grandiose', { arc: 'build', with: ['grin', 0.3], to: ['awe', 0.2], acc: 'wide', gain: 1.15, look: 0.6 });
def('singing', { arc: 'build', with: ['love', 0.2], to: ['grin', 0.3], acc: 'wide', gain: 1.2, look: 0.8 });
def('commanding', { arc: 'hold', with: ['angry', 0.25], acc: 'down', look: 0.1, blink: 0.6, gain: 1.15 });
def('annoyed', { arc: 'build', with: ['bored', 0.2], to: ['disgust', 0.15], acc: 'down', look: 0.6, roll: 1 });
def('angry', { arc: 'build', to: ['rage', 0.3], acc: 'down', look: 0.15, blink: 0.7, gain: 1.15 });
def('furious', { arc: 'burst', with: ['angry', 0.3], acc: 'down', look: 0.05, blink: 0.5, gain: 1.25 });
def('shouting', { arc: 'burst', with: ['effort', 0.2], acc: 'wide', look: 0.1, gain: 1.3 });
def('menacing', { arc: 'build', with: ['angry', 0.35], to: ['smirk', 0.2], acc: 'narrow', look: 0, blink: 0.4, gain: 0.85 });
def('cold', { arc: 'hold', with: ['bored', 0.3], to: ['angry', 0.15], acc: 'narrow', look: 0.1, blink: 0.4, gain: 0.75 });
def('determined', { arc: 'build', to: ['smirk', 0.2], acc: 'down', look: 0.15, blink: 0.6 });
def('urgent', { arc: 'burst', with: ['fear', 0.2], to: ['focus', 0.4], acc: 'wide', look: 0.4, blink: 1.3, gain: 1.15 });
def('afraid', { arc: 'burst', to: ['pleading', 0.2], acc: 'worry', look: 0.8, blink: 1.6 });
def('panicked', { arc: 'burst', with: ['shock', 0.25], acc: 'wide', look: 1, blink: 1.8, gain: 1.2 });
def('anxious', { with: ['pleading', 0.2], to: ['sad', 0.15], acc: 'worry', look: 1, blink: 1.6, gain: 0.9 });
def('desperate', { arc: 'build', with: ['pleading', 0.4], to: ['fear', 0.25], acc: 'worry', look: 0.3, gain: 1.15 });
def('pleading', { arc: 'build', to: ['sad', 0.2], acc: 'worry', look: 0.1, blink: 0.7 });
def('sad', { arc: 'hold', to: ['grief', 0.15], acc: 'worry', look: 0.9, down: 1, blink: 0.7, gain: 0.8 });
def('grieving', { arc: 'build', to: ['cry', 0.3], acc: 'worry', look: 0.9, down: 1, gain: 0.85 });
def('weary', { arc: 'burst', with: ['bored', 0.45], acc: 'soft', look: 0.7, down: 1, blink: 0.6, gain: 0.8 });
def('embarrassed', { base: 'embarrassed', with: ['smile', 0.2], to: ['smile', 0.2], acc: 'worry', look: 1, down: 0.6, blink: 1.5, gain: 0.85 });
def('pained', { arc: 'burst', to: ['sad', 0.3], acc: 'wince', look: 0.5, down: 0.5 });
def('surprised', { arc: 'burst', to: ['confused', 0.3], acc: 'wide', look: 0.1, blink: 0.5, gain: 1.15 });
def('awed', { arc: 'build', to: ['smile', 0.3], acc: 'wide', look: 0.6, up: 1, blink: 0.5, gain: 0.9 });
def('confused', { to: ['surprise', 0.15], acc: 'one', look: 0.8, up: 0.6, blink: 1.3 });
def('disgusted', { arc: 'burst', to: ['angry', 0.2], acc: 'wince', look: 0.6 });
def('bored', { arc: 'hold', acc: 'soft', look: 0.9, roll: 1, blink: 0.6, gain: 0.75 });
def('whisper', { arc: 'hold', with: ['focus', 0.35], acc: 'up', look: 0.8, gain: 0.6 });
export const playOf = m => P[m] || P.neutral;

// What a listener feels on hearing a mood: [expression, weight].
export const HEARD = {
  warm: ['smile', 0.45], tender: ['love', 0.4], cheerful: ['smile', 0.45], excited: ['grin', 0.35], amused: ['smile', 0.5], joking: ['laugh', 0.3], triumphant: ['grin', 0.35],
  smug: ['bored', 0.3], sly: ['focus', 0.4], sarcastic: ['confused', 0.25], flirty: ['embarrassed', 0.4], grandiose: ['bored', 0.25], singing: ['smile', 0.4],
  annoyed: ['confused', 0.25], angry: ['fear', 0.3], furious: ['fear', 0.5], shouting: ['surprise', 0.45], menacing: ['fear', 0.45], cold: ['sad', 0.25],
  commanding: ['focus', 0.4], determined: ['focus', 0.35], urgent: ['surprise', 0.35], afraid: ['fear', 0.3], panicked: ['surprise', 0.4], anxious: ['sad', 0.2],
  desperate: ['sad', 0.4], pleading: ['sad', 0.3], sad: ['sad', 0.4], grieving: ['grief', 0.4], weary: ['sad', 0.2], embarrassed: ['smile', 0.25], pained: ['pain', 0.25],
  surprised: ['surprise', 0.3], awed: ['awe', 0.3], confused: ['confused', 0.25], disgusted: ['disgust', 0.3], whisper: ['focus', 0.35],
};

const add = (F, k, v) => { if (v) F[k] = (F[k] || 0) + v; };
const both = (F, k, v, r = v) => { add(F, k + 'L', v); add(F, k + 'R', r); };

export class Face {
  constructor(life) {
    this.L = life; this.fig = life.fig; this.lips = new Lips(life.fig); this.F = {}; this.w = {}; this.goal = {};
    this.side = life.rand() < 0.5 ? 'L' : 'R';
    this.reset();
  }
  reset() {
    this.w = {}; this.gx = this.gy = this.tx = this.ty = 0; this.lookT = 0; this.away = 0; this.ax = this.ay = 0;
    this.blink = 0; this.bt = -1; this.nextBlink = 1 + this.L.rand() * 3; this.own = false; this.acc = 0; this.slow = 0; this.cl = -1; this.line = null;
    this.after = null; this.afterT = 0; this.feel = 0; this.jaw = 0; this.linger = 0; this.lingerFace = null; this.lingerW = 0; this.lead = 0; this.live = 0;
  }
  blinkNow() { if (this.bt < 0 && this.sinceBlink > 0.6) this.bt = 0; }

  update(dt, a, over, w = 1, jaw = 0) {
    const L = this.L, fig = this.fig, F = this.F, rich = L.rich, S = L.score, line = a.line;
    for (const k in F) delete F[k];
    let base = a.face || 'neutral', bw = a.faceW ?? 1;
    const speaking = !!(line && S && T.on.talk), pl = speaking ? playOf(line.mood) : null;
    const t = line ? line.t || 0 : 0, u = line ? clamp(t / Math.max(0.3, S?.end || line.dur || 1)) : 0;

    if (line !== this.line) {
      if (this.line && this.last) { this.after = { ...this.last }; this.afterT = 0; }
      this.line = line; this.cl = -1; this.last = null;
      if (line && L.rand() < 0.6) this.blinkNow();
      this.away = 0; this.lookT = 0;
    }

    // ---- emotion
    const goal = this.goal; for (const k in goal) delete goal[k];
    const put = (k, v) => { if (!k || k === 'neutral' || v <= 0.005) return; if (EXTRA[k] && !rich) k = EXTRA[k]; goal[k] = (goal[k] || 0) + v; };
    let stress = 0;
    if (speaking) {
      stress = typeof line.stress === 'number' ? clamp(line.stress) : stressAt(S, t);
      const scripted = !line.face && MOODS[line.mood] === base;
      if (scripted && pl.base && rich) base = pl.base;
      let arc = 1;
      const pk = S.peak ? clamp(S.peak[0] / Math.max(0.3, S.end)) : 0.5;
      if (pl.arc === 'build') arc = lerp(0.7, 1.12, smooth(u));
      else if (pl.arc === 'burst') arc = lerp(1.18, 0.78, smooth((u - 0.15) / 0.8));
      else if (pl.arc === 'swell') arc = 0.82 + 0.25 * Math.exp(-(((u - pk) / 0.35) ** 2));
      arc += stress * 0.12;
      const e = bw * arc;
      const mix = (this.mix ||= {}); for (const k in mix) delete mix[k];
      if (base !== 'neutral') mix[base] = Math.min(1.15, e);
      if (scripted || base === 'neutral') {
        const k = 0.5 + (line.power ?? 0.6) * 0.7;
        if (pl.with) mix[pl.with[0]] = (mix[pl.with[0]] || 0) + pl.with[1] * k;
        if (pl.to) mix[pl.to[0]] = (mix[pl.to[0]] || 0) + pl.to[1] * k * smooth((u - 0.35) / 0.65);
        const d = S.dir;
        if (S.laugh) mix.laugh = (mix.laugh || 0) + 0.45 * (0.6 + 0.4 * Math.sin(t * 9));
        if (d.tears) mix.grief = (mix.grief || 0) + 0.3;
        if (d.shy) mix.embarrassed = (mix.embarrassed || 0) + 0.35;
        if (d.dry) mix.bored = (mix.bored || 0) + 0.25;
        if (d.gasp) mix.surprise = (mix.surprise || 0) + 0.5 * (1 - smooth(t / 1.2));
        if (d.strain) mix.effort = (mix.effort || 0) + 0.35;
        if (d.sly) mix.sly = (mix.sly || 0) + 0.25;
        if (d.doubt) mix.confused = (mix.confused || 0) + 0.25;
        if (d.sweet && !d.icy) mix.smile = (mix.smile || 0) + 0.15;
        if (d.icy) mix.focus = (mix.focus || 0) + 0.3;
        if (d.proud) mix.smirk = (mix.smirk || 0) + 0.2;
      }
      this.last = mix;
      for (const k in mix) put(k, mix[k]);
    } else {
      if (base !== 'neutral') { this.lingerFace = base; this.lingerW = bw; this.linger = 0.5; put(base, bw); }
      else if (this.after && this.afterT < T.feelLingerSec) {
        // A feeling outlasts the words that carried it.
        this.afterT += dt; const k = 0.75 * (1 - smooth(this.afterT / T.feelLingerSec));
        for (const n in this.after) put(n, this.after[n] * k);
      } else if (this.linger > 0 && this.lingerFace) { this.linger -= dt; put(this.lingerFace, this.lingerW * 0.6); }
      // Listening colours the face.
      const h = L.heardLine;
      if (h && L.listen > 0.01 && base === 'neutral') {
        const r = L.heardFace || HEARD[h.mood];
        if (r) put(r[0], r[1] * L.listen * smooth(((h.t || 0) - 0.3) / 0.9) * (0.6 + (h.power ?? 0.6) * 0.6) + (L.react || 0) * 0.25);
      }
    }
    if (over && w > 0.01) {
      if (EXTRA[over] && !rich) over = EXTRA[over];
      // A strong scripted expression outranks a mild one from the move, unless the move insists.
      const k = Math.min(1, base !== 'neutral' && w < 0.95 ? w * 0.6 : w);
      for (const n in goal) if (n !== over) goal[n] *= 1 - k * 0.8;
      goal[over] = Math.max(goal[over] || 0, k);
    }
    // Ease between feelings; the rig adds its own smoothing on top.
    for (const k in goal) if (!(k in this.w)) this.w[k] = 0;
    for (const k in this.w) {
      const g = goal[k] || 0; let v = this.w[k];
      v = L.fresh || !T.on.face ? g : damp(v, g, g > v ? T.feelInRate : T.feelOutRate, dt);
      if (!g && v < 0.01) { delete this.w[k]; continue; }
      this.w[k] = v; F[k] = v;
    }

    // ---- mouth
    const gain = pl ? clamp(pl.gain * (0.8 + (line.power ?? 0.6) * 0.35) * (S.dir.hush ? 0.75 : S.dir.loud ? 1.15 : 1), 0.5, 1.3) : 1;
    const mode = this.lips.mode;
    this.lips.update(dt, a, speaking ? S : null, stress, Math.min(1, gain), jaw);
    if (mode === 2 && !this.tuned) { this.tuned = true; if ('speechLife' in fig || fig.speechLife !== undefined) fig.speechLife = T.rigSpeechLife; }

    // ---- life over the expression
    this.sinceBlink = (this.sinceBlink ?? 9) + dt;
    if (rich && T.on.face && (L.lod < 1 || speaking)) {
      const own = mode === 2 ? 0.6 : 1, e = clamp(L.energy || 0.6, 0.3, 1.3);
      this.acc = damp(this.acc, speaking ? stress : (L.react || 0) * 0.5, stress > this.acc ? 22 : 8, dt);
      this.slow = damp(this.slow, this.acc, 5, dt);
      this.jaw = damp(this.jaw, speaking ? this.lips.open : 0, 14, dt);
      const s = this.acc * e * own, sl = this.slow * e * own, o = this.side, q = o === 'L' ? 'R' : 'L';
      if (speaking) {
        const asym = 0.85 + 0.15 * Math.sin(S.seed);
        switch (pl.acc) {
          case 'up': both(F, 'browUp', 0.5 * s, 0.5 * s * asym); add(F, 'eyeWide', 0.2 * s); break;
          case 'wide': both(F, 'browUp', 0.6 * s); add(F, 'eyeWide', 0.4 * s); both(F, 'cheek', 0.15 * sl); break;
          case 'smile': both(F, 'browUp', 0.35 * s, 0.3 * s); both(F, 'cheek', 0.35 * sl); both(F, 'smile', 0.25 * sl); both(F, 'squint', 0.2 * sl); break;
          case 'soft': both(F, 'browIn', 0.3 * sl); both(F, 'browUp', 0.15 * s); add(F, 'lid', 0.08 * sl); break;
          case 'one': add(F, 'browUp' + o, 0.65 * Math.max(s, sl)); add(F, 'browDn' + q, 0.25 * sl); add(F, 'smile' + q, 0.25 * sl); add(F, 'squint' + q, 0.2 * sl); break;
          case 'narrow': both(F, 'squint', 0.35 * sl); both(F, 'browDn', 0.25 * s); add(F, 'lid', 0.1 * sl); break;
          case 'down': both(F, 'browDn', 0.35 * s); add(F, 'sneer', 0.3 * s); both(F, 'squint', 0.15 * sl); add(F, 'flare', 0.5 * sl); both(F, 'lipUp', 0.2 * s); break;
          case 'worry': both(F, 'browIn', 0.4 * Math.max(s, sl)); both(F, 'browUp', 0.2 * s); add(F, 'chin', 0.4 * sl); both(F, 'frown', 0.15 * sl); break;
          case 'wince': both(F, 'squint', 0.4 * s); add(F, 'sneer', 0.3 * s); both(F, 'cheek', 0.25 * s); break;
        }
        // Cheeks and chin work with the jaw.
        const wd = this.lips.w, spread = (wd.I || 0) + (wd.E || 0) * 0.7, round = (wd.O || 0) + (wd.U || 0) + (wd.W || 0);
        if (mode !== 2) {
          both(F, 'cheek', 0.18 * spread); both(F, 'squint', 0.1 * spread + 0.08 * this.jaw);
          if (gain > 1) add(F, 'jawOpen', (gain - 1) * this.jaw * 1.2);
        }
        add(F, 'eyeWide', 0.08 * round * e);
        // Questions lift the brows at the end; exclamations flare.
        const c = clauseAt(S, t);
        if (c) {
          const tail = smooth((t - (c.end - 0.5)) / 0.4) * (1 - smooth((t - c.end - 0.3) / 0.4));
          if (c.q) { both(F, 'browUp', 0.4 * tail, 0.3 * tail); add(F, 'eyeWide', 0.2 * tail); }
          if (c.trail) { add(F, 'lid', 0.12 * tail); both(F, 'browIn', 0.2 * tail); }
          if (c.i !== this.cl) { if (this.cl >= 0 && L.rand() < 0.5) this.blinkNow(); this.cl = c.i; }
        }
        const wd0 = wordAt(S, t);
        if (wd0?.cue === 'gasp') add(F, 'eyeWide', 0.3 * (1 - smooth((t - wd0.t) / 0.8)));
        if (wd0?.cue === 'gross') add(F, 'sneer', 0.4);
        // A breath before speaking.
        if (t < 0.15) add(F, 'flare', 0.3);
      } else if (L.listen > 0.05) {
        const r = (L.react || 0) * L.listen;
        both(F, 'browUp', 0.35 * r, 0.28 * r); add(F, 'eyeWide', 0.15 * r);
        both(F, 'squint', 0.08 * L.listen);
      }
      // Slow drift so a face in conversation never freezes. Idle faces are left to the rig, which saves re-blending them.
      this.live = damp(this.live, speaking || L.listen > 0.05 ? 1 : 0, 3, dt);
      if (this.live > 0.02) {
        const d1 = nz(L.t * 0.5, L.seed) * this.live, d2 = nz(L.t * 0.37, L.seed + 4) * this.live;
        add(F, 'browUp' + o, Math.max(0, d1) * 0.12); add(F, 'browUp' + q, Math.max(0, d1) * 0.08);
        add(F, 'smile' + q, Math.max(0, d2) * 0.08); both(F, 'squint', Math.max(0, -d2) * 0.1);
      }

      // ---- eyes
      this.eyes(dt, a, S, pl, t, F);
      if (jaw > 0.01) F.jawOpen = (F.jawOpen || 0) + jaw;
    } else if (rich && jaw > 0.01) F.jawOpen = jaw;

    // ---- blinks
    const asleep = goal.sleep > 0.5;
    if (!rich || (T.on.face && this.own)) {
      this.nextBlink -= dt * (pl ? pl.blink : 1);
      if (this.nextBlink <= 0 && this.bt < 0) this.bt = 0;
    } else if (rich && T.on.face && this.bt >= 0) {
      // Take over blinking once a motivated blink is wanted, so the two never double up.
      this.own = true;
    }
    if (this.bt >= 0) {
      this.bt += dt; const slowB = pl && pl.blink < 0.8 ? 1.4 : 1, x = this.bt / slowB;
      this.blink = x < 0.06 ? x / 0.06 : x < 0.1 ? 1 : clamp(1 - (x - 0.1) / 0.13);
      if (x > 0.23) { this.bt = -1; this.blink = 0; this.sinceBlink = 0; this.nextBlink = L.rand() < 0.15 ? 0.12 : 2.2 + L.rand() * 3.3; }
    }
    if ((!rich || this.own) && !asleep) F.blink = this.blink;
    else if (!rich) F.blink = 0;
    fig.face?.(F);
  }

  eyes(dt, a, S, pl, t, F) {
    const L = this.L, R = L.rand;
    this.lookT -= dt;
    if (pl) {
      // Speakers glance away to gather a thought and come back to land it.
      const nearPeak = S.peak && Math.abs(t - S.peak[0]) < 0.35, ending = t > S.end - 0.45;
      if (this.away > 0) { this.away -= dt; if (this.away <= 0 || nearPeak || ending) { this.away = 0; this.tx = this.ty = 0; this.lookT = 0.8 + R() * 1.2; if (R() < 0.5) this.blinkNow(); } }
      else if (this.lookT <= 0) {
        this.lookT = 0.5 + R() * 0.9;
        const c = clauseAt(S, t), early = c && t - c.t < 0.5;
        if (!nearPeak && !ending && S.dur > 1.2 && R() < pl.look * (early ? 0.8 : 0.35)) {
          this.away = 0.45 + R() * 0.6; const sd = R() < 0.5 ? 1 : -1;
          this.tx = sd * (0.16 + R() * 0.14); this.ty = pl.down ? -0.16 * pl.down - 0.04 : pl.up ? 0.14 * pl.up + 0.03 : pl.roll ? 0.16 : (R() - 0.3) * 0.16;
          if (pl.roll) this.tx *= 0.5;
          if (R() < 0.6) this.blinkNow();
        } else { this.tx = (R() - 0.5) * 0.07; this.ty = (R() - 0.5) * 0.04; }
      }
    } else {
      this.away = 0;
      if (this.lookT <= 0) {
        // Listeners scan between the speaker's eyes and mouth.
        this.lookT = 0.4 + R() * 1.1;
        const k = R(); this.tx = k < 0.4 ? 0.035 : k < 0.8 ? -0.035 : 0; this.ty = k < 0.8 ? 0.01 : -0.06;
        if (L.listen < 0.1) { this.tx = this.ty = 0; }
      }
    }
    // Eyes arrive before the head does.
    const lead = clamp(((L.goalYaw || 0) - L.lookYaw) * 0.6, -0.35, 0.35), leadY = clamp(-((L.goalPitch || 0) - L.lookPitch) * 0.5, -0.2, 0.2);
    if (Math.abs(lead) > 0.25 && Math.abs(this.lead) <= 0.25) this.blinkNow();
    this.lead = lead;
    const tracked = L.gazeAt && this.fig.gaze;
    this.gx = damp(this.gx, this.tx, 30, dt); this.gy = damp(this.gy, this.ty, 30, dt);
    this.ax = damp(this.ax, this.away > 0 ? this.tx : 0, 6, dt); this.ay = damp(this.ay, this.away > 0 ? this.ty : 0, 6, dt);
    F.lookX = this.gx + (tracked ? 0 : lead); F.lookY = this.gy + (tracked ? 0 : leadY);
  }
}
