"""Packed binary assets: zlib(b'RPO1' + u32 + JSON header + aligned arrays)."""
import json, struct, zlib, os
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
OUT = os.path.join(ROOT, 'games/ready-player-one/assets')

def read(path):
    b = zlib.decompress(open(path, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]
    m = json.loads(b[8:8 + n]); off = 8 + n
    def arr(r, t): return np.frombuffer(b, dtype=t, count=r[1], offset=off + r[0]).copy()
    return m, arr

class Pack:
    def __init__(self): self.buf = bytearray(); self.meta = {}
    def add(self, a, t):
        a = np.ascontiguousarray(a, dtype=t).ravel()
        while len(self.buf) % 4: self.buf.append(0)
        r = [len(self.buf), int(a.size)]; self.buf += a.tobytes(); return r
    def save(self, name):
        h = json.dumps(self.meta, separators=(',', ':')).encode()
        while len(h) % 4: h += b' '
        p = os.path.join(OUT, name); os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, 'wb').write(zlib.compress(b'RPO1' + struct.pack('<I', len(h)) + h + bytes(self.buf), 9))
        print(name, os.path.getsize(p))
