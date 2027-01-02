# Turns a work coverall into a flight suit the game recolours.
#   <name>_b.webp   R shading, G cloth, B trim (zip, cuffs, collar)
#   <name>_bn.webp  normal xy, roughness
#   <name>_c.webp   the original colours, for hands and boots
import numpy as np, cv2


def suit(name, P, T, UV, W, rest, f, out, lib, kind='blue'):
    rd, rs, save, lum, ss, raster, dilate = (lib[k] for k in ('rd', 'rs', 'save', 'lum', 'ss', 'raster', 'dilate'))
    B = 1536 if name == 'suit_m' else 1024; K = B / 1024
    bc = rs(rd(f('body_color')), B); bn = rs(rd(f('body_normal')), B)
    # rest space as the game sees it: x left, y up, z forward
    X = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1).astype(np.float32)
    fn = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); N = np.zeros_like(X)
    for k in range(3): np.add.at(N, T[:, k], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    hand = W[:, [9, 13]].sum(1); arm = W[:, [7, 8, 11, 12]].sum(1); leg = W[:, 14:22].sum(1)
    attrs = np.c_[X, N, hand, arm, leg].astype(np.float32)
    R = 768
    bp, cov = raster(X, T, UV, R, attrs); bp = dilate(bp, cov, 10)
    bp = cv2.resize(bp, (B, B), interpolation=cv2.INTER_LINEAR); cov = cv2.resize(cov, (B, B))
    x, y, z, nx, ny, nz, hw, aw, lw = [bp[..., i] for i in range(9)]
    rest = np.array(rest)[:, :3]
    neck, sh, el, wr, hip, knee = rest[4], rest[7], rest[8], rest[9], rest[0], rest[15]

    skin = ss(0.35, 0.6, hw)
    feet = ss(0.14, 0.11, y)
    cloth = ((1 - skin) * (1 - feet)).astype(np.float32)
    l = lum(bc)
    inside = (cloth > 0.9) & (cov > 0.5)
    if kind == 'blue':
        blue = ss(0.03, 0.10, bc[..., 2] - bc[..., 0])
        ref = float(np.median(l[inside & (blue > 0.9)]))
        raw = l / ref
        # paint out reflective bands, badges and lettering
        bad = ((blue < 0.8) | (raw > 1.9) | (raw < 0.35)) & (cloth > 0.1)
        bad = cv2.dilate(bad.astype(np.uint8), np.ones((int(9 * K),) * 2, np.uint8))
        small = 512
        img = (np.clip(cv2.resize(raw, (small, small), interpolation=cv2.INTER_AREA), 0, 2) * 120).astype(np.uint8)
        msk = (cv2.resize(bad.astype(np.float32), (small, small)) > 0.05).astype(np.uint8)
        filled = cv2.resize(cv2.inpaint(img, msk, 6, cv2.INPAINT_TELEA).astype(np.float32) / 120, (B, B), interpolation=cv2.INTER_CUBIC)
        soft = cv2.GaussianBlur(bad.astype(np.float32), (0, 0), 2 * K)
        raw = raw * (1 - soft) + filled * soft
    else:
        ref = float(np.median(l[inside])); raw = l / ref; soft = np.zeros_like(l)

    blur = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s * K)
    # keep folds and seams, drop the broad blotches of the source
    raw = np.clip(raw, 0.3, 1.8).astype(np.float32)
    wgt = (cov > 0.3).astype(np.float32) * cloth
    def mblur(a, s): return blur(a * wgt, s) / np.maximum(blur(wgt, s), 1e-3)
    broad, mid = mblur(raw, 40), mblur(raw, 10)
    shade = 1 + (raw - mid) * 0.75 + (mid - broad) * 0.6 + (broad - 1) * 0.35
    # creases read from the normal map
    nxy = bn[..., :2] * 2 - 1
    curv = cv2.Sobel(nxy[..., 0], cv2.CV_32F, 1, 0, ksize=3) - cv2.Sobel(nxy[..., 1], cv2.CV_32F, 0, 1, ksize=3)
    cav = blur(curv, 1.5)
    shade = shade * (1 + np.clip(cav * 0.25, -0.18, 0.12))

    height = np.zeros_like(l); trim = np.zeros_like(l); rough = np.full_like(l, 0.82)
    front = ss(0.1, 0.5, nz) * (1 - ss(0.3, 0.6, aw)); back = ss(-0.1, -0.5, nz) * (1 - ss(0.3, 0.6, aw))
    ax = np.abs(x)
    def line(d, w=0.0018): return ss(w * 1.8, w * 0.6, np.abs(d))
    def seam(d, m, k=1.0):
        nonlocal shade, height
        g = line(d) * m * k; lip = line(np.abs(d) - 0.005, 0.002) * m * k
        stitch = line(np.abs(d) - 0.008, 0.0009) * m * k * (np.sin((x + y + z) * 900) > 0)
        shade = shade * (1 - 0.38 * g) * (1 + 0.07 * lip) * (1 - 0.12 * stitch); height = height - g + 0.3 * lip
    def panel(m, k=0.9, lift=0.6):
        nonlocal shade, height
        m = m.astype(np.float32); e = np.clip(np.abs(blur(m, 1.6) - m) * 3, 0, 1)
        shade = shade * (1 - (1 - k) * m) * (1 - 0.3 * e); height = height + lift * blur(m, 1.2) - 0.6 * e
    def box(cx, cy, w, h, r=0.006):
        qx, qy = np.abs(x - cx) - w / 2 + r, np.abs(y - cy) - h / 2 + r
        d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
        return ss(0.0015, -0.0015, d), d

    top = neck[1]; chest = sh[1] - 0.1; waist = hip[1] + 0.14
    torso = (1 - ss(0.3, 0.6, aw)) * (1 - ss(0.4, 0.7, lw))
    # zip down the front with a placket
    zr = front * ss(hip[1] - 0.06, hip[1] - 0.03, y) * torso * ss(top - 0.02, top - 0.05, y)
    teeth = (np.sin(y * 1400) * 0.5 + 0.5)
    zipm = ss(0.006, 0.004, ax) * zr * ss(top - 0.03, top - 0.06, y)
    trim = np.maximum(trim, zipm * (0.75 + 0.25 * teeth)); height += zipm * (0.5 + 0.4 * teeth); rough -= zipm * 0.4
    seam(ax - 0.018, zr, 0.8)
    # breast pockets with flaps
    for s in (1, -1):
        m, d = box(s * 0.095, chest - 0.07, 0.105, 0.12); panel(m * front, 0.95)
        fl, _ = box(s * 0.095, chest - 0.022, 0.112, 0.035); panel(fl * front, 0.9, 1.0)
        shade = shade * (1 - 0.25 * line(y - (chest - 0.044), 0.004) * m * front)
    # elastic waist
    wm = ss(0.03, 0.024, np.abs(y - waist)) * torso
    gather = np.sin(np.arctan2(x, z) * 160) * 0.5 + 0.5
    shade = shade * (1 - wm * (0.1 + 0.12 * gather)); height += wm * gather * 0.8
    seam(np.abs(y - waist) - 0.03, torso, 0.7)
    # shoulder yoke
    yoke = ss(sh[1] + 0.0, sh[1] + 0.006, y - ax * 0.12) * torso
    panel(yoke, 0.86, 0.3)
    # collar
    col = ss(top - 0.035, top - 0.025, y + np.clip(-z - 0.02, -0.1, 0.1) * -0.3) * ss(0.13, 0.11, ax)
    shade = shade * (1 - 0.12 * blur(col, 3))
    # back seam and vent
    seam(x, back * torso * ss(waist, waist + 0.05, y), 0.6)
    # sleeves: cuffs and a pen pocket on the left forearm
    def along(a, b):
        q = np.stack([ax, y, z], -1); d = b - a; L = np.linalg.norm(d); t = ((q - a) @ d) / (L * L); return t, L
    t2, L2 = along(el, wr); t1, L1 = along(sh, el)
    am = ss(0.4, 0.7, aw)
    cuff = ss(0.80, 0.82, t2) * am
    rib = np.sin(np.arctan2(z - wr[2], y - wr[1]) * 60) * 0.5 + 0.5
    trim = np.maximum(trim, cuff * 0.9); shade = shade * (1 - cuff * 0.15 * rib); height += cuff * rib * 0.5
    seam((t1 - 0.12) * L1, am, 0.8)
    pen = ss(0.25, 0.27, t2) * ss(0.62, 0.6, t2) * ss(0.035, 0.03, np.abs(z - el[2] - 0.03)) * (x > 0) * am
    panel(pen, 0.92); trim = np.maximum(trim, pen * line(z - el[2] - 0.03, 0.002))
    # legs: thigh pockets, knee panels, ankle cuffs
    lm = ss(0.4, 0.7, lw); outer = ss(0.0, 0.5, nx * np.sign(x))
    th = ss(knee[1] + 0.12, knee[1] + 0.125, y) * ss(knee[1] + 0.3, knee[1] + 0.295, y) * ss(0.075, 0.07, np.abs(z - knee[2])) * outer * lm
    panel(th, 0.93); trim = np.maximum(trim, th * line(y - (knee[1] + 0.27), 0.003))
    kn = ss(0.09, 0.085, np.abs(y - knee[1])) * ss(0.2, 0.5, nz) * lm
    panel(kn, 0.9, 0.5)
    for o in (-0.03, 0, 0.03): seam(y - knee[1] - o, kn, 0.5)
    ank = ss(0.19, 0.185, y) * lm
    trim = np.maximum(trim, ank * 0.9)

    shade = np.clip(shade, 0.35, 1.5)
    # relief of the tailoring, added to the source normals
    h = blur(height, 0.8)
    gx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3) * 0.35 * K; gy = cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3) * 0.35 * K
    n2 = nxy * (1 - soft[..., None] * 0.6) * 1.1 + np.stack([-gx, gy], -1) * cloth[..., None]
    n2 = np.clip(n2, -0.95, 0.95) * 0.5 + 0.5
    rough = np.where(skin > 0.5, 0.5, np.where(feet > 0.5, 0.6, rough))
    save(np.stack([shade / 1.6, cloth, np.clip(trim, 0, 1) * cloth], -1), f'{out}/{name}_b.webp', 90)
    # boots become plain dark booties
    c = bc.copy(); boot = (np.clip(l / max(float(np.median(l[(feet > 0.5) & (cov > 0.5)])) if ((feet > 0.5) & (cov > 0.5)).any() else 0.3, 0.05), 0.4, 1.8) * 0.2)[..., None] * np.array([0.95, 0.97, 1.05])
    c = c * (1 - feet[..., None]) + boot * feet[..., None]
    c = c * (1 - cloth[..., None]) + 0.5 * cloth[..., None]
    save(rs(c, 1024), f'{out}/{name}_c.webp', 80)
    save(np.dstack([n2, rough]), f'{out}/{name}_bn.webp', 86)
