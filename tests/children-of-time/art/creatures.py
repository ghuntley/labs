# blender -b --python creatures.py -- [names]
# Builds rigged arthropods. Each leg is a two-bone chain solved at runtime.
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

BODY = (0.0, 0.0, 0.75, 0.5)     # abdomen
HEAD = (0.0, 0.5, 0.75, 0.8)     # cephalothorax
LEG = (0.1, 0.8, 0.3, 1.0)
HAIR = (0.76, 0.0, 0.99, 1.0)

class Bug(Mesh):
    def __init__(s, seed=1, lod=1.0):
        super().__init__(); s.r = np.random.default_rng(seed); s.lod = lod; s.legs = []; s.cards = []; s.fur = (0.30, 0.21, 0.13); s.furk = 1.0
    def k(s, n, lo=4): return max(lo, int(round(n*s.lod)))

    def tuft(s, p, d, nrm, L, W, bone, C=(1, 1, 1), mat='hair'):
        for _ in range(6):
            dd = norm(norm(d) + s.r.normal(0, 0.2, 3))
            s.bristle(V(p)+s.r.normal(0, W*0.25, 3), dd, norm(nrm), L*(0.6+0.6*s.r.random()), 0.006, bone, np.minimum(np.array(s.fur)*np.array(C)*1.6*(0.7+0.5*s.r.random()), 1))
        return
        d = norm(d); side = norm(np.cross(d, nrm))
        if np.linalg.norm(side) < 0.5: side = norm(np.cross(d, [0.3, 0.1, 0.9]))
        side2 = norm(np.cross(d, side))
        for sd in (side, side2):
            a = p - sd*W/2; b = p + sd*W/2; tip = d*L
            P = [a, b, b+tip+sd*W*0.2, a+tip-sd*W*0.2]
            u0 = 0.76 + s.r.random()*0.1
            UV = [(u0, 1), (u0+0.13, 1), (u0+0.13, 0.05), (u0, 0.05)]
            st = s.add(P, [(0, 1, 2), (0, 2, 3)], UV, C, bone, mat)
            s.cards.append((st, norm(nrm + d*0.3)))

    def bristle(s, p, d, nrm, L, W, bone, C=(1, 1, 1), mat='bristle'):
        d = norm(d); side = norm(np.cross(d, s.r.normal(0, 1, 3)))
        mid = p + d*L*0.5; tip = p + d*L - nrm*L*0.25
        P = [p-side*W, p+side*W, mid+side*W*0.6, mid-side*W*0.6, tip]
        c = np.asarray(C, float)
        st = s.add(P, [(0, 1, 2), (0, 2, 3), (3, 2, 4)], None, np.array([c*0.35, c*0.35, c*0.7, c*0.7, c]), bone, mat)
        s.cards.append((st, norm(nrm + d*0.2), 5))

    def fuzz(s, start, count, L, W, flow=(0, 0, -1), lift=0.6, C=(1, 1, 1), where=None, mat='hair'):
        """Scatter hair cards over the last added surface."""
        if s.lod < 0.7: return
        count = int(count*s.furk)
        P = s.p[-1]; F = s.f[-1]-start; B = s.b[-1]
        N = normals(P, F)
        for _ in range(count):
            i = s.r.integers(len(P)); p, n = P[i], N[i]
            if where and not where(p, n): continue
            fl = np.asarray(flow, float) if not callable(flow) else flow(p)
            d = norm(n*lift + fl + s.r.normal(0, 0.25, 3))
            l = L*(0.6+0.8*s.r.random())
            f = F[s.r.integers(len(F))]; w3 = s.r.dirichlet((1, 1, 1))
            p = w3 @ P[f]; n = norm(w3 @ N[f])
            if where and not where(p, n): continue
            d = norm(n*lift + fl + s.r.normal(0, 0.25, 3))
            for _ in range(3):
                dd = norm(d + s.r.normal(0, 0.18, 3)); k = 0.6+0.6*s.r.random()
                col = np.array((1.6, 1.55, 1.5))*k if mat == 'hairw' else np.array(s.fur)*k
                s.bristle(p-n*0.004, dd, n, l*(0.7+0.6*s.r.random()), 0.0045, int(B[f[0]]), np.minimum(col, 1))

    def seg(s, a, b, r0, r1, bone, bulge=0.15, C=(1, 1, 1), mat='skin', flat=1.0, rect=LEG, n=6, sides=8, knob=0.0):
        a, b = V(a), V(b); n = s.k(n, 3)
        t = np.linspace(0, 1, n)
        R = lerp(r0, r1, t)*(1+bulge*np.sin(np.pi*t))
        R = R*(0.7+0.3*sstep(0, 0.15, t))*(0.75+0.25*sstep(1, 0.88, t)) + knob*r0*np.exp(-((t-0.08)/0.08)**2)
        ext = (b-a)*0.04
        path = a-ext + (b-a+2*ext)[None]*t[:, None]
        off = s.r.random()*0.4
        rc = (rect[0]+off, rect[1], rect[2]+off, rect[3])
        return s.tube(path, np.stack([R*flat, R], 1), sides=s.k(sides, 5), rect=rc, C=C, bone=bone, mat=mat)

    def leg(s, i, side, hip, knee, ankle, foot, r, C=(1, 1, 1), hair=0, bands=None, spines=0, flat=1.0, hl=1.6):
        nm = f'leg{i}{"L" if side > 0 else "R"}'
        up = s.bone(nm+'a', 0, hip); lo = s.bone(nm+'b', up, knee)
        s.legs.append({'a': up, 'b': lo, 'hip': list(map(float, hip)), 'knee': list(map(float, knee)), 'foot': list(map(float, foot)), 'i': i, 'side': side})
        hip, knee, ankle, foot = map(V, (hip, knee, ankle, foot))
        s.ball(hip, r*1.25, s.k(8), s.k(5, 3), rect=LEG, C=C, bone=0)
        st = s.seg(hip, knee, r*1.15, r*0.95, up, 0.25, C, flat=flat, n=8, sides=10)
        if hair: s.fuzz(st, hair, r*hl, r*1.6, flow=norm(knee-hip), lift=0.7, C=C)
        s.ball(knee, r*1.02, s.k(10, 5), s.k(6, 3), rect=LEG, C=bands or C, bone=lo)
        # one continuous lower limb with a gentle bend at the ankle
        nn = s.k(12, 5); lp = spline([knee, lerp(knee, ankle, 0.5)+norm(knee-hip)*r*0.3, ankle, foot], nn)
        lr_ = prof([(0, 0.95), (0.12, 1.08), (0.3, 0.9), (0.6, 0.72), (0.68, 0.78), (0.75, 0.6), (0.92, 0.42), (1, 0.12)], nn)*r
        off = s.r.random()*0.4
        st = s.tube(lp, np.stack([lr_*flat, lr_], 1), sides=s.k(10, 5), rect=(LEG[0]+off, LEG[1], LEG[2]+off, LEG[3]), C=C, bone=lo)
        if hair: s.fuzz(st, hair, r*hl*1.1, r*1.5, flow=norm(ankle-knee), lift=0.6, C=C)
        for j in range(spines if s.lod > 0.7 else 0):
            t = 0.2+0.6*j/max(1, spines-1); p = lerp(knee, ankle, t); d = norm(ankle-knee)
            o = norm(np.cross(d, [0, 1, 0.01]))*(1 if j % 2 else -1)
            s.tube([p, p+o*r*1.6+d*r*1.8], [r*0.18, r*0.02], sides=3, C=(0.3, 0.3, 0.3), bone=lo, rect=LEG)
        if bands is not None:
            s.seg(lerp(knee, ankle, 0.75), ankle, r*0.8, r*0.75, lo, 0.05, bands, n=3)

    def eye(s, c, r, d, bone, rim=True):
        c, d = V(c), norm(d)
        s.ball(c, r, s.k(14, 6), s.k(8, 4), bone=bone, mat='eye')
        if rim and s.lod > 0.7:
            s.tube([c-d*r*0.5, c+d*r*0.15, c+d*r*0.35], [r*1.25, r*1.18, r*1.02], sides=14, rect=LEG, C=(0.7, 0.6, 0.5), bone=bone)

    def finish(s, name, extra=None, dist=0.35):
        P, UV, C, B, F, Mi = s.arrays()
        N = normals(P, F)
        for st, n, k in s.cards: N[st:st+k] = n
        ao = bake_ao(s, dist=dist, samples=32, N=N, skip=('bristle', 'hair', 'hairw', 'eye', 'glow'))
        ao = 0.35+0.65*ao
        ex = {'legs': s.legs}; ex.update(extra or {})
        write_pack(os.path.join(OUT, name+'.bin'), s, N, ex, True, ao)


def spider(name, lod=1.0, kind='portia'):
    m = Bug(3, lod)
    cfg = {
        'portia': dict(h=0.30, cw=0.17, ch=0.15, cl=0.24, aw=0.19, ah=0.17, al=0.30, reach=0.66, lr=0.037, hair=1.0, eye=0.062, hump=0.0),
        'tarantula': dict(h=0.26, cw=0.24, ch=0.11, cl=0.24, aw=0.25, ah=0.21, al=0.32, reach=0.78, lr=0.058, hair=1.8, eye=0.018, hump=0.0),
        'scytodes': dict(h=0.30, cw=0.15, ch=0.13, cl=0.22, aw=0.16, ah=0.16, al=0.24, reach=0.95, lr=0.018, hair=0.0, eye=0.022, hump=0.14),
    }[kind]
    h, cw, ch, cl, aw, ah, al = (cfg[k] for k in ('h', 'cw', 'ch', 'cl', 'aw', 'ah', 'al'))
    if kind == 'tarantula': m.fur = (0.22, 0.14, 0.09); m.furk = 0.5
    body = m.bone('body', -1, (0, h, 0))
    # cephalothorax, back to front
    n = m.k(16, 7); t = np.linspace(0, 1, n)
    z = lerp(-cl*0.55, cl*1.05, t)
    if kind == 'portia':
        rx = prof([(0, 0.25), (0.15, 0.8), (0.45, 1.0), (0.8, 0.95), (0.95, 0.8), (1, 0.3)], n)*cw
        ry = prof([(0, 0.25), (0.2, 0.75), (0.5, 1.0), (0.85, 1.02), (0.96, 0.85), (1, 0.3)], n)*ch
        y = h + 0.02*t
    elif kind == 'tarantula':
        rx = prof([(0, 0.2), (0.2, 0.85), (0.5, 1.0), (0.85, 0.8), (1, 0.3)], n)*cw
        ry = prof([(0, 0.3), (0.3, 0.9), (0.7, 1.1), (1, 0.3)], n)*ch
        y = h + 0*t
    else:
        rx = prof([(0, 0.2), (0.25, 1.0), (0.6, 0.9), (1, 0.25)], n)*cw
        ry = prof([(0, 0.3), (0.3, 1.6), (0.6, 1.1), (1, 0.25)], n)*ch
        y = h + cfg['hump']*np.sin(np.pi*np.clip(t*1.2, 0, 1))*0.6
    path = np.stack([0*t, y, z], 1)
    boxy = (lambda tt, a: 1+0.10*math.cos(4*a+math.pi)*-1 + (0.0)) if kind == 'portia' else None
    def cshape(tt, a):
        if kind == 'portia': return 1 - 0.07*math.cos(4*a) - (0.15 if math.sin(a) < -0.3 else 0)*(-math.sin(a))
        return 1 + 0.03*math.sin(a*9)*math.sin(tt*3)
    st = m.tube(path, np.stack([rx, ry], 1), sides=m.k(20, 8), rect=HEAD, bone=body, shape=cshape)
    if cfg['hair']: m.fuzz(st, int(70*cfg['hair']), 0.05*cfg['hair']**0.7, 0.06, flow=(0, 0.1, -1), lift=0.5, where=lambda p, n: n[1] > -0.2 and n[2] < 0.6)
    # abdomen
    ab0 = V(0, h+0.01, -cl*0.5)
    ab = m.bone('abdomen', body, ab0)
    n = m.k(18, 7); t = np.linspace(0, 1, n)
    L = al*2
    zc = ab0[2] - t*L
    yc = ab0[1] + (0.07 if kind == 'portia' else 0.04)*np.sin(np.pi*t*0.9) - 0.05*t
    e = np.sin(np.pi*np.clip(t*0.96+0.02, 0, 1))
    if kind == 'portia': e = np.sin(np.pi*(t**0.8)*0.97+0.04)**0.8
    path = np.stack([0*t, yc, zc], 1)
    def ashape(tt, a):
        bump = 0.06*math.sin(a*5+tt*9)*math.sin(tt*14) if kind == 'portia' else 0.02*math.sin(a*7+tt*20)
        return 1+bump
    st = m.tube(path, np.stack([e*aw, e*ah], 1), sides=m.k(20, 8), rect=BODY, bone=ab, shape=ashape)
    if cfg['hair']: m.fuzz(st, int(160*cfg['hair']), 0.06*cfg['hair']**0.8, 0.07, flow=(0, 0, -1), lift=0.55, where=lambda p, n: n[1] > -0.5)
    if kind == 'portia' and lod > 0.7:
        for sx in (-1, 1):  # dorsal tufts
            for q in (0.3, 0.55):
                p = V(sx*aw*0.45, ab0[1]+0.06+ah*0.85, ab0[2]-L*q)
                for _ in range(4): m.tuft(p, V(sx*0.4, 1, -0.5)+m.r.normal(0, 0.2, 3), V(0, 1, 0), 0.11, 0.07, ab, (0.8, 0.7, 0.6))
    # spinnerets
    tip = path[-1]
    for sx in (-1, 1): m.seg(tip+V(sx*0.02, 0, 0.04), tip+V(sx*0.03, -0.02, -0.05), 0.018, 0.008, ab, n=3, sides=5)
    m.seg(V(0, h, -cl*0.4), ab0+V(0, 0, -0.06), 0.05, 0.05, body, n=3)
    # eyes
    fz = cl*1.0; er = cfg['eye']
    if kind == 'portia':
        for sx in (-1, 1):
            m.eye((sx*0.068, h+0.045, fz-0.012), er, (sx*0.12, 0.02, 1), body)
            m.eye((sx*0.145, h+0.085, fz-0.06), er*0.55, (sx*0.6, 0.1, 1), body)
            m.eye((sx*0.165, h+0.11, cl*0.25), er*0.5, (sx, 0.3, -0.1), body, rim=False)
            if lod > 0.7:  # horn tufts
                for _ in range(5): m.tuft(V(sx*0.09, h+ch*0.9, fz-0.07), V(sx*0.5, 1, 0.2)+m.r.normal(0, 0.15, 3), V(0, 0.5, 1), 0.10, 0.05, body, (0.9, 0.6, 0.4))
    else:
        for j in range(6 if kind == 'scytodes' else 8):
            a = (j-(2.5 if kind == 'scytodes' else 3.5))*0.5
            m.eye((math.sin(a)*0.06, h+(0.03 if kind == 'scytodes' else ch*0.95)+(j % 2)*0.015, fz-(0.03 if kind == 'scytodes' else 0.1)-abs(math.sin(a))*0.03), er, (math.sin(a), 0.3, 1), body, rim=False)
    # chelicerae, fangs, palps
    for sx in (-1, 1):
        sd = 'L' if sx > 0 else 'R'
        c0 = V(sx*cw*0.32, h-ch*0.35, fz-0.04); c1 = c0+V(sx*0.01, -0.13, 0.05)
        fb = m.bone('fang'+sd, body, c0)
        cr = 0.045 if kind != 'scytodes' else 0.025
        if kind == 'tarantula': cr = 0.07; c1 = c0+V(0, -0.1, 0.12)
        m.seg(c0, c1, cr, cr*0.75, fb, 0.2, (0.8, 0.75, 0.7))
        fp = spline([c1, c1+V(-sx*0.01, -0.05, 0.0), c1+V(-sx*0.05, -0.08, -0.03)], m.k(6, 3))
        m.tube(fp, np.linspace(cr*0.45, 0.003, len(fp)), sides=m.k(6, 4), bone=fb, mat='claw', C=(0.25, 0.08, 0.05))
        p0 = V(sx*cw*0.6, h-ch*0.4, fz-0.08); p1 = p0+V(sx*0.04, 0.0, 0.12); p2 = p1+V(-sx*0.02, -0.12, 0.05)
        if kind == 'tarantula': p1 = p0+V(sx*0.1, 0.08, 0.2); p2 = p1+V(sx*0.05, -0.3, 0.12)
        pb = m.bone('palp'+sd, body, p0)
        pc = (1, 1, 1)
        pm = 'palp' if kind == 'portia' else 'skin'
        pr = cfg['lr']*0.8
        m.seg(p0, p1, pr, pr, pb, 0.1)
        st = m.seg(p1, p2, pr*0.9, pr*0.8, pb, 0.3, pc, mat=pm)
        if cfg['hair']:
            m.fuzz(st, 30, 0.045, 0.05, flow=(0, -1, 0.3), lift=0.8, mat='hairw' if kind == 'portia' else 'hair')
    # legs
    reach, lr = cfg['reach'], cfg['lr']
    angs = [0.55, 1.15, 1.95, 2.6] if kind != 'scytodes' else [0.45, 1.1, 1.9, 2.6]
    lens = [1.0, 0.9, 0.95, 1.12]
    for i in range(4):
        for sx in (1, -1):
            a = angs[i]; d = V(sx*math.sin(a), 0, math.cos(a))
            hip = V(sx*cw*0.75, h-ch*0.45, lerp(cl*0.6, -cl*0.3, i/3))
            R = reach*lens[i]
            kh = {'portia': 0.19, 'tarantula': 0.2, 'scytodes': 0.26}[kind]
            knee = hip + d*R*0.42 + V(0, kh, 0)
            foot = V(hip[0], 0, hip[2]) + d*R
            ankle = lerp(knee, foot, 0.68) + d*R*0.06
            m.leg(i, sx, hip, knee, ankle, foot, lr, hair=int(16*cfg['hair']), bands=(0.45, 0.4, 0.38) if kind == 'scytodes' else None,
                  spines=0, flat=0.85 if kind == 'portia' else 1.0, hl=1.3 if kind == 'portia' else 1.1)
    m.finish(name, {'kind': 'spider', 'height': h})


def ant(name, lod=1.0, kind='ant'):
    m = Bug(5, lod); h = 0.26
    body = m.bone('body', -1, (0, h, 0))
    big = kind == 'soldier'
    # thorax
    n = m.k(14, 6); t = np.linspace(0, 1, n)
    path = np.stack([0*t, h+0.03*np.sin(t*np.pi*1.5), lerp(-0.2, 0.2, t)], 1)
    R = prof([(0, 0.02), (0.15, 0.07), (0.4, 0.06), (0.7, 0.1), (0.9, 0.08), (1, 0.03)], n)*(1.25 if big else 1)
    m.tube(path, np.stack([R*0.9, R*1.1], 1), sides=m.k(14, 6), rect=HEAD, bone=body)
    # petiole + gaster
    ab0 = V(0, h, -0.2); ab = m.bone('abdomen', body, ab0)
    m.ball((0, h+0.02, -0.24), (0.035, 0.06, 0.04), m.k(8), m.k(5, 3), rect=LEG, bone=ab)
    gs = 1.35 if kind == 'flamer' else 1.0
    n = m.k(16, 6); t = np.linspace(0, 1, n)
    path = np.stack([0*t, h+0.02-0.08*t*t+0.03*np.sin(t*3), -0.26-t*0.46*gs], 1)
    e = np.sin(np.pi*(t**0.85)*0.96+0.06)**0.7
    segm = 1-0.05*(np.cos(t*np.pi*8) > 0.7)
    m.tube(path, np.stack([e*0.17*gs*segm, e*0.15*gs*segm], 1), sides=m.k(16, 6), rect=BODY, bone=ab, mat='glow' if kind == 'flamer' else 'skin', C=(0.8, 0.7, 0.7))
    m.seg(path[-1]+V(0, 0, 0.03), path[-1]+V(0, -0.03, -0.07), 0.02, 0.003, ab, mat='claw', n=3, sides=5)
    # head
    n0 = V(0, h+0.03, 0.19); hd = m.bone('head', body, n0)
    hs = 1.45 if big else 1.0
    n = m.k(12, 6); t = np.linspace(0, 1, n)
    path = np.stack([0*t, h+0.04+0.02*np.sin(t*3)-0.05*t, 0.2+t*0.26*hs], 1)
    e = np.sin(np.pi*t*0.9+0.15)**0.6
    m.tube(path, np.stack([e*0.13*hs, e*0.1*hs], 1), sides=m.k(14, 6), rect=HEAD, bone=hd)
    fz = 0.2+0.25*hs
    for sx in (1, -1):
        sd = 'L' if sx > 0 else 'R'
        m.ball((sx*0.115*hs, h+0.06, 0.2+0.13*hs), (0.025, 0.04, 0.045), m.k(8), m.k(5, 3), bone=hd, mat='eye')
        j0 = V(sx*0.07*hs, h-0.01, fz-0.03); jb = m.bone('fang'+sd, hd, j0)
        jl = 0.2 if big or kind == 'saw' else 0.13
        jp = spline([j0, j0+V(sx*0.05, -0.01, jl*0.5), j0+V(sx*0.0, -0.03, jl*0.9), j0+V(-sx*0.06, -0.04, jl)], m.k(8, 4))
        metal = kind in ('soldier', 'saw')
        jr = np.linspace(0.035 if metal else 0.028, 0.004, len(jp))
        m.tube(jp, np.stack([jr*0.6, jr*1.4], 1), sides=m.k(6, 4), bone=jb, mat='metal' if metal else 'claw', C=(1, 1, 1) if metal else (0.4, 0.15, 0.08))
        if metal and lod > 0.7:
            for q in range(2, len(jp)-1):
                p = jp[q]; m.tube([p, p+V(-sx*0.04, 0, 0.01)], [0.012, 0.001], sides=3, bone=jb, mat='metal')
        a0 = V(sx*0.05, h+0.07, fz-0.06); a1 = a0+V(sx*0.12, 0.16, 0.06); a2 = a1+V(sx*0.1, -0.06, 0.22)
        pb = m.bone('palp'+sd, hd, a0)
        m.seg(a0, a1, 0.012, 0.01, pb, 0, n=3, sides=5)
        ap = spline([a1, lerp(a1, a2, 0.5)+V(0, 0.04, 0), a2], m.k(7, 3))
        m.tube(ap, np.linspace(0.011, 0.018, len(ap))*(1+0.2*np.sin(np.arange(len(ap))*3)), sides=5, rect=LEG, bone=pb)
    if big:  # head shield
        n = m.k(8, 4); t = np.linspace(0, 1, n)
        path = np.stack([0*t, h+0.1+0.05*np.sin(t*3), lerp(0.0, 0.5, t)], 1)
        w = prof([(0, 0.12), (0.4, 0.24), (1, 0.1)], n)
        G = np.zeros((n, 9, 3))
        for i in range(n):
            for j, u in enumerate(np.linspace(-1, 1, 9)):
                G[i, j] = path[i]+V(u*w[i], 0.06*(1-u*u)-0.04*u*u, 0)
        m.grid(G, C=(0.8, 0.75, 0.7), mat='metal', bone=hd, flip=True)
        m.grid(G-V(0, 0.012, 0), C=(0.4, 0.4, 0.4), mat='metal', bone=hd)
    if kind == 'artillery':
        m.ball((0, h+0.08, 0.36), (0.16, 0.12, 0.16), 12, 8, bone=hd, mat='metal', C=(0.7, 0.65, 0.6))
        sp = spline([(0, h+0.15, 0.4), (0, h+0.35, 0.3), (0, h+0.42, 0.05), (0, h+0.4, -0.1)], 10)
        m.tube(sp, np.stack([np.full(10, 0.03), np.full(10, 0.008)], 1), sides=6, bone=hd, mat='metal')
        m.ball((0, h+0.45, -0.1), 0.07, 12, 8, bone=hd, mat='glow')
    for i, a in enumerate((0.75, 1.6, 2.45)):
        for sx in (1, -1):
            d = V(sx*math.sin(a), 0, math.cos(a)); R = (0.42, 0.45, 0.55)[i]
            hip = V(sx*0.05, h-0.05, (0.12, 0.0, -0.12)[i])
            knee = hip+d*R*0.45+V(0, 0.1, 0); foot = V(hip[0], 0, hip[2])+d*R
            m.leg(i, sx, hip, knee, lerp(knee, foot, 0.7)+d*0.03, foot, 0.02*(1.3 if big else 1), spines=1)
    m.finish(name, {'kind': 'ant', 'height': h}, 0.25)


def beetle(name, lod=1.0):
    m = Bug(8, lod); h = 0.2
    body = m.bone('body', -1, (0, h, 0))
    n = 16; t = np.linspace(0, 1, n)
    path = np.stack([0*t, h+0.02*np.sin(t*3)+0*t, lerp(-0.5, 0.12, t)], 1)
    e = prof([(0, 0.3), (0.1, 0.85), (0.4, 1), (0.9, 0.95), (1, 0.7)], n)
    m.tube(path, np.stack([e*0.26, e*0.15], 1), sides=24, rect=BODY, bone=body, shape=lambda tt, a: 1+0.025*math.cos(a*24)-(0.06 if abs(a-math.pi/2) < 0.1 else 0))
    ab = m.bone('abdomen', body, (0, h, 0))
    m.ball((0, h+0.01, 0.2), (0.19, 0.12, 0.12), 16, 10, rect=HEAD, bone=body)
    hd = m.bone('head', body, (0, h, 0.3))
    m.ball((0, h-0.01, 0.36), (0.11, 0.08, 0.09), 12, 8, rect=HEAD, bone=hd)
    for sx in (1, -1):
        sd = 'L' if sx > 0 else 'R'
        m.ball((sx*0.09, h+0.01, 0.39), 0.03, 8, 5, bone=hd, mat='eye')
        j0 = V(sx*0.04, h-0.04, 0.43); jb = m.bone('fang'+sd, hd, j0)
        m.seg(j0, j0+V(-sx*0.03, -0.01, 0.08), 0.02, 0.004, jb, mat='claw', n=3, sides=5)
        a0 = V(sx*0.06, h+0.03, 0.43); pb = m.bone('palp'+sd, hd, a0); a1 = a0+V(sx*0.12, 0.08, 0.14)
        m.seg(a0, a1, 0.015, 0.015, pb, n=3, sides=5)
        for q in range(14):  # fan antennae
            a = q/14*2*math.pi; d = V(math.cos(a), math.sin(a)*0.8, 0.3)
            m.tube([a1, a1+norm(d)*0.09], [0.012, 0.004], sides=4, bone=pb, rect=LEG, C=(1, 0.9, 0.7))
    for i, a in enumerate((0.8, 1.6, 2.4)):
        for sx in (1, -1):
            d = V(sx*math.sin(a), 0, math.cos(a)); hip = V(sx*0.14, h-0.07, (0.18, 0.02, -0.15)[i])
            knee = hip+d*0.2+V(0, 0.05, 0); foot = V(hip[0], 0, hip[2])+d*0.34
            m.leg(i, sx, hip, knee, lerp(knee, foot, 0.7), foot, 0.028, C=(0.5, 0.4, 0.4))
    m.finish(name, {'kind': 'ant', 'height': h}, 0.25)


def gear():
    """Accessories worn by spiders, in the portia rig's space."""
    h = 0.30
    def out(m, nm): write_pack(os.path.join(OUT, nm+'.bin'), m)
    # Paussid carapace: overlapping ridged plates lashed on with silk, one suit for the abdomen and a hood for the head.
    def abdomen(t):
        e = math.sin(math.pi*(t**0.8)*0.97+0.04)**0.8
        return h+0.01+0.07*math.sin(math.pi*t*0.9)-0.05*t, -0.12-t*0.6, e*0.19, e*0.17
    def thorax(t):
        k = [0, 0.15, 0.45, 0.8, 0.95, 1]
        return h+0.02*t, lerp(-0.132, 0.252, t), np.interp(t, k, [0.25, 0.8, 1.0, 0.95, 0.8, 0.3])*0.17, np.interp(t, [0, 0.2, 0.5, 0.85, 0.96, 1], [0.25, 0.75, 1.0, 1.02, 0.85, 0.3])*0.15
    def plate(m, body, t0, t1, a0, a1, lift, seed, tone=1.0, ridges=7, wood=False):
        rng = np.random.default_rng(seed); base = (np.array([0.95, 0.85, 0.75]) if wood else np.array([0.50, 0.27, 0.13]))*tone*rng.uniform(0.85, 1.12)
        nu, nv = (17, 7) if wood else (33, 9); G = np.zeros((nv, nu, 3)); C = np.zeros((nv, nu, 3)); wob = rng.uniform(0, 6)
        for i, v in enumerate(np.linspace(0, 1, nv)):
            for j, u in enumerate(np.linspace(0, 1, nu)):
                edge = abs(u*2-1)
                t = lerp(t0, t1, v) - (t1-t0)*0.35*edge**3*v + 0.012*math.sin(u*9+wob)*v
                a = lerp(a0, a1, u)
                y, z, rx, ry = body(min(max(t, 0.02), 0.98))
                ridge = 0.5+0.5*math.cos(u*ridges*2*math.pi)
                k = lift+0.012+0.022*v**1.5+0.006*ridge-0.03*edge**6
                if i == nv-1: k -= 0.016  # rolled lip
                G[i, j] = (math.sin(a)*(rx+k), y+math.cos(a)*(ry+k), z)
                shade = (0.45+0.55*sstep(0, 0.5, v))*(0.78+0.3*ridge)*(1-0.35*edge**4)*(0.9+0.2*fbm(G[i, j], 2, 18, seed))
                C[i, j] = base*shade*(np.array([1.25, 1.15, 1.0]) if i >= nv-2 else 1)
        m.grid(G, G[..., [0, 2]]*2.5+seed*0.37 if wood else None, C, 'wood' if wood else 'chitin')
    def lash(m, body, t, lift, a=2.2):
        y, z, rx, ry = body(t)
        m.tube([(math.sin(q)*(rx+lift), y+math.cos(q)*(ry+lift), z+0.01*math.sin(q*3)) for q in np.linspace(-a, a, 19)], 0.008, sides=5, up=(0, 0, 1), mat='silk')
    m = Mesh()  # carved wooden plates over the abdomen (bone: abdomen)
    for q in range(4):
        t0 = 0.12+q*0.19
        plate(m, abdomen, t0, t0+0.28, -1.9, 1.9, 0.035-q*0.004, 50+q, ridges=5, wood=True)
    lash(m, abdomen, 0.36, 0.065, 2.0)
    out(m, 'g_armor')
    m = Mesh()
    for q in range(5):
        t0 = 0.06+q*0.175
        plate(m, abdomen, t0, t0+0.27, -2.3, 2.3, 0.03-q*0.004, q, ridges=12)
    for q, t in enumerate((0.3, 0.62)):
        for sx in (-1, 1): plate(m, abdomen, t, t+0.2, sx*0.9 if sx > 0 else -2.0, 2.0 if sx > 0 else -0.9, 0.05, 10+q*2+sx, 1.15, 4)
    lash(m, abdomen, 0.2, 0.062); lash(m, abdomen, 0.55, 0.06)
    ao = 0.45+0.55*bake_ao(m, 0.12, 24); write_pack(os.path.join(OUT, 'g_shell.bin'), m, ao=ao)
    m = Mesh()  # hood, bone: body. Runs from the brow back over the thorax.
    def hood(t): return thorax(1-t)
    for q in range(3):
        t0 = 0.02+q*0.3
        plate(m, hood, t0, t0+0.4, -1.75, 1.75, 0.022-q*0.003, 30+q, ridges=10)
    lash(m, hood, 0.55, 0.05, 1.9)
    ao = 0.45+0.55*bake_ao(m, 0.12, 24); write_pack(os.path.join(OUT, 'g_hood.bin'), m, ao=ao)
    m = Mesh()  # space kit: abdomen pack, jets
    m.ball((0, h-0.1, -0.42), (0.13, 0.08, 0.2), 14, 8, mat='shell', C=(0.8, 0.74, 0.62))
    for sx in (-1, 1):
        m.ball((sx*0.2, h+0.06, -0.42), (0.06, 0.07, 0.17), 16, 10, mat='shell', C=(0.78, 0.7, 0.56))
        for dz in (-0.08, 0.0, 0.08): m.cyl((sx*0.2, h+0.06, -0.42+dz), (sx*0.2, h+0.06, -0.405+dz), 0.058 if dz else 0.066, None, 12, (0.6, 0.5, 0.4), 'metal', caps=False)
        m.cyl((sx*0.2, h+0.06, -0.56), (sx*0.2, h+0.06, -0.66), 0.03, 0.045, 10, (0.5, 0.5, 0.5), 'metal')
        m.ball((sx*0.2, h+0.13, -0.36), 0.02, 8, 5, mat='glow')
    for q in range(3):
        z = -0.3-q*0.12
        ring = [(math.sin(a)*0.215, h+0.06+math.cos(a)*0.2, z) for a in np.linspace(0, 2*math.pi, 17)]
        m.tube(ring, 0.012, sides=5, up=(0, 0, 1), mat='silk')
    out(m, 'g_astro')
    m = Mesh()  # mask
    m.ball((0, h+0.02, 0.2), (0.2, 0.15, 0.13), 16, 10, mat='glass')
    out(m, 'g_mask')
    m = Mesh()  # shield on palp
    m.ball((0, 0, 0), (0.11, 0.14, 0.03), 14, 8, mat='wood', C=(1.0, 0.45, 0.2))
    out(m, 'g_shield')
    m = Mesh()  # launcher under body
    m.cyl((0, h-0.14, -0.1), (0, h-0.14, 0.35), 0.035, 0.025, 10, (0.7, 0.6, 0.5), 'shell')
    out(m, 'g_launcher')


if __name__ == '__main__':
    which = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    jobs = {
        'portia': lambda: spider('portia'), 'portia_lo': lambda: spider('portia_lo', 0.5),
        'tarantula': lambda: spider('tarantula', 1, 'tarantula'), 'scytodes': lambda: spider('scytodes', 1, 'scytodes'),
        'ant': lambda: ant('ant'), 'ant_lo': lambda: ant('ant_lo', 0.5), 'soldier': lambda: ant('soldier', 1, 'soldier'),
        'sawant': lambda: ant('sawant', 1, 'saw'), 'flamer': lambda: ant('flamer', 1, 'flamer'), 'artillery': lambda: ant('artillery', 1, 'artillery'),
        'beetle': lambda: beetle('beetle'), 'gear': gear,
    }
    for k, f in jobs.items():
        if not which or k in which: f()
