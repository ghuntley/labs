"""Builds the PBR library. Each surface gets three maps under assets/gfx/tex/:
<name>.webp base colour, <name>_n.webp normal x, y and roughness, <name>_h.webp height, occlusion and
metalness (or, where the surface has no metal map, a mask of the crests that take wear).
python build_tex.py [names...|wear]"""
import sys, math
from multiprocessing import Pool
from texlib import *
from sources import SCANS
import authored

# name: size, saturation, target mean (sRGB luma, 0 keeps), tint, roughness mean, roughness spread, least normal strength
def P(S=512, sat=1., mean=0., tint=None, r=None, sp=.06, n=.04, rel=None, grey=False, con=1.):
    return dict(S=S, sat=sat, mean=mean, tint=tint, r=r, sp=sp, n=n, rel=rel, grey=grey, con=con)

# rel: (swell removed above 1/n of the tile, share of the occlusion map, height of the median face)
SPEC = {
    'brick': P(1024, .8, .36, r=.86, n=.06, rel=(16, .8, .8)),
    'brickDark': P(1024, .7, .2, r=.85, n=.06, rel=(24, .8, .8)),
    'brickPainted': P(1024, 0, .62, r=.72, n=.05, rel=(20, .8, .8), con=.8),
    'stone': P(1024, .55, .42, r=.82, n=.06, rel=(10, .5, .8)),
    'concrete': P(1024, .5, .42, r=.88, n=.04, con=1.3),
    'plaster': P(512, .4, .6, r=.86, sp=.04, n=.02, con=.4),
    'plasterWorn': P(1024, .7, .5, r=.88, n=.05, rel=(16, .5, .8)),
    'wood': P(512, .8, .36, r=.46, sp=.06, n=.02),
    'woodDark': P(512, .85, .17, r=.36, sp=.05, n=.015),
    'woodPainted': P(512, 0, .62, r=.55, n=.04, rel=(12, .3, .8), con=.8),
    'floorboards': P(1024, .75, .3, r=.55, sp=.08, n=.04, rel=(12, .4, .8)),
    'parquet': P(1024, .8, .36, r=.36, sp=.06, n=.025),
    'marble': P(512, .5, .7, (1.04, 1., .93), r=.2, sp=.04, n=.01),
    'tile': P(512, .6, .68, (1.03, 1., .9), r=.2, sp=.06, n=.04, rel=(24, .6, .85)),
    'carpetWorn': P(512, .5, .24, (1.1, .95, .85), r=.95, sp=.02, n=.06),
    'asphalt': P(1024, .2, .2, r=.84, n=.06),
    'cobble': P(1024, .4, .3, r=.72, sp=.05, n=.05, rel=(16, 0, .75)),
    'paving': P(1024, .5, .4, r=.8, sp=.07, n=.04, rel=(10, .5, .85)),
    'roof': P(1024, .5, .26, r=.7, sp=.08, n=.05, rel=(24, .6, .65)),
    'gravel': P(512, .5, .3, r=.88, n=.08),
    'iron': P(512, .5, .24, r=.5, sp=.08, n=.03),
    'steel': P(512, .3, .62, r=.34, sp=.06, n=.012),
    'brass': P(512, .8, .6, (1., .9, .72), r=.3, sp=.06, n=.012),
    'copper': P(512, .95, .5, (1., .92, .85), r=.34, sp=.08, n=.015),
    'chrome': P(256, 0, .85, r=.1, sp=.03, n=.004, con=.3),
    'rust': P(512, .85, .3, r=.78, sp=.1, n=.04),
    'corrugated': P(512, .6, .42, r=.5, sp=.1, n=.08),
    'leather': P(512, .8, .24, r=.48, sp=.07, n=.04),
    'fabric': P(512, 0, .7, r=.9, sp=.04, n=.04),
    'velvet': P(512, 0, .6, r=.9, sp=.03, n=.03),
    'paper': P(256, .6, .8, (1.03, 1., .92), r=.85, sp=.04, n=.02),
    'porcelain': P(256, .3, .86, r=.12, sp=.03, n=.006),
    'rubber': P(256, 0, .13, r=.75, sp=.06, n=.04),
    'sand': P(512, .7, .64, (1.05, 1., .92), r=.92, sp=.03, n=.05),
    'rock': P(1024, .6, .36, r=.85, n=.06, rel=(12, .6, .65)),
    'dirt': P(512, .8, .28, r=.92, sp=.04, n=.07),
    'bark': P(512, .7, .28, r=.9, n=.07, rel=(16, 1., .65)),
}
METAL = {'iron', 'steel', 'brass', 'copper', 'chrome', 'rust', 'corrugated', 'wallpaper2', 'terrazzo', 'alienMetal'}
SOFT = {'marble', 'wood', 'woodDark', 'parquet', 'plaster', 'concrete', 'steel', 'brass', 'chrome', 'copper', 'paper', 'porcelain', 'iron'}


# Surfaces seen up close in the street and in rooms keep full-size relief maps.
HERO = {'brick', 'brickDark', 'stone', 'cobble', 'paving', 'floorboards', 'tileGreen', 'paneling', 'alienMetal', 'alienStone', 'rock', 'brickPainted', 'limestone', 'roof'}


def strengthen(nor, least, h=None):
    n = nor[..., :2] * 2 - 1; s = float(n.std()) / 2
    if s >= least: return nor
    if h is not None and s < least * .5:
        d = normal_from(blur(h, .7), 1)[..., :2] * 2 - 1
        n = n / max(s * 2, 1e-3) * .5 + d / max(float(d.std()), 1e-4) * .7
        s = float(n.std()) / 2
    n = np.clip(n * min(least / max(s, 1e-4), 8), -.95, .95)
    zz = np.sqrt(np.maximum(1 - (n ** 2).sum(-1, keepdims=True), .05))
    o = np.concatenate([n, zz], -1); return o / np.linalg.norm(o, axis=-1, keepdims=True) * .5 + .5


def calibrate(rough, mean, spread, h):
    d = rough - rough.mean(); s = float(d.std())
    if s < spread: d = z(d / max(s, 1e-3) * .6 - z(h) * .6) * spread
    elif s > spread * 2.5: d = d / s * spread * 2.5
    return np.clip(mean + d, .05, 1)


def scan(name):
    a = SCANS[name]; p = SPEC[name]; S = p['S']
    col = load(a, 'diff', S); nor = load(a, 'nor', S); ao = metal = None
    if has(a, 'arm'):
        arm = load(a, 'arm', S); ao, rough = arm[..., 0], arm[..., 1]
        if name in METAL: metal = arm[..., 2]
    else:
        rough = gray(a, 'rough', S, .8); ao = gray(a, 'ao', S)
        if name in METAL: metal = gray(a, 'metal', S, 1.)
    if ao is not None and ao.mean() < .3: ao = None  # some scans ship an empty occlusion channel
    if ao is not None: ao = np.clip(ao / max(float(np.percentile(ao, 95)), .5), 0, 1); col = col * (.6 + .4 * ao[..., None])
    h0 = gray(a, 'disp', S)
    h = span(h0) if h0 is not None else span(blur(lum(col), 1))
    if name in SOFT or h.std() < .02:
        h = span(.5 * z(h) + z(blur(lum(col), S / 500)) + .5 * z(blur(lum(col), S / 100)))
    elif p['rel']:
        swell, joint, face = p['rel']
        h = z(h - blur(h, S / swell))
        if ao is not None and joint: h = h + joint * z(ao - blur(ao, S / swell))
        h = span(blur(h, S / 700), .5, 97)
        med = float(np.clip(np.median(h), .2, .9)); h = h ** (math.log(face) / math.log(med))
    elif name != 'corrugated': h = span(h - .7 * blur(h, S / 8), .5, 98)
    if name == 'asphalt':  # cracks of one road over the grain of another
        c2 = lum(load('asphalt_02', 'diff', S)); h2 = span(gray('asphalt_02', 'disp', S))
        crack = ss(.3, .12, h2 - blur(h2, 20) + .5)
        col = col * (1 - .5 * crack[..., None]) * (1 + .25 * np.clip(z(blur(c2, 30)), -2, 2)[..., None] * .4)
        h = span(h - crack * .8)
    if name == 'cobble':  # sweep the grit out of the joints so that the relief stays clean
        h = span(blur(ndimage.grey_opening(h, size=5, mode='wrap'), S / 400), .5, 99)
        h = h ** (math.log(.8) / math.log(float(np.median(h))))
        ao = np.clip(.45 + .6 * blur(h, S / 300), 0, 1)
        col = col * (.7 + .3 * ao[..., None])
        rough = .7 + (1 - h) * .3 + (rough - rough.mean()) * .3
    if name == 'sand':
        s2 = load('sand_01', 'diff', S); col = col * .6 + s2 * .4
        xx, yy = grid(S); rip = .5 + .5 * np.sin((yy * 9 + noise(S, 3, 4) * 1.5) * 6.283)
        h = span(.75 * h + .25 * rip); nor = add_normals(nor, normal_from(rip, 2.5))
    if name == 'rust':
        s_ = col.max(-1) - col.min(-1); metal = np.clip((.5 - span(blur(s_, 1.5))) * 2.2 + .1, 0, .8)
    if name == 'corrugated': metal = np.clip(.9 - (1 - h) * .4 - (col.max(-1) - col.min(-1)) * 3, .2, 1)
    if name in ('steel', 'brass', 'chrome'): metal = np.ones_like(h)
    if name == 'iron': metal = np.clip(.75 + .2 * z(lum(col)), .4, 1)
    if name == 'copper':
        t_ = ss(.3, .9, noise(S, 8, 8, 6)) * .6 + .4 * span(gray('SurfaceImperfections015', 'alpha', S)); col = col * (1 - .3 * t_[..., None]); rough = rough + t_ * .2; metal = 1 - .2 * t_
    L = lum(col)[..., None]; col = L + (col - L) * p['sat']
    mu = col.mean((0, 1)); col = mu + (col - mu) * p['con']
    if p['tint']: col = col * np.array(p['tint'], np.float32)
    if p['mean']: col = col * (p['mean'] / max(float(lum(col).mean()), 1e-3))
    rough = calibrate(rough, p['r'], p['sp'], h); nor = strengthen(nor, p['n'], h)
    if name == 'cobble':
        nor = add_normals(normal_from(blur(h, S / 400), S / 260), nor, .7); rough = np.clip(.68 + (1 - h) * .25 + (rough - rough.mean()) * .3, .5, 1)
    elif p['rel']:  # let the shading agree with the carved relief
        nor = add_normals(nor, normal_from(blur(h, S / 400), S / 220), .8)
    if name == 'rust': rough = np.clip(rough - metal * .3, .3, 1)
    return dict(col=np.clip(col, 0, 1), nor=nor, rough=rough, h=h, ao=ao, metal=metal)


def emit(name, m):
    col, nor, rough, h = m['col'], m['nor'], m['rough'], m['h']; S = col.shape[0]
    ao = cavity(h) if m.get('ao') is None else np.minimum(m['ao'], .4 + .6 * cavity(h))
    if name in SOFT or name == 'scuff': ao = 1 - (1 - ao) * .25
    ao = np.clip(ao, .3, 1)
    metal = m.get('metal') if name in METAL else None
    if metal is None: metal = np.clip(.5 + .22 * z(blur(h, S / 200) - blur(h, S / 20)), 0, 1)
    save(col, f'{OUT}/tex/{name}.webp', 76)
    N = min(S, 1024 if name in HERO else 512)
    save(np.concatenate([rs(nor, N)[..., :2], rs(rough, N)[..., None]], -1), f'{OUT}/tex/{name}_n.webp', 80)
    save(np.stack([rs(h, N), rs(ao, N), rs(metal, N)], -1), f'{OUT}/tex/{name}_h.webp', 78)
    lin = [round(float(c), 4) for c in (col.reshape(-1, 3) ** 2.2).mean(0)]
    print(name, lin, flush=True)
    return name, lin + [round(float(rough.mean()), 2)]


def build(name):
    return emit(name, authored.ALL[name]() if name in authored.ALL else scan(name))


def wear():
    S = 256
    nz = np.stack([noise(S, 4, 20 + i, 5) for i in range(3)], -1)
    save(np.clip(.5 + (nz - nz.mean((0, 1))) / nz.std((0, 1)) * .17, 0, 1), f'{OUT}/tex/noise.webp', 90)
    S = 1024; R = np.random.default_rng(77)
    # grime: R smudges and fingerprints, G scratches, B chipping
    smudge = span(.5 * z(noise(S, 5, 60, 5)) + .5 * z(gray('SurfaceImperfections015', 'alpha', S)) + .4 * z(gray('Smear002', 'rough', S)))
    smudge = np.clip(smudge * .85 + gray('Fingerprints001', 'alpha', S) * .3, 0, 1)
    w = Wrap(S, 1)
    for i in range(260):
        x, y = R.uniform(0, S, 2); a = R.normal(.4, .5) if i % 3 else R.uniform(0, 6.3); L = R.uniform(15, 160); bend = R.normal(0, .004)
        pts = [(x, y)]
        for _ in range(8): a += bend * L / 8; x += math.cos(a) * L / 8; y += math.sin(a) * L / 8; pts.append((x, y))
        w.line(pts, int(R.uniform(70, 255)), 1 if i % 6 else 2)
    scr = np.maximum(w.arr(), np.clip(gray('Scratches002', 'alpha', S) * 1.5, 0, 1) * .8)
    chip = span(.55 * z(load('rusty_metal_04', 'arm', S)[..., 2]) + .45 * z(noise(S, 16, 61, 5)))
    save(np.dstack([smudge, scr, chip]), f'{OUT}/tex/grime.webp', 82)
    # weather: R streaks running down, G blotches, B speckle
    st = load('rusty_metal_02', 'diff', S); st = z(st[..., 0] - st[..., 2])
    fall = ndimage.gaussian_filter(R.random((S, S)).astype(np.float32), (90, 2.5), mode='wrap')
    fall2 = ndimage.gaussian_filter(R.random((S, S)).astype(np.float32), (160, 9), mode='wrap')
    streak = span(.5 * z(fall) + .4 * z(fall2) + .3 * st)
    blot = span(z(noise(S, 6, 62, 6)))
    speck = span(z(blur(R.random((S, S)).astype(np.float32), 1.2)) * .7 + .5 * z(noise(S, 40, 63, 3)))
    save(np.dstack([streak, blot, speck]), f'{OUT}/tex/weather.webp', 80)


if __name__ == '__main__':
    names = sorted(set(SPEC) | set(authored.ALL))
    args = sys.argv[1:]
    todo = [a for a in args if a != 'wear'] if args else names
    meta = read_meta()
    with Pool(4) as pool:
        for k, v in pool.imap_unordered(build, todo): meta.setdefault('tex', {})[k] = v
    if not args or 'wear' in args: wear()
    write_meta(meta)
