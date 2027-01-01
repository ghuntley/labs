// Which sound answers which event. Pure, so capture can log the same cues.
import { CLASSES, SKILLS } from './data.js';
import { clamp, rng } from './util.js';

const ACT = { hew: 'swingHeavy', rush: 'charge', cleave: 'swingWide', bellow: 'orcRoar', whirl: 'whirl', avatar: 'powerup', cut: 'swingLight', step: 'shadow', evisc: 'stab', fan: 'fan', veil: 'shadow', frenzy: 'powerup',
  quick: 'bow', pierce: 'bowHeavy', volley: 'volley', leap: 'roll', sting: 'bow', rain: 'volley', bolt: 'zap', mend: 'heal', chain: 'thunder', totem: 'totem', wolves: 'howl', ancestors: 'ancestors',
  lash: 'chain', roll: 'roll', potion: 'potion', scroll: 'scroll' };
const VOICE = { wolf: 'wolf', spider: 'spider', human: 'human', ogre: 'ogre', colossus: 'golem' };
export const CAPTIONS = { gate: '[Portcullis grinding open]', horn: '[War horn]', crowd: '[Crowd roars]', bossRoar: '[Champion bellows]', thunder: '[Thunder cracks]', warn: '[Warning tone]' };

export function songFor(sim) {
  if (!sim) return 'calm';
  if (sim.phase === 'fight') return sim.waveDef().boss ? 'boss' : 'battle';
  return 'calm';
}

export class Cues {
  constructor(seed = 1) { this.rand = rng(seed); this.t = 0; this.last = {}; this.n = 0; this.stepT = 0; this.beat = 0; }
  /** yaw: listener facing. Returns [{name, vol, pan, rate, duck}] */
  frame(game, events, dt, yaw = 0) {
    const out = [], sim = game.sim, me = game.me; this.t += dt;
    const add = (name, vol = 1, at = null, o = {}) => {
      const gap = o.gap ?? 0.05;
      if (this.t - (this.last[name] ?? -9) < gap) return;
      let pan = 0;
      if (at && at !== me) {
        const dx = at.x - me.x, dz = at.z - me.z, d = Math.hypot(dx, dz);
        vol *= clamp(1 - d / 40, 0.12, 1) * (o.keep ? 1 : 0.55);
        if (d > 0.5) pan = clamp((-Math.cos(yaw) * dx + Math.sin(yaw) * dz) / d, -1, 1) * 0.7;
      }
      if (vol < 0.04) return;
      this.last[name] = this.t;
      out.push({ name, vol: +Math.min(1.2, vol).toFixed(3), pan: +pan.toFixed(2), rate: o.rate || 1, duck: o.duck || 0, vary: o.vary ?? 1 });
    };
    const U = id => sim.unit(id);
    for (const e of events) {
      const s = e.s ? U(e.s) : null, d = e.d ? U(e.d) : null, mine = e.s === me.id;
      switch (e.e) {
        case 'act': if (ACT[e.k] && s) add(ACT[e.k], mine ? 0.8 : 0.6, s, { duck: mine && e.slot === 5 ? 1 : 0, rate: e.k === 'wolves' ? 1.25 : 1 }); break;
        case 'castStart': if (s) add(e.k === 'pierce' ? 'draw' : 'channel', 0.5, s, { rate: e.k === 'mend' ? 1.2 : 1 }); break;
        case 'swing': if (!s) break;
          if (s.hero) { if (s.cls < 2) add(s.cls ? 'swingLight' : 'swingHeavy', 0.35, s); else if (s.cls === 2) add('bow', 0.35, s); }
          else if (!s.def.proj) { const big = s.def.boss || s.def.elite; if (big || e.d === me.id || this.rand() < 0.3) add(VOICE[s.def.model] + 'Atk', big ? 0.8 : 0.45, s, { rate: s.def.boss ? 0.75 : 1, gap: 0.15, keep: big }); }
          else if (s.def.proj === 'spit') add('spit', 0.4, s, { gap: 0.2 }); else if (s.def.proj === 'bolt_x') add('bow', 0.4, s, { rate: 0.8, gap: 0.15 });
          break;
        case 'hit': {
          if (!d || e.k === 1) break;
          const heavy = e.k === 2 || e.c;
          if (mine) {
            const m = d.def?.model, metal = m === 'human' && d.def.look !== 'archer' && d.def.look !== 'priest';
            const n = me.cls === 3 ? 'zapHit' : m === 'colossus' ? 'rockHit' : metal ? 'clang' : m === 'spider' ? 'squish' : me.cls === 2 ? 'thunk' : 'flesh';
            add(n, heavy ? 0.9 : 0.6, null, { gap: 0.06 });
            if (heavy && me.cls < 2) add('crunch', 0.6, null, { gap: 0.1 });
          } else if (e.d === me.id) { add(heavy ? 'crunch' : 'hurt', heavy ? 0.9 : 0.6, null, { gap: 0.12 }); if (heavy || this.rand() < 0.25) add('grunt', 0.5, null, { gap: 1.2 }); }
          else if (s?.hero && s.cls < 2) add('flesh', 0.35, d, { gap: 0.12 });
          break;
        }
        case 'die': if (!d) break;
          if (d.hero) add('death', d === me ? 1 : 0.6, d, { keep: true });
          else if (d.def.boss) { add('bossDie', 1, null, { duck: 1, vary: 0 }); add('crowd', 1, null, { vary: 0 }); }
          else if (d.team === 1 && e.s !== e.d) add(VOICE[d.def.model] + 'Die', mine ? 0.7 : 0.5, d, { gap: 0.12, rate: d.def.elite ? 0.85 : 1 });
          break;
        case 'impact': add(e.k === 'rush' ? 'slam' : e.k === 'frost' ? 'frost' : 'shadow', e.k === 'smoke' ? 0.3 : 0.8, e, { keep: mine }); break;
        case 'kicked': add('interrupt', mine ? 0.9 : 0.5, null, { vary: 0 }); break;
        case 'rebirth': add('revive', 0.7, d, { keep: true }); break;
        case 'scroll': add(e.k === 'thunder' ? 'thunder' : 'revive', 1, null, { duck: 1 }); break;
        case 'chain': if (e.k === 'storm') add('zap', 0.5, s); break;
        case 'level': add('levelup', 0.8, null, { vary: 0, duck: 1 }); break;
        case 'roar': add('crowd', 1, null, { vary: 0, duck: 1 }); add('powerup', 0.6); break;
        case 'streak': if (mine) add('cheer', 0.6); break;
        case 'dodge': if (mine) add(e.p ? 'perfect' : 'tick', e.p ? 0.7 : 0.3, null, { vary: 0, gap: 0.3 }); break;
        case 'miss': if (e.d === me.id) add('swingLight', 0.3, null, { gap: 0.3 }); break;
        case 'buy': if (mine) add(e.k === 'weapon' || e.k === 'armor' ? 'anvil' : 'coin', 0.7); break;
        case 'boon': case 'talent': if (mine) add('boon', 0.7, null, { vary: 0 }); break;
        case 'wave': add('gate', 0.8, null, { vary: 0 }); add('horn', 0.8, null, { vary: 0, duck: 1, rate: sim.waveDef(e.n).boss ? 0.8 : 1 }); break;
        case 'clear': if (e.n < 11) { add('clear', 0.8, null, { vary: 0, duck: 1 }); add('cheer', 0.8); add('coin', 0.5); } break;
        case 'end': add(e.won ? 'victory' : 'defeat', 1, null, { vary: 0, duck: 1 }); if (e.won) add('crowd', 1); break;
        case 'boss': if (d) add(d.def.model === 'human' ? 'horn' : 'bossRoar', 1, null, { duck: 1, vary: 0, rate: d.def.model === 'spider' ? 1.3 : d.def.model === 'human' ? 0.7 : 1 }); break;
        case 'phase': if (d) add(d.def.model === 'human' ? 'gong' : 'bossRoar', 0.9, null, { duck: 1 }); break;
        case 'windup': {
          const S = SKILLS[e.k]; if (!S || !s) break;
          if (S.kick) add('kickWarn', s.def.boss ? 0.8 : 0.55, null, { vary: 0, gap: 0.5 });
          else if (S.shape === 'soak') add('gong', 0.7, null, { vary: 0 });
          else if (s.def.boss) add('warn', 0.6, null, { vary: 0, gap: 0.5 });
          else if (e.d === me.id) add('warn', 0.35, null, { vary: 0, gap: 0.6, rate: 1.3 });
          if (S.type === 'summon' && s.def.model === 'wolf') add('howl', 0.9, null, { rate: 0.8 });
          break;
        }
        case 'unleash': { const S = SKILLS[e.k]; if (S && s && (S.type === 'healfoe' || S.type === 'bufffoe')) add('holy', 0.5, s); if (S?.type === 'dash') add('charge', 0.8, s, { keep: true, rate: 0.8 }); break; }
        case 'blast': {
          const S = SKILLS[e.k]; if (!S || e.k === 'pounce') break;
          const q = game.teleAt?.(e.n) || sim.oldTeles?.get(e.n) || null;
          const n = S.look === 'fire' ? 'explode' : S.look === 'acid' ? 'splat' : S.look === 'holy' ? 'holy' : e.k === 'snipe' ? 'bowHeavy' : e.k === 'chains' ? 'chain' : S.shape === 'cone' ? 'swingWide' : S.type === 'dash' ? null : 'slam';
          if (n) add(n, 0.85, q, { gap: 0.12, keep: true });
          break;
        }
        case 'refuse': if (!e.quiet) add('refuse', 0.4, null, { vary: 0, gap: 0.3 }); break;
        case 'select': if (e.d) add('select', 0.35, null, { vary: 0 }); break;
        case 'jump': add('step', 0.5); break;
        case 'land': add('land', 0.5); break;
        case 'emote': if (s) add('orcRoar', 0.5, s, { keep: true, rate: 1.1 }); break;
      }
    }
    if (me.moving && !me.dead && !(me.y > 0)) { this.stepT -= dt; if (this.stepT <= 0) { this.stepT = 0.3; add('step', 0.28); } }
    if (!me.dead && me.hp < me.maxHp * 0.3 && sim.phase === 'fight') { this.beat -= dt; if (this.beat <= 0) { this.beat = 0.9; add('heartbeat', 0.7, null, { vary: 0 }); } }
    return out;
  }
}

/** Announcer and boss lines for an event: [key, priority]. */
export function lineFor(game, e) {
  const sim = game.sim;
  switch (e.e) {
    case 'wave': return sim.waveDef(e.n).boss ? null : [e.n === 0 ? 'start' : 'wave', 1];
    case 'boss': { const u = sim.unit(e.d); return u ? ['boss_' + u.type, 3] : null; }
    case 'phase': { const u = sim.unit(e.d); if (!u) return null; if (u.type === 'warden') return [e.n === 3 ? 'warden_last' : 'warden_phase', 3]; if (u.type === 'justicar') return ['justicar_phase', 2]; if (u.type === 'grukk') return ['grukk_phase', 2]; return e.n === 2 ? ['enrage', 2] : null; }
    case 'clear': return e.n >= 11 ? null : [sim.waveDef(e.n).boss ? 'bossclear' : e.g === 0 ? 'flawless' : 'clear', 2];
    case 'roar': return ['roar', 2];
    case 'streak': return e.s === game.me.id ? ['streak', 1] : null;
    case 'bored': return e.s === game.me.id ? ['bored', 1] : null;
    case 'end': return [e.won ? 'victory' : 'defeat', 4];
    case 'kicked': return e.s === game.me.id && Math.random() < 0.3 ? ['kicked', 0] : null;
    case 'die': { const u = sim.unit(e.d); return u === game.me ? ['fallen', 1] : null; }
    case 'windup': return e.k === 'execution' ? ['warden_exec', 2] : e.k === 'legion' ? ['warden_legion', 2] : null;
  }
  return null;
}
export const classLine = cls => 'pick_' + CLASSES[cls].id;
