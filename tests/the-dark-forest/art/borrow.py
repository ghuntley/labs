"""Everyday furniture, trees, stonework and shared surfaces taken from the kits built for earlier
games in this repository (tests/enders-game/art, tests/wrinkle-in-time/art, tests/hitchhikers-guide/art).
Only the models this game uses are packed.
  python3 borrow.py"""
import glob, gzip, json, os, shutil, struct
import numpy as np
from pack import Pack, HERE, OUT

GAMES = os.path.normpath(os.path.join(HERE, '../../../games'))
DT = {'f32': 'f4', 'i16': 'i2', 'u16': 'u2', 'u8': 'u1', 'i8': 'i1', 'u32': 'u4'}
E, W, H = 'enders-game', 'wrinkle-in-time', 'hitchhikers-guide'
KEEP = {
    'home': [(E, 'home', 'ktable kchair stove fridge counter sink window curtains door pantry pendant rug bed wardrobe desk nightstand trunk sofa armchair hearth '
                         'shelf piano floorlamp coffeetable painting labbench microscope stool jars bigdesk cabinet globe crate barrel oldtable beam painting2 painting3 '
                         'clock wallclock suitcases dresser sidetable oldchair bucket oldshelf hutch sideboard greychair officedesk mirrorframe lowtable coatrack doorframe '
                         'labbench2 chest noticeboard firewood'),
             (H, 'earth', 'cafetable cafecounter barstool pubtable')],
    'works': [(E, 'station', 'bunk locker messtable holotable cabinet2 hatch frame3 pipes seatpod chair2 examchair medrig medcab brieftable wallscreen terminal cmdchair cmddesk cot cargo rack counter2 computer'),
              (E, 'alien', 'mainframe console mbench steelchair pillar stonebench celldoor rib pylon bonfire monolith arch stalag'),
              (E, 'realm', 'pier campfire'), (E, 'craft', 'asteroid asteroid2')],
    'nature': [(E, 'nature', 'maple maple2 oak elm appletree blossom greytree birch oakfar blossomfar maplefar pine pine2 pinefar flowers tufts drytuft fern bush sumac rock1 rock2 rock3 rock4 rock5 pebble stump log')],
    'town': [(W, 'town', 'stonewall fence vegrow streetlamp cycle boxhouse'), (H, 'earth', 'barrier:roadblock cone railings hedge'),
             (H, 'space', 'planter plinth glasstable fountain')],
    'clutter': [(E, 'clutter', 'toolbox canisters casebox cablecoil duffel bin wallbox conduit extinguisher wallvent switchplate books shoes basket plantpot backpack papers rubble candles twigs mushrooms stones greeble'),
                (W, 'clutter', 'boxes broom sack bottles umbrella radiator trolley branch haybale hydrant litterbin bollard streetbench debris')],
}
SWAP = {'hull2': 'hull', 'cladding': 'metal', 'formwork': 'concrete', 'slabs': 'concrete', 'sandstone': 'blocks', 'mosaic': 'marble', 'grime': 'rust'}
SKIP = ('chitin', 'grid', 'homeworld', 'decals', 'mars')


def read(path):
    raw = gzip.decompress(open(path, 'rb').read()); n = struct.unpack('<I', raw[4:8])[0]
    h = json.loads(raw[8:8 + n])
    return h, {k: np.frombuffer(raw, '<' + DT[t], c, 8 + n + o) for k, (t, o, c) in h['views'].items()}


def borrow(group, sources):
    pk = Pack(kind='kit', models={}); A = {k: [] for k in ('pos', 'nrm', 'uv', 'col')}; T = []; vo = io = 0
    for game, kit, names in sources:
        h, v = read(f'{GAMES}/{game}/assets/kit/{kit}.bin')
        pos = v['pos'].reshape(-1, 3) * h['scale']['pos']
        src = dict(pos=pos, nrm=v['nrm'].reshape(-1, 3), uv=v['uv'].reshape(-1, 2), col=v['col'].reshape(-1, 4))
        for name in names.split():
            name, _, alias = name.partition(':')
            m = dict(h['models'][name]); v0, nv = m['v']; g = []
            for mat, start, cnt in m['g']:
                T.append(v['tri'][start:start + cnt].astype(np.int64) - v0 + vo); g.append([SWAP.get(mat, mat), io, cnt]); io += cnt
            for k in A: A[k].append(src[k][v0:v0 + nv])
            m['g'] = g; m['v'] = [vo, nv]; vo += nv
            pk.meta['models'][alias or name] = m
    pk.quant('pos', np.concatenate(A['pos'])); pk.add('nrm', np.concatenate(A['nrm']), 'i1'); pk.add('uv', np.concatenate(A['uv']), 'i2')
    pk.add('col', np.concatenate(A['col']), 'u1'); pk.idx('tri', np.concatenate(T))
    os.makedirs(f'{OUT}/kit', exist_ok=True); pk.save(f'kit/{group}.bin')


if __name__ == '__main__':
    for g, s in KEEP.items(): borrow(g, s)
    src = f'{GAMES}/{E}/assets'
    for d in ('tex', 'env'):
        os.makedirs(f'{OUT}/{d}', exist_ok=True)
        for f in glob.glob(f'{src}/{d}/*'):
            if not os.path.basename(f).startswith(SKIP): shutil.copyfile(f, f'{OUT}/{d}/{os.path.basename(f)}')
    shutil.copyfile(f'{src}/anims.bin', f'{OUT}/anims.bin')
    # NASA's Deep Star Maps, as prepared for Rendezvous with Rama
    from PIL import Image
    Image.open(f'{GAMES}/rendezvous-with-rama/assets/stars.webp').convert('RGB').resize((2048, 1024), Image.LANCZOS).save(f'{OUT}/tex/stars.webp', quality=82)
