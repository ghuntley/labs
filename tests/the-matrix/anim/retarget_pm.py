"""Retargets Project Motion clips (21-joint T-pose BVH) onto the canonical rig.

  python3 retarget_pm.py [set ...]      -> $MX_SRC/lib/p_<id>.bin + index.json

Limb twist is calibrated per set from the way elbows and knees actually bend.
"""
import csv, glob, json, os, re, sys
from multiprocessing import Pool
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d
import retarget as R
from retarget import TRACKS, norm, slerp, T

PM = os.path.join(R.SRC, 'pm')
MAP = {'hips': 'Hips', 'spine': 'Spine', 'chest': 'Chest', 'upperChest': 'Chest', 'neck': 'Neck', 'head': 'Head'}
for s, w in (('L', 'Left'), ('R', 'Right')):
    for a, b in zip(('shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'toe'),
                    ('Shoulder', 'UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot', 'Toes')):
        MAP[a + s] = w + b
SRCNAME = {'solo': 'kyokushin', 'pads': 'kyokushin', 'pairs': 'kyokushin', 'push': 'decimo', '100style': '100style', 'parkour': 'hhtools',
           'throw': 'overarm', 'anim': 'ual', 'loong': 'openloong', 'work': 'robomocap'}
# sets whose hands carry real wrist motion
WRISTS = {'work', 'loong', 'anim'}
RIGID = {'100style', 'parkour', 'loong', 'work'}


def read(path, limit=None):
    txt = open(path).read(); head, mot = txt.split('MOTION')
    lines = mot.strip().splitlines()
    rows = [l for l in lines[2:] if l.strip()]
    n = len(rows[0].split())
    if len(rows[-1].split()) < n: rows = rows[:-1]
    dt = float(lines[1].split()[-1]); step = max(1, int(round(1 / 30 / dt)))
    rows = rows[::step][:limit]
    tmp = f'/tmp/pm-{os.getpid()}.bvh'
    open(tmp, 'w').write(f'{head}MOTION\nFrames: {len(rows)}\nFrame Time: {max(dt * step, 0.02)}\n' + '\n'.join(rows) + '\n')
    G, P, _ = R.read_bvh(tmp)
    return {b: G[MAP[b]] for b in TRACKS}, {b: P[MAP[b]] for b in TRACKS}, 1 / dt / step


def calibrate(files):
    smp = [read(f, 300) for f in files[::max(1, len(files) // 24)]]
    G = {b: np.concatenate([x[0][b] for x in smp]) for b in TRACKS}; P = {b: np.concatenate([x[1][b] for x in smp]) for b in TRACKS}
    C = {b: np.eye(3) for b in TRACKS}
    for s in 'LR':
        for kind in ('arm', 'leg'):
            u, l, e = (b + s for b in R.LIMBS[kind])
            ch = R.hinge_c(kind, s)
            du, dl = norm(P[l] - P[u]), norm(P[e] - P[l]); h = np.cross(du, dl); sel = np.linalg.norm(h, axis=1) > 0.5
            lu = norm(np.einsum('fji,fj->fi', G[u], du).mean(0)); ll = norm(np.einsum('fji,fj->fi', G[l], dl).mean(0))
            hu, hl = ch, ch
            if sel.sum() > 30:
                mu = np.einsum('fji,fj->fi', G[u][sel], h[sel]).mean(0); ml = np.einsum('fji,fj->fi', G[l][sel], h[sel]).mean(0)
                if np.linalg.norm(mu) > 0.5: hu = norm(mu)
                if np.linalg.norm(ml) > 0.5: hl = norm(ml)
            C[u] = R.frame(lu, hu) @ R.frame(R.cdir(u, l), ch).T
            C[l] = R.frame(ll, hl) @ R.frame(R.cdir(l, e), ch).T
        # hands: the mean wrist over the set is taken as neutral
        rel = R.mean_rot(T(G['foreArm' + s]) @ G['hand' + s])
        C['hand' + s] = rel.T @ C['foreArm' + s]
    return C


def one(job):
    path, C, meta = job
    try:
        st = os.path.basename(os.path.dirname(path)); name = 'p_' + os.path.basename(path)[:-4]
        G, P, fps = read(path)
        W = {b: G[b] @ C[b] for b in TRACKS}
        W['chest'] = slerp(W['spine'], W['upperChest'], 0.5)
        if st in RIGID:
            W['spine'] = slerp(W['hips'], W['upperChest'], 0.4); W['chest'] = slerp(W['hips'], W['upperChest'], 0.75)
            for s in 'LR': W['shoulder' + s] = W['upperChest'].copy()
        W['neck'] = slerp(W['upperChest'], W['head'], 0.5)
        for s in 'LR':
            if st not in WRISTS: W['hand' + s] = W['foreArm' + s].copy()
            W['toe' + s] = W['foot' + s].copy() if st != 'anim' else W['toe' + s]
        if st != 'anim':
            for b in TRACKS:
                q = Rot.from_matrix(W[b]).as_quat()
                for f in range(1, len(q)):
                    if q[f] @ q[f - 1] < 0: q[f] *= -1
                W[b] = Rot.from_quat(norm(gaussian_filter1d(q, 0.7, axis=0, mode='nearest'))).as_matrix()
        k = R.LEG / R.leg_len(P)
        n, info = R.emit(name, W, P, k, fps, 0.1, src=SRCNAME.get(st, 'pm'))
        info.update(meta)
        return n, info
    except Exception as e:
        print('FAILED', path, repr(e), flush=True)


if __name__ == '__main__':
    cat = {r['path']: r for r in csv.DictReader(open(os.path.join(PM, 'catalog.csv')))}
    idx_path = os.path.join(R.OUT, 'index.json')
    idx = json.load(open(idx_path)) if os.path.exists(idx_path) else {}
    jobs = []
    for st in sorted(os.listdir(PM)):
        if not os.path.isdir(os.path.join(PM, st)) or (len(sys.argv) > 1 and st not in sys.argv[1:]): continue
        files = sorted(glob.glob(f'{PM}/{st}/*.bvh'))
        if not files: continue
        C = calibrate(files)
        for f in files:
            r = cat.get(f'{st}/{os.path.basename(f)}', {}); meta = {'name': r.get('name', '')}
            if r.get('hit_seconds'): meta['hit'] = float(r['hit_seconds'])
            if r.get('partner'): meta['partner'] = 'p_' + r['partner']
            jobs.append((f, C, meta))
    with Pool(4) as p:
        for res in p.imap_unordered(one, jobs, 4):
            if res: idx[res[0]] = res[1]
    json.dump(idx, open(idx_path, 'w'), indent=0)
    print(len(jobs), 'retargeted')
