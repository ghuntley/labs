"""Surface finish for baked machines: worn edges, oily films, grime in recesses, rust, streaks,
scratches and soot, driven by the baked occlusion and curvature."""
import numpy as np
from bake import fbm, cells

F = np.float32


def lin(h):
    if not isinstance(h, str): return np.asarray(h, F)
    h = h.lstrip('#'); c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], F)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(F)


def srgb(c):
    c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(F)


def unlin(c):
    c = np.asarray(c, F); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(F)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def mix(a, b, t): return a + (b - a) * t


def mixc(a, b, t): return a + (b - a) * np.asarray(t)[..., None]


def M(col, rough=0.4, metal=1.0, wear=0.6, worn='#a8acb0', grime=1.0, oil=0.5, rust=0.0, var=0.12, grain=1.0, kind='metal', streak=0.5, tint=None):
    """col: sRGB base. wear: how readily edges rub through to `worn`. oil: glossy films. rust: corrosion."""
    return dict(col=lin(col), rough=rough, metal=metal, wear=wear, worn=lin(worn), grime=grime, oil=oil, rust=rust, var=var, grain=grain, kind=kind, streak=streak, tint=lin(tint) if tint else None)


# The machine world's palette: dark gunmetal, blackened iron, oiled rubber, a little bronze.
MACHINE = {
    'shell':  M('#4a4d52', 0.36, 1.0, 0.8, '#a4a8ae', oil=0.8, var=0.16, tint='#5a4a40'),
    'shell2': M('#3c4046', 0.42, 1.0, 0.7, '#9a9ea4', oil=0.7, var=0.16),
    'shell3': M('#4e4a47', 0.40, 1.0, 0.8, '#aaa8a6', oil=0.6, rust=0.08, var=0.14),
    'iron':   M('#34363a', 0.48, 1.0, 0.6, '#8c9096', oil=0.7, grain=1.6),
    'core':   M('#2c2e31', 0.45, 1.0, 0.5, '#80848a', oil=0.9, grain=1.5),
    'steel':  M('#7c8086', 0.32, 1.0, 0.5, '#c0c4c8', oil=0.5),
    'chrome': M('#b4b8bc', 0.18, 1.0, 0.2, '#d0d4d8', oil=0.3, grime=0.6, grain=0.3),
    'bronze': M('#7a5c40', 0.38, 1.0, 0.6, '#c09a70', oil=0.5),
    'copper': M('#8a5238', 0.36, 1.0, 0.5, '#d09070', oil=0.4),
    'rubber': M('#1e1f21', 0.5, 0.0, 0.3, '#3a3b3d', oil=0.8, kind='rubber'),
    'hose':   M('#2a2624', 0.45, 0.0, 0.3, '#4a4440', oil=0.8, kind='rubber'),
    'black':  M('#1a1b1d', 0.55, 0.0, 0.4, '#70747a', oil=0.4, kind='paint'),
    'void':   M('#0c0c0d', 0.8, 0.0, 0.0, '#0c0c0d', grime=0, oil=0, kind='flat'),
}


def scanned(G, spec, scale):
    """Weathering taken from scanned surfaces. spec: {base, chip, rust, streak, tile}. Each part
    samples its own offset, so neighbouring plates differ."""
    import scans
    P, N = G['P'], G['LN'] if 'LN' in G else G['N']; tile = spec.get('tile', scale * 1.6)
    size = int(np.clip(2 ** round(np.log2(tile / G['texel'])), 128, 1024))
    sd = G['seed'][:, None]; Q = P + sd * np.array([37.1, 11.3, 23.7], F) * tile / 8
    get = lambda key, d, k=1.0, o=0.0, q=Q: scans.tri_fast(scans.stack(spec.get(key, d), size), q, N, tile * k, o)
    base = get('base', 'Metal063'); chip = get('chip', 'rusty_metal_04', 0.8, 0.3); rust = get('rust', 'rusty_metal_05', 1.3, 0.7)
    # streaks keep their world direction and run on across plates
    st = get('streak', 'rusty_metal_03', 2.2, 0.1, P)
    rc = scans.tri_fast(unlin(scans.layers(spec.get('rustc', 'rust_coarse_01'), size)['c']), Q, N, tile * 0.9, 0.5)
    return dict(tone=base[:, 0], rough=base[:, 1], h=base[:, 2], chip=chip[:, 3], chipt=chip[:, 0], rust=rust[:, 3], rusth=rust[:, 2], streak=st[:, 3], stt=st[:, 0], rc=rc)


def shade(G, scale=1.0, wear=1.0, grime=1.0, oil=1.0, rust=1.0, streak=1.0, grime_col='#2a241e', rust_col='#5a3420', ao_floor=0.12, seed=1, flow=(0, 1, 0), zones=None, dust=0.0, dust_col='#6a645a', scan=None):
    """scale: size of weathering features in metres (about the size of a major panel).
    scan: a dict for scanned(); its layers then drive tone, chipping, rust and streaks."""
    P, N = G['P'], G['N']; n = len(P); px = G['texel']; s = scale
    g = max(px * 3, s * 0.012)
    broad = fbm(P, s * 0.9, 3, 0.5, seed); mid = fbm(P, s * 0.22, 4, 0.55, seed + 10); fine = fbm(P, g * 2, 2, 0.5, seed + 20)
    chip = fbm(P, max(s * 0.06, px * 5), 3, 0.6, seed + 30); patch = fbm(P, s * 0.5, 3, 0.5, seed + 40)
    fl = np.array(flow, F); st = np.where(np.abs(fl) > 0.5, s * 0.8, max(s * 0.06, px * 5))
    streakn = fbm(P, tuple(st), 3, 0.55, seed + 50)
    # scratches: thin stretched ridges in two directions
    R1 = np.array([[0.8, 0.6, 0], [-0.48, 0.64, 0.6], [0.36, -0.48, 0.8]], F)
    q = P @ R1.T; w = max(px * 2.5, s * 0.01)
    sc1 = ss(0.93, 0.99, fbm(q, (w * 30, w, w), 1, 0.5, seed + 60, 1)); sc2 = ss(0.94, 0.995, fbm(q, (w, w * 1.2, w * 24), 1, 0.5, seed + 61, 1))
    scr = np.maximum(sc1, sc2) * ss(0.5, 0.62, fbm(P, s * 0.3, 2, 0.5, seed + 62))
    S_ = scanned(G, scan, s) if scan else None
    sk_ = scan.get('k', 1.0) if scan else 0
    if S_:
        # keep the broad procedural layout, replace its fine structure with measured surfaces
        chip = np.clip(0.5 + (chip - 0.5) * 0.5 + S_['chip'] * 0.16 * sk_, 0, 1)
        mid = np.clip(0.5 + (mid - 0.5) * 0.7 + S_['tone'] * 0.07 * sk_, 0, 1)
        fine = np.clip(0.5 + S_['h'] * 0.15, 0, 1)
        streakn = np.clip(0.5 + (streakn - 0.5) * 0.5 + S_['streak'] * 0.13 * sk_, 0, 1)
    f1, f2, cid = cells(P, max(s * 0.03, px * 5), seed + 70)
    pits = ss(0.3, 0.05, f1) * (cid > 0.85) * ss(0.45, 0.65, mid)

    ao, cav = G['ao'], G['cav']
    edge = np.clip((G['curv'] - 0.12) * 1.5, 0, 1.5); edge2 = np.clip((G['curv2'] - 0.25) * 1.0, 0, 1.0)
    crease = np.clip(-G['curv'] * 1.5, 0, 1)
    recess = np.clip((1 - cav) * 1.6 + crease * 0.5 + (1 - ao) * 0.5, 0, 1)
    exposed = ss(0.25, 0.7, ao)
    near = np.clip(edge * 0.9 + edge2 * 0.35, 0, 1.4) * exposed

    col = np.zeros((n, 3), F); rough = np.zeros(n, F); metal = np.zeros(n, F); bump = np.zeros(n, F)
    gc, rc = lin(grime_col), lin(rust_col)
    oilm = ss(0.45, 0.7, fbm(P, s * 0.35, 4, 0.6, seed + 80) + (streakn - 0.5) * 0.5 + recess * 0.15)
    for mi in np.unique(G['mat']):
        m = G['mats'][G['names'][mi]]; i = np.nonzero(G['mat'] == mi)[0]
        B, Md, Fn, Ch, sd = broad[i], mid[i], fine[i], chip[i], G['seed'][i]
        c = np.repeat(m['col'][None], len(i), 0) * (1 + (sd[:, None] - 0.5) * 2 * m['var'])
        r = np.full(len(i), m['rough'], F) + (sd - 0.5) * 0.08; mt = np.full(len(i), m['metal'], F); h = np.zeros(len(i), F)
        if m['kind'] == 'flat': col[i], rough[i], metal[i] = c, r, mt; continue
        c *= (0.75 + 0.5 * B)[:, None] * (0.88 + 0.24 * Md)[:, None]
        if m['tint'] is not None: c = mixc(c, m['tint'] * (0.8 + 0.4 * Md)[:, None], ss(0.5, 0.68, patch[i] + (sd - 0.5) * 0.3) * 0.7)
        r += (B - 0.5) * 0.14 + (Md - 0.5) * 0.16 + (Fn - 0.5) * 0.08
        h += (Fn - 0.5) * g * 0.07 * m['grain'] - pits[i] * g * 0.15 * m['grain']
        if S_:
            c *= np.clip(1 + S_['tone'][i] * 0.16 * sk_ + S_['chipt'][i] * 0.06 * sk_, 0.4, 1.8)[:, None]
            r += S_['rough'][i] * 0.07 * sk_
            h += S_['h'][i] * g * 0.05 * m['grain'] * sk_
        wk = m['wear'] * wear
        worn = ss(0.45, 0.7, near[i] * wk * (0.45 + 0.9 * patch[i]) + (Ch - 0.5) * 0.7) if wk > 0 else np.zeros(len(i), F)
        scuff = ss(0.62, 0.8, Md * 0.5 + Ch * 0.5 + edge2[i] * 0.2) * wk * 0.5
        bare = np.clip(np.maximum(worn, np.maximum(scr[i] * 0.55 * wk, scuff * 0.35)), 0, 1)
        if m['kind'] == 'rubber':
            c = c * (1 + bare * 0.5)[:, None]; r -= bare * 0.1
        else:
            c = mixc(c, m['worn'] * (0.7 + 0.35 * Md)[:, None], bare * 0.75)
            r = mix(r, 0.3 + (Ch - 0.5) * 0.15, bare); mt = mix(mt, 1.0, ss(0.25, 0.6, bare))
            h -= worn * g * (0.3 if m['kind'] == 'paint' else 0.1)
        h -= scr[i] * g * 0.2
        rk = m['rust'] * rust
        if rk > 0:
            rn = fbm(P[i], s * 0.3, 5, 0.6, seed + 90)
            rs = ss(0.62 - rk * 0.25, 0.72 - rk * 0.25, rn + recess[i] * 0.15 + (streakn[i] - 0.5) * 0.4 + near[i] * 0.08)
            rcol = mixc(rc * 0.55, rc * 1.5, np.clip(Fn * 0.6 + Md * 0.6 - 0.1, 0, 1))
            if S_:
                # corrosion follows the shapes it has on real plate
                f_ = S_['rust'][i] * 0.8 + S_['chip'][i] * 0.4 + (rn - 0.5) * 6 + recess[i] * 1.2 + near[i] * 0.6 + S_['streak'][i] * 0.3
                th_ = 1.9 - rk * 3.2
                rs = ss(th_, th_ + 0.5, f_)
                rcol = S_['rc'][i] * (rc.mean() / 0.062); rcol = mixc(rcol, rcol.mean(1, keepdims=True) * np.ones(3, F), 0.35)
                # a halo of stain around each spot
                halo = ss(th_ - 1.0, th_, f_) * (1 - rs)
                c = mixc(c, c * 0.6 + rcol * 0.25, halo * 0.6); r = r + halo * 0.1
            c = mixc(c, rcol, rs * 0.85); r = mix(r, 0.85, rs); mt = mix(mt, 0.0, ss(0.3, 0.7, rs)); h += rs * (Fn - 0.4) * g * 0.6
        # streaks running down
        sk = ss(0.52, 0.75, streakn[i]) * m['streak'] * streak * (1 - np.abs(N[i] @ fl))
        c *= (1 - 0.22 * sk)[:, None]; r += sk * 0.06
        if S_:
            run = np.clip(S_['streak'][i] - 0.6, 0, 2) * 0.5 * m['streak'] * streak * (1 - np.abs(N[i] @ fl))
            c = mixc(c, c * np.array([0.75, 0.62, 0.52], F), np.clip(run, 0, 1) * 0.7)
        # grime in recesses
        gr = np.clip(recess[i] * m['grime'] * grime * (0.5 + 0.9 * Md), 0, 1)
        c = mixc(c, c * 0.45 + gc * 0.6, gr * 0.65); r = mix(r, 0.7, gr * 0.6); mt = mt * (1 - 0.6 * ss(0.4, 1, gr))
        if dust > 0:
            du = ss(0.4, 0.9, N[i, 1]) * ss(0.4, 0.65, Md + (1 - ao[i]) * 0.3) * dust
            c = mixc(c, lin(dust_col), du * 0.5); r = mix(r, 0.9, du * 0.6); mt *= 1 - du * 0.6
        # oil: darker, glossier films
        ok = oilm[i] * m['oil'] * oil
        c *= (1 - 0.3 * ok)[:, None]; r = mix(r, 0.16 + (Fn - 0.5) * 0.06, ok * 0.85)
        col[i], rough[i], metal[i], bump[i] = c, r, mt, h
    out = dict(col=col, rough=rough, metal=metal, ao=ao_floor + (1 - ao_floor) * np.clip(ao * (0.55 + 0.45 * cav) * (1 - 0.3 * crease), 0, 1), bump=bump,
               curv=np.clip(G['curv'] * 1.2 + G['curv2'] * 0.6, -1, 1), n=dict(scan=S_, broad=broad, mid=mid, fine=fine, chip=chip, streak=streakn, recess=recess, near=near, patch=patch))
    if zones: zones(G, out)
    # a trace of occlusion in the colour keeps recesses legible under direct light
    out['col'] = out['col'] * (0.7 + 0.3 * out['ao'])[:, None]
    out['rough'] = np.clip(out['rough'], 0.08, 1); out['metal'] = np.clip(out['metal'], 0, 1); out['ao'] = np.clip(out['ao'], 0, 1)
    return out


def soot(G, out, c, r, k=1.0, col='#161514'):
    d = np.linalg.norm(G['P'] - np.asarray(c, F), axis=1); t = np.clip(ss(r, r * 0.3, d * (0.75 + 0.5 * out['n']['mid'])) * k, 0, 1)
    out['col'] = mixc(out['col'], lin(col), t * 0.85); out['rough'] = mix(out['rough'], 0.8, t); out['metal'] = out['metal'] * (1 - ss(0.3, 0.8, t))
    return t
