"""Textures for the things inside Rorschach: the septum membrane and the fabric and mesh of human hardware.
   python tests/blindsight/alien/props.py"""
import numpy as np
from alib import *
import src
from surfaces import flat, lum, finish


def septum(n=1024):
    """A grown diaphragm: spiral fibres, concentric growth, crystalline inclusions."""
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n * 2 - 1
    r = np.hypot(x, y); a = np.arctan2(y, x)
    P = np.stack([x, y, np.zeros_like(x)], -1)
    w = noise(P, 2.0, 3, 3); w2 = noise(P, 8, 3, 4)
    # overlapping blades of an iris, nine of them, each finely striated
    sp = (a / (2 * np.pi) + r * 0.22 + w * 0.06) * 13
    k = np.floor(sp) % 13; t = sp % 1
    Q = np.stack([np.cos(a + r * 2.2) * 8, np.sin(a + r * 2.2) * 8, r * 1.5], -1)
    fib = noise(Q, 2.0, 4, 5); stri = 0.5 + 0.5 * np.sin(t * 60 + fib * 4)
    blade = np.sin(t * np.pi) ** 0.7 * (0.6 + 0.4 * np.sin(k * 2.4))
    rings = (0.5 + 0.5 * np.sin(r * 40 + t * 3)) * 0.5
    hubm = ss(0.16, 0.05, r + w * 0.05)
    rim = ss(0.7, 0.95, r)
    c = cells(P, 14, 7); incl = ss(0.35, 0.2, c[..., 0]) * (c[..., 2] > 0.8) * (1 - hubm)
    vc = cells(P + w[..., None] * 0.2, 6, 12); vein = ss(0.07, 0.0, vc[..., 1] - vc[..., 0])
    H = blade * 0.4 + fib * 0.3 + stri * 0.05 + rings * 0.08 + incl * 0.1 + vein * 0.15
    H = H * (1 - hubm) + hubm * (0.7 + 0.1 * np.sin(a * 27)) + rim * 0.4
    H = n01(blur(H, 1, False))
    ao = cavity(H, (3, 10, 30), 5, False)
    thick = np.clip(0.3 + (1 - blade) * 0.4 + hubm + rim + 0.5 * fib + vein * 0.5, 0, 1)
    col = mix('#6a5c58', '#2c2828', thick)
    col = mix(col, '#8a8c94', incl * 0.6)
    col *= ((0.45 + 0.55 * ao) * (0.9 + 0.2 * stri) * (1 + 0.1 * w2))[..., None]
    nm = nmap(H, 30, False)
    save_img(col, 'alien/septum_a.webp', q=82)
    save_img(np.dstack([nm[..., 0] * .5 + .5, nm[..., 1] * .5 + .5, np.clip(1 - thick, 0, 1) * 0.8]), 'alien/septum_n.webp', q=82)


def kit(n=512):
    """Four tiling detail layers for hardware, packed 2x2: quilted fabric, woven shield mesh, brushed worn metal, webbing.
    kit_a: r shade, g roughness offset, b wear.  kit_n: normal xy, height."""
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n
    A, B = [], []
    grime = n01(spectral(n, 2.4, 1, 2, 64)); fine = spectral(n, 1.2, 2, 30, 250)
    def out(shade, rough, wear, H, k):
        nm = nmap(H, k); A.append(np.dstack([shade, rough, wear])); B.append(np.dstack([nm[..., 0] * .5 + .5, nm[..., 1] * .5 + .5, n01(H)]))
    # padded insulation: long baffles, stitched seams, soft creases
    q = 6; v = (y * q) % 1; row = np.floor(y * q)
    u = (x * 2 + row * 0.37) % 1
    puff = np.sin(v * np.pi) ** 0.6 * (0.75 + 0.25 * ss(0, 0.04, np.minimum(u, 1 - u)))
    crease = spectral(n, 2.2, 3, 4, 60, (0.4, 1.5)); crease2 = 1 - np.abs(spectral(n, 2.4, 4, 3, 40))
    la = src.load('fabric_leather_02', 'a', n); lh = src.load('fabric_leather_02', 'h', n)
    d = flat(la, 30)
    seam = np.minimum(v, 1 - v); stitch = (np.abs(seam - 0.06) < 0.008) & ((x * 120) % 1 < 0.6)
    H = puff * 0.8 + 0.10 * crease * (1.2 - puff) + 0.08 * crease2 + 0.06 * n01(lh)
    dirt = ss(0.45, 1.0, grime) * 0.6 + ss(0.25, 0.0, seam) * 0.4
    out(np.clip(0.72 + 0.15 * puff + 0.06 * d - 0.35 * dirt - stitch * 0.15, 0, 1), 0.55 + 0.15 * crease, dirt, blur(H, 0.8), 10)
    # copper shield mesh over dark backing
    m = 16; X = x + y; Y = x - y; u = (X * m) % 1; v = (Y * m) % 1; chk = ((np.floor(X * m) + np.floor(Y * m)) % 2)
    wu = np.exp(-((u - .5) / .13) ** 2); wv = np.exp(-((v - .5) / .13) ** 2)
    H = np.maximum(wu * (0.7 + 0.3 * chk), wv * (1.0 - 0.3 * chk))
    wire = ss(0.2, 0.5, H)
    back = n01(spectral(n, 2.2, 9, 3, 60)); out(0.3 + 0.2 * back + 0.55 * wire * (0.6 + 0.4 * grime), 0.8 - 0.5 * wire, wire, H + back * 0.5, 4)
    # worn painted metal from a scan
    ma = src.load('metal_plate', 'a', n); mh = src.load('metal_plate', 'h', n); arm = src.load('metal_plate', 'arm', n)
    d = flat(ma, 40); scr = ss(2.2, 3.0, spectral(n, 1.0, 5, 4, 250, (20, 1)))
    out(np.clip(0.75 + 0.12 * d - 0.2 * ss(0.6, 1, grime), 0, 1), np.clip(arm[..., 1], 0, 1), np.clip(scr + ss(1.5, 2.5, d) * 0.6, 0, 1), n01(mh) - scr * 0.2, 6)
    # ribbed webbing / rubber
    rib = 0.5 + 0.5 * np.sin(y * 2 * np.pi * 48); tw = 0.5 + 0.5 * np.sin((x * 64 + y * 48) * 2 * np.pi)
    H = rib * 0.6 + tw * 0.4 + fine * 0.05
    out(np.clip(0.6 + 0.3 * H - 0.2 * grime, 0, 1), 0.6 + 0.2 * fine * 0.5, ss(0.7, 1, grime), H, 2)
    sheet = lambda L: np.concatenate([np.concatenate(L[:2], 1), np.concatenate(L[2:], 1)], 0)
    save_img(sheet(A), 'alien/kit_a.webp', q=82); save_img(sheet(B), 'alien/kit_n.webp', q=82)


if __name__ == '__main__':
    septum(); kit()
