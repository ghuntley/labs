# Shared asset container: deflate('NMR1' + u32 length + JSON header + buffers).
import json, struct, zlib, os
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../games/electric-sheep-fps/assets'))

class Pack:
    def __init__(self): self.buf = bytearray()
    def add(self, a):
        a = np.ascontiguousarray(a)
        while len(self.buf) % 4: self.buf.append(0)
        o = len(self.buf); self.buf += a.tobytes()
        return [o, int(a.size)]
    def save(self, path, meta):
        h = json.dumps(meta, separators=(',', ':')).encode()
        while len(h) % 4: h += b' '
        data = b'NMR1' + struct.pack('<I', len(h)) + h + bytes(self.buf)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, 'wb').write(zlib.compress(data, 9))
        return os.path.getsize(path)

def load(path):
    b = zlib.decompress(open(path, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]
    return json.loads(b[8:8 + n]), b[8 + n:]

def arr(buf, r, t): return np.frombuffer(buf, dtype=t, count=r[1], offset=r[0])
