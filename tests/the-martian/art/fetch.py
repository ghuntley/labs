"""Downloads the openly licensed and public-domain sources used by the art scripts.
usage: python3 fetch.py [cache]   (default /tmp/src)"""
import json, os, sys, urllib.request, urllib.parse, time
from concurrent.futures import ThreadPoolExecutor

CACHE = os.environ.get('TM_CACHE', '/tmp/src')
RB = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'
NASA = 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/'

CAST = {
    'watney': 'Adults/Male_Adult_06', 'martinez': 'Adults/Male_Adult_20', 'vogel': 'Adults/Male_Adult_08',
    'beck': 'Adults/Male_Adult_11', 'lewis': 'Adults/Female_Adult_15', 'johanssen': 'Adults/Female_Adult_02',
    'venkat': 'Professions/Business_Male_05', 'teddy': 'Professions/Business_Male_03', 'annie': 'Professions/Business_Female_01',
    'mindy': 'Adults/Female_Adult_11', 'bruce': 'Professions/Business_Male_02', 'mitch': 'Professions/Business_Male_06',
    'rich': 'Adults/Male_Adult_01', 'cathy': 'Professions/Business_Female_04',
}
ANIMS = {
    'idle': 'idle_neutral_01', 'look': 'idle_look_around_01', 'walk': 'walk_neutral_01', 'run': 'run_neutral_01',
    'limp': 'walk_bruised', 'talk': 'gestic_talk_neutral_01', 'talk2': 'gestic_talk_relaxed_01', 'angry': 'gestic_talk_angry_01',
    'listen': 'gestic_listen_neutral_01', 'think': 'gestic_thoughtful_01',
    'work': 'work_mid', 'table': 'work_table', 'crouch': 'crouch_idle', 'cheer': 'cheer_03', 'wave': 'wave_01',
    'sit': 'sit_table_idle_neutral_01', 'present': 'gestic_presentation_left_01',
    'excited': 'gestic_talk_excited_01', 'sad': 'gestic_listen_sad_01',
}

def get(url, name):
    p = os.path.join(CACHE, name)
    if os.path.exists(p) and os.path.getsize(p) > 0: return p
    os.makedirs(os.path.dirname(p), exist_ok=True)
    for i in range(5):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 martian-art'}), timeout=180).read()
            open(p + '.part', 'wb').write(d); os.replace(p + '.part', p); return p
        except Exception:
            if i == 4: raise
            time.sleep(2 + i * 3)

MOLA = 'https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg016/megt90n000eb.img'
TREK = 'https://trek.nasa.gov/tiles/Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m/1.0.0//default/default028mm/{z}/{r}/{c}.jpg'

def gibs_url(layer, bbox, w, h, time='2004-08-01'):
    b = ','.join(str(v) for v in bbox)
    return f'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS={layer}&SRS=EPSG:4326&BBOX={b}&WIDTH={w}&HEIGHT={h}&FORMAT=image/jpeg&TIME={time}&STYLES='

def many(jobs):
    def one(j):
        try: return get(*j)
        except Exception as e: print('FAILED', j, e)
    with ThreadPoolExecutor(12) as ex: return list(ex.map(one, jobs))

def tree(repo, name):
    return [t['path'] for t in json.load(open(get(f'https://api.github.com/repos/{repo}/git/trees/master?recursive=1', name)))['tree']]

def rocketbox():
    paths = tree('microsoft/Microsoft-Rocketbox', 'rb.json')
    jobs = [(RB + 'LICENSE.md', 'rb/LICENSE.md')]
    for who, a in CAST.items():
        base = f'Assets/Avatars/{a}/'
        for p in paths:
            if p.startswith(base) and (p.endswith(a.split('/')[1] + '.fbx') or (p.endswith('.tga') and 'specular' not in p)):
                jobs.append((RB + p, f'rb/{who}/' + p.split('/')[-1]))
    for k, a in ANIMS.items():
        for g in 'mf':
            m = [p for p in paths if p.endswith(f'/{g}_{a}.max.fbx')]
            if not m: print('missing', g, a); continue
            if g == 'f' and k not in ('idle', 'talk', 'talk2', 'listen', 'think', 'angry', 'sit', 'present', 'sad'): continue
            jobs.append((RB + m[0], f'rb/anim/{g}_{k}.fbx'))
    many(jobs)

def nasa():
    want = {'phobos.jpg': 'Mars - Phobos/Mars - Phobos.jpg', 'stars.jpg': 'Tycho Star Map/Tycho Star Map.jpg'}
    many([(NASA + urllib.parse.quote('Images and Textures/' + v), 'nasa/' + k) for k, v in want.items()])

def polyhaven(tex=(), models=(), hdris=(), res='1k'):
    jobs = []
    def files(a): return json.load(open(get(f'https://api.polyhaven.com/files/{a}', f'ph/{a}/files.json')))
    for a in tex:
        f = files(a)
        for k, short in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm'), ('Displacement', 'disp')):
            if k in f and 'jpg' in f[k][res]: jobs.append((f[k][res]['jpg']['url'], f'ph/{a}/{short}.jpg'))
        if 'Displacement' in f and 'png' in f['Displacement'][res]: jobs.append((f['Displacement'][res]['png']['url'], f'ph/{a}/disp.png'))
    for a in models:
        g = files(a)['gltf'][res]['gltf']
        jobs.append((g['url'], f'ph/{a}/{a}.gltf'))
        jobs += [(v['url'], f'ph/{a}/{k}') for k, v in g['include'].items()]
    for a in hdris:
        jobs.append((files(a)['hdri'][res]['hdr']['url'], f'ph/{a}.hdr'))
    many(jobs)

TEX = {
    'sand': 'gravelly_sand', 'gravel': 'rocky_trail', 'macro': 'aerial_ground_rock', 'cliff': 'cliff_side',
    'rock': 'rock_face_03', 'soil': 'farm_soil', 'canvas': 'rough_linen', 'plate': 'metal_plate', 'worn': 'metal_plate_02',
    'carpet': 'dirty_carpet', 'walnut': 'natural_walnut_veneer', 'plaster': 'painted_plaster_wall', 'concrete': 'hangar_concrete_floor',
    'ceiling': 'ceiling_interior', 'felt': 'poly_wool_herringbone',
}
# Light probes: key -> (source, kind)
HDRI = {
    'day': ('goegap', 'sky'), 'low': ('klippad_sunrise_2', 'sky'), 'haze': ('rogland_overcast', 'sky'), 'night': ('rogland_clear_night', 'sky'),
    'earth': ('kloofendal_48d_partly_cloudy_puresky', 'sky'), 'cold': ('qwantani_late_afternoon_puresky', 'sky'),
    'warm': ('small_hangar_02', 'room'), 'office': ('poly_haven_studio', 'room'), 'cool': ('wooden_studio_14', 'room'), 'red': ('wooden_studio_09', 'room'),
    'lab': ('aircraft_workshop_01', 'room'), 'ship': ('surgery', 'room'), 'studio': ('tv_studio', 'room'),
}
# Views through office windows
# key -> (source, centre across the panorama, exposure)
VIEWS = {'day': ('homecoming_center_rooftop', .70, 1.0), 'dusk': ('sunset_jhbcentral', .36, 1.0), 'night': ('shanghai_bund', .5, .6)}
PROPS = ['namaqualand_boulder_03', 'namaqualand_boulder_05', 'namaqualand_boulder_04', 'rock_07']

def haven():
    polyhaven(tex=TEX.values(), models=PROPS)

FONTS = {'cond': 'barlowcondensed/BarlowCondensed-SemiBold', 'cond5': 'barlowcondensed/BarlowCondensed-Medium', 'sans': 'barlow/Barlow-Regular',
         'sans5': 'barlow/Barlow-Medium', 'sans6': 'barlow/Barlow-SemiBold', 'mono': 'ibmplexmono/IBMPlexMono-Regular', 'mono5': 'ibmplexmono/IBMPlexMono-Medium'}

def fonts():
    G = 'https://raw.githubusercontent.com/google/fonts/main/ofl/'
    many([(G + f + '.ttf', 'fonts/' + f.split('/')[1] + '.ttf') for f in FONTS.values()] + [(G + 'barlow/OFL.txt', 'fonts/OFL-barlow.txt'), (G + 'ibmplexmono/OFL.txt', 'fonts/OFL-plex.txt')])

if __name__ == '__main__':
    for w in sys.argv[1:] or ['fonts', 'nasa', 'haven', 'rocketbox']: globals()[w]()
