// Connects what is being said in the view to the bodies that say and hear it.
import * as THREE from './three.js';
import { kit, FACE } from './chars.js';
import { enliven, speakAs, MOVE } from './anim.js';
import { perform } from '../core/visemes.js';
import { guessMood, isThought } from '../core/mood.js';
import { isSelf } from '../core/stage.js';
import { T, F } from '../core/tuning.js';
import { clamp } from '../core/util.js';

const RAISE = FACE.indexOf('raise');

/**
 * Works out the line being spoken this frame. The voice player or the trailer
 * may supply `view.speech` = { who, text, t, track }; otherwise the line on
 * screen is paced from its text. Sets `view.saying`.
 */
export function hear(view, dt) {
  const u = view.m.ui, who = view.speaker, S = view.speech;
  let cur = view.saying;
  if (!who || view.voiceDone) { view.saying = null; view.saidKey = null; return; }
  if (S && S.who === who && S.track) {
    if (cur?.track !== S.track) cur = view.saying = { who, text: S.text, track: S.track, t: 0 };
    cur.t = S.t; view.saidKey = null;
  } else {
    const shown = u?.kind === 'lines' && u.lines[u.i]?.[0] === who ? u.lines[u.i][1] : '';
    const text = (view.voiceWho === who || !shown ? view.line : shown) || view.line || '';
    if (!text || S?.wait) { view.saying = null; return; }
    const key = who + '\u0001' + text;
    if (view.saidKey !== key || !cur) { view.saidKey = key; cur = view.saying = { who, text, t: 0, track: perform(text, null, 0, clamp(text.length / T.mimeCharsPerSec, 0.6, 40)) }; }
    else cur.t += dt;
  }
  cur.mood = view.mood || (cur.guess ??= guessMood(cur.text));
  cur.thought = isThought(cur.mood) || (who !== view.m.w.p.pov && isSelf(who, view.m.w.p.pov));
  cur.over = cur.t > cur.track.dur + 0.15;
}

/** Whether bodies get procedural motion. */
export const lively = () => !kit.coarse;

export function wakeBody(b, name) {
  if (!b.fig || !lively() || b.look.lurk) return null;
  const A = enliven(b.fig, name || '', kit.anims); A.rest = b.idle || 'stand'; return A;
}

/**
 * Per body, per frame. `mine` says this body owns the current line.
 * Leaves `b.speech` and `b.fig.speech` set to what it is saying, or null.
 */
export function embody(view, b, mine, dt, { busy = false, armed = false, look = null } = {}) {
  const f = b.fig, S = view.saying, live = S && !S.over ? S : null;
  b.speech = speakAs(f, mine && live ? live : null);
  const A = f.anim; if (!A) return;
  A.busy = busy; A.arms = !armed && F.gestures;
  const talking = view.m.phase === 'talk' && !!view.m.ui && !view.m.ui.clue;
  A.listen = !mine && live && talking && !live.thought && (b.guest || b.a?.hero || b === view.partner || (look && b.root.position.distanceToSquared(view.bodies.get(view.m.w.p)?.root.position || b.root.position) < 64)) ? live : null;
  if (look) (A.look ||= new THREE.Vector3()).copy(look); else A.look = null;
}

/** Whether this body should keep its own stance and let the acting layer move its hands. */
export const acts = b => !!b.fig?.anim && F.gestures;

/** Face for a speaker or listener. Returns true when it has set the mouth. */
export function faceAct(b, base) {
  const f = b.fig, s = f.speech, face = f.face; if (!face) return false;
  if (RAISE >= 0) {
    let r = base?.raise || 0;
    if (s) { const ph = s.track.phrases[s.phrase]; r += s.stress * MOVE.browGain * (s.thought ? 0.4 : 1) + (ph?.ask && s.t > (ph.t0 + ph.t1) / 2 ? 0.3 : 0); }
    face.want[RAISE] = clamp(r, 0, 1);
  }
  if (!s) return false;
  if (s.phrase !== b.blinked) { if (b.blinked !== undefined && s.phrase >= 0 && face.blink > 0.6 && face.blink < 50 && (s.phrase + s.line.length) % 2) face.blink = 0.05; b.blinked = s.phrase; }
  const g = MOVE.lipGain * (s.voiced ? 1 : 0.85);
  f.mouth(clamp(s.open * g, 0, 1), clamp(s.round * g, 0, 1), clamp(s.wide * g, 0, 1));
  return true;
}
