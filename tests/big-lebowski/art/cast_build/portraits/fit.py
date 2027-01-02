"""Fits the GNM head to the generated portraits in portraits/ and stores the result beside each one.

Runs in its own environment (google/GNM with the `predict` extra, see README.md here):
    /tmp/bl/gnmenv/bin/python portraits/fit.py [name ...]
Writes portraits/<name>.npz: identity and expression coefficients, the posed vertices in camera space,
the camera intrinsics and the dense landmarks.
"""
import os, sys, glob, dataclasses
import numpy as np

os.environ.setdefault('GNM_CACHE_DIR', '/tmp/bl/gnmcache')
from gnm.prediction import gnm_loader
from gnm.prediction.fitter import collection as collection_module, first_order_fitter, forward, parameters as P, sample_data_loader
from gnm.prediction.fitter.losses import face_losses
from gnm.prediction.fitter.processors import box, gmr as gmr_p, intrinsics, landmark_weights, landmarks as lm_p, pipeline, pnp_initializer
from gnm.prediction.fitter.scenarios import collection_builder, presets, scenario
from gnm.prediction.models import catalog
from gnm.prediction.predictors import gmr, landmarks
from gnm.prediction.predictors.detectors import iterative_detector
from gnm.shape import gnm_jax, gnm_numpy

HERE = os.path.dirname(os.path.abspath(__file__))
V4 = dict(version=gnm_numpy.GNMMajorVersion.V4, variant=gnm_numpy.GNMVariant.HEAD)
FOV = 24.0  # the portraits are shot like an 85 mm lens
STEPS = 1000


def main(names):
    glr = landmarks.LandmarkModel.from_remote(preset=catalog.LandmarkModelPreset.VIT_LARGE, **V4)
    reg = gmr.GMRModel.from_remote(preset=catalog.GMRModelPreset.VIT_LARGE, signature='inference_with_camera_to_image', **V4)
    g = gnm_loader.load_gnm_from_remote(gnm_numpy.GNM, **V4); gj = gnm_jax.GNM.from_gnm(g)
    fwd = lambda parameters, collection: forward.landmark_fitting_forward(gnm_jnp=gj, parameters=parameters, collection=collection)
    # portraits are neutral: let identity carry the shape
    stages = tuple(dataclasses.replace(s, num_steps=STEPS, learning_rate=presets.warmup_cosine_schedule(STEPS)) for s in presets.single_image_preset())
    fitter = first_order_fitter.FirstOrderFitter(stages=stages, forward_fn=fwd, verbose=False,
                                                 losses=face_losses.build_face_loss(gnm_np=g, overrides={'expression_prior': 0.25}))
    det = iterative_detector.IterativeDetector(model=glr)
    for n in names:
        s = sample_data_loader.load_sample(os.path.join(HERE, n + '.jpg'))
        b = collection_builder.CollectionBuilder.from_scenario(scenario.Scenario.SINGLE_PERSON_IMAGE, gnm_np=g, image_processor=s.image_processor)
        pipe = pipeline.ProcessorPipeline(processors=(b.processors[0], box.IndependentImageBoxProcessor(detector=det),
                                                      lm_p.DenseLandmarksProcessor(model=glr, refinement_steps=0), *b.processors[1:],
                                                      landmark_weights.OutOfFrameWeightsProcessor(), intrinsics.IntrinsicsFromImageSizeProcessor(fov_degrees=FOV),
                                                      gmr_p.GMRProcessor(model=reg, gnm_np=g), pnp_initializer.GNMPnPInitializer(gnm_np=g), fitter))
        obs, par = pipe.process(collection_module.Collection(), P.FittingParameters())
        o = fwd(par, obs); one = lambda a: np.asarray(a)[0, 0, 0]
        W = np.asarray(o.camera.world_to_camera_matrix).reshape(-1, 4, 4)[0]; K = np.asarray(o.camera.intrinsic_matrix).reshape(-1, 3, 3)[0]
        cam = one(o.vertices) @ W[:3, :3].T + W[:3, 3]
        L = obs.landmarks; C = L.correspondences
        obs2, fit2 = one(L.points), one(o.landmarks_2d)
        err = np.linalg.norm(obs2 - fit2, axis=1)
        idx = np.asarray(C.indices); wts = np.ones(idx.shape, np.float32) if C.weights is None else np.asarray(C.weights)
        if idx.ndim == 1: idx, wts = idx[:, None], wts[:, None]
        np.savez_compressed(os.path.join(HERE, n + '.npz'), ident=np.asarray(par.gnm.identity.value).ravel().astype(np.float32),
                            expr=np.asarray(par.gnm.expression.value).ravel().astype(np.float32), cam=cam.astype(np.float32), K=K.astype(np.float32),
                            lm=obs2.astype(np.float32), lmw=one(L.weights).astype(np.float32), lmi=idx.astype(np.int32), lmb=wts.astype(np.float32),
                            size=np.array(s.images.shape[:2]))
        print(n, 'reprojection px: median %.1f p95 %.1f' % tuple(np.percentile(err, [50, 95])), flush=True)


if __name__ == '__main__':
    main(sys.argv[1:] or sorted(os.path.basename(f)[:-4] for f in glob.glob(HERE + '/*.jpg')))
