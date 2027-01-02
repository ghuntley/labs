"""Named roles seen in close-up. Each gets a body of its own, a sculpted face, hands with knuckles and
nails, groomed hair and finer cloth, packed on its own so the whole figure draws in a few calls.

A module in heroes/ defines build(); see heroes/doris.py."""
import os, sys, math, json, copy
import numpy as np
from scipy.spatial import cKDTree
from roles import *
import roles, gear, costume, wardrobe, hair as hairlib
import sculpt, groom, grooms, gowns, beards, faces
from faces import visage, makeup, lipstick, weathered, wrinkles3, FINE, LEAN
from sculpt import Sculptor, skin3, face3, late, g2, sline, landmarks

HEADONLY = bool(os.environ.get('FOLK_HEAD'))
FACE_LODS = ((0.5, 0.015, 3400), (0.25, 0.06, 1500))
BODY_LODS = ((0.5, 0.02, 4200), (0.22, 0.08, 1800))


# ====================================================================== hands
def fine_hand(body, L=0.19, W=0.085, T=0.03, nf=4, flen=1.0, fr=1.0, thumb=1.0, spread=1.2, tris=950, wrist=None, knuckle=1.0, curl=0.18, tip=0.8, square=0.0, web=1.0, tendon=0.5, **_):
    """Left hand with jointed fingers, knuckles, tendons and a wrist bone. Same frame as body.hand()."""
    sk = body.sk; o = sk['hand_l']; c = Clay(); pl = L * 0.50; fl = (L - pl) * flen; k = T * 0.35; X, Y, Z = np.eye(3); wr = wrist or W * 0.36
    c.ell(o + X * pl * 0.52, (pl * 0.56, T * 0.50, W * 0.50), k=k, tag='hand_l', e=2.4 + square)
    c.cone(o - X * pl * 0.25, o + X * pl * 0.3, wr, W * 0.40, k=k * 1.5, tag='hand_l', flat=(1.0, max(0.55, T * 0.62 / (W * 0.40))), up=(0, 1, 0))
    c.ell(o + A(pl * 0.32, -T * 0.22, W * 0.26), (pl * 0.30, T * 0.42, W * 0.24), k=k, tag='hand_l')
    c.ell(o + A(pl * 0.40, -T * 0.18, -W * 0.28), (pl * 0.32, T * 0.36, W * 0.18), k=k, tag='hand_l')
    c.ell(o + A(pl * 0.62, -T * 0.62, 0), (pl * 0.2, T * 0.22, W * 0.18), k=k, mode='sub')          # hollow of the palm
    c.ball(o + A(-pl * 0.02, T * 0.22, -wr * 0.62), T * 0.24, k=k * 0.8, tag='hand_l')               # wrist bone
    r1 = W / nf * 0.5 * fr; lens = [0.94, 1.0, 0.95, 0.78]; zs = (0.5 - (np.arange(4) + 0.5) / 4) * W * 0.98
    fingers = []
    for i in range(4):
        z = zs[i]; ln = fl * lens[i] * 1.08
        base = o + A(pl * (0.93 - 0.10 * abs(z) / W - (0.04 if i == 3 else 0)), T * 0.02, z * 0.92)
        ci = curl * (0.8 + 0.2 * i); d = norm(A(1, -ci, z / W * 0.16 * spread)); rr = r1 * (1.0 if i < 3 else 0.88) * (1.04 - 0.04 * i)
        d2 = norm(d + A(0, -ci * 1.1, 0)); j1 = base + d * ln * 0.48; j2 = j1 + d2 * ln * 0.28; e = j1 + d2 * (ln * 0.52 - rr * tip)
        b1, b2 = ('index1', 'index2') if i == 0 else ('fingers1', 'fingers2')
        c.cone(base - d * pl * 0.25, base + d * ln * 0.12, rr * 1.02, rr, k=k * 0.9 * web, tag='hand_l')
        c.cone(base, j1, rr * 0.97, rr * 0.88, k=rr * 0.25, tag=f'{b1}_l#{i}', flat=(1.0, 0.92), up=(0, 1, 0))
        c.cone(j1, j2, rr * 0.90, rr * 0.82, k=rr * 0.25, tag=f'{b2}_l#{i}')
        c.cone(j2, e, rr * 0.83, rr * tip, k=rr * 0.25, tag=f'{b2}_l#{i}')
        c.ball(base + Y * rr * 0.3 - d * rr * 0.2, rr * (0.78 + 0.1 * knuckle), k=rr * 0.6, tag='hand_l')
        c.ball(j1 + Y * rr * 0.12, rr * (0.86 + 0.08 * knuckle), k=rr * 0.5, tag=f'{b1}_l#{i}')
        if tendon: c.cone(o + A(pl * 0.15, T * 0.40, z * 0.3), base + A(-rr, T * 0.36, 0), rr * 0.22 * tendon + 0.001, rr * 0.3 * tendon + 0.001, k=rr * 0.5, tag='hand_l')
        fingers.append(dict(j=[base, j1, j2, e], r=rr, tip=rr * tip, up=Y))
    tb = o + A(pl * 0.22, -T * 0.18, W * 0.36); td = norm(A(0.72, -0.22 - curl, 0.66)); tl = L * 0.40 * thumb; tr = r1 * 1.12
    t1 = tb + td * tl * 0.5; td2 = norm(A(0.9, -0.2 - curl, 0.42)); t2 = t1 + td2 * (tl * 0.55 - tr * 0.6)
    c.cone(tb - td * tl * 0.1, t1, tr * 1.35, tr * 1.0, k=k, tag='thumb1_l#t'); c.cone(t1, t2, tr * 0.98, tr * tip, k=tr * 0.25, tag='thumb2_l#t')
    c.ball(t1, tr * 1.02, k=tr * 0.5, tag='thumb1_l#t')
    fingers.append(dict(j=[tb, t1, t2], r=tr, tip=tr * tip, up=norm(A(0, 0.8, 0.6))))
    sk.set('index1_l', fingers[0]['j'][0]); sk.set('index2_l', fingers[0]['j'][1])
    sk.set('fingers1_l', np.mean([f['j'][0] for f in fingers[1:4]], 0)); sk.set('fingers2_l', np.mean([f['j'][1] for f in fingers[1:4]], 0))
    sk.set('thumb1_l', tb); sk.set('thumb2_l', t1)
    m = c.mesh(r1 / 5, tris=tris).largest()
    sk.from_clay(m, c, soft=r1 * 0.45, it=3, alias={n: n.split('#')[0] for n in c.tags})
    sk.mixw(m, 'forearm_l', sstep(pl * 0.12, -pl * 0.2, m.v[:, 0] - o[0]) * 0.8)
    m.a['palm'] = sstep(0.1, -0.6, m.n[:, 1]); m.fill('p1', 0.3)
    m.a['knuck'] = np.exp(-((m.v[:, 0] - (o[0] + pl * 0.93)) / (r1 * 1.2)) ** 2) * sstep(0, 0.7, m.n[:, 1])
    return m, dict(fingers=fingers, wr=wr, c=c, r=r1, pl=pl, o=o, W=W, T=T, L=L, grip=o + A(pl * 0.72, -T * 0.5 - r1 * 0.9, 0))


def hand_skin(col, info, nail=None, nailA=0.75, age=0.0, grime=0.0, veins=0.5, dens=1.6, extra=(), **kw):
    """Hand paint evaluated per texel: crisp nails, creased knuckles, palm lines, veins."""
    c = rgb(col); red = c * A(1.02, 0.82, 0.80); pale = np.clip(c * A(1.08, 1.06, 1.06) + 0.02, 0, 1); nc = rgb(nail) if nail is not None else lerp(c, rgb('#f0c8c0'), 0.55)
    o, pl, W, T = info['o'], info['pl'], info['W'], info['T']; s = info['L'] / 0.19
    def P(t):
        Q = t.P * A(1, 1, 1); Q[:, 0] = np.abs(Q[:, 0]); N = t.N * A(1, 1, 1); N[:, 0] *= np.sign(t.x + 1e-9)
        t.keep = True
        n1 = fbm(Q, 40, 3, 5); t.mul(1 + 0.03 * n1 + 0.02 * fbm(Q, 200, 2, 6)); t.mix(red, np.clip(n1, 0, 1) * 0.25)
        palm = sstep(0.1, -0.6, N[:, 1]); back = sstep(0.2, 0.7, N[:, 1]); t.mix(pale, palm * 0.45)
        kn = np.zeros(t.n); cr = np.zeros(t.n); nl = np.zeros(t.n); rim = np.zeros(t.n); tipw = np.zeros(t.n); free = np.zeros(t.n)
        for f in info['fingers']:
            J, r = f['j'], f['r']
            for j in range(len(J) - 1):
                a, b = J[j], J[j + 1]; d = norm(b - a); up = norm(f['up'] - d * (f['up'] @ d)); q = Q - a; al = q @ d; rad = q - np.outer(al, d); dist = np.linalg.norm(rad, axis=1)
                near = sstep(r * 1.7, r * 1.2, dist); hgt = rad @ up
                kn = np.maximum(kn, near * np.exp(-(al / (r * 1.1)) ** 2) * sstep(-0.2, 0.6, hgt / r))
                cr = np.maximum(cr, near * np.exp(-(al / (r * 0.7)) ** 2) * (0.5 + 0.5 * np.sin(al / r * 16)) * (0.4 + 0.6 * np.abs(hgt / r).clip(0, 1)))
            e = J[-1]; rr = f['tip']; q = Q - (e + d * rr * 0.05); al = q @ d; rad = q - np.outer(al, d); hgt = rad @ up; sd = np.linalg.norm(rad - np.outer(hgt, up), axis=1)
            sh = np.hypot(sd / (rr * 0.72), np.minimum(al + rr * 0.35, 0) / (rr * 1.05)); on = sstep(rr * 0.2, rr * 0.5, hgt) * (np.linalg.norm(q, axis=1) < rr * 2.2)
            m_ = sstep(1.05, 0.9, sh) * on; nl = np.maximum(nl, m_); rim = np.maximum(rim, np.exp(-((sh - 1.08) / 0.12) ** 2) * on); free = np.maximum(free, m_ * sstep(rr * 0.45, rr * 0.7, al))
            tipw = np.maximum(tipw, np.exp(-(np.linalg.norm(q, axis=1) / (rr * 2.5)) ** 2))
        t.mix(red, kn * 0.5); t.mix(red, tipw * 0.4)
        t.h = t.h - cr * 0.0004 * s * (1 + age); t.mul(1 - cr * 0.10 * (1 + age * 0.5))
        # palm creases
        q = (Q - o) / A(pl, T, W); inpalm = palm * sstep(1.05, 0.9, q[:, 0]) * sstep(0.1, 0.25, q[:, 0])
        l1 = np.exp(-((q[:, 0] - (0.74 + 0.12 * q[:, 2] * 2)) / 0.018) ** 2) * sstep(0.45, 0.1, q[:, 2])
        l2 = np.exp(-((np.hypot(q[:, 0] - 0.3, q[:, 2] - 0.42) - 0.36) / 0.018) ** 2)
        pc = np.maximum(l1, l2) * inpalm; t.h = t.h - pc * 0.0006 * s; t.mul(1 - pc * 0.14)
        if veins:
            v = sstep(0.06, 0.0, np.abs(fbm(Q * A(0.35, 1, 1), 70, 2, 12))) * back * sstep(0.0, 0.2, q[:, 0]) * sstep(0.85, 0.6, q[:, 0]) * veins
            t.mix(c * A(0.9, 0.95, 1.02), v * 0.5); t.h = t.h + v * 0.0005 * s
        if age:
            w = worley(Q, 160, 4); t.mix(c * A(0.8, 0.68, 0.6), (w[:, 2] > 0.75) * sstep(0.35, 0.1, w[:, 0]) * back * 0.35 * age)
        if grime: t.mix('#4a3a2c', np.clip(cr + pc + rim, 0, 1) * grime)
        for f in extra: f(t)
        t.mix(c * 0.7, rim * 0.35); t.keep = False
        t.mix(nc, nl * nailA); t.mix(np.clip(nc * 1.15 + 0.05, 0, 1), free * nailA * 0.6)
        t.rough = lerp(t.rough, 0.25, nl * nailA); t.h = t.h + nl * 0.0005 * s - rim * 0.0003 * s
    return M('skin', col, 0.5, P, dens=dens, p1=0.3, **kw)


def body_skin(c, col, fem=False, hair=None, age=0.0, dens=0.8, extra=(), **kw):
    """Skin of neck, chest and arms: collarbones, a warmer chest, freckles or chest hair on request."""
    b = c.b; k = b.H / 1.8; base = rgb(col); red = base * A(1.02, 0.84, 0.82); ny = b['neck'][1]; sh = b['upperarm'][0]; el = b['forearm']
    def P(t):
        t.keep = True; x = np.abs(t.x); fr = sstep(0.0, 0.04 * k, t.z)
        n1 = fbm(t.P, 14, 3, 3); t.mul(1 + 0.025 * n1 + 0.015 * fbm(t.P, 120, 2, 4)); t.mix(red, np.clip(0.3 + n1, 0, 1) * 0.25)
        # collarbones and the notch between them
        u = np.clip((x - 0.02 * k) / (sh * 0.8), 0, 1); cy = ny - 0.035 * k + 0.025 * k * u + 0.006 * k * np.sin(u * 5)
        env = sstep(0.0, 0.12, u) * sstep(1.0, 0.7, u) * fr * (x < sh)
        ridge = np.exp(-((t.y - cy) / (0.009 * k)) ** 2) * env; hol = np.exp(-((t.y - cy - 0.02 * k) / (0.012 * k)) ** 2) * env
        notch = np.exp(-((x / (0.012 * k)) ** 2 + ((t.y - ny + 0.03 * k) / (0.012 * k)) ** 2)) * fr
        t.h = t.h + (ridge * 0.002 - hol * 0.002 - notch * 0.002) * k; t.mul(1 - 0.07 * hol - 0.10 * notch + 0.03 * ridge)
        t.mix(red, np.exp(-((x / (0.08 * k)) ** 2 + ((t.y - ny + 0.1 * k) / (0.07 * k)) ** 2)) * fr * 0.3)
        # elbows
        e = np.exp(-(((x - el[0]) / (0.04 * k)) ** 2)) * sstep(0.0, -0.04, t.z - el[2]); t.mix(red, e * 0.4)
        if age:
            w = worley(t.P, 90, 8); t.mix(base * A(0.82, 0.7, 0.62), (w[:, 2] > 0.8) * sstep(0.35, 0.1, w[:, 0]) * 0.3 * age)
        if hair is not None:
            m = np.exp(-((x / (0.07 * k)) ** 2 + ((t.y - ny + 0.13 * k) / (0.06 * k)) ** 2)) * fr + (x > sh * 1.2) * 0.25
            t.mix(hair, np.clip(m, 0, 1) * sstep(0.0, 0.4, fbm(t.P * A(1, 0.5, 1), 400, 2, 9)) * 0.6)
        for f in extra: f(t)
    return M('skin', col, 0.54, P, dens=dens, p1=0.12, **kw)


# ====================================================================== ears and trinkets
def fine_ear(c, size=1.0, out=20, tilt=-12, point=0.0, lobe=1.0):
    """Left ear with a rolled helix, antihelix, tragus and lobe."""
    ol = np.array([(0.002, 0.012), (0.000, 0.024), (-0.010, 0.031), (-0.022, 0.029), (-0.030, 0.018), (-0.031, 0.004), (-0.027, -0.010), (-0.020, -0.022), (-0.012, -0.030), (-0.004, -0.029), (0.000, -0.020), (0.003, -0.004)]) * size
    ol[7:10, 1] -= (lobe - 1) * 0.012 * size
    if point: ol = ol + np.array([(0, 0), (0, 0.004), (-0.006, 0.012), (-0.022, 0.030), (-0.030, 0.034), (-0.016, 0.014), (-0.006, 0.004), (-0.002, 0), (0, 0), (0, 0), (0, 0), (0, 0)]) * point * size
    O = spline(ol, 4, closed=True); O = O[::3] if not point else O[[0, 2, 4, 6, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 25, 28, 32, 36, 40, 44]]
    n = len(O); ctr = A(-0.008, -0.004) * size; u = np.arange(n) / n
    lb = sstep(0.55, 0.75, u) * sstep(0.95, 0.8, u); root = np.clip(sstep(0.82, 0.95, u) + sstep(0.08, 0.0, u), 0, 1); back = sstep(0.004 * size, -0.03 * size, O[:, 0])
    anti = sstep(0.12, 0.3, u) * sstep(0.7, 0.55, u)
    rows, inner = [], []
    for s, dpt, k, an in ((0.6, -0.006, 0, 0), (0.97, 0.006, 0, 0), (1.02, 0.013, 0.1, 0), (0.90, 0.0138, 0.3, 0), (0.82, 0.0105, 0.55, 0), (0.68, 0.009, 0.55, 0.003), (0.45, 0.005, 0.95, 0), (0.08, 0.002, 1.0, 0)):
        q = ctr + (O - ctr) * s; d = (dpt + an * anti) * size * (0.3 + 0.7 * back)
        if k > 0.2: d = lerp(d, 0.008 * size * (0.4 + 0.6 * back), lb * 0.8)
        rows.append(np.stack([d * (1 - 0.6 * root), q[:, 1], q[:, 0]], 1)); inner.append(k * (1 - lb * 0.7) * (1 - 0.4 * anti * (an > 0)))
    m = grid(np.array(rows), close_u=True); I_ = np.array(inner); m.a['inner'] = np.concatenate([I_.ravel(), I_[:, 0]])
    if (m.n[:, 0] * (m.a['inner'] > 0.6)).sum() < 0: m.flip()
    tr = sphere(A(0.004, -0.006, 0.003) * size, A(0.004, 0.006, 0.004) * size, 6, 4); tr.fill('inner', 0.2)
    m = merge([m, tr]); m.xform(rot=rotm(tilt, -out, 0)); m.move(c); return m


def add_ears3(fp, col, size=1.0, out=18, tilt=-12, point=0.0, off=(0, 0, 0), lobe=1.0):
    I = fp.I; at = I['ear'] + A(off) + A(-0.003, 0, 0.004); e = fine_ear(at, size, out, tilt, point, lobe); e.fill('p1', 0.8); e.fill('t', 1.0)
    c0 = rgb(col); kw = {'dye': fp.S['mkw']['dye']} if fp.S.get('mkw', {}).get('dye') else {}
    def P(t):
        t.mix(c0 * A(1.0, 0.82, 0.8), 0.55 + 0 * t.x); t.mix(c0 * A(0.62, 0.45, 0.45), t['inner'] * 0.55); t.mul(1 + 0.03 * fbm(t.P, 200, 2))
    fp.ears(e, I['ear'], I['ear'] + A(0.02, 0, 0), M('skin', col, 0.5, P, dens=1.0, keepdye=True, **kw), spring=None)
    fp.lobe = at + rotm(tilt, -out, 0) @ (A(0.006, -0.029 - (lobe - 1) * 0.012, -0.010) * size)


def lobe_of(fp): return getattr(fp, 'lobe', fp.I['ear'] + A(0.006, -0.03, -0.006))


def hoops(fp, r=0.018, th=0.0016, col=GOLD, turn=35):
    a = np.linspace(0, 2 * np.pi, 16, endpoint=False); d = A(math.sin(math.radians(turn)), 0, -math.cos(math.radians(turn)))
    c = lobe_of(fp) - A(0, r - 0.002, 0); P = c + np.outer(np.cos(a) * r, A(0, 1, 0)) + np.outer(np.sin(a) * r, d)
    return fp.add(both(sweep(P, th, 4, closed=True)), metal(col, 0.25, dens=0.6))


def drops(fp, col='#a01828', r=0.005, drop=0.012, setting=GOLD, cls='gem'):
    e = lobe_of(fp); fp.add(both(merge([sphere(e, r * 0.55, 8, 5), sweep([e, e - A(0, drop, 0)], 0.001, 4, cap=(False, False))])), metal(setting, 0.3, dens=0.5))
    g = sphere((0, 0, 0), 1, 8, 6); g.v = g.v * A(r, r * 1.4, r) * (1 - 0.3 * np.clip(g.v[:, 1:2], 0, 1)); g.normals(); g.move(e - A(0, drop + r, 0))
    fp.add(both(g), M(cls, col, 0.15 if cls == 'gem' else 0.22, dens=0.6))


def specs(fp, o, w=0.019, h=0.017, r=0.0014, col='#8a7040', cls='metal', y=-0.006, fwd=0.012, lens=0.10, tint='#c8dcea', square=1.0, dx=0.0):
    """Wire spectacles with clear lenses. o: the Outfit of the head part."""
    I = fp.I; ex, er = I['eye'][0] + dx, I['er']; n = 24; a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    sq = lambda v: np.sign(v) * np.abs(v) ** square; X, Y = sq(np.cos(a)) * w, sq(np.sin(a)) * h
    P, _ = fp.on(ex + X, y + Y); z = max(I['eye'][2] + er + fwd, float(P[:, 2].max()) + 0.004)
    rim = np.stack([ex + X, y + Y, z - 0.006 * ((X / w) * 0.5 + 0.5) ** 2], 1)
    fr = [sweep(rim, r, 5, closed=True)]
    i0 = rim[n // 2 - 2]; bz = max(z, I['F'](0, y + 0.006) + 0.002)
    fr.append(sweep(curve([i0, A(i0[0] * 0.5, y + 0.008, bz), A(-0.0005, y + 0.009, bz)], 6), r, 4, cap=(False, False)))
    out = rim[0]; ear = I['ear']; side = float(gear.radial(fp, [80], [0.012])[0][0])
    fr.append(sweep(curve([out, A(max(out[0] + 0.006, side * 0.9), y + 0.006, z - 0.02), A(max(side, ear[0]) + 0.004, 0.012, ear[2] + 0.01), ear + A(0.004, 0.018, -0.012), ear + A(0.002, 0.0, -0.03)], 10), r * 0.9, 4, capn=1))
    fp.add(both(merge(fr)), M(cls, col, 0.3, dens=0.6))
    if lens:
        cen = rim.mean(0); G = np.array([lerp(np.tile(cen + A(0, 0, 0.002), (n, 1)), rim, f) for f in (0.02, 1.0)])
        ln = grid(G, close_u=True); ln.a['g'] = np.clip((ln.v[:, :2] - rim[:, :2].min(0)) / np.ptp(rim[:, :2], 0), 0, 1)
        if ln.n[:, 2].mean() < 0: ln.flip()
        clear_part(o.lk, to_world(fp, both(ln)), 'glass', 'head', color=tint, opacity=lens, maxLod=1)


# ====================================================================== faces
def face_of(build, col, hair, hair2=None, fem=False, skin=None, look=None, brows=None, lashes=None, ears=1.0, ear=None, line=None, paints=(), post=(), dye=False, dens=2.4, **kw):
    """A face builder for Hero. build: a visage() or @sculpt.head function. dye keeps skin and hair recolourable."""
    hair2 = hair2 or hx(np.clip(rgb(hair) * 1.3 + 0.03, 0, 1))
    def make(sk, o, k):
        sk_ = dict(skin or {}); mkw = {}
        if dye: mkw = dict(dye=('skin', col), dye2=('hair', hair))
        sk_.setdefault('creaseK', 0.6 if fem else 0.8); S = skin3(col, fem, uvk=k / 0.6 * 0.9, mkw=mkw, **sk_)
        b = None if brows is False else D(dict(col=hair, col2=hair2, asym=(0.0008, 0.0), fill=0.65), brows)
        fp = face3(build, sk, o, k, S, look=look, brows=b, lashes=lashes, ears=0, fem=fem, scalp=(line, hx(rgb(hair) * 0.9)) if line is not None else None,
                   paints=paints, post=[q for q in post], dens=dens, **kw)
        fp.hcol, fp.hcol2, fp.hslot, fp.col, fp.line = hair, hair2, 'hair' if dye else None, col, line
        if dye: fp.ex.setdefault('groom', dict(shine=0.9, tone=0.6))['ref'] = hair
        if ears: add_ears3(fp, col, ears, **(ear or {}))
        return fp
    make.p = build.p; make.col = col; make.fem = fem; make.hair = hair; make.dye = dye
    return make


# ====================================================================== the character
class Hero(Base):
    """One character with its own skeleton. Parts: 'head' (face, hair, facial hair) and one per outfit."""

    def __init__(self, name, body, face, eyes=None, yoke=(0.80, 0.0, 0.88), hand=None, skin=None, nails=None, size=1024, ssize=None, faceSize=None, belly=None, **kw):
        import people
        p = D(BODY, body); self.fem = face.fem; self.maker = face; self.eyes = D(dict(size=0.6, pupil=0.32, sclera='#dcd2c6', iris='#5a3a20'), eyes)
        hp = face.p; hh = (hp.get('chin', -0.115), hp.get('crown', 0.108))
        self.only_head = HEADONLY
        if HEADONLY:
            self.name = name; self.k = p['head'] / (hh[1] - hh[0]); self.o = A(0, 1.6, 0); self.sk = Skel(); self.sk.set('head', (0, 1.5, 0)); self.sk.set('neck', (0, 1.42, 0)); self.sk.set('upperchest', (0, 1.3, 0))
            self.fp = face(self.sk, self.o, self.k); self.fp.place(); self.sk.sock('mouth', 'head', self.fp.W(self.fp.h.mouth_c)); self.skin = face.col
            self.b = None; self.T = None; self.meta = dict(body=dict(faceSize=faceSize or round(p['head'] * 1.3, 3), armDown=70)); self.H = 1.8
        else:
            hk = D(dict(L=p['hand'], W=p['handw'], T=p['handt'], wrist=p['armr'][2] * 0.95), hand)
            orig = people.hand; people.hand = lambda b, **_: fine_hand(b, **hk)
            if belly is True: belly = None; auto = True
            else: auto = False
            try: Char.__init__(self, name, p, face, hh, mesh=kw.pop('mesh', 5000), skin=face.col, eyes=self.eyes, belly=belly, **kw)
            finally: people.hand = orig
            if auto:
                b = self.b; c = A(0, b.Y(0.3), p['waist'][1] * 0.8); r = A(p['waist'][0] * 1.1, (b.sy - b.hy) * 0.4, p['waist'][1] * 1.1)
                self.sk.add('belly', 'spine', c, k='jiggle', s='belly', amt=0.012, breath=0.012); b.belly = (c, r)
            self.meta['body']['faceSize'] = faceSize or round(p['head'] * 1.3, 3)
            dk = dict(dye=('skin', face.col)) if face.dye else {}
            self.skinmat = body_skin(self, face.col, self.fem, **(skin or {}), **dk)
            self.handmat = hand_skin(face.col, self.hi, **(nails or {}), **dk)
            b = self.b; kk = b.H / 1.8; self.H = b.H
            self.yoke_at = (b.Y(yoke[0]), b.sy - 0.05 * kk - yoke[1], b.Y(yoke[2])) if yoke else None
        self.ref = self.fp; self.heads = {'': self.fp}; self.dyeable = face.dye
        self.n0 = len(self.sk.names); self.sock0 = copy.deepcopy(self.sk.sockets); self.pos0 = {n: self.sk.pos[n].copy() for n in self.sk.names}
        self.packs = {}; self.built = {}; self.pack(name, size, ssize or size * 3 // 4); self.base_ex = dict(pack=name, hero=1)
        self.occ = [to_world(self.fp, Mesh(self.fp.outer.v, self.fp.outer.f, self.fp.outer.n))]
        self.down = self.meta['body']['armDown']; self.nw = neck_w(self.fp)

    def yoke(self, y, n=40, rows=12):
        """Neck skin that leaves the head's ring along its own direction, so no step shows at the seam."""
        m = Char.yoke(self, y, n, rows); P, N, _ = self.fp.neck_ring(self.nw); k = len(P); R = rows + 1
        G = m.v[:R * k].reshape(R, k, 3).copy(); c = P.mean(0)
        out = norm((P - c) * A(1, 0, 1)); j = min(R - 1, max(3, R // 2))
        L = np.linalg.norm(G[j] - G[0], axis=1)[:, None]
        t0 = norm(A(0, -1, 0) + out * 0.25); t1 = norm(G[min(j + 1, R - 1)] - G[j - 1])
        for i in range(1, j):
            s = (i / j) ** 1.2
            G[i] = (2 * s ** 3 - 3 * s ** 2 + 1) * G[0] + (s ** 3 - 2 * s ** 2 + s) * t0 * L + (-2 * s ** 3 + 3 * s ** 2) * G[j] + (s ** 3 - s ** 2) * t1 * L
        G[1:-1] = ring_fix(G, 2, True)[1:-1]
        m.v[:R * k] = G.reshape(-1, 3); m.v[R * k:] = G[:, 0]; m.normals()
        for i in range(min(5, R)):
            f = (1 - i / 5) ** 1.5; m.n[i * k:(i + 1) * k] = norm(lerp(m.n[i * k:(i + 1) * k], N, f)); m.n[R * k + i] = m.n[i * k]
        return m

    def _begin(self, name):
        self._restore(); return Look(f'{self.name}:{name}', self.sk, self.H, {})

    def _outfit(self, lk, name):
        if self.only_head:
            o = Tailored.__new__(Tailored); o.c, o.lk, o.sk, o.b, o.T, o.k = self, lk, self.sk, None, None, 1.0
        else: o = Tailored(self, lk)
        o.fp = self.fp; o.pname = name; return o

    def head(self, fn=None, face=None, name='head', **meta):
        """fn(fp, o) adds facial hair, trinkets, hair and hats. Returns nothing; fn may return extra meta."""
        lk = self._begin(name); fp = self.fp; o = self._outfit(lk, name)
        r = (fn(fp, o) if fn else None) or {}
        for m, _, _ in fp.parts[1:]:
            if 'uv' in m.a and m.meta['mat'].cls not in ('skin', 'tooth', 'tear', 'wet'): m.meta['keep'] = True
        lk.add_face(fp, None if self.only_head else self.nw)
        lk.face_ex['face'].pop('lods', None)
        # hair settings win over those of brows and lashes
        if 'groom' in lk.face_ex: lk.gex = {'groom': {**lk.face_ex['groom'], **getattr(lk, 'gex', {})}, **{k: v for k, v in getattr(lk, 'gex', {}).items() if k != 'groom'}}
        md = dict(eyes={**fp.eye_def(**self.eyes), **r.pop('eyes', {})}, jawRad=round(math.radians(fp.h.J.get('open', 16)), 3), sss=self.meta.get('sss', '#ff5a36'))
        if face: md['face'] = face if any(k in face for k in ('rest', 'gain', 'asym', 'expressions')) else dict(rest=face)
        md.update(meta); md.update(r)
        guard = [dict(c=g['c'], r=round(g['r'], 5)) for g in fp.eye_guard()]
        return self._end(name, lk, md, body=False, eyes=guard, lods=FACE_LODS)

    def wear(self, name, fn, yoke=True, hands=True, **meta):
        """An outfit. fn(o) dresses the body; neck skin and hands come with it."""
        if self.only_head: return
        lk = self._begin(name); o = self._outfit(lk, name)
        if yoke and self.yoke_at: lk.add(self.yoke(self.yoke_at, rows=9 if self.yoke_at[0] < self.b.Y(0.78) else 5), self.skinmat, name='yoke')
        if hands: lk.add(self.hand.copy(), self.handmat, sym=True, name='hand')
        r = fn(o) or {}
        md = dict(meta); md.update(r)
        for m in lk.meshes('body'):
            # linings would show through the coarsest level
            if m.meta.get('name') in ('skirt', 'hem', 'overskirt', 'apron') and 'lining' in m.a: m.a['far'] = (m.a['lining'] < 0.5) * 1.0
            if m.meta.get('name') == 'hose': m.fill('far', 0.0)
        if 'armDown' in lk.meta.get('body', {}):
            d0 = self.down; self.down = lk.meta['body']['armDown']
            try: return self._end(name, lk, md, self.occ + self.built.get('head', []), lods=BODY_LODS)
            finally: self.down = d0
        return self._end(name, lk, md, self.occ + self.built.get('head', []), lods=BODY_LODS)

    def done(self, q=82, **opt):
        opt = D(dict(sq=78, msize=384, ksize=256, bits=13, gbits=11, mcut=0.06, mq=63), opt)
        if self.only_head: return self._preview()
        self.emit(q, **opt)

    def _preview(self):
        pk = 'zz' + self.name; P = self.packs[self.cur]; K_ = Pack(pk, int(os.environ.get('TEX', 768)), 768); man = {}
        for name, out, snap, meta in P['parts']:
            if 'more' in meta: meta['more'] = [m.replace(self.cur + '/', pk + '/') for m in meta['more']]
            for pn, kind, it, e in out:
                e = dict(e); e.pop('lods'); K_.part(pn, [m for m, _ in it], snap, kind, [mo for _, mo in it], lods=(), **e)
            man[f'{pk}/{name}'] = meta
        K_.build(85); ex = self.sk.export()
        json.dump(dict(bases={pk: dict(height=1.75, bones=ex['bones'], helpers=ex['helpers'], sockets=ex['sockets'], body=self.meta['body'])}, parts=man, recipes={}), open(os.path.join(OUT, pk + '.json'), 'w'))


from tailor import Tailored
from tailor import *
