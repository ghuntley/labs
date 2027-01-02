// Which sound answers which event. Pure, so capture can log the same cues.
import { clamp, rng } from '../core/util.js';
import { lookOf } from './looks.js';
import { TIERS } from '../core/data.js';

/** Matches fnv() in tests/dungeon-crawler-carl/audio/perform.py. */
export function lineKey(who, text) {
  const s = who + '|' + text; let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16);
}

const VOX = { gob: ['gobAtk', 'gobDie'], brute: ['bruteAtk', 'bruteDie'], wolf: ['wolfAtk', 'wolfDie'], ogre: ['ogreAtk', 'bossDie'], spider: ['spiderAtk', 'spiderDie'], squeak: ['squeak', 'squeak'],
  goo: ['squish', 'splat'], oink: ['oink', 'bruteDie'], psi: ['psi', 'psi'], buzz: ['buzz', 'spiderDie'], chirp: ['chirp', 'chirp'], cat: ['hiss', 'meow'] };
const SFX = { roll: 'roll', swing: 'swing', swingHeavy: 'swingHeavy', drink: 'potion', cheer: 'cheer', use: 'use', boost: 'boost', fuse: 'fuse' };
const FX = { stomp: 'stomp', coins: 'coin', fog: 'fog', smoke: 'fog', raise: 'raise', shell: 'shell', teleport: 'teleport', custard: 'splat', mana: 'heal', buff: 'powerup', heal: 'heal', magic: 'holy', poof: 'poof',
  missile: 'missile', torch: 'glass', boom: 'explode', bigboom: 'bigboom', crash: 'crash', slam: 'slam', quake: 'quake', rumble: 'quake', erupt: 'quake', splat: 'splat', pop: 'pop', shot: 'gunshot',
  collapse: 'bigboom', beacon: 'holy', cheer: 'crowd', whiteout: 'holy', lights: 'switch', bars: 'gate', rave: 'powerup', flip: 'psi', unflip: 'psi', engine: 'engine', grubs: 'grubs', passby: 'quake',
  dropbomb: 'throw', blast: 'explode', alarm: 'alarm', red: 'alarm', click: 'click', creak: 'creak', horn: 'horn', roar: 'bossRoar' };
const BIG = new Set(['bigboom', 'collapse', 'horn', 'roar', 'crowd', 'bossin']);
const STRIKE = { lava: 'explode', bomb: 'explode', acid: 'splat', spew: 'splat', pop: 'pop', psi: 'psi', nova: 'psi', plates: 'clang', frenzy: 'swingHeavy', sweep: 'swingHeavy', barrage: 'slam' };

export function songFor(g) {
  if (!g) return 'explore';
  if (g.mode === 'dead') return null;
  if (g.ride) return 'ride';
  const q = g.goal, base = g.ch.music;
  if (q && !q.done && g.mode === 'play') {
    if (q.kind === 'boss') return base === 'metal' ? 'metal' : 'boss';
    if ((q.kind === 'fight' && q.engaged) || q.kind === 'flee' && g.chaser) return base === 'metal' || base === 'boss' ? base : 'battle';
  }
  if (g.rave && g.ch.n === 26) return 'boss';
  if (base === 'ride') return 'explore';
  if (g.collapsed) return 'tense';
  if (base === 'calm' && !g.safe && (g.lay === 'maze' || g.lay === 'corridor')) return 'explore';
  if (g.safe && (base === 'tense' || base === 'boss' || base === 'explore') && g.set !== 'guild') return 'calm';
  return base;
}

export class Cues {
  constructor(seed = 1) { this.rand = rng(seed); this.t = 0; this.last = {}; this.stepT = 0; this.beat = 0; }
  /** Returns [{name, vol, pan, rate, duck, vary}] and voice requests [{voice, prio}]. */
  frame(g, events, dt, yaw = 0) {
    const out = [], me = g.p; this.t += dt;
    const add = (name, vol = 1, at = null, o = {}) => {
      if (!name || this.t - (this.last[name] ?? -9) < (o.gap ?? 0.05)) return;
      let pan = 0;
      if (at && at !== me && at.x !== undefined) {
        const dx = at.x - me.x, dz = at.z - me.z, d = Math.hypot(dx, dz);
        vol *= clamp(1.1 - d / 30, 0.15, 1);
        if (d > 0.5) pan = clamp((-Math.cos(yaw) * dx + Math.sin(yaw) * dz) / d, -1, 1) * 0.7;
      }
      if (vol < 0.04) return;
      this.last[name] = this.t;
      out.push({ name, vol: +Math.min(1.2, vol).toFixed(3), pan: +pan.toFixed(2), rate: o.rate || 1, duck: o.duck || 0, vary: o.vary ?? 1 });
    };
    const say = (voice, prio = 1) => out.push({ voice, prio });
    const ui = (n, v = 0.7, o) => add(n, v, null, { vary: 0, ...o });
    const vox = e => VOX[lookOf(e.look).voice] || VOX.brute;
    const awake = g.s.flags.includes('awake') && !g.cat.hidden;
    for (const e of events) {
      switch (e.t) {
        case 'sfx': if (e.n === 'call') { say('ccall', 3); add('meow', 0.5); } else if (e.n === 'cheer') { add('cheer', 0.7); say(awake && this.rand() < 0.5 ? 'dtaunt' : 'ctaunt', 2); } else add(SFX[e.n], e.n === 'swing' ? 0.6 : 0.8, e.e); break;
        case 'hit': {
          if (e.dot) break;
          if (e.blocked) { add('clang', 0.5, e.e); break; }
          const mine = e.src === me, heavy = e.kind === 'heavy' || e.kind === 'stomp' || e.crit;
          if (e.kind === 'blast') break;
          if (e.kind === 'missile') { add('zapHit', mine ? 0.7 : 0.35, e.e, { gap: 0.1 }); break; }
          if (e.kind === 'shuriken' || e.kind === 'sling' || e.kind === 'arrow') { add('thunk', 0.5, e.e); break; }
          const n = e.e.def?.blood === 'goo' ? 'squish' : 'punch';
          if (mine) { add(n, heavy ? 1 : 0.75, null, { rate: me.cat ? 1.4 : 1 }); if (heavy) add('crunch', 0.6, null, { gap: 0.1 }); }
          else add(n, 0.3, e.e, { gap: 0.15 });
          break;
        }
        case 'die':
          if (e.e.boss) { add('bossDie', 1, null, { duck: 1, vary: 0 }); add('crowd', 0.9, null, { vary: 0 }); add('victory', 0.8, null, { vary: 0 }); say('win', 4); }
          else if (e.kind === 'pop') add('pop', 0.8, e.e);
          else if (e.e.team === 'foe') { add(vox(e.e)[1], 0.6, e.e, { gap: 0.12 }); if (e.src === g.cat && awake && this.rand() < 0.15) say(!me.cat && this.rand() < 0.2 ? 'cdamn' : 'dkill', 1); else if (e.src === me && !me.cat && this.rand() < 0.06) say('ckill', 0); }
          break;
        case 'hurt': if (e.dot) { add('sizzle', 0.3, null, { gap: 0.8 }); break; } add('hurt', 0.8, null, { gap: 0.12 }); if (this.rand() < 0.4) add(me.cat ? 'hiss' : 'grunt', 0.6, null, { gap: 1 }); if (me.hp < me.max * 0.3 && awake && !me.cat) say('dhurt', 1); break;
        case 'heal': add('heal', 0.7); break;
        case 'debuff': add('psi', 0.5, null, { rate: 1.3 }); break;
        case 'dodge': ui('perfect', 0.7); if (this.rand() < 0.3) say('dodge', 1); break;
        case 'shoot': { const k = e.pr.kind; if (e.pr.lob) { add(k === 'lava' || k === 'acid' ? 'spit' : 'throw', 0.7, e.pr); if (k === 'bomb') add('sizzle', 0.5); } else add(k === 'missile' ? 'missile' : k === 'goo' ? 'spit' : k === 'arrow' ? 'bow' : 'throw', e.pr.big ? 0.9 : 0.4, e.pr, { rate: e.pr.big ? 0.8 : 1.15, gap: 0.08 }); break; }
        case 'blast': add(e.kind === 'jug' ? 'glass' : 'explode', 1, e, { gap: 0.08, duck: 0.6 }); break;
        case 'strike': { const t = e.tele; if (!t.dmg) { add('charge', 0.7, t); break; } const n = STRIKE[t.kind] || (t.shape === 'cone' ? 'swing' : t.shape === 'line' ? 'spit' : 'slam'); add(n, t.src?.boss ? 0.9 : 0.55, t, { gap: 0.1 }); break; }
        case 'windup': if (e.e.boss) ui('warn', 0.6, { gap: 0.5 }); else if (this.rand() < 0.5) add(vox(e.e)[0], 0.45, e.e, { gap: 0.4 }); break;
        case 'weak': ui('perfect', 0.8, { rate: 0.8 }); say('weak', 1); break;
        case 'boss': ui('bossin', 1, { duck: 1 }); add('bossRoar', 0.8, null, { rate: e.e.kind === 'ralph' ? 1.5 : 1 }); say('boss', 4); break;
        case 'wave': add('warn', 0.4, null, { rate: 1.2, gap: 2 }); break;
        case 'fx': if (e.quiet) break; add(FX[e.n], e.n === 'coins' ? 0.5 : 0.85, e.story ? null : e, { duck: BIG.has(e.n) || BIG.has(FX[e.n]) ? 1 : 0, gap: 0.15 }); if (e.n === 'collapse') add('quake', 1); break;
        case 'note': if (/multi-kill/.test(e.text)) say('multi', 2); else if (/^Custard|^Gold Rush\.\.\./.test(e.text) && !me.cat) say('cdamn', 2); break;
        case 'refuse': ui('refuse', 0.4, { gap: 0.3 }); break;
        case 'ach': ui('achieve', 0.8, { duck: 1, gap: 1 }); say('ach', 2); break;
        case 'codex': ui('notify', 0.3, { gap: 1 }); break;
        case 'loot': add(e.id === 'gold' ? 'coin' : 'pickup', 0.6, null, { gap: 0.15 }); break;
        case 'coin': add('coin', 0.4, null, { gap: 0.1 }); break;
        case 'learn': case 'skill': case 'star': ui('notify', 0.6); break;
        case 'levelup': ui('levelup', 0.8, { duck: 1 }); say('lvl', 3); break;
        case 'favor': add('crowd', 0.9, null, { duck: 1 }); add('powerup', 0.6); if (!events.some(x => x.t === 'sponsor') || this.rand() < 0.5) say('favor', 3); else say('sponsor', 3); break;
        case 'sponsor': ui('loot', 0.6); break;
        case 'raid': if (e.on) { ui('horn', 0.5); say('raid', 2); } else if (e.won) { ui('clear', 0.7); say('raidwin', 2); } break;
        case 'feed': ui('blip', 0.3, { gap: 0.5 }); break;
        case 'line': if (e.line.who === 'sys' || e.line.who === 'ann' || e.line.who === 'card') ui('notify', 0.35); else if (/chat/.test(e.line.who)) ui('blip', 0.5); else if (e.line.who === 'donut' && this.rand() < 0.08) add('meow', 0.25); break;
        case 'chose': add(e.h >= 3 ? 'cheer' : 'select', 0.6); break;
        case 'goal': if (e.g.kind === 'boxes' || e.g.kind === 'craft') ui('open', 0.6); else if (e.g.text) ui('tick', 0.4); break;
        case 'goaldone': if (e.g.kind === 'fight') ui('clear', 0.6, { duck: 0.6 }); else if (e.g.kind !== 'talk') ui('select', 0.5); break;
        case 'mode': if (e.m === 'menu') ui('open', 0.6); break;
        case 'box': { const r = TIERS[e.b.tier]?.rank || 0; add('chest', 0.8, null, { gap: 0.1 }); if (r >= 2) ui('loot', 0.8, { gap: 0.5 }); if (r >= 4) say('legend', 3); else if (r >= 2) say('box', 1); break; }
        case 'gear': add('equip', 0.7); break;
        case 'craft': if (e.ok) { add('hammer', 0.8); if (e.perfect) ui('perfect', 0.5); } else ui('refuse', 0.6); break;
        case 'ride': if (e.on) add('engine', 0.9); break;
        case 'end': ui(e.last ? 'victory' : 'clear', 0.8, { duck: 1 }); break;
        case 'dead': add('death', 0.9); ui('defeat', 0.8, { duck: 1 }); say('dead', 4); break;
        case 'donut': if (e.m === 'carry' || (e.m === 'perch' && !awake)) add('meow', 0.5); break;
      }
    }
    if (g.mode === 'play') {
      if (me.speed > 1.5 && !g.ride && !me.cat) { this.stepT -= dt * me.speed; if (this.stepT <= 0) { this.stepT = 2; add('step', 0.3); } }
      if (me.hp < me.max * 0.3 && !me.dead) { this.beat -= dt; if (this.beat <= 0) { this.beat = 0.9; ui('heartbeat', 0.7); } }
    }
    return out;
  }
}
