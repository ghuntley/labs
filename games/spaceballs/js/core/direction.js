// Per-line coverage chosen against the film. Keyed by chapter, then by line id ('group.3') or group ('group').
// A value is a frame kind ('close'), a set shot name, 'hold', or { kind, on, from, angle, side, fov, dist, lift, x, y, push, light, shot, pos, at, ... }.
// { to: 'starr' } alone only says whom the line is spoken to.
// Names people are called by in the middle of a line.
const CALLED = { starr: 'Lone Starr|Starr|boss', barf: 'Barf', vespa: 'Vespa|Princess|Your Highness', dot: 'Dot|Dot Matrix', helmet: 'Lord Helmet|my lord', sandurz: 'Sandurz|Colonel', skroob: 'Mister President|Mr\\. President', yogurt: 'Yogurt', roland: 'Daddy|Dad|Majesty|Your Majesty', valium: 'Valium', schlotkin: 'Doctor' };
const CALLS = Object.entries(CALLED).map(([id, n]) => [id, new RegExp(`(?:^|[.!?,]\\s)(?:(?:oh|hey|ah|well|now|yes|no|please|listen|look),?\\s)?(?:${n})(?=[,.!?])`, 'i')]);
// Who a line calls by name, if anyone.
export const called = (text, self) => { for (const [id, re] of CALLS) if (id !== self && re.test(text)) return id; return null; };

export const DIRECTION = {
  crash: { 'angry.6': { to: 'starr' }, 'landed.4': { to: 'barf' }, 'landed.5': { to: 'vespa' }, 'landed.7': { to: 'barf', kind: 'mcu' }, 'landed.8': { to: 'dot' }, 'landed.9': { to: 'barf' }, 'landed.10': { to: 'dot' }, 'face.5': { to: 'starr', kind: 'mcu', yaw: -1.5, turn: false }, 'face.8': { to: 'vespa' } },
  rescue: { 'speech.6': { to: 'car', kind: 'mcu', angle: 0.95, side: -1, turn: false }, 'intercom.2': { to: 'vespa' } },
  dinks: { 'revive.1': { to: 'dink' }, 'revive.2': { to: 'dink' }, 'revive.4': { to: 'barf' } },
  kidnap: { 'reveal.4': { to: 'helmet' }, 'alarm.3': { to: 'starr' } },
  temple: { 'tunnel.2': { to: 'vespa' }, 'tunnel.5': { to: 'starr' }, 'tunnel.7': { to: 'barf' }, 'wake.2': { to: 'barf', kind: 'medium', from: null, yaw: 1.9 }, 'wake.1': { to: 'starr' }, 'wake.8': { to: 'starr' }, 'voice.2': { to: 'starr' }, 'flamer.1': { to: 'starr' }, 'flamer.3': { to: 'starr' } },
  training: { 'rescue.1': { to: 'starr' }, 'lifted.4': { kind: 'cowboy', from: null, angle: 0.6, side: 1, lift: -0.2, size: 1.2 } },
  comb: { 'report.1': { to: 'trooper' } },
  combination: { 'standoff.4': { to: 'schlotkin' }, 'standoff.5': { to: 'helmet' }, 'standoff.7': { to: 'sandurz' }, 'threat.7': { to: 'helmet' }, 'standoff.2': { to: 'wall' }, 'dismiss.1': { to: 'sandurz' }, 'dismiss.2': { to: 'schlotkin' }, 'dismiss.6': { to: 'sandurz' }, 'skroob.10': { to: 'helmet', kind: 'mcu' }, 'skroob.11': { to: 'door' } },
  disguise: { 'suited.3': 'hold', 'freed.1': { to: 'starr' }, 'freed.2': { to: 'starr' }, 'freed.4': { to: 'vespa' }, 'freed.7': { to: 'vespa' } },
  rampage: { 'locked.8': { to: 'vespa' }, 'hair.1': { to: 'vespa' }, 'after.3': { to: 'vespa' }, 'after.4': { to: 'starr' } },
  breakout: { 'ambush.4': { to: 'barf' }, 'pinned.1': { to: 'starr' }, 'empty.5': { to: 'barf' }, 'doubles.2': { to: 'starr' }, 'doubles.4': { to: 'guard' } },
  campfire: { 'alarm.2': { to: 'starr' }, 'alarm.3': { to: 'vespa' }, 'alarm.5': { to: 'dot' }, 'alarm.7': { to: 'vespa' } },
};
