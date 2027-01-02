"""Fits a GNM head to each generated portrait with GNM Prediction (Apache-2.0).
  python fit.py [names...]        writes $BS_WORK/cast/fit/<name>.npz
Only portraits of invented adults are ever fitted; build.py refuses a portrait for a minor."""
import os, sys, glob
from common import WORK, FACES
import numpy as np


def main(names):
    from gnm.prediction import gnm_loader
    from gnm.prediction.fitter import collection, first_order_fitter, forward, parameters, sample_data_loader
    from gnm.prediction.fitter.losses import face_losses
    from gnm.prediction.fitter.processors import box, gmr as gmr_p, intrinsics, landmark_weights, landmarks as lm_p, pipeline, pnp_initializer
    from gnm.prediction.fitter.scenarios import collection_builder, presets, scenario
    from gnm.prediction.models import catalog
    from gnm.prediction.predictors import gmr, landmarks
    from gnm.prediction.predictors.detectors import iterative_detector
    from gnm.shape import gnm_jax, gnm_numpy
    kw = dict(version=gnm_numpy.GNMMajorVersion.V4, variant=gnm_numpy.GNMVariant.HEAD)
    lm = landmarks.LandmarkModel.from_remote(**kw, preset=catalog.LandmarkModelPreset.VIT_LARGE)
    gm = gmr.GMRModel.from_remote(**kw, preset=catalog.GMRModelPreset.VIT_LARGE, signature='inference_with_camera_to_image')
    G = gnm_loader.load_gnm_from_remote(gnm_numpy.GNM, **kw); GJ = gnm_jax.GNM.from_gnm(G)
    det = iterative_detector.IterativeDetector(model=lm)
    fwd = lambda parameters, collection: forward.landmark_fitting_forward(gnm_jnp=GJ, parameters=parameters, collection=collection)
    fitter = first_order_fitter.FirstOrderFitter(stages=presets.single_image_preset(), forward_fn=fwd, losses=face_losses.build_face_loss(gnm_np=G), verbose=False)
    os.makedirs(f'{WORK}/fit', exist_ok=True)
    for n in names:
        s = sample_data_loader.load_sample(f'{FACES}/{n}.jpg')
        b = collection_builder.CollectionBuilder.from_scenario(scenario.Scenario.SINGLE_PERSON_IMAGE, gnm_np=G, image_processor=s.image_processor)
        pipe = pipeline.ProcessorPipeline(processors=(b.processors[0], box.IndependentImageBoxProcessor(detector=det), lm_p.DenseLandmarksProcessor(model=lm, refinement_steps=0),
                                                      *b.processors[1:], landmark_weights.OutOfFrameWeightsProcessor(), intrinsics.IntrinsicsFromImageSizeProcessor(),
                                                      gmr_p.GMRProcessor(model=gm, gnm_np=G), pnp_initializer.GNMPnPInitializer(gnm_np=G), fitter))
        obs, P = pipe.process(collection.Collection(), parameters.FittingParameters())
        o = fwd(P, obs)
        f = lambda a, *sh: np.asarray(a, np.float32).reshape(*sh)
        V = f(o.vertices, -1, 3); uv = f(o.camera.project(o.vertices), -1, 2)
        L2, Lf = f(obs.landmarks.points, -1, 2), f(o.landmarks_2d, -1, 2)
        np.savez(f'{WORK}/fit/{n}.npz', ident=f(P.gnm.identity.value, -1), expr=f(P.gnm.expression.value, -1), V=V, px=uv,
                 E=f(o.just_expression_vertices, -1, 3), L=L2, Lf=Lf, L3=f(o.landmarks_3d, -1, 3), w=f(obs.landmarks.weights, -1),
                 cam=f(o.camera.position.value, 3), size=np.array(s.images.shape[:2]))
        print(n, 'mean error px', float(np.linalg.norm(L2 - Lf, axis=1)[:663].mean()), flush=True)


if __name__ == '__main__':
    names = sys.argv[1:] or [os.path.basename(p)[:-4] for p in sorted(glob.glob(f'{FACES}/*.jpg'))]
    main([n for n in names if sys.argv[1:] or not os.path.exists(f'{WORK}/fit/{n}.npz')])
