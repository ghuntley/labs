"""Smoke test for the offline toolkit: every style builds, on awkward footprints too.

    PYTHONPATH=py python tools/build/check.py
"""
import sys, traceback
import numpy as np
from build import Scene, arch, dress, geo, mat, bake

bad = 0
def check(name, f):
    global bad
    try: f(); print('ok  ', name, flush=True)
    except Exception: bad += 1; print('FAIL', name); traceback.print_exc()

def sane(s):
    assert s.tris() > 100
    for p in s.parts: assert np.isfinite(p.mesh.P).all() and np.isfinite(p.mesh.N).all()

def room(st):
    s = Scene('t'); h = 6.0 if arch.style(st).win[1] > 3 else 3.2
    r = arch.room(s, [[0, 0, 8, 5], [0, 5, 4, 9]], h, st, openings=[dict(kind='window', at=(4, 0)), dict(kind='door', at=(8, 2.5), open=0.5), dict(kind='arch', at=(0, 7))])
    assert len(r.openings) == 3 and r.layout()['footprint']; sane(s)
    s = Scene('t'); arch.room(s, [-4, -6, 4, 6], h, st, openings=[dict(kind='window', at=(-4, 0)), dict(kind='door', at=(0, 6))], damage=0.6, decay=0.5); sane(s)

def hall(st, **k):
    s = Scene('t'); arch.hall(s, [-8, -12, 8, 12], 12, st, **k); sane(s)

def parts():
    g = geo.Geo(); m = 'stone_smooth'
    arch.dome(g, m, 0, 5, 0, 3); arch.stairs(g, m, 0, 0, 0, 1.2, 8); arch.balustrade(g, m, (0, 0, 0), (3, 0, 0)); arch.roof(g, m, 0, 0, 6, 4, 5)
    for k in ('round', 'square', 'ionic', 'clustered', 'papyrus'): arch.column(g, m, 0, 0, 0.3, 4, k)
    arch.arcade(g, m, 0, 3, 0.5, 1.8); arch.pinnacle(g, m, 0, 0, 0, 0.2, 1); arch.tracery(g, m, 0, 0, 1.2, 3, 0); sane(g)

def prop():
    g = geo.Geo(); g.cb(mat.wood(), 0, 0, 0, 0.5, 0.4, 0.3); g.cyl(mat.brass(), 0, 0.4, 0, 0.05, 0.2)
    m = bake.finish(g, 't', res=128, spp=4); assert len(m.mesh.idx) and m.tex

def plan():
    r = dress.plan(dict(recipe='living_room', footprint=[-3, -3, 3, 3], openings=[dict(kind='door', at=(3, 0), w=1)]))
    assert r['items']

for st in arch.STYLES: check(f'room {st}', lambda: room(st))
check('hall gothic', lambda: hall('gothic', panels='arcade', tiercerons=True))
check('hall aisles', lambda: hall('gothic', aisles=4))
check('hall classical', lambda: hall('classical'))
check('parts', parts); check('bake', prop); check('dress', plan)
sys.exit(1 if bad else 0)
