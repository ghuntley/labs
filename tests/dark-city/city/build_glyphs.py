"""Bakes signed distance fields of sign lettering. python build_glyphs.py [SRC=/tmp/src]
glyphs.bin is read by js/city/signs.js, which sets any text from it."""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../tools'))
from pack import Pack

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/src'
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&\'.,-:!?/$#%+()'
CAP, PAD, SS = 40, 10, 4  # cap height and padding in texels, supersampling
FONTS = [('deco', 'limelight', None), ('cond', 'bebas', None), ('slab', 'alfa', None), ('sans', 'oswald', 600), ('fat', 'abril', None)]

meta, blobs, off = {}, [], 0
for name, f, wght in FONTS:
    path = f'{SRC}/fonts/{f}.ttf'
    probe = ImageFont.truetype(path, 200); bb = probe.getbbox('H', anchor='ls'); capr = -bb[1] / 200
    font = ImageFont.truetype(path, int(round(CAP * SS / capr)))
    if wght:
        try: font.set_variation_by_axes([wght])
        except Exception as e: print(e)
    g = {}
    for ch in CHARS:
        x0, y0, x1, y1 = font.getbbox(ch, anchor='ls')
        adv = font.getlength(ch) / SS
        # snap box to texel grid
        X0, Y0 = int(np.floor(x0 / SS)) - PAD, int(np.floor(y0 / SS)) - PAD
        X1, Y1 = int(np.ceil(x1 / SS)) + PAD, int(np.ceil(y1 / SS)) + PAD
        w, h = X1 - X0, Y1 - Y0
        im = Image.new('L', (w * SS, h * SS), 0)
        ImageDraw.Draw(im).text((-X0 * SS, -Y0 * SS), ch, font=font, fill=255, anchor='ls')
        m = np.asarray(im) > 127
        d = (ndimage.distance_transform_edt(m) - ndimage.distance_transform_edt(~m)) / SS
        d = d.reshape(h, SS, w, SS).mean((1, 3))
        q = np.clip(np.round(128 + d / PAD * 127), 0, 255).astype(np.uint8)
        blobs.append(q.ravel()); g[ch] = [off, w, h, X0, Y0, round(adv, 1)]; off += w * h
    meta[name] = {'g': g, 'sp': round(font.getlength(' ') / SS, 1)}

p = Pack(cap=CAP, pad=PAD, fonts=meta)
p.add('sdf', np.concatenate(blobs), 'u1')
p.save(f'{ROOT}/games/dark-city/assets/city/glyphs.bin')
