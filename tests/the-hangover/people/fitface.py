"""Fits one GNM head (Google, Apache-2.0) to the portraits of each invented person.
    PYTHONPATH=$CAST_SRC/gnm python fitface.py [names...]
Reads faces/<name>/*.jpg (the first, by name, is the frontal view; a lone side view is mirrored for the other side) and writes faces/<name>/fit.npz:
the shared identity, and for each view its expression, pose and camera, with the dense landmarks seen there.
Needs the GNM package with its `predict` extra; fetch.py downloads the models."""
import dataclasses, glob, os, sys, time
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get('CAST_SRC', '/tmp/cast')
DATA = f'{SRC}/gnmdata'
FACES = os.environ.get('FACES', f'{HERE}/faces')

from gnm.prediction import gnm_loader
from gnm.prediction.fitter import collection, first_order_fitter, forward, parameters
from gnm.prediction.fitter.losses import face_losses
from gnm.prediction.fitter.processors import box, gmr as gmr_step, image_io, intrinsics, landmark_weights, landmarks as lm_step, pipeline, pnp_initializer
from gnm.prediction.fitter.scenarios import collection_builder, presets, scenario
from gnm.prediction.predictors import gmr, landmarks
from gnm.prediction.predictors.detectors import iterative_detector
from gnm.shape import gnm_jax, gnm_numpy

FOV = float(os.environ.get('FOV', 18))   # the portraits imitate a long lens
STEPS = int(os.environ.get('STEPS', 700))


def rigid(A, B):
    """Rotation and translation taking points A onto B."""
    a, b = A.mean(0), B.mean(0); U, _, Wt = np.linalg.svd((A - a).T @ (B - b)); R = (U @ Wt).T
    if np.linalg.det(R) < 0: Wt[-1] *= -1; R = (U @ Wt).T
    return R, b - R @ a


def main(names):
    lm = landmarks.LandmarkModel.from_custom_dir(f'{DATA}/glr_head_large')
    reg = gmr.GMRModel.from_custom_dir(f'{DATA}/gmr_head', signature='inference_with_camera_to_image')
    G = gnm_numpy.GNM.from_custom_file(f'{DATA}/gnm_head.npz'); gnm_loader.register_fitter_vertex_groups(G)
    GJ = gnm_jax.GNM.from_gnm(G)
    det = iterative_detector.IterativeDetector(model=landmarks.LandmarkModel.from_custom_dir(f'{DATA}/glr_head_small'))
    fwd = lambda p, c: forward.landmark_fitting_forward(gnm_jnp=GJ, parameters=p, collection=c)
    for name in names or sorted(os.listdir(FACES)):
        files = sorted(os.path.basename(f) for f in glob.glob(f'{FACES}/{name}/*.jpg'))
        if not files: continue
        t = time.time()
        imgs = [np.asarray(Image.open(f'{FACES}/{name}/{f}').convert('RGB')) for f in files]
        if len(files) == 2: files.append('~' + files[1]); imgs.append(imgs[1][:, ::-1].copy())   # one side view serves for both
        one = len(imgs) == 1
        b = collection_builder.CollectionBuilder.from_scenario(scenario.Scenario.SINGLE_PERSON_IMAGE if one else scenario.Scenario.SINGLE_PERSON_IMAGES,
                                                               gnm_np=G, image_processor=image_io.ImageProcessor.from_images(imgs))
        st = dataclasses.replace((presets.single_image_preset() if one else presets.same_person_preset())[0], num_steps=STEPS, learning_rate=presets.warmup_cosine_schedule(STEPS))
        fit = first_order_fitter.FirstOrderFitter(stages=(st,), forward_fn=fwd,
                                                  losses=face_losses.build_face_loss(gnm_np=G, overrides={'expression_prior': .15}), verbose=False)
        pipe = pipeline.ProcessorPipeline(processors=(b.processors[0], box.IndependentImageBoxProcessor(detector=det), lm_step.DenseLandmarksProcessor(model=lm, refinement_steps=0),
                                                      *b.processors[1:], landmark_weights.OutOfFrameWeightsProcessor(), intrinsics.IntrinsicsFromImageSizeProcessor(fov_degrees=FOV),
                                                      gmr_step.GMRProcessor(model=reg, gnm_np=G), pnp_initializer.GNMPnPInitializer(gnm_np=G), fit))
        obs, P = pipe.process(collection.Collection(), parameters.FittingParameters())
        out = fwd(P, obs); n = len(imgs)
        g = P.gnm.broadcast_to((1, n, 1)); cam = out.camera
        A = lambda x: np.asarray(x)
        W2C, K = cam.get_opencv_matrices()
        C = obs.landmarks.correspondences
        err = np.linalg.norm(A(out.landmarks_2d) - A(obs.landmarks.points), axis=-1)[0, :, 0]
        W2C = np.broadcast_to(A(W2C), (1, n, 1, 4, 4))[0, :, 0]; K = np.broadcast_to(A(K), (1, n, 1, 3, 3))[0, :, 0]
        face = A(G.vertex_group('hockey_mask')) > .5; M = []
        for i in range(n):   # each view's camera, relative to the head at rest
            C3 = A(out.vertices)[0, i, 0] @ W2C[i][:3, :3].T + W2C[i][:3, 3]
            R, tr = rigid(A(out.just_expression_vertices)[0, i, 0][face].astype(float), C3[face].astype(float)); M.append(np.c_[R, tr])
        np.savez_compressed(f'{FACES}/{name}/fit.npz', views=np.array(files), identity=A(g.identity.value)[0, 0, 0],
                            expression=A(g.expression.value)[0, :, 0], M=np.array(M, np.float32), K=K.astype(np.float32),
                            lm=A(obs.landmarks.points)[0, :, 0].astype(np.float32), lmw=A(obs.landmarks.weights)[0, :, 0].astype(np.float16), lmi=A(C.indices).astype(np.int32))
        print(f'{name}: {n} views, reprojection {np.median(err, 1).round(2)} px, {time.time() - t:.0f}s', flush=True)


if __name__ == '__main__': main(sys.argv[1:])
