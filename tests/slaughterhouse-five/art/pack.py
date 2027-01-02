"""Tiny binary container read by js/gfx/assets.js: u32 header length, JSON header, 4-aligned blobs."""
import json, struct, gzip, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(HERE, '../../../games/slaughterhouse-five'))
ASSETS = GAME + '/assets'
TYPES = {'float32': 'f32', 'int16': 'i16', 'uint16': 'u16', 'int8': 'i8', 'uint8': 'u8', 'uint32': 'u32'}


class Pack:
    def __init__(self): self.blob = bytearray(); self.head = {}

    def add(self, a, dt):
        a = np.ascontiguousarray(np.asarray(a).astype(dt))
        while len(self.blob) % 4: self.blob.append(0)
        o = len(self.blob); self.blob += a.astype(a.dtype.newbyteorder('<')).tobytes()
        return [o, a.size, TYPES[dt]]

    def write(self, name):
        h = json.dumps(self.head, separators=(',', ':')).encode()
        h += b' ' * (-len(h) % 4)
        raw = struct.pack('<I', len(h)) + h + bytes(self.blob)
        open(f'{ASSETS}/{name}.bin', 'wb').write(gzip.compress(raw, 9, mtime=0))
        print(name, len(raw) // 1024, '->', os.path.getsize(f'{ASSETS}/{name}.bin') // 1024, 'KB')


def q16(p):
    lo, hi = p.min(0), p.max(0); ext = np.maximum(hi - lo, 1e-6)
    return np.round((p - lo) / ext * 65535), [round(float(v), 5) for v in (*lo, *ext)]
