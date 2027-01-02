# Builds assets/anim.bin: the base clip library (Quaternius UAL and CMU, as retargeted for
# games/inception) plus Rocketbox motion capture retargeted onto the same rig.
#   python3 anim.py
import os, sys
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
from clips import CLIPS

BASE = os.path.join(REPO, 'games/inception/assets/anim.bin')

def split(M):
    R = M[..., :3, :3] / np.linalg.norm(M[..., :3, :3], axis=-2, keepdims=True)
    return C3 @ R @ C3.T, conv(M[..., :3, 3])

def bind(name):
    d = np.load(f'{WORK}/raw/{name}.npz'); meta = json.loads(str(d['meta']))
    R, P = split(d['M']); idx = {b: i for i, b in enumerate(meta['bones'])}
    S, T, J = tpose(lambda n: P[idx[n]])
    Rb = R[[idx[src_name(b)] for b in BONES[:NT]]]
    return np.einsum('bji,bjk->bik', Rb, np.einsum('bji->bij', T)), J   # Rb^T T^T

def fk(W, h, J):
    P = np.zeros(W.shape[:2] + (3,)); P[:, 0] = h
    for i in range(1, NT): p = PAR[i]; P[:, i] = P[:, p] + W[:, p] @ (J[i] - J[p])
    return P

def to_world(q):
    L = Rot.from_quat(q.reshape(-1, 4)).as_matrix().reshape(len(q), NT, 3, 3); W = L.copy()
    for i in range(1, NT): W[:, i] = W[:, PAR[i]] @ L[:, i]
    return W
def to_local(W):
    L = W.copy()
    for i in range(1, NT): L[:, i] = np.einsum('fji,fjk->fik', W[:, PAR[i]], W[:, i])
    q = Rot.from_matrix(L.reshape(-1, 3, 3)).as_quat().reshape(len(L), NT, 4)
    for i in range(1, len(q)): q[i][(q[i] * q[i - 1]).sum(-1) < 0] *= -1
    return q
def nlerp(a, b, w):
    b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b); return norm(a * (1 - w) + b * w)

def loop(q, h, k):
    """Fold the tail into the head so that the clip repeats cleanly."""
    n = len(q) - k; w = sstep(0, 1, np.arange(k) / k)
    q2, h2 = q[:n].copy(), h[:n].copy()
    q2[:k] = nlerp(q[n:], q[:k], w[:, None, None]); h2[:k] = h[n:] * (1 - w[:, None]) + h[:k] * w[:, None]
    for i in range(1, n): q2[i][(q2[i] * q2[i - 1]).sum(-1) < 0] *= -1
    return np.concatenate([q2, q2[:1]]), np.concatenate([h2, h2[:1]])

def stride_phase(P):
    """Frame at which the left foot is furthest ahead of the right."""
    return int(np.argmax(P[:-1, 20, 2] - P[:-1, 24, 2]))

def calm_head(W, k):
    """Pull the head back toward facing forward; the game aims it at whoever is speaking."""
    f = W[:, 5] @ np.array([0, 0, 1.])
    yaw = np.arctan2(f[:, 0], f[:, 2]); pitch = np.arcsin(np.clip(f[:, 1], -1, 1))
    for i in range(len(W)):
        side = norm(np.cross(f[i], [0, 1, 0]))
        fix = axis_rot([0, 1, 0], -yaw[i] * k) @ axis_rot(side, -pitch[i] * k * 0.6)
        half = axis_rot([0, 1, 0], -yaw[i] * k * 0.5) @ axis_rot(side, -pitch[i] * k * 0.3)
        W[i, 4] = half @ W[i, 4]; W[i, 5] = fix @ W[i, 5]
    return W

def main():
    old, d = load(BASE)
    OQ = arr(d, old['q'], '<i2').reshape(-1, NT, 4) / 32767.; OH = arr(d, old['h'], '<i2').reshape(-1, 3) / 32767. * 4
    Q, H, out = [], [], {}; count = [0]
    def add(name, q, hp, **meta):
        q = q.copy()
        for i in range(1, len(q)): q[i][(q[i] * q[i - 1]).sum(-1) < 0] *= -1
        out[name] = {'o': count[0], 'n': len(q), **meta}; count[0] += len(q); Q.append(q); H.append(hp)
    for k, c in old['clips'].items():
        c = dict(c); o, m = c.pop('o'), c.pop('n'); add(k, OQ[o:o + m], OH[o:o + m], **c)
    binds = {'m': bind('Male_Adult_12'), 'f': bind('Female_Adult_07')}
    def base(k): c = old['clips'][k]; return OQ[c['o']:c['o'] + c['n']], OH[c['o']:c['o'] + c['n']]
    phase = {}
    for g, k in (('m', 'walk'), ('f', 'walkF')):
        q, h = base(k); phase[g] = stride_phase(fk(to_world(q), h, binds[g][1])) / (len(q) - 1)
    sq, sh = base('sit'); SP = fk(to_world(sq), sh, binds['m'][1])[0]
    print('base sit hips', SP[0].round(2), 'feet', SP[[20, 24]].mean(0).round(2), 'knee', SP[19].round(2))

    for name, c in CLIPS.items():
        src = c['src']; z = np.load(f'{WORK}/mocap/{src}.npz'); fps = float(z['fps'])
        K, J = binds[src[0]]
        R, P = split(z['M'].astype(float)); W = R @ K; leg = J[0, 1]
        h = P[:, 0] / leg; h[:, 2] -= J[0, 2] / leg
        meta = {'l': 1}
        if 'walk' in src:
            dist = np.linalg.norm(h[-1, [0, 2]] - h[0, [0, 2]]); dur = (len(h) - 1) / fps
            t = np.linspace(0, 1, len(h))[:, None]
            h[:, [0, 2]] -= h[0, [0, 2]] + t * (h[-1, [0, 2]] - h[0, [0, 2]])
            h[:, [0, 2]] -= h[:, [0, 2]].mean(0)
            meta['v'] = round(float(dist / dur), 3)
            n = len(h) - 1; s0 = (stride_phase(fk(W, h, J)) - round(phase[src[0]] * n)) % n
            W = np.roll(W[:n], -s0, 0); h = np.roll(h[:n], -s0, 0); W = np.concatenate([W, W[:1]]); h = np.concatenate([h, h[:1]])
            q = to_local(W)
        else:
            f = (W[:, 0] @ np.array([0, 0, 1.])).mean(0); yaw = axis_rot([0, 1, 0], -np.arctan2(f[0], f[2]))
            W = yaw @ W; h[:, [0, 2]] -= h[:, [0, 2]].mean(0); h = h @ yaw.T
            m = min(len(h), int(fps * c.get('len', 10))); s0 = 0
            if name.startswith(('say', 'laugh', 'fidget', 'drink', 'cheer')) and len(h) > m:
                # keep the liveliest stretch
                act = np.r_[0, np.linalg.norm(np.diff(P[:, [9, 15]], axis=0), axis=2).sum(1)] + np.maximum(P[:, [9, 15], 1].max(1) - P[:, 0, 1], 0) * .05
                cs = np.r_[0, np.cumsum(act)]; s0 = int(np.argmax(cs[m:] - cs[:-m]))
            W, h = W[s0:s0 + m].copy(), h[s0:s0 + m].copy()
            if not name.startswith(('look', 'fidget', 'dance', 'cheer', 'toil', 'bench', 'drunk')): W = calm_head(W, c.get('calm', 0.6))
            if c.get('sit'):
                F = fk(W, h, J).mean(0)
                # line the seated body up with the base clip the seats were placed for
                h[:, 2] += (SP[0, 2] - F[0, 2]) * 0.5 + (SP[[20, 24], 2].mean() - F[[20, 24], 2].mean()) * 0.5
                h[:, 1] += np.clip(SP[0, 1] - F[0, 1], -0.03, 0.03)
            q = to_local(W)
            if m > 40: q, h = loop(q, h, int(fps * 0.8))
            else: meta['l'] = 0
        add(name, q, h, d=round((len(q) - 1) / fps, 4), **meta)
        print(name, len(q), h[0].round(2), meta)
    pk = Pack()
    q = (np.concatenate(Q) * 32767).round().astype('<i2'); h = (np.concatenate(H) / 4 * 32767).round().astype('<i2')
    # delta-coded along time, channel by channel
    meta = {'bones': BONES[:NT], 'par': PAR[:NT], 'rig': BONES, 'rigPar': PAR, 'dq': pk.add(delta(q.reshape(len(q), -1))), 'dh': pk.add(delta(h)), 'clips': out}
    print(count[0], 'frames', pk.save(f'{ASSETS}/anim.bin', meta) // 1024, 'K')

if __name__ == '__main__': main()
