"""Animals, birds and fish, fused from blobs in Blender and jointed for walking."""
from kit import *

def quad(name, L=1.6, H=1.0, W=.3, D=.36, leg=.08, neck=(.35, .3), nr=.17, head=(.42, .14, .16), drop=.5,
         coat='#7a5232', belly=None, legs=None, face=None, hoof='#2a2420', tail=(.6, .03), ears=.12, extra=None,
         target=2600, surf=None, chest=1.0, rump=1.0, muzzle=.7, wool=0, swing=.45, knee=1.0, snout=None, spots=None):
    """generic quadruped. L body length, H back height, W half width, D half depth."""
    m = Model(name, sharp=70)
    y = H - D; z0, z1 = -L / 2, L / 2
    B = [blob((0, y + .01, z1 - D * .9), D, (W / D * chest, chest, 1.15)),
         blob((0, y - .02, 0), D, (W / D * 1.08, 1.0, L / D * .36)),
         blob((0, y + .02, z0 + D * .9), D, (W / D * rump, rump * .98, 1.05))]
    nb = Vector((0, y + D * .25, z1 - D * .6)); nt = nb + Vector((0, neck[1], neck[0] + D * .4))
    B.append(limb([nb - Vector((0, D * .2, D * .2)), nb.lerp(nt, .5), nt], [nr * 1.6, nr * 1.25, nr * 1.05]))
    hl, hw, hh = head; hd = Vector((0, -math.sin(drop), math.cos(drop)))
    hc = nt + hd * hl * .15; nose = nt + hd * hl
    B.append(blob(hc, hh, (hw / hh, 1, hl / hh * .5), (drop, 0, 0)))
    B.append(limb([hc, hc.lerp(nose, .5), nose], [hh * .9, hh * (.45 + muzzle * .5), hh * muzzle]))
    lx = W * .58; fz, bz = z1 - D * .85, z0 + D * .8; top = y - D * .3
    for sx in (1, -1):
        x = sx * lx
        B.append(limb([(x * .95, top + D * .5, fz), (x, top, fz), (x, top * .55, fz + .01), (x, top * .15, fz), (x, leg * .9, fz + leg * .3)], [leg * 2.0, leg * 1.7, leg * 1.15 * knee, leg * .95, leg * 1.15]))
        B.append(limb([(x * .9, top + D * .6, bz), (x, top + D * .1, bz + D * .2), (x, top * .62, bz + D * .05), (x, top * .45, bz - D * .2), (x, top * .15, bz - D * .1), (x, leg * .9, bz - D * .05)], [leg * 2.4, leg * 2.2, leg * 1.5, leg * 1.1, leg * .95, leg * 1.15]))
        if ears:
            e0 = nt + Vector((sx * hw * .7, hh * .6, -hh * .2)); e1 = e0 + Vector((sx * ears, ears * .5, -ears * .2))
            B.append(limb([e0, e1], [ears * .35, ears * .15], 8))
    if tail:
        tl, tr = tail; t0 = Vector((0, y + D * .6, z0 + D * .15))
        B.append(limb([t0, t0 + Vector((0, -tl * .3, -tl * .25)), t0 + Vector((0, -tl, -tl * .3))], [tr * 1.5, tr, tr * 1.3]))
    ctx = dict(y=y, nt=nt, hc=hc, nose=nose, hd=hd, hw=hw, hh=hh, hl=hl, nb=nb, z0=z0, z1=z1, W=W, D=D, lx=lx, fz=fz, bz=bz, top=top, m=m)
    if extra: B += extra(ctx, 'fuse') or []
    vox = max(min(leg * .45, D * .12), L / 160)
    body = fuse(B, vox, target * (3 if wool else 1), 5)
    if wool: displace(body, wool, 14 / L * 1.5, 2, 2); body = decimate(body, target)
    base = surf or S(coat, .85, d=6, v=.1)
    sb = base.but(c=belly) if belly else base; sl = base.but(c=legs) if legs else base
    sfc = base.but(c=face) if face else base; sh = S(hoof, .5) if hoof else sl
    ssn = base.but(c=snout, r=.5) if snout else sfc
    ssp = base.but(c=spots) if spots else None
    def paint(p, n):
        if surf: return surf
        if p.y < leg * 1.3 and hoof: return sh
        if (p - nose).length < hh * muzzle * 1.25: return ssn
        if p.z > nt.z - hh * .3 and (p - hc).length < hl * 1.3: return sfc
        if p.y < top - D * .25: return sl
        if ssp and noise.noise(p * (2.2 / L * 1.6) + Vector((3, 1, 2))) > .08: return ssp
        if belly and n.y < -.55: return sb
        return base
    # split legs off for walking
    cut = top - D * .15
    js = {}
    for sx in (1, -1):
        for fr in (1, 0):
            z = fz if fr else bz
            js[(sx, fr)] = m.joint((sx * lx, cut + D * .2, z), (1, 0, 0), swing, (0 if (sx > 0) == bool(fr) else PI))
    groups = {0: []}
    for f in body.faces:
        c = f.calc_center_median(); g = 0
        if c.y < cut and abs(c.x) > lx * .25 and abs(c.z) < L / 2 + D * .3:
            g = js[(1 if c.x > 0 else -1, 1 if c.z > 0 else 0)]
        groups.setdefault(g, []).append([tuple(v.co) for v in f.verts])
    body.free()
    for g, fs in groups.items():
        bm = bmesh.new()
        for f in fs:
            try: bm.faces.new([bm.verts.new(v) for v in f])
            except ValueError: pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bm.normal_update()
        if len(bm.faces): m.add(bm, base, j=g, paint=paint)
    if not surf:
        for sx in (1, -1):
            m.add(ball(hh * .16, 6, 4), S('#0c0a08', .15, v=0), p=hc + Vector((sx * hw * .93, hh * .25, 0)) + hd * hl * .08)
    if extra: extra(ctx, 'add')
    return m

def horns(ctx, pts, rs, surf):
    out = []
    for sx in (1, -1):
        o = ctx['nt'] + Vector((sx * ctx['hw'] * .6, ctx['hh'] * .7, 0))
        out.append(sweep([o + Vector((sx * a, b, c)) for a, b, c in pts], rs, 8))
    return out

HORN = S('#d8ccb0', .45, v=.1)

def cow(name='cow', **k):
    def ex(c, ph):
        if ph == 'add':
            for h in horns(c, [(0, 0, 0), (.16, .02, .02), (.26, .14, .06), (.27, .24, .1)], [.045, .035, .02, .005], HORN): c['m'].add(h, c.get('hs', HORN))
    a = dict(L=2.1, H=1.45, W=.36, D=.42, leg=.085, neck=(.3, .1), nr=.22, head=(.48, .15, .17), drop=.8, coat='#e8e2d6', spots='#5a3520', snout='#c79a90', tail=(.8, .03), ears=.16, extra=ex)
    a.update(k); return quad(name, **a)

def ox():
    return cow('ox', coat='#6e4a30', spots=None, snout='#3a2c26', W=.4, D=.46, target=1400)

def calf():
    g = GOLD.but(r=.24)
    def ex(c, ph):
        if ph == 'add':
            for h in horns(c, [(0, 0, 0), (.1, .05, 0), (.14, .16, .03)], [.04, .028, .006], g): c['m'].add(h, g)
            c['m'].add(box(1.1, .42, 2.3, .04, 2), STONE, p=(0, -.27, 0)); c['m'].add(box(1.3, .14, 2.5, .03), STONE, p=(0, -.55, 0))
            c['m'].add(box(1.18, .07, 2.38, .02), g, p=(0, -.035, 0))
    m = quad('calf', L=1.6, H=1.2, W=.3, D=.34, leg=.065, neck=(.28, .3), nr=.17, head=(.4, .14, .15), drop=.6, surf=g, tail=(.6, .03), ears=.14, extra=ex, target=5000, swing=0)
    for p in m.parts: xf(p[0], M((0, .62, 0)))
    m.joints = []; m.parts = [(a, b, 0, d, e) for a, b, _, d, e in m.parts]
    return m

def sheep():
    return quad('sheep', L=.95, H=.82, W=.27, D=.27, leg=.035, neck=(.12, .14), nr=.13, head=(.24, .08, .1), drop=.7, coat='#e6dfd0', face='#3b322c', legs='#3b322c', tail=(.15, .05), ears=.1, wool=.035, target=1800, hoof='#1a1512')

def goat():
    def ex(c, ph):
        if ph == 'add':
            for h in horns(c, [(0, 0, 0), (.03, .14, -.06), (.07, .2, -.2)], [.028, .02, .005], S('#6b5d4c', .5)): c['m'].add(h, S('#6b5d4c', .5))
            c['m'].add(limb([c['nose'] + Vector((0, -.05, -.04)), c['nose'] + Vector((0, -.17, -.07))], [.025, .008]), S('#d8d0c0', .9, d=6))
    return quad('goat', L=.95, H=.78, W=.18, D=.22, leg=.04, neck=(.16, .22), nr=.09, head=(.25, .075, .09), drop=.75, coat='#8a6a4a', belly='#d8ccb8', face='#6a4c34', tail=(.0, .03), ears=.11, extra=ex, target=1500)

def horse(name='horse', coat='#6b3f22', saddle=True):
    def ex(c, ph):
        if ph == 'fuse':
            return [limb([c['nb'] + Vector((0, .2, -.05)), c['nt'] + Vector((0, .12, -.06))], [.07, .05])]
        mm = c['m']; mane = S('#1e1612', .8, d=6)
        mm.add(sweep([c['nb'] + Vector((0, .3, -.12)), c['nb'].lerp(c['nt'], .5) + Vector((0, .22, -.1)), c['nt'] + Vector((0, .15, -.08))], [.06, .07, .04], 6, flat=.5, up=(1, 0, 0)), mane)
        t0 = Vector((0, c['y'] + .2, c['z0'] + .08))
        mm.add(sweep([t0, t0 + Vector((0, -.1, -.2)), t0 + Vector((0, -.5, -.25)), t0 + Vector((0, -.85, -.2))], [.05, .08, .09, .03], 8), mane)
        if saddle:
            lea = S('#5a3018', .55, d=1)
            mm.add(hull([(-.3, .3, .1, c['y'] + .3), (-.2, .34, .16, c['y'] + .27), (.15, .34, .15, c['y'] + .27), (.25, .28, .14, c['y'] + .32)], 12), CLOTH, )
            mm.add(hull([(-.24, .2, .08, c['y'] + .42), (-.1, .22, .07, c['y'] + .38), (.12, .2, .07, c['y'] + .39), (.2, .12, .1, c['y'] + .44)], 10), lea)
            mm.meta['seat'] = [0, round(c['y'] + .42, 3), 0]
    return quad(name, L=1.8, H=1.6, W=.3, D=.38, leg=.07, neck=(.45, .5), nr=.18, head=(.55, .11, .14), drop=.95, coat=coat, legs='#2a1c14', tail=None, ears=.13, extra=ex, target=3000, muzzle=.62, swing=.6)

def wolf():
    def ex(c, ph):
        if ph == 'fuse':
            t0 = Vector((0, c['y'] + .08, c['z0'] + .05))
            return [limb([t0, t0 + Vector((0, -.12, -.25)), t0 + Vector((0, -.3, -.45))], [.05, .08, .04]), blob(c['nb'] + Vector((0, .05, .05)), .2, (1, 1.05, 1))]
    return quad('wolf', L=1.1, H=.82, W=.17, D=.21, leg=.048, neck=(.16, .12), nr=.13, head=(.3, .1, .11), drop=.25, coat='#8d8a86', belly='#d6d2cc', legs='#b8b2aa', snout='#2a2826', tail=None, ears=.1, extra=ex, target=1800, muzzle=.45, swing=.7, rump=.9)

def elephant():
    def ex(c, ph):
        nt, hc = c['nt'], c['hc']
        if ph == 'fuse':
            o = [limb([nt + Vector((0, 0, .3)), nt + Vector((0, -.5, .7)), nt + Vector((0, -1.2, .85)), nt + Vector((0, -1.8, .9)), nt + Vector((0, -2.05, 1.1))], [.34, .24, .16, .11, .08])]
            o.append(blob(nt + Vector((0, .1, .05)), .55, (1.1, 1.05, 1)))
            o.append(blob((0, c['y'] + .35, .5), .8, (.9, .9, 1.4)))
            return o
        sk = S('#7d7772', .9, d=2, v=.1, k='skin')
        for sx in (1, -1):
            c['m'].add(sweep([nt + Vector((sx * .25, -.45, .45)), nt + Vector((sx * .35, -.95, .8)), nt + Vector((sx * .32, -1.0, 1.3))], [.09, .065, .015], 8), S('#efe6d0', .35))
            e = displace(ball(.6, 14, 10, (.1, 1.25, .9)), .06, 3, 1)
            c['m'].add(e, sk, p=nt + Vector((sx * .68, -.1, -.3)), r=(0, sx * .6, sx * .1))
    return quad('elephant', L=3.4, H=3.1, W=.9, D=1.05, leg=.26, neck=(.15, .1), nr=.62, head=(.5, .5, .55), drop=1.0, coat='#7d7772', tail=(1.1, .05), ears=0, extra=ex, target=5000, hoof=None, swing=.3, muzzle=.8)

def bird(name, span=1.0, body='#6b4a2e', wing=None, tip=None, headc=None, beak='#d8a030', tailc=None, n=1.0, chord=.32, fat=1.0, target=900):
    m = Model(name, ground=False, sharp=70); s = span / 2
    sb = S(body, .8, d=6, v=.1); sw = S(wing or body, .8, d=6, v=.12); st = S(tip or wing or body, .8, d=6); shd = S(headc or body, .8, d=6); stl = S(tailc or wing or body, .8, d=6)
    L = s * .75; r = s * .13 * fat
    b = fuse([blob((0, 0, 0), r, (.9, .9, L / r * .42)), limb([(0, r * .2, L * .25), (0, r * .45, L * .5)], [r * .7, r * .55]), blob((0, r * .5, L * .55), r * .62)], r * .16, target // 2, 3)
    m.add(b, sb, paint=lambda p, n_: shd if p.z > L * .4 else sb)
    m.add(rod((0, r * .5, L * .55 + r * .45), (0, r * .3, L * .55 + r * 1.25), r * .25, 6, .002), S(beak, .4))
    m.add(loft([ring((0, 0, -L * .3), r * .5, r * .2, 6), ring((0, 0, -L * .75), r * 1.4, r * .08, 6), ring((0, 0, -L * .85), r * 1.1, r * .04, 6)]), stl)
    for sx in (1, -1):
        j1 = m.joint((sx * r * .6, r * .3, 0), (0, 0, sx), .75, 0, 2)
        j2 = m.joint((sx * s * .5, r * .35, s * .02), (0, 0, sx), .55, -.9, 2, j1)
        def sec(t, k=6):
            x = sx * (r * .5 + (s - r * .5) * t); ch = s * chord * (1.0 - .55 * t ** 1.6) * (1 + .15 * math.sin(t * PI))
            zc = s * (.06 * math.sin(t * PI) - .12 * t * t); th = s * .035 * (1 - .8 * t)
            return [(x, r * .3 + th * math.sin(2 * PI * i / k) * (.6 + .4 * math.cos(2 * PI * i / k)), zc + ch * .5 * math.cos(2 * PI * i / k)) for i in range(k)]
        m.add(loft([sec(t) for t in (0, .15, .3, .46)]), sw, j=j1)
        m.add(loft([sec(t) for t in (.45, .6, .75, .9, 1.0)]), sw, j=j2, paint=lambda p, n_: st if abs(p.x) > s * .72 else sw)
        for i in range(7):  # flight feathers
            t = .1 + i * .13; x = sx * (r * .5 + (s - r * .5) * t); ch = s * chord * (1.0 - .55 * t ** 1.6); zc = s * (.06 * math.sin(t * PI) - .12 * t * t) - ch * .3
            fl = s * (.12 + .1 * t); dx = sx * fl * t * .9
            m.add(loft([ring((x, r * .3, zc), s * .05, s * .008, 4), ring((x + dx * .6, r * .3, zc - fl * .7), s * .045, s * .006, 4), ring((x + dx, r * .3, zc - fl), s * .01, s * .003, 4)]), st if t > .5 else sw, j=j1 if t < .45 else j2)
    return m

def bat():
    m = Model('bat', ground=False, sharp=60); s = .5
    fur = S('#4a3a34', .9, d=6, v=.15); mem = S('#3a2c2e', .6, d=1, v=.15, k='thin'); bone = S('#2a2022', .6)
    m.add(fuse([blob((0, 0, 0), .06, (.9, .85, 1.5)), blob((0, .015, .1), .045)] + [limb([(sx * .02, .04, .1), (sx * .04, .1, .09)], [.018, .004]) for sx in (1, -1)], .008, 500, 2), fur)
    for sx in (1, -1):
        j1 = m.joint((sx * .04, .01, .02), (0, 0, sx), .9, 0, 2)
        j2 = m.joint((sx * .22, .02, .08), (0, 0, sx), .6, -1.0, 2, j1)
        def sheet(lead, trail, j):
            def f(u, v):
                k = u * (len(lead) - 1); i = min(int(k), len(lead) - 2); t = k - i
                a = Vector(lead[i]).lerp(Vector(lead[i + 1]), t); b = Vector(trail[i]).lerp(Vector(trail[i + 1]), t)
                p = a.lerp(b, v); p.y += .012 * math.sin(v * PI); p.x *= sx; return p
            m.add(solid(grid(8, 3, f), .004), mem, j=j)
        sheet([(.04, .01, .05), (.13, .015, .07), (.22, .02, .08)], [(.04, 0, -.1), (.13, 0, -.13), (.22, .01, -.17)], j1)
        m.add(rod((sx * .04, .012, .05), (sx * .22, .022, .08), .01, 5), bone, j=j1)
        W_ = (.22, .02, .08); tips = [(.5, .0, -.02), (.42, 0, -.14), (.31, 0, -.19), (.22, .01, -.17)]
        tr = []
        for i, t in enumerate(tips):
            tr.append(t)
            if i < 3: tr.append(tuple(Vector(t).lerp(Vector(tips[i + 1]), .5).lerp(Vector(W_), .25)))
        sheet([W_] * len(tr), tr, j2)
        for t in tips: m.add(rod((sx * W_[0], .022, .08), (sx * t[0], .004, t[2]), .006, 4, .002), bone, j=j2)
    return m

def fish():
    m = Model('fish', ground=False, sharp=70)
    back, side, bel = S('#3e4a3a', .35, .3), S('#b8a890', .3, .5, v=.15), S('#e8e4dc', .35, .3)
    j = m.joint((0, 0, -.12), (0, 1, 0), .4)
    m.add(hull([(-.14, .02, .04), (-.05, .045, .08), (.08, .055, .095), (.2, .045, .075), (.28, .02, .035), (.31, .004, .006)], 12), side, paint=lambda p, n: back if n.y > .5 else bel if n.y < -.5 else side)
    m.add(hull([(-.24, .012, .03), (-.12, .024, .045)], 8), side, j=j)
    m.add(extrude([(-.22, 0), (-.36, .1), (-.32, 0), (-.36, -.1)], .01, 'x'), back, j=j)
    m.add(extrude([(.1, .08), (0, .16), (-.06, .07)], .01, 'x'), back)
    return m

def serpent():
    m = Model('serpent', sharp=70); pts = []; rs = []
    for i in range(40):
        t = i / 39; pts.append((.12 * math.sin(t * 12), .03, t * 1.2 - .6)); rs.append(.008 + .03 * math.sin(min(1, t * 1.1) * PI * .85))
    m.add(tube(pts, rs, 8), S('#6a5a30', .5, d=1, v=.2)); m.add(ball(.035, 8, 6, (1, .7, 1.5)), S('#6a5a30', .5), p=pts[-1])
    return m

def all_():
    return [cow(), ox(), calf(), sheep(), goat(), horse(), wolf(), elephant(),
            bird('eagle', 2.1, '#4a3020', '#3e2818', '#241810', '#f0ece4', '#e0a820', '#f0ece4', chord=.36),
            bird('dove', .6, '#f2f0ec', '#f4f2ee', '#d8d8dc', None, '#c08070'),
            bird('quail', .4, '#7a5a3a', '#6a4c30', '#3a2a1c', '#8a6a48', '#3a3028', fat=1.5, chord=.45, target=400),
            bird('gull', 1.3, '#f0f0f0', '#b8bcc4', '#303034'),
            bat(), fish(), serpent()]
