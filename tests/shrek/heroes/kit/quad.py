"""Four-legged skeletons and skinning shared by Donkey, horses, Dragon and critters.
Bones: hips > spine1.. > chest > neck1.. > head; hips > tail1..; legs f1..f4 (front) and b1..b4 (back) + L/R."""
import math, numpy as np
from sdf import *
from geo import *


class Quad:
    def __init__(self, spine, neck, head, tail, front, back, jaw=None):
        """spine: points from hips to chest. neck: points from chest end to the head joint (excluding first).
        front/back: left leg joints [top, elbow/stifle, wrist/hock, fetlock, toe]."""
        self.spine, self.neck, self.head, self.tail = A(spine), A(neck), A(head), A(tail) if len(tail) else np.zeros((0, 3))
        self.front, self.back = A(front), A(back)

    def rig(self, M):
        n = len(self.spine)
        self.sn = ['hips'] + [f'spine{i}' for i in range(1, n - 1)] + ['chest']
        par = None
        for nm, p in zip(self.sn, self.spine): M.bone(nm, p, par); par = nm
        self.nn = []
        for i, p in enumerate(self.neck):
            nm = f'neck{i + 1}'; M.bone(nm, p, par); par = nm; self.nn.append(nm)
        M.bone('head', self.head, par)
        self.tn = []
        par = 'hips'
        for i, p in enumerate(self.tail[:-1]):
            nm = f'tail{i + 1}'; M.bone(nm, p, par); par = nm; self.tn.append(nm)
        for pre, pts, par in (('f', self.front, 'chest'), ('b', self.back, 'hips')):
            for S, k in (('L', 1), ('R', -1)):
                pp = par
                for i in range(4):
                    nm = f'{pre}{i + 1}{S}'; M.bone(nm, pts[i] * [k, 1, 1], pp); pp = nm
        M.meta['quad'] = dict(spine=self.sn, neck=self.nn, tail=self.tn, tailTip=(self.tail[-1] - self.tail[-2]) if len(self.tail) > 1 else [0, 0, 0],
                              toeF=self.front[4] - self.front[3], toeB=self.back[4] - self.back[3])
        return M

    def axis(self):
        """Bone names and joint path along tail tip .. head."""
        names = self.tn[::-1] + self.sn + self.nn + ['head']
        return names

    def weigh(self, m, sc, soft=0.04, it=6, head_dir=(0, 0, 1), head_len=0.3, legblend=1.0):
        """sc tags: 'body', 'neck', 'head', 'tail', 'fL','fR','bL','bR'."""
        V = m.v; R = sc.weights(V, soft); T = {t: R[:, i] for i, t in enumerate(sc.tags)}
        z = np.zeros(len(V)); g = lambda t: T.get(t, z)
        W = {}
        def add(n, w): W[n] = W.get(n, 0) + w
        # axial chain from tail tip to head
        hd = unit(head_dir)
        pts = list(self.tail[::-1]) + list(self.spine) + list(self.neck) + [self.head, self.head + hd * head_len]
        names = self.tn[::-1] + (['hips'] if len(self.tn) else []) + self.sn + self.nn + ['head']
        pts = np.array(pts)
        tmp = Mesh(V, m.f); chain_w(tmp, names, pts)
        axial = g('body') + g('neck') + g('tail') + sum((v for t, v in T.items() if t not in ('body', 'neck', 'tail', 'head', 'fL', 'fR', 'bL', 'bR')), z)
        for n, w in tmp.w.items(): add(n, w * axial)
        add('head', g('head'))
        for pre, P in (('f', self.front), ('b', self.back)):
            for S, k in (('L', 1), ('R', -1)):
                lw = g(pre + S)
                if not np.any(lw): continue
                Q = P * [k, 1, 1]
                # parameter by closest segment, sharper joints than the default blend
                seg = np.linalg.norm(np.diff(Q, axis=0), axis=1); acc = np.concatenate([[0], np.cumsum(seg)])
                best = np.full(len(V), 1e9); s = np.zeros(len(V))
                for i in range(4):
                    d = Q[i + 1] - Q[i]; t = ((V - Q[i]) @ d) / seg[i] ** 2; tc = np.clip(t, -0.5 if i == 0 else 0, 1.3 if i == 3 else 1)
                    dist = np.linalg.norm(V - (Q[i] + np.clip(t, 0, 1)[:, None] * d), axis=1); u = dist < best
                    best[u] = dist[u]; s[u] = (acc[i] + tc * seg[i])[u]
                cuts = [sstep(acc[i] - e, acc[i] + e, s) for i, e in ((1, seg[1] * 0.22), (2, seg[2] * 0.18), (3, seg[3] * 0.35))]
                parts = [1 - cuts[0], cuts[0] * (1 - cuts[1]), cuts[1] * (1 - cuts[2]), cuts[2]]
                top = sstep(-seg[0] * 0.1, seg[0] * 0.45 * legblend, s)
                add('chest' if pre == 'f' else 'hips', lw * (1 - top))
                for i in range(4): add(f'{pre}{i + 1}{S}', lw * parts[i] * top)
        keys = [n for n in W if np.max(W[n]) > 1e-4]
        Mx = np.stack([W[n] for n in keys], 1); Mx /= np.maximum(Mx.sum(1, keepdims=True), 1e-9)
        if it: Mx = smooth(Mx, m.adj(), it, 0.5)
        m.w = {n: Mx[:, i] for i, n in enumerate(keys)}
        return m
