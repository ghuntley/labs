# Shared binary container: b'ESB1' + u32 json length + json + 4-aligned blobs, gzipped.
import gzip, json, struct
import numpy as np

class Pack:
    def __init__(self, **meta):
        self.meta = meta; self.meta['bufs'] = {}; self.blob = bytearray()
    def add(self, name, arr, dtype):
        a = np.ascontiguousarray(arr, dtype=dtype)
        while len(self.blob) % 4: self.blob.append(0)
        self.meta['bufs'][name] = [len(self.blob), a.size, np.dtype(dtype).str[1:]]
        self.blob += a.tobytes()
    def save(self, path):
        j = json.dumps(self.meta, separators=(',', ':')).encode()
        while len(j) % 4: j += b' '
        raw = b'ESB1' + struct.pack('<I', len(j)) + j + bytes(self.blob)
        with open(path, 'wb') as f: f.write(gzip.compress(raw, 9, mtime=0))
        return len(raw)
