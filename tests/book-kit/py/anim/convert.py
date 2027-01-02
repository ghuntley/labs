"""Converts humanoid motion files into a kit anim pack.

  python convert.py out.bin file.bvh [more.glb other.fbx ...] [--clips 'Walk*,Run'] [--loop] [--root] [--name x] [--src id]
"""
import os, sys, re, glob, fnmatch, argparse, subprocess, tempfile
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
import edit as E, retarget as rt, sources, codec

HERE = os.path.dirname(os.path.abspath(__file__))


def takes(f):
    stem = os.path.basename(f).split('.')[0]
    if f.lower().endswith('.bvh'): yield stem, sources.read_bvh(f)
    elif f.lower().endswith(('.glb', '.gltf')):
        g = sources.Gltf(f)
        for n in g.anims: yield n, g.take(n)
    elif f.lower().endswith(('.fbx', '.blend')):
        d = tempfile.mkdtemp()
        subprocess.run(['blender', '-b', '--python', f'{HERE}/dump_fbx.py', '--', d, '--max', '120', os.path.abspath(f)], check=True, stdout=subprocess.DEVNULL)
        for p in glob.glob(d + '/*.npz'): yield stem, sources.read_npz(p)
    else: yield stem, sources.read_npz(f)


def snake(n): return re.sub(r'[^a-z0-9]+', '_', re.sub(r'(?<=[a-z])(?=[A-Z])', '_', n).lower()).strip('_')


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('files', nargs='+')
    ap.add_argument('--clips'); ap.add_argument('--loop', action='store_true'); ap.add_argument('--root', action='store_true')
    ap.add_argument('--name'); ap.add_argument('--src', default='user'); ap.add_argument('--cat', default='custom')
    a = ap.parse_args(); out = {}
    for f in a.files:
        for n, t in takes(f):
            if a.clips and not any(fnmatch.fnmatch(n, p) for p in a.clips.split(',')): continue
            m = rt.retarget(t); m.meta.update(src=a.src, cat=a.cat)
            travel = np.linalg.norm((m.root[-1] - m.root[0])[[0, 2]])
            loop = a.loop or bool(re.search(r'loop|idle|walk|run|jog', n, re.I))
            if loop and travel > 0.4:
                m = E.cycle(m, 0.0, find=dict(lo=0.5, hi=min(1.9, m.dur - 0.3), start=0.1) if m.dur > 2.2 else None); m.meta['cat'] = 'loco'
            elif loop and re.search(r'walk|run|jog|sprint', n, re.I) and E.measure_speed(m) > 0.4:
                m = E.cycle(m, 0.0); m.meta['cat'] = 'loco'
            else:
                E.place(m, 'mean' if loop else 'start')
                if loop: E.close_loop(m, 0.4)
                elif a.root or travel > 0.3: E.extract_root(m)
                E.lock_feet(m)
            key = a.name or snake(n); out[key] = E.finish(m)
            print(f'{key}: {m.dur:.2f}s' + (' loop' if m.loop else ''))
    codec.write(a.out, out); print(f'{len(out)} clips -> {a.out}')


if __name__ == '__main__': main()
