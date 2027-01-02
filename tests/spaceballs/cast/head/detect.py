# Reads dense landmarks and a first guess of the head from portraits, with GNM Head Prediction (Apache-2.0).
#   GNM_CACHE_DIR=<cache>/gnmcache <gnm env>/bin/python detect.py portrait.jpg ...
# Writes <name>.npz beside each portrait in portraits/, or into <cache>/fit for others. solve.py fits the head to it.
import sys, os
import numpy as np
from PIL import Image
from gnm.prediction.models import catalog
from gnm.prediction.predictors import gmr, landmarks
from gnm.prediction.predictors.core import camera
from gnm.prediction.predictors.detectors import iterative_detector
from gnm.shape import gnm_numpy

FOCAL = 3.0   # focal length over image width: a long portrait lens
V4, HEAD = gnm_numpy.GNMMajorVersion.V4, gnm_numpy.GNMVariant.HEAD
OUT = os.path.join(os.environ.get('CAST_CACHE', '/tmp/c'), 'fit'); os.makedirs(OUT, exist_ok=True)
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'portraits')
name = lambda p: os.path.splitext(os.path.basename(p))[0]
dest = lambda p: f"{HERE if os.path.dirname(os.path.abspath(p)) == HERE else OUT}/{name(p)}.npz"
todo = [p for p in sys.argv[1:] if not os.path.exists(dest(p))]
if not todo: sys.exit()
lm = landmarks.LandmarkModel.from_remote(version=V4, variant=HEAD, preset=catalog.LandmarkModelPreset.VIT_LARGE)
gm = gmr.GMRModel.from_remote(version=V4, variant=HEAD, preset=catalog.GMRModelPreset.VIT_LARGE, signature='inference_with_camera_to_image')
det = iterative_detector.IterativeDetector(model=lm)
idx = np.asarray(lm.decoder.metadata.landmark_indices)
for p in todo:
    im = np.asarray(Image.open(p).convert('RGB')); h, w = im.shape[:2]
    boxes = det.predict_from_image(im)
    roi = lm.roi_from_box(boxes[0]) if len(boxes) else lm.full_image_roi((w, h))
    r = lm.predict_from_image(im, roi=roi, refinement_steps=2)
    pts = np.asarray(r.image_coordinates[0]); sig = np.asarray(r.image_sigmas[0]).reshape(len(pts), -1).mean(1)
    K = np.array([[[FOCAL * w, 0, w / 2], [0, FOCAL * w, h / 2], [0, 0, 1]]], np.float32)
    g = gm.roi_from_points(pts[:663])
    q = gm.predict_from_rois([im], [g], camera_to_image=camera.PinholeIntrinsics(camera_to_image=K).crop([g]))
    np.savez(dest(p), pts=pts, sig=sig, idx=idx, K=K[0], ident=q.identity[0], expr=q.expression[0], rot=q.rotations[0])
    print(name(p), 'sigma', np.median(sig[:663]).round(2), flush=True)
