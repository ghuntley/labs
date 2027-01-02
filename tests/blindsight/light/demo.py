"""A small test set for the baker: the interrogation cell rebuilt with every kind of piece and light.
  python tests/blindsight/light/demo.py [out.bin]      then bake it and open the game with ?lightdemo=<path under assets>
"""
import os, sys, math, glob
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import scene as SC
from scene import bsgeo, OUT, srgb2lin


def box(w, h, d, at=(0, 0, 0), mat='plain', inside=False, tile=2.0, col=None):
    H = np.array([w, h, d]) / 2; P, N, UV, I = [], [], [], []
    for k in range(3):
        for s in (-1, 1):
            u, v = (k + 1) % 3, (k + 2) % 3; o = len(P)
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = np.zeros(3); n = np.zeros(3); p[k] = s * H[k]; p[u] = a * H[u]; p[v] = b * H[v]; n[k] = -s if inside else s
                P.append(p + at); N.append(n); UV.append([p[u] / tile, p[v] / tile])
            I += [[o, o + 1, o + 2], [o, o + 2, o + 3]] if (s > 0) != inside else [[o, o + 2, o + 1], [o, o + 3, o + 2]]
    c = None if col is None else np.tile([*col, 1.0], (len(P), 1))
    return bsgeo.Mesh(P, I, mat, nrm=N, uv=UV, col=c)


def ball(r, at=(0, 0, 0), mat='plain', n=24):
    P = [[math.sin(t) * math.cos(f), math.cos(t), math.sin(t) * math.sin(f)] for t in np.linspace(0.01, math.pi - 0.01, n // 2 + 1) for f in np.linspace(0, 2 * math.pi, n + 1)]
    I = []
    for i in range(n // 2):
        for j in range(n):
            a = i * (n + 1) + j; b = a + n + 1; I += [[a, a + 1, b], [a + 1, b + 1, b]]
    P = np.array(P); return bsgeo.Mesh(P * r + at, I, mat, nrm=P)


_kit = {}
def kit(name):
    if not _kit:
        for f in glob.glob(os.path.join(OUT, 'kit/*.bin')):
            h, v = bsgeo.load(f)
            for n, m in h['models'].items(): _kit[n] = (m, v)
    m, v = _kit[name]; pos, nrm, uv, col, tri = v['pos'].reshape(-1, 3), v['nrm'].reshape(-1, 3) / 127, v['uv'].reshape(-1, 2), v['col'].reshape(-1, 4), v['tri']
    out = []
    for mn, s, c in m['g']:
        u, inv = np.unique(tri[s:s + c], return_inverse=True)
        out.append(bsgeo.Mesh(pos[u], inv.reshape(-1, 3), mn, nrm=nrm[u], uv=uv[u] / (32000 if mn.startswith('scan') else 128), col=np.c_[srgb2lin(col[u, :3] / 255), col[u, 3:] / 255]))
    return bsgeo.merge(out)


def build(path):
    L = bsgeo.layout('cell.default'); S = bsgeo.Scene('cell', bounds=[-2.4, 0, -2.65, 2.4, 3, 2.65])
    S.material('wall', color='#8a8478', roughness=0.8)
    S.material('floor', color='#3a3836', roughness=0.25)
    S.material('chrome', color='#c8c8c8', roughness=0.12, metalness=1)
    S.material('red', color='#a02818', roughness=0.5)
    S.material('bulb', kind='emissive', emissive='#ffd8a0', emissiveIntensity=6, bake=0)
    S.material('strip', kind='emissive', emissive='#40c0ff', emissiveIntensity=4)
    S.add(box(4.8, 3, 5.3, (0, 1.5, 0), 'wall', inside=True))
    S.add(box(4.8, 0.02, 5.3, (0, 0.0, 0), 'floor'))
    S.material('stone', family='pbr', map='tex/brick.webp', heightMap='tex/brick_h.webp', depth=0.03, mean=0.57, roughness=0.8, mask=True, wear=1.0)
    S.material('conc', family='pbr', map='tex/concrete.webp', antiTile=True, macro=1.0, roughness=0.7, uvScale=1.5)
    st = box(0.3, 1.6, 1.6, (2.2, 0.8, -1.2), 'stone', tile=1.0); st.a['mask'] = np.c_[np.full(len(st.pos), 0.2), np.full(len(st.pos), 0.4), (st.pos[:, 1] < 0.1) * 1.0, np.ones(len(st.pos))]; S.add(st)
    S.add(box(2.0, 2.6, 0.05, (-1.0, 1.4, -2.62), 'conc'))
    S.add(box(0.5, 1.2, 1.0, (-2.1, 0.6, -1.8), 'red'))
    S.add(box(0.03, 0.06, 2.0, (-2.37, 2.2, 0.8), 'strip'))
    S.add(ball(0.08, (0, 2.25, 0), 'bulb'))
    S.add(ball(0.25, (1.7, 0.25, -1.6), 'chrome'))
    for it in L['items']:
        if 'prim' not in it and it['m'] != 'cagelamp': S.add(kit(it['m']), it['m'], M=bsgeo.matrix((it['x'], it['y'], it['z']), it['ry']))
    S.instance(box(0.2, 0.3, 0.2, (0, 0.15, 0), 'red'), 'crate', [bsgeo.matrix((x, 0, 2.2), x) for x in (-1.8, -1.4, 1.5)])
    S.light('spot', (0, 2.2, 0), '#ffd8a0', 30, dir=(0, -1, 0), angle=0.9, penumbra=0.5, range=8, radius=0.06, id='key', volumetric=1)
    S.light('area', (1.2, 2.9, 1.5), '#8090c0', 8, dir=(0, -1, 0), size=(1.2, 0.4), id='fill')
    S.light('tube', (2.2, 0.4, -2.4), '#ff6030', 2, to=(2.2, 0.4, -0.4), group='warn', pulse=True)
    S.probe((0.3, 1.5, 0.6), [-2.4, 0, -2.65, 2.4, 3, 2.65])
    S.variant('alarm', lightScale=0.4, set={'key': {'color': [1, 0.2, 0.1]}})
    S.variant('same', look={'exp': 1.2})
    S.d['bake'] = {'exposure': 1.6, 'cams': [[[0, 1.5, 2.2], [0, 1.0, -1]], [[-1.8, 1.6, -2], [1, 0.8, 1]]]}
    return S.save(path)


if __name__ == '__main__': build(sys.argv[1] if len(sys.argv) > 1 else '/tmp/bs/work/demo/cell.bin')
