"""Downloads the sources the cast is built from into SRC (default /tmp/bl/src).
python fetch.py [SRC] [pack ...]
Needs numba in the Python environment and `npm i --prefix /tmp/pw meshoptimizer`."""
import os, sys, subprocess, zipfile, urllib.request
from concurrent.futures import ThreadPoolExecutor

args = sys.argv[1:]
SRC = args.pop(0) if args and '/' in args[0] else os.environ.get('CAST_SRC', '/tmp/bl/src')
PACKS = """makehuman_system_assets_cc0 skins01_cc0 skins02_cc0 bodyparts05_cc0 bodyparts06_cc-by hair01_cc0 hair02_ccby hair03_ccby
pants01_cc0 pants02_ccby pants03_ccby shirts01_cc0 shirts02_ccby shirts03_ccby shoes01_cc0 shoes02_ccby shoes03_ccby
suits01_cc0 suits03_cc-by dress01_cc0 dress02_cc-by skirts01_cc0 skirts02_cc-by hats01_cc0 hats03_cc-by""".split()


def get(url, path):
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for i in range(4):
        try:
            urllib.request.urlretrieve(url, path + '.part'); os.replace(path + '.part', path); return
        except Exception:
            if i == 3: raise


def pack(full):
    name = full.rsplit('_', 1)[0]; d = f'{SRC}/{name}'
    if os.path.exists(d + '/.ok'): return
    z = f'{SRC}/zips/{name}.zip'
    try: get(f'https://files.makehumancommunity.org/asset_packs/{name}/{full}.zip', z)
    except Exception: get(f'https://files1.makehumancommunity.org/asset_packs/{name}/{full}.zip', z)
    zipfile.ZipFile(z).extractall(d); open(d + '/.ok', 'w').close(); os.remove(z)
    print('got', name, flush=True)


if __name__ == '__main__':
    if not os.path.isdir(f'{SRC}/mpfb2'):
        subprocess.run(['git', 'clone', '-q', '--depth', '1', 'https://github.com/makehumancommunity/mpfb2', f'{SRC}/mpfb2'], check=True)
    for n in ('gnm_head', 'gnm_openxr_head', 'gnm_body'):
        get(f'https://huggingface.co/google/gnm-v4/resolve/main/v4_0/{n}.npz', f'{SRC}/gnmdata/{n}.npz')
    for f in ('semantic_sampler/identity_decoder_model.npz', 'semantic_sampler/expression_decoder_model.npz', 'landmarks/head_sparse_68.txt'):
        get(f'https://raw.githubusercontent.com/google/GNM/main/gnm/shape/data/{f}', f'{SRC}/gnm/gnm/shape/data/{f}')
    get('https://raw.githubusercontent.com/akshat333-debug/TrueGaze/HEAD/assets/skin_transfer.npz', f'{SRC}/truegaze/assets/skin_transfer.npz')
    with ThreadPoolExecutor(6) as ex: list(ex.map(pack, [p for p in PACKS if not args or p.rsplit('_', 1)[0] in args]))
