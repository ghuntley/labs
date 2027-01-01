// Turns simulation events into sound, announcer calls, banners and captions.
import { W } from '../core/arenas.js';
import { cx, itemName, isCurse, DISEASES, SICK, ALIVE } from '../core/sim.js';
import { SICK_INFO, COLORS } from './art.js';
import { teamColor } from './view.js';

const pan = x => ((x / (W - 1)) * 2 - 1) * 0.6;
const SIMPLE = { grab: 'grab', throw: 'throw', cure: 'cure', click: 'click', swap: 'swap', spring: 'spring', warp: 'warp', touchdown: 'land', revive: 'revive', line: 'line' };
const AT_CELL = { land: 'land', hop: 'hop', thud: 'thud', boing: 'boing', burnitem: 'fizz', appear: 'appear', turn: 'hop' };
const CALLS = new Set(['gold', 'trigger', 'kick', 'punch', 'glove', 'line', 'jelly']);

export function createDirector({ audio, view, ui, buzz }) {
  const d = { me: [], firstBlood: false, streak: 0, lastPick: -9, duelAt: 0 };
  const mine = i => d.me.includes(i);

  d.round = (m) => {
    d.firstBlood = false; d.streak = 0; d.chainAt = -9; d.called = false; d.duelAt = 0;
    const g = m.g;
    const matchPoint = m.rules.wins > 1 && m.roster.some(r => r.wins === m.rules.wins - 1);
    audio.music(g.theme.id);
    audio.preload('hurry');
    if (m.phase === 'intro') {
      view.showBanner(matchPoint ? 'MATCH POINT!' : `ROUND ${m.round}`, `${g.theme.name} · ${g.theme.blurb}`, matchPoint ? '#ff7a4a' : '#ffd23a', 1.5, 'pop');
      audio.play('ready', { vary: 0 });
      audio.say(matchPoint ? 'final' : 'ready', 3);
    } else if (g.hurry) audio.music('hurry');
  };

  d.event = (m, e) => {
    const g = m.g, P = g.players, [type, a, b, c, x] = e;
    view.event(e);
    const who = i => ({ name: mine(i) && d.me.length === 1 ? 'You' : P[i].r.name, col: COLORS[teamColor(g, P[i])].ui });
    const near = i => (mine(i) ? 1 : 0.55);
    if (SIMPLE[type]) audio.play(SIMPLE[type], { vol: near(a), pan: pan(P[a]?.x ?? 7) });
    if (AT_CELL[type]) audio.play(AT_CELL[type], { vol: 0.6, pan: pan(cx(a)) });
    switch (type) {
      case 'go':
        view.showBanner('GO!', '', '#7dff6a', 0.8);
        audio.play('go', { vary: 0 }); audio.say('go', 3, 0.8);
        break;
      case 'drop':
        audio.play('drop', { vol: near(a), pan: pan(cx(b)) });
        if (mine(a)) { buzz('bomb'); if (x >= 5) audio.say('many', 0, 0.3); }
        break;
      case 'nope': if (mine(a)) audio.play('nope', { vary: 0 }); break;
      case 'boom': {
        const chain = x >> 2, gold = x & 2;
        audio.play(gold ? 'bigboom' : 'boom', { vol: chain > 2 ? 0.55 : 0.8, pan: pan(cx(a)), rate: 1 + Math.min(chain, 8) * 0.025 });
        if (gold || chain === 4) audio.duck(0.3, 4);
        if (chain === 6 && g.t - (d.chainAt ?? -9) > 6) { d.chainAt = g.t; audio.say('chain', 1, 0.7); if (mine(c)) view.pop(cx(a), (a / W) | 0, 'MEGA CHAIN!', '#ffb030', 1.3); }
        break;
      }
      case 'brick': audio.play('brick', { vol: 0.7, pan: pan(cx(a)) }); break;
      case 'pick': {
        const k = itemName(b);
        if (isCurse(b)) break;
        if (mine(a)) {
          d.streak = g.t - d.lastPick < 4 ? Math.min(d.streak + 1, 8) : 0; d.lastPick = g.t;
          const big = k === 'gold' || k === 'trigger';
          audio.play(big ? 'power' : 'pick', { rate: big ? 1 : 2 ** ([0, 2, 4, 5, 7, 9, 11, 12, 14][d.streak] / 12), vary: 0 });
          if (big) audio.say(k, 2);
          else if (CALLS.has(k)) audio.say(k, 1, 0.8);
          else if (k === 'skate') audio.say('skate', 0, 0.3);
          else audio.say('power', 0, 0.12);
          ui.picked?.(k);
        } else {
          audio.play('pick', { vol: 0.25, pan: pan(cx(c)) });
          if (k === 'gold' || k === 'trigger') audio.say(k, 1, 0.5);
        }
        break;
      }
      case 'sick': {
        const p = P[a]; if (!p) break;
        const names = DISEASES.filter(n => b & SICK[n]);
        if (mine(a) || names.includes('swap')) {
          audio.play('sick', { pan: pan(p.x) });
          view.pop(p.x, p.y, names.length > 1 ? 'SUPER SICK!' : SICK_INFO[names[0]] ?? 'Sick!', '#b6ff5a', 1.1);
          if (mine(a)) audio.say(names.length === 1 && !c ? names[0] : 'sick', 2, c ? 0.5 : 1) || audio.say('sick', 1);
        }
        break;
      }
      case 'kick': audio.play('kick', { vol: near(a), pan: pan(cx(b)) }); break;
      case 'punch': audio.play('punch', { vol: near(a), pan: pan(P[a].x) }); break;
      case 'line': if (mine(a)) audio.say('many', 1, 0.5); break;
      case 'bonk': audio.play('bonk', { pan: pan(P[a].x) }); if (mine(a) || mine(c)) audio.say('bonk', 1, 0.7); break;
      case 'haunt': audio.play('throw', { vol: near(a) * 0.8, rate: 0.8, pan: pan(cx(b)) }); break;
      case 'ghost': if (mine(a)) { audio.play('ghost'); audio.say('ghost', 2, 0.8); } break;
      case 'revive': audio.say('revive', 2); ui.feed?.(who(a), ' returned from the dead!'); break;
      case 'wall': audio.play('wall', { vol: 0.5, pan: pan(cx(a)) }); break;
      case 'hurry':
        view.showBanner('HURRY UP!', g.wallMax ? 'The walls are closing in!' : 'Time is running out!', '#ff5a3a', 2.2);
        audio.play('hurry', { vary: 0 }); audio.say('hurry', 3); audio.music('hurry');
        break;
      case 'die': {
        const v = P[a], k = P[b];
        audio.play('die' + c, { vol: mine(a) || mine(b) ? 1 : 0.6, pan: pan(v.x), vary: 0.03 });
        if (c === 8) ui.feed?.(who(a), ' got flattened');
        else if (a === b) ui.feed?.(who(a), ' self-destructed');
        else if (k) ui.feed?.(who(b), ' blasted ', who(a));
        if (mine(a)) { buzz('death'); ui.died?.(v, k, c); }
        else if (mine(b)) buzz('kill');
        const involved = mine(a) || mine(b);
        const left = P.filter(p => p.state === ALIVE).length;
        if (x >= 4) audio.say('multi', 3);
        else if (x === 3) audio.say('triple', 3);
        else if (x === 2) audio.say('double', 2);
        else if (left > 1 || involved) {
          const ch = involved ? 1 : 0.35, pri = involved ? 2 : 1;
          if (!d.firstBlood && k && a !== b && left > 2) audio.say('first', pri, involved ? 1 : 0.7);
          else audio.say(c === 8 ? 'crush' : a === b ? 'self' : 'kill', pri, ch);
        }
        if (k && a !== b) d.firstBlood = true;
        if (left === 2 && P.length > 3 && !g.rules.teams && !d.called) { d.called = true; d.duelAt = g.t + 1.6; }
        ui.bump?.(b);
        break;
      }
      case 'end': {
        const w = P[a];
        const won = w && d.me.some(i => i === a || (g.rules.teams && P[i].r.team === w.r.team));
        audio.music(null);
        if (!w) { view.showBanner('DRAW!', 'Nobody survived', '#c0c8ff', 2.4); audio.play('draw', { vary: 0, delay: 0.3 }); audio.say('draw', 3); }
        else {
          const champ = w.r.wins >= m.rules.wins || m.champion >= 0;
          const name = g.rules.teams ? (w.r.team ? 'RED TEAM' : 'BLUE TEAM') : w.r.name.toUpperCase();
          const title = won && d.me.length === 1 ? (champ ? 'CHAMPION!' : 'YOU WIN!') : `${name} WINS!`;
          view.showBanner(title, g.tiebreak ? 'Tiebreak won on kills' : champ ? 'Match winner!' : `Round ${m.round} winner`, won ? '#ffd23a' : COLORS[teamColor(g, w)].ui, 2.5);
          if (won || !d.me.length) { audio.play(champ ? 'champ' : 'win', { vary: 0, delay: 0.3 }); view.confetti(champ ? 140 : 60); }
          else audio.play('lose', { vary: 0, delay: 0.4, vol: 0.8 });
          audio.say(champ ? 'champ' : won ? 'win' : d.me.length ? 'lose' : 'round', 3);
        }
        break;
      }
    }
  };
  d.tick = (m) => {
    if (d.duelAt && m.g.t >= d.duelAt) { d.duelAt = 0; if (!m.g.decided) audio.say('duel', 1, 0.8); }
  };
  return d;
}
