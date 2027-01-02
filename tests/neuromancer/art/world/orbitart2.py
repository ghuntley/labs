# Further pictures for the restaurant, the cells, Haniwa and Rue Jules Verne.
import math, random
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
from common import *
import art, fonts
from art import rs, lum, nrm, rgb8, arr, nz, canvas
from gentex import h2n, pnoise, blur, sstep, mix, col
from orbitart import made, reg

@made('ob_inlay')
def _inlay():
    """Marquetry medallion for the restaurant floor."""
    S = 512; y, x = (np.mgrid[0:S, 0:S].astype(np.float32) + 0.5) / S * 2 - 1; r = np.hypot(x, y); a = np.arctan2(y, x)
    dark, mid, pale, br = col('#2a140c'), col('#6a3420'), col('#b08a60'), col('#c8a050')
    seg = (a / math.tau * 16) % 1; k = np.floor(a / math.tau * 16) % 2
    star = r < 0.25 + 0.4 * np.abs(np.cos(a * 4)) ** 6
    c = np.where(k[..., None] > 0, dark, mid)
    half = (seg < 0.5)[..., None]; c = np.where(star[..., None], np.where(half, pale * 0.8, pale * 0.55), c)
    c = np.where((r < 0.12)[..., None], dark, c)
    ring = (np.abs(r - 0.7) < 0.012) | (np.abs(r - 0.93) < 0.015) | (np.abs(r - 0.12) < 0.01)
    band = (r > 0.72) & (r < 0.91); zig = np.abs(((a / math.tau * 48) % 1) - 0.5) * 2
    c = np.where(band[..., None], np.where(((r - 0.72) / 0.19 < zig)[..., None], mid * 1.2, dark), c)
    grain = art.nz(S, S, 32, 4); c = c * (0.85 + 0.3 * grain[..., None]); c = np.where(ring[..., None], br, c)
    return dict(c=c.astype(np.float32), o=sstep(0.97, 0.96, r).astype(np.float32), r=np.where(ring, 0.25, 0.3).astype(np.float32), m=ring.astype(np.float32))

@made('ob_deco')
def _deco():
    """Gilt sunburst fretwork."""
    S = 512; im = Image.new('L', (S * 2, S * 2)); d = ImageDraw.Draw(im); Z = S * 2; cx, cy = Z / 2, Z
    for i in range(25):
        a = math.pi * (i + 0.5) / 25; L = Z * (0.95 if i % 2 else 0.75); L = min(L, (Z / 2 - 10) / max(abs(math.cos(a)), 0.5))
        d.line([cx + math.cos(a) * 150, cy - math.sin(a) * 150, cx + math.cos(a) * L, cy - math.sin(a) * L], fill=255, width=12 if i % 2 else 7)
    for r in (150, 260, 380, 480): d.arc([cx - r, cy - r, cx + r, cy + r], 180, 360, fill=255, width=12)
    d.pieslice([cx - 110, cy - 110, cx + 110, cy + 110], 180, 360, fill=255)
    o = arr(im.resize((S, S), Image.LANCZOS)); return dict(c=np.ones((S, S, 3), np.float32) * col('#d0a860'), o=o, r=0.35, m=1.0)

@made('ob_carpet', 0.5)
def _carpet():
    w, h = 256, 512; y, x = np.mgrid[0:h, 0:w].astype(np.float32); u = (x / w - 0.5) * 2; v = y / w * 2
    e = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y))
    base, g, dk = col('#5a1420'), col('#b08a48'), col('#2a0a10')
    q = np.abs(((u * 3) % 1) - 0.5) + np.abs(((v * 3) % 1) - 0.5)
    c = np.where((q < 0.22)[..., None], dk, base); c = np.where((np.abs(q - 0.3) < 0.03)[..., None], g * 0.8, c)
    c = np.where((e < 26)[..., None], dk, c); c = np.where(((np.abs(e - 8) < 2) | (np.abs(e - 24) < 2.5))[..., None], g, c)
    zz = ((x + y) // 8) % 2; c = np.where(((e > 12) & (e < 20) & (zz > 0))[..., None], g * 0.7, c)
    return dict(c=(c * (0.8 + 0.3 * nz(w, h, 64, 2, 2)[..., None])).astype(np.float32), r=0.95)

@made('ob_nums', 2.0)
def _nums():
    """Door numbers 30..45 in an 8x2 atlas."""
    w, h = 512, 256; im, d = canvas(w, h, (8, 10, 16)); f = fonts.font('tech', 30)
    for i in range(16):
        x, y = (i % 8) * 64, (i // 8) * 128; d.text((x + 32, y + 64), str(30 + i), font=f, fill=(200, 220, 255), anchor='mm')
        d.rectangle([x + 8, y + 30, x + 56, y + 98], outline=(70, 90, 140), width=2)
    return dict(c=arr(im))

@made('ob_menu', 0.75)
def _menu():
    """The house's discreet list of services."""
    w, h = 192, 256; im, d = canvas(w, h, (10, 6, 14)); R = random.Random(2)
    d.text((w / 2, 26), 'TARIF', font=fonts.font('roman', 22), fill=(255, 120, 170), anchor='mm'); d.line([30, 44, w - 30, 44], fill=(200, 160, 90), width=1)
    for i, t in enumerate(['Salon', 'Suite', 'Lounge', 'Private room', 'An hour', 'An evening', 'Discretion']):
        y = 64 + i * 25; d.text((18, y), t, font=fonts.font('serif', 14), fill=(230, 210, 220)); d.text((w - 18, y), f'{(i + 2) * 150}', font=fonts.font('serif', 14), fill=(220, 180, 100), anchor='ra')
    return dict(c=arr(im))

@made('ob_print', 0.5)
def _print():
    """Continuous printout of zeros with sprocket margins."""
    w, h = 128, 256; im, d = canvas(w, h, (226, 226, 218)); f = fonts.font('mono', 11)
    for y in range(0, h, 32): d.rectangle([14, y, w - 14, y + 15], fill=(205, 218, 208))
    for y in range(2, h, 11): d.text((18, y), '0' * 16, font=f, fill=(70, 70, 80))
    for y in range(6, h, 16):
        for x in (6, w - 7): d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=(90, 90, 90))
    return dict(c=arr(im), r=0.85)

@made('ob_lux')
def _lux():
    """Haniwa's flush control glass, 2x2."""
    S = 256; im, d = canvas(S, S, (4, 5, 8)); R = random.Random(6); f = fonts.font('tech', 9)
    for i in range(4):
        x, y = (i % 2) * 128, (i // 2) * 128; c = [(255, 90, 60), (255, 190, 120), (140, 190, 255), (255, 70, 50)][i]; dm = tuple(v // 4 for v in c)
        d.text((x + 10, y + 10), ['HANIWA', 'CABIN', 'NAV', 'ALERT'][i], font=f, fill=c); d.line([x + 10, y + 26, x + 118, y + 26], fill=dm)
        if i == 0:
            for j in range(6): d.text((x + 10, y + 34 + j * 14), '0000 0000 0000', font=fonts.font('mono', 13), fill=c)
        elif i == 1:
            for j in range(3):
                cx = x + 28 + j * 36; d.arc([cx - 14, y + 44, cx + 14, y + 72], 0, 360, fill=dm, width=3); d.arc([cx - 14, y + 44, cx + 14, y + 72], -90, R.randint(0, 220), fill=c, width=3)
            for j in range(4): d.rounded_rectangle([x + 12 + j * 27, y + 92, x + 32 + j * 27, y + 112], 4, outline=c)
        elif i == 2:
            d.ellipse([x + 24, y + 36, x + 104, y + 116], outline=dm, width=2); d.ellipse([x + 54, y + 66, x + 74, y + 86], fill=dm); d.arc([x + 34, y + 46, x + 94, y + 106], 200, 80, fill=c, width=2)
        else:
            d.polygon([(x + 64, y + 38), (x + 96, y + 94), (x + 32, y + 94)], outline=c, width=3); d.text((x + 64, y + 74), '!', font=fonts.font('tech', 26), fill=c, anchor='mm'); d.text((x + 64, y + 110), 'BRIDGE SEALED', font=f, fill=c, anchor='mm')
    return dict(c=arr(im))

def _iron(c=(0.12, 0.12, 0.12), r=0.5, m=0.6):
    """Wrought balcony railing."""
    w, h = 512, 256; im = Image.new('L', (w * 2, h * 2)); d = ImageDraw.Draw(im); W, H = w * 2, h * 2
    d.rectangle([0, 0, W, 22], fill=255); d.rectangle([0, H - 22, W, H], fill=255); d.rectangle([0, 90, W, 102], fill=255); d.rectangle([0, H - 102, W, H - 90], fill=255)
    for i in range(8):
        x = i * 128; d.rectangle([x, 0, x + 10, H], fill=255); d.ellipse([x + 30, 26, x + 100, 88], outline=255, width=9); d.ellipse([x + 30, H - 88, x + 100, H - 26], outline=255, width=9)
        d.arc([x + 10, 110, x + 128, 400], 270, 90, fill=255, width=9); d.arc([x + 10, 110, x + 128, 400], 90, 270, fill=255, width=9)
        d.ellipse([x + 44, 220, x + 94, 290], outline=255, width=9)
    return dict(c=np.ones((h, w, 3), np.float32) * np.array(c, np.float32), o=arr(im.resize((w, h), Image.LANCZOS)), r=r, m=m)
reg('ob_iron', _iron, 2.0, 2); reg('ob_gilt', lambda: _iron((0.85, 0.68, 0.4), 0.45, 0.5), 2.0)

@made('ob_shutter', 0.5)
def _shutter():
    w, h = 128, 256; y, x = np.mgrid[0:h, 0:w].astype(np.float32); sl = (y % 12) / 12
    fr = (x < 14) | (x > w - 14) | (y < 14) | (y > h - 14) | (np.abs(y - h / 2) < 8)
    hh = np.where(fr, 1.0, sl * 0.8).astype(np.float32); n = nz(w, h, 8, 3)
    c = np.ones((h, w, 3), np.float32) * ((0.45 + 0.5 * hh) * (0.85 + 0.2 * n))[..., None]
    return dict(c=c, n=nrm(blur(hh, 0.8, False), 4), r=0.6)

@made('ob_mosaic', v=2)
def _mosaic():
    """Compass rose set into the paving."""
    S = 512; y, x = (np.mgrid[0:S, 0:S].astype(np.float32) + 0.5) / S * 2 - 1; r = np.hypot(x, y); a = np.arctan2(y, x)
    pale, dark, red = col('#8a8072'), col('#5a544c'), col('#7a5e50')
    k = (a / math.tau * 8) % 1; d = np.abs(k - 0.5) * 2; star = r < 0.85 - 0.6 * d
    c = np.where((r < 0.8)[..., None], pale, dark); c = np.where(star[..., None], np.where((k < 0.5)[..., None], dark, red), c)
    c = np.where(((r > 0.84) & (r < 0.9))[..., None], pale, c)
    cell = (np.floor(r * 40) * 7 + np.floor(a * 60 / math.tau * 2)) ; j = (np.sin(cell * 12.9898) * 43758.5) % 1
    joint = ((r * 40) % 1 < 0.08) | ((a * 120 / math.tau) % 1 < 0.08)
    c = c * (0.85 + 0.25 * j[..., None]) * (0.8 + 0.3 * nz(S, S, 8, 5)[..., None]) * np.where(joint, 0.7, 1.0)[..., None]
    return dict(c=c.astype(np.float32), o=sstep(0.98, 0.97, r).astype(np.float32), r=0.8)
