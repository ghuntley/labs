# Low riveted cross girder spanning the three tracks; underside at 1.3 m.
from _common import *
def make():
    p = Prop('beam', 1024, scale=6, ao=1.0, cav=0.1, edge=0.03, dust=0.3, soot=0.3, lods=(0.4, 0.15)); p.cls('body', glow=6)
    def hz(X, o):
        s = ((X.P[:, 0] + X.P[:, 1]) / 0.4) % 1 < 0.5; n = fbm(X.P, 8, 5, 3)
        zone = (np.abs(((X.P[:, 0] + 1.5) % 3) - 1.5) < 1.0) & (np.abs(X.N[:, 2]) > 0.6)
        k = zone * (1 - ss(0.55, 0.72, n + X.edge * 0.4)) * 0.9
        o.over(k, c=np.where(s[:, None], C('#c89a1c'), C('#16140f')) * (0.7 + 0.5 * fbm(X.P, 30, 3, 1))[:, None], r=0.6, m=0.0)
    steel = PM('#4a4038', 0.6, worn=0.6, rust=0.7, dirt=0.5, chip=0.3, size=2.0)
    web = PM('#4a4038', 0.6, worn=0.5, rust=0.6, dirt=0.5, chip=0.2, size=2.0, fn=hz)
    y0, y1, L = 1.3, 1.95, 5.2
    # plate girder: two channels back to back forming a deep face, so the hazard paint has room
    p.box(steel, -L, y0, -0.2, L, y0 + 0.04, 0.2, 0.008); p.box(steel, -L, y1 - 0.04, -0.2, L, y1, 0.2, 0.008)
    for s in (-1, 1):
        p.box(web, -L, y0 + 0.04, s * 0.12 - 0.015, L, y1 - 0.04, s * 0.12 + 0.015, 0.004)
        for i in range(15):
            x = -4.9 + i * 0.7; p.box(steel, x - 0.015, y0 + 0.04, min(s * 0.13, s * 0.19), x + 0.015, y1 - 0.04, max(s * 0.13, s * 0.19), 0.004)
        with p.mode(lodk=1):
            for i in range(52):
                for y in (y0 + 0.09, y1 - 0.09): p.rivet(steel, (-5.1 + i * 0.2, y, s * 0.135), (0, 0, s), 0.018)
    # hangers and knee braces up into the dark
    for x in (-4.9, -1.5, 1.5, 4.9):
        top = 4.6
        for dz in (-0.08, 0.08): p.box(steel, x - 0.06, y1, dz - 0.012, x + 0.06, top, dz + 0.012, 0.004)
        p.box(steel, x - 0.012, y1, -0.08, x + 0.012, top, 0.08, 0)
        p.add(steel, prism([(-0.3, 0), (0.3, 0), (0.08, 0.35), (-0.08, 0.35)], 0.02, 0.004), T(x, y1, 0.1))
        if abs(x) > 4: p.beam(steel, (x, y1 + 1.2, 0), (x * 0.78, y1, 0), 0.1, 0.1, 0.01)
    # slung pipes and cable
    p.cyl(IRON(rust=0.6, size=1.5), -L, y1 + 0.14, -0.05, 0.1, 2 * L, 12, axis='x', caps='')
    p.cyl(PM('#5a2a20', 0.6, rust=0.6, worn=0.5, size=1.5), -L, y1 + 0.08, 0.13, 0.05, 2 * L, 8, axis='x', caps='')
    for x in (-3, 0, 3):
        p.box(steel, x - 0.03, y1, 0.18, x + 0.03, y1 + 0.3, 0.24, 0.005)
        with p.at(x, y1 + 0.36, 0.24):
            p.cyl(IRON(), 0, -0.08, 0, 0.09, 0.06, 12); p.lathe(GLOW('#ffa030'), 0, -0.02, 0, smoothprof([(0.07, 0), (0.07, 0.08), (0.04, 0.13), (0, 0.14)], 2), 12)
            for k in range(4): a = k * TAU / 4; p.rod(IRON(), (math.cos(a) * 0.085, -0.03, math.sin(a) * 0.085), (math.cos(a) * 0.05, 0.14, math.sin(a) * 0.05), 0.008, 4)
        p.mark(f'lamp{x + 3}', x, y1 + 0.42, 0.3)
    for a, b in ((-4.9, -1.5), (-1.5, 1.5), (1.5, 4.9)): p.tube(RUB(), catenary((a, y1 + 0.9, -0.15), (b, y1 + 0.9, -0.15), 0.5, 12), 0.025, 5, caps=False)
    return p
