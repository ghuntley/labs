"""Generates takes of body motion from the sentences in takes.py with NVIDIA ARDY, offline.
Adapted from tests/the-matrix/anim/gen/worker.py.

    sh tests/spaceballs/anim/gen/setup.sh
    /tmp/kimodo/venv/bin/python tests/spaceballs/anim/gen/gen.py [names...]

Each take lands in $ANIM_SRC/gen/<name>_<k>.npz: global rotations and positions of the 30 SOMA joints at 30 fps
(T-pose rest, +Y up, +Z ahead, +X the body's left) and how well it matches its sentence by NVIDIA's TMR model.
Existing takes are kept.
"""
import os, sys, time, zlib, math, warnings
warnings.filterwarnings('ignore')
sys.dont_write_bytecode = True
K = os.environ.get('KIMODO', '/tmp/kimodo')
OUT = os.path.join(os.environ.get('ANIM_SRC', '/tmp/c'), 'gen')
os.environ.setdefault('HF_HOME', K + '/hf')
os.environ['CHECKPOINT_DIR'] = K + '/ckpt'
os.environ.setdefault('TRANSFORMERS_VERBOSITY', 'error'); os.environ.setdefault('HF_HUB_DISABLE_PROGRESS_BARS', '1')
sys.path[:0] = [K + '/kimodo', K + '/ardy', K + '/qwen', os.path.dirname(os.path.abspath(__file__))]
import numpy as np
import torch
from takes import TAKES
from kimodo.sanitize import sanitize_texts
from kimodo_qwen_encoder import QwenKimodoEncoder
from ardy.model.load_model import load_model
from ardy.model.ardy_model import get_three_mask_from_len, translate_normalized_root_motion
from omegaconf import OmegaConf
from hydra.utils import instantiate

torch.set_num_threads(int(os.environ.get('KTHREADS', os.cpu_count())))


class Half(torch.nn.Module):
    def __init__(s, inner):
        super().__init__(); s.inner = inner

    def forward(s, *a, **k):
        with torch.autocast('cpu', dtype=torch.bfloat16):
            return s.inner(*a, **k).float()

    def __getattr__(s, n):
        try: return super().__getattr__(n)
        except AttributeError: return getattr(s.inner, n)


os.makedirs(OUT, exist_ok=True)
enc = QwenKimodoEncoder.from_pretrained(K + '/qwen', device='cpu')
m = load_model('ARDY-SOMA-RP-30FPS-Horizon60', device='cpu', text_encoder=False, checkpoints_dir=K + '/ckpt')
m.denoiser = Half(m.denoiser)
sk = m.skeleton
np.savez(os.path.join(OUT, '_skeleton.npz'), names=np.array(list(sk.bone_order_names)), parents=sk.joint_parents.cpu().numpy(), rest=sk.neutral_joints.cpu().numpy())
d = K + '/ckpt/TMR-SOMA-RP-v1'
c = OmegaConf.to_container(OmegaConf.merge(OmegaConf.load(d + '/config.yaml'), {'checkpoint_dir': d}), resolve=True)
c.pop('checkpoint_dir'); tmr = instantiate(c, device='cpu').eval()
print('ready', flush=True)


def path(name, k): return os.path.join(OUT, f'{name}_{k}.npz')


def sample(tf, tm, nwin, steps=10, cfg=(2.0, 2.0)):
    rep, hy = m.motion_rep, m.hybrid
    H, P, B, D = m.gen_horizon_len, m.num_frames_per_token, len(tf), rep.motion_rep_dim
    T = nwin * H; cfg = list(cfg)
    use, _ = m.diffusion.space_timesteps(steps); m.diffusion.calc_diffusion_vars(use)
    seq, shift, head, out = None, torch.zeros(B, 3), torch.zeros(B), []
    full = torch.ones(B, T, dtype=torch.bool)
    dim = m.denoiser.nframe_root_dim + m.denoiser.latent_embedding_dim
    for w in range(nwin):
        end = w * H; start = max(0, end - 240); total = max(min(T, start + 300), end + H)
        if start:
            r, _ = hy.get_root_and_latent_body_motion_from_hybrid(seq)
            head = rep.get_root_heading_angle(rep.global_root_stats.unnormalize(r))[:, start]
        one = torch.ones(B, dtype=torch.long); hl, gl, fl = one * (end - start), one * H, one * (total - end - H)
        hm, gm, fm = get_three_mask_from_len(hl, gl, fl, total - start, 'cpu')
        cm = torch.zeros(B, total - start, D); co = torch.zeros(B, total - start, D)
        htm, gtm, ftm = hy.convert_frame_mask_to_token_mask(hm, gm, fm, cm)
        a, z = (end - start) // P, (end - start + H) // P
        x = torch.zeros(B, (total - start) // P, dim)
        if a: x[:, :a] = seq[:, -a:]
        x[:, a:z] = torch.randn(B, H // P, dim)
        for s in range(steps - 1, -1, -1):
            x = m.denoising_step(x, hl, gl, fl, hm, gm, fm, htm, gtm, ftm, tf, tm, torch.full((B,), s), head, cm, co, torch.tensor([steps]), cfg)
        seq = x[:, :z] if seq is None else torch.cat([seq, x[:, a:z]], 1)
        seq, c, _ = m._recenter_history(seq, one * (end + H - 1), requantize=True); shift = shift + c
        r, l = hy.get_root_and_latent_body_motion_from_hybrid(seq[:, start // P:])
        part = hy.get_hybrid_motion_from_root_and_latent_body_motion(translate_normalized_root_motion(r, shift, rep), l)
        dec = hy.get_explicit_motion_from_hybrid(part, full[:, start:end + H], one * (end + H - start))
        out.append(dec[:, (0 if w == 0 else end - start):])
    return rep.inverse(torch.cat(out, 1), is_normalized=True, return_numpy=True)


def wins(n): return max(1, math.ceil(TAKES[n][1] / 2 - 0.25))


@torch.no_grad()
def run(batch):
    items = []
    for name in batch:
        text, secs, n = TAKES[name]
        texts = text if isinstance(text, list) else [text]
        for k in range(n): items.append((name, k, sanitize_texts(['A person ' + texts[k % len(texts)] + '.'])[0]))
    B = len(items)
    feats = {p: enc([p])[0][0].clone() for p in {i[2] for i in items}}
    tf = torch.zeros(B, 1, 4096); tm = torch.ones(B, 1, dtype=torch.bool)
    for i, (_, _, p) in enumerate(items): tf[i] = feats[p]
    torch.manual_seed(zlib.crc32(batch[0].encode()))
    o = sample(tf, tm, wins(batch[0]))
    te = {p: tmr._encode({'x': f[None], 'mask': torch.ones(1, 1, dtype=torch.bool)}, modality='text').reshape(-1) for p, f in feats.items()}
    for i, (name, k, p) in enumerate(items):
        P = o['posed_joints'][i]
        s = float(tmr.encode_motion(torch.tensor(P, dtype=torch.float32)).reshape(-1) @ te[p])
        np.savez_compressed(path(name, k), R=o['global_rot_mats'][i].astype(np.float32), P=P.astype(np.float32), score=s, text=p)


want = [n for n in (sys.argv[1:] or list(TAKES)) if not os.path.exists(path(n, TAKES[n][2] - 1))]
while want:
    first = want.pop(0); batch = [first]; cost = wins(first) * 2 * TAKES[first][2]
    for n in list(want):
        c2 = wins(n) * 2 * TAKES[n][2]
        if wins(n) == wins(first) and cost + c2 <= 60: batch.append(n); want.remove(n); cost += c2
    t = time.time(); run(batch)
    print(f'{time.time() - t:6.1f}s {" ".join(batch)}', flush=True)
