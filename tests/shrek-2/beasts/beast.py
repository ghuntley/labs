"""Shared helpers for the creatures: imports, paints, small parts and rigging shortcuts."""
import sys, os, math, copy
import numpy as np
from people import *
from quad import *
from hair import *
from styles import *
from wardrobe import *
from scipy.spatial import cKDTree


def hexc(c): return '#%02x%02x%02x' % tuple(int(x * 255 + 0.5) for x in np.clip(rgb(c), 0, 1))
def tone(c, k): return hexc(rgb(c) * np.asarray(k))
def mixc(a, b, t): return hexc(lerp(rgb(a), rgb(b), t))


# ------------------------------------------------------------------ paints
def grain(axis=(0, 1, 0), f=60, amt=0.12, h=0.0006, dark=None, seed=3):
    """Wood grain running along `axis`."""
    d = norm(axis)
    def fn(t):
        a = t.P @ d; Q = t.P - np.outer(a, d) * 0.93
        w = fbm(t.P, f * 0.08, 2, seed)
        n = fbm(Q + w[:, None] * 0.02, f, 3, seed + 1); r = np.sin((Q.sum(1) + w * 0.03) * f * 4) * 0.5
        v = n * 0.8 + r * 0.5
        t.mul(1 + amt * v); t.h = t.h + v * h; t.rough = t.rough + 0.06 * v
        if dark is not None: t.mix(dark, sstep(0.2, 0.7, v) * 0.5)
    return fn


def crumb(dark, light, f=40, amt=1.0, h=0.004, seed=5):
    """Baked dough: mottling, pores and hairline cracks."""
    def fn(t):
        P = t.P; n1 = fbm(P, f * 0.15, 3, seed); n2 = fbm(P, f, 3, seed + 1); n3 = fbm(P, f * 3, 2, seed + 2)
        t.mix(light, sstep(0.0, 0.6, n1) * 0.35 * amt); t.mix(dark, sstep(0.0, -0.6, n1) * 0.35 * amt)
        w = worley(P, f * 1.6, seed + 3); pore = sstep(0.28, 0.08, w[:, 0]) * (w[:, 2] > 0.45)
        c = worley(P + fbm(P, f * 0.5, 2, seed + 4)[:, None] * 0.6 / f, f * 0.22, seed + 6)
        crack = sstep(0.04, 0.0, c[:, 1] - c[:, 0]) * sstep(0.25, 0.5, fbm(P, f * 0.12, 2, seed + 7)) * 0.7
        t.mul(1 + 0.10 * n2 * amt + 0.06 * n3 * amt - 0.18 * pore * amt - 0.22 * crack * amt)
        t.h = t.h + (n2 * 0.6 + n3 * 0.3 - pore * 0.8 - crack * 1.2) * h * amt
        t.rough = t.rough + 0.08 * n2
    return fn


def speckle(col, f=80, cover=0.3, amt=0.6, seed=9, r=0.3, where=None):
    def fn(t):
        w = worley(t.P, f, seed); m = sstep(r, r * 0.5, w[:, 0]) * (w[:, 2] < cover)
        if where is not None: m = m * where(t)
        t.mix(col, m * amt)
    return fn


def soft(col, cls='skin', rough=0.5, v=0.04, f=12, extra=(), **kw):
    kw.setdefault('p1', 0.12 if cls == 'skin' else 0.0)
    return M(cls, col, rough, [vary(v, f, seed=sum(map(ord, str(col))) % 89)] + list(extra), **kw)


def bark(col, dark, f=10, axis=(0, 1, 0), h=0.02, moss=None, extra=()):
    d = norm(axis)
    def fn(t):
        a = t.P @ d; Q = t.P - np.outer(a, d) * 0.8
        Q = Q + fbm(t.P, f * 0.5, 2, 4)[:, None] * 0.3 / f
        w = worley(Q, f, 3); e = sstep(0.0, 0.25, w[:, 1] - w[:, 0])
        n = fbm(Q, f * 4, 3, 8)
        t.mix(dark, (1 - e) * 0.8); t.mul(0.85 + 0.3 * w[:, 2] + 0.15 * n); t.h = t.h + (e + n * 0.3) * h
        if moss is not None:
            m = sstep(0.1, 0.4, fbm(t.P, f * 0.3, 4, 12) + t.N[:, 1] * 0.35); t.mix(moss, m * 0.8); t.mul(1 + m * n * 0.3)
    return M('bark', col, 0.9, [fn] + list(extra))


def scales(col, dark, f=20, amt=0.5, h=0.006, stretch=(1, 1, 1), extra=(), cls='scale', rough=0.42, **kw):
    """Painted scale pattern for baked maps."""
    def fn(t):
        w = worley(t.P * A(stretch), f, 17); e = sstep(0.0, 0.18, w[:, 1] - w[:, 0])
        t.mix(dark, (1 - e) * amt); t.mul(0.9 + 0.2 * w[:, 2]); t.h = t.h + np.sqrt(e) * h
    return M(cls, col, rough, [vary(0.08, f * 0.2)] + list(extra) + [fn], **kw)


# ------------------------------------------------------------------ small parts
def blob(c, r, seg=12, rings=8, rot=None): return sphere(c, r, seg, rings, rot)


def tube(pts, r, n=10, seg=8, **kw):
    P = curve(pts, n) if len(pts) > 2 else np.linspace(A(pts[0]), A(pts[1]), n)
    r = np.asarray(r, float)
    if r.ndim == 1 and len(r) != n: r = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(r)), r)
    if r.ndim == 2 and len(r) != n: r = np.stack([np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(r)), r[:, i]) for i in range(2)], 1)
    kw.setdefault('capn', 2)
    return sweep(P, r, seg, **kw)


def spike(a, b, r, bend=(0, 0, 0), seg=6, n=6, flat=1.0, up=(0, 1, 0)):
    a, b = A(a), A(b); P = bez(a, (a + b) / 2 + A(bend), b, n=n); t = np.linspace(0, 1, n)
    return sweep(P, r * (1 - t) ** 0.8 + r * 0.03, seg, up=up, flat=flat, cap=(True, False), capn=1)


def ring(c, R, r, rot=None, seg=20, sides=6, s=1.0):
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    m = sweep(np.stack([np.cos(a) * R, 0 * a, np.sin(a) * R], 1), r, sides, closed=True)
    return m.xform(t=c, rot=rot, s=s)


def turned(prof, seg=16, c=(0, 0, 0), rot=None, s=1.0, smooth=0):
    """Lathe through (r, y) points, optionally smoothed."""
    prof = np.asarray(prof, float)
    if smooth: prof = spline(prof, smooth); prof[:, 0] = np.maximum(prof[:, 0], 1e-4)
    return lathe(prof, seg, c, rot, s)


def along(prof, a, b, seg=12, smooth=0, s=1.0):
    """Lathe from a to b; profile y runs 0..1 along the span."""
    a, b = A(a), A(b); L = np.linalg.norm(b - a)
    return turned([(r, y * L) for r, y in prof], seg, a, frame_y(b - a), s, smooth)


def dome(p, n, r, h=0.6, seg=12, rings=5):
    a = np.linspace(-0.25, np.pi / 2, rings + 1)
    return lathe(np.stack([np.maximum(np.cos(a), 0.02) * r, np.sin(a) * r * h], 1), seg, p, frame_y(n))


def sheet(G, thick=0.0, closed=False):
    """Double-sided sheet from a grid."""
    m = grid(G, close_u=closed)
    if thick: return solidify(m, thick)
    return merge([m, m.copy().flip()])


def leaf(a, b, w, up=(0, 1, 0), bend=0.15, n=5, seed=0.0):
    """Leaf card from a to b (goes in a cards group with class 'leaf')."""
    a, b = A(a), A(b); d = b - a; L = np.linalg.norm(d); u = norm(up)
    P = bez(a, a + d * 0.5 + u * L * bend, b, n=n)
    return card(P, w, up=u, seed=seed, taper=(1, 1, 1), cols=3, bend=0.2)


def claws(tips, L, r, down=(0, -0.3, 0), seg=5):
    return merge([spike(e - d * r, e + d * L + A(down) * L, r, bend=(0, L * 0.15, 0), seg=seg, n=5) for e, d, _ in tips])


def whiskers(fp, root, n=5, L=0.08, r=0.0008, spread=0.5, droop=0.2, seed=4):
    rng = np.random.default_rng(seed); ms = []
    for i in range(n):
        f = i / max(n - 1, 1); p = A(root) + A(L * 0.05 * (i % 2) + L * 0.08 * f, -L * 0.14 * f, -L * 0.04 * f)
        p = fp.onto(p[None], -r)[0][0]
        d = norm(A(1, lerp(spread * 0.5, -spread, f) + rng.normal(0, 0.05), lerp(0.4, 0.0, (i * 0.618) % 1)))
        l = L * (0.75 + 0.3 * math.sin(f * 2.6 + 0.3))
        P = bez(p, p + d * l * 0.5 + A(0, l * 0.06, l * 0.05), p + d * l + A(0, -l * droop, -l * 0.15), n=6)
        ms.append(sweep(P, np.linspace(r, r * 0.3, 6), 3, cap=(False, False)))
    return merge(ms)


def add_whiskers(fp, wk, col='#f2ece0'):
    wm = M('gloss', col, 0.4, dens=0.2)
    for g in (wk, wk.mirrored()):
        g.fill('ao', 1.0); fp.add(g, wm, follow=0.8, only=[s for s in fp.names if s.startswith(('smile', 'frown', 'sneer', 'cheek', 'lipUp', 'puff', 'wide'))])


def face_pair(fp, m, mat, **kw):
    """Attach a left-side mesh and its mirror to the face."""
    fp.add(m, mat, **kw); fp.add(m.mirrored(), mat, **kw)


# ------------------------------------------------------------------ heads
def eye_socket(c, eye, er, edir=(0.2, 0, 1), brow=1.0, cheek=1.0, depth=1.0, orbit=1.0):
    """Mould an orbit, brow and cheek around an eyeball and carve the socket. Returns info."""
    eye = A(eye); edir = norm(edir); eR = frame(edir); E = lambda x, y, z: eye + eR @ (A(x, y, z) * er)
    with c.mirror():
        if orbit: c.ell(E(0, 0, -0.45), (er * 1.5 * orbit, er * 1.4 * orbit, er * 1.2), eR, k=er * 0.9)
        if brow: c.tube([E(-0.85, 1.2, 0.35), E(0.2, 1.4, 0.45), E(1.2, 1.0, -0.1)], [er * 0.45 * brow, er * 0.55 * brow, er * 0.42 * brow], k=er * 0.8)
        if cheek: c.ell(E(0.45, -1.4, -0.1), (er * 1.2 * cheek, er * 0.75 * cheek, er * 1.0), eR, k=er * 0.8)
    with c.mirror():
        c.ell(E(0, 0, 1.55 + (1 - depth) * 0.3), (er * 1.28, er * 1.12, er * 1.0), eR, k=er * 0.55, mode='sub')
    return dict(eye=eye, er=er, edir=edir, eR=eR, E=E, yaw=math.degrees(math.atan2(edir[0], edir[2])), pitch=math.degrees(math.asin(edir[1])))


def eye_spec(I, **kw):
    return D(dict(c=tuple(I['eye']), r=I['er'], yaw=I['yaw'], pitch=I['pitch'], up=24, lo=22, w_in=60, w_out=64, tilt=4, thick=0.14, lid_up=38, lid_lo=24,
                  crease=0.4, bulge=0.6, up_pk=0.45, lo_pk=0.55, up_pw=0.75, lo_pw=0.8, reach=(1.6, 1.6, 1.35)), kw)


def fur_mask(h, extra=None, k=1.0):
    m = h.m; a = m.a
    p1 = np.where(a['bag'] > 0, 0, 1.0) * np.where(a['feat'] == 2, sstep(1.0, 1.9, a['ek']), 1) * np.where(a['feat'] == 1, 1 - sstep(0.2, 0.6, a['mring']), 1)
    if extra is not None: p1 = p1 * extra(m.v)
    m.a['p1'] = p1 * k; return m.a['p1']


def coat_uv(fp, k=1.0):
    sp = skin_part(fp)[0]; sp.a['duv'] = fur_uv(fp.W(sp.v)) * k; return sp


def muzzle_chart(c, neck, mouth, corner, chin, nose, brow, crown, back, W, R=None, nape=None, throat=None):
    """Chart for a head with a protruding muzzle. All points (y, z) in the mid plane except corner (x, y, z).
    neck: centre of the neck opening; back: rearmost point of the skull."""
    P = lambda q: A(0, q[0], q[1])
    nk, mo, ch, no, br, cr, bk = map(P, (neck, mouth, chin, nose, brow, crown, back)); co = A(corner)
    L = mo[2] - nk[2]; Hh = cr[1] - ch[1]
    th = P(throat) if throat is not None else lerp(nk, ch, 0.45) + A(0, -Hh * 0.25, 0)
    np_ = P(nape) if nape is not None else A(0, lerp(nk[1], bk[1], 0.4), bk[2] + L * 0.05)
    ctr = A(0, lerp(mo[1], br[1], 0.6), lerp(nk[2], bk[2], 0.1))
    core = lerp(ctr, cr, 0.35)
    B = lambda t: lerp(np_, cr + A(0, 0, -L * 0.2), t) + (bk - lerp(np_, cr, 0.5)) * A(0, 0, 1) * math.sin(math.pi * t) * 1.1
    C = lambda t: lerp(lerp(nk, np_, 0.3), core, t)
    S = lambda f, b, x=W, dz=0.0: A(x, lerp(f[1], b[1], 0.35), lerp(f[2], b[2], 0.5) + dz)
    yz = lambda p: (float(p[1]), float(p[2]))
    rows = []
    def row(s, f, sd, t, cf=None, ins=0.25):
        b = B(t); cf = lerp(f, ctr, 0.45) if cf is None else cf
        rows.append((s, yz(f), tuple(sd), yz(b), ins, tuple(cf), tuple(C(t))))
    n0 = nk + A(0, -Hh * 0.12, 0)
    rows.append((0.0, yz(n0 + A(0, 0, L * 0.5)), (W, n0[1], n0[2]), yz(n0 - A(0, 0, L * 0.5)), 0.3, tuple(n0 + A(0, 0, L * 0.05)), tuple(n0 - A(0, 0, L * 0.05))))
    rows.append((0.08, yz(nk + A(0, 0, L * 0.5)), (W, nk[1], nk[2]), yz(nk - A(0, 0, L * 0.5)), 0.3, tuple(nk + A(0, 0, L * 0.05)), tuple(nk - A(0, 0, L * 0.05))))
    row(0.17, th, S(th, B(0.12)), 0.12, lerp(th, ctr, 0.6))
    row(0.25, ch, A(W, lerp(ch[1], co[1], 0.3), lerp(co[2], nk[2], 0.6)), 0.24, lerp(ch, ctr, 0.5))
    f = lerp(ch, mo, 0.55); row(0.31, f, A(W, lerp(ch[1], co[1], 0.7), lerp(co[2], nk[2], 0.35)), 0.34, lerp(f, ctr, 0.4))
    row(0.38, mo, co, 0.44, A(0, mo[1], lerp(mo[2], co[2], 0.6)))
    f = lerp(mo, no, 0.5); row(0.46, f, co + A(0, Hh * 0.08, -L * 0.03), 0.52, A(0, lerp(mo[1], no[1], 0.3), lerp(mo[2], co[2], 0.6)))
    row(0.54, no, co + A(0, Hh * 0.16, -L * 0.1), 0.60, A(0, lerp(mo[1], no[1], 0.5), lerp(mo[2], co[2], 0.8)))
    f = lerp(no, br, 0.5); row(0.62, f, A(W, lerp(co[1], br[1], 0.6), lerp(co[2], nk[2], 0.5)), 0.68, lerp(f, ctr, 0.6))
    f = lerp(no, br, 0.8); row(0.70, f, A(W, lerp(co[1], br[1], 0.85), lerp(co[2], nk[2], 0.8)), 0.76, lerp(f, ctr, 0.7))
    row(0.78, br, A(W, br[1], lerp(br[2], bk[2], 0.45)), 0.84, lerp(br, ctr, 0.75))
    f = lerp(br, cr, 0.45) + A(0, Hh * 0.06, L * 0.06); row(0.86, f, A(W * 0.9, f[1], lerp(f[2], bk[2], 0.5)), 0.92, lerp(f, core, 0.7))
    row(0.93, cr + A(0, 0, L * 0.15), cr + A(W * 0.5, -Hh * 0.03, 0), 1.0, core)
    rows.append((1.0, yz(cr + A(0, Hh * 0.3, 0.001)), (0.001, cr[1] + Hh * 0.3, cr[2]), yz(cr + A(0, Hh * 0.3, -0.001)), 0.3, tuple(core), tuple(core - A(0, 0, 0.0001))))
    return ring_chart(c, rows, R or W * 1.2)


def preview_face(fp, name, extra=()):
    show_head(fp, f'{SHOTS}/{name}_head.jpg', extra=extra); show_expr(fp, f'{SHOTS}/{name}_expr.jpg')


# ------------------------------------------------------------------ bodies
def biped(H, hip, sh, shx, arm, head, hipx, ank, neck=None, toe=None, stance=None, z=0.0, hz=0.0):
    """Skeleton for a stocky or odd biped. hip, sh: heights; arm: length from shoulder to wrist."""
    Y = lambda f: lerp(hip, sh, f); st = stance or hipx; nk = neck if neck is not None else lerp(sh, head, 0.4)
    J = dict(hips=(0, Y(0.06), z), spine=(0, Y(0.28), z), chest=(0, Y(0.55), z), upperchest=(0, Y(0.80), z), neck=(0, nk, lerp(z, hz, 0.5)), head=(0, head, hz),
             clavicle=(shx * 0.2, sh, z), upperarm=(shx, sh, z), forearm=(shx + arm * 0.52, sh, z), hand=(shx + arm, sh, z),
             thigh=(hipx, hip, z), shin=(lerp(hipx, st, 0.6), lerp(ank, hip, 0.5), z + H * 0.008), foot=(st, ank, z - H * 0.005), toe=(st, ank * 0.3, z + (toe or H * 0.07)))
    return Body(H, J)


def stub_fingers(b, L=0.08, W=0.06, T=0.04):
    """Place finger joints for mitten hands and hooves; returns the grip point."""
    sk = b.sk; o = sk['hand_l']
    sk.set('index1_l', o + A(L * 0.5, 0, W * 0.25)); sk.set('index2_l', o + A(L * 0.75, 0, W * 0.25))
    sk.set('fingers1_l', o + A(L * 0.5, 0, -W * 0.2)); sk.set('fingers2_l', o + A(L * 0.75, 0, -W * 0.2))
    sk.set('thumb1_l', o + A(L * 0.15, -T * 0.2, W * 0.35)); sk.set('thumb2_l', o + A(L * 0.35, -T * 0.3, W * 0.55))
    return o + A(L * 0.45, -T * 0.6, 0)


def foot_w(b, m, k=1.0):
    """Weights for a left foot or shoe."""
    ft, to = b['foot'], b['toe']; H = b.H * k
    tz = sstep(to[2] - 0.03 * H, to[2] + 0.02 * H, m.v[:, 2]) * sstep(ft[1] * 1.4, ft[1] * 0.8, m.v[:, 1]); sz = sstep(ft[1] * 0.9, ft[1] * 1.7, m.v[:, 1])
    b.sk.blend(m, {'toe_l': tz * (1 - sz), 'foot_l': (1 - tz) * (1 - sz), 'shin_l': sz}); return m


def hand_w(b, m, k=0.02):
    o = b['hand']; f = sstep(k * 0.5, -k, m.v[:, 0] - o[0]) * 0.7
    b.sk.blend(m, {'hand_l': 1 - f, 'forearm_l': f}); return m


def neck_blend(y0, y1, tilt=0.3, chest=0.4):
    def nw(P, L):
        w = sstep(y0, y1, L[:, 1] + tilt * np.clip(L[:, 2], -0.15, 0.15)); return {'head': w, 'neck': (1 - w) * (1 - chest), 'upperchest': (1 - w) * chest}
    return nw


def graft(b, fp, k=0.03):
    for c in (b.clay, b.torso): c.ref(fp.h.clay, 0, k=k, c=tuple(fp.o), scale=fp.k)


def body_dims(b, **kw):
    d = measure(b); d.update(kw); return d


def face_meta(fp, eyes, **kw):
    d = dict(eyes=fp.eye_def(**eyes), jawRad=round(math.radians(fp.h.J.get('open', 16)), 3)); d.update(kw); return d


def gain(**kw):
    """gain(smile=1.2) expands to both sides."""
    out = {}
    for k, v in kw.items():
        if k in ('smile', 'frown', 'browUp', 'browDn', 'browIn', 'lipUp', 'cheek', 'squint'): out[k + 'L'] = out[k + 'R'] = v
        else: out[k] = v
    return out


def rest(**kw): return gain(**kw)


def check(fp, name):
    """With BEAST_HEAD=1, render the head and stop."""
    if os.environ.get('BEAST_HEAD'):
        preview_face(fp, name); print('head preview', name); sys.exit(0)


# ------------------------------------------------------------------ one-call creature faces
def surf_at(c, p, d=None, ctr=(0, 0, 0)):
    """Outermost surface point seen from `ctr` through p (or along d from p)."""
    p = A(p); o = A(ctr) if d is None else p - norm(d) * 0.05
    dd = norm(p - A(ctr)) if d is None else norm(d)
    t = c.cast(o[None], dd[None], 1.0, mode=2)[0]
    return o + dd * t if t > 0 else c.project(p[None], it=20)[0]


def lip_path(c, front, corner, ctr=None, n=6, lift=0.0, sag=0.0):
    """Half lip line wrapped around a muzzle from `front` (x=0) to `corner`, found by casting out from a core."""
    f, k = A(front), A(corner); ctr = A(0, f[1], k[2] - (f[2] - k[2]) * 0.3) if ctr is None else A(ctr)
    a1 = math.atan2(k[0] - ctr[0], k[2] - ctr[2]); out = []
    for t in np.linspace(0, 1, n):
        a = a1 * t; y = lerp(f[1], k[1], t) + lift * t ** 2 + sag * math.sin(math.pi * t)
        o = A(ctr[0], y, ctr[2]); d = A(math.sin(a), 0, math.cos(a))
        r = c.cast(o[None], d[None], 1.0, mode=2)[0]; out.append(tuple(float(v) for v in o + d * r))
    return out


def critter(c, I, sk, o, k, skin, *, chin, crown, W, mouth, zc=0.0, neck=None, zn=None, tilt=28, chart=None, eye=None, jaw=None, topo=None, rig=None,
            res=0.8, paint=None, brows=None, lash=None, teeth=None, fur=None, pre=None, chin_at=None, nose=None, cheek=None, uvk=1.6, rot=None):
    """Build a FaceParts for an animal head. mouth: dict with y, w (or path) and overrides. pre(h, r) may add shapes."""
    er = I['er']; E = I['E']; neck = chin - (crown - chin) * 0.15 if neck is None else neck
    ch = chart or neck_chart(c, chin, crown, W * 1.1, zc=zc, neck=neck, zn=zc if zn is None else zn, tilt=tilt, eye_y=float(I['eye'][1]))
    es = eye_spec(I, **(eye or {}))
    w = mouth['w']; u = mouth.get('u', w)
    ms = D(dict(curve=0.0, lip_u=u * 0.10, lip_l=u * 0.13, full_u=u * 0.04, full_l=u * 0.07, bow=0.0, roll=u * 0.11, gap=u * 0.008, depth=u * 1.6, open_h=u * 0.7,
                reach=(1.4, u * 0.45, u * 0.5), corner_in=u * 0.05), mouth)
    my = mouth['path'][0][1] if 'path' in mouth else mouth['y']
    js = D(dict(hinge=(0, lerp(my, I['eye'][1], 0.3), zc), open=20, neck=((0, chin - (crown - chin) * 0.06, zc), (0, 1, 0.7)), neck_w=(crown - chin) * 0.15, corner=0.35), jaw or {})
    tp = D(dict(r_mid=10, c_ew=12, c_side=14, r_top=10, r_nk=4, r_ch=4, c_m=12), topo or {})
    h = Head(c, ch, es, ms, js, res=res, chin=tuple(chin_at or (0, chin, zc + W * 0.6)), **tp)
    mc = h.mouth_c; fs = (crown - chin) * 0.45
    ck = A(cheek) if cheek is not None else surf_at(c, I['eye'] + A(er * 0.6, -er * 1.8, 0), ctr=(0, I['eye'][1] - er, zc))
    ns = A(nose) if nose is not None else c.surf(0, lerp(mc[1], I['eye'][1], 0.5), 1.0)
    r = FaceRig(h, **D(dict(cheek=tuple(ck), brow=tuple(E(0, 1.45, 0.9)), nose=tuple(ns), smile=1.0, browA=0.8, fs=fs, U=u, cheek_r=0.9), rig or {}))
    if pre: pre(h, r)
    col = skin.get('col', '#c8a080'); cls = skin.get('cls', 'skin')
    S = D(dict(cls=cls, lip=tone(col, 0.6), lipA=0.6, lipR=0.5, blush=col, blushA=0.0, shadow=tone(col, 0.55), socketA=0.25, lid=tone(col, 0.92), lidA=0.4, liner='#2a1810', linerA=0.9,
               rough=ROUGH[cls], mottle=0.05, teeth='#f0e8d8', cavity='#3a1010', gum='#a84850', tongue='#c06068', mag=2.0, seamA=0.8, uvk=uvk * k), skin)
    fp = FaceParts(h, r, sk, o, S, k, rot)
    I.update(crown=crown, chin=chin, W=W, zc=zc, p=dict(necklen=chin - neck)); fp.I = I
    if fur is not None: fur_mask(h, fur if callable(fur) else None, 1.0 if callable(fur) else fur)
    late = brows if brows and brows.get('3d') else None
    if brows and not late:
        b = D(dict(w=er * 0.16, th=er * 0.06, col=tone(col, 0.5), y=1.5, arch=0.25, x0=-0.9, x1=1.15, tilt=0.0, taper=(0.8, 1, 0.3), hairs=0, hairlen=1.4, sink=0.6), brows)
        pts = b.get('pts') or [tuple(E(lerp(b['x0'], b['x1'], t), b['y'] + b['arch'] * math.sin(math.pi * t) + b['tilt'] * (t - 0.5), 0.6)[:2]) for t in (0, 0.35, 0.7, 1)]
        fp.brows(pts, b['w'], b['th'], col=b['col'], taper=b['taper'], hairs=b['hairs'], hairlen=b['hairlen'], sink=b['sink'])
    fp.skin(paint)
    if cls == 'fur': coat_uv(fp, S.get('fk', 1.0))
    if late: brows3(fp, I, **D(dict(w=er * 0.16, col=tone(col, 0.5)), {k_: v for k_, v in late.items() if k_ != '3d'}))
    if lash: fp.lashes(**(dict(length=lash, col='#1a1410', n=16) if np.isscalar(lash) else lash))
    if teeth is not None:
        fp.teeth(**D(dict(n=8, h=u * 0.24, w=w * 0.72, over=0.2), teeth)); fp.tongue()
    return fp


def ears_on(fp, base, d, L, w, mat, spring='ear', fur=0.5, trans=None, **kw):
    e, P = long_ear(base, d, L, w, **kw)
    e.a['p1'] = (fur * (1 - e.a['inner'])) if trans is None else np.full(len(e.v), trans)
    fp.ears(e, base, P[-1], mat, spring=spring); return e, P


def ear_mat(col, inner, cls='fur', tip=None, **kw):
    def f(t):
        t.mix(inner, t['inner'] * 0.85)
        if tip: t.mix(tip, sstep(0.6, 1.0, t['t']) * (1 - t['inner']) * 0.6)
    return M(cls, col, None, [vary(0.06, 40), f], **kw)


def limbs(b, arm, leg, k=None):
    """arm: radii at shoulder, elbow, wrist. leg: hip, knee, ankle."""
    ua, fa, ha = b['upperarm'], b['forearm'], b['hand']; th, sh, ft = b['thigh'], b['shin'], b['foot']
    a0, a1, a2 = arm; l0, l1, l2 = leg; k = k or a0 * 0.6
    b.limb(ua, fa, [a0, a0 * 0.98, lerp(a0, a1, 0.6), a1], 'upperarm', k=k)
    b.limb(fa, ha, [a1, a1 * 1.02, lerp(a1, a2, 0.6), a2], 'forearm', k=k * 0.6)
    b.limb(th + A(0, l0 * 0.2, 0), sh, [l0, l0 * 0.95, lerp(l0, l1, 0.6), l1], 'thigh', k=l0 * 0.5)
    b.limb(sh, ft, [l1, l1 * 1.0, lerp(l1, l2, 0.6), l2], 'shin', k=l0 * 0.3)
    return b


def paw(c, x, y0, z0, L, w, h, toes=4, ank=None, spread=1.0, tris=500, top=None):
    """Left foot with toes pointing +Z. Returns an unweighted mesh."""
    cl = Clay(); cl.ell((x, y0 + h * 0.9, z0 + L * 0.3), (w, h, L * 0.55), k=h * 0.5)
    if ank: cl.cone((x, y0 + h, z0), (x, y0 + (top or h * 3), z0), ank, ank, k=h * 0.6)
    tr = w / toes * 1.15
    for i in range(toes):
        o = (i - (toes - 1) / 2) * (2 * w / toes) * spread
        cl.ell((x + o, y0 + h * 0.7, z0 + L * 0.8 - abs(o) * 0.35), (tr, h * 0.68, tr * 1.5), k=tr * 0.45)
    cl.plane((x, y0, 0), (0, -1, 0), k=h * 0.15)
    return cl.mesh(tr / 4, tris=tris)


def tail_on(b, lk, pts, radii, mat, n=18, seg=10, sway=0.1, hz=0.4, kind='tail', extra=(), **kw):
    P = curve(pts, n); m = tube(P, radii, n, seg); m.a['duv'] = m.a['uv'].copy()
    quad_tail(b, lk, [(m, mat, 'body')] + list(extra), P, kind=kind, sway=sway, hz=hz, axis=kw.pop('axis', [0, 1, 0]), **kw); return m


def share_base(b, base, name, size=1024, **kw):
    """Export the parts several looks share."""
    if b is not None:
        for m in base.meshes(): apply_helpers(b, m)
        if getattr(b, 'rebind', 0.8) and b.sk.kind == 'biped':
            dn = base.meta.get('body', {}).get('armDown', 65) * 0.8
            rebind(b.sk, base.meshes(), {'upperarm_l': (0, 0, -dn), 'upperarm_r': (0, 0, dn)}, shoulder_region(b), amount=getattr(b, 'rebind', 0.8))
    base.ao(**kw.pop('ao', {})); seam_ao(base)
    emit_base(base, name, size, **kw)
    return base.meta


def snap(sk): return (list(sk.names), dict(sk.helpers), dict(sk.sockets))
def unsnap(sk, s):
    names, hp, so = s
    for n in sk.names[len(names):]: del sk.idx[n]; del sk.pos[n]; del sk.parent[n]
    sk.names = list(names); sk.helpers = dict(hp); sk.sockets = dict(so)


def body_uv(m, k=1.0): m.a['duv'] = fur_uv(m.v) * k; return m


def brows3(fp, I, w, th=None, col='#3a2418', y=1.5, arch=0.25, x0=-0.9, x1=1.15, tilt=0.0, taper=(0.8, 1, 0.3), n=10, lift=0.0, mat=None, pts=None):
    """Brows laid along the eye frame, for eyes that face sideways."""
    E = I['E']; t = np.linspace(0, 1, n)
    if pts is None: P = np.array([E(lerp(x0, x1, u), y + arch * math.sin(math.pi * u) + tilt * (u - 0.5), 0.5) for u in t])
    else: P = curve(pts, n)
    th = th or w * 0.45; wd = w * np.interp(t, [0, 0.35, 1], taper)
    P, N = fp.onto(P); P = smooth_path(P, 2); N = norm(smooth_path(N, 3))
    g = sweep(P + N * (th * 0.2 + lift), np.stack([wd, th * (0.4 + 0.6 * wd / wd.max())], 1), 6, up=N, capn=2)
    g.a['duv'] = g.a['uv'].copy()
    face_pair(fp, g, mat or M('brow', col, 0.7, dens=0.5), follow=1.0, only=[k for k in fp.names if k.startswith(('brow', 'sneer', 'cheek', 'squint'))])
    return g


def stick(fp, m, mat, at=None, gain=0.8, only=None, pair=False):
    """Attach a rigid piece to the face that rides on the skin near `at`."""
    at = m.v.mean(0) if at is None else A(at)
    for g, p in ([(m, at), (m.mirrored(), at * A(-1, 1, 1))] if pair else [(m, at)]):
        mo = {k: np.tile(d, (len(g.v), 1)) for k, d in fp.follow(p[None], gain, only).items()}
        fp.add(g, mat, mo)
    return m


def seam_ao(lk, r=0.01):
    """After baking, give coincident vertices of the face and body the same occlusion."""
    F = [m for g, m, _ in lk.items if g == 'face' and m.meta.get('keepuv')]; B = [m for g, m, _ in lk.items if g == 'body' and m.meta.get('joined')]
    if not F or not B: return
    f, b = F[0], B[0]; d, i = cKDTree(f.v).query(b.v); s = d < r
    b.a['ao'][s] = f.a['ao'][i[s]]
import char as _char; _char.POST_AO.append(seam_ao)


def dome_chart(c, neck, crown, R, zc=0.0, eye_y=0.0, low=None, spread=0.25, zn=None, drop=0.0):
    """Chart for heads that flow straight into the body. The opening is a level ring at `neck`
    (or tilted down by `drop` degrees)."""
    zn = zc if zn is None else zn; hh = crown - neck; piv = lerp(eye_y, crown, 0.25)
    low = lerp(neck, eye_y, 0.5) if low is None else low
    keys = [(neck - hh * 0.1, neck, zn, -drop), (low, low, lerp(zn, zc, 0.7), -drop * 0.3), (eye_y, eye_y, zc, 0), (piv + hh * 0.1, piv, zc, 22), (piv + (crown - piv) * 1.9, piv, zc, 90)]
    return Chart(c, keys, R, spread=spread, tmax=R * 4)


def weld_neck(b, fp, nw, gap=0.04, rows=3, blend=0.15, axis=(0, 1, 0), reach=None, ease=None, src=None):
    """Cut the body across `axis` and bridge it smoothly to the head's opening. The body is eased
    onto the opening over `ease`, and normals and weights agree on both sides of the seam."""
    P, N, W = fp.neck_ring(nw); cP = P.mean(0); ax = norm(axis); F3 = frame(ax, (0, 0, 1) if abs(ax[1]) > 0.7 else (0, 1, 0)); ease = ease or blend
    k = len(P); u_, v_ = F3[:, 0], F3[:, 1]
    def cyl_(X):
        q = X - cP; return np.arctan2(q @ v_, q @ u_), np.hypot(q @ u_, q @ v_), q @ ax
    def per(a, r):
        o = np.argsort(a); a, r = a[o], r[o]; A3 = np.concatenate([a - 2 * np.pi, a, a + 2 * np.pi]); R3 = np.concatenate([r, r, r])
        return lambda x: np.interp(x, A3, R3) if r.ndim == 1 else np.stack([np.interp(x, A3, R3[:, i]) for i in range(r.shape[1])], 1)
    aP, rP, hP = cyl_(P); fR, fH = per(aP, rP), per(aP, hP)
    src = src or b.m; a0, r0, h0 = cyl_(src.v)
    s = (fH(a0) - gap) - h0
    if reach is not None: s = np.where(r0 > reach, 1.0, s)
    body = clip(src, s).largest(0.2)
    L = min(loops(body), key=lambda l: np.linalg.norm(body.v[l].mean(0) - cP))
    aQ, rQ, _ = cyl_(body.v[L]); fQ = per(aQ, rQ)
    aB, rB, hB = cyl_(body.v); d = fH(aB) - gap - hB
    w = sstep(ease, 0.0, d) * (sstep(reach, reach * 0.7, rB) if reach is not None else 1)
    # pull the cut loop most of the way toward the head's radius
    tgt = lerp(fQ(aB), fR(aB), 0.6)
    R_ = np.outer(np.cos(aB), u_) + np.outer(np.sin(aB), v_)
    body.v = body.v + R_ * ((tgt - fQ(aB)) * w)[:, None]
    aQ, rQ, hQ = cyl_(body.v[L]); fQ, fHQ = per(aQ, rQ), per(aQ, hQ)
    D_ = np.outer(np.cos(aP), u_) + np.outer(np.sin(aP), v_)
    rings = [P]
    for r in range(1, rows + 1):
        t = r / (rows + 1); e = t * t * (3 - 2 * t) * 0.5 + t * 0.5
        rings.append(cP + D_ * lerp(rP, fQ(aP), e)[:, None] + np.outer(lerp(hP, fHQ(aP), t), ax))
    V = np.vstack(rings); nb = len(body.v); F = []
    for r in range(rows): F += ring_mesh([np.arange(k) + r * k, np.arange(k) + (r + 1) * k])
    Z = zipper(rings[-1], body.v[L]); Z = np.where(Z < k, Z + nb + rows * k, L[np.maximum(Z - k, 0)])
    F = np.vstack([np.array(F) + nb, Z]); allV = np.vstack([body.v, V])
    fn = np.cross(allV[F[:, 1]] - allV[F[:, 0]], allV[F[:, 2]] - allV[F[:, 0]]); cen = allV[F].mean(1) - cP
    if (fn * cen).sum() < 0: F = F[:, ::-1]
    out = Mesh(allV, np.vstack([body.f, F]))
    sw = np.concatenate([sstep(ease * 1.2, 0, d) * 0.6, np.zeros(k), np.ones(rows * k)])
    out.v = out.smoothed(4, 0.5, 0, sw); out.normals()
    # normals: authored below, shared across the seam
    f = np.concatenate([sstep(ease * 1.6, ease * 0.6, d), np.ones(len(V))])
    NN = norm(lerp(np.vstack([body.n, out.n[nb:]]), out.n, f[:, None]))
    seam = norm(N + out.n[nb:nb + k]); NN[nb:nb + k] = seam
    out.n = NN
    sp = skin_part(fp)[0]; Pw = fp.W(sp.v); aF, _, hF = cyl_(Pw)
    ff = sstep(blend, 0.0, hF - fH(aF)) * (sp.a['bag'] == 0)
    fN = per(aP, seam - N); sp.n = norm(sp.n + (fN(aF) @ fp.R) * ff[:, None])
    tmp = Mesh(V, np.zeros((0, 3))); b.weigh(tmp, it=0)
    t = sstep(0, 1, np.repeat(np.arange(rows + 1) / (rows + 1), k))[:, None]
    fW = per(aP, b.sk.fit(W).astype(float)); bw = (sstep(ease, 0, d) * 0.7 * (w > 0))[:, None]
    BW = b.sk.fit(body.w) * (1 - bw) + fW(aB) * bw
    out.w = np.vstack([BW, np.tile(b.sk.fit(W), (rows + 1, 1)) * (1 - t * 0.3) + b.sk.fit(tmp.w) * t * 0.3]).astype(np.float32)
    out.meta['joined'] = True; b.seam_y = float(P[:, 1].min())
    return out



def snout_chart(c, core, mouth, corner, neck, ndir=(0, -1, 0), crown=None, R=0.1, nose=None, brow=None, back=None, nr=None, reach=0.6):
    """Chart for heads with a muzzle. core: point inside the skull. mouth: front of the lips. corner: left mouth corner.
    neck: centre of the opening; ndir points down the neck. Rows fan from the throat, around the muzzle, over the crown."""
    C, Mo, K_, N0 = A(core), A(mouth), A(corner), A(neck); nd = norm(ndir); X = A(1, 0, 0)
    def out(o, d):
        d = norm(d); t = c.cast(A(o)[None], d[None], reach, mode=2)[0]
        return A(o) + d * (t if t > 0 else R)
    def outin(o, d):
        d = norm(d); t = c.cast(A(o)[None], d[None], reach, mode=1)[0]
        return A(o) + d * (t if t > 0 else R)
    Cr = A(crown) if crown is not None else out(C, (0, 1, 0))
    Bk = A(back) if back is not None else out(C, (0, 0, -1))
    nf = norm(np.cross(X, -nd))            # throat side of the neck
    L = Mo[2] - C[2]; Hh = Cr[1] - Mo[1]
    inner = A(0, Mo[1] + Hh * 0.12, lerp(C[2], Mo[2], 0.55))
    if c.d(inner[None])[0] > -0.002: inner = A(0, Mo[1] + Hh * 0.2, lerp(C[2], Mo[2], 0.4))
    No = A(nose) if nose is not None else out(inner, (0, 0.5, 1))
    Br = A(brow) if brow is not None else out(C, (0, 0.45, 1))
    Ch = out(inner, (0, -1, 0.5)); Th = out(lerp(C, N0, 0.5), nf + A(0, -0.3, 0.3))
    Np = outin(lerp(C, N0, 0.7), -nf)
    nr = nr or np.linalg.norm(outin(N0, X) - N0)
    # back path from nape over the occiput to the crown
    BP = curve([Np, lerp(Np, Bk, 0.5) + A(0, 0, -R * 0.1), Bk, lerp(Bk, Cr, 0.5) + norm(lerp(Bk, Cr, 0.5) - C) * R * 0.3, Cr], 50)
    BP = np.array([out(lerp(lerp(C, N0, 0.6), C, min(1, i / 20)), p - lerp(lerp(C, N0, 0.6), C, min(1, i / 20))) for i, p in enumerate(BP)])
    B = lambda t: BP[int(np.clip(t, 0, 1) * 49)]
    CB = lambda t: lerp(lerp(C, N0, 0.6), lerp(C, Cr, 0.4), t)
    rows = []
    for s, f in ((0.0, 0.0), (0.07, 0.35)):
        o = lerp(N0, lerp(C, N0, 0.7), f); rows.append((s, o + nf * nr, o + X * nr, o - nf * nr, o + nf * nr * 0.2, o - nf * nr * 0.2))
    def side(f, b, x=None, toward=None):
        m = lerp(f, b, 0.4) if toward is None else toward
        return out(A(0, m[1], m[2]), (1, 0, 0))
    def row(s, f, sd, t, cf):
        rows.append((s, f, sd, B(t), cf, CB(t)))
    row(0.16, Th, side(Th, B(0.1)), 0.1, lerp(Th, C, 0.6))
    row(0.25, Ch, side(Ch, B(0.2), toward=lerp(A(0, Ch[1], K_[2]), C, 0.3) + A(0, -Hh * 0.2, 0)), 0.2, lerp(inner, C, 0.4) - A(0, Hh * 0.05, 0))
    f = lerp(Ch, Mo, 0.55); f = out(inner, f - inner)
    row(0.32, f, lerp(K_, C, 0.25) + A(K_[0] * 0.2, -Hh * 0.15, 0), 0.3, inner)
    row(0.39, Mo, K_, 0.4, inner)
    f = out(inner, lerp(Mo, No, 0.5) - inner); row(0.46, f, K_ + A(0, Hh * 0.12, -L * 0.05), 0.48, inner)
    row(0.54, No, K_ + A(0, Hh * 0.25, -L * 0.15), 0.56, inner + A(0, Hh * 0.05, 0))
    f = out(lerp(inner, C, 0.5), lerp(No, Br, 0.5) - lerp(inner, C, 0.5)); row(0.63, f, side(f, B(0.65), toward=lerp(f, C, 0.6)), 0.65, lerp(inner, C, 0.6))
    row(0.74, Br, side(Br, B(0.76), toward=lerp(Br, C, 0.8)), 0.76, C)
    f = out(C, norm(Br - C) + norm(Cr - C)); row(0.85, f, out(C, (1, 0.8, 0)), 0.88, lerp(C, Cr, 0.3))
    f = out(lerp(C, Cr, 0.4), norm(Cr - C) + norm(Br - C) * 0.3); row(0.93, f, out(lerp(C, Cr, 0.4), (0.4, 1, 0)), 0.95, lerp(C, Cr, 0.4))
    ct = lerp(C, Cr, 0.4); e = R * 0.01
    rows.append((1.0, Cr + A(0, R, e), Cr + A(e, R, 0), Cr + A(0, R, -e), ct, ct - A(0, 0, e * 0.1)))
    return loft_chart(c, rows, R, tmax=reach)


def snout_face(c, I, sk, o, k, skin, *, core, mouth, corner, neck, ndir=(0, -1, 0), crown, chin, W, u, hinge, mw=None, lift=0.0, sag=0.0, mctr=None, chart=None, **kw):
    """critter() for a muzzled head. mouth, corner: front and left end of the lips."""
    Mo, K_, C = A(mouth), A(corner), A(core)
    path = lip_path(c, Mo, K_, ctr=mctr if mctr is not None else (0, Mo[1], K_[2] - (Mo[2] - K_[2]) * 0.25), lift=lift, sag=sag, n=7)
    ck = kw.pop('ck', {})
    ch = chart or snout_chart(c, C, path[0], path[-1], neck, ndir, (0, crown, C[2]), W * 1.1, **ck)
    dep = Mo[2] - K_[2]
    ms = D(dict(path=path, w=mw or K_[0], u=u, reach=(1.25, u * 0.45, u * 0.45), depth=max(dep * 1.3, u * 1.6), open_h=u * 0.6, bagw=0.75, taper_u=0.5, taper_l=0.5), kw.pop('mspec', {}))
    N0 = A(neck); nd = norm(ndir)
    js = D(dict(hinge=tuple(hinge), open=22, neck=(tuple(lerp(N0, C, 0.25)), tuple(-nd + A(0, 0, 0.5))), neck_w=W * 0.3, corner=0.25, band=0.4), kw.pop('jaw', {}))
    tp = D(dict(r_mid=14, r_ch=6, r_nk=4, c_ew=12, c_side=14, c_m=14, r_top=10, r_m=8, level=True, even=10, col_u=0.5, c_ei=4), kw.pop('topo', {}))
    rg = D(dict(fs=W * 1.1, U=u, pucker=0.6, smile=0.8, sneerA=0.6), kw.pop('rig', {}))
    pre0 = kw.pop('pre', None)
    def pre(h, r):
        muzzle_smile(r, u * 0.35, u * 0.3, u * 0.12, u * 1.3)
        if pre0: pre0(h, r)
    kw.setdefault('chin_at', tuple(lerp(A(path[0]), N0, 0.3) + A(0, -W * 0.3, 0)))
    skin = D(dict(mag=1.8, sigma=W * 1.4), skin)
    return critter(c, I, sk, o, k, skin, chin=chin, crown=crown, W=W, zc=float(C[2]), mouth=ms, chart=ch, jaw=js, topo=tp, rig=rg, pre=pre, **kw)


def ruff(fp, pts, d, L, w, mat, n=3, seed=1, up=(0, 0, 1), jit=0.3, flat=0.5):
    """Tufts of fur sprouting from the face at left-side points, mirrored."""
    rng = np.random.default_rng(seed); ms = []
    for p in pts:
        for i in range(n):
            q, nn = fp.onto((A(p) + rng.normal(0, w * 0.6, 3))[None]); q, nn = q[0], nn[0]
            dd = norm(A(d) + nn * 0.3 + rng.normal(0, jit, 3)); l = L * rng.uniform(0.7, 1.2)
            P = bez(q - nn * w * 0.4, q + dd * l * 0.5 + nn * l * 0.1, q + dd * l, n=5)
            ms.append(lock(P, w, w * flat, up=nn, taper=(0.8, 1, 0.1), seed=rng.random(), seg=5))
    face_pair(fp, merge(ms), mat, follow=0.5, only=[s for s in fp.names if s.startswith(('jaw', 'cheek', 'smile'))])
