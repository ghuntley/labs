# blender -b --python props.py -- [names]
# Spacecraft, ship interiors, trees and spider architecture, modelled and AO-baked in Blender.
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import detail as dt
from detail import hard

R = np.random.default_rng(11)
X90 = rot((1, 0, 0), math.pi/2)   # lathe axis Y -> Z
Z90 = rot((0, 0, 1), -math.pi/2)  # lathe axis Y -> X

def split_normals(mesh, angle=40):
    """Crease-aware normals: unweld corners whose faces differ by more than angle."""
    P, UV, C, B, F, Mi = mesh.arrays()
    fn = np.cross(P[F[:, 1]]-P[F[:, 0]], P[F[:, 2]]-P[F[:, 0]]); fu = norm(fn)
    key = np.round(P*1000).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    cf = inv[F].ravel(); fi = np.repeat(np.arange(len(F)), 3)
    order = np.argsort(cf, kind='stable'); cs = cf[order]
    starts = np.r_[0, np.nonzero(np.diff(cs))[0]+1, len(cs)]
    out = np.zeros((len(cf), 3)); cosA = math.cos(math.radians(angle))
    for a, b in zip(starts[:-1], starts[1:]):
        idx = order[a:b]; f = fi[idx]
        if b-a > 200: out[idx] = fn[f].sum(0); continue
        w = (fu[f] @ fu[f].T) > cosA
        out[idx] = w @ fn[f]
    out = norm(out)
    A = np.zeros((len(P), 4))
    for k, N in mesh.nrm.items(): A[k:k+len(N)] = N
    A = A[F.ravel()]; has = np.abs(A[:, :3]).sum(1) > 0; out[has] = A[has, :3]  # authored normals win
    Q = np.hstack([P[F.ravel()], UV[F.ravel()], C[F.ravel()], out, A[:, 3:]])
    uq, first, back = np.unique(np.round(Q, 4), axis=0, return_index=True, return_inverse=True)
    Q = Q[first]
    m = Mesh(); m.mats = list(mesh.mats)
    m.add(Q[:, :3], back.ravel().reshape(-1, 3), Q[:, 3:5], Q[:, 5:8]); m.m[-1] = Mi
    m.bevel = Q[:, 11] if mesh.nrm else None
    return m, Q[:, 8:11]

def finish(m, name, dist=2.0, angle=40, ground=None, lo=0.3, extra=None, samples=24, ao=True):
    m2, N = split_normals(m, angle)
    occ = None
    if ao:
        occ = bake_ao(m2, dist=dist, samples=samples, ground=ground, N=N, skip=('glow', 'glow2', 'glow3', 'glass', 'leaf', 'screen', 'silk', 'web'))
        occ = lo + (1-lo)*occ
    write_pack(os.path.join(OUT, name+'.bin'), m2, N, extra, False, occ, m2.bevel)

def torus(m, c, r, t, M=None, seg=48, sides=10, flat=1.0, **kw):
    a = np.linspace(0, 2*np.pi, seg+1)
    path = np.stack([np.cos(a)*r, np.zeros_like(a), np.sin(a)*r], 1)
    m.tube(path, np.tile([t, t*flat], (seg+1, 1)), sides=sides, rect=(0, 0, 1, max(1, round(r*2))), **kw)
    if M is not None: m.p[-1] = m.p[-1] @ np.asarray(M).T
    m.p[-1] = m.p[-1] + np.asarray(c, float)

def hullz(m, prof_, c=(0, 0, 0), sides=24, mat='hull', C=(1, 1, 1), uvs=0.1, sx=1.0):
    """Lathe around Z. prof_: (radius, z)."""
    pr = np.asarray(prof_, float)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))]
    circ = 2*np.pi*pr[:, 0].max()
    path = np.stack([np.zeros(len(pr)), np.zeros(len(pr)), pr[:, 1]], 1)
    m.tube(path, np.stack([pr[:, 0]*sx, pr[:, 0]], 1), sides=sides, mat=mat, C=C, rect=(0, 0, max(1, round(circ*uvs)), L[-1]*uvs))
    m.uv[-1][:, 1] = np.repeat(L*uvs, sides+1)
    m.p[-1] = m.p[-1] + np.asarray(c, float)

def greeble(m, c, r, z0, z1, n, s, mat='hull', C=(0.8, 0.8, 0.8)):
    for _ in range(n):
        a = R.random()*2*np.pi; z = R.uniform(z0, z1); w, h, l = s*R.uniform(0.4, 1.5, 3)
        p = V(c[0]+math.cos(a)*(r+h*0.3), c[1]+math.sin(a)*(r+h*0.3), c[2]+z)
        k = R.uniform(0.6, 1.1)
        mb = m.micro; m.micro = 0  # small blocks stay plain
        m.box(p, (h, w, l*1.5), rot((0, 0, 1), a), np.array(C)*k, mat, uvs=0.2); m.micro = mb

def ring_of(n, f):
    for i in range(n): f(i, i/n*2*np.pi)

# ------------------------------------------------------------------ spacecraft
def brin():
    m = hard(0.15); dt.reseed(1)
    hullz(m, [(0, -60), (1.5, -55), (2.5, -40), (3, 30), (2, 50), (0, 62)], mat='hullw', uvs=0.08)
    for z in (-30, -10, 10, 25): hullz(m, [(3, z-1), (4, z-0.5), (4, z+0.5), (3, z+1)], mat='metal', C=(0.7, 0.7, 0.75))
    torus(m, (0, 0, 0), 26, 3.2, X90, 72, 14, 1.3, mat='hullw')
    torus(m, (0, 0, 0), 26, 3.35, X90, 72, 6, 0.12, mat='glow')
    def spoke(i, a):
        d = V(math.cos(a), math.sin(a), 0)
        m.cyl(d*3, d*24, 0.7, 0.7, 8, (0.8, 0.8, 0.8), 'hullw', uvs=0.1)
        m.box(d*26+V(0, 0, 0), (7.5, 5, 10), rot((0, 0, 1), a), (0.85, 0.85, 0.9), 'hullw', uvs=0.1, bevel=0.6)
    ring_of(6, spoke)
    # sentry pod at the bow, barrel and flask astern
    hullz(m, [(0, 36), (4.5, 38), (5.5, 44), (4.5, 50), (0, 53)], mat='hullw', C=(0.9, 0.85, 0.75), uvs=0.1)
    hullz(m, [(0, -58), (6, -57), (7, -52), (7, -40), (5, -36), (2.5, -35)], mat='hull', C=(0.9, 0.7, 0.5), uvs=0.1)
    hullz(m, [(0, -50), (2, -49), (2.4, -44), (1.2, -40), (1, -37), (0, -37)], c=(10, 0, 0), mat='glow2')
    m.cyl((6, 0, -44), (9, 0, -44), 0.5, mat='metal')
    for s in (-1, 1):
        m.box((s*14, 0, -24), (22, 0.3, 9), None, (0.15, 0.2, 0.35), 'panel', uvs=0.2)
        m.box((0, s*12, 20), (0.3, 18, 7), None, (0.9, 0.9, 0.9), 'hullw', uvs=0.1)
    greeble(m, (0, 0, 0), 3, -30, 30, 60, 1.2, 'hullw')
    dt.spikes(m, (0, 0, 0), 2.8, -28, 28, 9, 9); dt.conduits(m, (0, 0, 0), 2.8, -30, 30, 5, 0.18)
    dt.seams(m, hullz, 7, -51, -41, 5, 0.25, C=(0.4, 0.35, 0.3)); dt.fins(m, (0, 0, 0), 7, -46, 6, 3, 6, 0.2)
    for i in range(12):
        a = i/12*6.283+0.26; d = V(math.cos(a), math.sin(a), 0)
        if i % 2: dt.mast(m, d*29, d, 6, 0.15)
        else: m.box(d*29.2, (1.6, 3, 4), rot((0, 0, 1), a), (0.8, 0.8, 0.85), 'hullw', uvs=0.1, bevel=0.3)
    finish(m, 'brin', 8)

def pod():
    m = hard(0.08); dt.reseed(2)
    hullz(m, [(0, -10), (3, -9.5), (4.6, -7), (5, -3), (5, 3), (4.4, 6.5), (2.5, 9), (0, 10)], sides=32, mat='hullw', C=(0.85, 0.8, 0.72), uvs=0.12)
    for z in (-4, 0, 4): hullz(m, [(5, z-0.4), (5.4, z-0.2), (5.4, z+0.2), (5, z+0.4)], sides=32, mat='metal', C=(0.6, 0.55, 0.5))
    hullz(m, [(4.7, 5.2), (4.85, 5.4), (4.6, 6.2), (4.4, 6.3)], sides=32, mat='glow')
    def wing(i, a):
        M = rot((0, 0, 1), a); d = M @ V(1, 0, 0)
        m.cyl(d*4.5, d*9, 0.25, mat='metal')
        for k in range(3): m.box(d*(11+k*4.6), (4.3, 0.15, 7), M, (0.12, 0.16, 0.3), 'panel', uvs=0.25)
    ring_of(4, lambda i, a: wing(i, a+0.785))
    m.cyl((0, 0, 9.5), (0, 0, 16), 0.15, 0.05, 6, mat='metal')
    hullz(m, [(0.2, 12), (2.5, 12.6), (3.5, 13.6)], sides=20, mat='metal', C=(0.9, 0.9, 0.9))
    m.cyl((0, -4.5, 2), (0, -7, 4), 0.8, 0.5, 10, (0.5, 0.5, 0.5), 'metal')  # laser
    m.ball((0, -7.1, 4.1), 0.45, 8, 6, mat='glow3')
    greeble(m, (0, 0, 0), 5, -3.5, 3.5, 40, 0.7, 'hullw', (0.8, 0.75, 0.7))
    dt.seams(m, hullz, 5, -2, 2, 2, 0.08, sides=32); dt.spikes(m, (0, 0, 0), 4.9, -3, 3, 6, 3.5)
    dt.fins(m, (0, 0, 0), 4.2, -7.5, 4, 2.2, 2.5, 0.12, (0.7, 0.68, 0.62), 'hullw')
    for i in range(4):
        a = i*1.571; d = V(math.cos(a), math.sin(a), 0); m.cyl(d*2+V(0, 0, 8.5), d*3.2+V(0, 0, 12), 0.06, 0.02, 4, mat='metal', caps=False)
    finish(m, 'pod', 3)

def barrel():
    m = hard(0.08); dt.reseed(3)
    hullz(m, [(0, -8), (5, -7.5), (6, -5), (6, 5), (4.5, 7.5), (0, 8)], mat='hull', C=(0.9, 0.7, 0.5), uvs=0.12)
    for z in (-4, 0, 4): hullz(m, [(6, z-0.3), (6.3, z), (6, z+0.3)], mat='metal')
    dt.conduits(m, (0, 0, 0), 6, -5, 5, 6, 0.15); dt.plates(m, (0, 0, 0), 6, -4.5, 4.5, 18, 1.6, C=(0.85, 0.68, 0.5), uvs=0.2)
    dt.fins(m, (0, 0, 0), 5.8, -5.5, 6, 1.8, 2.5, 0.15); greeble(m, (0, 0, 0), 6, -4, 4, 16, 0.6)
    finish(m, 'barrel', 2, ao=False)

def gilgamesh():
    m = hard(0.3); dt.reseed(4); G = (0.78, 0.76, 0.72)
    # spine
    hullz(m, [(0, -150), (14, -148), (16, -120), (10, -100), (9, 90), (14, 110), (12, 140), (4, 160), (0, 165)], sides=24, C=G, uvs=0.03)
    # engine block
    hullz(m, [(18, -150), (26, -140), (26, -105), (14, -95)], C=(0.6, 0.6, 0.6), uvs=0.04)
    def eng(i, a):
        c = (math.cos(a)*14*(i > 0), math.sin(a)*14*(i > 0), 0)
        hullz(m, [(9, -172), (7, -162), (4, -152), (5, -146)], c=c, mat='metal', C=(0.4, 0.38, 0.36), sides=16)
        hullz(m, [(0, -160), (7.5, -168)], c=c, mat='glow', sides=16)
    for i in range(7): eng(i, i/6*2*np.pi)
    # cargo drums
    for k, z in enumerate((-80, -55, -30)):
        hullz(m, [(9, z-11), (24, z-9), (27, z-5), (27, z+5), (24, z+9), (9, z+11)], sides=32, C=np.array(G)*(0.9+0.08*k), uvs=0.035)
        greeble(m, (0, 0, 0), 27, z-5, z+5, 50, 2.2)
        for i in range(8):
            a = i/8*2*np.pi+k*0.3; d = V(math.cos(a), math.sin(a), 0)
            hullz(m, [(0, z-10), (4, z-8), (4.5, z), (4, z+8), (0, z+10)], c=d*30, sides=10, C=(0.7, 0.62, 0.5), uvs=0.08)
    # crew torus
    for z, r in ((30, 48), (62, 40)):
        torus(m, (0, 0, z), r, 6, X90, 80, 12, 1.4, mat='hull', C=G)
        torus(m, (0, 0, z), r+5.6, 0.8, X90, 80, 4, 2.5, mat='glow2')
        def sp(i, a):
            d = V(math.cos(a), math.sin(a), 0); o = V(0, 0, z)
            m.cyl(o+d*8, o+d*(r-4), 2.2, 1.8, 8, G, 'hull', uvs=0.05)
            m.box(o+d*r, (15, 12, 20), rot((0, 0, 1), a), (0.7, 0.7, 0.68), 'hull', uvs=0.05, bevel=1.5)
        ring_of(6, sp)
    # radiators and salvaged imperial plating
    for i in range(4):
        a = i*np.pi/2+0.4; M = rot((0, 0, 1), a); d = M @ V(1, 0, 0)
        m.box(d*34+V(0, 0, -5), (44, 0.6, 16), M, (0.35, 0.3, 0.28), 'panel', uvs=0.05)
        m.box(d*13+V(0, 0, 120), (6, 10, 34), M, (0.95, 0.95, 1.0), 'hullw', uvs=0.05, bevel=1)
    # forward shield and array
    hullz(m, [(10, 138), (34, 142), (36, 146), (20, 152), (6, 156)], sides=40, C=(0.55, 0.55, 0.55), uvs=0.04)
    hullz(m, [(3, 156), (2, 185), (0.5, 195)], sides=10, mat='metal')
    m.ball((0, 0, 186), 2.5, 10, 6, mat='glow3')
    greeble(m, (0, 0, 0), 9.5, -15, 100, 160, 2.5)
    greeble(m, (0, 0, 0), 26, -140, -105, 60, 3)
    for i in range(30):
        a = R.random()*6.28; z = R.uniform(-140, 140)
        m.box((math.cos(a)*28, math.sin(a)*28, z if z < -20 else -60), (1, 1, 1), None, mat='glow2')
    m.micro = 0
    for z in (-80, -55, -30):
        dt.seams(m, hullz, 27, z-3, z+3, 3, 0.35, sides=32); dt.plates(m, (0, 0, 0), 27, z-4, z+4, 14, 5, uvs=0.05); dt.spikes(m, (0, 0, 0), 27, z-4, z+4, 3, 14)
    dt.seams(m, hullz, 26, -136, -108, 5, 0.5); dt.fins(m, (0, 0, 0), 26, -125, 8, 9, 18, 0.6, (0.4, 0.38, 0.36))
    dt.conduits(m, (0, 0, 0), 9.3, -15, 90, 8, 0.6); dt.spikes(m, (0, 0, 0), 9.5, -15, 95, 10, 22)
    dt.spikes(m, (0, 0, 0), 12, 112, 136, 6, 16); dt.seams(m, hullz, 9.4, -10, 85, 10, 0.5, C=(0.45, 0.45, 0.45), lift=1.06)
    for i in range(4):
        a = i*1.571+1.2; d = V(math.cos(a), math.sin(a), 0); dt.truss(m, d*12+V(0, 0, -100), d*12+V(0, 0, -92), 3, 3)
        dt.mast(m, d*30+V(0, 0, 148), d*0.5+V(0, 0, 1), 22, 0.5)
    for z, r in ((30, 48), (62, 40)):
        for i in range(18):
            a = i/18*6.283+0.17; d = V(math.cos(a), math.sin(a), 0)
            if i % 3 == 1: dt.mast(m, d*(r+5)+V(0, 0, z), d, 10, 0.35, arms=2)
            elif i % 3 == 2: m.box(d*(r+5.5)+V(0, 0, z+3), (3, 5, 6), rot((0, 0, 1), a), (0.65, 0.64, 0.6), 'hull', uvs=0.08)
    finish(m, 'gilgamesh', 25, samples=16)

def shuttle(name='shuttle', wreck=False):
    m = hard(0.02); dt.reseed(5); n = 28; t = np.linspace(0, 1, n)
    z0 = -1.0 if wreck else -6
    z = lerp(z0, 6, t); u = (z+6)/12
    w = np.interp(u, [0, 0.1, 0.6, 0.85, 1], [1.8, 2.3, 2.3, 1.5, 0.3]); h = np.interp(u, [0, 0.1, 0.6, 0.85, 1], [1.3, 1.6, 1.6, 1.1, 0.3])
    path = np.stack([0*t, 1.8-0.5*sstep(0.6, 1, u), z], 1)
    C = (0.35, 0.32, 0.3) if wreck else (0.8, 0.8, 0.78)
    skin = 'hull' if wreck else 'hullw'
    m.tube(path, np.stack([w, h], 1), sides=28, rect=(0, 0, 3, 3), C=C, mat=skin, shape=lambda tt, a: 1-0.12*math.cos(4*a))
    m.tube(path[:1].repeat(2, 0)+np.array([[0, 0, -0.05], [0, 0, 0]]), np.array([[0.01, 0.01], [w[0], h[0]]]), sides=16, C=(0.2, 0.2, 0.2), mat='metal')
    # canopy
    m.ball((0, 2.75, 3.6), (1.1, 0.5, 1.3), 14, 8, M=rot((1, 0, 0), 0.25), mat='glass')
    for s in (-1, 1):
        if not wreck:
            G = np.array([[[s*1.8, 1.4, 1.5], [s*5.5, 1.0, -3.5]], [[s*1.8, 1.4, -5], [s*5.5, 1.0, -5.2]]])
            for dy in (0.12, -0.12):
                for fl in (True, False): m.grid(G+V(0, dy, 0), G[..., [0, 2]]*0.3, C, skin, flip=fl)
            m.box((s*5.5, 1.0, -4.35), (0.2, 0.3, 1.8), None, C, 'hull')
            hullz(m, [(0.9, -7), (0.7, -6), (1.0, -5), (1.0, -1), (0.6, 0)], c=(s*2.6, 1.9, 0), sides=14, C=(0.6, 0.6, 0.6), uvs=0.3)
            hullz(m, [(0, -6.6), (0.8, -6.95)], c=(s*2.6, 1.9, 0), sides=14, mat='glow')
            for zz in (-3.5, 3): m.cyl((s*1.5, 0.8, zz), (s*2, 0, zz), 0.12, mat='metal'); m.box((s*2, 0.05, zz), (0.6, 0.1, 0.9), None, mat='metal')
        m.box((s*2.25, 2.0, 1.0 if wreck else 0), (0.1, 0.25, 3 if wreck else 7), None, (0.8, 0.4, 0.1), 'paint')
    if not wreck:
        G = np.array([[[0, 3.2, -2], [0, 5.2, -5]], [[0, 3.2, -5.8], [0, 5.2, -6.2]]])
        m.grid(G, G[..., [2, 1]]*0.3, C, skin); m.grid(G, G[..., [2, 1]]*0.3, C, skin, flip=True)
        for zz in (-4, -1.5, 1): m.tube([V(math.cos(a)*2.33*(1-0.12*math.cos(4*a)), 1.8+math.sin(a)*1.63*(1-0.12*math.cos(4*a)), zz) for a in np.linspace(0, 2*np.pi, 29)], 0.05, sides=5, up=(0, 0, 1), mat='metal', C=(0.4, 0.4, 0.4))
        for s in (-1, 1):
            for zz in (-0.5, 0.5, 1.5, 2.5): m.box((s*2.2, 2.5, zz), (0.12, 0.3, 0.5), rot((0, 0, 1), s*0.3), mat='glow')
    else:
        for i in range(14):
            a = R.random()*6.28; p = V(math.cos(a)*2.1, 1.8+math.sin(a)*1.5, z0)
            m.box(p+V(0, 0, -0.5), (0.1, 0.5, R.uniform(0.6, 1.8)), rot((0, 0, 1), a) @ rot((0, 1, 0), R.normal(0, 0.4)), (0.2, 0.18, 0.16), 'metal')
    if not wreck:
        dt.mast(m, (0.6, 3.2, -1), (0.1, 1, -0.4), 1.2, 0.03); dt.mast(m, (-0.7, 3.1, 0.5), (-0.2, 1, -0.3), 0.8, 0.025, arms=1)
        for i in range(5): m.box((0, 3.22, -1.2+i*0.5), (1.0, 0.08, 0.36), None, (0.6, 0.6, 0.6), 'hull', uvs=0.4)
        for s in (-1, 1):
            m.box((s*1.9, 1.0, -1), (0.3, 0.3, 4), None, (0.55, 0.55, 0.55), 'hull', uvs=0.4)
            dt.seams(m, hullz, 1.0, -4.5, -1.5, 4, 0.04, c=(s*2.6, 1.9, 0), sides=14, lift=1.03)
            m.cyl((s*5.5, 1.0, -3.5), (s*5.5, 1.0, -2.2), 0.04, 0.01, 4, mat='metal', caps=False)
            m.box((s*0.9, 0.55, 1.5), (0.5, 0.25, 1.4), None, (0.5, 0.5, 0.5), 'hull', uvs=0.4)
    else:
        dt.mast(m, (0.5, 3.0, 0.5), (0.5, 1, -0.6), 1.4, 0.04, (0.3, 0.3, 0.3))
        for i in range(6): m.box((dt.D.uniform(-1, 1), 3.1, dt.D.uniform(-0.5, 2)), (0.7, 0.06, 0.5), rot((1, 0, 0.3), dt.D.normal(0, 0.3)), (0.3, 0.28, 0.26), 'hull', uvs=0.4)
    finish(m, name, 2, ground=0)

def drone():
    m = hard(0.012); dt.reseed(6)
    hullz(m, [(0, -1), (0.35, -0.8), (0.45, 0), (0.3, 0.7), (0, 1)], sides=12, C=(0.8, 0.8, 0.8), uvs=0.6)
    m.ball((0, 0, 0.75), 0.22, 10, 6, mat='glow3')
    hullz(m, [(0, -0.95), (0.28, -1.05)], sides=12, mat='glow')
    for i in range(3):
        a = i*2.094+0.52; M = rot((0, 0, 1), a); d = M @ V(1, 0, 0)
        m.box(d*0.7+V(0, 0, -0.3), (0.8, 0.06, 0.7), M, (0.6, 0.6, 0.62), 'hull', uvs=0.6)
        hullz(m, [(0.08, -0.9), (0.12, -0.6), (0.12, 0.3), (0.03, 0.6)], c=d*1.1, sides=8, mat='metal')
    dt.seams(m, hullz, 0.44, -0.25, 0.2, 3, 0.025, sides=16, lift=1.04)
    dt.mast(m, (0, 0.4, -0.4), (0, 1, -0.8), 0.6, 0.015, arms=1)
    for i in range(3):
        a = i*2.094+1.57; M = rot((0, 0, 1), a); d = M @ V(1, 0, 0)
        m.box(d*0.44+V(0, 0, -0.1), (0.1, 0.22, 0.5), M, (0.55, 0.55, 0.58), 'hull', uvs=0.8)
        m.cyl(d*0.4+V(0, 0, 0.3), d*0.5+V(0, 0, 0.9), 0.015, 0.005, 4, mat='metal', caps=False)
    finish(m, 'drone', 0.6)

def station():
    m = Mesh()
    hullz(m, [(20, -160), (22, -150), (22, 150), (20, 160)], sides=32, C=(0.8, 0.8, 0.78), uvs=0.02)
    hullz(m, [(20, 160), (18, 150), (18, -150), (20, -160)], sides=32, C=(0.4, 0.4, 0.4), uvs=0.02)
    for k, z in enumerate((-110, -55, 0, 55, 110)):
        seg = 64 if k < 3 else 40
        a = np.linspace(0, 2*np.pi*(1 if k < 3 else 0.45+0.2*(k-3)), seg)
        r = 70
        path = np.stack([np.cos(a)*r, np.sin(a)*r, np.full(seg, z)], 1)
        m.tube(path, np.tile([9, 12], (seg, 1)), sides=8, up=(0, 0, 1), rect=(0, 0, 2, 12), C=(0.85, 0.85, 0.82), mat='hullw' if k % 2 else 'hull')
        if k < 3: torus(m, (0, 0, z), r+11.5, 1.2, X90, 64, 4, 3, mat='glow2' if k == 0 else 'metal')
        for i in range(8):
            b = i/8*2*np.pi
            if b > a[-1]: continue
            d = V(math.cos(b), math.sin(b), 0); o = V(0, 0, z)
            m.cyl(o+d*20, o+d*(r-8), 2.5, 2.5, 8, (0.7, 0.7, 0.7), 'hull', uvs=0.04)
    greeble(m, (0, 0, 0), 22, -150, 150, 200, 4)
    dt.reseed(7); dt.spikes(m, (0, 0, 0), 22, -150, 150, 16, 30); dt.seams(m, hullz, 22, -140, 140, 12, 1.0, sides=32, lift=1.03)
    dt.conduits(m, (0, 0, 0), 22, -150, 150, 8, 1.0)
    finish(m, 'station', 30, samples=12)

# ------------------------------------------------------------------ living craft
def airship():
    m = Mesh(); n = 28; t = np.linspace(0, 1, n)
    e = np.sin(np.pi*t**0.85)**0.65
    path = np.stack([0*t, 0*t+1.5*np.sin(t*3), lerp(-50, 50, t)], 1)
    m.tube(path, np.stack([e*13+0.1, e*12+0.1], 1), sides=40, rect=(0, 0, 4, 5), mat='membrane', C=(0.95, 0.95, 0.97), shape=lambda tt, a: 1+0.035*math.cos(a*12))
    for k in range(12):
        a = k/12*2*np.pi
        rib = path + np.stack([np.cos(a)*(e*13+0.1)*1.04, np.sin(a)*(e*12+0.1)*1.04, 0*t], 1)
        m.tube(rib, 0.18, sides=4, mat='wood', C=(0.6, 0.5, 0.4))
    for k in range(4):  # fins
        a = k*np.pi/2+np.pi/4; d = V(math.cos(a), math.sin(a), 0)
        G = np.array([[d*r+V(0, 0, z) for r in (6, 12, 19)] for z in (-30, -40, -48)])
        G[0, 2] = G[2, 2]+d*0.1+V(0, 0, 6); G[0, 1] = lerp(G[0, 0], G[0, 2], 0.5); G[1, 2] = lerp(G[0, 2], G[2, 2], 0.5)
        m.grid(G, None, (0.9, 0.85, 0.8), 'silk')
    hullz(m, [(0, -16), (1.5, -13), (2.4, -6), (2.6, 6), (2, 13), (0, 17)], c=(0, -19, 4), sides=16, mat='wood', C=(0.75, 0.6, 0.45), uvs=0.2)
    hullz(m, [(2.3, 10), (2.45, 11), (1.6, 14.5), (0, 17.2)], c=(0, -19, 4), sides=16, mat='glass')
    for z in (-8, 0, 8, 14):
        for s in (-1, 1): m.cyl((s*1.5, -17, z), (s*7, -9, z*1.6), 0.08, sides=4, mat='rope', caps=False)
    for z in range(-6, 12, 3):
        for s in (-1, 1): m.ball((s*2.5, -18.6, z), (0.15, 0.4, 0.8), 8, 4, mat='glow2')
    for s in (-1, 1):
        for z in (-10, 12):
            m.cyl((s*10, -6, z), (s*18, -8, z), 0.3, 0.2, 6, (0.6, 0.5, 0.4), 'wood')
            hullz(m, [(0, z-3), (1, z-1), (1.1, z+1), (0, z+2.5)], c=(s*18, -8, 0), sides=10, mat='membrane')
            for b in range(3): m.box((s*18, -8, z+2.2), (7, 0.5, 0.08), rot((0, 0, 1), b*2.094), (0.8, 0.8, 0.8), 'metal')
    dt.reseed(8)
    for k in (7, 12, 17, 22):  # girth bands
        ring = [path[k]+V(math.cos(a)*(e[k]*13+0.1)*1.05, math.sin(a)*(e[k]*12+0.1)*1.05, 0) for a in np.linspace(0, 6.283, 41)]
        m.tube(ring, 0.14, sides=4, up=(0, 0, 1), mat='wood', C=(0.6, 0.5, 0.4))
    for k in range(8, 22, 2):  # dorsal spines
        o = path[k]+V(0, e[k]*12, 0); m.tube([o-V(0, 0.5, 0), o+V(0, 1.5, -1), o+V(0, 2.6, -2.6)], [0.5, 0.25, 0.03], sides=5, mat='wood', C=(0.6, 0.5, 0.4))
    for z in (-10, -4, 2, 8):
        rr = np.interp(z, [-13, -6, 6, 13], [1.5, 2.4, 2.6, 2]); hullz(m, [(rr*0.95, z-0.3), (rr*1.07, z), (rr*0.95, z+0.3)], c=(0, -19, 4), sides=16, mat='wood', C=(0.55, 0.45, 0.35))
    for i in range(6):
        o = V(dt.D.uniform(-1.5, 1.5), -21, dt.D.uniform(-8, 14)); m.tube(spline([o, o+V(0, -3, -1), o+V(dt.D.normal(0, 1), -7, -4)], 8), np.linspace(0.08, 0.02, 8), sides=3, mat='rope')
    finish(m, 'airship', 10, samples=12)

def balloon():
    m = Mesh(); n = 20; t = np.linspace(0, 1, n)
    r = np.where(t < 0.6, 6*np.sin(np.clip(t/0.6, 0, 1)*np.pi/2)**1.6, 6*np.clip(np.cos(np.clip((t-0.6)/0.4, 0, 1)*np.pi/2), 0, 1)**0.7)+0.05
    path = np.stack([0*t, 6+t*18, 0*t], 1)
    m.tube(path, r, sides=32, up=(0, 0, 1), rect=(0, 0, 3, 2), mat='membrane', shape=lambda tt, a: 1+0.04*math.cos(a*16))
    m.ball((0, 0, 0), (1.6, 1.3, 1.6), 16, 10, mat='wood', C=(0.7, 0.6, 0.5))
    m.ball((0, 0.2, 1.1), (1.0, 0.6, 0.7), 12, 8, mat='glass')
    for i in range(8):
        a = i/8*6.283; m.cyl((math.cos(a)*1.2, 0.8, math.sin(a)*1.2), (math.cos(a)*2.5, 10, math.sin(a)*2.5), 0.04, sides=3, mat='rope', caps=False)
    m.ball((0, -2.2, 0), 0.8, 12, 8, mat='glass'); m.ball((0, -2.2, 0), 0.45, 8, 6, mat='glow2')
    for k in range(8):
        a = k/8*6.283; rib = [path[i]+V(math.cos(a), 0, math.sin(a))*r[i]*1.05 for i in range(2, 19)]
        m.tube(rib, 0.06, sides=4, mat='rope')
    for y in (-0.5, 0.1, 0.6): torus(m, (0, y, 0), 1.6*math.sqrt(1-(y/1.3)**2)+0.02, 0.06, seg=24, sides=4, mat='wood', C=(0.5, 0.4, 0.3))
    m.tube([V(0, 23.5, 0), V(0, 25, 0), V(0, 26.5, 0)], [0.4, 0.15, 0.02], sides=6, up=(0, 0, 1), mat='wood', C=(0.6, 0.5, 0.4))
    finish(m, 'balloon', 3, samples=12)

def kite():
    m = Mesh(); G = np.zeros((9, 13, 3))
    for i, v in enumerate(np.linspace(0, 1, 9)):
        for j, u in enumerate(np.linspace(-1, 1, 13)):
            G[i, j] = (u*1.8*(0.5+0.5*math.sin(v*3.14)), 1.6+0.5*(1-u*u)+0.06*math.sin(u*18), lerp(-0.8, 0.8, v)*(1-0.4*u*u))
    m.grid(G, None, (1, 1, 1), 'silk')
    for u in (-1.5, -0.7, 0.7, 1.5):
        for z in (-0.5, 0.5): m.cyl((u*0.15, 0.3, z*0.4), (u, 1.6+0.5*(1-(u/1.8)**2), z), 0.008, sides=3, mat='rope', caps=False)
    finish(m, 'kite', ao=False)

def voyager():
    m = Mesh(); n = 30; t = np.linspace(0, 1, n)
    e = prof([(0, 0.15), (0.2, 0.45), (0.45, 0.5), (0.7, 1.0), (0.88, 0.8), (1, 0.05)], n)
    path = np.stack([0*t, 3*np.sin(t*3), lerp(-60, 60, t)], 1)
    m.tube(path, np.stack([e*20, e*14], 1), sides=36, rect=(0, 0, 4, 6), mat='membrane', C=(0.85, 0.8, 0.72), shape=lambda tt, a: 1+0.08*math.cos(a*6+tt*4))
    hullz(m, [(0, -58), (5, -63)], sides=20, mat='glow')
    torus(m, (0, 0.5, -52), 9, 1.5, X90, 32, 8, mat='metal', C=(0.8, 0.7, 0.5))
    for i in range(6):
        a = i/6*2*np.pi; d = V(math.cos(a), math.sin(a)*0.7, 0); s = V(-math.sin(a), math.cos(a), 0)
        sp = spline([d*10+V(0, 2, 25), d*30+V(0, 2, 10), d*42+V(0, 2, -25), d*40+V(0, 2, -60)], 14)
        m.tube(sp, np.linspace(2.2, 0.3, 14), sides=8, mat='membrane', C=(0.7, 0.6, 0.55))
        G = np.array([[lerp(sp[k], V(0, 2, sp[k][2]-10)+d*8, w)+s*4*math.sin(w*math.pi)*math.sin(k/11*math.pi) for w in np.linspace(0, 1, 7)] for k in range(12)])
        m.grid(G, np.stack(np.meshgrid(np.linspace(0, 1.5, 7), np.linspace(0, 3, 12)), -1), (0.78, 0.86, 0.66), 'vane')
        for k in (3, 6, 9): m.tube(G[k], 0.35, sides=4, mat='membrane', C=(0.7, 0.6, 0.55))
        for k in range(2, 12, 3): m.ball(sp[k], 1.6, 8, 5, mat='glow2')
    for k in range(10):
        z = lerp(-30, 45, k/9); r = np.interp((z+60)/120, t, e)
        for s in (-1, 1): m.ball((s*r*19, 3, z), (1, 1.2, 2.5), 8, 5, mat='glow2')
    dt.reseed(9)
    for k in range(6, 27, 3):  # ribs clasping the body
        ring = [path[k]+V(math.cos(a)*e[k]*20, math.sin(a)*e[k]*14, 0)*(1+0.08*math.cos(a*6+t[k]*4))*1.02 for a in np.linspace(0, 6.283, 37)]
        m.tube(ring, 0.5*e[k]+0.15, sides=5, up=(0, 0, 1), mat='membrane', C=(0.6, 0.52, 0.45))
    for k in range(8, 26, 2):
        o = path[k]+V(0, e[k]*13, 0); L = 8*e[k]+2
        m.tube(spline([o, o+V(0, L*0.6, -L*0.3), o+V(0, L, -L*1.1)], 6), np.linspace(1.4*e[k]+0.3, 0.05, 6), sides=6, mat='membrane', C=(0.6, 0.52, 0.45))
    for i in range(7):
        a = i/7*6.283; o = V(math.cos(a)*6, math.sin(a)*5, -50)
        m.tube(spline([o, o*V(1.6, 1.6, 1)+V(0, 0, -15), o*V(1.2, 1.2, 1)+V(dt.D.normal(0, 3), dt.D.normal(0, 3), -40)], 10), np.linspace(0.9, 0.05, 10), sides=5, mat='membrane', C=(0.7, 0.6, 0.55))
    finish(m, 'voyager', 12, samples=12)

def webnode():
    """One habitat of the orbital web."""
    m = Mesh()
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=10)
    P = np.array([v.co[:] for v in bm.verts]); F = np.array([[v.index for v in f.verts] for f in bm.faces])
    E = [(e.verts[0].index, e.verts[1].index) for e in bm.edges]; bm.free()
    P = P*np.array([1.3, 0.8, 1.0])*(1+0.15*np.sin(P*0.4))
    # pinched silk between struts
    cen = P[F].mean(1); Q = []; FF = []
    for f, c in zip(F, cen):
        b = len(Q); Q += [P[f[0]], P[f[1]], P[f[2]], c*0.9]; FF += [(b, b+1, b+3), (b+1, b+2, b+3), (b+2, b, b+3)]
    Q = np.array(Q); m.add(Q, FF, Q[:, [0, 1]]*0.1, (0.9, 0.88, 0.82), mat='membrane')
    for a, b in E[::2]: m.cyl(P[a], P[b], 0.18, sides=3, mat='rope', caps=False)
    m.ball((0, 0, 0), 4, 10, 6, mat='glow2')
    for i in range(5):
        a = i/5*6.283; d = V(math.cos(a), 0.5, math.sin(a)); s = V(-math.sin(a), 0, math.cos(a))
        G = np.array([[d*r + s*w*u + V(0, r*0.1, 0) for u in (-1, 0, 1)] for r, w in ((8, 1), (16, 6), (26, 5), (32, 0.2))])
        m.grid(G, None, (0.62, 0.74, 0.56), 'vane')
    for i in range(8):
        a = R.random()*6.28; m.ball((math.cos(a)*12, R.normal(0, 3), math.sin(a)*9.5), 0.7, 6, 4, mat='glow2')
    finish(m, 'webnode', ao=False, angle=60)

# ------------------------------------------------------------------ nature
def limb(m, pts, r0, r1, n=10, sides=8, rough=0.12, seed=0, mat='bark', C=(1, 1, 1), flare=0.0, ridges=0):
    path = spline(pts, n); t = np.linspace(0, 1, n)
    r = lerp(r0, r1, t**0.8)*(1+flare*np.exp(-t*9))
    L = np.linalg.norm(np.diff(path, axis=0), axis=1).sum()
    def sh(tt, a):
        k = 1+rough*fbm((math.cos(a)*1.5, math.sin(a)*1.5, tt*L*0.25), 2, 1, seed)
        if ridges: k += 0.05*math.sin(a*ridges+tt*L*0.35+seed)+0.06*fbm((math.cos(a)*3, math.sin(a)*3, tt*L*0.8), 2, 1, seed+7)
        if flare: k += flare*0.5*max(0, math.cos(a*5+seed))**3*math.exp(-tt*7)
        return k
    m.tube(path, r, sides=sides, rect=(0, 0, max(1, round(r0*3)), L/(max(r0, 0.3)*2.2)), mat=mat, C=C, shape=sh)
    m.rad = r
    return path

def cards(m, c, size, n, quad=0, spread=1.0, tint=(1, 1, 1), up=0.3):
    """Crossed foliage cards; normals bent outward later via stored centre."""
    qu, qv = (quad % 2)*0.5, (quad//2)*0.5
    for _ in range(n):
        p = V(c)+R.normal(0, size*0.45*spread, 3)*V(1, 0.5, 1)
        a = R.random()*6.283; tilt = R.uniform(-1.3, 0.3)
        M = rot((0, 1, 0), a) @ rot((1, 0, 0), tilt)
        s = size*R.uniform(0.6, 1.0)/2
        Q = np.array([[-s, -s, 0], [s, -s, 0], [s, s, 0], [-s, s, 0]]) @ M.T + p
        k = min(1, R.uniform(0.85, 1.05)*(0.8+0.2*sstep(-size, size, p[1]-c[1])))
        st = m.add(Q, [(0, 1, 2), (0, 2, 3)], [(qu, qv+0.5), (qu+0.5, qv+0.5), (qu+0.5, qv), (qu, qv)], np.array(tint)*k, mat='leaf')
        m.leafc.append((st, V(c)-V(0, size*up, 0)))

def tree_finish(m, name, dist=4):
    P, UV, C, B, F, Mi = m.arrays(); N = normals(P, F)
    for st, c in m.leafc: N[st:st+4] = norm(norm(P[st:st+4]-c)+V(0, 0.4, 0))
    occ = bake_ao(m, dist=dist, samples=16, ground=0, N=N, skip=('leaf',))
    write_pack(os.path.join(OUT, name+'.bin'), m, N, None, False, 0.4+0.6*occ)

def newm():
    m = Mesh(); m.leafc = []; return m

def tree(name, seed, H=26, r=1.3, leaves=True, nb=7, lo=False):
    global R; R = np.random.default_rng(seed); m = newm()
    lean = R.normal(0, 1.2, 3)*V(1, 0, 1)
    trunk = [V(0, -1, 0), V(0, H*0.3, 0)+lean*0.3+R.normal(0, 0.3, 3), V(0, H*0.6, 0)+lean, V(0, H, 0)+lean*1.5]
    path = spline(trunk, 18)
    fine = limb(m, trunk, r, r*0.25, *((18, 12) if lo else (28, 20)), 0.1, seed, flare=0.9, ridges=0 if lo else 7); frad = m.rad  # a furrowed trunk
    for i in range(6):  # buttress roots
        a = i/6*6.283+R.random()*0.5; d = V(math.cos(a), 0, math.sin(a))
        limb(m, [d*r*0.5+V(0, 2.5, 0), d*r*1.4+V(0, 0.6, 0), d*r*2.6+V(R.normal(0, .4), 0.1, R.normal(0, .4)), d*r*3.8+V(0, -0.4, 0)], r*0.45, 0.08, 8, 6 if lo else 9, 0.15, i)
    for i in range(nb):
        t = 0.45+0.5*i/nb; o = path[int(t*17)]; a = i*2.4+R.random(); d = V(math.cos(a), 0, math.sin(a))
        L = H*R.uniform(0.25, 0.4)*(1.2-t*0.5)
        pts = [o, o+d*L*0.4+V(0, L*0.25, 0), o+d*L*0.8+V(0, L*0.35, 0)+R.normal(0, 0.6, 3), o+d*L+V(0, L*0.55, 0)]
        bp = limb(m, pts, r*0.4*(1.1-t*0.5), 0.06, 8, 6 if lo else 9, 0.1, i+seed)
        for j in range(3):
            q = bp[3+j*2]; d2 = norm(d+R.normal(0, 0.8, 3)+V(0, 0.4, 0)); e = q+d2*L*0.4
            limb(m, [q, lerp(q, e, 0.5)+V(0, 0.3, 0), e], 0.14, 0.03, 4, 5, 0.05, j)
            if leaves: cards(m, e, H*0.2, 7)
        if leaves: cards(m, bp[-1], H*0.22, 9)
    if leaves: cards(m, path[-1], H*0.24, 14)
    if lo: return tree_finish(m, name+'_lo')
    # broken stubs and bracket fungi
    dt.reseed(seed)
    dt.knots(m, limb, fine, frad, 4, 0.15, 0.5)
    for i in range(2):
        k = int(dt.D.uniform(0.1, 0.25)*27); a = dt.D.random()*6.283; d = V(math.cos(a), 0, math.sin(a))
        for j in range(3): dt.shelf(m, fine[k]+rot((0, 1, 0), j*0.4-0.4) @ d*frad[k]*0.95+V(0, j*0.3, 0), d, r*dt.D.uniform(0.25, 0.4))
    if not leaves:
        for i in range(10):
            k = int(dt.D.uniform(0.4, 0.95)*27); a = dt.D.random()*6.283; o = fine[k]; e = o+V(math.cos(a)*3, dt.D.uniform(0.5, 3), math.sin(a)*3)
            bp = limb(m, [o, lerp(o, e, 0.5)+V(0, 0.4, 0), e], 0.15, 0.02, 5, 5, 0.1, i)
            limb(m, [bp[2], bp[2]+V(dt.D.normal(0, 1), 1.2, dt.D.normal(0, 1))], 0.06, 0.01, 3, 4, 0.1, i)
    tree_finish(m, name)

def trees(*a, **k):
    tree(*a, **k); tree(*a, lo=True, **k)

def wartree():
    global R; R = np.random.default_rng(4); m = newm()
    n = 14; t = np.linspace(0, 1, n)
    r = prof([(0, 0.9), (0.15, 1.2), (0.4, 1.35), (0.7, 0.8), (1, 0.4)], n)
    t2 = np.linspace(0, 1, 24); m.tube(np.stack([0.1*np.sin(t2*5), t2*5-0.2, 0*t2], 1), np.interp(t2, t, r), sides=28, up=(0, 0, 1), rect=(0, 0, 2, 1.5), mat='bark2', C=(0.9, 0.8, 0.7), shape=lambda tt, a: 1+0.08*math.sin(a*7+tt*8)+0.05*fbm((math.cos(a)*3, math.sin(a)*3, tt*6), 2, 1, 4))
    for i in range(26):
        tt = R.uniform(0.1, 0.8); a = R.random()*6.28; rr = np.interp(tt, t, r)
        m.ball((math.cos(a)*rr*0.97, tt*5-0.2, math.sin(a)*rr*0.97), R.uniform(0.1, 0.2), 8, 5, mat='flesh', C=(0.62, 0.45, 0.25))
    for i in range(9):
        a = i*2.4; d = V(math.cos(a), 0, math.sin(a)); o = V(0, 4.3+i*0.06, 0)
        sp = spline([o, o+d*1.5+V(0, 1.2, 0), o+d*3.2+V(0, 0.8, 0), o+d*4+V(0, -0.3, 0)], 8)
        s = V(-d[2], 0, d[0]); w = np.sin(np.linspace(0.1, 3.0, 8))*0.8
        G = np.array([[sp[k]-s*w[k]-V(0, 0.2, 0), sp[k]+V(0, 0.1, 0), sp[k]+s*w[k]-V(0, 0.2, 0)] for k in range(8)])
        m.grid(G, None, (0.36, 0.5, 0.22), 'flesh')
    dt.reseed(4)
    for i in range(14):  # thorns
        tt = dt.D.uniform(0.15, 0.85); a = dt.D.random()*6.28; rr = np.interp(tt, t, r); d = V(math.cos(a), 0, math.sin(a)); o = d*rr*0.9+V(0, tt*5-0.2, 0)
        m.tube([o, o+d*0.3+V(0, 0.08, 0), o+d*0.5+V(0, 0.25, 0)], [0.09, 0.05, 0.005], sides=5, mat='bark2', C=(0.7, 0.6, 0.5))
    tree_finish(m, 'wartree', 2)

def fungus(name, seed):
    global R; R = np.random.default_rng(seed); m = newm()
    for i in range(5):
        o = V(R.normal(0, 2), -0.5, R.normal(0, 2)); H = R.uniform(6, 16)
        sp = spline([o, o+V(R.normal(0, 1), H*0.5, R.normal(0, 1)), o+V(R.normal(0, 1.5), H, R.normal(0, 1.5))], 16)
        r = prof([(0, 1.6), (0.3, 1.0), (0.8, 0.8), (0.92, 1.1), (1, 0.1)], 16)*H/10
        m.tube(sp, r, sides=12, mat='flesh', C=(0.62, 0.62, 0.6), shape=lambda tt, a: 1+0.15*math.sin(a*5+tt*20))
        for j in range(8):
            k = R.integers(3, 14); a = R.random()*6.28
            m.ball(sp[k]+V(math.cos(a), 0, math.sin(a))*r[k], r[k]*0.4, 6, 4, mat='flesh', C=(0.7, 0.7, 0.68))
    for i in range(10):
        a = i*0.63; d = V(math.cos(a), 0, math.sin(a)); s = V(-d[2], 0, d[0]); L = R.uniform(5, 9)
        sp = spline([V(0, 0, 0), d*L*0.3+V(0, L*0.6, 0), d*L*0.8+V(0, L*0.6, 0), d*L+V(0, L*0.2, 0)], 10)
        w = np.sin(np.linspace(0.1, 3.1, 10))*1.2*(1+0.3*np.sin(np.arange(10)*3))
        m.grid(np.array([[sp[k]-s*w[k], sp[k]+V(0, 0.3, 0), sp[k]+s*w[k]] for k in range(10)]), None, (0.55, 0.55, 0.55), 'flesh')
    tree_finish(m, name, 4)

def mound():
    global R; R = np.random.default_rng(2); m = hard(); dt.reseed(2)
    n, s = 24, 48; G = np.zeros((n, s+1, 3)); C = np.ones((n, s+1, 3))
    for i in range(n):
        t = i/(n-1); r = 22*(1-t)**1.3+1.5; y = 20*t**0.9-1
        for j in range(s+1):
            a = j/s*2*np.pi; d = V(math.cos(a), 0, math.sin(a))
            k = fbm(d*2+V(0, t*3, 0), 4, 1, 3); ridge = 0.12*math.sin(a*9+k*3)
            G[i, j] = d*r*(1+0.25*k+ridge)+V(0, y+k*1.5, 0)
            C[i, j] = 0.75+0.3*k
    m.grid(G, np.stack(np.meshgrid(np.linspace(0, 8, s+1), np.linspace(0, 4, n)), -1), C, 'soil', flip=True)
    for i in range(9):  # chimneys
        a = i*0.7+R.random(); t = R.uniform(0.3, 0.75); r = (22*(1-t)**1.3+1.5)*0.95; y = 20*t**0.9-1
        o = V(math.cos(a)*r, y-1, math.sin(a)*r); H = R.uniform(3, 6)
        limb(m, [o, o+V(0, H*0.5, 0), o+V(0.3, H, 0)], 1.6, 0.7, 6, 10, 0.2, i, 'soil')
        m.cyl(o+V(0.3, H-0.1, 0), o+V(0.3, H+0.02, 0), 0.55, sides=10, mat='dark', C=(0.05, 0.05, 0.05))
    for i in range(10):  # entrances
        a = i*0.63+0.2; t = R.uniform(0.08, 0.4); r = (22*(1-t)**1.3+1.5); y = 20*t**0.9-1
        d = V(math.cos(a), 0, math.sin(a)); o = d*r*0.97+V(0, y+0.8, 0)
        M = rot((0, 1, 0), -a+np.pi/2)
        m.ball(o, (1.5, 1.3, 1.2), 10, 6, M=M, mat='dark', C=(0.03, 0.03, 0.03))
    limb(m, [V(0, 17, 0), V(0.3, 22, 0), V(0, 27, 0)], 2.4, 0.6, 10, 12, 0.15, 9, 'soil')
    dt.reseed(2)
    for i in range(16):  # lesser spires and clods
        a = dt.D.random()*6.28; t = dt.D.uniform(0.15, 0.8); r = (22*(1-t)**1.3+1.5)*0.92; y = 20*t**0.9-1
        o = V(math.cos(a)*r, y-0.8, math.sin(a)*r); H = dt.D.uniform(1.5, 4)*(1.2-t*0.6)
        limb(m, [o, o+V(0, H*0.6, 0), o+V(dt.D.normal(0, 0.3), H, dt.D.normal(0, 0.3))], H*0.4, 0.12, 6, 8, 0.25, 20+i, 'soil')
    finish(m, 'mound', 6, angle=70, ground=0)

def crystal():
    m = Mesh()
    for i, (o, s, tl) in enumerate([((0, 0, 0), 1, 0), ((0.25, -0.1, 0.1), 0.55, 0.5), ((-0.2, -0.1, -0.15), 0.6, -0.5), ((0.05, -0.1, 0.25), 0.4, 0.7)]):
        M = rot((0.3*i, 0, 1), tl) if i else None
        m.lathe([(0.0, -0.5*s), (0.22*s, -0.3*s), (0.25*s, 0.4*s), (0.0, 0.8*s)], o, 6, M, mat='crystal')
    finish(m, 'crystal', angle=10, ao=False)

def bough():
    """A long walkable branch for canopy scenes, along Z."""
    global R; R = np.random.default_rng(6); m = newm()
    pts = [V(0, -2.3, z) for z in range(-60, 61, 15)]
    path = limb(m, pts, 2.4, 2.4, 60, 20, 0.05, 6)
    for i in range(16):
        o = path[R.integers(2, 58)]; s = 1 if i % 2 else -1; d = norm(V(s, R.uniform(-0.7, 0.1), R.normal(0, 0.4)))
        e = o+d*R.uniform(10, 16); limb(m, [o, lerp(o, e, 0.5)+V(0, -0.5, 0), e], 0.6, 0.1, 7, 7, 0.1, i)
        cards(m, e, 5, 10)
    dt.reseed(6)
    for i in range(30):  # stubs and fungi on the flanks and underside, clear of the path on top
        o = V(path[dt.D.integers(1, 59)])+V(0, 0, dt.D.uniform(-1, 1)); s = 1 if i % 2 else -1; a = dt.D.uniform(-1.3, 0.25)
        d = V(s*math.cos(a), math.sin(a), 0)
        if i % 3 < 2: limb(m, [o+d*1.8, o+d*3+V(0, 0.2, 0.3), o+d*dt.D.uniform(3.6, 5)+V(0, 0.6, 0.8)], 0.35, 0.06, 5, 7, 0.15, i)
        else:
            for j in range(3): dt.shelf(m, o+V(s*2.3, -0.6+j*0.35, j*0.5), V(s, 0, 0), dt.D.uniform(0.4, 0.7))
    tree_finish(m, 'bough', 4)

# ------------------------------------------------------------------ spider works
def tent(m, c, r, h, k=6, C=(1, 1, 1), seed=0, anchors=True):
    """A spun dwelling: a lumpy silk bulb drawn out toward its anchor lines."""
    rr = np.random.default_rng(seed); c = V(c)
    A = norm(np.array([[math.cos(a), rr.uniform(-0.6, 0.8), math.sin(a)] for a in np.linspace(0, 2*np.pi, k, endpoint=False)+rr.normal(0, 0.3, k)]))
    nu, nv = 40, 22; G = np.zeros((nv, nu+1, 3)); S = V(r, h, r)
    for i in range(nv):
        el = lerp(-1.55, 1.55, i/(nv-1))
        for j in range(nu+1):
            a = j/nu*2*np.pi; d = V(math.cos(a)*math.cos(el), math.sin(el), math.sin(a)*math.cos(el))
            pull = np.clip(A @ d, 0, 1)
            k_ = 0.72 + 0.75*(pull**10).sum() + 0.08*fbm(d*2, 3, 1, seed)
            G[i, j] = c + d*S*k_
    m.grid(G, np.stack(np.meshgrid(np.linspace(0, 3, nu+1), np.linspace(0, 1.5, nv)), -1), C, 'silk', flip=True)
    if anchors:
        for d in A:
            p = c+d*S*1.3; m.cyl(p, c+d*S*3.2, r*0.008+0.01, sides=3, mat='rope', caps=False)
            for o in range(2): m.cyl(c+norm(d+rr.normal(0, 0.25, 3))*S*0.95, c+d*S*1.9, r*0.005+0.008, sides=3, mat='rope', caps=False)

def tents():
    for i, (r, h, k) in enumerate(((3, 2.0, 6), (4, 1.7, 7), (2.0, 3.0, 5))):
        m = Mesh(); tent(m, (0, 0, 0), r, h, k, seed=i)
        m.ball((0, 0, 0), (r*0.3, h*0.3, r*0.3), 10, 6, mat='glow2')
        finish(m, f'tent{i}', ao=False, angle=80)

def cocoon():
    m = Mesh(); n = 14; t = np.linspace(0, 1, n); e = np.sin(np.pi*t)**0.7
    m.tube(np.stack([0*t, -t*4, 0*t], 1), e*1.3+0.03, sides=16, up=(0, 0, 1), rect=(0, 0, 2, 1), mat='silk', shape=lambda tt, a: 1+0.05*math.sin(a*6+tt*10))
    m.ball((0, -2, 0), (0.5, 0.9, 0.5), 10, 6, mat='glow2')
    finish(m, 'cocoon', ao=False, angle=80)

def orbweb():
    m = Mesh(); s = 5
    G = np.array([[[x*s, y*s, 0.3*(1-abs(x))*(1-abs(y))] for x in (-1, 0, 1)] for y in (1, 0, -1)])
    m.grid(G, None, (1, 1, 1), 'web')
    finish(m, 'orbweb', ao=False, angle=80)

def transmitter():
    global R; R = np.random.default_rng(3); m = hard(); dt.reseed(3)
    for i in range(4):
        a = i*1.571+0.78; d = V(math.cos(a), 0, math.sin(a))
        limb(m, [d*1.6, d*1.2+V(0, 1.5, 0), d*0.5+V(0, 3.2, 0)], 0.14, 0.08, 6, 6, 0.1, i, 'wood', (0.7, 0.55, 0.4))
        o = d*1.1
        m.lathe([(0.01, 0), (0.4, 0.05), (0.45, 0.5), (0.4, 1.0), (0.3, 1.05)], o, 14, mat='glass')
        m.lathe([(0.01, 0.05), (0.36, 0.1), (0.4, 0.5), (0.37, 0.8), (0.01, 0.8)], o, 12, mat='glow2')
        m.cyl(o+V(0, 0.3, 0), o+V(0, 1.5, 0), 0.05, mat='copper')
        m.tube(spline([o+V(0, 1.5, 0), o*0.6+V(0, 1.9, 0), V(0, 1.6, 0)], 8), 0.03, sides=4, mat='copper')
    m.cyl((0, 1.2, 0), (0, 4.2, 0), 0.3, 0.25, 10, (0.6, 0.45, 0.3), 'wood')
    a = np.linspace(0, 2*np.pi*22, 400); y = np.linspace(1.6, 3.8, 400); rr = 0.42+0.1*np.sin(np.linspace(0, 3.14, 400))
    m.tube(np.stack([np.cos(a)*rr, y, np.sin(a)*rr], 1), 0.035, sides=4, mat='copper')
    m.cyl((0, 4.2, 0), (0, 7, 0), 0.05, 0.015, 6, mat='copper')
    m.ball((0, 7, 0), 0.15, 10, 6, mat='glow')
    for i in range(3):
        a = i*2.09; m.cyl((0, 5.5, 0), (math.cos(a)*3, 0, math.sin(a)*3), 0.015, sides=3, mat='rope', caps=False)
    finish(m, 'transmitter', 1, ground=0)

def vats():
    global R; R = np.random.default_rng(8); m = hard(); dt.reseed(8)
    for i in range(7):
        a = i*0.9; o = V(math.cos(a)*R.uniform(0.5, 2.2), R.uniform(1.5, 4), math.sin(a)*R.uniform(0.5, 2.2)); s = R.uniform(0.4, 0.8)
        m.lathe([(0.01, -s*1.3), (s*0.7, -s), (s, -s*0.2), (s*0.6, s*0.6), (s*0.15, s*1.1), (0.05, s*1.6)], o, 14, mat='glass')
        m.lathe([(0.01, -s*1.2), (s*0.62, -s*0.95), (s*0.9, -s*0.2), (s*0.85, 0), (0.01, 0)], o, 12, mat='glow2' if i % 2 else 'glow3')
        m.cyl(o+V(0, s*1.5, 0), o+V(0, 8, 0), 0.02, sides=3, mat='rope', caps=False)
        m.tube(spline([o-V(0, s*1.3, 0), o*V(0.5, 1, 0.5)-V(0, s*2, 0)+V(0, 0.5, 0), V(0, 0.8, 0)], 10), 0.04, sides=5, mat='flesh', C=(0.7, 0.6, 0.5))
    m.lathe([(0.01, 0), (0.8, 0), (1.0, 0.5), (0.9, 0.9), (0.8, 0.9)], (0, 0, 0), 16, mat='wood', C=(0.6, 0.5, 0.4))
    finish(m, 'vats', ao=False, angle=70)

def capsule():
    m = Mesh()
    hullz(m, [(1.1*math.sin(a)**0.8, -2*math.cos(a)) for a in np.linspace(0, np.pi, 13)], sides=20, mat='membrane', C=(0.9, 0.85, 0.75), uvs=0.4)
    hullz(m, [(0, -1.8), (0.3, -1), (0.35, 1), (0, 1.8)], c=(0, 1.1, 0), sides=8, mat='flesh', C=(0.6, 0.25, 0.2))
    for s in (-1, 1): m.ball((s*1.0, 0.1, 0.3), (0.15, 0.4, 0.7), 8, 6, mat='glow2')
    for z in (-1.2, -0.6, 0, 0.6, 1.2):
        rr = 1.1*math.sqrt(1-(z/2)**2)**0.8; hullz(m, [(rr*0.97, z-0.08), (rr*1.05, z), (rr*0.97, z+0.08)], sides=20, mat='flesh', C=(0.5, 0.4, 0.32))
    for s in (-1, 1): m.tube(spline([V(s*0.5, 0.6, -1.2), V(s*1.1, 1.0, -2.0), V(s*1.3, 1.1, -2.8)], 6), np.linspace(0.15, 0.02, 6), sides=6, mat='flesh', C=(0.5, 0.4, 0.32))
    finish(m, 'capsule', ao=False, angle=70)

def pillar():
    m = Mesh(); limb(m, [V(0, -2, 0), V(0.2, 10, 0), V(0, 24, 0)], 0.9, 0.6, 22, 18, 0.06, 1, ridges=6)
    a = np.linspace(0, 2*np.pi*14, 200); y = np.linspace(0, 22, 200); r = np.interp(y, [0, 24], [0.98, 0.66])
    m.tube(np.stack([np.cos(a)*r+np.interp(y, [-2, 10, 24], [0, 0.2, 0]), y, np.sin(a)*r], 1), 0.07, sides=4, mat='rope')
    dt.reseed(1)
    for i in range(5):  # pegs and lashings
        yy = 3+i*4+dt.D.random(); a = i*2.4; d = V(math.cos(a), 0, math.sin(a)); rr = np.interp(yy, [0, 24], [0.88, 0.6]); o = V(np.interp(yy, [-2, 10, 24], [0, 0.2, 0]), yy, 0)
        m.cyl(o, o+d*(rr+0.7)+V(0, 0.25, 0), 0.09, 0.06, 8, (0.8, 0.7, 0.6), 'wood')
        torus(m, o+V(0, -0.25, 0), rr+0.06, 0.1, seg=14, sides=4, mat='rope')
    finish(m, 'pillar', 2, angle=70)

# ------------------------------------------------------------------ interiors
def console(m, c, ry=0, w=1.6):
    M = rot((0, 1, 0), ry); c = V(c); T = lambda x, y, z: c+M @ V(x, y, z)
    m.box(T(0, 0.4, 0), (w, 0.8, 0.6), M, (0.5, 0.52, 0.55), 'hull', uvs=0.5, bevel=0.03)
    D = M @ rot((1, 0, 0), 0.35)
    m.box(T(0, 0.88, 0.05), (w, 0.08, 0.75), D, (0.35, 0.36, 0.38), 'metal', bevel=0.02)
    m.box(T(0, 0.925, 0.08), (w*0.8, 0.01, 0.4), D, mat='screen')
    S = M @ rot((1, 0, 0), -0.15)
    m.box(T(0, 1.35, -0.28), (w*0.95, 0.7, 0.08), S, (0.25, 0.25, 0.27), 'metal', bevel=0.02)
    q = np.array([[-w*0.44, -0.3, 0.045], [w*0.44, -0.3, 0.045], [w*0.44, 0.3, 0.045], [-w*0.44, 0.3, 0.045]]) @ S.T + T(0, 1.35, -0.28)
    o = R.integers(4)*0.25
    m.add(q, [(0, 1, 2), (0, 2, 3)], [(0, 1), (1, 1), (1, 0), (0, 0)], mat='screen')
    for i in range(6): m.box(T(-w*0.4+i*0.12, 0.6, 0.305), (0.06, 0.03, 0.01), M, mat='glow2' if i % 3 else 'glow3')
    if m.micro:
        dt.panels(m, T, M, -w*0.46, w*0.46, 0.12, 0.54, (0.46, 0.48, 0.5), 'hull', 0.5, 0.5, 0.02, 0.015, 0.3, 2)
        m.box(T(0, 0.05, 0.3), (w*0.96, 0.1, 0.04), M, (0.2, 0.2, 0.22), 'metal')
        for i in range(4): dt.slab(m, T, M, w*0.15+i*0.1, 0.63, 0.06, 0.05, 0.025, (0.7, 0.3, 0.2) if i == 3 else (0.3, 0.3, 0.32), 'paint', 1, 0.3, 0.006)
        for s in (-1, 1): m.box(T(s*w*0.5, 0.45, 0), (0.05, 0.9, 0.66), M, (0.35, 0.36, 0.38), 'metal')
        m.box(T(w*0.3, 1.74, -0.34), (0.3, 0.08, 0.1), M, (0.3, 0.3, 0.32), 'metal')
        dt.cable(m, [T(-w*0.3, 1.2, -0.34), T(-w*0.35, 0.9, -0.45), T(-w*0.2, 0.5, -0.36), T(-w*0.1, 0.02, -0.5)], 0.02)

def chair(m, c, ry=0):
    M = rot((0, 0+1, 0), ry); c = V(c); T = lambda x, y, z: c+M @ V(x, y, z)
    m.cyl(T(0, 0, 0), T(0, 0.45, 0), 0.06, mat='metal'); m.cyl(T(0, 0, 0), T(0, 0.04, 0), 0.3, mat='metal')
    m.box(T(0, 0.48, 0), (0.5, 0.1, 0.5), M, (0.25, 0.27, 0.3), 'cloth', bevel=0.03)
    m.box(T(0, 0.85, -0.25), (0.48, 0.7, 0.1), M @ rot((1, 0, 0), -0.12), (0.25, 0.27, 0.3), 'cloth', bevel=0.03)

def cryo(m, c, ry=0, open_=False):
    M = rot((0, 1, 0), ry); c = V(c); T = lambda x, y, z: c+M @ V(x, y, z)
    m.box(T(0, 0.3, 0), (1.0, 0.6, 2.3), M, (0.6, 0.62, 0.65), 'hull', uvs=0.5, bevel=0.06)
    m.box(T(0, 0.62, 0), (0.8, 0.06, 2.0), M, (0.15, 0.17, 0.2), 'cloth')
    m.box(T(0, 0.75, -1.15), (1.05, 1.5, 0.3), M, (0.5, 0.52, 0.55), 'hull', uvs=0.5, bevel=0.05)
    m.box(T(0, 1.25, -0.99), (0.5, 0.2, 0.02), M, mat='glow')
    for s in (-1, 1): m.box(T(s*0.47, 0.66, 0), (0.08, 0.12, 2.2), M, (0.4, 0.4, 0.42), 'metal')
    G = np.array([[T(math.cos(a)*0.45, 0.7+math.sin(a)*0.4, z) for a in np.linspace(0, np.pi, 9)] for z in (-1.0, 1.05)])
    if open_: G = (G-T(0.45, 0.7, 0)) @ rot(M @ V(0, 0, 1), -1.3).T + T(0.45, 0.7, 0)
    m.grid(G, None, (1, 1, 1), 'glass')
    for z in (-1.0, 0, 1.05): m.tube(G[0]+(M @ V(0, 0, z+1.0)), 0.03, sides=5, mat='metal')
    if m.micro:
        for s in (-1, 1):
            Ms = M @ rot((0, 1, 0), s*np.pi/2); Ts = lambda x, y, z, s=s, Ms=Ms: T(s*0.5, 0, 0)+Ms @ V(x, y, z)
            dt.panels(m, Ts, Ms, -1.0, 1.0, 0.12, 0.5, (0.55, 0.57, 0.6), 'hull', 0.5, 0.6, 0.02, 0.015, 0, 2)
            m.cyl(T(s*0.53, 0.08, -1.1), T(s*0.53, 0.08, 1.0), 0.03, sides=8, mat='metal', C=(0.6, 0.5, 0.4))
            dt.cable(m, [T(s*0.3, 1.5, -1.15), T(s*0.4, 1.75, -1.3), T(s*0.45, 1.2, -1.45), T(s*0.4, 0.1, -1.4)], 0.03)
        dt.vent(m, T, M, 0, 0.3, 0.6, 0.25, 1.15)
        m.box(T(0, 1.53, -1.15), (0.6, 0.08, 0.22), M, (0.35, 0.36, 0.38), 'metal')

def room(m, W, D, H, wall='hull', C=(0.62, 0.64, 0.66), floor='deck', ribs=3.0, lights=True, ceil=True, skip=()):
    """Panelled room centred on the origin, inward faces."""
    C = np.array(C)
    g = lambda nx, nz: (np.linspace(-W/2, W/2, nx), np.linspace(-D/2, D/2, nz))
    xs, zs = g(int(W)+1, int(D)+1)
    G = np.array([[[x, 0, z] for x in xs] for z in zs]); m.grid(G, G[..., [0, 2]]*0.35, (0.7, 0.7, 0.72), floor, flip=True)
    if ceil: m.grid(G+V(0, H, 0), G[..., [0, 2]]*0.3, C*0.7, wall)
    for side, (L, M, off) in enumerate(((W, rot((0, 1, 0), 0), V(0, 0, -D/2)), (W, rot((0, 1, 0), np.pi), V(0, 0, D/2)), (D, rot((0, 1, 0), np.pi/2), V(-W/2, 0, 0)), (D, rot((0, 1, 0), -np.pi/2), V(W/2, 0, 0)))):
        if side in skip: continue
        T = lambda x, y, z: off+M @ V(x, y, z)
        n = max(1, round(L/ribs)); w = L/n
        for i in range(n):
            x = -L/2+w*(i+0.5); k = R.uniform(0.85, 1.05)
            m.box(T(x, H/2, -0.1), (w, H, 0.2), M, C*k*0.8, wall, uvs=0.25, bevel=-1)
            m.box(T(x, 0.25, 0.05), (w, 0.5, 0.12), M, C*0.5, 'metal')
            big = H > 5
            dt.panels(m, T, M, x-w/2+0.15, x+w/2-0.15, 0.52, H-(0.3 if big else 1.02), C*k, wall, 0.25, 1.6 if big else 0.9, 0.03, 0.025, 0, 3)
            m.box(T(x, 0.52, 0.08), (w-0.3, 0.05, 0.16), M, C*0.6, 'metal')
            m.box(T(x-w/2, H/2, 0.12), (0.3, H, 0.3), M, C*0.75, wall, uvs=0.25, bevel=0.04)
            if ceil: m.box(T(x-w/2, H-0.35, 0.4), (0.26, 0.26, 1.1), M @ rot((1, 0, 0), -0.78), C*0.75, wall, uvs=0.25)
            q = R.random()
            if q < 0.3:
                m.box(T(x, 1.6, 0.08), (w*0.6, 1.2, 0.16), M, C*0.8, 'plate', uvs=0.6, bevel=0.03)
                dt.vent(m, T, M, x, 1.85, w*0.4, 0.4, 0.16)
                for sx in (-1, 1): m.box(T(x+sx*w*0.26, 1.6, 0.17), (0.05, 1.0, 0.04), M, (0.3, 0.3, 0.32), 'metal')
                m.box(T(x+w*0.15, 1.25, 0.19), (0.2, 0.14, 0.06), M, (0.6, 0.45, 0.15), 'paint')
            elif q < 0.5:
                for j in range(3):
                    m.cyl(T(x-0.5+j*0.25, 0, 0.12), T(x-0.5+j*0.25, H, 0.12), 0.06+0.02*j, sides=12, mat='metal', C=(0.6, 0.55, 0.5) if j == 1 else (0.5, 0.5, 0.52))
                    for yy in np.arange(0.8+j*0.3, H-0.5, 1.3): m.cyl(T(x-0.5+j*0.25, yy, 0.12), T(x-0.5+j*0.25, yy+0.08, 0.12), 0.085+0.02*j, sides=8, mat='metal', C=(0.4, 0.4, 0.42), caps=False)
                for yy in np.arange(1.2, H-0.5, 1.6): m.box(T(x-0.25, yy, 0.08), (0.8, 0.06, 0.16), M, (0.3, 0.3, 0.32), 'metal')
                if w > 2: m.box(T(x+0.6, 1.3, 0.1), (0.4, 0.5, 0.2), M, (0.45, 0.47, 0.45), 'paint'); m.box(T(x+0.6, 1.42, 0.205), (0.1, 0.04, 0.01), M, mat='glow3')
            elif q < 0.65:
                m.box(T(x, 1.5, 0.05), (w*0.5, 0.06, 0.05), M, mat='glow2'); m.box(T(x, 1.5, 0.03), (w*0.54, 0.14, 0.05), M, (0.25, 0.25, 0.27), 'metal')
            elif dt.D.random() < 0.6:
                dt.vent(m, T, M, x+dt.D.uniform(-0.2, 0.2)*w, 0.95, min(0.9, w*0.4), 0.4, 0.03)
                if w > 2: dt.cable(m, [T(x-w*0.4, H-1.0, 0.15), T(x-w*0.1, H-1.5, 0.2), T(x+w*0.15, H-1.45, 0.18), T(x+w*0.4, H-1.0, 0.15)], 0.025)
            if lights and ceil:
                m.box(T(x, H-0.05, 0.9), (w*0.6, 0.06, 0.25), M, mat='glow'); m.box(T(x, H-0.02, 0.9), (w*0.64, 0.05, 0.36), M, (0.25, 0.25, 0.27), 'metal')
        m.cyl(T(-L/2, H-0.9, 0.2), T(L/2, H-0.9, 0.2), 0.09, sides=12, mat='metal', C=(0.55, 0.5, 0.45))
        m.cyl(T(-L/2, H-0.72, 0.12), T(L/2, H-0.72, 0.12), 0.04, sides=8, mat='metal', C=(0.4, 0.45, 0.5))
        for xx in np.arange(-L/2+0.7, L/2, 2.0): m.cyl(T(xx, H-0.9, 0.2), T(xx+0.07, H-0.9, 0.2), 0.115, sides=8, mat='metal', C=(0.4, 0.4, 0.42), caps=False)
        if ceil and side < 2:
            for i in range(n+1): m.box(T(-L/2+w*i, H-0.12, D/2), (0.3, 0.25, D), M, C*0.7, wall, uvs=0.25)

def door(m, c, ry):
    M = rot((0, 1, 0), ry); c = V(c); T = lambda x, y, z: c+M @ V(x, y, z)
    m.box(T(0, 1.3, 0.1), (2.2, 2.6, 0.3), M, (0.4, 0.4, 0.42), 'metal', bevel=0.08)
    m.box(T(0, 1.2, 0.22), (1.6, 2.3, 0.15), M, (0.7, 0.6, 0.4), 'plate', uvs=0.5, bevel=0.05)
    m.box(T(0, 1.2, 0.3), (0.04, 2.2, 0.02), M, (0.1, 0.1, 0.1), 'metal')
    m.box(T(1.3, 1.4, 0.25), (0.2, 0.3, 0.05), M, mat='glow2')
    m.box(T(1.3, 1.4, 0.2), (0.3, 0.42, 0.1), M, (0.25, 0.25, 0.27), 'metal')
    for s in (-1, 1):
        for y in (0.6, 1.7): dt.slab(m, T, M, s*0.4, y, 0.55, 0.8, 0.03, (0.62, 0.54, 0.38), 'plate', 0.5, 0.295)
        m.box(T(s*0.12, 1.15, 0.33), (0.04, 0.4, 0.06), M, (0.5, 0.5, 0.5), 'metal')
        m.box(T(s*0.98, 1.3, 0.27), (0.12, 2.5, 0.08), M, (0.3, 0.3, 0.32), 'metal')
    m.box(T(0, 2.5, 0.28), (1.2, 0.14, 0.1), M, (0.3, 0.3, 0.32), 'metal'); m.box(T(0, 2.5, 0.335), (0.5, 0.04, 0.01), M, mat='glow3')

def set_comms():
    global R; R = np.random.default_rng(21); m = hard(); dt.reseed(21); W, D, H = 12, 10, 3.6
    room(m, W, D, H)
    m.box((0, 1.9, -D/2+0.3), (6.4, 2.4, 0.3), None, (0.2, 0.2, 0.22), 'metal', bevel=0.05)
    m.add([(-3, 0.85, -D/2+0.46), (3, 0.85, -D/2+0.46), (3, 2.95, -D/2+0.46), (-3, 2.95, -D/2+0.46)], [(0, 1, 2), (0, 2, 3)], [(0, 1), (1, 1), (1, 0), (0, 0)], mat='bigscreen')
    for i, x in enumerate((-4, -1.4, 1.4, 4)):
        console(m, (x, 0, -3.3+abs(x)*0.12), -x*0.06); chair(m, (x, 0, -2.3+abs(x)*0.12), np.pi-x*0.06)
    for z in (-0.5, 2): console(m, (-W/2+0.6, 0, z), np.pi/2); console(m, (W/2-0.6, 0, z), -np.pi/2)
    door(m, (0, 0, D/2), np.pi)
    finish(m, 'set_comms', 2.5)

def set_cryo():
    global R; R = np.random.default_rng(22); m = hard(); dt.reseed(22); W, D, H = 9, 12, 3.2
    room(m, W, D, H, C=(0.55, 0.6, 0.66))
    for i in range(6):
        z = -4.5+i*1.8; cryo(m, (-W/2+1.6, 0, z), np.pi/2, i == 2); cryo(m, (W/2-1.6, 0, z), -np.pi/2, i == 4)
    door(m, (0, 0, -D/2), 0); door(m, (0, 0, D/2), np.pi)
    finish(m, 'set_cryo', 2)

def set_corridor():
    """A 12 m corridor module, open at both ends along Z."""
    global R; R = np.random.default_rng(23); m = hard(); dt.reseed(23)
    room(m, 5, 12, 3.4, skip=(0, 1))
    for z in (-3, 3):
        for s in (-1, 1): m.box((s*2.3, 1.7, z), (0.4, 3.4, 0.5), None, (0.45, 0.45, 0.47), 'hull', uvs=0.4, bevel=0.05)
        m.box((0, 3.2, z), (5, 0.4, 0.5), None, (0.45, 0.45, 0.47), 'hull', uvs=0.4, bevel=0.05)
    door(m, (2.5, 0, 0), -np.pi/2)
    finish(m, 'set_corridor', 2)

def set_hall(name='set_hall', W=24, D=24, H=7):
    global R; R = np.random.default_rng(24); m = hard(); dt.reseed(24)
    room(m, W, D, H, ribs=4, C=(0.58, 0.58, 0.6))
    for x in (-W/2+0.5, W/2-0.5): m.box((x*0.93, 3.5, 0), (1.6, 0.15, D), None, (0.4, 0.4, 0.4), 'deck', uvs=0.5)
    for x in (-W/2+2.1, W/2-2.1):
        m.cyl((x, 4.5, -D/2), (x, 4.5, D/2), 0.04, sides=5, mat='metal', C=(0.8, 0.6, 0.2))
        for z in range(-10, 11, 4): m.cyl((x, 3.5, z), (x, 4.5, z), 0.04, sides=5, mat='metal', C=(0.8, 0.6, 0.2))
    for z in (-6, 0, 6):
        m.box((0, H-0.3, z), (10, 0.1, 0.6), None, mat='glow'); m.box((0, H-0.2, z), (10.4, 0.14, 0.9), None, (0.3, 0.3, 0.32), 'metal')
        for x in (-4, 4): m.cyl((x, H-0.2, z), (x, H, z), 0.04, sides=6, mat='metal')
    for x in (-W/2+2.1, W/2-2.1):
        m.cyl((x, 4.0, -D/2), (x, 4.0, D/2), 0.025, sides=5, mat='metal', C=(0.8, 0.6, 0.2))
        for z in range(-10, 11, 4): m.cyl((x*1.01, 3.45, z), (np.sign(x)*W/2, 2.4, z), 0.07, sides=6, mat='metal', C=(0.35, 0.35, 0.37))
    for z in (-9, 3): dt.truss(m, (-W/2, H-0.8, z), (W/2, H-0.8, z), 0.6, 12, 0.04, (0.4, 0.4, 0.42))
    door(m, (0, 0, D/2), np.pi); door(m, (-6, 0, -D/2), 0); door(m, (6, 0, -D/2), 0)
    for x in (-8, 8): m.box((x, 0.01, 0), (0.2, 0.02, D*0.8), None, (0.8, 0.6, 0.1), 'paint')
    finish(m, name, 4)

def set_small():
    global R; R = np.random.default_rng(25); m = hard(); dt.reseed(25); W, D, H = 7, 7, 3
    room(m, W, D, H, ribs=2.33, C=(0.55, 0.56, 0.55))
    m.box((0, 1.7, -D/2+0.3), (3.2, 1.6, 0.2), None, (0.2, 0.2, 0.2), 'metal')
    m.add([(-1.5, 1.0, -D/2+0.41), (1.5, 1.0, -D/2+0.41), (1.5, 2.4, -D/2+0.41), (-1.5, 2.4, -D/2+0.41)], [(0, 1, 2), (0, 2, 3)], [(0, 1), (1, 1), (1, 0), (0, 0)], mat='bigscreen')
    console(m, (-W/2+0.6, 0, -0.5), np.pi/2, 2.4); console(m, (W/2-0.6, 0, -0.5), -np.pi/2, 2.4)
    door(m, (0, 0, D/2), np.pi)
    finish(m, 'set_small', 2)

def set_cabin():
    global R; R = np.random.default_rng(26); m = hard(); dt.reseed(26)
    room(m, 4.4, 9, 2.6, ribs=1.5, C=(0.7, 0.7, 0.68))
    for z in (-1.5, 0.3, 2.1):
        for s in (-1, 1): chair(m, (s*1.2, 0, z), np.pi)
    console(m, (-1, 0, -3.8), 0, 1.6); console(m, (1, 0, -3.8), 0, 1.6)
    for s in (-1, 1): chair(m, (s*1, 0, -2.9), np.pi)
    m.add([(-1.8, 1.75, -4.3), (1.8, 1.75, -4.3), (1.8, 2.4, -4.3), (-1.8, 2.4, -4.3)], [(0, 1, 2), (0, 2, 3)], [(0, 1), (1, 1), (1, 0), (0, 0)], mat='bigscreen')
    finish(m, 'set_cabin', 1.5)

def set_brin():
    global R; R = np.random.default_rng(27); m = hard(); dt.reseed(27); r = 9; H = 4.5; n = 24
    a = np.linspace(0, 2*np.pi, n+1)
    for i in range(n):
        a0, a1 = a[i], a[i+1]; am = (a0+a1)/2; d = V(math.cos(am), 0, math.sin(am)); M = rot((0, 1, 0), -am-np.pi/2)
        w = 2*r*math.sin(np.pi/n)
        m.box(d*r+V(0, H/2, 0), (w+0.05, H, 0.3), M, (0.95, 0.95, 0.97), 'hullw', uvs=0.3)
        p0, p1 = V(math.cos(a0), 0, math.sin(a0))*(r-0.2), V(math.cos(a1), 0, math.sin(a1))*(r-0.2)
        if i % 6 != 5:
            m.add([p1+V(0, 1.1, 0), p0+V(0, 1.1, 0), p0+V(0, 3.4, 0), p1+V(0, 3.4, 0)], [(0, 1, 2), (0, 2, 3)], [((i % 6)/6, 1), ((i % 6+1)/6, 1), ((i % 6+1)/6, 0), ((i % 6)/6, 0)], mat='bigscreen')
        else: m.box(d*(r-0.3)+V(0, H/2, 0), (0.5, H, 0.5), M, (0.8, 0.8, 0.85), 'hullw', uvs=0.3, bevel=0.05)
        if i % 3 == 0: console(m, d*(r-1.6), -am-np.pi/2, 1.4)
        o = d*(r-0.15); T = lambda x, y, z, o=o, M=M: o+M @ V(x, y, z)
        dt.panels(m, T, M, -w/2+0.05, w/2-0.05, 0.1, 1.0, (0.9, 0.9, 0.93), 'hullw', 0.3, 0.8, 0.03, 0.03, 0, 2)
        dt.panels(m, T, M, -w/2+0.05, w/2-0.05, 3.5, 4.3, (0.9, 0.9, 0.93), 'hullw', 0.3, 0.8, 0.03, 0.03, 0, 2)
        m.box(T(0, 1.05, 0.05), (w, 0.08, 0.12), M, (0.6, 0.6, 0.65), 'metal'); m.box(T(0, 3.45, 0.05), (w, 0.08, 0.12), M, (0.6, 0.6, 0.65), 'metal')
    m.lathe([(r+0.2, 0), (0.01, 0)], sides=48, mat='hullw', C=(0.62, 0.64, 0.68))
    for rr in (4, 5.5, 7): torus(m, (0, 0, 0), rr, 0.03, seg=64, sides=4, flat=0.3, mat='metal', C=(0.5, 0.5, 0.55))
    m.lathe([(0.01, H), (r+0.2, H)], sides=48, mat='hullw', rect=(0, 0, 8, 3))
    for rr in (3, 6, 8.5): torus(m, (0, H-0.05, 0), rr, 0.08, seg=64, sides=4, mat='glow')
    torus(m, (0, 0.02, 0), 2.2, 0.05, seg=48, sides=4, mat='glow2')
    m.lathe([(1.2, 0), (1.0, 0.2), (0.6, 0.9), (0.9, 1.0), (0.01, 1.0)], sides=32, mat='hullw')
    finish(m, 'set_brin', 3)

def set_window():
    """Observation room open toward -Z."""
    global R; R = np.random.default_rng(28); m = hard(); dt.reseed(28); W, D, H = 12, 9, 4.5
    room(m, W, D, H, skip=(0,))
    m.box((0, 0.3, -D/2), (W, 0.6, 0.5), None, (0.4, 0.4, 0.42), 'hull', uvs=0.4, bevel=0.05)
    m.box((0, H-0.2, -D/2), (W, 0.4, 0.5), None, (0.4, 0.4, 0.42), 'hull', uvs=0.4)
    for x in (-6, -3, 0, 3, 6): m.box((x, H/2, -D/2-0.3), (0.18, H+0.4, 0.3), rot((1, 0, 0), 0.15), (0.35, 0.35, 0.37), 'metal')
    door(m, (0, 0, D/2), np.pi)
    finish(m, 'set_window', 2.5)

def props_misc():
    global R; R = np.random.default_rng(30); dt.reseed(30)
    m = hard(); cryo(m, (0, 0, 0)); finish(m, 'cryopod', 1.5, ground=0)
    m = hard(); console(m, (0, 0, 0)); finish(m, 'console', 1, ground=0)
    m = hard(); m.cyl((0, 0.74, 0), (0, 0.8, 0), 0.8, sides=24, mat='metal', C=(0.6, 0.6, 0.6)); m.cyl((0, 0, 0), (0, 0.75, 0), 0.1, mat='metal'); m.cyl((0, 0, 0), (0, 0.05, 0), 0.4, mat='metal')
    for s in (-1, 1):
        m.lathe([(0.01, 0.8), (0.1, 0.8), (0.16, 0.9), (0.15, 0.9), (0.01, 0.86)], (s*0.4, 0, 0), 16, mat='paint')
        m.cyl((s*0.4, 0.86, 0), (s*0.4, 0.875, 0), 0.13, sides=12, mat='flesh', C=(0.9, 0.5, 0.15))
    torus(m, (0, 0.77, 0), 0.8, 0.035, seg=32, sides=6, mat='metal', C=(0.5, 0.5, 0.5))
    m.cyl((0.05, 0.8, 0.4), (0.05, 0.92, 0.4), 0.04, 0.045, 12, (0.8, 0.8, 0.8), 'paint'); m.cyl((-0.1, 0.8, -0.45), (-0.1, 1.05, -0.45), 0.05, 0.03, 12, (0.4, 0.5, 0.45), 'paint')
    m.box((0, 0.81, -0.1), (0.25, 0.015, 0.18), rot((0, 1, 0), 0.4), (0.2, 0.2, 0.22), 'metal')
    finish(m, 'table', 1, ground=0)
    # uploader on a dais
    m = hard()
    for i in range(3): m.box((0, 0.15+i*0.3, -i*0.3), (7-i*1.4, 0.3, 6-i*1.2), None, (0.5, 0.5, 0.52), 'plate', uvs=0.5, bevel=0.03)
    sub = Mesh(); cryo(sub, (0, 0, 0)); m.merge(sub, rot((1, 0, 0), 1.2), (0, 2.2, -1.2), 1.2)
    torus(m, (0, 2.6, -1.6), 2.0, 0.18, X90, 48, 8, mat='hullw'); torus(m, (0, 2.6, -1.5), 1.8, 0.05, X90, 48, 4, mat='glow')
    for i in range(14):
        s = 1 if i % 2 else -1; o = V(s*R.uniform(3.5, 7), 0, R.uniform(-4, 0)); h = R.uniform(1, 3.5)
        m.box(o+V(0, h/2, 0), (R.uniform(0.8, 1.6), h, R.uniform(0.8, 1.4)), rot((0, 1, 0), R.normal(0, 0.3)), (0.6, 0.6, 0.6) if i % 3 else (0.95, 0.95, 1), 'hull' if i % 3 else 'hullw', uvs=0.5, bevel=0.04)
        m.box(o+V(0, h*0.7, 0.72), (0.4, 0.08, 0.05), None, mat='glow2' if i % 2 else 'glow3')
        m.tube(spline([o+V(0, h, 0), lerp(o, V(0, 0, -1.6), 0.5)+V(0, h+R.uniform(0.5, 2), 0), V(s*1.2, 2.8+R.normal(0, 0.6), -1.6)], 12), R.uniform(0.03, 0.08), sides=5, mat='dark', C=(0.1, 0.1, 0.1))
        m.box(o+V(0, h+0.1, 0), (0.5, 0.2, 0.5), None, (0.4, 0.4, 0.42), 'metal')
        if i % 3 == 0: dt.mast(m, o+V(0.2, h, 0.2), (0, 1, 0), 1.2, 0.03)
    for i in range(8):
        a = i/8*6.283; d = V(math.cos(a), math.sin(a), 0); m.box(V(0, 2.6, -1.6)+d*2.2, (0.4, 0.3, 0.4), rot((0, 0, 1), a), (0.5, 0.5, 0.55), 'metal')
    finish(m, 'uploader', 2, ground=0)
    m = hard()  # cage
    for i in range(13):
        for (x, z) in ((-1.5+i*0.25, -1.5), (-1.5+i*0.25, 1.5), (-1.5, -1.5+i*0.25), (1.5, -1.5+i*0.25)): m.cyl((x, 0, z), (x, 2.6, z), 0.02, sides=4, mat='metal', caps=False)
    for y in (0.05, 1.3, 2.6):
        for s in (-1, 1): m.box((0, y, s*1.5), (3, 0.06, 0.06), None, mat='metal'); m.box((s*1.5, y, 0), (0.06, 0.06, 3), None, mat='metal')
    finish(m, 'cage', ao=False)
    m = hard()  # embryo rack
    m.box((0, 1.3, 0), (4, 2.6, 0.5), None, (0.7, 0.72, 0.75), 'hullw', uvs=0.5, bevel=0.04)
    for i in range(12):
        for j in range(7): m.cyl((-1.76+i*0.32, 0.4+j*0.3, 0.25), (-1.76+i*0.32, 0.4+j*0.3, 0.36), 0.08, sides=6, mat='glow3' if (i, j) == (7, 4) else 'glow')
    for s in (-1, 1):
        m.box((s*2.05, 1.3, 0), (0.12, 2.7, 0.6), None, (0.4, 0.4, 0.42), 'metal')
        dt.cable(m, [V(s*2.1, 2.4, 0), V(s*2.4, 2.0, 0.1), V(s*2.3, 0.8, 0.2), V(s*2.6, 0.03, 0.4)], 0.04)
    m.box((0, 2.68, 0), (4.3, 0.16, 0.66), None, (0.4, 0.4, 0.42), 'metal'); m.box((0, 0.1, 0), (4.2, 0.2, 0.64), None, (0.3, 0.3, 0.32), 'metal')
    for j in range(8): m.box((0, 0.25+j*0.3, 0.27), (3.9, 0.03, 0.05), None, (0.5, 0.5, 0.52), 'metal')
    finish(m, 'embryos', 1, ground=0)
    m = hard()  # hull greebles for the EVA set
    m.box((0, 1, 0), (3, 2, 4), None, (0.7, 0.7, 0.7), 'hull', uvs=0.25, bevel=0.15)
    m.cyl((0.8, 2, 1), (0.8, 7, 1), 0.12, 0.05, 6, mat='metal'); m.ball((0.8, 7, 1), 0.2, 8, 6, mat='glow3')
    m.lathe([(0.1, 0), (1.2, 0.3), (1.8, 0.9)], (-0.5, 3, -0.8), 20, rot((1, 0, 0), 0.5), mat='hullw'); m.cyl((-0.5, 2, -0.8), (-0.5, 3, -0.8), 0.2, mat='metal')
    for a in range(4):
        M = rot((0, 1, 0), a*np.pi/2); hw, dp = (1.5, 2.0) if a % 2 == 0 else (2.0, 1.5); T = lambda x, y, z, M=M, dp=dp: M @ V(x, y, z+dp)
        dt.panels(m, T, M, -hw+0.2, hw-0.2, 0.3, 1.8, (0.68, 0.68, 0.68), 'hull', 0.25, 1.0, 0.04, 0.05, 0, 3)
    dt.mast(m, (1.1, 2, -1.5), (0.1, 1, 0), 3, 0.06); m.box((0.6, 2.2, -0.4), (1.0, 0.4, 1.0), None, (0.6, 0.6, 0.6), 'hull', uvs=0.4)
    for k in range(3): m.cyl((-1.6-k*0.0, 0.4+k*0.25, -1.8), (-1.6, 0.4+k*0.25, 1.8), 0.08, sides=8, mat='metal', C=(0.5, 0.48, 0.45))
    finish(m, 'hullbit', 2, ground=0)
    m = hard()
    m.cyl((0, 0, 0), (0, 0.5, 0), 0.5, 0.35, 12, (0.6, 0.6, 0.6), 'hull'); m.ball((0, 0.7, 0), 0.3, 12, 8, mat='glow')
    m.cyl((0, 0, 0), (0, 0.08, 0), 0.58, 0.55, 16, (0.4, 0.4, 0.42), 'metal'); m.cyl((0, 0.46, 0), (0, 0.54, 0), 0.4, sides=16, mat='metal', C=(0.4, 0.4, 0.42))
    for i in range(3):
        a = i*2.094; d = V(math.cos(a), 0, math.sin(a)); m.cyl(d*0.4+V(0, 0.5, 0), d*0.36+V(0, 1.05, 0), 0.025, sides=5, mat='metal')
        m.box(d*0.45+V(0, 0.25, 0), (0.12, 0.2, 0.2), rot((0, 1, 0), -a), (0.5, 0.5, 0.5), 'hull')
    finish(m, 'sensor', 0.5, ground=0)
    m = hard(0.008)  # rifle / pistol held by humans
    m.box((0, 0, 0.15), (0.05, 0.09, 0.6), None, (0.15, 0.15, 0.16), 'metal'); m.box((0, -0.08, 0), (0.04, 0.12, 0.06), None, (0.1, 0.1, 0.1), 'metal')
    m.cyl((0, 0.01, 0.4), (0, 0.01, 0.65), 0.015, sides=6, mat='metal')
    m.box((0, 0.065, 0.12), (0.03, 0.04, 0.14), None, (0.2, 0.2, 0.2), 'metal'); m.box((0, -0.09, 0.2), (0.035, 0.12, 0.07), None, (0.2, 0.2, 0.2), 'metal')
    m.box((0, -0.01, -0.22), (0.04, 0.1, 0.18), None, (0.2, 0.2, 0.2), 'metal')
    finish(m, 'rifle', ao=False)

def shanty():
    """Makeshift shelters on the Gilgamesh: sagging tarps on salvaged poles, bedrolls, patched curtains and a string of lamps."""
    global R; R = np.random.default_rng(31); m = hard(); dt.reseed(31)
    dyes = [np.array(c) for c in ((0.78, 0.55, 0.38), (0.50, 0.58, 0.62), (0.72, 0.66, 0.50), (0.55, 0.60, 0.45), (0.66, 0.42, 0.38))]
    def cloth(G, col, seed):
        G = np.asarray(G); h, w, _ = G.shape; r = np.random.default_rng(seed)
        C = np.tile(col, (h, w, 1)).astype(float)
        for _ in range(3):  # patches
            i, j = r.integers(0, h-2), r.integers(0, w-3); C[i:i+r.integers(2, 5), j:j+r.integers(2, 6)] = dyes[r.integers(5)]*r.uniform(0.8, 1.1)
        grime = np.array([[0.85+0.35*fbm(G[i, j], 3, 1.6, seed)-0.25*(1-sstep(0, 0.8, G[i, j, 1])) for j in range(w)] for i in range(h)])
        m.grid(G, np.stack(np.meshgrid(np.linspace(0, 2, w), np.linspace(0, 2, h)), -1), C*grime[..., None], 'cloth')
    pole = lambda a, b, r=0.025: m.cyl(a, b, r, sides=6, mat='metal', C=(0.55, 0.52, 0.5))
    for i in range(3):
        o = V(i*2.7-2.7, 0, R.normal(0, 0.3)); h = R.uniform(1.7, 2.2); W = R.uniform(1.1, 1.3); D = 1.15; col = dyes[(i*2) % 5]
        def roof(u, v):  # u across, v along the ridge
            x = u*W; sagk = 0.16*math.sin(math.pi*v)
            y = (h-sagk)*(1-abs(u))**1.25 + 0.03*math.sin(v*17+u*9+i)*abs(u)
            return o+V(x, y+0.02, (v*2-1)*D)
        cloth([[roof(u, v) for u in np.linspace(-1, 1, 17)] for v in np.linspace(0, 1, 11)], col, i)
        cloth([[lerp(roof(u, 0), o+V(u*W, 0.02, -D), t)+V(0, 0, -0.04*math.sin(u*12)) for u in np.linspace(-1, 1, 13)] for t in np.linspace(0, 1, 6)], col*0.8, 10+i)
        for v in (0, 1): pole(o+V(0, 0, (v*2-1)*D), o+V(0, h+0.08, (v*2-1)*D))
        m.tube(spline([o+V(0, h, D), o+V(0.5, 0.9, D+0.6), o+V(0.8, 0, D+1.0)], 6), 0.008, sides=4, mat='dark', C=(0.5, 0.45, 0.4))
        m.box(o+V(0.1, 0.07, 0), (0.8, 0.14, 1.8), rot((0, 1, 0), R.normal(0, 0.1)), dyes[(i+1) % 5]*0.8, 'cloth', bevel=0.05)
        m.ball(o+V(0.1, 0.18, -0.65), (0.28, 0.08, 0.17), 10, 6, mat='cloth', C=(0.8, 0.78, 0.72))
        m.cyl(o+V(-0.25, 0.24, 0.5), o+V(0.45, 0.24, 0.55), 0.12, sides=10, mat='cloth', C=dyes[(i+3) % 5])
        if i != 1: m.box(o+V(1.35, 0.22, 0.9), (0.5, 0.44, 0.4), rot((0, 1, 0), 0.4*i), (0.6, 0.55, 0.45), 'paint', uvs=1, bevel=0.03)
    # curtain line behind the shelters
    zc = -1.6
    for x in (-4.2, 0, 4.2): pole((x, 0, zc), (x, 2.9, zc), 0.035)
    line = lambda x: 2.8-0.18*math.sin(math.pi*((x+4.2) % 4.2)/4.2)
    m.tube([(x, line(x), zc) for x in np.linspace(-4.2, 4.2, 25)], 0.01, sides=4, mat='dark', C=(0.2, 0.2, 0.2))
    for i, (x0, w, drop) in enumerate(((-4.1, 2.4, 2.5), (-1.5, 1.4, 1.6), (0.3, 2.2, 2.6), (2.7, 1.4, 2.0))):
        G = [[(x0+u*w, line(x0+u*w)-t*drop*(1-0.04*math.sin(u*20)), zc+0.07*math.sin(u*w*14+i)*(0.4+t)+0.05*t) for u in np.linspace(0, 1, 19)] for t in np.linspace(0, 1, 7)]
        cloth(G, dyes[(i+1) % 5], 20+i)
    lamp = lambda t: V(lerp(-4, 4, t), 3.1-0.5*math.sin(math.pi*t), lerp(-1.2, 1.4, t))
    m.tube([lamp(t) for t in np.linspace(0, 1, 20)], 0.01, sides=4, mat='dark', C=(0.1, 0.1, 0.1))
    for t in np.linspace(0.1, 0.9, 7): m.ball(lamp(t)-V(0, 0.08, 0), 0.06, 8, 6, mat='glow3')
    finish(m, 'shanty', 1.2, angle=70, ground=0, lo=0.45)

def hullcover():
    """Equipment housings on the outside of the hull, about one unit in radius."""
    global R; R = np.random.default_rng(32)
    g = (0.72, 0.72, 0.72)
    m = hard()  # vented housing
    m.box((0, 0.08, 0), (1.7, 0.16, 1.5), None, (0.5, 0.5, 0.5), 'plate', uvs=0.6, bevel=0.03)
    m.box((0, 0.6, 0), (1.4, 0.9, 1.2), None, g, 'hull', uvs=0.5, bevel=0.08)
    m.box((0.1, 1.12, -0.1), (0.9, 0.18, 0.7), None, (0.6, 0.6, 0.62), 'hull', uvs=0.5, bevel=0.04)
    for i in range(6): m.box((-0.1, 0.35+i*0.1, 0.61), (0.8, 0.04, 0.06), rot((1, 0, 0), 0.5), (0.3, 0.3, 0.3), 'metal')
    for i in range(3): m.tube(spline([(0.7, 0.3+i*0.22, -0.3+i*0.25), (0.95, 0.3+i*0.22, -0.3+i*0.25), (1.0, 0.0, -0.3+i*0.25)], 8), 0.05, sides=8, mat='metal', C=(0.7, 0.6, 0.5))
    m.box((0.5, 0.9, 0.61), (0.12, 0.06, 0.03), None, mat='glow3')
    for s_ in (-1, 1): m.box((s_*0.71, 0.6, 0), (0.04, 0.7, 0.1), None, (0.8, 0.6, 0.15), 'paint')
    M = rot((0, 1, 0), np.pi); T = lambda x, y, z: M @ V(x, y, z+0.6)
    dt.panels(m, T, M, -0.6, 0.6, 0.25, 0.95, g, 'hull', 0.5, 0.5, 0.02, 0.02, 0, 2)
    M = rot((0, 1, 0), -np.pi/2); T = lambda x, y, z: M @ V(x, y, z+0.7)
    dt.panels(m, T, M, -0.5, 0.5, 0.25, 0.95, g, 'hull', 0.5, 0.5, 0.02, 0.02, 0, 2)
    dt.mast(m, (0.4, 1.2, -0.3), (0, 1, 0), 0.6, 0.015, arms=2); m.cyl((-0.2, 1.2, 0.1), (-0.2, 1.32, 0.1), 0.1, sides=12, mat='metal', C=(0.5, 0.5, 0.5))
    finish(m, 'cover0', 1, ground=0)
    m = hard()  # tank on a cradle
    hullz(m, [(0.01, -0.95), (0.3, -0.9), (0.48, -0.72), (0.52, -0.55), (0.52, 0.55), (0.48, 0.72), (0.3, 0.9), (0.01, 0.95)], (0, 0.68, 0), 20, 'hullw', (0.75, 0.74, 0.7), 0.5)
    for z in (-0.45, 0.45):
        torus(m, (0, 0.68, z), 0.53, 0.04, X90, 24, 6, mat='metal', C=(0.4, 0.4, 0.4))
        for s_ in (-1, 1): m.box((s_*0.35, 0.2, z), (0.1, 0.45, 0.12), rot((0, 0, 1), s_*0.4), (0.45, 0.45, 0.45), 'plate')
        m.box((0, 0.04, z), (1.1, 0.08, 0.2), None, (0.45, 0.45, 0.45), 'plate')
    m.cyl((0, 1.15, 0.1), (0, 1.35, 0.1), 0.08, sides=8, mat='metal'); m.cyl((0, 1.35, 0.1), (0, 1.39, 0.1), 0.16, sides=10, mat='paint', C=(0.8, 0.3, 0.2))
    dt.seams(m, hullz, 0.52, -0.2, 0.25, 3, 0.015, c=(0, 0.68, 0), sides=20, lift=1.015)
    dt.cable(m, [V(0.3, 1.1, -0.2), V(0.6, 1.0, -0.1), V(0.65, 0.4, 0.1), V(0.8, 0.03, 0.3)], 0.03)
    finish(m, 'cover1', 1, ground=0)
    m = hard()  # radiator stack
    m.box((0, 0.12, 0), (1.6, 0.24, 1.3), None, (0.55, 0.55, 0.55), 'hull', uvs=0.5, bevel=0.04)
    for i in range(9): m.box((-0.64+i*0.16, 0.7, 0), (0.035, 0.95, 1.1), None, (0.62, 0.6, 0.58), 'metal')
    for y in (0.4, 1.0): m.cyl((-0.75, y, 0), (0.75, y, 0), 0.06, sides=8, mat='copper')
    for s_ in (-1, 1): m.box((s_*0.78, 0.7, 0), (0.06, 1.0, 0.2), None, (0.4, 0.4, 0.42), 'metal'); m.box((0, 1.2, s_*0.5), (1.6, 0.05, 0.06), None, (0.4, 0.4, 0.42), 'metal')
    finish(m, 'cover2', 1, ground=0)
    m = hard()  # torn wreckage drifting in orbit
    for i in range(5):
        M = rot(R.normal(0, 1, 3), R.uniform(0, 3)); c = R.normal(0, 0.5, 3)
        G = np.array([[V(u, 0.5*u*u+0.1*math.sin(v*5+i), v)*(1+0.15*math.sin(u*7+v*5+i)) for u in np.linspace(-1.2, 1.2, 7)] for v in np.linspace(-0.8, 0.8, 5)])
        sub = Mesh(); sub.grid(G, G[..., [0, 2]]*0.4, (0.7, 0.68, 0.66), 'panel'); sub.grid(G-V(0, 0.06, 0), G[..., [0, 2]]*0.4, (0.5, 0.48, 0.46), 'panel', flip=True); m.merge(sub, M, c)
    for i in range(4):
        d = norm(R.normal(0, 1, 3)); m.cyl(-d*1.6, d*1.4+R.normal(0, 0.3, 3), 0.07, sides=6, mat='metal', C=(0.5, 0.5, 0.5))
    finish(m, 'debris', 1.5)

def cave():
    """Inside of an earthen chamber."""
    global R; R = np.random.default_rng(40); m = hard(); dt.reseed(40); n, s = 20, 48
    G = np.zeros((n, s+1, 3))
    for i in range(n):
        t = i/(n-1); el = lerp(-0.15, 1.5, t)
        for j in range(s+1):
            a = j/s*2*np.pi; d = V(math.cos(a)*math.cos(el), math.sin(el), math.sin(a)*math.cos(el))
            k = fbm(d*2.5, 4, 1, 5); G[i, j] = d*V(16, 9, 16)*(1+0.18*k)
    m.grid(G, np.stack(np.meshgrid(np.linspace(0, 10, s+1), np.linspace(0, 3, n)), -1), (0.9, 0.85, 0.8), 'soil')
    for i in range(16):
        a = R.random()*6.28; d = V(math.cos(a), 0, math.sin(a))
        limb(m, [d*6+V(0, 9, 0), d*11+V(0, 6, 0)+R.normal(0, 1, 3), d*14+V(0, 2, 0), d*13+V(0, -1, 0)], 0.5, 0.2, 14, 10, 0.2, i)
    dt.reseed(40)
    for i in range(26):  # hanging rootlets
        a = dt.D.random()*6.28; q = dt.D.uniform(6, 13); o = V(math.cos(a)*q, 9*math.sqrt(max(0, 1-(q/16)**2))+0.8, math.sin(a)*q); L = dt.D.uniform(1.2, 2.6)
        limb(m, [o, o+V(dt.D.normal(0, 0.3), -L*0.5, dt.D.normal(0, 0.3)), o+V(dt.D.normal(0, 0.4), -L, dt.D.normal(0, 0.4))], 0.12, 0.015, 6, 5, 0.2, i)
    finish(m, 'cave', 5, angle=80, ground=0)

JOBS = {
    'brin': brin, 'pod': pod, 'barrel': barrel, 'gilgamesh': gilgamesh, 'shuttle': shuttle, 'wreck': lambda: shuttle('wreck', True),
    'drone': drone, 'station': station, 'airship': airship, 'balloon': balloon, 'kite': kite, 'voyager': voyager, 'webnode': webnode,
    'tree0': lambda: trees('tree0', 1), 'tree1': lambda: trees('tree1', 2, 32, 1.7), 'tree2': lambda: trees('tree2', 3, 20, 0.9, nb=6),
    'deadtree': lambda: trees('deadtree', 5, 22, 1.2, False, 8), 'wartree': wartree, 'fungus': lambda: fungus('fungus', 1),
    'mound': mound, 'crystal': crystal, 'bough': bough, 'tents': tents, 'cocoon': cocoon, 'orbweb': orbweb, 'transmitter': transmitter,
    'vats': vats, 'capsule': capsule, 'pillar': pillar,
    'set_comms': set_comms, 'set_cryo': set_cryo, 'set_corridor': set_corridor, 'set_hall': set_hall, 'set_small': set_small,
    'set_cabin': set_cabin, 'set_brin': set_brin, 'set_window': set_window, 'misc': props_misc, 'shanty': shanty, 'hullcover': hullcover, 'cave': cave,
}
if __name__ == '__main__':
    which = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for k, f in JOBS.items():
        if not which or k in which: f()
