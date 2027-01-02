// Dojo ladder: eight bouts, one checkpoint each. Skills unlock on the way up.
import { speakerName } from '../core/vocab.js';
import { TUNE, ARCH } from './tuning.js';
import { record, pause } from './modes.js';

const M = TUNE.modes;
const FIGHTERS = [
  { id: 'neo', look: 'neo:dojo', text: 'Neo · balanced, with a flurry of punches' },
  { id: 'trinity', look: 'trinity:leather', text: 'Trinity · fast kicks and the crane kick' },
  { id: 'morpheus', look: 'morpheus:dojo', text: 'Morpheus · heavy palms that break guards' },
  { id: 'switch', look: 'switch:white', text: 'Switch · quick and relentless', style: 'trinity', speed: 1.1 },
];

const BASE = ['melee', 'block', 'dodge', 'counter', 'sprint', 'vault'];
const kit = (...more) => [...BASE, ...more];
const K2 = kit('wallrun'), K3 = kit('wallrun', 'finisher', 'leap'), K4 = kit('wallrun', 'finisher', 'leap', 'focus', 'slide'), K5 = [...K4, 'bullettime'];

const ch = (text, key, n) => ({
  text, key, need: key === 'clean' ? 1 : n, hold: key === 'clean',
  get: (e, g) => (key === 'combo' ? e.best : key === 'clean' ? (e.taken <= g.player.maxHp * n ? 1 : 0) : e.counts[key] || 0),
});

// Each rung: who stands across the mat, what the player may do, and one optional feat.
export const RUNGS = [
  { id: 'warmup', title: 'Warm-up', who: 'Three brawlers', goal: 'Defeat the brawlers', advice: 'Counter when the amber chevron appears.', kit: BASE, music: 'training', par: 20,
    hint: '{attack} strikes. {heavy} ends a string. {counter} answers the amber chevron.',
    feat: ch('Counter 2 attacks', 'counter', 2),
    foes: [{ type: 'thug', cast: 'civilian:club', name: 'Brawler', at: 'a', hp: 110, gap: 1.4 }, { type: 'thug', cast: 'civilianf:club', name: 'Brawler', at: 'b', hp: 110, gap: 1.6, bark: false }, { type: 'thug', cast: 'civilian:casual', name: 'Brawler', at: 'morpheus', hp: 110, after: 7 }] },
  { id: 'patrol', title: 'Night patrol', who: 'A squad of officers', goal: 'Defeat the officers', advice: 'Throw one officer into the others to make room.', kit: BASE, music: 'action', par: 35,
    hint: 'Pull away and press {heavy} to throw one officer into another.',
    feat: ch('Throw 2 officers', 'throw', 2),
    foes: [{ type: 'cop_melee', at: 'morpheus', hp: 100 }, { type: 'cop_melee', at: 'a', hp: 100 }, { type: 'cop_melee', at: 'b', hp: 100 }, { type: 'cop_melee', at: ['c', 'd'], n: 2, hp: 90, after: 8 }] },
  { id: 'enforcer', title: 'The enforcer', who: 'An enforcer who will not flinch', advice: 'Break his guard with heavy strikes and dodge the red bursts.', kit: K2, unlock: 'Wall kicks: press {heavy} near a wall', music: 'action', par: 40,
    hint: 'Light hits bounce off him. Wear down his guard with {heavy}.',
    feat: ch('Break his guard', 'guardBreak', 1),
    foes: [{ type: 'heavy', cast: 'bigcop', name: 'Enforcer', weapon: 'fists', at: 'morpheus', hp: 420, boss: true, bark: 'bigcop', dmg: 11, block: 0.5, guard: 90, phases: [{ at: 0.5, name: 'Enraged', clip: 'taunt' }], moves: ['cross', 'hook', 'hammer', 'shove'], heavies: ['haymaker', 'tackle'], gap: 1.5, speed: 3.6 }] },
  { id: 'crew', title: 'Old friends', who: 'Apoc and Mouse', goal: 'Defeat Apoc and Mouse', advice: 'Finish one of them quickly.', kit: K3, unlock: 'Finishers: press {special} on a weakened opponent', music: 'dojo', par: 35, duel: false,
    hint: '{special} finishes a weakened opponent, or unleashes a signature move.',
    feat: ch('Land a finisher', 'finisher', 1),
    foes: [{ type: 'sparring', cast: 'apoc:coat', name: 'Apoc', at: 'a', hp: 220, block: 0.4, bark: false }, { type: 'sparring', cast: 'mouse:coat', name: 'Mouse', at: 'b', hp: 170, block: 0.3, gap: 1.8, bark: false }] },
  { id: 'rival', title: 'Rival', who: 'A rival from the crew', advice: 'Dodge late, then punish the opening.', kit: K4, unlock: 'Bullet time: press {focus}', music: 'dojo', par: 40, duel: true,
    hint: 'Dodge at the last instant with {dodge} to slow time. {focus} slows it whenever you choose.',
    feat: ch('Land 2 perfect dodges', 'perfectDodge', 2),
    foes: (g, me) => [{ type: 'sparring', cast: me === 'trinity' ? 'neo:dojo' : 'trinity:leather', name: me === 'trinity' ? 'Neo' : 'Trinity', at: 'morpheus', hp: 420, boss: true, block: 0.55, dmg: 8, gap: 1.2, speed: 5,
      moves: ['jab2', 'knifehand', 'kick_low', 'kick_front', 'elbow'], heavies: ['kick_spin', 'jump_kick', 'sweep'], phases: [{ at: 0.5, name: 'Second wind' }], bark: false }] },
  { id: 'gauntlet', title: 'Gauntlet', who: 'Everyone you have beaten', goal: 'Hold the mat', kit: K4, music: 'action_big', par: 75,
    feat: ch('Reach a 20-hit combo', 'combo', 20),
    waves: [
      { foes: [{ type: 'thug', at: ['a', 'b', 'morpheus'], n: 4, name: 'Brawler', hp: 70 }, { type: 'cop_melee', at: ['c', 'd'], n: 3, hp: 75, after: 4 }] },
      { text: 'Hold the mat', delay: 1.5, heal: 0.3, foes: [{ type: 'cop_melee', at: ['a', 'b'], n: 5, hp: 80 }, { type: 'thug', at: ['c', 'd'], n: 4, name: 'Brawler', hp: 75 }, { type: 'heavy', cast: 'bigcop', name: 'Enforcer', weapon: 'fists', at: 'morpheus', hp: 180, bark: 'bigcop', moves: ['cross', 'hook', 'hammer'] }], maxAlive: 5, stagger: 0.8 },
    ] },
  { id: 'teacher', title: 'The teacher', who: 'The master of this dojo', advice: 'Wait for an attack, counter it, then strike.', kit: K4, music: 'duel', par: 50, duel: true,
    hint: 'Mashing gets punished here. Counter with {counter}, then strike.',
    feat: ch('Land 3 perfect parries', 'parry', 3),
    foes: (g, me) => [{ type: 'master', cast: me === 'morpheus' ? 'smith:suit' : 'morpheus:dojo', name: me === 'morpheus' ? 'Agent Smith' : 'Morpheus', at: 'morpheus', hp: 520, boss: true, phases: [{ at: 0.5, name: 'No restraint' }] }] },
  { id: 'agent', title: 'The Agent', who: 'Agent Smith', advice: 'Dodge his heavy blows and save bullet time for the last phase.', kit: K5, unlock: 'Bullet evasion: press {dodge} as he fires', music: 'duel', par: 100, duel: true, final: true,
    hint: 'When he draws, press {dodge} without moving to bend away from the bullets.',
    feat: ch('Win without losing more than half your integrity', 'clean', 0.5),
    waves: [
      { foes: [{ type: 'agent', cast: 'jones', name: 'Agent Jones', at: 'morpheus', hp: 260, boss: true, style: 'gun', drop: false }], text: 'Survive his opening fire',
        update: (g, e) => { const f = e.list[0]?.f; if (f && f.def.style && (e.waveT > 7 || e.counts.bulletTime)) { f.def.style = undefined; f.modeT = 0; g.objective('Defeat Agent Jones'); } } },
      { text: 'Defeat Agent Smith', delay: 2, heal: 0.6, foes: [{ type: 'boss_smith', at: 'morpheus', hp: 900, boss: true, name: 'Agent Smith', enter: 'morph' }] },
    ] },
];

const RANKS = ['', 'C', 'B', 'A', 'S'];
export function rank(e, maxHp, par, feat) {
  const hurt = e.taken / maxHp;
  let n = hurt <= M.cleanFrac ? 3 : hurt <= M.hurtFrac ? 2 : 1;
  if (e.t <= par) n += 0.5; if (feat) n += 1;
  return Math.max(1, Math.min(4, Math.floor(n)));
}

function fighter(g) { return FIGHTERS.find(f => f.id === g.vars.fighter) || FIGHTERS[0]; }
function spawnHero(g, F, k) { return g.hero(F.look, 'neo', { kit: k, style: F.style, speed: F.speed, id: 'hero' }); }

async function bout(g, i) {
  const R = RUNGS[i], c = g.combat;
  let F = fighter(g), me = spawnHero(g, F, R.kit);
  g.music(R.music, { level: 0.5 });
  g.control('none');
  if (i === 0 && !g.vars.fighter) {
    g.cam.shot({ pos: [-5, 1.6, -0.5], look: [0, 1.2, -2.2], fov: 40 });
    const best = c.records['ladder.score'];
    g.vars.fighter = await g.choose(FIGHTERS.map(f => ({ text: f.text, value: f.id })), { prompt: best ? `Choose your fighter · best ${best.toLocaleString('en-US')}` : 'Choose your fighter' });
    F = fighter(g); me.remove(); me = spawnHero(g, F, R.kit); g.control('none');
    g.fx('jack_in', { actor: me }); g.sfx('jack_in', { vol: 0.6 });
  }
  const defs = typeof R.foes === 'function' ? R.foes(g, F.id) : R.foes;
  const waves = R.waves || [{ foes: defs }];
  const last = g.vars.ranks || [];

  // face off
  const lead = (waves[0].foes || [])[0];
  let shadow = null;
  if (lead && !lead.n) {
    shadow = g.spawn('lead', lead.cast || ARCH[lead.type].cast, lead.at, { name: lead.name });
    shadow.turn(me, true); shadow.pose(ARCH[lead.type].stance || 'fight_idle'); me.turn(shadow, true);
    g.fx('jack_in', { actor: shadow });
  }
  g.banner(R.title, `Bout ${i + 1} of ${RUNGS.length} · ${lead?.name && R.duel && !R.final ? lead.name : R.who}`, M.introSec + 0.4);
  g.sfx('sting');
  if (i === 0) c.say('system.round.1'); else if (R.final) c.say('system.round.2');
  if (!g.quick) {
    g.cam.orbit(shadow || me, { from: 0.5, to: 1.1, radius: 4.2, height: 1.0, up: 1.5, dur: M.introSec, fov: 45 });
    if (shadow && /morpheus|trinity|neo|apoc|mouse/.test(shadow.cast)) { shadow.anim('salute_bow'); me.anim('salute_bow'); }
    else if (shadow) shadow.anim(shadow.cast === 'jones' ? 'earpiece' : 'taunt');
    await pause(g, M.introSec);
  }
  g.cam.follow({ blend: 0.5, yaw: 0 });
  if (R.unlock) { g.toast(`Loaded · ${R.unlock.split(':')[0]}`, 3); g.sfx('download', { vol: 0.6 }); }
  const tip = R.unlock && R.unlock.includes(':') ? R.unlock : R.hint;

  let enc = null, shown = -1;
  const feat = R.feat, label = `Bonus: ${feat.text}`;
  g.meter(label, feat.hold ? 1 : 0);
  const list = waves.map((w, k) => ({ ...w, foes: w.foes.map((f, j) => (k === 0 && j === 0 && shadow ? { ...f, actor: shadow } : { ...f, enter: f.enter || 'code' })) }));
  const fight = g.fight({
    text: R.goal || `Defeat ${lead.name}`,
    music: R.music, waves: list, nonlethal: !R.final, drops: false, duel: R.duel, hints: i < 3,
    failText: `${R.final ? 'The Agents' : R.goal ? 'Your opponents' : lead.name} won bout ${i + 1}. ${R.advice || 'Keep moving and counter often.'}`,
    update(g, e) {
      enc = e; const v = feat.get(e, g);
      if (v !== shown) { shown = v; if (v >= feat.need && !feat.hold) { g.meter(`${feat.text} · done`, 1); g.sfx('objective'); g.toast('Bonus earned', 1.6); } else g.meter(feat.hold && !v ? `${feat.text} · missed` : label, Math.min(1, v / feat.need)); }
    },
  });
  if (tip && g.opts.hints !== false && !g.auto) g.hint(tip, 7);
  await fight;
  g.meter(null); g.hint('');
  const done = enc ? feat.get(enc, g) >= feat.need : false, r = enc ? rank(enc, me.maxHp, R.par, done) : 1;
  g.score(r * M.rankScore + (done ? M.challengeScore : 0), 'rank');
  g.vars.ranks = [...last.slice(0, i), r];
  record(g, `ladder.${R.id}`, r);
  g.control('none');
  if (R.final) {
    c.say('system.clear.1');
    const total = g.vars.ranks.reduce((a, b) => a + b, 0), avg = Math.round(total / g.vars.ranks.length);
    const res = record(g, 'ladder.score', g.stats.score);
    g.music('finale', { level: 0.8 });
    g.banner('Ladder cleared', `${speakerName(F.id)} · rank ${RANKS[avg]}${res.best ? ' · new best' : ''}`, 4);
    g.cam.orbit(me, { from: 0.4, to: 1.6, radius: 3.2, height: 0.8, dur: 5, fov: 45 });
    me.anim(F.id === 'neo' || F.id === 'morpheus' ? 'salute_bow' : 'come_on');
    await pause(g, 4.5);
  } else {
    g.banner(`Rank ${RANKS[r]}`, `${Math.round(enc?.t || 0)} s · best combo ${enc?.best || 0}${done ? ' · bonus earned' : ''}`, M.outroSec);
    g.sfx('success');
    await pause(g, M.outroSec);
    for (const a of g.actors.values()) if (a !== me) g.fx('jack_out', { actor: a });
    await g.fadeOut(g.quick ? 0 : 0.4);
  }
}

export default {
  id: 'ladder', lines: {}, sets: ['dojo'], mode: true,
  cast: [...FIGHTERS.map(f => f.look), 'civilian:club', 'civilianf:club', 'cop', 'bigcop', 'apoc:coat', 'mouse:coat', 'jones', 'smith'],
  beats: RUNGS.map((R, i) => ({ id: R.id, title: `Bout ${i + 1}: ${R.title}`, set: 'dojo', run: g => bout(g, i) })),
};
