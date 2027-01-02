"""Life of the Smoke Ring, sculpted from distance fields and rigged in Blender. Creatures face +Z.
Bone names tell the game how to move them: t0.. tail, w<i>a/w<i>b fins, j<i> jaws, a<i>_<k> limbs, p pulse.
blender -b --python creatures.py -- [names] [preview]"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from beast import *

V3 = lambda *a: np.array(a, float)


def radial(i, n=3, ph=math.pi / 2):
    a = ph + i * 2 * math.pi / n; return V3(math.cos(a), math.sin(a), 0)


def spine(r, sc, zs, rad, k=0.1, y=0.0):
    """Body from nose (zs[0]) to tail. First segment is the core, the rest a tail chain."""
    pts = [V3(0, y, z) for z in zs]
    r.bone('core', None, pts[1]); bones = ['core']
    for i in range(1, len(pts) - 1): bones.append(r.bone(f't{i-1}', bones[-1], pts[i]))
    for i in range(len(pts) - 1): sc.limb(pts[i], pts[i + 1], rad[i], rad[i + 1], k, bones[i])
    return bones, pts


def fin(r, i, parent, root, out, span, chord, sweep, col, col2, rib='#d8d0c0', n=10, m=6, serr=0.0, axis=(0, 0, -1), ribr=0.03, kind='memb', shape=0.8, rays=0, bend=0.0):
    """A membrane stretched between ribs, hinged on two bones."""
    root, out, ax = V3(*root), norm(out), norm(axis)
    a = r.bone(f'w{i}a', parent, root); mid = root + out * span * 0.5 + ax * sweep * 0.4; b = r.bone(f'w{i}b', a, mid)
    r.marks[f'w{i}'] = list(norm(np.cross(out, ax)))
    U, W = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m), indexing='ij')
    if rays: n, m = max(n, rays * 6), max(m, 8); U, W = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m), indexing='ij')
    ch = chord * (1 - U ** 1.5 * shape) * (0.75 + 0.35 * np.sin(np.minimum(U * 1.6, 1) * 1.57)) * (1 - serr * (np.abs(np.sin(U * math.pi * (rays or 4)))))
    ch = ch * np.sqrt(np.clip(1 - (U - 0.85).clip(0) / 0.15 * 0.95, 0.05, 1))
    lead = sweep * U ** 1.3
    nrm = norm(np.cross(out, ax))
    P = root + out * (U * span)[..., None] + ax * (lead + W * ch - chord * 0.3)[..., None] + nrm * (np.sin(W * math.pi) * chord * 0.08 + bend * span * U ** 2 + (0.02 * chord * np.cos(U * math.pi * 2 * rays) * W if rays else 0))[..., None]
    v, t, uv = geo.grid(P)
    f = U.ravel(); Wt = np.zeros((len(v), len(r.bones))); k = sstep(0.3, 0.7, f); Wt[:, r.bones.index(a)] = 1 - k; Wt[:, r.bones.index(b)] = k
    g = W.ravel(); veins = (0.7 + 0.3 * (0.5 - 0.5 * np.cos(f * math.pi * 2 * rays))) if rays else 0.85 + 0.15 * np.sin(f * 40)
    veins = veins * (0.9 + 0.15 * geo.noise3(v * 6 / span, i))
    c = mixc(col, col2, np.clip(g * 0.8 + f * 0.4, 0, 1)) * veins[:, None]
    if rays: c = c * (1 - 0.5 * sstep(0.85, 1, g))[:, None]
    r.add(v, t, Wt, c, kind, n=np.tile(nrm, (len(v), 1)), occl=False)
    if ribr:
        path = P[:, 0]
        tv, tt, _ = geo.tube(path, np.linspace(ribr, ribr * 0.2, n), 5, caps=True)
        ff = np.concatenate([np.repeat(np.linspace(0, 1, n), 6), np.zeros(6), np.ones(6)])
        Wt = np.zeros((len(tv), len(r.bones))); k = sstep(0.3, 0.7, ff); Wt[:, r.bones.index(a)] = 1 - k; Wt[:, r.bones.index(b)] = k
        r.add(tv, tt, Wt, rib, 'gloss', occl=False)


def eye(r, bone, c, d, s, iris='#e0a020'):
    c, d = V3(*c), norm(d)
    v, t, _ = geo.ellipsoid(c, s, 12, 8); r.add(v, t, bone, iris, 'eye', occl=False)
    v, t, _ = geo.ellipsoid(c + d * s * 0.62, s * 0.5, 10, 6); r.add(v, t, bone, '#080808', 'eye', occl=False)


def spike(r, bone, a, b, rad, col='#e8e0c8', seg=5):
    v, t, _ = geo.tube([a, b], [rad, rad * 0.05], seg, caps=True); r.add(v, t, bone, col, 'gloss', occl=False)


def limb(r, sc, i, parent, pts, rad, k=0.05, tag=None):
    bs = []
    for j in range(len(pts) - 1): bs.append(r.bone(f'a{i}_{j}', bs[-1] if bs else parent, pts[j]))
    sc.chain([V3(*p) for p in pts], rad, k, bs, tag); return bs


def skin(top, belly, f=1.0, seed=0, spots=None, axis=None):
    def col(v, n):
        up = n[:, 1] if axis is None else (n * axis).sum(1)
        c = mixc(belly, top, sstep(-0.4, 0.4, up + geo.noise3(v * f, seed) * 0.4))
        c *= (0.85 + 0.25 * geo.noise3(v * f * 4, seed + 1))[:, None]
        if spots: c = c * (1 - (m := sstep(0.35, 0.5, geo.noise3(v * f * 2.5, seed + 7)))[:, None] * 0.7) + hexc(spots) * m[:, None] * 0.7
        return c
    return col


def jaws(r, sc, base, tip, rad, n=3, spread=0.5, teeth=6, k=0.05):
    """Radially arranged jaws."""
    base, tip = V3(*base), V3(*tip); L = np.linalg.norm(tip - base); out = []
    for i in range(n):
        d = radial(i, n); a = base + d * rad * 0.6; b = tip + d * rad * spread
        j = r.bone(f'j{i}', 'core', a); r.marks[f'j{i}'] = list(norm(np.cross(V3(0, 0, 1), d)))
        sc.limb(a, b, rad * 0.55, rad * 0.15, k, j, tag='jaw'); out.append((j, a, b, d))
    return out


def fangs(r, js, rad, n=6, col='#efe6cc'):
    for j, a, b, d in js:
        for i in range(n):
            f = 0.3 + 0.65 * i / n; p = a + (b - a) * f - d * rad * (0.5 - 0.35 * f) * 0.8
            spike(r, j, p, p - d * rad * 0.45 + V3(0, 0, rad * 0.1), rad * 0.08, col, 4)


# ------------------------------------------------------------------
def swordbird():
    r = Rig('swordbird'); sc = Sculpt()
    zs = [3.5, 1.5, -1, -3.5, -6, -8.5, -10.5]; rad = [1.5, 1.75, 1.35, 0.85, 0.5, 0.3, 0.2]
    bs, pts = spine(r, sc, zs, rad, 0.5)
    sc.ball((0, 0, 2.6), (1.9, 1.8, 2.5), 0.6, 'core')
    sc.ball((0, 0, 4.6), 1.1, 0.3, sub=True)
    js = jaws(r, sc, (0, 0, 3.4), (0, 0, 8.2), 1.9, 3, 0.75, k=0.25)
    for j, a, b, d in js: sc.limb(a + d * 0.5, a + (b - a) * 0.6 + d * 0.35, 0.5, 0.2, 0.2, j, tag='ridge')
    for i in range(3):
        d = radial(i, 3, math.pi / 2 + math.pi / 3)
        sc.limb(d * 1.9 + V3(0, 0, 4.2), d * 1.9 + V3(0, 0, 2.6), 0.3, 0.45, 0.25, 'core', tag='ridge')  # brow
        sc.limb(d * 1.5 + V3(0, 0, 2.5), d * 1.2 + V3(0, 0, -1.5), 0.4, 0.2, 0.3, 'core', tag='ridge')
        for z in np.arange(-1.5, -9.5, -1.1):
            bi = int(np.clip(np.searchsorted([-p[2] for p in pts], -z) - 1, 0, len(bs) - 1)); rr = np.interp(-z, [-p[2] for p in pts], rad)
            sc.limb(d * rr * 0.7 + V3(0, 0, z), d * (rr + 0.5 + rr * 0.4) + V3(0, 0, z - 0.9), 0.2, 0.05, 0.1, bs[bi], tag='ridge')
    def col(v, n):
        ang = np.arctan2(v[:, 1], v[:, 0]); tri3 = 0.5 + 0.5 * np.cos(3 * (ang - math.pi / 2))
        c = mixc('#3c4250', '#8c8478', sstep(0.3, 0.9, tri3 + geo.noise3(v * 0.8, 1) * 0.3))
        c *= (0.75 + 0.3 * (0.5 + 0.5 * np.sin(v[:, 2] * 2.2 + geo.noise3(v * 0.7, 4) * 3)))[:, None]
        m = sc.tagw(v, 'ridge', 0.1)[:, None]; c = c * (1 - m) + hexc('#c4b8a0') * m
        inner = np.maximum(sc.tagw(v, 'jaw', 0.15) * sstep(0.2, -0.5, (n * norm(v * [1, 1, 0])).sum(1)), (np.linalg.norm(v - [0, 0, 4.4], axis=1) < 1.3) * 1.)[:, None]
        return c * (1 - inner) + hexc('#6a2024') * inner
    r.body(sc, 0.1, 12000, col, 'hide', 0.3, disp=lambda p: geo.noise3(p * 1.2, 3) * 0.06 + 0.04 * np.sin(p[:, 2] * 6))
    fangs(r, js, 1.9, 9)
    for i in range(3):
        d = radial(i, 3, math.pi / 2 + math.pi / 3)
        eye(r, 'core', d * 1.95 + V3(0, 0, 3.3), d + V3(0, 0, 0.4), 0.4, '#ffb020')
        if i == 0:  # the fluff over one eye
            c0 = d * 2.0 + V3(0, 0, 3.2)
            v, t, _ = geo.ellipsoid(c0, (0.8, 0.8, 1.1), 16, 12); v = v + (geo.noise3(v * 4, 2) * 0.18)[:, None] * norm(v - c0)
            r.add(v, t, 'core', mixc('#2f5a18', '#8ab048', np.clip(geo.noise3(v * 5) + .5, 0, 1)), 'fur')
        fin(r, i, 'core', d * 1.2 + V3(0, 0, 1.2), d, 9, 5.0, 3.5, '#4a3c48', '#b08a78', '#cfc4b0', serr=0.14, ribr=0.22, rays=6, bend=0.08, shape=0.7)
    tip = pts[-1]
    for i, sg in enumerate((1, -1)):
        d = norm(V3(sg, 0, -1.1))
        fin(r, 3 + i, bs[-1], tip, d, 6, 3.0, 1.5, '#7a6a78', '#c8b8a8', '#e8e0c8', serr=0.25, ribr=0.2, rays=5)
        for k in range(10):
            u = (0.6 + k * 0.52) / 6; p = tip + d * 6 * u + V3(0, 0, -1.5 * u ** 1.3 + 0.9)
            spike(r, f'w{3+i}{"a" if u < 0.5 else "b"}', p, p + V3(sg * 0.25, 0, 0.6), 0.12)
    r.marks['eye'] = (0, 0, 3.5)
    return r, dict(aod=1.5)


def musrum():
    r = Rig('musrum'); sc = Sculpt()
    r.bone('core', None, (0, 0, 0)); r.bone('p', 'core', (0, 0, 0.4)); r.bone('t0', 'core', (0, 0, -0.2)); r.bone('t1', 't0', (0, 0, -0.8))
    sc.ball((0, 0, 0.5), (1.1, 1.1, 0.75), 0.2, 'p', tag='cap'); sc.ball((0, 0, -0.05), (0.95, 0.95, 0.45), 0.1, sub=True)
    sc.chain([V3(0, 0, 0.4), V3(0, 0, -0.2), V3(0, 0, -0.8), V3(0, 0, -1.3)], [0.4, 0.32, 0.26, 0.2], 0.15, ['core', 't0', 't1'])
    sc.ball((0, 0, -1.35), 0.13, 0.05, sub=True)
    def col(v, n):
        cap = sc.tagw(v, 'cap', 0.1); gill = sstep(0.2, -0.4, n[:, 2]) * cap
        c = mixc('#d8b8a0', '#a0604c', cap) * (1 - gill * 0.35 * (0.5 + 0.5 * np.sin(np.arctan2(v[:, 1], v[:, 0]) * 30)))[:, None]
        sp = sstep(0.4, 0.55, geo.noise3(v * 4, 3))[:, None] * cap[:, None]
        return c * (1 - sp) + hexc('#e8d0b0') * sp
    r.body(sc, 0.05, 2400, col, 'flesh', 0.15)
    for i in range(6):
        d = radial(i, 6); a = d * 0.8 + V3(0, 0, 0.25)
        b = r.bone(f'a{i}_0', 'core', a); b2 = r.bone(f'a{i}_1', b, a + V3(0, 0, -0.6))
        tendril(r, [a, a + d * 0.1 + V3(0, 0, -0.5), a - d * 0.1 + V3(0, 0, -1.0), a + V3(0, 0, -1.4)], 0.06, 0.015, [b, b2], '#b08070')
        eye(r, 'p', d * 1.05 + V3(0, 0, 0.5), d, 0.07, '#302020')
    return r, dict(aod=0.4)


def bird(name, L, R, top, belly, wing, wing2, tailc, n=3, span=1.0, cell=None, tris=1500, hooks=False, beak=True):
    r = Rig(name); sc = Sculpt()
    bs, pts = spine(r, sc, [L * 0.5, L * 0.2, -L * 0.1, -L * 0.35, -L * 0.5], [R * 0.5, R, R * 0.8, R * 0.4, R * 0.15], R * 0.4)
    sc.ball((0, 0, L * 0.42), R * 0.7, R * 0.3, 'core')
    r.body(sc, cell or R / 7, tris, skin(top, belly, 2 / L, 4), 'hide', R * 0.3)
    if beak: spike(r, 'core', (0, 0, L * 0.5), (0, 0, L * 0.72), R * 0.3, '#d8c8a0', 6)
    for i in range(n):
        d = radial(i, n, 0 if n == 2 else math.pi / 2)
        e = radial(i, n, (0 if n == 2 else math.pi / 2) + math.pi / n)
        eye(r, 'core', e * R * 0.62 + V3(0, 0, L * 0.45), e, R * 0.2)
        fin(r, i, 'core', d * R * 0.7 + V3(0, 0, L * 0.15), d, L * span, L * 0.5, L * 0.35, wing, wing2, top, n=8, m=4, ribr=R * 0.08, kind='satin', rays=4 if tris > 1000 else 0, serr=0.1, bend=0.06)
        fin(r, n + i, bs[-1], pts[-1], norm(d * 0.6 + V3(0, 0, -1)), L * 0.45, L * 0.25, L * 0.1, tailc, tailc, tailc, n=5, m=3, ribr=0, kind='satin')
        if hooks:
            p = pts[-1] + norm(d * 0.6 + V3(0, 0, -1)) * L * 0.45
            v, t, _ = geo.tube(geo.spline([p, p + V3(0, 0, -L * 0.1), p + d * L * 0.08 + V3(0, 0, -L * 0.14), p + d * L * 0.12 + V3(0, 0, -L * 0.06)], 6), np.linspace(R * 0.12, 0.01, 6), 5, caps=True)
            r.add(v, t, f'w{n+i}b', '#e8e0c8', 'gloss', occl=False)
    return r, dict(aod=R)


def flasher(): return bird('flasher', 1.2, 0.2, '#6a6a6a', '#8a8a88', '#f0c020', '#d02020', '#c02020', 2, 0.9, tris=700)
def salmon(): return bird('salmon', 3.2, 0.6, '#b85a48', '#e8a088', '#c86a50', '#f0b090', '#a04a40', 3, 0.8, tris=2200, hooks=True)
def waterbird(): return bird('waterbird', 1.4, 0.22, '#8090a0', '#d0d8e0', '#a0b0c0', '#e0f0ff', '#90a0b0', 3, 0.6, tris=600)


def drillbit():
    r = Rig('drillbit'); r.bone('core', None, (0, 0, 0))
    z = np.linspace(-0.6, 0.7, 30); a = np.linspace(0, 2 * np.pi, 19); A, Z = np.meshgrid(a, z, indexing='ij')
    R = 0.22 * np.clip((0.7 - Z) / 1.0, 0, 1) ** 0.8 * np.clip((Z + 0.6) / 0.15, 0.2, 1) * (1 + 0.25 * np.sin(A * 3 + Z * 18))
    v, t, _ = geo.grid(np.stack([np.cos(A) * R, np.sin(A) * R, Z], -1)); t = geo.outward(v, t)
    r.add(v, t, 'core', mixc('#3a3028', '#a89878', sstep(-0.6, 0.7, v[:, 2])), 'chitin')
    for i in range(3): fin(r, i, 'core', radial(i) * 0.15 + V3(0, 0, -0.3), radial(i), 0.5, 0.3, 0.2, '#c0b090', '#e0d0b0', n=4, m=3, ribr=0)
    return r, dict(aod=0.2)


def dumbo():
    r = Rig('dumbo'); sc = Sculpt()
    r.bone('core', None, (0, 0, 0)); r.bone('p', 'core', (0, 0, -1))
    sc.ball((0, 0, -0.8), (2.6, 2.5, 3.2), 0.8, 'p'); sc.ball((0, 0.2, 1.8), (1.9, 1.8, 1.8), 0.8, 'core')
    nose = [(0, 0, 3), (0, -0.2, 4.6), (0, -0.6, 6.2), (0, -0.6, 7.8), (0, -0.2, 9)]
    nb = limb(r, sc, 0, 'core', nose, [1.0, 0.75, 0.55, 0.4, 0.25], 0.3, 'nose')
    sc.limb((0, 1.5, 2.2), (0, 3.4, 3.0), 0.35, 0.25, 0.3, 'core')
    claws = []
    for i in range(3):
        d = radial(i, 3, -math.pi / 2); pts = [d * 2 + V3(0, 0, 0), d * 4 + V3(0, 0, 1), d * 5 + V3(0, 0, 3), d * 4.2 + V3(0, 0, 4.5)]
        bs = limb(r, sc, i + 1, 'core', pts, [0.8, 0.6, 0.45, 0.3], 0.3, 'leg'); claws.append((bs[-1], pts[-1], d))
    for i in range(3):
        d = radial(i, 3, math.pi / 2); sc.ball(d * 1.6 + V3(0, 0, -1.5), (1.6, 1.6, 2.4), 0.8, 'p')
    sc.ball((0, -1.2, 3.2), 0.7, 0.3, sub=True)
    base = skin('#6e6070', '#b8a0a0', 0.35, 5, '#54465a')
    r.body(sc, 0.13, 8000, lambda v, n: base(v, n) * (1 - 0.2 * (0.5 + 0.5 * np.sin(v[:, 2] * 9)) * sc.tagw(v, 'nose', 0.1))[:, None], 'hide', 0.35, disp=lambda p: geo.noise3(p * 1.5, 1) * 0.07 + 0.05 * np.sin(p[:, 2] * 9) * (p[:, 2] > 3.5))
    spike(r, nb[-1], nose[-1], V3(0, 0.1, 10.2), 0.18, '#e0d0a0', 6)
    eye(r, 'core', (0, 3.6, 3.1), (0, 0.3, 1), 0.55, '#d0d040')
    for b, p, d in claws:
        for o in (-0.3, 0.3):
            s = np.cross(d, V3(0, 0, 1)) * o; spike(r, b, p + s, p + s * 1.5 + V3(0, 0, 1.3) - d * 0.4, 0.2)
    for i in range(3):
        d = radial(i, 3, math.pi / 2 + 0.5)
        fin(r, i, 'core', d * 1.6 + V3(0, 0, 1.2), d, 5, 5, 1.5, '#7a6080', '#d8a8b0', '#6a5a68', ribr=0.18, shape=0.5, rays=5, serr=0.08, bend=0.1)
    r.marks['eye'] = (0, 3.6, 3.1)
    return r, dict(aod=1.5)


def shell():
    r = Rig('shell'); sc = Sculpt(); r.bone('core', None, (0, 0, 0))
    for i in range(5): sc.ball((0, 0.1 * math.sin(i), 0.6 - i * 0.35), (0.8 - i * 0.1, 0.5 - i * 0.05, 0.35), 0.08, 'core')
    tips = []
    for i, sg in enumerate((1, -1)):
        pts = [(sg * 0.5, 0, 0.7), (sg * 1.0, 0.1, 1.2), (sg * 0.7, 0, 1.8)]
        bs = limb(r, sc, i, 'core', pts, [0.18, 0.15, 0.2], 0.08); tips.append((bs[-1], V3(*pts[-1]), sg))
        for k in range(3):
            limb(r, sc, 2 + i * 3 + k, 'core', [(sg * 0.6, -0.1, 0.3 - k * 0.4), (sg * 1.2, -0.1, 0.3 - k * 0.5), (sg * 1.4, -0.6, 0.2 - k * 0.6)], [0.1, 0.08, 0.04], 0.05)
    r.body(sc, 0.045, 2400, skin('#5a4a3a', '#a08a70', 2, 3, '#3a3028'), 'chitin', 0.06)
    for b, p, sg in tips:
        spike(r, b, p, p + V3(-sg * 0.3, 0.1, 0.6), 0.14, '#c8b8a0'); spike(r, b, p, p + V3(-sg * 0.4, -0.1, 0.4), 0.1, '#c8b8a0')
    for sg in (1, -1): eye(r, 'core', (sg * 0.25, 0.4, 0.9), (0, 0.5, 1), 0.1, '#101010')
    return r, dict(aod=0.4)


def triune(name='triune', s=1.0):
    r = Rig(name); sc = Sculpt()
    zs = [z * s for z in (5.5, 2.5, 0, -2.5, -4.5, -6.5)]; rad = [x * s for x in (0.35, 1.15, 1.2, 0.9, 0.5, 0.15)]
    bs, pts = spine(r, sc, zs, rad, 0.5 * s)
    def col(v, n):
        h = v[:, 1] / s + geo.noise3(v / s, 2) * 0.1
        c = mixc('#ff6a10', '#3a68a8', sstep(-0.45, -0.25, h)); c = c * (1 - (w := np.exp(-((h + 0.2) / 0.06) ** 2))[:, None] * .8) + hexc('#f0e8d8') * w[:, None] * .8
        return c * (0.85 + 0.15 * np.sin(v[:, 2] / s * 4 + v[:, 1] / s * 3))[:, None] * (1 - 0.3 * sstep(0.5, 1.1, h))[:, None]
    r.body(sc, 0.1 * s, 4500 if s == 1 else 2500, col, 'hide', 0.4 * s)
    for sg in (1, -1):
        eye(r, 'core', (sg * 0.85 * s, 0.35 * s, 3.2 * s), (sg, 0.3, 0.3), 0.3 * s, '#f0e060')
        fin(r, 1 + sg, 'core', (sg * 1.0 * s, 0, 1.2 * s), (sg, -0.1, 0), 3.4 * s, 2.2 * s, 2.0 * s, '#4a78b8', '#c0d8f0', '#3a5a90', ribr=0.08 * s, rays=4)
    fin(r, 1, 't0', (0, 1.0 * s, 0.5 * s), (0, 1, 0), 3.6 * s, 5 * s, 2.5 * s, '#4a78b8', '#d0e0ff', '#3a5a90', ribr=0.1 * s, rays=7, serr=0.1)
    fin(r, 3, bs[-1], pts[-1] + V3(0, 0, 0.5 * s), (0, 0.8, -1), (2.6 * s), 2.2 * s, 0.8 * s, '#4a78b8', '#d0e0ff', '#3a5a90', ribr=0.06 * s, rays=3)
    fin(r, 4, bs[-1], pts[-1] + V3(0, 0, 0.5 * s), (0, -0.8, -1), (2.6 * s), 2.2 * s, 0.8 * s, '#4a78b8', '#d0e0ff', '#3a5a90', ribr=0.06 * s, rays=3)
    return r, dict(aod=1.0 * s)


def moby():
    r = Rig('moby'); sc = Sculpt()
    zs = [20, 10, -2, -13, -23, -32]; rad = [12, 14.5, 12.5, 8.5, 4.5, 2]
    bs, pts = spine(r, sc, zs, rad, 3)
    sc.ball((0, 0, 22), (14, 14, 5), 3, 'core')
    sc.ball((0, 0, 30), (11.5, 11.5, 18), 1.5, sub=True)  # the vast mouth
    for i in range(12):  # cheek filters
        d = radial(i, 12, 0.2)
        if d[1] > 0.8: continue
        e = radial(i + 0.35, 12, 0.2)
        for z in (13, 9.5, 6, 2.5):
            rr = np.interp(-z, [-q for q in zs], rad)
            sc.limb(d * (rr + 0.3) + V3(0, 0, z), e * (rr + 0.3) + V3(0, 0, z - 1), 0.9, 0.9, 0.4, sub=True)
    arm = [(0, -12, 12), (0, -20, 16), (0, -24, 24), (0, -22, 32)]
    ab = limb(r, sc, 0, 'core', arm, [3.2, 2.4, 1.8, 1.6], 1.5, 'arm')
    sc.ball((0, 13.5, 15), (4.5, 3.5, 5), 1.5, 'core')
    base = skin('#46525e', '#a4a8a4', 0.06, 8, '#c8c8c0')
    def col(v, n):
        c = base(v, n); rr = np.linalg.norm(v[:, :2], axis=1)
        c = c * (0.85 + 0.15 * np.sin(np.arctan2(v[:, 1], v[:, 0]) * 36))[:, None]
        inner = (((rr < 12.3) & (v[:, 2] > 11)) | ((v[:, 2] > 0) & (v[:, 2] < 15) & (rr < np.interp(-v[:, 2], [-q for q in zs], rad) - 0.5) & (rr > 8))) * 1.0; inner = inner[:, None]
        return c * (1 - inner) + hexc('#5a3038') * inner * (0.7 + 0.3 * np.sin(np.arctan2(v[:, 1], v[:, 0]) * 40))[:, None]
    r.body(sc, 0.75, 14000, col, 'hide', 2.5, disp=lambda p: geo.noise3(p * 0.25, 4) * 0.35)
    eye(r, 'core', (0, 15.8, 17), (0, 0.6, 0.8), 3.0, '#e8b030')
    for sg in (1, -1): eye(r, 'core', (sg * 4.5, -12.5, 17), (sg * 0.5, -0.5, 1), 1.1, '#e8b030')
    for i in range(4):
        d = radial(i, 4, 0.78); p = V3(*arm[-1])
        tendril(r, [p, p + d * 3 + V3(0, 0, 3), p + d * 4 + V3(0, 0, 7)], 0.9, 0.5, [ab[-1]], '#5a6470')
        spike(r, ab[-1], p + d * 4 + V3(0, 0, 7), p + d * 4 + V3(0, 0, 11), 0.6, '#e8e0c8', 6)
    for i in range(3):
        d = radial(i, 3, math.pi / 2 + math.pi / 3 + 0.5)
        fin(r, i, 't0', d * 10 + V3(0, 0, -2), d, 24, 15, 10, '#4a5a6a', '#a0b0c0', '#3a4450', ribr=0.7, rays=7, serr=0.08, bend=0.08)
        fin(r, 3 + i, bs[-1], pts[-1] + V3(0, 0, 2), norm(d + V3(0, 0, -1.2)), 18, 12, 4, '#6070a0', '#c0d0e0', '#4a5464', ribr=0.5, serr=0.15, rays=6)
    r.marks['eye'] = (0, 15, 17); r.marks['tail'] = (0, 0, -28)
    return r, dict(aod=8)


def mobyhand():
    r = Rig('mobyhand'); sc = Sculpt()
    bs, pts = spine(r, sc, [1.5, 0.5, -1, -2.5, -4], [0.7, 0.8, 0.8, 0.9, 1.0], 0.3)
    r.body(sc, 0.12, 1500, skin('#4e5a66', '#9aa0a0', 0.8, 3), 'hide', 0.3)
    spike(r, 'core', (0, 0, 1.8), (0, 0, 5.5), 0.6, '#e8e0c8', 8)
    for i in range(3): d = radial(i); spike(r, 'core', (0, 0, 4), d * 1.0 + V3(0, 0, 2.8), 0.2, '#e8e0c8')
    return r, dict(aod=0.6)


def mite():
    r = Rig('mite'); r.bone('core', None, (0, 0, 0)); g = np.random.default_rng(2)
    for i in range(6):
        c = g.normal(0, 0.7, 3); b = r.bone(f'a{i}_0', 'core', (0, 0, 0))
        for _ in range(4):
            v, t, _ = geo.ellipsoid(c + g.normal(0, 0.3, 3), (0.08, 0.08, 0.16), 6, 4); r.add(v, t, b, '#2a2018', 'chitin')
    return r, dict(aod=0.2)


ALL = dict(swordbird=swordbird, musrum=musrum, flasher=flasher, salmon=salmon, waterbird=waterbird, drillbit=drillbit, dumbo=dumbo, shell=shell,
           triune=triune, trikid=lambda: triune('trikid', 0.6), moby=moby, mobyhand=mobyhand, mite=mite)
if __name__ == '__main__':
    a = args(); pv = 'preview' in a
    for n in [x for x in a if x != 'preview'] or list(ALL):
        bl.reset(); r, kw = ALL[n](); r.build(preview=pv, **kw)
