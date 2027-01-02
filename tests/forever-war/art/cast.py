# Builds the human cast from Microsoft Rocketbox avatars (MIT).
#   python cast.py <rocketbox Assets/Avatars dir> <import dir> [names...]
# Each figure: cast/<name>.bin (skinned mesh + far LOD), .webp atlas, and _n.webp
# holding tangent normal x,y in R,G and roughness in B.
import sys, os, glob
import numpy as np, cv2
from PIL import Image
from common import Pack, out
from meshio import weld, pack_mesh, raster_attr, dilate, webp
from rig import B

OLIVE, NAVY, SLATE, TEAL, CREAM, RUST = '#5d6448', '#2c3646', '#4a5560', '#3f6f72', '#cfc8b8', '#7a4a32'

# name: dict(body=, head=, dye=, keep=, size=, old=)
C = {
    'mandella': dict(body='Military_Male_05', head='Male_Adult_08', dye=OLIVE, size=2048),
    'mandella_c': dict(body='Male_Adult_08', size=1024),
    'mandella_m': dict(body='Military_Male_05', head='Male_Adult_08', dye=NAVY, size=1024),
    'marygay': dict(body='Medical_Female_01', head='Female_Adult_04', dye=OLIVE, size=2048),
    'marygay_c': dict(body='Female_Adult_04', size=1024),
    'cortez': dict(body='Military_Male_05', head='Military_Male_06', dye='#4b4f3c'),
    'stott': dict(body='Military_Male_05', head='Male_Adult_20', dye='#3d4234'),
    'rogers': dict(body='Medical_Female_01', head='Female_Adult_07', dye='#666a50'),
    'trooper': dict(body='Military_Male_05', dye='#5a6046'),
    'trooper_f': dict(body='Pilot_Female_01', dye='#5a6046'),
    'charlie': dict(body='Military_Male_05', head='Male_Adult_05', dye=NAVY),
    'hilleboe': dict(body='Medical_Female_01', head='Pilot_Female_01', dye=NAVY),
    'diana': dict(body='Medical_Female_01', head='Female_Adult_14', dye=TEAL),
    'wilson': dict(body='Medical_Male_01'),
    'commodore': dict(body='Pilot_Male_01'),
    'antopol': dict(body='Pilot_Female_01', keep=1),
    'kynock': dict(body='Military_Male_05', head='Male_Adult_03', dye='#6a5a48'),
    'gamma': dict(body='Military_Male_05', head='Male_Adult_10', dye=SLATE),
    'gamma_f': dict(body='Medical_Female_01', dye=SLATE),
    'mother': dict(body='Female_Adult_09', old=1.0),
    'rhonda': dict(body='Female_Adult_14'),
    'richard': dict(body='Male_Adult_03'),
    'april': dict(body='Female_Adult_15', old=0.8),
    'carl': dict(body='Security_Male_01', dye='#1c1d20'),
    'raider': dict(body='Male_Adult_18', dye='#4a4038'),
    'raider2': dict(body='Male_Adult_20', dye='#3a3d33'),
    'dealer': dict(body='Business_Male_01'),
    'farmer': dict(body='Gardener_Male_01'),
    'man': dict(body='Medical_Male_04', dye=CREAM),
    'man_f': dict(body='Medical_Female_01', dye=CREAM),
    'nurse': dict(body='Medical_Female_02'),
    'civ': dict(body='Male_Adult_10'),
    'harmony': dict(body='Medical_Female_01', head='Female_Adult_02', dye='#4a5a70'),
    'botsford': dict(body='Military_Male_05', head='Male_Adult_14', dye='#3e4652'),
    'siri': dict(body='Pilot_Male_02'),
    'recruiter': dict(body='Pilot_Female_02', keep=1),
    'foster': dict(body='Medical_Male_03'),
    'aide': dict(body='Medical_Male_01', head='Male_Adult_17', dye='#8fa8a0'),
    'dougelstein': dict(body='Military_Male_05', head='Male_Adult_06', dye='#6a5a40'),
    'gamma2': dict(body='Military_Male_05', head='Male_Adult_12', dye=SLATE),
    'gamma3': dict(body='Military_Male_05', head='Male_Adult_07', dye=SLATE),
    'trooper2': dict(body='Military_Male_05', head='Male_Adult_17', dye='#5a6046'),
    'statesman': dict(body='Business_Male_01', head='Male_Adult_12'),
    'waitress': dict(body='Female_Adult_11'),
    'civ2': dict(body='Business_Female_02'),
    'civ3': dict(body='Male_Adult_13'),
    'civ4': dict(body='Business_Female_03'),
    'trooper3': dict(body='Military_Male_05', head='Male_Adult_11', dye='#5a6046'),
}


def hexc(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


class Src:
    def __init__(s, root, imp, name):
        d = np.load(os.path.join(imp, name + '.npz'))
        s.__dict__.update({k: d[k] for k in d.files})
        s.dir = glob.glob(os.path.join(root, '*', name, 'Textures'))[0]
        s.parts = {}
        for i, m in enumerate(s.mats):
            mn, img = str(m).split('|')
            s.parts[mn.split('_', 1)[1]] = (i, img)

    def tex(s, part, kind, size):
        img = s.parts[part][1]
        if kind in ('normal', 'specular'):
            img = img.split('_color')[0] + f'_{kind}.tga'
        p = os.path.join(s.dir, img)
        if not os.path.exists(p):
            return None
        im = Image.open(p).convert('RGBA' if part == 'opacity' else 'RGB').resize((size, size), Image.LANCZOS)
        return np.asarray(im).astype(np.float32) / 255

    def tris(s, part):
        return s.T[s.TM == s.parts[part][0]]


def lum(a):
    return a[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32)


def dye(col, pos, mask, J, colour, flat):
    """Recolour clothing, keeping hands and shoes. `flat` strips camouflage print."""
    x, y, z = np.abs(pos[..., 0]), pos[..., 1], pos[..., 2]
    r, g, b = col[..., 0], col[..., 1], col[..., 2]
    skin = (r > g * 1.12) & (g > b * 1.02) & (r > 0.3) & (x > J[B['handL'], 0] - 0.06)
    hand = (x > J[B['handL'], 0] + 0.01) | skin
    shoe = y < 0.13
    L = lum(col)
    cloth = (mask > 0) & ~hand & ~shoe
    if flat:
        # remove the print but keep broad shading
        w = cv2.GaussianBlur(cloth.astype(np.float32), (0, 0), col.shape[0] / 90)
        Lb = cv2.GaussianBlur(L * cloth, (0, 0), col.shape[0] / 90) / np.maximum(w, 1e-3)
        shade = np.clip(Lb / max(L[cloth].mean(), 0.05), 0.6, 1.3) * 0.7 + 0.3 + (L - Lb) * 0.25
    else:
        # normalise per region so shirt and trousers become one coverall
        shade = np.ones_like(L)
        for reg in (cloth & (y > J[0, 1] + 0.08), cloth & (y <= J[0, 1] + 0.08)):
            if reg.any():
                shade[reg] = np.clip((L[reg] / max(np.median(L[reg]), 0.04)) ** 0.7, 0.45, 1.5)
    c = hexc(colour)
    new = c * shade[..., None]
    # belt, shoulder yoke and a chest tab
    belt = (np.abs(y - (J[0, 1] + 0.07)) < 0.022) & (x < 0.25)
    new[belt] *= 0.35
    yoke = (y > J[B['uaL'], 1] - 0.02) & (x > 0.1) & (x < 0.3)
    new[yoke] *= 0.7
    seam = (np.abs(pos[..., 0]) < 0.006) & (z > 0) & (y > J[0, 1] + 0.1)
    new[seam] *= 0.6
    tab = (np.abs(pos[..., 0] - 0.09) < 0.035) & (np.abs(y - (J[B['chest2'], 1] + 0.02)) < 0.012) & (z > 0.05)
    new[tab] = new[tab] * 0.4 + 0.45
    k = cv2.GaussianBlur(cloth.astype(np.float32), (0, 0), 1.0)[..., None]
    k = np.where(mask[..., None] > 0, k, 1.0)
    outc = col * (1 - k) + new * k
    sh = (shoe & (mask > 0))[..., None]
    return np.where(sh, np.clip(L[..., None] * 0.25 + 0.04, 0, 1) * np.array([1, 0.97, 0.94], np.float32), outc)


def silver(col, k):
    L = lum(col)[..., None]
    g = np.clip(0.2 + L * 1.5, 0, 0.85) * np.array([1.0, 0.98, 0.95], np.float32)
    return col[..., :3] * (1 - k) + g * k


def age(col, pos, mask, eye, k):
    """Grey hair, paler skin and a few creases, placed in model space around the eyes."""
    S = col.shape[0]
    x, y, z = np.abs(pos[..., 0]), pos[..., 1] - eye[1], pos[..., 2] - eye[2]
    L = lum(col)
    yy, xx = np.mgrid[0:S, 0:S] / S
    face = (xx > 0.3) & (xx < 0.7) & (yy > 0.24) & (yy < 0.5)
    skin = np.median(L[face & (mask > 0)])
    region = (yy < 0.62) & ~((yy > 0.22) & (yy < 0.55) & (xx > 0.34) & (xx < 0.66))
    hair = np.clip((skin * 0.72 - L) / (skin * 0.2), 0, 1) * region
    hair = np.maximum(hair, ((yy > 0.66) & (xx > 0.5)).astype(np.float32))
    hair = cv2.GaussianBlur(hair.astype(np.float32), (0, 0), S / 300)[..., None]
    # skin: less colour, deeper existing detail
    blur = cv2.GaussianBlur(col, (0, 0), S / 120)
    worn = np.clip(col + (col - blur) * 0.6 * k, 0, 1)
    worn = worn * (1 - 0.25 * k) + L[..., None] * 0.25 * k

    def line(ax, ay, bx, by, w):
        dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.hypot(x - ax - t * dx, y - ay - t * dy)
        return np.exp(-(d / w) ** 2) * np.sin(np.pi * t) ** 0.7
    ex = abs(eye[0])
    c = line(0.018, -0.036, 0.034, -0.078, 0.003) * 0.22 + line(ex - 0.012, -0.016, ex + 0.014, -0.014, 0.004) * 0.14
    c += line(0.004, 0.04, 0.04, 0.043, 0.0018) * 0.1 + line(0.006, 0.052, 0.036, 0.054, 0.0018) * 0.09
    c += line(ex + 0.02, 0.0, ex + 0.034, -0.008, 0.0016) * 0.12 + line(ex + 0.02, 0.004, ex + 0.034, 0.006, 0.0016) * 0.1
    c += line(0.026, -0.075, 0.03, -0.095, 0.003) * 0.12
    c *= (z > -0.05) & (yy < 0.6)
    worn = worn * (1 - c[..., None] * k)
    return np.where((yy < 0.66)[..., None] | (xx > 0.5)[..., None], worn, col) * (1 - hair) + silver(col, k) * hair


def roughness(part, col, spec, UV, T, V, J, dyed):
    """Roughness per texel from the source specular map and what each region is made of."""
    S = col.shape[0]
    s = cv2.GaussianBlur(lum(spec), (0, 0), S / 250) if spec is not None else np.full((S, S), 0.05, np.float32)
    yy, xx = np.mgrid[0:S, 0:S] / S
    r, g, b = col[..., 0], col[..., 1], col[..., 2]
    L = lum(col)
    grain = np.clip((L - cv2.GaussianBlur(L, (0, 0), S / 100)) * 0.4, -0.04, 0.04)
    if part not in ('head', 'body'):
        return np.clip(0.8 - 1.6 * s, 0.25, 0.85).astype(np.float32)
    pos, mask = raster_attr(UV, T, V, S)
    pos = dilate(pos, mask)
    if part == 'head':
        face = (xx > 0.3) & (xx < 0.7) & (yy > 0.24) & (yy < 0.5)
        k = s / max(float(np.median(s[face])), 0.03)
        out_ = np.clip(0.54 - 0.1 * np.log2(np.maximum(k, 0.1)), 0.43, 0.7)
        low = (yy > 0.6) & (xx < 0.4)
        out_ = np.where(low, np.where((xx > 0.19) & (yy > 0.84), 0.12, 0.4), out_)  # eyes and mouth
        if dyed:  # a cloth collar under the neck
            out_ = np.where(((r - b) < 0.06) & (L > 0.12) & ~low & (yy > 0.5), 0.85, out_)
        return dilate(out_.astype(np.float32), mask)
    x, y = np.abs(pos[..., 0]), pos[..., 1]
    skin = (r > g * 1.12) & (g > b * 1.02) & (r > 0.3) & (r - b > 0.1) & (x > J[B['uaL'], 0] + 0.08)
    hand = (x > J[B['handL'], 0] + 0.01) | skin
    shoe = y < 0.13
    mid = float(np.median(s[mask > 0])) if mask.any() else 0.05
    rel = np.clip((s - mid) * 2.5, -0.12, 0.3)
    cloth = np.clip(0.82 - rel * (0.4 if dyed else 1.0) - grain, 0.5, 0.92)
    if dyed:
        belt = (np.abs(y - (J[0, 1] + 0.07)) < 0.022) & (x < 0.25)
        cloth = np.where(belt, 0.45, cloth)
    out_ = np.where(hand, np.clip(0.56 - rel * 0.3, 0.48, 0.65), np.where(shoe, np.clip(0.5 - rel, 0.35, 0.65), cloth))
    return cv2.GaussianBlur(dilate(out_.astype(np.float32), mask), (0, 0), 0.8)


def lod(V, UV, T, target):
    """Far LOD that reuses original vertices, choosing per face the copy whose UVs agree."""
    import fast_simplification
    from scipy.spatial import cKDTree
    key = np.round(V * 4000).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    P = V[first].astype(np.float32)
    F = inv[T].astype(np.int32)
    keep = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])
    F = F[keep]
    if len(F) <= target:
        return T
    P2, F2 = fast_simplification.simplify(P, F, 1 - target / len(F))
    used = np.unique(T)
    tree = cKDTree(V[used])
    _, nn = tree.query(P2, k=8)
    cand = used[nn]
    outT = np.zeros_like(F2)
    cuv = UV[cand]  # (m,8,2)
    for i, f in enumerate(F2):
        best, bs = None, 1e9
        for a in range(4):
            ref = cuv[f[0], a]
            d1 = np.linalg.norm(cuv[f[1]] - ref, axis=1); d2 = np.linalg.norm(cuv[f[2]] - ref, axis=1)
            b, c = d1.argmin(), d2.argmin()
            s = d1[b] + d2[c] + np.linalg.norm(cuv[f[1], b] - cuv[f[2], c]) + a * 0.002
            if s < bs:
                bs, best = s, (cand[f[0], a], cand[f[1], b], cand[f[2], c])
        outT[i] = best
    return outT


def build(root, imp, name):
    cfg = C[name]
    body = Src(root, imp, cfg['body'])
    headsrc = Src(root, imp, cfg['head']) if 'head' in cfg else body
    S = cfg.get('size', 1024)
    half = S // 2
    extra = [p for p in body.parts if p not in ('body', 'head', 'opacity')]
    if not cfg.get('keep') and 'head' not in cfg:
        extra = [p for p in extra if p in ('equipment', 'stetoskop')]
    elif 'head' in cfg:
        extra = []
    hair = 'opacity' in headsrc.parts
    atlas_w, atlas_h = S, S
    A = np.zeros((atlas_h, atlas_w, 4), np.float32); A[..., 3] = 1
    Nm = np.zeros((atlas_h, atlas_w, 3), np.float32); Nm[...] = (0.5, 0.5, 0.7)
    # Atlas: body | head, and below them hair | extra when present.
    lower = hair or extra
    if not lower:
        atlas_h = half; A = A[:half].copy(); Nm = Nm[:half].copy()
    rects = {'body': (0, 0), 'head': (half, 0), 'opacity': (0, half)}
    slots = [('body', body), ('head', headsrc)] + ([('opacity', headsrc)] if hair else [])
    for i, e in enumerate(extra[:1]):
        slots.append((e, body)); rects[e] = (half, half)

    Vs, Ns, Us, Ws, Ts, Th = [], [], [], [], [], []
    base = 0
    for part, src in slots:
        T = src.tris(part)
        used, inv = np.unique(T, return_inverse=True)
        V, N, UV, W = src.V[used], src.N[used], src.UV[used].copy(), src.W[used]
        T = inv.reshape(-1, 3)
        if os.environ.get('MESH_ONLY'):
            u = np.clip(UV, 0.002, 0.998); x0, y0 = rects[part]
            Vs.append(V); Ns.append(N); Ws.append(W); Us.append(np.stack([(x0 + u[:, 0] * half) / atlas_w, (y0 + (1 - u[:, 1]) * half) / atlas_h], 1))
            (Th if part == 'opacity' else Ts).append(T + base); base += len(V); continue
        col = src.tex(part, 'color', half)
        nrm = src.tex(part, 'normal', half)
        if part != 'opacity':
            nrm = np.zeros((half, half, 3), np.float32) + np.array([0.5, 0.5, 1], np.float32) if nrm is None else nrm.copy()
            dyed = 'dye' in cfg and (part == 'body' or 'Military' in (cfg.get('head') or cfg['body']))
            nrm[..., 2] = roughness(part, col, src.tex(part, 'specular', half), UV, T, V, src.J, dyed)
        if part == 'body' and 'dye' in cfg:
            pos, mask = raster_attr(UV, T, V, half)
            col = dye(col, dilate(pos, mask), mask, src.J, cfg['dye'], 'Military' in cfg['body'])
            col = dilate(col, mask)
        if part == 'head' and 'dye' in cfg and 'Military' in (cfg.get('head') or cfg['body']):
            r, g, b = col[..., 0], col[..., 1], col[..., 2]
            cloth = ((r - b) < 0.06) & (lum(col) > 0.12)
            cloth[int(half * 0.6):, :int(half * 0.4)] = False
            L = cv2.GaussianBlur(lum(col), (0, 0), half / 80)
            new = hexc(cfg['dye']) * np.clip(L / 0.45, 0.6, 1.3)[..., None] * 0.85
            col = np.where(cloth[..., None], new, col)
        if part == 'head' and 'old' in cfg:
            pos, mask = raster_attr(UV, T, V, half)
            col = age(col, dilate(pos, mask), mask, src.eye, cfg['old'])
        if part == 'opacity':
            if 'old' in cfg:
                col = np.concatenate([silver(col, cfg['old']), col[..., 3:]], -1)
            m = (col[..., 3] > 0.3).astype(np.uint8)
            col = np.concatenate([dilate(col[..., :3], m), col[..., 3:]], -1)
        else:
            col = np.concatenate([col, np.ones_like(col[..., :1])], -1)
        x0, y0 = rects[part]
        A[y0:y0 + half, x0:x0 + half] = col
        if nrm is not None:
            Nm[y0:y0 + half, x0:x0 + half] = nrm
        u = np.clip(UV, 0.002, 0.998)
        # store with v down (image space)
        U2 = np.stack([(x0 + u[:, 0] * half) / atlas_w, (y0 + (1 - u[:, 1]) * half) / atlas_h], 1)
        Vs.append(V); Ns.append(N); Us.append(U2); Ws.append(W)
        (Th if part == 'opacity' else Ts).append(T + base)
        base += len(V)
    V, N, U, W = map(np.concatenate, (Vs, Ns, Us, Ws))
    T = np.concatenate(Ts)
    TH = np.concatenate(Th) if Th else np.zeros((0, 3), int)
    if os.environ.get('DETAIL_ONLY'):
        webp(cv2.resize(Nm, (atlas_w // 2, atlas_h // 2), interpolation=cv2.INTER_AREA), out(f'cast/{name}_n.webp'), 70, 0.1)
        print(name); return
    (V, N, U, W), TT = weld([V, N, U, W], np.concatenate([T, TH]))
    T, TH = TT[:len(T)], TT[len(T):]
    V = V.copy(); V[:, 1] = np.maximum(V[:, 1], 0)
    TL = lod(V, U, T, 2200)
    pk = Pack()
    meta = pack_mesh(pk, V, N, U, np.concatenate([T, TH, TL]), W)
    meta.update(r=[T.size, TH.size, TL.size], J=[round(float(v), 4) for v in body.J.ravel()], FJ=[round(float(v), 4) for v in headsrc.FJ.ravel()],
                eye=[round(float(v), 3) for v in headsrc.eye], f=int('Female' in cfg['body']))
    pk.save(out(f'cast/{name}.bin'), meta)
    if os.environ.get('MESH_ONLY'):
        print(name, len(V), len(T)); return
    webp(A if hair else A[..., :3], out(f'cast/{name}.webp'), 78, 0.16)
    n2 = cv2.resize(Nm, (atlas_w // 2, atlas_h // 2), interpolation=cv2.INTER_AREA)
    webp(n2, out(f'cast/{name}_n.webp'), 70, 0.1)
    print(name, len(V), len(T), len(TH), len(TL))


if __name__ == '__main__':
    from multiprocessing import Pool
    root, imp = sys.argv[1:3]
    names = sys.argv[3:] or list(C)
    with Pool(4) as p:
        p.starmap(build, [(root, imp, n) for n in names])
