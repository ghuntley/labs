"""Scanned CC0 props (Poly Haven) inside a build script. Every prop of one pack shares a single atlas
texture, so a whole set of them costs one draw call.

  import scans
  P = scans.Pack(k, 'scan_subway', 2048)
  P.add('bag', 'trashbag', tris=700, px=256)
  P.add('bin', 'metal_trash_can', tris=1500, px=512, pick='rust', drop='lid', h=0.9)
  P.build()
  P.put('bag', (x, y, z), yaw=1.2, s=1.1, tint='#c0c0c0')
  P.put('bag', ..., inst=True)          # as an instance; cheaper in the file, one more draw call per prop
  w, h, d = P.size('bin')

add() options: tris, px (atlas cell), pick/drop (regex on part names; `python3 scans_prep.py --list <id>` shows them),
  h | w | d | s (fit to a height, width or depth in metres, or scale), yaw/pitch/roll (turn the model itself),
  origin 'base' (centre of the footprint, default) | 'centre' | 'back' (centre of the back face, for wall fittings) | 'top' | 'keep',
  sat, con, tint, mean, gain (colour), rough, metal (multipliers), glass=True keeps transmissive parts.
"""
import os, sys, json, math, hashlib, subprocess
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Geo, T, R, S, xf, HERE, OUT, norm

CACHE = os.path.join(os.environ.get('PH_CACHE', '/tmp/ph/dl'), 'packs')
PREP = ('tris', 'px', 'pick', 'drop', 'sat', 'con', 'tint', 'mean', 'gain', 'rough', 'metal', 'glass', 'res')


class Pack:
    def __init__(self, k, name, size=2048, **o):
        self.k, self.name, self.W = k, name, size
        self.ex = o.pop('ex', {}); self.o = o; self.items = {}; self.geo = {}

    def add(self, key, pid, **o):
        self.items[key] = (pid, o); return key

    def build(self):
        os.makedirs(CACHE, exist_ok=True)
        job = dict(name=self.name, size=self.W, **self.o, items=[{'key': key, 'id': pid, **{q: v for q, v in o.items() if q in PREP}} for key, (pid, o) in self.items.items()])
        sig = hashlib.sha1((json.dumps(job, sort_keys=True) + open(os.path.join(HERE, 'scans_prep.py')).read()).encode()).hexdigest()[:12]
        job['out'] = os.path.join(CACHE, f'{self.name}_{sig}.npz')
        tex = os.path.join(OUT, 'tex', self.name + '_c.webp'); stamp = os.path.join(CACHE, self.name + '.sig')
        if not (os.path.exists(job['out']) and os.path.exists(tex) and os.path.exists(stamp) and open(stamp).read() == sig):
            jf = job['out'] + '.json'; json.dump(job, open(jf, 'w'))
            env = dict(os.environ); env.pop('PYTHONHOME', None)
            if 'PYTHONPATH' not in env and os.path.isdir('/tmp/py'): env['PYTHONPATH'] = '/tmp/py'
            subprocess.run([os.environ.get('PYTHON', 'python3'), os.path.join(HERE, 'scans_prep.py'), jf], check=True, env=env)
            open(stamp, 'w').write(sig)
        Z = np.load(job['out'])
        ex = dict(atlas=1, **self.ex)
        if Z['alpha'][0]: ex.update(alpha='test', double=1)
        self.mat = self.k.tex('_' + self.name, self.name, **ex)
        for key, (pid, o) in self.items.items():
            V, F = Z[key + '.v'].astype(float), Z[key + '.f'].astype(int)
            g = xf(Geo(V[:, :3], V[:, 3:6], V[:, 6:8], F), R(o.get('yaw', 0), o.get('pitch', 0), o.get('roll', 0)))
            lo, hi = g.v.min(0), g.v.max(0); e = hi - lo
            s = o['h'] / e[1] if 'h' in o else o['w'] / e[0] if 'w' in o else o['d'] / e[2] if 'd' in o else o.get('s', 1)
            c = (lo + hi) / 2; org = o.get('origin', 'base')
            p = {'base': (c[0], lo[1], c[2]), 'centre': c, 'back': (c[0], c[1], lo[2]), 'top': (c[0], hi[1], c[2]), 'keep': (0, 0, 0)}[org]
            self.geo[key] = xf(g, S(s) @ T(*(-np.array(p, float))))
        return self

    def size(self, key): return tuple(float(v) for v in np.ptp(self.geo[key].v, 0))

    def put(self, key, p, yaw=0, s=1, pitch=0, roll=0, tint=None, inst=False, m=None, **ex):
        m = m if m is not None else T(*p) @ R(yaw, pitch, roll) @ (S(*s) if hasattr(s, '__len__') else S(s))
        if inst:
            n = f'{self.name}_{key}'
            if n not in self.k.protos:
                with self.k.proto(n, **ex): self.k.add(self.mat, self.geo[key], world_uv=False, tint=tint)
            self.k.inst(n, m=m); return None
        return self.k.add(self.mat, self.geo[key], m, world_uv=False, tint=tint)

    def solid(self, key, p, yaw=0, s=1, mat='wood', shrink=0.9, **o):
        """A collider around a placed prop."""
        g = self.geo[key]; lo, hi = g.v.min(0) * s, g.v.max(0) * s; c = (lo + hi) / 2; e = (hi - lo) / 2 * (shrink, 1, shrink)
        with self.k.at(*p, yaw): self.k.solid(c[0] - e[0], lo[1], c[2] - e[2], c[0] + e[0], hi[1], c[2] + e[2], mat, **o)
