import { renderSfx, renderLoop, renderSong, SFX_NAMES, LOOP_NAMES, VARIANTS } from './synth.js';
onmessage = ({ data }) => {
  if (data.bank) {
    for (const n of SFX_NAMES) for (let v = 0; v < (VARIANTS[n] || 1); v++) { const b = renderSfx(n, v); postMessage({ kind: 'sfx', name: n, ch: [b] }, [b.buffer]); }
    for (const n of LOOP_NAMES) { const b = renderLoop(n); postMessage({ kind: 'loop', name: n, ch: [b] }, [b.buffer]); }
  } else if (data.song) { const ch = renderSong(data.song); postMessage({ kind: 'song', name: data.song, ch }, ch.map(c => c.buffer)); }
};
