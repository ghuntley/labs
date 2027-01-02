# Pictures for the false cave, the library stacks and the service bay.
import math, random
import numpy as np, cv2
from common import *
import surf, art, tex, fonts
from strayart import made, sheet, relief, img, M, lit, dec, sub
from art import rs, lum, nrm, nz, arr, canvas, rgb8
from gentex import h2n, pnoise, blur, sstep, mix, col, uv as guv

tex.T('sl_caverock', 'ph:rock_face_04', 3.0, n=0.6, con=0.9, k=1.4, d=0.08)


@made('sl_books', sheet='books', ver='2')
def _books(): return relief(np.clip(rs(sheet('books'), 1024, 1024) * 1.35, 0, 1), 5, 0.6)


def bookrow(i, flip=False, part=None):
    """UV rect of one shelf row of sl_books."""
    v0 = 1 - (i % 4 + 1) / 4 + 0.012; v1 = v0 + 0.25 - 0.02
    u0, u1 = part or (0.0, 1.0)
    return (u1, v0, u0, v1) if flip else (u0, v0, u1, v1)


@made('sl_holo', 4 / 3, sheet='holo')
def _holo():
    c = rs(sheet('holo'), 512, 384); l = lum(c); y, x = np.mgrid[0:384, 0:512] / np.array([384, 512], np.float32)[:, None, None]
    f = sstep(0.55, 0.3, np.hypot(x - 0.5, y - 0.5)) * (0.8 + 0.2 * (np.arange(384)[:, None] % 3 > 0))
    return dict(c=np.repeat(np.clip(l * 1.6 * f, 0, 1)[..., None], 3, 2).astype(np.float32), q=75)


@made('sl_labels')
def _labels():
    """Eight typed catalogue cards in brass holders, two across and four down."""
    im, d = canvas(512, 512, '#8a7040'); f = fonts.font('type', 30); g = fonts.font('type', 20)
    T = [('A  001-140', 'GENEALOGY'), ('B  141-260', 'CONTRACTS'), ('C  261-399', 'MEDICINE'), ('D  400-512', 'CRYOGENICS'),
         ('E  513-640', 'HERALDRY'), ('F  641-777', 'CYBERNETICS'), ('G  778-900', 'ORBITAL LAW'), ('H  901-999', 'PRIVATE')]
    for i, (a, b) in enumerate(T):
        x, y = (i % 2) * 256, (i // 2) * 128
        d.rectangle([x + 10, y + 10, x + 246, y + 118], fill=(214, 206, 186)); d.text((x + 128, y + 48), a, font=f, fill=(30, 28, 26), anchor='mm'); d.text((x + 128, y + 90), b, font=g, fill=(60, 50, 44), anchor='mm')
    c = arr(im) * (0.85 + 0.2 * pnoise(512, 16, 3, 3))[..., None]
    return dict(c=c, r=0.6, q=75)


@made('sl_marks')
def _marks():
    """Stencilled bay markings, four rows."""
    im, d = canvas(512, 512, '#000000'); f = fonts.font('stencil', 84); j = fonts.font('jp', 70)
    for i, (t, ff) in enumerate((('BAY 03', f), ('整備区画', j), ('KEEP CLEAR', fonts.font('stencil', 70)), ('立入禁止', j))): d.text((256, 64 + i * 128), t, font=ff, fill=(255, 255, 255), anchor='mm')
    o = arr(im)[..., 0] * sstep(0.25, 0.5, pnoise(512, 24, 8, 4) + 0.12)
    return dict(c=np.ones((512, 512, 3), np.float32), o=o.astype(np.float32), r=0.6)
