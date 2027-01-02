"""Downloads the freely licensed sources the cast is built from into a cache folder.
    python3 fetch.py [motion] [human] [cloth] [heads]
Cache: $CAST_SRC (default /tmp/cast)."""
import io, json, os, subprocess, sys, time, urllib.parse, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('CAST_SRC', '/tmp/cast')
UA = {'User-Agent': 'the-hangover-cast-build/1.0'}
RB = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'

# Rocketbox motion capture (MIT). anims.py says what each one becomes.
MOCAP = """
m_walk_neutral_01 m_walk_neutral_02 m_walk_cool_01 m_walk_cool_02 m_walk_fast_01 m_walk_fast_02 m_walk_slow_01 m_walk_stroll_01 m_walk_drunk
m_walk_bruised m_walk_funny_01 m_run_neutral m_run_slow_01 m_run_fast_01 m_run_funny_02 m_run_injured
m_idle_neutral_01 m_idle_neutral_02 m_idle_neutral_03 m_idle_neutral_05 m_idle_breathe_01 m_idle_nervous_01 m_idle_nervous_02 m_idle_waiting_01
m_idle_waiting_02 m_idle_drunk_01 m_idle_angry_01 m_idle_look_around_01 m_idle_scratch_head_01 m_idle_yawn_01 m_idle_touch_face_01 m_idle_roll_head_01
m_gestic_talk_neutral_01 m_gestic_talk_neutral_02 m_gestic_talk_neutral_03 m_gestic_talk_relaxed_01 m_gestic_talk_cool m_gestic_talk_excited_01
m_gestic_talk_excited_02 m_gestic_talk_angry_01 m_gestic_talk_angry_02 m_gestic_talk_nervous_01 m_gestic_talk_sad_01 m_gestic_talk_self_assured_01
m_gestic_listen_neutral_01 m_gestic_listen_relaxed_01 m_gestic_listen_sad_01 m_gestic_thoughtful_01 m_gestic_shrug_01 m_gestic_shrug_02
m_gestic_laugh_loud m_gestic_laugh_extreme m_gestic_laugh_low m_drunk_gestic_01 m_gestic_presentation_right_01
m_cell_phone_talk_01 m_cheer_01 m_cheer_03 m_cheer_04 m_claphands_01 m_crouch_idle m_dancing_neutral m_dancing_cool m_dancing_silly m_dancing_aggressive
m_documents_idle m_documents_check m_documents_note m_drink_drinking m_drink_idle m_knock_door m_take_picture m_try_door_inwards m_wave_01 m_work_mid m_work_table
m_sit_chair_idle_neutral_01 m_sit_chair_idle_relaxed_01 m_sit_chair_idle_nervous_01 m_sit_table_idle_neutral_01 m_sit_table_gestic_thoughtful
m_sit_down_chair_01 m_sit_stand_up_chair_01 m_hold_bag_idle m_moderate_01
f_walk_neutral_01 f_walk_fast_01 f_run_neutral f_run_slow_01 f_idle_neutral_01 f_idle_neutral_02 f_idle_waiting_01
f_gestic_talk_neutral_01 f_gestic_talk_relaxed_01 f_gestic_talk_excited_01 f_gestic_talk_angry_01 f_gestic_talk_nervous_01 f_gestic_talk_sad_01
f_gestic_listen_neutral_01 f_sit_chair_idle_neutral_01 f_sit_table_idle_neutral_01 f_dancing_neutral f_dancing_cool f_gestic_laugh_low f_cell_phone_talk_01
""".split()
BIND = {'m': 'Male_Adult_08', 'f': 'Female_Adult_12'}

MH = 'https://files.makehumancommunity.org'
PACKS = {
    'sys': 'asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip',
    'faceunits01': 'functional/faceunits01.zip', 'visemes02': 'functional/visemes02.zip',
}
for n in 'glasses01 hats01 suits01 dress01 shirts01 pants01 skirts01 hair01 shoes01 bodyparts05 eyebrows01 skins01 skins02 system_clothes_materials01'.split():
    PACKS[n] = f'asset_packs/{n}/{n}_cc0.zip'
for n in 'hair02 hair03 glasses02 pants02 pants03 shirts02 shirts03 shoes02'.split(): PACKS[n] = f'asset_packs/{n}/{n}_ccby.zip'
for n in 'bodyparts06 hats03 suits03 dress02 dress03'.split(): PACKS[n] = f'asset_packs/{n}/{n}_cc-by.zip'

# Scanned cloth from Poly Haven (CC0), for weave and creases.
CLOTH = ['denim_fabric', 'cotton_jersey', 'rough_linen', 'terry_cloth', 'velour_velvet', 'crepe_satin', 'poly_wool_herringbone', 'knitted_fleece', 'brown_leather', 'hessian_230']


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path): return path
    for i in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
                if not path: return r.read()
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with open(path + '.part', 'wb') as f:
                    while True:
                        b = r.read(1 << 20)
                        if not b: break
                        f.write(b)
                os.replace(path + '.part', path); return path
        except Exception as e:
            if i == 4: raise RuntimeError(f'{url}: {e}')
            time.sleep(2 + 3 * i)


def motion():
    tree = json.load(open(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1', f'{SRC}/rb.json')))['tree']
    jobs, found = [], set()
    for e in tree:
        p = e['path']; q = p.split('/')
        if e['type'] != 'blob' or q[0] != 'Assets': continue
        n = q[-1].replace('.max.fbx', '')
        if q[1] == 'Animations' and n in MOCAP: jobs.append((p, f'{SRC}/anim/{q[-1]}')); found.add(n)
        for g, a in BIND.items():
            if q[1] == 'Avatars' and q[-1] == a + '.fbx': jobs.append((p, f'{SRC}/anim/bind_{g}.fbx'))
    for n in set(MOCAP) - found: print('missing clip', n)
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda j: get(RB + urllib.parse.quote(j[0]), j[1]), jobs))
    for n, z, inner in ((1, 'universal_animation_librarystandard.zip', 'AnimationLibrary_Godot_Standard.glb'), (2, 'universal_animation_library_2standard.zip', 'UAL2_Standard.glb')):
        out = f'{SRC}/ual{n}.glb'
        if os.path.exists(out): continue
        zf = zipfile.ZipFile(get('https://opengameart.org/sites/default/files/' + z, f'{SRC}/{z}'))
        open(out, 'wb').write(zf.read(next(i for i in zf.namelist() if i.endswith('/' + inner))))


def human():
    root = f'{SRC}/mh'; os.makedirs(root, exist_ok=True)
    if not os.path.isdir(f'{root}/mpfb2'): subprocess.run(['git', 'clone', '-q', '--depth', '1', 'https://github.com/makehumancommunity/mpfb2', f'{root}/mpfb2'], check=True)
    def one(n):
        if os.path.isdir(f'{root}/{n}'): return
        z = get(f'{MH}/{PACKS[n]}', f'{root}/{n}.zip')
        zipfile.ZipFile(z).extractall(f'{root}/{n}.tmp'); os.replace(f'{root}/{n}.tmp', f'{root}/{n}'); os.remove(z); print('got', n, flush=True)
    with ThreadPoolExecutor(6) as ex: list(ex.map(one, PACKS))


def cloth():
    def one(a):
        d = f'{SRC}/cloth/{a}'
        if os.path.exists(f'{d}/nor.jpg'): return
        try:
            f = json.loads(get(f'https://api.polyhaven.com/files/{a}'))
            diff = next(k for k in f if k.lower() in ('diffuse', 'diff', 'col_1', 'col1', 'color'))
            get(f[diff]['1k']['jpg']['url'], f'{d}/diff.jpg')
            if 'arm' in f: get(f['arm']['1k']['jpg']['url'], f'{d}/arm.jpg')
            if 'Displacement' in f: get(f['Displacement']['1k']['jpg']['url'], f'{d}/disp.jpg')
            get(f['nor_gl']['1k']['jpg']['url'], f'{d}/nor.jpg')
        except Exception as e: print('cloth', a, e)
    with ThreadPoolExecutor(6) as ex: list(ex.map(one, CLOTH))


# Rocketbox heads (MIT) the cast's faces are reshaped from.
HEADS = [f'Male_Adult_{i:02}' for i in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 20)] + \
    [f'Female_Adult_{i:02}' for i in (1, 2, 3, 4, 5, 7, 8, 9, 11, 12, 13, 14, 15, 17)] + ['Female_Party_01', 'Female_Party_02', 'Female_Child_01', 'Male_Child_01', 'Male_Child_02',
    'Business_Male_01', 'Business_Male_02', 'Business_Male_03', 'Business_Male_04', 'Business_Male_05', 'Business_Male_06', 'Business_Male_07',
    'Business_Female_01', 'Business_Female_02', 'Business_Female_03', 'Business_Female_04', 'Medical_Male_01', 'Medical_Male_02', 'Medical_Male_03', 'Medical_Female_01',
    'Police_Male_06', 'Police_Male_07', 'Delivery_Male_01', 'Gardener_Male_01', 'Sports_Male_01', 'Sports_Male_02', 'Sports_Male_04', 'Sports_Female_01', 'Sports_Female_02']


def heads(*names):
    tree = json.load(open(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1', f'{SRC}/rb.json')))['tree']
    want = set(names or HEADS); jobs = []
    for e in tree:
        p = e['path']; q = p.split('/')
        if e['type'] != 'blob' or q[0] != 'Assets' or q[1] != 'Avatars' or q[3] not in want: continue
        f = q[-1]
        if f == q[3] + '_facial.fbx': jobs.append((p, f'{SRC}/rb/{q[3]}/{f}'))
        elif f.endswith('.tga') and 'wrinkle' not in f and ('_head_' in f or 'opacity_color' in f): jobs.append((p, f'{SRC}/rb/{q[3]}/{f}'))
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda j: get(RB + urllib.parse.quote(j[0]), j[1]), jobs))
    subprocess.run(['blender', '-b', '--python', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'donor.py'), '--', SRC], stdout=subprocess.DEVNULL, check=True)


def gnm(predict=True):
    """Google GNM v4 (Apache-2.0). The prediction models (3.5 GB) are only needed to refit portraits."""
    if not os.path.isdir(f'{SRC}/gnm'): subprocess.run(['git', 'clone', '-q', '--depth', '1', 'https://github.com/google/GNM', f'{SRC}/gnm'], check=True)
    hf = 'https://huggingface.co/google'; jobs = [(f'{hf}/gnm-v4/resolve/main/v4_0/{n}.npz', f'{SRC}/gnmdata/{n}.npz') for n in ('gnm_head', 'gnm_openxr_head')]
    if predict:
        for repo, n in (('glr-v4', 'glr_head_large'), ('glr-v4', 'glr_head_small'), ('gmr-v4', 'gmr_head')):
            jobs += [(f'{hf}/{repo}/resolve/main/v4_0/tflite/{n}/{f}', f'{SRC}/gnmdata/{n}/{f}') for f in ('metadata.json', 'model.tflite')]
    with ThreadPoolExecutor(4) as ex: list(ex.map(lambda j: get(*j), jobs))


def gnmshape(): gnm(False)


if __name__ == '__main__':
    for w in sys.argv[1:] or ['motion', 'human', 'cloth', 'heads', 'gnmshape']: globals()[w]()
    print('fetched')
