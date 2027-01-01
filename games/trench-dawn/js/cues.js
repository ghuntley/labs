// Maps what happens in the watch to what is heard. Shared by live play and
// offline mixing. Each cue: { s, vol, x, z | pan, delay, rate, lp, bus }.
import { SPOTS } from './layout.js';

const at = who => who === 'officer' ? SPOTS.officer : SPOTS[who] ?? null;
const sideX = side => side === 'left' ? -30 : 30;

export function cuesFor(e, w, ear = { x: 0, z: 0 }) {
  const c = [];
  const add = (s, vol = 1, o = {}) => c.push({ s, vol, ...o });
  const pos = (x, z, o = {}) => ({ x, z, ...o });
  const d = (x, z) => Math.hypot(x - ear.x, z - ear.z);
  switch (e.type) {
    case 'shot':
      if (e.who === 'you') { add('rifle', 0.95, { duck: 1, bus: 'near' }); add('bolt', 0.5, { delay: 0.28, bus: 'near' }); add('casing', 0.25, { delay: 0.85, bus: 'near' }); }
      else { const p = at(e.who); add('rifleNear', 0.6, pos(p.x, p.z, { duck: 0.5 })); }
      break;
    case 'bolt': add('bolt', 0.5, { bus: 'near' }); break;
    case 'dry': case 'misfire': add('dry', 0.7, { bus: 'near' }); break;
    case 'reload': add('reload', 0.55, { bus: 'near', rate: Math.min(1.5, Math.max(0.8, 2.3 / e.dur)) }); break;
    case 'refuse': add('refuse', 0.5, { bus: 'ui' }); break;
    case 'turn': add('wade', 0.35 + w.water * 0.4, { bus: 'near' }); break;
    case 'up': add('step', 0.5, { bus: 'near' }); add('cloth', 0.5, { bus: 'near' }); break;
    case 'down': add('splash', 0.35, { bus: 'near' }); add('step', 0.3, { bus: 'near' }); break;
    case 'flare': add('flarePop', e.by === 'you' ? 0.7 : 0.35, e.by === 'you' ? { bus: 'near' } : pos(e.x, e.z, { far: true })); break;
    case 'mask': add(e.on ? 'maskOn' : 'maskOff', 0.7, { bus: 'near' }); break;
    case 'fitted': if (at(e.who)) add('maskOn', 0.4, pos(at(e.who).x, at(e.who).z)); break;
    case 'actStart': {
      const id = e.id;
      if (id === 'dress' || id === 'self' || id === 'press' || id === 'tend') add('bandage', 0.6, { bus: 'near' });
      else if (id === 'search') { add('crate', 0.6, { bus: 'near' }); add('crate', 0.5, { bus: 'near', delay: 1.4 }); }
      else if (id === 'fix') for (let i = 0; i < 4; i++) add('sandbag', 0.6, { bus: 'near', delay: i * 0.85 });
      else if (id === 'goout' || id === 'reach') add('mud', 0.6, { bus: 'near' });
      else if (id !== 'pump') add('cloth', 0.5, { bus: 'near' });
      break;
    }
    case 'stroke': add('pump', 0.55, { bus: 'near' }); break;
    case 'dressed': add('cloth', 0.5, { bus: 'near' }); break;
    case 'ammo': add('rounds', 0.6, { bus: 'near' }); break;
    case 'fixed': add('sandbag', 0.8, { bus: 'near' }); break;
    case 'gong': add('gong', 0.6, pos(SPOTS.gong.x, SPOTS.gong.z, { duck: 0.6 })); break;
    case 'incoming':
      if (e.gas) add('gasIn', 0.25, pos(e.x, e.z, { far: true }));
      else add('incoming', e.near ? 0.75 : 0.3, pos(e.x, e.z, { far: true, duck: e.near ? 0.5 : 0 }));
      break;
    case 'burst': {
      const r = d(e.x, e.z);
      if (e.inTrench || e.big < 0.7) add('bomb', 1, pos(e.x, e.z, { duck: 1, far: true }));
      else if (r < 16) { add('boom', 1, pos(e.x, e.z, { duck: 1, far: true })); add('tinnitus', 0.35, { bus: 'ui', delay: 0.15 }); }
      else if (r < 45) add('boomMid', 0.8, pos(e.x, e.z, { duck: 0.6, far: true, delay: r / 340 }));
      else add('boomFar', 0.8, pos(e.x, e.z, { far: true, delay: r / 340 }));
      break;
    }
    case 'plop': add('plop', 0.75, pos(e.x, e.z, { far: true })); break;
    case 'hurt': add('hurt', Math.min(1, 0.4 + e.d / 30), { bus: 'near' }); break;
    case 'cough': if (e.who === 'you') add('cough', 0.6, { bus: 'near' }); else add('cough', 0.5, pos(SPOTS.officer.x, SPOTS.officer.z, { rate: 0.85 })); break;
    case 'crack': add('crack', e.warn || e.close || e.hit ? 0.9 : 0.6, { pan: (e.x || 0.3) > 0 ? 0.5 : -0.5, duck: 0.5 }); break;
    case 'glint': add('heart', 0.9, { bus: 'ui' }); break;
    case 'mg': add('mg', e.atYou ? 0.8 : 0.55, pos(e.x, -80, { far: true, duck: 0.5 })); if (e.atYou) for (let i = 0; i < 4; i++) add('zip', 0.5, { pan: i % 2 ? 0.7 : -0.7, delay: 0.1 + i * 0.17 }); break;
    case 'farShot': for (let i = 0; i < (e.many ? 4 : 1); i++) add('rifleFar', 0.4, pos(sideX(e.side), 0, { far: true, delay: i * 0.35 })); break;
    case 'cue': {
      const o = pos(e.x ?? 0, e.z ?? 0, { far: true });
      if (e.sound === 'gongFar') add('gong', 0.3, pos(sideX(e.side), 0, { far: true, lp: 1800 }));
      else if (e.sound === 'whistle') add('whistle', 0.4, o);
      else if (e.sound === 'wirewind') add('wirewind', 0.6, o);
      else if (e.sound === 'scramble') add('scramble', 0.8, o);
      else add(e.sound, e.sound === 'wire' ? 0.7 : 0.55, o);
      break;
    }
    case 'drop': if (d(e.x, e.z) < 30) add('bodyfall', 0.5, pos(e.x, e.z, { far: true, delay: 0.25 })); break;
    case 'bombLand': add('splash', 0.6, pos(e.x, 0)); break;
    case 'throw': add('cloth', 0.4, pos(e.x, e.z, { far: true })); break;
    case 'strike': add('strike', e.by === 'you' ? 0.8 : 0.5, { bus: 'near' }); break;
    case 'struggle': add(e.kind === 'man' ? 'splash' : 'heart', 0.8, { bus: 'near', duck: 0.6 }); if (e.kind === 'man') add('scramble', 0.6, { bus: 'near' }); break;
    case 'struggleWon': add('bodyfall', 0.8, { bus: 'near', delay: 0.15 }); add('splash', 0.6, { bus: 'near', delay: 0.3 }); break;
    case 'breach': add('collapse', 0.8, pos(e.side === 'left' ? -6 : 6, -1)); break;
    case 'bleed': add('moan', 0.25, pos(SPOTS.officer.x, SPOTS.officer.z, { rate: 0.8 })); break;
    case 'manState':
      if (e.state === 'panic' || e.state === 'shaken') add(e.who === 'pike' ? 'breath' : 'cloth', 0.6, pos(SPOTS[e.who].x, SPOTS[e.who].z));
      if (e.state === 'down') add('splash', 0.7, pos(SPOTS[e.who].x, 0));
      if (e.state === 'bolting') for (let i = 0; i < 5; i++) add('wade', 0.5, pos(SPOTS[e.who].x * (1 + i * 0.15), 0, { delay: i * 0.4 }));
      break;
    case 'officerDied': case 'breaking': add('sting', 0.6, { bus: 'ui' }); break;
    case 'trap': add('sting', 0.8, { bus: 'ui' }); add('scramble', 0.7, pos(e.x, e.z, { far: true })); break;
    case 'goOut': add('scramble', 0.5, { bus: 'near' }); add('mud', 0.7, { bus: 'near', delay: 1 }); break;
    case 'crawl': add('mud', 0.45, { bus: 'near' }); break;
    case 'comeBack': case 'lift': add(e.type === 'lift' ? 'mud' : 'splash', 0.7, { bus: 'near' }); break;
    case 'freeze': add('heart', 0.8, { bus: 'ui' }); break;
    case 'voice':
      if (e.clip) add('v:' + e.clip, e.weak ? 0.6 : 1, pos(e.x, e.z, { voice: true, near: !!e.near, kind: e.kind }));
      break;
    case 'over': if (!e.won) add('sting', 0.9, { bus: 'ui' }); break;
  }
  return c;
}

// Continuous layers for the present moment, each 0..1.
export function bedFor(w) {
  const p = w.p;
  let fl = 0; for (const f of w.flares) fl = Math.max(fl, w.flareLevel(f) * (f.by === 'left' || f.by === 'right' ? 0.4 : 1));
  const fighting = w.raids.some(r => !r.done && r.seen && !r.broken) || !!w.struggle || !!w.out?.sprung;
  const v = w.voice.state;
  const grief = v === 'calling' || v === 'coming' || v === 'carried' || !w.officer.alive && w.t - (w.flags.officerDiedAt ?? -99) < 40 || (w.flags.griefUntil ?? 0) > w.t;
  const shelter = p.facing === 'dugout' && !w.out;
  const hush = w.flags.hush ? 0.3 : 1;
  return {
    rain: (0.25 + w.rain * 0.6) * (shelter ? 0.6 : 1) * Math.min(1, w.rain * 3),
    rainHeavy: Math.max(0, w.rain - 0.45) * 1.5 * (shelter ? 0.7 : 1),
    drips: shelter ? 0.8 : 0.35 + w.dawn * 0.4,
    wind: (0.25 + w.rain * 0.35 + (w.out ? 0.3 : 0)) * (1 - w.dawn * 0.5),
    rumble: (0.7 - w.dawn * 0.6) * hush,
    flareHiss: fl * 0.5,
    fuse: w.bombs.some(b => b.landed) ? 0.6 : 0,
    pour: w.breach ? 0.6 : 0,
    gasHiss: w.gas.level * 0.6 + (w.gas.real && w.gas.phase === 'warn' ? 0.15 : 0),
    m_dread: w.over ? (w.over.won ? 0 : 0.6) : (1 - w.dawn) * (grief ? 0.4 : 0.8) * hush,
    m_lament: !fighting && grief && w.dawn < 0.5 ? 0.9 : w.over && !w.over.won ? 0.7 : 0,
    m_pulse: fighting && !w.over ? 1 : 0,
    m_dawn: w.over && !w.over.won ? 0 : Math.min(1, w.dawn * 1.4),
    muffle: Math.max(p.mask ? 0.55 : 0, Math.min(1, p.daze / 2) * 0.9, w.over && !w.over.won ? 0.8 : 0),
    heart: w.over ? 0 : Math.max(w.fear - 0.35, p.health < 35 ? 0.6 : 0, w.out ? 0.45 : 0, w.struggle ? 1 : 0, p.sniper > 0 ? 1 : 0),
  };
}
