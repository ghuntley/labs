import { music } from './synth.js?v=44afcb23';
onmessage = e => { const pcm = music(e.data); postMessage({ name: e.data, pcm }, [pcm.buffer]); };
