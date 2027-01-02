"""Bakes the review benches (day, beach, hall, sky) into /tmp/gr/bench with the game's own set pipeline,
so that props are judged under the same lighting path the game uses.   python bench.py [name ...]"""
import os, sys, shutil, subprocess, math
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); PIPE = os.path.abspath(HERE + '/../pipe'); sys.path.insert(0, PIPE)
from scene import Scene
from common import GAME, LIB
import build as B

def sunrot(h, az):
    """Rotation in degrees that puts the HDRI's sun at azimuth az (0 = +z, 90 = +x)."""
    _, _, s = B.sky_of({'sky': {'hdri': h, 'res': '1k'}}, '')
    if not s: return 0
    d = s['dir']; cur = math.degrees(math.atan2(d[0], d[2]))
    # azimuth = atan2(x, z) = 90 - phi; rolling the image right increases phi
    return (cur - az) % 360

def ground(S, tex, r=60, **k):
    m = S.mat('ground', ph=tex, size=1024, macro=0.5, **k); S.quad(m, (-r, 0, r), (2 * r, 0, 0), (0, 0, -2 * r))

def day(S):
    h = 'kloofendal_38d_partly_cloudy_puresky'; S.cfg['sky'] = {'hdri': h, 'rotate': sunrot(h, 60), 'ground': [0.12, 0.11, 0.1]}
    ground(S, 'concrete_floor_worn_001')
def beach(S):
    h = 'spiaggia_di_mondello'; S.cfg['sky'] = {'hdri': h, 'rotate': sunrot(h, 70)}
    ground(S, 'damp_beach_sand', 40)
def sky(S):
    h = 'kloofendal_38d_partly_cloudy_puresky'; S.cfg['sky'] = {'hdri': h, 'rotate': sunrot(h, 50), 'ground': [0.1, 0.12, 0.08]}
    m = S.mat('g', color='#556644'); S.quad(m, (-2000, -400, 2000), (4000, 0, 0), (0, 0, -4000))
    S.cfg['volume'] = [-40, -10, -40, 40, 30, 40]; S.cfg['reflections'] = [[0, 2, 0]]
def hall(S):
    S.cfg['sky'] = [0.01, 0.012, 0.016]
    f = S.mat('f', ph='concrete_floor_worn_001', size=512); w = S.mat('w', ph='concrete_wall_008', size=512)
    S.box(f, (-12, -0.2, -12), (12, 0, 12)); S.box(w, (-12, 8, -12), (12, 8.2, 12))
    for a in ((-12.2, 0, -12, -12, 8, 12), (12, 0, -12, 12.2, 8, 12), (-12, 0, -12.2, 12, 8, -12), (-12, 0, 12, 12, 8, 12.2)): S.box(w, a[:3], a[3:])
    S.light('point', pos=(3, 4, 3), color=2800, power=40, range=30); S.light('point', pos=(-4, 3.5, -3), color=7000, power=25, range=30)
    S.light('point', pos=(-3, 5, 5), color=4000, power=10, range=30)
    S.cfg['bake'] = {'key': 0.06, 'density': 6, 'cell': 2}

ALL = dict(day=day, beach=beach, sky=sky, hall=hall)
for n in sys.argv[1:] or ALL:
    i = 'bench_' + n
    S = Scene(i, layout={'walk': [[-8, -8, 8, 8]], 'block': [], 'marks': {'start': [0, 0, 0, 0]}}, bake={'density': 8, 'cell': 2, 'spp': 64}, reflections=[[0, 1.5, 0]], volume=[-8, 0, -8, 8, 8, 8])
    ALL[n](S); S.save()
    subprocess.check_call([sys.executable, PIPE + '/build.py', i, '--fast'], cwd=PIPE)
    out = f'{LIB}/bench/{i}'; shutil.rmtree(out, ignore_errors=True); os.makedirs(f'{LIB}/bench', exist_ok=True)
    shutil.move(f'{GAME}/assets/sets/{i}', out); shutil.move(f'{GAME}/js/sets/data/{i}.js', out + '/data.js')
