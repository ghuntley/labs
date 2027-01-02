// The co-op tournament as one browser sees it. The referee in engine/wire.js runs on the hub,
// or right here when playing alone.
import { KINDS, ST, PH, OP, F, MAX, A, arenaInit, arenaPresence, arenaTick, arenaReduce, arenaScore, packBody, q } from '../engine/wire.js';
import { voiceOf } from './sim.js';
import { flat, heading, followAngle, follow } from '../engine/math.js';

export const ARENA_HEROES = ['shrek', 'donkey', 'fiona', 'fiona:ogre'];
const KIT = { shrek: 'ogre', donkey: 'hooves', fiona: 'kungfu', 'fiona:ogre': 'ogre' };

// A referee in this page, with the same surface the network link offers.
export function localReferee(seed = 7) {
  const w = arenaInit(seed); let now = 1000, prev = null, n = 0;
  arenaPresence(w, [{ seatId: 1, online: true }], now);
  return { seat: 1, local: true, world: w, step(dt, body, ops) { now += dt * 1000; const s = { g: w.g, b: body, n: (n += ops.length), q: ops }; arenaReduce(w, s, prev, { seatId: 1 }); prev = s; arenaTick(w, now); } };
}

// The first set that offers an `arena` mark hosts the tournament.
export function arenaPlace(sets = {}) {
  const id = Object.keys(sets).find(k => sets[k].marks?.arena || sets[k].variants?.tourney?.marks?.arena);
  return id ? { set: id, variant: sets[id].variants?.tourney ? 'tourney' : undefined } : { set: 'glade' };
}
export function arenaChapter(o = {}) {
  const who = ARENA_HEROES.includes(o.who) ? o.who : 'shrek', P = o.set ? { set: o.set, variant: o.variant } : arenaPlace(o.sets);
  return { id: 'arena', mode: true, lines: {}, sets: [P.set], cast: [...ARENA_HEROES, 'knight', 'guard', 'merryman'], scenes: [{ id: 'arena', title: 'Tournament', set: P.set, variant: P.variant, play: g => runArena(g, who, o) }] };
}

async function runArena(g, who, o) {
  const m = g.set.marks?.arena ? g.mark('arena') : [0, 0, 0, 0];
  const S = g.sys, C = o.center || m.slice(0, 3), at = (x, z) => [C[0] + x, C[1], C[2] + z];
  // Solid clutter would trap foes the referee steers in a straight line.
  for (const q of g.props.values()) if (q.solid && flat(q.pos, C) < A.radius / 10 + 2) q.set({ solid: false });
  const yaw = m[3] || 0, back = (x, z) => at(x * Math.cos(yaw) + z * Math.sin(yaw), -x * Math.sin(yaw) + z * Math.cos(yaw));
  const p = g.hero(who, [...back((g.rand() - 0.5) * 4, -3), yaw], { kit: KIT[who] });
  p.stance = 'brawl_idle';
  S.fight = { spec: { noFail: true }, wave: 0, t: 0, list: [], queue: [], waves: [] };
  g.music('brawl', { energy: 0.8 }); g.goal('Hold the arena together');
  g.hint('{hit} attack · {heavy} big hit · {dodge} dodge · {roar} ' + S.style.label.toLowerCase(), 7);
  const R = g.arena = { ref: null, local: localReferee(g.seed + Math.floor(g.rand() * 1e6)), foes: new Map(), ops: [], gen: 0, wave: 0, ph: -1, allies: [], center: C, t: 0, wait: o.online ? 2.5 : 0, done: false, mine: new Map(), base: 0 };
  R.use = ref => { clear(); R.ref = ref; R.gen = 0; R.ops = []; R.base = 0; R.wave = 0; };
  const clear = () => { for (const f of R.foes.values()) f.a.remove(); R.foes.clear(); S.fighters = S.fighters.filter(f => !f.f?.puppet); };
  const allies = on => {
    if (on && !R.allies.length) R.allies = ARENA_HEROES.filter(h => h.split(':')[0] !== who.split(':')[0]).slice(0, 2).map((h, i) => S.spawn({ type: 'ally', who: h, at: back(i ? 2.5 : -2.5, -4), id: 'ally' + i }, i));
    if (!on) { for (const a of R.allies) a.remove(); S.fighters = S.fighters.filter(f => !R.allies.includes(f)); R.allies = []; }
  };
  g.on('strike', e => { const id = e.target.data.foe; if (id === undefined) return; const mine = e.src === p; R.mine.set(id, mine); R.ops.push([e.heavy ? OP.HEAVY : OP.HIT, id, q(e.dmg * (mine ? 1 : 0.6), 1, MAX.hit)]); });
  g.on('stun', e => { const id = e.target.data.foe; if (id !== undefined) R.ops.push([OP.STUN, id, 0]); });
  g.on('ko', e => { if (e.target === p) g.toast(R.ref?.local ? 'Flattened!' : 'Flattened! You are back next round.', 3); });

  await g.job(dt => {
    R.t += dt;
    if (!R.ref) { if (R.link?.world) R.use(R.link); else if ((R.wait -= dt) <= 0) R.use(R.local); else return false; }
    // Company arrived before the first blow: move to the shared arena.
    if (R.ref.local && R.link?.world && R.wave === 0) R.use(R.link);
    if (!R.ref.local && !R.ref.world) { R.lost = (R.lost || 0) + dt; if (R.lost > 4) { R.lost = 0; if (R.wave > 0) return finish(true); R.use(R.local); } return false; }
    R.lost = 0;
    const ref = R.ref; allies(!!ref.local);
    const body = packBody({ x: p.pos[0] - C[0], y: p.pos[1] - C[1], z: p.pos[2] - C[2], yaw: p.yaw, speed: p.speed, flags: p.up ? 0 : F.DOWN, hp: p.hp / p.maxHp });
    ref.step(dt, body, R.ops.splice(0, MAX.cmds));
    const w = ref.world; if (!w) return false;
    const me = w.seats[ref.seat];
    if (w.g !== R.gen) {
      if (R.gen && R.wave > 0) return finish(false);
      clear(); R.gen = w.g; R.wave = w.wave; R.ph = w.ph; R.base = w.ph === PH.FIGHT ? w.wave - 1 : w.wave; if (!p.up) S.revive(p);
      if (w.ph === PH.FIGHT) g.title(`Round ${w.wave}`, 'Jump right in', 2);
    }
    if (w.ph === PH.FIGHT && w.wave !== R.wave) { if (w.wave > 1) S.heal(30); if (!p.up) S.revive(p, 0.6); R.wave = w.wave; g.title(`Round ${w.wave}`, w.wave % 5 === 0 ? 'Here comes the champion' : '', 1.8); g.sound('trumpet'); g.energy(Math.min(1, 0.6 + w.wave * 0.05)); }
    if (w.ph === PH.WAIT && R.ph === PH.FIGHT) { g.sound('cheer'); g.fx('confetti', { pos: [C[0], C[1] + 8, C[2]], scale: 3 }); g.toast(`Round ${w.wave} won!`); if (p.up) g.bark(p, p.who + '_win', 0.6, true); for (const a of R.allies) if (!a.up) S.revive(a); }
    R.ph = w.ph;
    const cleared = Math.max(0, (w.ph === PH.WAIT || w.ph === PH.WON ? w.wave : w.wave - 1) - R.base);
    if (me) g.stats.score = arenaScore(me.k, me.d, cleared);
    R.cleared = cleared;
    if (w.ph >= PH.OVER) { R.won = w.ph === PH.WON; return finish(false); }
    g.ui.goal = w.ph === PH.WAIT ? (w.wave ? 'Catch your breath' : 'Get ready') : `Round ${w.wave}`;
    const live = w.foes.filter(f => f[6] !== ST.DEAD).length + w.left;
    if (w.ph === PH.FIGHT) { if (R.ofWave !== w.wave) { R.ofWave = w.wave; R.of = live; } g.counter('Foes', R.of - live, R.of); } else g.counter(null);

    const seen = new Set();
    for (const f of w.foes) {
      const [id, kind, x, z, hp, max, st, target, , , swing] = f; seen.add(id);
      let e = R.foes.get(id); const pos = at(x / 10, z / 10);
      if (!e) {
        if (st === ST.DEAD) continue;
        const K = KINDS[kind], a = S.spawn({ type: K[0], at: pos, hp: max, puppet: true, id: 'foe' + id, boss: kind === 7 && max > 300, name: kind === 7 && max > 300 ? 'Champion of DuLoc' : undefined });
        a.data.foe = id; a.brain = () => true; a.yaw = heading(pos, p.pos);
        R.foes.set(id, e = { a, st: -1, swing, K });
      }
      const a = e.a; a.hp = hp; a.maxHp = max;
      const d = flat(a.pos, pos);
      if (d > 6) a.pos = pos; else { a.pos[0] = follow(a.pos[0], pos[0], 10, dt); a.pos[2] = follow(a.pos[2], pos[2], 10, dt); }
      const gr = g.world.ground(a.pos[0], C[1] + 1, a.pos[2]); if (gr) a.pos[1] = gr.y;
      a.speed = follow(a.speed, st === ST.WALK && d > 0.05 ? Math.min(6, d * 10) : 0, 8, dt);
      const tgt = target === ref.seat ? p : ref.peer?.(target) || p;
      if (st === ST.WALK || st === ST.WIND) a.yaw = followAngle(a.yaw, heading(a.pos, tgt.pos), 8, dt);
      a.dir = [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
      if (st !== e.st) {
        const was = e.st; e.st = st; a.f.st = st === ST.WIND ? 'windup' : 'idle'; a.f.t = 0; a.f.dur = e.K[4] / 1000;
        if (was === ST.STUN) { a.fx('dizzy', 0); a.stance = 'brawl_idle'; }
        if (was === ST.DOWN && st !== ST.DEAD) a.play('get_up', { dur: 0.4 });
        if (st === ST.WIND) { a.f.clip = a.f.def.moves[((swing + 1) & 255) % a.f.def.moves.length]; a.f.foe = tgt; a.play('windup', { dur: a.f.dur }); if (tgt === p) { g.sound('cloth', { pos: a.pos, vol: 0.7 }); g.bark(a, voiceOf(a) + '_hit', 0.25); } }
        else if (st === ST.REEL) a.play('hit', { dur: 0.35 });
        else if (st === ST.DOWN) a.play('knockdown', { dur: 0.7 });
        else if (st === ST.STUN) { a.halt(); a.stance = 'dizzy'; a.fx('dizzy', 1); }
        else if (st === ST.DEAD) { S.felled(a, R.mine.get(id)); if (g.ui.boss?.actor === a) g.ui.boss = null; }
      }
      a.f.t += dt;
      if (swing !== e.swing) {
        e.swing = swing; const D = a.f.def, clip = D.moves[swing % D.moves.length], c = g.clip(clip);
        a.f.foe = tgt; a.play(clip, { rate: 1.2, from: Math.max(0, c.hit - 0.18) });
        if (tgt === p && p.up) {
          const dmg = D.dmg * (0.8 + 0.08 * w.wave);
          if (D.ranged) S.shoot(a, p, dmg);
          else g.after(0.15, () => { if (a.up && p.up && flat(a.pos, p.pos) - p.r < D.reach + 0.7) S.hurt(p, dmg, a, { knock: 6, heavy: D.armor }); });
        }
      }
    }
    for (const [id, e] of R.foes) if (!seen.has(id)) { R.foes.delete(id); R.mine.delete(id); if (e.a.up || e.st !== ST.DEAD) e.a.remove(); else g.after(1.5, () => g.tween(0.6, u => e.a.fx('fade', u)).then(() => e.a.remove())); S.fighters = S.fighters.filter(f => f !== e.a); }
    g.cam.group = S.foes(p).filter(f => flat(f.pos, p.pos) < 12);
    // Keep heroes inside the ring.
    const r = Math.hypot(p.pos[0] - C[0], p.pos[2] - C[2]), lim = A.radius / 10 + 1;
    if (r > lim) { p.pos[0] = C[0] + (p.pos[0] - C[0]) * lim / r; p.pos[2] = C[2] + (p.pos[2] - C[2]) * lim / r; }
    return false;
  }, { kind: 'brawl', bot: i => S.bot(i) });
  function finish(lost) {
    const n = R.cleared || 0; R.done = true;
    if (R.won) { g.sound('cheer'); g.vars.result = { title: 'Champions of DuLoc!', text: `All ${A.rounds} rounds won. Not a knight left standing.`, ranked: true }; return true; }
    g.vars.result = { title: n === 1 ? 'One round won' : `${n} rounds won`, text: lost ? 'The connection to the arena was lost.' : n >= 5 ? 'The crowd will be talking about that for weeks.' : 'Dust yourself off. The knights are ready for another go.', ranked: !lost };
    return true;
  }
  g.counter(null); g.ui.goal = ''; g.ui.boss = null; S.fight = null; g.cam.group = null;
  await g.wait(1.5);
}
