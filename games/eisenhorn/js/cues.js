// Maps simulation events to sounds. Shared by live play and the trailer mix.
const BEASTS = new Set(['carnodon', 'beast', 'horror', 'spawn', 'brute']);
const CAPTION = { alarm: '[Alarm raised]', boss: '[A dreadful presence arrives]', roar: '[A beast roars]', boom: '[Explosion]', wind: '[Enemy winds up]', aim: '[Enemy takes aim]', backlash: '[The Warp lashes back]', reveal: '[Something hidden stirs]', heart: '[Heartbeat]' };

export class Cues {
  constructor() { this.t = 0; this.last = {}; this.stepT = 0; this.heartT = 0; this.streak = 0; this.n = 0; }
  frame(sim, events, dt) {
    this.t += dt; const out = [], p = sim.p;
    const r = () => 0.94 + Math.random() * 0.12;
    const add = (name, gain = 1, rate = 1, o = {}) => {
      const gap = o.gap ?? 0.05; if (this.t - (this.last[name] ?? -9) < gap) return; this.last[name] = this.t;
      const pan = o.x != null ? Math.max(-0.8, Math.min(0.8, (o.x - p.x) / 12)) : 0;
      const att = o.x != null ? Math.max(0.3, 1 - Math.hypot(o.x - p.x, o.z - p.z) / 30) : 1;
      out.push({ name, gain: gain * att, rate, pan, duck: o.duck || 0, cap: CAPTION[name] });
    };
    for (const e of events) {
      const f = e.f;
      switch (e.type) {
        case 'swing': add('swing' + e.act, 0.8, r()); break;
        case 'hit':
          if (e.how === 'melee') add(e.n > 25 ? 'hit2' : 'hit' + (this.n++ % 2), 0.9, r(), { gap: 0.04 });
          else if (e.how === 'shot') add('hit1', 0.35, 1.4, { x: e.x, z: e.z });
          else if (e.how === 'will') add('zap', 0.4, r(), { gap: 0.1 });
          break;
        case 'guard': case 'deflect': add('clash', 0.7, r()); break;
        case 'shieldBreak': add('clash', 0.8, 0.6); break;
        case 'kill': if (f.boss) add('forbid', 1, 0.8, { duck: 1 }); else if (e.how !== 'ally') add('kill', 0.8, r() * (1 + Math.min(this.streak++, 6) * 0.03)); break;
        case 'shoot': add('shot', 0.7, r()); break;
        case 'reload': add('reload', 0.7); break;
        case 'allyShot': add(e.daemon ? 'zap' : 'las', e.daemon ? 0.5 : 0.3, r() * 0.9, { x: e.a.x, z: e.a.z, gap: 0.12 }); break;
        case 'foeShot': add(e.kind === 'orb' ? 'cast' : 'las', 0.4, r() * 0.8, sim.ride ? { gap: 0.1 } : { x: f.x, z: f.z, gap: 0.08 }); break;
        case 'dodge': add('dodge', 0.7, r()); break;
        case 'perfect': add('perfect', 0.8); break;
        case 'deny': add('deny', 0.6, 1, { gap: 0.3 }); break;
        case 'will': add('will', 0.9, 1, { duck: 0.5 }); break;
        case 'sight': add('sight', 0.8); break;
        case 'reveal': add('reveal', 0.8, 1, { gap: 0.3 }); break;
        case 'clue': add('clue', 0.8, 1 + (sim.found || 0) * 0.04); break;
        case 'forbidWind': add('charge', 0.8); break;
        case 'forbid': add('forbid', 1, 1, { duck: 1 }); break;
        case 'backlash': add('backlash', 1, 1, { duck: 1 }); break;
        case 'summon': add('dark', 0.7); break;
        case 'wind': {
          const m = e.move, o = { x: f.x, z: f.z, gap: 0.25 };
          if (['snipe', 'beam', 'shoot', 'volley'].includes(m)) add('aim', m === 'shoot' ? 0.5 : 1, 1, o);
          else if (['cast', 'orbs', 'rain', 'nova', 'summon'].includes(m)) add('cast', 0.7, 1, o);
          else if (m === 'charge' && BEASTS.has(f.kind)) add('roar', 0.6, f.kind === 'beast' ? 1.5 : 1, { ...o, gap: 2 });
          else add('wind', 0.9, r(), o);
          break;
        }
        case 'foeSwing': add('swing1', 0.4, 0.8, { x: f.x, z: f.z }); break;
        case 'slam': add('slam', 0.8, r(), { x: e.x, z: e.z }); break;
        case 'nova': add('will', 0.8, 0.7, { x: e.x, z: e.z }); break;
        case 'beam': add(e.w > 1 ? 'beam' : 'shot', 0.8, e.w > 1 ? 1 : 0.7); break;
        case 'blast': add(e.kind === 'shell' ? 'boom' : e.kind === 'debris' ? 'debris' : 'zap', 0.7, r(), { x: e.x, z: e.z, gap: 0.1 }); break;
        case 'blink': add('dodge', 0.8, 0.6); break;
        case 'hurt': add('hurt', 0.9, r()); this.streak = 0; break;
        case 'died': add('kill', 1, 0.6, { duck: 1 }); break;
        case 'boss': add('boss', 0.9, 1, { duck: 0.8 }); if (BEASTS.has(f.kind)) add('roar', 0.8); break;
        case 'phase': case 'exposed': add('roar', 0.8, 0.8); break;
        case 'alarm': add('alarm', 0.9); break;
        case 'won': case 'cleared': add('done', 0.7); break;
        case 'sanction': case 'respawn': add('reveal', 0.9, 0.8); break;
        case 'rideShot': add('las', 0.35, 0.7 * r()); break;
        case 'rideKill': add('boom', 0.8, r()); break;
        case 'rideWind': add('aim', 0.8); break;
        case 'crash': add('slam', 1); break;
        case 'gate': add('gate', 0.6, 1 + Math.min(e.n, 8) * 0.06); break;
      }
    }
    if (!sim.ride) {
      if (p.speed > 2 && p.st === 'move') { this.stepT -= dt * p.speed; if (this.stepT <= 0) { this.stepT = 1.7; add('step', 0.5, 0.8 + Math.random() * 0.4); } }
      if (sim.combat && p.hp > 0 && p.hp < p.max * 0.3) { this.heartT -= dt; if (this.heartT <= 0) { this.heartT = 1; add('heart', 0.8); } }
    }
    return out;
  }
}

export function ambienceFor(b) {
  if (b.mood === 'warp' || b.env === 'dream' || b.env === 'xeno') return 'warp';
  if (b.mood === 'fire' || b.env === 'battle') return 'fire';
  if (['ship', 'industry', 'cryo', 'train', 'void'].includes(b.env)) return 'hum';
  if (['cathedral', 'tomb', 'manor', 'study', 'prison', 'cavern'].includes(b.env)) return 'hall';
  if (b.mood === 'storm' && !['ice', 'mountain', 'waste'].includes(b.env)) return 'rain';
  return 'wind_';
}
export function scoreFor(b) {
  if (b.type === 'fight' || b.type === 'duel' || b.type === 'run') return b.mode === 'spar' || b.mode === 'train' ? 'inquest' : 'battle';
  if (b.type === 'sneak' || b.type === 'rite' || ['warp', 'red', 'green'].includes(b.mood) || ['tomb', 'dream', 'xeno', 'prison'].includes(b.env)) return 'dread';
  return 'inquest';
}
