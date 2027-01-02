"""Example sets built with the toolkit. Each doubles as a worked example.

    python -m build.vignettes apartment [--quality draft] [--out DIR]
    python -m build.vignettes sample        # regenerates assets/build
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
    drape = M.surface('build_chintz', side='double', scatter=0.4)
    win = dict(kind='window', w=1.2, h=1.85, sill=0.9, curtain=drape, tie=1.15, curtain_opts=dict(z=0.17, sheer_y=0.92))
    r = arch.room(s, [-W, -D, W, D], H, 'victorian', mats=dict(wall=('build_wallpaper', dict(recolor='#8a8f7c', macro=0.3)), floor=('parquet_oak', dict(recolor='#7a5434', rough=0.45))), openings=[
        dict(win, at=(-1.75, -D), sheer=True), dict(win, at=(1.45, -D), sheer='side'), dict(kind='door', at=(W, 1.75), open=0.0)])
    N, Wst, Est = r.side('n'), r.side('w'), r.side('e')
    arch.backdrop(s, N, 'art:view_street', dist=16, width=56, y=1.0, e=2.4, span=2.2)

    for o in N.openings: N.put('radiator_iron', o['x'], gap=0.06)
    s.put('chandelier_shaded', 0, H - 0.05, 0, light=0.3)
    # lounge on the west wall
    sofa = on_wall(Wst, 'sofa_classic', 0.45, gap=0.05, clutter=False)
    seat = sofa.info['sockets']['seat'][1]
    s.put('cushion_velvet', sofa.point(-0.72, seat - 0.03, -0.02), yaw=sofa.yaw + 0.35)
    s.put('cushion_wool', sofa.point(-0.38, seat - 0.04, -0.06), yaw=sofa.yaw + 0.1, scale=0.9)
    s.drape(M.image('art:blanket', 0.95, **{'as': 'cloth'}), sofa, sofa.point(0.48, 0, -0.25), 0.85, 1.8, yaw=sofa.yaw + 0.18, hold=0.3, thick=0.01, fringe=M.cutout('art:fringe', 0.95).but(color='#d8ccb8'),
            gather=0.3, slack=0.1, bend=0.2, smooth=0.6, pitch=0.14, gap=0.016)
    s.put('rug_persian', -1.35, 0, 0.45, yaw=PI / 2)
    ct = s.put('table_coffee_walnut', -1.25, 0.01, 0.45, yaw=PI / 2 + 0.04)
    s.put('tea_service', on=ct, at=(-0.4, 0), yaw=0.3)
    s.put('armchair_carved', -1.5, 0, -1.45, yaw=0.5)
    s.put('lamp_floor', -2.6, 0, -1.0, light=0.6)
    on_wall(Wst, 'art_gallery', 0.45, y=1.85)
    s.put('plant_tall', 2.62, 0, -2.22, scale=1.15)
    s.put('plant_potted', -2.5, 0, -2.1, scale=1.25)
    on_wall(Wst, 'table_side_classic', 1.95, gap=0.06)
    # books between the windows, desk under the right one
    bc = on_wall(N, 'bookcase_walnut', -0.15, clutter='shelf')
    s.put('vase_brass', bc.point(0.3, 2.2, 0))
    desk = on_wall(N, 'desk_writing', 1.45, gap=0.3, clutter='desk')
    s.put('chair_dining', 1.15, 0, -1.25, yaw=PI + 0.4)
    s.put('lamp_desk', on=desk, at=(0.8, -0.55), yaw=-0.5, light=0.4)
    s.put('desk_set', on=desk, at=(-0.8, -0.6))
    s.put('books_pile', 2.62, 0, -1.65, yaw=0.4)
    sb = on_wall(Est, 'table_console', -0.5, gap=0.05)
    s.put('lamp_table', on=sb, at=(-0.75, -0.2), light=0.6)
    on_wall(Est, 'mirror_ornate', -0.5, y=1.75)
    # foreground: a reading spot that frames the view
    s.put('armchair_classic', -0.35, 0, 2.0, yaw=-2.3)
    s.put('ottoman_leather', -0.25, 0.01, -0.5, yaw=0.6)
    dress.furnish(s, r, 'living_room', seed=11, era=['period', 'midcentury'], avoid=['tray_wood', 'art_gallery', 'painting_landscape', 'print_cathedral', 'mirror_ornate'],
                  layers=dict(furniture=0, clutter=1.2, wall=0.6, ceiling=0, floor=0.6))

    s.sun((0.3, 0.5, -0.8), 4600, 8)
    s.sky('clear', intensity=4.0)
    s.env(look=dict(preset='filmic', exposure=dict(auto=False, fixed=1.0), bloom=dict(strength=0.05), grade=dict(contrast=1.04)))
    s.bake(sunGain=0.8, exposureBias=-0.2, shafts=0.08, sunMax=16, compress=0.25)
    s.camera('main', (2.35, 1.5, 2.3), (-1.0, 1.1, -1.6), 58)
    s.camera('lounge', (0.9, 1.35, 1.0), (-2.4, 0.95, -0.2), 55)
    s.camera('desk', (0.4, 1.45, -0.3), (1.45, 0.95, -2.0), 50)
    s.camera('shelves', (0.4, 1.5, -0.2), (-0.2, 1.2, -2.5), 55)
    return s


def _reredos(s, st, x, y, z, hw=3.5):
    """A low carved stone screen across the east wall, with a gradine in the middle to carry the altarpiece."""
    tr, rec, sh = st.m('trim'), st.m('recess'), st.m('shaft')
    with s.at(x, y, z):
        c = 1.45
        s.box(tr, -hw, 0, -0.2, hw, 1.1, 0.3, bev=0.01)
        E.moulding(s, tr, [(0, 0), (0.03, 0.02), (0.06, 0.07), (0.06, 0.11), (-0.3, 0.11)], -hw, hw, 1.02, 0.3)
        E.arcade(s, tr, -hw + 0.1, hw - 0.1, 0.12, 0.86, 0.5, 0.06, 0.3, back=rec, lit='lightmap')
        s.box(tr, -c, 1.1, -0.2, c, 1.3, 0.55, bev=0.015)
        s.box(M.surface('marble_white', recolor='#3c3a3a', rough=0.3), -c - 0.03, 1.27, -0.2, c + 0.03, 1.32, 0.58, bev=0.01)
        for sx in (-1, 1):
            a, b = sorted((sx * (c + 0.1), sx * hw))
            s.box(tr, a, 1.1, -0.2, b, 2.75, 0.0, bev=0)
            E.arcade(s, tr, a, b, 1.13, 1.6, 0.48, 0.14, 0.0, back=rec, shaft=sh, n=4, lit='lightmap')
            n = 7; pw = (b - a) / n   # pierced cresting
            s.add(tr, geo.extrude([(a, 2.74), (b, 2.74), (b, 3.0), (a, 3.0)], 0.07, holes=[E.foil(pw * 0.36, 4, a + (i + 0.5) * pw, 2.87, n=6) for i in range(n)], z0=0.05))
            s.box(tr, a, 3.0, 0.03, b, 3.04, 0.14, bev=0.01)
            for px, top in ((c + 0.08, 1.3), (hw, 0.9)):
                s.cb(tr, sx * px, 1.1, 0.08, 0.16, 1.95, 0.3, bev=0.015)
                E.pinnacle(s, tr, sx * px, 3.05, 0.12, 0.15, top)


def chapel():
    s = Scene('chapel', seed=7, style='gothic')
    W, D, H = 4.0, 9.0, 7.5
    st = arch.style('gothic', mats=dict(recess=('build_dressed', dict(recolor='#8a7f6e')), shaft=('marble_white', dict(recolor='#4a4846', rough=0.3)),
                                        column=('build_dressed', dict(recolor='#6e665c', rough=0.5)), boss=('metal_gold', dict(rough=0.4))),
                    panels='arcade', rail_y=2.55, tiercerons=True)
    ops = []
    for i in range(4):
        z = -D + 2.25 + i * 4.5
        win = dict(kind='window', w=2.2, h=6.4, sill=3.0, lights=3)
        ops.append(dict(win, at=(-W, z), glazing='stained', seed=(0, 1, 0, 3)[i]))
        ops.append(dict(win, at=(W, z), glazing='stained' if i == 0 else 'grisaille', seed=i % 2))
    ops.append(dict(kind='window', at=(0, -D), w=3.6, h=6.2, sill=4.4, lights=4, glazing='stained', seed=2))
    ops.append(dict(kind='door', at=(0, D)))
    ops.append(dict(kind='window', at=(0, D), w=2.6, h=5.0, sill=5.2, lights=3, glazing='stained', seed=1))
    r = arch.hall(s, [-W, -D, W, D], H, st, bays=4, openings=ops)
    # sanctuary steps with moulded nosings and a chequered floor
    tr = st.m('trim'); fl = M.surface('build_checker')
    for i in range(3):
        z1 = -D + 4.6 - i * 0.4; top = 0.15 * (i + 1)
        s.box(tr, -W, 0, -D, W, top - 0.04, z1 - 0.03, bev=0, skip='Yy', lit='lightmap')
        s.box(tr, -W, top - 0.04, -D, W, top, z1, bev=0.012, lit='lightmap')
    y = 0.45
    s.floor(fl, -W, -D, W, -D + 3.7, y + 0.004, lit='lightmap')
    s.collider(-W, 0, -D, W, y, -D + 4.6)
    _reredos(s, st, 0, y, -D + 0.2)
    s.put('altarpiece_triptych', 0, y + 1.32, -D + 0.55, scale=1.25)
    altar = s.put('altar_vested', 0, y, -D + 1.3)
    for u in (-0.85, -0.6, 0.6, 0.85): s.put('candlestick_altar', on=altar, at=(u, -0.6), light=1.5)
    s.put('book_tome', on=altar, at=(-0.2, 0.3), yaw=0.15); s.put('goblet_brass', on=altar, at=(0.3, 0.2), scale=0.8)
    for sx in (-1, 1):
        s.put('candlestick_floor', sx * 1.75, y, -D + 1.8, light=1.5)
    s.put('throne_gothic', -3.3, y, -D + 2.4, yaw=PI / 2 - 0.2)
    s.put('lectern_oak', 2.5, y, -D + 3.0, yaw=-1.9)
    for k in range(3): s.put('rug_aisle', 0, 0.001 * k, -D + 4.6 + 2.1 + k * 4.2)
    for i in range(8):
        for sx in (-1, 1):
            z = -D + 6.4 + i * 1.05
            s.put('pew_oak', sx * 2.15, 0, z, yaw=PI)
            if i < 3 and (i + sx) % 2: s.put('kneeler_velvet', sx * 1.6, 0, z - 0.5, yaw=0.1 * sx)
    s.put('votive_stand', -3.4, 0, -D + 5.3, yaw=PI / 2, light=1.5)
    for z in (6.75,):
        s.put('chandelier_iron', 0, H - 0.6, z, light=1.5); s.rod('metal_iron', (0, H - 0.6, z), (0, r.top, z), 0.012)
    s.put('font_stone', 2.4, 0, 7.6)
    on_wall(r.side('w'), 'chest_iron', 7.6, gap=0.25, clutter=False)
    for sx, i in ((-1, 1), (1, 2)): s.put(f'memorial_tablet_{i}', sx * 2.55, 4.0, D - 0.01, yaw=PI)
    # a soft wash on the altarpiece, as churches light their sanctuaries
    s.light('spot', (0, 6.0, -D + 5.0), 3400, 30, target=(0, 2.4, -D + 0.8), angle=0.45, penumbra=0.9, radius=0.3, bakeOnly=True)
    s.sun((0.7, 0.62, -0.3), 5000, 12)
    s.sky('clear', intensity=3.0)
    s.env(look=dict(preset='filmic', exposure=dict(auto=False, fixed=1.0), bloom=dict(strength=0.07), grade=dict(contrast=1.08, saturation=1.0)))
    s.bake(sunGain=0.9, sunMax=10, shafts=0.05, density=10, cell=0.6, exposureBias=-1.1, bounce=1.2, compress=0.4, lift=0.5)
    s.camera('main', (0.7, 2.1, 6.0), (-0.4, 3.2, -6), 60)
    s.camera('altar', (-1.3, 1.8, -2.6), (0.3, 2.3, -7.4), 55)
    s.camera('vault', (-2.5, 1.6, 1.0), (2.5, 6.5, -3.5), 65)
    s.camera('nave', (-2.6, 1.7, -3.6), (1.5, 3.0, 6.0), 60)
    return s


VIGNETTES = dict(apartment=apartment, chapel=chapel)
SAMPLE = 'table_side_walnut chair_dining mug_ceramic lamp_table books_stack candles_few painting_meadow'.split()


def sample():
    """Regenerate the small assets committed for tests/book-kit/test/build.test.mjs."""
    import shutil, tempfile
    from .common import KIT
    out = os.path.join(KIT, 'assets', 'build'); shutil.rmtree(out, ignore_errors=True)
    props.ship(SAMPLE, out, tex=256)
    s = Scene('sample', style='modern'); s.weather = False
    arch.room(s, [-2, -2, 2, 2], 2.8, 'modern', openings=[dict(kind='window', at=(0, -2)), dict(kind='door', at=(2, 0))])
    t = s.put('table_side_walnut', -1, 0, -1); s.put('lamp_table', on=t); s.put('chair_dining', 0.5, 0, 0, yaw=1); s.put('chair_dining', -0.5, 0, 0.5)
    s.mark('start', (1, 0, 1)); s.camera('main', (1.5, 1.6, 1.5), (0, 1, 0)); s.sun((0.3, 0.6, -0.7), 5000, 5); s.sky('clear')
    with tempfile.TemporaryDirectory() as d:
        s.preview(d, quality='preview', density=4)
        import subprocess
        subprocess.run(['node', os.path.join(KIT, 'tools/build/fetch.mjs'), '--scene', d, '--to', os.path.join(out, 'scenes/sample'), '--tex', '128'], check=True)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('names', nargs='*'); ap.add_argument('--quality', default='draft'); ap.add_argument('--out', default=f'{LIB}/scenes')
    ap.add_argument('--nobake', action='store_true')
    a = ap.parse_args()
    for n in a.names or VIGNETTES:
        if n == 'sample': sample(); continue
        t = time.time(); s = VIGNETTES[n](); print(f'{n}: {s.tris()} tris, {len(s.insts)} props, built in {time.time() - t:.0f}s', flush=True)
        d = os.path.join(a.out, n)
        s.save(d) if a.nobake else s.preview(d, quality=a.quality)


if __name__ == '__main__':
    main()
