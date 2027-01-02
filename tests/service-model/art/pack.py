"""Packed asset container: magic, JSON header, 4-aligned blobs, zlib."""
import json, struct, zlib, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/service-model'))
ASSETS = os.path.join(GAME, 'assets')
WORK = os.environ.get('ART_WORK', '/tmp/sm-art')
os.makedirs(WORK, exist_ok=True)

class Pack:
    def __init__(self): self.buf = bytearray()
    def add(self, a, dtype=None):
        a = np.ascontiguousarray(a, dtype=dtype) if dtype else np.ascontiguousarray(a)
        while len(self.buf) % 4: self.buf.append(0)
        o = len(self.buf); self.buf += a.tobytes()
        return [o, int(a.size)]
    def write(self, path, meta, magic=b'TLD1'):
        h = json.dumps(meta, separators=(',', ':')).encode()
        while len(h) % 4: h += b' '
        os.makedirs(os.path.dirname(path), exist_ok=True)
        data = zlib.compress(magic + struct.pack('<I', len(h)) + h + bytes(self.buf), 9)
        open(path, 'wb').write(data)
        return len(data)

def read(path):
    b = zlib.decompress(open(path, 'rb').read())
    n = struct.unpack('<I', b[4:8])[0]
    return json.loads(b[8:8 + n]), b[8 + n:]

def arr(buf, r, dt): return np.frombuffer(buf, dt, r[1], r[0])
