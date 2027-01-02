"""Packed binary container read by games/tomb-of-annihilation/js/gfx/assets.js.
gzip( 'WIT1' | u32 header length | json header | padding | binary blobs )."""
import gzip, json, os, struct, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('TOA_OUT', os.path.normpath(os.path.join(HERE, '../../../games/tomb-of-annihilation/assets')))
WORK = os.environ.get('TOA_WORK', '/tmp/toa/work')
os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True)

TYPES = {'f4': 'f32', 'i2': 'i16', 'u2': 'u16', 'u1': 'u8', 'i1': 'i8', 'u4': 'u32'}


class Pack:
    def __init__(self, **meta):
        self.meta = meta; self.views = {}; self.blobs = []; self.off = 0

    def add(self, name, arr, dtype=None):
        a = np.ascontiguousarray(arr, dtype=dtype or arr.dtype)
        a = a.astype(a.dtype.newbyteorder('<'), copy=False)
        b = a.tobytes()
        self.views[name] = [TYPES[a.dtype.str[1:]], self.off, a.size]
        pad = (-len(b)) % 4
        self.blobs.append(b + b'\0' * pad); self.off += len(b) + pad

    def quant(self, name, arr, scale=None):
        a = np.asarray(arr, float)
        s = scale or max(np.abs(a).max(), 1e-6) / 32000
        self.add(name, np.round(a / s), 'i2'); self.meta.setdefault('scale', {})[name] = float(s)

    def nrm(self, name, n):
        self.add(name, np.round(np.clip(n, -1, 1) * 127), 'i1')

    def idx(self, name, t):
        t = np.asarray(t)
        self.add(name, t, 'u2' if t.size == 0 or t.max() < 65535 else 'u4')

    def save(self, name):
        path = name if os.path.isabs(name) else os.path.join(OUT, name)
        h = json.dumps({**self.meta, 'views': self.views}, separators=(',', ':')).encode()
        h += b' ' * ((-len(h)) % 4)
        raw = b'WIT1' + struct.pack('<I', len(h)) + h + b''.join(self.blobs)
        with open(path, 'wb') as f: f.write(gzip.compress(raw, 9, mtime=0))
        print(f'{os.path.basename(path)}: {len(raw)/1e6:.2f} MB raw, {os.path.getsize(path)/1e3:.0f} kB', flush=True)


def save_img(a, name, q=82, size=None, lossless=False):
    from PIL import Image
    if isinstance(a, Image.Image): im = a
    else: im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    if size: im = im.resize(size if isinstance(size, tuple) else (size, size), Image.LANCZOS)
    path = name if os.path.isabs(name) else os.path.join(OUT, name)
    if path.endswith('.webp'): im.save(path, quality=q, method=6, lossless=lossless, exact=True)
    else: im.save(path)
    return path


def args():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [] if 'blender' in sys.argv[0] else sys.argv[1:]
