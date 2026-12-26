import { step, tick } from './physics.js';
import { tuning } from './tuning.js';

// Map insertion order tracks physical presses, including two bindings for
// the same direction. Lifting the newest reveals the previous held source.
function axis(held, negative, positive) {
  let value = 0;
  for (const action of held.values()) {
    if (action !== negative && action !== positive) continue;
    const next = action === positive ? 1 : -1;
    if (!tuning.newestDirection.enabled && value === -next) return 0;
    value = next;
  }
  return value;
}
function intent(held) {
  const down = new Set(held.values());
  return {
    gas: down.has('gas') || down.has('gasBoost'), boost: down.has('boost') || down.has('gasBoost'),
    steer: axis(held, 'left', 'right'), trim: axis(held, 'down', 'up'),
  };
}

function set(map, source, action) {
  if (action) map.set(source, action);
  else map.delete(source);
}

// Buttons answer immediately. Physics sees the same edges in timestamp order,
// not the last rendered snapshot repeated for the entire catch-up interval.
export function driver() {
  const held = new Map(), simulated = new Map(), pending = [];
  let state = intent(held), active = state, debtSec = 0, trimPress;
  function change(source, action, atSec) {
    if (held.get(source) === action) return false;
    set(held, source, action);
    state = intent(held);
    pending.push({ source, action, atSec });
    return true;
  }
  // Only a press that started on Gas can become a chord. A separate Nitro
  // finger (or Shift key) remains independent when this one slides back.
  function slide(source, overBoost, atSec) {
    const action = held.get(source);
    if (!tuning.gasSlide.enabled || (action !== 'gas' && action !== 'gasBoost')) return false;
    return change(source, overBoost ? 'gasBoost' : 'gas', atSec);
  }
  function cancel(source) {
    if (!held.delete(source)) return false; // lost capture after an ordinary lift
    if (trimPress?.source === source) trimPress = null;
    simulated.delete(source);
    for (let i = pending.length - 1; i >= 0; i--)
      if (pending[i].source === source) pending.splice(i, 1);
    state = intent(held);
    active = intent(simulated);
    return true;
  }
  function clear() {
    held.clear(); simulated.clear(); pending.length = 0;
    state = active = intent(held);
    debtSec = 0;
    trimPress = null;
  }
  function sample(endSec, onPier) {
    let pulse;
    while (pending.length && pending[0].atSec <= endSec + tuning.clockEpsilonSec) {
      const change = pending.shift();
      const { source, action, atSec } = change;
      if (onPier && (action === 'up' || action === 'down')) trimPress = change;
      set(simulated, source, action);
      active = intent(simulated);
      // A press and release inside one physics slice still get a minimum
      // pulse. Don't resurrect taps from time dropped by the catch-up cap.
      if (action && atSec >= endSec - step) {
        pulse ??= {};
        if (action === 'gasBoost') pulse.gas = pulse.boost = true;
        else if (action === 'gas' || action === 'boost') pulse[action] = true;
        else if (action === 'left' || action === 'right') pulse.steer = active.steer;
        else pulse.trim = active.trim;
      }
    }
    const current = tuning.timedInput.enabled ? active : state;
    const input = tuning.timedInput.enabled && pulse ? { ...current, ...pulse } : current;
    // A released trim is a small launch impulse, never a synthetic hold.
    if (trimPress && endSec > trimPress.atSec + tuning.launchTrim.bufferSec + tuning.clockEpsilonSec) trimPress = null;
    if (tuning.launchTrim.enabled && trimPress && !current.trim)
      return { ...input, trim: 0, launchTrim: trimPress.action === 'up' ? 1 : -1 };
    return input;
  }
  function advance(run, nowSec, dt) {
    debtSec += dt;
    while (debtSec + tuning.clockEpsilonSec >= step) {
      debtSec = Math.max(0, debtSec - step);
      tick(run, sample(nowSec - debtSec, run.phase === 'pier'));
      if (run.phase !== 'pier') trimPress = null;
    }
  }
  return { get state() { return state; }, change, slide, cancel, clear, advance };
}
