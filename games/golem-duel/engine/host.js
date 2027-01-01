// Plays the command stream of packages/render/commands.blood on the browser's WebGPU. It knows nothing about games. Each command is
// little-endian 32-bit words: code, how many words follow, and those words; object numbers are the game's own, 0 is the
// screen. A stream that makes no sense is refused with a reason and never guessed at.
export const FORMATS = [null, 'rgba8unorm', 'rgba8unorm-srgb', 'rgba16float', 'depth32float', 'r8unorm', 'rg16float', 'r16float'];
const FORMAT_BYTES = { rgba8unorm: 4, 'rgba8unorm-srgb': 4, bgra8unorm: 4, rgba16float: 8, depth32float: 4, r8unorm: 1, rg16float: 4, r16float: 2 };
function mipBytes(width, height, layers, mips, format) {
  const bpp = Object.hasOwn(FORMAT_BYTES, format) ? FORMAT_BYTES[format] : 0;
  if (!bpp) return 0;
  let pixels = 0, w = width, h = height;
  const cap = Math.min(mips, 32);
  for (let i = 0; i < cap; i++) {
    pixels += w * h;
    if (w === 1 && h === 1) break;
    w = Math.max(1, w >>> 1);
    h = Math.max(1, h >>> 1);
  }
  return pixels * layers * bpp;
}
export const COMPARE = ['always', 'less', 'greater', 'greater-equal', 'equal'];
export const SHAPES = ['float32x2', 'float32x3', 'float32x4', 'uint32', 'uint8x4', 'unorm16x4', 'snorm16x2'];
export const NAMES = [, 'buffer', 'free', 'write_buffer', 'texture', , 'write_texture', 'sampler', 'shader', 'layout', 'group', 'pipeline', 'pass', 'use_pipeline', 'use_group', 'vertices', 'indices', 'draw', 'draw_indexed', 'end_pass', 'view', 'write_from_result', 'drop_result'];
const LEAST = [, 3, 1, 3, 7, , 7, 5, 2, 1, 2, 13, 3, 1, 2, 3, 2, 4, 5, 0, 4, 8, 1];      // the fewest words after each code
const IN_PASS = (op) => op >= 13 && op <= 19;
const LIFECYCLE = new Set([1, 2, 4, 7, 8, 9, 10, 11, 20, 21, 22]);
/** The first line of a shader whose pipelines nobody has to wait for: they are made beside the game, and until all of them are there each is drawn with the
 *  one whose number is so far from its own. That one is there already and has the same layouts, slots and targets. */
const BESIDE = /^\/\/ beside: ([+-][1-9]\d*)\n/;
/** The same for pipelines with a layout of their own: `256>30` says that pipeline 256 is drawn with 30 until it is there, and `253>3` that group 3 is
 *  bound then where the game binds 253. */
const MEANWHILE = /^\/\/ meanwhile:((?: \d+>\d+)+)\n/;
const standsFor = (code) => { const all = MEANWHILE.exec(code)?.[1]; return all ? new Map(all.trim().split(' ').map((one) => one.split('>').map(Number))) : null; };
const PART_BEGIN = /^\s*\/\/\s*part:(.*)$/;
const PART_END = /^\s*\/\/\s*end:(.*)$/;

/** Reads `// part: NAME => REPLACEMENT` ... `// end: NAME` markers in a WGSL shader. */
export function parseParts(code) {
  const lines = String(code).split('\n'), parts = [], errors = [];
  let open = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], mBegin = PART_BEGIN.exec(line), mEnd = PART_END.exec(line);
    if (mBegin) {
      const rest = mBegin[1], arrow = rest.indexOf('=>');
      if (arrow < 0) { errors.push(`line ${i + 1}: malformed // part: marker (missing =>)`); continue; }
      const name = rest.slice(0, arrow).trim(), replacement = rest.slice(arrow + 2).trim();
      if (!name) { errors.push(`line ${i + 1}: malformed // part: marker (empty name)`); continue; }
      if (open) { errors.push(`line ${i + 1}: nested // part: ${name} inside // part: ${open.name}`); continue; }
      open = { name, replacement, begin: i };
    } else if (mEnd) {
      const name = mEnd[1].trim();
      if (!name) { errors.push(`line ${i + 1}: malformed // end: marker (empty name)`); continue; }
      if (!open) { errors.push(`line ${i + 1}: stray // end: ${name} without // part:`); continue; }
      if (open.name !== name) { errors.push(`line ${i + 1}: // end: ${name} does not match // part: ${open.name}`); continue; }
      parts.push({ name: open.name, replacement: open.replacement, begin: open.begin, end: i });
      open = null;
    }
  }
  if (open) errors.push(`line ${open.begin + 1}: unclosed // part: ${open.name}`);
  return { parts, errors };
}

/** Replaces every `// part: NAME => REPLACEMENT ... // end: NAME` block matching `name` in `code`. */
export function applyPart(code, name) {
  const { parts, errors } = parseParts(code);
  if (errors.length) return { code, count: 0, errors };
  const hits = parts.filter((p) => p.name === name);
  if (!hits.length) return { code, count: 0, errors: [] };
  const lines = String(code).split('\n'), out = [];
  let cursor = 0;
  for (const h of hits) {
    for (let i = cursor; i < h.begin; i++) out.push(lines[i]);
    if (h.replacement) out.push(h.replacement);
    cursor = h.end + 1;
  }
  for (let i = cursor; i < lines.length; i++) out.push(lines[i]);
  return { code: out.join('\n'), count: hits.length, errors: [] };
}

/** Inspects a command stream for render passes, used pipelines, and non-replayable lifecycle commands. */
export function streamInfo(stream) {
  const w = new Uint32Array(stream.buffer, stream.byteOffset, stream.length >> 2);
  const usedPipelines = new Set(), lifecycleOps = [];
  let passes = 0;
  for (let p = 0; p < w.length;) {
    const op = w[p], n = w[p + 1], a = p + 2;
    if (!NAMES[op] || !(n >= LEAST[op]) || a + n > w.length) bad('it is cut off');
    if (LIFECYCLE.has(op)) lifecycleOps.push(NAMES[op]);
    if (op === 12) passes += 1;
    if (op === 13) usedPipelines.add(w[a]);
    p = a + n;
  }
  return { passes, usedPipelines, lifecycleOps };
}

/** Sums nonzero draw calls, submitted draw-instances, and submitted triangles across all passes by slot-0 vertex buffer ID, respecting vertexless pipelines. */
export function streamBufferDraws(stream, hasSlot0Of) {
  const w = new Uint32Array(stream.buffer, stream.byteOffset, stream.length >> 2);
  const byBuf = new Map();
  let inPass = false, slot0 = 0, hasSlot0 = false;
  for (let p = 0; p < w.length;) {
    const op = w[p], n = w[p + 1], a = p + 2, id = w[a];
    if (!NAMES[op] || !(n >= LEAST[op]) || a + n > w.length) bad('it is cut off');
    if (op === 12) { inPass = true; slot0 = 0; hasSlot0 = false; }
    else if (op === 19) { inPass = false; slot0 = 0; hasSlot0 = false; }
    else if (inPass && op === 13) { hasSlot0 = !!hasSlot0Of(id); }
    else if (inPass && op === 15 && id === 0) { slot0 = w[a + 1]; }
    else if (inPass && (op === 17 || op === 18)) {
      const vertices = id, instances = w[a + 1];
      if (hasSlot0 && slot0 && vertices > 0 && instances > 0) {
        let rec = byBuf.get(slot0);
        if (!rec) { rec = { draws: 0, instances: 0, triangles: 0 }; byBuf.set(slot0, rec); }
        rec.draws += 1;
        rec.instances += instances;
        rec.triangles += Math.floor(vertices / 3) * instances;
      }
    }
    p = a + n;
  }
  return byBuf;
}

/** Sums GPU pass timestamps (nanoseconds) into ms, rejecting inverted, all-zero, or runaway values. */
export function sumTimestamps(stamps, passCount) {
  if (!passCount || stamps.length < passCount * 2) return { valid: false, ms: null, reason: 'no timestamped passes' };
  let totalNs = 0n;
  for (let i = 0; i < passCount; i++) {
    const t0 = stamps[i * 2], t1 = stamps[i * 2 + 1];
    if (t1 < t0) return { valid: false, ms: null, reason: `inverted timestamp on pass ${i}` };
    const diff = t1 - t0;
    if (diff > 60_000_000_000n) return { valid: false, ms: null, reason: `runaway timestamp on pass ${i}` };
    totalNs += diff;
  }
  if (totalNs <= 0n) return { valid: false, ms: null, reason: 'all-zero GPU timestamps' };
  const ms = Number(totalNs) / 1e6;
  if (!Number.isFinite(ms) || ms <= 0) return { valid: false, ms: null, reason: 'non-finite GPU time' };
  return { valid: true, ms };
}

export class StreamError extends Error {
  constructor(what, fix = 'Look at the calls of `Commands` in the game\'s drawing code that lead to it.') { super(what); this.name = 'StreamError'; this.fix = fix; }
}
const bad = (what, fix) => { throw new StreamError(what, fix); };

export class Host {
  /** `canvas` may be missing: then everything is made and nothing shown. `onProblem({ kind, text, line?, near? })`. */
  constructor(device, canvas, onProblem = () => {}) {
    this.device = device;
    this.onProblem = onProblem;
    this.screenFormat = navigator.gpu.getPreferredCanvasFormat();
    this.context = canvas?.getContext('webgpu');
    this.context?.configure({ device, format: this.screenFormat, alphaMode: 'opaque' });
    this.objects = new Map();
    this.results = new Map();      // finished jobs that the game copies pictures from, by their number
    this.looking = [];             // answers of the shader compiler that are still to come
    this.runId = 0;
    this.beside = false;           // whether pipelines are made beside the game if their shader allows it; without it at once, so that the tools get the same picture every time
    this.later = [];               // the pipelines that are being made beside the game, and how many of them are still to come
    this.missing = 0;
    this.textureBytes = 0;
    this.screenBytes = 0;
    this.bufferBytes = 0;
    this.textureCount = 0;
    this.bufferCount = 0;
    this.peakWaitingBytes = 0;
    this.oom = false;
    this.pricing = false;
    this.timer = null;
    device.addEventListener('uncapturederror', ({ error }) => {
      if (this.oom) return;
      const memory = error?.name === 'GPUOutOfMemoryError' || error?.constructor?.name === 'GPUOutOfMemoryError' || !!(globalThis.GPUOutOfMemoryError && error instanceof GPUOutOfMemoryError);
      if (memory) this.oom = true;
      onProblem({ kind: 'card', ...(memory && { memory: true }), text: error?.message || (memory ? 'out of graphics memory' : 'graphics card error') });
    });
  }
  /** Enables pipeline spec capture for `orc speed --prices`. Left off in normal play and ordinary `orc speed`. */
  enablePrices() { this.pricing = true; }
  /** Nonzero draw counts, submitted instances, and submitted triangles across all passes in `stream`, keyed by slot-0 vertex buffer ID. */
  bufferDraws(stream) { return streamBufferDraws(stream, (pid) => (this.objects.get(pid)?.slots ?? 1) > 0); }
  freeTimer() {
    if (!this.timer) return;
    this.timer.querySet.destroy();
    this.timer.resolveBuffer.destroy();
    this.timer.readBuffer.destroy();
    this.timer = null;
  }
  ensureTimer(passCount) {
    const count = Math.max(2, passCount * 2);
    if (this.timer && this.timer.count >= count) return this.timer;
    this.freeTimer();
    const bytes = count * 8;
    this.timer = {
      count,
      querySet: this.device.createQuerySet({ type: 'timestamp', count }),
      resolveBuffer: this.device.createBuffer({ size: bytes, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }),
      readBuffer: this.device.createBuffer({ size: bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }),
    };
    return this.timer;
  }
  keep(ticket, bytes) { this.results.set(ticket, bytes); }
  get(id, kind) {
    const o = this.objects.get(id);
    if (!o) bad(`it uses the ${kind ?? 'object'} ${id}, and there is none`, 'Make it before it is used, in the same picture or an earlier one, and don\'t free it before.');
    if (kind && o.kind !== kind) bad(`it uses object ${id} as a ${kind}, and it is a ${o.kind}`, 'Two things have got the same number, or a number went to the wrong place.');
    return o;
  }
  put(id, o) {
    if (!id || id >= 1 << 20) bad(`the object number ${id} is out of range`, 'Numbers go from 1 to 1048575; 0 is the screen.');
    if (this.objects.has(id)) bad(`the object number ${id} is taken by a ${this.objects.get(id).kind}`, 'Free the old one first, or make it only once and not in every picture.');
    this.objects.set(id, o);
    if (o.kind === 'buffer') { this.bufferBytes += o.bytes ?? 0; this.bufferCount += 1; }
    else if (o.kind === 'texture' && o.own) {
      if (o.screen) this.screenBytes += o.bytes ?? 0;
      else this.textureBytes += o.bytes ?? 0;
      this.textureCount += 1;
    }
  }
  free(id) {
    const o = this.get(id);
    o.buffer?.destroy();
    if (o.own) o.texture.destroy();
    this.objects.delete(id);
    if (o.kind === 'buffer') { this.bufferBytes -= o.bytes ?? 0; this.bufferCount -= 1; }
    else if (o.kind === 'texture' && o.own) {
      if (o.screen) this.screenBytes -= o.bytes ?? 0;
      else this.textureBytes -= o.bytes ?? 0;
      this.textureCount -= 1;
    }
  }
  /** Frees all that a game made. The next one gives the same numbers again. */
  clear() {
    this.runId += 1;
    this.freeTimer();
    for (const id of [...this.objects.keys()]) this.free(id);
    this.results.clear();
    this.looking.length = 0;
    this.later.length = 0;
    this.missing = 0;
    this.textureBytes = 0;
    this.screenBytes = 0;
    this.bufferBytes = 0;
    this.textureCount = 0;
    this.bufferCount = 0;
    this.peakWaitingBytes = 0;
    this.oom = false;
  }
  /** Live GPU memory: `textureBytes` (model/sampled pictures), `screenBytes` (render targets: depth, shadows, glow, reflections), `bufferBytes`, and `peakWaitingBytes` (largest command-stream hand-over). */
  memory() { return { textureBytes: this.textureBytes, screenBytes: this.screenBytes, bufferBytes: this.bufferBytes, textureCount: this.textureCount, bufferCount: this.bufferCount, peakWaitingBytes: this.peakWaitingBytes }; }
  format(code) { return code === 0 ? this.screenFormat : FORMATS[code] ?? bad(`there is no texture format ${code}`); }
  layer(id, layer, mip = 0) {
    const o = this.get(id, 'texture');
    if (!o.texture || layer >= o.texture.depthOrArrayLayers || mip >= o.texture.mipLevelCount) bad(`texture ${id} has no layer ${layer} of size ${mip}`);
    return o.texture.createView({ dimension: '2d', baseArrayLayer: layer, arrayLayerCount: 1, baseMipLevel: mip, mipLevelCount: 1 });
  }
  shader(id, code) {
    const module = this.device.createShaderModule({ code }), gen = this.runId;
    this.put(id, { kind: 'shader', module, code, meanwhile: Number(BESIDE.exec(code)?.[1] ?? 0), stands: standsFor(code) });
    this.looking.push(module.getCompilationInfo().then(({ messages }) => {
      if (gen !== this.runId) return;
      for (const m of messages) if (m.type === 'error') this.onProblem({ kind: 'shader', text: m.message, line: m.lineNum, near: code.split('\n')[m.lineNum - 1]?.trim() ?? '' });
    }));
  }
  /** Plays one picture's commands and says what it drew. `stream` is four-byte aligned. */
  run(stream, opts = null) {
    if (stream.byteLength > this.peakWaitingBytes) this.peakWaitingBytes = stream.byteLength;
    const { device } = this, overrides = opts?.overrides ?? null, skipBuffers = opts?.skipBuffers ?? null, timer = opts?.timestamp ?? null;
    const drawn = { passes: 0, draws: 0, instances: 0, triangles: 0, ...(skipBuffers ? { skipped: 0 } : {}) };
    const w = new Uint32Array(stream.buffer, stream.byteOffset, stream.length >> 2), f = new Float32Array(stream.buffer, stream.byteOffset, stream.length >> 2);
    const encoder = device.createCommandEncoder();
    let pass = null, stands = null, screen = null, op = 0, skipDraw = false, hasSlot0 = false, passIndex = 0;
    const count = (vertices, instances) => { drawn.draws += 1; drawn.instances += instances; drawn.triangles += Math.floor(vertices / 3) * instances; };
    try {
      for (let p = 0; p < w.length;) {
        op = w[p];
        const n = w[p + 1], a = p + 2, id = w[a];
        if (!NAMES[op]) bad(`there is no command ${op}`, 'The game and this orc are of different versions, or bytes were written past the end of a command.');
        if (!(n >= LEAST[op]) || a + n > w.length) bad('it is cut off');
        if (IN_PASS(op) !== !!pass) bad(pass ? 'it stands inside a pass' : 'it stands outside a pass', pass ? 'Make and write things before `pass`, or after `end_pass`.' : 'Draw between `pass` and `end_pass`.');
        p = a + n;
        const payload = (at) => { if (w[at] > (a + n - at - 1) * 4) bad('its bytes are cut off'); return stream.subarray((at + 1) * 4, (at + 1) * 4 + w[at]); };
        switch (op) {
          case 1: this.put(id, { kind: 'buffer', buffer: device.createBuffer({ size: w[a + 1], usage: w[a + 2] | GPUBufferUsage.COPY_DST }), bytes: w[a + 1] }); break;
          case 2: this.free(id); break;
          case 3: {
            const data = payload(a + 2), { buffer } = this.get(id, 'buffer');
            if (w[a + 1] + data.length > buffer.size) bad(`it writes ${data.length} bytes at ${w[a + 1]} into buffer ${id}, which has ${buffer.size}`, 'Make the buffer bigger, or write less.');
            // Whole words, with the zeros that the command was filled up with.
            device.queue.writeBuffer(buffer, w[a + 1], stream, (a + 3) * 4, (data.length + 3) & ~3);
            break;
          }
          case 4: {
            const [, width, height, layers, mips, format, usage] = w.subarray(a, a + 7);
            if (!width || !height || !layers || !mips) bad(`texture ${id} is ${width} x ${height} with ${layers} layers and ${mips} sizes`, 'None of them may be 0.');
            const maxMips = Math.floor(Math.log2(Math.max(width, height))) + 1;
            if (mips > maxMips) bad(`texture ${id} asks for ${mips} sizes, and ${width} x ${height} can have at most ${maxMips}`, 'A texture has at most floor(log2(max(width, height))) + 1 mip levels.');
            const fmt = this.format(format);
            const texture = device.createTexture({ size: [width, height, layers], mipLevelCount: mips, format: fmt, usage: usage | GPUTextureUsage.COPY_DST });
            // Textures drawn into (GPUTextureUsage.RENDER_ATTACHMENT = 0x10: depth, shadows, glow, reflections) count in screenBytes.
            this.put(id, { kind: 'texture', texture, own: true, screen: !!(usage & 0x10), view: texture.createView({ dimension: layers > 1 ? '2d-array' : '2d' }), bytes: mipBytes(width, height, layers, mips, fmt) });
            break;
          }
          case 6: device.queue.writeTexture({ texture: this.get(id, 'texture').texture, mipLevel: w[a + 1], origin: [0, 0, w[a + 2]] }, payload(a + 6), { bytesPerRow: w[a + 5], rowsPerImage: w[a + 4] }, [w[a + 3], w[a + 4], 1]); break;
          case 7: {
            const filter = w[a + 1] ? 'linear' : 'nearest', wrap = w[a + 2] ? 'repeat' : 'clamp-to-edge';
            this.put(id, { kind: 'sampler', sampler: device.createSampler({ magFilter: filter, minFilter: filter, mipmapFilter: filter, addressModeU: wrap, addressModeV: wrap, addressModeW: wrap, maxAnisotropy: w[a + 4] || 1, ...(w[a + 3] && { compare: COMPARE[w[a + 3] - 1] ?? bad(`there is no comparison ${w[a + 3] - 1}`) }) }) });
            break;
          }
          case 8: this.shader(id, new TextDecoder().decode(payload(a + 1))); break;
          case 9: {
            const entries = Array.from(w.subarray(a + 1, p), (k, binding) => ({
              binding,
              visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
              ...(k < 2 ? { buffer: { type: k ? 'read-only-storage' : 'uniform' } }
                : k < 6 ? { texture: { sampleType: k & 1 ? 'depth' : 'float', viewDimension: k > 3 ? '2d-array' : '2d' } }
                : k < 8 ? { sampler: { type: k === 6 ? 'filtering' : 'comparison' } } : bad(`there is no binding of kind ${k}`)),
            }));
            this.put(id, { kind: 'layout', layout: device.createBindGroupLayout({ entries }) });
            break;
          }
          case 10: {
            if (n % 2) bad('half a binding');
            const entries = Array.from({ length: (n - 2) / 2 }, (_, binding) => {
              const k = w[a + 2 + 2 * binding], what = w[a + 3 + 2 * binding];
              return { binding, resource: k < 2 ? { buffer: this.get(what, 'buffer').buffer } : k < 6 ? this.get(what, 'texture').view : this.get(what, 'sampler').sampler };
            });
            this.put(id, { kind: 'group', group: device.createBindGroup({ layout: this.get(w[a + 1], 'layout').layout, entries }) });
            break;
          }
          case 11: {
            const spec = w.subarray(a + 1, p), { meanwhile, stands } = this.get(spec[0], 'shader'), instead = stands ? stands.get(id) : meanwhile && id + meanwhile;
            if (instead && this.beside) this.pipelineBeside(id, instead, spec, stands);
            else this.put(id, { kind: 'pipeline', pipeline: this.pipeline(spec), ...(this.pricing && { spec: spec.slice(), shader: spec[0], slots: spec[11] }) });
            break;
          }
          case 12: {
            let q = a + 2;
            if (n < 3 + id * 8 || (w[q + id * 8] && n < 7 + id * 8)) bad('it is cut off');
            const colorAttachments = [];
            for (let i = 0; i < id; i++, q += 8) {
              if (!w[q] && !this.context) bad('there is no screen here');
              colorAttachments.push({ view: w[q] ? this.layer(w[q], w[q + 1], w[q + 2]) : (screen ??= this.context.getCurrentTexture().createView()), loadOp: w[q + 3] ? 'clear' : 'load', storeOp: 'store', clearValue: [...f.subarray(q + 4, q + 8)] });
            }
            const depthStencilAttachment = !w[q] ? undefined : w[q] === 2 ? { view: this.layer(w[q + 1], w[q + 2]), depthReadOnly: true }
              : { view: this.layer(w[q + 1], w[q + 2]), depthLoadOp: w[q + 3] ? 'clear' : 'load', depthStoreOp: 'store', depthClearValue: f[q + 4] };
            const timestampWrites = timer ? { querySet: timer.querySet, beginningOfPassWriteIndex: passIndex * 2, endOfPassWriteIndex: passIndex * 2 + 1 } : undefined;
            pass = encoder.beginRenderPass({ colorAttachments, depthStencilAttachment, ...(timestampWrites && { timestampWrites }) });
            skipDraw = false;
            hasSlot0 = false;
            stands = null;
            passIndex += 1;
            drawn.passes += 1;
            break;
          }
          case 13: {
            const po = this.get(id, 'pipeline');
            hasSlot0 = (po.slots ?? 1) > 0;
            stands = po.pipeline ? null : po.stands;
            pass.setPipeline(overrides?.get(id) ?? po.pipeline ?? po.instead);
            break;
          }
          case 14: pass.setBindGroup(id, this.get(stands?.get(w[a + 1]) ?? w[a + 1], 'group').group); break;
          case 15:
            if (id === 0 && skipBuffers) skipDraw = skipBuffers.has(w[a + 1]);
            pass.setVertexBuffer(id, this.get(w[a + 1], 'buffer').buffer, w[a + 2]);
            break;
          case 16: pass.setIndexBuffer(this.get(id, 'buffer').buffer, 'uint32', w[a + 1]); break;
          case 17:
            if (skipDraw && hasSlot0) drawn.skipped += 1;
            else { pass.draw(id, w[a + 1], w[a + 2], w[a + 3]); count(id, w[a + 1]); }
            break;
          case 18:
            if (skipDraw && hasSlot0) drawn.skipped += 1;
            else { pass.drawIndexed(id, w[a + 1], w[a + 2], w[a + 3] | 0, w[a + 4]); count(id, w[a + 1]); }
            break;
          case 19: pass.end(); pass = null; skipDraw = false; hasSlot0 = false; break;
          case 20: {
            const { texture } = this.get(w[a + 1], 'texture');
            this.put(id, { kind: 'texture', view: this.layer(w[a + 1], w[a + 3], w[a + 2]), texture });
            break;
          }
          case 21: {
            const kept = this.results.get(w[a + 6]) ?? bad(`there is no job result ${w[a + 6]}`);
            device.queue.writeTexture({ texture: this.get(id, 'texture').texture, mipLevel: w[a + 1], origin: [0, 0, w[a + 2]] }, kept, { offset: w[a + 7], bytesPerRow: w[a + 5], rowsPerImage: w[a + 4] }, [w[a + 3], w[a + 4], 1]);
            break;
          }
          case 22: this.results.delete(id); break;
        }
      }
      op = 0;
      if (pass) bad('the last pass never ends', 'Call `end_pass`.');
    } catch (e) {
      if (e instanceof StreamError && op) e.message = `the drawing command ${NAMES[op] ?? op} can't be followed: ${e.message}`;
      throw e;
    }
    if (timer && passIndex > 0) {
      encoder.resolveQuerySet(timer.querySet, 0, passIndex * 2, timer.resolveBuffer, 0);
      encoder.copyBufferToBuffer(timer.resolveBuffer, 0, timer.readBuffer, 0, passIndex * 2 * 8);
    }
    device.queue.submit([encoder.finish()]);
    return drawn;
  }
  /** Runs one steady picture with GPU pass timestamp queries and returns validated total GPU milliseconds. */
  async runTimed(stream, opts = null) {
    const meta = streamInfo(stream);
    if (!meta.passes) return { drawn: { passes: 0, draws: 0, instances: 0, triangles: 0 }, valid: false, ms: null, reason: 'no render passes' };
    if (meta.passes * 2 > 4096) return { drawn: { passes: meta.passes, draws: 0, instances: 0, triangles: 0 }, valid: false, ms: null, reason: 'too many render passes for GPU timestamp queries' };
    const timer = this.ensureTimer(meta.passes);
    const drawn = this.run(stream, { ...opts, timestamp: timer });
    const bytes = drawn.passes * 2 * 8;
    await timer.readBuffer.mapAsync(GPUMapMode.READ, 0, bytes);
    try {
      const stamps = new BigUint64Array(timer.readBuffer.getMappedRange(0, bytes)).slice();
      return { drawn, ...sumTimestamps(stamps, drawn.passes) };
    } finally {
      timer.readBuffer.unmap();
    }
  }
  /** Lists `// part:` markers across all shaders, split by whether they appear on pipelines used in `usedPipelines`. */
  parts(usedPipelines) {
    const usedShaders = new Set();
    for (const pid of usedPipelines) {
      const po = this.objects.get(pid);
      if (po?.kind === 'pipeline' && po.shader !== undefined) usedShaders.add(po.shader);
    }
    const active = new Set(), all = new Set(), errors = [];
    for (const [id, o] of this.objects) {
      if (o.kind !== 'shader') continue;
      const parsed = parseParts(o.code);
      for (const e of parsed.errors) errors.push({ shader: id, error: e });
      for (const p of parsed.parts) {
        all.add(p.name);
        if (usedShaders.has(id)) active.add(p.name);
      }
    }
    return { active: [...active], inactive: [...all].filter((n) => !active.has(n)), errors };
  }
  /** Compiles variant pipelines for one `// part:` marker across `usedPipelines`. */
  async buildVariant(partName, usedPipelines) {
    const overrides = new Map(), modules = new Map(), errors = [];
    for (const pid of usedPipelines) {
      const po = this.objects.get(pid);
      if (!po || po.kind !== 'pipeline' || !po.spec) continue;
      const so = this.objects.get(po.shader);
      if (!so || so.kind !== 'shader') continue;
      let mod = modules.get(po.shader);
      if (mod === undefined) {
        const applied = applyPart(so.code, partName);
        if (applied.errors.length) {
          for (const e of applied.errors) errors.push(`shader ${po.shader}: ${e}`);
          modules.set(po.shader, null);
          continue;
        }
        if (!applied.count) { modules.set(po.shader, null); continue; }
        const built = this.device.createShaderModule({ code: applied.code });
        const info = await built.getCompilationInfo();
        const badMsg = info.messages.filter((m) => m.type === 'error');
        if (badMsg.length) {
          for (const m of badMsg) errors.push(`shader ${po.shader} line ${m.lineNum}: ${m.message}`);
          modules.set(po.shader, null);
          continue;
        }
        mod = built;
        modules.set(po.shader, mod);
      }
      if (!mod) continue;
      overrides.set(pid, this.pipeline(po.spec, mod));
    }
    const swappedShaders = [...modules.values()].filter(Boolean).length;
    return { ok: errors.length === 0, overrides, swappedPipelines: overrides.size, swappedShaders, errors };
  }
  pipeline(w, overrideModule = null) { return this.device.createRenderPipeline(this.pipelineSpec(w, overrideModule)); }
  /** Has a pipeline made beside the game. Until all of these are there, each is drawn with the one numbered `instead`; then all change between two pictures. */
  pipelineBeside(id, instead, w, stands = null) {
    // that one may still be on its way itself: then what stands for it stands for this one, too, with the groups that go with it
    const other = this.get(instead, 'pipeline');
    const o = { kind: 'pipeline', pipeline: null, instead: other.pipeline ?? other.instead, stands: stands ?? (other.pipeline ? null : other.stands) };
    this.put(id, o);
    const gen = this.runId;
    this.later.push(o);
    this.missing += 1;
    this.device.createRenderPipelineAsync(this.pipelineSpec(w)).then((made) => { o.made = made; }, (e) => {
      if (gen === this.runId) this.onProblem({ kind: 'card', text: e?.message || `pipeline ${id} could not be made` });
    }).then(() => {
      if (gen !== this.runId || --this.missing) return;
      const all = this.later.splice(0);
      // if one of them can't be made, the game goes on as it was: half of a picture in another light would be worse
      if (all.every((one) => one.made)) for (const one of all) one.pipeline = one.made;
    });
  }
  pipelineSpec(w, overrideModule = null) {
    const [shader, depthOn, compare, depthWrite, bias, cull, clockwise, blend, fragment, layouts, targets, slots] = w;
    let p = 12;
    const bindGroupLayouts = Array.from({ length: layouts }, () => this.get(w[p++], 'layout').layout);
    const mix = blend === 2 ? { srcFactor: 'one', dstFactor: 'one' } : { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' };
    const colors = Array.from({ length: targets }, () => ({ format: this.format(w[p++]), ...(blend && { blend: { color: mix, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }) }));
    const buffers = Array.from({ length: slots }, () => {
      const [arrayStride, perInstance, count] = [w[p++], w[p++], w[p++]];
      const attributes = Array.from({ length: count }, () => ({ shaderLocation: w[p++], offset: w[p++], format: SHAPES[w[p++]] ?? bad('there is no such vertex shape') }));
      return { arrayStride, stepMode: perInstance ? 'instance' : 'vertex', attributes };
    });
    if (p !== w.length) bad('it is cut off');
    const module = overrideModule ?? this.get(shader, 'shader').module;
    return {
      layout: this.device.createPipelineLayout({ bindGroupLayouts }),
      vertex: { module, entryPoint: 'vs', buffers },
      primitive: { topology: 'triangle-list', frontFace: clockwise ? 'cw' : 'ccw', cullMode: cull ? 'back' : 'none' },
      ...(depthOn && { depthStencil: { format: 'depth32float', depthWriteEnabled: !!depthWrite, depthCompare: COMPARE[compare] ?? bad(`there is no comparison ${compare}`), depthBias: bias | 0, depthBiasSlopeScale: Math.sign(bias | 0) * 2 } }),
      ...(fragment && { fragment: { module, entryPoint: 'fs', targets: colors } }),
    };
  }
  /** When the card is done with everything and the shader compiler has said all it has to say. */
  async done() {
    try {
      await Promise.all(this.looking.splice(0));
      await this.device.queue.onSubmittedWorkDone();
    } catch (e) { throw Object.assign(new Error(`the browser's graphics process stopped: ${e.message}`), { kind: 'card', fix: 'Run: orc doctor. If it passes, a shader or a very big buffer of the game brings the process down.' }); }
  }
}
