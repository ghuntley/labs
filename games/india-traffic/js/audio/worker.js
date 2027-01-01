import { renderSong } from './music.js';
self.onmessage = ({ data: { id, v, key } }) => {
  const { L, R, sr } = renderSong(id, v, 32000);
  self.postMessage({ key, L, R, sr }, [L.buffer, R.buffer]);
};
