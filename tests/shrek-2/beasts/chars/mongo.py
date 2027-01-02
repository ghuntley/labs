"""Mongo, the giant gingerbread man. Built at a tenth of his size."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from cookie import *

H, S = 2.2, 10.0
T = 0.17


def cookie(arms=True):
    hy, sy = 0.74, 1.45
    secs = [(0.60, 0.22, T * 0.8, T * 0.8, 0), (0.68, 0.36, T, T, 0), (0.92, 0.39, T * 1.15, T, 0.01), (1.20, 0.38, T * 1.1, T, 0.005), (1.40, 0.39, T, T, 0),
            (1.52, 0.37, T * 0.9, T * 0.9, 0), (1.58, 0.26, T * 0.8, T * 0.8, 0), (1.62, 0.15, T * 0.7, T * 0.7, 0), (1.70, 0.14, T * 0.7, T * 0.7, 0)]
    return Cookie(H=H, hip=hy, sh=sy, shx=0.36, arm=0.60, hand=0.07, hipx=0.20, stance=0.24, ank=0.14, T=T, w=0.38, nk=0.15, neck=1.62, secs=secs, e=2.6, hT=0.135,
                  hc=1.885, hr=0.325, hsq=0.97, ar=0.135, lr=0.17, flat=0.95, gr=0.08, arms=arms, lump=0.06, blend=0.3, F=dict(ex=0.34, ey=0.0, by=0.30, my=-0.45, mw=0.36))


def froth(c):
    """A wig of milk foam."""
    cl = Clay(); R, cy = c.hr, c.hc; rng = np.random.default_rng(7)
    cl.ell((0, cy + R * 0.45, -0.02), (R * 1.08, R * 0.72, 0.19), k=0.04)
    for i in range(46):
        a = rng.uniform(0, 2 * np.pi); e = rng.uniform(0.25, 1.4)
        d = A(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e) * 0.6)
        if d[2] > 0.1 and e < 0.75: continue
        cl.ball(A(0, cy + 0.03, -0.01) + d * R * 1.02, rng.uniform(0.05, 0.095), k=0.03)
    for s in (1, -1):
        for i in range(9):
            f = i / 8; cl.ball((s * R * (1.0 + 0.12 * math.sin(f * 7)) + rng.normal(0, 0.01), cy + R * 0.3 - f * R * 1.05, rng.uniform(-0.10, 0.05)), rng.uniform(0.05, 0.075) * (1 - f * 0.3), k=0.03)
    for i in range(12):
        cl.ball((rng.uniform(-0.8, 0.8) * R, cy + rng.uniform(-0.7, 0.3) * R, -0.14), rng.uniform(0.05, 0.08), k=0.03)
    cl.ell((0, cy - R * 0.15, 0.2), (R * 0.88, R * 0.82, 0.17), k=0.03, mode='sub')
    m = cl.mesh(0.012, tris=4000).largest(0.05); m.a['duv'] = fur_uv(m.v) * 1.5
    return m


FOAM = M('foam', '#f2f0ea', 0.5, [vary(0.04, 20), lambda t: (t.mix('#c8d0dc', sstep(0.3, -0.6, t.N[:, 1]) * 0.4), setattr(t, 'h', t.h + (1 - worley(t.P, 60, 2)[:, 0]) * 0.008))])


def make(arms, name):
    c = cookie(arms); b = c.b; m = c.mesh(9000 if arms else 7000, 240)
    lk = Look('mongo:base', c.sk, H, scale=S)
    m.a['duv'] = np.stack([m.v[:, 0] + m.v[:, 2] * 0.7, m.v[:, 1] + m.v[:, 2] * 0.5], 1) * 1.6
    extra = [crumb('#5a3010', '#c89050', 14, 0.8, 0.008, 11)]
    if not arms:
        extra.append(lambda t: t.mix('#c89858', sstep(0.36, 0.41, np.abs(t.x)) * sstep(0.2, 0.12, np.abs(t.y - 1.45)) * 0.8))
    lk.add(m, c.dough(extra, f=40, amt=1.2), name='body')
    c.decorate(lk, arms=arms, stitches=False, r=0.022); c.face(lk, 1.05)
    # seats on top of the shoulders, toward the front edge
    for s, n in ((1, 'shoulder_l'), (-1, 'shoulder_r')):
        x, z = s * 0.37, 0.08; t = b.clay.cast([[x, 1.75, z]], [[0, -1, 0]], 1)[0]
        c.sk.sock(n, 'upperchest', (x, (1.75 - t if t > 0 else 1.58) - 0.01, z))
    lk.meta.update(body=measure(b, faceSize=0.72, armDown=62), sss='#ff8040',
                   face=dict(rest=rest(smile=0.1), gain=gain(jawOpen=1.3, smile=1.2, frown=1.3, browDn=1.3, browIn=1.3, browUp=1.2)))
    return c, share_base(b if arms else None, lk, name, 1024, ssize=1024, ao=dict(r=0.2))


def build(looks):
    foam = None
    for arms, name in ((True, 'mongo'), (False, 'mongo_armless')):
        mine = [l for l in looks if (l != 'armless') == arms]
        if not mine: continue
        c, meta = make(arms, name)
        if foam is None and any(l != 'mongo' for l in mine):
            f = Look('mongo:f', c.sk, H, scale=S); f.add(froth(c), FOAM, 'head', name='foam'); foam = share_base(None, f, 'mongo_foam', 512, ssize=512)['parts']
        for l in mine:
            o = Look('mongo:' + l, c.sk, H, meta, scale=S)
            if l != 'mongo': o.meta['parts'] = meta['parts'] + foam
            if l == 'armless': o.meta['face'] = dict(meta['face'], rest=dict(rest(frown=0.5, browIn=0.8), blinkL=0.3, blinkR=0.3))
            if not PREVIEW: o.save()


if __name__ == '__main__':
    main({'mongo': build, 'foam': build, 'armless': build})
