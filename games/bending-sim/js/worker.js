// Renders sound off the main thread.
import { SFX, renderSfx, renderSong } from './synth.js';
onmessage = ({ data }) => {
  if (data.sfx) {
    for (const name in SFX) for (let v = 0; v < SFX[name][0]; v++) { const d = renderSfx(name, v, data.sr); postMessage({ key: name + v, d }, [d.buffer]); }
    return;
  }
  const stems = renderSong(data.song, data.sr);
  postMessage({ song: data.song, stems }, Object.values(stems).flat().map(c => c.buffer));
};
