"""Fits the GNM head to the generated portraits with GNM Head Prediction (google/GNM, Apache-2.0).

Runs in its own environment (see `sh fetch.sh fit`), needs about 10 GB of memory:
  PYTHONPATH=/tmp/src/gnm /tmp/src/fitenv/bin/python fitface.py [name ...]
Writes portraits/<name>.npz: identity, expression, pose, camera and dense landmarks. Fits are kept in the
repository, so rebuilding the cast does not need this step."""
import argparse, dataclasses, glob, os, time
import numpy as np
from PIL import Image

os.environ.setdefault('GNM_CACHE_DIR', os.path.join(os.environ.get('CAST_SRC', '/tmp/src'), 'gnmcache'))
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
        fitter = first_order_fitter.FirstOrderFitter(stages=(st,), forward_fn=fwd, losses=face_losses.build_face_loss(gnm_np=self.gnm), verbose=False)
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


def compact(r):
    """Drop the posed vertices; lib/portrait.py rebuilds them from the pose."""
    from scipy.spatial.transform import Rotation as Rot
    z = np.load(os.path.join(os.environ.get('CAST_SRC', '/tmp/src'), 'gnmdata/gnm_head.npz'))
    J = z['template_joint_positions'] + np.tensordot(r['identity'], z['joint_identity_basis'], 1)
    W = z['skinning_weights'].T; par = z['joint_parent_indices']; T = []
    for i in range(len(r['cam'])):
        G = []
        for j, L in enumerate(Rot.from_rotvec(r['rotations'][i]).as_matrix()):
            M = np.eye(4); M[:3, :3] = L; M[:3, 3] = J[j] - L @ J[j]; G.append(M if par[j] < 0 else G[par[j]] @ M)
        G = np.array(G); P = np.einsum('vj,jik,vk->vi', W, G[:, :3, :3], r['bind'][i]) + W @ G[:, :3, 3]
        T.append((r['cam'][i] - P).mean(0))
    return dict(files=r['files'], identity=r['identity'].astype(np.float32), expression=r['expression'].astype(np.float32), rotations=r['rotations'].astype(np.float32),
                shift=np.array(T, np.float32), K=r['K'].astype(np.float32), lm=r['lm'].astype(np.float32), lmfit=r['lmfit'].astype(np.float32),
                lmm=r['lmm'].astype(bool), lmi=r['lmi'][:, 0].astype(np.int32))


if __name__ == '__main__':
    D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'portraits')
    ap = argparse.ArgumentParser()
    ap.add_argument('names', nargs='*')
    ap.add_argument('--fov', type=float, default=20.0); ap.add_argument('--steps', type=int, default=500)
    ap.add_argument('--expr', type=float, default=0.2); ap.add_argument('--prior', type=float, default=1e-3)
    a = ap.parse_args()
    names = a.names or [os.path.basename(p)[:-4] for p in sorted(glob.glob(D + '/*.jpg')) if '_' not in os.path.basename(p)]
    names = [n for n in names if a.names or not os.path.exists(f'{D}/{n}.npz')]
    if not names: raise SystemExit
    F = Fitter()
    for n in names:
        imgs = [f'{D}/{n}.jpg'] + sorted(glob.glob(f'{D}/{n}_*.jpg')); out = f'{D}/{n}.npz'
        t = time.time(); first = load(imgs[0]); ims = [first] + [load(p, first.shape[1::-1]) for p in imgs[1:]]
        try:
            r = F.fit(ims, a.fov, a.steps, a.expr, a.prior)
        except Exception as e:
            print('FAILED', out, repr(e), flush=True); import traceback; traceback.print_exc(); continue
        r['files'] = np.array([os.path.basename(p) for p in imgs])
        np.savez_compressed(out + '.part.npz', **compact(r)); os.replace(out + '.part.npz', out)
        err = np.linalg.norm(r['lm'] - r['lmfit'], axis=-1)
        print(f"{n}: {time.time() - t:.0f}s err {np.round(np.median(err, 1), 2)} px", flush=True)
