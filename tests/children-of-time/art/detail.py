# Secondary forms that break up silhouettes and divide surfaces: seams, plates, masts, fins, knots and stubs.
import math
import numpy as np
from kit import Mesh, V, norm, lerp, rot, spline, sstep

D = np.random.default_rng(101)

def hard(micro=0.015):
    """A mesh whose boxes all get micro-bevels."""
    m = Mesh(); m.micro = micro; return m

def reseed(k):
    global D; D = np.random.default_rng(k)

def slab(m, T, M, x, y, w, h, t, C, mat, uvs=0.5, z=0.0, b=0.012):
    """A raised plate on a wall: front face and four chamfered sides, open at the back."""
    b = min(b, t*0.8, w*0.2, h*0.2)
    o = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    inner = [V(x+i*(w/2-b), y+j*(h/2-b), z+t) for i, j in o]; outer = [V(x+i*w/2, y+j*h/2, z) for i, j in o]
    f = V(0, 0, 1)
    P = inner+inner+outer; N = [f]*8+[norm(V(i, j, 0)) for i, j in o]; F = [(0, 1, 2), (0, 2, 3)]
    for i in range(4):
        j = (i+1) % 4; F += [(8+i, 8+j, 4+j), (8+i, 4+j, 4+i)]
    P = np.array(P); N = np.array(N)
    UV = np.stack([P[:, 0]*uvs+0.37, P[:, 1]*uvs+0.21], 1)
    W = np.array([T(*p) for p in P])
    m.nrm[m.n] = np.hstack([N @ np.asarray(M).T, (np.arange(len(N)) >= 4)[:, None]*1.0])
    m.add(W, F, UV, C, 0, mat)

def panels(m, T, M, x0, x1, y0, y1, C, mat, uvs=0.25, cell=1.0, gap=0.025, t=0.03, z=0.0, depth=3):
    """Divides a wall into plates with recessed seams between them."""
    def split(a, b, c, d, k):
        w, h = b-a, d-c
        if k >= depth or (max(w, h) < cell*1.3 and D.random() < 0.7) or max(w, h) < cell*0.8:
            tt = t*D.choice([0.6, 1.0, 1.0, 1.5])
            slab(m, T, M, (a+b)/2, (c+d)/2, w-gap, h-gap, tt, np.asarray(C)*D.uniform(0.93, 1.05), mat, uvs, z)
            return
        f = D.choice([0.5, 0.5, 0.38, 0.62])
        if w > h: s = a+w*f; split(a, s, c, d, k+1); split(s, b, c, d, k+1)
        else: s = c+h*f; split(a, b, c, s, k+1); split(a, b, s, d, k+1)
    split(x0, x1, y0, y1, 0)

def vent(m, T, M, x, y, w, h, z=0.0, C=(0.3, 0.3, 0.32)):
    slab(m, T, M, x, y, w, h, 0.02, (0.08, 0.08, 0.08), 'metal', z=z)
    n = max(3, int(h/0.07))
    for i in range(n): m.box(T(x, y-h/2+(i+0.5)*h/n, z+0.035), (w*0.92, h/n*0.45, 0.04), M @ rot((1, 0, 0), 0.6), C, 'metal', bevel=-1)

def cable(m, pts, r=0.02, C=(0.12, 0.12, 0.12), n=12, sides=5):
    m.tube(spline(pts, n), r, sides=sides, mat='dark', C=C)

def mast(m, base, d, L, r, C=(0.6, 0.6, 0.6), arms=3):
    """An antenna mast with cross arms and a tip."""
    base, d = V(base), norm(V(d)); s = norm(np.cross(d, (0.3, 0.5, 0.8)))
    m.cyl(base, base+d*L, r, r*0.3, 5, C, 'metal', caps=False)
    for i in range(arms):
        p = base+d*L*(0.4+0.5*i/max(1, arms)); w = L*0.22*(1-i/arms*0.6)
        q = rot(d, i*1.3) @ s
        m.cyl(p-q*w, p+q*w, r*0.4, sides=4, C=C, mat='metal', caps=False)
    m.ball(base+d*L, r*1.6, 6, 4, mat='glow3')

def dish(m, base, d, r, C=(0.8, 0.8, 0.8)):
    d = norm(V(d)); base = V(base); ax = np.cross((0, 1, 0), d)
    M = rot(ax, math.acos(np.clip(d[1], -1, 1))) if np.linalg.norm(ax) > 1e-6 else np.eye(3)
    m.cyl(base, base+d*r*0.8, r*0.12, sides=6, mat='metal', C=(0.5, 0.5, 0.5), caps=False)
    c = base+d*r*0.8; pr = [(0.05*r, 0), (0.5*r, 0.12*r), (r, 0.45*r)]
    m.lathe(pr, c, 14, M, mat='metal', C=C)
    m.cyl(c, c+d*r*0.7, r*0.04, sides=4, mat='metal', C=(0.4, 0.4, 0.4), caps=False)

def truss(m, a, b, w, n=6, r=None, C=(0.55, 0.55, 0.55)):
    a, b = V(a), V(b); d = norm(b-a); s = norm(np.cross(d, (0.2, 1, 0.3))); u = np.cross(d, s); r = r or w*0.08
    cs = [(s*i+u*j)*w/2 for i, j in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
    for c in cs: m.cyl(a+c, b+c, r, sides=4, C=C, mat='metal', caps=False)
    for k in range(n):
        p, q = lerp(a, b, k/n), lerp(a, b, (k+1)/n)
        for i in range(0, 4, 1 if n < 8 else 2): m.cyl(p+cs[i], q+cs[(i+1) % 4], r*0.6, sides=3, C=C, mat='metal', caps=False)

def seams(m, hullz, r, z0, z1, n, w, c=(0, 0, 0), C=(0.3, 0.3, 0.3), sides=24, lift=1.012):
    """Bands that mark the joints between hull sections."""
    for z in np.linspace(z0, z1, n):
        hullz(m, [(r*0.995, z-w), (r*lift, z), (r*0.995, z+w)], c=c, sides=sides, mat='metal', C=C)

def plates(m, c, r, z0, z1, n, s, mat='hull', C=(0.75, 0.75, 0.75), uvs=0.1):
    """Overlapping armour plates laid on a cylinder about Z."""
    for _ in range(n):
        a = D.random()*6.283; z = D.uniform(z0, z1); w, l = s*D.uniform(0.6, 1.6, 2); t = s*D.uniform(0.05, 0.14)
        p = V(c[0]+math.cos(a)*(r+t*0.2), c[1]+math.sin(a)*(r+t*0.2), c[2]+z)
        m.box(p, (t, w, l), rot((0, 0, 1), a), np.asarray(C)*D.uniform(0.75, 1.1), mat, uvs=uvs)

def fins(m, c, r, z, n, L, w, t, C=(0.5, 0.5, 0.5), mat='metal', ph=0.0):
    for i in range(n):
        a = ph+i/n*6.283; d = V(math.cos(a), math.sin(a), 0)
        m.box(V(c)+d*(r+L*0.45)+V(0, 0, z), (L, t, w), rot((0, 0, 1), a), C, mat)

def spikes(m, c, r, z0, z1, n, L, C=(0.6, 0.6, 0.6)):
    """Scattered masts and dishes around a hull."""
    for i in range(n):
        a = D.random()*6.283; d = V(math.cos(a), math.sin(a), 0); p = V(c)+d*r*0.97+V(0, 0, D.uniform(z0, z1))
        dd = norm(d+V(0, 0, D.normal(0, 0.25)))
        if i % 3 == 2: dish(m, p, dd, L*0.3)
        else: mast(m, p, dd, L*D.uniform(0.5, 1.2), L*0.025, C, int(D.integers(1, 4)))

def conduits(m, c, r, z0, z1, n, t, C=(0.5, 0.48, 0.45)):
    for _ in range(n):
        a = D.random()*6.283; za = D.uniform(z0, z1-(z1-z0)*0.3); zb = min(z1, za+(z1-z0)*D.uniform(0.2, 0.6))
        for k in range(int(D.integers(1, 4))):
            b = a+k*t*2.6/r; o = V(c)+V(math.cos(b), math.sin(b), 0)*(r+t*0.6)
            m.cyl(o+V(0, 0, za), o+V(0, 0, zb), t, sides=6, C=C, mat='metal', caps=False)

def knots(m, limb, path, rad, n, lo=0.05, hi=0.5, mat='bark'):
    """Broken branch stubs along a trunk."""
    for i in range(n):
        k = int(lerp(lo, hi, D.random())*(len(path)-1)); o = V(path[k]); r = rad[k] if hasattr(rad, '__len__') else rad
        a = D.random()*6.283; d = V(math.cos(a), 0, math.sin(a))
        L = r*D.uniform(1.0, 2.2); e = o+d*(r+L)+V(0, L*D.uniform(0.2, 0.8), 0)
        limb(m, [o, o+d*(r+L*0.4)+V(0, L*0.15, 0), e], r*0.3, r*0.1, 5, 7, 0.15, i, mat)

def shelf(m, o, d, s, C=(0.5, 0.38, 0.26)):
    """A bracket fungus."""
    d = norm(V(d)); sd = norm(np.cross((0, 1, 0), d)); A = np.linspace(-1.4, 1.4, 7)
    ring = lambda q, y: [V(o)+(d*math.cos(a)+sd*math.sin(a))*s*q+V(0, s*y, 0) for a in A]
    G = np.array([ring(0.05, 0.4), ring(0.6, 0.28), ring(1.0, 0.05), ring(0.95, -0.05), ring(0.05, -0.15)])
    col = np.array([[np.array(C)*k]*7 for k in (0.6, 0.9, 1.3, 1.1, 0.7)])
    m.grid(G, None, col, 'flesh')
