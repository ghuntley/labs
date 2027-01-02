"""Shared texture for teeth, gums and tongue."""
import numpy as np
from .geo import *
from . import gnm, teeth


def texture(n=512, braces=False):
    """sRGB colour with the soft occlusion of the mouth interior baked in."""
    H = gnm.head(); V = H.V
    k = H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums')); kt = H.faces(H.g('tongue'))
    T = np.concatenate([H.T[k], H.T[kt]]); uv = np.concatenate([H.TUV[k] * [1, 0.75] + [0, 0.25], H.TUV[kt] * [0.5, 0.25]])
    src, uv, TT = split_uv(T, uv); m = UVMap(uv, TT, n)
    A = adjacency(T, len(V))
    ist = smooth((H.G['teeth'] > 0.5).astype(float), A, 1)
    Nn = vnormals(V, T); idx = np.unique(T)
    ao = np.ones(len(V)); ao[idx] = ao_points(V[idx], Nn[idx], V, T, 32, 0.01, 512, 0.0004); ao = smooth(ao, A, 2)
    across, crown, tone = np.zeros(len(V)), np.full(len(V), 0.5), np.ones(len(V)); rng = np.random.default_rng(7)
    for i, o, out, tan, up in teeth.each_tooth():
        P = V[i]; a = (P - o) @ tan; across[i] = a / max(np.abs(a).max(), 1e-4)
        h = (P[:, 1] - P[:, 1].min()) / max(np.ptp(P[:, 1]), 1e-4); crown[i] = 1 - h if up else h
        tone[i] = rng.uniform(0.96, 1.03)
    P = m.get(V, T); t = ss(0.25, 0.75, m.get(ist, T)); oc = m.get(ao, T)
    ac, cr, tn = m.get(across, T), m.get(crown, T), m.get(tone, T)
    low = m.get(H.g('lower_teeth_and_gums').astype(float), T) > 0.5; tongue = m.get(H.g('tongue').astype(float), T) > 0.5
    enamel = lerp(np.array([0.70, 0.60, 0.48]), np.array([0.78, 0.73, 0.65]), ss(0.1, 0.6, cr)[:, None])
    enamel = lerp(enamel, np.array([0.68, 0.67, 0.66]), (ss(0.75, 1.0, cr) * 0.6)[:, None])
    enamel = enamel * (tn * (1 - 0.16 * np.abs(ac) ** 2.5))[:, None]
    col = lerp(np.array([0.62, 0.30, 0.29]), enamel, t[:, None])
    if braces:   # a bracket on each front tooth and the wire through them
        front = ss(0.098, 0.104, P[:, 2]) * t
        br = ss(0.5, 0.4, np.abs(ac)) * ss(0.16, 0.12, np.abs(cr - 0.5)); wire = ss(0.06, 0.03, np.abs(cr - 0.5))
        col = lerp(col, np.array([0.55, 0.56, 0.58]), (np.maximum(br, wire) * front)[:, None])
    g = fbm3(P, 900, 2, 3)
    col[tongue] = (np.array([0.66, 0.34, 0.33]) * (0.92 + 0.16 * g[tongue])[:, None])
    depth = ss(0.085, 0.122, P[:, 2]); side = 1 - 0.35 * ss(0.010, 0.028, np.abs(P[:, 0]))
    lip = np.where(low, 0.8 * (0.85 + 0.15 * ss(0.0, 0.7, cr)), 0.82 + 0.18 * ss(0.1, 0.8, cr)); lip = np.where(tongue, 0.8, lip)
    return m.img(col * ((0.8 + 0.2 * oc) * (0.25 + 0.75 * depth) * side * lip)[:, None])
