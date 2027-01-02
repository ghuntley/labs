// Renders sound effects off the main thread.
import { render } from './synth.js?v=1a41863e';
onmessage = e => { const pcm = render(e.data); postMessage({ name: e.data, pcm }, [pcm.buffer]); };
