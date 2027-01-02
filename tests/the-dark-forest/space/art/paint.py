# python3 paint.py <workdir> <model>...
# Turns baked geometry buffers into PBR maps (plating, lit ports, radiators, weathering) and
# leaves indexed meshes in <workdir> for export.py.
import sys, os, json, importlib
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.append(os.path.join(HERE, '../../art'))
from tex import *
from pack import OUT, save_img

# linear albedo, roughness, metalness, panelling, wear
BASE = {
    'mirror': ((0.78, 0.80, 0.83), 0.20, 1.0, 0.6, 0.2),
    'hull': ((0.50, 0.51, 0.53), 0.36, 0.75, 1.0, 0.6),
    'grey': ((0.20, 0.21, 0.225), 0.45, 0.6, 0.8, 0.6),
    'dark': ((0.05, 0.052, 0.058), 0.5, 0.5, 0.4, 0.4),
    'steel': ((0.40, 0.40, 0.42), 0.35, 1.0, 0.0, 0.3),
    'copper': ((0.60, 0.36, 0.20), 0.35, 1.0, 0.0, 0.3),
    'gold': ((0.75, 0.55, 0.22), 0.3, 1.0, 0.0, 0.2),
    'burnt': ((0.20, 0.17, 0.17), 0.38, 1.0, 0.0, 0.3),
    'inner': ((0.10, 0.09, 0.10), 0.45, 0.8, 0.0, 0.0),
    'trench': ((0.10, 0.105, 0.115), 0.5, 0.7, 0.0, 0.3),
    'ports': ((0.03, 0.035, 0.04), 0.25, 0.5, 0.0, 0.0),
    'rad': ((0.06, 0.06, 0.065), 0.5, 0.5, 0.0, 0.2),
    'solar': ((0.02, 0.03, 0.07), 0.22, 0.6, 0.0, 0.0),
    'accent': ((0.45, 0.08, 0.05), 0.4, 0.2, 0.5, 0.8),
    'paint': ((0.62, 0.62, 0.60), 0.38, 0.0, 1.0, 1.0),
    'paint2': ((0.10, 0.12, 0.16), 0.42, 0.1, 1.0, 1.0),
    'hazard': ((0.60, 0.36, 0.04), 0.45, 0.0, 0.6, 1.0),
    'tile': ((0.03, 0.03, 0.032), 0.7, 0.0, 0.0, 0.2),
    'glass': ((0.02, 0.025, 0.035), 0.06, 0.6, 0.0, 0.0),
    'black': ((0.01, 0.01, 0.012), 0.7, 0.0, 0.0, 0.0),
    'glow': ((0.5, 0.6, 0.8), 0.5, 0.0, 0.0, 0.0),
    'lamp': ((0.8, 0.7, 0.5), 0.4, 0.0, 0.0, 0.0),
    'red': ((0.8, 0.1, 0.05), 0.4, 0.0, 0.0, 0.0),
    'green': ((0.1, 0.8, 0.3), 0.4, 0.0, 0.0, 0.0),
    'blue': ((0.2, 0.5, 1.0), 0.4, 0.0, 0.0, 0.0),
    'bay': ((0.3, 0.25, 0.2), 0.5, 0.0, 0.0, 0.0),
    'char': ((0.06, 0.055, 0.05), 0.7, 0.5, 0.6, 0.5),
    'molten': ((0.08, 0.05, 0.04), 0.5, 0.6, 0.0, 0.0),
}
EMIT = {'glow': (0.55, 0.72, 1.0), 'lamp': (1.0, 0.78, 0.5), 'red': (1.0, 0.08, 0.04), 'green': (0.1, 1.0, 0.35), 'blue': (0.25, 0.55, 1.0)}
PAL = {
    'asia': dict(mirror=((0.80, 0.82, 0.86), 0.18, 1.0, 0.6, 0.2), hull=((0.55, 0.56, 0.58), 0.34, 0.7, 1.0, 0.5), accent=((0.50, 0.07, 0.04), 0.4, 0.3, 0.5, 0.6)),
    'europe': dict(mirror=((0.70, 0.76, 0.84), 0.22, 1.0, 0.7, 0.2), hull=((0.36, 0.40, 0.46), 0.38, 0.7, 1.0, 0.6), accent=((0.08, 0.2, 0.5), 0.4, 0.3, 0.5, 0.6)),
    'america': dict(mirror=((0.82, 0.72, 0.58), 0.22, 1.0, 0.7, 0.2), hull=((0.50, 0.46, 0.40), 0.38, 0.7, 1.0, 0.6), accent=((0.1, 0.16, 0.3), 0.4, 0.3, 0.5, 0.6)),
}


def find(name):
    for mn in ('ships', 'craft', 'wrecks'):
        if os.path.exists(f'{HERE}/{mn}.py'):
            mod = importlib.import_module(mn)
            if name in mod.REG: return mod, mod.REG[name][1]


def windows(u, v, pitch, deck, seed, fill=0.6, wfill=0.55, hfill=0.4):
    """Rows of small lit ports. Returns (mask, colour)."""
    iu, iv = np.floor(u / pitch).astype(np.int64), np.floor(v / deck).astype(np.int64)
    fu, fv = u / pitch - iu, v / deck - iv
    run = h1(iu // 9, iv, seed); r = h1(iu, iv, seed + 1); r2 = h1(iu // 9, iv, seed + 2)
    on = (run < fill + 0.2) & (r < fill + 0.25)
    m = on & (np.abs(fu - 0.5) < wfill / 2) & (np.abs(fv - 0.5) < hfill / 2)
    warm, cool = np.array([1.0, 0.72, 0.42], np.float32), np.array([0.62, 0.8, 1.0], np.float32)
    c = mix(warm, cool, (r2 > 0.7).astype(np.float32)) * (0.45 + 0.55 * h1(iu, iv, seed + 3))[:, None]
    return m.astype(np.float32), c


def paint(work, name):
    mod, cfg = find(name); g = G(work, name)
    base = dict(BASE); base.update(PAL.get(cfg.get('pal'), {})); base.update(cfg.get('base', {}))
    p, n = g.p, g.n; N = len(p); tx = g.texel
    tab = np.array([[*base[m][0], *base[m][1:]] for m in g.mats], np.float32)[g.mid]
    alb, rough, metal, pan, wear = tab[:, :3].copy(), tab[:, 3].copy(), tab[:, 4].copy(), tab[:, 5].copy(), tab[:, 6]
    pan = np.where(g.small, 0, pan)
    H = np.zeros(N, np.float32); E = np.zeros((N, 3), np.float32)
    sc = cfg.get('scale', 1.0); cap = cfg.get('capital', sc >= 1.0 and 'mid' in cfg and cfg.get('mid', 0) >= 4000)
    seed = sum(map(ord, name))

    # ---- projection: round bodies are laid out in rings
    u, v, ax = tri(p, n)
    proj = cfg.get('proj', {})
    for gid, (axis, c) in proj.items():
        sel = g.g == gid; q = p[sel] - np.array(c, np.float32)
        a, b, t = (q[:, 0], q[:, 2], q[:, 1]) if axis == 'y' else (q[:, 0], q[:, 1], q[:, 2])
        r = np.hypot(a, b); ang = np.arctan2(b, a)
        cu = cfg.get('cell', (2.4, 1.2))[0]
        ring = np.floor(r / (cu * 1.5)); rr = (ring + 0.5) * cu * 1.5
        cnt = np.maximum(4, np.round(2 * np.pi * rr / cu))
        facing = np.abs(n[sel][:, 1 if axis == 'y' else 2]) > 0.6
        uu = (ang / (2 * np.pi) + 0.5) * cnt * cu
        u[sel] = uu; v[sel] = np.where(facing, r, t); ax[sel] = 3 + gid * 2 + facing
    cu, cv = cfg.get('cell', (2.4, 1.2))
    dist, pid, lu, lv, w, h = panels(u + 240.0, v + 240.0, cu, cv, seed=seed, depth=cfg.get('depth', 3))
    pid = pid + ax * 7919
    r1, r2, r3, r4 = h1(pid, 1), h1(pid, 2), h1(pid, 3), h1(pid, 4)
    lw = max(tx * 1.2, 0.006 * sc)
    line = (1 - ss(lw * 0.4, lw * 1.5, dist)) * pan
    # a broader grid of structural seams
    d2, pid2, *_ = panels(u + 240.0, v + 240.0, cu * 3, cv * 3, seed=seed + 5, depth=1)
    major = (1 - ss(lw * 0.8, lw * 2.6, d2)) * pan * (1 if cap else 0.5)
    small = np.minimum(w, h)
    hatch = (r2 < 0.2) & (small > 0.25 * sc)
    hl = (1 - ss(lw * 0.3, lw * 1.1, np.abs(dist - 0.06 * sc))) * hatch * pan
    vent = (r2 > 0.93) & (small > 0.2 * sc) & (dist > 0.06 * sc) & ~g.is_('mirror')
    vl = vent * (np.sin(lu / max(0.05 * sc, tx * 4) * 6.283) > 0.1) * pan
    H += (-0.012 * line - 0.02 * major - 0.008 * hl - 0.012 * vl + (r1 - 0.5) * 0.006 * pan) * sc
    # each plate sits a little off true, which breaks up reflections
    tilt = cfg.get('tilt', 0.012)
    H += ((lu - w / 2) * (r3 - 0.5) + (lv - h / 2) * (r4 - 0.5)) * tilt * 2 * pan
    tone = 1 + (r1 - 0.5) * cfg.get('vary', 0.14) * pan + (h1(pid2, 9) - 0.5) * 0.1 * pan
    odd = (r3 > 0.94) * pan * cfg.get('odd', 0.3)
    alb *= (tone * (1 - odd))[:, None]
    rough += (r2 - 0.5) * 0.12 * pan + (h1(pid2, 8) - 0.5) * 0.06 * pan

    # ---- lit ports scattered over capital hulls
    pitch = max(0.16 * sc, tx * 3.2)
    if cap:
        zone = g.is_('hull', 'grey', 'mirror') & (r4 > cfg.get('win', 0.86)) & (dist > 0.05) & (np.abs(n[:, 1]) < 0.75)
        wm, wc = windows(u, v, pitch, pitch * 1.3, seed, 0.55)
        wm *= zone; E += wc * wm[:, None] * 0.8; alb *= (1 - 0.7 * wm)[:, None]
    sel = g.is_('ports')
    if sel.any():
        wm, wc = windows(u, v, pitch, pitch * 1.15, seed + 7, 0.6, 0.55, 0.45)
        wm *= sel; E += wc * wm[:, None] * 0.7; H -= wm * 0.01
        frame_ = sel * (np.abs((v / (pitch * 1.15)) % 1 - 0.5) > 0.38); alb[frame_] = (0.16, 0.16, 0.17)
    # ---- trenches packed with machinery
    sel = g.is_('trench')
    if sel.any():
        td, tid, tu, tv, tw, th = panels(u + 100, v + 100, 0.8 * sc, 0.4 * sc, seed=seed + 3, depth=3)
        a, b = h1(tid, 1), h1(tid, 2)
        inside = ss(0.0, lw * 2, td)
        pipes = (b > 0.7) * (0.5 + 0.5 * np.sin(tv / max(0.06 * sc, tx * 4) * 6.283))
        hh = np.where(b > 0.7, pipes * 0.5, a) * inside
        H += sel * hh * 0.08 * sc
        alb = np.where(sel[:, None], alb * (0.35 + 1.8 * hh * (0.5 + b))[:, None], alb)
        wm, wc = windows(u, v, pitch, pitch * 1.5, seed + 11, 0.25)
        E += wc * (wm * sel * (b < 0.3))[:, None] * 0.7
    # ---- radiators: fine fins over a dull glow
    sel = g.is_('rad')
    if sel.any():
        rad_u = np.hypot(p[:, 0], p[:, 1]); fin = 0.5 + 0.5 * np.sin(rad_u / max(0.12 * sc, tx * 4) * 6.283)
        seg = h1(np.floor(p[:, 2] / (1.2 * sc)), np.floor(rad_u / (2 * sc)), 5)
        H += sel * fin * 0.02 * sc
        alb = np.where(sel[:, None], alb * (0.6 + 0.8 * fin)[:, None], alb)
        hot = cfg.get('radk', 0.07) * (0.4 + 0.6 * seg) * (0.5 + 0.5 * fin)
        E += (sel * hot)[:, None] * np.array([1.0, 0.28, 0.06], np.float32)
    sel = g.is_('solar')
    if sel.any():
        c = 0.5 * sc; fu, fv = (u / c) % 1, (v / c) % 1; grid = ((np.minimum(fu, 1 - fu) < 0.04) | (np.minimum(fv, 1 - fv) < 0.04)) & sel
        alb[grid] = (0.3, 0.3, 0.32); alb[sel & ~grid] *= (0.8 + 0.5 * h1(np.floor(u / c), np.floor(v / c), 3))[sel & ~grid][:, None]
    sel = g.is_('tile')
    if sel.any():
        c = 0.35 * sc; td, tid, *_ = panels(u + 50, v + 50, c, c, seed=2, depth=0)
        alb[sel] *= ((0.7 + 0.8 * h1(tid, 1)) * (0.4 + 0.6 * ss(0, lw * 1.5, td)))[sel][:, None]; H -= sel * (1 - ss(0, lw * 1.5, td)) * 0.01 * sc
    sel = g.is_('bay')
    if sel.any():
        bars = 0.55 + 0.45 * (np.sin(v / (0.25 * sc) * 6.283) > -0.3)
        E += (sel * bars * 0.55)[:, None] * np.array([1.0, 0.8, 0.55], np.float32)
    for k, c in {**EMIT, **cfg.get('emit', {})}.items():
        s_ = g.is_(k)
        if s_.any(): E[s_] = c
    # ---- drives: heat tint outside, glow within
    soot = np.zeros(N, np.float32)
    for ex, ey, ez, er in g.meta.get('meta', {}).get('eng', []):
        d = np.hypot(p[:, 0] - ex, p[:, 1] - ey) / er; t = (p[:, 2] - ez) / er
        near = (d < 1.25) & (t > -0.6) & (t < 2.2)
        ins = near & g.is_('inner')
        k = ss(0.0, 1.3, t) * ins
        E += (k ** 1.5)[:, None] * np.array(cfg.get('drive', (0.45, 0.62, 1.0)), np.float32) * 0.9
        out = near & g.is_('burnt')
        tint = mix(np.array([0.32, 0.22, 0.16], np.float32), np.array([0.16, 0.17, 0.26], np.float32), ss(0.1, 0.9, t))
        ang = np.arctan2(p[:, 1] - ey, p[:, 0] - ex); rib = 0.5 + 0.5 * np.sin(ang * 48)
        alb = np.where(out[:, None], tint * (0.75 + 0.4 * rib)[:, None], alb); H += out * rib * 0.01 * er
        soot = np.maximum(soot, ss(2.2, 1.0, d) * ss(3.5, 0.5, t) * 0.6)

    ctx = dict(alb=alb, rough=rough, metal=metal, H=H, E=E, u=u, v=v, r1=r1, r2=r2, pid=pid, dist=dist, soot=soot, line=line, cfg=cfg)
    hook = getattr(mod, 'mark_' + name, None) or getattr(mod, 'markings', None)
    if hook: hook(g, ctx)
    alb, rough, metal, H, E, soot = ctx['alb'], ctx['rough'], ctx['metal'], ctx['H'], ctx['E'], ctx['soot']

    # ---- weathering
    q = p / sc
    big = fbm(q * 0.35, 4); mid = fbm(q * 2.0 + 3, 4); fine = fbm(q * 9 + 7, 3); grain = vnoise(q * 40)
    streak = fbm(q * np.array([5, 5, 0.4], np.float32) + 11, 4)
    cav = np.clip(1 - g.ao, 0, 1); cav2 = np.clip(1 - g.ao2, 0, 1)
    convex = ss(0.03, 0.16, g.edge) * ss(0.75, 0.95, g.ao2)
    glassy = g.is_('glass', 'glow', 'lamp', 'red', 'green', 'blue', 'black', 'bay', 'ports')
    solid = (~glassy).astype(np.float32)
    chip = ss(0.50, 0.56, fine * 0.6 + mid * 0.4 + convex * 0.32 - 0.14 + (r1 - 0.5) * 0.08) * wear * (metal < 0.5) * solid * cfg.get('chips', 0.8)
    alb = mix(alb, np.array([0.25, 0.25, 0.26], np.float32) * (0.8 + 0.4 * grain[:, None]), chip * 0.85)
    ch = chip * 0.8; metal = mix(metal, 0.9, ch); rough = mix(rough, 0.4, ch)
    gr = cfg.get('grime', 0.6)
    dirt = np.clip((ss(0.45, 0.75, big) * 0.45 + ss(0.48, 0.75, streak) * 0.5) * gr, 0, 1)
    dirt = np.clip(dirt + cav * 0.7 * gr + cav2 * 0.6 * gr + (1 - ss(0, 0.08 * sc, dist)) * pan * 0.3 * mid * gr, 0, 1) * solid
    alb = alb * mix(np.ones(3, np.float32), np.array(cfg.get('dirt', (0.45, 0.42, 0.40)), np.float32), dirt * 0.7)
    alb *= np.where(glassy, 1, (0.94 + 0.12 * mid) * (0.97 + 0.06 * grain))[:, None]
    rough = rough + dirt * 0.2 + (fine - 0.5) * 0.1 * solid + (mid - 0.5) * 0.08 * solid
    metal = metal * (1 - dirt * 0.35)
    so = np.clip(soot * (0.5 + streak), 0, 1) * solid * ~g.is_('inner', 'burnt')
    alb = alb * (1 - 0.7 * so)[:, None]; rough = rough + so * 0.15
    cr = np.clip(line + hl + major, 0, 1)
    alb *= (1 - 0.5 * cr - 0.6 * vl)[:, None]
    alb = alb + (convex * (metal > 0.5) * 0.06 * solid)[:, None]

    ao = np.clip(g.ao * 0.7 + g.ao2 * 0.3, 0, 1) ** cfg.get('aog', 1.0)
    ao = ao * (1 - 0.25 * cr)
    alb *= (0.6 + 0.4 * ao)[:, None]

    out = f'{OUT}/space'; os.makedirs(out, exist_ok=True)
    S = cfg.get('out', g.size); S2 = cfg.get('out2', S)
    def save(a, suf, q=85, size=S): save_img(np.asarray(a, np.float32)[::-1], f'space/{name}{suf}.webp', q, size if size != g.size else None); print(' ', name + suf, os.path.getsize(f'{out}/{name}{suf}.webp') // 1024, 'KB')
    save(srgb(g.pad(g.img(alb))), '', 84)
    Nm = g.normal_from(H, cfg.get('nstr', 1.0))
    save(g.pad(np.dstack([Nm[..., 0] * 0.5 + 0.5, Nm[..., 1] * 0.5 + 0.5, g.img(np.clip(rough, 0.05, 1))])), '_n', 86, S2)
    # third channel: how readily this spot glows when the hull is heated
    heat = np.clip(0.5 + (fbm(q * 0.8 + 20, 3) - 0.5) * 1.6 + cr * 0.5 + (r1 - 0.5) * 0.3 + g.is_('trench', 'ports') * 0.4, 0, 1)
    if 'heat' in ctx: heat = ctx['heat']
    save(g.pad(g.img(np.column_stack([ao, np.clip(metal, 0, 1), heat]))), '_o', 84, S2)
    if E.max() > 0: save(srgb(g.pad(g.img(E))), '_e', 85, cfg.get('out3', S))
    elif os.path.exists(f'{out}/{name}_e.webp'): os.remove(f'{out}/{name}_e.webp')


if __name__ == '__main__':
    for nm in sys.argv[2:]: paint(sys.argv[1], nm)
