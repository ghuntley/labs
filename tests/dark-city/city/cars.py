"""Cars of the 1930s and 1940s, and the coachwork shared with trucks."""
import math
from bl import *
import bl

WHITE = 0xffffff
CHROME = ('chrome', 0xd0d0d0)
GLASS = ('glass', 0x101414)
PAINT = ('body', WHITE)
PAINT2 = ('body2', WHITE)
DARK = ('dark', 0x0c0c0c)


def wheel(m, name, at, r=0.36, w=0.17, white=False, hub=0x8a1a14, twin=False, cap=True, n=18):
    side = 1 if at[0] > 0 else -1
    ax = 'x' if side > 0 else '-x'
    if not hi():
        m.mat('rubber', 0x161616); m.lathe([(r * .98, -w / 2), (r, w / 2), (r * .6, w / 2)], 12, at, ax)
        m.mat('enamel', hub); m.lathe([(r * .6, w / 2), (0, w * .6)], 12, at, ax); return
    m.part(name, at, kind='wheel', r=r)
    for off in ([0, -w * 1.12] if twin else [0]):
        o = (at[0] + off * side, at[1], at[2]); h = w / 2
        m.mat('rubber', 0x181818)
        m.lathe([(r * .62, -h), (r * .88, -h), (r * .97, -h * .75), (r, -h * .35), (r, h * .35), (r * .97, h * .75), (r * .88, h), (r * .62, h)], n, o, ax, smooth=70)
        if white: m.mat('rubber', 0xb0aca0); m.lathe([(r * .84, h + .003), (r * .69, h + .005)], n, o, ax)
        m.mat('enamel', hub); m.lathe([(r * .64, h * .8), (r * .61, h * .98), (r * .55, h * .8), (r * .42, h * .62), (r * .3, h * .9), (0, h)], n, o, ax)
        if off == 0:
            m.mat('dark', 0x080808)
            for i in range(5):
                a = i * 2 * PI / 5; m.box((o[0] + side * h * .72, o[1] + math.cos(a) * r * .45, o[2] + math.sin(a) * r * .45), (.012, .035, .07), rx=a)
            if cap:
                m.mat(*CHROME); m.lathe([(r * .40, h * .7), (r * .38, h * .95), (r * .28, h * 1.2), (r * .14, h * 1.38), (0, h * 1.42)], 16, o, ax, smooth=80)
            else:
                m.mat('steel', 0x777777); m.cyl((o[0] + side * h * .8, o[1], o[2]), r * .22, h * .5, 10, axis=ax)
        m.mat('dark', 0x0a0a0a); m.lathe([(0, -h * .8), (r * .62, -h * .8)], 8, o, ax)
    m.part('body')


def lamp(m, at, r, axis='z', col=0xffeccc, ch='head', depth=0.2, shell=CHROME, rim=True):
    """A round lamp in a pod. `at` is the centre of the lens."""
    sg = -1 if axis[0] == '-' else 1; a = 'xyz'.index(axis[-1])
    def off(d): p = list(at); p[a] += d * sg; return tuple(p)
    if shell: m.mat(*shell); m.lathe([(0, 0), (r * .55, depth * .25), (r * .95, depth * .7), (r * 1.08, depth)] if hi() else [(r * .8, 0), (r * 1.08, depth)], 16 if hi() else 10, off(-depth), axis, smooth=80)
    if rim and hi(): m.mat(*CHROME); m.lathe([(r * 1.1, 0), (r * 1.12, .02), (r * .95, .035)], 16, off(-.01), axis, smooth=80)
    m.mat('lamp', col, ch); m.lathe([(r * .97, 0), (r * .7, r * .18), (0, r * .28)] if hi() else [(r, 0), (0, r * .2)], 16 if hi() else 10, off(.015), axis, smooth=80)


def bumper(m, z, y, hw, s=1, wrap=.22, h=.14, guards=(.42,), mat=CHROME):
    m.mat(*mat)
    pts = [(x, y, z - s * wrap * (abs(x) / hw) ** 4) for x in lin(-hw, hw, 16 if hi() else 4)]
    prof = ((-.02, -h / 2), (.03, -h * .42), (.05, -h * .1), (.05, h * .1), (.03, h * .42), (-.02, h / 2)) if hi() else ((-.02, -h / 2), (.05, 0), (-.02, h / 2))
    m.loft([[(p[0], p[1] + dy, p[2] + dz * s) for dz, dy in prof] for p in pts], smooth=60)
    if hi():
        for g in guards:
            for sx in (-1, 1): m.box((sx * g, y + .03, z + s * .04 - s * wrap * (g / hw) ** 4), (.07, h * 1.8, .1), bevel=.03, bseg=2)


def cabin(m, base, top, y0, y1, rise, cells, paint=PAINT, lining=('cloth', 0x4a4238, 'in'), bow=.025, trim=None, flat=.7):
    """Greenhouse between two plan outlines. base/top: fn(t)->(x, z) for t in 0..1 around the right half, front centre to rear centre.
    cells: [(t0, t1, kind, opts)] kind 'g' glass or 'p' panel. Returns the surface function."""
    zc = (base(0)[1] + base(1)[1]) / 2
    def S(t, v, o=0.0, side=1):
        b, q = base(t), top(t)
        x, z = mix(b[0], q[0], v), mix(b[1], q[1], v)
        dx, dz = x, (z - zc) * .6; l = math.hypot(dx, dz) or 1
        k = bow * math.sin(PI * min(1, max(0, v))) + o
        return (side * (x + dx / l * k), mix(y0, y1, v), z + dz / l * k)
    inside = (0, y0 - .2, zc)
    m.both()
    for (t0, t1, kind, *rest) in cells:
        o = rest[0] if rest else {}
        if kind == 'g':
            m.mat(*paint)
            m.pane(lambda t, v: S(t, v), t0, t1, 0, 1, inset=o.get('inset', (.012, .1)), r=o.get('r', .35), out=inside, frame=paint, glass=o.get('glass', GLASS),
                   recess=lambda t, v: S(t, v, -.012), trim=o.get('trim', trim), two=lining if hi() else None, k=o.get('k', 2), edge=o.get('edge', 2))
        else:
            m.mat(*o.get('paint', paint))
            m.surf(lambda a, b: S(mix(t0, t1, a), b), o.get('n', 3) if hi() else 1, 3 if hi() else 1, out=inside, two=lining if hi() else None)
    m.both(False)
    ts = sorted(set([0, 1] + [c[0] for c in cells] + [c[1] for c in cells] + [mix(c[0], c[1], i / 4) for c in cells for i in range(1, 4 if hi() else 1)]))
    ring = [S(t, 1) for t in ts] + [S(t, 1, side=-1) for t in reversed(ts[1:-1])]
    zr = (top(0)[1] + top(1)[1]) / 2
    prof = [(1, 0), (.985, .3), (.95, .55), (.88, .76), (.76, .9), (.55, .98), (.25, 1.0)] if hi() else [(1, 0), (.9, .7), (.5, 1)]
    rows = [[(p[0] * k, y1 + rise * h, zr + (p[2] - zr) * (1 - (1 - k) * flat)) for p in ring] for k, h in prof]
    m.mat(*paint); m.skin(rows, close=True, out=(0, y0 - 1, zr), smooth=80, two=lining if hi() else None)
    m.poly(rows[-1], out=(0, y0 - 1, zr), smooth=80)
    if hi():
        m.mat(*lining); m.poly([(p[0], p[1] - .015, p[2]) for p in rows[-1]], out=(0, y1 + 5, zr))
    return S


def outline(hw, zf, zr, rf=.2, rr=.25, bowf=.06, bowr=.08, taper=0.0):
    """Half plan of a cabin as fn(t): t=0 front centre, .25 front corner, .75 rear corner, 1 rear centre."""
    def end(u, w, r, bow):
        a = u * PI / 2
        return w * math.sin(a) ** .8, bow * u * u + (r - bow) * (1 - math.cos(a)) ** 1.6
    def f(t):
        if t < .25: x, d = end(t / .25, hw, rf, bowf); return (x, zf - d)
        if t > .75: x, d = end((1 - t) / .25, hw - taper, rr, bowr); return (x, zr + d)
        u = (t - .25) / .5
        return (hw - taper * u + .015 * math.sin(PI * u), mix(zf - rf, zr + rr, u))
    f.at = lambda z: .25 + .5 * ((zf - rf) - z) / ((zf - rf) - (zr + rr))
    return f


def hull(m, zs, sec, pick, doors=(), lining=('cloth', 0x3a3028), smooth=55, caps=True, mid=.65, bend=None):
    """Lower body from sections. sec(z) -> [(x, y)] bottom centre to top centre.
    pick(z, i, n) -> finish or False. doors: [(name, side, z0, z1, i0, i1)] cut from the skin and hinged at z1."""
    secs = [sec(z) for z in zs]; n = len(secs[0])
    for side in (1, -1):
        B = bend or (lambda x, y, z: z)
        rows = [[(side * x, y, B(x, y, z)) for x, y in sc] for z, sc in zip(zs, secs)]
        def sel(j, i, c):
            z = (zs[j] + zs[j + 1]) / 2
            for d in doors:
                if d[1] == side and d[2] < z < d[3] and d[4] <= i < d[5]: return False
            return pick(z, i, n)
        out = lambda c: Vector((c.x, (c.y - mid) * .5, 0))
        m.skin(rows, sel, out=out, smooth=smooth)
        for (nm, sd, z0, z1, i0, i1) in doors:
            if sd != side: continue
            js = [j for j, z in enumerate(zs) if z0 - 1e-4 <= z <= z1 + 1e-4]
            hx = side * max(p[0] for p in secs[js[-1]][i0:i1 + 1])
            m.part(nm, (hx, mid, z1), kind='door', side=side, parent='body')
            sub = [[rows[j][i] for i in range(i0, i1 + 1)] for j in js]
            m.skin(sub, lambda j, i, c: pick(c.z, i + i0, n), out=out, smooth=smooth, two=(*lining, 'in'))
            m.mat(*pick((z0 + z1) / 2, i0, n))
            for edge in (sub[0], sub[-1], [r[-1] for r in sub], [r[0] for r in sub]):
                m.skin([edge, [(p[0] - side * .04, p[1], p[2]) for p in edge]], out=(hx, mid, (z0 + z1) / 2), smooth=0)
            m.part('body')
    if caps:
        B = bend or (lambda x, y, z: z)
        for sc, z, sg in ((secs[0], zs[0], -1), (secs[-1], zs[-1], 1)):
            m.mat(*(pick(z, n - 3, n) or PAINT))
            ring = [(x, y, B(x, y, z)) for x, y in sc] + [(-x, y, B(x, y, z)) for x, y in reversed(sc[1:-1])]
            cy = sum(p[1] for p in ring) / len(ring)
            m.skin([ring, [(p[0] * .6, cy + (p[1] - cy) * .6, B(p[0] * .6, cy, z) + sg * .01) for p in ring], [(p[0] * .05, cy + (p[1] - cy) * .05, B(0, cy, z) + sg * .015) for p in ring]], close=True, out=away((0, 0, sg)), smooth=40)
    return secs


def bender(zr, zf, hw, kf=.15, kr=.12, reach=.6):
    """Sweeps the corners of nose and tail back toward the middle."""
    def B(x, y, z):
        u = min(1.2, abs(x) / hw) ** 2.5
        return z - kf * u * sstep(zf - reach, zf, z) + kr * u * sstep(zr + reach, zr, z)
    return B


def stations(a, b, n, extra=()):
    zs = [a + (b - a) * ((0.5 - 0.5 * math.cos(PI * i / n)) * .6 + .4 * i / n) for i in range(n + 1)]
    ex = sorted(e for e in extra if a + .01 < e < b - .01)
    zs = [z for z in zs[1:-1] if all(abs(z - e) > .03 for e in ex)]
    out = []
    for z in sorted([a, b] + zs + ex):
        if not out or z - out[-1] > 1e-3: out.append(z)
    return out


def arch(z, zc, r, yc, y0):
    d = abs(z - zc)
    return max(y0, yc + math.sqrt(max(0, r * r - d * d))) if d < r else y0


def arch_st(zc, r, n=8):
    n = n if hi() else 4
    return [zc - r - .012] + [zc - r * math.cos(PI * i / n) * .995 for i in range(n + 1)] + [zc + r + .012]


def bez(a, b, c, n):
    return [tuple((1 - t) ** 2 * a[k] + 2 * (1 - t) * t * b[k] + t * t * c[k] for k in range(2)) for t in lin(0, 1, n)]


def slab(w, y0, y1, yb=None, rt=.10, tuck=.06, crown=.04, bulge=.015, inner=None):
    """Slab-sided section of 12 points: 0 floor, 1-2 well, 3 sill, 4-6 side, 7-9 shoulder, 10-11 deck. yb lifts the sill over a wheel."""
    yb = y0 if yb is None else yb
    h = y1 - y0; rt = min(rt, h * .5, w * .5)
    inner = w - .32 if inner is None else inner
    yb = min(yb, y1 - rt - .06)
    ys = y1 - rt
    def sx(y):
        t = min(1, max(0, (y - y0) / max(ys - y0, 1e-3)))
        return w - tuck * (1 - t) ** 2.2 + bulge * math.sin(PI * t) - .01 * t
    p = [(0, y0), (inner, y0), (inner + .01, yb + .002), (sx(yb) - .03, yb)]
    for t in (.12, .5, 1.0):
        y = mix(yb, ys, t); p.append((sx(y), y))
    x0 = sx(ys)
    p += bez((x0, ys), (x0 - .005, y1), (x0 - rt, y1), 3)[1:]
    xd = x0 - rt
    p += [(xd * .6, y1 + crown * .7), (0, y1 + crown)]
    return p


def seats(m, zs, hip, w, col=0x4a3a30, floor=.3, back=.62, x=0.0):
    m.inside = True
    for z in zs:
        m.mat('cloth', col)
        m.box((x, hip - .13, z + .04), (w, .16, .5), bevel=.05, bseg=2)
        m.box((x, hip + back / 2 - .12, z - .27), (w, back, .13), bevel=.05, bseg=2, rx=-.2)
        m.mat('dark', 0x141210); m.box((x, (floor + hip - .2) / 2, z), (w * .95, max(.02, hip - .2 - floor), .4))
    m.inside = False


def steer(m, at, r=.19, tilt=-1.05):
    m.inside = True; m.mat('dark', 0x1c1a18); m.push(T(*at, rx=tilt))
    m.hoop((0, 0, 0), r, .014, 20, m=4)
    m.rod((0, 0, 0), (0, -.45, 0), .025); m.rod((-r, 0, 0), (r, 0, 0), .012); m.rod((0, 0, 0), (0, 0, r), .012); m.cyl((0, -.02, 0), .05, .05, 10)
    m.pop(); m.inside = False


def interior(m, z0, z1, w, floor, belt, col=0x3a3028, walls=True):
    m.inside = True
    m.mat('dark', 0x1a1614); m.poly([(-w, floor, z0), (w, floor, z0), (w, floor, z1), (-w, floor, z1)], out=away((0, 1, 0)))
    m.mat('cloth', col)
    for z, sg in ((z0, 1), (z1, -1)): m.poly([(-w, floor, z), (w, floor, z), (w, belt, z), (-w, belt, z)], out=away((0, 0, sg)))
    if walls:
        m.both(); m.poly([(w, floor, z0), (w, floor, z1), (w, belt, z1), (w, belt, z0)], out=away((-1, 0, 0))); m.both(False)
    m.inside = False


# ====================================================================== cars
SEAT_F, SEAT_R, SEAT_X = 0.1, -0.9, 0.4


def car50(name, kind='sedan'):
    """Slab-sided saloon of 1949."""
    m = Model(name)
    L, W, H = 4.95, 1.9, 1.66
    hw = W / 2 - .02; zf, zr = L / 2 - .1, -L / 2 + .1
    r = .36; axf, axr = 1.52, -1.45; ra = r + .05
    belt, sill, hip = 1.02, .27, .56
    cowl, back = .80, -1.62
    Wd = curve([(zr, hw * .9), (zr + .25, hw * .98), (back, hw), (cowl, hw), (zf - .3, hw * .99), (zf, hw * .93)])
    Y1 = curve([(zr, .84), (zr + .3, .94), (back, belt - .01), (cowl, belt), (zf - .4, belt - .04), (zf, belt - .09)])
    Y0 = curve([(zr, .40), (zr + .5, sill + .03), (cowl, sill), (zf - .3, sill + .03), (zf, .36)])
    def sec(z):
        yb = max(arch(z, axf, ra, r, Y0(z)), arch(z, axr, ra * .98, r - (.1 if kind == 'sedan' else 0), Y0(z)))
        cr = .05 if (z > cowl + 1e-3 or z < back - 1e-3) else .0
        return slab(Wd(z), Y0(z), Y1(z), yb, rt=.13 if z > cowl + .2 else .09, tuck=.07, crown=cr, inner=hw - .34)
    d0, d1, d2 = .66, -.36, -1.0
    zs = stations(zr, zf, 22 if hi() else 6, [cowl, back, d0, d1] + arch_st(axf, ra) + arch_st(axr, ra * .98))
    cab = kind == 'cab'
    def pick(z, i, n):
        if i >= 9 and back < z < cowl: return False if hi() else PAINT
        return DARK if i <= 2 else PAINT
    doors = [('doorL', 1, d1, d0, 4, 9), ('doorR', -1, d1, d0, 4, 9)] if hi() else []
    B = bender(zr, zf, hw, .16, .14)
    hull(m, zs, sec, pick, doors, bend=B)

    top = PAINT2 if kind == 'police' else PAINT
    base = outline(hw - .09, cowl + .02, back - .02, rf=.22, rr=.30, bowf=.10, bowr=.10, taper=.02)
    tp = outline(hw - .22, cowl - .34, back + .36, rf=.20, rr=.26, bowf=.08, bowr=.08, taper=.03)
    tb = base.at(d1)
    S = cabin(m, base, tp, belt - .015, H - .13, .13, [
        (0, .215, 'g', dict(inset=(.004, .09), r=(.02, .12), edge=3)),
        (.215, .27, 'p'),
        (.27, tb - .008, 'g', dict(inset=(.008, .09), r=(.015, .12))),
        (tb - .008, tb + .012, 'p', dict(n=1)),
        (tb + .012, .70, 'g', dict(inset=(.008, .09), r=(.02, .14))),
        (.70, .80, 'p'),
        (.80, 1, 'g', dict(inset=(.003, .14), r=(.03, .16), edge=3)),
    ], paint=top, trim=(*CHROME, .009))

    def fx(z, y):
        sc = sec(z)
        for (xa, ya), (xb, yb_) in zip(sc[3:9], sc[4:10]):
            if ya <= y <= yb_: return mix(xa, xb, (y - ya) / max(yb_ - ya, 1e-6))
        return Wd(z) - .05
    def strip(z0, z1, y0, y1, side, o=.006, n=6, mat=CHROME):
        m.mat(*mat); m.surf(lambda a, b: (lambda z, y: (side * (fx(z, y) + o), y, z))(mix(z0, z1, a), mix(y0, y1, b)), n if hi() else 2, 1, out=away((side, 0, 0)), smooth=60)
    for side, dn in ((1, 'doorL'), (-1, 'doorR')):
        for z0, z1, pt in [(zr + .25, d1, 'body'), (d1, d0, dn if hi() else 'body'), (d0, zf - .25, 'body')]:
            m.part(pt)
            if cab: strip(z0, z1, .80, .89, side, mat=('checker', WHITE), n=10)
            elif hi(): strip(z0, z1, .80, .825, side, n=10)
        m.part('body')
        if hi():
            hy = .76 if cab else .86
            for z in (d0, d1, d2 + .02): strip(z - .006, z + .006, .40 if z > d2 + .1 else .62, .90, side, .008, 1, ('dark', 0x050505))
            m.mat(*CHROME); m.box((side * (fx(d2 + .16, hy) + .015), hy, d2 + .16), (.03, .025, .13), bevel=.01)
            m.part(dn); m.box((side * (fx(d1 + .14, hy) + .015), hy, d1 + .14), (.03, .025, .13), bevel=.01); m.part('body')
            m.rod((side * (hw - .12), belt, cowl - .25), (side * (hw + .02), belt + .1, cowl - .28), .012, 4); m.cyl((side * (hw + .03), belt + .12, cowl - .31), .055, .03, 10, axis='z')
            if kind == 'police': m.label('POLICE', (side * (fx(.15, .62) + .02), .62, .15), .62, .14, side * PI / 2, part=dn, color=0xe8e8e0, font='sans')
            m.mat('dark', 0x111111); m.rod(S(.06, .1, .01, side), S(.15, .55, .01, side), .008, 4)

    nz_ = lambda x, o=0: B(x, 0, zf) + o
    m.mat('dark', 0x070707); m.surf(lambda a, b: (lambda x: (x, mix(.50, .70, b), nz_(x, .02)))(mix(-.62, .62, a) * (1 - .08 * abs(b - .5) * 2)), 8 if hi() else 2, 1, out=away((0, 0, 1)))
    m.mat(*CHROME)
    for y in ((.50, .565, .635, .70) if hi() else (.60,)):
        m.tube([(x, y, nz_(x, .035)) for x in lin(-.62, .62, 8 if hi() else 2)], .016 if hi() else .03, 5)
    if hi():
        for x in lin(-.45, .45, 6): m.box((x, .60, nz_(x, .035)), (.025, .2, .03))
        m.tube([(0, Y1(z) + .052, z) for z in lin(cowl + .15, zf - .05, 8)], .01, 4)
        m.prism([(zf - .35, Y1(zf - .35) + .05), (zf - .15, Y1(zf - .15) + .05), (zf - .3, Y1(zf - .3) + .11)], -.01, .01, 'zy')
        m.box((0, .76, zr - .015), (.2, .03, .03))
    hp = (.70, .81, nz_(.70, .03))
    m.both(); lamp(m, hp, .1, depth=.3, shell=PAINT)
    tlp = (.70, .74, B(.70, 0, zr) - .02)
    lamp(m, tlp, .065, '-z', 0xff1a0c, 'tail', depth=.15)
    m.both(False)
    bumper(m, zf + .05, .40, hw, 1); bumper(m, zr - .05, .40, hw, -1)
    m.mat('matte', 0xa89c78); m.box((0, .62, zr - .012), (.32, .16, .02)); m.box((0, .36, zf + .11), (.32, .14, .02))
    finish_car(m, kind, L, W, H, hip, cowl, back, belt, hw, r, axf, axr, hp, tlp, white=kind == 'sedan', hub=0x3a3a38 if kind != 'cab' else 0x6a1810, roofz=-.1, iw=hw - .14)
    return m


def finish_car(m, kind, L, W, H, hip, cowl, back, belt, hw, r, axf, axr, hp, tlp, white=False, hub=0x333333, roofz=0.0, wx=None, iw=None):
    iw = iw or hw - .2
    if hi():
        interior(m, back + .05, cowl - .02, iw, .32, belt - .02, 0x3a3028)
        m.inside = True
        m.mat('wood' if kind == 'sedan' else 'enamel', 0x4a2c18 if kind == 'sedan' else 0x2a2826); m.box((0, belt - .08, cowl - .14), (iw * 2, .18, .26), bevel=.03)
        m.mat('enamel', 0xb8b0a0); m.cyl((SEAT_X, belt - .08, cowl - .27), .05, .01, 12, axis='-z'); m.cyl((SEAT_X - .14, belt - .08, cowl - .27), .035, .01, 10, axis='-z')
        m.inside = False
        seats(m, (SEAT_F, SEAT_R), hip, iw * 1.9, 0x4c3c32 if kind != 'cab' else 0x3c2a22)
        steer(m, (SEAT_X, belt - .02, SEAT_F + .42))
        m.mat('dark', 0x222222); m.box((0, H - .26, cowl - .45), (.18, .05, .02))
    else:
        m.mat('dark', 0x151210); m.box((0, belt + .1, SEAT_F - .3), (1.2, .25, .1)); m.box((0, belt + .1, SEAT_R - .3), (1.2, .25, .1))
    if kind == 'cab':
        m.mat('iron', 0x222222); m.box((0, H, roofz), (.5, .05, .2))
        m.mat('lamp', 0xffd890, 'sign'); m.push(0, H + .02, roofz); m.prism([(-.28, 0), (.28, 0), (.22, .17), (-.22, .17)], -.08, .08, bevel=.015); m.pop()
        m.label('TAXI', (0, H + .105, roofz + .085), .38, .12, 0, dark=1); m.label('TAXI', (0, H + .105, roofz - .085), .38, .12, PI, dark=1)
    if kind == 'police':
        m.mat(*CHROME); m.cyl((0, H - .02, roofz), .12, .06, 14)
        m.mat('lamp', 0xff1808, 'a'); m.lathe([(.1, 0), (.1, .1), (.07, .16), (0, .18)], 14, (0, H + .04, roofz), smooth=80)
        sp = (hw - .02, belt + .22, cowl - .12)
        lamp(m, sp, .08, depth=.18); m.mat(*CHROME); m.rod((hw - .14, belt - .02, cowl - .18), (sp[0], sp[1] - .05, sp[2] - .1), .015)
        if hi(): m.mat('iron', 0x222222); m.rod((-hw + .2, belt - .08, -L / 2 + .6), (-hw + .2, H + .5, -L / 2 + .5), .006, 4)
    wx = wx or hw - .13
    if hi():
        m.mat(*DARK)
        for z in (axf, axr): m.rod((-wx, r, z), (wx, r, z), .04, 6)
    for nm, x, z in (('wheelFL', 1, axf), ('wheelFR', -1, axf), ('wheelRL', 1, axr), ('wheelRR', -1, axr)):
        wheel(m, nm, (x * wx, r, z), r, .17, white=white, hub=hub)
    m.meta.update(seats=[[SEAT_X, hip, SEAT_F], [-SEAT_X, hip, SEAT_F], [SEAT_X, hip, SEAT_R], [-SEAT_X, hip, SEAT_R]], size=[W, H, L],
                  heads=[[hp[0], hp[1], hp[2]], [-hp[0], hp[1], hp[2]]], tails=[[tlp[0], tlp[1], tlp[2]], [-tlp[0], tlp[1], tlp[2]]],
                  exits=[[hw + .6, 0, SEAT_F], [-hw - .6, 0, SEAT_F], [hw + .6, 0, SEAT_R], [-hw - .6, 0, SEAT_R]], cabinLight=[0, H - .3, -.4])


def winged(w, y0, y1, fw, fy, yb, k=1.0, rt=.12, crown=.05, well=.5):
    """Section of 17 points with a wing. w, y1: body; fw, fy: outer edge and top of the wing; yb: sill over the wheel.
    k blends from plain body (0) to full wing (1)."""
    yb = min(yb, fy - .08)
    inner = min(well, w - .1)
    xo = mix(w - .04, fw, k); yo = mix(y0 + .02, yb, k); yt = mix(y0 + .12, fy, k)
    xm = mix(w - .02, (w + fw) / 2 + .02, k)
    p = [(0, y0), (inner, y0), (inner + .01, max(yo, y0 + .005))]
    p += [(xo - .05, yo), (xo, mix(yo, yt, .35)), (xo - .02, mix(yo, yt, .75)), (mix(xo, xm, .55), yt - .01), (xm, yt + .01 * k), (mix(w + .02, xm, .4), yt - .04 * k)]
    yv = max(yt - .07 * k, y0 + .14)
    ys = max(y1 - rt, yv + .04)
    p += [(w, yv), (w + .005, mix(yv, ys, .5)), (w - .01, ys)]
    p += bez((w - .01, ys), (w - .015, max(y1, ys + .02)), (w - .01 - rt, max(y1, ys + .02)), 3)[1:]
    yt2 = max(y1, ys + .02)
    p += [((w - rt) * .55, yt2 + crown * .75), (0, yt2 + crown)]
    return p


def car40(name, kind='sedan', old=False):
    """1941 saloon with flowing wings, or with old=True a 1936 car on separate mudguards."""
    m = Model(name)
    L, W, H = (4.85, 1.86, 1.74) if old else (5.0, 1.9, 1.68)
    hw = W / 2; zf, zr = L / 2 - .12, -L / 2 + (.25 if old else .12)
    r = .37 if old else .355; axf, axr = (1.55, -1.35) if old else (1.55, -1.42); ra = r + .07
    bw = .76 if old else .80
    belt, sill, hip = (1.06, .34, .60) if old else (1.03, .30, .57)
    cowl, back = .78, -1.52
    if old:
        Wd = curve([(zr, .45), (zr + .25, bw * .9), (back, bw), (cowl, bw), (cowl + .4, .56), (zf - .3, .40), (zf, .30)])
        Y1 = curve([(zr, .74), (zr + .25, .95), (back, belt), (cowl, belt + .02), (zf - .3, belt - .02), (zf, belt - .10)])
        Y0 = curve([(zr, .52), (zr + .4, sill + .04), (cowl, sill), (zf - .3, .48), (zf, .56)])
        FW = curve([(zr, .6), (axr - .7, hw * .9), (axr, hw), (axr + .7, hw * .97), (axf - .8, hw * .97), (axf, hw), (zf, hw * .9)])
        FY = curve([(zr, .5), (axr - .6, .62), (axr - .2, .93), (axr + .2, .92), (axr + .75, .40), (axf - .95, .40), (axf - .5, .72), (axf - .1, .95), (axf + .3, .90), (zf, .62)])
        K = curve([(zr, 0), (axr - .78, 0), (axr - .55, 1), (zf, 1)])
    else:
        Wd = curve([(zr, .55), (zr + .3, bw * .92), (back, bw), (cowl, bw), (cowl + .45, .64), (zf - .3, .56), (zf, .46)])
        Y1 = curve([(zr, .74), (zr + .3, .92), (back, belt - .01), (cowl, belt + .02), (zf - .35, belt - .04), (zf, belt - .16)])
        Y0 = curve([(zr, .46), (zr + .5, sill + .03), (cowl, sill), (zf - .3, .36), (zf, .42)])
        FW = curve([(zr, .7), (axr - .6, hw * .95), (axr, hw), (axr + .8, bw + .03), (axf - 1.0, bw + .03), (axf - .3, hw), (axf + .4, hw), (zf, hw * .92)])
        FY = curve([(zr, .55), (axr - .5, .80), (axr, .92), (axr + .8, .62), (axf - 1.1, .60), (axf - .4, .88), (axf + .2, .93), (zf, .80)])
        K = curve([(zr, .3), (axr - .6, 1), (axr + .5, 1), (axr + .95, .25), (axf - 1.3, .25), (axf - .7, 1), (zf, 1)])
    def sec(z):
        y0 = Y0(z); yb = max(arch(z, axf, ra, r, y0), arch(z, axr, ra, r, y0))
        if old and K(z) > .5: yb = max(yb, FY(z) - .16)
        return winged(Wd(z), y0, Y1(z), FW(z), max(FY(z), yb + .1), yb, min(1, max(0, K(z))), rt=.10 if z < cowl + .1 else .16, crown=0 if back - 1e-3 < z < cowl + 1e-3 else .05, well=.25 if old else .4)
    d0, d1 = .66, -.36
    zs = stations(zr, zf, 34 if hi() else 10, [cowl, back, d0, d1] + arch_st(axf, ra) + arch_st(axr, ra))
    def pick(z, i, n):
        if i >= 14 and back < z < cowl: return False if hi() else PAINT
        if i <= 2: return DARK
        if old and 5 <= i <= 7 and abs(z - (axf + axr) / 2) < .6: return ('rubber', 0x161616)
        return PAINT
    doors = [('doorL', 1, d1, d0, 9, 14), ('doorR', -1, d1, d0, 9, 14)] if hi() else []
    B = bender(zr, zf, hw, .06 if old else .2, .12)
    hull(m, zs, sec, pick, doors, smooth=60, bend=B)

    top = PAINT2 if kind == 'police' else PAINT
    rf, rr = (.16, .25) if old else (.24, .36)
    base = outline(bw - .09, cowl + .02, back - .02, rf=rf, rr=rr, bowf=.06 if old else .12, bowr=.1, taper=.03)
    tp = outline(bw - .20, cowl - (.16 if old else .32), back + (.22 if old else .42), rf=rf, rr=rr * .9, bowf=.05 if old else .1, bowr=.1, taper=.04)
    rise = .14 if old else .16
    tb = base.at(d1)
    cabin(m, base, tp, belt - .015, H - rise, rise, [
        (0, .012, 'p', dict(n=1)), (.012, .21, 'g', dict(inset=(.006, .1), r=(.02, .14), edge=3)),
        (.21, .275, 'p'),
        (.275, tb - .01, 'g', dict(inset=(.008, .1), r=(.02, .16))),
        (tb - .01, tb + .012, 'p', dict(n=1)),
        (tb + .012, .68, 'g', dict(inset=(.008, .1), r=(.03, .2))),
        (.68, .84, 'p', dict(n=5)),
        (.84, .99, 'g', dict(inset=(.006, .2), r=(.03, .2))), (.99, 1, 'p', dict(n=1)),
    ], paint=top, trim=(*CHROME, .008), bow=.035)

    if hi():
        m.mat(*CHROME)
        for side, dn in ((1, 'doorL'), (-1, 'doorR')):
            y = belt - .2 if not old else belt - .16
            m.tube([(side * (Wd(z) + .01), y, z) for z in lin(d0, zf - .3, 10)], .01, 4)
            m.tube([(side * (Wd(z) + .01), y, z) for z in lin(back - .2, d1, 8)], .01, 4)
            m.box((side * (bw + .02), belt - .12, d1 - .14), (.03, .022, .12), bevel=.008)
            m.part(dn); m.tube([(side * (bw + .012), y, z) for z in lin(d1, d0, 3)], .01, 4); m.box((side * (bw + .02), belt - .12, d1 + .14), (.03, .022, .12), bevel=.008); m.part('body')
            m.mat('dark', 0x050505)
            for z in (d0, d1, -.9): m.rod((side * (bw + .008), .5, z), (side * (bw - .004), belt - .1, z), .006, 3)
            m.mat(*CHROME)
            for i in range(4 if not old else 7):
                z = cowl + .55 + i * (.16 if not old else .07)
                m.box((side * (Wd(z) + .006), belt - .27, z), (.012, .02 if not old else .12, .12 if not old else .02))
            m.rod((side * (bw - .1), belt, cowl - .22), (side * (bw + .06), belt + .1, cowl - .25), .01, 4); m.cyl((side * (bw + .07), belt + .12, cowl - .28), .05, .025, 10, axis='z')
        m.tube([(0, Y1(z) + .052, z) for z in lin(cowl + .15, zf - .08, 8)], .01, 4)
        m.prism([(zf - .4, Y1(zf - .4) + .05), (zf - .2, Y1(zf - .2) + .05), (zf - .34, Y1(zf - .3) + .12)], -.008, .008, 'zy')

    if old:
        g = [(-.22, .60), (.22, .60), (.23, .86), (.17, .95), (0, 1.0), (-.17, .95), (-.23, .86)]
        m.mat(*CHROME); m.prism([(x * 1.12, .8 + (y - .8) * 1.08) for x, y in g], zf - .1, zf + .02, bevel=.015)
        m.mat('dark', 0x060606); m.prism(g, zf - .05, zf + .026)
        m.mat(*CHROME)
        if hi():
            for i in range(-6, 7): m.box((i * .032, .79, zf + .03), (.012, .38 - max(0, abs(i) - 3) * .03, .015))
        hp = (.55, 1.0, axf + .40)
        m.both(); lamp(m, hp, .105, depth=.24, shell=PAINT); m.mat('iron', 0x202020); m.rod((.36, .9, hp[2] - .18), (hp[0], hp[1] - .06, hp[2] - .18), .025)
        tlp = (.80, .70, axr - .6); lamp(m, tlp, .05, '-z', 0xff1a0c, 'tail', depth=.12); m.both(False)
        bumper(m, zf + .07, .45, hw - .02, 1, h=.1, wrap=.15); bumper(m, -L / 2 + .05, .45, hw - .02, -1, h=.1, wrap=.15)
        m.mat('iron', 0x202020); m.both(); m.box((.4, .45, zf - .1), (.04, .04, .4)); m.box((.4, .45, zr), (.04, .04, .45)); m.both(False)
        m.mat('rubber', 0x181818); m.lathe([(.2, 0), (.33, .02), (.35, .1), (.33, .18), (.2, .2)], 16, (0, .82, zr - .16), 'z', smooth=70)
        m.mat(*PAINT); m.lathe([(.3, 0), (.2, .03), (0, .05)], 16, (0, .82, zr - .15), '-z')
    else:
        nz_ = lambda x, o=0: B(x, 0, zf) + o
        gw = lambda y: mix(.58, .34, sstep(.62, .80, y))
        m.mat('dark', 0x060606); m.surf(lambda a, b: (lambda y: (mix(-1, 1, a) * gw(y), y, nz_(mix(-1, 1, a) * gw(y), .02)))(mix(.50, .80, b)), 8 if hi() else 2, 4 if hi() else 1, out=away((0, 0, 1)))
        m.mat(*CHROME)
        for i in range(6 if hi() else 2):
            y = .52 + i * (.052 if hi() else .16); wd = gw(y)
            m.tube([(x, y, nz_(x, .04)) for x in lin(-wd, wd, 8 if hi() else 2)], .015 if hi() else .03, 5)
        if hi(): m.box((0, .65, zf + .045), (.03, .3, .03))
        hp = (.72, .70, nz_(.72, .03))
        m.both(); lamp(m, hp, .1, depth=.3, shell=PAINT)
        tlp = (.78, .70, axr - .72); lamp(m, tlp, .055, '-z', 0xff1a0c, 'tail', depth=.15); m.both(False)
        bumper(m, zf + .07, .40, hw, 1); bumper(m, zr - .07, .42, hw, -1)
        m.mat('matte', 0xa89c78); m.box((0, .62, zr - .012), (.30, .15, .02))
    m.mat('matte', 0xa89c78); m.box((0, .40, zf + .13), (.30, .13, .02))
    finish_car(m, kind, L, W, H, hip, cowl, back, belt, hw, r, axf, axr, hp, tlp, white=not old, hub=0x7a1810 if old else 0x2c2c2a, roofz=-.2, wx=hw - .14, iw=bw - .08)
    return m
