# Motion on the shared rig, for cutting, fitting and inspecting takes before they go into the library.
# A Take holds world rotations W (F, 26, 3, 3) and hip positions h (F, 3) in leg lengths, as anim.bin does.
import os, sys, json, glob
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, d) for d in ('../cast', '../art')]
from rig import BONES, PAR, NB, B, tpose, src_name
from pack import GAME, load

CACHE = os.environ.get('ANIM_SRC', '/tmp/c')
SWAP = [i if i < 6 else B[n[:-1] + ('R' if n[-1] == 'L' else 'L')] for i, n in enumerate(BONES)]
UPPER = np.array([0 if n.startswith(('th', 'sh', 'ft', 'toe', 'hips')) else 1. for n in BONES])


def tr(M): return np.swapaxes(M, -1, -2)
def rot(axis, a):
    a = np.asarray(a, float)
    return Rot.from_euler(axis, a.reshape(-1, 1) if a.ndim else a).as_matrix()
def quat(M): return Rot.from_matrix(M.reshape(-1, 3, 3)).as_quat().reshape(M.shape[:-2] + (4,))
def mat(q): return Rot.from_quat(q.reshape(-1, 4)).as_matrix().reshape(q.shape[:-1] + (3, 3))
def rvec(M): return Rot.from_matrix(M.reshape(-1, 3, 3)).as_rotvec().reshape(M.shape[:-2] + (3,))
def fromvec(v): return Rot.from_rotvec(np.asarray(v).reshape(-1, 3)).as_matrix().reshape(np.shape(v)[:-1] + (3, 3))
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def slerp(A, Bm, t):
    a, b = quat(A), quat(Bm); b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b)
    t = np.asarray(t, float)[..., None]
    return mat(a * (1 - t) + b * t)


def mean_rot(M):
    """Mean over the first axis."""
    q = quat(M); q = np.where((q * q[:1]).sum(-1, keepdims=True) < 0, -q, q)
    return mat(q.mean(0))


def to_local(W):
    L = W.copy(); L[:, 1:] = tr(W[:, PAR[1:]]) @ W[:, 1:]; return L


def to_world(L):
    W = L.copy()
    for j in range(1, NB): W[:, j] = W[:, PAR[j]] @ L[:, j]
    return W


def skeleton(name='starr'):
    m, _ = load(f'{GAME}/assets/cast/{name}.bin'); return np.array(m['J']).reshape(-1, 3)[:NB]


J0 = None
def ref():
    global J0
    if J0 is None: J0 = skeleton()
    return J0


class Take:
    def __init__(s, W, h, fps=30., **meta):
        s.W, s.h, s.fps, s.meta = np.asarray(W, float), np.asarray(h, float), float(fps), meta

    n = property(lambda s: len(s.W))
    d = property(lambda s: (len(s.W) - 1) / s.fps)
    t = property(lambda s: np.arange(len(s.W)) / s.fps)
    def copy(s, W=None, h=None, fps=None): return Take(s.W.copy() if W is None else W, s.h.copy() if h is None else h, fps or s.fps, **s.meta)

    def P(s, J=None):
        """Joint positions in metres on a skeleton."""
        J = ref() if J is None else J
        P = np.zeros((s.n, NB, 3)); P[:, 0] = s.h * J[0, 1]
        for j in range(1, NB): P[:, j] = P[:, PAR[j]] + s.W[:, PAR[j]] @ (J[j] - J[PAR[j]])
        return P

    def at(s, ts):
        x = np.clip(np.asarray(ts) * s.fps, 0, s.n - 1); i = np.minimum(x.astype(int), s.n - 2); f = x - i
        L = to_local(s.W)
        return s.copy(to_world(slerp(L[i], L[i + 1], f[:, None])), s.h[i] * (1 - f[:, None]) + s.h[i + 1] * f[:, None])

    def cut(s, a=0, b=None, fps=None):
        b = s.d if b is None else min(b, s.d); fps = fps or s.fps
        o = s.at(np.linspace(a, b, max(2, int(round((b - a) * fps)) + 1))); o.fps = fps; return o

    def warp(s, keys, fps=30):
        """keys: [(out seconds, source seconds)]."""
        k = np.array(keys, float); t = np.linspace(0, k[-1, 0], int(round(k[-1, 0] * fps)) + 1)
        o = s.at(np.interp(t, k[:, 0], k[:, 1])); o.fps = fps; return o

    def mirror(s):
        M = np.diag([-1., 1, 1]); return s.copy(M @ s.W[:, SWAP] @ M, s.h * [-1, 1, 1])

    def turn(s, a):
        R = rot('y', a); return s.copy(R @ s.W, s.h @ R.T)

    def yaw(s, bone='hips'):
        f = s.W[:, B[bone]] @ np.array([0, 0, 1.]); r = s.W[:, B[bone]] @ np.array([1., 0, 0])
        # the side axis is steadier than the facing when the body leans
        return np.arctan2(-r[:, 2], r[:, 0])

    def face(s, a=0, b=None, bone='hips'):
        y = s.yaw(bone)[int(a * s.fps):(int(b * s.fps) if b else None)]
        return s.turn(-np.arctan2(np.sin(y).mean(), np.cos(y).mean()))

    def centre(s, k=1., at=None):
        h = s.h.copy(); c = h[:, [0, 2]].mean(0) if at is None else h[at, [0, 2]]
        h[:, [0, 2]] = (h[:, [0, 2]] - c) * k; return s.copy(h=h)

    def loop(s, k=.8):
        k = max(2, min(int(k * s.fps), s.n // 4)); n = s.n - k
        L = to_local(s.W); L2, h2 = L[:n].copy(), s.h[:n].copy(); w = ss(0, 1, np.arange(k) / k)
        L2[:k] = slerp(L[n:], L[:k], w[:, None]); h2[:k] = s.h[n:] * (1 - w[:, None]) + s.h[:k] * w[:, None]
        return s.copy(to_world(np.concatenate([L2, L2[:1]])), np.concatenate([h2, h2[:1]]))

    def smooth(s, sig=1.):
        q = quat(to_local(s.W))
        for i in range(1, s.n): q[i][(q[i] * q[i - 1]).sum(-1) < 0] *= -1
        return s.copy(to_world(mat(ndimage.gaussian_filter1d(q, sig, axis=0, mode='nearest'))), ndimage.gaussian_filter1d(s.h, sig, axis=0, mode='nearest'))

    def amp(s, k, mask=None, about=None):
        """Scale how far each joint strays from its mean (or from the first frame)."""
        L = to_local(s.W); M = L[0] if about == 0 else mean_rot(L)
        k = np.broadcast_to(k, (NB,)) * (1 if mask is None else mask) + (0 if mask is None else 1 - mask)
        return s.copy(to_world(slerp(np.broadcast_to(M, L.shape), L, np.broadcast_to(k, L.shape[:2]))))

    def bend(s, bone, axis, a):
        """Turn one joint in its own frame."""
        L = to_local(s.W); L[:, B[bone]] = L[:, B[bone]] @ rot(axis, a); return s.copy(to_world(L))

    def grip(s, side, c):
        L = to_local(s.W); g = 1 if side == 'L' else -1; c = np.broadcast_to(c, (s.n,))
        L[:, B['fing' + side]] = rot('z', -g * c * 1.35); L[:, B['fing2' + side]] = rot('z', -g * c * 1.5)
        return s.copy(to_world(L))

    def attend(s, most=.35, pitch=.2, keep=.5):
        """Keep the face toward whoever is being spoken to."""
        W = s.W.copy()
        f = W[:, 5] @ np.array([0, 0, 1.]); y = np.arctan2(f[:, 0], f[:, 2])
        fix = most * np.tanh((y - np.median(y)) / most) - y
        for j, k in ((4, .5), (5, 1.)): W[:, j] = rot('y', fix * k) @ W[:, j]
        f = W[:, 5] @ np.array([0, 0, 1.]); p = np.arcsin(np.clip(f[:, 1], -1, 1))
        side = np.stack([f[:, 2], 0 * p, -f[:, 0]], 1); side /= np.linalg.norm(side, axis=1, keepdims=True)
        lift = (p - pitch * np.tanh((p - np.median(p) * keep) / pitch))[:, None] * side
        for j, k in ((4, .5), (5, 1.)): W[:, j] = fromvec(lift * k) @ W[:, j]
        return s.copy(W)

    def ground(s, J=None):
        """Shift the hips so the lowest foot rests where it does at rest."""
        J = ref() if J is None else J; P = s.P(J)
        low = np.minimum(P[:, B['ftL'], 1], P[:, B['ftR'], 1]); toe = np.minimum(P[:, B['toeL'], 1], P[:, B['toeR'], 1])
        d = min(np.percentile(low, 10) - J[B['ftL'], 1], np.percentile(toe, 10) - J[B['toeL'], 1])
        h = s.h.copy(); h[:, 1] -= d / J[0, 1]; return s.copy(h=h)

    def speed(s, bones=('handL', 'handR', 'head', 'ftL', 'ftR')):
        P = s.P(); rel = P[:, [B[b] for b in bones]] - P[:, :1]
        return np.linalg.norm(np.gradient(rel, axis=0), axis=2).sum(1) * s.fps


# ------------------------------------------------------------------ sources
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])
_bind = {}


def _split(M):
    R = M[..., :3, :3] / np.linalg.norm(M[..., :3, :3], axis=-2, keepdims=True)
    return C @ R @ C.T, M[..., :3, 3] @ C.T


def rb(src):
    g = src[0]
    if g not in _bind:
        names = [src_name(x) for x in BONES] + ['Bip01 L Finger1', 'Bip01 L Finger4', 'Bip01 L Finger22', 'Bip01 R Finger1', 'Bip01 R Finger4', 'Bip01 R Finger22']
        R, P = _split(np.load(f'{CACHE}/mocap/bind_{g}.npz')['M'])
        T, TJ = tpose(P[:NB], lambda n: P[names.index(n)]); _bind[g] = (tr(R[:NB]) @ tr(np.array(T)), P[0, 1], np.array(TJ))
    K, y0, TJ = _bind[g]
    z = np.load(f'{CACHE}/mocap/{src}.npz'); R, P = _split(z['M'].astype(float))
    return Take(R @ K, P[:, 0] / y0, float(z['fps']), src=src)


SOMA = {'hips': 'Hips', 'spine': 'Spine1', 'chest': 'Spine2', 'chest2': 'Chest', 'neck': 'Neck1', 'head': 'Head'}
for _s, _w in (('L', 'Left'), ('R', 'Right')):
    for _a, _b in zip(('clav', 'ua', 'fa', 'hand', 'th', 'sh', 'ft', 'toe'), ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'Leg', 'Shin', 'Foot', 'ToeBase')): SOMA[_a + _s] = _w + _b
_cal = None


def _soma(name):
    sk = np.load(f'{CACHE}/gen/_skeleton.npz'); I = {str(n): i for i, n in enumerate(sk['names'])}
    z = np.load(f'{CACHE}/gen/{name}.npz'); G, P = z['R'].astype(float), z['P'].astype(float)
    W = np.tile(np.eye(3), (len(G), NB, 1, 1))
    for b, n in SOMA.items(): W[:, B[b]] = G[:, I[n]]
    W[:, B['neck']] = slerp(G[:, I['Neck1']], G[:, I['Neck2']], np.full(len(G), .5))
    for s in 'LR': W[:, B['fing' + s]] = W[:, B['fing2' + s]] = W[:, B['hand' + s]]
    # our hips sit between the thigh joints
    hip = (P[:, I['LeftLeg']] + P[:, I['RightLeg']]) / 2
    return W, hip, P, I, sk, z


def calibration():
    """The fixed difference between SOMA's neutral trunk and shoulders and ours, measured on standing takes."""
    global _cal
    if _cal is not None: return _cal
    path = f'{HERE}/gen/cal.json'
    if os.path.exists(path):
        c = json.load(open(path)); _cal = (fromvec(np.array(c['r'])), c['k'], c['o']); return _cal
    acc = []
    for f in sorted(glob.glob(f'{CACHE}/gen/g_idle*.npz')):
        W, hip, P, I, sk, _ = _soma(os.path.basename(f)[:-4]); t = Take(W, hip).face(); acc.append(t.W[::5])
    ours = np.concatenate([rb(n).face().W[::3] for n in ('m_idle_neutral_04', 'm_idle_neutral_07', 'm_idle_waiting_01')])
    A, O = mean_rot(np.concatenate(acc)), mean_rot(ours)
    cal = np.tile(np.eye(3), (NB, 1, 1))
    for j in (0, 1, 2, 3, 4, 5, 6, 12): cal[j] = tr(A[j]) @ O[j]
    # a few takes say little about how far the head tips; keep half of it
    for j in (4, 5): cal[j] = slerp(np.eye(3), cal[j], .6)
    # keep left and right alike
    M = np.diag([-1., 1, 1])
    for j in range(6): cal[j] = slerp(cal[j], M @ cal[j] @ M, .5)
    cal[6] = slerp(cal[6], M @ cal[12] @ M, .5); cal[12] = M @ cal[6] @ M
    sk = np.load(f'{CACHE}/gen/_skeleton.npz'); I = {str(n): i for i, n in enumerate(sk['names'])}; R = sk['rest']
    leg = R[I['LeftLeg'], 1] - R[I['LeftFoot'], 1]; J = ref(); ours_leg = J[B['thL'], 1] - J[B['ftL'], 1]
    k = ours_leg / leg
    # SOMA ankle height on the floor
    ank = np.median(np.concatenate([np.load(f)['P'][:, I['LeftFoot'], 1] for f in sorted(glob.glob(f'{CACHE}/gen/g_idle*.npz'))]))
    o = (J[B['ftL'], 1] - ank * k + (J[0, 1] - J[B['thL'], 1])) / J[0, 1]
    json.dump(dict(r=rvec(cal).round(4).tolist(), k=round(float(k / J[0, 1]), 4), o=round(float(o), 4)), open(path, 'w'))
    return calibration()


def gen(name):
    W, hip, P, I, sk, z = _soma(name); cal, k, o = calibration()
    # corrections apply to each joint's own frame; limbs keep their world directions
    W2 = W.copy()
    for j in (0, 1, 2, 3, 4, 5, 6, 12): W2[:, j] = W[:, j] @ cal[j]
    h = hip * k; h[:, 1] += o
    t = Take(W2, h, 30, src=name, score=float(z['score']), text=str(z['text']))
    return t.grip('L', .3).grip('R', .3)


def lib(name, path=None):
    m, d = load(path or f'{GAME}/assets/anim/anim.bin'); c = m['clips'][name]
    Q = np.frombuffer(d[m['q'][0]:m['q'][0] + m['q'][1] * 2], '<i2').reshape(-1, NB, 4)[c['o']:c['o'] + c['n']] / 32767.
    H = np.frombuffer(d[m['h'][0]:m['h'][0] + m['h'][1] * 2], '<i2').reshape(-1, 3)[c['o']:c['o'] + c['n']] / 32767. * 4
    return Take(to_world(mat(Q)), H, (c['n'] - 1) / c['d'], src=name)


def get(name):
    if name.startswith(('m_', 'f_')): return rb(name)
    if name.startswith(('g_', 'a_')): return gen(name)
    return lib(name)


# ------------------------------------------------------------------ a quick look
def sheet(takes, out, n=8, cell=150, views=(.6, 1.57)):
    """Stick figures: left limbs red, right limbs blue."""
    from PIL import Image, ImageDraw
    cols = n * len(views) if len(views) == 1 else n
    S = Image.new('RGB', (cell * cols, cell * len(takes) * len(views)), (24, 24, 28)); d = ImageDraw.Draw(S)
    for r, (label, t) in enumerate(takes):
        P = t.P(); idx = np.linspace(0, t.n - 1, n).round().astype(int)
        for v, a in enumerate(views):
            el = float(os.environ.get('EL', 0)); R = rot('x', el) @ rot('y', -a); sc = cell / 2.3
            for c, i in enumerate(idx):
                x0, y0 = c * cell, (r * len(views) + v) * cell
                Q = P[i] @ R.T; pt = lambda p: (x0 + cell / 2 + p[0] * sc, y0 + cell - 12 - el * cell * .35 - p[1] * sc)
                d.line([(x0, y0 + cell - 12), (x0 + cell, y0 + cell - 12)], fill=(70, 70, 70))
                for j in sorted(range(1, NB), key=lambda j: Q[j, 2]):
                    nm = BONES[j]; col = (255, 110, 90) if nm.endswith('L') else (90, 160, 255) if nm.endswith('R') else (230, 230, 230)
                    d.line([pt(Q[PAR[j]]), pt(Q[j])], fill=col, width=3)
                hc = P[i, 5] + t.W[i, 5] @ np.array([0, .09, .02]); nose = hc + t.W[i, 5] @ np.array([0, 0, .16])
                hx, hy = pt(hc @ R.T); rr = .1 * sc; d.ellipse([hx - rr, hy - rr, hx + rr, hy + rr], outline=(230, 230, 230), width=2)
                d.line([(hx, hy), pt(nose @ R.T)], fill=(255, 255, 0), width=2)
                d.text((x0 + 2, y0 + cell - 11), f'{i / t.fps:.2f}', fill=(150, 150, 150))
            d.text((2, (r * len(views) + v) * cell + 2), label, fill=(255, 255, 0))
    S.save(out, quality=85)


if __name__ == '__main__':
    out, names = sys.argv[1], sys.argv[2:]
    L = []
    for nm in names:
        fs = sorted(glob.glob(f'{CACHE}/gen/{nm}_*.npz')) if nm[:2] in ('g_', 'a_') and not os.path.exists(f'{CACHE}/gen/{nm}.npz') else [nm]
        for f in fs:
            k = os.path.basename(f)[:-4] if f.endswith('.npz') else f
            t = get(k)
            if k[:2] in ('m_', 'f_'): t = t.centre().face()
            L.append((f"{k} {t.meta.get('score', 0):.2f} {t.meta.get('text', '')[9:]}", t))
    sheet(L, out, views=(float(os.environ.get('V', .7)),), n=int(os.environ.get('N', 8)), cell=int(os.environ.get('S', 130)))
