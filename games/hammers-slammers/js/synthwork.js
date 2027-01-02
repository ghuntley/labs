// Builds the sound bank off the main thread.
import { SFX_NAMES, LOOP_NAMES, VARIANTS, LAYERS, makeSfx, makeLoop, makeLayer } from './synth.js?v=3f34f1c6';
const send = (kind, name, b) => postMessage({ kind, name, b }, [b.buffer]);
for (const n of SFX_NAMES) for (let v = 0; v < (VARIANTS[n] || 1); v++) send('sfx', n, makeSfx(n, v));
for (const n of LOOP_NAMES) send('loop', n, makeLoop(n));
for (const n in LAYERS) send('music', n, makeLayer(n));
