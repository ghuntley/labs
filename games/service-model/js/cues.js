// Which sound each event makes: [name, volume, options].
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
const up = n => 2 ** (SCALE[Math.min(SCALE.length - 1, Math.max(0, (n || 1) - 1))] / 12);
const FX = { glitch: 'glitch', data: 'data', zap: 'zap', boom: 'boom', sparks: 'sparks', paper: 'paper', rubble: 'rubble', steam: 'steam', dust: 'thud' };
const BLAST = { rubble: 'rubble', debris: 'rubble', zap: 'zap', steam: 'steam', glitch: 'glitch' };

export function cues(g, events, yaw = 0) {
  const out = [], p = g.p, said = new Set(events.filter(e => e.type === 'sfx').map(e => e.k));
  const at = (name, e, vol = 1, o = {}) => {
    const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
    out.push([name, vol * Math.max(0.15, 1 - d / 60), { pan: d > 1 ? (-Math.cos(yaw) * dx + Math.sin(yaw) * dz) / d * 0.7 : 0, ...o }]);
  };
  for (const e of events) switch (e.type) {
    case 'use': if (e.kind !== 'rec') out.push(['use', 0.7]); break;
    case 'hit': out.push([e.perfect ? 'perfect' : 'good', 0.8, { rate: up(e.streak), vary: 0 }]); if (e.k && FX[e.k]) out.push([FX[e.k], 0.4]); break;
    case 'refuse': out.push(['click', 0.5, { rate: 0.6, gap: 0.4 }]); break;
    case 'miss': out.push(['miss', 0.7]); break;
    case 'pickup': out.push(['pickup', 0.7, { rate: up(e.streak), vary: 0 }]); break;
    case 'task': out.push(['task', 0.6, { vary: 0 }]); break;
    case 'goal': out.push(['goal', 0.6, { vary: 0, gap: 1 }]); break;
    case 'right': out.push(['right', 0.7, { rate: up(e.n), vary: 0 }]); break;
    case 'wrong': out.push(['wrong', 0.7]); break;
    case 'record': out.push(['record', 0.7, { vary: 0 }]); break;
    case 'job': case 'help': out.push(['task', 0.6, { rate: 1.12, vary: 0 }]); break;
    case 'scan': out.push(['scan', 0.7]); break;
    case 'dodge': out.push(['dodge', 0.8, { vary: 0.1 }]); break;
    case 'perfectDodge': out.push(['evade', 0.7]); break;
    case 'hurt': out.push(['hurt', 0.9]); break;
    case 'fail': out.push(['fail', 0.9]); break;
    case 'danger': out.push(['danger', 0.8, { vary: 0 }]); break;
    case 'warn': at(e.k === 'melee' ? 'wind' : 'warn', e, 0.8, { gap: 0.25 }); break;
    case 'strike': at('strike', e, 0.8); break;
    case 'shot': at('shot', e, 0.6); break;
    case 'blast': at(BLAST[e.k] || 'boom', e, 0.9, { vary: 0.1, gap: 0.08 }); break;
    case 'strain': out.push(['strain', 0.6, { rate: 0.8 + e.v * 0.8 }]); break;
    case 'emote': out.push(['emote', 0.6]); break;
    case 'card': out.push(['card', 0.7, { vary: 0 }]); break;
    case 'warp': if (e.door) out.push(['door', 0.7]); break;
    case 'sfx': out.push([e.k, 0.8]); break;
    case 'fx': if (FX[e.k] && !said.has(FX[e.k])) at(FX[e.k], e, 0.6); break;
  }
  return out;
}
