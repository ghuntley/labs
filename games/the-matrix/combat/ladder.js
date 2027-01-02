// Dojo ladder: eight bouts, one checkpoint each. Skills unlock on the way up.
import { speakerName } from '../core/vocab.js';
import { TUNE, ARCH } from './tuning.js';
import { record, pause, setResult, num, clock, plural, RANKS } from './modes.js';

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
    foes: [{ type: 'thug', cast: 'civilian:club', name: 'Brawler', at: 'a', hp: 150, gap: 1.1, wait: 0.2 }, { type: 'thug', cast: 'civilianf:club', name: 'Brawler', at: 'b', hp: 150, gap: 1.2, bark: false }, { type: 'thug', cast: 'civilian:casual', name: 'Brawler', at: 'morpheus', hp: 150, gap: 1.2, after: 6 }] },
  { id: 'patrol', title: 'Night patrol', who: 'A squad of officers', goal: 'Defeat the officers', advice: 'Throw one officer into the others to make room.', kit: BASE, music: 'action', par: 28,
    hint: 'Pull away and press {heavy} to throw one officer into another.', touchHint: '{special} throws one officer into another.',
    feat: ch('Throw 2 officers', 'throw', 2),
    foes: [{ type: 'cop_melee', at: 'morpheus', hp: 120 }, { type: 'cop_melee', at: 'a', hp: 120 }, { type: 'cop_melee', at: 'b', hp: 120 }, { type: 'cop_melee', at: ['c', 'd'], n: 2, hp: 110, after: 9 }] },
  { id: 'enforcer', title: 'The enforcer', who: 'An enforcer who will not flinch', advice: 'End strings with heavy strikes to break his guard, and dodge the red bursts.', kit: K2, unlock: 'Wall kicks: press {heavy} near a wall', music: 'action', par: 30,
    hint: 'Light hits alone bounce off him. Follow them with {heavy} to wear down his guard.',
    feat: ch('Break his guard', 'guardBreak', 1),
    foes: [{ type: 'heavy', cast: 'bigcop', name: 'Enforcer', weapon: 'fists', at: 'morpheus', hp: 600, boss: true, bark: 'bigcop', dmg: 10, block: 0.5, guard: 100, phases: [{ at: 0.5, name: 'Enraged', clip: 'taunt' }], moves: ['cross', 'hook', 'hammer', 'shove'], heavies: ['haymaker', 'tackle'], gap: 1.3, speed: 3.8 }] },
  { id: 'crew', title: 'Old friends', who: 'Apoc and Mouse', goal: 'Defeat Apoc and Mouse', advice: 'Finish one of them quickly.', kit: K3, unlock: 'Finishers: press {special} on a weakened opponent', music: 'dojo', par: 30, duel: false,
    hint: '{special} finishes a weakened opponent, or unleashes a signature move.',
    feat: ch('Land a finisher', 'finisher', 1),
    foes: [{ type: 'sparring', cast: 'apoc:coat', name: 'Apoc', at: 'a', hp: 360, block: 0.45, dmg: 8, gap: 1.2, bark: false }, { type: 'sparring', cast: 'mouse:coat', name: 'Mouse', at: 'b', hp: 280, block: 0.35, dmg: 7, gap: 1.4, bark: false }] },
  { id: 'rival', title: 'Rival', who: 'A rival from the crew', advice: 'Dodge late, then punish the opening.', kit: K4, unlock: 'Bullet time: press {focus}', music: 'dojo', par: 35, duel: true,
    hint: 'Dodge at the last instant with {dodge} to slow time. {focus} slows it whenever you choose.',
    feat: ch('Land 2 perfect dodges', 'perfectDodge', 2),
    foes: (g, me) => [{ type: 'sparring', cast: me === 'trinity' ? 'neo:dojo' : 'trinity:leather', name: me === 'trinity' ? 'Neo' : 'Trinity', at: 'morpheus', hp: 650, boss: true, block: 0.55, guard: 80, dmg: 9, gap: 0.9, speed: 5, heavyChance: 0.4,
      moves: ['jab2', 'knifehand', 'kick_low', 'kick_front', 'elbow'], heavies: ['kick_spin', 'jump_kick', 'sweep'], phases: [{ at: 0.5, name: 'Second wind' }], bark: false }] },
  { id: 'gauntlet', title: 'Gauntlet', who: 'Everyone you have beaten', goal: 'Hold the mat', kit: K4, music: 'action_big', par: 55,
    feat: ch('Reach a 20-hit combo', 'combo', 20),
    waves: [
      { foes: [{ type: 'thug', at: ['a', 'b', 'morpheus'], n: 4, name: 'Brawler', hp: 80 }, { type: 'cop_melee', at: ['c', 'd'], n: 3, hp: 85, after: 4 }], maxAlive: 5 },
      { text: 'Hold the mat', delay: 1.5, heal: 0.35, foes: [{ type: 'cop_melee', at: ['a', 'b'], n: 5, hp: 85 }, { type: 'thug', at: ['c', 'd'], n: 4, name: 'Brawler', hp: 80 }, { type: 'heavy', cast: 'bigcop', name: 'Enforcer', weapon: 'fists', at: 'morpheus', hp: 220, bark: 'bigcop', moves: ['cross', 'hook', 'hammer'] }], maxAlive: 5, stagger: 0.8 },
    ] },
  { id: 'teacher', title: 'The teacher', who: 'The master of this dojo', advice: 'Wait for an attack, counter it, then strike.', kit: K4, music: 'duel', par: 42, duel: true,
    hint: 'Mashing gets punished here. Counter with {counter}, then strike.',
    feat: ch('Land 3 perfect parries', 'parry', 3),
    foes: (g, me) => [{ type: 'master', cast: me === 'morpheus' ? 'smith:suit' : 'morpheus:dojo', name: me === 'morpheus' ? 'Agent Smith' : 'Morpheus', at: 'morpheus', hp: 720, dmg: 9, boss: true, phases: [{ at: 0.5, name: 'No restraint' }] }] },
  { id: 'agent', title: 'The Agent', who: 'Agent Smith', advice: 'Dodge his heavy blows and save bullet time for the last phase.', from: [-4, 0, -3.5, 0.8], kit: K5, unlock: 'Bullet evasion: press {dodge} as he fires', music: 'duel', par: 75, duel: true, final: true,
    hint: 'When he draws, press {dodge} to bend away from the bullets.',
    feat: ch('Win without losing more than half your integrity', 'clean', 0.5),
    waves: [
      { foes: [{ type: 'agent', cast: 'jones', name: 'Agent Jones', at: [3, 0, 3, -2.5], hp: 280, boss: true, style: 'gun', drop: false, wait: 0, range: [5, 12], gap: 0.8 }], text: 'Survive his opening fire',
        start: (g, e) => { const j = e.list[0]; if (j?.f) { j.f.t = 0; g.combat.dir.rgap = 0; g.combat.dir.gap = 0; j.f.seenT = 1; } },
        update: (g, e) => { const j = e.list[0], f = j?.f; if (f && f.def.style && (e.waveT > 7 || e.counts.bulletTime || j.hp < j.maxHp * 0.6)) { f.def.style = undefined; f.def.gap = undefined; f.range = undefined; f.modeT = 0; g.objective('Defeat Agent Jones'); } } },
      { text: 'Defeat Agent Smith', delay: 2, heal: 1, foes: [{ type: 'boss_smith', at: 'morpheus', hp: 760, dmgMul: 0.72, boss: true, name: 'Agent Smith', enter: 'morph' }] },
    ] },
];

export function rank(e, maxHp, par, feat) {
  const hurt = e.taken / maxHp;
  let n = hurt <= M.cleanFrac ? 3 : hurt <= M.hurtFrac ? 2 : 1;
  if (e.t <= par) n += 0.5; if (feat) n += 1;
  return Math.max(1, Math.min(4, Math.floor(n)));
}

function tally(g, e, feat) {
  const t = { time: 0, counters: 0, perfect: 0, feats: 0, combo: 0, ...g.vars.tally };
  if (e) { t.time += e.t; t.counters += e.counts.counter || 0; t.perfect += (e.counts.parry || 0) + (e.counts.perfectDodge || 0); t.combo = Math.max(t.combo, e.best || 0); }
  if (feat) t.feats++;
  return t;
}
const summary = (g, t) => [['Best combo', t.combo], ['Counters', t.counters], ['Perfect moments', t.perfect], ['Bonuses', `${t.feats} / ${RUNGS.length}`], ['Time fighting', clock(t.time)]];

function fighter(g) { return FIGHTERS.find(f => f.id === g.vars.fighter) || FIGHTERS[0]; }
function spawnHero(g, F, k, at = 'neo') { return g.hero(F.look, at, { kit: k, style: F.style, speed: F.speed, id: 'hero' }); }

async function bout(g, i) {
  const R = RUNGS[i], c = g.combat;
  delete g.vars.result;
  let F = fighter(g), me = spawnHero(g, F, R.kit, R.from);
  g.music(R.music, { level: 0.5 });
  g.control('none');
  if (i === 0 && !g.vars.fighter) {
    g.cam.shot(c.camera?.tall > 0.4 ? { pos: [-5, 1.6, -0.5], look: [me.pos[0], me.pos[1] + 0.9, me.pos[2]], fov: 40 } : { pos: [-5, 1.6, -0.5], look: [0, 1.2, -2.2], fov: 40 });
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
  g.cam.follow({ blend: 0.5, yaw: R.from ? me.yaw : 0 });
  if (R.unlock) { g.toast(`Loaded · ${R.unlock.split(':')[0]}`, 3); g.sfx('download', { vol: 0.6 }); }
  const tip = R.unlock && R.unlock.includes(':') ? R.unlock : R.hint;

  let enc = null, shown = -1;
  const feat = R.feat, label = `Bonus: ${feat.text}`;
  g.meter(label, feat.hold ? 1 : 0);
  const list = waves.map((w, k) => ({ ...w, foes: w.foes.map((f, j) => (k === 0 && j === 0 && shadow ? { ...f, actor: shadow } : { ...f, enter: f.enter || 'code' })) }));
  const fight = g.fight({
    text: R.goal || `Defeat ${lead.name}`,
    music: R.music, waves: list, nonlethal: !R.final, drops: false, duel: R.duel, hints: i < 3, asks: feat.key === 'throw' ? 'throw' : undefined,
    failText: `${R.final ? 'The Agents' : R.goal ? 'Your opponents' : lead.name} won bout ${i + 1}. ${R.advice || 'Keep moving and counter often.'}`,
    onFail(g, e, src, why) {
      const left = e.list.filter(f => f.alive && !f.removed), boss = e.list.find(f => f.f?.def.boss && f.alive);
      const standing = boss ? ['Opponent left', `${Math.ceil(boss.hp / boss.maxHp * 100)}%`] : ['Opponents left', left.length + e.pending.length];
      setResult(g, false, `${R.title}: defeated`, why, [['Bout reached', `${i + 1} / ${RUNGS.length}`], standing, ...summary(g, tally(g, e)).filter(([k]) => k !== 'Bonuses')]);
    },
    update(g, e) {
      enc = e; const v = feat.get(e, g);
      if (v !== shown) { shown = v; if (v >= feat.need && !feat.hold) { g.meter(`${feat.text} · done`, 1); g.sfx('objective'); g.toast('Bonus earned', 1.6); } else g.meter(feat.hold && !v ? `${feat.text} · missed` : label, Math.min(1, v / feat.need)); }
    },
  });
  if (tip && g.opts.hints !== false && !g.auto) g.hint(g.input.device === 'touch' && R.touchHint || tip, 7);
  await fight;
  g.meter(null); g.hint('');
  const done = enc ? feat.get(enc, g) >= feat.need : false, r = enc ? rank(enc, me.maxHp, R.par, done) : 1;
  g.score(r * M.rankScore + (done ? M.challengeScore : 0), 'rank');
  g.vars.ranks = [...last.slice(0, i), r]; g.vars.tally = tally(g, enc, done);
  record(g, `ladder.${R.id}`, r);
  g.control('none');
  if (R.final) {
    c.say('system.clear.1');
    const total = g.vars.ranks.reduce((a, b) => a + b, 0), avg = Math.round(total / g.vars.ranks.length);
    const res = record(g, 'ladder.score', g.stats.score);
    const top = g.vars.ranks.filter(x => x === 4).length;
    setResult(g, true, 'Ladder cleared', `${speakerName(F.id)} beat every opponent in the dojo${top ? `, ${plural(top, 'bout')} at rank S` : ''}.${res.best ? ' A new best score.' : res.old ? ` Best score: ${num(res.old)}.` : ''}`,
      [['Bouts won', `${g.vars.ranks.filter(Boolean).length} / ${RUNGS.length}`], ...summary(g, g.vars.tally)], RANKS[avg]);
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
