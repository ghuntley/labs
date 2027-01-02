// Fitting held props into moves that scenes write for themselves.
// Such a move is taken to handle the prop when it closes the right hand round something, or moves that arm alone.
import { norm, add, sub, perp, put, grasp, propNow, phoneHold, pageHold, dirOf } from './holding.js';

const CLOSED = new Set(['glass', 'can', 'cup', 'grip', 'phone', 'pinch', 'nip', 'trigger', 'fist', 'hook', 'smoke', 'page', 'wand', 'ball']);
const ONE_ARM = /^(armR|sideR)$/;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const closed = a => !!a && (Array.isArray(a.g) ? a.g[2] > 0.55 : CLOSED.has(a.g));
const target = (P, i) => (P.aim[i] && !P.aim[i].wrist ? P.aim[i].to : P.grip(i));

/** Whether a scene's move, just evaluated into P, holds the prop H its own way. */
export function handles(P, mv, H) {
  if (mv.owns !== undefined) return !!mv.owns && (mv.owns === true || mv.owns.includes(H.kind));
  if (P.held[1] <= 0.5 && P.held[0] <= 0.5) return false;
  if (ONE_ARM.test(mv.mask)) return P.held[1] > 0.5;
  const L = P.aim[0], R = P.aim[1];
  // things carried in both arms stay between them only while the hands are together
  if (H.kind === 'box' || H.kind === 'ball') return P.held[0] > 0.5 && P.held[1] > 0.5 && dist(P.grip(0), P.grip(1)) < 0.6 && (closed(L) || closed(R) || !!mv.legacy);
  if (H.kind === 'hang' || H.kind === 'staff' || H.kind === 'back') return closed(R) && R.g !== 'fist' && R.g !== 'cup';
  if (H.kind === 'sheet') return closed(R) && /pinch|nip|page|grip/.test(R.g);
  if (closed(R)) return true;
  // written for the left hand: the right one takes that place
  if (closed(L) && H.kind !== 'tray' && /glass|can|phone|trigger|pinch|nip/.test(L.g)) { swapHands(P); return true; }
  return false;
}

/** Exchanges what the two hands are doing, each keeping to its own side. */
function swapHands(P) {
  const L = P.aim[0], R = P.aim[1], m = v => [-v[0], v[1], v[2]], c = P.at('upperChest')[0];
  const flip = v => [2 * c - v[0], v[1], v[2]];
  const to = target(P, 0);
  // the right hand comes across toward where the left was, as far as is comfortable
  const at = [Math.min(to[0], c + 0.02), to[1], to[2]];
  if (R) P.hand(0, flip(target(P, 1)), { f: m(R.f), p: m(R.p), e: m(R.e), g: R.g || 'relaxed' });
  else P.hang(0);
  P.hand(1, at, { f: m(L.f), p: m(L.p), e: m(L.e), g: L.g });
}

/** A target brought in level toward the shoulder until the arm reaches it, so that a hand sent to a table stays on top of it. */
function within(P, i, to) {
  const sh = P.at(i ? 'upperArmR' : 'upperArmL'), max = P.armLen + P.m.palm[0] * 0.6, dy = to[1] - sh[1], dx = to[0] - sh[0], dz = to[2] - sh[2];
  const flat = Math.hypot(dx, dz), room = Math.sqrt(Math.max(0, max * max - dy * dy));
  if (flat <= room || room < max * 0.4) return to;
  return [sh[0] + dx / flat * room, to[1], sh[2] + dz / flat * room];
}
/** Puts hands back where a seated move sent them after the sitter's bearing has shifted the torso. */
export function replace(P, aims) {
  for (let i = 0; i < 2; i++) {
    const a = aims[i]; if (!a) continue;
    P.hand(i, a.wrist ? a.to : within(P, i, a.to), { f: a.f, p: a.p, e: a.e, g: a.g || undefined, wrist: a.wrist });
  }
}

/** Squares the prop with the hand that a scene's move placed. */
export function tidy(P, A, H) {
  if (!H?.c || P.pin || P.held[1] <= 0.5) return;
  const a = P.aim[1], e = a?.e || [-0.6, -1, -0.3], now = propNow(P, H), f = P.dir('handR', -1, 0, 0), to = target(P, 1);
  switch (H.kind) {
    case 'cup': {
      // drinks stay level unless the move plainly tips them
      if (now.up[1] < 0.3) return;
      const up = norm([now.up[0] * 0.4, 1, now.up[2] * 0.4]), off = sub(now.at, P.grip(1));
      // keep the height asked for even when the arm falls short
      grasp(P, H, add(within(P, 1, to), off), up, f, { e });
      return;
    }
    case 'phone': {
      const F = P.m.face, ear = P.on('head', -Math.abs(F.ear[0]), F.ear[1], F.ear[2]);
      if (dist(to, ear) < 0.2) phoneHold(P, A);
      return;
    }
    case 'pen': {
      // the point goes where the fingers were sent
      if (f[1] > 0.2) return;
      const up = norm(dirOf(P, 0.45, -1, 0.35)), tip = add(within(P, 1, to), [0, -0.02, 0]);
      grasp(P, H, add(tip, up, -H.top), up, dirOf(P, 0.6, -0.3, 0.8), { e });
      return;
    }
    case 'sheet': {
      const both = P.held[0] > 0.5 && dist(P.grip(0), P.grip(1)) < 0.5, g = P.grip(1), l = P.grip(0);
      const at = both ? [(g[0] + l[0]) / 2, (g[1] + l[1]) / 2 + 0.04, (g[2] + l[2]) / 2] : add(g, [H.W * 0.3, H.L * 0.2, 0]);
      const eye = P.F('nasion'), face = norm(add(norm(sub(eye, at)), dirOf(P, 0, 0, -1), 0.6));
      pageHold(P, A, at, face, { both, e });
      return;
    }
    case 'food': put(P, H, now.at, [0, 1, 0], perp(f, [0, 1, 0]), { e }); return;
  }
}
