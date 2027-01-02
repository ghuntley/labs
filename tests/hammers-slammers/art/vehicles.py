"""Vehicles and emplacements, modelled in Blender.
blender -b --factory-startup -P vehicles.py [-- name ...]"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from mathutils import Vector

PI = math.pi
OUT, RIGS = [], {}
ONLY = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

def paint(m, v=1.0): g = int(200 * v); return m.mat('#%02x%02x%02x' % (g, g, g), PAINT)
def dark(m): return m.mat('#26282a', PLAIN)
def steel(m): return m.mat('#6d7074', METAL)
def gun(m): return m.mat('#55585c', METAL)
def rubber(m): return m.mat('#1b1b1c', PLAIN)
def glass(m): return m.mat('#1c2a33', GLASS)
def glow(m, c='#7fe8ff'): return m.mat(c, GLOW)
def canvas(m, c='#6b6448'): return m.mat(c, CLOTH)
def accent(m): return m.mat('#c8c8c8', ACCENT)
def skirt(m, v=1.0): g = int(150 * v); return m.mat('#%02x%02x%02x' % (g, g, g), SKIRT)

def plan(w, l, cf, cr=None, wf=None, wr=None):
    """Chamfered plan outline, half width w, half length l, front at -z."""
    cr = cf if cr is None else cr; wf = w - cf if wf is None else wf; wr = w - cr if wr is None else wr
    return [(-wf, -l), (wf, -l), (w, -l + cf), (w, l - cr), (wr, l), (-wr, l), (-w, l - cr), (-w, -l + cf)]

def rplan(w, l, r, n=4, nose=1.0):
    pts = []
    for cx, cz, a0 in ((w - r, -l + r, -PI / 2), (w - r, l - r, 0), (-w + r, l - r, PI / 2), (-w + r, -l + r, PI)):
        for i in range(n + 1):
            a = a0 + PI / 2 * i / n; x, z = cx + math.cos(a) * r, cz + math.sin(a) * r
            pts.append((x * (nose if z < 0 else 1), z))
    return pts

def along(outline, step):
    """Yield (x, z, angle, length) segments around an outline."""
    n = len(outline)
    for i in range(n):
        (x0, z0), (x1, z1) = outline[i], outline[(i + 1) % n]
        L = math.hypot(x1 - x0, z1 - z0); k = max(1, round(L / step))
        for j in range(k):
            t = (j + .5) / k
            yield x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, math.atan2(x1 - x0, z1 - z0), L / k

def fan(m, x, y, z, r, tilt=0, side=1, n=14):
    """Ducted lift fan facing up, tilted outward."""
    m.push(x, y, z, rz=-side * tilt)
    paint(m, .8); m.lathe([(r * 1.12, -.25), (r * 1.14, .02), (r * 1.06, .1), (r, .08), (r * .98, -.1)], n, cap=False)
    dark(m); m.cyl(0, -.06, 0, r, .04, n)
    steel(m)
    for i in range(7):
        m.push(ry=i * 2 * PI / 7); m.push(r * .5, 0, 0, rx=.5); m.box(0, 0, 0, r * .85, .02, r * .28); m.pop(); m.pop()
    m.ball(0, 0, 0, r * .22, 8, (1, .6, 1))
    gun(m)
    for i in (-1, 0, 1): m.box(i * r * .45, .09, 0, .04, .03, r * (1.9 if i == 0 else 1.7))
    m.pop()

def skirts(m, outline, y0, y1, flare, step=1.1):
    """Segmented plenum skirt plates."""
    inner = [(x * .97, z * .97) for x, z in outline]
    rubber(m); m.stack_y(inner, [(y0 + .05, 1 + flare * .9, 1 + flare * .5), (y1, 1, 1)])
    k = 0
    for x, z, a, L in along(outline, step):
        nx, nz = math.cos(a), -math.sin(a)
        if nx * x + nz * z < 0: nx, nz = -nx, -nz
        h = y1 - y0; out = flare * 4
        m.push(x, (y0 + y1) / 2, z, ry=math.atan2(nx, nz))
        m.push(0, 0, out / 2, rx=-math.atan2(out, h))
        skirt(m, .9 + .1 * ((k * 7) % 3) / 2); m.box(0, 0, 0, L * .95, h * 1.02, .09, bev=.025)
        m.pop(); m.pop(); k += 1

def ads(m, outline, y):
    gun(m)
    for x, z, a, L in along(outline, 1.6):
        m.push(x, y, z, ry=a); m.box(0, 0, 0, .16, .16, L * .9); m.pop()

def tribarrel(m, L=1.6, r=.07, shield=True):
    """At origin, pointing -z."""
    gun(m); m.box(0, 0, .1, r * 5, r * 4.5, L * .4, bev=r * .5)
    steel(m)
    for i in range(3):
        a = i * 2 * PI / 3; m.cyl(math.cos(a) * r * 1.25, math.sin(a) * r * 1.25, -L * .55, r * .8, L * .9, 6, 'z')
    gun(m)
    for t in (.35, .7, .95): m.cyl(0, 0, -L * t, r * 2.5, r * .9, 8, 'z')
    if shield:
        paint(m, .9); m.prism([(-r * 7, -r * 4), (r * 7, -r * 4), (r * 6, r * 5), (r * 2, r * 6), (-r * 2, r * 6), (-r * 6, r * 5)], r * .8, 'z', (0, 0, -L * .18))

def powergun(m, L, r, jacket=True, glowc='#7fe8ff'):
    """Main gun from origin toward -z."""
    paint(m, .95); m.box(0, 0, -L * .06, r * 3.6, r * 2.8, L * .22, bev=r * .4, seg=2)
    gun(m); m.lathe([(r * 1.25, 0), (r * 1.2, -L * .3), (r, -L * .34), (r * .92, -L * .9), (r * 1.12, -L * .92), (r * 1.12, -L), (r * .7, -L), (r * .7, -L * .9)], 14, axis='z')
    if jacket:
        paint(m, .85)
        for i in range(4): m.cyl(0, 0, -L * (.2 + i * .13), r * 1.38, L * .07, 14, 'z', bev=r * .12)
        steel(m)
        for s in (-1, 1): m.rod((s * r * 1.35, r * .5, -L * .1), (s * r * 1.1, r * .4, -L * .82), r * .22, 6)
        for i in range(3): m.cyl(0, 0, -L * (.78 + i * .04), r * 1.08, L * .015, 12, 'z')
    dark(m); m.box(0, r * 1.7, -L * .16, r * 1.2, r * .7, L * .12, bev=r * .1)
    glow(m, glowc); m.cyl(0, 0, -L * .93, r * .68, .02, 10, 'z'); m.box(0, r * 1.7, -L * .222, r * .7, r * .35, .02)
    m.mark('muzzle', 0, 0, -L)

def cannon(m, L, r, brake=True):
    paint(m, .9); m.box(0, 0, -L * .04, r * 4.5, r * 3.4, L * .14, bev=r * .4)
    m.lathe([(r * 1.5, 0), (r * 1.4, -L * .35), (r * 1.05, -L * .4), (r, -L)], 10, axis='z')
    m.cyl(0, 0, -L * .55, r * 1.6, L * .12, 10, 'z', bev=r * .3)
    gun(m)
    if brake: m.box(0, 0, -L, r * 3, r * 2.2, L * .08, bev=r * .3)
    dark(m); m.cyl(0, 0, -L * 1.042, r * .7, .02, 8, 'z')
    m.mark('muzzle', 0, 0, -L * 1.05)

def railgun(m, L, r, c='#ffb060', coils=5):
    paint(m, .9); m.box(0, 0, -L * .1, r * 4, r * 3.4, L * .3, bev=r * .4)
    gun(m)
    for s in (-1, 1): m.box(0, s * r * .95, -L * .55, r * 1.8, r * .8, L * .9, bev=r * .15)
    steel(m)
    for i in range(coils): m.box(0, 0, -L * (.3 + i * .62 / coils), r * 2.8, r * 3.2, L * .05, bev=r * .2)
    glow(m, c); m.box(0, 0, -L * .6, r * 1.0, r * .7, L * .78)
    m.mark('muzzle', 0, 0, -L)

def tracks(m, x, L, h, w, n=6):
    for s in (-1, 1):
        cx = s * x; r = h / 2
        prof = []
        for i in range(7): a = -PI / 2 + PI * i / 6; prof.append((L / 2 - r + math.cos(a) * r, r + math.sin(a) * r))
        for i in range(7): a = PI / 2 + PI * i / 6; prof.append((-L / 2 + r + math.cos(a) * r, r + math.sin(a) * r))
        m.mat('#2e2c2a', TRACK); m.prism(prof, w, 'x', (cx, 0, 0))
        for i in range(n):
            z = -L / 2 + r + .1 + i * (L - 2 * r - .2) / (n - 1)
            gun(m); m.cyl(cx + s * .03, r * .82, z, r * .72, w + .04, 12, 'x')
            paint(m, .7); m.cyl(cx + s * .06, r * .82, z, r * .42, w + .06, 8, 'x')
        for e in (-1, 1): gun(m); m.cyl(cx + s * .03, r * 1.1, e * (L / 2 - r * .8), r * .6, w + .05, 10, 'x')

def wheels(m, x, zs, r, w):
    for s in (-1, 1):
        for z in zs:
            rubber(m); m.lathe([(r * .6, -w / 2), (r * .92, -w / 2), (r, -w * .3), (r, w * .3), (r * .92, w / 2), (r * .6, w / 2)], 14, (s * x, r, z), 'x')
            paint(m, .7); m.cyl(s * x, r, z, r * .55, w * 1.04, 10, 'x')

def antenna(m, x, y, z, h):
    dark(m); m.cyl(x, y + .08, z, .07, .16, 6); m.rod((x, y, z), (x, y + h, z + h * .12), .025, 4, .008)

def soldier(m, x=0, y=0, z=0, ry=0, uni='#5d6248', vest='#77735e', pose='stand', skin='#a67c5e', helm=True, weapon='rifle', s=1.0):
    m.push(x, y, z, ry=ry, sc=s)
    kneel = pose == 'kneel'; sit = pose == 'sit'
    hip = .55 if kneel else .5 if sit else .92
    canvas(m, uni)
    for sd in (-1, 1):
        if kneel:
            if sd < 0: m.tube([(sd * .11, hip, 0), (sd * .13, .5, -.42), (sd * .13, .08, -.4)], .085, 6); m.mat('#2a2622'); m.box(sd * .13, .05, -.46, .12, .1, .26)
            else: m.tube([(sd * .11, hip, 0), (sd * .13, .1, -.05), (sd * .13, .08, .38)], .085, 6); m.mat('#2a2622'); m.box(sd * .13, .08, .45, .12, .14, .2)
        elif sit:
            m.tube([(sd * .11, hip, 0), (sd * .14, hip, -.42), (sd * .14, .1, -.5)], .085, 6); m.mat('#2a2622'); m.box(sd * .14, .06, -.56, .12, .1, .26)
        else:
            m.tube([(sd * .11, hip, 0), (sd * .14, .5, -.04 * sd), (sd * .15, .08, .06 * sd)], .09, 6, .065); m.mat('#2a2622'); m.box(sd * .15, .05, .06 * sd - .05, .12, .1, .27)
        canvas(m, uni)
    m.push(0, hip, 0, rx=PI / 2); m.loft([(.05, .16, .11), (-.25, .18, .125), (-.5, .21, .13), (-.6, .12, .09)], 8); m.pop()
    if vest: m.mat(vest); m.box(0, hip + .36, 0, .42, .4, .3, bev=.06); canvas(m, '#4a4636'); m.box(0, hip + .36, .2, .3, .34, .14, bev=.03)
    m.mat(skin, SKIN); m.cyl(0, hip + .64, 0, .055, .1, 6); m.ball(0, hip + .76, 0, .115, 8, (.9, 1.08, 1))
    if helm: m.mat(vest or uni); m.lathe([(.15, 0), (.155, .05), (.12, .13), (.05, .17), (0, .175)], 10, (0, hip + .76, .01)); glass(m); m.box(0, hip + .77, -.115, .17, .05, .04)
    else: m.mat('#3a2c22'); m.ball(0, hip + .8, .02, .118, 8, (.92, .8, 1))
    sh = hip + .52
    canvas(m, uni)
    if pose == 'hands':
        for sd in (-1, 1): m.tube([(sd * .22, sh, 0), (sd * .4, sh + .12, 0), (sd * .36, sh + .45, 0)], .055, 6); m.mat(skin, SKIN); m.ball(sd * .36, sh + .5, 0, .05, 6); canvas(m, uni)
    elif weapon is None:
        for sd in (-1, 1): m.tube([(sd * .23, sh, 0), (sd * .28, sh - .28, 0), (sd * .28, sh - .52, -.06)], .055, 6)
    elif weapon == 'grips':
        for sd in (-1, 1): m.tube([(sd * .22, sh, 0), (sd * .27, sh - .2, -.2), (sd * .14, sh - .12, -.45)], .058, 6)
    else:
        m.tube([(.22, sh, 0), (.3, sh - .22, -.12), (.14, sh - .14, -.25)], .058, 6)
        m.tube([(-.22, sh, 0), (-.2, sh - .22, -.25), (.08, sh - .12, -.5)], .058, 6)
        if weapon == 'tube':
            m.mat('#4f5540'); m.cyl(.2, sh + .14, -.1, .075, 1.5, 8, 'z'); dark(m); m.cyl(.2, sh + .14, -.86, .09, .12, 8, 'z'); m.box(.2, sh + .02, -.2, .05, .16, .1)
        else:
            gun(m); m.box(.12, sh - .1, -.38, .06, .1, .8); m.box(.12, sh - .2, -.35, .04, .14, .08)
            if weapon == 'long': m.cyl(.12, sh - .08, -1.0, .02, .5, 5, 'z')
    m.pop()

def stowage(m, x, y, z, w, d, n=5, seed=1):
    r = random.Random(seed)
    for i in range(n):
        c = r.choice(['#6b6448', '#56583e', '#7a6a4c', '#4c5040']); canvas(m, c)
        bw, bh, bd = r.uniform(.3, .6) * w / 1.5, r.uniform(.25, .45), r.uniform(.4, .8)
        px, pz = x + r.uniform(-w / 2, w / 2) * .7, z + r.uniform(-d / 2, d / 2) * .7
        if r.random() < .4: m.cyl(px, y + .18, pz, .18, .9, 8, 'x')
        else: m.box(px, y + bh / 2, pz, bw, bh, bd, bev=.07, seg=1)

def rig(name, hull, turret=None, gunm=None, tp=(0, 0, 0), gp=(0, 0, 0), tess=0, extra=None, ground=0.0, dist=None, decal='auto'):
    big = turret is not None and len(turret.bm.faces) > 60 and max(v.co.x for v in turret.bm.verts) > 1.2
    H = hull.finish(ground=ground, tess=tess, dist=dist or 2.5, decal=None if big or name in ('squad', 'civs', 'drone', 'cache', 'depot') else decal); H['name'] = name + '.hull'; OUT.append(H)
    R = {'hull': H['name'], **(extra or {})}
    if turret:
        T = turret.finish(dist=1.8, tess=tess, decal=decal if big else None); T['name'] = name + '.turret'; OUT.append(T); R['turret'] = T['name']; R['tp'] = tp
    if gunm:
        G = gunm.finish(dist=1.0, rays=8); G['name'] = name + '.gun'; OUT.append(G); R['gun'] = G['name']; R['gp'] = gp; R['muzzle'] = G['marks'].get('muzzle', [0, 0, -3])
    RIGS[name] = R

MODELS = {}
def model(f): MODELS[f.__name__] = f; return f

# ------------------------------------------------------------------ Slammers
def blower(name, a4=False):
    h = Model(name); W, L = 3.5, 5.6
    o = rplan(W, L, 1.5, 4, .93)
    skirts(h, o, .35, 1.55, .07, 1.05)
    ads(h, [(x * 1.01, z * 1.005) for x, z in o], 1.62)
    paint(h); h.stack_y(o, [(1.6, 1, 1), (1.95, 1.0, 1.0), (2.75, .80, .86, .25), (3.0, .70, .78, .3)], bev=.08, seg=2)
    # eight lift fans in the shoulders
    for s in (-1, 1):
        for i in range(4): fan(h, s * 3.02, 2.42, -3.0 + i * 2.05, .62, .72, s)
    # prow: driver's hatch, viewport, mine-net launcher
    paint(h, .9); h.push(0, 2.72, -3.75, rx=-.42); h.box(0, 0, 0, 1.5, .3, 1.3, bev=.1, seg=2); glass(h); h.box(0, .02, -.66, 1.0, .12, .05); h.pop()
    gun(h)
    for s in (-1, 1):
        h.push(s * 1.5, 2.3, -4.75, rx=-.5); h.box(0, 0, 0, .7, .4, .5, bev=.05); dark(h)
        for i in range(3): h.cyl(-.2 + i * .2, 0, -.26, .07, .04, 6, 'z')
        gun(h); h.pop()
        glow(h, '#fff0d0'); h.box(s * 2.25, 1.85, -5.25, .4, .12, .1)
        gun(h)
    # deck plates, rear deck vents and stowage
    paint(h, .88)
    for s in (-1, 1): h.box(s * 1.9, 3.03, 3.3, .9, .1, 1.6, bev=.03)
    dark(h)
    for i in range(6): h.box(0, 3.02, 3.0 + i * .22, 2.2, .06, .1)
    for s in (-1, 1):
        gun(h); h.box(s * 1.6, 2.2, 5.45, 1.2, .5, .3, bev=.05); glow(h, '#ff5030'); h.box(s * 2.6, 1.9, 5.35, .3, .1, .12)
    stowage(h, -1.6, 3.0, 3.6, 1.2, 1.2, 3, 4); stowage(h, 1.7, 3.0, 3.7, 1.0, 1.0, 2, 9)
    gun(h); h.cyl(0, 3.02, -.2, 2.25, .12, 24)
    if a4:
        paint(h, 1.05)
        for s in (-1, 1):
            h.push(s * 1.25, 2.45, -4.75, rx=-.75, rz=0); h.box(0, 0, 0, 1.5, .25, 1.0, bev=.06); h.pop()
            for i in range(3): h.box(s * 3.62, 1.85, -2.4 + i * 2.4, .22, .5, 2.1, bev=.06)
    # tow eyes, grab rails, exhausts and seamed deck plates
    for s in (-1, 1):
        gun(h); h.torus(s * 1.2, 1.75, -5.62, .14, .04, 10, 5, 'x'); h.torus(s * 1.0, 1.75, 5.62, .14, .04, 10, 5, 'x')
        steel(h); h.tube([(s * 2.3, 3.0, -2.6), (s * 2.3, 3.14, -2.5), (s * 2.3, 3.14, -1.6), (s * 2.3, 3.0, -1.5)], .025, 5)
        gun(h); h.cyl(s * .55, 2.35, 5.5, .22, .5, 10, 'z'); dark(h); h.cyl(s * .55, 2.35, 5.76, .16, .03, 10, 'z')
        paint(h, .85); h.box(s * 2.9, 2.05, 4.75, .5, .5, .7, bev=.05)
    paint(h, .92)
    for i in range(3): h.box(-1.3 + i * 1.3, 3.02, -2.75 + abs(i - 1) * .25, 1.2, .06, .9, bev=.02)
    h.greeble(-.9, 2.3, .9, 2.8, 3.0, 8, .12, [Mat('#26282a'), Mat('#3a3c40', METAL)])
    t = Model(name + 't')
    gun(t); t.cyl(0, .08, 0, 2.1, .2, 24)
    paint(t)
    if a4: t.stack_y(plan(2.2, 2.5, 1.1, .6), [(.1, 1, 1), (.55, 1.04, 1.05), (1.25, .82, .8, .2), (1.4, .7, .68, .25)], bev=.1, seg=2)
    else: t.lathe([(2.15, .1), (2.3, .35), (2.25, .7), (1.95, 1.1), (1.45, 1.38), (.8, 1.48), (0, 1.5)], 28, sz=1.18)
    paint(t, .9); t.box(0, .75, 2.55, 2.6, .8, 1.0, bev=.12, seg=1)  # bustle
    gun(t)
    for s in (-1, 1): t.rod((s * 1.5, 1.0, 2.0), (s * 1.5, 1.0, 3.2), .04); t.rod((s * 1.5, .5, 3.2), (s * 1.5, 1.0, 3.2), .04)
    t.rod((-1.5, 1.0, 3.2), (1.5, 1.0, 3.2), .04)
    stowage(t, 0, 1.15, 2.6, 2.2, .6, 4, 2)
    # cupola and sensor dome
    paint(t, .95); t.cyl(.75, 1.5, .5, .55, .3, 14, bev=.05); glass(t); t.cyl(.75, 1.56, .5, .565, .08, 14)
    paint(t); t.cyl(.75, 1.68, .5, .45, .08, 14)
    t.lathe([(.42, 0), (.42, .15), (.3, .42), (0, .52)], 14, (-.8, 1.38, .7))
    if a4: t.lathe([(.3, 0), (.3, .1), (.2, .3), (0, .36)], 12, (-.2, 1.38, 1.5))
    glow(t); t.box(-.8, 1.62, .33, .3, .07, .1)
    for s in (-1, 1):
        gun(t); t.push(s * 2.05, .95, -.9, ry=-s * .5); t.box(0, 0, 0, .3, .35, .8, bev=.04)
        for i in range(4): t.cyl(s * .1, .22, -.3 + i * .2, .07, .2, 6)
        t.pop()
        accent(t); t.push(s * 2.12, .62, 1.25, rz=s * .12, ry=s * .45); t.box(0, 0, 0, .05, .36, .5); t.pop()
        steel(t); t.tube([(s * 1.75, 1.2, .2), (s * 1.85, 1.3, .3), (s * 1.8, 1.3, 1.0), (s * 1.7, 1.2, 1.1)], .025, 5)
        gun(t); t.box(s * 1.0, 1.42, -.6, .3, .16, .22, bev=.03); glass(t); t.box(s * 1.0, 1.43, -.715, .22, .07, .02)
    gun(t); t.cyl(-.2, 1.6, -.5, .05, .3, 6); t.box(-.2, 1.8, -.5, .22, .16, .3, bev=.03); glass(t); t.box(-.2, 1.8, -.655, .14, .08, .02)
    antenna(t, 1.2, 1.1, 2.2, 2.6); antenna(t, -1.1, 1.1, 2.3, 1.8)
    gun(t); t.cyl(.75, 1.85, .05, .08, .35, 6); t.push(.75, 2.08, .05); tribarrel(t, 1.5, .055, False); t.pop()
    t.mark('pd', .75, 2.08, -1.4)
    g = Model(name + 'g'); powergun(g, 5.2, .27)
    rig(name, h, t, g, (0, 3.0, -.2), (0, .72, -2.2), tess=1.6, decal=(.66, .2, .8))

@model
def m2(): blower('m2')
@model
def m2a4(): blower('m2a4', True)

@model
def m1():
    h = Model('m1'); o = plan(3.2, 5.4, 1.6, .8)
    skirts(h, o, .3, 1.4, .06, 1.3); ads(h, o, 1.45)
    paint(h); h.stack_y(o, [(1.45, 1, 1), (1.9, 1, 1), (2.7, .72, .8, .4)], bev=.05)
    paint(h, .85)
    for s in (-1, 1):
        for i in range(5): h.push(s * 2.85, 2.25, -2.8 + i * 1.5, rz=-s * .75); h.box(0, 0, 0, .9, .16, 1.3, bev=.03); h.pop()
    dark(h)
    for s in (-1, 1):
        for i in range(3): h.box(s * 1.3, 2.72, 2.6 + i * .5, 1.4, .06, .3)
    glow(h, '#ffb070'); h.box(0, 2.2, -4.95, 1.6, .1, .1)
    t = Model('m1t'); paint(t); t.stack_y(plan(1.9, 2.4, 1.0, .4), [(0, 1, 1), (.5, 1.05, 1.05), (1.15, .75, .8, .2)], bev=.06)
    paint(t, .85); t.box(0, .6, 2.7, 2.8, .7, .8, bev=.05); t.cyl(.7, 1.3, .6, .45, .3, 10)
    accent(t)
    for s in (-1, 1): t.box(s * 1.93, .55, .4, .12, .3, 1.6)
    antenna(t, -1, 1.1, 1.8, 2.4)
    g = Model('m1g'); powergun(g, 4.8, .22, True, '#ff9060')
    rig('m1', h, t, g, (0, 2.7, 0), (0, .6, -2.2), tess=1.8)

def crewcar(name, enemy=False):
    h = Model(name); W, L = 2.3, 4.0
    o = rplan(W, L, 1.0, 3, .9)
    skirts(h, o, .3, 1.15, .06, .9); ads(h, o, 1.2)
    paint(h); h.stack_y(o, [(1.2, 1, 1), (1.5, 1, 1), (2.0, .86, .9, .1)], bev=.06, seg=2)
    for s in (-1, 1):
        for i in range(4): fan(h, s * 2.08, 1.78, -2.3 + i * 1.55, .36, .75, s, 10)
    # fighting compartment walls
    wall = rplan(1.75, 2.3, .6, 2)
    for x, z, a, Ln in along([(x, z + .7) for x, z in wall], 1.2):
        paint(h, .95); h.push(x, 2.4, z, ry=a); h.box(0, 0, 0, .16, .85, Ln * 1.04, bev=.03); h.pop()
    dark(h); h.box(0, 2.02, .7, 3.3, .05, 4.3)
    paint(h, .9); h.push(0, 2.1, -2.5, rx=-.25); h.box(0, 0, 0, 1.5, .5, 1.5, bev=.12, seg=2); glass(h); h.box(0, .08, -.76, 1.0, .14, .05); h.pop()
    glow(h, '#ffb070' if enemy else '#fff0d0')
    for s in (-1, 1): h.box(s * 1.3, 1.45, -3.95, .35, .12, .1)
    if enemy:
        paint(h); h.stack_y([(x, z + .7) for x, z in wall], [(2.8, 1.02, 1.02), (3.2, .8, .85)], bev=.05)
        accent(h); h.box(0, 2.45, 3.05, 2, .3, .1)
    else:
        # splinter-shield frame with netting
        gun(h)
        for sx in (-1, 1):
            for z in (-1.2, 2.6): h.rod((sx * 1.6, 2.8, z), (sx * 1.3, 4.1, z * .9 + .1), .04, 5)
            h.rod((sx * 1.3, 4.1, -1.0), (sx * 1.3, 4.1, 2.45), .04, 5)
        for z in (-1.0, .7, 2.45): h.rod((-1.3, 4.1, z), (1.3, 4.1, z), .04, 5)
        canvas(h, '#5a5a40')
        for i in range(9): h.box(-1.2 + i * .3, 4.12, .72, .03, .02, 3.4)
        for i in range(12): h.box(0, 4.12, -.95 + i * .3, 2.6, .02, .03)
        stowage(h, 0, 4.12, 1.6, 1.8, 1.2, 4, 5)
        for sx, z, ry in ((-1, 1.3, 1.2), (1, 1.3, -1.2), (0, -.3, 0)):
            soldier(h, sx * .95, 1.75 + .3, z, ry, '#6e6a50', '#8a8468', weapon='grips', s=.95)
        for sx in (-1, 1):
            gun(h); h.cyl(sx * 1.7, 2.95, 1.0, .07, .4, 6); h.push(sx * 1.72, 3.2, 1.0, ry=-sx * 1.2); tribarrel(h, 1.5, .055); h.pop()
    antenna(h, 1.4, 2.8, 2.8, 2.2)
    t = Model(name + 't')
    if enemy:
        paint(t); t.stack_y(plan(.9, 1.0, .4), [(0, 1, 1), (.6, .8, .8)], bev=.04)
        g = Model(name + 'g')
        for sx in (-1, 1): g.push(sx * .5, 0, 0); tribarrel(g, 2.0, .08, False); g.pop()
        g.mark('muzzle', 0, 0, -2); rig(name, h, t, g, (0, 3.2, .6), (0, .35, -.7), tess=1.5)
    else:
        gun(t); t.cyl(0, .2, 0, .09, .5, 6)
        g = Model(name + 'g'); tribarrel(g, 1.8, .065); g.mark('muzzle', 0, 0, -1.8)
        rig(name, h, t, g, (0, 2.8, -1.55), (0, .5, 0), tess=1.5)

@model
def m9(): crewcar('m9')
@model
def ecar(): crewcar('ecar', True)

@model
def skimmer():
    h = Model('sk'); paint(h); h.loft([(-1.5, .1, .06, .75), (-1.0, .4, .16, .7), (.6, .45, .16, .65), (1.3, .35, .14, .7)], 10)
    dark(h); h.cyl(0, .55, .5, .35, .15, 10); gun(h); h.rod((0, .8, -.7), (0, 1.35, -.55), .04); h.rod((-.3, 1.35, -.55), (.3, 1.35, -.55), .03)
    h.rod((0, 1.4, -.5), (0, 1.4, -1.6), .04)
    soldier(h, 0, .72, .25, 0, '#6e6a50', '#8a8468', 'kneel', weapon='grips')
    glow(h); h.box(0, .68, 1.32, .4, .08, .05)
    rig('skimmer', h, ground=None, extra={'muzzle': [0, 1.4, -1.6]})

# ------------------------------------------------------------------ opposition
def tracked(name, W=1.8, L=3.6, H=1.0, deck=1.9, nose=1.2, skirted=False, wheels_n=6):
    h = Model(name); tracks(h, W - .4, L * 2, H, .75, wheels_n)
    paint(h)
    h.prism([(-L + .3, .45), (L - .2, .45), (L, deck - .3), (L - .2, deck), (-L + nose + .6, deck), (-L - .2, deck - .65)], W * 2 - 1.5, 'x', bev=.04)
    h.prism([(-L - .1, deck - .75), (-L + nose + .6, deck + .02), (L, deck + .02), (L, H + .12), (-L + .6, H + .12)], W * 2 + .1, 'x', bev=.05)
    if skirted:
        for s in (-1, 1):
            for i in range(5): paint(h, .85 + .05 * (i % 2)); h.box(s * (W + .1), H - .05, -L + .9 + i * (L * 2 - 1.6) / 4.4, .1, .7, (L * 2 - 1.6) / 4.6, bev=.02)
    dark(h)
    for i in range(5): h.box(0, deck + .04, L - 1.5 + i * .25, W * 1.2, .05, .12)
    for s in (-1, 1):
        glow(h, '#ffe0b0'); h.box(s * (W - .4), deck - .45, -L + .25, .25, .12, .12)
        paint(h, .85); h.box(s * (W - .35), deck + .15, L - 1.0, .5, .28, 1.4, bev=.04)
    gun(h); h.cyl(-.6, deck + .06, -L + nose + 1.0, .35, .12, 10)
    for s in (-1, 1):  # tow cable, tools and spare track links
        steel(h); h.tube([(s * (W + .08), deck - .2, -L + 1.6), (s * (W + .1), deck - .35, 0), (s * (W + .08), deck - .2, L - .6)], .04, 5)
        gun(h)
        for i in range(3): h.box(s * .5 * W, H + .3 + i * .2, L + .03, .6, .16, .08)
        h.mat('#5a4630', WOOD); h.box(s * (W - .3), deck + .06, -L + nose + 1.4, .08, .06, 1.2)
    return h

@model
def t11():
    h = tracked('t11', 1.75, 3.5, 1.0, 1.75)
    for s in (-1, 1): gun(h); h.cyl(s * .8, 1.5, 3.65, .28, .9, 10, 'x')
    t = Model('t'); paint(t); t.stack_y(plan(1.35, 1.6, .6, .3), [(0, 1, 1), (.75, .85, .85, .1)], bev=.05)
    paint(t, .9); t.cyl(.55, .9, .4, .38, .3, 10); t.box(0, .4, 1.75, 1.8, .5, .5)
    gun(t); t.rod((.55, 1.15, .3), (.55, 1.15, -.8), .04); accent(t); t.box(0, .78, -.3, 1.2, .04, .3)
    antenna(t, -.8, .7, 1.1, 2)
    g = Model('g'); cannon(g, 3.6, .13)
    rig('t11', h, t, g, (0, 1.75, -.1), (0, .4, -1.4), tess=1.6)

@model
def gladius():
    h = tracked('gl', 1.85, 3.8, 1.0, 1.8, 1.8, True)
    t = Model('t'); paint(t); t.stack_y([(-.5, -2.3), (.5, -2.3), (1.6, -.9), (1.6, 1.9), (-1.6, 1.9), (-1.6, -.9)], [(0, .95, .95), (.3, 1.05, 1.05), (.85, .8, .8, .2)], bev=.04)
    paint(t, .85)
    for s in (-1, 1): t.box(s * 1.6, .45, .6, .25, .45, 1.8, bev=.04)
    accent(t); t.box(0, .87, .9, 1.6, .04, .35)
    gun(t); t.box(.7, 1.05, .3, .5, .35, .6, bev=.05); glass(t); t.box(.7, 1.07, -.01, .35, .15, .04)
    antenna(t, -1, .8, 1.5, 2.2)
    g = Model('g'); railgun(g, 4.4, .13)
    rig('gladius', h, t, g, (0, 1.8, .2), (0, .42, -1.9), tess=1.6)

@model
def skorpion():
    h = tracked('sk', 1.9, 3.9, .95, 1.6, 1.5, True)
    paint(h); h.prism([(-3.6, 1.5), (-1.2, 2.6), (2.8, 2.6), (3.6, 1.5)], 3.0, 'x', bev=.08)
    paint(h, .85)
    for s in (-1, 1): h.push(s * 1.6, 2.05, 0, rz=s * .5); h.box(0, 0, 0, .2, 1.0, 4.5); h.pop()
    accent(h); h.push(0, 2.08, -2.4, rx=-.43); h.box(0, 0, 0, 2.4, .05, .4); h.pop()
    gun(h); h.cyl(.9, 2.75, 1.5, .4, .3, 10); h.rod((.9, 2.95, 1.5), (.9, 2.95, .4), .06)
    g = Model('g'); railgun(g, 5.6, .2, '#ff7040', 7)
    rig('skorpion', h, None, g, (0, 0, 0), (0, 2.05, -2.2), tess=1.6)

@model
def sabre():
    h = tracked('sb', 2.5, 5.0, 1.35, 2.4, 1.8, True, 7)
    paint(h, 1.05)
    for i in range(4): h.push(-1.5 + i, 2.05, -4.0, rx=-.42); h.box(0, 0, 0, .9, .2, 1.3, bev=.04); h.pop()
    t = Model('t'); paint(t); t.stack_y([(-.9, -2.8), (.9, -2.8), (2.2, -1.4), (2.2, 2.6), (-2.2, 2.6), (-2.2, -1.4)], [(0, 1, 1), (.5, 1.06, 1.04), (1.3, .85, .85, .2)], bev=.08)
    paint(t, .85)
    for s in (-1, 1):
        for i in range(4): t.box(s * 2.35, .6, -1 + i * .95, .25, .7, .85, bev=.04)
    gun(t); t.box(-1.0, 1.75, 1.4, 1.3, .8, 1.6, bev=.06); dark(t)
    for i in range(3):
        for j in range(2): t.cyl(-1.4 + i * .4, 1.58 + j * .36, .59, .14, .05, 8, 'z')
    paint(t); t.cyl(1.0, 1.5, .6, .5, .4, 12); accent(t); t.box(0, 1.32, -.6, 2.4, .05, .5)
    antenna(t, 1.5, 1.3, 2, 3); antenna(t, .4, 1.3, 2.2, 2)
    g = Model('g'); railgun(g, 6.4, .24, '#ff7040', 8)
    rig('sabre', h, t, g, (0, 2.4, .2), (0, .65, -2.5), tess=1.8)

@model
def lasertank():
    h = tracked('lt', 1.9, 3.9, 1.0, 1.85, 1.6, True)
    t = Model('t'); paint(t); t.lathe([(1.6, 0), (1.75, .3), (1.5, .8), (.9, 1.1), (0, 1.15)], 20, sz=1.25)
    steel(t)
    for s in (-1, 1):
        for i in range(5): t.box(s * 1.55, .55, .2 + i * .3, .5, .6, .06)
    accent(t); t.box(0, 1.12, .3, .5, .06, 1.8)
    g = Model('g'); paint(g, .9); g.cyl(0, 0, -.6, .42, 1.4, 12, 'z', .32); steel(g)
    for i in range(6): g.cyl(0, 0, -1.4 - i * .32, .36 - i * .02, .1, 12, 'z')
    gun(g); g.cyl(0, 0, -2.2, .2, 2.2, 10, 'z'); g.cyl(0, 0, -3.4, .3, .4, 12, 'z', .36)
    glow(g, '#ff3020'); g.cyl(0, 0, -3.61, .26, .03, 12, 'z'); g.mark('muzzle', 0, 0, -3.6)
    rig('lasertank', h, t, g, (0, 1.85, 0), (0, .55, -1.8), tess=1.6)

@model
def apc():
    h = Model('apc'); wheels(h, 1.35, (-2.3, -.8, .8, 2.3), .58, .5)
    paint(h); h.prism([(-2.8, .6), (3.3, .6), (3.5, 1.6), (3.3, 2.4), (-1.8, 2.4), (-3.7, 1.5)], 2.9, 'x', bev=.1)
    glass(h)
    for s in (-1, 1): h.push(s * .7, 2.05, -2.65, rx=-.44); h.box(0, 0, 0, .8, .05, .4); h.pop()
    paint(h, .85)
    for s in (-1, 1): h.box(s * 1.47, 1.9, .8, .1, .5, 3.2)
    accent(h); h.box(0, 2.42, 2.2, 2.2, .04, .4)
    t = Model('t'); paint(t); t.stack_y(plan(.8, .9, .35), [(0, 1, 1), (.55, .8, .8)], bev=.04)
    gun(t); t.box(.95, .35, 0, .35, .4, 1.2)
    g = Model('g'); cannon(g, 2.2, .07, False)
    rig('apc', h, t, g, (0, 2.4, -.4), (0, .3, -.7), tess=1.6)

@model
def rapier():
    h = Model('rp')
    # articulated: wheeled cab in front, tracked weapon module behind
    wheels(h, 1.3, (-2.6,), .65, .5)
    h.push(0, 0, 1.6); tracks(h, 1.25, 3.6, 1.0, .6, 4); h.pop()
    paint(h); h.prism([(-3.6, .7), (-.9, .7), (-.9, 2.3), (-2.4, 2.3), (-3.8, 1.4)], 2.3, 'x', bev=.1)
    glass(h); h.push(0, 1.95, -3.0, rx=-.57); h.box(0, 0, 0, 1.7, .05, .5); h.pop()
    gun(h); h.cyl(0, 1.2, -.5, .35, 1.0, 8, 'z')
    paint(h); h.box(0, 1.35, 1.6, 2.6, .8, 3.6, bev=.1); accent(h); h.box(0, 2.32, -1.6, 1.6, .04, .5)
    t = Model('t'); paint(t); t.cyl(0, .2, 0, .8, .4, 10); t.box(0, .6, .2, .5, .6, .8)
    g = Model('g'); railgun(g, 3.4, .12)
    rig('rapier', h, t, g, (0, 1.75, 1.6), (0, 1.0, 0), tess=1.6)

@model
def jeep():
    h = Model('jp'); wheels(h, 1.0, (-1.4, 1.4), .45, .35)
    paint(h); h.box(0, .85, 0, 1.9, .5, 4.2, bev=.1); h.box(0, 1.2, -1.3, 1.8, .3, 1.5, bev=.08)
    glass(h); h.push(0, 1.6, -.55, rx=.3); h.box(0, 0, 0, 1.7, .55, .05); h.pop()
    gun(h)
    for s in (-1, 1): h.tube([(s * .9, 1.1, -.5), (s * .85, 2.1, .4), (s * .85, 2.1, 1.6), (s * .9, 1.1, 2.0)], .04)
    h.rod((-.85, 2.1, .4), (.85, 2.1, .4), .04)
    soldier(h, -.4, .75, .2, 0, pose='sit', weapon='grips', s=.9)
    t = Model('t'); gun(t); t.cyl(0, .5, 0, .06, 1.0, 6)
    g = Model('g'); gun(g); g.box(0, 0, 0, .15, .18, .6); g.cyl(0, 0, -.8, .04, 1.1, 6, 'z'); g.mark('muzzle', 0, 0, -1.35)
    rig('jeep', h, t, g, (0, 1.1, 1.2), (0, 1.15, 0))

@model
def truck():
    h = Model('tr'); wheels(h, 1.25, (-2.6, 1.2, 2.6), .6, .5)
    dark(h); h.box(0, .9, 0, 1.6, .35, 7.4)
    paint(h); h.box(0, 1.95, -2.7, 2.5, 1.8, 2.0, bev=.15); glass(h); h.box(0, 2.3, -3.71, 2.1, .6, .04)
    for s in (-1, 1): h.box(s * 1.26, 2.3, -2.9, .04, .55, 1.0)
    paint(h, .8); h.box(0, 1.3, 1.1, 2.6, .3, 5.2)
    canvas(h, '#6d6a50'); h.push(0, 1.4, 1.1); h.loft([(-2.55, 1.28, 1.0, .9, 0, 5), (0, 1.3, 1.05, .95, 0, 5), (2.55, 1.28, 1.0, .9, 0, 5)], 16); h.pop()
    canvas(h, '#55523c')
    for i in range(5): h.box(0, 2.35, -1.2 + i * 1.15, 2.66, 1.9, .06)
    glow(h, '#ffe0b0')
    for s in (-1, 1): h.box(s * .9, 1.4, -3.72, .35, .18, .05)
    rig('truck', h, tess=1.6)

@model
def hoverboat():
    h = Model('hb'); rubber(h); h.stack_y(rplan(2.0, 3.6, 1.4, 3), [(.1, .95, .97), (.45, 1.05, 1.03), (.85, .97, .98)], smooth=True)
    paint(h); h.stack_y(rplan(1.8, 3.3, 1.2, 3), [(.8, 1, 1), (1.2, .95, .95)])
    h.box(0, 1.6, -1.2, 2.0, .9, 1.8, bev=.15, taper=(.8, .8)); glass(h); h.box(0, 1.7, -2.02, 1.5, .35, .1)
    for s in (-1, 1):
        paint(h, .9); h.lathe([(.95, -.3), (1.05, -.3), (1.05, .3), (.95, .3), (.95, -.3)], 16, (s * .95, 2.2, 2.6), 'z', cap=False)
        dark(h); h.box(s * .95, 2.2, 2.6, 1.8, .15, .04); h.box(s * .95, 2.2, 2.6, .15, 1.8, .04)
    accent(h); h.box(0, 2.07, -1.2, 1.2, .04, .8)
    t = Model('t'); gun(t); t.cyl(0, .2, 0, .4, .4, 8)
    g = Model('g'); cannon(g, 1.8, .08, False)
    rig('hoverboat', h, t, g, (0, 1.2, .6), (0, .7, 0))

@model
def trawler():
    h = Model('tw'); m = h
    secs = [(-11, .2, 1.5, 2.2), (-8, 2.4, 2.2, 1.2), (-3, 3.4, 2.4, .8), (5, 3.4, 2.3, .8), (10, 3.0, 2.0, 1.0)]
    m.mat('#7a2e24'); m.loft([(z, a, b, c, 0, 2.6) for z, a, b, c in secs], 14)
    m.mat('#c9c4b8'); m.box(0, 4.6, -1.5, 4.4, 3.2, 5, bev=.15); m.box(0, 7, -2, 3.6, 1.8, 3.4, bev=.1)
    glass(m); m.box(0, 7.2, -3.72, 3.2, .7, .06)
    for s in (-1, 1): m.box(s * 1.81, 7.2, -2, .06, .7, 2.8)
    steel(m); m.rod((0, 7.8, -1.5), (0, 13, -1.5), .15); m.rod((-2, 11.5, -1.5), (2, 11.5, -1.5), .08)
    for s in (-1, 1): m.rod((s * 2.5, 3, 7), (s * 1.5, 9, 8), .18)
    m.rod((-1.5, 9, 8), (1.5, 9, 8), .18)
    m.mat('#d8d8d8'); m.ball(0, 9.2, -.6, 1.0, 10); gun(m); m.box(0, 3.6, 4, 3, 1.2, 3)
    glow(m, '#ff4030'); m.ball(0, 13.1, -1.5, .25, 6)
    rig('trawler', h, ground=None, dist=5, extra={'muzzle': [0, 5, -6]})

# ------------------------------------------------------------------ infantry
def squad(name, specs, **kw):
    h = Model(name)
    for i, (x, z, ry, pose, wp) in enumerate(specs): soldier(h, x, 0, z, ry, pose=pose, weapon=wp, **kw)
    return h

@model
def squad_():
    h = squad('sq', [(0, -1, 0, 'kneel', 'rifle'), (-1.8, .8, .3, 'stand', 'rifle'), (1.7, 1.0, -.3, 'kneel', 'rifle'), (.4, 2.2, .1, 'stand', 'rifle')], uni='#6a5a48', vest='#4e4638')
    canvas(h, '#8a7a5c')
    for i in range(7):
        a = -.9 + i * .3
        for j in range(2 - (i % 3 == 0)): h.push(math.sin(a) * 2.6, .16 + j * .28, -math.cos(a) * 2.6 + .4, ry=-a); h.box(0, 0, 0, .8, .3, .45, bev=.1); h.pop()
    rig('squad', h, dist=1.2)
MODELS['squad'] = MODELS.pop('squad_')

@model
def squadAT():
    h = squad('sa', [(0, 0, 0, 'kneel', 'tube'), (1.3, .9, .4, 'kneel', 'rifle')], uni='#5f5a4a', vest='#48443a')
    h.mat('#4f5540'); h.box(-1.1, .2, .6, .5, .4, 1.2, bev=.03)
    rig('squadAT', h, dist=1.2, extra={'muzzle': [.2, 1.2, -.9]})

@model
def civs():
    h = Model('cv')
    for i, (x, z, c) in enumerate(((0, 0, '#8c4a3a'), (1.2, .6, '#4a6a8c'), (-1.1, .8, '#b0a080'), (.4, 1.8, '#6a7a50'), (-.6, -1.2, '#c8c0b0'))):
        soldier(h, x, 0, z, i * 1.3, c, None, 'stand', ['#a67c5e', '#7a5238', '#c49a7a'][i % 3], False, None, .95 + .03 * i)
    canvas(h, '#7a6040'); h.box(1.8, .3, -.6, .7, .6, .5, bev=.05)
    rig('civs', h, dist=1.0)

@model
def pows():
    h = squad('pw', [(0, 0, 0, 'hands', None), (1.1, .7, .3, 'hands', None), (-1.0, .8, -.3, 'hands', None)], uni='#6a5a48', vest='#4e4638')
    gun(h); h.rod((1.8, 0, 0), (1.8, 3.4, 0), .03); h.mat('#f0f0f0', CLOTH); h.box(2.3, 3.05, 0, 1.0, .65, .03)
    rig('pows', h, dist=1.0)

@model
def molt():
    h = Model('mo')
    for i, (x, z, ry) in enumerate(((0, -.6, 0), (-1.5, .8, .3), (1.4, .9, -.3))):
        h.push(x, 0, z, ry=ry)
        sk = ['#6f7a4a', '#7d6a48', '#5f7466'][i]
        h.mat(sk, SKIN)
        for s in (-1, 1): h.tube([(s * .15, .8, 0), (s * .25, .45, -.2), (s * .22, .05, .05)], .1, 6, .06)
        h.tube([(0, .8, .05), (0, 1.15, -.1), (0, 1.4, -.25)], .2, 8, .17)
        h.tube([(0, .8, .1), (0, .5, .6), (0, .15, 1.2)], .13, 6, .02)
        h.ball(0, 1.55, -.38, .16, 8, (.9, .85, 1.4))
        h.mat('#d8ccb0')
        for s in (-1, 1): h.tube([(s * .09, 1.65, -.3), (s * .2, 1.85, -.15), (s * .22, 1.95, .05)], .04, 5, .005)
        h.mat('#6a4a30', CLOTH); h.box(0, 1.15, -.1, .46, .3, .4, bev=.08)
        h.mat(sk, SKIN)
        for s in (-1, 1): h.tube([(s * .22, 1.35, -.2), (s * .3, 1.1, -.4), (s * .08, 1.15, -.65)], .06, 5)
        gun(h); h.box(.05, 1.18, -.7, .07, .1, .9); glow(h, '#c080ff'); h.box(.05, 1.25, -.8, .04, .04, .3)
        h.pop()
    rig('molt', h, dist=1.0)

# ------------------------------------------------------------------ emplacements
def conc(m, v=1.0): return m.mat('#%02x%02x%02x' % (int(150 * v), int(146 * v), int(138 * v)), STONE)

@model
def bunker():
    h = Model('bk'); conc(h); h.stack_y(plan(5.5, 5, 2), [(-1, 1.1, 1.1), (1.6, 1, 1), (3.0, .78, .78)], bev=.15)
    conc(h, .85); h.stack_y(plan(4.6, 4.2, 1.7), [(3.0, 1, 1), (3.5, .9, .9)], bev=.1)
    dark(h); h.box(0, 1.9, -4.72, 5, .5, .5)
    for s in (-1, 1): h.push(s * 4.3, 1.9, -3.8, ry=-s * .78); h.box(0, 0, 0, 2.2, .5, .5); h.pop()
    gun(h); h.cyl(0, 1.9, -5.4, .12, 1.6, 8, 'z')
    canvas(h, '#8a7a5c')
    for i in range(12):
        a = -1.3 + i * .236; h.push(math.sin(a) * 7.5, .25, -math.cos(a) * 7.2, ry=-a); h.box(0, 0, 0, 1.6, .55, .8, bev=.2); h.pop()
    canvas(h, '#4e5236'); h.box(1, 3.6, 1, 4, .15, 3.5)
    antenna(h, -2, 3.4, 2, 4)
    rig('bunker', h, tess=2.5, dist=4, extra={'muzzle': [0, 1.9, -6.2]})

@model
def calliope():
    h = Model('cl'); paint(h, .8); h.cyl(0, .7, 0, 1.6, .8, 10)
    for i in range(4): h.push(ry=i * PI / 2 + .78); h.box(0, .4, 2.2, .4, .3, 3); gun(h); h.cyl(0, .1, 3.6, .5, .2, 8); h.pop(); paint(h, .8)
    t = Model('t'); paint(t); t.cyl(0, .3, 0, 1.3, .6, 12)
    for s in (-1, 1): t.box(s * 1.1, 1.3, 0, .4, 1.8, 1.6, bev=.08)
    t.box(1.9, 1.0, .4, 1.0, 1.2, 1.4, bev=.08); steel(t); t.push(-1.2, 2.8, .6, rx=.5); t.cyl(0, 0, 0, .8, .1, 12, r2=.8); t.pop()
    g = Model('g'); paint(g, .9); g.box(0, 0, 0, 1.7, 1.3, 1.8, bev=.1); gun(g)
    for i in range(3):
        for j in range(2): g.cyl(-.5 + i * .5, -.28 + j * .56, -2.2, .11, 3.4, 8, 'z')
    steel(g); g.box(0, 0, -2.6, 1.5, 1.0, .15); g.mark('muzzle', 0, 0, -3.9)
    rig('calliope', h, t, g, (0, 1.1, 0), (0, 1.9, 0), extra={'rest': .6})

@model
def arty():
    h = tracked('ar', 1.9, 3.9, 1.0, 1.9)
    paint(h); h.box(0, 2.4, -2.2, 3.2, 1.0, 1.8, bev=.1)
    t = Model('t'); gun(t); t.cyl(0, .2, 0, 1.2, .4, 10)
    g = Model('g'); paint(g); g.box(0, .6, 0, 2.8, 1.5, 4.6, bev=.08); dark(g)
    for i in range(4):
        for j in range(2): g.cyl(-.99 + i * .66, .27 + j * .66, -2.31, .27, .05, 10, 'z')
    accent(g); g.box(0, 1.37, 1, 2.4, .04, .5); g.mark('muzzle', 0, .6, -2.4)
    rig('arty', h, t, g, (0, 1.9, 1.2), (0, .5, 0), extra={'rest': .5})

@model
def bastion():
    h = Model('bs'); conc(h); o = [(math.cos(i * PI / 4 + PI / 8) * 12, math.sin(i * PI / 4 + PI / 8) * 12) for i in range(8)]
    h.stack_y(o, [(-2, 1.15, 1.15), (2, 1.05, 1.05), (6, .78, .78), (6.5, .7, .7)], bev=.3)
    conc(h, .8)
    for i in range(8): h.push(ry=i * PI / 4); h.prism([(8, 6), (14.5, -1), (14.5, 1.5), (9.5, 6.5)], 1.6, 'x'); dark(h); h.push(ry=PI / 8); h.box(0, 3.6, 10.0, 3.5, .7, .8); h.pop(); h.pop(); conc(h, .8)
    gun(h); h.cyl(0, 6.7, 0, 6.5, .6, 24)
    t = Model('t'); paint(t); t.lathe([(6, 0), (6.2, .8), (5.4, 2.6), (3.6, 3.8), (0, 4.2)], 24)
    paint(t, .85)
    for i in range(10): t.push(ry=i * PI / 5); t.box(0, 1.2, 6.0, 1.8, 1.6, .5, bev=.1); t.pop()
    accent(t); t.lathe([(5.72, 2.0), (5.5, 2.5)], 24, cap=False)
    g = Model('g'); powergun(g, 13, .75, True, '#ff7040')
    rig('bastion', h, t, g, (0, 7, 0), (0, 2.0, -5), tess=4, dist=8)

@model
def depot():
    h = Model('dp'); r = random.Random(3)
    for i in range(14):
        x, z = (i % 4 - 1.5) * 2.3, (i // 4 % 2 - .5) * 3 + (1.5 if i >= 8 else 0); y = .6 + (1.2 if i >= 8 else 0)
        if i >= 8: x = (i % 3 - 1) * 2.3; z = (i // 3 % 2 - .5) * 2.4
        h.mat(r.choice(['#55603e', '#5f6444', '#6a6448']), WOOD); h.box(x, y, z, 2.1, 1.15, 2.6 if i < 8 else 2.2, bev=.06)
        h.mat('#c8a030'); h.box(x, y, z - (1.31 if i < 8 else 1.11), 1.2, .2, .03)
    for i in range(6):
        h.mat('#7a3a2a' if i % 2 else '#4a5058', RUST if i % 3 == 0 else PLAIN); h.cyl(5.6 + (i % 2) * 1.0, .7, -2 + i // 2 * 1.1, .45, 1.4, 10)
    for i in range(3): h.mat('#b8b8b0'); h.cyl(-6.2 + (i % 2) + (i // 2) * .5, .45 + (i // 2) * .8, 0, .45, 5, 10, 'z')
    rig('depot', h, dist=3)

@model
def outpost():
    h = Model('op'); conc(h); o = plan(8, 7, 2.5)
    h.stack_y(o, [(-1.5, 1.05, 1.05), (3.5, 1, 1), (4.5, .9, .9)], bev=.2)
    paint(h); h.box(0, 6, 1, 7, 3, 6, bev=.3); glass(h); h.box(0, 6.4, -2.02, 5.5, .7, .06)
    dark(h); h.box(0, 1.5, -7.05, 3, 3, .3)
    steel(h); h.rod((4.5, 4, 3), (4.5, 18, 3), .25, 6, .1)
    for y in (8, 12, 15): h.rod((3.3, y, 3), (5.7, y, 3), .07)
    h.mat('#d0a020', CLOTH); h.box(6.0, 16.8, 3, 2.8, 1.7, .05); h.mat('#b02020', CLOTH); h.box(6.0, 16.8, 3, 1.0, 1.0, .08)
    h.mat('#d8d8d8'); h.push(-2, 8.6, 1.5, rx=-.7); h.lathe([(0, 0), (1.2, .3), (2, .9)], 14, cap=False); h.lathe([(2, .95), (1.2, .35), (0, .05)], 14, cap=False); h.pop()
    gun(h); h.rod((-2, 7.4, 1.5), (-2, 8.6, 1.5), .15)
    glow(h, '#60ff90'); h.ball(4.5, 18.2, 3, .35, 6)
    canvas(h, '#8a7a5c')
    for x, z, a, L in along(plan(12, 11, 4), 2.2):
        if abs(x) < 3 and z < 0: continue
        h.push(x, .5, z, ry=a); h.box(0, 0, 0, 1.2, 1.3, L * .95, bev=.15); h.pop()
    rig('outpost', h, tess=3, dist=6, extra={'muzzle': [0, 8, -2]})

# ------------------------------------------------------------------ aircraft
@model
def flyer():
    h = Model('fl'); paint(h); h.loft([(-6, .2, .15, 0), (-4, .9, .6, 0), (-1, 1.4, .9, .1), (3, 1.3, .8, .1), (5, .9, .5, .2)], 12, power=2.6)
    glass(h); h.ball(0, .75, -2.6, .8, 10, (.8, .6, 1.8))
    for s in (-1, 1):
        paint(h, .9); h.prism([(s * 1, -1.5), (s * 6, 1.5), (s * 6, 3), (s * 1, 3)], .25, 'y')
        gun(h); h.cyl(s * 5.6, 0, 2, .9, 2.6, 12, 'z'); h.cyl(s * 2.2, -.1, 2.5, .7, 4, 10, 'z')
        glow(h, '#ffa050'); h.cyl(s * 5.6, 0, 3.32, .7, .05, 12, 'z'); h.cyl(s * 2.2, -.1, 4.52, .55, .05, 10, 'z')
        paint(h); h.prism([(2.5, .5), (4.5, 2.4), (5.2, 2.4), (5, .5)], .15, 'x', (s * 1.0, 0, 0))
        accent(h); h.box(s * 3.8, .14, 1.9, 1.2, .04, 1.0)
    rig('flyer', h, ground=None, extra={'muzzle': [0, -.8, -4]})

@model
def drone():
    h = Model('dr'); paint(h); h.ball(0, 0, 0, 1, 10, (1, .6, 1.5))
    for i in range(4):
        h.push(ry=i * PI / 2 + PI / 4); gun(h); h.rod((0, 0, 0), (0, 0, 2.2), .1); h.ring(0, -.1, 2.4, .8, .25, .1, 14); dark(h); h.cyl(0, 0, 2.4, .78, .03, 12); h.pop()
    glow(h, '#ff3020'); h.ball(0, -.3, -1.35, .25, 8)
    rig('drone', h, ground=None)

# ------------------------------------------------------------------ objectives
@model
def cache():
    h = Model('ca')
    for i, (x, y, z) in enumerate(((0, .6, 0), (1.8, .6, .4), (.8, 1.8, .2), (-1.6, .5, 1))): h.mat('#5d6446', WOOD); h.box(x, y, z, 1.6, 1.2 if i < 3 else 1, 1.2, bev=.05)
    steel(h); h.rod((-1, 0, -1), (-1, 5, -1), .06); glow(h, '#ffc040'); h.ball(-1, 5.1, -1, .22, 8)
    rig('cache', h, dist=1.5)

if __name__ == '__main__':
    for k, f in MODELS.items():
        if not ONLY or k in ONLY: f()
    save_pack(os.path.join(ROOT, 'models/vehicles.bin') if not ONLY else 'test.bin', OUT, {'rigs': RIGS})
