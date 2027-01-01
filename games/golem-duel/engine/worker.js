// Does a game's jobs beside the page. It keeps nothing between two of them.
import { Instance, runJob } from './game.js';
let instance;
onmessage = ({ data }) => {
  if (data.module) {
    try { instance = new Instance(data.module); } catch (e) { postMessage({ init: true, error: e.message, memory: !!e.memory, ...(e.wasmBytes !== undefined && { wasmBytes: e.wasmBytes }) }); }
    return;
  }
  if (!instance) { postMessage({ error: 'a background worker could not start' }); return; }
  try {
    const result = runJob(instance, data.job);
    postMessage({ result }, [result.buffer]);
  } catch (e) {
    postMessage({ error: e.message, memory: !!e.memory, wasmBytes: e.wasmBytes ?? instance.memoryBytes() });
  }
};
