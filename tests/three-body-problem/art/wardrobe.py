"""Clothes, hats and hair for the cast. Some helpers are adapted from tests/howling-dark/art/cast.py."""
import numpy as np, cv2
from figure import *
import faces

MET = lambda r=.4: 2 + r
GLOW = 9.0


def shade(col, k): return '#' + ''.join(f'{int(round(v * 255)):02x}' for v in np.clip(hexc(col) * k, 0, 1))


def G(f):
    """Garment coordinates: t runs from 0 at the hips to 1 at the shoulders, whatever the build."""
    if hasattr(f, '_G'): return f._G
    C = f.coords(); P = C['P']; J = f.J
    hip, sh = J['hips'][1], J['uaL'][1]
    t = (P[..., 1] - hip) / (sh - hip)
    s = (sh - hip) / .53
    x = P[..., 0] / (J['uaL'][0] / .2)
    z = P[..., 2] - (J['chest'][2] + .02)
    body = C['body']
    f._G = dict(t=t, x=x, ax=np.abs(x), z=z, s=s, y=P[..., 1], front=z > 0, back=z <= 0, body=body, arms=C['arms'], arm=C['arm'],
                top=(body & (t > -.12)) | C['arms'], legs=body & (t <= -.12), feet=C['feet'], hands=C['hands'], P=P, N=C['N'],
                leg=(P[..., 1] - J['ftL'][1]) / (hip - J['ftL'][1]))
    return f._G


def at(f, t): return f.J['hips'][1] + t * (f.J['uaL'][1] - f.J['hips'][1])


def weave(P, seed=0, amt=.05):
    return 1 + amt * noise(P, 23, seed) + amt * .6 * noise(P, 140, seed + 3) + amt * .5 * noise(P, 420, seed + 7)


def cloth_on(f, mask, col, keep=.5, rough=.85, folds=.035, seed=0, part=None):
    """Lay plain cloth over the masked texels, keeping some of the folds underneath."""
    part = part or f.body; c = part.tex[..., :3]; P = part.g()[0]
    m = np.asarray(mask, np.float32); sel = m > .5
    if not sel.any(): return
    S = c.shape[0]; L = lum(c) + .04
    w = blur_in(L, m, S / 30)
    rel = np.clip(L / w, .7, 1.35) ** keep
    broad = np.clip(w / (np.median(L[sel])), .75, 1.25) ** (keep * .5)
    sh = rel * broad * weave(P, seed, .025) * (1 + folds * noise(P * [1, .35, 1], 30, seed + 1))
    col = hexc(col) if isinstance(col, str) or np.ndim(col) == 1 else col
    out = col * sh[..., None]
    mm = cv2.GaussianBlur(m, (0, 0), .7)[..., None]
    part.tex[..., :3] = np.clip(c * (1 - mm) + out * mm, 0, 1)
    part.rough = np.where(sel, rough, part.rough).astype(np.float32)
    if keep < .8: part.nrm = part.nrm * (1 - mm * (1 - keep) * .8) + np.float32([.5, .5, 1]) * mm * (1 - keep) * .8


def blur_in(L, m, s):
    return cv2.GaussianBlur(L * m, (0, 0), s) / (cv2.GaussianBlur(m, (0, 0), s) + 1e-3) + 1e-3


def mark(f, mask, col=None, k=.7, lift=0., rough=None, part=None):
    """A seam, pocket or trim painted on cloth. Without a colour it darkens or lightens."""
    part = part or f.body; m = cv2.GaussianBlur(np.asarray(mask, np.float32), (0, 0), .6)
    c = part.tex[..., :3]
    if col is None: new = c * k
    else:
        L = lum(c) + .04; rel = np.clip(L / (cv2.GaussianBlur(L, (0, 0), 6) + 1e-3), .75, 1.25)
        new = hexc(col) * rel[..., None]
    part.tex[..., :3] = np.clip(c * (1 - m[..., None]) + new * m[..., None], 0, 1)
    if lift: f.bump(m * lift, 2.5, part)
    if rough is not None: part.rough = np.where(m > .5, rough, part.rough).astype(np.float32)


def rect(g, cx, ct, w, h):
    """Signed-ish box in garment space; w in metres, h in t units."""
    return (np.abs(g['x'] - cx) < w / 2) & (np.abs(g['t'] - ct) < h / 2)


def outline(g, cx, ct, w, h, e=.004):
    return rect(g, cx, ct, w, h) & ~rect(g, cx, ct, w - 2 * e, h - 2 * e / .53)


def neckline(f, col, rise=0., rough=.85):
    """Carry cloth up over the part of the chest that belongs to the head."""
    P, N, R = f.head.g(); S = P.shape[0]
    o = (f.J['eyeL'] + f.J['eyeR']) / 2; Q = P - o
    dz = Q[..., 2] + .09
    lim = -.155 + rise - np.clip(dz, 0, .1) * .2 + np.clip(-dz, 0, .1) * .2
    m = (Q[..., 1] < lim) & (R >= 0) & faces.main_island(f)
    m &= faces.hairmask(f) < .5
    cloth_on(f, m, col, .25, rough, .03, part=f.head)
    return m


def dress(f, top, legs=None, shoes='#1c1a18', keep=.5, rough=.85, hem=-.12, neck=True, seed=0, gloves=None):
    g = G(f)
    up = (g['body'] & (g['t'] > hem)) | g['arms']; lo = g['body'] & (g['t'] <= hem)
    cloth_on(f, up, top, keep, rough, seed=seed)
    cloth_on(f, lo, top if legs is None else legs, keep, .85, seed=seed + 5)
    if shoes is not None: f.dye(g['feet'], shoes, .8, rough=.45, flat=.5)
    if gloves is not None: f.dye(g['hands'], gloves, .8, rough=.6, flat=.5)
    if neck: neckline(f, top if isinstance(top, str) or np.ndim(top) == 1 else '#444444', rough=rough)
    return g


def loosen(f, amt=.012, arms=True, legs=True):
    f.inflate(amt, lambda V, r: ((r == 0) | ((r == 1) & arms) | ((r == 3) & legs)).astype(float) * ss(f.J['neck'][1], f.J['neck'][1] - .08, V[:, 1]))


# ---------------------------------------------------------------- modelled pieces
def both(f, V, T, UV, col, rough=.8, tex=None, W=None, bone='head', inner=.6, th=.004):
    N = vnormals(V, T)
    f.gear.add(V, T, UV, col, bone, rough, tex, W, N)
    f.gear.add(V - N * th, T[:, ::-1], UV, shade(col, inner), bone, rough, None if tex is None else tex * inner, W, -N)


def big(f, V, T, UV, col, rough, tex, W=None, bone='head', N=None):
    """A piece whose texture deserves a whole slot of the atlas."""
    it = f.gear.add(V, T, UV, col, bone, rough, tex, W, N); it['big'] = True; return it


def neck_fit(f):
    """Centre and half-widths of the neck below the jaw."""
    o = (f.J['eyeL'] + f.J['eyeR']) / 2
    k = .88 if f.female else 1.
    return np.array([0, o[1] - .15 * (1 if not f.female else .97), o[2] - .088 * k]), .066 * k, .068 * k


def tuck(f):
    """Fold a shirt collar in under a standing one."""
    c, rx, rz = neck_fit(f); V = f.body.V
    d = V - c; r = np.hypot(d[:, 0] / rx, d[:, 2] / rz)
    w = ss(-.05, -.01, d[:, 1]) * (r < 1.8)
    s = 1 + (np.minimum(1, .98 / np.maximum(r, 1e-3)) - 1) * w
    V[:, 0] = c[0] + d[:, 0] * s; V[:, 2] = c[2] + d[:, 2] * s
    V[:, 1] -= np.maximum(0, d[:, 1] + .01) * (r < 1.8) * .9


def standcollar(f, col, tabs=None, h=.05, trim=None):
    tuck(f)
    c, rx, rz = neck_fit(f)
    n = 41; a = np.linspace(-np.pi, np.pi, n)
    y1 = c[1] + .012 - .022 * np.clip(np.cos(a), 0, 1) ** 2 + .008 * np.clip(-np.cos(a), 0, 1)
    y0 = y1 - h
    rows = []
    for t, g in ((-.3, .04), (0, .02), (.4, .012), (.95, .009), (1, .005), (.97, -.008)):
        tt = max(t, 0)
        rows.append(np.stack([np.sin(a) * (rx + g), y0 + (y1 - y0) * t, c[2] + np.cos(a) * (rz + g)], 1))
    V, T, UV = grid(np.array(rows)); T = outward(V, T, c - [0, .02, 0])
    tex = cloth(col, 7, 256, .04)
    if tabs:
        tex[85:180, 96:120] = hexc(tabs); tex[85:180, 136:160] = hexc(tabs)
    if trim: tex[150:200] = hexc(trim)
    W = np.zeros((len(V), NB)); w = ss(c[1] - .05, c[1] + .01, V[:, 1]) * .5
    W[:, BI['upper']] = 1 - w; W[:, BI['neck']] = w
    big(f, V, T, UV, col, .8, tex, W)


def drape_tex(col, trim=None, hem=None, seed=4, S=256, pattern=None, edge=True, var=.05):
    t = cloth(col, seed, S, var)
    v, u = np.mgrid[0:S, 0:S] / S
    t = t * (1 + .1 * np.sin(u * 2 * np.pi * 11) * v + .05 * np.sin(u * 2 * np.pi * 5 + 1) * v)[..., None]
    if pattern is not None:
        pc, pm = pattern; t = t * (1 - pm[..., None]) + hexc(pc) * pm[..., None] * (.8 + .3 * (lum(t) / (lum(t).mean() + 1e-3) - .33))[..., None]
    if hem: t[int(S * .93):] = hexc(hem) * (.9 + .1 * np.sin(u[int(S * .93):] * 300))[..., None]
    if trim and edge: t[:, :int(S * .025)] = hexc(trim); t[:, -int(S * .025):] = hexc(trim)
    if trim and not hem: t[-int(S * .04):] = hexc(trim)
    return np.clip(t, 0, 1).astype(np.float32)


def skirt(f, col, length=.8, flare=.12, trim=None, hem=None, split=False, tex=None, grow=.015, seated=False, top=None, rough=.85):
    """Coat tails or the fall of a robe."""
    tex = drape_tex(col, trim, hem) if tex is None else tex
    n0 = len(f.gear.items)
    f.skirt(col, length, flare, split=split, top=top or at(f, .18), rough=rough, tex=tex, grow=grow, drape=seated)
    f.gear.items[n0]['big'] = True


def belt(f, col='#2a1e14', buckle='#b08a40', h=.05, t=.2, grow=.012):
    y = at(f, t); f.band(y, col, h, grow=grow, rough=.45)
    if buckle: f.box((0, y, f.surf(0, y) + grow + .004), (.06, h * 1.05, .014), buckle, 'spine', .005, MET(.35))


def buttons(f, col='#b08a40', n=5, x=0., t0=.85, t1=.0, r=.009, rough=None):
    g = G(f)
    for t in np.linspace(t0, t1, n):
        d = np.hypot(g['x'] - x, (g['t'] - t) * .53)
        mark(f, (d < r) & g['front'] & g['body'], col, lift=1, rough=rough)


def pocket(f, cx, ct, w=.1, h=.2, flap=True, button=None):
    g = G(f); fr = g['front'] & g['body']
    mark(f, rect(g, cx, ct, w, h) & fr, k=1.06, lift=.6)
    mark(f, outline(g, cx, ct, w, h) & fr, k=.65)
    if flap:
        top = ct + h / 2
        mark(f, rect(g, cx, top - h * .14, w + .006, h * .3) & fr, k=1.1, lift=1)
        mark(f, rect(g, cx, top - h * .3, w + .006, .012) & fr, k=.55)
        if button: mark(f, (np.hypot(g['x'] - cx, (g['t'] - (top - h * .2)) * .53) < .007) & fr, button, lift=1)


def placket(f, t0=-.15, t1=1.1, x=0.):
    g = G(f); fr = g['front'] & g['body'] & (g['t'] > t0) & (g['t'] < t1)
    mark(f, fr & (np.abs(g['x'] - x - .012) < .003), k=.6, lift=-1)
    mark(f, fr & (np.abs(g['x'] - x) < .012), k=1.05, lift=.5)


def tunic(f, col, legs=None, pockets=4, button='#3a3428', tabs=None, hem=-.2, keep=.45):
    """The plain buttoned jacket of the sixties and seventies."""
    g = dress(f, col, legs, hem=hem, keep=keep)
    placket(f, hem)
    mark(f, g['body'] & (np.abs(g['t'] - hem) < .012), k=.55, lift=-1)
    for s in (-1, 1):
        pocket(f, s * .085, .7, .1, .2, button=button)
        if pockets == 4: pocket(f, s * .1, .12, .13, .26)
    buttons(f, button, 5, 0, .9, .0)
    standcollar(f, col, tabs)
    return g


def armband(f, col='#b01818', side=1):
    g = G(f); m = g['arms'] & (np.sign(g['x']) == side) & (np.abs(g['arm'] - .27) < .07)
    mark(f, m, col, lift=.8, rough=.8)
    mark(f, m & (np.abs(g['arm'] - .27) < .02) & ((g['z'] * 60) % 1 < .5), '#d8b040')


def epaulettes(f, col='#b89a40'):
    for s in (1, -1):
        p = f.J['uaL'] * [s, 1, 1] + [-s * .04, 0, 0]
        V = f.body.V; near = V[(np.abs(V[:, 0] - p[0]) < .02) & (np.abs(V[:, 2] - p[2]) < .03)]
        p[1] = near[:, 1].max() + .004
        f.box(p, (.1, .012, .045), col, None, .004, .6, R=rot((0, 0, 1), -s * .3))
        it = f.gear.items[-1]; it['W'] = f.skin_to(it['V'], n=8)


def cross_collar(f, trim, inner='#d8d0c0', w=.022):
    """The crossed collar of a hanfu, left over right."""
    g = G(f); fr = g['front'] & g['body']
    x, t = g['x'], g['t']
    d = (x - (.06 - (1.12 - t) * .2)) * .95
    d2 = (x + (.06 - (1.12 - t) * .2)) * .95
    vee = fr & (t > .8) & (d < 0) & (d2 > 0)
    mark(f, vee, inner)
    mark(f, fr & (np.abs(d2) < w) & (t > .8) & (d > 0), trim, lift=.8)
    mark(f, fr & (np.abs(d) < w) & (t > .15), trim, lift=1)
    mark(f, g['back'] & g['body'] & (t > 1.08) & (g['ax'] < .08), trim)


def cuffs(f, col, a=.9, w=.04):
    g = G(f); mark(f, g['arms'] & (np.abs(g['arm'] - a) < w), col, lift=.6)


def robe(f, col, trim='#1a1614', sash=None, sleeve=.06, length=.9, flare=.13, inner='#d8d0c0', seated=False, tex=None, hem=None, pattern=None):
    g = dress(f, col, shade(col, .8), '#1a1612', keep=.35, hem=-.3)
    cross_collar(f, trim, inner)
    if tex is None: tex = drape_tex(col, None, hem or trim, pattern=pattern)
    skirt(f, col, length, flare, tex=tex, seated=seated)
    if sleeve:
        st = cloth(col, 9, 128, .08); st[-14:] = hexc(trim)
        f.sleeves(sleeve, col, st)
    else: cuffs(f, trim)
    if sash:
        f.band(at(f, .2), sash, .1, grow=.028, rough=.7)
        y = at(f, .2); z = f.surf(0, y) + .035
        sk = f.gear.items[-2]['V']
        V, T, UV = blob(np.array([0, y, z]), np.array([.035, .03, .02]), 10, 6); f.gear.add(V, T, UV, sash, 'spine', .7)
        for s in (-1, 1):
            rows = []
            for t in np.linspace(0, 1, 8):
                yy = y - t * (.3 if s > 0 else .25); xx = s * (.015 + .03 * t)
                near = sk[(np.abs(sk[:, 1] - yy) < .06) & (np.abs(sk[:, 0] - xx) < .08)]
                zz = max(z - .005, (near[:, 2].max() if len(near) else 0) + .012)
                rows.append([[xx - .022, yy, zz], [xx, yy, zz + .006], [xx + .022, yy, zz]])
            rows = np.array(rows); rows[:, :, 2] = np.maximum.accumulate(rows[:, :, 2], 0)
            V, T, UV = grid(rows); T = outward(V, T, np.array([0, y, 0]))
            f.gear.add(V, T, UV, sash, {'hips': .6, 'th' + ('L' if s > 0 else 'R'): .4}, .7)
    return g


def towel(f, col, length=.26, w=.035):
    """A towel or scarf ends hanging down the chest."""
    c, rx, rz = neck_fit(f); tx = cloth(col, 8, 64, .06)
    a = np.linspace(.9, 2 * np.pi - .9, 13)
    path = np.stack([np.sin(a) * (rx + .03), c[1] - .04 + 0 * a, c[2] + np.cos(a) * (rz + .03)], 1)
    V, T, UV = tube(path, .022, 8, .7, up=(0, 1, 0)); f.gear.add(V, T, UV, col, 'upper', .9, tx)
    for s, p0 in ((1, path[0]), (-1, path[-1])):
        rows = []; zz = p0[2]
        for t in np.linspace(0, 1, 8):
            y = p0[1] - t * length; x = p0[0] + s * .01 * t
            try: zz = max(zz, f.surf(x, y) + .012)
            except ValueError: pass
            rows.append([[x - w, y, zz - .01], [x, y, zz + .006], [x + w, y, zz - .01]])
        V, T, UV = grid(np.array(rows)); T = outward(V, T, np.array([0, p0[1], -.2]))
        both(f, V, T, UV, col, .9, tx, f.skin_to(V, n=10))


def cape(f, col, inner=None, length=1.2, width=.4, trim=None, tex=None):
    y0 = f.J['uaL'][1] + .06; zb = f.surf(0, y0 - .2, False)
    tex = drape_tex(col, trim, seed=5) if tex is None else tex
    rows = []
    for t in np.linspace(0, 1, 12):
        u = np.linspace(-1, 1, 17); w = .17 + (width - .17) * t ** .8
        wrap = (1 - t) * .16 + .05
        z = zb - .03 - .14 * t + wrap * u ** 2 + .025 * np.sin(u * 9) * t
        rows.append(np.stack([u * w, y0 - t * length + 0 * u, z], 1))
    V, T, UV = grid(np.array(rows)); T = outward(V, T, np.array([0, y0 - .5, .3]))
    t = np.clip((y0 - V[:, 1]) / length, 0, 1)
    W = np.zeros((len(V), NB)); a = ss(0, .5, t); b = ss(.4, 1, t) * .35; l = ss(-.2, .2, V[:, 0])
    W[:, BI['upper']] = 1 - a; W[:, BI['hips']] = a * (1 - b); W[:, BI['thL']] = a * b * l; W[:, BI['thR']] = a * b * (1 - l)
    both(f, V, T, UV, col, .85, tex, W, th=.006)


def mantle(f, col, drop=.22, tex=None, grow=.018, rough=.9, rag=0.):
    """A short cape or pelt lying over the shoulders."""
    tex = cloth(col, 12, 128, .08) if tex is None else tex
    c, rx, rz = neck_fit(f); cz = c[2] + .01
    reg = REGOF[f.body.W.argmax(1)]; B = f.body.V[(reg == 0) | (reg == 1)]
    B = B[B[:, 1] > c[1] - drop - .2]
    ang = np.arctan2(B[:, 0], B[:, 2] - cz); rad = np.hypot(B[:, 0], B[:, 2] - cz)
    a = np.linspace(.3, 2 * np.pi - .3, 41); ts = np.linspace(0, 1, 10)
    rng = np.random.default_rng(4); edge = 1 + rag * (rng.random(len(a)) - .5) * 2
    R = np.zeros((len(ts), len(a))); Y = np.zeros_like(R)
    for j, q in enumerate(a):
        m = np.abs((ang - q + np.pi) % (2 * np.pi) - np.pi) < .18
        side = abs(np.sin(q))
        L = (drop + .08) * (1 - .25 * side) * edge[j]
        prev = rx
        for i, t in enumerate(ts):
            y = c[1] - .035 - L * t ** 1.4
            s = m & (np.abs(B[:, 1] - y) < .03)
            r = rad[s].max() if s.any() else prev
            r = min(r, f.J['uaL'][0] + .07)
            prev = max(prev, r + grow * min(1, t * 3)) + .004 * t
            R[i, j] = prev; Y[i, j] = y
    for _ in range(3):
        R[:, 1:-1] = (R[:, :-2] + 2 * R[:, 1:-1] + R[:, 2:]) / 4
        R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4
    R = R * (1 + .02 * np.sin(a * 14)[None] * ts[:, None])
    G3 = np.stack([np.sin(a)[None] * R, Y, cz + np.cos(a)[None] * R], -1)
    V, T, UV = grid(G3); T = outward(V, T, np.array([0, c[1] - .3, cz]))
    W = f.skin_to(V, n=12)
    n0 = len(f.gear.items)
    both(f, V, T, UV, col, rough, tex, W, th=.008); f.gear.items[n0]['big'] = True


def fur(col, seed=3, S=256):
    r = np.random.default_rng(seed)
    def nz(sx, sy):
        n = cv2.GaussianBlur(r.standard_normal((S, S)).astype(np.float32), (0, 0), sigmaX=sx, sigmaY=sy); return n / n.std()
    n = .8 * nz(1.0, 8) + .5 * nz(3, 14) + .25 * nz(20, 20)
    return np.clip(hexc(col) * (1 + .16 * n)[..., None], 0, 1).astype(np.float32)


def quilt(f, col, step=.08, amt=.1):
    """Stitched channels of a padded coat."""
    g = G(f); m = g['top']
    q = np.where(g['arms'], g['arm'] * .55, g['y']) / step
    ph = q % 1; puff = np.sin(ph * np.pi) ** .6
    c = f.body.tex[..., :3]
    f.body.tex[..., :3] = np.where(m[..., None], np.clip(c * (1 - amt + amt * 1.3 * puff)[..., None], 0, 1), c)
    f.bump(puff * m, 1.0)


def brocade(S=256, n=8, seed=1):
    """Roundels of curling cloud."""
    v, u = np.mgrid[0:S, 0:S] / S * n
    cu, cv = (u + (np.floor(v) % 2) * .5) % 1 - .5, v % 1 - .5
    r = np.hypot(cu, cv); a = np.arctan2(cv, cu)
    ring = ss(.04, .02, np.abs(r - .3))
    swirl = ss(.3, .15, np.abs(((a / np.pi + r * 9) % 1) - .5)) * ss(.26, .22, r)
    return (np.maximum(ring, swirl) * .6).astype(np.float32)


def lamellar(col, lace='#7a1c14', S=256, rows=10, cols=16):
    v, u = np.mgrid[0:S, 0:S] / S
    r = np.floor(v * rows); cu = (u * cols + (r % 2) * .5) % 1; cv = (v * rows) % 1
    sh = .55 + .6 * cv * ss(0, .15, cu) * ss(1, .85, cu)
    t = hexc(col) * sh[..., None]
    l = (np.abs(cu - .5) < .12) & (cv > .25) & (cv < .55)
    t[l] = hexc(lace)
    return np.clip(t, 0, 1).astype(np.float32)


def lamellar_armour(f, col='#3a2a20', lace='#8a2018', under='#4a3a2c'):
    g = dress(f, under, '#3a3028', '#1a1410', keep=.4)
    tex = lamellar(col, lace)
    f.shell(col, at(f, .15), at(f, .95), .02, .5, tex); f.gear.items[-1]['big'] = True
    skirt(f, col, .38, .08, tex=tex, grow=.03, rough=.5, top=at(f, .2))
    for s, sg in (('L', 1), ('R', -1)):
        f.guard('ua' + s, 'fa' + s, .0, .55, col, .02, .5, tex)
    belt(f, '#1e1610', '#8a7040', .05, .2, .035)


# ---------------------------------------------------------------- headwear
def skull(f):
    """Centre and radii of the cranium."""
    o = (f.J['eyeL'] + f.J['eyeR']) / 2
    V = f.head.V; up = V[(V[:, 1] > o[1] + .04) & (np.abs(V[:, 0]) < .1)]
    top = np.percentile(up[:, 1], 99.5)
    ring = V[(np.abs(V[:, 1] - (o[1] + .05)) < .012)]
    ring = ring[(ring[:, 2] > o[2] - .24)]
    zf, zb = ring[:, 2].max(), ring[:, 2].min()
    rx = np.percentile(np.abs(ring[:, 0]), 98)
    return np.array([0, o[1] + .05, (zf + zb) / 2]), rx, (zf - zb) / 2, top - (o[1] + .05)


def dome(f, col, grow=.012, drop=0., h=1., rough=.8, tex=None, tilt=.012, flat=0., n=28, flare=0.):
    """A cap over the crown. Returns its centre and radii."""
    c, rx, rz, up = skull(f); rx += grow; rz += grow; up = (up + grow) * h
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    rows = []
    for e in np.linspace(-.0, 1, 9):
        ang = e * np.pi / 2
        r = np.cos(ang) ** (1 - flat * .7); y = np.sin(ang) ** (1 - flat * .5) * up
        r = max(r, .001)
        yy = c[1] + y - drop * (1 - e) + tilt * np.cos(a) * (1 - e)
        rr = r + flare * (1 - e)
        rows.append(np.stack([np.sin(a) * rx * rr, yy, c[2] + np.cos(a) * rz * rr], 1))
    V, T, UV = grid(np.array(rows), True); T = outward(V, T, c - [0, .05, 0])
    f.gear.add(V, T, UV, col, 'head', rough, tex if tex is not None else cloth(col, 3, 64, .06))
    return c, rx, rz, up


def brim(f, c, rx, rz, col, w=.05, a0=-np.pi, a1=np.pi, droop=.01, y=0., rough=.8, tex=None, tilt=.012):
    full = a1 - a0 > 6.2; a = np.linspace(a0, a1, 28 if full else 13, endpoint=not full)
    ww = w if full else w * np.cos((a - (a0 + a1) / 2) / (a1 - a0) * np.pi) ** .6
    rows = []
    for t in (0, .5, 1):
        rows.append(np.stack([np.sin(a) * (rx + ww * t), c[1] + y + tilt * np.cos(a) - droop * t + 0 * a, c[2] + np.cos(a) * (rz + ww * t)], 1))
    V, T, UV = grid(np.array(rows), full); T = outward(V, T, c - [0, 1, 0])
    both(f, V, T, UV, col, rough, tex, th=.005)


def hide_hair(f, above=.06):
    """Tuck hair away under a hat."""
    o = (f.J['eyeL'] + f.J['eyeR']) / 2
    if f.hair is not None:
        keep = (f.hair.V[f.hair.T][:, :, 1] < o[1] + above - .03).all(1)
        f.hair.T = f.hair.T[keep]
        if not len(f.hair.T): f.hair = None
    c, rx, rz, up = skull(f)
    V = f.head.V; m = V[:, 1] > c[1]
    q = (V[m] - c) / [min(rx, .08), min(up, .085), min(rz, .105)]
    l = np.linalg.norm(q, axis=1); s = np.where(l > 1, 1 / l, 1)
    V[m] = c + (V[m] - c) * s[:, None]


def softcap(f, col, star=None):
    """Cloth cap with a short peak."""
    hide_hair(f)
    c, rx, rz, up = dome(f, col, .012, .005, 1.08, flat=.3, flare=.04)
    brim(f, c, rx, rz, shade(col, .9), .05, -1.1, 1.1, .015, -.004)
    if star:
        V, T, UV = blob(c + [0, .035, rz * .98], np.array([.011, .011, .005]), 5, 4); f.gear.add(V, T, UV, star, 'head', .5)


def furhat(f, col='#5a4634', crown='#3a3a34'):
    hide_hair(f); tx = fur(col)
    c, rx, rz, up = dome(f, crown, .018, .01, 1.2, flat=.35)
    a = np.linspace(-np.pi, np.pi, 33)
    front = ss(1.1, .8, np.abs(a))
    hgt = .035 + .035 * front
    rows = []
    for t, g in ((0, .004), (.15, .022), (.5, .03), (.9, .024), (1, .004)):
        rows.append(np.stack([np.sin(a) * (rx + g), c[1] - .012 + t * hgt + .008 * np.cos(a), c[2] + np.cos(a) * (rz + g)], 1))
    V, T, UV = grid(np.array(rows)); T = outward(V, T, c)
    big(f, V, T, UV, col, .95, tx)
    for s in (-1, 1):
        V, T, UV = blob(c + [s * (rx + .008), -.055, -.012], np.array([.02, .065, .05]), 12, 8); big(f, V, T, UV, col, .95, tx)


def strawhat(f, col='#b89a60', r=.24):
    hide_hair(f); c, rx, rz, up = skull(f)
    a = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    rows = [np.stack([np.sin(a) * r * t + 1e-4, c[1] + up + .05 - .13 * t ** .9 + 0 * a, c[2] + np.cos(a) * r * t], 1) for t in np.linspace(0, 1, 6)]
    V, T, UV = grid(np.array(rows), True); T = outward(V, T, c - [0, .3, 0])
    tx = cloth(col, 2, 128, .1); tx[::8] *= .8; tx[:, ::6] *= .88
    both(f, V, T, UV, col, .9, tx)


def topknot(f, col='#15120f', pin='#8a7a50', cap=None):
    c, rx, rz, up = skull(f); p = c + [0, up - .005, -.02]
    V, T, UV = blob(p + [0, .02, 0], np.array([.032, .035, .032]), 12, 8); f.gear.add(V, T, UV, col, 'head', .55, strands(col, 4))
    if cap:
        f.box(p + [0, .03, 0], (.06, .06, .08), cap, 'head', .012, .5)
    if pin:
        V, T, UV = tube([p + [-.055, .02, 0], p + [.055, .02, 0]], .0035, 5); f.gear.add(V, T, UV, pin, 'head', .4)


def mian(f, col='#141210', bead='#c8b890'):
    """The flat-boarded crown of an emperor."""
    c, rx, rz, up = skull(f); p = c + [0, up - .01, -.01]
    V, T, UV = tube([p - [0, .02, 0], p + [0, .06, 0]], [.06, .065], 14); f.gear.add(V, T, UV, col, 'head', .5)
    V, T, UV = tube([p + [-.1, .02, 0], p + [.1, .02, 0]], .005, 5); f.gear.add(V, T, UV, '#c8a040', 'head', MET(.3))
    R = rot((1, 0, 0), .12); b = p + [0, .07, 0]
    f.box(b, (.24, .012, .34), col, 'head', .004, .5, R=R)
    for e in (-1, 1):
        for i in range(9):
            q = b + R @ np.array([-.11 + i * .0275, 0, e * .165])
            V, T, UV = tube([q, q - [0, .1, 0]], .004, 4); f.gear.add(V, T, UV, bead if i % 2 else '#a02818', 'head', .3)


def guan(f, col='#141414', wings=False):
    """An official's tall hat."""
    hide_hair(f); c, rx, rz, up = dome(f, col, .01, .0, 1.1, .6, flat=.5)
    f.box(c + [0, up + .02, -.03], (.11, .09, .1), col, 'head', .02, .6)
    if wings:
        for s in (-1, 1): f.box(c + [s * .2, .03, -rz], (.26, .03, .006), col, 'head', .003, .6)


def crown(f, col='#c8a040', h=.07, n=8):
    c, rx, rz, up = skull(f); y = c[1] + up * .45; rx *= .98; rz *= .98
    a = np.linspace(0, 2 * np.pi, n * 4, endpoint=False)
    spike = np.where(np.arange(n * 4) % 4 == 0, h, h * .45)
    ring = lambda yy, g=0: np.stack([np.sin(a) * (rx + g), y + yy + 0 * a, c[2] + np.cos(a) * (rz + g)], 1)
    V, T, UV = grid(np.array([ring(0), ring(.025, .004), ring(spike, .012)]), True); T = outward(V, T, c)
    both(f, V, T, UV, col, MET(.3), th=.004, inner=.8)


def mitre(f, col='#d8c8a0', trim='#a02818'):
    hide_hair(f); c, rx, rz, up = skull(f)
    a = np.linspace(0, 2 * np.pi, 32, endpoint=False); rows = []
    for t in np.linspace(0, 1, 10):
        w = (1 + .1 * np.sin(t * 3)) * (1 - ss(.3, 1.05, t) ** .8) + .01
        d = (1 - t) * .95 + .03
        rows.append(np.stack([np.sin(a) * (rx + .012) * w, c[1] - .005 + t * .27 + 0 * a, c[2] + np.cos(a) * (rz + .01) * d], 1))
    V, T, UV = grid(np.array(rows), True); T = outward(V, T, c)
    tx = cloth(col, 5, 128, .04); tx[:16] = hexc(trim); tx[:, :5] = hexc(trim); tx[:, -5:] = hexc(trim); tx[:, 59:69] = hexc(trim)
    big(f, V, T, UV, col, .6, tx)


def beret(f, col='#3a1a1a'):
    hide_hair(f); c, rx, rz, up = dome(f, col, .01, .005, 1.05)
    V, T, UV = blob(np.zeros(3), np.array([rx * 1.3, .045, rz * 1.2]), 20, 8)
    V = V @ rot((0, 0, 1), -.2).T + c + [.015, up * .75, -.01]
    f.gear.add(V, T, UV, col, 'head', .9, cloth(col, 3, 64, .06))


def cards(col, seed=4, S=256, wave=0.):
    """Four cut-out locks side by side, roots at the top."""
    rng = np.random.default_rng(seed); tex = np.zeros((S, S, 4), np.float32); base = hexc(col)
    yy = np.linspace(0, 1, S)[:, None]; w = S // 4
    for q in range(4):
        def nz(s):
            n = cv2.GaussianBlur(rng.standard_normal((1, w * 3)).astype(np.float32), (0, 0), s)[0, w:2 * w]; return n / (n.std() + 1e-6)
        fine, clump = nz(.8), nz(5)
        x = np.linspace(-1, 1, w)[None] + wave * np.sin(yy * 14 + q) * yy
        end = np.clip(.95 - .35 * np.abs(x) ** 1.5 + .1 * clump[None] + .07 * fine[None], .5, .99)
        edge = .9 - .3 * yy ** 2 + .06 * fine[None]
        a = ((yy < end) & (np.abs(x) < edge)).astype(np.float32)
        sheen = np.exp(-((yy - .3 - .05 * clump[None]) / .15) ** 2)
        t = (1 + .16 * fine[None] + .12 * clump[None]) * (.85 + .25 * sheen) * (1 - .3 * np.abs(x) ** 2) * (1 - .15 * yy)
        tex[:, q * w:(q + 1) * w, :3] = np.clip(base * t[..., None], 0, 1); tex[:, q * w:(q + 1) * w, 3] = a
    return tex


def lock(f, path, side, out, wd, col, tex, q=0, W=None, bone='head'):
    path = np.asarray(path); wd = np.broadcast_to(wd, (len(path),))
    G3 = np.array([[p - side * w - o * .006, p + o * .006, p + side * w - o * .006] for p, w, o in zip(path, wd, out)])
    V, T, UV = grid(G3)
    N = norm(np.repeat(out, 3, 0) + np.tile(np.array([-.5, 0, .5]), len(path))[:, None] * side)
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if (fn * N[T[:, 0]]).sum() < 0: T = T[:, ::-1]
    UV = np.stack([(q + .03 + UV[:, 0] * .94) / 4, UV[:, 1]], 1)
    f.gear.add(V, T, UV, col, bone, .7, tex, W, N, True)
    f.gear.add(V - N * .002, T[:, ::-1], UV, col, bone, .7, tex, W, N, True)


def chin(f):
    o = (f.J['eyeL'] + f.J['eyeR']) / 2
    V = f.head.V; low = V[(np.abs(V[:, 0]) < .015) & (V[:, 2] > o[2] - .03) & (V[:, 1] < f.J['lip'][1] - .02)]
    return low[np.argmax(low[:, 2] - low[:, 1] * .5)]


def longbeard(f, col='#b8b4ac', length=.2, width=.05, n=26):
    """A beard hanging from the chin, in overlapping locks."""
    tex = cards(col, 6); tip = chin(f); r = np.random.default_rng(2)
    f.beard(shade(col, .8), .6); f.mustache(shade(col, .9), .03, thick=.009, width=.032)
    o = (f.J['eyeL'] + f.J['eyeR']) / 2
    for i in range(n):
        u = (i / (n - 1)) * 2 - 1; lay = i % 3
        ang = u * 1.25
        out = np.array([np.sin(ang), 0, np.cos(ang)]); side = np.array([np.cos(ang), 0, -np.sin(ang)])
        b = np.array([np.sin(ang) * width, tip[1] + .015 + abs(u) ** 1.6 * .045, tip[2] - .07 + np.cos(ang) * .068 + .004]) + out * lay * .004
        L = length * (1 - .5 * abs(u)) * r.uniform(.85, 1.1)
        ts = np.linspace(0, 1, 8)
        path = np.array([b + [-b[0] * .55 * t + .003 * np.sin(t * 6 + i), -L * t, (.02 + .04 * t) * (1 - .3 * abs(u)) * min(1, t * 4)] for t in ts])
        wd = (.016 + .006 * r.random()) * (.6 + .4 * np.minimum(1, ts * 3))
        V = np.repeat(path, 3, 0)
        w = ss(tip[1] - .05, tip[1] - .25, V[:, 1]) * .6
        W = np.zeros((len(V), NB)); W[:, BI['jaw']] = (1 - w) * .6; W[:, BI['head']] = (1 - w) * .4; W[:, BI['upper']] = w
        lock(f, path, side, np.tile(out, (len(ts), 1)), wd, col, tex, i % 4, W)


def goatee(f, col='#8a8884', length=.12):
    tip = chin(f)
    f.mustache(col, .035, thick=.006, width=.028)
    tex = cards(col, 6)
    for i, u in enumerate(np.linspace(-1, 1, 7)):
        ts = np.linspace(0, 1, 6); L = length * (1 - .35 * abs(u))
        path = np.array([tip + [u * .016 * (1 - t * .6), .012 - L * t, .008 + .02 * t + (i % 2) * .004] for t in ts])
        lock(f, path, np.array([1., 0, 0]), np.tile([0, 0, 1.], (6, 1)), .012 * (1 - .5 * ts), col, tex, i % 4, bone='jaw')


def curls(f, col, n=60, r=.03, drop=.0, seed=5, spread=1.0, front=.5, wave=.15, wild=0.):
    """A full head of hair in layered locks: a wig, or Einstein's cloud."""
    rng = np.random.default_rng(seed); c, rx, rz, up = skull(f)
    tex = cards(col, seed, 256, wave)
    ctr = c + [0, -.02, -.01]; R3 = np.array([rx, up + .02, rz])
    for i in range(n):
        lay = i % 3; u = rng.uniform(-1, 1)
        a = np.pi + u * (np.pi - .15)
        d = np.array([np.sin(a), 0, np.cos(a)]); side = np.array([np.cos(a), 0, -np.sin(a)])
        fr = ss(front - .3, front + .4, d[2])
        g = r * (.3 + .45 * lay) * rng.uniform(.8, 1.2)
        e0 = rng.uniform(1.0, 1.5) if not wild else rng.uniform(.5, 1.1)
        e1 = -.35 + fr * 1.0 + rng.uniform(-.1, .1)
        ph = rng.uniform(0, 6); path, outs = [], []
        for e in np.linspace(e0, e1, 7):
            v = np.array([d[0] * np.cos(e), np.sin(e), d[2] * np.cos(e)])
            k = (e0 - e) / (e0 - e1)
            path.append(ctr + v * (R3 + g * (.4 + .8 * k) * spread) + side * .006 * np.sin(k * 8 + ph)); outs.append(v)
        L = drop * (1 - fr) * rng.uniform(.8, 1.1)
        if L > .01:
            p0 = path[-1]
            for t in np.linspace(.15, 1, 7):
                path.append(p0 + [d[0] * .03 * t, -L * t, d[2] * .01 * t] + side * .01 * np.sin(t * 12 + ph)); outs.append(d)
        elif wild:
            p0 = path[-1]; path.append(p0 + d * wild * rng.uniform(.5, 1.2) + [0, rng.uniform(-.02, .03), 0]); outs.append(d)
        path = np.array(path); outs = norm(np.array(outs))
        ts = np.linspace(0, 1, len(path))
        V = np.repeat(path, 3, 0); w = ss(c[1] - .1, c[1] - .25, V[:, 1]) * .5
        W = np.zeros((len(V), NB)); W[:, BI['head']] = 1 - w; W[:, BI['upper']] = w
        lock(f, path, side, outs, (.02 + .01 * rng.random()) * (.6 + .4 * np.minimum(1, ts * 3)), col, tex, i % 4, W)


def braids(f, col='#15120f', length=.3, tie='#8a1c1c'):
    """Two plaits falling in front of the shoulders."""
    o = (f.J['eyeL'] + f.J['eyeR']) / 2; tex = strands(col, 8, 64, .7)
    for s in (-1, 1):
        b = np.array([s * .06, o[1] - .06, o[2] - .13])
        sh = f.J['neck']
        ts = np.linspace(0, 1, 22)
        ctrl = np.array([b, b + [s * .01, -.07, .0], [s * .1, sh[1] + .0, sh[2] + .06], [s * .11, sh[1] - .08, f.surf(s * .1, sh[1] - .1) + .02], [s * .11, sh[1] - .08 - (length - .2), f.surf(s * .1, sh[1] - .18) + .025]])
        k = np.linspace(0, 1, len(ctrl)); path = np.stack([np.interp(ts, k, ctrl[:, j]) for j in range(3)], 1)
        for _ in range(4): path[1:-1] = (path[:-2] + 2 * path[1:-1] + path[2:]) / 4
        rad = .017 * (1 - .5 * ts); rad[-1] = .004
        for ph in (0, 2.1, 4.2):  # three strands winding round each other
            q = path + np.stack([np.cos(ts * 50 + ph), 0 * ts, np.sin(ts * 50 + ph)], 1) * rad[:, None] * .55
            V, T, UV = tube(q, rad * .62, 6)
            w = ss(b[1] - .02, sh[1] - .04, V[:, 1]); W = np.zeros((len(V), NB)); W[:, BI['head']] = 1 - w; W[:, BI['upper']] = w
            f.gear.add(V, T, UV, col, rough=.6, tex=tex, W=W)
        if tie:
            V, T, UV = tube(path[17:19], .013, 8); f.gear.add(V, T, UV, tie, 'upper', .6)


def specs(f, col='#1a1a1a', r=.0022, w=.026, h=.018, round_=False):
    """Open wire spectacles."""
    k = .95 if f.female else 1.; V = f.head.V
    e0 = (f.J['eyeL'] + f.J['eyeR']) / 2
    near = V[(np.abs(V[:, 0]) < .012) & (np.abs(V[:, 1] - e0[1]) < .01)]
    z = min(e0[2] + .026 * k, max(e0[2] + .02 * k, near[:, 2].max() + .002 if len(near) else 0))
    rough = MET(.35) if lum(hexc(col)) > .4 else .3
    for s, g in (('L', 1), ('R', -1)):
        c = np.array([f.J['eye' + s][0] * 1.05, e0[1] - .002, z])
        a = np.linspace(0, 2 * np.pi, 21); p = 2 if round_ else 4
        cx = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / p); cy = np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / p)
        path = c + np.stack([cx * w * k, cy * h * k, -np.maximum(0, cx * g) * .008], 1)
        Vt, T, UV = tube(path, r, 5, cap=False); f.gear.add(Vt, T, UV, col, 'head', rough)
        o = c + [g * w * k, .006, -.008]
        Vt, T, UV = tube([o, o + [g * .012, .002, -.03], np.array([g * .076 * k, e0[1] + .004, e0[2] - .09 * k])], r * .9, 4, up=(0, 1, 0))
        f.gear.add(Vt, T, UV, col, 'head', rough)
    x = f.J['eyeL'][0] * 1.05 - w * k
    Vt, T, UV = tube([[-x, e0[1] + .004, z], [0, e0[1] + .008, z + .004], [x, e0[1] + .004, z]], r * .9, 4); f.gear.add(Vt, T, UV, col, 'head', rough)


def pack(f, col='#5a4028', size=(.26, .34, .14), t=.6):
    """A box carried on the back, with straps."""
    y = at(f, t); z = f.surf(0, y, False) - size[2] / 2 - .01
    f.box((0, y, z), size, col, 'upper', .015, .7)
    g = G(f)
    mark(f, g['body'] & (np.abs(g['ax'] - .1) < .018) & (g['t'] > .35), '#2a2018', lift=1)
    return np.array([0, y, z])


def bald(f):
    f.hair = None
    m = cv2.dilate(faces.hairmask(f), np.ones((9, 9), np.uint8))
    m = cv2.GaussianBlur(m, (0, 0), 4)[..., None]
    P = f.head.g()[0]
    f.head.tex[..., :3] = f.head.tex[..., :3] * (1 - m) + f.skin0 * .95 * weave(P, 3, .02)[..., None] * m
    f.head.nrm = f.head.nrm * (1 - m) + np.float32([.5, .5, 1]) * m


def eyes(f, col, whole=False, glow=False, gain=2.2):
    t = f.head.tex; S = t.shape[0]; v, u = np.mgrid[0:S, 0:S] / S
    d = np.hypot(u - .265, v - .935)
    m = ss(.085, .07, d) if whole else ss(.026, .02, d)
    if whole: f.paint(m, col, f.head, 0, GLOW if glow else .15)
    else:
        L = lum(t[..., :3])[..., None]
        t[..., :3] = t[..., :3] * (1 - m[..., None]) + np.clip(hexc(col) * (L * gain), 0, 1) * m[..., None]
