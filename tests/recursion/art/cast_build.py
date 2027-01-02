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
    # leads
    'barry': dict(src='Male_Adult_07', hero=1, top=('#4a4038', 1.0), legs=('#2a2a2e', 1.0), shoes=('#1c1a18', 1), hair='#6e665c', bulk=1.07, belly=0.03, rough=0.85, hem=1),
    'barry2': dict(src='Male_Adult_07', hero=1, top=('#5a6a80', 0.9), legs=('#3a4a66', 1.0), shoes=('#c8a088', 0.5), hair='#8a6c48', slim=0.98, rough=0.85, hem=1),
    'barryw': dict(src='Male_Adult_07', hero=1, mesh='barry', top=('#a8402a', 0.9), legs=('#2c3038', 1.0), shoes=('#2a2420', 1), hair='#6e665c', rough=0.6, hem=1),
    'helena': dict(src='Female_Adult_14', hero=1, top=('#5c6a5a', 0.9), legs=('#34425c', 1.0), hair='#8e3a1c', tan=('#f0c8b8', 0.3), rough=0.8, hem=1),
    'helena2': dict(src='Female_Adult_14', hero=1, mesh='helena', top=('#1c1c1e', 1.3), legs=('#262a34', 1.0), hair='#963a1a', tan=('#f0c8b8', 0.3), rough=0.4, hem=1),
    'helena4': dict(src='Female_Adult_14', hero=1, mesh='helena', top=('#a89878', 0.8), legs=('#5a5044', 1.0), hair='#9a4a2c', tan=('#e0a888', 0.25), rough=0.85, hem=1, even=1),
    'helena5': dict(src='Female_Adult_14', hero=1, mesh='helena', top=('#2e5a6a', 0.9), legs=('#2c3038', 1.0), hair='#988a80', tan=('#f0c8b8', 0.3), rough=0.6, hem=1),
    'helena7': dict(src='Female_Adult_15', hero=1, top=('#7a7a7c', 0.9), legs=('#2a2c34', 1.0), shoes=('#1c1a1a', 0.8), boots=1, hair='#8a3a1e', tan=('#f0c8b8', 0.3), rough=0.9, split=1, even=1, cuffs=1),
    'helena3': dict(src='Female_Adult_17', hero=1, top=('#8a4a7a', 0.7), hair='#96421e', tan=('#f0c8b8', 0.3), rough=0.8, bare=1),
    'slade': dict(src='Male_Adult_20', hero=1, top=('#5a5e64', 0.9), legs=('#34446a', 1.0), shoes=('#2a2a2c', 1), hair='#1e1612', beard='#241a14', rough=0.85, warm=1),
    'slade2': dict(src='Male_Adult_20', hero=1, mesh='slade', top=('#1e2026', 1.1), legs=('#1a1a1e', 1.0), shoes=('#111111', 1), hair='#2a2420', beard='#2a221c', beardk=1.0, rough=0.6, warm=1),
    'slade3': dict(src='Male_Adult_20', hero=1, mesh='slade', top=('#3e5a3a', 0.9), legs=('#4a4a4c', 1.0), shoes=('#2a2a2c', 1), hair='#4a4038', beard='#4a4038', rough=0.9, warm=1, even=1),
    # family
    'julia': dict(src='Female_Adult_09', hero=1, top=('#7a3a3a', 0.9), hair='#5a3a28', rough=0.8),
    'julia2': dict(src='Female_Adult_09', hero=1, mesh='julia', top=('#6a7a9a', 0.8), legs=('#6a7a9a', 0.8), hair='#4a2c1c', rough=0.9, suit=1),
    'meg': dict(src='Female_Adult_07', hero=1, top=('#2a9898', 0.7), legs=('#3a4a6a', 1.0), shoes=('#d8d8d8', 0.6), hair='#5a3c26', rough=0.9, hem=1, even=1),
    'megan': dict(src='Female_Adult_07', hero=1, mesh='meg', top=('#7a5028', 0.9), legs=('#22242a', 1.0), hair='#4a3020', rough=0.6, hem=1, even=1),
    'dad': dict(src='Male_Adult_05', hero=1, top=('#7a5a44', 1.0), legs=('#3a4660', 1.0), rough=0.9, hem=1),
    'dad2': dict(src='Male_Adult_05', hero=1, mesh='dad', top=('#8a3a30', 1.0), legs=('#3a4660', 1.0), rough=0.9, hem=1),
    'dorothy': dict(src='Female_Adult_15', hero=1, top=('#b8a890', 0.8), legs=('#3a4a6a', 1.0), shoes=('#5a4030', 1), boots=1, hair='#8a3c1c', rough=0.9, split=1, even=1, cuffs=1),
    'dorothy2': dict(src='Female_Adult_15', hero=1, mesh='dorothy', top=('#8a8aa0', 0.8), legs=('#6a6a78', 1.0), shoes=('#5a4c4c', 0.8), boots=1, hair='#a8a6a4', tan=('#e0d0c8', 0.4), rough=0.9, split=1, even=1, cuffs=1),
    'bmom': dict(src='Business_Female_02', top=('#5a6a8a', 0.9), hair='#a8a6a4', rough=0.9, split=1, even=1),
    # others
    'ann': dict(src='Business_Female_03', hero=1, top=('#22242c', 1.0), legs=('#22242c', 1.0), rough=0.6, bare=1, even=1),
    'jee': dict(src='Male_Adult_09', hero=1, top=('#bcbcb8', 0.6), legs=('#9a8a6c', 0.6), shoes=('#4a3424', 1), rough=0.8, bare=1, split=1, even=1),
    'gwen': dict(src='Female_Adult_04', hero=1, top=('#3a4048', 1.0), legs=('#1e2024', 1.0), hair='#c0a070', rough=0.7, hem=1),
    'joe': dict(src='Male_Adult_03', hero=1, top=('#4a4e5a', 1.0), rough=0.8, hem=1),
    'franny': dict(src='Female_Adult_02', top=('#8a7a6a', 0.9), hair='#9c968e', rough=0.8, bare=1, split=1),
    'raj': dict(src='Male_Adult_17', hero=1, top=('#6a5a48', 0.7), legs=('#2e3038', 1.0), shoes=('#2a2420', 1), rough=0.85, split=1, even=1),
    'raj2': dict(src='Business_Male_05', hero=1, top=('#2a3040', 1.0), legs=('#2a3040', 1.0), rough=0.6),
    'sergei': dict(src='Male_Adult_08', top=('#2e3440', 0.9), rough=0.8, sleeves=1, split=1, even=1),
    'lenore': dict(src='Medical_Female_02', rough=0.8),
    'rachel': dict(src='Female_Adult_01', top=('#4a5a6a', 0.7), rough=0.8, bare=1, split=1, even=1),
    'reed': dict(src='Male_Adult_06', top=('#6a6458', 0.9), slim=0.9, hair='#3a2c22', rough=0.9, split=1, even=1),
    'wilson': dict(src='Medical_Male_03', hair='#a4a29e', rough=0.8),
    'vince': dict(src='Business_Male_07', hero=1, top=('#1c1a1a', 1.2), legs=('#22242a', 1.0), rough=0.4, hem=1),
    'vince2': dict(src='Male_Adult_11', top=('#1c1c1e', 1.0), legs=('#1e1e22', 1.0), rough=0.7, bare=1),
    'tonya': dict(src='Female_Adult_11', top=('#141416', 1.1), hair='#98989c', rough=0.5),
    'amor': dict(src='Male_Adult_14', top=('#6a5a4a', 1.0), legs=('#3a3632', 1), slim=0.9, hair='#9c9a96', rough=0.8, hem=1),
    'man': dict(src='Business_Male_06', rough=0.8),
    'shaw': dict(src='Business_Male_03', hero=1, top=('#2c2e34', 1.0), legs=('#2c2e34', 1.0), hair='#2a1e16', beard='#2a1e16', beardk=1.0, bulk=1.1, rough=0.6),
    'timoney': dict(src='Military_Female_02', hero=1, top=('#26282c', 0.6), legs=('#26282c', 0.6), rough=0.8),
    'albert': dict(src='Business_Male_01', top=('#141416', 1.1), legs=('#141416', 1.1), rough=0.5),
    'jessica': dict(src='Business_Female_04', rough=0.6),
    'alonzo': dict(src='Business_Male_06', top=('#1e1e22', 0.8), rough=0.6),
    'guest': dict(src='Female_Adult_02', top=('#2a3656', 0.8), legs=('#2a3656', 0.8), hair='#141010', rough=0.9, bare=1, suit=1, cuffs=1, shorts=1),
    'guard': dict(src='Security_Male_01', rough=0.7),
    'cop': dict(src='Police_Male_03', rough=0.7),
    'oldman': dict(src='Police_Male_03', top=('#1e2a44', 0.9), legs=('#1e2a44', 0.9), rough=0.7, suit=1, plain=0.22),
    'chief': dict(src='Fire_Male_03', rough=0.8),
    'soldier': dict(src='Police_Male_02', rough=0.7),
    'sec': dict(src='Police_Male_06', top=('#1e2024', 0.8), legs=('#1e2024', 0.8), rough=0.7),
    'civ0': dict(src='Business_Male_02', rough=0.7),
    'civ1': dict(src='Female_Adult_05', rough=0.7),
    'civ2': dict(src='Male_Adult_13', rough=0.8),
    'civ3': dict(src='Female_Adult_13', rough=0.8),
    'civ4': dict(src='Male_Adult_12', rough=0.8),
    'civ5': dict(src='Female_Adult_08', rough=0.8),
    'tech': dict(src='Medical_Male_01', rough=0.8),
}

PREFIX = {'Police_Male_03': 'm172'}
def tex(src, name, kind, ch='color'):
    f = sorted(glob.glob(f'{src}/{name}/*_{kind}_{ch}.tga') or glob.glob(f'{src}/{name}/*_{kind}_{ch}_*.tga'))
    if name in PREFIX: f = [x for x in f if os.path.basename(x).startswith(PREFIX[name])]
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
    global COVER; COVER = m > 0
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

COVER = None
def clusters(F, w, n=5):
    """Groups the texels under `w` by colour. Returns a label per texel."""
    if COVER is not None and (w & COVER).sum() > 100: w = w & COVER
    q = F[w][::max(1, w.sum() // 6000)]
    q = q[np.argsort(q[:, 0])]
    C = np.array([p.mean(0) for p in np.array_split(q, n)])
    for _ in range(12):
        a = np.argmin(((q[:, None] - C) ** 2).sum(-1), 1)
        C = np.array([q[a == i].mean(0) if (a == i).any() else C[i] for i in range(n)])
    return np.argmin(np.stack([((F - c) ** 2).sum(-1) for c in C]), 0)

def feats(a, r):
    f = ndimage.gaussian_filter(a, (r, r, 0)); l = lum(f)
    c = f / (f.sum(-1, keepdims=True) + 0.03)
    return np.dstack([np.log(l + 0.03) * 0.6, (c[..., 0] - 0.33) * 6, (c[..., 2] - 0.33) * 6])

def even(a, mask, col, k, spread=0.25):
    """Dyes a region that holds several garments: each takes the colour around its own median,
    so a pale shirt under a dark coat does not burn out."""
    l = lum(a); w = mask > 0.5
    if w.sum() < 10: return a
    S = a.shape[0]; lab = clusters(feats(a, S / 300), w, 4)
    if COVER is not None and (w & COVER).sum() > 100: w = w & COVER
    mean = max(np.median(l[w]), 0.04); base = np.full_like(l, mean); tone = np.ones_like(l)
    for i in range(4):
        m = lab == i
        if (m & w).sum() < 10: continue
        b = max(np.median(l[m & w]), 0.03); base[m] = b; tone[m] = np.clip((b / mean) ** spread, 0.7, 1.3)
    # soften the seams between layers
    rel = np.clip(1 + (l / base - 1) * k, 0.3, 1.6) * ndimage.gaussian_filter(tone, 1)
    c = hexc(col)
    out = c * rel[..., None] + np.clip(rel - 1, 0, 2)[..., None] * 0.04
    return a * (1 - mask[..., None]) + np.clip(out, 0, 1) * mask[..., None]

def garments(body, reg, pos, J, cloth):
    """Splits top from legs along the garments' own edges: every colour group goes where most of it is worn."""
    S = body.shape[0]; y = pos[..., 1]; hip = J[0, 1]
    trunk = ((reg == 1) | (reg == 2)) & (np.abs(pos[..., 0]) < J[7, 0] + 0.06) & (cloth > 0.5)
    lab = clusters(feats(body, S / 400), trunk, 6)
    up = trunk & COVER & (y > hip + 0.25); lo = trunk & COVER & (y < hip - 0.3)
    vote = np.zeros(lab.shape, np.float32)
    for i in range(6):
        m = lab == i; u = (m & up).sum() / max(up.sum(), 1); d = (m & lo).sum() / max(lo.sum(), 1)
        vote[m] = (u - d) / (u + d + 0.02)
    prior = np.clip((y - hip) / 0.2, -1, 1) * 0.35
    seen = trunk & COVER
    idx = ndimage.distance_transform_edt(~seen, return_distances=False, return_indices=True)
    v = ndimage.gaussian_filter((vote + prior)[idx[0], idx[1]], S / 300)
    band = trunk & (y > hip - 0.45) & (y < hip + 0.3)
    out = np.where(band, np.where(v > 0, 1, 2), reg)
    # carry the split past the island edges
    near = ((reg == 1) | (reg == 2)) & ~COVER
    idx = ndimage.distance_transform_edt(~COVER, return_distances=False, return_indices=True)
    ext = out[idx[0], idx[1]]
    return np.where(near & ((ext == 1) | (ext == 2)), ext, out)

def hairmask(head, D, tris, uv, HS):
    """Where the hair lies on the head texture, and which texels the mesh covers at all.
    Loose islands behind the face are all hair. On the main island each texel goes to whichever
    it resembles more: the skin of the face or the hair on the crown."""
    P, eye = D['P'], D['eye']; k = eye[0] / 0.032; o = np.array([0, eye[1], eye[2]])
    im = Image.new('I', (HS, HS), 0); dr = ImageDraw.Draw(im)
    for i, u in enumerate(uv): dr.polygon([(a * HS, (1 - b) * HS) for a, b in u], fill=i + 1)
    I = np.asarray(im); cov = I > 0; Q = ((P[tris].mean(1) - o) / k)[I - 1]
    x, y, z = np.abs(Q[..., 0]), Q[..., 1], Q[..., 2]
    yy, xx = np.mgrid[0:HS, 0:HS] / HS; s = HS / 512
    lab, n = ndimage.label(cov); ids = np.arange(1, n + 1)
    size = ndimage.sum(cov, lab, ids); main = lab == ids[np.argmax(size)]
    # eyes, teeth and tongue sit at the front of the face
    front = np.array(ndimage.mean(z, lab, ids)) > -0.05
    inner = np.isin(lab, ids[front]) & ~main
    loose = cov & ~main & ~inner
    face = ((xx - .5) / .15) ** 2 + ((yy - .41) / .17) ** 2 < 1
    f = ndimage.gaussian_filter(head, (2.5 * s, 2.5 * s, 0))
    c = f / (f.sum(-1, keepdims=True) + 1e-3); l = lum(f)
    g = lum(head); tx = np.sqrt(ndimage.gaussian_filter((g - ndimage.gaussian_filter(g, 2 * s)) ** 2, 6 * s))
    F = np.dstack([c[..., 0] * 10, c[..., 1] * 12, np.log(l + 0.03) * 0.8, np.minimum(tx / (l + 0.05), 0.3) * 2.5])
    cheek = face & main & (yy > .36) & (yy < .5)
    crown = main & (y > 0.085) & (z < -0.06)
    if crown.sum() < 50: crown = main & (yy < .12)
    if loose.sum() > HS * HS / 100: crown = crown | loose
    def like(m):
        q = F[m]; q = q[np.argsort(q[:, 2])]
        return np.min([np.sqrt(((F - np.median(p, 0)) ** 2).sum(-1)) for p in np.array_split(q, 9)], 0)
    d = like(cheek) - like(crown)
    fem = bool(D['fem'])
    ear = main & (x > 0.074) & (y > -0.06) & (y < 0.005) & (z > -0.105) & (z < -0.055)
    # the throat and the base of the neck
    low = main & ((y < -0.075) & (z > -0.1) | (not fem) & ((y < -0.13) & (z > -0.14) & (x < 0.08) | (y < -0.1) & (x < 0.065)))
    d = d + np.where(ear, -0.25 if fem else -0.35, 0) + np.where(crown, 0.5, 0) + np.where(low, -0.6, 0)
    if fem:
        # long hair hangs over the back of the neck
        d = d + np.where(main & (z < -0.14), 0.25, 0) + np.where(main & (x > 0.1), 0.2, 0)
    def blur(a, r):
        w = ndimage.gaussian_filter(main.astype(np.float32), r) + 1e-4
        return ndimage.gaussian_filter(np.where(main, a, 0).astype(np.float32), r) / w
    hair = (blur(np.clip(d, -1, 1), 4 * s) > 0) & main & ~face
    brow = ((xx - .5) / .11) ** 2 + ((yy - .27) / .08) ** 2 < 1
    hair &= ~(brow & (blur(d, 6 * s) < 0.6))
    hair = (blur(hair, 4 * s) > 0.5) & main & ~face
    # skin is one region around the face; anything cut off from it is hair
    sl, m = ndimage.label(main & ~hair)
    keep = np.unique(sl[face & (sl > 0)])
    hair = main & ~np.isin(sl, keep)
    hl, m = ndimage.label(hair)
    if m:
        sz = ndimage.sum(hair, hl, range(1, m + 1)); hair = np.isin(hl, 1 + np.where(sz > HS * HS / 300)[0])
    hair |= loose
    # carry the mask past the island edges so seams stay clean
    idx = ndimage.distance_transform_edt(~cov, return_distances=False, return_indices=True)
    full = hair[idx[0], idx[1]]
    soft = ndimage.gaussian_filter(full.astype(np.float32), 1.8 * s)
    # along the hairline, follow each texel's own share of hair so no rim is left
    lh, ls = np.median(l[crown]), np.median(l[cheek])
    if ls - lh > 0.15:
        share = np.clip(((ls - lum(head)) / (ls - lh) - 0.15) / 0.6, 0, 1)
        near = ndimage.gaussian_filter(full.astype(np.float32), 7 * s)
        reach = np.clip(near * 6, 0, 1) * ~face * ~(ear & (not fem))
        core = np.clip((near - 0.8) * 6, 0, 1)
        soft = np.where(main, np.maximum(core, share * reach), soft)
    return soft, cov

def dyehair(a, mask, col, inside):
    """Recolours hair, keeping the play of light along the strands without blowing it out."""
    l = lum(a); w = (mask > 0.5) & inside
    if w.sum() < 10: return a
    mean = max(np.median(l[w]), 0.05)
    # even out broad patches of baked light, which would read as bald spots once lightened
    r = a.shape[0] / 40; wf = w.astype(np.float32)
    local = ndimage.gaussian_filter(l * wf, r) / (ndimage.gaussian_filter(wf, r) + 1e-3)
    base = np.maximum(0.25 * mean + 0.75 * np.where(local > 0.01, local, mean), 0.03)
    rel = np.clip((np.maximum(l, 0.01) / base) ** 0.4, 0.7, 1.3)
    # thin hair at the edge keeps the tone of the rest
    rel = np.where(mask < 0.95, np.minimum(rel, 1.0), rel)
    c = hexc(col); c = c * min(1, 0.62 / lum(c))
    out = np.clip(c * rel[..., None], 0, 1)
    return a * (1 - mask[..., None]) + out * mask[..., None]

def beard(head, C, D, tris, uv, HS):
    """Paints a beard over the jaw, chin and upper lip, following the head's own shape."""
    P, lip, eye = D['P'], D['lip'], D['eye']
    im = Image.new('L', (HS, HS), 0); d = ImageDraw.Draw(im)
    k = eye[0] / 0.032
    for t, u in zip(tris, uv):
        q = (P[t].mean(0) - lip) / k; x = abs(q[0])
        if q[2] < -0.11 or q[1] < -0.085: continue
        top = -0.004 + max(0, x - 0.03) * 1.3
        on = (q[1] < top and q[1] > -0.075 + max(0, -q[2] - 0.04) * 0.6) or (0.004 < q[1] < 0.016 and x < 0.032)
        if x < 0.024 and -0.016 < q[1] < 0.004: on = False
        if q[2] < -0.07 and q[1] < -0.06: on = False
        if on: d.polygon([(a * HS, (1 - b) * HS) for a, b in u], fill=255)
    m = ndimage.gaussian_filter(np.asarray(im, np.float32) / 255, HS / 160)
    rng = np.random.default_rng(5); n = ndimage.gaussian_filter(rng.random((HS, HS)), (HS / 300, HS / 700)); n = (n - n.mean()) / n.std()
    col = hexc(C['beard']) * np.clip(1 + 0.35 * n, 0.4, 1.8)[..., None] * np.clip(lum(head) / 0.6, 0.6, 1.3)[..., None]
    a = np.clip(m * C.get('beardk', 0.85) * (1 + 0.15 * n), 0, 1)[..., None]
    return head * (1 - a) + col * a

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
    if not os.environ.get('MESH_ONLY'): textures(C, SRC, out, P0, J, tris, uv, kind, vreg, S, HS, H, D)
    if 'mesh' in C: print(key, 'texture only'); return
    geometry(D, out, P, N, W, J, tris, uv, kind, vreg, eye, S, HS, H)

def textures(C, SRC, out, P0, J, tris, uv, kind, vreg, S, HS, H, D):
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
    if C.get('shorts'):
        # bare legs below the garment's own hem
        l = ndimage.gaussian_filter(body[..., 0] - body[..., 2], 1.5)
        sk = np.where(reg == 2, ndimage.gaussian_filter(((l > 0.12) & (pos[..., 1] < J[0, 1] - 0.1)).astype(np.float32), 1), sk)
    if C.get('cuffs'):
        # sleeve ends that ride on the hand bones
        cuff = (reg == 4) & (skinmask(body, ref) < 0.3)
        cuff = ndimage.binary_opening(cuff, iterations=max(1, S // 400))
        reg = np.where(cuff, 5, reg); sk = np.where(cuff, 0, sk)
    cloth = 1 - sk
    soft = lambda m: ndimage.gaussian_filter(m.astype(np.float32), 1.0)
    rough = np.full((S, S), C.get('rough', 0.7), np.float32)
    if C.get('warm'):
        # a warm-coloured top over cool denim: follow the garment's own edge rather than the bones
        warm = ndimage.gaussian_filter(body[..., 0] - body[..., 2], 1.5) > 0.02
        near = (reg == 1) | (reg == 2)
        reg = np.where(near, np.where(warm, 1, 2), reg)
    if C.get('split'): reg = garments(body, reg, pos, J, cloth)
    paint = even if C.get('even') else dye
    if C.get('boots'):
        # tall boots reach above the ankle and cover the bare knee above them
        f = ndimage.gaussian_filter(body, (S / 400, S / 400, 0))
        reg = np.where((reg == 2) & ((pos[..., 1] < 0.42) | ((pos[..., 1] < 0.7) & (f[..., 0] - f[..., 2] > 0.08))), 3, reg)
    if C.get('plain'):
        # wipe lettering and badges off a uniform
        l = lum(body); m = ((reg == 1) | (reg == 2)) & (ndimage.gaussian_filter(l, 1) > C['plain'])
        m = ndimage.binary_dilation(m, iterations=3)
        body = np.where(m[..., None], np.median(body[(reg == 1) & COVER], 0) * (0.9 + 0.2 * np.random.default_rng(3).random(l.shape))[..., None], body)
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
        body = paint(dye(body, sm, C['top'][0], 0.6), soft(top), *C['top'])
        sk = sk * (1 - sm)
    elif C.get('suit'): body = even(body, soft((reg == 1) | (reg == 5) | (reg == 2)) * cloth, *C['top'], spread=0.08)
    elif C.get('top'): body = paint(body, soft((reg == 1) | (reg == 5)) * cloth, *C['top'])
    if C.get('legs') and not C.get('suit'):
        body = paint(body, soft(reg == 2) * cloth, *C['legs'])
        rough = np.where(reg == 2, C.get('roughl', C.get('rough', .7)), rough)
    if C.get('cover'):
        cm = soft(((reg == 2) & (pos[..., 1] > 0.1)) | ((reg == 1) & (pos[..., 1] < J[0, 1] + 0.1) & (np.abs(pos[..., 0]) < 0.3)))
        body = dye(body, cm, *C['cover']); sk = sk * (1 - cm); rough = np.where(cm > .5, .85, rough)
    if C.get('shoes'): body = paint(body, soft(reg == 3), *C['shoes']); rough = np.where(reg == 3, .5, rough)
    rough = rough * (1 - sk) + 0.5 * sk
    op = tex(SRC, C['src'], 'opacity')
    op = np.asarray(op.convert('RGBA').resize((HS, HS), Image.LANCZOS), np.float32) / 255 if op and (kind == 2).any() else None
    hsk = skinmask(head, ref)
    if 'hair' in C:
        hair, cov = hairmask(head, D, tris[kind == 1], uv[kind == 1], HS); hsk = 1 - hair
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
        head = dyehair(head, hair, C['hair'], cov)
        if op is not None:
            # strands take their tone from solid texels only
            solid = op[..., 3] > .6
            if not solid.any(): solid = op[..., 3] > .3
            if solid.any():
                idx = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
                op[..., :3] = dyehair(op[idx[0], idx[1], :3], np.ones((HS, HS), np.float32), C['hair'], solid)
    if 'beard' in C:
        head = beard(head, C, D, tris[kind == 1], uv[kind == 1], HS)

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
