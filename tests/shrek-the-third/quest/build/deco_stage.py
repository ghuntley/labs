"""Painted detail for the theatre's hero props (see hero_stage.py)."""
import numpy as np
from skin import fbm, ss, hexc, mix, luma


def clam(c):
    P, G, C, R, H, M, E = c['P'], c['G'], c['C'], c['R'], c['H'], c['M'], c['E']
    u, v = G[:, 0], G[:, 1]
    # outside: growth lines across the ribs and a blush toward the rim
    k = c['mat'] == 'outer'
    if k.any():
        rib = np.sin((u[k] * 7 % 1) * np.pi); w = fbm(P[k] * 3, 3)
        lines = np.sin(v[k] * 150 + w * 9) * .5 + .5; bands = np.sin(v[k] * 23 + w * 4) * .5 + .5
        col = mix(hexc('#a89a90'), hexc('#f0e6d6'), ss(.1, .8, rib))
        col = mix(col, hexc('#d8a898'), bands * .35 + ss(.75, 1., v[k]) * .4)
        C[k] = col * (.9 + .12 * lines[:, None]); H[k] = H[k] + lines * .004; R[k] = .32 + .2 * lines
    # inside: a mother-of-pearl swirl with scattered glints
    k = c['mat'] == 'inner'
    if k.any():
        x, z = P[k][:, 0], P[k][:, 2] - np.where(c['obj'][k] == 'clambase', .1, 1.7)
        d = np.hypot(x, z); a = np.arctan2(z, x); w = fbm(P[k] * 1.2, 4)
        s = .5 + .5 * np.sin(a * 9 + d * 2.6 + w * 5); s2 = .5 + .5 * np.sin(a * 23 + d * 5 + w * 8)
        col = mix(hexc('#5a78c8'), hexc('#a8a0e8'), s)
        col = mix(col, hexc('#e6e4ff'), (1 - ss(.2, 2.2, d)) * .8)
        col = mix(col, hexc('#3e56a8'), ss(1.8, 3.2, d) * .7)
        col = mix(col, hexc('#8ad0e0'), ss(.6, 1., s2) * .25)
        C[k] = col; R[k] = .22 + .15 * s2; M[k] = .25; H[k] = s * .01 + s2 * .003; E[k] = .10 + .08 * (1 - ss(0, 2.5, d))
    # the sea plinth: painted curls edged in foam
    k = c['mat'] == 'sea'
    if k.any():
        a = np.arctan2(P[k][:, 0], P[k][:, 2]); y = P[k][:, 1]; w = fbm(P[k] * 4, 3)
        s = (a * 12 / 6.283 + y * 1.6 + w * .4) % 1
        col = mix(hexc('#16346e'), hexc('#3a78b8'), ss(0, 1, s) * (.5 + .5 * y))
        col = mix(col, hexc('#b8d8f0'), ss(.86, .93, s) * (1 - ss(.95, 1., s)) * .8)
        C[k] = col * (.85 + .3 * w[:, None]); H[k] = H[k] + s * .01
