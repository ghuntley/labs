"""Pack bodies and Blender garments into cast.bin. usage: cast_pack.py CASTDIR OUTDIR"""
import sys, json, struct, zlib, glob, os
import numpy as np
from cast_src import BODIES, body

W, OUT = sys.argv[1:]
blobs, off = [], 0
def put(a):
    global off
    b = a.tobytes(); r = [off, a.size]; pad = (-len(b)) % 4; blobs.append(b + b'\0' * pad); off += len(b) + pad; return r

meta = {'b': {}, 'g': {}}
for k, s in BODIES.items():
    m, v, idx, pos, nrm = body(s); r = m['r']
    hi, lo = idx[:r[0] + r[1]], idx[r[0] + r[1]:r[0] + r[1] + r[2] + r[3]]
    meta['b'][k] = dict(J=m['J'], f=m['f'], sc=m['sc'], n=m['n'], v=put(v.ravel()), i=put(np.concatenate([hi, lo])), r=[len(hi), len(lo)])

for p in sorted(glob.glob(f'{W}/g_*.npz')):
    name = os.path.basename(p)[2:-4]; d = np.load(p); keep = json.loads(str(d['keep']))
    P = d['pos']; N = len(P); o = np.zeros((N, 28), np.uint8)
    o[:, :6] = np.round(P / 2 * 32767).astype(np.int16).view(np.uint8).reshape(N, 6)
    o[:, 8:11] = np.round(d['nrm'] * 127).astype(np.int8).view(np.uint8)
    o[:, 12:16] = np.round(np.clip(d['uv'], 0, 1) * 65535).astype(np.uint16).view(np.uint8).reshape(N, 4)
    o[:, 16:20] = d['si']; o[:, 20:24] = np.round(d['sw'] * 255); o[:, 24:28] = np.round(d['col'] * 255)
    meta['g'][name] = dict(sc=2, n=N, v=put(o.ravel()), i=put(d['idx'].astype(np.uint16).ravel()), r=[d['idx'].size, 0],
                           keep=list(keep))
js = json.dumps(meta, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
z = zlib.compress(b'TOS1' + struct.pack('<I', len(js)) + js + b''.join(blobs), 9); open(f'{OUT}/cast.bin', 'wb').write(z); print('cast.bin', len(z) // 1024, 'KiB')
