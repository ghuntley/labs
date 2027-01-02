// Evaluates WebGPU compute beside the WebGL renderer: integrates particles in a compute shader, reads them back
// and uploads them to a WebGL texture, which is the only way across. Falls back to the same sums on the CPU.
//   node tests/shrek-the-third/gfx/compute.mjs [--n 65536] [--cpu]
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { args, serve, playwright } from '../tools/lib.mjs';

const a = args(), { chromium } = playwright(), srv = await serve();
const exe = [process.env.CHROME, '/usr/local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => p && existsSync(p));
const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
let fail = 0;
try {
  const p = await b.newPage(); await p.goto(srv.url + 'gfx/README.md');
  const r = await p.evaluate(async ([N, cpuOnly]) => {
    const init = new Float32Array(N * 8), STEPS = 8, dt = 1 / 60;
    for (let i = 0; i < N; i++) init.set([(i % 64) / 8, 5 + (i % 7), ((i >> 6) % 64) / 8, 0, ((i * 7) % 13) / 6 - 1, 2, ((i * 3) % 11) / 5 - 1, 0], i * 8);
    const cpu = (d, steps) => { for (let s = 0; s < steps; s++) for (let i = 0; i < d.length; i += 8) { d[i + 5] -= 9.8 * dt; d[i] += d[i + 4] * dt; d[i + 1] += d[i + 5] * dt; d[i + 2] += d[i + 6] * dt; if (d[i + 1] < 0) { d[i + 1] = -d[i + 1]; d[i + 5] *= -0.5; } } return d; };
    const gl = document.createElement('canvas').getContext('webgl2'), side = Math.ceil(Math.sqrt(N * 2)), tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, side, side);
    const upload = d => gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, side, Math.floor((N * 2) / side), gl.RGBA, gl.FLOAT, d);
    const ref = new Float32Array(init); let t = performance.now(); cpu(ref, STEPS); upload(ref); const cpuMs = (performance.now() - t) / STEPS;
    const adapter = cpuOnly ? null : await navigator.gpu?.requestAdapter();
    if (!adapter) return { path: 'cpu', cpuMs, err: 0 };
    const dev = await adapter.requestDevice(), bytes = init.byteLength;
    const mod = dev.createShaderModule({ code: `@group(0) @binding(0) var<storage, read_write> d: array<vec4f>;
      @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
        let i = id.x * 2u; if (i >= arrayLength(&d)) { return; }
        var p = d[i]; var v = d[i + 1u]; let dt = ${dt};
        v.y -= 9.8 * dt; p += v * dt; if (p.y < 0.) { p.y = -p.y; v.y *= -0.5; }
        d[i] = p; d[i + 1u] = v; }` });
    const pipe = dev.createComputePipeline({ layout: 'auto', compute: { module: mod, entryPoint: 'main' } });
    const buf = dev.createBuffer({ size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
    const back = dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const bind = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: buf } }] });
    const step = async () => {
      const e = dev.createCommandEncoder(), c = e.beginComputePass(); c.setPipeline(pipe); c.setBindGroup(0, bind); c.dispatchWorkgroups(Math.ceil(N / 64)); c.end();
      e.copyBufferToBuffer(buf, 0, back, 0, bytes); dev.queue.submit([e.finish()]);
      await back.mapAsync(GPUMapMode.READ); const d = new Float32Array(back.getMappedRange().slice(0)); back.unmap(); upload(d); return d;
    };
    dev.queue.writeBuffer(buf, 0, init); await step();
    dev.queue.writeBuffer(buf, 0, init); let d; t = performance.now();
    for (let s = 0; s < STEPS; s++) d = await step();
    const gpuMs = (performance.now() - t) / STEPS; let err = 0;
    for (let i = 0; i < d.length; i++) err = Math.max(err, Math.abs(d[i] - ref[i]));
    return { path: 'webgpu', adapter: adapter.info?.architecture || adapter.info?.vendor || '', fallbackAdapter: !!(adapter.info?.isFallbackAdapter ?? adapter.isFallbackAdapter), cpuMs, gpuMs, err };
  }, [+(a.n || 65536), !!a.cpu]);
  console.log(JSON.stringify(r));
  assert.ok(r.err < 1e-2, 'compute matches the CPU fallback');
} catch (e) { console.error(e); fail = 1; }
await b.close(); srv.close(); process.exit(fail);
