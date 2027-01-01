// Renders music stems and warms sound effects off the main thread.
import { renderSong, renderSfx, SFX, VARIANTS } from './synth.js';
onmessage = ({ data }) => {
  if (data.sfx) {
    for (const name in SFX) for (let i = 0; i < (VARIANTS[name] ?? 1); i++) {
      const d = renderSfx(name, i, data.sr);
      postMessage({ sfx: name + i, d }, [d.buffer]);
    }
    return;
  }
  const song = renderSong(data.song, data.sr, data.only), stems = {}, xfer = [];
  for (const k in song) { stems[k] = song[k].ch; xfer.push(...song[k].ch.map(c => c.buffer)); }
  postMessage({ song: data.song, stems }, xfer);
};
