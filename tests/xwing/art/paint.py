# python3 paint.py <model> <workdir> <outdir>
# Turns baked geometry buffers into weathered PBR maps and a packed mesh.
import sys, os, importlib
import numpy as np
from tex import *

# linear albedo, roughness, metalness, panelling, wear
BASE = {
    'hull':  ((0.56, 0.56, 0.52), 0.52, 0.0, 1.0, 1.0),
    'grey':  ((0.24, 0.25, 0.25), 0.5, 0.1, 0.6, 1.0),
    'inner': ((0.16, 0.165, 0.17), 0.55, 0.3, 1.0, 0.6),
    'dark':  ((0.045, 0.047, 0.05), 0.55, 0.4, 0.5, 0.5),
    'steel': ((0.36, 0.36, 0.37), 0.38, 1.0, 0.0, 0.3),
    'copper': ((0.45, 0.25, 0.14), 0.4, 1.0, 0.0, 0.3),
    'burnt': ((0.16, 0.14, 0.15), 0.42, 1.0, 0.0, 0.3),
    'black': ((0.012, 0.012, 0.013), 0.7, 0.0, 0.0, 0.0),
    'glass': ((0.02, 0.025, 0.03), 0.08, 0.0, 0.0, 0.0),
    'glow':  ((0.9, 0.2, 0.3), 0.5, 0.0, 0.0, 0.0),
    'lamp':  ((1.0, 0.1, 0.05), 0.3, 0.0, 0.0, 0.0),
    'droid': ((0.6, 0.6, 0.58), 0.4, 0.0, 0.0, 0.8),
    'droidhead': ((0.55, 0.56, 0.58), 0.3, 1.0, 0.0, 0.4),
    'imp':   ((0.20, 0.215, 0.235), 0.45, 0.35, 1.0, 0.6),
    'impd':  ((0.07, 0.075, 0.085), 0.45, 0.6, 0.6, 0.5),
    'solar': ((0.018, 0.02, 0.026), 0.32, 0.5, 0.0, 0.0),
    'red':   ((0.35, 0.03, 0.02), 0.45, 0.0, 0.5, 1.0),
}


def paint(name, work, out):
    g = G(work, name)
    mod = importlib.import_module(name)
    cfg = getattr(mod, 'PAINT', {})
    base = dict(BASE); base.update(cfg.get('base', {}))
    p, n = g.p, g.n; N = len(p)
    tab = np.array([[*base[m][0], *base[m][1:]] for m in g.mats], np.float32)[g.mid]
    alb, rough, metal, pan, wear = tab[:, :3].copy(), tab[:, 3].copy(), tab[:, 4].copy(), tab[:, 5], tab[:, 6]
    pan = np.where(g.small, 0, pan)
    H = np.zeros(N, np.float32)
    sc = cfg.get('scale', 1.0)
    tx = g.texel

    # ---- panel lines
    u, v, ax = tri(p, n)
    if hasattr(mod, 'proj'): u, v, ax = mod.proj(g, u, v, ax)
    cu, cv = cfg.get('cell', (1.6, 0.9))
    dist, pid, lu, lv, w, h = panels(u + 50.3, v + 50.1, cu * sc, cv * sc, seed=3, depth=cfg.get('depth', 3))
    pid = pid + ax * 7919 + (g.g > 0) * 104729
    r1, r2, r3 = h1(pid, 1), h1(pid, 2), h1(pid, 3)
    lw = max(tx * 1.3, 0.008 * sc)
    line = (1 - ss(lw * 0.4, lw * 1.4, dist)) * pan
    # per-panel extras: inset hatch, vents, rivets
    inset_d = 0.07 * sc
    hatch = (r2 < 0.22) & (np.minimum(w, h) > 0.3 * sc)
    hl = (1 - ss(lw * 0.3, lw * 1.1, np.abs(dist - inset_d))) * hatch * pan
    vent = (r2 > 0.9) & (np.minimum(w, h) > 0.25 * sc) & (dist > 0.08 * sc)
    vl = vent * (np.sin(lu / (0.05 * sc) * 6.283) > 0.1) * pan
    riv = (r3 < 0.35) & (pan > 0.5)
    along = np.where(np.minimum(lu, w - lu) < np.minimum(lv, h - lv), lv, lu)
    rd = np.hypot((along / (0.09 * sc)) % 1 - 0.5, (dist - 0.035 * sc) / (0.09 * sc))
    rivet = riv * (1 - ss(0.1, 0.2, rd))
    H += (-0.006 * line - 0.004 * hl - 0.006 * vl + 0.003 * rivet + (r1 - 0.5) * 0.002 * pan) * sc
    tone = 1 + (r1 - 0.5) * cfg.get('vary', 0.16) * pan
    odd = (r3 > 0.93) * pan * cfg.get('odd', 0.25)
    alb *= (tone * (1 - odd))[:, None]
    rough += (r2 - 0.5) * 0.14 * pan

    # ---- markings
    pm = np.zeros(N, np.float32)
    if hasattr(mod, 'markings'):
        res = mod.markings(g, dict(alb=alb, rough=rough, metal=metal, H=H, u=u, v=v, r1=r1, pid=pid, line=line))
        pm = res.get('paint', pm); alb = res['alb']; rough = res['rough']; metal = res['metal']; H = res['H']
        if 'keep' in res:
            k = res['keep']; line = line * k; hl = hl * k; vl = vl * k

    # ---- weathering
    q = p / sc
    big = fbm(q * 0.9, 4); mid = fbm(q * 4.0 + 3, 4); fine = fbm(q * 22 + 7, 3); grain = vnoise(q * 90)
    streak = fbm(q * np.array([9, 9, 0.7], np.float32) + 11, 4)
    streak2 = fbm(q * np.array([30, 30, 2.0], np.float32) + 5, 2)
    cav = np.clip(1 - g.ao, 0, 1); cav2 = np.clip(1 - g.ao2, 0, 1)
    convex = ss(0.03, 0.16, g.edge) * ss(0.75, 0.95, g.ao2)
    glassy = g.is_('glass', 'glow', 'lamp', 'black')

    # chipped paint on edges and in scattered patches
    chipn = fine * 0.6 + mid * 0.4
    chip = ss(0.50, 0.56, chipn + convex * 0.32 - 0.12 + (r1 - 0.5) * 0.08) * wear
    chip = np.maximum(chip, ss(0.70, 0.73, fbm(q * 7 + 40, 4) + (grain - 0.5) * 0.12) * wear * 0.8)
    scr = ss(0.80, 0.84, vnoise(q * np.array([60, 60, 3], np.float32))) * ss(0.5, 0.7, mid) * wear
    chip = np.maximum(chip, scr * 0.7) * (~glassy) * cfg.get('chips', 1.0)
    bare = np.array(cfg.get('bare', (0.20, 0.20, 0.205)), np.float32)
    painted = (metal < 0.5) & ~glassy
    ch = chip * painted
    alb = mix(alb, bare * (0.8 + 0.4 * grain[:, None]), ch * 0.85)
    metal = mix(metal, 0.8, ch * 0.8); rough = mix(rough, 0.42, ch)
    pm = pm * (1 - ch)
    H -= ch * 0.0015 * sc

    # grime
    gr = cfg.get('grime', 1.0)
    dirt = np.clip((ss(0.42, 0.75, big) * 0.5 + ss(0.45, 0.72, streak) * 0.55 + ss(0.55, 0.8, streak2) * 0.25) * gr, 0, 1)
    dirt = np.clip(dirt + cav * 0.9 * gr + cav2 * 0.8 + (1 - ss(0, 0.06 * sc, dist)) * pan * 0.35 * mid, 0, 1) * (~glassy)
    dcol = np.array(cfg.get('dirt', (0.36, 0.33, 0.29)), np.float32)
    alb = alb * mix(np.ones(3, np.float32), dcol, dirt * 0.75)
    alb *= (0.93 + 0.14 * mid)[:, None] * np.where(glassy, 1, 0.96 + 0.08 * grain)[:, None]
    rough = rough + dirt * 0.18 + (fine - 0.5) * 0.12 * (~glassy)
    metal = metal * (1 - dirt * 0.4)
    # soot
    if 'soot' in (res if hasattr(mod, 'markings') else {}):
        so = np.clip(res['soot'] * (0.5 + streak), 0, 1) * (~glassy)
        alb = alb * (1 - 0.8 * so)[:, None]; rough = rough + so * 0.2; pm = pm * (1 - so * 0.7)
    # creases
    cr = np.clip(line + hl, 0, 1)
    alb *= (1 - 0.55 * cr - 0.7 * vl - 0.15 * rivet)[:, None]
    # worn bright edges on bare metal
    alb = alb + (convex * (metal > 0.5) * 0.08 * (~glassy))[:, None]
    H += (fine - 0.5) * 0.0008 * sc * (~glassy)

    ao = np.clip(g.ao * 0.75 + g.ao2 * 0.25, 0, 1) ** cfg.get('aog', 1.1)
    ao = ao * (1 - 0.3 * cr)
    # a little occlusion baked into colour keeps crevices dark under direct light too
    alb *= (0.55 + 0.45 * ao)[:, None]
    write_maps(g, out, name, alb, np.clip(rough, 0.05, 1), np.clip(metal, 0, 1), ao, H, pm if cfg.get('paint') else None, cfg.get('nstr', 1.0), cfg.get('half', True))

    M = np.load(os.path.join(work, name + '_m.npz'))
    meshes = [(M['V'], M['N'], M['UV'], M['G'])]
    if 'LV' in M: meshes.append((M['LV'], M['LN'], M['LU'], M['LG']))
    write_model(f'{out}/{name}.bin', meshes, g.meta['marks'])


if __name__ == '__main__':
    paint(*sys.argv[1:4])
