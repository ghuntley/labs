"""Sky bakes for Python tools, computed by the runtime's own model through tools/nature/sky.mjs.

  from nature import sky
  s = sky.bake(preset='earth', time=17.5)     # dict of light values plus s['env'], float32 [h, w, 3]
"""
import json, os, subprocess, tempfile
import numpy as np
from .common import KIT, kitpack


def bake(desc=None, width=256, with_sun=False, **kw):
    d = {**(desc or {}), **kw}
    with tempfile.TemporaryDirectory() as t:
        src = os.path.join(t, 'desc.json'); json.dump(d, open(src, 'w'))
        cmd = ['node', os.path.join(KIT, 'tools/nature/sky.mjs'), '--desc', src, '--out', t, '--width', str(width)] + (['--with-sun'] if with_sun else [])
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)
        s = json.load(open(os.path.join(t, 'sky.json')))
        _, A = kitpack.load(os.path.join(t, 'sky.bin'))
    a = np.asarray(A['rgbe']).reshape(s['env']['height'], s['env']['width'], 4).astype(np.float32)
    e = a[..., 3:4]
    s['env'] = np.where(e > 0, (a[..., :3] + 0.5) * np.exp2(e - 136), 0).astype(np.float32)
    return s
