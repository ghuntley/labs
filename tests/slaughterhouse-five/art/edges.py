"""Finds the outer edges and the curvature of every Blender-built model, for js/gfx/materials.js.
Each corner of a triangle learns how far it lies from up to four convex edges around it. The shader reads
wear, rounded micro-bevels and silhouette clipping from those distances. Round parts carry their curvature instead."""
import numpy as np
from collections import defaultdict
from scipy.spatial import cKDTree

FAR = 60.0          # no edge in this direction
UNIT = 500.0        # stored in steps of two millimetres
# How the shader treats each surface class.
CLASS = {'matte': 0, 'paint': 1, 'gloss': 2, 'carpaint': 3, 'chrome': 4, 'steel': 5, 'iron': 5, 'brass': 6, 'gold': 6, 'rubber': 7,
         'wood': 8, 'plank': 9, 'cloth': 10, 'stone': 11, 'plaster': 12, 'brick': 13, 'glass': 14, 'skin': 15, 'leaf': 16, 'leather': 17,
         'glow': 18, 'ceramic': 19, 'snow': 20, 'copper': 21, 'hide': 22, 'roof': 23, 'ashlar': 13, 'rubble': 24, 'bark': 25, 'siding': 9,
         'window': 18, 'lit': 18, 'spots': 22, 'shade': 26, 'wax': 27}
DEEP = {13, 23, 24, 25, 9}            # classes whose relief is deep enough to cut a silhouette
ROUND = {24, 25, 11, 13}              # classes that may be cut along a curve
NONE = {18, 14, 15, 16, 26, 22, 20}
# flags in the last byte: bits 0-3 let the silhouette be cut at that edge
CURVE, BEVEL, SEAMS, LATHE = 16, 32, 64, 128


def analyse(V, N, C, I, G, ground=True, clip=True, seams=()):
    """V, N per vertex; C class per vertex; I triangles. Returns (source vertex per output vertex, new I, edge (n,4), aux (n,4))."""
    nv, nt = len(V), len(I)
    T = V[I]
    fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); area = np.linalg.norm(fn, axis=1)
    FN = fn / np.maximum(area, 1e-12)[:, None]; area = area / 2
    # keep face normals on the side the shading normals point to
    flip = (FN * N[I].mean(1)).sum(1) < 0; FN[flip] *= -1
    cen = T.mean(1); cls = C[I[:, 0]]; grp = G[I[:, 0]]
    ext = float(np.ptp(V, 0).max()) if nv else 1
    _, W = np.unique(np.round(V / max(ext * 2e-5, 2e-4)).astype(np.int64), axis=0, return_inverse=True); W = W.ravel()
    TW = W[I]
    emap = defaultdict(list)
    for t in range(nt):
        a, b, c = TW[t]
        for i, (p, q) in enumerate(((a, b), (b, c), (c, a))):
            if p != q: emap[(p, q) if p < q else (q, p)].append((t, i))

    # regions: faces joined across gentle folds
    parent = list(range(nt))
    def find(x):
        while parent[x] != x: parent[x] = parent[parent[x]]; x = parent[x]
        return x
    nb = [[-1, -1, -1] for _ in range(nt)]
    for lst in emap.values():
        if len(lst) < 2: continue
        for x in range(len(lst)):
            t, i = lst[x]
            best, bd = -1, -2
            for y in range(len(lst)):
                if y == x: continue
                o = lst[y][0]
                if grp[o] != grp[t]: continue
                d = float(FN[t] @ FN[o])
                if len(lst) > 2 and d < -0.9: continue
                if d > bd: bd, best = d, o
            nb[t][i] = best
    crease = 0.86
    for t in range(nt):
        for i in range(3):
            o = nb[t][i]
            if o > t and cls[o] == cls[t]:
                d = FN[t] @ FN[o]
                shared = len(set(I[t]) & set(I[o])) >= 2
                lim = -0.1 if cls[t] == 25 else 0.5 if cls[t] == 24 else 0.74 if cls[t] in (11, 13) else crease
                if d > lim or (shared and d > 0.6): parent[find(t)] = find(o)
    reg = np.array([find(t) for t in range(nt)])
    members = defaultdict(list)
    for t in range(nt): members[reg[t]].append(t)

    E = np.full((nt, 3, 4), FAR, np.float32)
    cap = np.full((nt, 3), 0.25, np.float32); curv = np.zeros((nt, 3), np.float32); flag = np.zeros(nt, np.int32)
    ymin = V[:, 1].min()

    tree = None
    def samples():
        nonlocal tree
        if tree is None:
            rng = np.random.default_rng(1); sp = max(0.04, ext / 300)
            n = np.minimum(np.ceil(area / (sp * sp)).astype(int), 4000) + 1
            idx = np.repeat(np.arange(nt), n); r = rng.random((len(idx), 2)); m = r.sum(1) > 1; r[m] = 1 - r[m]
            P = T[idx, 0] + (T[idx, 1] - T[idx, 0]) * r[:, :1] + (T[idx, 2] - T[idx, 0]) * r[:, 1:]
            tree = (cKDTree(P), idx, sp)
        return tree

    # how far each region reaches, for thickness
    rbox = {}
    for r, ts in members.items():
        P = T[ts].reshape(-1, 3); rbox[r] = (P.min(0), P.max(0))

    for r, ts in members.items():
        k = cls[ts[0]]
        if k in NONE: continue
        ts = np.array(ts); A = area[ts]; tot = A.sum()
        if tot < 1e-6: continue
        n0 = (FN[ts] * A[:, None]).sum(0); n0 /= max(np.linalg.norm(n0), 1e-12)
        flat = k != 25 and (FN[ts] @ n0).min() > (0.85 if k in (13, 24) else 0.985)
        P = T[ts].reshape(-1, 3)

        # convex creases around the region
        segs = []   # (a, b, inward, depth behind, tri)
        for t in ts:
            for i in range(3):
                o = nb[t][i]
                if o < 0 or reg[o] == r: continue
                d = FN[t] @ FN[o]
                if d > 0.93: continue
                a, b, c = T[t, i], T[t, (i + 1) % 3], T[t, (i + 2) % 3]
                if (cen[o] - a) @ FN[t] > -1e-5: continue      # an inside corner
                e = b - a; L = np.linalg.norm(e)
                if L < 1e-5: continue
                inw = np.cross(FN[t], e / L)
                if inw @ (c - a) < 0: inw = -inw
                lo, hi = rbox[reg[o]]
                corners = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])
                behind = float(-((corners - a) @ FN[t]).min())
                segs.append((a, b, inw, behind, t, L))

        if not flat:
            if k in seams: flag[ts] = LATHE
            # curvature of round parts, from the turn of the surface between neighbouring faces
            if k in ROUND:
                acc = defaultdict(lambda: [0.0, 0.0])
                for t in ts:
                    for i in range(3):
                        o = nb[t][i]
                        if o < 0 or reg[o] != r or o < t: continue
                        a, b = T[t, i], T[t, (i + 1) % 3]; L = np.linalg.norm(b - a)
                        if L < 1e-6: continue
                        ang = np.arccos(np.clip(FN[t] @ FN[o], -1, 1))
                        if ang < 0.02: continue
                        s = 2 * (area[t] + area[o]) / L   # about the width of one quad
                        sg = 1 if (cen[o] - cen[t]) @ FN[t] < 0 else -1
                        for w in (TW[t, i], TW[t, (i + 1) % 3]): acc[w][0] += sg * ang / max(s, 1e-4); acc[w][1] += 1
                if acc:
                    kv = {w: v[0] / v[1] for w, v in acc.items()}
                    mean = max(0.0, float(np.median(list(kv.values()))))
                    K = np.array([[kv.get(w, mean) for w in TW[t]] for t in ts])
                    K = np.maximum(0.7 * K + 0.3 * mean, 0)
                    curv[ts] = K; flag[ts] = CURVE if clip else 0
                    cap[ts] = np.minimum(0.25, 0.3 / np.maximum(K, 0.5))
            continue

        if not segs: continue
        # frame along the longest crease
        s0 = max(segs, key=lambda s: s[5]); U = s0[1] - s0[0]; U = U - n0 * (U @ n0); U /= np.linalg.norm(U); Vv = np.cross(n0, U)
        pu, pv = P @ U, P @ Vv
        u0, u1, v0, v1 = pu.min(), pu.max(), pv.min(), pv.max(); wu, wv = u1 - u0, v1 - v0
        small = min(wu, wv)
        behind = np.median([s[3] for s in segs])
        cap[ts] = np.clip(min(small * 0.25, max(behind, 0.004) * 0.35), 0.002, 0.25)
        if small < 0.035 and behind > small * 2.5 and small > 0:
            # a chamfer between two larger faces: worn all over
            if all(abs(FN[ts[0]] @ FN[nb[s[4]][j]]) > 0.5 for s in segs[:2] for j in range(3) if nb[s[4]][j] >= 0 and reg[nb[s[4]][j]] != r):
                flag[ts] = BEVEL; continue
        dirs = np.array([U, -U, Vv, -Vv])   # inward directions of the four sides
        tol = max(0.004, small * 0.03)
        rect = tot > 0.96 * wu * wv and small > 1e-3
        if rect:
            side = np.zeros(4); lim4 = (u0, -u1, v0, -v1)
            for a, b, inw, bh, t, L in segs:
                j = int(np.argmax(dirs @ inw))
                if dirs[j] @ inw > 0.97 and abs(((a + b) / 2) @ dirs[j] - lim4[j]) < tol: side[j] += L
            on = side > 0.8 * np.array([wv, wv, wu, wu])
            if on.any():
                Q = T[ts]
                for j in range(4):
                    if on[j]: E[ts, :, j] = np.maximum(Q @ dirs[j] - lim4[j], 0)
                if clip and k in DEEP and small > 0.12:
                    # only cut where nothing else of the model continues past the edge
                    kd, idx, sp = samples(); c0 = P.mean(0)
                    c0 = c0 - U * (c0 @ U - (u0 + u1) / 2) - Vv * (c0 @ Vv - (v0 + v1) / 2)
                    bits = 0
                    for j in range(4):
                        if not on[j]: continue
                        half = (wu if j < 2 else wv) / 2; along = Vv if j < 2 else U; hl = (wv if j < 2 else wu) / 2
                        out = -dirs[j]; mid = c0 + out * half; bad = False
                        for f in np.linspace(-0.9, 0.9, 7):
                            p = mid + along * hl * f
                            if ground and p[1] < ymin + 0.08 and out[1] < -0.7: bad = True; break
                            for off in (out * 0.07 - n0 * 0.02, out * 0.05 + n0 * 0.05):
                                hs = kd.query_ball_point(p + off, max(0.06, sp * 1.2))
                                if any(reg[idx[h]] != r and ((cen[idx[h]] - p) @ out > 0.02 or (cen[idx[h]] - p) @ n0 > 0.02) for h in hs): bad = True; break
                            if bad: break
                        if not bad: bits |= 1 << j
                    flag[ts] = bits
                continue
        # irregular outlines: each triangle takes the creases nearest to it
        R = 0.12 if k in DEEP else 0.06
        S = np.array([[*s[0], *s[1], *s[2]] for s in segs]); sa, sb, si = S[:, :3], S[:, 3:6], S[:, 6:9]
        sd = sb - sa; sl = np.linalg.norm(sd, axis=1); sd = sd / sl[:, None]
        slot = np.argmax(si @ dirs.T, axis=1)
        for t in ts:
            Q = T[t]; c = cen[t]; rad = np.linalg.norm(Q - c, axis=1).max()
            dist = ((c - sa) * si).sum(1)
            al = ((c - sa) * sd).sum(1)
            m = (dist > -0.01) & (dist < rad + R) & (al > -rad) & (al < sl + rad)
            if not m.any(): continue
            cand = np.nonzero(m)[0]
            qa = (Q[:, None] - sa[cand][None]) ; along = (qa * sd[cand][None]).sum(2)
            over = (along.max(0) > 0.2 * np.minimum(sl[cand], 0.05)) & (along.min(0) < sl[cand] - 0.2 * np.minimum(sl[cand], 0.05))
            dd = (qa * si[cand][None]).sum(2)
            good = over & (dd.min(0) > -0.02) & (dd.min(0) < R)
            cand, dd = cand[good], dd[:, good]
            used = set()
            for ci in np.argsort(dd.mean(0)):
                j = int(slot[cand[ci]])
                if j in used:
                    free = [x for x in range(4) if x not in used]
                    if not free: break
                    j = free[0]
                used.add(j); E[t, :, j] = np.maximum(dd[:, ci], 0)
                if len(used) == 4: break

    # split vertices whose corners disagree
    Eq = np.round(np.clip(E, -FAR, FAR) * UNIT).astype(np.int32)
    aux = np.zeros((nt, 3, 4), np.int32)
    aux[..., 0] = cls[:, None]
    aux[..., 1] = np.clip(cap / 0.25, 0, 1) * 255
    aux[..., 2] = np.clip(np.sqrt(np.maximum(curv, 0) / 40.0), 0, 1) * 255
    aux[..., 3] = flag[:, None] | np.where(np.isin(cls, list(seams)), SEAMS, 0)[:, None]
    src = I.ravel()
    key = np.column_stack([src, Eq.reshape(-1, 4), aux.reshape(-1, 4)])
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    order = np.argsort(first); remap = np.empty_like(order); remap[order] = np.arange(len(order))
    first = first[order]
    return src[first], remap[inv.ravel()].reshape(-1, 3), key[first, 1:5], key[first, 5:9]
