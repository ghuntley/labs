"""Fits one GNM head to the portraits of a person (front and two three-quarter views).
python fit.py id [id...]   reads portraits/<id>/*.jpg, writes portraits/<id>/fit.npz"""
import os, sys, glob, time, dataclasses
import numpy as np
from PIL import Image

SRC = os.environ.get('LOOK_SRC', '/tmp/src') + '/gnmdata'
WORK = os.environ.get('LOOK_WORK', '/tmp/look')
HERE = os.path.dirname(os.path.abspath(__file__))
VIEWS = ['front', 'left', 'right']
FOV = 22.0  # a portrait lens


def views(cid): return [v for v in VIEWS if os.path.exists(f'{HERE}/portraits/{cid}/{v}.jpg')]


def main(ids, steps=1500, prior=0.6):
    from gnm.prediction import gnm_loader
    from gnm.prediction.fitter import collection, first_order_fitter, forward, parameters
    from gnm.prediction.fitter.losses import face_losses
    from gnm.prediction.fitter.processors import box, gmr as gmr_p, intrinsics, landmark_weights, landmarks as lm_p, pipeline, pnp_initializer, image_io
    from gnm.prediction.fitter.scenarios import collection_builder, presets, scenario
    from gnm.prediction.predictors import gmr, landmarks
    from gnm.prediction.predictors.detectors import iterative_detector
    from gnm.shape import gnm_jax, gnm_numpy

    small = landmarks.LandmarkModel.from_custom_dir(f'{SRC}/glr_head_small')
    large = landmarks.LandmarkModel.from_custom_dir(f'{SRC}/glr_head_large')
    reg = gmr.GMRModel.from_custom_dir(f'{SRC}/gmr_head', signature='inference_with_camera_to_image')
    G = gnm_numpy.GNM.from_custom_file(f'{SRC}/gnm_head.npz'); gnm_loader.register_fitter_vertex_groups(G)
    GJ = gnm_jax.GNM.from_gnm(G)
    fwd = lambda p, c: forward.landmark_fitting_forward(gnm_jnp=GJ, parameters=p, collection=c)
    st = presets.same_person_preset()[0]
    # the sitters hold a neutral face, so what differs from the mean is mostly who they are
    st = dataclasses.replace(st, num_steps=steps, learning_rate=presets.warmup_cosine_schedule(steps), overrides={**st.overrides, 'expression_prior.weight': prior})
    fitter = first_order_fitter.FirstOrderFitter(stages=(st,), forward_fn=fwd, losses=face_losses.build_face_loss(gnm_np=G), verbose=False)
    det = iterative_detector.IterativeDetector(model=small)
    for cid in ids:
        t0 = time.time(); names = views(cid)
        ims = [np.asarray(Image.open(f'{HERE}/portraits/{cid}/{v}.jpg').convert('RGB')) for v in names]
        b = collection_builder.CollectionBuilder.from_scenario(scenario.Scenario.SINGLE_PERSON_IMAGES, gnm_np=G, image_processor=image_io.ImageProcessor.from_images(ims))
        pipe = pipeline.ProcessorPipeline(processors=(b.processors[0], box.IndependentImageBoxProcessor(detector=det),
            lm_p.DenseLandmarksProcessor(model=large, refinement_steps=1), *b.processors[1:], landmark_weights.OutOfFrameWeightsProcessor(),
            intrinsics.IntrinsicsFromImageSizeProcessor(fov_degrees=FOV), gmr_p.GMRProcessor(model=reg, gnm_np=G), pnp_initializer.GNMPnPInitializer(gnm_np=G)))
        obs, par = pipe.process(collection.Collection(), parameters.FittingParameters())
        print(cid, 'observed', round(time.time() - t0), flush=True)
        init = np.asarray(par.gnm.identity.value).reshape(-1, 253)[0]
        res = fitter.fit(obs, par); par = res.parameters
        out = fwd(par, obs); n = len(names)
        g = par.gnm.broadcast_to((1, n, 1))
        M = np.asarray(out.camera.world_to_camera_matrix).reshape(-1, 4, 4); M = np.broadcast_to(M, (n, 4, 4))
        K = np.broadcast_to(np.asarray(out.camera.intrinsic_matrix).reshape(-1, 3, 3), (n, 3, 3))
        W = np.asarray(out.vertices).reshape(n, -1, 3)
        C = np.einsum('nij,nvj->nvi', M[:, :3, :3], W) + M[:, None, :3, 3]
        corr = obs.landmarks.correspondences
        lm = np.asarray(obs.landmarks.points).reshape(n, -1, 2); fit2 = np.asarray(out.landmarks_2d).reshape(n, -1, 2)
        os.makedirs(f'{WORK}/{cid}', exist_ok=True)
        np.savez(f'{WORK}/{cid}/fit.npz', names=names, identity=np.asarray(g.identity.value).reshape(n, -1)[0], init=init,
                 expression=np.asarray(g.expression.value).reshape(n, -1), rot=np.asarray(g.rotations.value).reshape(n, 4, 3),
                 cam=C.astype(np.float32), K=K, lm=lm, lmfit=fit2, lmw=np.asarray(obs.landmarks.weights).reshape(n, -1),
                 lmi=np.asarray(corr.indices), lmb=np.asarray(corr.weights) if corr.weights is not None else np.zeros(0))
        import portrait; portrait.keep_fit(cid)
        print(cid, 'fitted', round(time.time() - t0), 'px err', np.linalg.norm(lm - fit2, axis=-1).mean(1).round(2),
              'id rms', np.sqrt((np.asarray(g.identity.value).reshape(n, -1)[0, :170] ** 2).mean()).round(2), flush=True)


if __name__ == '__main__':
    main(sys.argv[1:])
