# Shared container: zlib('LHD1', u32 json length, json, blobs). Offsets are [byte offset, byte length].
import zlib, struct, json, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/left-hand-of-darkness'))


class Pack:
    def __init__(self): self.buf = bytearray()

    def add(self, a, dtype=None):
        a = np.ascontiguousarray(a, dtype=dtype)
        while len(self.buf) % 4: self.buf.append(0)
        o = len(self.buf); self.buf += a.tobytes()
        return [o, a.nbytes]

    def save(self, path, meta):
        j = json.dumps(meta, separators=(',', ':')).encode()
        j += b' ' * (-len(j) % 4)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, 'wb').write(zlib.compress(b'LHD1' + struct.pack('<I', len(j)) + j + bytes(self.buf), 9))


def load(path):
    b = zlib.decompress(open(path, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]
    return json.loads(b[8:8 + n]), b[8 + n:]
