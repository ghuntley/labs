# Photographic faces for the adult leads. A flat frontal view of each head is repainted as an
# evenly lit photograph (kept outside the repository, in $NM_FACES), aligned back onto the view
# and projected into the head's texture.
import os, sys, math
import numpy as np, cv2, numba as nb
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fig import *

FACES = os.environ.get('NM_FACES', f'{SRC}/faces')
VIEW, SPAN, DROP = 1024, .30, .025   # pixels, metres across, centre below the eyes

@nb.njit(cache=True)
def zbuf(X, Z, F, W, H):
    tid = np.full((H, W), -1, np.int32); bary = np.zeros((H, W, 3), np.float32); zb = np.full((H, W), -1e9, np.float32)
    for t in range(F.shape[0]):
        i, j, k = F[t, 0], F[t, 1], F[t, 2]
        ax, ay, bx, by, cx, cy = X[i, 0], X[i, 1], X[j, 0], X[j, 1], X[k, 0], X[k, 1]
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-12: continue
        x0 = max(0, int(min(ax, bx, cx))); x1 = min(W - 1, int(max(ax, bx, cx)) + 1)
        y0 = max(0, int(min(ay, by, cy))); y1 = min(H - 1, int(max(ay, by, cy)) + 1)
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                px, py = x + .5, y + .5
                w0 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den
                w1 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den
                w2 = 1 - w0 - w1
                if w0 < 0 or w1 < 0 or w2 < 0: continue
                z = w0 * Z[i] + w1 * Z[j] + w2 * Z[k]
                if z > zb[y, x]:
                    zb[y, x] = z; tid[y, x] = t; bary[y, x, 0] = w0; bary[y, x, 1] = w1; bary[y, x, 2] = w2
    return tid, bary, zb

def proj(f, P):
    k = f.fk; s = VIEW / (SPAN * k)
    return np.stack([P[..., 0] * s + VIEW / 2, -(P[..., 1] - f.eye[1] + DROP * k) * s + VIEW / 2], -1)

def sample(img_, xy):
    sh = xy.shape[:-1]; q = np.asarray(xy, np.float32).reshape(-1, 1, 2) - .5
    n = len(q); w = 1024; h = (n + w - 1) // w; pad = np.zeros((h * w, 2), np.float32); pad[:n] = q[:, 0]
    o = cv2.remap(np.asarray(img_, np.float32), pad.reshape(h, w, 2), None, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return o.reshape((h * w,) + o.shape[2:])[:n].reshape(sh + o.shape[2:])

def uvxy(UV, S): return np.stack([UV[..., 0] * S, (1 - UV[..., 1]) * S], -1)

def view(f, tex=None):
    m = f.head; tex = f.himg0 if tex is None else tex
    F = m.F[~f.t_mouth]
    tid, bary, zb = zbuf(proj(f, m.P).astype(np.float64), m.P[:, 2].astype(np.float64), F, VIEW, VIEW)
    on = tid >= 0; tri = F[tid[on]]; w = bary[on][:, :, None]
    out = np.full((VIEW, VIEW, 3), .5, np.float32)
    out[on] = sample(tex, uvxy((m.UV[tri] * w).sum(1), tex.shape[0]))
    N = np.zeros((VIEW, VIEW, 3), np.float32); N[on] = (m.N[tri] * w).sum(1)
    return out, on, zb, N

def align(ref, gen):
    """Warp `gen` onto `ref` with smoothed dense flow."""
    def g(a):
        a = (np.clip(lum(a), 0, 1) * 255).astype(np.uint8); a = cv2.createCLAHE(3.0, (8, 8)).apply(a); return cv2.GaussianBlur(a, (0, 0), 3)
    A, Bm = g(ref), g(gen)
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); dis.setFinestScale(2)
    fl = dis.calc(A, Bm, None)
    fl = np.clip(fl, -40, 40); fl = cv2.GaussianBlur(fl, (0, 0), 14)
    yy, xx = np.mgrid[0:VIEW, 0:VIEW].astype(np.float32)
    return cv2.remap(gen, xx + fl[..., 0], yy + fl[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), fl

def load_face(name):
    for e in ('jpg', 'png', 'webp'):
        p = f'{FACES}/{name}.{e}'
        if os.path.exists(p): return rs(np.asarray(Image.open(p).convert('RGB'), np.float32) / 255, VIEW)
    return None

def ref_view(f):
    v, on, zb, N = view(f)
    return v * (.82 + .25 * np.clip(N[..., 2:], 0, 1) * on[..., None] + .18 * ~on[..., None]), v, on, zb, N

def lowpass(a, w, s):
    o = blur(a * w[..., None], s).reshape(a.shape) / (blur(w, s)[..., None] + 1e-4)
    return o if o.ndim == 3 else o[..., None]

def prepare(f, name, flat=.5, amt=1.0, eyes=1.0):
    """Align the photograph and take the broad shading out of it. Returns the image in view space and its weight."""
    gen = load_face(name)
    if gen is None: print('no photograph for', name); return None
    ref, v, on, zb, N = ref_view(f)
    g, fl = align(ref, gen)
    m = f.head; F = m.F[~f.t_mouth]
    tid, bary, _ = zbuf(proj(f, m.P).astype(np.float64), m.P[:, 2].astype(np.float64), F, VIEW, VIEW)
    tri = F[tid[on]]; w = bary[on][:, :, None]; uv = uvxy((m.UV[tri] * w).sum(1), f.S)
    def chan(a):
        o = np.zeros((VIEW, VIEW), np.float32); o[on] = sample(a, uv); return o
    skin, eye = chan(f.hskin), chan(f.h_eye)
    yy, xx = np.mgrid[0:VIEW, 0:VIEW].astype(np.float32); s = VIEW / SPAN
    X = (xx - VIEW / 2) / s; Y = -(yy - VIEW / 2) / s - DROP
    # the face proper: fade toward the silhouette, the hairline and the neck
    edge = ndimage.distance_transform_edt(on) / s
    face = ((X / .075) ** 2 + ((Y + .03) / .105) ** 2)
    wt = ss(.004, .016, edge) * (1 - ss(.75, 1.15, face)) * ss(.25, .6, blur(N[..., 2], 6)) * (1 - ss(.3, .7, blur(1 - skin - eye, 5)))
    wt = np.maximum(wt, ss(-.2, -.15, Y) * ss(.5, .8, blur(N[..., 2], 6)) * ss(.006, .02, edge) * (1 - ss(.05, .07, np.abs(X))) * .8 * (Y < -.1))
    ex = f.eye[0] / f.fk
    hole = ndimage.binary_dilation(eye > .3, iterations=3).astype(np.float32)
    # ease the broad light out of the photograph
    core = ((wt > .5) & (hole < .5)).astype(np.float32)
    L = lum(g) + 1e-3; broad = lowpass(L[..., None], core, 70)[..., 0]
    mean = np.median(L[core > .5])
    g = np.clip(g * (np.clip(mean / (broad + 1e-3), .7, 1.4) ** flat)[..., None], 0, 1)
    # carry lid colour over the eyeballs so that closing lids show skin
    ring_ = ndimage.binary_dilation(eye > .3, iterations=14) & ~ndimage.binary_dilation(eye > .3, iterations=4)
    fill = lmap.pushpull(g, (ring_ | ((wt > .3) & ~ndimage.binary_dilation(eye > .3, iterations=4))).astype(np.float32))
    g = mix(g, blur(fill, 3), blur(hole, 2))
    wt = np.maximum(wt, blur(ndimage.binary_dilation(eye > .3, iterations=8).astype(np.float32), 3)) * amt
    # iris colour, read from the photograph
    ir = []
    for sg in (1, -1):
        d = np.hypot(X - sg * ex, Y)
        sel = (d > .003) & (d < .0052) & (eye > .5)
        if sel.sum() > 5: ir.append(np.median(gen[sel], 0))
    return dict(g=g.astype(np.float32), wt=wt.astype(np.float32), zb=zb, v=v, iris=np.mean(ir, 0) if ir else None, flow=float(np.abs(fl[core > .5]).mean()))

def project(f, ph, hp, hN, ok):
    """Sample the prepared photograph for texels at `hp`. Returns colour and weight."""
    xy = proj(f, hp); z = sample(ph['zb'], xy)
    vis = ss(-.012, -.004, hp[..., 2] - z)
    facing = ss(.15, .45, hN[..., 2] / (np.linalg.norm(hN, axis=-1) + 1e-6))
    # nostrils, the sides of the nose and the line of the lips take the projection whatever way they face
    core = (1 - ss(.03, .045, np.abs(hp[..., 0]) / f.fk)) * ss(-.01, .01, (hp[..., 2] - f.eye[2]) / f.fk)
    w = sample(ph['wt'], xy) * np.maximum(vis * facing, core) * ok
    return sample(ph['g'], xy), w.astype(np.float32)

def apply(f, name, flat=.5, amt=1.0, bump=1.0, match=1.0):
    """Lay the photograph over the head's texture and carry its tone over the rest of the skin."""
    ph = prepare(f, name, flat, amt)
    if ph is None: return False
    f.match(); S = f.S
    ok = ((~f.h_inner) & (f.h_extra < .5)).astype(np.float32)
    c, w = project(f, ph, f.hp, f.hN, ok)
    # eyelids that travel far when blinking keep their own painted skin, retinted
    m = f.head; bl = np.linalg.norm(m.S[:, SHAPE_NAMES.index('blink')], axis=1)
    (lid,), _ = raster(m, S, bl)
    lid = blur(ss(.0015, .005, lid / f.fk), S / 400)
    w = blur(w, S / 500)
    sel = (w > .8) & (f.h_lips < .2) & f.hcov & (f.fy < -.02) & (f.fy > -.05)
    if sel.sum() < 50: sel = (w > .6) & f.hcov
    old = np.median(f.himg[sel], 0); new = np.median(c[sel], 0)
    gain = (new ** 2.2) / (old ** 2.2 + 1e-4); gain = 1 + (gain - 1) * match
    tone = lambda a: np.clip((a ** 2.2) * gain, 0, 1) ** (1 / 2.2)
    base = mix(f.himg, tone(f.himg), f.hskin)
    f.bimg = mix(f.bimg, tone(f.bimg), f.bskin)
    f.skin = f.bskinref = tone(old).astype(np.float32)
    q = S / 1024
    near = (f.blob(f.eye[0] / f.fk, 0, .03, .02) > .3) & (w > .5) & (lid < .1)
    if near.sum() > 30:
        # lids: the source's own lid, brought to the tone of the skin around the eye and shaded by what was painted there
        g2 = np.clip((np.median(c[near], 0) / (np.median(base[near], 0) + 1e-3)), .6, 1.5)
        shade = np.clip(lum(blur(c, 6 * q)) / (lum(np.median(c[near], 0)) + 1e-3), .7, 1.1)
        c = mix(c, np.clip(base * g2 * 1.08 * shade[..., None] ** .5, 0, 1), lid)
        w = np.maximum(w, lid * ok * (f.fz > -.02))
    f.himg = mix(base, c, w).astype(np.float32)
    f.lid = lid
    # relief from the photograph's own creases and pores
    L = lum(c); h = (L - blur(L, 5 * q)) * 1.0 + (blur(L, 1.2 * q) - blur(L, 10 * q)) * .6
    h = .12 * np.tanh(h / (lum(new) + .1) / .12)
    w = w * (1 - lid)
    mag = np.linalg.norm(f.hn, axis=-1, keepdims=True); f.hn = f.hn * np.minimum(1, .35 / (mag + 1e-6))
    f.hn = (f.hn * (1 - .35 * w[..., None]) + h2n(h, 3.2 * q * bump) * w[..., None]).astype(np.float32)
    f.photo = dict(ph=ph, w=w, bump=bump, ref=f.himg.copy(), mean=float(lum(new)))
    if ph['iris'] is not None: f.iris_col = ph['iris']
    return True

if __name__ == '__main__':
    # photo.py <outdir> name...   writes the frontal views to repaint
    import roster
    os.makedirs(sys.argv[1], exist_ok=True)
    for n in sys.argv[2:]:
        r = roster.R[n]; f = Fig(r['body'], r['head'], 1024, True, 1)
        img(ref_view(f)[0]).save(f'{sys.argv[1]}/{n}.png')
