# Dresses the extracted Rocketbox avatars as the cast and packs them.
# Adapted from tests/neuromancer/art/cast_build.py.
# python3 cast_build.py <rocketbox dir> <extracted dir> [names...]   (MESH_ONLY=1 keeps the textures)
import sys, os, glob, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
from pack import Pack, ROOT

BONES = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head', 'clavL', 'uaL', 'faL', 'handL', 'fingL', 'fing2L', 'clavR', 'uaR', 'faR', 'handR', 'fingR', 'fing2R', 'thL', 'shL', 'ftL', 'toeL', 'thR', 'shR', 'ftR', 'toeR']
# regions: 0 skin/head, 1 top, 2 legs, 3 shoes, 4 hands, 5 forearms
def region(b):
    n = BONES[b]
    if n.startswith(('th', 'sh')): return 2
    if n.startswith(('ft', 'toe')): return 3
    if n.startswith(('hand', 'fing')): return 4
    if n.startswith('fa'): return 5
    return 1

def hexc(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])

# top, legs, shoes: (colour, contrast). skin: tint. hair: colour. bulk: torso widening.
CAST = {
    'greg': dict(src='Male_Adult_06', hero=1, top=('#8a5a2e', 0.9), legs=('#3e4e68', 1.0), shoes=('#4a3222', 1), slim=0.93, rough=0.85, hem=1),
    'greg2': dict(src='Male_Adult_06', hero=1, mesh='greg', top=('#6f8a9a', 0.8), legs=('#4a4038', 1.0), shoes=('#2a201a', 1), slim=0.93, rough=0.8, hem=1),
    'linda1': dict(src='Female_Adult_15', hero=1, top=('#b5652c', 0.9), rough=0.85),
    'linda': dict(src='Female_Adult_15', hero=1, mesh='linda1', top=('#5f7a4a', 0.9), rough=0.85),
    'linda3': dict(src='Female_Adult_15', hero=1, mesh='linda1', top=('#d8b04a', 0.7), rough=0.8),
    'linda4': dict(src='Female_Adult_15', hero=1, mesh='linda1', top=('#4a4a50', 0.9), rough=0.9),
    'mike': dict(src='Male_Adult_02', hero=1, top=('#7a6a3a', 1.0), legs=('#4a4036', 1), rough=0.9),
    'burke': dict(src='Business_Male_03', hero=1, top=('#3a3c40', 1.1), legs=('#3a3c40', 1.1), rough=0.65),
    'hundley': dict(src='Male_Adult_03', hero=1, top=('#6e5a44', 1.1), legs=('#4a4038', 1), bulk=1.14, belly=0.07, rough=0.9, hem=1),
    'matlack': dict(src='Business_Male_07', hero=1, legs=('#5a4632', 1), bulk=1.12, belly=0.06, rough=0.75),
    'connors': dict(src='Male_Adult_11', hero=1, top=('#8c8470', 0.8), legs=('#3a3a40', 1), bulk=1.22, arms=1.35, rough=0.8, bare=1),
    'chaim': dict(src='Male_Adult_05', hero=1, top=('#7a7060', 0.9), legs=('#3a3632', 1), rough=0.8),
    'rosen': dict(src='Business_Male_06', hero=1, legs=('#3c4048', 1), hair='#6a645e', rough=0.8),
    'mac': dict(src='Business_Male_02', hero=1, top=('#3c4a66', 1.0), legs=('#3c4a66', 1.0), hair='#7a7670', rough=0.7),
    'williams': dict(src='Business_Male_01', hero=1, top=('#4c5238', 1.0), legs=('#4c5238', 1.0), rough=0.75),
    'simpson': dict(src='Business_Male_04', hero=1, top=('#34425e', 1.0), legs=('#34425e', 1.0), rough=0.7),
    'virdell': dict(src='Pilot_Male_02', hero=1, rough=0.6),
    'belford': dict(src='Male_Adult_14', top=('#55593e', 0.9), legs=('#55593e', 0.9), hair='#8a8680', rough=0.8),
    'melton': dict(src='Male_Adult_07', top=('#3e4430', 0.8), legs=('#3e4430', 0.8), rough=0.8),
    'billy': dict(src='Male_Adult_08', top=('#a8b8c8', 0.7), legs=('#4a4438', 1), rough=0.8, bare=1),
    'joe': dict(src='Male_Adult_13', legs=('#4a4036', 1), slim=0.95, rough=0.85),
    'rich': dict(src='Male_Adult_16', top=('#c8b48a', 0.5), legs=('#5a4a3a', 1), rough=0.85, bare=1, hem=1),
    'weston': dict(src='Male_Adult_20', top=('#5a5e66', 0.9), legs=('#2e3036', 1), rough=0.8),
    'moe': dict(src='Male_Adult_12', top=('#6a5a48', 0.8), legs=('#3a3a40', 1), rough=0.8),
    'jacklin': dict(src='Business_Male_05', top=('#5a5048', 1.0), legs=('#5a5048', 1.0), rough=0.7),
    'baker': dict(src='Business_Female_02', rough=0.85),
    'tech': dict(src='Medical_Male_01', rough=0.8),
    'moore': dict(src='Medical_Male_03', rough=0.8),
    'guard': dict(src='Security_Male_01', rough=0.7),
    'soldier': dict(src='Military_Male_05', cap='#4a5036', top=('#4a5036', 0.5), legs=('#4a5036', 0.5), shoes=('#1e1c18', 0.8), rough=0.85),
    'officer': dict(src='Military_Male_02', cap='#565a3c', top=('#565a3c', 0.5), legs=('#565a3c', 0.5), shoes=('#1e1c18', 0.8), rough=0.85),
    'civ0': dict(src='Female_Adult_14', top=('#8a6a4a', 0.9), rough=0.85),
    'civ1': dict(src='Male_Adult_10', top=('#5a6a4a', 0.8), legs=('#3a4050', 1), rough=0.85),
}

def tex(src, name, kind, ch='color'):
    f = glob.glob(f'{src}/{name}/*_{kind}_{ch}.tga') or glob.glob(f'{src}/{name}/*_{kind}_{ch}_*.tga')
    return Image.open(f[0]) if f else None

def raster(P, tris, uv, reg, S):
    """Per-texel position and region of the body texture."""
    im = Image.new('L', (S, S), 0); d = ImageDraw.Draw(im)
    pos = np.zeros((S, S, 3), np.float32)
    # coarse position by flat fill per triangle (in three 8-bit channels, enough for masks)
    pim = Image.new('RGB', (S, S)); pd = ImageDraw.Draw(pim)
    for t, u, r in zip(tris, uv, reg):
        pts = [(a * S, (1 - b) * S) for a, b in u]
        c = P[t].mean(0)
        d.polygon(pts, fill=int(r))
        pd.polygon(pts, fill=(int(np.clip(c[0] / 2 + .5, 0, 1) * 255), int(np.clip(c[1] / 2, 0, 1) * 255), int(np.clip(c[2] / 1 + .5, 0, 1) * 255)))
    m = np.asarray(im); q = np.asarray(pim).astype(np.float32) / 255
    idx = ndimage.distance_transform_edt(m == 0, return_distances=False, return_indices=True)
    m = m[idx[0], idx[1]]; q = q[idx[0], idx[1]]
    pos[..., 0] = (q[..., 0] - .5) * 2; pos[..., 1] = q[..., 1] * 2; pos[..., 2] = q[..., 2] - .5
    return m, pos

def lum(a): return a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11

def skinmask(a, ref):
    # chroma distance to the face colour
    s = a.sum(-1, keepdims=True) + 1e-3; c = a / s; r = ref / ref.sum()
    d = np.sqrt(((c[..., :2] - r[:2]) ** 2).sum(-1))
    l = lum(a); lr = lum(ref)
    m = np.clip(1 - (d - 0.025) / 0.03, 0, 1) * np.clip((l / lr - 0.45) / 0.2, 0, 1) * np.clip((1.6 - l / lr) / 0.3, 0, 1)
    return ndimage.gaussian_filter(m, 1.2)

def dye(a, mask, col, k):
    l = lum(a); w = mask > 0.5
    if w.sum() < 10: return a
    mean = max(np.median(l[w]), 0.04)
    rel = np.clip(l / mean, 0.2, 3.0)
    rel = np.clip(1 + (rel - 1) * k, 0.15, 2.2)
    c = hexc(col)
    # keep some absolute detail on very dark dyes
    out = c * rel[..., None] + np.clip(rel - 1, 0, 2)[..., None] * 0.04
    return a * (1 - mask[..., None]) + np.clip(out, 0, 1) * mask[..., None]

def build(key, C, SRC, EX):
    D = np.load(f'{EX}/{C["src"]}.npz')
    P, N, W, J, tris, uv, tm = (D[k].copy() for k in ('P', 'N', 'W', 'J', 'tris', 'uv', 'tm'))
    mats = list(D['mats']); eye = D['eye']
    S = 1024 if C.get('hero') else 512
    keep = np.array([mats[m] in ('body', 'head', 'opacity') for m in tm])
    tris, uv, tm = tris[keep], uv[keep], tm[keep]
    kind = np.array([{'body': 0, 'head': 1, 'opacity': 2}[mats[m]] for m in tm])
    dom = W.argmax(1); vreg = np.array([region(b) for b in dom])
    # hips cloth below the belt reads as legs
    vreg[(dom == 0) & (P[:, 1] < J[0, 1] + 0.02)] = 2

    # shaping
    torso = W[:, [0, 1, 2, 3, 6, 12]].sum(1) + 0.5 * W[:, [18, 22]].sum(1) * (P[:, 1] > J[0, 1] - 0.2)
    sc = C.get('bulk', C.get('slim', 1.0))
    Q = P.copy()
    if sc != 1:
        f = 1 + (sc - 1) * np.clip(torso, 0, 1)
        Q[:, 0] *= f; Q[:, 2] = J[2, 2] + (P[:, 2] - J[2, 2]) * f
        armw = W[:, 7:18].sum(1) - W[:, 12]
        Q[:, 0] += np.sign(P[:, 0]) * np.clip(armw, 0, 1) * J[7, 0] * (sc - 1)
        J[7:12, 0] += J[7, 0] * (sc - 1); J[13:18, 0] += J[13, 0] * (sc - 1)
    if 'belly' in C:
        g = np.exp(-((P[:, 1] - (J[1, 1] + 0.05)) / 0.16) ** 2) * np.clip(P[:, 2] / 0.1, 0, 1) * np.clip(torso, 0, 1)
        Q[:, 2] += g * C['belly']
    if 'arms' in C:
        for s, o in ((1, 7), (-1, 13)):
            w = W[:, o:o + 2].sum(1)[:, None]
            c = np.array([0, J[o, 1], J[o, 2]])
            off = (P - c) * np.array([0, 1, 1])
            Q += off * (C['arms'] - 1) * w
    P0 = P; P = Q

    out = f'{ROOT}/cast/{key}'
    HS = 512 if C.get('hero') else 256
    H = S + HS
    if not os.environ.get('MESH_ONLY'): textures(C, SRC, out, P0, J, tris, uv, kind, vreg, S, HS, H)
    if 'mesh' in C: print(key, 'texture only'); return
    geometry(D, out, P, N, W, J, tris, uv, kind, vreg, eye, S, HS, H)

def textures(C, SRC, out, P0, J, tris, uv, kind, vreg, S, HS, H):
    body = np.asarray(tex(SRC, C['src'], 'body').convert('RGB').resize((S, S), Image.LANCZOS), np.float32) / 255
    head = np.asarray(tex(SRC, C['src'], 'head').convert('RGB').resize((HS, HS), Image.LANCZOS), np.float32) / 255
    ref = np.median(head[int(HS * .36):int(HS * .44), int(HS * .40):int(HS * .46)].reshape(-1, 3), 0)
    bt = kind == 0
    reg, pos = raster(P0, tris[bt], uv[bt], vreg[tris[bt][:, 0]], S)
    sk = skinmask(body, ref)
    sk = np.where(reg == 4, np.maximum(sk, 0.85), sk)
    sk = np.where(reg == 3, 0, sk)
    if 'cover' in C: sk = (reg != 3).astype(np.float32)
    elif not C.get('bare'): sk = np.where(reg == 4, sk, 0)
    else: sk = np.where((reg == 1) & (np.abs(pos[..., 0]) < J[7, 0] + 0.05) | (reg == 2) & (pos[..., 1] > J[19, 1] + 0.12), 0, sk)
    cloth = 1 - sk
    soft = lambda m: ndimage.gaussian_filter(m.astype(np.float32), 1.0)
    rough = np.full((S, S), C.get('rough', 0.7), np.float32)
    if C.get('warm'):
        # a warm-coloured top over cool denim: follow the garment's own edge rather than the bones
        warm = ndimage.gaussian_filter(body[..., 0] - body[..., 2], 1.5) > 0.02
        near = (reg == 1) | (reg == 2)
        reg = np.where(near, np.where(warm, 1, 2), reg)
    if C.get('hem'):
        # Near the waist, follow the garment's own edge: give each texel to whichever garment it resembles.
        f = ndimage.gaussian_filter(body, (S / 400, S / 400, 0))
        f = np.dstack([f, (f[..., 0] - f[..., 2]) * 3, (f[..., 1] - f[..., 2]) * 3])
        y = pos[..., 1]; hip = J[0, 1]; trunk = np.abs(pos[..., 0]) < J[7, 0] + 0.06
        up = (reg == 1) & trunk & (y > hip + 0.2) & (y < hip + 0.4); lo = (reg == 2) & (y < hip - 0.2) & (y > hip - 0.45)
        band = ((reg == 1) | (reg == 2)) & trunk & (y > hip - 0.2) & (y < hip + 0.2)
        def like(m):
            q = f[m][::7]; c = np.percentile(q, [15, 50, 85], axis=0)
            return np.min([np.sqrt(((f - k) ** 2).sum(-1)) for k in c], 0)
        d = ndimage.gaussian_filter(like(lo) - like(up), S / 300)
        reg = np.where(band, np.where(d > 0, 1, 2), reg)
    if C.get('sleeves'):
        # bare forearms under rolled sleeves take the cloth colour, down to the wrist
        ax = np.abs(pos[..., 0]); along = (ax - J[8, 0]) / (J[9, 0] - J[8, 0])
        arm = ((reg == 5) | (reg == 4) | ((reg == 1) & (ax > J[7, 0] + 0.1)))
        raw = (skinmask(body, ref) > 0.3) | (reg == 4)
        raw = ndimage.binary_closing(ndimage.binary_opening(raw & arm, iterations=2), iterations=6)
        lab, n = ndimage.label(raw); bare = np.zeros_like(raw)
        for i in range(1, n + 1):
            isl = lab == i
            if isl.sum() < S * S / 400: continue
            # the atlas lays each forearm out upright above its hand: cut a level cuff
            rows = np.where(isl.any(1))[0]
            cuff = next((y for y in rows if np.median(along[y][isl[y]]) > 0.95), None)
            if cuff is None: continue
            xs = np.where(isl[cuff - 10:cuff].any(0))[0]; cuff += S // 80
            bare[rows[0] - 8:cuff, max(0, xs[0] - 24):xs[-1] + 24] = True
        sm = ndimage.gaussian_filter(bare.astype(np.float32), 1.5)
        top = ((reg == 1) | (reg == 5)) & ~bare & ~((reg == 5) & (along > 0.9))
        body = dye(dye(body, soft(top), *C['top']), sm, C['top'][0], 0.6)
        sk = sk * (1 - sm)
    elif C.get('top'): body = dye(body, soft((reg == 1) | (reg == 5)) * cloth, *C['top'])
    if C.get('legs'):
        body = dye(body, soft(reg == 2) * cloth, *C['legs'])
        rough = np.where(reg == 2, C.get('roughl', C.get('rough', .7)), rough)
    if C.get('cover'):
        cm = soft(((reg == 2) & (pos[..., 1] > 0.1)) | ((reg == 1) & (pos[..., 1] < J[0, 1] + 0.1) & (np.abs(pos[..., 0]) < 0.3)))
        body = dye(body, cm, *C['cover']); sk = sk * (1 - cm); rough = np.where(cm > .5, .85, rough)
    if C.get('shoes'): body = dye(body, soft(reg == 3), *C['shoes']); rough = np.where(reg == 3, .5, rough)
    rough = rough * (1 - sk) + 0.5 * sk
    op = tex(SRC, C['src'], 'opacity')
    op = np.asarray(op.convert('RGBA').resize((HS, HS), Image.LANCZOS), np.float32) / 255 if op and (kind == 2).any() else None
    hsk = skinmask(head, ref)
    yy, xx = np.mgrid[0:HS, 0:HS] / HS
    face = ((xx - .5) / .2) ** 2 + ((yy - .38) / .22) ** 2 < 1
    hsk = np.where(face | (yy > .8) & (xx < .4), 1, hsk)
    if 'tan' in C:
        col, k = C['tan']; c = hexc(col); c = c / lum(c) * lum(ref) * (0.85 if lum(c) < .55 else 1.05)
        tint = lambda a: np.clip(a * (1 - k) + (lum(a) / lum(ref))[..., None] * c * k, 0, 1)
        body = body * (1 - sk[..., None]) + tint(body) * sk[..., None]
        eyebox = (yy > .8) & (xx < .4)
        hm = (hsk * ~eyebox)[..., None]; head = head * (1 - hm) + tint(head) * hm
    if 'cap' in C:  # a patterned cap takes one plain colour
        cm = soft(((1 - skinmask(head, ref)) * (yy < .3) * ~((yy > .8) & (xx < .4))).clip(0, 1))
        head = dye(head, cm, C['cap'], .5)
    if 'hair' in C:
        hm = soft((1 - hsk) * ~face * (yy < .99))
        head = dye(head, hm, C['hair'], 1.0)
        if op is not None: op[..., :3] = dye(op[..., :3], (op[..., 3] > .1).astype(np.float32), C['hair'], 1.0)

    def dat(kindn, size, r):
        n = tex(SRC, C['src'], kindn, 'normal')
        n = np.asarray(n.convert('RGB').resize((size, size), Image.LANCZOS), np.float32) / 255 if n else np.dstack([np.full((size, size), .5)] * 2)
        s = tex(SRC, C['src'], kindn, 'specular')
        s = np.asarray(s.convert('L').resize((size, size), Image.LANCZOS), np.float32) / 255 if s else 0
        return np.dstack([n[..., 0], n[..., 1], np.clip(r - s * 0.6, 0.15, 1)])

    A = np.zeros((H, S, 4), np.float32); A[..., 3] = 1
    B = np.zeros((H, S, 3), np.float32); B[...] = (.5, .5, .7)
    A[:S, :, :3] = body; A[S:, :HS, :3] = head
    B[:S] = dat('body', S, rough); B[S:, :HS] = dat('head', HS, np.full((HS, HS), .5))
    if op is not None:
        # bleed colour under transparent texels
        m = op[..., 3] > .3
        if m.any():
            idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
            op[..., :3] = op[idx[0], idx[1], :3]
        A[S:, HS:] = op
    else: A[S:, HS:, :3] = .1
    img = lambda a, mode: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), mode)
    os.makedirs(f'{ROOT}/cast', exist_ok=True)
    (img(A, 'RGBA') if op is not None else img(A[..., :3], 'RGB')).save(out + '.webp', quality=74, method=5)
    bi = img(B, 'RGB')
    if S == 1024: bi = bi.resize((512, 768), Image.LANCZOS)
    bi.save(out + '_n.webp', quality=75, method=5)

def geometry(D, out, P, N, W, J, tris, uv, kind, vreg, eye, S, HS, H):
    # split vertices on uv seams
    u = np.clip(uv, 0, 1)
    U = np.where(kind[:, None] == 0, u[..., 0], (u[..., 0] + (kind[:, None] == 2)) * HS / S)
    V = np.where(kind[:, None] == 0, (1 - u[..., 1]) * S / H, (S + (1 - u[..., 1]) * HS) / H)
    order = np.argsort(kind == 2, kind='stable')
    flat = np.stack([tris[order].ravel(), np.round(U[order].ravel() * 65535), np.round(V[order].ravel() * 65535)], 1).astype(np.int64)
    uniq, inv = np.unique(flat, axis=0, return_inverse=True)
    vi = uniq[:, 0]
    top4 = np.argsort(-W[vi], 1)[:, :4]; w4 = np.take_along_axis(W[vi], top4, 1); w4 /= w4.sum(1, keepdims=True)
    w8 = np.round(w4 * 255).astype(np.int32); w8[:, 0] += 255 - w8.sum(1)
    isb = uniq[:, 2] < S / H * 65535
    pk = Pack()
    q = np.round(P[vi] / 2 * 32767).astype(np.int32)
    geo = dict(p=pk.add(np.diff(q, axis=0, prepend=0).T.astype('<i2')), nr=pk.add(np.round(N[vi] * 127).T.astype('i1')),
               t=pk.add(np.diff(uniq[:, 1:], axis=0, prepend=0).T.astype('<i4').astype('<u2')), j=pk.add(top4.T.astype('u1')), w=pk.add(w8.T.astype('u1')),
               g=pk.add(np.where(isb, vreg[vi], 0).astype('u1')), i=pk.add(np.diff(inv.ravel(), prepend=0).astype('<u2')))
    # head extents for fitting accessories
    hv = P[np.unique(tris[kind == 1])]
    band = hv[np.abs(hv[:, 1] - eye[1]) < 0.02]
    meta = dict(J=[round(float(x), 4) for x in J.ravel()], n=len(vi), **geo,
                eye=[round(float(x), 4) for x in eye], f=int(D['fem']),
                hd=[round(float(x), 4) for x in (np.abs(band[:, 0]).max(), band[:, 2].max(), band[:, 2].min(), hv[:, 1].max())])
    if 'S' in D and np.abs(D['S']).max() > 0:
        # eight facial shapes, stored only for the vertices they move
        Sh = D['S'][vi]; on = np.where(np.abs(Sh).max((1, 2)) > 0.0004)[0]
        sc = float(np.abs(Sh).max())
        meta['si'] = pk.add(np.diff(on, prepend=0).astype('<u2')); meta['ss'] = sc
        meta['sd'] = pk.add(np.round(Sh[on] / sc * 127).astype('i1').transpose(1, 2, 0))
    if 'F' in D:
        # jaw, shade inside the mouth, brows, mouth corners; only the vertices that use them
        F = D['F'][vi].copy(); F = np.clip(F / np.maximum(F.max(0), 0.3), 0, 1)
        hu, hv = uniq[:, 1] / 65535 * S / HS, (uniq[:, 2] / 65535 * H - S) / HS; q = P[vi] - D['lip']
        inside = (hu < 0.22) & (hv > 0.6) & (np.abs(q[:, 0]) < 0.045) & (np.abs(q[:, 1]) < 0.03) & (q[:, 2] > -0.1)
        F[:, 1] = np.where(inside, np.clip(0.45 - q[:, 2] * 12, 0.45, 1), 0)
        F = np.round(F * 255).astype('u1'); on = np.where(F.any(1))[0]
        meta['fi'] = pk.add(np.diff(on, prepend=0).astype('<u2')); meta['fw'] = pk.add(F[on].T)
        meta['jaw'] = [round(float(x), 4) for x in D['jaw'][1:]]
    sz = pk.save(out + '.bin', meta)
    print(os.path.basename(out), len(vi), sz // 1024, os.path.getsize(out + '.webp') // 1024, os.path.getsize(out + '_n.webp') // 1024)

if __name__ == '__main__':
    SRC, EX = sys.argv[1:3]
    for k in sys.argv[3:] or CAST: build(k, CAST[k], SRC, EX)
