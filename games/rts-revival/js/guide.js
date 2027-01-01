// Opening objectives and the advisor that nudges a stalled commander.
import { F } from './tuning.js';
import { BUILDINGS, B_OUTPOST, B_BARRACKS, B_FOUNDRY, B_WELL } from '../core/data.js';
import { keyFor, keyName } from './records.js';

const near = (list, p) => list.reduce((a, b) => (!a || Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? b : a), null);

export function steps(g) {
  const T = g.app.touch, K = a => `<kbd>${keyName(keyFor(g.prefs, a))}</kbd>`, h = g.home();
  const cmd = T ? 'tap' : 'right-click';
  return [
    { id: 'select', title: 'Muster your vanguard', text: T ? 'Tap <b>Army</b>, or hold and drag around your fighters.' : `Press ${K('army')} or drag a box around your fighters.`, ui: '#c-army', ok: () => g.selUnits().length >= 3 || g.flags.cache },
    { id: 'cache', title: 'Seize the treasure', text: `With fighters selected, ${cmd} the glowing chest ahead.`, at: () => near(g.v.loot.filter(l => l.cache), h), ok: () => g.flags.cache || !g.v.loot.some(l => l.cache && Math.hypot(l.x - h.x, l.z - h.z) < 30) },
    { id: 'barracks', title: `Build ${g.an(g.bname(B_BARRACKS))}`, text: T ? `Open <b>Build</b>, pick it, then confirm.` : 'Pick it in the build bar, then click the ground to place it.', ui: '#b-2', tab: 'build', ok: () => g.myB(B_BARRACKS).length > 0 },
    { id: 'spire', title: 'Capture a Tide Spire', text: 'Move fighters into a spire’s ring. Spires grant aether and dominion.', at: () => { const i = g.map.spires.map((s, i) => ({ ...s, i })).filter(s => g.v.spireState[s.i].owner !== g.me); return near(i, h); }, ok: () => g.flags.capped },
    { id: 'train', title: 'Train three fighters', text: `${T ? 'Tap' : 'Click'} unit portraits to train. <b>Guard</b> beats <b>Striker</b> beats <b>Lancer</b> beats <b>Guard</b>.`, ui: '#t-1', tab: 'train', ok: () => (g.flags.n || 0) >= 3 || g.army().length >= 10 },
    { id: 'power', title: 'Command the sea', text: `Choose a power${T ? '' : ` (${K('p0')}–${K('p3')})`} and unleash it. Drag to aim waves and causeways.`, ui: '#p-0', ok: () => g.flags.power },
    { id: 'expand', title: 'Claim another lode', text: `Build ${g.an(g.bname(B_OUTPOST))} at a gold lode for income and supply.`, ui: '#b-1', tab: 'build', ok: () => g.myB(B_OUTPOST).length > 0 },
    { id: 'foundry', title: `Raise ${g.an(g.bname(B_FOUNDRY))}`, text: `Unlocks the ${g.uname(4)} and the mighty ${g.uname(5)}.`, ui: '#b-3', tab: 'build', ok: () => g.myB(B_FOUNDRY).length > 0 },
    { id: 'win', title: 'Win the war', text: 'Destroy the enemy Citadel, or hold more spires until your dominion is full.', at: () => g.map.homes[1 - g.me], ok: () => false, last: true },
  ];
}

export class Guide {
  constructor(g, on) { this.g = g; this.on = on; this.i = 0; this.list = steps(g); this.tip = null; this.tipT = 0; this.said = {}; }
  get step() { return this.on ? this.list[this.i] : null; }
  update(dt) {
    const g = this.g;
    if (this.on) {
      // Steps finished out of order are skipped.
      let moved = false;
      while (this.i < this.list.length - 1 && this.list[this.i].ok()) { this.i++; moved = true; }
      if (moved) { g.sfx('rank', { vol: 2 }); g.app.hud.dirty = true; if (this.step.last) g.app.tutorialDone(); }
      const s = this.step;
      g.hint = !s.last && s.at ? s.at() : null;
      if (s.last) { this.lastT = (this.lastT || 0) + dt; }
    } else g.hint = null;
    this.tipT -= dt;
    if (this.tip && this.tipT <= 0) { this.tip = null; g.app.hud.dirty = true; }
    if (!g.prefs.hints || !F.on.hints || this.tip || (this.on && !this.step.last) || g.over) return;
    this.chk = (this.chk || 0) - dt; if (this.chk > 0) return; this.chk = 2;
    const v = g.v, say = (id, text, ui, again = 90) => { if (v.t - (this.said[id] ?? -999) < again) return false; this.said[id] = v.t; this.tip = { text, ui }; this.tipT = 9; g.app.hud.dirty = true; return true; };
    const army = g.army(), idle = army.filter(u => u.fl & 8).length;
    if (!g.myB(B_BARRACKS).length && v.t > 25 && say('bar', `Build ${g.an(g.bname(B_BARRACKS))} to train fighters.`, '#b-2')) return;
    if (v.supply >= v.cap - 2 && v.cap < 76 && say('cap', `Supply is nearly full. ${g.an(g.bname(B_OUTPOST)).replace(/^a/, 'A')} adds 12.`, '#b-1')) return;
    if (v.gold > 600 && !v.res && v.supply > v.cap - 8 && !g.researchState(v.up[0] <= v.up[1] ? 0 : 1).err && say('upg', 'Spare gold? Research stronger arms and plating for the whole army.', '#u-' + (v.up[0] <= v.up[1] ? 0 : 1), 120)) return;
    if (v.gold > 700 && say('gold', g.myB(B_BARRACKS).length < 2 ? `Gold is piling up. A second ${g.bname(B_BARRACKS)} doubles production.` : 'Gold is piling up. Train more fighters.', g.myB(B_BARRACKS).length < 2 ? '#b-2' : '#t-1')) return;
    if (v.aether > 220 && say('aether', 'Your aether is overflowing. Unleash a power!', '#p-1')) return;
    if (v.t > 150 && !g.myB(B_FOUNDRY).length && v.gold >= BUILDINGS[B_FOUNDRY].gold && say('foundry', `You can afford ${g.an(g.bname(B_FOUNDRY))} for heavy units.`, '#b-3', 150)) return;
    if (v.t > 100 && !g.myB(B_WELL).length && say('well', `${g.an(g.bname(B_WELL)).replace(/^a/, 'A')} draws extra aether for powers.`, '#b-5', 400)) return;
    const c = g.counterPick();
    if (c && v.t > 90 && say('ctr' + c, `Scouts report a mix weak to <b>${g.uname(c)}</b>. Train more of them.`, '#t-' + c, 150)) return;
    if (idle >= 6 && idle > army.length * 0.7 && g.idleT > F.hintIdleSec && say('idle', 'Your army is standing idle. Spires are waiting to be taken.', '#c-army', 120)) return;
  }
}
