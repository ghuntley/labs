"""Regions, soft masks, landmarks, curves, measurements, sockets and colliders on the shared topology."""
import functools
import numpy as np
from scipy.spatial import cKDTree, ConvexHull
from scipy.spatial.transform import Rotation
from .geo import *
from . import gnm, lids, faces
from .model import model
from .skel import *

from .body import CENTRE, SIDED, expand as _expand

REGIONS = CENTRE + [r + s for s in 'LR' for r in SIDED]
RI = {r: i for i, r in enumerate(REGIONS)}
MASKS = ['scalp', 'beard', 'moustache', 'brows', 'lips', 'eyelids', 'ears', 'hands', 'nails']


def expand(names): return _expand(names, REGIONS)


# ------------------------------------------------------------------ head fields in template head space
HC = np.array([0, 0.30, 0.02])  # centre of the template skull


def hairline_y(P):
    """Height of the hairline above each point, by azimuth around the skull."""
    az = np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2] - HC[2]))
    A = [0, 20, 38, 52, 62, 70, 75, 80, 86, 96, 108, 125, 150, 180]
    Y = [0.364, 0.363, 0.360, 0.346, 0.322, 0.296, 0.280, 0.282, 0.306, 0.310, 0.292, 0.252, 0.224, 0.216]
    return np.interp(az, A, Y)


def beard_top(P):
    ax = np.abs(P[:, 0])
    return np.interp(ax, [0, 0.02, 0.03, 0.045, 0.058, 0.066, 0.075], [0.252, 0.250, 0.238, 0.240, 0.252, 0.275, 0.30])


@functools.lru_cache(None)
def head_masks():
    H = gnm.head(); V = H.V; ext = H.g('skin_exterior'); A = lids.adj()
    x, y, z = V.T; ax = np.abs(x)
    ears = H.g('ears').astype(float)
    lips = H.g('upper_lip', 'lower_lip').astype(float)
    scalp = ss(-0.004, 0.008, y - hairline_y(V)) * ext * (1 - ears) * ss(0.19, 0.21, y)
    # beard: below the cheek line, in front of the ears, down onto the upper neck
    low = ss(0.150, 0.172, y - np.maximum(0.06 - z, 0) * 0.3)
    front = ss(0.030, 0.045, z)
    beard = ss(0.006, -0.006, y - beard_top(V)) * low * front * ext * (1 - ears)
    beard = beard * (1 - np.clip(smooth(lips, A, 2) * 2, 0, 1))
    beard = beard * (1 - ss(0.250, 0.256, y) * ss(0.03, 0.02, ax))
    mous = ss(0.034, 0.026, ax) * ss(0.236, 0.241, y) * ss(0.254, 0.249, y) * ss(0.10, 0.115, z) * ext * (1 - np.clip(smooth(lips, A, 1) * 2, 0, 1))
    L = gnm.landmarks(V)
    brows = np.zeros(len(V))
    for ids in ([17, 18, 19, 20, 21], [22, 23, 24, 25, 26]):
        c = lids.curve(L[ids], np.linspace(0, 1, 60))
        d, i = cKDTree(c).query(V); brows = np.maximum(brows, ss(0.007, 0.003, d))
    brows *= ext
    ed = np.minimum(lids.edge_dist(1), lids.edge_dist(-1))
    eyelids = ss(0.012, 0.004, ed) * ext
    return dict(scalp=scalp, beard=np.clip(smooth(beard, A, 2), 0, 1), moustache=mous, brows=brows, lips=lips, eyelids=eyelids, ears=ears)


def on_body(a, fill=0.0):
    b = model(); out = np.full((b.n,) + np.shape(a)[1:], fill, float); out[b.hm] = a; return out


@functools.lru_cache(None)
def masks():
    b = model(); B = b.B; V = B.V
    out = {k: on_body(v) for k, v in head_masks().items()}
    out['hands'] = np.clip(wsum(b.W, HAND['L'] + HAND['R']), 0, 1) * b.skin
    N = vnormals(V, b.skinT); J, tips = b.joints(B.J); A = tpose_rotations(J, tips)
    nails = np.zeros(b.n)
    for s in 'LR':
        for f in FINGERS:
            bn = fb(f, 3, s); w = b.W[:, BI[bn]] > 0.5
            up = A[bn].T @ np.array([0, 1, 0.]) if f != 'thumb' else A[bn].T @ norm([0.3 * (1 if s == 'L' else -1), 0.6, 0.75])
            ax = tips[f + s] - J[bn]; t = (V - J[bn]) @ ax / (ax @ ax)
            nails = np.maximum(nails, w * ss(0.35, 0.5, t) * ss(0.5, 0.7, N @ up))
    out['nails'] = nails * b.skin
    return out


@functools.lru_cache(None)
def regions():
    b = model(); B = b.B; V = B.V; W = b.W; J, _ = b.joints(B.J)
    x, y, z = V.T
    R = np.full(b.n, RI['chest'])
    H = gnm.head(); HV = on_body(H.V)
    front = z > 0.02
    # torso bands
    R[(y < 1.17)] = np.where(front, RI['belly'], RI['lowerBack'])[y < 1.17]
    R[(y >= 1.17)] = np.where(front, RI['chest'], RI['upperBack'])[y >= 1.17]
    R[(y < 0.98)] = np.where(front, RI['pelvis'], RI['glutes'])[y < 0.98]
    # head and neck
    hm = head_masks()
    hy, hz = HV[:, 1], HV[:, 2]
    # jaw line: from under the chin back to below the ear and the occiput
    jaw = np.interp(hz, [-0.08, -0.03, 0.02, 0.05, 0.09, 0.13], [0.215, 0.215, 0.215, 0.205, 0.180, 0.178])
    head = b.ishead & (hy > jaw)
    neck = ~head & ((b.ishead & (hy > 0.125 + 0.25 * np.maximum(np.abs(HV[:, 0]) - 0.05, 0))) | (W[:, BI['neck']] + W[:, BI['head']] > 0.6))
    R[neck] = RI['neck']; R[head] = RI['face']
    R[head & (on_body(hm['scalp']) > 0.5)] = RI['scalp']
    R[on_body(hm['ears']) > 0.5] = RI['ears']
    for s in 'LR':
        def along(a, c):
            ax = J[c + s] - J[a + s]; return (V - J[a + s]) @ ax / (ax @ ax)
        arm = wsum(W, ['ua' + s, 'fa' + s] + HAND[s]) > 0.5
        t1, t2 = along('ua', 'fa'), along('fa', 'hand')
        sh = (wsum(W, ['clav' + s, 'ua' + s]) > 0.5) & (np.abs(x) > 0.13) & (y > 1.33) & ~neck
        R[sh | (arm & (t1 < 0.25))] = RI['shoulder' + s]
        R[arm & (t1 >= 0.25)] = RI['upperArm' + s]
        R[arm & (t1 > 0.85) & (t2 < 0.15)] = RI['elbow' + s]
        R[arm & (t2 >= 0.15)] = RI['forearm' + s]
        R[arm & (t2 >= 0.88)] = RI['wrist' + s]
        R[wsum(W, HAND[s]) > 0.5] = RI['hand' + s]
        R[wsum(W, [fb(f, i, s) for f in FINGERS[1:] for i in (1, 2, 3)] + [fb('thumb', i, s) for i in (2, 3)]) > 0.5] = RI['fingers' + s]
        leg = wsum(W, ['th' + s, 'sh' + s, 'ft' + s, 'toe' + s]) > 0.5
        t1, t2 = along('th', 'sh'), along('sh', 'ft')
        leg &= (y < 0.80) | (front & (y < 0.86) & (np.abs(x) > 0.06))
        R[leg] = RI['thigh' + s]
        R[leg & (t1 > 0.86) & (t2 < 0.14)] = RI['knee' + s]
        R[leg & (t2 >= 0.14)] = RI['shin' + s]
        R[leg & (t2 >= 0.88)] = RI['ankle' + s]
        R[wsum(W, ['ft' + s, 'toe' + s]) > 0.5] = RI['foot' + s]
        R[wsum(W, ['toe' + s]) > 0.5] = RI['toes' + s]
    return R


# ------------------------------------------------------------------ landmarks as vertex ids on the template
def _pick(V, cand, p):
    i = np.where(cand)[0]; return int(i[np.argmin(np.linalg.norm(V[i] - p, axis=1))])


def _extreme(V, cand, d):
    i = np.where(cand)[0]; return int(i[np.argmax(V[i] @ np.asarray(d, float))])


@functools.lru_cache(None)
def landmark_ids():
    """name -> (body vertex id, bone)."""
    b = model(); H = gnm.head(); HV = H.V; V = b.B.V; ext = H.g('skin_exterior'); R = regions()
    out = {}
    def h(n, i, bone='head'): out[n] = (int(b.hm[i]), bone)
    def hp(n, p, bone='head', cand=ext): h(n, _pick(HV, cand, p), bone)
    mid = ext & (np.abs(HV[:, 0]) < 0.004)
    h('crown', _extreme(HV, ext, [0, 1, 0]))
    h('occiput', _extreme(HV, mid & (HV[:, 1] > 0.25), [0, 0, -1]))
    hp('forehead', [0, 0.345, 0.13]); hp('glabella', [0, 0.318, 0.13]); hp('nasion', [0, 0.305, 0.13]); hp('bridge', [0, 0.293, 0.14])
    h('noseTip', _extreme(HV, ext, [0, 0, 1])); hp('subnasale', [0, 0.254, 0.132])
    hp('upperLip', [0, 0.240, 0.136]); hp('lowerLip', [0, 0.223, 0.134], 'jaw')
    h('chin', _extreme(HV, mid & (HV[:, 1] > 0.19) & (HV[:, 1] < 0.212), [0, 0, 1]), 'jaw')
    hp('menton', [0, 0.183, 0.108], 'jaw'); hp('nape', [0, 0.215, -0.05]); hp('throat', [0, 0.172, 0.08], 'neck')
    hp('adamsApple', [0, 0.158, 0.07], 'neck'); hp('hairline', [0, 0.366, 0.115])
    for s, g in (('L', 1), ('R', -1)):
        side = ext & (HV[:, 0] * g > 0); u, l = lids.margins(g)
        h('eyeInner' + s, u[0]); h('eyeOuter' + s, u[-1])
        m = np.array([g, 1, 1.])
        hp('browInner' + s, m * [0.012, 0.316, 0.124]); hp('browMid' + s, m * [0.031, 0.322, 0.12]); hp('browOuter' + s, m * [0.054, 0.313, 0.103])
        hp('temple' + s, m * [0.066, 0.315, 0.085]); hp('cheekbone' + s, m * [0.055, 0.283, 0.105]); hp('cheek' + s, m * [0.042, 0.250, 0.112])
        hp('nostril' + s, m * [0.018, 0.262, 0.128]); hp('mouthCorner' + s, m * [0.025, 0.231, 0.119]); hp('jawAngle' + s, m * [0.060, 0.218, 0.058], 'jaw')
        ear = H.g('ears') & (HV[:, 0] * g > 0)
        hp('ear' + s, m * [0.074, 0.270, 0.024]); h('earTop' + s, _extreme(HV, ear, [0, 1, 0.3])); h('earLobe' + s, _extreme(HV, ear, [0, -1, 0]))
        hp('hairlineSide' + s, m * [0.066, 0.33, 0.07])
    # body
    sk = b.skin & ~b.ishead; J, tips = b.joints(b.B.J)
    def bp(n, p, bone, cand=sk): out[n] = (_pick(V, cand, p), bone)
    def bx(n, cand, d, bone): out[n] = (_extreme(V, cand, d), bone)
    bm = b.skin & (np.abs(V[:, 0]) < 0.006)
    band = lambda y, w=0.012: np.abs(V[:, 1] - y) < w
    bx('c7', bm & band(1.43), [0, 0, -1], 'chest2'); bx('suprasternal', bm & band(1.405), [0, 0, 1], 'chest2')
    bx('sternum', bm & band(1.27), [0, 0, 1], 'chest2'); bx('solar', bm & band(1.17), [0, 0, 1], 'chest')
    bx('navel', bm & band(1.03), [0, 0, 1], 'spine'); bx('sacrum', bm & band(0.95), [0, 0, -1], 'hips')
    bx('crotch', bm & (V[:, 1] > 0.6), [0, -1, 0], 'hips')
    A = tpose_rotations(J, tips)
    for s, g in (('L', 1), ('R', -1)):
        side = sk & (V[:, 0] * g > 0); col = lambda x, w=0.012: side & (np.abs(V[:, 0] - g * x) < w)
        tor = side & (wsum(b.W, ARM[s] + HAND[s]) < 0.2)
        bx('clavicle' + s, col(0.09) & band(1.385), [0, 0.3, 1], 'clav' + s)
        bx('acromion' + s, col(0.185, 0.01), [0, 1, 0], 'clav' + s)
        bx('chestPoint' + s, tor & col(0.095, 0.03) & band(1.25, 0.04), [0, 0, 1], 'chest2')
        bp('armpit' + s, [g * 0.165, 1.29, 0.0], 'chest2')
        bx('waistSide' + s, tor & band(1.10), [g, 0, 0], 'spine'); bx('hipSide' + s, tor & band(0.86), [g, 0, 0], 'hips')
        bx('glute' + s, tor & col(0.08, 0.03) & band(0.86, 0.05), [0, 0, -1], 'hips')
        own = lambda *n: wsum(b.W, [q + s for q in n]) > 0.3
        near = lambda p, r=0.06: np.linalg.norm(V - p, axis=1) < r
        back = A['ua' + s].T @ [0, 0, -1.]; up = A['hand' + s].T @ [0, 1, 0.]
        bx('elbow' + s, own('ua', 'fa') & near(J['fa' + s]), back, 'fa' + s)
        bx('wrist' + s, own('fa', 'hand') & near(J['hand' + s], 0.04), up, 'hand' + s)
        pc = (J['hand' + s] + J['fing' + s]) / 2
        bx('palm' + s, own('hand') & near(pc, 0.03), -up, 'hand' + s); bx('backOfHand' + s, own('hand') & near(pc, 0.03), up, 'hand' + s)
        bx('fingertip' + s, b.W[:, BI['fing3' + s]] > 0.5, tips['fing' + s] - J['fing3' + s], 'fing3' + s)
        bx('kneecap' + s, own('th', 'sh') & near(J['sh' + s], 0.08), [0, 0, 1], 'sh' + s)
        bx('knee' + s, own('th', 'sh') & near(J['sh' + s], 0.08), [0, 0, -1], 'sh' + s)
        bx('ankle' + s, own('sh', 'ft') & near(J['ft' + s], 0.06), [g, 0, 0], 'ft' + s)
        ft = own('ft', 'toe')
        bx('heel' + s, ft & (V[:, 1] < 0.05), [0, 0, -1], 'ft' + s); bx('toeTip' + s, ft, [0, 0, 1], 'toe' + s)
        bx('ball' + s, ft & near(J['toe' + s], 0.05), [0, -1, 0], 'ft' + s)
        bx('instep' + s, ft & near((J['ft' + s] + J['toe' + s]) / 2 + [0, 0.03, 0], 0.04), [0, 1, 0.5], 'ft' + s)
    return out


@functools.lru_cache(None)
def curve_ids():
    b = model(); H = gnm.head(); HV = H.V; ext = H.g('skin_exterior')
    out = {}
    pts = []
    for az in np.linspace(-180, 180, 73)[:-1]:
        a = np.radians(az); d = np.array([np.sin(a), 0, np.cos(a)])
        p = HC + d * 0.08; p[1] = hairline_y(p[None])[0]
        # march outward to the surface at that height
        cand = ext & ~H.g('ears') & (np.abs(HV[:, 1] - p[1]) < 0.008)
        q = HV[cand] - HC; q[:, 1] = 0
        sc = (norm(q) @ d) + 0.5 * np.linalg.norm(q, axis=1)
        pts.append(np.where(cand)[0][np.argmax(sc)])
    out['hairline'] = b.hm[pts]
    for s, g in (('L', 1), ('R', -1)):
        u, l = lids.margins(g); out['lidUpper' + s] = b.hm[u]; out['lidLower' + s] = b.hm[l]
    a = np.loadtxt(gnm.landmark_file()); li = a[np.arange(68), a[:, 1::2].argmax(1) * 2].astype(int)
    out['jawline'] = b.hm[li[0:17]]; out['browR'] = b.hm[li[17:22]]; out['browL'] = b.hm[li[22:27][::-1]]
    out['lipOuter'] = b.hm[li[48:60]]
    V = b.B.V
    def ring(c, n, cand, k=32):
        n = norm(n); e1 = norm(np.cross(n, [1, 0, 0.])); e2 = np.cross(n, e1)
        q = V - c; d = q @ n; i = np.where(cand & (np.abs(d) < 0.012))[0]
        ang = np.arctan2(q[i] @ e2, q[i] @ e1); res = []
        for t in np.linspace(-np.pi, np.pi, k, endpoint=False):
            da = np.abs((ang - t + np.pi) % (2 * np.pi) - np.pi); res.append(i[np.argmin(da + np.abs(d[i]) * 5)])
        return np.array(res)
    out['neckline'] = ring(np.array([0, 1.425, 0.005]), [0, 1, 0.35], b.skin & (np.abs(V[:, 0]) < 0.1))
    out['waistline'] = ring(np.array([0, 1.08, 0.04]), [0, 1, 0], b.skin & (wsum(b.W, TORSO) > 0.8))
    return out


# ------------------------------------------------------------------ measuring
def section(V, T, origin, normal):
    """Points where the plane cuts the triangles."""
    n = norm(normal); d = (V - origin) @ n; s = d[T]
    k = (s.min(1) < 0) & (s.max(1) > 0); t = T[k]; pts = []
    for i in range(3):
        a, c = t[:, i], t[:, (i + 1) % 3]; m = (d[a] < 0) != (d[c] < 0)
        a, c = a[m], c[m]; u = d[a] / (d[a] - d[c]); pts.append(V[a] + (V[c] - V[a]) * u[:, None])
    return np.concatenate(pts) if pts else np.zeros((0, 3))


def girth(P, normal):
    """Perimeter of the convex hull of section points, like a tape measure."""
    if len(P) < 4: return 0.0
    n = norm(normal); e1 = norm(np.cross(n, [1, 0, 0.] if abs(n[0]) < 0.9 else [0, 1, 0.])); e2 = np.cross(n, e1)
    q = np.stack([P @ e1, P @ e2], 1); h = q[ConvexHull(q).vertices]
    return float(np.linalg.norm(h - np.roll(h, 1, 0), axis=1).sum())


def ring_sorted(P, normal):
    n = norm(normal); e1 = norm(np.cross(n, [1, 0, 0.] if abs(n[0]) < 0.9 else [0, 1, 0.])); e2 = np.cross(n, e1)
    c = P.mean(0); return P[np.argsort(np.arctan2((P - c) @ e2, (P - c) @ e1))]


def describe(V, J, tips, headc):
    """Everything measured on one assembled body in T-pose. V over all model vertices."""
    b = model(); R = regions(); T = b.skinT[b.ext[b.skinT].all(1)]
    lm = {n: V[i].copy() for n, (i, _) in landmark_ids().items()}
    bone = {n: bn for n, (_, bn) in landmark_ids().items()}
    f68 = gnm.landmarks(V[b.hm])
    lm['mouth'] = (f68[62] + f68[66]) / 2; bone['mouth'] = 'head'
    lm['headCenter'] = headc; bone['headCenter'] = 'head'
    for s in 'LR':
        lm['eye' + s] = J['eye' + s].copy(); bone['eye' + s] = 'head'
        k = np.linalg.norm(J['fing' + s] - J['hand' + s])
        lm['grip' + s] = lm['palm' + s] + np.array([0.1 * k, -0.2 * k, 0]); bone['grip' + s] = 'hand' + s
    inr = lambda *n: np.isin(R, [RI[x] for x in expand(list(n))])
    sub = lambda m: T[m[T].all(1)]
    tor = sub(inr('torso', 'thigh', 'neck') & (wsum(b.W, ['uaL', 'uaR']) < 0.25))
    Y = np.array([0, 1, 0.])
    def hsec(y, t=tor): return section(V, t, np.array([0, y, 0]), Y)
    top = V[b.skin, 1].max(); M = {'height': top, 'eyeHeight': J['eyeL'][1], 'hipHeight': J['hips'][1], 'shoulderHeight': J['uaL'][1],
                                   'shoulderWidth': J['uaL'][0] - J['uaR'][0]}
    def torso(n, y):
        P = hsec(y); M[n] = girth(P, Y); return P
    for n, y in (('chest', lm['chestPointL'][1]), ('waist', lm['waistSideL'][1]), ('hip', lm['hipSideL'][1])):
        P = torso(n, y); M[n + 'Width'] = np.ptp(P[:, 0]); M[n + 'Depth'] = np.ptp(P[:, 2])
    torso('underbust', lerp(lm['chestPointL'][1], lm['solar'][1], 0.8))
    nk = sub(b.ishead & (np.abs(on_body(gnm.head().V)[:, 0]) < 0.09))
    M['neck'] = min(girth(hsec(y, nk), Y) or 9 for y in np.linspace(lm['adamsApple'][1], lm['menton'][1], 5))
    M['girth'] = M['chestDepth'] / 2; M['inseam'] = lm['crotch'][1]
    L = lambda a, c: float(np.linalg.norm(J[a] - J[c]))
    M.update(upperArm=L('uaL', 'faL'), forearm=L('faL', 'handL'), thigh=L('thL', 'shL'), shin=L('shL', 'ftL'))
    M['armLength'] = M['upperArm'] + M['forearm']
    def limb(n, a, c, t, regs):
        ax = J[c] - J[a]; M[n] = girth(section(V, sub(inr(*regs)), J[a] + ax * t, ax), ax)
    limb('bicep', 'uaL', 'faL', 0.5, ['upperArmL', 'shoulderL', 'elbowL']); limb('wrist', 'faL', 'handL', 0.93, ['forearmL', 'wristL', 'handL'])
    limb('thighGirth', 'thL', 'shL', 0.4, ['thighL']); limb('calfGirth', 'shL', 'ftL', 0.3, ['shinL', 'kneeL'])
    limb('ankle', 'shL', 'ftL', 0.92, ['shinL', 'ankleL', 'footL'])
    hv = V[inr('handL', 'fingersL')]; M['handLength'] = hv[:, 0].max() - J['handL'][0]; M['handWidth'] = np.ptp(V[inr('handL'), 2])
    fv = V[inr('footL', 'toesL')]; M['footLength'] = np.ptp(fv[:, 2]); M['footWidth'] = np.ptp(fv[:, 0])
    hd = V[inr('scalp', 'face')]; M['headHeight'] = top - lm['menton'][1]; M['headWidth'] = np.ptp(hd[:, 0]); M['headDepth'] = lm['glabella'][2] - lm['occiput'][2]
    M['headGirth'] = girth(hsec(lm['forehead'][1] - 0.01, sub(inr('scalp', 'face'))), Y)
    M['ipd'] = L('eyeL', 'eyeR'); M['scale'] = top / 1.75
    curves = {n: V[i] for n, i in curve_ids().items()}
    return dict(landmarks=lm, lmbone=bone, measures={k: round(float(v), 4) for k, v in M.items()}, curves=curves, face68=f68,
                sockets=sockets(lm, J, M), colliders=colliders(V, J, lm, M, inr))


def _q(y, z):
    """Quaternion turning +y onto y and +z toward z."""
    y = norm(y); z = norm(np.asarray(z, float) - y * (np.asarray(z, float) @ y)); x = np.cross(y, z)
    return Rotation.from_matrix(np.stack([x, y, z], 1)).as_quat()


def sockets(lm, J, M):
    I = np.array([0, 0, 0, 1.]); S = {}
    def add(n, bone, p, q=I): S[n] = dict(bone=bone, pos=r4(p), rot=r4(q, 5))
    for s, g in (('L', 1), ('R', -1)):
        add('hand' + s, 'hand' + s, lm['grip' + s], _q([0, 0, 1], [g, 0, 0]))
        add('ear' + s, 'head', lm['earLobe' + s]); add('shoulder' + s, 'clav' + s, lm['acromion' + s])
        add('wrist' + s, 'fa' + s, J['hand' + s]); add('foot' + s, 'ft' + s, J['ft' + s])
        add('hip' + s, 'hips', lm['hipSide' + s] + [g * 0.02, 0.04 * M['scale'], 0])
    add('head', 'head', lm['crown']); add('face', 'head', (J['eyeL'] + J['eyeR']) / 2); add('eyes', 'head', lm['bridge'])
    add('mouth', 'head', lm['mouth']); add('neck', 'neck', (lm['c7'] + lm['suprasternal']) / 2)
    add('chest', 'chest2', lm['sternum'])
    add('back', 'chest2', [0, lm['sternum'][1], lm['c7'][2] - 0.02 * M['scale']], _q([0, 1, 0], [0, 0, -1]))
    add('hips', 'hips', J['hips']); add('belt', 'hips', [0, lm['navel'][1] - 0.05 * M['scale'], lm['navel'][2]])
    return S


def colliders(V, J, lm, M, inr):
    out = []
    def cap(bone, a, c, regs, k=0.95, t0=0.0, t1=1.0):
        a, c = np.asarray(a, float), np.asarray(c, float); P = V[inr(*regs)]
        ax = c - a; L = np.linalg.norm(ax); ax = ax / L
        t = (P - a) @ ax / L; r = np.linalg.norm(P - a - np.outer(t * L, ax), axis=1)
        r1 = np.percentile(r[(t > 0.25) & (t < 0.5)], 60) * k; r2 = np.percentile(r[(t > 0.6) & (t < 0.85)], 60) * k
        out.append(dict(bone=bone, a=r4(a + ax * L * t0, 3), b=r4(a + ax * L * t1, 3), r=round(float(r1), 3), r2=round(float(r2), 3)))
    for s in 'LR':
        cap('th' + s, J['th' + s], J['sh' + s], ['thigh' + s, 'knee' + s], 1.0, 0.15, 1.0)
        cap('sh' + s, J['sh' + s], J['ft' + s], ['shin' + s, 'knee' + s, 'ankle' + s])
        cap('ua' + s, J['ua' + s], J['fa' + s], ['upperArm' + s, 'shoulder' + s, 'elbow' + s])
        cap('fa' + s, J['fa' + s], J['hand' + s], ['forearm' + s, 'elbow' + s, 'wrist' + s])
        cap('hand' + s, J['hand' + s], lm['fingertip' + s], ['hand' + s, 'fingers' + s], 0.8, 0.1, 0.8)
    tor = V[inr('torso', 'thigh')]
    for bone, y in (('hips', lm['hipSideL'][1]), ('spine', lm['waistSideL'][1]), ('chest2', lm['chestPointL'][1])):
        P = tor[np.abs(tor[:, 1] - y) < 0.02 * M['scale']]
        wx = np.percentile(np.abs(P[:, 0]), 98); z0, z1 = np.percentile(P[:, 2], [2, 98])
        r = (z1 - z0) / 2; zc = (z0 + z1) / 2; e = max(wx - r, 0.01)
        out.append(dict(bone=bone, a=r4([-e, y, zc], 3), b=r4([e, y, zc], 3), r=round(float(r), 3)))
    out.append(dict(bone='neck', a=r4(J['neck'], 3), b=r4(J['head'], 3), r=round(M['neck'] / (2 * np.pi), 3)))
    c = lm['headCenter']; r = M['headWidth'] / 2; e = max(M['headDepth'] / 2 - r, 0.005)
    out.append(dict(bone='head', a=r4(c + [0, 0, -e], 3), b=r4(c + [0, 0, e * 0.5], 3), r=round(float(r * 1.05), 3)))
    return out
