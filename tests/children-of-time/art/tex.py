# Procedural surface textures for creatures, silk, hulls and foliage.
# python3 tex.py <out dir>
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/work'
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)

def vnoise(n, cells, seed=0, tile=True):
    r = np.random.default_rng(seed); g = r.random((cells, cells))
    z = ndimage.zoom(g, n/cells, order=3, mode='grid-wrap' if tile else 'nearest', grid_mode=True)
    return z[:n, :n]

def fbm(n, base=4, oct=5, seed=0, gain=0.5):
    a = np.zeros((n, n)); w = 1; t = 0
    for o in range(oct):
        c = base*(2**o)
        if c > n: break
        a += w*vnoise(n, c, seed*31+o); t += w; w *= gain
    a /= t
    return (a-a.min())/(a.max()-a.min()+1e-9)

def worley(n, cells, seed=0):
    r = np.random.default_rng(seed)
    pts = (np.stack(np.meshgrid(np.arange(cells), np.arange(cells)), -1) + r.random((cells, cells, 2)))/cells
    from scipy.spatial import cKDTree
    P = pts.reshape(-1, 2); T = np.concatenate([P+[i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    y, x = np.mgrid[0:n, 0:n]/n
    d, _ = cKDTree(T).query(np.stack([x.ravel(), y.ravel()], 1), k=2)
    return d[:, 0].reshape(n, n)*cells, (d[:, 1]-d[:, 0]).reshape(n, n)*cells

def nmap(h, k=2.0):
    dx = (np.roll(h, -1, 1)-np.roll(h, 1, 1))*k; dy = (np.roll(h, -1, 0)-np.roll(h, 1, 0))*k
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n*0.5+0.5

def save(name, a, q=85):
    a = np.clip(a*255+0.5, 0, 255).astype(np.uint8)
    im = Image.fromarray(a)
    p = os.path.join(OUT, name)
    if name.endswith('.png'): im.save(p)
    else: im.save(p, quality=q, method=5)

def orm(name, ao, rough, metal=0.0):
    """Occlusion, roughness and metalness in one 256 px map."""
    a = np.stack(np.broadcast_arrays(ao, rough, metal), -1).astype(float); k = 256/a.shape[0]
    save(name+'_r.webp', ndimage.zoom(a, (k, k, 1), order=1), 82)

def relief(name, h, m=256, blur=1.5, keep=None, mid=0.6):
    """Height for parallax occlusion mapping, stretched to the full range."""
    h = ndimage.gaussian_filter(h, blur*h.shape[0]/m, mode='wrap')
    k = m/h.shape[0]; h = ndimage.zoom(h, k, order=1, mode='grid-wrap', grid_mode=True) if k != 1 else h
    body = h if keep is None else h[:, :int(m*keep)]
    lo, hi = np.percentile(body, (1, 99.5)); h = np.clip((h-lo)/(hi-lo), 0, 1)
    if mid: h = h**np.clip(np.log(mid)/np.log(np.clip(np.median(h if keep is None else h[:, :int(m*keep)]), 0.05, 0.95)), 0.4, 2.5)
    if keep is not None: h[:, int(m*keep):] = h[:, :m-int(m*keep)][:, ::-1]
    save(name+'_h.webp', h, 82)

def ss(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def mix(a, b, t):
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.asarray(t)[..., None] if np.ndim(t) == 2 else t
    return a+(b-a)*t

def strands(n, count, length, seed, angle=np.pi/2, jitter=0.35, width=1):
    """Hair strokes as a height field."""
    r = np.random.default_rng(seed)
    im = Image.new('L', (n, n), 60); d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y = r.random(2)*n; a = angle + r.normal(0, jitter); L = length*(0.5+r.random())
        v = int(r.integers(70, 255))
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                if -L < x+ox < n+L and -L < y+oy < n+L:
                    d.line([(x+ox, y+oy), (x+ox+math.cos(a)*L, y+oy+math.sin(a)*L)], fill=v, width=width)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(0.6)), float)/255

# ---------- creature atlas: left 3/4 body fur or chitin, right 1/4 hair cards
def hair_card(w, h, seed, count=90, curl=0.3):
    S = 3; im = Image.new('LA', (w*S, h*S), (200, 0)); d = ImageDraw.Draw(im); r = np.random.default_rng(seed)
    for _ in range(count):
        x0 = (0.1+0.8*r.random())*w*S; L = (0.45+0.55*r.random())*h*S*0.97
        bend = r.normal(0, curl)*w*S; spread = (x0-w*S/2)*0.5
        v = int(150+105*r.random()); pts = []
        for i in range(9):
            t = i/8; pts.append((x0+(bend+spread)*t*t + spread*0.3*t, h*S-1-L*t))
        for i in range(8):
            d.line([pts[i], pts[i+1]], fill=(int(v*(0.55+0.45*i/8)), 255), width=max(1, int((4.5-3.5*i/8)*S*0.6)))
    im = im.resize((w, h), Image.LANCZOS)
    a = np.asarray(im, float)/255
    return a[..., 0], a[..., 1]

def creature(name, kind, pal, seed, n=1024):
    W = n*3//4
    y, x = np.mgrid[0:n, 0:n]/n
    u = x/0.75; v = y
    # u around the body: 0.25 is the top (dorsal), 0.75 ventral
    dors = np.cos((u-0.25)*2*np.pi)
    side = np.abs(((u-0.25+0.5) % 1)-0.5)  # 0 at spine
    big = fbm(n, 4, 5, seed); mid = fbm(n, 12, 4, seed+1); fine = fbm(n, 64, 3, seed+2)
    c0, c1, c2, c3 = [np.array(c) for c in pal]
    if kind == 'fur':
        hair = strands(n, 60000, 14, seed, jitter=0.3)
        clump = fbm(n, 24, 3, seed+5)
        # broken dead-leaf mottling with chevrons along the spine
        chev = np.sin((v*9 + side*7 + big*1.5)*2*np.pi)
        m1 = ss(0.42, 0.58, big*0.7+mid*0.3 + 0.12*chev)
        col = mix(c0, c1, m1)
        col = mix(col, c2, ss(0.55, 0.75, mid*0.6+clump*0.4)*0.8)
        stripe = ss(0.06, 0.02, side+0.03*(mid-0.5)) * ss(-0.2, 0.6, chev)
        spots = ss(0.62, 0.7, fbm(n, 16, 2, seed+9)) * ss(0.0, 0.5, dors)
        col = mix(col, c3, np.clip(stripe*0.7+spots*0.6, 0, 1))
        col = mix(col, c0*0.8, ss(0.2, -0.6, dors)*0.6)
        col = col*(0.55+0.75*hair[..., None])*(0.8+0.4*clump[..., None])
        h = hair*0.7+clump*0.8+mid*0.4
        rough = 0.62+0.25*hair-0.1*m1
        k = 3.0
    elif kind == 'chitin':
        d1, e1 = worley(n, 48, seed)
        seg = ss(0.0, 0.08, np.abs(((v*6) % 1)-0.5)*2)  # segment grooves
        groove = 1-ss(0.0, 0.12, np.abs(((v*5+0.5) % 1)-0.5)*2)
        col = mix(c0, c1, ss(0.3, 0.7, big))
        col = mix(col, c2, ss(0.3, -0.5, dors)*0.7)
        col = mix(col, c3, ss(0.7, 0.95, np.sin(v*5*2*np.pi))*0.35*ss(0, 0.6, dors))
        col = col*(1-0.6*groove[..., None])*(0.85+0.3*fine[..., None])
        h = (1-groove)*1.5 + ss(0, 0.3, e1)*0.25 + fine*0.3 + mid*0.5
        rough = 0.28+0.2*mid+0.3*groove+0.1*fine
        k = 2.5
    elif kind == 'smooth':
        band = ss(0.3, 0.7, np.sin((v*7+side*5+big)*2*np.pi)*0.5+0.5)
        col = mix(c0, c1, band*ss(-0.3, 0.4, dors))
        col = mix(col, c2, ss(0.5, 0.7, mid)*0.6)
        col = mix(col, c3, ss(0.04, 0.0, side)*0.8)
        hair = strands(n, 15000, 8, seed)
        col = col*(0.8+0.4*hair[..., None])
        h = hair*0.3+mid*0.6+fine*0.2
        rough = 0.4+0.2*mid
        k = 2.0
    hv, ha = hair_card(n-W, n, seed+3)
    rgb = np.concatenate([col, np.ones((n, n, 1))], -1)
    hc = mix(c1, c3, hv[..., None]*0.6)*(0.5+0.8*hv[..., None])
    rgb[:, W:, :3] = hc; rgb[:, W:, 3] = ha
    nm = nmap(h, k); nm[:, W:] = (0.5, 0.5, 1)
    orm = np.stack([np.clip(0.6+0.4*(h-h.min())/(np.ptp(h)+1e-9), 0, 1), np.clip(rough, 0, 1), np.zeros_like(h)], -1)
    orm[:, W:] = (1, 0.7, 0)
    if name != 'portia': rgb = ndimage.zoom(rgb, (0.5, 0.5, 1), order=1)
    save(name+'.webp', rgb, 80)
    save(name+'_n.webp', ndimage.zoom(nm, (0.5, 0.5, 1), order=1), 85)
    save(name+'_r.webp', ndimage.zoom(orm, (0.25, 0.25, 1), order=1), 80)
    relief(name, h, 512 if name == 'portia' else 256, 1.2, 0.75, None if kind == 'chitin' else 0.6)

def creatures():
    creature('portia', 'fur', [(0.07, 0.05, 0.035), (0.30, 0.20, 0.12), (0.42, 0.30, 0.18), (0.72, 0.64, 0.52)], 1)
    creature('tarantula', 'fur', [(0.05, 0.035, 0.03), (0.17, 0.11, 0.07), (0.30, 0.17, 0.08), (0.55, 0.36, 0.2)], 2)
    creature('scytodes', 'smooth', [(0.55, 0.47, 0.34), (0.26, 0.18, 0.11), (0.45, 0.36, 0.24), (0.1, 0.07, 0.05)], 3)
    creature('ant', 'chitin', [(0.16, 0.05, 0.02), (0.36, 0.12, 0.04), (0.30, 0.14, 0.06), (0.6, 0.35, 0.15)], 4)
    creature('beetle', 'chitin', [(0.20, 0.03, 0.02), (0.42, 0.08, 0.04), (0.12, 0.05, 0.03), (0.7, 0.4, 0.2)], 5)

# ---------- silk
def silk():
    n = 512; r = np.random.default_rng(3)
    im = Image.new('L', (n*2, n*2), 0); d = ImageDraw.Draw(im)
    for _ in range(2600):
        x, y = r.random(2)*n*2; a = r.choice([0.3, 1.9, 2.6]) + r.normal(0, 0.35); L = 100+r.random()*500
        for ox in (-2*n, 0, 2*n):
            for oy in (-2*n, 0, 2*n):
                d.line([(x+ox, y+oy), (x+ox+math.cos(a)*L, y+oy+math.sin(a)*L)], fill=int(90+165*r.random()), width=2)
    f = np.asarray(im.resize((n, n), Image.LANCZOS), float)/255
    cloud = fbm(n, 4, 5, 11)
    a = np.clip(0.45+0.4*cloud+0.5*f, 0, 1)
    c = 0.78+0.22*f
    save('silk.webp', np.stack([c, c*0.98, c*0.94, a], -1), 70)
    save('silk_n.webp', nmap(f*0.6+cloud, 2.0), 80)
    orm('silk', 0.85+0.15*cloud, 0.68-0.3*ndimage.gaussian_filter(f, 1.5, mode='wrap')-0.1*cloud)
    # orb web: uneven spokes, a sagging capture spiral beaded with glue, a few torn cells and anchor lines
    n = 1024; S = 3; im = Image.new('L', (n*S, n*S), 0); d = ImageDraw.Draw(im); C = n*S/2
    k = 30; angs = np.sort(np.linspace(0, 2*np.pi, k, endpoint=False)+r.normal(0, 0.035, k))
    ph = r.random()*6; rad = C*(0.8+0.07*np.sin(angs*3+ph)+0.04*np.sin(angs*7)+0.02*r.random(k))
    pt = lambda i, t: (C+math.cos(angs[i % k])*rad[i % k]*t, C+math.sin(angs[i % k])*rad[i % k]*t)
    for i in range(k): d.line([(C, C), pt(i, 1.0)], fill=235, width=4)
    def sag(a, b, fill, w, pull=0.985, beads=0):
        q = []
        for u in np.linspace(0, 1, 7):
            x, y = a[0]+(b[0]-a[0])*u, a[1]+(b[1]-a[1])*u; f = 1-(1-pull)*math.sin(u*math.pi); q.append((C+(x-C)*f, C+(y-C)*f))
        d.line(q, fill=fill, width=w)
        for _ in range(beads):
            x, y = q[r.integers(1, 6)]; e = r.uniform(2, 4.5); d.ellipse([x-e, y-e, x+e, y+e], fill=255)
    for i in range(k): sag(pt(i, 0.98), pt(i+1, 0.98), 240, 5, 0.975)
    for i in range(0, k, 4):  # anchor lines running off the sheet
        a = pt(i, 0.98); g = angs[i]+r.normal(0, 0.25); d.line([a, (a[0]+math.cos(g)*C*0.5, a[1]+math.sin(g)*C*0.5)], fill=220, width=4)
    torn = [(r.integers(k), r.uniform(0.3, 0.8), r.integers(2, 5), r.uniform(0.06, 0.14)) for _ in range(5)]
    t = 0.05; i = 0
    while t < 0.95:
        step = (0.00045 if t < 0.13 else 0.00085)*(0.8+0.4*r.random())
        if not (0.13 < t < 0.18) and not any((i-c) % k < w and abs(t-c0) < h for c, c0, w, h in torn) and r.random() > 0.02:
            sag(pt(i, t), pt(i+1, t+step), int(r.uniform(120, 190)), 3, 0.99, 1 if r.random() < 0.3 else 0)
        t += step; i += 1
    w = np.asarray(im.resize((n, n), Image.LANCZOS), float)/255
    y, x = np.mgrid[0:n, 0:n]/n*2-1
    w = np.clip(w*1.5, 0, 1)*(0.55+0.45*fbm(n, 5, 3, 21))*(1-ss(0.85, 1.0, np.sqrt(x*x+y*y)))
    save('web.webp', np.stack([np.ones_like(w), np.ones_like(w), np.ones_like(w), w], -1), 70)

def weave():
    """Layered, load-bearing silk matting for the floors and walls spiders build."""
    n = 512; S = 2; N = n*S; r = np.random.default_rng(17)
    im = Image.new('L', (N, N), 110); d = ImageDraw.Draw(im)
    def stroke(pts, v, w):
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                q = [(x+ox, y+oy) for x, y in pts]
                if max(p[0] for p in q) < 0 or min(p[0] for p in q) > N or max(p[1] for p in q) < 0 or min(p[1] for p in q) > N: continue
                d.line(q, fill=v, width=w)
    dirs = [0.3, 1.3, 2.4]
    for layer in range(4):
        for _ in range(240):  # bundles of parallel fibres, laid down in sheets
            x, y = r.random(2)*N; a = dirs[(layer+int(r.random() < 0.4)) % 3]+r.normal(0, 0.3); L = r.uniform(160, 480); bend = r.normal(0, 0.5); v = r.uniform(100, 150)+layer*12
            for f in range(int(r.integers(4, 10))):
                o = f*3.2
                stroke([(x+math.cos(a+bend*u)*L*u-math.sin(a)*o, y+math.sin(a+bend*u)*L*u+math.cos(a)*o) for u in np.linspace(0, 1, 10)], int(v+r.normal(0, 10)), 3)
    for c in range(14):  # thicker strands that wander and sink back into the matting
        x, y = r.random(2)*N; a = r.uniform(0, 6.3); L = r.uniform(300, 600); bend = r.normal(0, 0.6)
        for u0 in np.linspace(0, 0.95, 20):
            k = math.sin(math.pi*(u0+0.025))
            stroke([(x+math.cos(a+bend*u)*L*u, y+math.sin(a+bend*u)*L*u) for u in (u0, u0+0.05)], int(150+60*k), max(2, int(9*k)))
    f = np.asarray(im.resize((n, n), Image.LANCZOS), float)/255
    cloud = fbm(n, 3, 5, 23); h = f*0.6+cloud*0.8
    ao = np.clip(0.94+(f-ndimage.gaussian_filter(f, 8, mode='wrap'))*0.9, 0.78, 1.08)
    col = mix(np.array([0.62, 0.58, 0.52]), np.array([0.90, 0.87, 0.81]), np.clip((f-0.4)*1.2+cloud*0.6-0.1, 0, 1))*ao[..., None]
    relief('weave', f-0.8*ndimage.gaussian_filter(f, 20, mode='wrap')+cloud*0.04, 512, 1.4)  # strands stand proud; the matting stays level
    orm('weave', np.clip(ao-0.05, 0.7, 1), 0.78-0.9*np.clip(f-0.4, 0, 0.3)-0.1*cloud)
    save('weave.webp', col, 80); save('weave_n.webp', nmap(ndimage.gaussian_filter(h, 1.2, mode='wrap')*3, 1.2), 78)

# ---------- hull plating
def hull(name, base, seed, grime=0.5, n=1024):
    r = np.random.default_rng(seed)
    H = np.ones((n, n)); tone = np.zeros((n, n)); rgh = np.zeros((n, n)); met = np.zeros((n, n)); acc = np.zeros((n, n))
    def split(x, y, w, h, d=0):
        if (w*h < n*n/14 and r.random() < 0.55) or d > 5 or min(w, h) < 128:
            g = 2; t = r.normal(0, 0.025)
            H[y:y+h, x:x+w] = 0.3; H[y+g:y+h-g, x+g:x+w-g] = 1+r.random()*0.1
            tone[y:y+h, x:x+w] = t; rgh[y:y+h, x:x+w] = 0.42+r.random()*0.18; met[y:y+h, x:x+w] = r.choice([0.15, 0.25, 0.6])
            q = r.random()
            if q < 0.12 and w > 120 and h > 100:
                for yy in range(y+30, min(y+h-30, y+110), 9): H[yy:yy+4, x+30:x+min(w-30, 150)] = 0.5; tone[yy:yy+4, x+30:x+min(w-30, 150)] = -0.25
            elif q < 0.4 and w > 100 and h > 100:
                H[y+16:y+h-16, x+16:x+w-16] += 0.12
            elif q < 0.5: acc[y+g:y+h-g, x+g:x+w-g] = 1
            for cx, cy in ((x+10, y+10), (x+w-11, y+10), (x+10, y+h-11), (x+w-11, y+h-11)):
                H[cy-2:cy+2, cx-2:cx+2] += 0.3
            return
        if w > h*(0.8+0.4*r.random()):
            s = int(w*(0.35+0.3*r.random())); split(x, y, s, h, d+1); split(x+s, y, w-s, h, d+1)
        else:
            s = int(h*(0.35+0.3*r.random())); split(x, y, w, s, d+1); split(x, y+s, w, h-s, d+1)
    split(0, 0, n, n)
    Hs = ndimage.gaussian_filter(H, 1.0, mode='wrap')
    g1 = fbm(n, 4, 6, seed); g2 = fbm(n, 32, 3, seed+1)
    streak = ndimage.gaussian_filter(r.random((n, n)), (40, 1.5), mode='wrap'); streak = (streak-streak.mean())/streak.std()
    edge = np.clip(ndimage.gaussian_filter(H, 8, mode='wrap')-Hs, 0, 1)
    dirt = np.clip(ss(0.5, 0.9, g1)*grime*0.6 + edge*2.0*grime + np.clip(streak-1.2, 0, 2)*0.08*grime, 0, 1)
    col = np.array(base)[None, None]*(1+tone[..., None]*1.5)
    col = mix(col, np.array(base)*np.array([0.78, 0.82, 0.88]), acc*0.8)
    col = col*(0.95+0.1*g2[..., None])
    col = mix(col, np.array([0.16, 0.14, 0.12]), dirt*0.6)
    col = col*(0.55+0.45*ss(0.3, 0.9, Hs))[..., None]
    save(name+'.webp', col, 82)
    save(name+'_n.webp', ndimage.zoom(nmap(Hs*2.5+g2*0.3, 1.5), (0.5, 0.5, 1), order=1), 85)
    orm = np.stack([0.7+0.3*ss(0.3, 1, ndimage.gaussian_filter(H, 3, mode='wrap')), np.clip(rgh+dirt*0.3+(g2-0.5)*0.15, 0, 1), met*(1-dirt)], -1)
    save(name+'_r.webp', ndimage.zoom(orm, (0.25, 0.25, 1), order=1), 85)
    relief(name, ndimage.gaussian_filter(np.minimum(H, 1.0)*0.8+np.maximum(H-1.0, 0)*1.6, 2.0, mode='wrap'), 512, 0.6, mid=None)

# ---------- foliage cards
def leaf(d, x, y, a, L, W, col, S):
    pts = []
    for i in range(13):
        t = i/12; w = W*math.sin(math.pi*t**0.8)
        pts.append((t*L, w))
    pts = pts + [(p, -w) for p, w in reversed(pts)]
    ca, sa = math.cos(a), math.sin(a)
    T = lambda p, w: (x+p*ca-w*sa, y+p*sa+w*ca)
    d.polygon([T(p, w) for p, w in pts], fill=col+(255,))
    dark = tuple(int(c*0.72) for c in col)
    d.polygon([T(p, w) for p, w in pts[:13]] + [T(0, 0)], fill=dark+(255,))
    lite = tuple(min(255, int(c*1.3)+10) for c in col)
    d.line([T(0, 0), T(L*0.95, 0)], fill=lite+(255,), width=max(1, S))

def foliage():
    n = 1024; S = 2; r = np.random.default_rng(5)
    im = Image.new('RGBA', (n*S, n*S), (40, 60, 20, 0)); d = ImageDraw.Draw(im)
    h = n*S//2
    def green(k=1.0, hue=0):
        b = r.uniform(0.6, 1.25)*k
        return (int(min(255, (58+hue*40)*b)), int(min(255, 88*b)), int(min(255, 26*b)))
    # quadrant 0: broadleaf cluster
    # branching sprays radiating from the lower centre
    sprays = []
    for k in range(9):
        a = -math.pi/2 + (k-4)*0.36 + r.normal(0, 0.1); L = h*r.uniform(0.55, 0.85)
        x0, y0 = h/2+r.normal(0, 20), h*0.95
        pts = [(x0+math.cos(a+0.3*math.sin(t*3+k))*L*t, y0+math.sin(a)*L*t) for t in np.linspace(0, 1, 12)]
        d.line(pts, fill=(60, 50, 35, 255), width=5); sprays.append((pts, a))
    for layer in range(3):
        for pts, a in sprays:
            for j in range(2, 12):
                for sgn in (-1, 1):
                    if r.random() < 0.25: continue
                    x, y = pts[j]; x += r.normal(0, 12); y += r.normal(0, 12)
                    leaf(d, x, y, a+sgn*r.uniform(0.4, 1.1), h*r.uniform(0.06, 0.1), h*0.022, green(0.7+0.3*layer+r.random()*0.2, r.random()*0.7), S)
    # quadrant 1: fern frond
    ox, oy = h, 0
    for f in range(1):
        cx = ox+h/2
        d.line([(cx, oy+h-10), (cx, oy+20)], fill=(70, 80, 30, 255), width=8)
        for i in range(34):
            t = i/34; y = oy+h-60-t*(h-110); L = h*0.42*math.sin(math.pi*(0.12+0.88*t))**0.8
            for s in (-1, 1):
                leaf(d, cx, y, (-0.35 if s > 0 else math.pi+0.35), L, h*0.022, green(0.8+0.3*t, 0.3), S)
    # quadrant 2: grass tuft
    ox, oy = 0, h
    for i in range(160):
        x0 = ox+h/2+r.normal(0, h*0.12); L = h*r.uniform(0.4, 0.95); bend = r.normal(0, h*0.18)+(x0-ox-h/2)*0.8
        c = green(r.uniform(0.7, 1.3), r.random())
        pts = [(x0+bend*(t**2), oy+h-4-L*t) for t in np.linspace(0, 1, 8)]
        for j in range(7):
            k = 0.5+0.6*j/7
            d.line([pts[j], pts[j+1]], fill=tuple(int(min(255, q*k)) for q in c)+(255,), width=int(14-11*j/7))
    # quadrant 3: hanging vine / big leaves
    ox, oy = h, h
    for i in range(9):
        a = -math.pi/2 + (i-4)*0.33 + r.normal(0, 0.08)
        L = h*r.uniform(0.5, 0.85)
        x0, y0 = ox+h/2, oy+h-20
        ex, ey = x0+math.cos(a)*L*0.45, y0+math.sin(a)*L*0.45
        d.line([(x0, y0), (ex, ey)], fill=(60, 75, 30, 255), width=8)
        leaf(d, ex, ey, a, L*0.6, h*0.09, green(1.0, 0.2), S)
    im = im.resize((n, n), Image.LANCZOS)
    a = np.asarray(im, float)/255
    # bleed colour into transparent texels
    m = a[..., 3] > 0.3
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    a[..., :3] = a[idx[0], idx[1], :3]
    nz = fbm(n, 16, 4, 21)
    a[..., :3] *= (0.75+0.5*nz[..., None])
    save('foliage.webp', a, 88)
    lum = a[..., :3].mean(-1); lum = lum/np.percentile(lum[m], 98)
    h = ndimage.gaussian_filter(a[..., 3], 3)*0.6+ndimage.gaussian_filter(lum, 1.2)*0.6
    save('foliage_n.webp', ndimage.zoom(nmap(h*6, 1.0), (0.5, 0.5, 1), order=1), 80)
    orm('foliage', 0.75+0.25*np.clip(lum, 0, 1), 0.85-0.3*np.clip(lum, 0, 1))

def misc():
    n = 512
    a, b, c = fbm(n, 4, 6, 1), fbm(n, 8, 5, 2), fbm(n, 16, 4, 3)
    save('noise.webp', np.stack([a, b, c], -1), 90)
    # soft puff
    n = 256; y, x = np.mgrid[0:n, 0:n]/n*2-1; rr = np.sqrt(x*x+y*y)
    puff = np.clip((1-rr)*1.6, 0, 1)**1.5*np.clip(fbm(n, 4, 5, 8)*1.6-0.2, 0, 1)
    puff = np.clip(puff*1.5, 0, 1)
    save('puff.webp', np.stack([np.ones_like(puff)]*3+[puff], -1), 85)
    # chitin-organic membrane for living ships and nests
    n = 512; d1, e1 = worley(n, 8, 4); d2, e2 = worley(n, 24, 5); f = fbm(n, 6, 5, 6)
    fib = strands(n, 9000, 30, 4, angle=0.4, jitter=0.5)
    vein = 1-ss(0, 0.06, e1); vein2 = 1-ss(0, 0.08, e2)
    h = vein*0.5+vein2*0.15+f*0.8+fib*0.4
    col = mix(np.array([0.70, 0.68, 0.64]), np.array([0.88, 0.86, 0.82]), f)
    col = col*(0.92+0.16*fib[..., None])
    col = mix(col, np.array([0.5, 0.46, 0.42]), np.clip(vein*0.35+vein2*0.12, 0, 1))
    relief('membrane', vein*0.8+vein2*0.3+f*0.5+fib*0.3, 256, 1.2)
    orm('membrane', 1-0.2*vein-0.1*vein2, 0.36+0.2*f+0.15*vein, 0.15*(1-vein))
    save('membrane.webp', col, 82); save('membrane_n.webp', nmap(ndimage.gaussian_filter(h, 1.5, mode='wrap')*2, 1.5), 80)

def detail():
    """Surface maps for parts coloured per vertex. Roughness is centred on 0.5 and scaled by each material."""
    n = 256; r = np.random.default_rng(41)
    # brushed, scuffed metal
    brush = ndimage.gaussian_filter(r.random((n, n)), (0.7, 18), mode='wrap'); brush = (brush-brush.mean())/brush.std()
    wear = fbm(n, 4, 5, 42); scuff = ndimage.gaussian_filter(strands(n, 160, 40, 43, angle=0.6, jitter=1.2), 0.8, mode='wrap')
    save('brushed_n.webp', nmap(brush*0.08+scuff*1.2, 1.5), 80)
    orm('brushed', 1.0, 0.5+(wear-0.5)*0.35+brush*0.03+scuff*0.2, 1-0.25*ss(0.6, 0.95, wear))
    # pores and fine creases of living tissue and shell
    d1, e1 = worley(n, 20, 44); f = fbm(n, 5, 5, 45)
    h = ndimage.gaussian_filter(ss(0, 0.25, e1)*0.5+f*0.7, 1.0, mode='wrap')
    save('grain_n.webp', nmap(h*2.5, 1.2), 80)
    relief('grain', h, 256, 0.8)
    orm('grain', 0.85+0.15*ss(0, 0.3, e1), 0.5+(f-0.5)*0.35+0.12*(1-ss(0, 0.2, e1)))

def even(a):
    """Spreads values evenly over 0..1 so thresholds behave."""
    o = np.argsort(a, axis=None); r = np.empty(a.size); r[o] = np.linspace(0, 1, a.size); return r.reshape(a.shape)

def wear():
    """Masks for imperfections and weathering: R broad grime and smudges, G scratches and chips, B runs down a wall."""
    n = 512; r = np.random.default_rng(77)
    broad = even(fbm(n, 4, 6, 71, 0.55))
    im = Image.new('L', (n, n), 0); d = ImageDraw.Draw(im)
    def line(x, y, a, L, v, w=1):
        for ox in (-n, 0, n):
            for oy in (-n, 0, n): d.line([(x+ox, y+oy), (x+ox+math.cos(a)*L, y+oy+math.sin(a)*L)], fill=v, width=w)
    for _ in range(70):  # clusters of scuffs
        x, y = r.random(2)*n; a = r.random()*6.3
        for _ in range(r.integers(2, 9)): line(x+r.normal(0, 10), y+r.normal(0, 10), a+r.normal(0, 0.15), r.uniform(8, 60), int(r.uniform(120, 255)))
    for _ in range(250): line(*r.random(2)*n, r.random()*6.3, r.uniform(3, 25), int(r.uniform(80, 220)))
    scr = np.asarray(im.filter(ImageFilter.GaussianBlur(0.5)), float)/255
    d1, e1 = worley(n, 40, 72)
    chips = ss(0.55, 0.75, fbm(n, 24, 4, 73))*(1-ss(0.1, 0.5, d1))
    fine = np.clip(0.12+0.3*fbm(n, 32, 3, 74)+scr*0.9+chips*0.6, 0, 1)
    col = ndimage.gaussian_filter1d(r.random(n), 2.0, mode='wrap'); col = even(col)
    col2 = even(ndimage.gaussian_filter1d(r.random(n), 7, mode='wrap'))
    along = even(ndimage.gaussian_filter(r.random((n, n)), (40, 3), mode='wrap'))
    runs = np.clip((col[None]*0.5+col2[None]*0.5)*1.3-0.45, 0, 1)*ss(0.2, 0.8, along)
    save('wear.webp', np.dstack([broad, fine, np.clip(runs*1.6, 0, 1)]), 88)

DECALS = ['oil', 'scorch', 'crack', 'grime', 'hazard', 'stencil', 'arrow', 'vent', 'drip', 'rust', 'scuff', 'frost', 'moss', 'leaves', 'puddle', 'silk']

def decals():
    """A 4x4 atlas of decals with colour, coverage, relief and roughness."""
    n = 256; r = np.random.default_rng(5)
    y, x = np.mgrid[0:n, 0:n]/n*2-1; rr = np.sqrt(x*x+y*y); ang = np.arctan2(y, x)
    edge = 1-ss(0.8, 0.98, np.maximum(abs(x), abs(y)))
    C = np.zeros((n*4, n*4, 4)); Hm = np.full((n*4, n*4), 0.5); Rm = np.full((n*4, n*4), 0.8)
    def canvas():
        im = Image.new('L', (n*2, n*2), 0); return im, ImageDraw.Draw(im)
    def arr(im, b=0.6): return np.asarray(im.resize((n, n), Image.LANCZOS).filter(ImageFilter.GaussianBlur(b)), float)/255
    def put(i, col, a, h=0.5, rough=0.8):
        s = np.s_[(i//4)*n:(i//4+1)*n, (i % 4)*n:(i % 4+1)*n]
        C[s] = np.dstack([np.broadcast_to(np.asarray(col, float), (n, n, 3)), np.clip(a, 0, 1)*edge]); Hm[s] = h; Rm[s] = rough
    F = lambda k, b=4, o=5: fbm(n, b, o, 100+k)
    blob = lambda k, rad=0.7, amp=0.5: 1-ss(rad-0.25, rad, rr+(F(k)-0.5)*amp)
    worn = lambda k, t=0.3: ss(t, t+0.15, F(k, 8, 5)*0.7+F(k+50, 32, 2)*0.3)
    # 0 oil stain
    a = blob(0, 0.75, 0.7); ring = ss(0.1, 0.4, a)*(1-ss(0.4, 0.8, a))
    for _ in range(14):
        cx, cy = r.normal(0, 0.45, 2); q = r.uniform(0.02, 0.07); a = np.maximum(a, 1-ss(q*0.6, q, np.hypot(x-cx, y-cy)))
    put(0, mix((0.05, 0.045, 0.04), (0.12, 0.1, 0.09), F(1, 6)), np.clip(a*0.7+ring*0.3, 0, 0.9), 0.5, 0.4)
    # 1 scorch
    rays = 0.5+0.5*np.sin(ang*23+F(2)*6)*np.sin(ang*7+1)
    a = 1-ss(0.25, 0.95, rr+(F(3)-0.5)*0.5-rays*0.25*ss(0.2, 0.6, rr))
    put(1, mix((0.02, 0.02, 0.02), (0.16, 0.1, 0.06), ss(0.3, 0.9, rr)), a*0.95, 0.5+(F(4, 16)-0.5)*0.6*a, 0.95)
    # 2 cracks
    im, d = canvas()
    def crack(px, py, an, L, w):
        for _ in range(int(L)):
            an += r.normal(0, 0.35); nx, ny = px+math.cos(an)*9, py+math.sin(an)*9
            d.line([(px, py), (nx, ny)], fill=255, width=max(1, int(w))); px, py = nx, ny; w *= 0.95
            if w > 3 and r.random() < 0.12: crack(px, py, an+r.choice([-1, 1])*0.8, L*0.5, w*0.7)
    for k in range(6): crack(n, n, k*1.05+r.normal(0, 0.3), 24, 8)
    a = arr(im); halo = ndimage.gaussian_filter(a, 5)
    put(2, (0.06, 0.05, 0.045), np.clip(a+halo*1.2, 0, 0.95), 0.5-a*0.5-halo*0.3, 0.95)
    # 3 grime
    a = blob(5, 0.85, 0.8)*(0.4+0.6*F(6, 10))
    put(3, mix((0.12, 0.1, 0.08), (0.25, 0.2, 0.15), F(7, 12)), a*0.85, 0.5+0.1*F(6, 10), 0.9)
    # 4 hazard stripes
    band = (abs(y) < 0.32).astype(float); st = ((x+y)*4 % 1 < 0.5).astype(float)
    put(4, mix((0.08, 0.08, 0.08), (0.85, 0.62, 0.1), st)*(0.8+0.3*F(8, 8))[..., None], ndimage.gaussian_filter(band, 0.8)*worn(9, 0.22)*0.92, 0.5+band*0.08, 0.55)
    # 5 stencilled bay number
    im, d = canvas()
    def seg(ox, oy, s, code):  # seven-segment stencil
        S = {'a': (0, 0, 1, 0), 'b': (1, 0, 1, 1), 'c': (1, 1, 1, 2), 'd': (0, 2, 1, 2), 'e': (0, 1, 0, 2), 'f': (0, 0, 0, 1), 'g': (0, 1, 1, 1)}
        for ch in code:
            x0, y0, x1, y1 = S[ch]; w = s*0.13; g = s*0.12
            X0, Y0, X1, Y1 = ox+x0*s, oy+y0*s, ox+x1*s, oy+y1*s
            if y0 == y1: d.rectangle([X0+g, Y0-w, X1-g, Y0+w], fill=255)
            else: d.rectangle([X0-w, Y0+g, X0+w, Y1-g], fill=255)
    seg(150, 150, 80, 'abcdef'); seg(280, 150, 80, 'abc')
    d.rectangle([110, 350, 400, 366], fill=255)
    for k in range(9): d.rectangle([110+k*33, 385, 110+k*33+r.integers(8, 26), 400], fill=255)
    a = arr(im)
    put(5, (0.86, 0.84, 0.78), a*worn(10, 0.25)*0.9, 0.5+a*0.08, 0.6)
    # 6 chevrons
    im, d = canvas()
    for k in range(3):
        oy = 120+k*100; d.polygon([(256, oy), (380, oy+90), (380, oy+140), (256, oy+50), (132, oy+140), (132, oy+90)], fill=255)
    a = arr(im); put(6, (0.85, 0.45, 0.12), a*worn(11, 0.25)*0.9, 0.5+a*0.08, 0.6)
    # 7 vent grille
    box = ((abs(x) < 0.8) & (abs(y) < 0.55)).astype(float); inner = ((abs(x) < 0.7) & (abs(y) < 0.45)).astype(float)
    slat = (y*7 % 1); gap = inner*(slat < 0.45)
    h = 0.5+box*0.2-gap*0.6+inner*(1-gap)*slat*0.2
    for sx in (-0.75, 0.75):
        for sy in (-0.5, 0.5): h = h+0.15*(np.hypot(x-sx, y-sy) < 0.03)
    put(7, mix((0.42, 0.43, 0.45), (0.03, 0.03, 0.03), gap)*(0.75+0.4*F(12, 8))[..., None], ndimage.gaussian_filter(box, 0.7), ndimage.gaussian_filter(h, 1), 0.5)
    # 8 drips from a seam
    cols = even(ndimage.gaussian_filter1d(r.random(n), 2.5)); L = 0.3+1.5*cols**2
    t = (y+0.8)/L[None]; a = (1-ss(0.3, 1.0, t))*ss(-0.85, -0.7, y)*ss(0.3, 0.6, cols)[None]*(1-ss(0.5, 0.9, abs(x)))
    a = np.maximum(a, (1-ss(0.0, 0.25, abs(y+0.7)))*(1-ss(0.3, 0.9, abs(x)))*0.7)
    a = ndimage.gaussian_filter(a, 1.2)*(0.6+0.6*F(13, 8))
    put(8, mix((0.2, 0.12, 0.06), (0.1, 0.08, 0.06), F(14, 6)), a*0.8, 0.5, 0.7)
    # 9 rust bloom
    f9 = F(15, 5, 6); a = ss(0.0, 0.25, 0.75-rr+(f9-0.5)*1.3)
    put(9, mix((0.2, 0.11, 0.06), (0.4, 0.24, 0.13), F(16, 16))*(0.7+0.5*F(17, 40, 2))[..., None], a*0.92, 0.5+a*(F(17, 40, 2)-0.3)*0.5, 0.95)
    # 10 scuffs and drag marks
    im, d = canvas()
    for _ in range(60):
        px, py = r.normal(256, 70, 2); an = r.normal(0.2, 0.25); L = r.uniform(40, 200)
        d.line([(px-math.cos(an)*L/2, py-math.sin(an)*L/2), (px+math.cos(an)*L/2, py+math.sin(an)*L/2)], fill=int(r.uniform(90, 255)), width=int(r.integers(1, 6)))
    a = arr(im, 0.8)*(1-ss(0.6, 1, rr)); put(10, (0.1, 0.1, 0.1), a*0.7, 0.5-a*0.2, 0.7)
    # 11 frost
    # feathery crystals growing out from a thin rime
    im, d = canvas(); q = np.random.default_rng(111)
    def fern(px, py, an, L, w, depth):
        for k in range(int(L/6)):
            an += q.normal(0, 0.06); nx, ny = px+math.cos(an)*6, py+math.sin(an)*6
            d.line([(px, py), (nx, ny)], fill=230, width=w); px, py = nx, ny
            if depth and k % 2 == 1:
                for s in (-1, 1): fern(px, py, an+s*1.05, (L-k*6)*0.45, 1, depth-1)
    for k in range(26): fern(256+q.normal(0, 70), 256+q.normal(0, 70), q.uniform(0, 6.3), q.uniform(40, 120), 2, 1)
    cr = arr(im, 0.6); rime = blob(19, 0.75, 0.9)*ss(0.4, 0.85, F(20, 24))
    a = np.clip(cr*0.6+ndimage.gaussian_filter(cr, 5)*0.7+rime*0.4, 0, 1)*(1-ss(0.55, 0.95, rr))
    put(11, mix((0.62, 0.72, 0.82), (0.9, 0.95, 1.0), cr), a*0.8, 0.5+a*0.2, 0.5)
    # 12 moss
    # cushions of moss with gaps between them, so the ground shows through
    f12 = F(21, 5, 6); d12, _ = worley(n, 22, 31); cush = np.clip(1-d12*1.3, 0, 1); cl = F(22, 40, 3)
    a = ss(0.15, 0.55, 0.75-rr+(f12-0.5)*1.3+(cush-0.4)*0.7)
    put(12, mix((0.13, 0.17, 0.05), (0.36, 0.42, 0.13), np.clip(cush*0.8+cl*0.5-0.1, 0, 1)), a*0.85, 0.5+a*(0.15+cush*0.4), 0.95)
    # 13 fallen leaves
    im = Image.new('RGBA', (n*2, n*2), (90, 60, 30, 0)); d = ImageDraw.Draw(im)
    for _ in range(46):
        q, an = abs(r.normal(0, 85)), r.random()*6.3; q = min(q, 190)
        k = r.uniform(0.6, 1.2); c = np.array([(120, 78, 36), (140, 100, 40), (90, 60, 35), (100, 95, 40)][r.integers(4)])*k
        leaf(d, 256+math.cos(an)*q, 256+math.sin(an)*q, r.random()*6.3, r.uniform(30, 60), r.uniform(9, 16), tuple(int(v) for v in c), 2)
    L4 = np.asarray(im.resize((n, n), Image.LANCZOS), float)/255
    put(13, L4[..., :3], L4[..., 3], 0.5+ndimage.gaussian_filter(L4[..., 3], 1.5)*0.4, 0.75)
    # 14 damp patch / puddle
    a = blob(23, 0.8, 0.8); core = ss(0.6, 0.9, a)
    put(14, mix((0.12, 0.09, 0.06), (0.05, 0.05, 0.05), core), np.clip(a*0.6+core*0.3, 0, 0.9), 0.5, 0.7-0.35*core)
    # 15 silk matting
    # loose strands lying across one another, with a little fluff where they gather
    im, d = canvas(); q = np.random.default_rng(115); t = np.linspace(0, 1, 14)[:, None]
    for _ in range(150):
        c = 256+q.normal(0, 75, 2); an = q.uniform(0, 6.3); L = q.uniform(60, 170); u = np.array([math.cos(an), math.sin(an)])
        p0, p1 = c-u*L, c+u*L; mid = c+np.array([-u[1], u[0]])*q.normal(0, 40)
        pts = (1-t)**2*p0+2*t*(1-t)*mid+t**2*p1
        d.line([tuple(v) for v in pts], fill=int(q.uniform(70, 230)), width=int(q.choice([1, 2, 2, 3])))
    s = arr(im, 0.5)
    a = np.clip(s*1.2+ndimage.gaussian_filter(s, 6)*0.6*F(24, 12), 0, 1)*(1-ss(0.35, 0.95, rr+(F(24)-0.5)*0.5))
    put(15, (0.8, 0.77, 0.7), a*0.8, 0.5+a*0.2, 0.75)
    save('decals.webp', C, 85)
    nm = nmap(ndimage.gaussian_filter(Hm, 0.8)*6, 1.0)
    save('decals_n.webp', ndimage.zoom(nm, (0.5, 0.5, 1), order=1), 85)
    save('decals_r.webp', ndimage.zoom(np.dstack([np.ones_like(Rm), Rm, np.zeros_like(Rm)]), (0.25, 0.25, 1), order=1), 85)

if __name__ == '__main__':
    which = sys.argv[2:] or ['creatures', 'silk', 'weave', 'hull', 'foliage', 'misc', 'detail', 'wear', 'decals']
    if 'wear' in which: wear()
    if 'decals' in which: decals()
    if 'detail' in which: detail()
    if 'creatures' in which: creatures()
    if 'silk' in which: silk()
    if 'weave' in which: weave()
    if 'hull' in which:
        hull('hull', (0.66, 0.66, 0.65), 3, 0.6); hull('hullw', (0.86, 0.87, 0.88), 9, 0.15)
    if 'foliage' in which: foliage()
    if 'misc' in which: misc()
