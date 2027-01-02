// Touch controls. The shell has room for eight buttons, so every combat verb is reachable from those
// or from the stick. Pure, so the simulation, the cue layer and tests agree on what each button does.
import { TUNE } from './tuning.js';
import { isGun } from './body.js';

export const MAX_PADS = 8;
export const onTouch = (c, a) => a === c.g.player && !c.g.auto && c.g.input.device === 'touch';

// Goals the current fight or wave asks for. `asks` names optional ones, such as a bonus.
export function asked(c, k) {
  const e = c.enc; if (!e) return false;
  const w = e.waves[e.wave] || {}, goal = w.goal || e.spec.goal;
  const opt = w.asks || e.spec.asks; if (opt && [].concat(opt).includes(k)) return true;
  if (goal?.[k] && (e.counts[k] || 0) - (w.goal ? e.counts0?.[k] || 0 : 0) < goal[k]) return true;
  const b = w.bot || e.spec.bot; return b === k || (Array.isArray(b) && b.includes(k));
}
const assisted = g => (g.input.assist ?? g.opts.assist ?? true) && TUNE.on.aimAssist && TUNE.opts.aimAssistMul > 0;

// Buttons for the player, most used first. The set holds still while a layout is in use, because
// rebuilding the buttons drops held presses.
export function touchPads(c, armed) {
  const g = c.g, p = g.player, f = p?.f || {}, can = k => g.can(k);
  if (p?.mode === 'fly' && can('fly')) return ['jump', 'dodge', 'attack', 'special'];
  if (can('guns') && (f.slots?.length || c.pickups.length)) c.swapPad = true;
  const swap = c.swapPad && can('guns'), guard = can('counter') || can('block');
  const L = [];
  if (armed) {
    // With a gun in hand, heavy also counters and finishes, which leaves a slot free.
    L.push('attack');
    if (can('dodge')) L.push('dodge');
    if (can('melee')) L.push('heavy'); else if (can('counter')) L.push('counter');
    L.push('reload');
    if (can('focus')) L.push('focus');
    if (!assisted(g)) L.push('aim');
    if (!f.walkOnly) L.push('jump');
    if (swap && (can('melee') || f.slots?.length > 1 || c.pickups.length)) L.push('swap');
  } else {
    if (can('melee')) L.push('attack', 'heavy');
    if (can('dodge') || can('slide')) L.push('dodge');
    if (guard) L.push('counter');
    if (can('focus')) L.push('focus');
    if (can('finisher') || can('stopbullets') || can('absorb') || can('onehand') || (can('melee') && (asked(c, 'throw') || asked(c, 'disarm') || c.specialPad))) { c.specialPad = true; L.push('special'); }
    if (!f.walkOnly) L.push('jump');
    if (swap) L.push('swap');
    if (!L.length) L.push('jump');
  }
  // A scripted prompt on another action takes the last slot, so the rest stay under the thumb.
  let extra = g.ui.prompt?.action;
  // a hint that names the special button announces a scripted use of it
  if (!extra && armed && !c.extraPad && typeof g.ui.hint === 'string' && g.ui.hint.includes('{special}') && c.enc) extra = 'special';
  if (extra && !L.includes(extra)) c.extraPad = extra;
  if (c.extraPad && !L.includes(c.extraPad)) {
    while (L.length >= MAX_PADS) L.splice(L.indexOf(['aim', 'jump', 'reload'].find(k => L.includes(k)) || L[L.length - 1]), 1);
    L.push(c.extraPad);
  }
  while (L.length > MAX_PADS) L.splice(L.indexOf(['aim', 'jump'].find(k => L.includes(k)) || L[L.length - 1]), 1);
  return L;
}

// The button that performs `action` on touch, or null when none does.
export function touchFor(c, action, kind, pads) {
  const g = c.g, p = g.player; if (!p) return action;
  const armed = isGun(p.weapon) && g.can('guns'); pads = g.ui.touch || pads || touchPads(c, armed);
  if (action === 'interact') return kind === 'cover' ? (pads.includes('dodge') ? 'dodge' : null) : pads.includes('swap') ? 'swap' : null;
  if (action === 'crouch') return pads.includes('dodge') ? 'dodge' : null;
  if (pads.includes(action)) return action;
  if (action === 'counter') return armed && pads.includes('heavy') ? 'heavy' : null;
  if (action === 'special') {
    if (armed) return (kind === 'finisher' || kind === 'disarm') && pads.includes('heavy') && g.can('melee') ? 'heavy' : null;
    return (kind === 'throw' || kind === 'disarm') && pads.includes('heavy') ? 'heavy' : null;
  }
  if (action === 'aim') return pads.includes('counter') ? 'counter' : null;
  return null;
}

// A hint as touch players should read it: buttons they have, and the stick where it stands in for one.
export function touchHint(c, text) {
  if (typeof text !== 'string' || !text.includes('{')) return text;
  const g = c.g, p = g.player;
  if (g.ui.activity || !p?.f?.hero || (g.ui.touch && g.ui.touch !== c.roam)) return text;
  const s = text.replace(/(?:press |hold )?\{sprint\}/gi, (m, at) => (at === 0 || /[.!?]\s*$/.test(text.slice(0, at)) ? 'Push' : 'push') + ' the {move} fully');
  if (!c.enc && !c.kitHud) return s;
  const pads = touchPads(c, isGun(p.weapon) && g.can('guns'));
  return s.replace(/\{(\w+)\}/g, (m, a) => {
    if (a === 'move' || a === 'skip' || pads.includes(a)) return m;
    if (a === 'lock') return 'a tap on an opponent';
    const b = touchFor(c, a, undefined, pads); return b ? `{${b}}` : m;
  });
}

// Outside fights the shell offers only jump. Give touch players what the hero can actually do there.
export function roamPads(c) {
  const g = c.g, p = g.player, f = p?.f;
  if (!f?.hero || !p.ctrl || !p.alive || !g.free || c.enc || c.kitHud || g.ui.activity || c.walkOnly || f.walkOnly) return null;
  const armed = isGun(p.weapon) && g.can('guns'), foes = c.fighters.some(e => e.alive && e.team === 'foe' && e.f && !e.f.passive);
  if (p.mode === 'fly' && g.can('fly')) return ['jump', 'dodge'];
  if (armed) return ['attack', ...(g.can('dodge') ? ['dodge'] : []), 'reload', ...(g.can('focus') ? ['focus'] : []), 'jump'];
  if (foes && g.can('melee')) return ['attack', 'heavy', ...(g.can('dodge') ? ['dodge'] : []), ...(g.can('counter') ? ['counter'] : []), 'jump'];
  return null;
}
export function syncRoam(c, dt = 0) {
  const g = c.g, u = g.ui, mine = c.roam && u.touch === c.roam;
  if (c.roam && !mine) c.roam = null;
  if (u.touch && !mine) return;
  const want = g.input.device === 'touch' && !g.auto ? roamPads(c) : null;
  if (!want) { c.roamT = 0; if (mine) { u.touch = null; c.roam = null; } return; }
  // not for the moment between a fight and the scene that follows it
  if (!mine && (c.roamT = (c.roamT || 0) + dt) < TUNE.touch.roamAfterSec) return;
  // the shell would otherwise put the prompt first and move every button
  const extra = u.prompt?.action; if (extra && !want.includes(extra)) want.push(extra);
  if (mine && c.roam.join() === want.join()) return;
  u.touch = c.roam = want;
}

// A tap on an opponent locks on to them; a second tap lets go. `at(actor)` gives [x, y, depth] on screen.
export function tapLock(c, x, y, at) {
  const g = c.g, p = g.player;
  if (!c.enc || !p?.f?.hero || !p.alive || !g.free || g.ui.qte || c.enc.spec.lock === false || g.cam.mode !== 'follow') return false;
  let best = null, bd = TUNE.touch.tapPx;
  for (const e of c.foes(p)) {
    if (!e.f || !e.visible || e.f.untargetable || e.f.hidden || Math.hypot(e.pos[0] - p.pos[0], e.pos[2] - p.pos[2]) > TUNE.cam.lockRangeM) continue;
    const q = at(e); if (!q || q[2] <= 0) continue;
    const d = Math.hypot(q[0] - x, (q[1] - y) * 0.6); if (d < bd) { bd = d; best = e; }
  }
  if (!best) return false;
  const off = p.f.lock === best;
  p.f.autoLock = false; p.f.noAutoLock = off;
  c.lockOn(off ? null : best); c.sfx('ui_move', p, { vol: 0.5 });
  return true;
}
