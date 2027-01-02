"""Fits a GNM head to each portrait in $DF_SRC/faces with GNM Head Prediction (Apache-2.0).
Writes $DF_WORK/fit/<name>.npz: identity, expression, the posed vertices in camera space and in pixels,
and the dense landmarks seen and fitted.
  python fit.py [names...]        STEPS=800 BATCH=4"""
import os, sys, glob, dataclasses, time
SRC = os.environ.get('DF_SRC', '/tmp/df/src'); WORK = os.environ.get('DF_WORK', '/tmp/df/work')
os.environ.setdefault('GNM_CACHE_DIR', f'{SRC}/gnmcache')
import numpy as np
from PIL import Image


def main(names):
    from gnm.prediction import gnm_loader
    from gnm.prediction.fitter import collection, first_order_fitter, forward, parameters
    from gnm.prediction.fitter.losses import face_losses
    from gnm.prediction.fitter.processors import box, gmr as gmrp, intrinsics, landmark_weights, landmarks as lmp, pipeline, pnp_initializer, image_io
    from gnm.prediction.fitter.scenarios import collection_builder, presets, scenario
    from gnm.prediction.models import catalog
    from gnm.prediction.predictors import gmr, landmarks
    from gnm.prediction.predictors.backends import tflite
    from gnm.prediction.predictors.detectors import iterative_detector
    from gnm.shape import gnm_jax, gnm_numpy
    V4, HEAD = gnm_numpy.GNMMajorVersion.V4, gnm_numpy.GNMVariant.HEAD
    opt = tflite.TFLiteOptions(num_threads=os.cpu_count())
    small = landmarks.LandmarkModel.from_remote(version=V4, variant=HEAD, preset=catalog.LandmarkModelPreset.EDGE_XXS, backend_options=opt)
    lm = landmarks.LandmarkModel.from_remote(version=V4, variant=HEAD, preset=catalog.LandmarkModelPreset.VIT_LARGE, backend_options=opt)
    gm = gmr.GMRModel.from_remote(version=V4, variant=HEAD, preset=catalog.GMRModelPreset.VIT_LARGE, signature='inference_with_camera_to_image', backend_options=opt)
    G = gnm_loader.load_gnm_from_remote(gnm_numpy.GNM, version=V4, variant=HEAD); GJ = gnm_jax.GNM.from_gnm(G)
    det = iterative_detector.IterativeDetector(model=small)
    steps = int(os.environ.get('STEPS', 800)); B = int(os.environ.get('BATCH', 4))
    fwd = lambda p, c: forward.landmark_fitting_forward(gnm_jnp=GJ, parameters=p, collection=c)
    st = dataclasses.replace(presets.single_image_preset()[0], num_steps=steps, learning_rate=presets.warmup_cosine_schedule(steps))
    fitter = first_order_fitter.FirstOrderFitter(stages=(st,), forward_fn=fwd, losses=face_losses.build_face_loss(gnm_np=G), verbose=False)
    os.makedirs(f'{WORK}/fit', exist_ok=True)
    for i in range(0, len(names), B):
        t0 = time.time(); grp = names[i:i + B]
        imgs = [np.asarray(Image.open(f'{SRC}/faces/{n}.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)) for n in grp]
        b = collection_builder.CollectionBuilder.from_scenario(scenario.Scenario.INDEPENDENT_IMAGES, gnm_np=G, image_processor=image_io.ImageProcessor.from_independent_images(imgs))
        pipe = pipeline.ProcessorPipeline(processors=(b.processors[0], box.IndependentImageBoxProcessor(detector=det), lmp.DenseLandmarksProcessor(model=lm, refinement_steps=0),
            *b.processors[1:], landmark_weights.OutOfFrameWeightsProcessor(), intrinsics.IntrinsicsFromImageSizeProcessor(focal_scale=float(os.environ.get('FOCAL', 3.0))), gmrp.GMRProcessor(model=gm, gnm_np=G),
            pnp_initializer.GNMPnPInitializer(gnm_np=G), fitter))
        obs, P = pipe.process(collection.Collection(), parameters.FittingParameters())
        o = fwd(P, obs)
        W2C, K = [np.asarray(a) for a in o.camera.get_opencv_matrices()]
        v2 = np.asarray(o.camera.project(o.vertices))
        d = {k: np.asarray(v) for k, v in P.gnm.as_dict().items()}
        C = obs.landmarks.correspondences
        ci = np.asarray(C.indices); cw = np.asarray(C.weights) if C.weights is not None else np.ones_like(ci, float)
        for j, n in enumerate(grp):
            pick = lambda a: np.asarray(a)[j if np.shape(a)[0] == len(grp) else 0].reshape(np.shape(a)[3:])
            V = pick(o.vertices); M = pick(W2C)
            Vc = V @ M[:3, :3].T + M[:3, 3]
            seen, fit2 = pick(obs.landmarks.points), pick(o.landmarks_2d)
            np.savez(f'{WORK}/fit/{n}.npz', ident=pick(d['identity']), expr=pick(d['expression']), rot=pick(d['rotations']), Vc=Vc.astype(np.float32), v2=pick(v2).astype(np.float32),
                     Ve=pick(o.just_expression_vertices).astype(np.float32), seen=seen, fit2=fit2, lw=pick(obs.landmarks.weights), ci=ci, cw=cw, K=pick(K))
            print(n, 'err %.2f px' % np.linalg.norm(seen - fit2, axis=1).mean(), 'id rms %.2f' % np.sqrt((pick(d['identity']) ** 2).mean()), flush=True)
        print('batch %.0fs' % (time.time() - t0), flush=True)


if __name__ == '__main__':
    names = sys.argv[1:] or sorted(os.path.basename(f)[:-4] for f in glob.glob(f'{SRC}/faces/*.jpg'))
    names = [n for n in names if os.environ.get('FRESH') or not os.path.exists(f'{WORK}/fit/{n}.npz')]
    if names: main(names)
