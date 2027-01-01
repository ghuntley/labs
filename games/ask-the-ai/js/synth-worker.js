// Renders music stems and warms effects off the main thread.
import { renderSong, renderSfx, SFX, VARIANTS } from './synth.js';
onmessage = ({ data }) => {
  if (data.sfx) {
    for (const name of Object.keys(SFX)) for (let v = 0; v < (VARIANTS[name] ?? 1); v++) {
      const d = renderSfx(name, v, data.sr);
      postMessage({ key: name + v, d }, [d.buffer]);
    }
    return;
  }
  const stems = renderSong(data.song, data.sr, data.only);
  postMessage({ song: data.song, stems }, Object.values(stems).flat().map(c => c.buffer));
};
