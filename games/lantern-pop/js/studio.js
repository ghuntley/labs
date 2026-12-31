import { river, rate } from './song.js';
const channels = river();
self.postMessage(
  { channels, rate },
  channels.map(a => a.buffer)
);
