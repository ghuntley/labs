// Voices are Ogg Opus. Browsers that cannot decode it get a WebAssembly decoder.

/** Splits a mono Ogg Opus stream into packets. Lengths are in 48 kHz samples. */
export function demux(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const packets = []; let parts = [], end = 0;
  for (let o = 0; o + 27 <= bytes.length;) {
    if (dv.getUint32(o) !== 0x4f676753) throw new Error('not ogg');
    end = dv.getUint32(o + 6, true);
    const n = bytes[o + 26]; let p = o + 27 + n;
    for (let i = 0; i < n; i++) {
      const len = bytes[o + 27 + i]; parts.push(bytes.subarray(p, p + len)); p += len;
      if (len < 255) {
        if (parts.length === 1) packets.push(parts[0]);
        else { const all = new Uint8Array(parts.reduce((s, x) => s + x.length, 0)); let k = 0; for (const x of parts) { all.set(x, k); k += x.length; } packets.push(all); }
        parts = [];
      }
    }
    o = p;
  }
  const head = packets[0];
  if (!head || String.fromCharCode(...head.subarray(0, 8)) !== 'OpusHead') throw new Error('not opus');
  const skip = head[10] | head[11] << 8;
  return { skip, length: Math.max(0, end - skip), packets: packets.slice(2) };
}

let dec = null, turn = Promise.resolve();
/** Decodes one clip to mono Float32 samples at 48 kHz. */
export function decodeOpus(bytes) {
  const run = async () => {
    const { skip, length, packets } = demux(bytes);
    if (!dec) { const { OpusDecoder } = await import('./vendor/opus-decoder.js'); dec = new OpusDecoder({ channels: 1, sampleRate: 48000 }); await dec.ready; }
    else await dec.reset();
    const { channelData, samplesDecoded } = dec.decodeFrames(packets);
    if (samplesDecoded <= skip) throw new Error('empty clip');
    return channelData[0].subarray(skip, skip + length);
  };
  const r = turn.then(run); turn = r.catch(() => {}); return r;
}
