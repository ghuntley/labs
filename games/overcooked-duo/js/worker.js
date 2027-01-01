// Renders music off the main thread.
import { renderSong, renderSfx, SFX, VARIANTS } from './synth.js';

onmessage = ({ data }) => {
  if (data.sfx) {
    for (const name in SFX) for (let v = 0; v < (VARIANTS[name] ?? 1); v++) { const d = renderSfx(name, v, data.sr); postMessage({ sfx: name + v, d }, [d.buffer]); }
    return;
  }
  const song = renderSong(data.song, data.sr, data.stems), out = {}, xfer = [];
  for (const k in song) { out[k] = song[k].ch; xfer.push(...out[k].map(c => c.buffer)); }
  postMessage({ song: data.song, stems: out }, xfer);
};
