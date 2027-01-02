"""Generates motion with NVIDIA ARDY or Kimodo. Serves jobs queued through lib/store.mjs.

  sh gen/setup.sh                       # once
  $KIMODO/venv/bin/python gen/worker.py [--once]

A job is $MX_SRC/gen/q/<name>.json with an optional guide <name>.bin in the lib format (30 fps).
  model     'ardy' (fast, default) or 'kimodo'
  prompt    text, or a list of texts cycled over samples
  frames, samples, seed, cfg [text, constraint], steps
  keys      frames held to the guide's whole pose
  ee        {handL|handR|footL|footR|hips: frames}
  part      {'Leg|Shin': frames}  positions of joints whose names match
  path, turn, height   frames (or true) held to the guide's ground path, heading, hip height
  noise     < 1 starts from the guide with that much noise instead of from scratch
  hist      (ardy) leading frames of the guide taken as given, a multiple of 4
  judge     text to score samples against (default: the prompt)
Each sample is written to $MX_SRC/gen/out/<name>.<i>.bin, then <name>.json.
"""
import glob, json, os, sys, time, traceback, warnings, math
warnings.filterwarnings('ignore')
K = os.environ.get('KIMODO', '/tmp/kimodo')
SRC = os.environ.get('MX_SRC', '/tmp/mx/src')
os.environ.setdefault('HF_HOME', K + '/hf')
os.environ['CHECKPOINT_DIR'] = K + '/ckpt'
os.environ.setdefault('TRANSFORMERS_VERBOSITY', 'error'); os.environ.setdefault('HF_HUB_DISABLE_PROGRESS_BARS', '1')
sys.path[:0] = [K + '/kimodo', K + '/ardy', K + '/qwen', os.path.dirname(os.path.abspath(__file__))]
import numpy as np
import torch
import soma
from kimodo.sanitize import sanitize_texts
from kimodo_qwen_encoder import QwenKimodoEncoder

Q, OUT = SRC + '/gen/q', SRC + '/gen/out'
EE = {'handL': 'LeftHand', 'handR': 'RightHand', 'footL': 'LeftFoot', 'footR': 'RightFoot', 'hips': 'Hips'}
torch.set_num_threads(int(os.environ.get('KTHREADS', os.cpu_count())))
enc = QwenKimodoEncoder.from_pretrained(K + '/qwen', device='cpu')
cache, models = {}, {}


class Half(torch.nn.Module):
    def __init__(s, inner):
        super().__init__(); s.inner = inner

    def forward(s, *a, **k):
        with torch.autocast('cpu', dtype=torch.bfloat16):
            return s.inner(*a, **k).float()

    def __getattr__(s, n):
        try: return super().__getattr__(n)
        except AttributeError: return getattr(s.inner, n)


def load(kind):
    if kind not in models:
        if kind == 'ardy':
            from ardy.model.load_model import load_model
            m = load_model('ARDY-SOMA-RP-30FPS-Horizon60', device='cpu', text_encoder=False, checkpoints_dir=K + '/ckpt')
        else:
            from kimodo.model.load_model import load_model
            m = load_model('Kimodo-SOMA-RP-v1.2', device='cpu', text_encoder=enc)
        assert list(m.skeleton.bone_order_names) == soma.NAMES
        m.denoiser = Half(m.denoiser)
        models[kind] = m
    return models[kind]


def text(prompts):
    prompts = sanitize_texts(prompts)
    for p in set(prompts):
        if p not in cache:
            cache[p] = enc([p])[0][0].clone() if p else torch.zeros(0, 4096)
    f = torch.zeros(len(prompts), 1, 4096); m = torch.zeros(len(prompts), 1, dtype=torch.bool)
    for i, p in enumerate(prompts):
        if p: f[i] = cache[p]; m[i] = True
    return f, m


def frames(v, n):
    if v is True: return list(range(n))
    if not v: return []
    return sorted({min(n - 1, max(0, int(i if i >= 0 else n + i))) for i in v})


def prepare(job, m):
    rep = m.motion_rep; SL = rep.slice_dict; D = rep.motion_rep_dim
    skip = 1 if 'root_pos' in SL else 0

    def cols(block, joints, w):
        s = SL[block].start; o = skip if block == 'local_joints_positions' else 0
        return [s + (j - o) * w + c for j in joints if j >= o for c in range(w)]
    n = job['frames']; g = os.path.join(Q, job['name'] + '.bin')
    mask = torch.zeros(n, D, dtype=torch.bool)
    b = dict(job=job, n=n, feat=None, mask=mask, off=np.zeros(3), head=job.get('yaw', 0.0))
    if not os.path.exists(g): return b
    root, W = soma.read(g); assert len(root) == n, (len(root), n)
    r, G = soma.to_soma(root, W)
    b['off'] = np.array([r[0, 0], 0, r[0, 2]]); r = r - b['off']
    feat = rep(torch.tensor(soma.local(G), dtype=torch.float32), torch.tensor(r, dtype=torch.float32), to_normalize=True).reshape(n, D)
    h = rep.unnormalize(feat[:1]).reshape(-1)[3:5]
    b.update(feat=feat, head=float(torch.atan2(h[1], h[0])))
    ALL = [0, 1, 2, 3, 4]

    def put(fr, c):
        if fr and c: mask[np.ix_(fr, c)] = True
    put(frames(job.get('keys'), n), ALL + cols('local_joints_positions', range(30), 3))
    for e, fr in job.get('ee', {}).items():
        rot, pos = m.skeleton.expand_joint_names([EE[e]])
        put(frames(fr, n), ALL + cols('local_joints_positions', [soma.SI[x] for x in pos], 3) + cols('global_rot_data', [soma.SI[x] for x in rot], 6))
    put(frames(job.get('path'), n), [0, 2])
    put(frames(job.get('turn'), n), [3, 4])
    put(frames(job.get('height'), n), [1])
    for grp, fr in job.get('part', {}).items():
        js = [i for i, nm in enumerate(soma.NAMES) if any(k in nm for k in grp.split('|'))]
        put(frames(fr, n), ALL + cols('local_joints_positions', js, 3))
    return b


def gather(batch, m, T):
    D = m.motion_rep.motion_rep_dim
    items = [(b, i) for b in batch for i in range(b['job'].get('samples', 2))]
    B = len(items)
    prompts = [(b['job']['prompt'][i % len(b['job']['prompt'])] if isinstance(b['job']['prompt'], list) else b['job']['prompt']) for b, i in items]
    tf, tm = text(prompts)
    pad = torch.zeros(B, T, dtype=torch.bool); mask = torch.zeros(B, T, D); x0 = torch.zeros(B, T, D); head = torch.zeros(B)
    for k, (b, i) in enumerate(items):
        n = b['n']; pad[k, :n] = True; head[k] = b['head']
        if b['feat'] is not None:
            x0[k, :n] = b['feat']; x0[k, n:] = b['feat'][-1]; mask[k, :n] = b['mask'].float()
    return items, tf, tm, pad, mask, x0, head


def run_kimodo(batch, m):
    rep = m.motion_rep; T = max(b['n'] for b in batch)
    items, tf, tm, pad, mask, x0, head = gather(batch, m, T); B = len(items)
    j0 = batch[0]['job']; steps = j0.get('steps', 40); noise = j0.get('noise', 1.0); cfg = j0.get('cfg', [2.0, 2.0])
    eps = torch.zeros_like(x0)
    for k, (b, i) in enumerate(items):
        eps[k, :b['n']] = torch.randn(b['n'], x0.shape[2], generator=torch.Generator().manual_seed(b['job'].get('seed', 0) * 100 + i))
    obs = torch.where(mask > 0, x0, rep.normalize(torch.zeros(1, x0.shape[2])))
    use, tmap = m.diffusion.space_timesteps(steps); m.diffusion.calc_diffusion_vars(use)
    top = steps - 1 if noise >= 1 else max(1, int(round(noise * (steps - 1))))
    x = eps.clone() if noise >= 1 else m.diffusion.q_sample(x0, torch.full((B,), top), eps)
    kind = 'separated' if isinstance(cfg, list) else 'regular'
    if not mask.any() and kind == 'separated': kind, cfg = 'regular', cfg[0]
    for s in range(top, -1, -1):
        t = torch.full((B,), s)
        x = m.sampler(use, x, m.denoiser(cfg, x, pad, tf, tm, tmap[t], head, mask, obs, cfg_type=kind), t)
    return items, x


def run_ardy(batch, m):
    from ardy.model.ardy_model import get_three_mask_from_len, translate_normalized_root_motion
    rep, hy = m.motion_rep, m.hybrid
    j0 = batch[0]['job']; steps = j0.get('steps', 10); noise = j0.get('noise', 1.0); cfg = j0.get('cfg', [2.0, 2.0])
    H, P, hist = m.gen_horizon_len, m.num_frames_per_token, j0.get('hist', 0)
    nwin = max(1, math.ceil((max(b['n'] for b in batch) - hist) / H)); T = hist + nwin * H
    items, tf, tm, pad, mask, x0, head = gather(batch, m, T); B = len(items)
    torch.manual_seed(j0.get('seed', 0) + sum(map(ord, j0['name'])))
    obs = x0 * mask
    full = torch.ones(B, T, dtype=torch.bool)
    guide = hy.get_hybrid_motion_from_explicit(x0, torch.full((B,), T), full)[0] if noise < 1 else None
    use, _ = m.diffusion.space_timesteps(steps); m.diffusion.calc_diffusion_vars(use)
    top = steps - 1 if noise >= 1 else max(0, int(round(noise * (steps - 1))))
    seq, shift = None, torch.zeros(B, 3)
    if hist: seq, shift, head = m._encode_init_history(x0[:, :hist].clone(), B)
    out = []
    for w in range(nwin):
        end = hist + w * H; start = max(0, end - 240); total = max(min(T, start + 300), end + H)
        if start:
            r, _ = hy.get_root_and_latent_body_motion_from_hybrid(seq)
            head = rep.get_root_heading_angle(rep.global_root_stats.unnormalize(r))[:, start]
        one = torch.ones(B, dtype=torch.long); hl, gl, fl = one * (end - start), one * H, one * (total - end - H)
        hm, gm, fm = get_three_mask_from_len(hl, gl, fl, total - start, 'cpu')
        cm = mask[:, start:total] * (~hm[:, :, None])
        o = obs[:, start:total]
        co = rep.concat_root_body(translate_normalized_root_motion(rep.extract_root(o), -shift, rep), rep.extract_body(o)) * cm
        htm, gtm, ftm = hy.convert_frame_mask_to_token_mask(hm, gm, fm, cm)
        a, z = (end - start) // P, (end - start + H) // P
        dim = m.denoiser.nframe_root_dim + m.denoiser.latent_embedding_dim
        x = torch.zeros(B, (total - start) // P, dim)
        if a: x[:, :a] = seq[:, -a:]
        e = torch.randn(B, H // P, dim)
        if guide is not None:
            r, l = hy.get_root_and_latent_body_motion_from_hybrid(guide[:, end // P:(end + H) // P])
            e = m.diffusion.q_sample(hy.get_hybrid_motion_from_root_and_latent_body_motion(translate_normalized_root_motion(r, -shift, rep), l), torch.full((B,), top), e)
        x[:, a:z] = e
        for s in range(top, -1, -1):
            x = m.denoising_step(x, hl, gl, fl, hm, gm, fm, htm, gtm, ftm, tf, tm, torch.full((B,), s), head, cm, co, torch.tensor([steps]), cfg)
        seq = x[:, :z] if seq is None else torch.cat([seq, x[:, a:z]], 1)
        seq, c, _ = m._recenter_history(seq, one * (end + H - 1), requantize=True); shift = shift + c
        r, l = hy.get_root_and_latent_body_motion_from_hybrid(seq[:, start // P:])
        part = hy.get_hybrid_motion_from_root_and_latent_body_motion(translate_normalized_root_motion(r, shift, rep), l)
        dec = hy.get_explicit_motion_from_hybrid(part, full[:, start:end + H], one * (end + H - start))
        out.append(dec[:, (0 if w == 0 else end - start):])
    return items, torch.cat(out, 1)


def judge(P, prompt):
    """How well the motion matches the text, by NVIDIA's TMR retrieval model."""
    if 'tmr' not in models:
        from omegaconf import OmegaConf
        from hydra.utils import instantiate
        d = K + '/ckpt/TMR-SOMA-RP-v1'; models['tmr'] = None
        if os.path.isdir(d):
            c = OmegaConf.to_container(OmegaConf.merge(OmegaConf.load(d + '/config.yaml'), {'checkpoint_dir': d}), resolve=True)
            c.pop('checkpoint_dir'); models['tmr'] = instantiate(c, device='cpu').eval()
    t = models['tmr']
    if t is None or not prompt: return 0.0
    if ('t', prompt) not in cache: f, mk = text([prompt]); cache[('t', prompt)] = t._encode({'x': f, 'mask': mk}, modality='text')
    e = t.encode_motion(torch.tensor(P, dtype=torch.float32)).reshape(-1)
    return round(float(e @ cache[('t', prompt)].reshape(-1)), 4)


@torch.no_grad()
def run(jobs):
    kind = jobs[0].get('model', 'ardy'); m = load(kind)
    batch = [prepare(j, m) for j in jobs]
    items, x = (run_ardy if kind == 'ardy' else run_kimodo)(batch, m)
    out = m.motion_rep.inverse(x, is_normalized=True, return_numpy=True)
    for k, (b, i) in enumerate(items):
        n = b['n']; j = b['job']; pr = j.get('judge') or j['prompt']
        a, z = [int(v * 30) for v in j.get('win', [0, n / 30])]
        b.setdefault('score', []).append(judge(out['posed_joints'][k, a:max(z, a + 10)], pr[i % len(pr)] if isinstance(pr, list) else pr))
        r, W = soma.from_soma(out['root_positions'][k, :n].astype(float) + b['off'], out['global_rot_mats'][k, :n].astype(float))
        soma.write(f"{OUT}/{b['job']['name']}.{i}.bin", r, W)
    for b in batch:
        json.dump(dict(b['job'], fps=30, model=kind, score=b['score']), open(f"{OUT}/{b['job']['name']}.json", 'w'))
        for e in ('.json', '.bin'):
            p = f"{Q}/{b['job']['name']}{e}"
            if os.path.exists(p): os.remove(p)


def sig(j): return json.dumps([j.get('model', 'ardy'), j.get('steps'), j.get('noise', 1.0), j.get('cfg'), j.get('hist', 0)])


def main():
    os.makedirs(Q, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    print('ready', flush=True)
    while True:
        jobs = []
        for f in glob.glob(Q + '/*.json'):
            try: j = json.load(open(f)); j['_t'] = os.path.getmtime(f); jobs.append(j)
            except Exception: pass
        if not jobs:
            if '--once' in sys.argv: return
            time.sleep(0.5); continue
        jobs.sort(key=lambda j: (-j.get('pri', 0), j['_t']))
        for j in jobs: del j['_t']
        first = jobs[0]; batch = [first]; cost = first['frames'] * first.get('samples', 2)
        ardy = first.get('model', 'ardy') == 'ardy'
        for j in jobs[1:]:
            c = j['frames'] * j.get('samples', 2)
            near = math.ceil(j['frames'] / 60) == math.ceil(first['frames'] / 60) if ardy else abs(j['frames'] - first['frames']) <= 0.35 * first['frames']
            if sig(j) == sig(first) and near and cost + c <= (1500 if ardy else 600):
                batch.append(j); cost += c
        t = time.time()
        try:
            run(batch)
            print(f"{time.time() - t:6.1f}s {' '.join(j['name'] for j in batch)}", flush=True)
        except Exception:
            traceback.print_exc()
            for j in batch: os.replace(f"{Q}/{j['name']}.json", f"{Q}/{j['name']}.failed")


main()
