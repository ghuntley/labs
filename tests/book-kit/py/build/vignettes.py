"""Example sets built with the toolkit. Each doubles as a worked example.

    python -m build.vignettes apartment [--quality draft] [--out DIR]
"""
import sys, os, math, argparse, time
import numpy as np
from . import arch, dress, props, geo, mat as M, kitbash as K, elements as E
from .scene import Scene
from .geo import PI, T
from .common import LIB


def on_wall(w, id, c, **k):
    """Stand a prop against wall w at world coordinate c along it."""
    return w.put(id, w.local(c, 0)[0] if abs(w.n[1]) > 0.5 else w.local(0, c)[0], **k)


def apartment():
    s = Scene('apartment', seed=4, style='victorian')
    W, D, H = 3.0, 2.6, 3.4
    win = dict(kind='window', w=1.2, h=1.85, sill=0.9, curtain_color='#8c7a5c', curtain_fabric='fabric_velvet')
    r = arch.room(s, [-W, -D, W, D], H, 'victorian', mats=dict(wall=('build_wallpaper', dict(recolor='#5f6b62', macro=0.3))), openings=[
        dict(win, at=(-1.75, -D)), dict(win, at=(1.45, -D)), dict(kind='door', at=(W, 1.75), open=0.0)])
    N, Wst, Est = r.side('n'), r.side('w'), r.side('e')
    arch.backdrop(s, N, 'art:view_city', dist=16, width=60, y=3.0, e=1.8, span=2.2)

    for o in N.openings: N.put('radiator_iron', o['x'], gap=0.06)
    # lounge on the west wall
    sofa = on_wall(Wst, 'sofa_classic', 0.45, gap=0.05, clutter=False)
    seat = sofa.info['sockets']['seat'][1]
    s.put('cushion_velvet', sofa.point(-0.72, seat - 0.03, -0.02), yaw=sofa.yaw + 0.35)
    s.put('cushion_wool', sofa.point(-0.38, seat - 0.04, -0.06), yaw=sofa.yaw + 0.1, scale=0.9)
    s.drape(M.surface('fabric_linen', recolor='#7d6450'), sofa, sofa.point(0.62, 0, 0.0), 0.62, 1.6, yaw=sofa.yaw + 0.15, folds=0.03)
    s.put('rug_persian', -1.35, 0, 0.45, yaw=PI / 2)
    ct = s.put('table_coffee_oak', -1.25, 0.01, 0.45, yaw=PI / 2 + 0.04)
    s.put('tray_wood', on=ct, at=(-0.45, 0), yaw=0.2)
    s.put('armchair_leather', -1.5, 0, -1.45, yaw=0.5)
    s.put('lamp_floor', -2.6, 0, -1.0)
    on_wall(Wst, 'art_gallery', 0.45, y=1.85)
    s.put('plant_tall', 2.62, 0, -2.22, scale=1.15)
    s.put('plant_potted', -2.5, 0, -2.1, scale=1.25)
    st = on_wall(Wst, 'table_side_walnut', 1.95, gap=0.06)
    # books between the windows, desk under the right one
    bc = on_wall(N, 'bookcase_walnut', -0.15, clutter='shelf')
    s.put('vase_brass', bc.point(0.3, 2.2, 0))
    desk = on_wall(N, 'desk_writing', 1.45, gap=0.3, clutter='desk')
    s.put('chair_dining', 1.15, 0, -1.25, yaw=PI + 0.4)
    s.put('lamp_desk', on=desk, at=(0.8, -0.55), yaw=-0.5)
    s.put('desk_set', on=desk, at=(-0.8, -0.6))
    s.put('books_pile', 2.62, 0, -1.65, yaw=0.4)
    sb = on_wall(Est, 'sideboard_walnut', -0.5, gap=0.05)
    s.put('lamp_table', on=sb, at=(-0.75, -0.2))
    on_wall(Est, 'map_antique', -0.5, y=1.7)
    # foreground: a reading spot that frames the view
    s.put('armchair_classic', -0.1, 0, 1.95, yaw=-2.2)
    s.put('ottoman_leather', -0.25, 0.01, -0.5, yaw=0.6)
    dress.furnish(s, r, 'living_room', seed=11, era=['period', 'midcentury'], avoid=['art_gallery', 'painting_landscape', 'print_cathedral'],
                  layers=dict(furniture=0, clutter=1.2, wall=0.6, ceiling=0, floor=0.6))

    s.sun((0.3, 0.5, -0.8), 4300, 7)
    s.sky('clear', intensity=2.6)
    s.env(look=dict(preset='filmic', exposure=dict(auto=False, fixed=1.0), bloom=dict(strength=0.05), grade=dict(contrast=1.06)))
    s.bake(sunGain=0.8, exposureBias=-0.35, shafts=0.12)
    s.camera('main', (2.35, 1.5, 2.3), (-1.0, 1.1, -1.6), 58)
    s.camera('lounge', (0.9, 1.35, 1.0), (-2.4, 0.95, -0.2), 55)
    s.camera('desk', (0.4, 1.45, -0.3), (1.45, 0.95, -2.0), 50)
    s.camera('shelves', (0.4, 1.5, -0.2), (-0.2, 1.2, -2.5), 55)
    return s


VIGNETTES = dict(apartment=apartment)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('names', nargs='*'); ap.add_argument('--quality', default='draft'); ap.add_argument('--out', default=f'{LIB}/scenes')
    ap.add_argument('--nobake', action='store_true')
    a = ap.parse_args()
    for n in a.names or VIGNETTES:
        t = time.time(); s = VIGNETTES[n](); print(f'{n}: {s.tris()} tris, {len(s.insts)} props, built in {time.time() - t:.0f}s', flush=True)
        d = os.path.join(a.out, n)
        s.save(d) if a.nobake else s.preview(d, quality=a.quality)


if __name__ == '__main__':
    main()
