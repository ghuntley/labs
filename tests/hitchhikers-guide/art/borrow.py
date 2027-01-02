"""Takes everyday furniture, trees and stonework from the kits built for A Wrinkle in Time
(tests/wrinkle-in-time/art/props.py, trees.py, scans.py) and packs only the models this game uses.
  python3 borrow.py"""
import gzip, json, os, struct
import numpy as np
from pack import Pack, HERE, OUT

FROM = os.path.normpath(os.path.join(HERE, '../../../games/wrinkle-in-time/assets'))
DT = {'f32': 'f4', 'i16': 'i2', 'u16': 'u2', 'u8': 'u1', 'i8': 'i1', 'u32': 'u4'}
KEEP = {
    'home': 'ktable kchair stove fridge sink window curtains geraniums door pantry pendant rug bed wardrobe desk nightstand '
        'sofa armchair shelf floorlamp painting labbench microscope stool blackboard jars cabinet globe lockers '
        'inglenook crate barrel painting2 painting3 clock wallclock suitcases dresser oldchair bucket hutch officedesk '
        'mirrorframe coatrack doorframe noticeboard firewood',
    'town': 'stonewall fence vegrow streetlamp',
    'nature': 'maple oak elm appletree blossom greytree birch oakfar maplefar flowers tufts fern bush rock1 rock2 rock3 rock4 '
        'rock5 pebble',
    'alien': 'monolith cushions mainframe pillar greatarch',
}


def read(path):
    raw = gzip.decompress(open(path, 'rb').read()); n = struct.unpack('<I', raw[4:8])[0]
    h = json.loads(raw[8:8 + n])
    return h, {k: np.frombuffer(raw, '<' + DT[t], c, 8 + n + o) for k, (t, o, c) in h['views'].items()}


def borrow(group, names):
    h, v = read(f'{FROM}/kit/{group}.bin')
    pos, nrm, uv, col, tri = v['pos'].reshape(-1, 3), v['nrm'].reshape(-1, 3), v['uv'].reshape(-1, 2), v['col'].reshape(-1, 4), v['tri']
    pk = Pack(kind='kit', models={}, scale=h['scale']); spans, T = [], []; vo = io = 0
    for name in names.split():
        m = dict(h['models'][name]); v0, nv = m['v']; g = []
        for mat, start, cnt in m['g']:
            T.append(tri[start:start + cnt].astype(np.int64) - v0 + vo); g.append([mat, io, cnt]); io += cnt
        spans.append((v0, v0 + nv)); m['g'] = g; m['v'] = [vo, nv]; vo += nv
        pk.meta['models'][name] = m
    take = lambda a: np.concatenate([a[i:j] for i, j in spans])
    pk.add('pos', take(pos), 'i2'); pk.add('nrm', take(nrm), 'i1'); pk.add('uv', take(uv), 'i2'); pk.add('col', take(col), 'u1'); pk.idx('tri', np.concatenate(T))
    os.makedirs(f'{OUT}/kit', exist_ok=True); pk.save(f'kit/{group}.bin')


if __name__ == '__main__':
    import shutil
    for g, names in KEEP.items(): borrow(g, names)
    for a in 'abc':
        for s in ('', '_n'): shutil.copyfile(f'{FROM}/tex/scan{a}{s}.webp', f'{OUT}/tex/scan{a}{s}.webp')
