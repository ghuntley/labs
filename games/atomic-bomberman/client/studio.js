// Worker: renders music loops off the main thread.
import { renderSong, MUSIC_RATE } from './synth.js';
onmessage = ({ data }) => {
  const ch = renderSong(data);
  postMessage({ name: data, ch, rate: MUSIC_RATE }, ch.map(c => c.buffer));
};
