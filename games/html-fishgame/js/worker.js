// Renders textures, sound effects and music off the main thread.
import { genAll, genNoise } from './gfx/texgen.js';
import { SFX, VARIANTS, renderSfx, renderStem, renderSurf } from './synth.js';

self.onmessage = ({ data }) => {
  if (data.tex) { const all = genAll(data.tex), noise = genNoise(256); self.postMessage({ tex: { all, N: data.tex, noise } }, [all.buffer, noise.buffer]); }
  if (data.sfx) {
    const first = ['uiMove', 'uiOk', 'uiBack', 'cast', 'charge', 'plop', 'bite', 'hook', 'reel', 'stepSand'];
    for (const name of [...first, ...SFX.filter(n => !first.includes(n))]) for (let v = 0; v < (VARIANTS[name] || 1); v++) { const pcm = renderSfx(name, v); self.postMessage({ sfx: name, v, pcm }, [pcm.buffer]); }
    const ch = renderSurf(); self.postMessage({ stem: 'surf', ch }, ch.map(c => c.buffer));
  }
  if (data.stem) { const ch = renderStem(data.stem); self.postMessage({ stem: data.stem, ch }, ch.map(c => c.buffer)); }
};
