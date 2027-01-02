"""Clothes, hats and hair for the cast. Some helpers are adapted from tests/howling-dark/art/cast.py."""
import numpy as np, cv2
from figure import *
import faces
import tailor as TL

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
    return 1 + amt * TL.vnoise(P, 14, seed) + amt * .7 * TL.vnoise(P, 90, seed + 3) + amt * .6 * TL.vnoise(P, 300, seed + 7)


def cloth_on(f, mask, col, keep=.5, rough=.85, folds=.035, seed=0, part=None):
    """Lay plain cloth over the masked texels, keeping some of the folds underneath."""
    part = part or f.body; c = part.tex[..., :3]; P = part.g()[0]
    m = np.asarray(mask, np.float32); sel = m > .5
    if not sel.any(): return
    S = c.shape[0]; L = lum(c) + .04
    if keep < .8 and part is f.body:
        # bare skin and trims of another colour under the cloth must not show through it
        sk = (f.skinmask() > .4) & sel
        if sk.mean() > .0005:
            sk = cv2.dilate(sk.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
            L = np.where(sk, np.median(L[sel & ~sk]) if (sel & ~sk).any() else L, L).astype(np.float32)
            part.nrm = np.where(sk[..., None], np.float32([.5, .5, 1]), part.nrm)
        w = blur_in(L, m, S / 60)
        rel = np.clip(L / w, .8, 1.2) ** keep
        broad = np.clip(blur_in(L, m, S / 20) / (np.median(L[sel])), .85, 1.15) ** (keep * .5)
    else:
        w = blur_in(L, m, S / 30)
        rel = np.clip(L / w, .7, 1.35) ** keep
        broad = np.clip(w / (np.median(L[sel])), .75, 1.25) ** (keep * .5)
    sh = rel * broad * weave(P, seed, .025) * (1 + folds * TL.vnoise(P * [1, .3, 1], 22, seed + 1))
    col = hexc(col) if isinstance(col, str) or np.ndim(col) == 1 else col
    out = col * sh[..., None]
    mm = cv2.GaussianBlur(m, (0, 0), .7)[..., None]
    part.tex[..., :3] = np.clip(c * (1 - mm) + out * mm, 0, 1)
    part.rough = np.where(sel, rough, part.rough).astype(np.float32)
    if keep < .8: part.nrm = part.nrm * (1 - mm * min(1, (1 - keep) * 1.2)) + np.float32([.5, .5, 1]) * mm * min(1, (1 - keep) * 1.2)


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


def dress(f, top, legs=None, shoes='#1c1a18', keep=.5, rough=.85, hem=-.12, neck=True, rise=0., seed=0, gloves=None):
    g = G(f)
    up = (g['body'] & (g['t'] > hem)) | g['arms']; lo = g['body'] & (g['t'] <= hem)
    cloth_on(f, up, top, keep, rough, seed=seed)
    cloth_on(f, lo, top if legs is None else legs, keep, .85, seed=seed + 5)
    if shoes is not None: f.dye(g['feet'], shoes, .8, rough=.45, flat=.5)
    if gloves is not None: f.dye(g['hands'], gloves, .8, rough=.6, flat=.5)
    if neck: neckline(f, top if isinstance(top, str) or np.ndim(top) == 1 else '#444444', rise, rough=rough)
    if rough < 2 and keep < .8: TL.creases(f, g, (up | lo).astype(np.float32), 1.2 - keep, seed)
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
    near = ss(2.6, 2.1, r)
    w = ss(-.05, -.01, d[:, 1]) * near
    s = 1 + (np.minimum(1, .98 / np.maximum(r, 1e-3)) - 1) * w
    V[:, 0] = c[0] + d[:, 0] * s; V[:, 2] = c[2] + d[:, 2] * s
    V[:, 1] -= np.maximum(0, d[:, 1] + .01) * near * .9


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


def drape_tex(col, trim=None, hem=None, seed=4, S=256, pattern=None, edge=True, var=.05, kind='plain', prof=None, wear=0.):
    """Cloth for a hanging piece. `pattern` is (colour, mask)."""
    cl = TL.Cloth(col, kind, seed, S, var)
    if pattern is not None: cl.lay(pattern[1] * .75, pattern[0], .8)
    if hem: cl.lay(ss(.925, .935, cl.v), hem, 1.)
    if trim and edge: cl.lay(ss(.03, .022, np.minimum(cl.u, 1 - cl.u)), trim, 1.)
    if trim and not hem: cl.lay(ss(.955, .965, cl.v), trim, 1.)
    if wear: cl.wear(wear)
    cl.folds(prof or TL.fold_profile(seed), .14)
    return cl


def skirt(f, col, length=.8, flare=.12, trim=None, hem=None, split=False, tex=None, grow=.015, seated=False, top=None, rough=.85, kind='plain', wear=0., folds=.02, seed=4, follow=None):
    """Coat tails or the fall of a robe."""
    top = top or at(f, .18)
    fall = TL.Fall(f, top, length, flare, grow, folds * min(1, length / .6 + .2), 13 if length > .5 else 9, seed, .12 if split else 0.)
    if tex is None: tex = drape_tex(col, trim, hem, seed, kind=kind, prof=fall.prof, wear=wear)
    elif isinstance(tex, TL.Cloth): tex.folds(fall.prof, .14)
    if length > .5 and not split: TL.hide_under(f, top - length + .05, f.J['hips'][1] - .1)
    fall.add(col, tex, rough, follow or (.85 if length > .5 else .7), seated)
    f.fall = fall
    return fall


def belt(f, col='#2a1e14', buckle='#b08a40', h=.05, t=.2, grow=.012):
    y = at(f, t); over = getattr(f, 'fall', None)
    if over is not None and not (over.top - over.len < y <= over.top + .01): over = None
    cl = TL.Cloth(col, 'plain', 31, 128, .06); cl.lay((np.abs(np.abs(cl.v - .5) - .36) < .03) * .5, shade(col, 1.5))
    cz = TL.girth(f, y, h, cl, col, grow, .45, over, 4)
    if buckle:
        z = (over.at(0, y)[2] if over is not None else f.surf(0, y)) + grow + .004
        z = max(z, f.gear.items[-1]['V'][:, 2].max() - .002)
        f.box((0, y, z), (.055, h * 1.1, .012), buckle, 'spine', .004, MET(.35))
        f.box((0, y, z + .004), (.035, h * .6, .008), col, 'spine', .003, .5)


def buttons(f, col='#b08a40', n=5, x=0., t0=.85, t1=.0, r=.009, rough=None):
    g = G(f)
    for t in np.linspace(t0, t1, n):
        d = np.hypot(g['x'] - x, (g['t'] - t) * .53)
        mark(f, (d < r) & g['front'] & g['body'], col, lift=1, rough=rough)


def soft(d, e=.002): return ss(e, -e, d)


def box_d(g, cx, ct, w, h):
    """Signed distance in metres to a box in garment space."""
    dx = np.abs(g['x'] - cx) - w / 2; dy = np.abs(g['t'] - ct) * .53 - h * .265
    return np.maximum(dx, dy)


def pocket(f, cx, ct, w=.1, h=.2, flap=True, button=None):
    g = G(f); fr = (g['front'] & g['body']).astype(np.float32)
    d = box_d(g, cx, ct, w, h)
    mark(f, soft(d) * fr, k=1.03, lift=.5)
    mark(f, soft(np.abs(d) - .0015) * fr * .8, k=.72)
    mark(f, soft(np.abs(d + .006) - .0008) * fr * .5, k=.85)
    if flap:
        top = ct + h / 2
        # a flap with a shallow point
        dip = .012 * (1 - np.clip(np.abs(g['x'] - cx) / (w / 2), 0, 1))
        fd = np.maximum(np.abs(g['x'] - cx) - w / 2 - .003, np.maximum((g['t'] - top) * .53 - .003, (top - h * .26 - g['t']) * .53 - dip))
        mark(f, soft(fd - .004) * fr * (fd > 0) * .7, k=.7)
        mark(f, soft(fd) * fr, k=1.06, lift=.8)
        mark(f, soft(np.abs(fd) - .0012) * fr * .7, k=.7)
        if button: mark(f, soft(np.hypot(g['x'] - cx, (g['t'] - (top - h * .2)) * .53) - .006) * fr, button, lift=1)


def placket(f, t0=-.15, t1=1.1, x=0.):
    g = G(f); fr = (g['front'] & g['body'] & (g['t'] > t0) & (g['t'] < t1)).astype(np.float32)
    mark(f, soft(np.abs(g['x'] - x - .014) - .0015) * fr, k=.65, lift=-.8)
    mark(f, soft(np.abs(g['x'] - x) - .013) * fr, k=1.03, lift=.4)


def tunic(f, col, legs=None, pockets=4, button='#3a3428', tabs=None, hem=-.2, keep=.4):
    """The plain buttoned jacket of the sixties and seventies. Best on a work-suit body, whose pockets are modelled."""
    suit = f.b.name in ('Medical_Male_02', 'Medical_Female_03')
    if suit: TL.strip_livery(f)
    g = G(f)
    if suit:
        hem = -.12 if f.female else .02  # where the modelled jacket ends
        up = (g['body'] & (g['t'] > hem)) | g['arms']; lo = g['body'] & (g['t'] <= hem)
        cloth_on(f, up, col, 1., .85, .02); cloth_on(f, lo, legs or col, 1., .85, .02, seed=5)
        f.dye(g['feet'], '#1c1a18', .8, rough=.45, flat=.5); neckline(f, col)
        # the shadow the jacket throws on the trousers, and the stitching above its hem
        dy = (g['t'] - hem) * .53
        mark(f, g['body'] * (dy < 0) * ss(-.05, 0, dy) * .8, k=.5)
        mark(f, g['body'] * soft(np.abs(dy - .004) - .003) * .7, k=.7)
        mark(f, g['body'] * soft(np.abs(dy - .025) - .001) * .5, k=.8)
        mark(f, g['arms'] * ss(.9, .93, g['arm']) * .6, k=.85)
        placket(f, hem); buttons(f, button, 5, 0, .9, hem + .12)
    else:
        TL.relax(f, .6); TL.straighten(f, .5)
        dress(f, col, legs, hem=hem, keep=keep)
        placket(f, hem)
        mark(f, g['body'] & (np.abs(g['t'] - hem) < .012), k=.6, lift=-1)
        for s in (-1, 1):
            pocket(f, s * .085, .7, .095, .19, button=button)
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


def cross_collar(f, trim, inner='#d8d0c0', w=.022, kind='plain'):
    """The crossed collar of a hanfu, left over right, as raised bands that run on round the neck."""
    tuck(f); TL.iron(f, neck_fit(f)[0])
    g = G(f); fr = (g['front'] & g['body']).astype(np.float32)
    f.flatten_normals(g['body'] * ss(.9, 1.0, g['t']) * ss(.14, .1, g['ax']), 1)
    x, t = g['x'], g['t']; sx = f.J['uaL'][0] / .2
    line = lambda t: .06 - (1.12 - t) * .2
    d = (x - line(t)) * .95; d2 = (x + line(t)) * .95
    mark(f, fr * (t > .8) * soft(d) * soft(-d2) * ss(1.2, 1.12, t), inner)
    # the same bands painted underneath, so that no gap shows
    mark(f, fr * (t > .8) * (d > 0) * soft(np.abs(d2) - w * .9), trim)
    mark(f, fr * (t > .15) * soft(np.abs(d) - w), trim)
    mark(f, (g['back'] & g['body']) * soft((1.06 - t) * .53) * soft(g['ax'] - .08), trim)
    z = TL.surface(f)
    cl = TL.Cloth(trim, kind, 12, 128, .05); cl.lay((np.abs(np.abs(cl.u - .5) - .36) < .04) * .4, shade(trim, 1.4), 1)
    P = lambda ts, s: [(s * line(q) * sx, at(f, q)) for q in ts]
    c, rx, rz = neck_fit(f)
    # round the back of the neck, from one front end to the other
    a = np.linspace(1.0, 2 * np.pi - 1.0, 25); rows = []
    for v, gr in ((-.04, .024), (-.015, .012), (.004, .008), (.008, .003), (.002, -.006)):
        dip = .03 * ss(1.6, 1.0, np.minimum(a, 2 * np.pi - a))
        rows.append(np.stack([np.sin(a) * (rx + gr), c[1] + v - .012 - dip, c[2] + np.cos(a) * (rz + gr)], 1))
    V, T, UV = grid(np.array(rows)); T = outward(V, T, c - [0, .02, 0])
    W = np.zeros((len(V), NB)); W[:, BI['upper']] = .7; W[:, BI['neck']] = .3
    TL.put(f, V, T, UV[:, ::-1], trim, .85, cl, W, inner=0)
    for s, t1, ww, lift in ((-1, .84, w * .9, .006), (1, .2, w, .01)):
        TL.ribbon(f, [(s * (rx + .004), c[1] - .045)] + P(np.linspace(1.06, t1, 14 if s > 0 else 6), s), ww, trim, cl, lift, z)


def cuffs(f, col, a=.9, w=.04):
    g = G(f); mark(f, g['arms'] & (np.abs(g['arm'] - a) < w), col, lift=.6)


def robe(f, col, trim='#1a1614', sash=None, sleeve=.06, length=.9, flare=.13, inner='#d8d0c0', seated=False, tex=None, hem=None, pattern=None, kind='plain', wear=0., border=None, seed=4, crossed=True):
    TL.relax(f, .6); TL.straighten(f, .6)
    g = dress(f, col, shade(col, .7), '#1a1612', keep=.35, hem=-.3, seed=seed, rise=-.025 if crossed is not False else 0.)
    if crossed: cross_collar(f, trim, inner, kind=kind)
    elif crossed is False: standcollar(f, col, h=.03)
    else: tuck(f); TL.iron(f, neck_fit(f)[0])
    top = at(f, .2); length = min(length, top - .06)
    if tex is None:
        S = 512 if f.size >= 768 else 256
        tex = TL.Cloth(col, kind, seed, S)
        if pattern is not None: tex.lay(cv2.resize(pattern[1], (S, S)) * .7, pattern[0], .8)
        # the wrapped front panel continues the line of the collar
        if crossed:
            edge = .5 - .1 - .04 * tex.v
            tex.lay(soft(np.abs(tex.u - edge) - .014, .003), trim, 1.2)
            tex.dim(1 - .3 * soft(np.abs(tex.u - edge + .018) - .004, .004))
        elif crossed is False:  # a plain front opening
            tex.lay(soft(np.abs(tex.u - .5) - .012, .003), trim, 1.)
            TL.ribbon(f, [(0, at(f, 1.05)), (0, at(f, .2))], .016, trim, None, .006)
        if border:
            tex.lay(ss(.86, .87, tex.v), hem or trim, 1.)
            tex.lay(TL.fret(tex.u, (tex.v - .885) / .09, 28), border, 1.)
        else: tex.lay(ss(.94, .95, tex.v), hem or trim, 1.)
        if wear: tex.wear(wear)
    fall = skirt(f, col, length, flare, tex=tex, seated=seated, top=top, seed=seed, rough=.6 if kind == 'silk' else .88)
    if sleeve:
        st = TL.Cloth(col, kind, seed + 5)
        if pattern is not None: h = len(pattern[1]) // 2; st.lay(cv2.resize(pattern[1][:h, :h], (256, 256)) * .6, pattern[0], .8)
        st.lay(ss(.88, .9, st.v), trim, 1.)
        if border: st.lay(TL.fret(st.u, (st.v - .9) / .08, 12), border, 1.)
        st.folds(TL.fold_profile(8, 7), .14)
        TL.sleeves(f, col, st, sleeve)
    else: cuffs(f, trim)
    if sash: TL.sash(f, fall, top - .01, sash, .085, kind)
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
    prof = TL.fold_profile(5, 7)
    tex = drape_tex(col, trim, seed=5, prof=prof) if tex is None else tex
    rows = []; us = np.linspace(0, 1, 41)
    for t in np.linspace(0, 1, 16):
        u = us * 2 - 1; w = .17 + (width - .17) * t ** .8
        wrap = (1 - t) * .16 + .05
        z = zb - .03 - .14 * t + wrap * u ** 2 + .035 * prof(us) * t
        rows.append(np.stack([u * w, y0 - t * length + 0 * u, z], 1))
    V, T, UV = grid(np.array(rows)); T = outward(V, T, np.array([0, y0 - .5, .3]))
    t = np.clip((y0 - V[:, 1]) / length, 0, 1)
    W = np.zeros((len(V), NB)); a = ss(0, .5, t); b = ss(.4, 1, t) * .35; l = ss(-.2, .2, V[:, 0])
    W[:, BI['upper']] = 1 - a; W[:, BI['hips']] = a * (1 - b); W[:, BI['thL']] = a * b * l; W[:, BI['thR']] = a * b * (1 - l)
    TL.put(f, V, T, UV, col, .85, tex, W, th=.006)


def mantle(f, col, drop=.22, tex=None, grow=.018, rag=0., rough=.9, tufts=0):
    """A short cape or pelt lying over the shoulders."""
    TL.mantle(f, col, drape_tex(col, seed=12) if tex is None else tex, drop, grow, rag, rough, tufts=tufts)


def pelt(f, col, drop=.24, seed=3):
    TL.mantle(f, col, TL.pelt(col, seed), drop, .02, .04, .95, seed=seed, folds=.008, tufts=120 if f.size >= 768 else 70)


def fur(col, seed=3, S=256): return TL.pelt(col, seed, S)


def quilt(f, col, step=.08, amt=.1):
    """Stitched channels of a padded coat."""
    g = G(f); m = g['top'] | (g['body'] & (g['t'] > -.25))
    q = np.where(g['arms'], g['arm'] * .55, g['y'] + .003 * TL.vnoise(g['P'], 5, 3)) / step
    ph = q % 1; puff = np.sin(ph * np.pi) ** .5
    c = f.body.tex[..., :3]
    f.body.tex[..., :3] = np.where(m[..., None], np.clip(c * (1 - amt + amt * 1.3 * puff)[..., None], 0, 1), c)
    f.bump(puff * m, 1.0)


def brocade(S=256, n=8, seed=1):
    """Scrolling clouds, as woven into court silk."""
    return TL.cloud(512, n + 2, max(3, n * 2 // 3))


def lamellar(col, lace='#7a1c14', S=256, rows=10, cols=16):
    v, u = np.mgrid[0:S, 0:S] / S
    r = np.floor(v * rows); cu = (u * cols + (r % 2) * .5) % 1; cv = (v * rows) % 1
    sh = .55 + .6 * cv * ss(0, .15, cu) * ss(1, .85, cu)
    t = hexc(col) * sh[..., None]
    l = (np.abs(cu - .5) < .12) & (cv > .25) & (cv < .55)
    t[l] = hexc(lace)
    return np.clip(t, 0, 1).astype(np.float32)


def plates(col, lace, rows, cols):
    cl = TL.Cloth(col, 'plain', 3); t = lamellar(col, lace, 256, rows, cols)
    cl.c = t * (1 + .06 * cl.h)[..., None]; cl.h = lum(t) * 12; return cl


def lamellar_armour(f, col='#3a2a20', lace='#8a2018', under='#4a3a2c'):
    g = dress(f, under, '#3a3028', '#1a1410', keep=.4)
    tex = lamellar(col, lace)
    TL.cuirass(f, at(f, .15), at(f, .97), col, plates(col, lace, 9, 28), .02, .5)
    skirt(f, col, .38, .07, tex=plates(col, lace, 7, 32), grow=.025, rough=.5, top=at(f, .2), folds=.006)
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
    hide_hair(f); tx = fur(col).out()[0]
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


def topknot(f, col='#15120f', pin='#8a7a50', cap=None, tie='#3a2c22'):
    """Hair gathered into a knot on the crown."""
    import groom
    sc = groom.Scalp(f, .13); p = sc.at(np.pi, 1.25, -.012)
    tex = groom.mass_tex(col, 4, 64, .25)
    V, T, UV = blob(p + [0, .022, 0], np.array([.03, .03, .03]), 14, 10); f.gear.add(V, T, UV, col, 'head', .55, tex)['kind'] = 'hair'
    V, T, UV = tube([p + [0, -.005, 0], p + [0, .012, 0]], [.034, .026], 14); f.gear.add(V, T, UV, col, 'head', .55, tex)['kind'] = 'hair'
    if tie and not cap:
        V, T, UV = tube([p + [0, .006, 0], p + [0, .014, 0]], .028, 14); f.gear.add(V, T, UV, tie, 'head', .7)
    if cap:
        V, T, UV = tube([p + [0, .005, 0], p + [0, .03, 0], p + [0, .05, -.005]], [.036, .034, .022], 12, 1.3); f.gear.add(V, T, UV, cap, 'head', .5)
    if pin:
        V, T, UV = tube([p + [-.055, .022, 0], p + [.055, .022, 0]], .0035, 5); f.gear.add(V, T, UV, pin, 'head', .4)


def mian(f, col='#141210', bead='#c8b890'):
    """The flat-boarded crown of an emperor, with its strings of jade."""
    hide_hair(f); c, rx, rz, up = skull(f); p = c + [0, up - .025, -.01]
    V, T, UV = tube([p - [0, .03, 0], p + [0, .02, 0], p + [0, .06, 0]], [.062, .058, .06], 16, 1.2); f.gear.add(V, T, UV, col, 'head', .5)
    V, T, UV = tube([p - [0, .012, 0], p + [0, .0, 0]], [.064, .063], 16, 1.2); f.gear.add(V, T, UV, '#a8842c', 'head', MET(.35))
    V, T, UV = tube([p + [-.1, .015, 0], p + [.1, .015, 0]], .005, 6); f.gear.add(V, T, UV, '#c8c0a0', 'head', .3)
    R = rot((1, 0, 0), .1); b = p + [0, .065, 0]
    f.box(b, (.23, .01, .36), col, 'head', .004, .5, R=R); f.box(b - [0, .006, 0], (.225, .004, .355), '#6a1410', 'head', .002, .6, R=R)
    Vs, Ts, Us, o = [], [], [], 0
    for e in (-1, 1):
        for i in range(11):
            q = b + R @ np.array([-.1 + i * .02, -.005, e * .172])
            for j in range(6):
                V, T, UV = blob(q - [0, .012 + j * .016, 0], np.array([.0055, .0065, .0055]), 6, 4); Vs.append(V); Ts.append(T + o); Us.append(UV); o += len(V)
            V, T, UV = tube([q, q - [0, .095, 0]], .0012, 3, cap=False); Vs.append(V); Ts.append(T + o); Us.append(UV); o += len(V)
    f.gear.add(np.concatenate(Vs), np.concatenate(Ts), np.concatenate(Us), bead, 'head', .3)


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
            f.gear.add(V, T, UV, col, rough=.6, tex=tex, W=W)['kind'] = 'hair'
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
    zf = TL.surface(f); sx = f.J['uaL'][0] / .2
    for s in (-1, 1): TL.ribbon(f, [(s * .09 * sx, at(f, 1.05)), (s * .1 * sx, at(f, .8)), (s * .13 * sx, at(f, .5)), (s * .16 * sx, at(f, .38))], .016, '#2a2018', lift=.008, z=zf, rough=.6)
    return np.array([0, y, z])


def bald(f):
    f.hair = None; f.bald = True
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
