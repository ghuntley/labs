"""Fits the GNM head to portraits with GNM Head Prediction (google/GNM, Apache-2.0).

Runs in its own environment (see fetch.sh):
  PYTHONPATH=$MX_SRC/gnm python fitface.py out.npz front.jpg [side.jpg ...] [--fov 20] [--steps 800]
All images show one person and share one identity. The result holds that identity and, per image, the
expression, the posed vertices in camera space, the camera intrinsics and the dense landmarks."""
import argparse, dataclasses, os, time
import numpy as np
from PIL import Image

os.environ.setdefault('GNM_CACHE_DIR', os.path.join(os.environ.get('MX_SRC', '/tmp/src'), 'gnmcache'))
os.environ.setdefault('TF_CPP_MIN_LOG_LEVEL', '3')

from gnm.prediction import gnm_loader
from gnm.prediction.fitter import collection, first_order_fitter, forward, parameters
from gnm.prediction.fitter.losses import face_losses
from gnm.prediction.fitter.processors import box, gmr as gmr_proc, image_io, intrinsics, landmark_weights
from gnm.prediction.fitter.processors import landmarks as lm_proc, pipeline, pnp_initializer
from gnm.prediction.fitter.scenarios import collection_builder, presets, scenario
from gnm.prediction.models import catalog
from gnm.prediction.predictors import gmr, landmarks
from gnm.prediction.predictors.detectors import iterative_detector
from gnm.shape import gnm_jax, gnm_numpy


class Fitter:
    def __init__(self):
        v = dict(version=gnm_numpy.GNMMajorVersion.V4, variant=gnm_numpy.GNMVariant.HEAD)
        self.lm = landmarks.LandmarkModel.from_remote(**v, preset=catalog.LandmarkModelPreset.VIT_LARGE)
        self.gmr = gmr.GMRModel.from_remote(**v, preset=catalog.GMRModelPreset.VIT_LARGE, signature='inference_with_camera_to_image')
        self.gnm = gnm_loader.load_gnm_from_remote(gnm_numpy.GNM, **v)
        self.gj = gnm_jax.GNM.from_gnm(self.gnm)
        self.det = iterative_detector.IterativeDetector(model=self.lm)

    def fit(self, images, fov=20.0, steps=800, expr_prior=0.2, id_prior=1e-3):
        many = len(images) > 1
        sc = scenario.Scenario.SINGLE_PERSON_IMAGES if many else scenario.Scenario.SINGLE_PERSON_IMAGE
        b = collection_builder.CollectionBuilder.from_scenario(sc, gnm_np=self.gnm, image_processor=image_io.ImageProcessor.from_images(list(images)))
        fwd = lambda parameters, collection: forward.landmark_fitting_forward(gnm_jnp=self.gj, parameters=parameters, collection=collection)
        st = (presets.same_person_preset() if many else presets.single_image_preset())[0]
        st = dataclasses.replace(st, num_steps=steps, learning_rate=presets.warmup_cosine_schedule(steps),
                                 overrides={**st.overrides, 'expression_prior.weight': expr_prior, 'identity_prior.weight': id_prior})
        fitter = first_order_fitter.FirstOrderFitter(stages=(st,), forward_fn=fwd, losses=face_losses.build_face_loss(gnm_np=self.gnm))
        pre = pipeline.ProcessorPipeline(processors=(
            b.processors[0], box.IndependentImageBoxProcessor(detector=self.det), lm_proc.DenseLandmarksProcessor(model=self.lm, refinement_steps=1),
            *b.processors[1:], landmark_weights.OutOfFrameWeightsProcessor(), intrinsics.IntrinsicsFromImageSizeProcessor(fov_degrees=fov),
            gmr_proc.GMRProcessor(model=self.gmr, gnm_np=self.gnm), pnp_initializer.GNMPnPInitializer(gnm_np=self.gnm)))
        obs, par = pre.process(collection.Collection(), parameters.FittingParameters())
        init = np.asarray(par.gnm.identity.value).reshape(-1)
        obs, par = fitter.process(obs, par)
        out = fwd(par, obs)
        n = len(images)
        W2C, K = (np.asarray(a).reshape(-1, *a.shape[-2:]) for a in out.camera.get_opencv_matrices())
        W2C, K = np.broadcast_to(W2C, (n, 4, 4)), np.broadcast_to(K, (n, 3, 3))
        V = np.asarray(out.vertices).reshape(n, -1, 3)
        Vc = np.einsum('nij,nvj->nvi', W2C[:, :3, :3], V) + W2C[:, None, :3, 3]
        L = obs.landmarks; C = L.correspondences
        idx = np.asarray(C.indices); wts = np.asarray(C.weights) if C.weights is not None else np.ones(idx.shape, np.float32)
        if idx.ndim == 1: idx, wts = idx[:, None], np.ones((len(idx), 1), np.float32)
        g = par.gnm
        return dict(identity=np.asarray(g.identity.value).reshape(-1), init=init, expression=np.asarray(g.expression.value).reshape(n, -1),
                    rotations=np.asarray(g.rotations.value).reshape(n, -1, 3), cam=Vc.astype(np.float32), K=np.array(K),
                    bind=np.asarray(out.just_expression_vertices).reshape(n, -1, 3),
                    lm=np.asarray(L.points).reshape(n, -1, 2), lmw=np.asarray(L.weights).reshape(n, -1), lmm=np.asarray(L.mask).reshape(n, -1),
                    lmfit=np.asarray(out.landmarks_2d).reshape(n, -1, 2), lmi=idx, lmb=wts)


def load(p, size=None):
    im = Image.open(p).convert('RGB')
    if size and im.size != size: im = im.resize(size, Image.LANCZOS)
    return np.asarray(im)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('jobs', nargs='+', help='out.npz img [img ...] ; several jobs separated by --next')
    ap.add_argument('--fov', type=float, default=20.0); ap.add_argument('--steps', type=int, default=800)
    ap.add_argument('--expr', type=float, default=0.2); ap.add_argument('--prior', type=float, default=1e-3)
    a = ap.parse_args()
    jobs = []
    for j in a.jobs:
        if j.endswith('.npz'): jobs.append([j])
        else: jobs[-1].append(j)
    F = Fitter()
    for out, *imgs in jobs:
        t = time.time(); first = load(imgs[0]); ims = [first] + [load(p, first.shape[1::-1]) for p in imgs[1:]]
        try:
            r = F.fit(ims, a.fov, a.steps, a.expr, a.prior)
        except Exception as e:
            print('FAILED', out, repr(e), flush=True); import traceback; traceback.print_exc(); continue
        np.savez_compressed(out + '.part.npz', files=np.array([os.path.basename(p) for p in imgs]), **r); os.replace(out + '.part.npz', out)
        err = np.linalg.norm(r['lm'] - r['lmfit'], axis=-1)
        print(f"{out}: {time.time() - t:.0f}s err {np.round(np.median(err, 1), 2)} px, id rms {np.sqrt((r['identity'] ** 2).mean()):.2f}", flush=True)
