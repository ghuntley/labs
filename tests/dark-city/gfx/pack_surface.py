#!/usr/bin/env python3
"""Packs a downloaded PBR surface (Poly Haven, ambientCG or loose maps) the way the renderer's library reads it.

  python3 tests/dark-city/gfx/pack_surface.py SRC_DIR games/dark-city/assets/act7/tex/soot [--size 1024]
      [--data 512] [--rough 0.8] [--mean 0.4] [--sat 0.8] [--con 1.0] [--normal 1.0] [--metal] [--atlas]
      [--meta games/dark-city/js/acts/act7/surfaces-meta.js]

Writes <out>.webp (colour), <out>_n.webp (normal x, y, roughness) and <out>_h.webp (height, occlusion,
metalness or crests) and prints the `avg` to register with. With --meta the value is kept in a module
`export const AVG = { name: [r, g, b, rough] }`, ready for registerSurfaces(AVG, { path: 'act7/tex', prefix: 'act7/' }).
Maps are found by the usual names; name one outright with --color, --nor, --roughness, --height, --ao, --metalness, --arm.
"""
import argparse, glob, json, os, re, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *

NAMES = {
    'color': r'(diff|diffuse|albedo|base_?colou?r|colou?r|col)(_|\d|$)',
    'arm': r'(^|_)(arm|orm)(_|\d|$)',
    'nor': r'(nor_gl|normalgl|normal_gl|opengl|(^|_)nor(mal)?(_|\d|$))',
    'nordx': r'(nor_dx|normaldx|normal_dx|directx)',
    'roughness': r'rough',
    'height': r'(disp|height|bump)',
    'ao': r'((^|_)ao(_|\d|$)|occlusion)',
    'metalness': r'metal',
}


def find(src, key):
    files = sorted(f for f in glob.glob(os.path.join(src, '**', '*'), recursive=True) if re.search(r'\.(jpe?g|png|webp|tiff?)$', f, re.I))
    for f in files:
        stem = os.path.splitext(os.path.basename(f))[0].lower()
        if key == 'color' and re.search(r'rough|normal|nor_|disp|metal|spec', stem): continue
        if key == 'nor' and re.search(NAMES['nordx'], stem): continue
        if re.search(NAMES[key], stem): return f


def read(f, S):
    im = Image.open(f)
    if im.mode in ('I;16', 'I;16B', 'I'):
        a = np.asarray(im, np.float32); a = a / (65535 if a.max() > 255 else 255)
        im = Image.fromarray(a, 'F').resize((S, S), Image.BILINEAR)
        return np.repeat(np.asarray(im)[..., None], 3, -1)
    return np.asarray(im.convert('RGB').resize((S, S), Image.LANCZOS), np.float32) / 255


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--size', type=int, default=1024); ap.add_argument('--data', type=int, help='size of the normal and height maps')
    ap.add_argument('--rough', type=float, help='mean roughness to move to'); ap.add_argument('--mean', type=float, help='mean sRGB brightness to move to')
    ap.add_argument('--sat', type=float, default=1); ap.add_argument('--con', type=float, default=1); ap.add_argument('--normal', type=float, default=1)
    ap.add_argument('--metal', action='store_true', help='keep metalness; register with metalMap: 1')
    ap.add_argument('--atlas', action='store_true', help='maps do not tile')
    ap.add_argument('--quality', type=int, default=80); ap.add_argument('--meta')
    for k in ('color', 'nor', 'roughness', 'height', 'ao', 'metalness', 'arm'): ap.add_argument('--' + k)
    A = ap.parse_args(); S = A.size; N = A.data or S
    F = {k: getattr(A, k, None) or find(A.src, k) for k in NAMES}
    if not F['color']: sys.exit(f'no colour map in {A.src}')
    mode = 'nearest' if A.atlas else 'wrap'
    soft = lambda a, s: ndimage.gaussian_filter(a, s, mode=mode)
    g = lambda k: read(F[k], S)[..., 0] if F[k] else None

    col = read(F['color'], S)
    arm = read(F['arm'], S) if F['arm'] else None
    ao = g('ao') if F['ao'] or arm is None else arm[..., 0]
    rough = g('roughness') if F['roughness'] or arm is None else arm[..., 1]
    metal = (g('metalness') if F['metalness'] or arm is None else arm[..., 2]) if A.metal else None
    if A.metal and metal is None: metal = np.ones((S, S), np.float32)
    if ao is not None and ao.mean() < .3: ao = None
    if ao is not None: ao = np.clip(ao / max(float(np.percentile(ao, 95)), .5), 0, 1)

    h = g('height')
    h = span(h) if h is not None else span(soft(lum(col), S / 500))
    if not A.atlas: h = span(h - .7 * soft(h, S / 8), .5, 98)
    if rough is None: rough = np.clip(.75 - .06 * z(h), 0, 1)
    if A.rough is not None: rough = rough - rough.mean() + A.rough
    rough = np.clip(rough, .05, 1)

    if F['nor']: nor = read(F['nor'], S)
    elif F['nordx']: nor = read(F['nordx'], S).copy(); nor[..., 1] = 1 - nor[..., 1]
    else: nor = normal_from(soft(h, .7), S / 300, mode)
    n = (nor[..., :2] * 2 - 1) * A.normal
    n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True) / .95, 1) * .5 + .5

    cav = np.maximum(soft(h, S / 64) - h, 0) * 2.2 + np.maximum(soft(h, S / 16) - h, 0) * 1.2
    cav = 1 - .65 * (1 - np.exp(-cav / .65))
    ao = np.clip(cav if ao is None else np.minimum(ao, .4 + .6 * cav), .3, 1)
    third = metal if metal is not None else np.clip(.5 + .22 * z(soft(h, S / 200) - soft(h, S / 20)), 0, 1)

    L = lum(col)[..., None]; col = L + (col - L) * A.sat
    mu = col.mean((0, 1)); col = mu + (col - mu) * A.con
    if A.mean: col = col * (A.mean / max(float(lum(col).mean()), 1e-3))
    col = np.clip(col, 0, 1)

    out = os.path.abspath(re.sub(r'\.webp$', '', A.out))
    save(col, out + '.webp', A.quality)
    save(np.concatenate([rs(n, N), rs(rough, N)[..., None]], -1), out + '_n.webp', A.quality)
    save(np.stack([rs(h, N), rs(ao, N), rs(third, N)], -1), out + '_h.webp', A.quality - 2)
    avg = [round(float(c), 4) for c in (col.reshape(-1, 3) ** 2.2).mean(0)] + [round(float(rough.mean()), 2)]
    name = os.path.basename(out)
    kb = sum(os.path.getsize(out + s + '.webp') for s in ('', '_n', '_h')) // 1024
    print(f'{name}: {json.dumps(avg)}  ({kb} kB; found ' + ', '.join(k for k in F if F[k]) + ')')
    if A.meta:
        table = json.loads(open(A.meta).read().split('=', 1)[1].strip().rstrip(';')) if os.path.exists(A.meta) else {}
        table[name] = avg
        with open(A.meta, 'w') as f: f.write('// Mean linear colour and roughness of each surface, from tests/dark-city/gfx/pack_surface.py\nexport const AVG = ' + json.dumps(table, sort_keys=True) + ';\n')


if __name__ == '__main__': main()
