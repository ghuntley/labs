"""Quick textured previews of baked crowd parts."""
from bake import *


def shot(meshes, C, M, eye, at, fov=30, W=400, H=400, dyes=None):
    dyes = dyes or {1: '#d4a084', 2: '#4a2e1c', 3: '#8a2a3a', 4: '#d8ccb0', 5: '#4a4a58'}
    pal = np.array([[1, 1, 1]] + [lin(dyes[i]) for i in range(1, 6)])
    m = merge(meshes); MVP = look_at(eye, at, fov, W / H)
    Q = np.hstack([m.v, np.ones((len(m.v), 1))]) @ MVP.T
    S = np.stack([(Q[:, 0] / Q[:, 3] * 0.5 + 0.5), (0.5 - Q[:, 1] / Q[:, 3] * 0.5)], 1); z = Q[:, 3]
    zb = np.full((H, W), 1e9); img = np.full((H, W, 3), 0.25)
    L = norm(A(-0.5, 0.7, 0.8))
    Cl = lin(C)
    P2 = S * [W, H]
    for f in m.f:
        a, b, c = P2[f]
        x0, x1 = int(max(0, np.floor(min(a[0], b[0], c[0])))), int(min(W - 1, np.ceil(max(a[0], b[0], c[0]))))
        y0, y1 = int(max(0, np.floor(min(a[1], b[1], c[1])))), int(min(H - 1, np.ceil(max(a[1], b[1], c[1]))))
        if x1 < x0 or y1 < y0: continue
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        w0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den; w1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den; w2 = 1 - w0 - w1
        ins = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
        if not ins.any(): continue
        ww = np.stack([w0[ins], w1[ins], w2[ins]], 1); zz = ww @ z[f]
        yy, xx = Y[ins].astype(int), X[ins].astype(int); ok = zz < zb[yy, xx]
        if not ok.any(): continue
        ww, yy, xx = ww[ok], yy[ok], xx[ok]; zb[yy, xx] = zz[ok]
        uv = ww @ m.a['st'][f]; n = norm(ww @ m.n[f])
        col = sample(Cl, uv); mk = sample(M, uv); pr = m.a['slots'][f[0]].astype(int)
        if not pr[2]: mk[:, 2] = 0
        col = col * np.clip(1 - mk.sum(1, keepdims=True), 0, 1) + col * 2 * (mk @ pal[pr])
        img[yy, xx] = srgb(col * (0.35 + 0.9 * np.clip(n @ L, 0, 1))[:, None])
    return Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))


def strip(ims, path):
    o = Image.new('RGB', (sum(i.width for i in ims), max(i.height for i in ims))); x = 0
    for i in ims: o.paste(i, (x, 0)); x += i.width
    o.save(path, quality=90)
