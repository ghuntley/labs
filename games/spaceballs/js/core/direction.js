// Per-line coverage chosen against the film. Keyed by chapter, then by line id ('group.3') or group ('group').
// A value is a frame kind ('close'), a set shot name, 'hold', or { kind, on, from, angle, side, fov, dist, lift, x, y, push, light, shot, pos, at, ... }.
// { to: 'starr' } alone only says whom the line is spoken to.
export const DIRECTION = {
  crash: { 'angry.6': { to: 'starr' }, 'landed.4': { to: 'barf' }, 'landed.5': { to: 'vespa' }, 'landed.6': { to: 'starr' }, 'landed.7': { to: 'barf', kind: 'mcu' }, 'landed.8': { to: 'dot' }, 'landed.9': { to: 'barf' }, 'landed.10': { to: 'dot' }, 'face.5': { to: 'starr', kind: 'mcu', yaw: -1.5, turn: false }, 'face.8': { to: 'vespa' } },
  rescue: { 'speech.6': { to: 'car', kind: 'mcu', angle: 0.95, side: -1, turn: false }, 'intercom.2': { to: 'vespa' } },
  dinks: { 'revive.1': { to: 'dink' }, 'revive.2': { to: 'dink' }, 'revive.4': { to: 'barf' }, 'cruiser.1': { to: 'sandurz' }, 'cruiser.8': { to: 'helmet' } },
  kidnap: { 'reveal.4': { to: 'helmet' }, 'alarm.3': { to: 'starr' } },
  temple: { 'tunnel.2': { to: 'vespa' }, 'tunnel.5': { to: 'starr' }, 'tunnel.7': { to: 'barf' }, 'wake.2': { to: 'barf', kind: 'medium', from: null, yaw: 1.9 }, 'wake.1': { to: 'starr' }, 'wake.8': { to: 'starr' }, 'voice.2': { to: 'starr' }, 'flamer.1': { to: 'starr' }, 'flamer.3': { to: 'starr' } },
  training: { 'rescue.1': { to: 'starr' }, 'lifted.4': { kind: 'cowboy', from: null, angle: 0.6, side: 1, lift: -0.2, size: 1.2 } },
  comb: { 'report.1': { to: 'trooper' } },
  campfire: { 'alarm.2': { to: 'starr' }, 'alarm.3': { to: 'vespa' }, 'alarm.5': { to: 'dot' }, 'alarm.7': { to: 'vespa' } },
};
