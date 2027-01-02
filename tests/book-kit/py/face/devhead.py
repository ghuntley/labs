"""Development head for the face harness, used until (or instead of) a cast figure.

Builds an original statistical face on Google GNM v4 (Apache-2.0) with every channel of core/rig.js.
Borrows geometry helpers and generic skin textures from tests/the-matrix/cast/build.
  sh tools/face/devhead.sh [m]      -> /tmp/kit/lib/face/<name>.bin + textures
"""
import os, sys, types, functools
import numpy as np, cv2

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '../../../..'))
OUT = os.environ.get('FACE_LIB', '/tmp/kit/lib/face')
TEX = os.path.join(REPO, 'games/the-matrix/assets/cast/skin')
os.environ.setdefault('MX_OUT', OUT); os.environ.setdefault('MX_CACHE', '/tmp/kit/work/face-cache')
sys.dont_write_bytecode = True
sys.path[:0] = [os.path.join(HERE, '..'), os.path.join(REPO, 'tests/the-matrix/cast/build')]
for n in ('body', 'topo'): sys.modules[n] = types.ModuleType(n)
sys.modules['body'].body = sys.modules['body'].corr = sys.modules['body'].from_mh = None
from geo import *
import gnm, lids, lashes, teeth, people, skin
from kitpack import Pack

H = gnm.head(); X = gnm.xr()
SKIN_T = lids.skin_tris()
sys.modules['topo'].head_topo = lambda: types.SimpleNamespace(vid=np.arange(len(H.V)), wtris=lambda i: SKIN_T)

HEADS = {
    'm': dict(male=1, eth={'wh': 0.8, 'me': 0.2}, seed=412, adj=dict(jaw=0.5, cheek=-0.7, cheekb=0.7, chinout=0.4, browout=0.4, noseout=0.3),
              skin='m_mid', brow=0, hair='#3a2a20', stubble=0.45, iris=[0.16, 0.10, 0.05], age=0.35, hairlen=1.0),
}


# Calibration shared with py/cast/faces.py, so a performance tuned here carries over to cast heads.
JAW = 1.05 # share of the model's jaw drop that counts as jawOpen = 1


def _sided(table):
    out = {}
    for k, v in table.items():
        for S, s in (('L', 'l'), ('R', 'r')):
            out[k + S] = {n.replace('#', s): w for n, w in v.items()}
    return out


# channel -> {OpenXR shape or '@semantic': weight}
SHAPES = {
    **_sided({
        'eyeWide': {'upper_lid_raiser_#': 1.0},
        'eyeSquint': {'lid_tightener_#': 1.1},
        'browDown': {'brow_lowerer_#': 1.0},
        'browOuterUp': {'outer_brow_raiser_#': 1.2},
        'browInnerUp': {'inner_brow_raiser_#': 1.1},
        'cheekSquint': {'cheek_raiser_#': 1.1},
        'noseSneer': {'nose_wrinkler_#': 0.9},
        'mouthSmile': {'lip_corner_puller_#': 0.8, 'cheek_raiser_#': 0.25},
        'mouthFrown': {'lip_corner_depressor_#': 1.2},
        'mouthDimple': {'dimpler_#': 1.0},
        'mouthStretch': {'lip_stretcher_#': 1.25},
        'mouthPress': {'lip_pressor_#': 1.4},
        'mouthLowerDown': {'lower_lip_depressor_#': 0.9},
        'mouthUpperUp': {'upper_lip_raiser_#': 0.8},
    }),
    'eyeLookUp': {'eyes_look_up': 1.5}, 'eyeLookDown': {'eyes_look_down': 1.0},
    'eyeLookLeft': {'eyes_look_left': 1.2}, 'eyeLookRight': {'eyes_look_right': 1.2},
    'browInnerUp': {'inner_brow_raiser': 1.1},
    'cheekPuff': {'cheek_puff': 0.9}, 'cheekSuck': {'cheek_suck': 1.2},
    'jawOpen': {'jaw_drop': JAW}, 'jawLeft': {'jaw_sideways_left': 1.0}, 'jawRight': {'jaw_sideways_right': 1.0},
    'jawForward': {'jaw_thrust': 1.0},
    'mouthClose': {'lips_toward': JAW},
    'mouthFunnel': {'lip_funneler': 0.7, 'lip_pucker': 0.15},
    'mouthPucker': {'lip_pucker': 0.8},
    'mouthLeft': {'mouth_left': 0.6}, 'mouthRight': {'mouth_right': 0.6},
    'mouthRollLower': {'lip_suck_lb': 1.3, 'lip_suck_rb': 1.3}, 'mouthRollUpper': {'lip_suck_lt': 1.3, 'lip_suck_rt': 1.3},
    'mouthShrugLower': {'chin_raiser_b': 0.8}, 'mouthShrugUpper': {'chin_raiser_t': 0.7},
    'lipTighten': {'lip_tightener': 1.0},
    'neckTension': {'@platysma': 0.8},
    'tongueOut': {'tongue_out': 0.6}, 'tongueUp': {'tongue_up': 0.4},
}

# Visemes: complete mouth poses at conversational strength.
VISEMES = {
    'PP': {'lip_pressor': 1.3, 'lip_suck': 0.35, 'chin_raiser_b': 0.15},
    'FF': {'jaw_drop': 0.05, 'lip_suck_lb': 1.1, 'lip_suck_rb': 1.1, 'upper_lip_raiser': 0.35, 'chin_raiser_b': 0.3},
    'TH': {'jaw_drop': 0.12, 'tongue_out': 0.35, 'upper_lip_raiser': 0.25, 'lower_lip_depressor': 0.2, 'lip_stretcher': 0.15},
    'DD': {'jaw_drop': 0.13, 'tongue_up': 0.3, 'upper_lip_raiser': 0.25, 'lower_lip_depressor': 0.25, 'lip_stretcher': 0.25},
    'kk': {'jaw_drop': 0.17, 'upper_lip_raiser': 0.25, 'lower_lip_depressor': 0.25, 'lip_stretcher': 0.3, 'tongue_down': 0.1},
    'CH': {'jaw_drop': 0.08, 'lip_funneler': 0.4, 'upper_lip_raiser': 0.3, 'lower_lip_depressor': 0.25, 'lip_pucker': 0.1},
    'SS': {'jaw_drop': 0.04, 'lip_stretcher': 0.3, 'lower_lip_depressor': 0.4, 'upper_lip_raiser': 0.35, 'dimpler': 0.15},
    'nn': {'jaw_drop': 0.15, 'tongue_up': 0.35, 'lower_lip_depressor': 0.2, 'upper_lip_raiser': 0.25, 'lip_stretcher': 0.2},
    'RR': {'jaw_drop': 0.1, 'lip_funneler': 0.25, 'lip_pucker': 0.25, 'upper_lip_raiser': 0.15, 'lower_lip_depressor': 0.1},
    'aa': {'jaw_drop': 0.45, 'lower_lip_depressor': 0.2, 'upper_lip_raiser': 0.3, 'lip_stretcher': 0.2},
    'E': {'jaw_drop': 0.18, 'lip_stretcher': 0.4, 'lip_corner_puller': 0.12, 'lower_lip_depressor': 0.2, 'upper_lip_raiser': 0.25},
    'I': {'jaw_drop': 0.1, 'lip_stretcher': 0.4, 'lip_corner_puller': 0.18, 'lower_lip_depressor': 0.25, 'upper_lip_raiser': 0.3},
    'O': {'jaw_drop': 0.22, 'lip_funneler': 0.35, 'lip_pucker': 0.15, 'upper_lip_raiser': 0.15},
    'U': {'jaw_drop': 0.08, 'lip_pucker': 0.5, 'lip_funneler': 0.25},
}

# Correctives: name -> ([drivers], mode, {shape: weight}). Applied with weight = product of the drivers.
CORRECTIVES = {}
for S, s in (('L', 'l'), ('R', 'r')):
    CORRECTIVES[f'c_jaw_smile{S}'] = (['jawOpen', 'mouthSmile' + S], {'lip_corner_puller_' + s: -0.25, 'lip_stretcher_' + s: 0.2})
    CORRECTIVES[f'c_funnel_smile{S}'] = (['mouthFunnel', 'mouthSmile' + S], {'lip_corner_puller_' + s: -0.2, f'lip_funneler_{s}t': -0.15, f'lip_funneler_{s}b': -0.15})
    CORRECTIVES[f'c_brow_{S}'] = (['browInnerUp', 'browDown' + S], {'inner_brow_raiser_' + s: 0.25})
CORRECTIVES['c_jaw_funnel'] = (['jawOpen', 'mouthFunnel'], {'lip_funneler': -0.25, 'lip_pucker': 0.1})
CORRECTIVES['c_jaw_pucker'] = (['jawOpen', 'mouthPucker'], {'lip_pucker': -0.3, 'lip_funneler': 0.15})



@functools.lru_cache(None)
def semantic(name): return H.delta(gnm.expression(name))


def mix(spec):
    xr = {k: w for k, w in spec.items() if not k.startswith('@')}
    d = X.xr(xr) if xr else np.zeros_like(H.V)
    for k, w in spec.items():
        if k.startswith('@'): d = d + semantic(k[1:]) * w
    d[H.g('eyes')] = 0
    return d


def shapes(V, J):
    S = {k: mix(v) for k, v in {**SHAPES, **VISEMES}.items()}
    for k, (_, v) in CORRECTIVES.items(): S[k] = mix(v)
    D = lids.close(V, J, X.xr({'eyes_closed': 1.0})); D[H.g('eyes')] = 0
    k = ss(-0.006, 0.006, H.V[:, 0])[:, None]
    S['eyeBlinkL'] = D * k; S['eyeBlinkR'] = D * (1 - k)
    D = np.zeros_like(H.V)
    for sg in (1, -1):
        w = np.exp(-(((H.V - [sg * 0.016, 0.262, 0.128]) / [0.008, 0.008, 0.012]) ** 2).sum(1)) * H.g('skin')
        D += w[:, None] * [sg * 0.0028, 0.0012, -0.0005]
    S['nostrilDilate'] = D
    return S


def mouth_colors():
    """Per-vertex colour of teeth, gums and tongue, dimming with depth."""
    V = H.V; col = np.tile([0.42, 0.16, 0.15], (len(V), 1)); rng = np.random.default_rng(7)
    for i, o, out, tan, up in teeth.each_tooth():
        P = V[i]; a = (P - o) @ tan; a = a / max(np.abs(a).max(), 1e-4)
        h = (P[:, 1] - P[:, 1].min()) / max(np.ptp(P[:, 1]), 1e-4); cr = 1 - h if up else h
        c = lerp(np.array([0.66, 0.57, 0.46]), np.array([0.76, 0.71, 0.63]), ss(0.1, 0.6, cr)[:, None])
        col[i] = c * ((1 - 0.18 * np.abs(a) ** 2.5) * rng.uniform(0.96, 1.03))[:, None]
    col[H.g('tongue')] = [0.40, 0.17, 0.16]
    depth = ss(0.08, 0.124, V[:, 2]); side = 1 - 0.4 * ss(0.012, 0.03, np.abs(V[:, 0]))
    low = np.where(H.g('lower_teeth_and_gums'), 0.85, 1.0)
    return (col * ((0.15 + 0.85 * depth) * side * low)[:, None]) ** 2.2


def load4(n):
    a = load_img(f'{TEX}/{n}.webp'); h = a.shape[0] // 2
    return np.concatenate([a[:h], a[h:, :, :1]], -1).astype(float)


def textures(name, R):
    n = 2048
    up = lambda a: cv2.resize(a.astype(np.float32), (n, n), interpolation=cv2.INTER_CUBIC).astype(float)
    m = skin.hmap(n); P = m.bake(H.V, m.ST)
    alb = up(load_img(f'{TEX}/{R["skin"]}.webp'))
    h0, h1, h2, h3, h4, h5 = (load4(f'h{i}') for i in range(6))
    pores = load4('pores')
    lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - 0.055)
    c = lin(alb)
    tile = np.tile(pores, (24, 24, 1)); tile = cv2.resize(tile.astype(np.float32), (n, n), interpolation=cv2.INTER_AREA).astype(float)
    ext = up(h0[..., 2]) > 0.2
    hair = lin(hexc(R['hair']))
    scalp = np.clip(up(h2[..., 0]) * 1.1, 0, 1) ** 1.3
    beard = np.clip(up(h2[..., 1]) * R['stubble'] * (0.8 + 0.8 * tile[..., 3]), 0, 1)
    b = R['brow']; strip = h5[(b // 4) * 256:(b // 4 + 1) * 256, :, b % 4]
    cx = ((P[..., 0] + 0.07) / 0.14 * 1024).astype(np.float32); cy = ((1 - (P[..., 1] - 0.300) / 0.035) * 256).astype(np.float32)
    brow = cv2.remap(strip.astype(np.float32), cx, cy, cv2.INTER_LINEAR, borderValue=0) * (P[..., 2] > 0.07)
    c = c * (0.96 + 0.08 * tile[..., 2:3])
    c = lerp(c, lerp(c * 0.5, hair, 0.85), scalp[..., None])
    c = lerp(c, lerp(c * [0.55, 0.54, 0.56], hair + 0.008, 0.72), (beard * 0.9)[..., None])
    c = lerp(c, lerp(hair, c * 0.25, 0.25), (np.clip(brow, 0, 1) * 0.92)[..., None])
    inside = (~ext) & (np.abs(P[..., 0]) < 0.045) & (np.abs(P[..., 1] - 0.235) < 0.03)
    dp = ss(0.075, 0.125, P[..., 2] + np.abs(P[..., 0]) * 0.6)
    c = np.where(inside[..., None], lerp(np.array([0.02, 0.005, 0.004]), np.array([0.16, 0.04, 0.035]), dp[..., None]), c)
    save_img(srgb(c), f'{OUT}/{name}_a.webp', 93)
    hm = np.maximum(scalp, beard)
    nx = (up(h1[..., 0]) * 2 - 1) + (tile[..., 0] * 2 - 1) * 0.35 * ext * (1 - up(h3[..., 0]))
    ny = (up(h1[..., 1]) * 2 - 1) + (tile[..., 1] * 2 - 1) * 0.35 * ext * (1 - up(h3[..., 0]))
    nr = norm(np.stack([nx, ny, np.ones_like(nx)], -1)) * 0.5 + 0.5
    save_img(nr, f'{OUT}/{name}_n.webp', 92)
    small = lambda a: cv2.resize(a.astype(np.float32), (1024, 1024), interpolation=cv2.INTER_AREA)
    rough = np.clip(np.maximum(h0[..., 1], 0.42) + 0.3 * small(hm) + 0.3 * small(brow), 0.2, 1)
    save_img(np.stack([h0[..., 0], rough, h0[..., 2]], -1), f'{OUT}/{name}_m.webp', 92)
    save_img(h4[..., :3], f'{OUT}/{name}_w.webp', 90)
    # eye
    e = load_img(f'{TEX}/eye.webp').astype(float); S = len(e)
    g = (np.arange(S) + 0.5) / S - 0.5; u, v = np.meshgrid(g, -g); r = np.hypot(u, v)
    iris = np.array(R['iris']); inner = iris * [1.5, 1.1, 0.7]
    ic = lerp(iris, inner, e[..., 1:2] * 0.7) * (e[..., 0:1] * 2)
    ic = ic * (1 - 0.75 * ss(0.2, 0.25, r))[..., None]
    ic = lerp(np.array([0.004, 0.004, 0.004]), ic, ss(0.08, 0.095, r)[..., None])
    scl = np.array([0.62, 0.57, 0.53]) * (1 - 0.35 * ss(0.28, 0.5, r))[..., None]
    scl = lerp(scl, np.array([0.5, 0.25, 0.22]), (e[..., 2] * 0.35 + 0.3 * ss(0.36, 0.5, r))[..., None])
    save_img(srgb(lerp(ic, scl, ss(0.24, 0.265, r)[..., None])), f'{OUT}/{name}_e.webp', 92)
    l = load_img(f'{TEX}/lash.webp')[..., 0]
    save_img(np.dstack([np.full_like(l, 0.06), np.full_like(l, 0.045), np.full_like(l, 0.04), l]), f'{OUT}/{name}_l.webp', 92)


def hair_mesh(V, N, R, count=6000, seed=3):
    """Short groomed hair: a dark under-shell and tapered strand cards grown from the scalp."""
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(seed)
    T0 = H.V; hl = skin.hairline(T0)
    ok = H.g('skin_exterior') & ~H.g('ears') & (hl > 0.0)
    tri = SKIN_T[ok[SKIN_T].all(1)]
    a, b, c = V[tri[:, 0]], V[tri[:, 1]], V[tri[:, 2]]
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1) * (0.3 + 0.7 * ss(0.0, 0.015, hl[tri].mean(1)))
    pick = rng.choice(len(tri), count, p=area / area.sum())
    r1, r2 = np.sqrt(rng.random(count))[:, None], rng.random(count)[:, None]
    w = np.concatenate([1 - r1, r1 * (1 - r2), r1 * r2], 1)
    at = lambda X: (X[tri[pick]] * w[..., None]).sum(1)
    root, n0, t0 = at(V), norm(at(N)), at(T0)
    edge = skin.hairline(t0)
    ext = np.where(H.g('skin_exterior') & ~H.g('ears'))[0]; tree = cKDTree(V[ext])
    K = 7; L0 = R['hairlen']
    top = ss(0.325, 0.38, t0[:, 1]); inner = ss(-0.002, 0.022, edge)
    length = (0.016 + 0.045 * top) * L0 * rng.uniform(0.75, 1.2, count) * (0.5 + 0.5 * inner)
    # flow away from a whorl at the crown; on top it sweeps back and across
    whorl = np.array([0.012, 0.395, -0.05]); out = norm(t0 - whorl)
    sweep = np.array([0.7, 0.3, -1.0]) if R['male'] else np.array([0.9, -0.2, -0.8])
    front = ss(0.0, 0.08, t0[:, 2])[:, None] * top[:, None]
    flow = norm(out + [0, -0.8, 0]) * (1 - front) + norm(sweep) * front
    clump = np.stack([noise3(t0, 60, i) - 0.5 for i in range(3)], 1)
    flow = norm(flow + clump * 0.6 + rng.normal(0, 0.06, flow.shape))
    layer = rng.random(count)
    lift = (0.0025 + 0.013 * top * L0) * (0.25 + 0.75 * layer) * (0.25 + 0.75 * inner)
    P = np.zeros((count, K, 3)); P[:, 0] = root - n0 * 0.0005
    tang = lambda d, n: norm(d - n * (d * n).sum(1, keepdims=True))
    d = norm(tang(flow, n0) + n0 * (0.3 + 0.3 * front))
    for k in range(1, K):
        f = k / (K - 1)
        q = P[:, k - 1] + d * (length / (K - 1))[:, None]
        _, i = tree.query(q); s_, sn = V[ext[i]], N[ext[i]]
        h = ((q - s_) * sn).sum(1)
        want = lift * np.sin(np.pi * (0.15 + 0.7 * f)) + 0.001
        q = q + sn * ((want - h) * 0.7)[:, None]
        d = norm(norm(q - P[:, k - 1]) * 0.6 + tang(flow, sn) * 0.4)
        P[:, k] = q
    _, i = tree.query(P.reshape(-1, 3)); NN = N[ext[i]].reshape(count, K, 3)
    tg = norm(np.gradient(P, axis=1)); sd = norm(np.cross(tg, NN))
    roll = rng.normal(0, 0.35, (count, 1, 1)); sd = norm(sd + NN * roll)
    u = np.linspace(0, 1, K)
    wid = (0.0032 * (0.7 + 0.5 * np.sin(np.pi * np.minimum(u * 1.3, 1))) * (1 - 0.5 * u))[None, :, None] * rng.uniform(0.7, 1.3, (count, 1, 1))
    verts = np.stack([P - sd * wid, P + sd * wid], 2).reshape(-1, 3)
    nrm = np.repeat(norm(NN + tg * 0.15), 2, 1).reshape(-1, 3)
    col = rng.integers(0, 4, count)
    u0 = (col / 4)[:, None] + np.zeros((count, K)); vv = np.broadcast_to(u, (count, K))
    uv = np.stack([np.stack([u0, vv], -1), np.stack([u0 + 0.25, vv], -1)], 2).reshape(-1, 2)
    shade = (0.35 + 0.65 * layer)[:, None] * (0.55 + 0.45 * u)[None] * rng.uniform(0.85, 1.15, (count, 1))
    base = (np.arange(count)[:, None] * K * 2 + np.arange(K - 1)[None] * 2).ravel()
    idx = np.stack([base, base + 1, base + 3, base, base + 3, base + 2], 1).reshape(-1, 3)
    return verts, nrm, uv, idx, np.repeat(shade.ravel(), 2)


def hair_tex(path):
    rng = np.random.default_rng(5); W, Hh, S = 1024, 512, 2
    a = np.zeros((Hh * S, W * S), np.float32); c = np.zeros((Hh * S, W * S), np.float32)
    for col in range(4):
        mid = (col * 256 + 128) * S
        for _ in range(70):
            x = np.clip(mid + rng.normal(0, 50 * S), mid - 118 * S, mid + 118 * S)
            L = rng.uniform(0.5, 1.0) * Hh * S; v = rng.uniform(0.55, 1.0); ph = rng.uniform(0, 6)
            ys = np.linspace(0, L, 24); f = ys / (Hh * S); xs = x + (mid - x) * 0.6 * f + 4 * S * np.sin(f * 7 + ph)
            for k in range(23):
                al = float(min(1, 0.4 + k / 4) * (1 - (k / 23) ** 2.5))
                p, q = (int(xs[k]), int(ys[k])), (int(xs[k + 1]), int(ys[k + 1]))
                cv2.line(a, p, q, al, 3, cv2.LINE_AA); cv2.line(c, p, q, float(v), 4, cv2.LINE_AA)
    c = np.where(a > 0.05, c, 0.75)
    img = cv2.resize(np.dstack([c, c, c, np.clip(a, 0, 1)]), (W, Hh), interpolation=cv2.INTER_AREA)
    save_img(img, path, 90)


def sweater(V):
    """A plain crew-neck top: the base of the neck offset outward, continued over the shoulders."""
    N = vnormals(V, SKIN_T); T0 = H.V
    cut = 0.135 + 0.03 * ss(0.06, -0.06, T0[:, 2]) + 0.02 * ss(0.04, 0.1, np.abs(T0[:, 0]))
    keep = (T0[:, 1] < cut) & H.g('skin_exterior')
    tri = SKIN_T[keep[SKIN_T].all(1)]
    vid, tri = submesh(tri)
    P = V[vid] + N[vid] * 0.006
    L = loops(tri); L = sorted(L, key=lambda l: -T0[vid[l], 1].mean())
    top, bot = L[0], L[-1]
    # even out the neckline
    from scipy.ndimage import gaussian_filter1d
    from scipy.spatial import cKDTree
    A = adjacency(tri, len(P)); edge = np.zeros(len(P)); edge[top] = 1; edge = np.clip(smooth(edge, A, 8) * 2.5, 0, 1)
    D = np.zeros_like(P); D[top] = gaussian_filter1d(P[top], 5, axis=0, mode='wrap') - P[top]
    _, nn = cKDTree(P[top]).query(P); P = P + D[top][nn] * edge[:, None]
    P = P + N[vid] * (0.003 * edge)[:, None]
    verts, faces_ = [P], [tri]; n = len(P); prev = bot; R0 = P[bot]; c = np.array([0, R0[:, 1].mean(), R0[:, 2].mean()])
    d = norm((R0 - c) * [1, 0, 1])
    d = norm(gaussian_filter1d(d, 4, axis=0, mode='wrap'))
    sx = np.abs(d[:, 0])[:, None]
    steps = [(0.02, 0.006), (0.045, 0.016), (0.07, 0.03), (0.09, 0.05), (0.105, 0.08), (0.11, 0.13), (0.11, 0.4)]
    for o, dn in steps:
        Q = R0 + d * o * (0.45 + 0.75 * sx) - [0, dn, 0]
        Q = gaussian_filter1d(Q, 3, axis=0, mode='wrap')
        cur = n + np.arange(len(Q)); n += len(Q); verts.append(Q)
        k = np.roll(np.arange(len(Q)), -1)
        faces_.append(np.concatenate([np.stack([prev, cur, prev[k]], 1), np.stack([prev[k], cur, cur[k]], 1)])); prev = cur
    P = np.concatenate(verts); F = np.concatenate(faces_)
    # consistent winding is not guaranteed across the seam; orient each face outward
    fn = fnormals(P, F); ctr = P[F].mean(1); outw = norm((ctr - [0, c[1] - 0.1, c[2]]))
    flip = (fn * outw).sum(1) < 0; F[flip] = F[flip][:, ::-1]
    P = smooth(P, adjacency(F, len(P)), 4, 0.5, mask=(np.arange(len(P)) >= len(vid)).astype(float))
    return P, vnormals(P, F), F


def build(name):
    R = HEADS[name]; os.makedirs(OUT, exist_ok=True)
    people.HEADS['dev_' + name] = people.H_(R['male'], R['eth'], R['seed'], 0.7, 1.25, calm=0.5, tuck=0.4, even=0.7, **R['adj'])
    hd = people.make_head('dev_' + name)
    V, J = hd['V'] + teeth.tidy(), hd['J']
    # keep the lining of the mouth behind the teeth
    sock = H.g('mouth_sock') & ~H.g('upper_lip', 'lower_lip')
    from scipy.spatial import cKDTree
    lipd = cKDTree(H.V[H.g('skin_exterior')]).query(H.V)[0]
    push = ss(0.004, 0.012, lipd) * sock
    inward = norm(np.stack([H.V[:, 0], (H.V[:, 1] - 0.232) * 1.5, (H.V[:, 2] - 0.09) * 0.6], 1))
    V = V + inward * (push * 0.004)[:, None]
    # the model's tongue rides high and its upper incisors hide behind the lip
    V[H.g('tongue')] += [0, -0.006, -0.003]
    V[H.g('upper_teeth_and_gums')] += [0, -0.003, 0.001]
    V[H.g('lower_teeth_and_gums')] += [0, -0.0015, 0]
    S = shapes(hd['V'], J)
    lash = hd['lash']
    # parts: skin, mouth, lashes over one shared vertex list
    k = H.faces(H.g('skin')); s_src, s_uv, s_T = split_uv(H.T[k], gnm.head_uv())
    kt = H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums')); kg = H.faces(H.g('tongue'))
    MT = np.concatenate([H.T[kt], H.T[kg]])
    m_src, m_uv, m_T = split_uv(MT, np.concatenate([H.TUV[kt] * [1, 0.75] + [0, 0.25], H.TUV[kg] * [0.5, 0.25]]))
    N = hd['N'].copy(); mn = vnormals(V, MT); mi = np.unique(MT)
    arch = norm(np.stack([H.V[:, 0] * 0.7, np.full(len(V), 0.004), np.maximum(H.V[:, 2] - 0.085, 0) + 0.02], 1))
    mn = norm(lerp(mn, arch, np.where(H.g('tongue'), 0.4, 0.8)[:, None])); N[mi] = mn[mi]
    anc, _, luv, lT, _ = lashes.build(); lpos = lashes.place(V, J, lash)
    vid, inv = np.unique(np.concatenate([s_src, m_src]), return_inverse=True)
    nv = len(vid)
    off = np.array([0, 1.62 - J[1][1], -J[1][2]])          # head joint near the mannequin's
    pk = Pack(kind='devhead', calRev=2, name=name, nv=nv + len(lpos), off=off.tolist(), joints=(J + off).tolist(), eyeR=lids.EYE_R,
              lids=hd['meta']['lids'], hair=hexc(R['hair']).tolist(), age=R['age'],
              correctives={k: v[0] for k, v in CORRECTIVES.items()}, jaw={k: round(v['jaw_drop'] / JAW, 3) for k, v in {**SHAPES, **VISEMES}.items() if 'jaw_drop' in v})
    pk.add('pos', np.concatenate([V[vid], lpos]) + off, 'f4')
    pk.add('nrm', np.concatenate([N[vid], vnormals(lpos, lT)]), 'f4')
    w = H.W[vid][:, :2]; w = w / w.sum(1, keepdims=True)
    pk.add('w', np.concatenate([w[:, 1], np.ones(len(lpos))]), 'f4')
    mc = mouth_colors(); pk.add('col', np.concatenate([mc[vid], np.ones_like(lpos)]), 'f4')
    pk.add('src', np.concatenate([inv, nv + np.arange(len(lpos))]), 'u4')
    uv = np.concatenate([s_uv, m_uv, luv]); uv[:, 1] = 1 - uv[:, 1]; pk.add('uv', uv, 'f4')
    a, b = len(s_src), len(s_src) + len(m_src)
    idx = np.concatenate([s_T, m_T + a, lT + b]); pk.add('idx', idx.ravel(), 'u4')
    pk.meta['groups'] = [[0, s_T.size], [s_T.size, m_T.size], [s_T.size + m_T.size, lT.size]]
    pk.add("wt", remap(vid, np.concatenate([SKIN_T, MT])).ravel(), "u4")
    morphs = {}; I, D, DN = [], [], []; at = 0
    base_n = vnormals(V, SKIN_T)
    for key, d in S.items():
        shut = 1.0 if key.startswith('eyeBlink') else 0.0
        ld = lashes.place(V + d, J, lash, shut) - lpos
        if shut: ld[(lpos[:, 0] > 0) != key.endswith('L')] = 0
        full = np.concatenate([d[vid], ld])
        ii = np.where(np.linalg.norm(full, axis=1) > 0.00015)[0]
        sc = max(np.abs(full).max() / 32000, 1e-7)
        dn = np.concatenate([(vnormals(V + d, SKIN_T) - base_n)[vid], np.zeros_like(lpos)])[ii]
        morphs[key] = [at, len(ii), float(sc)]; at += len(ii)
        I.append(ii); D.append(np.round(full[ii] / sc)); DN.append(np.round(np.clip(dn, -1, 1) * 127))
    pk.meta['morphs'] = morphs
    pk.add('mi', np.concatenate(I), 'u2'); pk.add('md', np.concatenate(D), 'i2'); pk.add('mn', np.concatenate(DN), 'i1')
    hv, hn, huv, hi, hs = hair_mesh(V, vnormals(V, SKIN_T), R)
    pk.add('hpos', hv + off, 'f4'); pk.add('hnrm', hn, 'f4'); pk.add('huv', huv, 'f4'); pk.add('hidx', hi.ravel(), 'u4'); pk.add('hcol', hs, 'f4')
    sp, sn, st = sweater(V); pk.add('spos', sp + off, 'f4'); pk.add('snrm', sn, 'f4'); pk.add('sidx', st.ravel(), 'u4')
    print(name, pk.save(f'{OUT}/{name}.bin', 6) // 1024, 'KB')
    textures(name, R); hair_tex(f'{OUT}/hair.webp')


def remap(vid, T):
    m = np.full(len(H.V), -1); m[vid] = np.arange(len(vid)); return m[T]


if __name__ == '__main__':
    for n in sys.argv[1:] or ['m']: build(n)
