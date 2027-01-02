# Gives the built cast moving faces: jaw, eyelids and brows, taken from the Rocketbox face rig.
#   python3 tests/hyperion/art/faces.py <cache dir> [names...]      (after roster.py)
# Adds three bones after the shared 26 and moves part of each face vertex's head weight onto them.
import sys, os, re, json
import numpy as np
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack, load, GAME
from rig import conv, B, NB

HERE = os.path.dirname(os.path.abspath(__file__))
JAW, LIDS, BROWS = NB, NB + 1, NB + 2
COVERED = {'knight', 'ouster', 'trooper'}


def heads():
    """name -> (body avatar, head avatar), read from roster.py"""
    src = open(os.path.join(HERE, 'roster.py')).read(); out = {}
    for name, body in re.findall(r'@who\ndef (\w+)\(\):\n(.*?)(?=\n@who|\nHERO)', src, re.S):
        a = re.findall(r"'(\w+)'", re.search(r'F\((.*?)\)', body)[1]); out[name] = (a[0], a[-1])
    return out


def raw(cache, name):
    d = np.load(f'{cache}/raw/{name}.npz'); m = json.loads(str(d['meta']))
    return conv(d['P'].astype(float)), d['W'].astype(np.float32), conv(d['J']), dict(m, M=d['M'])


def face(cache, name):
    P, W, J, m = raw(cache, name); bones, par = m['bones'], m['par']; ix = {b.replace('Bip01 ', ''): i for i, b in enumerate(bones)}
    W = W / (W.sum(1, keepdims=True) + 1e-9)
    def under(i, root):
        while i >= 0:
            if i == root: return True
            i = par[i]
        return False
    k = np.zeros((len(bones), 3), np.float32)
    for n, i in ix.items():
        if under(i, ix['MJaw']): k[i, 0] = 1
        elif 'MouthCorner' in n: k[i, 0] = .5
        elif 'Masseter' in n: k[i, 0] = .4
        elif 'EyeBlinkTop' in n: k[i, 1] = 1
        elif 'Eyebrow' in n: k[i, 2] = 1
    F = W @ k
    F[:, 1] = np.clip(F[:, 1] / max(F[:, 1].max(), .1), 0, 1)
    F[:, 2] = np.clip(F[:, 2] / max(F[:, 2].max(), .1), 0, 1)
    keep = np.repeat(np.array(['head' in x['name'].lower() or 'opacity' in x['name'].lower() for x in m['mats']])[m['M']], 3)
    return P[keep], F[keep], J[ix['MJaw']], J[ix['Head']]


def undelta(buf, r, ch):
    a = np.frombuffer(buf, '<i2', r[1] // 2, r[0]).reshape(ch, -1).astype(np.int32)
    return ((np.cumsum(a, 1) + 32768) % 65536 - 32768).T


def patch(cache, name, body, head):
    path = f'{GAME}/assets/cast/{name}.bin'; meta, buf = load(path)
    if 'jaw' in meta or name in COVERED: return
    P, F, jaw, hj = face(cache, head)
    if body != head:
        _, _, J, m = raw(cache, body); off = J[m['bones'].index('Bip01 Head')] - hj; P = P + off; jaw = jaw + off
    n = meta['n']
    get = lambda k, ch: np.frombuffer(buf, 'u1', meta[k][1], meta[k][0]).reshape(ch, n).T.astype(int)
    pos = undelta(buf, meta['p'], 3) / 32767 * meta['sc']
    uv = (undelta(buf, meta['uv'], 2) % 65536) * 8 / 65535
    j, w = get('j', 4), get('w', 4)
    # only the head and hair corners of the atlas move
    skin = (uv[:, 0] <= .75) & (uv[:, 1] <= 1 / 3 + .001) & ((uv[:, 0] <= .5) | (uv[:, 1] >= 1 / 6 - .001))
    dist, near = cKDTree(P).query(pos)
    moved = 0
    for v in np.where(skin & (dist < .002))[0]:
        slot = [s for s in range(4) if j[v, s] == B['head'] and w[v, s] > 0]
        if not slot: continue
        s = slot[0]; f = F[near[v]]; c = int(f.argmax()); share = int(round(w[v, s] * min(1, f[c]) / 5)) * 5
        if share < 10: continue
        free = [t for t in range(4) if w[v, t] == 0]
        if share >= w[v, s] - 5: j[v, s] = JAW + c
        elif free: j[v, free[0]] = JAW + c; w[v, free[0]] = share; w[v, s] -= share
        else: continue
        moved += 1
    pk = Pack(); out = dict(meta)
    for k, r in meta.items():
        if isinstance(r, list) and len(r) == 2 and k in ('p', 'nr', 'rm', 'uv', 'j', 'w', 'i'):
            out[k] = pk.add(j.T.astype('u1') if k == 'j' else w.T.astype('u1') if k == 'w' else np.frombuffer(buf, 'u1', r[1], r[0]))
    out['jaw'] = np.round(jaw, 4).tolist()
    pk.save(path, out); print(name, moved, 'moving vertices')


if __name__ == '__main__':
    H = heads()
    for n in sys.argv[2:] or H: patch(sys.argv[1], n, *H[n])
