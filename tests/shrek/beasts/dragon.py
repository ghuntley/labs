"""Dragon: plain, chained and party."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../heroes/kit'))
from figure import *
from quad import Quad
import sdf

HIDE, DARK, BELLY, LIP, HORN, WING = '#7e2c48', '#4a1a34', '#d49a84', '#a8102a', '#d8c8aa', '#8e3c50'
EYE = dict(iris='#8aa02a', iris2='#e0d040', pupil=0.42, slit=0.55)

# head space: origin between the eyes, about 3 m long at HS
O = A([0, 8.0, 6.8]); HS = 1.25


def P(x, y, z): return O + A([x, y, z]) * HS


def head_sculpt(s):
    s.ell((0, 0.0, -0.25), (0.62, 0.55, 0.7), k=0.3)                                           # cranium
    s.loft([(0, -0.05, 0.0, 0.55, 0.42, 0.5), (0, -0.18, 0.6, 0.42, 0.32, 0.42), (0, -0.28, 1.2, 0.34, 0.26, 0.36), (0, -0.30, 1.65, 0.34, 0.26, 0.32)], front=(0, 1, 0), k=0.25)
    s.ell((0, -0.22, 1.72), (0.36, 0.27, 0.32), k=0.15)                                        # nose
    s.ell((0, -0.72, 1.35), (0.24, 0.16, 0.45), k=0.2)                                         # chin
    s.cone((0, -0.7, 1.3), (0, -0.6, -0.1), 0.2, 0.4, k=0.25)
    def side(_):
        s.ell((0.42, -0.35, -0.15), (0.3, 0.38, 0.5), k=0.25)                                  # cheek / jaw hinge
        s.tube([(0.12, 0.30, 0.42), (0.32, 0.36, 0.30), (0.52, 0.30, 0.0)], [0.1, 0.13, 0.12], k=0.15)   # brow
        s.ell((0.2, -0.08, 1.85), (0.13, 0.11, 0.14), k=0.1)                                   # nostril mound
    s.sym(side)
    s.sym(lambda _: s.ell((0.40, 0.08, 0.36), (0.2, 0.17, 0.2), op='sub', k=0.12))
    s.sym(lambda _: s.ell((0.2, -0.12, 2.0), (0.06, 0.05, 0.08), R=(0, 20, 0), op='sub', k=0.05))
    return s


NECK = spline(A([(0, 4.3, 2.3), (0, 5.0, 3.3), (0, 5.9, 4.0), (0, 6.8, 4.4), (0, 7.45, 5.0), P(0, -0.25, -0.75)]), n=8)
TAIL = spline(A([(0, 3.5, -3.4), (0, 3.0, -5.5), (0, 2.0, -8.0), (0, 1.1, -11), (0, 0.6, -14), (0, 0.35, -17.5)]), n=13)
Q = Quad(spine=[(0, 3.6, -2.3), (0, 3.65, -1.0), (0, 3.8, 0.3), (0, 4.0, 1.5)], neck=NECK[:-1], head=NECK[-1], tail=TAIL,
         front=[(1.05, 3.7, 1.6), (1.35, 2.3, 1.0), (1.3, 1.0, 1.6), (1.3, 0.35, 1.75), (1.3, 0.0, 2.3)],
         back=[(1.15, 3.4, -2.3), (1.55, 2.2, -1.2), (1.45, 1.1, -2.6), (1.45, 0.35, -2.3), (1.45, 0.0, -1.6)])

def axis_pts():
    """Centre line from tail tip to head with radii (rx, up, down)."""
    t = np.linspace(0, 1, len(TAIL))
    tr = 1.05 * (1 - t) ** 1.1 + 0.06
    rows = [(*TAIL[i], tr[i], tr[i] * 0.95, tr[i] * 0.9) for i in range(len(TAIL) - 1, -1, -1)]
    rows += [(0, 3.55, -2.3, 1.45, 1.25, 1.45), (0, 3.5, -1.0, 1.75, 1.4, 1.85), (0, 3.65, 0.4, 1.7, 1.4, 1.8), (0, 3.95, 1.5, 1.4, 1.25, 1.5)]
    nr = np.linspace(1.1, 0.5 * HS, len(NECK))
    rows += [(*NECK[i], nr[i], nr[i] * 1.0, nr[i] * 1.05) for i in range(len(NECK))]
    return np.array(rows)


def body_sculpt():
    s = Sculpt(20, k=0.5)
    R = axis_pts()
    s.use('body')
    s.loft(R, front=(0, 1, -0.3), per=3)
    for S, k in (('L', 1), ('R', -1)):
        f = Q.front * [k, 1, 1]; b = Q.back * [k, 1, 1]
        s.use('f' + S)
        s.ell(f[0] + [0, -0.1, 0], (0.6, 0.8, 0.75), k=0.5)
        s.cone(f[0], f[1], 0.55, 0.4, k=0.3); s.cone(f[1], f[2], 0.4, 0.28, k=0.2, bulge=0.05); s.cone(f[2], f[3], 0.28, 0.27, k=0.15)
        s.ell(f[3] + [0, -0.12, 0.2], (0.42, 0.24, 0.5), k=0.2)
        for i in (-1, 0, 1): s.cone(f[3] + [i * 0.2, -0.12, 0.3], f[3] + [i * 0.36, -0.2, 0.85 - abs(i) * 0.1], 0.16, 0.12, k=0.08)
        s.use('b' + S)
        s.ell(mix(b[0], b[1], 0.4), (0.75, 1.25, 1.05), R=(-35, 0, 0), k=0.5)
        s.cone(b[1], b[2], 0.6, 0.34, k=0.3); s.cone(b[2], b[3], 0.33, 0.3, k=0.15)
        s.ell(b[3] + [0, -0.12, 0.25], (0.48, 0.26, 0.6), k=0.2)
        for i in (-1, 0, 1): s.cone(b[3] + [i * 0.24, -0.12, 0.4], b[3] + [i * 0.42, -0.2, 1.05 - abs(i) * 0.12], 0.18, 0.13, k=0.08)
    return s


def axial(V):
    """For each point: arc length along the body axis, and the 'down' coordinate (-1 back .. 1 belly)."""
    R = spline(axis_pts(), per=4); C = R[:, :3]
    T = unit(np.gradient(C, axis=0)); X = np.tile([1.0, 0, 0], (len(C), 1)); U = unit(np.cross(T, X))
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
    _, i = cKDTree(C).query(V)
    q = V - C[i]; up = (q * U[i]).sum(1); r = np.where(up > 0, R[i, 4], R[i, 5])
    ang = np.arctan2(q[:, 0] / R[i, 3], up / r)
    return L[i] + (q * T[i]).sum(1), ang, R[i, 3]


def make_face(res=1.0):
    s = Sculpt(3.0, k=0.25); head_sculpt(s)
    nd = unit(NECK[-3] - NECK[-1]); h0 = (NECK[-1] - O) / HS
    s.cone((0, -0.15, -0.5), h0 + nd * 0.9, 0.5, 0.40, k=0.3)
    E = Eye((0.33, 0.07, 0.20), 0.17, fwd=(0.55, 0.05, 0.83), gaze=(0.25, 0, 1), w=0.95, top=0.5, bot=0.38, tilt=0.25, lid=0.14, reach=1.7, crease=0.7, iris=0.6)
    seam = []
    for a in np.linspace(0, 1, 9):
        z = mix(2.0, 0.25, a ** 1.1); y = -0.52 + 0.10 * a ** 2 - 0.02 * math.sin(a * 3)
        ang = min(a * 5, 1) * 1.5
        c = A([0, y, min(z, 1.6) if a < 0.3 else z]); d = unit([math.sin(ang), 0, math.cos(ang)])
        seam.append(s.hit(c + d * 2, -d, 2))
    seam[0][0] = 0
    M = Mouth(seam, (0, -0.3, -0.35), lip=(0.07, 0.075), full=(0.035, 0.035), reach3=(0.16, 0.2, 0.25), open=0.5, corner=0.25, cstart=0.6,
              inward=(0, 0, -1), up=(0, 1, 0), archw=0.24, archl=1.3, cavh=0.2, set=0.1, thick=0.07, under=0.6, archp=2.2, taper=4, unit=0.55)
    lm = dict(brow_in=(0.14, 0.33, 0.5), brow_mid=(0.33, 0.42, 0.36), brow_out=(0.55, 0.36, 0.05), nose=(0, -0.2, 2.04), ala=(0.25, -0.12, 1.95), cheek=(0.6, -0.3, 0.2), chin=(0, -0.85, 1.5))
    lm = {k: s.proj(v, it=12) for k, v in lm.items()}
    H = Head(s, E, M, size=2.6, res=res, lm=lm, margin=0.4, extra=[(0, 0.4, 0.4), (0, -0.85, 1.2), (0.2, 0.0, 1.8)], front=(0, 0.4, 1), up=(0, 1, -0.6),
             limit=lambda V: V[:, 2] > -0.6, cell=0.035)
    m = paint_face(H, HIDE, lip=LIP, lipw=1.0, blushw=0, lid='#7a3aa0', lidw=0.9, liner='#1a0a14', linerw=0.9, mat='scale', socket=0.1, var=0.06)
    N = H.normals()
    under = sstep(-0.2, -0.7, N[:, 1]) * (m['lip'] < 0.1) * (m['ft'] >= 0)
    m.tint(BELLY, under * 0.9)
    m.tint(DARK, sstep(0.5, 1, N[:, 1]) * 0.4 * (m['ft'] >= 0) * (m['feat'] != 1))
    m.a['mat'][(m['lip'] > 0.5) & (m['ft'] >= 0)] = MAT['gloss']
    F = Face(H, gain=dict(smile=1.3, frown=1.2, upperUp=0.8)); F.build()
    teeth(F, n=9, h=0.17, point=0.85, canine=0.5, span=0.85, gap=0.25, sizes=[0.8, 0.9, 1.3, 1, 1], col='#f0e6cc', over=0.2, lscale=0.8)
    tongue(F, col='#c0506a')
    lashes(F, length=0.15, n=9, thick=0.014, curl=0.5, flare=1.0, col='#140a10')
    return F


def horn(path, r, col=HORN, n=8, rows=10):
    C = resample(spline(A(path), per=6), rows); t = np.linspace(0, 1, rows)
    m = sweep(C, r * (1 - t) ** 0.8 + r * 0.03, n, shape=lambda th, tt: 1 + 0.06 * np.sin(tt * 40))
    m.paint(col, 'horn'); m.tint(hexc(col) * 0.45, (1 - m['t']) ** 2 * 0.8); return m


def frill(base, tips, col=WING, rib=DARK):
    """Webbed fin from a base point to several tips."""
    base = A(base); tips = A(tips); parts = []; k = len(tips)
    for i in range(k - 1):
        u = np.linspace(0, 1, 6); v = np.linspace(0.05, 1, 6)
        edge = np.array([mix(tips[i], tips[i + 1], a) for a in u]); edge = mix(edge, base, (0.25 * np.sin(np.pi * u))[:, None])
        G = base + (edge[None] - base) * v[:, None, None]
        g = grid(G).paint(col, 'membrane'); g.a['sss'] = np.full(len(g), 0.8); parts.append(g)
    for t in tips: parts.append(sweep(np.array([base, mix(base, t, 0.5), t]), [0.05, 0.035, 0.008], 5).paint(rib, 'horn'))
    return join(parts)


def head_gear():
    out = []
    out.append(horn([(0.3, 0.35, -0.3), (0.5, 0.75, -0.7), (0.62, 1.0, -1.3), (0.6, 1.05, -1.8)], 0.16).both())
    out.append(horn([(0.5, 0.1, -0.5), (0.8, 0.25, -0.9), (0.95, 0.3, -1.3)], 0.1).both())
    out.append(horn([(0, -0.05, 1.6), (0, 0.12, 1.56), (0, 0.22, 1.45)], 0.08, rows=6))
    for i, z in enumerate((0.0, -0.4, -0.8)): out.append(horn([(0, 0.5 - i * 0.08, z), (0, 0.75 - i * 0.1, z - 0.15), (0, 0.85 - i * 0.12, z - 0.35)], 0.08, DARK, rows=6))
    return join(out)


# ------------------------------------------------------------------ wings (left, spread in the bind pose)
W0, W1, W2 = A([0.9, 4.9, 1.0]), A([3.6, 6.3, 0.2]), A([6.6, 7.0, 1.4])
FING = [A([11.5, 7.2, 0.6]), A([10.6, 6.4, -2.6]), A([8.4, 5.6, -4.6]), A([5.6, 5.0, -5.0])]
WROOT = A([1.0, 4.6, -2.2])


def wing(M, res=1.0):
    bones, mem = [], []
    for S, k in (('L', 1), ('R', -1)):
        X = A([k, 1, 1])
        M.bone('w1' + S, W0 * X, 'chest'); M.bone('w2' + S, W1 * X, 'w1' + S); M.bone('w3' + S, W2 * X, 'w2' + S)
        for i, f in enumerate(FING):
            M.bone(f'wf{i}a{S}', W2 * X, 'w3' + S); M.bone(f'wf{i}b{S}', mix(W2, f, 0.5) * X, f'wf{i}a{S}')
    M.meta['wing'] = dict(tips=[f.tolist() for f in FING], root=WROOT.tolist())
    arm = sweep(resample(spline([W0 - [0.4, -0.3, 0], W0, W1, W2], per=5), 16), np.interp(np.linspace(0, 1, 16), [0, 0.5, 1], [0.38, 0.24, 0.16]), 10).paint(HIDE, 'scale')
    chain_w(arm, ['w1L', 'w2L'], [W0, W1, W2], root='chest'); bones.append(arm)
    bones.append(ball(W2, 0.22, 10).paint(HIDE, 'scale').bind('w3L'))
    bones.append(horn([W2, W2 + [0.1, 0.5, 0.5], W2 + [0.0, 0.6, 1.0]], 0.12).bind('w3L'))
    def fpath(i, t):
        f = FING[i]; mid = mix(W2, f, 0.5) + [0, 0.25, 0.2]
        t = np.asarray(t)[..., None]; return (1 - t) ** 2 * W2 + 2 * t * (1 - t) * (2 * mid - (W2 + f) / 2) + t ** 2 * f
    def fw(m, i, t, w=1.0):
        b = sstep(0.35, 0.65, t); m.w[f'wf{i}aL'] = m.w.get(f'wf{i}aL', 0) + (1 - b) * w; m.w[f'wf{i}bL'] = m.w.get(f'wf{i}bL', 0) + b * w
    for i in range(4):
        t = np.linspace(0, 1, 12); m = sweep(fpath(i, t), 0.13 * (1 - t) + 0.025, 6).paint(DARK, 'scale'); fw(m, i, m['t']); bones.append(m)
    nu, nv = int(10 * res) + 4, int(12 * res) + 4
    def panel(A_, B_, wa, wb, sag=0.18):
        u = np.linspace(0, 1, nu); v = np.linspace(0.02, 1, nv)
        U, Vv = np.meshgrid(u, v, indexing='ij')
        vv = Vv * (1 - sag * np.sin(np.pi * U))
        G = mix(A_(vv), B_(vv), U[..., None]); G[..., 1] -= 0.35 * np.sin(np.pi * U) * Vv
        g = grid(G).paint(WING, 'membrane')
        if g.n[:, 1].mean() < 0: g.flip()
        g.tint(DARK, (1 - g['t'] * 0 - Vv.ravel()) * 0.5 + 0.3 * (np.abs(U.ravel() - 0.5) * 2) ** 3)
        g.a['sss'] = np.full(len(g), 0.9)
        wa(g, vv.ravel(), 1 - U.ravel()); wb(g, vv.ravel(), U.ravel()); mem.append(g)
    for i in range(3):
        panel(lambda t, i=i: fpath(i, t), lambda t, i=i: fpath(i + 1, t), lambda g, t, w, i=i: fw(g, i, t, w), lambda g, t, w, i=i: fw(g, i + 1, t, w))
    # inner panel from the last finger to the body, hanging off the arm
    def inner_lead(t):
        t = np.asarray(t)[..., None]
        return np.where(t < 0.5, mix(W2, W1, t * 2), mix(W1, W0, t * 2 - 1))
    u = np.linspace(0, 1, 16); v = np.linspace(0, 1, 12); U, Vv = np.meshgrid(u, v, indexing='ij')
    lead = inner_lead(U); trail = mix(FING[3], WROOT, U[..., None]); trail = mix(trail, lead, (0.2 * np.sin(np.pi * U))[..., None])
    G = mix(lead, trail, Vv[..., None]); G = np.where((U < 1e-6)[..., None], fpath(3, Vv), G); G[..., 1] -= 0.3 * np.sin(np.pi * U) * np.sin(np.pi * Vv)
    g = grid(G).paint(WING, 'membrane')
    if g.n[:, 1].mean() < 0: g.flip()
    uu, vv = U.ravel(), Vv.ravel(); g.tint(DARK, (1 - vv) * 0.5); g.a['sss'] = np.full(len(g), 0.9)
    f_w = (1 - sstep(0.0, 0.7, uu)) * sstep(0.0, 0.3, vv); fw(g, 3, vv, f_w)
    rest = 1 - f_w; bodyw = sstep(0.6, 1.0, uu); a2 = 1 - sstep(0.35, 0.65, uu)
    g.w['chest'] = rest * bodyw * 0.6; g.w['spine1'] = rest * bodyw * 0.4; g.w['w2L'] = rest * (1 - bodyw) * a2; g.w['w1L'] = rest * (1 - bodyw) * (1 - a2)
    mem.append(g)
    return join(bones).both(), join(mem).both()


def build(look='plain', res=1.0):
    M = Model('dragon_' + look); Q.rig(M)
    s = body_sculpt()
    body = s.mesh(0.09, int(22000 * res))
    body.v[:, 1] = np.maximum(body.v[:, 1], 0)
    Q.weigh(body, s, soft=0.35, it=10, head_len=1.5)
    N = s.n(body.v, 0.05); body.a['n'] = N
    L, ang, rad = axial(body.v)
    limb = s.mask(body.v, 'fL', 'fR', 'bL', 'bR', soft=0.3)
    body.paint(HIDE, 'scale'); body.shade(1 + 0.1 * noise(body.v * 0.5, 3))
    body.tint(DARK, sstep(1.2, 0.2, np.abs(ang)) * 0.6 * (1 - limb))
    belly = sstep(2.0, 2.35, np.abs(ang)) * (1 - sstep(0.3, 0.7, limb))
    body.tint(BELLY, belly)
    body.tint(DARK, sstep(1.5, 0.2, body.v[:, 1]) * limb * 0.4)
    # belly plates use a banded pattern
    body.a['mat'] = np.where(belly > 0.5, MAT['horn'], MAT['scale']).astype(float)
    body.a['mask'] = belly * sstep(1.0, 3.5, body.v[:, 2])
    body.a['duv'] = np.stack([np.abs(ang) * 1.3, L], 1); body.a['auto'] = (limb > 0.5).astype(float)
    body.a['ao'] = 0.4 + 0.6 * s.ao(body.v, N, 2.0)
    parts = [body]

    # dorsal spines
    R = spline(axis_pts(), per=4); C = R[:, :3]; T = unit(np.gradient(C, axis=0)); U = unit(np.cross(T, [1, 0, 0]))
    acc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
    sp = []
    for d in np.arange(1.5, acc[-1] - 0.8, 0.75):
        i = np.searchsorted(acc, d); c, t, u, r = C[i], T[i], U[i], R[i, 4]
        if -1.8 < c[2] < 2.2 and c[1] < 4.5: continue           # keep the saddle clear
        h = 0.25 + r * 0.45; b = c + u * r * 0.9
        sp.append(horn([b, b + u * h * 0.6 - t * h * 0.2, b + u * h - t * h * 0.6], h * 0.32, '#a8707a', n=6, rows=6))
    tipc = C[0]; sp.append(extrude([(0, 0), (0.7, -0.5), (0.2, -1.8), (-0.2, -1.8), (-0.7, -0.5)], 0.12, 0.05).tf(sdf.look((0, 1, 0), T[0]), tipc + T[0] * 0.3).paint(DARK, 'horn'))
    sp = join(sp); sp.transfer(body, 4, what=('w',)); parts.append(sp)

    # claws
    for pre, Lg, sp_, ln in (('f', Q.front, 0.36, 0.85), ('b', Q.back, 0.42, 1.05)):
        for i in (-1, 0, 1):
            b = Lg[3] + [i * sp_, -0.2, ln - abs(i) * 0.1]
            parts.append(horn([b - [0, 0, 0.1], b + [i * 0.05, 0.02, 0.25], b + [i * 0.08, -0.13, 0.45]], 0.11, rows=6).bind(f'{pre}4L').both())

    # head
    F = make_face(res)
    H = F.H
    fm, ey, tf = mount_head(F, O, HS, None, lambda V: sstep(0.8 * HS, 0.0, (V - NECK[-1]) @ unit(NECK[-3] - NECK[-1])), EYE, 24)
    w = fm.w['head']; fm.w = {'head': w, Q.nn[-1]: (1 - w) * 0.5, Q.nn[-2]: (1 - w) * 0.5}
    c = tf(H.eye.c)
    M.bone('jaw', tf(H.mouth.hinge), 'head'); M.bone('eyeL', c, 'head'); M.bone('eyeR', c * [-1, 1, 1], 'head')
    M.add(merge([fm]), 'face', 'face', lods=(0.45, 0.18), lids=F.lids); M.add(ey, 'eye', 'eyes', lods=(0.5, 0.25))
    M.meta['eye'] = EYE; M.meta['eyeR'] = H.eye.r * HS
    parts.append(head_gear().tf(None, O, HS).bind('head'))
    fr = frill((0.55, -0.05, -0.45), [(1.15, 0.55, -1.0), (1.35, 0.1, -1.15), (1.25, -0.35, -1.05), (0.95, -0.65, -0.8)]).tf(None, O, HS)
    ears = add_ears(M, fr, np.array([P(0.55, -0.05, -0.45), P(1.3, 0.0, -1.1)]), bones=1, up=(0, 0.3, 0.2), down=(0, -0.6, -0.3), spring=False)

    wb, wm = wing(M, res); parts.append(wb)
    parts += costume(look, s, body)
    M.add(merge(parts), 'body', 'body')
    M.add(merge([wm, ears]), 'body', 'wings', double=True, lods=(0.5, 0.25))

    top = lambda z: s.hit((0, 12, z), (0, -1, 0), 12)
    M.socket('mouth', 'head', P(0, -0.55, 1.9)); M.socket('head', 'head', P(0, 0.7, -0.2))
    M.socket('seat', 'spine2', top(0.9) - [0, 0.1, 0]); M.socket('seat2', 'spine1', top(-1.0) - [0, 0.1, 0]); M.socket('back', 'spine1', top(0.0))
    M.socket('handR', 'f4R', Q.front[3] * [-1, 1, 1] + [0, -0.3, 0.5]); M.socket('handL', 'f4L', Q.front[3] + [0, -0.3, 0.5])
    M.meta.update(height=9, headR=1.5, faceR=2.3, faceAt=P(0, -0.1, 0.6), span=22, spanZ=-3, bounds=1.6, eyeMax=[0.4, 0.3])
    M.meta['look'] = dict(scatter=[1.0, 0.4, 0.45], detail=0.25, blush=[1.3, 0.6, 0.7])
    M.meta['classes'] = {'scale': {'scale': 2.2}, 'horn': {'scale': 1.2, 'layer': 'horn'}}
    return M


def costume(look, s, body):
    return []


if __name__ == '__main__':
    if 'face' in sys.argv:
        F = make_face(); face_sheet(F, '/tmp/cast/out/drf.png', (0, -0.1, 0.6), 8, yaw=40, extra=[head_gear()], eye={k: v for k, v in EYE.items()})
    else: run(build, 'beasts', 'dragon', ['plain'])
