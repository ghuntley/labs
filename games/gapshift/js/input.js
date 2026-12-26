import { controls } from '../../skyspine/js/input.js';
import { tuning } from './tuning.js';

const levels = ['steer', 'stickY', 'tuck', 'flip', 'trick'];
const edges = ['jump', 'flipTap', 'trickTap'];
const neutral = () => ({ steer: 0, stickY: 0, tuck: false, flip: false, trick: false, jump: false, flipTap: false, trickTap: false });

// The renderer can owe several physics steps. Replay changes at their own
// tick, not at the beginning of the backlog. A tap carries its press-time
// direction even if the corresponding up event lands in the same tick.
export function inputTimeline() {
  const pending = [], last = neutral(), keys = neutral();
  function record(raw, atSec) {
    const changes = {};
    for (const id of levels) {
      if (raw[id] !== last[id]) changes[id] = last[id] = raw[id];
    }
    for (const id of edges) if (raw[id]) changes[id] = raw[id];
    if (Object.keys(changes).length) pending.push({ atSec, changes });
  }
  function sample(endSec) {
    for (const id of edges) keys[id] = false;
    const throughSec = tuning.timedInputEnabled ? endSec + tuning.clockToleranceSec : Infinity;
    while (pending.length && pending[0].atSec <= throughSec) {
      Object.assign(keys, pending.shift().changes);
    }
    return keys;
  }
  function cancel(name) {
    if (!name) {
      pending.length = 0;
      Object.assign(keys, neutral()); Object.assign(last, keys);
      return;
    }
    // Cancelling one touch must not discard a simultaneous steering drag or
    // the other aerial. A cancelled Tuck must never synthesize a release.
    const edge = name === 'tuck' ? 'jump' : name + 'Tap';
    last[name] = keys[name] = keys[edge] = false;
    for (const { changes } of pending) { delete changes[name]; delete changes[edge]; }
  }
  return { record, sample, cancel };
}

export function rideControls(press, unlock, disarm) {
  const timeline = inputTimeline();
  const input = controls(press, unlock, name => { timeline.cancel(name); disarm(name); });
  // Skyspine owns capture, aliases, multi-touch and Safari zoom prevention.
  // Observe the resulting logical input after its handlers have run.
  function record(e) {
    if (document.body.dataset.screen !== 'play') return;
    const ms = e.timeStamp > performance.timeOrigin ? e.timeStamp - performance.timeOrigin : e.timeStamp;
    timeline.record(input.keys, ms / 1000);
    for (const id of edges) input.keys[id] = false;
  }
  for (const type of ['keydown', 'keyup', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture', 'resize']) {
    window.addEventListener(type, record);
  }
  return { ...input, sample: timeline.sample };
}
