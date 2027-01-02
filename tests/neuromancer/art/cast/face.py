# Faces of the leads: remixed expressions, asymmetry, lashes, eyes and the inside of the mouth.
import os, sys, math
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fig import *
import photo

def lr(a, b, w=1.0, asym=0.0): return {a: w * (1 + asym), b: w * (1 - asym)}
# Remixed shapes for leads. Each is (mix, target millimetres of the 99th percentile displacement or None).
# `asym` leans the two-sided ones toward one side of the face.
def recipe(a=.12):
    return {
        'aa': ({'AA_VI_10_aa': .8, 'AU_26_JawDrop': .25, 'AU_11_NasolabialDeepener': .3}, 17),
        'ee': ({'AA_VI_11_E': 1, **lr('AK_46_MouthStretchLeft', 'AK_47_MouthStretchRight', .35), 'AU_06_CheekRaiser': .25}, 9),
        'oh': ({'AA_VI_13_O': .8, 'AK_32_MouthFunnel': .35, 'HB_05_MouthDeflated': .12}, 13),
        'oo': ({'AA_VI_14_U': 1, 'AK_38_MouthPucker': .7, 'AK_32_MouthFunnel': .4, 'AU_26_JawDrop': .15}, 8),
        'mm': ({'AA_VI_01_PP': 1, 'AU_24_LipPressor': .2}, 5.5),
        'ff': ({'AA_VI_02_FF': 1}, 10),
        'ss': ({'AA_VI_07_SS': 1, 'AU_25_LipsPart': .3}, 8),
        'ch': ({'AA_VI_06_CH': 1, 'AK_32_MouthFunnel': .25}, 8.5),
        'blink': (lr('AK_09_EyeBlinkLeft', 'AK_10_EyeBlinkRight'), None),
        'smile': ({**lr('AK_44_MouthSmileLeft', 'AK_45_MouthSmileRight', 1, a), **lr('AK_07_CheekSquintLeft', 'AK_08_CheekSquintRight', .7, a), 'AU_06_CheekRaiser': .3}, 8),
        'frown': ({'AU_15_LipCornerDepressor': 1, 'AU_17_ChinRaiser': .25}, 6),
        'browDown': ({**lr('AK_01_BrowDownLeft', 'AK_02_BrowDownRight', 1, a), 'AU_04_BrowLowerer': .25, 'AU_07_LidTightener': .3}, 7),
        'browUp': ({**lr('AK_04_BrowOuterUpLeft', 'AK_05_BrowOuterUpRight', 1, a), 'AK_03_BrowInnerUp': .45, 'AU_02_OuterBrowRaiser': .3}, 7.5),
        'worry': ({'AK_03_BrowInnerUp': 1, **lr('AK_01_BrowDownLeft', 'AK_02_BrowDownRight', .35)}, 7),
        'squint': ({**lr('AK_19_EyeSquintLeft', 'AK_20_EyeSquintRight', 1, a), 'AU_07_LidTightener': .5}, 4),
        'wide': ({**lr('AK_21_EyeWideLeft', 'AK_22_EyeWideRight'), 'AU_05_UpperLidRaiser': .4}, 3.2),
        'smirk': ({'AK_44_MouthSmileLeft': 1, 'AK_28_MouthDimpleLeft': .5, 'AK_07_CheekSquintLeft': .5, 'AK_19_EyeSquintLeft': .4}, 7),
        'press': ({**lr('AK_36_MouthPressLeft', 'AK_37_MouthPressRight'), 'AK_40_MouthRollLower': .3}, 5.5),
        # extra shapes: cheeks, one raised brow, the upper lip, the jaw shifting aside, lids following the gaze
        'cheek': ({'AU_06_CheekRaiser': 1, **lr('AK_07_CheekSquintLeft', 'AK_08_CheekSquintRight', .5)}, 5),
        'brow1': ({'AK_04_BrowOuterUpLeft': 1, 'AU_02_L_OuterBrowRaiser': .3, 'AK_02_BrowDownRight': .4}, 7),
        'sneer': ({**lr('AK_48_MouthUpperUpLeft', 'AK_49_MouthUpperUpRight', .8, a), **lr('AK_50_NoseSneerLeft', 'AK_51_NoseSneerRight', .4, a)}, 4.5),
        'shift': ({'AK_24_JawLeft': .6, 'AK_33_MouthLeft': .6}, 4),
        'lookDown': (lr('AK_11_EyeLookDownLeft', 'AK_12_EyeLookDownRight'), 3.5),
        'lookUp': (lr('AK_17_EyeLookUpLeft', 'AK_18_EyeLookUpRight'), 3),
    }

class Keys:
    def __init__(s, raw):
        d = np.load(f'{WORK}/keys/{raw.name}.npz'); s.i = {str(n): i for i, n in enumerate(d['names'])}
        s.D = conv(d['D'].astype(np.float32)).astype(np.float32); s.at = np.full(len(raw.P), -1); s.at[d['idx']] = np.arange(len(d['idx']))
    def mix(s, mx, mm=None, k=1.0):
        o = sum(s.D[s.i[n]] * w for n, w in mx.items() if n in s.i)
        if mm:
            mag = np.percentile(np.linalg.norm(o, axis=1), 99.3) * 1000
            o = o * np.clip(mm * k / max(mag, .3), .4, 3.0)
        return o
    def on(s, m, o):
        i = s.at[m.w]; return np.where((i >= 0)[:, None], o[np.maximum(i, 0)], 0)

def has_keys(f): return os.path.exists(f'{WORK}/keys/{f.hraw.name}.npz')

def remix(f, asym=.12, gain=None, rest=None, k=1.0):
    """Replace the stock shapes with the lead set. gain: per-shape scale. rest: raw keys baked into the resting face."""
    if not has_keys(f): print('no keys for', f.hraw.name); return
    K = f.keys = Keys(f.hraw); R = recipe(asym); gain = gain or {}
    outs = [K.mix(mx, mm, f.fk) * gain.get(n, 1.0) * (1 if n == 'blink' else k) for n, (mx, mm) in R.items()]
    f.shapes = list(R)
    for m in (f.head, f.hair):
        if m is None: continue
        m.S = np.stack([K.on(m, o) for o in outs], 1).astype(float)
        m.S[ws(m.W, ('eyeL', 'eyeR')) > .5] = 0
    if rest: bake(f, rest)
    f.__dict__.pop('skull', None)

def bake(f, rest):
    o = f.keys.mix(rest)
    for m in (f.head, f.hair):
        if m is None: continue
        d = f.keys.on(m, o); d[ws(m.W, ('eyeL', 'eyeR')) > .5] = 0; m.P = m.P + d

def asym(f, nose=0., brow=0., mouth=0., jaw=0., cheek=0., chin=0., lid=0.):
    """Lopsidedness in millimetres. Positive values push toward the figure's left (+x) or lift that side."""
    ex, ey, ez = f.eye; k = f.fk; ly = f.lip[1]; mm = .001 * k
    def g(P):
        X, Y, Z = P[:, 0], P[:, 1], P[:, 2]; Q = P.copy()
        b = lambda x, y, z, r: np.exp(-(((X - x * k) ** 2 + (Y - y) ** 2 + (Z - z) ** 2) / (r * k) ** 2))
        Q[:, 0] += nose * mm * b(0, ey - .03 * k, ez + .03, .02)
        Q[:, 1] += brow * mm * (b(.035, ey + .02 * k, ez + .02, .018) - b(-.035, ey + .02 * k, ez + .02, .018))
        Q[:, 1] += mouth * mm * (b(.026, ly - .007, ez + .02, .016) - b(-.026, ly - .007, ez + .02, .016))
        Q[:, 0] += jaw * mm * (b(.05, ly - .03 * k, ez - .05, .035) + b(-.05, ly - .03 * k, ez - .05, .035))
        Q[:, 2] += cheek * mm * (b(.045, ey - .028 * k, ez, .022) - b(-.045, ey - .028 * k, ez, .022))
        Q[:, 0] += chin * mm * b(0, ly - .045 * k, ez + .02, .03)
        return Q
    for m in (f.head, f.hair):
        if m is None: continue
        ev = ws(m.W, ('eyeL', 'eyeR')) > .5; P2 = g(m.P); P2[ev] = m.P[ev]; m.P = P2
    if lid and hasattr(f, 'keys'): bake(f, {'AK_09_EyeBlinkLeft' if lid > 0 else 'AK_10_EyeBlinkRight': abs(lid)})
    for c in ('skull', '_front', '_radial'): f.__dict__.pop(c, None)

# ------------------------------------------------------------------ eyes
def opening(f):
    """Outline of each eye's opening, seen from the front. Returns {side: (xs, top, bottom)} in model space."""
    m = f.head; c = f.J[B['eyeL']]; R = .03 * f.fk; n = 240; out = {}
    for sd, sg in (('L', 1), ('R', -1)):
        c = f.J[B['eye' + sd]]
        X = np.c_[(m.P[:, 0] - c[0] + R) / (2 * R) * n, (c[1] + R - m.P[:, 1]) / (2 * R) * n]
        keep = ~f.t_mouth; F = m.F[keep]; ise = f.t_eye[keep]
        tid, _, zb = photo.zbuf(X, m.P[:, 2].astype(float), F, n, n)
        e = (tid >= 0) & ise[np.maximum(tid, 0)]
        cols = np.nonzero(e.sum(0) > 1)[0]
        if len(cols) < 8: continue
        top = np.array([np.argmax(e[:, i]) for i in cols]); bot = np.array([n - np.argmax(e[::-1, i]) for i in cols])
        xs = c[0] - R + (cols + .5) / n * 2 * R
        ty = c[1] + R - top / n * 2 * R; by = c[1] + R - bot / n * 2 * R
        out[sd] = (xs, ndimage.gaussian_filter1d(ty.astype(float), 4, mode='nearest'), ndimage.gaussian_filter1d(by.astype(float), 4, mode='nearest'))
    return out

def eyes(f, col=None, size=1.0):
    """Record what the shader needs to draw the eyes, and find their colour."""
    m = f.head; v = m.W[:, B['eyeL']] > .5
    if not v.any(): return
    c = f.J[B['eyeL']]; r = np.linalg.norm(m.P[v] - c, axis=1).mean()
    op = f.opening = opening(f)
    if 'L' not in op: return
    xs, ty, by = op['L']; i = len(xs) // 2
    if col is None: col = getattr(f, 'iris_col', None)
    if col is None:
        e = f.h_eye > .5; ys, xx = np.nonzero(e); cy, cx = ys.mean(), xx.mean(); R = (ys.max() - ys.min()) / 2
        yy, x2 = np.mgrid[0:f.S, 0:f.S]; d = np.hypot(yy - cy, x2 - cx) / R; col = np.median(f.himg[(d > .18) & (d < .3)], 0)
    col = hexc(col); col = col * min(1, .42 / max(float(lum(col)), .01))
    f.meta['eyes'] = [round(float(q), 5) for q in (r, ty[i] - c[1], by[i] - c[1], (xs[-1] - xs[0]) / 2, (xs[0] + xs[-1]) / 2 - c[0], size)]
    f.meta['iris'] = [round(float(q), 3) for q in col]

def lash_tex(f, col='#1c1410'):
    n = 256; K = 4; N = n * K; a = np.zeros((N, N), np.float32); r = np.random.default_rng(f.seed + 5)
    for i in range(64):
        u = (i + r.uniform(-.4, .4)) / 64; L = (.55 + .45 * max(0., math.sin(min(1, u * 1.15) * math.pi)) ** .7) * r.uniform(.75, 1.0)
        lean = (u - .4) * .12 + r.normal(0, .012); t = np.linspace(0, 1, 8)
        pts = np.c_[(.04 + u * .92 + lean * t ** 1.5) * N, (1 - t * L * .97) * N]
        for j in range(7): cv2.line(a, tuple(pts[j].astype(int)), tuple(pts[j + 1].astype(int)), 1.0, max(2, int(7 * (1 - t[j] * .8))), cv2.LINE_AA)
    a[int(N * .96):] = np.maximum(a[int(N * .96):], .9)
    a = np.clip(rs(a, n) * 1.8, 0, 1)
    sw = dict(c=np.ones((n, n, 3), np.float32) * hexc(col), n=np.zeros((n, n, 2), np.float32), r=.6, kind='lash', big=False, i=len(f.swatches), a=a, dim=n)
    f.swatches.append(sw); return sw

def lashes(f, length=.008, col='#1c1410', lower=.3):
    """Curved strips of lashes along the lids, riding on the lid vertices."""
    op = getattr(f, 'opening', None) or opening(f)
    if not op: return
    f.drop_lashes(); sw = lash_tex(f, col); sk = f.skull; tree = cKDTree(sk.P); k = f.fk
    for sd, sg in (('L', 1), ('R', -1)):
        if sd not in op: continue
        xs, ty, by = op[sd]; c = f.J[B['eye' + sd]]
        r = np.linalg.norm(f.head.P[f.head.W[:, B['eye' + sd]] > .5] - c, axis=1).mean()
        for upper in (True, False):
            if not upper and not lower: continue
            u = np.linspace(.06, .97, 14) if upper else np.linspace(.3, .92, 8)
            x = (xs[0] + (xs[-1] - xs[0]) * u) if sg > 0 else (xs[-1] - (xs[-1] - xs[0]) * u)
            y = np.interp(x, xs, ty if upper else by) + (.0004 if upper else -.0004)
            z = c[2] + np.sqrt(np.maximum(r * r - (x - c[0]) ** 2 - (y - c[1]) ** 2, 1e-6)) + .0006
            root = np.c_[x, y, z]
            prof = np.maximum(np.sin(np.clip(u * 1.1, 0, 1) * math.pi), 0) ** .6 * .6 + .4
            L = length * k * prof * (1 if upper else lower)
            d = norm(np.c_[(u - .35) * sg * .7, np.full_like(u, .25 if upper else -.6), np.ones_like(u)])
            G = np.stack([root + d * (L * t)[:, None] + np.array([0, (1 if upper else -.3) * .35, 0]) * (L * t * t)[:, None] for t in (0, .5, 1)])
            uv = np.stack(np.broadcast_arrays(u[None], np.array([0, .5, 1.])[:, None]), -1)
            m = f.grid(G, sw, 'head', uv=uv, N=np.broadcast_to(np.array([0, .3, 1.]), G.shape)); m.cut = True; m.tag = 'lash'
            # each lash follows the lid vertex nearest its root on its own side of the opening
            side_ = (sk.P[:, 1] > c[1] - .001) if upper else (sk.P[:, 1] < c[1] - .001)
            bl = sk.S[:, SHAPE_NAMES.index('blink'), 1]; side_ = (bl < -.0005) if upper else (bl > -.0003)
            cand = np.nonzero(side_ & (np.linalg.norm(sk.P - c, axis=1) < .035))[0]
            if len(cand) < 3: continue
            dd, ii = cKDTree(sk.P[cand]).query(root + (0, .0015 if upper else -.0015, 0), k=3); w = 1 / (dd + .001); w /= w.sum(1, keepdims=True)
            S = (sk.S[cand[ii]] * w[..., None, None]).sum(1); m.S = np.tile(S, (3, 1, 1))
            if upper:   # lashes swing down and in as the lid closes
                b = SHAPE_NAMES.index('blink'); off = G - G[0]
                m.S[:, b] += (off * np.array([-.1, -1.6, -.45]) + np.array([0, -.25, 0]) * (L[None, :, None] * np.array([0, .5, 1.])[:, None, None])).reshape(-1, 3)

# ------------------------------------------------------------------ mouth
def mouth(f, teeth='#cfc4ae', dark=1.0, steel=False):
    """Tone down the inside of the mouth: warmer, dimmer teeth and gums that fall into shadow."""
    m = f.h_mouth > .5
    if not m.any(): return
    a = f.himg; l = lum(a); sat = a.max(-1) - a.min(-1); q = f.S / 1024
    t = blur(((l > .33) & (sat < .32) & m).astype(np.float32), .8 * q + .3)
    depth = np.clip((f.lip[2] - f.hp[..., 2]) / f.fk, 0, .1)
    fall = (1 - .6 * ss(.015, .06, depth) * dark) * (1 - .35 * ss(.012, .028, np.abs(f.fx) / f.fk))
    mean = np.median(l[t > .5]) if (t > .5).sum() > 10 else .5
    rel = np.clip(l / mean, .3, 1.4)
    tooth = (a if steel else hexc(teeth) * rel[..., None] ** 1.3)
    gum = a * np.array([.8, .6, .6], np.float32)
    out = mix(gum, tooth, t) * fall[..., None]
    f.himg = np.where(m[..., None], np.clip(out, 0, 1), a).astype(np.float32)

def skin(f, pores=1.0, mottle=1.0, sharp=.5):
    """Finer life in the skin: mottling, pores and a little local contrast."""
    S = f.S; q = S / 1024; sk = f.hskin; a = f.himg
    n1 = noise(S, S, 10 * q, f.seed + 70); n2 = noise(S, S, 3 * q, f.seed + 71); n3 = noise(S, S, .7 * q + .2, f.seed + 72)
    tint = np.stack([1 + .012 * n1, 1 - .012 * n1 + .008 * n2, 1 - .008 * n1 + .01 * n2], -1)
    a = mix(a, a * (1 + (tint - 1) * mottle), sk)
    L = lum(a); hp = L - blur(L, 3 * q); a = a + (hp * sharp * sk)[..., None]
    f.himg = np.clip(a, 0, 1).astype(np.float32)
    zone = np.clip(.4 + f.blob(0, -.02, .02, .03, False) + f.blob(.035, -.03, .025, .02), 0, 1.2)
    pit = -ss(1.0, 2.2, n3) * zone
    f.hn = (f.hn + h2n(pit, .5 * pores) * (sk * (1 - getattr(f, 'lid', 0)))[..., None]).astype(np.float32)
    f.hrough = (f.hrough + (n2 * .025 + pit * -.05) * sk).astype(np.float32)

def wrinkles(f):
    """Where creases gather when the face moves, for the shader: stored in the spare mask channel.
    Above .5 the forehead and glabella (brows), below .5 the smile lines and crow's feet."""
    ex = f.eye[0] / f.fk; ly = (f.lip[1] - f.eye[1]) / f.fk
    fore = np.clip(f.blob(0, .045, .05, .022, False) * 1.3 + f.blob(0, .012, .012, .014, False) * 1.2, 0, 1)
    X = np.abs(f.fx) / f.fk; Y = f.fy / f.fk
    # nasolabial fold from beside the nose to beside the mouth
    p0, p1 = np.array([.02, -.035]), np.array([.034, ly - .02]); d = p1 - p0
    q = np.stack([X - p0[0], Y - p0[1]], -1); t = np.clip(q @ d / (d @ d), 0, 1); dist = np.linalg.norm(q - t[..., None] * d, axis=-1)
    fold = np.exp(-(dist / .009) ** 2) * ss(-.06, -.03, f.fz / f.fk)
    crow = f.blob(ex + .024, -.002, .012, .014) + f.blob(ex, -.016, .016, .007) * .8
    low = np.clip(fold + crow, 0, 1) * ~f.h_inner
    f.wrinkle = np.clip(.5 + .5 * fore * f.hskin - .5 * low * f.hskin, 0, 1).astype(np.float32)

# Per-lead direction for the face. `src` names the photograph when several bodies share one.
LEADS = {
    'case': dict(hires=1, asym=dict(nose=1.2, brow=1.5, mouth=1.0, cheek=1.0, lid=.08), rest={'AK_02_BrowDownRight': .3}, crease=.8),
    'molly': dict(hires=1, asym=dict(mouth=1.2, jaw=.8, chin=.8), lash=0, crease=.5, eyes=0),
    'finn': dict(hires=1, asym=dict(nose=2.5, brow=2.5, mouth=1.8, jaw=1.5, cheek=1.5, lid=.12), rest={'AU_17_ChinRaiser': .2}, crease=.8, teeth='#b8a67c', lash=.004, bump=.45),
    'armitage': dict(hires=1, asym=dict(brow=.6, mouth=.5), crease=.5, iris='#6f8aa0', bump=.6),
    'maelcum': dict(asym=dict(brow=1.5, mouth=1.2, cheek=1.0, nose=1.0), crease=.8, flat=.3),
    'ratz': dict(asym=dict(nose=3.5, brow=3, mouth=2.5, jaw=2.5, cheek=2.5, chin=2, lid=.18), rest={'AK_31_MouthFrownRight': .5, 'AK_24_JawLeft': .4}, crease=.8, steel=1, lash=.004, bump=.45),
    'jane': dict(asym=dict(brow=1.5, mouth=1.0, nose=.8), crease=.5, lash=.0075, iris='#4a2c18'),
    'linda': dict(asym=dict(brow=1.2, mouth=1.0, cheek=1.0, lid=.06), crease=.5, lash=.008, iris='#5f666c'),
    'deane': dict(asym=dict(brow=.8, mouth=.8), crease=.4, iris='#58708c', bump=.6, lash=.004),
    'riviera': dict(asym=dict(nose=3.0, brow=1.0, mouth=1.2), crease=.5, iris='#5e6a72', teeth='#e0d8c8'),
    'cath': dict(asym=dict(brow=1.2, mouth=1.2, cheek=1.0), crease=.5, lash=.0075),
    'ashpool': dict(asym=dict(nose=1.5, brow=2, mouth=1.5, lid=.15, jaw=1.0), crease=.8, teeth='#e4e0d4', lash=.004, bump=.45),
}
for a, b in (('case2', 'case'), ('molly2', 'molly'), ('molly5', 'molly'), ('maelcum2', 'maelcum'), ('linda2', 'linda'), ('riviera2', 'riviera')):
    LEADS[a] = {**LEADS[b], 'src': b, 'hires': 0}

def begin(f, name):
    """Before the figure is dressed: new shapes and the photograph."""
    L = LEADS.get(name)
    if not L: return
    f.lead = L
    remix(f, .12 + .1 * ((f.seed % 5) / 5))
    f.photographed = photo.apply(f, L.get('src', name), flat=L.get('flat', .5), bump=L.get('bump', 1.0))

def end(f, name):
    """After dressing."""
    L = LEADS.get(name)
    if not L: return
    asym(f, **L.get('asym', {}))
    if L.get('rest') and hasattr(f, 'keys'): bake(f, L['rest']); f.__dict__.pop('skull', None)
    skin(f, sharp=.25 if getattr(f, 'photographed', False) else .6)
    mouth(f, L.get('teeth', '#cfc4ae'), steel=bool(L.get('steel')))
    if L.get('eyes', 1):
        eyes(f, L.get('iris'))
        if L.get('lash', .005): lashes(f, L.get('lash', .005))
    else: f.drop_lashes()
    wrinkles(f); f.meta['crease'] = L.get('crease', .7); f.meta['lead'] = 1
    if L.get('hires'): f.hires = 1
