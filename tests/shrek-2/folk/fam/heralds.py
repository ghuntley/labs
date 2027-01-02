"""Royal heralds, trumpeters and the angry mob."""
from roles import *

MAROON, OCHRE, CREAMY = '#7a2a22', '#b07a34', '#d4c8b0'


def livery(o, rich=False):
    """Parti-coloured tabard of the royal messengers."""
    ex = [half(OCHRE), quilt(0.05, 0.4, body_uv(o.c))]
    if rich: ex.append(emblem(o, GOLD, 0.08, 0.72, 0.035, 'shield', metal_=0.5))
    jerkin(o, MAROON, None, CREAMY, None, 'velvet', drop=0.36, sdrop=0.0, trimc='#c8a050', tw=0.012, cut=0.86, shape='v', cw=0.06, belt='#4a2e20', buckle_=BRASS, collar=False,
           extra=ex, hextra=[], puff=0.04, flare=0.05, neck=o.high(0.02))
    if rich:
        cloak(o, '#5a1c1c', 0.75, '#b07a34', GOLD, 'velvet', spread=1.2)
        o.necklace(0.14, GOLD, '#a01828', r=0.007, gap=0.035)
    trews(o, '#cfc4ae', None, '#5a3a26', 0.75, cls='knit', cuff=0.05)


def announcer(o):
    blue, gold = '#2c3e7a', '#d0a848'
    tunic(o, blue, None, '#c8bca4', None, drop=0.34, cls='velvet', trimc=gold, tw=0.016, puff=0.04, belt=metal(gold, 0.35), buckle_=None, cuffc=gold, collar='trim',
                extra=[emblem(o, gold, -0.07, 0.78, 0.04, 'shield', metal_=0.5), sash(o, '#8a1e2c', 0.035)], hextra=[motif(gold, 0.12, 0.8, 0.4)], pat=('#3c508e', 0.08, 0.5, 0.2))
    trews(o, '#d4ccb8', None, '#2a2630', 0.5, cls='knit')


def herald_cap(o, col=MAROON, plume=None, size=1.6):
    under(o, 0.09, 0.014)
    H, m = hat_beret(o.fp, size, 0.085, pleats=7)
    o.head(m, fabric(col, 'velvet', extra=[hatrow(OCHRE, 0.5, 2.3), lambda t: t.mul(1 - 0.18 * (np.sin(t['ang'] * 7) < -0.6))]), name='cap')
    if plume: o.head(feather(H.W([(0.1, 0.03, 0.03), (0.16, 0.12, -0.02), (0.17, 0.2, -0.14), (0.14, 0.2, -0.26)]), 0.03, up=(1, 0.3, 0)), plume_mat(plume))


def mob(o):
    workshirt(o, '#6e6a48', 'a', sleeve=0.72, drop=0.36, extra=[dirt(0.35), pocket(o, '#4a3e2a', 0.08, 0.5, 0.035, 0.035, 0, 0.8)], belt='#8a7450', hem=rag(0.04))
    neckerchief(o, FB('#5a4a36', 'b'))
    trews(o, '#5a4e3e', 'c', '#3e3026', 0.55, ease=0.01, extra=[grime(0.2, 0.6, '#3a3024', 0.5)])


def mob2(o):
    jerkin(o, '#5e4a34', 'b', '#8a8268', 'a', 'leather', drop=0.2, sdrop=0.32, cut=0.8, cw=0.07, belt='#3a2c20', buckle_=IRON, sleeve=0.8, ease=0.014, collar=False, neck=o.neck(0.04),
           extra=[dirt(0.3)], sextra=[dirt(0.35)])
    pouch(o, leather('#5a4030'))
    trews(o, '#5a4e3e', 'c', '#3e3026', 0.6, ease=0.01, extra=[grime(0.2, 0.6, '#3a3024', 0.5)])


def cowl(o):
    hooded(o, '#5a4a36', None, 'felt', 'b', vol=0.03, peak=0.03, open_=(0.08, 0.11), drop=0.08, fwd=0.02)


def straw(o):
    under(o, 0.06)
    brimhat(o, '#b89a58', 'straw', '#6a4a2a', h=0.09, brim=0.11, top=0.8, droop=0.02, extra=[rows_('#8a7040', 0.012, 0.4, amt=0.5)])


c = man().pack('heralds', 1024)
c.head('herald', D(FACES_M['long'], dict(chinz=0.014, nz=0.036, nbump=0.006)), brows=dict(w=0.004, arch=0.006, tilt=0.002), extra=lambda fp, o: moustache(fp, 1.35, 0.005, 0.002, curl_=0.014, point=0.12))
c.head('announcer', D(FACES_M['sharp'], dict(jowl=0.5, bags=0.6)), age=0.6, brows=dict(w=0.004, arch=0.006), extra=lambda fp, o: (goatee(fp, 0.008, 0.03, 0.55, stache=False), moustache(fp, 1.4, 0.005, 0.0, curl_=0.016, point=0.12)))
c.head('lout', D(FACES_M['brute'], dict(ntip=0.017, nw=0.026, nz=0.028)), skin=dict(stubble=True, stubbleA=0.2, noseA=0.8), brows=dict(w=0.0055, tilt=0.003))
c.head('yokel', D(FACES_M['old'], dict(nz=0.036, ntip=0.016)), age=0.9, ears=1.25, ear_out=30, brows=dict(w=0.005, th=0.003), extra=lambda fp, o: beard(fp, 0.012, 0.05, 1.05, cheek=0.7, point=0.4))
c.part('livery', livery); c.part('rich', lambda o: livery(o, True)); c.part('announce', announcer)
c.part('mob', mob); c.part('mob2', mob2)
c.wear('cap', herald_cap); c.wear('plumed', lambda o: herald_cap(o, MAROON, '#e0d0a0', 1.75)); c.wear('bluecap', lambda o: herald_cap(o, '#2c3e7a', '#e8e4dc', 1.7))
c.wear('cowl', cowl); c.wear('straw', straw)
c.emit()
