"""Bus, trucks and subway car."""
import math
from bl import *
import bl
from cars import *


class Plan:
    """A rounded-rectangle plan walked by distance. s=0 at front centre, running toward +x, then back."""
    def __init__(s, hw, zf, zr, rf=.4, rr=.4):
        s.hw, s.zf, s.zr, s.rf, s.rr = hw, zf, zr, rf, rr
        s.a = hw - rf; s.b = rf * PI / 2; s.c = (zf - rf) - (zr + rr); s.d = rr * PI / 2; s.e = hw - rr
        s.len = s.a + s.b + s.c + s.d + s.e
        s.side0, s.side1 = s.a + s.b, s.a + s.b + s.c

    def at(s, t, o=0.0):
        """(x, z, nx, nz) at distance t on the +x half."""
        if t <= s.a: return (t, s.zf + o, 0, 1)
        t -= s.a
        if t <= s.b: a = t / s.rf; n = (math.sin(a), math.cos(a)); return (s.a + n[0] * (s.rf + o), s.zf - s.rf + n[1] * (s.rf + o), *n)
        t -= s.b
        if t <= s.c: return (s.hw + o, s.zf - s.rf - t, 1, 0)
        t -= s.c
        if t <= s.d: a = t / s.rr; n = (math.cos(a), -math.sin(a)); return (s.e + n[0] * (s.rr + o), s.zr + s.rr + n[1] * (s.rr + o), *n)
        t -= s.d
        return (max(0, s.e - t), s.zr - o, 0, -1)

    def z(s, z): return s.side0 + (s.zf - s.rf - z)
    def P(s, t, y, o=0.0, side=1):
        x, z, _, _ = s.at(t, o); return (side * x, y, z)
    def N(s, t, side=1):
        _, _, nx, nz = s.at(t); return (side * nx, 0, nz)
    def samples(s, t0=0, t1=None, step=1.0, extra=()):
        t1 = s.len if t1 is None else t1
        cuts = [0, s.a, s.side0, s.side1, s.side1 + s.d, s.len]; out = {t0, t1}
        for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
            n = (4 if hi() else 2) if i in (1, 3) else max(1, int(math.ceil((b - a) / step)))
            for k in range(n + 1):
                t = a + (b - a) * k / n
                if t0 < t < t1: out.add(t)
        for t in extra:
            if t0 < t < t1: out.add(t)
        return sorted(out)


def band(m, plan, side, ts, ys, pick, o=0.0, two=None, smooth=40):
    """Wall strip over samples ts and heights ys. ys may be fn(t)->[y]. pick(j, i, c)."""
    Y = ys if callable(ys) else (lambda t: ys)
    O = o if callable(o) else (lambda y: o)
    rows = [[plan.P(t, y, O(y), side) for y in Y(t)] for t in ts]
    m.skin(rows, pick, out=lambda c: Vector((c.x, 0, c.z - max(plan.zr + plan.hw, min(plan.zf - plan.hw, c.z)))), smooth=smooth, two=two)


def cell(m, plan, side, t0, t1, y0, y1, frame, inset=(.07, .07), r=.08, glass=GLASS, two=None, trim=None, o=0.0, k=2):
    f = lambda t, y: plan.P(t, y, o, side)
    curved = any(t0 < c < t1 for c in (plan.a, plan.side0, plan.side1, plan.side1 + plan.d)) or (plan.a <= (t0 + t1) / 2 <= plan.side0) or (plan.side1 <= (t0 + t1) / 2 <= plan.side1 + plan.d)
    m.pane(f, t0, t1, y0, y1, inset=inset, r=(r, r), out=away(plan.N((t0 + t1) / 2, side)), frame=frame, glass=glass, recess=lambda t, y: plan.P(t, y, o - .025, side),
           two=two if hi() else None, trim=trim, k=k, edge=2 if curved else 0, smooth=40 if curved else 0)


def wall(m, plan, side, t0, t1, y0, y1, mat, two=None, o=0.0):
    band(m, plan, side, plan.samples(t0, t1, 3), [y0, y1], lambda j, i, c: mat, o=o, two=two if hi() else None)


def roof(m, plan, y, prof, mat, two=None, step=2.0):
    """prof: [(inset, rise)] from the eave inward."""
    ts = plan.samples(step=step if hi() else 20)
    ring = [(t, 1) for t in ts] + [(t, -1) for t in reversed(ts[1:-1])]
    def pt(t, sd, ins, h):
        x, z, nx, nz = plan.at(t)
        # pull toward the spine
        zc = max(plan.zr + plan.hw, min(plan.zf - plan.hw, z))
        k = max(0, 1 - ins / plan.hw)
        return (sd * x * k, y + h, zc + (z - zc) * k)
    rows = [[pt(t, sd, ins, h) for t, sd in ring] for ins, h in prof]
    m.mat(*mat); m.skin(rows, close=True, out=(0, y - 3, (plan.zf + plan.zr) / 2), smooth=70, two=two if hi() else None)


def plate(m, plan, y, mat, up=True, ins=0.0):
    ts = plan.samples(step=20)
    pts = [plan.P(t, y, -ins, 1) for t in ts] + [plan.P(t, y, -ins, -1) for t in reversed(ts[1:-1])]
    m.mat(*mat); m.poly(pts, out=away((0, 1 if up else -1, 0)))


def rail(m, plan, y, r, mat, o=.01, t0=0, t1=None, sides=(1, -1)):
    m.mat(*mat)
    for sd in sides: m.tube([plan.P(t, y, o, sd) for t in plan.samples(t0, t1, 4)], r, 4, caps=False)


# ====================================================================== bus
def bus(name='bus'):
    m = Model(name)
    L, W, H = 10.0, 2.5, 3.1
    hw = W / 2; zf, zr = 4.98, -4.95
    P = Plan(hw, zf, zr, .42, .5)
    r = .5; axf, axr = 2.55, -2.9; ra = .58
    floor, hip, sill, belt, eave, top = .62, 1.07, .36, 1.42, 2.42, 2.62
    LOW, UP, MID = ('body', WHITE), ('body2', WHITE), ('body2', 0xd8d8d8)
    LIN = ('enamel', 0xb8b09a, 'in')
    G = GLASS if hi() else ('lamp', 0x8a7a60, 'cabin')
    door = (3.35, 4.45)  # kerb side, -x

    for sd in (1, -1):
        arches = [P.z(z) for z in arch_st(axf, ra) + arch_st(axr, ra)]
        def ys(t):
            x, z, nx, _ = P.at(t)
            yb = sill
            if nx > .99: yb = max(arch(z, axf, ra, r, sill), arch(z, axr, ra, r, sill))
            return [yb, max(yb + .02, .62), max(yb + .04, .95), max(yb + .06, 1.02), max(yb + .08, 1.25), belt]
        def pick(j, i, c):
            if sd < 0 and door[0] < c.z < door[1] and hi(): return False
            return (LOW, LOW, UP, LOW, UP)[i]
        ts = P.samples(0, None, 1.5 if hi() else 5, arches + [P.z(door[0]), P.z(door[1])])
        band(m, P, sd, ts, ys, pick, two=('enamel', 0x5a6a58, 'in') if hi() else None)
        # wheel wells
        m.mat(*DARK)
        for zc in (axf, axr):
            m.surf(lambda a, b: (sd * mix(hw, hw - .6, b), r + math.sin(a * PI) * ra, zc + math.cos(a * PI) * ra), 8 if hi() else 3, 1, out=lambda c: Vector((0, r - c.y, zc - c.z)))
            m.poly([(sd * (hw - .6), sill, zc - ra)] + [(sd * (hw - .6), r + math.sin(a) * ra, zc + math.cos(a) * ra) for a in lin(PI, 0, 6)] + [(sd * (hw - .6), sill, zc + ra)], out=away((sd, 0, 0)))
        # glazing
        z0, z1 = zf - P.rf, zr + P.rr
        bays = [z0] + ([door[1]] if sd < 0 else []) + [door[0]] + [mix(door[0], z1 + .3, i / 7) for i in range(1, 8)] + [z1]
        for a, b in zip(bays, bays[1:]):
            if sd < 0 and abs(a - door[1]) < 1e-3:
                if not hi(): cell(m, P, sd, P.z(a), P.z(b), belt, eave, UP, glass=G)
                continue
            if a - b < .5: wall(m, P, sd, P.z(a), P.z(b), belt, eave, UP, LIN); continue
            cell(m, P, sd, P.z(a), P.z(b), belt, eave, UP, (.06, .07), .1, G, LIN, ('rubber', 0x151515, .015))
            if hi(): m.mat(*CHROME); m.box((sd * (hw - .02), eave - .32, (a + b) / 2), (.03, .03, a - b - .12))
        cell(m, P, sd, 0, P.a, belt, eave, UP, (.04, .06), .1, GLASS, LIN)
        cell(m, P, sd, P.a, P.side0, belt, eave, UP, (.06, .08), .08, GLASS, LIN)
        wall(m, P, sd, P.side1, P.side1 + P.d, belt, eave, UP, LIN)
        cell(m, P, sd, P.side1 + P.d, P.len, belt + .1, eave, UP, (.06, .08), .12, G, LIN); wall(m, P, sd, P.side1 + P.d, P.len, belt, belt + .1, UP, LIN)
        wall(m, P, sd, 0, P.len, eave, top, LOW, LIN)
        if hi():
            m.mat(*CHROME)
            for y in (.72, .78, .84):
                m.box((sd * (hw + .008), y, -.15), (.015, .025, 4.2))
            m.box((sd * (hw + .008), belt, -.6), (.02, .03, 7.6))
            m.label('CITY LINES', (sd * (hw + .015), 1.335, -.4), 2.6, .13, sd * PI / 2, color=0x1c2a22, font='deco')
    roof(m, P, top, [(-.0, 0), (.02, .12), (.08, .25), (.2, .36), (.45, .44), (1.25, .48)] if hi() else [(0, 0), (.15, .33), (1.25, .48)], UP, LIN)
    plate(m, P, sill + .02, DARK, up=False, ins=.02)

    # destination box standing proud of the brow
    m.mat(*LOW); m.box((0, 2.75, zf - .12), (2.1, .48, .3), bevel=.04)
    m.mat('dark', 0x0a0a0a); m.box((0, 2.75, zf + .035), (1.96, .38, .01))
    m.label('CITY CENTRE', (0, 2.75, zf + .045), 1.8, .26, 0, color=0xfff0c0, glow=1.6, key='route')
    for x in (-.3, 0, .3): m.mat('lamp', 0xffa030, 'head'); m.ball((x, 3.03, zf - .2), .05, 8)

    # front and rear fittings
    hp = (.78, .95, zf + .02); tlp = (.7, 1.0, zr - .02)
    m.both(); lamp(m, hp, .12, depth=.15); lamp(m, tlp, .07, '-z', 0xff1a0c, 'tail', depth=.1)
    if hi():
        m.mat(*CHROME); m.rod((hw, 2.2, zf - .5), (hw + .22, 2.2, zf - .3), .015); m.box((hw + .24, 2.05, zf - .3), (.04, .32, .16), bevel=.01)
        m.mat('dark', 0x111111); m.rod((.4, belt + .05, zf + .01), (.6, belt + .6, zf + .01), .012, 4)
    m.both(False)
    bumper(m, zf + .04, .5, hw, 1, wrap=.3, h=.2, guards=()); bumper(m, zr - .04, .5, hw, -1, wrap=.3, h=.2, guards=())
    m.mat(*CHROME)
    for i in range(5 if hi() else 1): m.box((0, .78 + i * .08, zf + .012), (.9 - i * .08, .03 if hi() else .2, .02))
    m.mat('dark', 0x0a0a0a)
    for i in range(6 if hi() else 1): m.box((0, .7 + i * .09, zr - .01), (1.1, .05 if hi() else .4, .02))

    seatlist = [[.6, hip, 3.8]]
    rows = [2.6, 1.8, 1.0, .2, -.6, -1.4, -2.2, -3.0, -3.8]
    for z in rows: seatlist += [[-.6, hip, z], [.6, hip, z]]
    if hi():
        m.inside = True
        plate(m, P, floor, ('matte', 0x3a3a34), ins=.03)
        for z in rows:
            for x in (-.72, .72): seats(m, [z], hip, .85, 0x3e5a48, floor, .6, x); m.inside = True
        seats(m, [3.8], hip, .5, 0x2a2a28, floor, .6, .6); m.inside = True
        steer(m, (.6, 1.45, 4.25), .24, -.5); m.inside = True
        m.mat('dark', 0x222222); m.box((0, 1.3, zf - .2), (1.9, .25, .3))
        m.mat(*CHROME)
        for x in (-.4, .4):
            m.rod((x, 2.45, -4.2), (x, 2.45, 3.2), .018)
            for z in (-3.4, -1.0, 1.4, 3.2): m.rod((x, 1.5, z), (x, 2.45, z), .018)
        m.rod((-.3, floor, 3.3), (-.3, 2.9, 3.3), .02); m.rod((-.3, floor, 4.5), (-.3, 2.9, 4.5), .02)
        m.inside = False
        m.mat('lamp', 0xfff0d8, 'cabin')
        for x in (-.7, .7): m.box((x, 2.93, -.3), (.12, .04, 8.0))
        # step well and folding doors
        m.mat('dark', 0x1a1a1a, 'in'); m.box((-hw + .3, .38, sum(door) / 2), (.6, .04, door[1] - door[0])); m.box((-hw + .5, .5, sum(door) / 2), (.2, .04, door[1] - door[0]))
        wd = (door[1] - door[0]) / 2
        for i, (hz, sg) in enumerate(((door[1], -1), (door[0], 1))):
            m.part(f'doorR{i}', (-hw + .03, 1.4, hz), kind='door', side=1 if sg < 0 else -1, open=1.45, parent='body')
            zc = hz + sg * wd / 2
            m.mat(*LOW); m.box((-hw + .03, .7, zc), (.04, .6, wd - .02))
            for e in (-1, 1): m.box((-hw + .03, 1.7, zc + e * (wd / 2 - .04)), (.04, 1.44, .06))
            m.box((-hw + .03, eave - .04, zc), (.04, .08, wd - .02)); m.box((-hw + .03, 1.6, zc), (.04, .05, wd - .02))
            m.mat(*GLASS); m.poly([(-hw + .03, 1.0, zc - wd / 2 + .06), (-hw + .03, 1.0, zc + wd / 2 - .06), (-hw + .03, eave - .08, zc + wd / 2 - .06), (-hw + .03, eave - .08, zc - wd / 2 + .06)], out=away((-1, 0, 0)))
        m.part('body')
    for nm, x, z, tw in (('wheelFL', 1, axf, False), ('wheelFR', -1, axf, False), ('wheelRL', 1, axr, True), ('wheelRR', -1, axr, True)):
        wheel(m, nm, (x * (hw - .17), r, z), r, .26, hub=0x8a8a80, twin=tw)
    m.meta.update(seats=seatlist, size=[W, H, L], heads=[list(hp), [-hp[0], hp[1], hp[2]]], tails=[list(tlp), [-tlp[0], tlp[1], tlp[2]]], exits=[[-hw - .8, 0, 3.9]],
                  glow=[1.1, 0xfff0dc], cabinLight=[0, 2.4, 0])
    return m


# ====================================================================== trucks
def truck(name='truck', kind='van'):
    m = Model(name)
    L, W, H = 6.5, 2.3, 2.8
    hw = W / 2; zf = L / 2 - .12; zr = -L / 2 + .05
    r = .46; axf, axr = 2.25, -1.75; ra = .54
    bw = .92; belt, sill, hip = 1.55, .62, 1.22
    cowl, back = 1.95, .55
    cabH = 2.3
    Wd = curve([(back, bw), (cowl, bw), (cowl + .35, .66), (zf - .2, .56), (zf, .48)])
    Y1 = curve([(back, belt), (cowl, belt + .02), (zf - .2, belt - .06), (zf, belt - .16)])
    Y0 = curve([(back, sill), (cowl, sill), (zf, .72)])
    FY = curve([(back, .62), (cowl - .5, .64), (axf - .3, 1.08), (axf + .2, 1.12), (zf, .85)])
    FW = curve([(back, hw - .05), (axf, hw), (zf, hw - .08)])
    K = curve([(back, .2), (back + .5, .3), (cowl - .3, .6), (cowl, 1), (zf, 1)])
    def sec(z):
        y0 = Y0(z); yb = max(arch(z, axf, ra, r, y0), FY(z) - .2 if z > cowl - .3 else y0)
        return winged(Wd(z), y0, Y1(z), FW(z), max(FY(z), yb + .12), yb, min(1, K(z)), rt=.08 if z < cowl else .16, crown=0 if z < cowl + 1e-3 else .05, well=.4)
    d0, d1 = 1.8, .8
    zs = stations(back, zf, 22 if hi() else 6, [cowl, d0, d1] + arch_st(axf, ra))
    def pick(z, i, n):
        if i >= 14 and z < cowl: return False if hi() else PAINT
        if i <= 2: return DARK
        return ('body', 0x606060) if i <= 8 else PAINT
    B = bender(back - 5, zf, hw, .18, 0)
    hull(m, zs, sec, pick, [('doorL', 1, d1, d0, 9, 14), ('doorR', -1, d1, d0, 9, 14)] if hi() else [], smooth=55, mid=1.1, bend=B)
    base = outline(bw - .08, cowl + .02, back + .02, rf=.16, rr=.2, bowf=.06, bowr=.05)
    tp = outline(bw - .16, cowl - .14, back + .06, rf=.16, rr=.2, bowf=.05, bowr=.05)
    cabin(m, base, tp, belt - .015, cabH - .14, .14, [
        (0, .015, 'p', dict(n=1)), (.015, .21, 'g', dict(inset=(.008, .1), r=(.025, .14))), (.21, .28, 'p'),
        (.28, .70, 'g', dict(inset=(.015, .1), r=(.04, .16))), (.70, .86, 'p', dict(n=4)), (.86, 1, 'g', dict(inset=(.01, .22), r=(.03, .15)))], paint=PAINT, trim=(*CHROME, .01))
    nz_ = lambda x, o=0: B(x, 0, zf) + o
    m.mat('dark', 0x060606); m.surf(lambda a, b: (lambda x: (x, mix(.82, 1.36, b), nz_(x, .02)))(mix(-.4, .4, a)), 6 if hi() else 1, 1, out=away((0, 0, 1)))
    m.mat(*CHROME)
    for i in range(7 if hi() else 2): m.tube([(x, .85 + i * (.08 if hi() else .3), nz_(x, .035)) for x in lin(-.4, .4, 6 if hi() else 1)], .018 if hi() else .04, 4)
    hp = (.86, .98, nz_(.86, .05))
    m.both(); lamp(m, hp, .12, depth=.3, shell=('body', 0x606060))
    if hi():
        m.mat(*CHROME); m.rod((bw - .08, belt + .1, cowl - .2), (bw + .2, belt + .25, cowl - .2), .015); m.box((bw + .22, belt + .3, cowl - .2), (.03, .25, .14))
        m.mat('dark', 0x080808)
        for i in range(6): m.box((Wd(cowl + .45 + i * .09) + .008, 1.25, cowl + .45 + i * .09), (.012, .2, .03))
    m.both(False)
    if hi():
        for sd, dn in ((1, 'doorL'), (-1, 'doorR')): m.part(dn); m.mat(*CHROME); m.box((sd * (bw + .02), belt - .12, d1 + .15), (.03, .03, .14))
        m.part('body')
        interior(m, back + .06, cowl - .03, bw - .08, .8, belt - .02)
        seats(m, [1.15], hip, 1.6, 0x3a2c24, .8); steer(m, (.45, 1.58, 1.6), .22, -.8)
    bumper(m, zf + .07, .62, hw - .05, 1, wrap=.15, h=.18, guards=(), mat=CHROME if kind == 'fire' else ('iron', 0x2a2a2a))
    # chassis
    m.mat('iron', 0x1c1c1c); m.box((0, .72, -1.3), (1.0, .2, 3.9)); m.rod((-hw + .2, r, axr), (hw - .2, r, axr), .07, 6)
    m.both(); m.box((hw - .2, .58, 1.25), (.36, .05, 1.1)); m.both(False)
    tlp = (.9, .85, zr - .02)
    z0, z1 = zr + .05, back - .1; zc, ln = (z0 + z1) / 2, z1 - z0

    if kind == 'van':
        BOX = ('paint2', WHITE)
        m.mat(*BOX); m.box((0, 1.85, zc), (W - .04, 1.86, ln), bevel=.08, bseg=2)
        m.mat('paint', WHITE); m.box((0, 1.08, zc), (W - .01, .26, ln + .02), bevel=.03); m.box((0, 2.62, zc), (W - .01, .12, ln + .02), bevel=.03)
        if hi():
            m.mat(*CHROME); m.both()
            for y in (1.25, 2.52): m.box((hw - .015, y, zc), (.02, .03, ln - .2))
            m.both(False)
            m.mat('dark', 0x111111); m.box((0, 1.85, z0 - .005), (.02, 1.7, .01))
            m.mat(*CHROME); m.both(); m.rod((.12, 1.1, z0 - .03), (.12, 2.6, z0 - .03), .015); m.box((.2, 1.6, z0 - .04), (.18, .03, .03))
            for y in (1.3, 2.4): m.box((.95, y, z0 - .01), (.2, .06, .03))
            m.both(False)
            m.mat('iron', 0x222222); m.box((0, .62, z0 + .05), (1.6, .08, .3))
        for sd in (1, -1): m.label('HAULAGE', (sd * (hw - .01), 1.95, zc), 3.0, .6, sd * PI / 2, color=0x5a1c18, font='slab', key='side')
        m.label('HAULAGE', (0, 2.1, z0 - .05), 1.6, .3, PI, color=0x5a1c18, font='slab', key='side')
        m.mat('body', 0x606060); m.both()
        m.surf(lambda a, b: (mix(hw - .55, hw, b), r + math.sin(a * PI) * (ra + .02) * .8 + .0, axr + math.cos(a * PI) * ra), 8 if hi() else 3, 1, out=(0, r, axr), two=DARK)
        m.both(False)
    elif kind == 'flat':
        m.mat('planks', 0x6a5038); m.box((0, 1.0, zc), (W - .05, .12, ln))
        m.mat('wood', 0x5a4430)
        for sd in (1, -1):
            for y in (1.2, 1.42, 1.64): m.box((sd * (hw - .06), y, zc), (.05, .16, ln))
            for z in lin(z0 + .05, z1 - .05, 4): m.box((sd * (hw - .03), 1.4, z), (.06, .75, .08))
        for y in (1.2, 1.42, 1.64, 1.86, 2.08): m.box((0, y, z1 - .03), (W - .1, .16, .05))
        for y in (1.2, 1.42): m.box((0, y, z0 + .03), (W - .1, .16, .05))
        # load: crates, barrels, a tarpaulin
        m.mat('planks', 0x8a6c48)
        for (x, y, z, s_) in ((-.5, 1.06, -.1, .8), (.45, 1.06, -.2, .9), (-.45, 1.86, -.1, .6), (.5, 1.06, -1.2, .7), (-.1, 1.06, -2.6, .7)):
            m.box((x, y + s_ / 2, z), (s_, s_, s_), bevel=.02, ry=x * .3)
        m.mat('wood', 0x5a3a24)
        for (x, z) in ((-.6, -1.3), (-.65, -1.95), (.6, -2.1)):
            m.lathe([(.24, 0), (.3, .4), (.24, .8), (0, .8)], 12, (x, 1.06, z))
            if hi(): m.mat('iron', 0x2a2a2a); m.hoop((x, 1.26, z), .285, .012, 12, m=3); m.hoop((x, 1.66, z), .285, .012, 12, m=3); m.mat('wood', 0x5a3a24)
        m.mat('cloth', 0x4a5040); m.surf(lambda a, b: (mix(-.1, 1.0, a), 1.98 + .06 * math.sin(a * 9 + b * 5) - .5 * max(0, abs(a - .5) * 2 - .7) * 3, mix(-1.7, -.7, b)), 8 if hi() else 2, 6 if hi() else 2, out=away((0, 1, 0)), two=('cloth', 0x3a4030))
        m.mat('body', 0x606060); m.both()
        m.surf(lambda a, b: (mix(hw - .55, hw, b), r + math.sin(a * PI) * (ra - .02) * .85, axr + math.cos(a * PI) * ra), 8 if hi() else 3, 1, out=(0, r, axr), two=DARK)
        m.both(False)
    else:  # fire engine
        GOLD = ('brass', 0xc8a050)
        m.mat(*PAINT); m.both(); m.box((hw - .12, 1.35, zc + .1), (.16, .9, ln - .3), bevel=.03); m.both(False)
        m.box((0, 1.0, zc), (W - .1, .2, ln)); m.box((0, 1.5, z1 - .5), (W - .1, 1.0, 1.0), bevel=.05)
        m.mat('cloth', 0xb8ac90)  # folded hose
        for i in range(9 if hi() else 1):
            n = 9 if hi() else 1; w_ = (W - .5) / n
            m.box((-(W - .5) / 2 + w_ * (i + .5), 1.5, zc - .5), (w_ - .02, .5 + .03 * (i % 3), ln - 1.5), bevel=.03)
        m.mat(*CHROME); m.box((0, .75, z0 - .05), (W - .1, .06, .4))
        m.both(); m.box((hw - .02, 1.82, zc + .1), (.2, .04, ln - .3))
        m.rod((hw - .1, 1.0, z0 + .15), (hw - .1, 2.2, z0 + .15), .025); m.rod((hw - .1, 2.2, z0 + .15), (hw - .1, 1.82, z0 + .6), .025)
        m.cyl((hw - .02, 1.45, z1 - .5), .14, .12, 12, axis='x'); m.cyl((hw - .02, 1.75, z1 - .25), .08, .1, 10, axis='x')
        m.mat('rubber', 0x1a1a1a); m.cyl((hw + .03, 1.62, z0 + .3), .09, ln - 1.6, 8, axis='z')
        m.mat(*GOLD); m.box((hw - .035, 1.2, zc + .1), (.01, .04, ln - .5))
        m.mat('body', 0x606060)
        m.surf(lambda a, b: (mix(hw - .55, hw + .02, b), r + math.sin(a * PI) * (ra + .04), axr + math.cos(a * PI) * ra), 8 if hi() else 3, 1, out=(0, r, axr), two=DARK)
        m.both(False)
        # ladders overhead
        m.mat('wood', 0x9a7a50)
        for x in (-.75, -.3, .3, .75): m.box((x, 2.5, -1.2), (.06, .1, 4.6))
        if hi():
            for z in lin(-3.4, 1.0, 14):
                for x in (-.525, .525): m.rod((x - .22, 2.5, z), (x + .22, 2.5, z), .018, 4)
        m.mat('iron', 0x222222)
        for z in (z0 + .4, z1 - .3):
            for x in (-.9, .9): m.rod((x, 1.8, z), (x * .85, 2.46, z), .03)
            m.box((0, 2.44, z), (1.7, .05, .06))
        # hose reel, bell, beacon
        m.mat(*PAINT); m.cyl((-.4, 2.2, z1 - .5), .3, .05, 14, axis='x'); m.cyl((.35, 2.2, z1 - .5), .3, .05, 14, axis='x')
        m.mat('rubber', 0x5a1a14); m.cyl((-.35, 2.2, z1 - .5), .24, .7, 14, axis='x')
        m.mat(*GOLD); m.lathe([(.14, 0), (.1, .08), (.08, .18), (0, .22)], 12, (.6, 1.62, zf - .25))
        m.mat('lamp', 0xff1808, 'a'); m.lathe([(.12, 0), (.12, .12), (.08, .2), (0, .22)], 12, (0, cabH - .01, 1.3), smooth=80)
        for sd in (1, -1): m.label('FIRE DEPT', (sd * (hw - .03), 1.38, zc - .3), 2.2, .22, sd * PI / 2, color=0xd8b060, font='slab')
    m.both(); lamp(m, tlp, .06, '-z', 0xff1a0c, 'tail', depth=.08); m.both(False)
    for nm, x, z, tw in (('wheelFL', 1, axf, False), ('wheelFR', -1, axf, False), ('wheelRL', 1, axr, True), ('wheelRR', -1, axr, True)):
        wheel(m, nm, (x * (hw - .17), r, z), r, .24, hub=0x7a1a14 if kind != 'fire' else 0x9a9a9a, twin=tw, cap=kind == 'fire')
    m.meta.update(seats=[[.45, hip, 1.15], [-.45, hip, 1.15]], size=[W, H, L], heads=[list(hp), [-hp[0], hp[1], hp[2]]], tails=[list(tlp), [-tlp[0], tlp[1], tlp[2]]],
                  exits=[[hw + .6, 0, 1.2], [-hw - .6, 0, 1.2]], cabinLight=[0, 2.0, 1.2])
    return m


# ====================================================================== subway car
def train(name='train'):
    m = Model(name)
    L, W, H = 16.0, 3.0, 3.75
    hw = 1.48; zf, zr = 7.95, -7.95
    P = Plan(hw, zf, zr, .3, .3)
    floor, belt, eave, top = 1.1, 1.95, 2.95, 3.42
    BODY, TRIM, ROOF = ('paint', WHITE), ('paint2', WHITE), ('matte', 0x2a2a2a)
    LIN = ('enamel', 0x7a9a80, 'in'); CEIL = ('enamel', 0xc8c0a0, 'in')
    G = GLASS if hi() else ('lamp', 0x9a8a60, 'cabin')
    doors = [5.2, 0.0, -5.2]; dw = .65
    seatlist, yaws = [], []
    for sd in (1, -1):
        edges = [P.z(z + e) for z in doors for e in (dw, -dw)]
        inD = lambda z: any(abs(z - d) < dw for d in doors)
        ts = P.samples(0, None, 2.6 if hi() else 20, edges)
        band(m, P, sd, ts, [floor - .12, floor + .1, belt - .12, belt], lambda j, i, c: False if (inD(c.z) and hi() and abs(c.x) > 1.4) else (TRIM if i == 2 else BODY), two=LIN if hi() else None)
        # runs between doors
        cuts = [zf - P.rf]
        for d in doors: cuts += [d + dw, d - dw]
        cuts.append(zr + P.rr)
        for k in range(0, len(cuts), 2):
            a, b = cuts[k], cuts[k + 1]; n = max(1, round((a - b) / 1.25))
            for i in range(n):
                ta, tb = P.z(mix(a, b, i / n)), P.z(mix(a, b, (i + 1) / n))
                cell(m, P, sd, ta, tb, belt, eave, BODY, (.14, .08), .1, G, LIN, ('rubber', 0x141414, .018) if hi() else None)
                if hi(): m.mat(*BODY); m.box((sd * (hw - .02), eave - .3, (mix(a, b, (i + .5) / n))), (.04, .04, (a - b) / n - .28))
            if 0 < k < 6:
                ln = a - b - .5; zc = (a + b) / 2
                for q in (-.9, 0, .9): seatlist.append([sd * 1.05, floor + .5, zc + q]); yaws.append(-sd * PI / 2)
                if hi():
                    m.inside = True; m.mat('cloth', 0x9a7a40)
                    m.box((sd * 1.15, floor + .4, zc), (.5, .12, ln), bevel=.04); m.box((sd * 1.38, floor + .72, zc), (.1, .6, ln), bevel=.03, rz=-sd * .1)
                    m.mat('dark', 0x2a2a24); m.box((sd * 1.2, floor + .17, zc), (.36, .34, ln))
                    m.mat(*CHROME); m.rod((sd * .75, floor + 1.85, zc - ln / 2), (sd * .75, floor + 1.85, zc + ln / 2), .02)
                    for z in lin(zc - ln / 2 + .3, zc + ln / 2 - .3, 6):
                        m.rod((sd * .75, floor + 1.85, z), (sd * .75, floor + 1.68, z), .008, 3); m.hoop((sd * .75, floor + 1.62, z), .06, .012, 8, 'z', 3)
                    for z in (zc - ln / 2, zc + ln / 2): m.rod((sd * .85, floor, z), (sd * .85, top, z), .022)
                    m.mat('paper', 0xc8b890); m.box((sd * 1.36, eave + .2, zc), (.02, .26, ln * .8), rz=sd * .3)
                    m.inside = False
        for di, d in enumerate(doors):
            if not hi(): cell(m, P, sd, P.z(d + dw), P.z(d - dw), belt, eave, BODY, (.2, .1), .1, G); continue
            for e in (1, -1):
                zc = d + e * dw / 2
                m.part(f'door{"L" if sd > 0 else "R"}{di}{"ab"[e < 0]}', (sd * (hw - .06), floor, zc), kind='slide', move=[0, 0, e * (dw - .05)], side=sd)
                x = sd * (hw - .06)
                m.mat(*BODY); m.box((x, (floor + belt) / 2, zc), (.05, belt - floor, dw - .01)); m.box((x, eave - .04, zc), (.05, .08, dw - .01))
                for q in (-1, 1): m.box((x, (belt + eave) / 2, zc + q * (dw / 2 - .08)), (.05, eave - belt, .15))
                m.mat(*GLASS); m.poly([(x, belt, zc - .2), (x, belt, zc + .2), (x, eave, zc + .2), (x, eave, zc - .2)], out=away((sd, 0, 0)))
                m.mat(*LIN); m.poly([(x - sd * .03, floor, zc - dw / 2), (x - sd * .03, floor, zc + dw / 2), (x - sd * .03, belt, zc + dw / 2), (x - sd * .03, belt, zc - dw / 2)], out=away((-sd, 0, 0)))
            m.part('body')
        # ends
        for (t0, t1) in ((0, P.a), (P.side1 + P.d, P.len)):
            cell(m, P, sd, t0, .42, belt, eave, BODY, (.1, .1), .12, G, LIN) if t0 == 0 else cell(m, P, sd, t1 - .42, t1, belt, eave, BODY, (.1, .1), .12, G, LIN)
            a, b = (.42, t1) if t0 == 0 else (t0, t1 - .42)
            cell(m, P, sd, a, b, belt, eave, BODY, (.12, .1), .1, G, LIN)
        wall(m, P, sd, P.a, P.side0, belt, eave, BODY, LIN); wall(m, P, sd, P.side1, P.side1 + P.d, belt, eave, BODY, LIN)
        wall(m, P, sd, 0, P.len, eave, top, BODY, CEIL)
        if hi():
            m.mat(*TRIM); m.box((sd * (hw + .01), eave + .03, 0), (.03, .05, 15.2))
            m.mat('iron', 0x1e1e1e); m.box((sd * (hw + .005), floor - .1, 0), (.04, .14, 15.3))
            m.label('LOCAL', (sd * (hw + .012), 3.2, 2.6), 1.4, .24, sd * PI / 2, color=0xffcc60, glow=1.2, key='route')
    roof(m, P, top, [(0, 0), (.05, .1), (.2, .2), (.55, .28), (.6, .3), (.62, .36), (1.48, .38)] if hi() else [(0, 0), (.4, .26), (1.48, .36)], ROOF, CEIL, step=4)
    plate(m, P, floor - .12, DARK, up=False)
    if hi():
        m.inside = True; plate(m, P, floor, ('matte', 0x4a4438), ins=.02); m.inside = False
        m.mat('lamp', 0xfff0c8, 'cabin')
        for z in lin(-6.5, 6.5, 10):
            for x in (-.45, .45): m.ball((x, top + .28, z), .09, 8, (1, .7, 1))
        m.mat(*ROOF)
        for z in lin(-6, 6, 6): m.box((0, H + .06, z), (.5, .12, .6), bevel=.04)
    # ends: coupler, anticlimber, lamps, gates
    for sg in (1, -1):
        z = sg * zf; ax = 'z' if sg > 0 else '-z'
        m.mat('iron', 0x1c1c1c); m.box((0, floor - .1, z + sg * .08), (2.4, .16, .2)); m.box((0, .85, z + sg * .2), (.3, .25, .45))
        m.mat('dark', 0x0a0a0a); m.box((0, 3.25, z + sg * .06), (1.7, .5, .14))
        m.label('LOCAL', (0, 3.25, z + sg * .14), 1.5, .28, 0 if sg > 0 else PI, color=0xffcc60, glow=1.6, key='route')
        lamp(m, (0, 1.65, z + sg * .08), .16, ax, depth=.12, shell=('iron', 0x222222))
        for x in (-.95, .95): lamp(m, (x * 1.1, 3.2, z + sg * .06), .08, ax, 0xff2010 if sg < 0 else 0x40ff80, 'tail' if sg < 0 else 'head', depth=.1, shell=('iron', 0x222222))
        if hi():
            m.mat('dark', 0x0c0c0c)
            for x in (-.45, .45): m.box((x, 2.05, z + sg * .008), (.02, 1.9, .01)); m.mat(*CHROME); m.rod((x * 1.15, 1.5, z + sg * .06), (x * 1.15, 2.3, z + sg * .06), .018); m.mat('dark', 0x0c0c0c)
    # running gear
    m.mat('iron', 0x1a1a1a)
    m.box((0, .7, 0), (2.0, .5, 4.5)); m.cyl((-.9, .65, 2.8), .22, 1.6, 10, axis='x')
    for zc in (5.3, -5.3):
        m.mat('iron', 0x1e1c1a); m.box((0, .75, zc), (2.0, .25, .6))
        for sd in (1, -1):
            m.box((sd * 1.0, .55, zc), (.12, .3, 2.9), bevel=.03)
            if hi():
                for q in (-.25, .25): m.cyl((sd * 1.05, .45, zc + q), .1, .35, 8)
        for q in (-1.0, 1.0):
            for sd in (1, -1):
                m.mat('steel', 0x4a4642); m.lathe([(0, -.06), (.46, -.06), (.46, -.03), (.43, -.02), (.43, .07), (.2, .07), (.15, .2), (0, .2)] if hi() else [(.43, -.06), (.43, .07), (0, .07)], 16, (sd * .72, .43, zc + q), 'x' if sd > 0 else '-x')
            m.mat('iron', 0x1e1c1a); m.rod((-.7, .43, zc + q), (.7, .43, zc + q), .07, 6)
    m.meta.update(seats=seatlist, seatYaw=yaws, size=[W, H, L], heads=[[0, 1.65, zf + .1]], tails=[[.95, 3.2, zr - .1], [-.95, 3.2, zr - .1]],
                  exits=[[hw + .8, floor, d] for d in doors] + [[-hw - .8, floor, d] for d in doors], glow=[1.3, 0xffe8c0], cabinLight=[0, 3.0, 0], floor=floor)
    return m
