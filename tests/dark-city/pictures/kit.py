"""Shared setup for the picture builders: the painting kit and sources of the prop library, at a larger scale."""
import os, sys, json, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../props'))
import fetch, sources
import paint, img
fetch.SRC = img.SRC  # fetch.py reads its own first argument otherwise
from paint import *
from PIL import Image, ImageDraw, ImageFilter, ImageOps, ImageEnhance, ImageChops

OUTD = os.path.join(img.GAME, 'assets/pictures')
os.makedirs(OUTD, exist_ok=True)
CACHE = os.path.join(img.SRC, 'pictures'); os.makedirs(CACHE, exist_ok=True)

MORE_FONTS = {
    'pen': ('apache/homemadeapple/HomemadeApple-Regular.ttf', 'Homemade Apple (Apache-2.0)'),
    'kid': ('ofl/gloriahallelujah/GloriaHallelujah.ttf', 'Gloria Hallelujah (OFL)'),
    'scrawl': ('apache/permanentmarker/PermanentMarker-Regular.ttf', 'Permanent Marker (Apache-2.0)'),
    'chalk': ('ofl/cabinsketch/CabinSketch-Regular.ttf', 'Cabin Sketch (OFL)'),
    'fat': ('ofl/abrilfatface/AbrilFatface-Regular.ttf', 'Abril Fatface (OFL)'),
    'geo': ('ofl/josefinsans/JosefinSans%5Bwght%5D.ttf', 'Josefin Sans (OFL)'),
}
sources.FONTS.update(MORE_FONTS)


def need(*arts):
    for k in sources.FONTS: fetch.font(k)
    for k in arts: fetch.art(k)


def scale(k):
    """Sets the supersampling of every tile drawn from now on."""
    paint.K = k
    for m in list(sys.modules.values()):
        if m and getattr(m, 'K', None) is not None and hasattr(m, 'Tile'): m.K = k


def out(im, name, size=1280, q=80):
    if not isinstance(im, Image.Image): im = I(im)
    im = im.copy(); im.thumbnail((size, size), Image.LANCZOS)
    p = f'{OUTD}/{name}.webp'; im.save(p, 'WEBP', quality=q, method=6, **({'alpha_quality': 60} if im.mode == 'RGBA' else {}))
    print(name, im.size, f'{os.path.getsize(p) / 1e3:.0f}K', flush=True)
    return im


def fetch_to(url, name):
    p = f'{CACHE}/{name}'
    if not os.path.exists(p):
        subprocess.run(['curl', '-sSfL', '--retry', '3', '-m', '90', '-A', fetch.UA, '-H', 'AIC-User-Agent: dark-city-build', '-o', p + '.part', url], check=True)
        os.replace(p + '.part', p)
    return p
