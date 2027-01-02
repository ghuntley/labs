# Packed binary assets: 'CRY1', u32 json length, json header, 4-aligned blobs, zlib.
import json, struct, zlib
import numpy as np

class Pack:
    def __init__(self, **meta):
        self.meta = meta; self.blobs = []; self.off = 0
    def add(self, key, arr):
        arr = np.ascontiguousarray(arr); b = arr.tobytes()
        self.meta[key] = [self.off, int(arr.size)]
        pad = (-len(b)) % 4
        self.blobs.append(b + b'\0' * pad); self.off += len(b) + pad
    def save(self, path):
        h = json.dumps(self.meta, separators=(',', ':')).encode()
        h += b' ' * ((-len(h)) % 4)
        with open(path, 'wb') as f:
            f.write(zlib.compress(b'CRY1' + struct.pack('<I', len(h)) + h + b''.join(self.blobs), 9))

def load(path):
    b = zlib.decompress(open(path, 'rb').read())
    n = struct.unpack('<I', b[4:8])[0]
    return json.loads(b[8:8 + n]), b[8 + n:]
