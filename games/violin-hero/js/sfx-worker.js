// Renders the effects off the main thread.
import { SFX } from './sfx.js';
for (const k of Object.keys(SFX)) { const d = SFX[k](); postMessage({ k, d }, [d.buffer]); }
