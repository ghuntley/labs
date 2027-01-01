// Maps simulation events to sounds: [name, volume, variant, delay].
// Shared by live play and offline capture.
export function cuesFor(e, me) {
  const mine = e.v === me;
  switch (e.type) {
    case 'fest': return [['fest', 0.9]];
    case 'raid': return [['alarm', 0.8]];
    case 'repelled': return [['unlock', 0.8]];
    case 'overrun': return [['fail', 0.6]];
    case 'vip': return [['vip', 0.6]];
    case 'over': return [['over', 0.8]];
    case 'peer': return e.what === 'join' ? [['join', 0.7]] : [];
    case 'bonk': if (!mine) return e.f?.target === me ? [['bonk', 0.8], ['coin', 0.6, 0, 0.08]] : near(e, me) ? [['bonk', 0.25]] : []; break;
  }
  if (!mine) return [];
  switch (e.type) {
    case 'take': return [['take', 0.8]];
    case 'drop': return [['back', 0.8]];
    case 'toggle': return [[e.on ? 'on' : 'off', 0.8]];
    case 'refuse': return e.why === 'dash' ? [] : [['refuse', e.why === 'nothing' || e.why === 'fresh' || e.why === 'wait' ? 0.5 : 0.9]];
    case 'launch': return e.pkce ? [['launch', 0.7], ['seal', 0.7, 0, 0.12]] : [['launch', 0.8]];
    case 'dash': return [['dash', 0.7]];
    case 'gate': return [['gate', 0.7]];
    case 'consent': return (e.v.asked ?? []).map((_, i) => ['tick', 0.7, 0, 0.1 + i * 0.12]);
    case 'code': return e.perfect ? [['allow', 0.8], ['perfect', 0.8, 0, 0.05]] : [['allow', 0.8]];
    case 'denied': return [['deny', 0.9]];
    case 'missing': return [['err', 0.8]];
    case 'callback': return [['tube', 0.8]];
    case 'issued': return [['issued', 0.8]];
    case 'granted': return [['granted', 0.8]];
    case 'unit': return [[e.write ? 'post' : 'unit', 0.8, Math.min(9, e.n - 1)]];
    case 'page': return [['tick', 0.5, 0, 0.1]];
    case 'chain': return [['chain', 0.8, 0, 0.1]];
    case 'complete': return [['complete', 0.85, 0, 0.05]];
    case 'apierr': return [['err', e.status === 403 ? 0.5 : 0.8]];
    case 'expiring': return [['warn', 0.8]];
    case 'lapsed': return [['err', 0.9]];
    case 'refreshing': return [['refresh', 0.8]];
    case 'refreshed': return [['refreshed', 0.8]];
    case 'revoked': return [['revoke', 0.9]];
    case 'codefail': return e.why === 'used' ? [] : [['fail', 0.8]];
    case 'bonk': return [['bonk', 0.9]];
    case 'perfect': return [['dodge', 0.8]];
    case 'windup': return [[e.kind === 'bandit' ? 'windup' : 'windup2', 0.8]];
    case 'lunge': return [['lunge', 0.6]];
    case 'snatch': return [['snatch', 0.9]];
    case 'pkceheld': return [['stamp', 0.9]];
    case 'breach': return [['stolen', 0.8], ['fail', 0.7, 0, 0.3]];
    case 'tooslow': return [['poof', 0.8]];
    case 'forge': return [['forge', 0.9]];
    case 'statecheck': return e.ok ? [['stamp', 0.75]] : [['fail', 0.9]];
    case 'stolen': return [['stolen', 0.9]];
    case 'leak': return [['leak', 0.8]];
    case 'dud': return [['poof', 0.8]];
    case 'assist': return [['coin', 0.8, 0, 0.08]];
    case 'viplost': return [['back', 0.8]];
  }
  return [];
}
const near = (e, me) => me && Math.hypot(e.x - me.x, e.y - me.y) < 500;
export const DUCK = new Set(['complete', 'stamp', 'fest', 'alarm', 'stolen', 'deny', 'unlock', 'fail']);
export const songFor = cfg => (cfg.rush ? 3 : { errand: 0, scopes: 1, state: 2, pkce: 1, refresh: 0, bearer: 2 }[cfg.id] ?? 0);

// Captions for sounds that carry information.
export const CAPTIONS = { windup: 'Thief winding up', expiring: 'Token ticking down', stolen: 'Alarm: token stolen', raid: 'Raid siren', fest: 'Festival fanfare', vip: 'VIP chime', forge: 'Forger scribbling', snatch: 'Camera snap: code copied' };
