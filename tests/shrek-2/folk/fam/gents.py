"""Named men: Kyle, Cedric, the young nobleman, Captain Hook, pirates and the Headless Horseman."""
from roles import *


def kyle(o):
    g = '#5a5c62'
    jacket(o, g, 'cloth', '#c8c8cc', 0.72, 0.06, lapel='#3e4046', trimc=SILVER, drop=0.3, flare=0.05, btn=SILVER, nb=4, x=0.045, cuffc='#3e4046', collar=0.04, tie_='#2a2a30')
    epaulettes(o, metal(SILVER, 0.35), None, 0.8)
    o.gloves(fabric('#dcdcd8', dens=0.6))
    trews(o, '#4a4c52', None, '#1c1c20', 0.85, ease=0.01)


def cedric(o):
    red, grey = '#6a2434', '#b4aa98'
    jerkin(o, red, None, grey, None, 'velvet', drop=0.30, sdrop=0.0, trimc='#b08a48', tw=0.014, cut=0.84, shape='v', cw=0.06, belt='#5a3e28', buckle_=BRASS, collar=True,
           extra=[vstripe('#b08a48', 0, 0.006, y1=o.Y(0.84)), emblem(o, '#b08a48', 0.09, 0.75, 0.025, 'shield')], puff=0.025, flare=0.04)
    trews(o, '#a89c88', None, '#4a3428', 0.55, cls='knit')


def cedric_cap(o):
    under(o, 0.08, 0.014)
    H, m = hat_cap(o.fp, 0.10, 1.3, 0.055, 10, 0.018, 0.012, 0.01)
    o.head(m, fabric('#6a2434', 'velvet', extra=[hatrow('#b08a48', 0.5, 2.3)]), name='cap')


def heir(o):
    tunic(o, '#2e6a5a', None, '#d8ccb0', None, drop=0.28, cls='velvet', trimc=GOLD, tw=0.016, front=GOLD, puff=0.04, belt=leather('#3a2a20'), buckle_=GOLD, cuffc=GOLD, collar='trim', pat=('#4a8a74', 0.08, 0.6, 0.2))
    trews(o, '#d8ccb0', None, '#4a3024', 0.6, breech='#2e6a5a', bslot=None, extra=[stripes(GOLD, 0.06, 0.2, 0, 0.8)])


def hook(o):
    plum = '#6a4a8a'
    top = jacket(o, plum, 'velvet', WHITE, 0.5, 0.08, lapel='#4a3068', trimc=GOLD, flare=0.06, btn=GOLD, nb=4, x=0.06, cuffc=GOLD, collar=0.05, tails=(o.knee - 0.05, 0.25, 0.7),
                 hextra=[lining('#c8a860')])
    jabot(o, top, fabric(WHITE, extra=[dots('#b8b0a8', 0.012, 0.3, 0.5)]))
    o.cuff(fabric(WHITE), 0.93, 0.07, 0.02, 0.012)
    trews(o, '#3a2e48', None, '#1e1a1e', 0.9, cuff=0.08)
    # left hand, right hook
    h = o.c.hand; o.add(h.copy(), o.c.handmat, name='hand')
    w = o.b['hand'] * A(-1, 1, 1)
    P = curve([w, w + A(-0.06, 0, 0), w + A(-0.13, 0, 0.01), w + A(-0.16, 0, 0.06), w + A(-0.12, 0, 0.10), w + A(-0.08, 0, 0.09)], 14)
    o.add(sweep(P, np.linspace(0.011, 0.002, 14), 6, capn=1), metal(SILVER, 0.2), 'hand_r', name='hook')
    o.add(lathe([(0.035, 0), (0.03, 0.04), (0.012, 0.05), (0.001, 0.05)], 10, c=w + A(0.01, 0, 0), rot=rotm(0, 0, 90)), metal(GOLD, 0.3), 'hand_r')


def hook_hat(o):
    hair(o, h_bob(o.fp, 0.2, 0.012, 0.016, wave=0.012, open_=70))
    tricorn(o, '#3a2848', GOLD, 0.11, 0.12, 0.08, '#e8e0f0')


def pirate(o):
    top = workshirt(o, '#cfc4ac', 'b', sleeve=0.8, drop=0.25, extra=[rows_('#7a2a2a', 0.06, 0.5, 2), dirt(0.2)], belt=None)
    o.vest(GB(o.c, '#4a3a30', 'a', 'leather', amt=0.5, extra=[dirt(0.3), studs(o, BRASS, 0.35, 0.75, 4, 0.07, both_=True)]), 0.2, opening=lambda t: 0.3 + 0.3 * t, gap=0.024)
    o.belt(FB('#8a2a2a', 'c'), 0.2, 0.08, 0.03, buckle_=None)
    o.belt(leather('#2e221a'), 0.17, 0.035, 0.042, tilt=0.03, buckle_=BRASS)
    trews(o, '#4a4440', None, '#2a201a', 0.85, cuff=0.07, ease=0.016)


def bandana(o):
    under(o, 0.12, 0.012)
    kerchief(o, '#8a2a2a', 'c', [dots('#e0d8c8', 0.03, 0.2, 0.8)])


def horseman(o):
    dk, red = '#24222a', '#7a1a20'
    jacket(o, dk, 'cloth', None, 0.95, 0.05, trimc=red, flare=0.06, btn=SILVER, nb=5, x=0.05, cuffc=red, collar=0, tails=(o.knee - 0.1, 0.3, 0.8), hextra=[lining(red)])
    o.belt(leather('#3a2a24'), 0.22, 0.05, 0.03, buckle_=SILVER)
    epaulettes(o, metal(SILVER, 0.4), fabric(red), 1.0)
    o.gloves(leather('#1a181c', 0.5, dens=0.6))
    trews(o, '#2e2c34', None, '#161418', 1.0, cuff=0.08)
    cloak(o, '#1e1c22', 1.15, red, clasp=SILVER, spread=1.5, gap=0.05)
    # tall empty collar around a dark hollow
    zc, rx, rz, y = o.neck_r(); n = 24; a = np.linspace(0.5, 2 * np.pi - 0.5, n); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    G = np.array([A(0, y + h, zc) + d * A(rx + r, 0, rz + r) + np.outer(h * 0.4 * -np.cos(a), A(0, 1, 0)) for h, r in ((0.13, 0.07), (0.06, 0.035), (-0.02, 0.03))])
    o.add(two_sided(G, False, 0.006, A(0, y, zc)), fabric(dk, extra=[lining(red), edge(red, 0.012)]), 'upperchest', name='collar')
    o.add(lathe([(rx + 0.03, -0.03), (rx + 0.02, 0.0), (0.001, -0.01)], 16, c=(0, y, zc), s=(1, 1, rz / rx)), M('cloth', '#08080a', 1.0), 'upperchest', name='hollow')


def traffic(o):
    """White gauntlets, belt and a signal band worn over a guard's plate."""
    b = o.b; w = fabric('#dcdad2', 'leather', rough=0.5)
    u, h = b['upperarm'], b['hand']; path = np.array([lerp(u, h, t) for t in (0.78, 0.9, 1.03)])
    G = limb_grid(b.clay, path, 12, 0.02, 0.12, up=(0, 1, 0), cap_r=0.07, rfun=lambda t, an, r: r + 0.03 * (1 - t) ** 1.3)
    cm = limb_mesh(G, 0.005, (True, False)); cm.meta['norebind'] = True; o.both(cm, w, 'forearm_l', name='gauntlet')
    o.belt(w, 0.27, 0.05, 0.056, buckle_=GOLD)
    # signal band around the chest
    G = plate_grid(o.c, o.Y(0.66), o.Y(0.50), 0.045, 28, 3, 0.014, belly=0.018, smooth=1.8)
    m = cloth(G, True, 0.006, (True, True)); b.bind(m, 6); o.sk.mixw(m, 'chest', np.full(len(m.v), 0.3))
    o.add(m, fabric('#c86a1a', extra=[hband('#e8e4d8', o.Y(0.58), 0.012)]), name='band')


c = man().pack('gents', 1024)
c.part('traffic', traffic)
c.head('kyle', D(FACES_M['square'], dict(chinz=0.016, cleft=1.0, nz=0.026)), brows=dict(w=0.0045, arch=0.004), extra=lambda fp, o: moustache(fp, 1.2, 0.004, 0.004, point=0.2))
c.head('cedric', D(FACES_M['round'], dict(nz=0.026, ntip=0.013, chinw=0.4)), ears=1.15, ear_out=26, brows=dict(arch=0.006), skin=dict(blushA=0.45))
c.head('heir', D(FACES_M['plain'], dict(jaw=0.96, chinw=0.55, cleft=0.8, nz=0.025)), brows=dict(w=0.0042))
c.part('chauffeur', kyle); c.wear('slick', lambda o: hair(o, h_slick(o.fp, 0.014, 0.025)))
c.part('livery', cedric); c.wear('cap', cedric_cap)
c.part('finery', heir); c.part('undies', lambda o: longjohns(o, '#d0c4ac', '#b0a48c'))

c.pack('rogues', 1024)
c.head('hook', D(FACES_M['sharp'], dict(nz=0.038, nbump=0.007, nup=-0.004, chinz=0.016, chin=-0.132)), brows=dict(w=0.0045, arch=0.007, tilt=0.004),
       extra=lambda fp, o: (moustache(fp, 1.8, 0.0055, 0.004, curl_=0.025, point=0.1), goatee(fp, 0.008, 0.035, 0.45, stache=False)))
c.head('salt', D(FACES_M['brute'], dict(nz=0.028, ntip=0.016, bags=0.8)), age=0.6, brows=dict(w=0.005), extra=lambda fp, o: (eyepatch(fp, 1), beard(fp, 0.014, 0.05, 1.05, cheek=0.7, point=0.4), fp.add(earrings(fp, 0.012, 0.006), metal(GOLD, 0.3))))
c.head('salt2', D(FACES_M['long'], dict(ntip=0.014, nbump=0.006)), skin=dict(stubble=True, stubbleA=0.3), extra=lambda fp, o: (eyepatch(fp, -1), moustache(fp, 1.4, 0.006, 0.02, point=0.3)))
c.part('captain', hook); c.wear('tricorn', hook_hat)
c.part('pirate', pirate); c.wear('bandana', bandana)
c.wear('tricorn2', lambda o: (under(o, 0.12, 0.012), tricorn(o, '#3a2c24', '#a08050', 0.09, 0.09, 0.06)))
c.part('horseman', horseman)
c.emit()
