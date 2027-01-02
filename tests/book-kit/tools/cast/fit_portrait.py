"""Reads dense face landmarks and a first shape guess from portraits of invented adults with GNM Head Prediction (Apache-2.0).

Runs in the environment made by tools/cast/setup_fit.sh:
    /tmp/kit/gnmenv/bin/python tools/cast/fit_portrait.py out_dir a.jpg [b.jpg ...]
Writes <name>.npz with landmarks (lm, lmw, lmi) and the regressed identity and expression. py/cast/portrait.py fits the head.
"""
import gc, os, sys, time
os.environ.setdefault('GNM_CACHE_DIR', os.path.join(os.environ.get('KIT_HOME', '/tmp/kit'), 'gnmcache'))
import numpy as np
from PIL import Image
from gnm.prediction.models import catalog
from gnm.prediction.predictors import gmr, landmarks
from gnm.prediction.predictors.core import camera
from gnm.prediction.predictors.detectors import iterative_detector
from gnm.shape import gnm_numpy

V4, HEAD = gnm_numpy.GNMMajorVersion.V4, gnm_numpy.GNMVariant.HEAD


def load(p): return np.asarray(Image.open(p).convert('RGB'))


def main(out, files, focal=3.0):
    os.makedirs(out, exist_ok=True)
    jobs = [(os.path.splitext(os.path.basename(p))[0], p) for p in files]
    jobs = [j for j in jobs if not os.path.exists(f'{out}/{j[0]}.npz')]
    if not jobs: return
    # one model in memory at a time
    M = landmarks.LandmarkModel.from_remote(version=V4, variant=HEAD, preset=catalog.LandmarkModelPreset(os.environ.get('GLR', 'vit_large')))
    det = iterative_detector.IterativeDetector(model=M); idx = np.asarray(M.decoder.metadata.landmark_indices, np.int32); res = {}
    for name, path in jobs:
        t = time.time(); img = load(path); box = det.predict_from_image(img)
        if not box: print(f'{name}: no face found', flush=True); continue
        p = M.predict_from_rois([img], [M.roi_from_box(box[0])])
        lm = np.asarray(p.image_coordinates)[0].astype(np.float32); sg = p.image_sigmas
        wt = np.ones(len(lm), np.float32) if sg is None else (0.5 / (np.maximum(np.asarray(sg)[0], 1e-3) ** 2).mean(-1)).astype(np.float32)
        res[name] = (path, dict(lm=lm, lmw=wt, lmi=idx, size=np.array([img.shape[1], img.shape[0]])))
        print(f'{name}: landmarks {time.time() - t:.0f}s', flush=True)
    del M, det; gc.collect()
    G = gmr.GMRModel.from_remote(version=V4, variant=HEAD, preset=catalog.GMRModelPreset.VIT_LARGE, signature='inference_with_camera_to_image')
    for name, (path, r) in res.items():
        t = time.time(); img = load(path); w, h = r['size']
        roi = G.roi_from_points(r['lm'], weights=r['lmw'])
        f = focal * max(w, h); K = np.array([[[f, 0, w / 2], [0, f, h / 2], [0, 0, 1]]], np.float32)
        g = G.predict_from_rois([img], [roi], camera_to_image=camera.PinholeIntrinsics(camera_to_image=K).crop([roi]))
        np.savez(f'{out}/{name}.npz', **r, identity=np.asarray(g.identity)[0], expression=np.asarray(g.expression)[0])
        print(f'{name}: shape {time.time() - t:.0f}s', flush=True)


if __name__ == '__main__': main(sys.argv[1], sys.argv[2:])
