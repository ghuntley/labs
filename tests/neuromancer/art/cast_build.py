# Dresses the extracted Rocketbox avatars as the cast and packs them.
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
    'case': dict(src='Male_Adult_20', hero=1, top=('#7d7254', 0.9), legs=('#1c1c20', 1.0), shoes=('#2a2a2c', 1), hair='#1e1814', slim=0.95, rough=0.55, sleeves=1, warm=1),
    'case2': dict(src='Male_Adult_20', hero=1, mesh='case', top=('#1e1b1a', 1.2), legs=('#1c1c22', 1.0), shoes=('#151515', 1), hair='#1e1814', slim=0.95, rough=0.38, sleeves=1, warm=1),
    'molly': dict(src='Female_Adult_07', hero=1, top=('#1a1a1d', 1.3), legs=('#141416', 1.4), shoes=('#101012', 1.3), hair='#14110f', rough=0.5, roughl=0.3, tan=('#e8cfc4', 0.25)),
    'linda': dict(src='Female_Adult_12', hero=1, top=('#566c88', 0.9), legs=('#566c88', 0.9), shoes=('#d8d8d4', 0.6), hair='#2a1e18', rough=0.8, tan=('#e6d2c8', 0.2), bare=1),
    'ratz': dict(src='Business_Male_07', hero=1, top=('#c8c4b8', 0.9), legs=('#2a2826', 1), bulk=1.16, belly=0.07, rough=0.8, hem=1),
    'deane': dict(src='Business_Male_06', hero=1, top=('#6a5a50', 1.0), legs=('#5e5048', 1), hair='#8a8078', tan=('#f0b8b0', 0.45), rough=0.6),
    'finn': dict(src='Male_Adult_03', hero=1, top=('#6e5c44', 1.2), legs=('#3a3630', 1), rough=0.9, hem=1),
    'armitage': dict(src='Business_Male_03', hero=1, top=('#262a30', 1.1), legs=('#262a30', 1.1), bulk=1.08, rough=0.6, tan=('#c08a64', 0.2)),
    'wage': dict(src='Business_Male_05', hero=1, top=('#4a5058', 1.0), legs=('#4a5058', 1.0), rough=0.4, tan=('#b08060', 0.2)),
    'zone': dict(src='Male_Adult_14', hero=1, top=('#5a5e66', 0.9), legs=('#6a6e74', 1.0), slim=0.92, rough=0.45, tan=('#d8c8c0', 0.3)),
    'graftee': dict(src='Male_Adult_06', top=('#3a3c40', 1), legs=('#22242a', 1), bulk=1.25, arms=1.4, rough=0.6),
    'riviera': dict(src='Male_Adult_16', hero=1, top=('#d4d2cc', 0.5), legs=('#2a2a2e', 1), shoes=('#151515', 1), hair='#d8c088', slim=0.94, rough=0.6, bare=1, hem=1),
    'terzi': dict(src='Business_Male_05', hero=1, mesh='wage', top=('#74767a', 0.9), legs=('#6a6c70', 0.9), hair='#1a1410', tan=('#a87858', 0.4), rough=0.6),
    'maelcum': dict(src='Male_Adult_12', hero=1, top=('#3e6a34', 0.9), legs=('#4a5260', 1.0), shoes=('#6a6458', 1), bulk=1.12, arms=1.2, rough=0.6),
    'aerol': dict(src='Sports_Male_03', hero=1, top=('#a87a2a', 0.4), legs=('#4a4030', 0.5), shoes=('#3a3028', 1), slim=0.92, rough=0.8, bare=1),
    'founder': dict(src='Male_Adult_04', hero=1, top=('#7a3a24', 0.9), legs=('#4c4a34', 1), hair='#8c8a86', rough=0.9),
    'jane': dict(src='Female_Adult_09', hero=1, top=('#b8ad98', 0.7), legs=('#aea28c', 0.7), shoes=('#3a2c24', 1), hair='#1c1512', rough=0.95),
    'ashpool': dict(src='Business_Male_04', hero=1, top=('#5a1420', 1.2), legs=('#4a101a', 1.2), shoes=('#151012', 1), rough=0.4, tan=('#d8c8c8', 0.4)),
    'hideo': dict(src='Sports_Male_01', hero=1, top=None, legs=('#8a7a58', 0.5), cover=('#8a7a58', 0.5), shoes=('#1a1a1a', 1), tan=('#9a6a48', 0.35), rough=0.5),
    'boy': dict(src='Male_Child_02', hero=1, top=('#8c8474', 0.08), legs=('#8a8478', 0.4), shoes=('#6a5a4a', 1), rough=0.9, bare=1),
    'cath': dict(src='Female_Adult_08', hero=1, top=('#1e1e22', 1), legs=('#2a2a30', 1), tan=('#b07a50', 0.35), rough=0.6, bare=1),
    'bruce': dict(src='Male_Adult_09', hero=1, top=('#d0d0d0', 0.4), legs=('#b0a088', 0.8), tan=('#b07a50', 0.35), rough=0.7, bare=1),
    'michele': dict(src='Female_Adult_03', hero=1, top=('#d8d6d0', 0.6), legs=('#d0cec8', 0.6), shoes=('#d8d8d8', 0.6), hair='#1e1612', tan=('#a8704a', 0.4), rough=0.7, bare=1),
    'guard': dict(src='Security_Male_01', top=('#3c4450', 1.0), legs=('#262a32', 1), rough=0.6),
    'worker': dict(src='Construction_Male_02', top=('#c0601c', 0.7), legs=('#b85a18', 0.7), rough=0.7),
    'modern': dict(src='Male_Adult_10', hero=1, top=('#808080', 1), legs=('#707070', 1), shoes=('#303030', 1), hair='#e060a0', rough=0.4),
    'sailor': dict(src='Pilot_Male_01', top=('#a89a78', 0.8), legs=('#8a7e62', 0.8), rough=0.8),
    'smith': dict(src='Male_Adult_13', top=('#4a4034', 0.8), legs=('#2e2c2a', 1), rough=0.8),
    'jimmy': dict(src='Male_Adult_11', top=('#3a3e44', 1), legs=('#24262a', 1), shoes=('#1a1a1a', 1), rough=0.5),
    'aide': dict(src='Male_Adult_05', top=('#2c3240', 0.5), legs=('#262a34', 0.6), shoes=('#141414', 1), rough=0.6),
    'founder2': dict(src='Male_Adult_18', top=('#6a5a2a', 0.8), legs=('#3a3428', 1), rough=0.9),
    'roland': dict(src='Male_Adult_08', top=('#d8d6d0', 0.6), legs=('#d0cec8', 0.6), shoes=('#d8d8d8', 0.6), tan=('#a8704a', 0.4), rough=0.7, bare=1),
    'pierre': dict(src='Male_Adult_02', top=('#d8d6d0', 0.6), legs=('#d0cec8', 0.6), shoes=('#d8d8d8', 0.6), tan=('#a8704a', 0.4), rough=0.7),
    'keeper': dict(src='Female_Adult_14', top=('#5a4a50', 0.9), legs=('#34303a', 1), hair='#8a8680', rough=0.9),
    'ninja': dict(src='Business_Male_01', top=('#1c1c20', 0.7), legs=('#1a1a1e', 0.8), rough=0.6),
    'tech': dict(src='Medical_Male_01', rough=0.7),
    'civ4': dict(src='Male_Adult_02', top=('#5a3a2a', 1), legs=('#2a2c34', 1), rough=0.7, hem=1),
    'civ5': dict(src='Female_Adult_05', top=('#3a4a6a', 1), rough=0.7),
    'civ6': dict(src='Female_Adult_13', top=('#6a5a3a', 1), legs=('#2a2a2e', 1), rough=0.7, hem=1),
    'civ7': dict(src='Female_Adult_11', top=('#4a5a4a', 0.8), rough=0.8),
    'civ0': dict(src='Business_Male_02', rough=0.7),
    'civ1': dict(src='Female_Adult_04', rough=0.6),
    'civ2': dict(src='Male_Adult_07', top=('#3a4a5a', 1), rough=0.7),
    'civ3': dict(src='Female_Adult_01', top=('#7a2a3a', 1), rough=0.7),
}

def tex(src, name, kind, ch='color'):
    f = glob.glob(f'{src}/{name}/*_{kind}_{ch}.tga')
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
