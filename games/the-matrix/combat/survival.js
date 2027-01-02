// Construct survival: escalating waves in a white void whose cover rearranges itself.
import { WEAPONS, KITS } from '../core/vocab.js';
import { TUNE, ARCH, GUNS } from './tuning.js';
import { clearSpot, isGun } from './body.js';
import { record, pause } from './modes.js';

const M = TUNE.modes;

export const LOADOUTS = [
  { id: 'gunslinger', text: 'Gunslinger · Neo with twin pistols', look: 'neo:coat', weapon: 'dual_pistol', perks: { gun: 1.15 } },
  { id: 'acrobat', text: 'Acrobat · Trinity with an SMG and faster focus', look: 'trinity:leather', weapon: 'smg', perks: { focus: 1.4 }, speed: 1.1 },
  { id: 'brawler', text: 'Brawler · Morpheus, bare hands, tougher and harder hitting', look: 'morpheus:coat', weapon: null, hp: 140, perks: { melee: 1.6, leech: 0.04 }, kit: KITS.hero.filter(k => k !== 'guns') },
  { id: 'breacher', text: 'Breacher · Mouse with a hard-hitting shotgun', look: 'mouse:coat', weapon: 'shotgun', hp: 120, perks: { reload: 0.7, gun: 1.5 } },
];

// Upgrades offered between waves. `max` caps stacking.
export const PERKS = [
  { id: 'shell', text: 'Hardened shell · +25 integrity', max: 4, apply: s => { s.hp += 25; } },
  { id: 'fists', text: 'Iron fists · melee damage +25%', max: 4, apply: s => { s.perks.melee *= 1.25; } },
  { id: 'rounds', text: 'Hot rounds · gun damage +20%', max: 4, guns: true, apply: s => { s.perks.gun *= 1.2; } },
  { id: 'hands', text: 'Quick hands · reload 30% faster', max: 2, guns: true, apply: s => { s.perks.reload *= 0.7; } },
  { id: 'mind', text: 'Clear mind · focus builds 40% faster', max: 3, apply: s => { s.perks.focus *= 1.4; } },
  { id: 'leech', text: 'Siphon · each kill restores 5% integrity', max: 3, apply: s => { s.perks.leech += 0.05; } },
  { id: 'regen', text: 'Self-repair · integrity regenerates', max: 2, apply: s => { s.regen += 2; } },
  { id: 'ally', text: 'Backup · a crewmate fights beside you', max: 2, apply: s => { s.allies++; } },
  { id: 'glass', text: 'Glass cannon · deal 50% more, take 30% more', max: 1, apply: s => { s.perks.melee *= 1.5; s.perks.gun *= 1.5; s.taken *= 1.3; } },
  { id: 'ward', text: 'Ward · take 15% less damage', max: 3, apply: s => { s.taken *= 0.85; } },
  { id: 'mend', text: 'Full restore · heal completely now', max: 99, when: (s, p) => p.hp < p.maxHp * 0.6, apply: (s, g) => g.combat.heal() },
];

// type: [cost, first wave]
const ROSTER = { thug: [1, 0], cop: [1.2, 0], guard: [1.1, 0], cop_melee: [1.3, 1], soldier: [2, 2], swat: [2.5, 3], sparring: [3, 4], heavy: [4, 5], agent: [8, 8] };
const THEMES = [
  { name: 'Street fight', mix: ['thug', 'thug', 'cop_melee'] },
  { name: 'Police response', mix: ['cop', 'cop_melee', 'guard'] },
  { name: 'Fire team', mix: ['soldier', 'guard', 'soldier', 'thug'] },
  { name: 'Breach team', mix: ['swat', 'cop_melee', 'heavy', 'cop'] },
  { name: 'Mixed signals', mix: Object.keys(ROSTER) },
];
const BOSSES = [
  { type: 'agent', cast: 'jones', name: 'Agent Jones', hp: 380 },
  { type: 'agent_boss', cast: 'brown', name: 'Agent Brown', hp: 550 },
  { type: 'boss_smith', cast: 'smith', name: 'Agent Smith', hp: 800 },
  { type: 'boss_smith', cast: 'smith', name: 'Agent Smith, unbound', hp: 1100 },
];
const DROPS = ['rifle', 'dual_smg', 'minigun', 'deagle', 'lightning_rifle', 'minigun'];
const supply = (w, mags) => (w === 'minigun' ? 300 : w === 'lightning_rifle' ? 10 : WEAPONS[w].mag * mags);
const CREW = ['trinity', 'apoc', 'switch', 'morpheus', 'neo'];

// Cover layouts: [x, z, sx, sy, sz, yaw]. Low blocks are cover and can be vaulted; tall ones are walls to run on.
const ring = (n, r, f, off = 0) => Array.from({ length: n }, (_, i) => { const a = off + i / n * Math.PI * 2; return f(Math.sin(a) * r, Math.cos(a) * r, a, i); });
export const LAYOUTS = [
  [...ring(6, 8, (x, z, a) => [x, z, 3, 1.1, 0.6, a]), ...ring(3, 13, (x, z, a) => [x, z, 6, 3.4, 0.6, a], 0.5)],
  [...ring(4, 6.5, (x, z) => [x, z, 1.2, 4.5, 1.2, 0], 0.785), ...ring(4, 11, (x, z, a) => [x, z, 3.5, 1.1, 0.6, a])],
  [[-6, 0, 0.6, 3.4, 9, 0], [6, 0, 0.6, 3.4, 9, 0], [0, 7, 3, 1.1, 0.6, 0], [0, -7, 3, 1.1, 0.6, 0], [-11, 6, 3, 1.1, 0.6, 0.8], [11, -6, 3, 1.1, 0.6, 0.8], [-11, -6, 3, 1.1, 0.6, -0.8], [11, 6, 3, 1.1, 0.6, -0.8]],
  [...ring(8, 10, (x, z, a, i) => (i % 2 ? [x, z, 1.4, 4, 1.4, a] : [x, z, 3.2, 1.1, 0.7, a]), 0.39), [0, 4.5, 2.4, 1.1, 0.6, 0], [0, -4.5, 2.4, 1.1, 0.6, 0]],
];

export const isBossWave = n => (n + 1) % M.bossEvery === 0;

// The foes of wave n (0-based). Pure given a random source.
export function waveFor(n, rand, o = {}) {
  const boss = isBossWave(n), hpK = (M.hpBase + n * M.hpPerWave) * (o.armed ? M.armedHpMul : 1), dmgMul = 1 + n * M.dmgPerWave;
  let budget = (M.budgetBase + n * M.budgetPerWave) * (boss ? 0.35 : 1) * (o.budget || 1) * (o.armed ? M.armedBudgetMul : 1);
  const open = Object.keys(ROSTER).filter(t => ROSTER[t][1] <= n);
  const themes = THEMES.filter(t => t.mix.filter(m => open.includes(m)).length >= 2);
  const theme = n === 0 ? THEMES[0] : themes[Math.floor(rand() * themes.length)];
  const mix = theme.mix.filter(t => open.includes(t));
  const foes = [];
  if (boss) { const b = BOSSES[Math.min(BOSSES.length - 1, Math.floor((n + 1) / M.bossEvery) - 1)]; foes.push({ ...b, boss: true, enter: 'morph', dmgMul: 1 + n * M.dmgPerWave * 0.5 }); }
  let guard = 0;
  while (foes.length < M.maxFoes && guard++ < 60) {
    const t = mix[Math.floor(rand() * mix.length)], cost = ROSTER[t][0];
    if (cost > budget) { if (budget < 1 || guard > 40) break; continue; }
    budget -= cost;
    const f = { type: t, hp: Math.round(ARCH[t].hp * hpK), dmgMul, enter: 'code' };
    if (t === 'sparring') Object.assign(f, { cast: rand() < 0.5 ? 'civilian:suit' : 'civilianf:suit', name: 'Program', bark: false, nonlethal: false });
    if (t === 'thug') f.name = 'Brawler';
    if (t === 'agent') { f.cast = rand() < 0.5 ? 'brown' : 'jones'; f.enter = 'morph'; }
    foes.push(f);
  }
  return { name: boss ? foes[0].name : theme.name, boss, foes };
}

function spot(g, i, n, r = M.spawnM) {
  // the opening of each wave arrives in front of the player
  const p = g.player, a = i < 3 && p ? g.cam.yaw + (i - 1) * 0.45 + (n % 2) * 0.2 : i * 2.39996 + n * 1.3; return clearSpot(g, [Math.sin(a) * r, 0, Math.cos(a) * r]);
}

function build(g, layout) {
  for (const p of [...g.props.values()]) if (p.temp && p.model === 'combat-block') { p.show(false); g.props.delete(p.id); }
  LAYOUTS[layout % LAYOUTS.length].forEach(([x, z, sx, sy, sz, yaw], i) => g.addProp(`cover${i}`, { kind: 'block', model: 'combat-block', pos: [x, 0, z], size: [sx, sy, sz], yaw, solid: true, mat: 'concrete', tag: sy < 1.5 ? 'cover' : 'wallrun', data: { delay: i * 0.06 } }));
}
function crates(g, n) {
  for (let i = 0; i < 3; i++) {
    const id = `crate${i}`, old = g.props.get(id); if (old && !old.broken) continue;
    const at = spot(g, i * 3 + 1, n, 9.5 + i);
    g.addProp(id, { kind: 'crate', model: 'combat-block', pos: at, size: [0.9, 1.1, 0.9], solid: true, breakable: true, hp: M.crateHp, mat: 'metal', explosive: { radius: M.crateRadiusM, dmg: M.crateDmg }, data: { crate: true } });
  }
}

function offer(g, s, p) {
  const pool = PERKS.filter(k => (s.owned[k.id] || 0) < k.max && (!k.guns || s.guns) && (!k.when || k.when(s, p)));
  const out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(g.rand() * pool.length), 1)[0]);
  return out;
}

async function run(g) {
  const c = g.combat, best = c.records['survival.wave'];
  // invisible boundary keeps the fight inside the arena
  const B = M.arenaM + 3;
  if (!g.world.cols.some(k => k.tag === 'arena-edge')) for (const [x, z, sx, sz] of [[B, 0, 1, 2 * B], [-B, 0, 1, 2 * B], [0, B, 2 * B, 1], [0, -B, 2 * B, 1]]) g.world.add({ box: [x, 10, z, sx, 40, sz], clip: true, tag: 'arena-edge' });

  let p = g.hero(LOADOUTS[0].look, [0, 0, 0, 0], { kit: 'hero', id: 'hero' });
  g.control('none'); g.music('tension', { level: 0.5 });
  g.cam.shot({ pos: [2.2, 1.5, 3.4], look: [-0.6, 1.2, 0], fov: 40 });
  const pick = await g.choose(LOADOUTS.map(l => ({ text: l.text, value: l.id })), { prompt: best ? `Choose a loadout · best: wave ${best}` : 'Choose a loadout' });
  const L = LOADOUTS.find(l => l.id === pick) || LOADOUTS[0];
  const s = { hp: L.hp || 100, perks: { melee: 1, gun: 1, reload: 1, focus: 1, leech: 0, ...L.perks }, taken: 1, regen: 0, allies: 0, guns: !!L.weapon, owned: {} };
  p.remove();
  p = g.hero(L.look, [0, 0, 0, 0], { kit: L.kit || 'hero', id: 'hero', hp: s.hp, weapon: L.weapon || undefined, speed: L.speed, perks: s.perks });
  g.fx('jack_in', { actor: p }); g.sfx('jack_in');
  build(g, 0); crates(g, 0);
  g.cam.follow({ blend: 0.6, yaw: 0 });
  g.banner('Construct survival', L.text.split(' · ')[0], 2);
  await pause(g, M.introSec);

  const limit = g.quick ? M.quickWaves : g.auto ? (g.opts.waves || M.botWaves) : (g.opts.waves || M.waves);
  const crew = CREW.filter(k => k !== p.cast), allies = [];
  let cleared = 0, surge = 0;

  for (let n = 0; n < limit && p.alive; n++) {
    // guns kill far faster than fists, so armed runs face tougher and larger waves
    const W = waveFor(n, g.rand, { budget: [0.8, 1, 1.2][g.difficulty] ?? 1, armed: s.guns });
    if (n > 0 && n % M.bossEvery === 0) {
      g.fx('glitch', { pos: p.chest, scale: 3 }); g.sfx('glitch'); g.post.glitch = 0.6; g.postTarget.glitch = 0;
      build(g, n / M.bossEvery); p.place(clearSpot(g, p.pos));
      for (const a of allies) a.place(clearSpot(g, a.pos));
    }
    if (n > 0) crates(g, n);
    for (const a of [...g.actors.values()]) if (!a.alive && a !== p) a.remove();

    g.banner(`Wave ${n + 1}`, W.boss ? `${W.name} has entered the program` : W.name, 2.2);
    g.sfx(W.boss ? 'boom_low' : 'sting');
    if (W.boss) c.say('system.wave.2'); else if (n % 3 === 0) c.say('system.wave.1');
    if (s.guns && n > 0 && n % M.dropEvery === 0) {
      const w = DROPS[(n / M.dropEvery - 1) % DROPS.length];
      c.addPickup(w, spot(g, n, 2, 5), { auto: true, ammo: supply(w, 4) });
      g.toast(`${GUNS[w].label} loaded`, 2.5);
    }
    while (allies.length < s.allies) { const k = crew[allies.length]; allies.push(g.spawn('ally' + allies.length, k, clearSpot(g, p.at(allies.length ? -1.5 : 1.5, 0, -1)))); g.fx('jack_in', { actor: allies.at(-1) }); }
    await pause(g, 1);

    const foes = W.foes.map((f, i) => ({ ...f, at: spot(g, i, n, f.boss ? 9 : M.spawnM) }));
    let left = -1, quiet = 0, hpSum = 0;
    if (surge > 0) { g.toast('Overclock · double damage', 2.5); p.effect('code', 0.5); }
    await g.fight({
      text: `Survive wave ${n + 1}`, music: W.boss ? 'duel' : n >= 5 ? 'action_big' : 'action',
      waves: [{ foes, maxAlive: n < 8 ? M.maxAlive : M.maxAliveLate, stagger: M.staggerSec }],
      allies: allies.map((a, i) => ({ type: s.guns && i === 0 ? 'ally_gunner' : 'ally', actor: a })),
      noFail: true, keepPickups: true, keep: true, damageTaken: s.taken, regen: s.regen || undefined, maxCorpses: 8, hints: n < 3, duel: false,
      update(g, e, dt) {
        const alive = e.alive(), k = alive.length + e.pending.length;
        if (k !== left) { left = k; g.objective(`Wave ${n + 1} · ${k} hostile${k === 1 ? '' : 's'} left`); g.ui.markers = k <= 2 && !e.pending.length ? alive.map(f => ({ target: f, label: '' })) : []; }
        if (surge > 0) {
          const was = surge; surge -= g.rdt || dt;
          if (was > M.surgeWarnSec && surge <= M.surgeWarnSec) { g.toast('Overclock ending', 2); g.sfx('beep'); }
          if (surge <= 0) { surge = 0; p.effect('code', 0); g.sfx('slow_out'); }
        }
        e.spec.damageTaken = s.taken * (surge > 0 ? M.surgeTakenMul : 1);
        p.f.perks = surge > 0 ? { ...s.perks, melee: s.perks.melee * M.surgeDmgMul, gun: s.perks.gun * M.surgeDmgMul } : s.perks;
        // a straggler that hides too long is brought back into the fight
        const sum = alive.reduce((t, f) => t + f.hp, 0) + e.pending.length * 1000;
        quiet = sum < hpSum - 0.5 ? 0 : quiet + dt; hpSum = sum;
        if (quiet > M.stragglerSec && alive[0]) { quiet = 0; const f = alive[0]; c.interrupt(f); f.place(clearSpot(g, p.at(0, 0, 6))); g.fx('jack_in', { actor: f }); }
        if (!p.alive) e.end('down');
      },
    });
    g.objective(''); g.ui.markers = [];
    if (!p.alive) break;
    cleared = n + 1; surge = 0; p.effect('code', 0); p.f.perks = s.perks;
    g.score(M.waveScore * (1 + n * 0.25), 'wave');
    record(g, 'survival.wave', cleared);
    if (n + 1 >= limit) break;
    c.heal(p.maxHp * M.healPerWaveFrac);
    if (isGun(p.weapon) && p.weapon !== 'minigun') p.f.reserve = Math.max(p.f.reserve, supply(p.weapon, 3));
    for (const sl of p.f.slots) if (sl.weapon !== 'minigun') sl.reserve = Math.max(sl.reserve, supply(sl.weapon, 2));
    g.banner('Wave cleared', `+${Math.round(M.waveScore * (1 + n * 0.25))}`, 1.6); g.sfx('success');
    if (W.boss) surge = M.surgeSec;
    await pause(g, M.breakSec);

    const opts = offer(g, s, p);
    if (opts.length) {
      g.control('none');
      const id = await g.choose(opts.map(o => ({ text: o.text, value: o.id })), { prompt: surge ? 'Choose an upgrade · overclock charged for the next wave' : 'Choose an upgrade', auto: n % opts.length });
      const k = opts.find(o => o.id === id) || opts[0];
      const before = s.hp; k.apply(s, g); s.owned[k.id] = (s.owned[k.id] || 0) + 1;
      if (s.hp > before) { p.maxHp = s.hp; p.hp += s.hp - before; }
      g.sfx('download', { vol: 0.7 }); g.fx('code_burst', { actor: p, pos: p.chest });
      g.control('walk');
    }
  }

  const won = p.alive, res = record(g, 'survival.score', g.stats.score);
  g.vars.cleared = cleared;
  g.control('none'); c.pickups = [];
  const sub = `${cleared} wave${cleared === 1 ? '' : 's'} cleared · ${g.stats.kills} down${res.best ? ' · new best' : res.old ? ` · best ${res.old.toLocaleString('en-US')}` : ''}`;
  if (won) { c.say('system.clear.1'); g.banner('Program complete', sub, 4); g.music('finale'); }
  else { await pause(g, 1); g.grade({ desat: 0.7 }); g.sfx('flatline'); g.music('none', { fade: 2 }); g.banner('Signal lost', sub, 4); }
  await pause(g, 4.2);
}

export default {
  id: 'survival', lines: {}, sets: ['construct'], mode: true,
  cast: [...LOADOUTS.map(l => l.look), 'civilian', 'civilianf', 'cop', 'cop:tactical', 'guard', 'soldier', 'jones', 'brown', 'smith'],
  beats: [{ id: 'run', title: 'Survival run', set: 'construct', run }],
};
