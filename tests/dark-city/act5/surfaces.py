"""Scanned surfaces for act 5's sets, packed the way the renderer's library reads them:
tex/<name>.webp colour, <name>_n.webp normal x, y and roughness, <name>_h.webp height, occlusion and metal (or crests).
Writes js/acts/act5/lib/scanmeta.js with each surface's mean colour and roughness.
python3 surfaces.py [names...]"""
import json, math, os, sys
sys.dont_write_bytecode = True
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

def P(src, S=1024, N=None, sat=.7, mean=.4, con=1., r=.85, sp=.06, n=1., face=None, swell=10, joint=0., **kw):
    return dict(src=src, S=S, N=N or S, sat=sat, mean=mean, con=con, r=r, sp=sp, n=n, face=face, swell=swell, joint=joint, **kw)


SPEC = {
    'stock': P('brick_wall_09', sat=.55, mean=.40, con=1.15, n=1.8, face=.85, swell=24, joint=.6, mortar=.38),
    'pressed': P('red_brick', sat=.7, mean=.36, n=1.0, face=.85, swell=16, joint=.5, mortar=-.1),
    'soot': P('brick_wall_08', sat=.5, mean=.26, con=1.1, n=1.0, face=.8, swell=20, joint=.5, mortar=-.25),
    'wash': P('whitewashed_brick', sat=.4, mean=.55, con=1.2, r=.8, n=1.0, face=.85, swell=20, joint=.4),
    'setts': P('cobblestone_floor_07', sat=.35, mean=.34, r=.72, sp=.08, n=1.0, face=.85, swell=8, joint=.3),
    'render': P('plaster_grey_04', sat=.5, mean=.45, con=1.3, n=1.2, swell=6),
    'dressed': P('concrete_wall_005', S=512, sat=.4, mean=.45, con=.9, n=.8, swell=6),
    'poured': P('concrete_layers', sat=.4, mean=.42, con=1.0, n=1.0, swell=6),
    'timber': P('rough_wood', S=512, sat=.6, mean=.36, con=1.1, r=.8, n=1.0, swell=6),
    'boards': P('wood_planks_grey', sat=.7, mean=.38, con=1.1, r=.78, n=1.0, face=.85, swell=10, joint=.4),
    'cast': P('rusty_metal_sheet', S=512, sat=.8, mean=.36, con=1.2, r=.55, sp=.1, n=1.4, swell=6, metal=True),
}


def maps(a, S):
    d = scan_dir(a)
    col, nor, arm = img(d + '/diff.jpg', S), img(d + '/nor.jpg', S), img(d + '/arm.jpg', S)
    h = img(d + '/disp.jpg', S)[..., 0] if os.path.exists(d + '/disp.jpg') else lum(col)
    ao = arm[..., 0]
    if ao.mean() < .3: ao = np.ones_like(ao)
    return col, nor, np.clip(ao / max(float(np.percentile(ao, 95)), .5), 0, 1), arm[..., 1], arm[..., 2], span(h)


def build(name):
    p = SPEC[name]; S = p['S']
    col, nor, ao, rough, metal, h = maps(p['src'], S)
    h = z(h - blur(h, S / p['swell']))
    if p['joint']: h = h + p['joint'] * z(ao - blur(ao, S / p['swell']))
    h = span(blur(h, S / 900), .5, 98)
    med = float(np.clip(np.median(h), .15, .9))
    if p['face']: h = h ** (math.log(p['face']) / math.log(med))
    joint = ss(.75, .35, h) if p['face'] else np.zeros_like(h)

    if p.get('mortar'):  # paler or darker joints, as the courses of a real wall read from afar
        L = lum(col); m = np.array([1.04, 1.0, .92], np.float32) * L.mean() * (1 + p['mortar'])
        grain = (1 + .08 * z(noise(S, 64, 3, 3)))[..., None]
        col = mix(col, m * grain, joint * .75)
    if name == 'render':  # stains and trowel marks of a second scan over the first
        c2, n2, _, r2, _, h2 = maps('dirty_concrete', S)
        stain = np.clip(z(blur(lum(c2), 2)), -2.5, 2)
        col = col * (1 + .09 * stain[..., None])
        nor = add_normals(nor, n2, .3); h = span(.6 * z(h) + .4 * z(h2 - blur(h2, S / 6)))
        rough = rough * .6 + r2 * .4
    if name == 'dressed':
        c2, n2, _, _, _, _ = maps('rock_01', S)
        col = col * (1 + .12 * np.clip(z(lum(c2)), -2.5, 2.5)[..., None]); nor = add_normals(nor, n2, .5)
    if name == 'setts':  # no moss in a city that never sees the sun
        g = ss(.0, .06, col[..., 1] - (col[..., 0] + col[..., 2]) / 2)
        col = mix(col, np.repeat(lum(col)[..., None], 3, -1) * np.array([1, .97, .92], np.float32), g)
        h = span(blur(ndimage.grey_opening(h, size=3, mode='wrap'), S / 600), .5, 99)
    if name == 'cast':
        rust = ss(.08, .2, blur(col[..., 0] - col[..., 2], 1))
        c2, _, _, _, _, _ = maps('rusty_metal_04', S)
        chip = ss(.78, .86, span(z(blur(c2[..., 0] - c2[..., 2], 1)) * .6 + z(noise(S, 6, 9, 5)) * .5))
        rust = np.maximum(rust * .8, chip)
        col = mix(np.repeat(lum(col)[..., None], 3, -1), C('#5a3420') * (.6 + .8 * span(lum(c2)))[..., None], rust)
        metal = np.clip(.35 - rust * .5, 0, 1); rough = .45 + rust * .45 + (rough - rough.mean())
        h = span(h - rust * .3)

    col = col * (.7 + .3 * ao[..., None])
    L = lum(col)[..., None]; col = L + (col - L) * p['sat']
    mu = col.mean((0, 1)); col = mu + (col - mu) * p['con']
    col = np.clip(col * (p['mean'] / max(float(lum(col).mean()), 1e-3)), 0, 1)

    d = rough - rough.mean(); s = float(d.std())
    d = z(d / max(s, 1e-3) * .7 - z(h) * .5) * p['sp'] if s < p['sp'] else d / s * min(s, p['sp'] * 2)
    rough = np.clip(p['r'] + d + joint * .06, .05, 1)
    nor = unit((nor[..., :2] * 2 - 1) * p['n'])

    cav = np.maximum(blur(h, S / 64) - h, 0) * 2.2 + np.maximum(blur(h, S / 16) - h, 0) * 1.2
    ao = np.clip(np.minimum(ao, .45 + .55 * (1 - .65 * (1 - np.exp(-cav / .65)))), .3, 1)
    third = metal if p.get('metal') else np.clip(.5 + .22 * z(blur(h, S / 200) - blur(h, S / 20)), 0, 1)
    N = p['N']
    size = save(col, f'tex/{name}', 78)
    size += save(np.concatenate([rs(nor, N)[..., :2], rs(rough, N)[..., None]], -1), f'tex/{name}_n', 80)
    size += save(np.stack([rs(h, N), rs(ao, N), rs(third, N)], -1), f'tex/{name}_h', 76)
    lin = [round(float(c), 4) for c in (col.reshape(-1, 3) ** 2.2).mean(0)]
    print(name, lin, size // 1024, 'kB', flush=True)
    return name, lin + [round(float(rough.mean()), 2)]


if __name__ == '__main__':
    for a in {p['src'] for p in SPEC.values()} | {'dirty_concrete', 'rock_01', 'rusty_metal_04'}: scan_dir(a)
    with Pool(4) as pool: put_meta(dict(pool.imap_unordered(build, sys.argv[1:] or list(SPEC))))
