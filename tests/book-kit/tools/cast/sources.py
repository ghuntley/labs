"""Fetches the source models the cast builder needs into $CAST_SRC (default /tmp/kit/src/cast).

    python3 tools/cast/sources.py
"""
import hashlib, os, shutil, sys, tarfile, urllib.request
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('CAST_SRC', os.path.join(os.environ.get('KIT_HOME', '/tmp/kit'), 'src', 'cast'))
GNM_REV = 'aa3c1150a8b0ab75304cd8784a840accb5a47f0c'
MPFB_REV = '9c4e3d58dda3e4b300818143049d997345bae2f9'
HF = 'https://huggingface.co/google/gnm-v4/resolve/main/v4_0/'
RAW = f'https://raw.githubusercontent.com/google/GNM/{GNM_REV}/gnm/shape/data/'
FILES = {
    'gnmdata/gnm_body.npz': (HF + 'gnm_body.npz', '262c7a3ff1a3b28926b3b251324a58c465eace7a8d1950c9da28f41db3556353'),
    'gnmdata/gnm_head.npz': (HF + 'gnm_head.npz', '89bfb586614cf9baf7afbbe552877d6e96ea9d1877117fb8d01ebca0b0a2fc44'),
    'gnmdata/gnm_openxr_head.npz': (HF + 'gnm_openxr_head.npz', '92b12b276fa9612c529ff58ff68847691ba31ec3551f498f8f7e32a5dc544229'),
    'gnmdata/identity_decoder_model.npz': (RAW + 'semantic_sampler/identity_decoder_model.npz', None),
    'gnmdata/expression_decoder_model.npz': (RAW + 'semantic_sampler/expression_decoder_model.npz', None),
    'gnmdata/head_sparse_68.txt': (RAW + 'landmarks/head_sparse_68.txt', None),
}


def get(url, out):
    os.makedirs(os.path.dirname(out), exist_ok=True)
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'book-kit-cast'}), timeout=300) as r, open(out + '.tmp', 'wb') as f:
                shutil.copyfileobj(r, f)
            os.replace(out + '.tmp', out); return
        except Exception:
            if i == 3: raise


def one(item):
    rel, (url, sha) = item; out = os.path.join(SRC, rel)
    if os.path.exists(out): return
    get(url, out)
    if sha and hashlib.sha256(open(out, 'rb').read()).hexdigest() != sha:
        os.remove(out); sys.exit(f'{rel}: checksum mismatch')
    print('fetched', rel)


def mpfb():
    d = os.path.join(SRC, 'mpfb2')
    if os.path.exists(os.path.join(d, 'src/mpfb/data/3dobjs/base.obj')): return
    tgz = os.path.join(SRC, 'mpfb2.tgz'); get(f'https://codeload.github.com/makehumancommunity/mpfb2/tar.gz/{MPFB_REV}', tgz)
    keep = ('src/mpfb/data/3dobjs/', 'src/mpfb/data/mesh_metadata/', 'src/mpfb/data/targets/', 'src/mpfb/data/rigs/standard/weights.game_engine.json', 'LICENSE')
    with tarfile.open(tgz) as t:
        for m in t:
            rel = m.name.split('/', 1)[-1]
            if m.isfile() and rel.startswith(keep) and '/_images/' not in rel:
                m.name = rel; t.extract(m, d, filter='data')
    os.remove(tgz); print('fetched mpfb2 data')


if __name__ == '__main__':
    with ThreadPoolExecutor(6) as ex:
        fs = [ex.submit(mpfb)] + [ex.submit(one, i) for i in FILES.items()]
        for f in fs: f.result()
    print('sources ready in', SRC)
