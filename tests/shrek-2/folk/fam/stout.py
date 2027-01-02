"""Broad folk: Doris, the Muffin Man, the chef, the henchmen, the nobleman and the cyclops doorman."""
from roles import *

FLOUR = lambda: stains('#f0ece4', 0.6, 9, 0.35, 7)


def doris(o):
    wine, cream = '#6e2a44', '#d8ccb4'
    ex = [vee(o, cream, 0.78, 0.12), vee_edge(o, '#c8a860', 0.78, 0.12, 0.008), vstripe('#3a1424', 0, 0.02, y1=o.Y(0.78)),
          where(lambda t: (np.abs(t.x) < 0.02) * (t.z > 0) * (t.y < o.Y(0.78)) * (np.abs(((t.y + np.abs(t.x)) / 0.035) % 1 - 0.5) < 0.12) * 1.0, '#d8c8a0')]
    o.top(garb(o.c, wine, 'velvet', amt=0.8, extra=ex, pat=('#8a3a58', 0.09, 0.6)), 0.2, neck=o.high(0.04), sleeves=o.sleeve(0.95, 0.008, puff=0.02), gap=0.012, hang=0.6)
    o.cuff(fabric(cream), 0.88, 0.1, 0.02, 0.01)
    o.skirt(drape_mat(wine, 'velvet', extra=[edge('#c8a860', 0.03, 'hem', at=0.04)], pat=('#8a3a58', 0.09, 0.6)), 0.26, 0.06, 0.16, 10, 0.025, gap=0.02, bell=1.3)
    bibapron(o, '#cfc4ae', o.knee - 0.15, 0.9, [stains('#8a6a50', 0.3, 8, 0.25)], over=True)
    o.necklace(0.05, GOLD, '#c02040', r=0.006, pearls=True, size=0.014, gap=0.02)
    o.under()


def doris_hair(o):
    hair(o, h_updo(o.fp, 0.10, (0.09, 0.085, 0.095), -0.03, -14))
    P, up = head_ring(o.fp, 0.07, 16, 0.03, 24)
    o.head(sweep(P, 0.008, 5, closed=True), fabric('#8a2a4a', 'velvet'))


def baker(o):
    shirt = '#dcdad4'
    o.top(garb(o.c, shirt, amt=1.2, extra=[seam(o, '#8a8a90', 0.5), studs(o, '#8a8478', 0.3, 0.85, 4, 0.07, 0.012, 0, True), emblem(o, '#8a3a2a', 0.12, 0.75, 0.03, 'ring'), FLOUR()]), 0.15,
          neck=o.high(0.02), sleeves=o.sleeve(0.6, 0.016), gap=0.012, hang=0.6)
    o.bare_arms(0.52); o.cuff(fabric(shirt), 0.55, 0.08, 0.024, 0.004)
    o.hem(drape_mat(shirt), 0.2, 0.25, 0.05, gap=0.016)
    bibapron(o, '#e4e0d6', o.knee - 0.12, 1.15, [FLOUR(), stains('#a88a60', 0.25, 8, 0.2)], gap=0.04)
    neckerchief(o, '#8a2a24')
    trews(o, '#6a6a70', None, '#3a302a', 0.2, ease=0.014, extra=[plaid('#3a3a40', None, 0.05, 0.6)])


def chef(o):
    o.top(garb(o.c, '#c8b088', amt=1.2, extra=[*bib(o, '#a88a60', 0.85), dirt(0.25)]), 0.15, neck=o.high(0.02), sleeves=o.sleeve(0.7, 0.016), gap=0.012, hang=0.6)
    o.bare_arms(0.62)
    o.hem(drape_mat('#c8b088'), 0.2, 0.3, 0.05, gap=0.016)
    bibapron(o, '#a88a60', o.knee - 0.15, 1.2, [dirt(0.35, '#6a4a2a'), stains('#7a2a20', 0.3, 10, 0.15, 3)], gap=0.04)
    trews(o, '#5a4a3a', None, '#3a2a20', 0.4, ease=0.014)


def henchman(o):
    mag = '#8a2a6a'
    jacket(o, mag, 'velvet', '#d8c8d0', 0.6, 0.08, lapel='#5a1a48', trimc='#c8a0b8', drop=0.26, flare=0.05, btn=SILVER, nb=3, x=0.05, cuffc='#c8a0b8', collar=0.04, tie_='#3a1030', ease=0.014, gap=0.014, hang=0.6)
    trews(o, '#6a2054', None, '#1e1a20', 0.15, ease=0.016, cls='velvet')


def lord(o):
    tunic(o, '#8a1e24', None, '#c8963a', None, drop=0.34, cls='velvet', trimc=GOLD, tw=0.018, front=GOLD, puff=0.05, belt=leather('#3a2418'), buckle_=GOLD, cuffc=GOLD, collar='trim', gap=0.012, hang=0.6, ease=0.014,
          pat=('#a83a34', 0.09, 0.6, 0.2), flare=0.06)
    o.necklace(0.14, GOLD, '#2060a0', r=0.008, gap=0.03, size=0.018)
    trews(o, '#c8b898', None, '#4a2e20', 0.4, breech='#8a1e24', bslot=None, puff=0.04, extra=[stripes(GOLD, 0.07, 0.2, 0, 0.8)])


def lord_hair(o):
    hair(o, h_bob(o.fp, 0.08, 0.02, 0.02, flip=0.015, wave=0.006))


def doorman(o):
    workshirt(o, '#5e5444', sleeve=0.5, drop=0.32, extra=[dirt(0.35), vee(o, '#3a3228', 0.6, 0.1)], belt='#2e241c', ease=0.016, hem=rag(0.04, 9))
    o.vest(leather('#3e3026', 0.6), 0.25, opening=lambda t: 0.5 + 0.25 * t, gap=0.028)
    o.cuff(leather('#2e241c'), 0.8, 0.15, 0.01)
    o.hands(); o.add(o.c.yoke(o.c.yoke_at, rows=6), o.c.skinmat, name='yoke')
    trews(o, '#3e3a34', None, '#2a221c', 0.6, ease=0.016)


# ---- the cyclops: one great eye set over a face whose own eyes are smoothed away
CYC = '#a89a88'


def cyclops_eye(fp, o):
    r = 0.032; z = fp.I['F'](0, 0.03); c = A(0, 0.012, z - r * 0.5)
    n = 24; a = np.linspace(0, 2 * np.pi, n, endpoint=False); ca, sa = np.cos(a), np.sin(a)
    # lids: a ring hugging the eyeball that spreads out over the old sockets
    def lid(open_):
        x = ca * 1.05; y = sa * np.where(sa > 0, 0.72, 0.62) * open_
        return np.stack([np.sin(x), np.sin(y), np.cos(x) * np.cos(y)], 1)
    def rings(open_):
        d = norm(lid(open_)); G = [c + d * r * 1.0, c + d * r * 1.12]
        mid = norm(d + np.stack([ca * 0.5, sa * 0.5, 0 * a], 1)); G.append(c + mid * r * 1.2)
        ox, oy = ca * 0.07, c[1] + sa * np.where(sa > 0, 0.052, 0.04)
        out = np.stack([ox, oy, [fp.I['F'](x, y) for x, y in zip(ox, oy)]], 1)
        G.append(lerp(G[2], out, 0.55) + A(0, 0, 0.006)); G.append(out - A(0, 0, 0.004))
        return np.array(G)
    G0, G1 = rings(1.0), rings(0.08)
    m = grid(G0, close_u=True); m1 = grid(G1, close_u=True)
    if m.n[:, 2].mean() < 0: m.flip()
    m.a['t'] = m.a['g'][:, 1]
    fp.add(m, M('skin', CYC, 0.5, [vary(0.03, 10, rgb(CYC) * A(1.0, 0.93, 0.92), 0.25), lambda t: t.mix(rgb(CYC) * 0.55, sstep(0.35, 0.0, t['t']) * 0.6)], p1=0.12, dens=1.2), {'blinkL': m1.v - m.v, 'squintL': (m1.v - m.v) * 0.3})
    # heavy single brow
    x = np.linspace(-0.05, 0.05, 11); yy = c[1] + 0.033 + 0.006 * np.cos(x / 0.05 * 1.5)
    t_, i_, _ = m.bvh().cast(np.stack([x, yy, np.full(11, 0.5)], 1), np.tile([0, 0, -1.], (11, 1)), 1.0)
    P = smooth_path(np.stack([x, yy, np.where(i_ >= 0, 0.5 - t_, c[2]) + 0.002], 1), 2)
    w = 0.008 * (1 - 0.6 * np.abs(x / 0.055) ** 2)
    b = sweep(P, np.stack([w, w * 0.7], 1), 6, up=(0, 0, 1), capn=1)
    up = np.tile(A(0, 0.01, 0), (len(b.v), 1)); dn = np.stack([0 * b.v[:, 0], -0.01 * (1 - np.abs(b.v[:, 0]) / 0.06), 0.003 + 0 * b.v[:, 0]], 1)
    fp.add(b, M('brow', '#3a3028', 0.7), {'browUpL': up, 'browDnL': dn, 'browInL': -dn})
    fp.sk.set('eye_l', fp.W(c), sym=False); fp.sk.set('eye_r', fp.W(c), sym=False)
    return dict(r=round(r * fp.k, 5), q=[0, 0, 0, 1], one=True, size=0.5, lidTop=0.6, lidBot=0.6, range=0.6)


def smooth_eyes(fp):
    def f(t, Q, L):
        m = sstep(0.035, 0.02, np.abs(L[:, 1])) * sstep(0.0, 0.03, L[:, 2]); t.col = lerp(t.col, np.tile(rgb(CYC), (t.n, 1)), m[:, None])
    return f


c = stout().pack('stout', 1024)
c.common()
c.head('doris', dict(jaw=1.04, chinw=0.55, cheek=1.8, ntip=0.016, nw=0.024, dchin=0.7, brow=1.2, mouth=dict(lip_u=0.009, lip_l=0.012, full_u=0.005, full_l=0.006)), fem=True, lash=0.6,
       skin=dict(lip='#a82848', lipA=0.95, lid='#5a6ab0', lidA=0.75, blushA=0.7), brows=dict(w=0.003, arch=0.008), extra=lambda fp, o: fp.add(earrings(fp, 0.02, 0.008), metal(GOLD, 0.3)))
c.head('baker', dict(cheek=2.0, ntip=0.018, nw=0.026, nup=0.004, jaw=1.0), skin=dict(blushA=0.6, noseA=0.9), brows=dict(w=0.005, arch=0.006), extra=lambda fp, o: moustache(fp, 1.4, 0.008, 0.004, curl_=0.012, fat=1.3))
c.head('chef', dict(jaw=1.1, chinw=0.62, nz=0.03, ntip=0.017, brow=1.8), skin=dict(blushA=0.5, stubble=True, stubbleA=0.2), brows=dict(w=0.006, tilt=0.003), extra=lambda fp, o: moustache(fp, 1.5, 0.009, 0.014, fat=1.5, point=0.5))
c.part('barmaid', doris); c.wear('updo', doris_hair)
c.part('bakercoat', baker); c.wear('toque', lambda o: (under(o, 0.04), toque(o, '#e0ded8', 0.26, 1.25)))
c.part('chefcoat', chef); c.wear('toque2', lambda o: (under(o, 0.04), toque(o, '#d0c8b4', 0.14, 1.45)))

c.pack('stout2', 1024)
c.head('thug1', dict(jaw=1.12, chinw=0.68, jsq=3.0, brow=2.2, dchin=0.2, jowl=0.4, eye=dict(up=18, lo=16)), brows=dict(w=0.006), extra=lambda fp, o: glasses(fp, o, '#141416', 0.024, 0.017, 0.003, lens='#101014'))
c.head('thug2', dict(jaw=1.1, chinw=0.64, ntip=0.018, nw=0.028, brow=2.0, cleft=0.8), line=None, brows=dict(w=0.006), extra=lambda fp, o: (glasses(fp, o, '#141416', 0.024, 0.017, 0.003, lens='#101014'), goatee(fp, 0.01, 0.015, 0.8)))
c.head('lord', dict(cheek=2.0, dchin=1.2, jowl=1.3, ntip=0.016, bags=0.8), age=0.7, skin=dict(blushA=0.6), brows=dict(w=0.005, arch=0.006), extra=lambda fp, o: moustache(fp, 1.4, 0.007, 0.002, curl_=0.016, fat=1.2, point=0.2))
c.part('suit', henchman); c.wear('crop', lambda o: hair(o, h_crop(o.fp, 0.008, 0.0, n=20)))
c.part('finery', lord); c.part('undies', lambda o: longjohns(o, '#c86a5a', '#a85a4c', [dots('#e8d8c8', 0.06, 0.2, 0.8, coord=body_uv(o.c))])); c.wear('quiff', lord_hair)


def cyc_head():
    if not c.want('cyclops'): return
    E = {}
    def extra(fp, o): E.update(cyclops_eye(fp, o))
    c.head('cyclops', dict(jaw=1.12, chinw=0.66, brow=0.0, er=0.012, socket=0.3, nroot=-0.01, ny=-0.05, nz=0.022, nw=0.028, ntip=0.017, my=-0.082, mw=0.04, chin=-0.13, jowl=0.5, dchin=0.2),
           col=CYC, dyed=False, hair='#3a3028', line=None, ears=1.1, ear_out=30, brows=dict(w=0.0005, col=CYC), skin=dict(socketA=0.0, linerA=0.0, lidA=0.0, browA=0.0), post=[smooth_eyes], extra=extra)
    # eyes were filled in while building; patch the manifest entry
    for name, out, snap, meta in c.packs[c.cur]['parts']:
        if name == 'cyclops': meta['eyes'].update(E)


cyc_head()
c.skinmat, c.handmat = c.skin_mats(CYC, False)
c.part('doorman', doorman)
c.emit()
