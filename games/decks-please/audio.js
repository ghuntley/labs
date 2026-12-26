import { storage } from '../progress.js';
import { tuning, verdictTiming } from './tuning.js';

// Foley only. One filtered noise buffer supplies the fan, paper, printer and
// stamp pad. Opening the desk never awaits audio permission or resume().
let context, noise, master;
let enabled = storage.get('decks-please:sound') !== 'off';
export const audible = () => enabled;
// Cancel scheduled one-shots too: no printer from the last citation after
// Next, resume or unmute. The looping room fan has its own lifetime.
const effects = new Set();
export function stopEffects() {
  for (const source of effects) source.stop();
  effects.clear();
}
export function silence() { stopEffects(); context?.suspend().catch(() => {}); }
export function toggle() {
  enabled = !enabled;
  storage.set('decks-please:sound', enabled ? 'on' : 'off');
  if (enabled) sound('tap'); else silence();
}
function hit(time, duration, volume, frequency, end, type = 'noise') {
  const node = context.createGain();
  node.connect(master);
  node.gain.setValueAtTime(0, time);
  node.gain.linearRampToValueAtTime(volume, time + .003);
  node.gain.exponentialRampToValueAtTime(.0001, time + duration);
  let source;
  if (type === 'noise') {
    source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(frequency, time);
    filter.frequency.exponentialRampToValueAtTime(end, time + duration);
    source.connect(filter).connect(node);
  } else {
    source = context.createOscillator();
    source.type = type;
    source.frequency.setValueAtTime(frequency, time);
    source.frequency.exponentialRampToValueAtTime(end, time + duration);
    source.connect(node);
  }
  source.start(time);
  source.stop(time + duration);
  effects.add(source);
  source.onended = () => effects.delete(source);
}
function boot() {
  context = new (window.AudioContext || window.webkitAudioContext)();
  master = context.createGain(); master.gain.value = .6; master.connect(context.destination);
  noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const wave = noise.getChannelData(0);
  for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1;
  const fan = context.createBufferSource(), hum = context.createBiquadFilter(), level = context.createGain();
  fan.buffer = noise; fan.loop = true; hum.frequency.value = 115; hum.Q.value = 8; level.gain.value = .045;
  fan.connect(hum).connect(level).connect(master); fan.start();
}
export function sound(effect) {
  if (!enabled || document.hidden) return;
  try {
    if (!context) boot();
    if (context.state !== 'running') context.resume().catch(() => {});
    const t = context.currentTime;
    if (effect === 'print') {
      const { printDelaySec, printSec } = verdictTiming();
      const { printerTickSec } = tuning.quickVerdict;
      for (let i = 0; i * printerTickSec < printSec; i++) {
        const start = t + printDelaySec + i * printerTickSec;
        hit(start, .029, .055, 1240 + (i % 3) * 105, 720, 'sawtooth');
        hit(start, .047, .22, 2900, 880);
      }
    } else if (effect === 'stamp') {
      const { contactSec } = verdictTiming();
      const contact = t + contactSec;
      hit(t, contactSec, .28, 800, 2600);
      hit(contact, .24, .95, 168, 42, 'sine');
      hit(contact, .175, .9, 1500, 135);
      hit(contact + tuning.quickVerdict.stampReturnSec, .09, .37, 920, 280);
    } else if (effect === 'refuse') {
      const { durationSec, gainRatio, startHz, endHz } = tuning.refusal;
      hit(t, durationSec, gainRatio, startHz, endHz, 'triangle');
    } else if (effect === 'paper') {
      for (let i = 0; i < 5; i++) hit(t + i * .026, .105, .14, 1400 + i * 460, 570);
    } else if (effect === 'bell') {
      hit(t, .62, .17, 1160, 1157, 'sine'); hit(t, .23, .04, 2714, 2708, 'sine');
    } else {
      hit(t, .055, .21, 345, 134, 'triangle'); hit(t, .04, .24, 1780, 520);
    }
  } catch { /* Disabled audio or unsupported WebView. */ }
}
