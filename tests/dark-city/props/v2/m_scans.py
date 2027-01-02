"""Props taken from scanned and hand-made models (Poly Haven, CC0, and a few scans under CC BY)."""
from forge import *
from scans import sat_, lum_, bounds
import scans


def scanned(name, v, key, res=512, tris=None, inherit=True, after=None, opts=None, top=None, **kw):
    """Registers a prop that is one scanned model, fitted to the prop's size. `top` sets the height of its upper surface."""
    def build(m):
        a = dict(kw); a.setdefault('size', m.size)
        if name in WALL: a.setdefault('anchor', 'wall')
        if tris: a['tris'] = tris
        if top:
            R, k, t = scans.fit_(key, **{q: a[q] for q in ('only', 'skip', 'at', 'ry', 'rx', 'rz', 'R', 'sc', 'size', 'h', 'w', 'd', 'each', 'tol', 'anchor') if q in a})
            k = np.array(k, float); t = np.array(t, float)
            P, I = scans.soup(key, a.get('only'), a.get('skip')); W = (P @ R.T) * k + t
            d, _ = __import__('native').cast(W, I, np.array([[0, 5, .03], [.1, 5, 0], [-.1, 5, 0]]), np.array([[0, -1, 0.]]))
            f = top / (5 - d[d > 0].min()); k[1] *= f; t[1] *= f; a['frame'] = (R, k, t)
        p = m.scan(key, **a)
        if inherit: m.inherit()
        if after: after(m, p)
    model(name, [v], res=res, tris=int((tris or 8000) * 1.3), **(opts or {}))(build)


# ---- seating
scanned('armchair', 'grand', 'ArmChair_01', 512, cls='wood', tol=.15, split=(lambda c, r, me, p: (r > .6) | (lum_(c) > .4), dict(cls='cloth', tint=True, c='#6a5a48', chroma=.2)))
scanned('sofa', 'grand', 'sofa_02', 512, cls='leather', tol=.15, gain=1.6, split=(lambda c, r, me, p: r > .5, dict(cls='leather', tint=True, c='#4a2a20', con=.7, chroma=.2, gain=1.)))
scanned('chair', 'poor', 'painted_wooden_chair_02', 512, cls='raw', tint=True, tol=.1, c='#6e5440', chroma=.4, ck=.7)

# ---- tables
scanned('coffeeTable', 'poor', 'small_wooden_table_01', 512, cls='wood', tint=True, tol=.15, gain=.8, top=.45)
_desk = dict(cls='paint', tint=True, c='#56604e', chroma=0, mk=.15, radd=.2, con=.8)
scanned('desk', 'metal', 'metal_office_desk', 512, tol=.12, skip='drawer_01', wear='chip', wk=.5, top=.76, **_desk,
        after=lambda m, p: m.scan('metal_office_desk', only='drawer_01', frame=p.frame, **_desk, parts={'.': ('drawer', (0, 0, .37), dict(move=(0, 0, .35)))}), opts=dict(back=1.))

# ---- stores
scanned('barrel', 'drum', 'barrel_03', 512, cls='paint', tint=True, c='#4a5048', chroma=.25, con=1.3, wear='chip', wk=.8, grime=1., mk=3.)
scanned('barrel', 'poor', 'barrel_stove', 512, 3000, cls='iron', tol=.15)
scanned('barrel', 'plain', 'wine_barrel_01', 512, 2500, cls='raw', tol=.15)
scanned('vase', 'empty', 'ceramic_vase_01', 256, 1200, size=None, h=.22, cls='glaze', c='#8a8474', chroma=.2)


@model(v=['plain', 'poor', 'open'], res=512, tris=5000, midn=2000, lown=800, back=1.)
def trash(m):
    k = 'metal_trash_can_rust' if m.poor else 'metal_trash_can'
    body = rf'(^|/){k}(_handle_\w+)?\|'
    lo, hi = bounds('metal_trash_can', rf'(^|/){k}\|'); c = (lo + hi) / 2; s = np.array([.92, .85, .92])
    m.scan('metal_trash_can', only=body, frame=(np.eye(3), s, -np.array([c[0], 0, c[2]]) * s), cls='metal', tris=2600, merge=True)
    top = hi[1] * s[1]
    m('paper#8a8272'); m.cyl(0, top - .2, 0, .225, .06, 16, caps='t'); m.heap(0, 0, .44, .44, .12, 10, y=top - .14)
    if m.v == 'open': return
    lid = rf'(^|/){k}_lid\|'; n = scans.nodes('metal_trash_can', lid)[0][0]; P = n['P'] - n['P'].mean(0)
    # the lid leans in the source; set it square on top, dome upward
    ax = np.linalg.eigh(P.T @ P)[1][:, 0]
    h = P @ ax; r = np.linalg.norm(P - h[:, None] * ax, axis=1)
    if h[r < .08].mean() < h[r > .22].mean(): ax = -ax
    with m.part('lid', (0, top, 0), move=(.3, .25, 0), rot=(0, 0, -1.0)):
        m.scan('metal_trash_can', only=lid, R=basis(ax).T, at=(0, top - .03, 0), w=.54, cls='metal', tris=1000)


# ---- scans of real things
SHOE = 'ob:29a5ed053eab46a7af308215600985a2'


def shoe(m, x, z, ry, left=False, **kw):
    with m.at(x, 0, z, ry=ry), m.at(sc=(-1 if left else 1, 1, 1)):
        m.scan(SHOE, ry=-math.radians(62), d=.28, cls='leather', tris=kw.pop('tris', 1300), rough=.45, **kw)


@model(res=512, tris=3000, midn=1400, lown=600, back=1.)
def shoes(m):
    shoe(m, .065, 0, .08, gain=.8); shoe(m, -.065, .02, -.12, True, gain=.8)


# ---- held
@model('h:crowbar', res=256, tris=1500, midn=600, lown=250)
def crowbar(m):
    # source runs along Y with the hook toward +Z at one end; here the bar runs along +Z and the hook toward +X
    P = scans.nodes('crowbar_01')[0][0]['P']
    s = 1 if P[P[:, 2] > .06][:, 1].mean() > 0 else -1
    R = np.array([[0, 0, 1.], [s, 0, 0], [0, s, 0]]); k = .72 / np.ptp(P[:, 1])
    W = P @ R.T * k; shaft = W[np.abs(W[:, 2] - W[:, 2].mean()) < .1].mean(0)
    m.scan('crowbar_01', frame=(R, np.full(3, k), np.array([-shaft[0], -shaft[1], .58 - W[:, 2].max()])), cls='metal', tris=1200)
    m.anchor('tip', (.05, 0, .57))
