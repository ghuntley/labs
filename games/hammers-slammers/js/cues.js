// Which sounds each battle event makes. Shared by live play and trailer capture.
const BEAM = { power: 'power', epower: 'power', tri: 'tri', etri: 'etri', tracer: 'tracer', rail: 'rail', coil: 'coil', laser: 'laser' };

// Returns [name, gain, position or null, rate].
export function cuesFor(e, S, out = []) {
  const P = S.player, add = (n, g = 1, at = null, rate = 1) => out.push([n, g, at, rate]);
  switch (e.t) {
    case 'beam': {
      const n = BEAM[e.w.fx] || 'tri', mine = e.u.isPlayer, light = e.w.kind === 'auto';
      add(n, mine ? (light ? 0.45 : 1) : light ? 0.5 : 0.8, mine ? null : e.a, e.w.fx === 'epower' ? 0.85 : 1);
      if (!light && e.hit && e.tgt !== P) add('impact', 0.7, e.b);
      break;
    }
    case 'shot': add('cannon', 0.8, e.a); break;
    case 'launch': add('missile', e.u.isPlayer ? 0.7 : 0.8, e.u.isPlayer ? null : e.u); if (e.warn) add('warn', 0.6); break;
    case 'lob': if (e.s.team === 1 && Math.hypot(e.s.tx - P.x, e.s.tz - P.z) < 60) add('whistle', 0.5, null, 1.3 / Math.min(3, e.s.fl) + 0.4); break;
    case 'boom': add(e.size >= 1.6 ? 'bigboom' : 'boom', Math.min(1, 0.45 + e.size * 0.4), e, e.size < 0.7 ? 1.25 : 1); break;
    case 'intercept': add('boom', 0.5, e, 1.4); break;
    case 'ads': add('ads', 0.8, e.u.isPlayer ? null : e); break;
    case 'hit':
      if (e.u.isPlayer) add(e.amt > 15 ? 'hurt' : 'tink', e.amt > 15 ? 0.9 : 0.5);
      else if (e.src?.isPlayer && !e.killed && !e.splash) add('hitmark', e.amt > 15 ? 0.8 : 0.3, null, e.face === 2 ? 1.25 : e.face === 0 ? 0.85 : 1);
      break;
    case 'kill':
      if (!e.u.def.soft && !e.u.def.boom && e.u.def.drive !== 'foot') add(e.u.def.boss || e.u.isPlayer ? 'bigboom' : 'boom', 1, e.u.isPlayer ? null : e.u);
      else if (e.u.def.soft) add('impact', 0.4, e.u, 1.3);
      if (e.src?.isPlayer && e.u.team === 1) add('killmark', 0.7, null, Math.pow(2, [0, 2, 3, 5, 7, 9, 10, 12][Math.min(7, Math.max(0, S.streak - 1))] / 12));
      break;
    case 'telegraph': if (e.g.w.kind !== 'missile') add('charge', e.g.w.heavy ? 0.8 : 0.45, null, 1 / Math.max(0.6, e.g.tele0)); break;
    case 'jink': add('jink', 0.8); if (e.perfect) add('dodge', 0.8); break;
    case 'nearMiss': add('jink', 0.35, null, 1.6); break;
    case 'deny': add('deny', 0.6); break;
    case 'checkfire': add('deny', 0.7, null, 0.8); break;
    case 'overheat': add('heat', 0.8); break;
    case 'sweep': add('sweep', 0.8); break;
    case 'reveal': add('reveal', 0.6); break;
    case 'secured': add('secure', 0.8); break;
    case 'arty': add('radio', 0.8); break;
    case 'minenet': case 'mines': add('warn', 0.5, null, 0.8); break;
    case 'smash': add('smash', 0.8, e.o); break;
    case 'bump': add('bump', 0.7); break;
    case 'warp': add('warp', 0.6, e); break;
    case 'phaseDone': if (!e.last) add('objective', 0.8); break;
    case 'won': add('win', 0.9); break;
    case 'lost': add('lose', 0.9); break;
    case 'surrender': add('secure', 0.5, null, 0.8); break;
  }
  return out;
}

// Distance gain and stereo pan for a listener.
export function spatialize(at, L) {
  if (!at) return [1, 0];
  const dx = at.x - L.x, dz = at.z - L.z, d = Math.hypot(dx, dz);
  const g = 1 / (1 + (d / 70) ** 1.5);
  const pan = d < 1 ? 0 : (dx * Math.cos(L.yaw) - dz * Math.sin(L.yaw)) / d;
  return [g, Math.max(-0.85, Math.min(0.85, pan))];
}
