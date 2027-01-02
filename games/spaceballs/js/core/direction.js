// Per-line coverage chosen against the film. Keyed by chapter, then by line id ('group.3') or group ('group').
// A value is a frame kind ('close'), a set shot name, 'hold', or { kind, on, from, angle, side, fov, dist, lift, x, y, push, light, shot, pos, at, ... }.
// { to: 'starr' } alone only says whom the line is spoken to.
// Names people are called by in the middle of a line.
const CALLED = { starr: 'Lone Starr|Starr|boss', barf: 'Barf', vespa: 'Vespa|Princess|Your Highness', dot: 'Dot|Dot Matrix', helmet: 'Lord Helmet|Helmet|my lord', sandurz: 'Sandurz|Colonel', skroob: 'Mister President|Mr\\. President', yogurt: 'Yogurt', roland: 'Daddy|Dad|Majesty|Your Majesty', valium: 'Valium', schlotkin: 'Doctor' };
const CALLS = Object.entries(CALLED).map(([id, n]) => [id, new RegExp(`(?:^|[.!?,]\\s)(?:(?:oh|hey|ah|well|now|yes|no|please|listen|look),?\\s)?(?:${n})(?=[,.!?])`, 'i')]);
// Who a line calls by name, if anyone.
export const called = (text, self) => { for (const [id, re] of CALLS) if (id !== self && re.test(text)) return id; return null; };

export const DIRECTION = {
  crash: { 'angry.6': { to: 'starr' }, 'landed.4': { to: 'barf' }, 'landed.5': { to: 'vespa' }, 'landed.7': { to: 'barf', kind: 'mcu' }, 'landed.8': { to: 'dot' }, 'landed.9': { to: 'barf' }, 'landed.10': { to: 'dot' }, 'face.5': { to: 'starr', kind: 'mcu', yaw: -1.5, turn: false }, 'face.8': { to: 'vespa' } },
  rescue: { 'speech.6': { to: 'car', kind: 'mcu', angle: 0.95, side: -1, turn: false }, 'intercom.2': { to: 'vespa' } },
  dinks: { 'revive.1': { to: 'dink' }, 'revive.2': { to: 'dink' }, 'revive.4': { to: 'barf' } },
  kidnap: { 'reveal.4': { to: 'helmet' }, 'alarm.3': { to: 'starr' } },
  temple: { 'tunnel.2': { to: 'vespa' }, 'tunnel.5': { to: 'starr' }, 'tunnel.7': { to: 'barf' }, 'wake.2': { to: 'barf', kind: 'medium', from: null, yaw: 1.9 }, 'wake.1': { to: 'starr' }, 'wake.8': { to: 'starr' }, 'voice.2': { to: 'starr' }, 'flamer.1': { to: 'starr' }, 'flamer.3': { to: 'starr' } },
  training: { 'rescue.1': { to: 'starr' }, 'lifted.2': { kind: 'medium', from: null, yaw: 1.15, size: 1.1 }, 'lifted.4': { kind: 'medium', from: null, yaw: 2.75, size: 1.25, lift: -0.15 }, 'rescue.2': { kind: 'medium', from: null, yaw: -0.3 } },
  comb: { 'report.1': { to: 'trooper' } },
  combination: { 'standoff.4': { to: 'schlotkin' }, 'standoff.5': { to: 'helmet' }, 'standoff.7': { to: 'sandurz' }, 'threat.7': { to: 'helmet' }, 'standoff.2': { to: 'wall' }, 'dismiss.1': { to: 'sandurz' }, 'dismiss.2': { to: 'schlotkin' }, 'dismiss.6': { to: 'sandurz' }, 'skroob.10': { to: 'helmet', kind: 'mcu' }, 'skroob.11': { to: 'cam' }, 'skroob.5': { kind: 'mcu' }, 'threat.3': { kind: 'medium', from: null, yaw: -1.75, size: 1.3, lift: -0.1 } },
  disguise: { 'suited.3': 'hold', 'freed.1': { to: 'starr' }, 'freed.2': { to: 'starr' }, 'freed.4': { to: 'vespa' }, 'freed.7': { to: 'vespa' } },
  rampage: { 'locked.8': { to: 'vespa' }, 'hair.1': { to: 'vespa' }, 'after.3': { to: 'vespa' }, 'after.4': { to: 'starr' } },
  breakout: { 'ambush.4': { to: 'barf' }, 'pinned.1': { to: 'starr' }, 'empty.5': { to: 'barf' }, 'doubles.2': { to: 'starr' }, 'doubles.4': { to: 'guard' } },
  metamorphosis: { 'jog.6': { to: 'helmet' }, 'jog.10': { to: 'window', kind: 'close', angle: 0.4 }, 'jog.11': { to: 'sandurz' }, 'jog.15': { to: 'window', kind: 'close', angle: 0.3 }, 'maid.1': { to: 'skroob' }, 'maid.2': { to: 'window', kind: 'mcu', angle: 0.35 }, 'maid.3': { to: 'window', kind: 'close', angle: 0.35 }, 'maid.4': { to: 'window', kind: 'mcu', angle: 0.35 } },
  reverse: { 'flipped.6': { to: 'mid', kind: 'mcu', angle: 0.4 } },
  infiltrate: { 'pinch.4': { kind: 'two', from: 'guard', yaw: -1.45, size: 1.15 }, 'pinch.5': { kind: 'close', from: null, angle: 0.5, side: -1 } },
  countdown: { 'red.6': { to: 'mid', kind: 'mcu', angle: 0.5 }, 'pods.5': { kind: 'two', from: 'lady', yaw: 1.35, size: 1.4 }, 'pods.6': { to: 'pod3' }, 'ten.2': { to: 'cam', kind: 'mcu', angle: 0.2, side: -1, size: 1.15 }, 'aboard.1': { to: 'barf' }, 'cancel.2': { to: 'helmet', kind: 'mcu' } },
  special: { 'order.1': { to: 'barf' }, 'order.2': { to: 'starr' }, 'sick.5': { to: 'waitress' }, 'alien.6': { to: 'cam' } },
  runaway: { 'vestry.1': { to: 'vespa' }, 'vestry.3': { to: 'roland' }, 'vestry.5': { to: 'vespa' }, 'vestry.7': { to: 'vespa' }, 'altar.1': { to: 'vespa' } },
  fortune: { 'again.2': { to: 'vespa' }, 'fortune.10': { pos: [0.1, 1.4, 3.0], at: [0, 1.2, 1.25], fov: 28, kind: 'medium' }, 'apes.1': { kind: 'medium', from: null, angle: 0.5, side: -1 }, 'apes.4': { kind: 'mcu', from: null, angle: 0.45, side: -1 }, 'apes.5': { kind: 'close', from: null, angle: 0.4, side: -1, size: 1.2 } },
  finale: { 'ceremony.1': { to: 'vespa' }, 'ceremony.3': { to: 'roland' }, 'ceremony.5': { to: 'vespa' }, 'ceremony.6': { to: 'vespa' }, 'ceremony.7': { to: 'valium' }, 'ceremony.9': { to: 'roland' }, 'ceremony.13': { to: 'minister' }, 'ceremony.14': { to: 'vespa' }, 'flyover.3': { to: 'vespa' }, 'short.1': { to: 'vespa' }, 'short.2': { to: 'valium' }, 'short.4': { to: 'vespa' },
    'entrance.1': { to: 'minister', kind: 'medium', angle: 0.25, side: 1 }, 'entrance.8': { to: 'starr' }, 'best.1': { to: 'starr' }, 'best.2': { to: 'barf' }, 'vows.3': { to: 'vespa' } },
  campfire: { 'alarm.2': { to: 'starr' }, 'alarm.3': { to: 'vespa' }, 'alarm.5': { to: 'dot' }, 'alarm.7': { to: 'vespa' } },
};
