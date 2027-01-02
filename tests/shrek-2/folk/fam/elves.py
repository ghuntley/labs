"""The potion factory's workforce: elves in hazmat suits, elves in overalls and Jerome the clerk."""
from roles import *

SUIT, BLUE, DENIM, PLUM = '#d6d2c6', '#2c4a8a', '#4e5e7c', '#5a3a4e'


def hazmat(o):
    k = o.k
    crinkle = folds(0.004, 70, (0.4, 1, 0.3), 4, 2, 0.07)
    ex = [crinkle, seam(o, '#6a6a70', 0.5), emblem(o, '#2a2a30', 0, 0.62, 0.07, 'hazard'), emblem(o, '#2a2a30', 0, 0.62, 0.08, 'hazard', back=True), cuffband(o, BLUE, 0.82)]
    m = garb(o.c, SUIT, 'cloth', amt=1.5, extra=ex, rough=0.55)
    o.top(m, 0.0, neck=o.high(0.0), sleeves=o.sleeve(0.98, 0.03, puff=0.012), gap=0.03, hang=0.8)
    o.legs(fabric(SUIT, rough=0.55, extra=[crinkle, folds(0.005, 60, (0, 1, 0.3), 3, 3, 0.1)]), to=0.85, gap=0.015, ease=0.03)
    o.boots(top=0.6, mat=M('gloss', BLUE, 0.35, [vary(0.06, 10), sole('#1a2030')]), point=0.0, gap=0.03 * k)
    o.gloves(M('gloss', BLUE, 0.35, dens=0.6)); o.cuff(M('gloss', BLUE, 0.35), 0.84, 0.16, 0.04, 0.0)
    o.belt(fabric('#8a8a90'), 0.25, 0.05, 0.045, buckle_=None)
    # air tank on the back
    p = o.b.front(0, o.Y(0.6), 0.09 * k, back=True)
    o.add(lathe([(0.001, -0.16 * k), (0.06 * k, -0.14 * k), (0.065 * k, 0.12 * k), (0.03 * k, 0.17 * k), (0.001, 0.18 * k)], 10, c=p), metal('#a8acb4', 0.35), 'upperchest', name='tank')
    return dict(body=dict(armDown=min(o.c.down, 68)))


def hazmat_hood(o):
    fp = o.fp; zc = fp.I['zc']
    G, cl = helm_shell(fp, 0.04, -0.16, 24, 10, open_=40, brow=-0.17, flare=0.05, fwd=0.02)
    o.head(shell(G, True, 0.006, (False, True), A(0, 0, zc)), fabric(SUIT, rough=0.55, extra=[folds(0.003, 90, (0.4, 1, 0.3), 3, 2, 0.08)]), name='hood')
    # face window
    az = np.linspace(-48, 48, 13); a = np.radians(az); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); W = []
    for t in np.linspace(0, 1, 5):
        y = lerp(0.045, -0.045, t) - 0.01 * (az / 48) ** 2 * (1 - 2 * t)
        q = np.stack([0 * a, y, np.full(len(a), zc)], 1); W.append(q + d * (np.maximum(cl.cast(q, d, 0.5, mode=2), 0.05) + 0.006)[:, None])
    W = np.array(W)
    o.head(shell(W, False, 0.006, (True, True), A(0, 0, zc)), M('gloss', '#3e6a4a', 0.12, [lambda t: t.mix('#8ab890', sstep(0.0, 0.04, t['lp'][:, 1]) * 0.4)], dens=1.2), name='window')
    rim = np.vstack([W[0], W[1:, -1], W[-1, -2::-1], W[-2:0:-1, 0]])
    o.head(sweep(rim, 0.008, 4, closed=True), M('gloss', '#3a3a40', 0.5))
    # filter
    p = cl.hit(np.array([[0, -0.09, zc]]), np.array([[0, 0, 1.0]]), 0.5, mode=2)[0]
    o.head(lathe([(0.03, -0.01), (0.032, 0.03), (0.026, 0.035), (0.001, 0.035)], 12, c=p, rot=rotm(100, 0, 0)), M('gloss', '#4a4a52', 0.4, [dots('#1a1a1e', 0.01, 0.3)]))


def worker(o):
    top = o.top(GB(o.c, DENIM, 'a', amt=1.2, extra=[seam(o, '#2a3040', 0.5), pocket(o, '#34405a', 0.08, 0.7, 0.04, 0.04, 3, 0.7), cuffband(o, '#3a4660', 0.88), *bib(o, '#6a5040', 0.85)]), 0.15, neck=o.high(0.02), sleeves=o.sleeve(0.96, 0.016), gap=0.012, hang=0.5)
    o.collar(FB('#3e4a64', 'a'), 0.035, 0.02, opening=0.4, fold=0.5)
    bibapron(o, '#6a5040', o.knee, 1.0, [stains('#3a2a20', 0.4, 10, 0.3), stains('#7a4a8a', 0.3, 14, 0.15, 5)], 'leather', gap=0.03)
    o.legs(hose(DENIM, 'a'), to=0.85, ease=0.014, thick=0.005)
    o.boots('#3a2e2a', 0.5)


def worker_cap(o):
    under(o, 0.04, 0.01)
    H, m = hat_cap(o.fp, 0.07, 1.08, 0.055, 12, 0.016, 0.02)
    o.head(m, FB('#46546e', 'a', 'felt', extra=[hatrow('#2e3648', 0.5, 2.3, 3)]), name='cap')


def clerk(o):
    top = jacket(o, PLUM, 'velvet', '#cfc6b4', 0.6, 0.07, lapel='#3a2636', trimc='#b89a58', drop=0.32, flare=0.06, btn=GOLD, nb=3, cuffc='#3a2636', collar=0.05, tie_='#8a2a3a')
    trews(o, '#3a3440', None, '#2a2226', 0.2, cls='knit', point=0.6)


def clerk_cap(o):
    under(o, 0.05, 0.01)
    conehat(o, PLUM, 'velvet', '#b89a58', h=0.16, bend=0.08, side=0.03, r1=0.08, floppy=0.9)


ELF = dict(chin=-0.108, jaw=0.84, chinw=0.36, taper=0.7, chinz=0.008, cheek=1.3, hollow=0.5, bone=1.3, brow=1.0, ny=-0.042, nz=0.032, nw=0.015, ntip=0.0095, nbridge=0.008, nroot=0.007, nup=0.002, nbump=0.003,
           my=-0.068, mw=0.028, er=0.018, eye=dict(up=21, lo=17, tilt=7), fold=0.5)
EARS = dict(ears=1.25, point=1.6, ear_out=28, ear_tilt=-28)

c = small().pack('elves', 1024)
c.common()
c.head('elf1', ELF, brows=dict(w=0.0036, arch=0.005, tilt=0.003), extra=lambda fp, o: goatee(fp, 0.007, 0.025, 0.45, stache=False), **EARS)
c.head('elf2', D(ELF, dict(jaw=0.92, chinw=0.44, ntip=0.012, nw=0.018, nz=0.028, cheek=1.8)), brows=dict(w=0.004), extra=lambda fp, o: moustache(fp, 1.3, 0.005, 0.012, point=0.2), **EARS)
c.head('elf3', D(ELF, dict(chin=-0.114, nz=0.038, nbump=0.005, hollow=1.0, bags=0.8)), age=0.7, brows=dict(w=0.0045, th=0.0025), **EARS)
c.head('jerome', D(ELF, dict(chin=-0.112, nz=0.036, ntip=0.011, nw=0.016, bags=0.6, eye=dict(up=19, lo=17, tilt=-2))), brows=dict(w=0.0032, arch=0.006),
       extra=lambda fp, o: (glasses(fp, o, '#6a5030', 0.021, 0.019, 0.0022, cls='metal'), moustache(fp, 1.1, 0.0035, 0.004, point=0.2)), **EARS)
c.part('hazmat', hazmat); c.wear('hood', hazmat_hood)
c.part('worker', worker); c.wear('cap', worker_cap)
c.part('clerk', clerk); c.wear('clerkcap', clerk_cap)
c.emit()
