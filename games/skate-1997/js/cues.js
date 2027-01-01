// Which sound each game event makes. Shared by live play and offline capture.
// Returns [name, gain, rate] or null.
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
const semi = n => 2 ** (n / 12);

export const LEVEL = { ollie: 0.55, land: 0.6, push: 0.16, flip: 0.3, catch: 0.3, clack: 0.5, kerb: 0.25, bonk: 0.5, bail: 0.7, crash: 0.8, coin: 0.35, bank: 0.3, cash: 0.3, boost: 0.5, whoosh: 0.35, smash: 0.7, thud: 0.6, honk: 0.16, whistle: 0.14, refuse: 0.15, click: 0.25, back: 0.25, tick: 0.25, go: 0.3, gate: 0.4, pager: 0.12, shutter: 0.7, alert: 0.25, warn: 0.35, cheer: 0.35, tape: 0.4, skitch: 0.5, passed: 0.7, failed: 0.45, busted: 0.7, news: 0.7, hit: 0.8, riser: 0.5 };
export const CAPTION = { siren: '[siren wailing]', honk: '[car horn]', whistle: '[whistle blows]', alert: '[alarm]', warn: '[officer shouts]', pager: '[pager beeps]', cheer: '[crowd cheers]', crash: '[crash]', heli: '[helicopter overhead]', smash: '[clatter]' };

export function cueFor(e) {
  switch (e.type) {
    case 'ollie': return ['ollie', 1, 1];
    case 'land': return e.impact > 2 ? ['land', Math.min(1.3, 0.4 + e.impact / 10), e.impact > 10 ? 0.85 : 1] : null;
    case 'push': return ['push', 1, 1];
    case 'flip': return ['flip', 1, 1];
    case 'catch': case 'grab': return ['catch', 1, 1];
    case 'grind': return [e.surf === 'rail' ? 'clack' : 'catch', 1, e.swap ? 1.2 : 1];
    case 'kerb': return ['kerb', 1, 1];
    case 'manual': return ['catch', 0.6, 0.8];
    case 'bonk': return ['bonk', 0.4 + e.power * 0.6, 1];
    case 'bail': return e.cause === 'car' ? null : ['bail', 1, 1];
    case 'crash': return ['crash', 1, 1];
    case 'launch': return ['whoosh', 1, 0.8];
    case 'boost': return ['boost', 1, 1];
    case 'near': case 'dodge': return ['whoosh', 1, 1.3];
    case 'slide': return ['push', 2, 0.7];
    case 'wobble': return ['catch', 1, 0.7];
    case 'refuse': return ['refuse', 1, 1];
    case 'pickup': return ['coin', 1, semi(PENTA[Math.min(7, Math.max(0, (e.n || 1) - 1))])];
    case 'bank': return ['bank', Math.min(1.3, 0.6 + e.value / 4000), 1];
    case 'cash': return e.why === 'combo' ? null : ['cash', 1, 1];
    case 'buy': return ['cash', 1.2, 1];
    case 'smash': return ['smash', 1, e.kind === 'cone' ? 1.5 : e.kind === 'bin' ? 0.75 : 1];
    case 'thud': case 'tackled': return ['thud', 1, 1];
    case 'honk': return ['honk', 1, 1];
    case 'whistle': return ['whistle', 1, 1];
    case 'windup': return ['warn', 1, 1];
    case 'heat': return e.up ? ['alert', 1, 1] : null;
    case 'roadblock': return ['alert', 0.8, 0.8];
    case 'escaped': return ['gate', 1, 0.8];
    case 'skitch': return ['skitch', 1, 1];
    case 'unskitch': return ['whoosh', 0.7, 1];
    case 'gate': case 'drop': case 'stepDone': return ['gate', 1, 1];
    case 'progress': return ['tick', 0.8, 1 + (e.n || 0) * 0.06];
    case 'tick': return ['tick', 1, 1];
    case 'tape': case 'grabbed': return ['tape', 1, 1];
    case 'gap': return ['cheer', 1, 1];
    case 'photo': return ['shutter', 1, 1];
    case 'say': return ['pager', 0.7, 1];
    case 'passed': return ['passed', 1, 1];
    case 'failed': return ['failed', 1, 1];
    case 'out': return ['busted', 1, 1];
    case 'sessionEnd': return ['passed', 1, 1];
    case 'event': return e.phase === 'gather' ? ['pager', 1, 1] : e.phase === 'play' ? ['go', 1, 1] : e.won ? ['passed', 0.8, 1] : null;
  }
  return null;
}
export const STINGERS = new Set(['passed', 'failed', 'busted', 'news', 'hit']);
