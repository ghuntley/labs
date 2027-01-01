// Procedural poses. Negative x rotation swings a hanging limb forward.
import { clamp, lerp, easeOut, smooth } from '../util.js';
const S = Math.sin, C = Math.cos, PI = Math.PI;

function runCycle(g, ph, k, amp = 1) {
  const s = S(ph) * k * amp;
  g.r('legL', -s * 0.95 - 0.1 * k, 0, 0.04).r('legR', s * 0.95 - 0.1 * k, 0, -0.04);
  g.r('shinL', (0.15 + Math.max(0, C(ph)) * 1.3) * k + 0.05).r('shinR', (0.15 + Math.max(0, -C(ph)) * 1.3) * k + 0.05);
  g.r('armL', s * 0.8, 0, 0.12).r('armR', -s * 0.8, 0, -0.12);
  g.r('foreL', -0.3 - k * 0.9).r('foreR', -0.3 - k * 0.9);
  g.t('hips', 0, Math.abs(C(ph)) * 0.07 * k - 0.05 * k, 0);
  g.r('chest', 0.22 * k, s * 0.25, 0).r('hips', 0, -s * 0.15, 0).r('head', -0.15 * k, -s * 0.1, 0);
}

// o: {t, ph, k (run 0..1), st, stT, n, look, air, charge, trail}
export function posePrincess(g, o) {
  g.reset();
  const { t, st, stT } = o, k = o.k;
  const br = S(t * 2.2) * 0.02;
  runCycle(g, o.ph, k);
  g.add('chest', br);
  if (k < 0.1) { g.r('armR', -0.15, 0, -0.18).r('foreR', -0.5).r('armL', 0.05, 0, 0.14 + br).r('foreL', -0.25); g.r('legL', -0.08, 0, 0.07).r('legR', 0.1, 0, -0.07); }
  g.r('blade', 0.9 + k * 0.9, 0, 0); // carried low
  if (k > 0.3) g.r('armR', 0.5 + S(o.ph) * 0.15, 0, -0.3).r('foreR', -0.5).r('blade', 2.6, 0, 0);
  g.s('gun', 0.001);
  let flow = 0.12 + k * 0.75 + (o.trail || 0);
  const wave = S(t * (3 + k * 9)) * (0.04 + k * 0.1);

  if (st === 'dash') {
    g.r('chest', 0.85).r('head', -0.6).t('hips', 0, -0.25, 0);
    g.r('legL', -0.9).r('shinL', 1.2).r('legR', 0.9).r('shinR', 0.5);
    g.r('armL', 1.1, 0, 0.4).r('armR', 1.1, 0, -0.4).r('foreL', -0.1).r('foreR', -0.1).r('blade', 1.7);
    flow = 1.35;
  } else if (st === 'slash') {
    const n = o.n, u = easeOut(stT / 0.11), back = smooth((stT - 0.16) / 0.2);
    g.t('hips', 0, -0.14, 0).r('legL', -0.75, 0, 0.1).r('shinL', 0.8).r('legR', 0.55, 0, -0.1).r('shinR', 0.35);
    g.r('armL', 0.5, 0, 0.7).r('foreL', -0.6);
    if (n === 0 || n === 1) {
      const d = n === 0 ? 1 : -1, sw = lerp(-1.5, 1.4, u) * d;
      g.r('chest', 0.3, sw * 0.6, 0).r('hips', 0, sw * 0.25).r('head', -0.2, -sw * 0.6);
      g.r('foreR', -0.1);
      armSweep(g, sw * 0.9, 1.45);
      g.r('blade', 1.57 - 0.1, 0, 0);
    } else if (n === 2) {
      const sw = lerp(1.9, -1.9, easeOut(stT / 0.14));
      g.r('root', 0, -sw * 0.5 * (1 - back) ).r('chest', 0.4, sw * 0.5).r('head', -0.3, -sw * 0.4);
      armSweep(g, sw * 0.6, 1.5); g.r('foreR', 0).r('blade', 1.5);
      g.t('hips', 0, -0.22, 0);
    } else if (n === 3) { // lunge
      g.r('chest', 0.7, 0.5).r('head', -0.5, -0.5).t('hips', 0, -0.3, 0);
      g.r('armR', -2.2, 0, 0.3).r('foreR', 0).r('blade', 1.57).r('legL', -1.1).r('shinL', 1.0).r('legR', 1.0).r('shinR', 0.2);
      flow = 1.3;
    } else { // spin
      g.r('root', 0, -easeOut(stT / 0.3) * PI * 4).r('chest', 0.2);
      armSweep(g, -1.4, 1.57); g.r('foreR', 0).r('blade', 1.57).r('armL', 0, 0, 1.4);
      flow = 1.2;
    }
    flow = Math.max(flow, 0.6 * (1 - back));
  } else if (st === 'shoot') {
    g.s('gun', 1);
    const kick = Math.max(0, 1 - stT / 0.12);
    g.r('armL', -1.57 - kick * 0.35, -0.15, 0).r('foreL', -kick * 0.3).add('chest', 0, -0.35).add('head', 0, 0.35);
    g.r('armR', 0.4, 0, -0.3).r('blade', 2.4);
  } else if (st === 'hurt') {
    g.r('chest', -0.45, 0.3, 0.15).r('head', -0.4).r('armL', -0.6, 0, 0.9).r('armR', -0.4, 0, -0.9).r('legL', -0.5).r('shinL', 0.6);
  } else if (st === 'heal') {
    g.t('hips', 0, -0.42, 0).r('legL', -1.4).r('shinL', 1.5).r('legR', 0.1).r('shinR', 1.6).r('chest', 0.35).r('head', 0.3);
    g.r('armL', -0.9, 0, -0.4).r('foreL', -1.3).r('armR', -0.9, 0, 0.4).r('foreR', -1.3).s('blade', 0.001);
  } else if (st === 'down' || st === 'dead') {
    const u = st === 'dead' ? easeOut(stT / 0.4) : 1;
    if (st === 'down') { g.t('hips', 0, -0.5, 0).r('legL', -1.3, 0, 0.2).r('shinL', 1.9).r('legR', -0.2).r('shinR', 1.7).r('chest', 0.75 + S(t * 3) * 0.05).r('head', 0.4).r('armL', -0.9, 0, 0.2).r('foreL', 0).r('armR', -0.7, 0, -0.2).r('foreR', -0.2); }
    else { g.r('root', -1.5 * u).t('root', 0, 0.15 * u, 0).r('armL', 0, 0, 1.2).r('armR', 0, 0, -1.0).r('legL', -0.2, 0, 0.2); }
    g.s('blade', 0.001); flow = 0.05;
  } else if (st === 'title') {
    g.r('chest', -0.04 + br, 0.15).r('head', -0.06, -0.35 + S(t * 0.3) * 0.12, 0.05).r('armR', -0.1, 0, -0.32).r('foreR', -0.35).r('blade', 1.0, 0, -0.2);
    g.r('armL', 0.1, 0, 0.2).r('foreL', -0.3).r('legL', -0.15, 0, 0.08).r('legR', 0.15, 0, -0.08);
  } else if (st === 'cheer') {
    g.r('armR', -3.0, 0, -0.15).r('foreR', 0).r('blade', 1.57).r('armL', 0, 0, 0.5).r('head', -0.25).r('chest', -0.1);
  } else if (o.charge > 0.15) {
    g.t('hips', 0, -0.18, 0).r('chest', 0.35, -1.0).r('head', -0.2, 0.9); armSweep(g, -1.6, 1.2); g.r('foreR', -0.3).r('blade', 1.57);
  } else if (o.idle > 6 && k < 0.1) {
    // glance around, then study the blade
    const q = (o.idle - 6) % 8;
    if (q < 3) g.r('head', 0, S(q * 2.09) * 0.7);
    else if (q > 4 && q < 7) { const e = S(((q - 4) / 3) * PI); g.r('armR', -0.15 - e, 0, -0.18 + e * 0.3).r('foreR', -0.5 - e * 0.6).r('blade', 0.9 - e * 0.9 + e * 0.3).r('head', 0.25 * e, -0.3 * e); }
  }
  if (o.look && st === 'move') g.add('head', 0, clamp(o.look, -1, 1));
  const low = st === 'dash' || (st === 'slash' && o.n === 3);
  g.r('cape1', (low ? 0.3 : flow * 0.7) + 0.05, 0, (o.lean || 0) * 0.3).r('cape2', (low ? 0.15 : flow * 0.3) + wave + 0.05, 0, wave);
  g.r('hair1', st === 'dash' || (st === 'slash' && o.n === 3) ? 0.6 : 0.1 + flow * 0.7).r('hair2', flow * 0.3 + wave * 1.5);
  if (st === 'down' || st === 'heal') g.r('cape1', 0.1).r('cape2', 0.9);
  g.t('crown', 0, S(t * 3) * 0.025, 0).r('crown', 0.1, S(t * 0.8) * 0.3);
  return g;
}
// Hold the right arm out at elevation `el` and swing it by `yaw` about the vertical.
function armSweep(g, yaw, el) {
  // R = Ry*Rx*Rz. With the arm hanging, rx=-el lifts it forward, then ry turns it.
  g.r('armR', -el, yaw, 0);
}

// ------------------------------------------------------------------ foes
// o: {t, ph, k, st, stT, w (windup 0..1), u (act 0..1), kind of attack}
export function poseFoe(g, kind, o) {
  g.reset();
  const { t, st, stT, w, k, ph } = o;
  const wind = st === 'wind', act = st === 'act', rec = st === 'recover', stun = st === 'stun' || st === 'stagger';
  const shake = wind ? S(t * 70) * 0.03 * w : 0;
  switch (kind) {
    case 'mite': {
      for (let i = 0; i < 6; i++) { const s = S(ph * 1.6 + i * 2.1) * (0.25 + k); g.r('l' + i, 0, s * 0.5, Math.max(0, C(ph * 1.6 + i * 2.1)) * 0.3 * (i < 3 ? 1 : -1) * (0.3 + k)); }
      g.t('body', shake, S(t * 9) * 0.02 - (wind ? 0.18 * w : 0), wind ? -0.25 * w : 0).r('body', wind ? 0.25 * w : act ? -0.3 : stun ? -0.4 : 0, 0, stun ? 0.4 : 0);
      break;
    }
    case 'warden': case 'bulwark': case 'lancer': {
      runCycle(g, ph, k, kind === 'bulwark' ? 0.6 : 0.8);
      g.add('chest', 0.18 + S(t * 2) * 0.03, 0, S(t * 1.3) * 0.04).add('head', 0.1, 0, 0.18 + S(t * 0.7) * 0.08);
      if (kind === 'warden') {
        g.r('armR', -0.5, 0, -0.2).r('foreR', -0.9).r('weapon', 0.2); // haft upright, tipped forward
        g.r('armL', -0.5, 0, -0.1).r('foreL', -1.0);
        if (wind) { const e = easeOut(w * 1.4); g.r('chest', 0.1 - 0.2 * e, -1.3 * e).r('head', 0, 1.0 * e); g.r('armR', -1.5 * e - 0.5 * (1 - e), -1.2 * e, 0).r('foreR', -0.9 + 0.6 * e).r('weapon', lerp(0.2, 1.87, e)); g.t('hips', shake, -0.12 * e, 0); g.r('legL', -0.5 * e).r('shinL', 0.5 * e).r('legR', 0.4 * e); }
        if (act || rec) { const e = act ? easeOut(stT / 0.12) : 1, b = rec ? smooth((stT - 0.3) / 0.5) : 0; const sw = lerp(-1.3, 1.3, e) * (1 - b);
          g.r('chest', 0.45 * (1 - b) + 0.18 * b, sw).r('head', -0.2, -sw * 0.7); g.r('armR', lerp(-1.6, -0.5, b), sw * 0.6, 0).r('foreR', lerp(-0.1, -0.9, b)).r('weapon', lerp(1.67, 0.2, b)); g.t('hips', 0, -0.15 * (1 - b), 0); g.r('legL', -0.7 * (1 - b)).r('shinL', 0.7 * (1 - b)).r('legR', 0.5 * (1 - b)); }
      } else if (kind === 'bulwark') {
        g.r('armL', -1.0, 0, 0.1).r('foreL', -0.6).r('armR', -0.6, 0, -0.2).r('foreR', -0.8);
        if (wind) { g.t('hips', shake, -0.2 * w, -0.2 * w).r('chest', 0.45 * w + 0.1, 0.3 * w); g.t('shield', 0, 0, -0.15 * w); g.r('legL', -0.6).r('shinL', 0.8).r('legR', 0.5).r('shinR', 0.5); }
        if (act) { g.r('chest', 0.6, -0.2).t('shield', 0, 0.1, 0.35).t('hips', 0, -0.15, 0); g.r('legL', -0.9).r('shinL', 0.6).r('legR', 0.8); }
        if (rec || stun) { const b = rec ? 1 - smooth((stT - 0.9) / 0.4) : 1; g.r('chest', 0.5 * b + 0.15, 0.5 * b, 0.1).t('hips', 0, -0.2 * b, 0); g.t('shield', 0.55 * b, -0.35 * b, -0.3 * b).r('shield', 0.2 * b, 1.2 * b, 0.2 * b); g.r('armL', -0.3, 0, 0.6 * b).r('armR', 0.2, 0, -0.4); }
      } else {
        g.r('armR', -1.2, 0.2, 0).r('foreR', -0.5).r('armL', -1.45, -0.5, 0).r('foreL', -0.2);
        g.r('weapon', wind || act ? -0.18 : 0.25, 0, 0);
        if (wind) { g.t('hips', 0, -0.15 * w, 0).r('legL', -0.5, 0, 0.15).r('shinL', 0.5).r('legR', 0.3, 0, -0.15); g.r('head', 0.15); }
        if (act || (rec && stT < 0.3)) { const e = act ? 1 : 1 - stT / 0.3; g.t('weapon', 0, 0.05 * e, -0.3 * e).add('chest', -0.3 * e); }
      }
      if (stun && kind !== 'bulwark') g.r('chest', -0.4, 0.2, 0.2).r('head', -0.5).r('armL', -0.3, 0, 0.8);
      break;
    }
    case 'eye':
      g.t('body', shake, S(t * 2.5) * 0.15, 0).r('body', k * 0.25 + (act ? -0.25 * Math.max(0, 1 - ((stT * 6) % 1)) : 0) + (stun ? 0.5 : 0), 0, stun ? 0.5 : S(t * 1.7) * 0.08);
      g.r('finL', 0, 0, wind ? 0.7 * w : S(t * 5) * 0.15).r('finR', 0, 0, wind ? -0.7 * w : -S(t * 5) * 0.15).r('tail', 0.3 + k * 0.6, 0, S(t * 3) * 0.3);
      if (wind) g.s('body', 1 + w * 0.12);
      break;
    case 'buoy':
      g.t('body', shake * 3, S(t * 3) * 0.12, 0).r('body', S(t * 2) * 0.2, t * (1 + w * 8), C(t * 1.7) * 0.2);
      g.s('body', 1 + (wind ? w * 0.45 + S(t * 40) * 0.05 : 0)).s('core', 1 + (wind ? 0.3 : S(t * 6) * 0.06));
      break;
    case 'heron': {
      const s = S(ph) * k;
      g.r('legL', -s * 0.6).r('legR', s * 0.6).r('shinL', Math.max(0, C(ph)) * 0.7 * k).r('shinR', Math.max(0, -C(ph)) * 0.7 * k);
      g.r('neck', S(t * 2) * 0.08 + k * 0.2 + S(ph * 2) * 0.08 * k).r('head', -0.1 - k * 0.15, S(t * 0.9) * 0.4 * (1 - k));
      g.t('body', 0, Math.abs(s) * 0.08, 0);
      if (wind) {
        const crouch = w < 0.25 ? S((w / 0.25) * PI) : 0, air = clamp((w - 0.2) / 0.8, 0, 1);
        g.t('root', 0, S(air * PI) * 4.5, 0).t('body', 0, -0.6 * crouch, 0);
        g.r('legL', -0.8 * crouch - (air > 0 ? 0.9 : 0)).r('legR', -0.8 * crouch - (air > 0 ? 0.6 : 0)).r('shinL', 1.2).r('shinR', 1.2);
        g.r('body', air > 0 ? lerp(-0.4, 0.6, air) : 0.3).r('neck', air > 0.5 ? 0.9 : -0.3).r('head', air > 0.5 ? 0.6 : 0);
      }
      if (act || rec) { const b = act ? 1 : 1 - smooth(stT / 0.8); g.t('body', 0, -0.7 * b, 0).r('legL', -0.9 * b, 0, 0.3 * b).r('legR', -0.9 * b, 0, -0.3 * b).r('shinL', 1.4 * b).r('shinR', 1.4 * b).r('neck', 0.9 * b).r('head', 0.5 * b); }
      if (stun) g.r('body', -0.3, 0, 0.3).r('neck', -0.6);
      break;
    }
    case 'dummy': g.r('body', (o.wob || 0) * S(t * 30) * 0.4, 0, (o.wob || 0) * 0.3); break;
    case 'pylon': g.r('core', 0, t * 2).t('core', 0, S(t * 2) * 0.2, 0).s('core', 1 + w * 0.5).r('ring', S(t) * 0.5, -t * 1.5 + w * 6, C(t * 0.7) * 0.4); break;
    case 'harbour': poseHarbour(g, o); break;
    case 'reel': poseReel(g, o); break;
    case 'queen': poseQueen(g, o); break;
  }
  return g;
}

function poseHarbour(g, o) {
  const { t, st, stT, w, k, ph } = o, A = o.atk;
  const legs = ['LF', 'RB', 'RF', 'LB'];
  legs.forEach((l, i) => { const s = S(ph + (i < 2 ? 0 : PI)) * k, lift = Math.max(0, C(ph + (i < 2 ? 0 : PI))) * k; const sg = l[0] === 'L' ? 1 : -1; g.r('leg' + l, 0, s * 0.3 * sg, lift * 0.3 * sg); });
  g.t('body', 0, S(t * 1.5) * 0.1 + Math.abs(S(ph)) * 0.15 * k, 0).r('body', 0.05 * k, 0, S(ph) * 0.04 * k);
  g.r('armL', -0.3 + S(ph) * 0.2 * k, 0, 0.25).r('foreL', -0.7).r('armR', -0.3 - S(ph) * 0.2 * k, 0, -0.25).r('foreR', -0.7);
  g.r('head', 0.25 + S(t) * 0.05, S(t * 0.6) * 0.3);
  const wind = st === 'wind', act = st === 'act' || (st === 'recover' && stT < 0.6);
  const hold = st === 'recover' ? 1 - smooth(stT / 0.6) : 1;
  if (st === 'spawn') { const e = easeOut(stT / 2.2); g.t('root', 0, -9 * (1 - e), 0).r('body', -0.3 * (1 - e)); g.r('armL', -2.5 * (1 - e) - 0.3, 0, 0.6).r('armR', -2.5 * (1 - e) - 0.3, 0, -0.6); return; }
  if (st === 'stagger') { g.t('body', 0, -1.8, 0).r('body', 0.4, 0, 0.15 + S(t * 8) * 0.02).r('head', 0.7, 0.4); g.r('armL', -0.2, 0, 0.7).r('armR', -0.2, 0, -0.7).r('foreL', -0.2).r('foreR', -0.2); legs.forEach(l => g.r('leg' + l, 0, 0, (l[0] === 'L' ? 1 : -1) * 0.45)); return; }
  if (!wind && !act) return;
  const e = wind ? easeOut(w * 1.2) : hold;
  if (A === 'slam' || A === 'quake') {
    if (wind) { const dn = smooth((w - 0.85) / 0.15); g.r('armR', lerp(-3.0 * e, -1.2, dn), 0, -0.2).r('foreR', -0.4).r('armL', lerp(-2.6 * e, -1.0, dn), 0, 0.3).r('body', -0.3 * e + dn * 0.6).t('body', 0, 0.6 * e - dn, 0); }
    else { g.r('armR', lerp(-0.3, -1.25, e), 0.3 * e, -0.2).r('foreR', -0.2).r('armL', lerp(-0.3, -1.1, e), -0.3 * e, 0.2).r('foreL', -0.2).r('body', 0.35 * e).t('body', 0, -0.9 * e, 0.5 * e); }
  } else if (A === 'charge') {
    g.r('body', 0.4 * e).t('body', wind ? S(t * 60) * 0.08 : 0, -0.8 * e, 0).r('head', -0.3);
    g.r('armL', -1.3 * e, -0.4, 0.2).r('armR', -1.3 * e, 0.4, -0.2).r('foreL', -0.3).r('foreR', -0.3);
    if (!wind && st === 'act') legs.forEach((l, i) => g.r('leg' + l, 0, S(t * 30 + i * 1.6) * 0.4, 0));
  } else if (A === 'sweep') {
    g.r('head', 0.3, o.sweep || 0).r('body', 0.1, (o.sweep || 0) * 0.4).r('armL', -0.4, 0, 0.9 * e).r('armR', -0.4, 0, -0.9 * e);
  } else if (A === 'drop' || !A) {
    g.r('armL', -2.8 * e, 0, 0.5).r('armR', -2.8 * e, 0, -0.5).r('foreL', -0.2 + S(t * 10) * 0.2).r('foreR', -0.2).r('head', -0.4 * e).r('body', -0.15 * e);
  } else { // fan
    g.r('armL', -1.6 * e, 0.2, 0).r('armR', -1.6 * e, -0.2, 0).r('foreL', 0).r('foreR', 0).r('body', -0.1 + (wind ? 0 : -Math.abs(S(stT * 12)) * 0.12));
  }
}
function poseReel(g, o) {
  const { t, st, stT, w } = o;
  const wind = st === 'wind', act = st === 'act', hot = wind ? w : act ? 1 : 0;
  g.t('body', 0, S(t * 1.4) * 0.35, 0).r('body', 0.12 + hot * -0.15 + o.k * 0.15, 0, S(t * 0.9) * 0.06);
  const spin = o.spin || 0;
  g.r('reelL', -0.2, -0.5, spin).r('reelR', -0.2, 0.5, -spin);
  g.t('reelL', hot * 0.6, hot * 0.5, 0).t('reelR', -hot * 0.6, hot * 0.5, 0);
  g.r('halo', S(t * 0.7) * 0.15, spin * 0.35, 0).s('halo', 1 + hot * 0.25);
  for (let i = 0; i < 6; i++) for (let s = 0; s < 3; s++) {
    const a = (i / 6) * 6.283 + 0.5, out = 0.25 + hot * 0.5 + S(t * 2.2 + i + s * 0.8) * 0.22;
    g.r(`t${i}_${s}`, -S(a) * out * (s ? 0.6 : 1) + o.k * 0.3, 0, C(a) * out * (s ? 0.6 : 1));
  }
  if (st === 'spawn') { const e = easeOut(stT / 2.4); g.t('root', 0, 14 * (1 - e), 0).s('root', 0.3 + 0.7 * e); }
  if (st === 'under') g.s('root', Math.max(0.01, 1 - stT / 0.3));
  if (st === 'stagger') { g.t('body', 0, -2.2, 0).r('body', 0.5, 0, 0.3).s('halo', 0.7); g.t('reelL', 0, -1.5, 0).t('reelR', 0, -1.5, 0); }
}
function poseQueen(g, o) {
  const { t, st, stT, w, k } = o, A = o.atk;
  const wind = st === 'wind', act = st === 'act';
  g.t('root', 0, 0.55 + S(t * 1.8) * 0.12, 0);
  g.r('chest', 0.05 + k * 0.25).r('head', 0.12 - k * 0.15, 0, S(t * 0.5) * 0.06);
  g.r('armL', -0.2, 0, 0.35 + S(t * 1.8) * 0.05).r('foreL', -0.5).r('armR', -0.3, 0, -0.4).r('foreR', -0.4).r('blade', 0.9);
  let flow = 0.15 + k * 0.6;
  g.r('halo', 0, 0, t * (0.4 + (o.phase || 0) * 0.8));
  const e = wind ? easeOut(w * 1.3) : act ? 1 : st === 'recover' ? 1 - smooth(stT / 0.5) : 0;
  if (st === 'spawn') { const q = easeOut(stT / 2.4); g.t('root', 0, 0.55 + 8 * (1 - q), 0).r('head', 0.5 * (1 - q)).r('armL', 0, 0, 0.35 + (1 - q)).r('armR', 0, 0, -0.35 - (1 - q)); g.s('halo', q); }
  else if (st === 'stagger') { g.t('root', 0, -0.1, 0).r('chest', 0.7, 0, 0.1).r('head', 0.5).r('armL', -0.6, 0, 0.2).r('armR', -0.5, 0, -0.3); g.s('halo', 0.6); flow = 0; }
  else if (e > 0) {
    if (A === 'rend') {
      if (wind) { g.t('root', 0, 0.2, -0.4 * e).r('chest', 0.5 * e, -0.9 * e).r('head', -0.3, 0.8 * e); g.r('armR', -1.4, -1.0 * e, 0).r('foreR', 0).r('blade', 1.57); }
      else { g.r('chest', 0.6 * e, 0.7 * e).r('head', -0.4 * e, -0.6 * e); g.r('armR', -1.57, 0.8 * e, 0).r('foreR', 0).r('blade', 1.57); flow = 0.3 + e; }
    } else if (A === 'crescent') {
      const sw = wind ? -1.6 * e : lerp(-1.6, 1.8, easeOut(stT / 0.14)) * e;
      g.r('chest', 0.25, sw * 0.6).r('hips', 0, sw * 0.3).r('head', 0, -sw * 0.6); g.r('armR', -1.57, sw * 0.7, 0).r('foreR', 0).r('blade', 1.57);
    } else { // casting
      g.t('root', 0, 0.55 + e * 0.9, 0).r('chest', -0.2 * e).r('head', -0.3 * e);
      g.r('armL', -0.4 * e, 0, 0.35 + 1.5 * e).r('foreL', -0.3).r('armR', -2.6 * e - 0.3, 0, -0.4).r('foreR', 0).r('blade', lerp(0.9, 1.57, e));
      g.s('halo', 1 + e * 0.5 + (A === 'eclipse' ? e * 0.8 : 0));
      if (A === 'eclipse') g.r('armL', -2.8 * e, 0, 0.3);
    }
  }
  const wv = S(t * 2.5) * 0.06;
  g.r('cape1', flow + wv).r('cape2', flow * 0.4 + wv).r('hair1', flow * 0.8 + 0.1).r('hair2', wv * 2 + flow * 0.3);
}
