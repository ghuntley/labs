"""Fits a Google GNM v4 head (Apache-2.0) to portraits of one person.
`see` runs the landmark and mesh regressors of gnm.prediction (google-gnm on the path) and keeps what they saw.
`fit` then solves for one identity and a pose and slight expression per view, through a long portrait lens.
python gnmfit.py see|fit id[,id] [views=base,v00,v01]"""
import os, sys, time, json, gc
import numpy as np
from PIL import Image
import portraits

WORK = os.environ.get('DC_WORK', '/tmp/work')
VIEWS = ('base', 'v00', 'v01')


def seen(i, v): return f'{WORK}/seen/{i}_{v}.npz'
def path(i): return f'{WORK}/fit/{i}.npz'


SEG = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite'


def segpath(i, v='base'): return f'{WORK}/seen/{i}_{v}_seg.npy'


def segment(ids):
    """Shares of background, hair, body skin, face skin, clothes and other in each base portrait (MediaPipe, Apache-2.0)."""
    todo = [i for i in ids if not os.path.exists(segpath(i))]
    if not todo: return
    from ai_edge_litert.interpreter import Interpreter
    f = f'{portraits.SRC}/../mp/seg.tflite'
    if not os.path.exists(f): os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'wb').write(portraits.http(SEG)[0])
    it = Interpreter(f); it.allocate_tensors(); os.makedirs(f'{WORK}/seen', exist_ok=True)
    for i in todo:
        im = np.asarray(Image.open(portraits.path(i)).convert('RGB').resize((256, 256), Image.BILINEAR), np.float32) / 255
        acc = 0
        for fl in (1, -1):
            it.set_tensor(it.get_input_details()[0]['index'], np.ascontiguousarray(im[None, :, ::fl])); it.invoke()
            o = it.get_tensor(it.get_output_details()[0]['index'])[0][:, ::fl]; o = np.exp(o - o.max(-1, keepdims=True)); acc = acc + o / o.sum(-1, keepdims=True) / 2
        np.save(segpath(i), (acc * 255).astype(np.uint8))


def see(ids, views=VIEWS):
    got = portraits.get(set(ids), tuple(views)); segment(ids); todo = [k for k in got if not os.path.exists(seen(*k))]
    if not todo: return
    from gnm.prediction.models import catalog
    from gnm.prediction.predictors import gmr, landmarks
    from gnm.prediction.predictors.detectors import iterative_detector
    from gnm.prediction.predictors.core import rectangle
    from gnm.shape import gnm_numpy
    from gnm.prediction.predictors.backends import tflite
    kw = dict(version=gnm_numpy.GNMMajorVersion.V4, variant=gnm_numpy.GNMVariant.HEAD, backend_options=tflite.TFLiteOptions(num_threads=os.cpu_count()))
    five = {(r[0], r[1]): np.array(r[6]).reshape(5, 2) for r in portraits.index() if (r[0], r[1]) in got}
    os.makedirs(f'{WORK}/seen', exist_ok=True)
    img = lambda k: np.asarray(Image.open(got[k]).convert('RGB'))
    part = lambda k: seen(*k) + '.part.npz'
    out = {k: dict(np.load(part(k))) for k in todo if os.path.exists(part(k))}
    lm = landmarks.LandmarkModel.from_remote(preset=catalog.LandmarkModelPreset.VIT_LARGE, **kw) if len(out) < len(todo) else None
    rect = lambda a, b: rectangle.Rectangle(top_left=np.asarray(a, np.float32), size=np.asarray(b, np.float32))
    for k in todo:
        if k in out: continue
        im = img(k); q = five[k]; h = np.linalg.norm(q[3:].mean(0) - q[:2].mean(0)) * 3.2; c0 = q.mean(0)
        p = lm.predict_from_rois([im], [lm.roi_from_box(rect(c0 - h / 2, [h, h]))], refinement_steps=2)
        c = np.asarray(p.image_coordinates[0]); s = np.asarray(p.image_sigmas[0]).reshape(len(c), -1).mean(1)
        ok = s < np.median(s) * 3; lo, hi = c[ok].min(0), c[ok].max(0)
        out[k] = dict(lm=c, sig=s, box=np.r_[lo, hi - lo], size=np.array(im.shape[1::-1]))
        np.savez(part(k), **out[k]); print('seen', k, flush=True)
    marks(); del lm; gc.collect()
    gm = gmr.GMRModel.from_remote(preset=catalog.GMRModelPreset.VIT_LARGE, signature='inference', **kw)
    for k, o in out.items():
        r = rectangle.Rectangle(top_left=o['box'][:2].astype(np.float32), size=o['box'][2:].astype(np.float32))
        p = gm.predict_from_rois([img(k)], [gm.roi_from_box(r)])
        np.savez(seen(*k), **o, identity=np.asarray(p.identity[0]), expression=np.asarray(p.expression[0])); os.remove(part(k))


def marks():
    import glob
    keep = f'{WORK}/seen/marks.npy'
    if not os.path.exists(keep):
        root = os.environ.get('GNM_CACHE_DIR', os.path.expanduser('~/.cache/gnm'))
        m = json.load(open(glob.glob(f'{root}/prediction/v4_0/landmarks/head/*/metadata.json')[0]))
        np.save(keep, m['signatures'][0]['tasks'][0]['landmarks']['landmark_indices'])
    return np.load(keep)


def fit(obs, prior=None, reg=1., ereg=4., focal=3.2, gain=None, iters=12):
    """obs: [{lm, sig, size, identity, w}]. Returns identity and, per view, rotation, translation, lens and expression."""
    import cv2, ghead as gnm
    H = gnm.head(); ci = marks()
    use = H.g('skin_exterior')[ci]; ci_ = ci[use]
    ni = 170; ie = np.array([j for j, n in enumerate(H.enames) if n.startswith(('left_eye', 'right_eye', 'lower_face')) and int(n[-3:]) < (40 if n.startswith('lower') else 16)])
    IB = H.IB[:ni][:, ci_].astype(float); EB = H.EB[ie][:, ci_].astype(float); V0 = H.V[ci_]
    N0 = gnm.normals(H.V, gnm.skin_tris())[ci_]
    if prior is None: prior = np.mean([o['identity'][:ni] for o in obs], 0)
    prior = np.asarray(prior, float)[:ni]
    a = prior.copy(); E = [np.zeros(len(ie)) for _ in obs]
    # points about the lips and lids count for more
    feat = 1 + 1.5 * (H.g('upper_lip', 'lower_lip')[ci_] | (gnm.lid_dist()[ci_] < .004))
    cams = []
    for o in obs:
        W, Hh = o['size']; f = focal * max(W, Hh); K = np.array([[f, 0, W / 2], [0, f, Hh / 2], [0, 0, 1.]])
        P = V0 + np.tensordot(a, IB, 1); L = o['lm'][use].astype(float)
        _, r, t = cv2.solvePnP(P, L, K, None, rvec=np.array([[np.pi], [0], [0]]), tvec=np.array([[0], [.25], [f * .14 / np.ptp(L[:, 0])]]), useExtrinsicGuess=True, flags=cv2.SOLVEPNP_ITERATIVE)
        cams.append([K, cv2.Rodrigues(r)[0], t.ravel()])
    # regularisation in pixels of a face about 300 px wide
    lam_i = reg * (1 + np.arange(ni) / 60.) ** 1.5; lam_e = ereg * np.ones(len(ie))
    for it in range(iters):
        AtA = np.diag(lam_i); Atb = lam_i * prior; rows = []
        for n, o in enumerate(obs):
            K, R, t = cams[n]; L = o['lm'][use].astype(float); P = V0 + np.tensordot(a, IB, 1) + np.tensordot(E[n], EB, 1)
            _, r, tt = cv2.solvePnP(P, L, K, None, rvec=cv2.Rodrigues(R)[0], tvec=t.reshape(3, 1).copy(), useExtrinsicGuess=True, flags=cv2.SOLVEPNP_ITERATIVE)
            R, t = cv2.Rodrigues(r)[0], tt.ravel(); cams[n] = [K, R, t]
            C = P @ R.T + t; f = K[0, 0]; z = C[:, 2]
            q = C[:, :2] / z[:, None] * f + K[:2, 2]
            # d(pixel)/d(model point)
            Jm = np.zeros((len(C), 2, 3)); Jm[:, 0, 0] = Jm[:, 1, 1] = f / z; Jm[:, :, 2] = -C[:, :2] / z[:, None] ** 2 * f
            Jm = Jm @ R
            sig = np.maximum(o['sig'][use], 1.); scale = 300 / np.ptp(L[:, 1])
            res = L - q; e = np.linalg.norm(res, axis=1) * scale
            facing = -((N0 @ R.T) * C / np.linalg.norm(C, axis=1, keepdims=True)).sum(1)
            w = (1 / (sig * scale) ** 2) * feat * np.clip(facing * 3 + .6, .15, 1) * o.get('w', 1.)
            w = w / (1 + (e / 6) ** 2) * scale ** 2 * .05
            sw = np.repeat(np.sqrt(w), 2)
            Ai = (np.einsum('lac,klc->lak', Jm, IB).reshape(-1, ni)) * sw[:, None]
            Ae = (np.einsum('lac,klc->lak', Jm, EB).reshape(-1, len(ie))) * sw[:, None]
            y = res.ravel() * sw + Ai @ a + Ae @ E[n]
            # eliminate this view's expression
            M = np.linalg.inv(Ae.T @ Ae + np.diag(lam_e)); Aei = Ae.T @ Ai
            AtA += Ai.T @ Ai - Aei.T @ M @ Aei; Atb += Ai.T @ y - Aei.T @ M @ (Ae.T @ y); rows.append((M, Aei, Ae.T @ y))
        a = np.linalg.solve(AtA, Atb); E = [M @ (y - Aei @ a) for M, Aei, y in rows]
    ident = np.zeros(len(H.inames)); ident[:ni] = a
    out = dict(identity=ident, neutral=H.shape(ident), posed=[], cam=[], K=[], lm=[], sig=[], lmfit=[], expression=[], err=[])
    for n, o in enumerate(obs):
        ex = np.zeros(len(H.enames)); ex[ie] = E[n]; V = H.shape(ident, ex); K, R, t = cams[n]
        C = V @ R.T + t; q = C[ci, :2] / C[ci, 2:] * K[0, 0] + K[:2, 2]
        for k, v in (('posed', V), ('cam', C), ('K', K), ('lm', o['lm']), ('sig', o['sig']), ('lmfit', q), ('expression', ex), ('err', np.median(np.linalg.norm(q - o['lm'], axis=1)[use]))): out[k].append(v)
    return {k: np.asarray(v, np.float32) for k, v in out.items()} | {'ci': ci}


def load(i, views=VIEWS, side=.5):
    return [dict(np.load(seen(i, v)), w=1. if n == 0 else side, v=v) for n, v in enumerate(views) if os.path.exists(seen(i, v))]


def run(i, views=VIEWS, **kw):
    obs = load(i, views); r = fit(obs, **kw); os.makedirs(f'{WORK}/fit', exist_ok=True)
    np.savez(path(i), views=np.array([o['v'] for o in obs]), **r); print(i, r['err'].round(2), 'rms', np.sqrt((r['identity'][:170] ** 2).mean()).round(2), flush=True)
    return r


if __name__ == '__main__':
    vs = next((a[6:].split(',') for a in sys.argv[3:] if a.startswith('views=')), VIEWS); ids = sys.argv[2].split(',')
    if sys.argv[1] == 'see': see(ids, vs)
    else:
        for i in ids: run(i, vs)
