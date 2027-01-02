// Optional WebGPU compute beside the WebGL 2 renderer. Callers must keep a fallback for when
// `await compute()` resolves to null. `?gpu=0` turns it off, `?gpu=1` also accepts software adapters.
//
//   const G = await compute({ capture });
//   const k = await G.kernel(wgsl);                 // one @compute entry point, bindings in group 0
//   const a = G.buffer(new Float32Array(n)), u = G.uniform(new Float32Array(4));
//   const out = await G.run(k, [a, u], [groupsX, 1, 1], a);   // Float32Array read back from `a`

let shared = null;

export function compute(o = {}) {
  if (!shared) shared = open(o).catch(e => { console.warn('compute:', e?.message || e); return null; });
  return shared;
}

async function open({ capture = false } = {}) {
  const flag = new URLSearchParams(globalThis.location?.search || '').get('gpu');
  if (flag === '0' || !globalThis.navigator?.gpu) return null;
  // Deterministic capture stays on the fallback unless asked.
  if (capture && flag !== '1') return null;
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) return null;
  const info = adapter.info || {};
  const soft = !!(info.isFallbackAdapter || adapter.isFallbackAdapter || /swiftshader|llvmpipe/i.test(`${info.architecture} ${info.description}`));
  if (soft && flag !== '1') return null;
  const device = await adapter.requestDevice();
  const U = GPUBufferUsage;
  const G = {
    device, info, soft, lost: false, limits: device.limits,
    async kernel(code, entryPoint = 'main') {
      const module = device.createShaderModule({ code });
      const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint } });
      return { pipeline, groups: new WeakMap() };
    },
    buffer(data, usage = U.STORAGE | U.COPY_SRC | U.COPY_DST) {
      const size = Math.ceil(Math.max(16, typeof data === 'number' ? data : data.byteLength) / 16) * 16;
      const b = device.createBuffer({ size, usage });
      if (typeof data !== 'number') G.write(b, data);
      return b;
    },
    uniform(data) { return G.buffer(data, U.UNIFORM | U.COPY_DST); },
    write(b, data, offset = 0) { device.queue.writeBuffer(b, offset, data.buffer, data.byteOffset, data.byteLength); },
    bind(k, bufs) { return device.createBindGroup({ layout: k.pipeline.getBindGroupLayout(0), entries: bufs.map((buffer, binding) => ({ binding, resource: { buffer } })) }); },
    // steps: [[kernel, bindGroup, [x, y, z]], ...]
    dispatch(steps, read) {
      const enc = device.createCommandEncoder(), pass = enc.beginComputePass();
      for (const [k, bg, n] of steps) { pass.setPipeline(k.pipeline); pass.setBindGroup(0, bg); pass.dispatchWorkgroups(n[0] || 1, n[1] || 1, n[2] || 1); }
      pass.end();
      let rb = null;
      if (read) { rb = device.createBuffer({ size: read.size, usage: U.MAP_READ | U.COPY_DST }); enc.copyBufferToBuffer(read, 0, rb, 0, read.size); }
      device.queue.submit([enc.finish()]);
      if (!rb) return Promise.resolve(null);
      return rb.mapAsync(GPUMapMode.READ).then(() => { const out = new Float32Array(rb.getMappedRange().slice(0)); rb.destroy(); return out; });
    },
    run(k, bufs, n, read) { return G.dispatch([[k, G.bind(k, bufs), n]], read); },
  };
  device.lost.then(() => { G.lost = true; shared = Promise.resolve(null); });
  return G;
}
