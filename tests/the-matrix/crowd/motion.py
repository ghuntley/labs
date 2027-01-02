"""Cut, loop and pack the captured motion.

  python3 motion.py   ->  $WORK/motion.bin + motion.json (packed later by pack.mjs)

Every frame holds the hip position and a local rotation per bone, relative to the rest pose.
"""
import json, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter1d
from rig import *
from clips import GAITS, TURNS, IDLES, MIXED, HOLDS

TRACKED = 22  # fingers are driven by one grip value per hand


class Src:
    def __init__(self, rig, name):
        d = load(f'{rig.sex}_{name}')
        b = [str(x) for x in d['bones']]
        ix = [b.index(s) for s in SRCN]
        R, P = d['R'].astype(float), d['P'].astype(float)
        self.rig, self.name, self.fps = rig, name, float(d['fps'])
        self.W = R[:, ix] @ T(rig.R0)
        self.P = P[:, ix]
        self.H = d['H'].astype(float)
        self.n = len(R)
        # grip: how far the middle finger has curled from the rest pose
        self.grip = np.zeros((self.n, 2))
        for k, s in enumerate('LR'):
            h, f = b.index(f'{s} Hand'), b.index(f'{s} Finger22')
            Dh = R[:, h] @ rig.r(f'{s} Hand').T; Df = R[:, f] @ rig.r(f'{s} Finger22').T
            L = T(Dh) @ Df
            ang = np.arccos(np.clip((np.trace(L, axis1=1, axis2=2) - 1) / 2, -1, 1))
            self.grip[:, k] = np.clip((np.degrees(ang) - 25) / 150, 0, 1)
        self.W[:, 22] = self.W[:, 9]; self.W[:, 23] = self.W[:, 13]


def resample(W, P, G, n, loop_src=True):
    """Resample F frames (last == first when looping) to n frames."""
    F = len(W)
    t = np.arange(n) * (F - 1) / n if loop_src else np.linspace(0, F - 1, n)
    i = np.minimum(t.astype(int), F - 2); u = t - i
    return nlerp(W[i], W[i + 1], u), P[i] * (1 - u[:, None]) + P[i + 1] * u[:, None], G[i] * (1 - u[:, None]) + G[i + 1] * u[:, None]


def close_loop(L, root, G, k):
    """Fold the last k frames over the first so the clip loops. Returns len-k frames."""
    n = len(L) - k
    L, root, G = L.copy(), root.copy(), G.copy()
    w = (np.arange(k) + 0.5) / k; w = w * w * (3 - 2 * w)
    L[:k] = nlerp(L[n:], L[:k], w)
    root[:k] = root[n:] * (1 - w[:, None]) + root[:k] * w[:, None]
    G[:k] = G[n:] * (1 - w[:, None]) + G[:k] * w[:, None]
    return L[:n], root[:n], G[:n]


def features(s):
    P = s.P - s.P[:, :1] * [1, 0, 1]
    return P[:, [5, 8, 9, 12, 13, 15, 16, 19, 20]].reshape(s.n, -1)


def choose(s, length, o):
    """Pick the window of a long take that suits the use and loops cleanly."""
    F = s.n; k = int(0.8 * s.fps)
    want = int(length * s.fps) + k
    if 'at' in o:
        a = min(int(o['at'] * s.fps), max(0, F - want)); return a, min(F, a + want)
    if F <= want + 10:
        return 0, F
    X = features(s)
    vel = np.r_[0, np.linalg.norm(np.diff(X, axis=0), axis=1)] * s.fps
    head = s.W[:, 5] @ [0, 0, 1.0]; chest = s.W[:, 3] @ [0, 0, 1.0]
    pitch = np.arcsin(np.clip(head[:, 1], -1, 1)); yaw = np.abs(np.arctan2(chest[:, 0], chest[:, 2]))
    hands = np.maximum(s.P[:, 9, 1], s.P[:, 13, 1])
    drift = np.linalg.norm(s.P[:, 0, [0, 2]] - s.P[:, 0, [0, 2]].mean(0), axis=1)
    pick = o.get('pick', 'any')
    cands = []
    lo = int(min(1.0 * s.fps, (F - want) / 2))
    for a in range(lo, F - want + 1, 6):
        for dl in (-12, 0, 12, 24):
            e = a + want + dl
            if e > F: continue
            sl = slice(a, e)
            seam = np.linalg.norm(X[a:a + k] - X[e - k:e], axis=1).mean()
            v = vel[sl].mean()
            sc = -seam * 4 - yaw[sl].mean() * 1.5 - drift[sl].max() * 2
            if pick == 'busy': sc += min(v, 1.6) * 1.0
            elif pick == 'calm': sc -= v * 0.8
            elif pick == 'groove':
                # steady movement with the arms kept in, as on a packed floor
                wide = np.abs(s.P[sl][:, [9, 13], 0] - s.P[sl][:, [0], 0]).mean()
                sc += -abs(v - 1.2) - (hands[sl] > 1.4).mean() * 4 - wide * 4
            elif pick == 'high': sc += (hands[sl].mean() - 1) * 4 + (hands[sl].min() - 1) * 2
            elif pick == 'down': sc -= pitch[sl].mean() * 4
            cands.append((sc, a, e))
    cands.sort(reverse=True)
    taken = []
    for sc, a, e in cands:
        if all(abs(a - a2) > want * 0.6 for a2, e2 in taken):
            taken.append((a, e))
            if len(taken) > o.get('skip', 0): return a, e
    return taken[-1]


def recentre(W, root, P, face=True):
    """Stand the clip over the origin, facing +Z."""
    c = (P[:, [16, 20]].mean((0, 1)) * 0.5 + root.mean(0) * 0.5) * [1, 0, 1]
    root = root - c
    if face:
        f = (W[:, 0] @ [0, 0, 1.0]).mean(0)
        a = np.arctan2(f[0], f[2])
        if abs(a) > 0.12:
            M = ry(-a); W = W.copy(); W[:, 0] = M @ W[:, 0]; root = root @ M.T
    return W, root


def add_world(L, rig, root, bone, M):
    """Rotate `bone` (and what hangs from it) by M in model space."""
    W, _ = fk(rig.J, L, root)
    p = PARENT[bone]
    Wp = W[:, p] if p >= 0 else np.eye(3)[None]
    L[:, bone] = T(Wp) @ M @ W[:, bone]


def aim(L, rig, root, bone, child, target):
    """Swing `bone` so that the direction to `child` points along `target` (model space)."""
    W, P = fk(rig.J, L, root)
    cur = norm(P[:, child] - P[:, bone]); tgt = norm(np.broadcast_to(target, cur.shape))
    ax = np.cross(cur, tgt); s = np.linalg.norm(ax, axis=1); c = (cur * tgt).sum(1)
    M = Rot.from_rotvec(norm(ax) * np.arctan2(s, c)[:, None]).as_matrix()
    add_world(L, rig, root, bone, M)


def modify(kind, L, rig, root, G):
    n = len(L); t = np.arange(n) / n * 2 * np.pi
    sway = np.sin(t)
    if kind in ('lookup', 'lookup2'):
        k = 1.0 if kind == 'lookup' else 0.8
        # level the head first, then tip the whole upper body back
        W, _ = fk(rig.J, L, root)
        f = W[:, 5] @ [0, 0, 1.0]; cur = np.arcsin(np.clip(f[:, 1], -1, 1))
        add_world(L, rig, root, 2, rx(np.full(n, -0.06 * k)))
        add_world(L, rig, root, 3, rx(np.full(n, -0.08 * k)))
        add_world(L, rig, root, 4, rx(np.full(n, -0.25 * k)))
        add_world(L, rig, root, 5, rx(-(0.38 * k - cur * 0.7) - 0.04 * sway))
        add_world(L, rig, root, 5, ry(0.12 * np.sin(t + 1)))
        if kind == 'lookup2':
            # one hand shades the eyes
            aim(L, rig, root, 11, 12, np.array([-0.55, 0.25, 0.8]))
            aim(L, rig, root, 12, 13, np.array([0.75, 0.62, 0.2]))
            G = G.copy(); G[:, 1] = 0.1
    elif kind == 'cower':
        add_world(L, rig, root, 2, rx(np.full(n, 0.25)))
        add_world(L, rig, root, 5, rx(np.full(n, 0.3)))
        for s, u, f, h in ((1, 7, 8, 9), (-1, 11, 12, 13)):
            aim(L, rig, root, u, f, np.array([0.35 * s, 0.1, 0.9]))
            aim(L, rig, root, f, h, np.array([-0.45 * s, 0.85, -0.2]))
    return L, G


MIRROR = [0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 6, 7, 8, 9, 18, 19, 20, 21, 14, 15, 16, 17, 23, 22]
FLIP = np.diag([-1.0, 1, 1])


def mirror(L, root, G):
    """Swap left and right."""
    return FLIP @ L[:, MIRROR] @ FLIP, root * [-1, 1, 1], G[..., ::-1].copy()


def frame(f, n):
    f = norm(f); n = norm(n - f * (n * f).sum(-1, keepdims=True))
    return np.stack([f, n, np.cross(f, n)], -1)


def reach(L, rig, root, side, target, pole, fingers=None, palm=None, k=1.0):
    """Two-bone reach: bring the wrist of arm `side` to `target` (model space), elbow toward `pole`.
    `fingers` and `palm` optionally orient the hand."""
    u, f, h = (7, 8, 9) if side == 'L' else (11, 12, 13)
    keep = L[:, [u, f, h]].copy()
    W, P = fk(rig.J, L, root)
    a = np.linalg.norm(rig.J[f] - rig.J[u]); b = np.linalg.norm(rig.J[h] - rig.J[f])
    S = P[:, u]; d = np.broadcast_to(target, S.shape) - S
    dist = np.clip(np.linalg.norm(d, axis=1), 0.05, (a + b) * 0.995); dn = norm(d)
    x = (a * a - b * b + dist * dist) / (2 * dist); y = np.sqrt(np.maximum(a * a - x * x, 0))
    pl = np.broadcast_to(np.asarray(pole, float), S.shape); pl = norm(pl - dn * (pl * dn).sum(1, keepdims=True))
    E = S + dn * x[:, None] + pl * y[:, None]; Hn = S + dn * dist[:, None]
    aim(L, rig, root, u, f, E - S)
    aim(L, rig, root, f, h, Hn - E)
    if fingers is not None:
        f0, _, n0 = rig.hand_frame(side)
        R0 = frame(f0, n0)
        R1 = frame(np.broadcast_to(np.asarray(fingers, float), S.shape), np.broadcast_to(np.asarray(palm, float), S.shape))
        Wh = R1 @ R0.T
        # share the roll with the forearm
        W, P = fk(rig.J, L, root)
        ax = norm(P[:, h] - P[:, f])
        D = quat(Wh @ T(W[:, f]))
        pr = (D[:, :3] * ax).sum(1, keepdims=True) * ax
        tw = mat(norm(np.concatenate([pr, D[:, 3:]], 1)))
        add_world(L, rig, root, f, nlerp(np.broadcast_to(np.eye(3), tw.shape), tw, 0.6))
        W, P = fk(rig.J, L, root)
        L[:, h] = T(W[:, f]) @ Wh
    if k < 1: L[:, [u, f, h]] = nlerp(keep, L[:, [u, f, h]], k)


def on_body(L, rig, root, bone, p):
    """A rest-space point carried by `bone`, per frame."""
    W, P = fk(rig.J, L, root)
    return P[:, bone] + W[:, bone] @ (np.asarray(p, float) - rig.J[bone])


def hold(kind, L, rig, root, G):
    """Ways of carrying the arms while walking. Points are given for the male rig and scaled."""
    J = rig.J; fem = rig.sex == 'f'
    sx = J[7][0] / 0.21; dz = J[3][2] + 0.02
    def at(x, y, z):  # male rest coordinates -> this rig
        return np.array([x * (0.5 + 0.5 * sx), J[0][1] + (y - 0.895) * (J[4][1] - J[0][1]) / 0.626, z * (0.92 if fem else 1) + dz * (1.0 if y > 1.2 else 0.3)])
    n = len(L); t = np.arange(n) / n * 2 * np.pi
    wob = np.stack([0.004 * np.sin(t), 0.005 * np.sin(2 * t), 0.004 * np.cos(t)], 1)
    G = G.copy()
    chest = lambda x, y, z: on_body(L, rig, root, 3, at(x, y, z)) + wob
    hip = lambda x, y, z: on_body(L, rig, root, 1, at(x, y, z)) + wob
    fz = 0.03 if fem else 0
    if kind == 'clutch':      # something flat held against the chest with the right arm
        reach(L, rig, root, 'R', chest(-0.1, 1.1, 0.23 + fz), [-0.6, -1, -0.1], [0.8, 0.55, 0.1], [0, 0.1, -1]); G[:, 1] = 0.25
    elif kind == 'strap':     # left hand on a strap over the shoulder
        reach(L, rig, root, 'L', chest(0.15, 1.2, 0.17 + fz), [0.5, -1, -0.2], [-0.3, 0.9, -0.2], [-0.3, 0, -1]); G[:, 0] = 0.8
    elif kind == 'straps':    # both hands on backpack straps
        for s, sg in (('L', 1), ('R', -1)):
            reach(L, rig, root, s, chest(sg * 0.14, 1.22, 0.17 + fz), [sg * 0.5, -1, -0.2], [-sg * 0.3, 0.9, -0.2], [-sg * 0.3, 0, -1])
        G[:] = 0.8
    elif kind == 'behind':    # hands clasped behind the back
        for s, sg in (('L', 1), ('R', -1)):
            reach(L, rig, root, s, hip(sg * 0.07, 1.0, -0.2), [sg * 1, -0.3, -0.3], [-sg, -0.3, 0], [0, 0, 1])
        G[:] = 0.5
    elif kind == 'crook':     # a bag hanging from the right forearm
        reach(L, rig, root, 'R', chest(-0.25, 1.13, 0.22 + fz), [-0.4, -1, -0.5], [0.35, 0.05, 1], [1, -0.3, -0.3]); G[:, 1] = 0.3
    elif kind == 'cradle':    # a parcel carried in both hands
        for s, sg in (('L', 1), ('R', -1)):
            reach(L, rig, root, s, hip(sg * 0.2, 1.04, 0.22), [sg * 0.6, -1, -0.4], [-sg * 0.2, 0.05, 1], [-sg, 0.3, 0])
        G[:] = 0.2
    elif kind == 'front':     # hands loosely together in front
        for s, sg in (('L', 1), ('R', -1)):
            reach(L, rig, root, s, hip(sg * 0.08, 0.98, 0.19), [sg * 1, -0.6, -0.3], [-sg * 0.8, -0.6, 0.1], [0, 0, -1])
        G[:] = 0.4
    return L, G


UP = {'shield': 'LR', 'duck': 'L', 'flail': 'LR', 'guard': 'LR'}  # hands raised


def panic(kind, L, rig, root, G):
    """Turn a run into flight."""
    n = len(L); t = np.arange(n) / n * 2 * np.pi
    J = rig.J; G = G.copy()
    head = lambda x, y, z: on_body(L, rig, root, 5, J[5] + [x, y, z])
    if kind == 'shield':      # forearms over the head, ducked
        add_world(L, rig, root, 2, rx(np.full(n, 0.16))); add_world(L, rig, root, 3, rx(np.full(n, 0.14)))
        add_world(L, rig, root, 5, rx(np.full(n, -0.1)))
        for s, sg in (('L', 1), ('R', -1)):
            reach(L, rig, root, s, head(sg * 0.08, 0.19, -0.01) + np.stack([0 * t, 0.015 * np.sin(2 * t + sg), 0 * t], 1), [sg * 0.6, -0.6, 0.8], [-sg * 0.8, 0.2, -0.5], [0, -1, 0])
        G[:] = 0.3
    elif kind == 'glance':    # looking back over the shoulder
        add_world(L, rig, root, 2, ry(np.full(n, 0.2))); add_world(L, rig, root, 3, ry(np.full(n, 0.25)))
        add_world(L, rig, root, 4, ry(np.full(n, 0.45))); add_world(L, rig, root, 5, ry(0.6 + 0.08 * np.sin(t)))
        add_world(L, rig, root, 7, rz(np.full(n, 0.2)))
    elif kind == 'duck':      # hunched, one arm guarding the head
        add_world(L, rig, root, 1, rx(np.full(n, 0.18))); add_world(L, rig, root, 2, rx(np.full(n, 0.22)))
        add_world(L, rig, root, 5, rx(np.full(n, -0.3)))
        # the left hand guards the back of the head; the right stays free to carry
        reach(L, rig, root, 'L', head(0.05, 0.2, 0.06) + np.stack([0 * t, 0.015 * np.sin(2 * t), 0 * t], 1), [0.7, -0.5, 0.8], [-0.9, 0.2, -0.4], [0, -1, 0])
        G[:, 0] = 0.3
    elif kind == 'hunch':     # head down, shoulders up
        add_world(L, rig, root, 1, rx(np.full(n, 0.12))); add_world(L, rig, root, 2, rx(np.full(n, 0.14)))
        add_world(L, rig, root, 5, rx(np.full(n, -0.15)))
        add_world(L, rig, root, 6, rz(np.full(n, 0.15))); add_world(L, rig, root, 10, rz(np.full(n, -0.15)))
        add_world(L, rig, root, 7, rz(np.full(n, 0.12))); add_world(L, rig, root, 11, rz(np.full(n, -0.12)))
    elif kind == 'guard':     # forearms up in front of the face
        add_world(L, rig, root, 2, rx(np.full(n, 0.12)))
        for s, sg in (('L', 1), ('R', -1)):
            reach(L, rig, root, s, head(sg * 0.04, 0.06 + sg * 0.03, 0.2) + np.stack([0 * t, 0.03 * np.sin(t + sg), 0 * t], 1), [sg * 0.7, -1, 0.2], [-sg * 0.6, 0.8, 0.1], [0, 0, 1])
        G[:] = 0.2
    elif kind == 'flail':     # arms thrown up and out
        for s, sg, ph in (('L', 1, 0.0), ('R', -1, 2.4)):
            c = on_body(L, rig, root, 3, J[3] + [sg * 0.36, 0.3 if sg > 0 else 0.18, 0.22])
            c = c + np.stack([sg * 0.04 * np.sin(t + ph), 0.07 * np.sin(t + ph), 0.08 * np.cos(t + ph)], 1)
            reach(L, rig, root, s, c, [sg, -1, -0.2], [sg * 0.3, 0.9, 0.3], [-sg * 0.3, 0, 1], 0.9)
        G[:] = 0.05
    return L, G


def mix(a, b, t, group):
    """A gait between two others."""
    n = len(a['L'])
    wrap = lambda A: np.concatenate([A, A[:1]])
    Lb, rb, _ = resample(wrap(b['L']), wrap(b['root']), wrap(np.zeros((len(b['L']), 2))), n)
    return dict(g=group, src=f"{a['src']}~{b['src']}", dur=a['dur'] * (1 - t) + b['dur'] * t, stride=a['stride'] * (1 - t) + b['stride'] * t,
                L=nlerp(a['L'], Lb, t), root=a['root'] * (1 - t) + rb * t, grip=a['grip'] * (1 - t) + b['grip'] * t, slide=0.0)


def gait(rig, group, name):
    s = Src(rig, name)
    F = s.n - 1
    travel = s.H[-1] - s.H[0]; dist = np.linalg.norm(travel[[0, 2]])
    dur = F / s.fps
    # constant-speed root so planted feet stay planted under linear motion
    lin = s.H[0] + np.outer(np.arange(s.n) / F, travel)
    root = s.P[:, 0] - lin
    root[:, 0] -= root[:F, 0].mean(); root[:, 2] -= root[:F, 2].mean()
    L = to_local(s.W)
    # phase 0: left foot furthest forward
    rel = s.P[:F, 16, 2] - s.P[:F, 20, 2]
    sh = int(np.argmax(rel))
    roll = lambda A: np.concatenate([np.roll(A[:F], -sh, 0), np.roll(A[:F], -sh, 0)[:1]])
    L, root, G = roll(L), roll(root), roll(s.grip)
    n = 24 if group in ('walk', 'hurry', 'stroll') else 20
    L, root, G = resample(L, root, G, n)
    # residual slide of the planted foot
    W, P = fk(rig.J, L, root)
    slide = []
    for b in (17, 21):
        y = P[:, b, 1]; z = P[:, b, 2]
        vz = (np.roll(z, -1) - z) * n / dur + dist / dur
        on = (y < y.min() + 0.02) & (np.roll(y, -1) < y.min() + 0.02)
        if on.any(): slide.append(np.abs(vz[on]).mean())
    return dict(g=group, src=name, dur=dur, stride=dist, L=L, root=root, grip=G.mean(0), slide=float(np.mean(slide)) if slide else 0)


def turn(rig, group, name):
    s = Src(rig, name)
    f = s.W[:, 0] @ [0, 0, 1.0]
    yaw = np.unwrap(np.arctan2(f[:, 0], f[:, 2])); yaw -= yaw[0]
    # trim the still ends
    tot = yaw[-1]; prog = yaw / tot
    a = max(0, int(np.argmax(prog > 0.01)) - 6); e = min(s.n - 1, int(np.argmax(prog > 0.99)) + 8)
    sm = gaussian_filter1d(yaw, 3, mode='nearest'); sm = (sm - sm[a]) / (sm[e] - sm[a]) * tot
    sm = np.clip(sm / tot, 0, 1) * tot
    W = s.W.copy(); W[:, 0] = ry(-sm) @ W[:, 0]
    c = s.P[:, 0].mean(0) * [1, 0, 1]
    root = np.einsum('fij,fj->fi', ry(-sm), s.P[:, 0] - c)
    L = to_local(W)[a:e + 1]; root = root[a:e + 1]; G = s.grip[a:e + 1]; cv = (sm[a:e + 1] / tot)
    dur = (e - a) / s.fps; n = max(8, int(dur * 15))
    L, root, G = resample(L, root, G, n, False)
    cv = np.interp(np.linspace(0, len(cv) - 1, n), np.arange(len(cv)), cv)
    return dict(g=group, src=name, dur=dur, L=L, root=root, grip=G.mean(0), once=1, turn=float(tot), curve=[round(float(v), 3) for v in cv[::max(1, n // 8)]] + [1.0])


def sip(s):
    """Cut one sip out of a long drink: a short lift to the mouth between longer holds."""
    y = gaussian_filter1d(s.P[:, 13, 1], 3); lo, hi = np.percentile(y, 10), y.max()
    up = np.nonzero(y > lo + 0.25 * (hi - lo))[0]; a, e = up[0], up[-1]
    top = np.nonzero(y > lo + 0.8 * (hi - lo))[0]; t0, t1 = top[0], top[-1]
    f = s.fps
    # rise, a brief hold at the mouth, fall, then wait
    idx = np.concatenate([np.linspace(max(0, a - 0.3 * f), t0, int(1.1 * f)), np.linspace(t0, t1, int(1.0 * f)), np.linspace(t1, min(s.n - 1, e + 0.3 * f), int(1.2 * f)),
                          np.linspace(min(s.n - 1, e + 0.3 * f), min(s.n - 1, e + 4.5 * f), int(max(1.5, min(4.2, (s.n - e) / f - 0.3)) * f))]).astype(int)
    s.W, s.P, s.grip = s.W[idx], s.P[idx], s.grip[idx]; s.n = len(idx)


def tame(L, k):
    """Draw the arms toward their average pose."""
    for b in (6, 7, 8, 9, 10, 11, 12, 13):
        L[:, b] = nlerp(L[:, b], np.broadcast_to(mean_rot(L[:, b]), L[:, b].shape), k * (0.6 if b in (6, 10) else 1))
    return L


def idle(rig, group, name, o):
    s = Src(rig, name)
    if o.get('sip'):
        sip(s); o = {**o, 'at': 0, 'len': s.n / s.fps}
    fps = o.get('fps', 10)
    length = o.get('len', 6)
    full = s.n - 1 <= (length + 1.5) * s.fps and np.abs(s.P[0] - s.P[-1]).max() < 0.01 and 'at' not in o
    if full:
        a, e = 0, s.n
    else:
        a, e = choose(s, length, o)
    W, root = recentre(s.W[a:e], s.P[a:e, 0], s.P[a:e], face=group not in ('sit', 'dine'))
    L = to_local(W); G = s.grip[a:e]
    if full:
        dur = (e - a - 1) / s.fps
        L, root, G = resample(L, root, G, max(8, round(dur * fps)))
    else:
        k = min(int(0.8 * s.fps), (e - a) // 4)
        L, root, G = close_loop(L, root, G, k)
        dur = len(L) / s.fps
        L, root, G = resample(np.concatenate([L, L[:1]]), np.concatenate([root, root[:1]]), np.concatenate([G, G[:1]]), max(8, round(dur * fps)))
    if 'tame' in o: L = tame(L, o['tame'])
    if rig.sex in o.get('mirror', ''): L, root, G = mirror(L, root, G)
    if 'mod' in o:
        L, G = modify(o['mod'], L, rig, root, G)
    if 'hold' in o:
        L, G = hold(o['hold'], L, rig, root, G)
    c = dict(g=group, src=name, dur=dur, L=L, root=root, grip=G.mean(0))
    if 'prop' in o: c['prop'] = o['prop']
    return c


def main():
    os.makedirs(WORK, exist_ok=True)
    meta = {'bones': NAMES, 'parent': PARENT, 'rigs': {}}
    blob = []
    off = 0
    for si, sex in enumerate('mf'):
        rig = Rig(sex)
        clips = [gait(rig, g, (m, f)[si]) for g, m, f in GAITS]
        for g, m, f, t, mod in MIXED:
            a, b = (m, f)[si]
            c = mix(gait(rig, g, a), gait(rig, g, b), t, g)
            if mod:
                G = np.tile(c['grip'], (len(c['L']), 1)); c['L'], G = panic(mod, c['L'].copy(), rig, c['root'], G); c['grip'] = G.mean(0); c['src'] += ':' + mod
                if mod in UP: c['up'] = UP[mod]
            clips.append(c)
        clips += [turn(rig, g, s) for g, s in TURNS]
        clips += [idle(rig, g, (m, f)[si], o) for g, m, f, o in IDLES]
        clips += [idle(rig, 'hold_' + k, 'idle_neutral_01', dict(len=4, at=2, fps=5, hold=k)) for k in HOLDS]
        out = []
        for c in clips:
            q = quat(c['L'][:, :TRACKED])
            q[q[..., 3] < 0] *= -1
            for i in range(1, len(q)):
                flip = (q[i] * q[i - 1]).sum(-1) < 0; q[i][flip] *= -1
            n = len(q)
            # xyz of each quaternion (w >= 0 after normalising sign per frame) in 1/4096 steps, root in 0.5 mm
            q[q[..., 3] < 0] *= -1
            row = np.concatenate([np.round(c['root'] * 2000), np.round(q[..., :3].reshape(n, -1) * 4096)], 1).astype('<i2')
            blob.append(row.tobytes())
            e = {'g': c['g'], 'o': off, 'n': n, 'dur': round(c['dur'], 3), 'grip': [round(float(v), 2) for v in c['grip']]}
            for k in ('stride', 'turn'):
                if k in c: e[k] = round(float(c[k]), 3)
            for k in ('once', 'curve', 'prop', 'up'):
                if k in c: e[k] = c[k]
            off += n
            out.append(e)
            print(f"{sex} {c['g']:9s} {c['src']:28s} {c['dur']:5.2f}s n={n:3d}" + (f" v={c['stride'] / c['dur']:.2f} slide={c['slide']:.2f}" if 'stride' in c else '') + f" grip={e['grip']}")
        hands = {}
        for s in 'LR':
            f, a, nrm = rig.hand_frame(s)
            hands[s] = [np.round(v, 4).tolist() for v in (f, a, nrm)]
        meta['rigs'][sex] = {'joints': np.round(rig.J, 4).tolist(), 'hand': hands, 'eye': np.round((rig.p('LEye') + rig.p('REye')) / 2, 4).tolist(), 'clips': out}
    meta['stride'] = 3 + TRACKED * 3
    meta['frames'] = off
    open(os.path.join(WORK, 'motion.bin'), 'wb').write(b''.join(blob))
    json.dump(meta, open(os.path.join(WORK, 'motion.json'), 'w'))
    print('frames', off, 'raw KB', off * meta['stride'] * 2 // 1024)


if __name__ == '__main__':
    main()
