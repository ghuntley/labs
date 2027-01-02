"""Building blocks for the named roles: jackets, work clothes, hats and small trimmings."""
from garb import *

WHITE, BLACK, RED = '#dcd6c8', '#26232a', '#8a1e24'


def mat_(col, cls='cloth', **kw): return col if isinstance(col, Mat) else fabric(col, cls, **kw)


# ------------------------------------------------------------------ paints
def vee(o, col, y0=0.55, w=0.08, y1=None, dm=0, back=False, **kw):
    """Painted V opening from torso fraction y0 up to half width w at the neck."""
    a = o.Y(y0); b = o.neck_r()[3] if y1 is None else o.Y(y1)
    return panel(col, lambda y: w * o.k * np.clip((y - a) / (b - a), 0, 1.2), y0=a, front=not back, dm=dm, **kw)


def vee_edge(o, col, y0=0.55, w=0.08, t=0.01, dm=0, metal_=0.0):
    a = o.Y(y0); b = o.neck_r()[3]
    return vstripe(col, lambda y: w * o.k * np.clip((y - a) / (b - a), 0, 1.2) + t * o.k * 0.5, t * o.k, both_=True, y0=a, dm=dm, metal=metal_)


def studs(o, col, y0, y1, n=5, x=0.0, r=0.011, metal_=0.6, both_=False):
    ys = np.linspace(o.Y(y0), o.Y(y1), n); r *= o.k; x *= o.k
    def f(t):
        xx = np.abs(t.x) if both_ else t.x
        d = np.min(np.abs(t.y[:, None] - ys[None]), 1)
        return sstep(r * 1.15, r * 0.8, np.hypot(xx - x, d)) * (t.z > 0) * (np.abs(t['part']) < 0.5)
    return where(f, col, 1, metal_, h=0.002)


def seam(o, col='#000000', amt=0.25, x=0.0):
    return where(lambda t: sstep(0.005, 0.002, np.abs(t.x - x * o.k)) * (t.z > 0) * (np.abs(t['part']) < 0.5), col, amt, h=-0.001, dm=3)


def pocket(o, col, x, y, w=0.04, h=0.03, dm=3, amt=0.5):
    k = o.k
    return where(lambda t: ((np.abs(t.x - x * k) < w * k) & (np.abs(t.y - o.Y(y)) < h * k) & (t.z > 0) & (np.abs(t['part']) < 0.5)) * 1.0, col, amt, h=0.001, dm=dm)


def emblem(o, col, x=0.0, y=0.7, r=0.05, kind='disc', back=False, dm=0, metal_=0.0):
    k = o.k; cy = o.Y(y)
    def f(t):
        u = (t.x - x * k) / (r * k); v = (t.y - cy) / (r * k); d = np.hypot(u, v)
        if kind == 'disc': m = sstep(1.05, 0.95, d)
        elif kind == 'ring': m = sstep(1.05, 0.95, d) * sstep(0.65, 0.75, d)
        elif kind == 'shield': m = ((np.abs(u) < np.where(v > 0, 0.8, 0.8 * np.sqrt(np.clip(1 + v, 0, 1)))) & (v < 0.9) & (v > -1)) * 1.0
        elif kind == 'cross': m = (((np.abs(u) < 0.25) | (np.abs(v) < 0.25)) & (np.abs(u) < 1) & (np.abs(v) < 1)) * 1.0
        elif kind == 'hazard':
            a = np.arctan2(v, u); m = ((d < 0.2) | ((d > 0.35) & (d < 1) & (np.cos(a * 3 + 1.57) > 0))) * 1.0
        elif kind == 'star':
            a = np.arctan2(v, u); m = sstep(0.08, -0.08, d - (0.6 + 0.4 * np.cos(a * 5 - 1.57)))
        else: m = sstep(1.05, 0.95, np.abs(u) + np.abs(v))
        return m * ((t.z < 0) if back else (t.z > 0)) * (np.abs(t['part']) < 0.5)
    return where(f, col, 1, metal_, dm=dm)


def rows_(col, size=0.06, duty=0.5, dm=0, amt=1.0):
    """Horizontal stripes in world space."""
    return stripes(col, size, duty, coord=lambda t: t.y + np.where(np.abs(t['part']) > 0.5, np.abs(t.x) - t.y, 0), dm=dm, amt=amt)


def cols_(o, col, size=0.06, duty=0.5, dm=0, amt=1.0):
    f = body_uv(o.c); return stripes(col, size, duty, coord=lambda t: f(t)[0], dm=dm, amt=amt)


def half(col, dm=0):
    """Parti-coloured livery: the right half in another colour."""
    return where(lambda t: sstep(0.003, -0.003, t.x), col, dm=dm)


def cuffband(o, col, at=0.85, dm=0, metal_=0.0):
    u, h = o.b['upperarm'][0], o.b['hand'][0]; x = lerp(u, h, at)
    return where(lambda t: sstep(x - 0.003, x + 0.003, np.abs(t.x)) * (np.abs(t['part']) > 0.5), col, 1, metal_, dm=dm)


def rag(amp=0.04, n=11, seed=0):
    """Ragged hem offset for skirts."""
    return lambda a: amp * (np.abs(((a * n / 6.283 + seed) % 1) - 0.5) * 2 + 0.5 * np.sin(a * 3 + seed))


def dirt(amt=0.3, col='#4a3a28'): return stains(col, amt, 8, 0.3)


def hatrow(col, r0, r1, dm=0, metal_=0.0): return where(lambda t: ((t['row'] > r0) & (t['row'] < r1)) * 1.0, col, 1, metal_, dm=dm)


# ------------------------------------------------------------------ garments
def jacket(o, col, cls='cloth', shirt=WHITE, y0=0.55, w=0.07, lapel=None, trimc=None, drop=0.2, flare=0.04, btn=GOLD, nb=4, x=0.0, cuffc=None, extra=(), hextra=(), ease=0.012, gap=0.012,
           collar=0.03, waist=0.2, slot=None, tie_=None, pat=None, sleeve=0.96, hang=0.5, tails=None):
    """Closed jacket with a painted shirt front, lapels and buttons."""
    ex = list(extra)
    if shirt: ex.append(vee(o, shirt, y0, w))
    if tie_: ex.append(panel(tie_, lambda y: 0.018 * o.k, y0=o.Y(y0) + 0.01))
    if lapel: ex.append(vee_edge(o, lapel, y0, w, 0.022))
    if trimc: ex += [vee_edge(o, trimc, y0, w, 0.008, metal_=0.4), vstripe(trimc, 0, 0.007 * o.k, y1=o.Y(y0), metal=0.4)]
    if btn: ex.append(studs(o, btn, waist + 0.08, y0 - 0.06, nb, x, both_=x > 0))
    if cuffc: ex.append(cuffband(o, cuffc, 0.84))
    top = o.top(GB(o.c, col, slot, cls, amt=0.6, extra=ex, pat=pat), waist - 0.04, neck=o.high(), sleeves=o.sleeve(sleeve, ease), gap=gap, hang=hang)
    if collar: o.collar(mat_(lapel or col, cls) if lapel else FB(col, slot, cls), collar, 0.008, opening=0.35)
    hx_ = list(hextra) + ([edge(trimc, 0.016, 'hem'), vstripe(trimc, 0, 0.007 * o.k, metal=0.4)] if trimc else [seam(o)])
    sk = SK(col, slot, cls, extra=hx_, pat=pat, amt=0.6)
    if tails: coat_tails(o, sk, waist + 0.02, tails[0], tails[1], tails[2], flare + 0.04, gap=gap + 0.01)
    elif drop: o.hem(sk, waist + 0.02, drop, flare, famp=0.004, gap=gap + 0.008)
    return top


def workshirt(o, col=LINEN, slot=None, sleeve=0.7, drop=0.22, extra=(), cls='cloth', cut=0.85, belt=BROWN, waist=0.2, ease=0.014, hem=None):
    ex = list(extra) + ([vee(o, shade_of(col, 0.7), cut, 0.05, dm=3)] if cut else [])
    top = o.top(GB(o.c, col, slot, cls, amt=1.3, extra=ex), waist - 0.05, neck=o.high(0.03), sleeves=o.sleeve(sleeve, ease), gap=0.01, hang=0.5)
    if drop: o.hem(SK(col, slot, cls, extra=list(extra)), waist + 0.02, drop, 0.05, famp=0.01, gap=0.014, **({'hem': hem} if hem else {}))
    if belt: o.belt(mat_(belt, 'leather') if not isinstance(belt, str) else leather(belt, 0.5), waist, 0.04, 0.026, buckle_=None)
    if sleeve < 0.9: o.bare_arms(sleeve - 0.08)
    return top


def longjohns(o, col='#c8b8a0', cuffc='#a89880', extra=()):
    """Full-coverage union suit."""
    rib = cols_(o, shade_of(col, 0.88), 0.025, 0.4, 3, 0.6)
    ex = [rib, seam(o), studs(o, '#6a5a48', 0.3, 0.92, 6, r=0.009, metal_=0), cuffband(o, cuffc, 0.88), *extra]
    o.top(garb(o.c, col, 'knit', amt=1.2, extra=ex), 0.05, neck=o.high(0.03), sleeves=o.sleeve(0.97, 0.008), gap=0.01, hang=0.2)
    flap = where(lambda t: ((np.abs(t.x) < 0.12 * o.k) & (t.z < 0) & (t.y > o.hip - 0.12 * o.k)) * 1.0, shade_of(col, 0.85), 0.7)
    o.legs(fabric(col, 'knit', extra=[stripes(shade_of(col, 0.88), 0.025, 0.4, 0, 0.6), folds(0.003, 50, (0, 1, 0.3), 3, 3, 0.1), flap, where(lambda t: sstep(0.16 * o.k, 0.14 * o.k, t.y), cuffc)]), to=0.97, gap=0.006, ease=0.008)
    o.boots(top=0.0, mat=fabric(cuffc, 'knit', extra=[sole(shade_of(cuffc, 0.6))]), point=0.0)


def bib(o, col, top=0.82, w=None, dm=0, straps=True):
    """Apron bib and straps painted on the shirt beneath."""
    w = (w or o.cw / o.k * 0.62) * o.k; yt = o.Y(top)
    out = [panel(col, lambda y: w * lerp(1.25, 0.9, np.clip((y - o.Y(0.2)) / (yt - o.Y(0.2)), 0, 1)), y1=yt, dm=dm)]
    if straps: out.append(vstripe(col, w * 0.8, 0.014 * o.k, back=True, both_=True, y0=yt - 0.01, dm=dm))
    return out


def bibapron(o, col=WHITE, y1=None, w=0.95, extra=(), cls='cloth', slot=None, y0=0.25, gap=0.035, flare=0.05, over=False):
    """Apron skirt; paint the bib with bib()."""
    m = FB(col, slot, cls, extra=[folds(0.003, 40, (1, 0, 0.3), 2, 1, 0.06), *extra])
    apron(o, m, y0, y1, w, gap, None, rig=None if over else False, flare=flare)
    if not over: o.belt(m, y0, 0.03, gap - 0.008, buckle_=None, th=0.005)


def sash(o, col, w=0.035, flip=1, dm=0, metal_=0.0):
    """Painted diagonal sash."""
    x = o.cw * 0.8; y0, y1 = o.Y(1.0), o.Y(0.15)
    return where(lambda t: sstep(w * o.k + 0.003, w * o.k - 0.003, np.abs(t.x - flip * lerp(x, -x, (y0 - t.y) / (y0 - y1)))) * (np.abs(t['part']) < 0.5), col, 1, metal_, h=0.0015, dm=dm)


def braces(o, col=BROWN, x=0.08, w=0.016): return vstripe(col, x * o.k, w * o.k, back=True, both_=True, h=0.0015)


def neckerchief(o, col, cls='cloth'):
    m = mat_(col, cls); k = o.k
    o.collar(m, 0.035, 0.012, gap=0.014, thick=0.01, fold=0.6)
    zc, rx, rz, y = o.neck_r(); p = o.b.front(0, y - 0.06 * k, 0.03 * k)
    G = np.array([[p + A(u * 0.06 * k * (1 - t), -0.1 * k * t, 0.012 * k * t) for u in (-1, 0, 1)] for t in (0, 0.5, 0.95)])
    o.add(merge([two_sided(G, False, 0.004, p - A(0, 0, 0.2)), sphere(p + A(0, 0.01, 0.005), 0.022 * k, 8, 5)]), m, 'upperchest', name='kerchief')


def ribbon(o, p, col, s=0.05, n=(0, 0, 1), bone='upperchest', tails=1.0, cls='silk'):
    return o.add(bow(p, n, s * o.k, tails), mat_(col, cls), bone, name='bow')


def chest_pt(o, src, x, y, gap=0.01):
    Q, N = on_mesh(src, [(x * o.k, o.Y(y), 0)], (0, 0, -1), gap * o.k); return Q[0]


def cloak(o, col, length=None, line=None, trimc=None, cls='cloth', clasp=GOLD, **kw):
    ex = [lining(line or shade_of(col, 0.6))] + ([edge(trimc, 0.025)] if trimc else [])
    kw.setdefault('gap', 0.04)
    r = o.cape(drape_mat(col, cls, extra=ex), length, **kw)
    if clasp: o.clasp(metal(clasp, 0.3) if isinstance(clasp, str) else clasp, gap=0.04)
    return r


def hooded(o, col, line=None, cls='cloth', slot=None, extra=(), grow=0.025, low=-0.17, open_=58, brow=0.06, flare=0.05, peak=0.0, fwd=0.0):
    """Cloth hood framing the face."""
    fp = o.fp; G, _ = helm_shell(fp, grow, low, 28, 10, open_, brow, flare, peak, fwd)
    c = A(0, 0, fp.I['zc']); m = two_sided(G, True, 0.006, c)
    rim = sweep(G[-1], 0.008, 4, closed=True)
    w = to_world(fp, merge([m, rim])); L = w.a['lp']
    hw = sstep(fp.I['chin'] - 0.06, fp.I['chin'] + 0.03, L[:, 1])
    o.sk.blend(w, {'head': hw, 'neck': (1 - hw) * 0.4, 'upperchest': (1 - hw) * 0.6}); w.meta['nohelp'] = True
    return o.add(w, FB(col, slot, cls, extra=[lining(line or shade_of(col, 0.55), dm=0 if line else 3), folds(0.003, 60, (0.3, 1, 0.2), 2, 1, 0.08), *extra]), name='hood')


# ------------------------------------------------------------------ hats
def toque(o, col=WHITE, h=0.22, puff=1.35):
    H = Hat(o.fp, 0.055, 6, 0.014, 28)
    prof = [(0.95, 0.005), (1.0, -0.004), (1.02, h * 0.25), (puff * 0.95, h * 0.5), (puff, h * 0.75), (puff * 0.9, h * 0.95), (puff * 0.5, h * 1.05), (0.01, h * 1.06)]
    mod = lambda i, a, r, hh: (r * (1 + (0.06 * np.sin(a * 9) if 2 < i < 6 else 0)), hh)
    o.head(H.lathe(prof, mod), fabric(col, extra=[lambda t: t.mul(1 - 0.12 * (np.abs(np.sin(t['ang'] * 9)) < 0.3) * (t['row'] > 2)), hatrow(shade_of(col, 0.92), 0.5, 2.0)]), name='toque')
    return H


def tricorn(o, col=BLACK, trimc=GOLD, h=0.10, brim=0.10, lift=0.07, plume=None):
    H = Hat(o.fp, 0.06, 8, 0.018, 30)
    tri = lambda a: np.cos(3 * a)            # 1 at the front point
    def mod(i, a, r, hh):
        c = tri(a)
        if i in (1, 2, 3):
            k = 0.5 if i == 1 else 1.0
            r = r + brim * 0.45 * c * k; hh = hh + lift * (0.5 - 0.5 * c) * k
        return r, hh
    prof = [(0.97, 0.004), (('+', brim * 0.5), 0.0), (('+', brim), 0.0), (('+', brim), 0.007), (('+', 0.004), 0.014), (0.95, h * 0.6), (0.7, h), (0.01, h * 1.1)]
    o.head(H.lathe(prof, mod), fabric(col, 'felt', extra=[hatrow(trimc, 1.75, 3.3, metal_=0.5)] if trimc else []), name='tricorn')
    if plume: o.head(feather(H.W([(0.08, 0.05, 0.04), (0.14, 0.12, -0.02), (0.15, 0.15, -0.14), (0.12, 0.10, -0.26)]), 0.035, up=(1, 0.3, 0)), plume_mat(plume))
    return H


def brimhat(o, col, cls='felt', band=None, slot=None, extra=(), **kw):
    H, m = hat_brim(o.fp, **kw)
    o.head(m, FB(col, slot, cls, extra=list(extra)), name='hat')
    if band: o.head(hat_band(H, 0.012, 0.012 + kw.get('h', 0.1) * 0.28, 1.0, 0.97, 0.008), mat_(band))
    return H


def conehat(o, col, cls='felt', band=None, slot=None, extra=(), **kw):
    H, m = hat_cone(o.fp, **kw); i0 = 3 if kw.get('brim') else 1
    ex = list(extra) + ([hatrow(band, i0 - 0.2, i0 + 1.0)] if band else [])
    o.head(m, FB(col, slot, cls, extra=ex), name='hat')
    return H


def skullcap(o, col, cls='cloth', slot=None, h=0.075, y=0.045, tilt=14, off=0.014, back=0.0, extra=(), size=1.04):
    """Close-fitting cap or kerchief."""
    H = Hat(o.fp, y, tilt, off)
    prof = [(0.95, 0.004), (1.0, -0.004), (size, h * 0.3), (size * 0.92, h * 0.62), (size * 0.6, h * 0.9), (0.01, h)]
    o.head(H.lathe(prof, shift=(lambda i, z: A(0, 0, -back * max(z, 0) / h))), FB(col, slot, cls, extra=list(extra)), name='cap')
    return H


def kerchief(o, col, slot=None, extra=(), knot=True):
    H = skullcap(o, col, 'cloth', slot, 0.085, 0.04, 22, 0.016, extra=[folds(0.002, 120, (1, 0.3, 0.5), 2, 1, 0.08), *extra])
    if knot:
        p = H.W((0, 0.0, -H.rz))
        o.head(bow(p, (0, -0.2, -1), 0.04, 1.6), FB(col, slot))
    return H


def peaked(o, col, band=BLACK, badge=GOLD, h=0.08):
    """Chauffeur's cap."""
    H, m = hat_cap(o.fp, h, 1.3, 0.055, 4, 0.016, 0.008)
    o.head(m, fabric(col, 'felt', extra=[hatrow(band, 0.5, 2.6)]), name='cap')
    a = np.linspace(-1.1, 1.1, 11); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); r0 = np.interp(a, H.a, H.r)
    G = np.array([d * (r0 + 0.06 * t * np.cos(a * 1.2))[:, None] - np.outer(0.02 * t + 0 * a, A(0, 1, 0)) for t in (0, 0.5, 1)])
    o.head(H.put(two_sided(G, False, 0.004, A(0, -0.2, 0))), M('gloss', band, 0.25))
    if badge: o.head(gem(H.W((0, h * 0.55, H.rz * 1.17)), (0, 0, 1), 0.014, (1, 0.4, 1)), metal(badge, 0.3))
    return H


def under(o, L=0.07, vol=0.012, col=HAIR, **kw):
    return put_hair(o, h_under(o.fp, L, vol, **kw), col, slot='hair' if col == HAIR else None)


def hair(o, style, col=HAIR, **kw): return put_hair(o, style, col, slot='hair' if col == HAIR else None, **kw)


def pigtails(o, L=0.2, w=0.026, kind='braid', col=HAIR, tiec='#8a2a2a', at=(125, -15)):
    st, _ = gathered(o.fp, (180, -20)); hair(o, st, col)
    for s, n in ((1, 'pigl'), (-1, 'pigr')):
        r = radial(o.fp, [s * at[0]], [at[1] / 400.0], 0.012)[0]
        put_tail(o, r, (s * 0.15, -1, -0.1), L, w, kind, col, slot='hair' if col == HAIR else None, tiec=tiec, name=n, gap=0.02)


def flowercrown(o, cols=('#d84a5a', '#e8c040', '#e8e0e8'), n=12, off=0.03, r=0.016):
    P, up = head_ring(o.fp, 0.06, 14, off, n)
    o.head(sweep(P, 0.005, 4, closed=True), M('foliage', '#4a6a2a'))
    for j, c in enumerate(cols):
        o.head(merge([sphere(P[i], (r, r, r), 6, 4) for i in range(j, n, len(cols))]), M('foliage', c, 0.7))
