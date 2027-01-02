"""Prepares the base bodies (Microsoft Rocketbox, MIT, already fitted to the shared rig)
and bakes a garment mask for each so one body can dress many characters.
Mask R: region id * 32.  0 skin, 1 coat, 2 legs, 3 boots, 4 hands, 5 hair, 6 eyes, 7 shirt.
Mask G: soft coverage of hair, so dyed hair keeps a natural hairline.
Per-region median luminance travels in the pack header. The spare byte beside each
normal holds how far that vertex follows the jaw when the character speaks."""
import os, json, shutil
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra, connected_components
from scipy.spatial import cKDTree
from pack import body, Pack, BASE, OUT, VDT

BODIES = {'m1': 'vale', 'm2': 'agent', 'm3': 'bram', 'm4': 'civ0', 'm5': 'civ2', 'm6': 'wfoe2', 'm7': 'gunner', 'm8': 'wvale',
          'f1': 'ines', 'f2': 'juno', 'f3': 'civ3', 'f4': 'civ5', 'f5': 'shade', 'arm': 'brute'}
os.makedirs(OUT + '/cast', exist_ok=True)


def raster(b, W, H, tris):
    pos = np.zeros((H, W, 3), np.float32); bone = np.full((H, W), -1, np.int16)
    dom = b['j'][np.arange(len(b['j'])), b['w'].argmax(1)]
    uv = b['UV'] * [W, H]
    for t in tris:
        p = uv[t]; x0, y0 = np.maximum(np.floor(p.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int) + 1, [W - 1, H - 1])
        if x1 < x0 or y1 < y0: continue
        ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1] + 0.5
        a, c, d = p
        den = (c[1] - d[1]) * (a[0] - d[0]) + (d[0] - c[0]) * (a[1] - d[1])
        if abs(den) < 1e-9: continue
        w0 = ((c[1] - d[1]) * (xs - d[0]) + (d[0] - c[0]) * (ys - d[1])) / den
        w1 = ((d[1] - a[1]) * (xs - d[0]) + (a[0] - d[0]) * (ys - d[1])) / den
        w2 = 1 - w0 - w1
        ins = (w0 > -.02) & (w1 > -.02) & (w2 > -.02)
        if not ins.any(): continue
        P = b['P'][t]
        q = w0[..., None] * P[0] + w1[..., None] * P[1] + w2[..., None] * P[2]
        sub = pos[y0:y1 + 1, x0:x1 + 1]; sub[ins] = q[ins]
        bone[y0:y1 + 1, x0:x1 + 1][ins] = dom[t[0]]
    return pos, bone


def sm(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)

def shells(tris, nv):
    _, comp = connected_components(coo_matrix((np.ones(len(tris) * 2), (tris[:, :2].ravel(), tris[:, 1:].ravel())), shape=(nv, nv)), directed=False)
    return comp


def jaw(b, tris):
    """How far each vertex follows the jaw. Distance over the surface parts the lips; teeth move whole."""
    P = b['P']; e = np.array(b['meta']['eye']); k = .85 if b['meta']['f'] else 1.0; tris = tris.astype(int)
    # the mouth's inside: small shells textured from the strip below the face
    comp = shells(tris, len(P)); tc = comp[tris[:, 0]]; inner = {}
    for c in np.unique(tc):
        vs = np.unique(tris[tc == c]); q = (P[vs].mean(0) - [0, e[1], e[2]]) / k
        if len(vs) < 200 and abs(q[0]) < .03 and -.1 < q[1] < -.05 and -.03 < q[2] < .04 and b['UV'][vs, 0].mean() < .12: inner[c] = (vs, q[1])
    teeth = sorted(sorted(inner, key=lambda c: -len(inner[c][0]))[:2], key=lambda c: -inner[c][1])
    my = (inner[teeth[0]][1] + inner[teeth[1]][1]) / 2 if len(teeth) == 2 else -.075
    outer = tris[~np.isin(tc, list(inner))]
    _, w = np.unique(np.round(P * 4000).astype(int), axis=0, return_inverse=True); w = w.ravel(); nw = w.max() + 1
    Q = np.zeros((nw, 3)); Q[w] = P; T = w[outer]
    E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); E = E[E[:, 0] != E[:, 1]]
    G = coo_matrix((np.linalg.norm(Q[E[:, 0]] - Q[E[:, 1]], axis=1) + 1e-6, (E[:, 0], E[:, 1])), shape=(nw, nw)).tocsr()
    used = np.zeros(nw, bool); used[T.ravel()] = True
    x = np.abs(Q[:, 0]) / k; y = (Q[:, 1] - e[1]) / k; z = (Q[:, 2] - e[2]) / k
    near_lip = used & (x < .008) & (np.abs(y - my) < .012)
    front = z[near_lip].max() if near_lip.any() else .035
    up = np.where(used & (x < .014) & (y > my + .012) & (y < my + .03) & (z > front - .02))[0]
    lo = np.where(used & (x < .014) & (y < my - .022) & (y > my - .05) & (z > front - .03))[0]
    if not len(up) or not len(lo): return np.zeros(len(P)), my
    du = np.minimum(dijkstra(G, False, up, min_only=True, limit=.2), .2); dl = np.minimum(dijkstra(G, False, lo, min_only=True, limit=.2), .2)
    side = sm(-.004, .004, (du - dl) / k); geo = sm(my + .012, my - .025, y)
    near = sm(.04, .022, x) * sm(-.03, -.01, z)
    s = geo + (side - geo) * near
    # fade toward the hinge under the ear and down the throat
    out = np.where(used, s * sm(-.085, -.03, z) * sm(my + .06, my, y) * sm(my - .085, my - .055, y), 0)[w]
    for c, (vs, cy) in inner.items():
        if c in teeth: out[vs] = 0. if c == teeth[0] else 1.
        else: out[vs] = sm(my + .008, my - .008, (P[vs, 1] - e[1]) / k) * .9
    return out, my


info = {}
for name, src in BODIES.items():
    b = body(src); m = b['meta']
    if src == 'agent':  # take off the sunglasses and the loose fringe
        for k in ('solid', 'lod'):
            uv = b['UV'][b[k]].mean(1); b[k] = b[k][~((uv[:, 0] < .3) & (uv[:, 1] > .87))]
        b['cut'] = b['cut'][:0]; b['lodcut'] = b['lodcut'][:0]
        m['r'] = [b[k].size for k in ('solid', 'cut', 'lod', 'lodcut')]
    im = Image.open(f'{BASE}/cast/{src}.webp').convert('RGBA')
    W = 384; H = im.size[1] * 384 // im.size[0]
    col = np.asarray(im.resize((W, H), Image.BILINEAR)).astype(np.float32) / 255
    pos, bone = raster(b, W, H, b['solid'])
    _, cb = raster(b, W, H, b['cut']) if len(b['cut']) else (None, np.full((H, W), -1))
    J = b['J']; x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]; ax = np.abs(x)
    r, g, bl = col[..., 0], col[..., 1], col[..., 2]
    lum = col[..., :3] @ np.array([.3, .59, .11], np.float32)
    eye = np.array(m['eye'])
    head = bone == 5
    # reference skin from the cheeks
    cheek = head & (np.abs(ax - .04) < .02) & (np.abs(y - (eye[1] - .04)) < .02) & (z > eye[2] - .03)
    ref = np.median(col[cheek][:, :3], 0) if cheek.any() else np.array([.7, .5, .4])
    chroma = col[..., :3] / (col[..., :3].sum(2, keepdims=True) + 1e-3); rc = ref / ref.sum()
    rl = ref @ np.array([.3, .59, .11])
    skin = (np.abs(chroma - rc).sum(2) < .09) & (lum > rl * .45) & (lum < rl * 1.5)

    reg = np.ones((H, W), np.uint8)
    hip = J[0, 1]; hand = J[9, 0]
    reg[(y < hip + .02) & (ax < .3)] = 2
    if src in ('vale', 'agent', 'juno'):  # long jackets reach the thigh
        reg[(y < hip + .02) & (y > hip - .12) & (ax < .3)] = 1
    reg[y < .42] = 3
    hands = ax > hand - .01
    reg[hands] = 4
    if src in ('vale', 'juno', 'agent'):
        shirt = (ax < .06) & (y > hip + .25) & (z > .03) & (bone <= 4)
        med = np.median(col[(bone >= 1) & (bone <= 3) & (ax > .09) & (ax < .16)][:, :3], 0)
        reg[shirt & (np.abs(col[..., :3] - med).sum(2) > .35)] = 7
    neck = (bone == 4) | ((bone == 3) & (y > J[4, 1] - .12) & (ax < .1))
    reg[neck & skin] = 0
    if src in ('civ3', 'civ5', 'shade', 'civ0', 'civ2'):
        reg[(bone >= 0) & (bone <= 17) & skin & ~hands & (src in ('shade', 'civ3', 'civ5'))] = 0
    # head: how far each texel sits from skin toward the colour of the crown
    k = .85 if m['f'] else 1.0; hy = (y - eye[1]) / k; hz = (z - eye[2]) / k; hx = ax / k
    crown = head & ((hy > .085) if src != 'civ0' else ((hx > .06) & (hy > .03) & (hy < .07) & (hz < -.08)))
    href = np.median(col[crown][:, :3], 0) if crown.any() else np.array([.1, .08, .06])
    def feat(c): return np.concatenate([c / (c.sum(-1, keepdims=True) + .05) * 2.2, (c @ np.array([.3, .59, .11], np.float32))[..., None] * 1.2], -1)
    fs, fh, fc = feat(ref), feat(href), feat(col[..., :3]); ax_ = fh - fs
    proj = ((fc - fs) @ ax_) / max(float(ax_ @ ax_), 1e-3)
    long_hair = src in ('ines', 'civ3', 'shade')
    matte = sm(.15, .45, proj) if long_hair else sm(.3, .7, proj)
    # never the middle of the face, the ears or the throat
    core = (hx < (.05 if long_hair else .058)) & (hy < (.012 if long_hair else .035)) & (hy > (-.3 if long_hair else -.13)) & (hz > (-.09 if long_hair else -.05))
    ear = (hx > .065) & (hy > -.055) & (hy < .015) & (hz < -.085) & (hz > -.125) & (not long_hair)
    zone = head & (hy > (-.3 if long_hair else -.09)) & ~core & ~ear
    if not long_hair: zone &= ~((hz > -.05) & (hy < .0)) & ~((hy < -.04) & (hz > -.13))
    else:
        matte = np.maximum(matte, ndimage.grey_closing(matte, size=5) * .9)
        matte = np.where(head & (hy < -.02) & (hz > -.07) & (hx < .062), 0, matte)
    matte = np.where(zone, matte, 0)
    if src == 'civ0': matte = np.where(zone & (hy < .1), sm(.35, .7, proj), 0)
    elif not long_hair: matte = np.maximum(matte, (head & (hy > .1)) * 1.0)
    if src in ('wfoe2', 'wvale', 'brute'): matte = matte * 0  # caps
    matte = ndimage.gaussian_filter(matte.astype(np.float32), .8) * head
    hair = matte > .5
    reg[head] = 0; reg[hair] = 5
    if src == 'brute':
        reg[head] = 1; reg[head & (z > eye[2] - .05) & (np.abs(y - eye[1]) < .03) & (ax < .07)] = 0
    # eyeballs: small separate shells around the eye centres
    t = b['solid'].astype(int); nv = len(b['P'])
    comp = shells(t, nv)
    tc = comp[t[:, 0]]; et = []
    for c in np.unique(tc):
        vs = np.unique(t[tc == c]); q = b['P'][vs].copy(); q[:, 0] = np.abs(q[:, 0])
        if len(vs) < 400 and np.linalg.norm(q.mean(0) - (eye + [0, 0, .01])) < .03 and np.ptp(q, 0).max() < .05: et.append(t[tc == c])
    if et:
        _, eb = raster(b, W, H, np.concatenate(et)); reg[eb >= 0] = 6
    reg[(cb >= 0) & (bone < 0)] = 5; matte = np.where((cb >= 0) & (bone < 0), 1., matte)
    matte = np.where(reg == 6, 0, matte)
    valid = (bone >= 0) | (cb >= 0)
    # bleed outward
    idx = ndimage.distance_transform_edt(~valid, return_distances=False, return_indices=True)
    reg = reg[idx[0], idx[1]]; matte = matte[idx[0], idx[1]]
    means = [round(float(np.median(lum[(reg == k) & valid])), 3) if ((reg == k) & valid).sum() > 10 else .3 for k in range(8)]
    Image.fromarray(np.dstack([reg * 32, np.round(matte * 15) * 17, reg * 0]).astype(np.uint8)).save(f'{OUT}/cast/{name}_m.png', optimize=True)
    if im.size[0] > 768: im.resize((768, im.size[1] * 768 // im.size[0]), Image.LANCZOS).save(f'{OUT}/cast/{name}.webp', quality=84, method=5)
    else: shutil.copy(f'{BASE}/cast/{src}.webp', f'{OUT}/cast/{name}.webp')
    shutil.copy(f'{BASE}/cast/{src}_n.webp', f'{OUT}/cast/{name}_n.webp')
    # repack
    if len(b['cut']):  # hair cards shade as one volume around the skull
        cv = np.unique(np.concatenate([b['cut'], b['lodcut']]).ravel()); cv = cv[b['P'][cv, 1] > eye[1] - .3]
        c = np.array([0, eye[1] + .01, eye[2] - .09]); d = b['P'][cv] - c; d[:, 1] = np.maximum(d[:, 1], -.03) + .03
        d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-6
        b['N'] = b['N'].copy(); b['N'][cv] = d
    v = np.zeros(len(b['P']), VDT)
    v['p'][:, :3] = np.round(b['P'] / m['sc'] * 32767); v['n'][:, :3] = np.round(b['N'] * 127); v['uv'] = np.round(b['UV'] * 65535)
    if src != 'brute':
        jw, my = jaw(b, b['solid'])
        hi = np.unique(b['solid']); rest = np.setdiff1d(np.arange(len(b['P'])), hi)
        if len(rest):
            dist, nn = cKDTree(b['P'][hi]).query(b['P'][rest]); jw[rest] = np.where(dist < .02, jw[hi][nn], 0)
        jw[np.setdiff1d(np.unique(b['cut']), hi)] = 0
        v['n'][:, 3] = np.round(jw * 127)
    v['j'] = b['j']; v['w'] = np.round(b['w'] * 255)
    pk = Pack(J=m['J'], eye=m['eye'], f=m['f'], sc=m['sc'], n=m['n'], r=m['r'], mean=means, calm=1 if src in ('wfoe2', 'wvale', 'bram', 'agent') else 0)
    pk.meta['v'] = pk.add(v.view(np.uint8).ravel())
    pk.meta['i'] = pk.add(np.concatenate([b['solid'], b['cut'], b['lod'], b['lodcut']]).ravel().astype('<u2'))
    pk.save(f'cast/{name}.bin')
    print(name, src, {k: int(((reg == k) & valid).sum()) for k in range(8)})
