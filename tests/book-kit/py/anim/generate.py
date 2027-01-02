"""Generates motion from text with NVIDIA Kimodo (SOMA-RP v1.2). Runs in its own environment:

  KIMODO_HOME=/tmp/kit/kimodo $KIMODO_HOME/venv/bin/python generate.py jobs.json
jobs.json: {"name": {"prompt": "...", "sec": 4, "n": 3, "seed": 1}, ...}
Writes $ANIM_SRC/gen/<name>_<i>.npz in the dumped-take layout read by sources.read_npz.
Setup: see tools/anim/kimodo-setup.sh.
"""
import os, sys, json, time
import numpy as np

HOME = os.environ.get('KIMODO_HOME', '/tmp/kit/kimodo')
OUT = os.path.join(os.environ.get('ANIM_SRC', '/tmp/kit/src/anim'), 'gen')
os.environ.setdefault('HF_HOME', os.path.join(HOME, 'hf')); os.environ.setdefault('HF_HUB_DISABLE_PROGRESS_BARS', '1'); os.environ.setdefault('TRANSFORMERS_VERBOSITY', 'error')
sys.path.insert(0, HOME)


def main(jobs, steps=50, threads=0):
    import torch
    if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f=None, *a, **k: f if f is not None else (lambda g: g)
    from kimodo.model.load_model import load_model
    from kimodo_qwen_encoder import QwenKimodoEncoder
    if threads: torch.set_num_threads(threads)
    dev = 'cuda' if torch.cuda.is_available() else 'cpu'
    os.makedirs(OUT, exist_ok=True)
    todo = {k: j for k, j in jobs.items() if not os.path.exists(f'{OUT}/{k}_{j.get("n", 2) - 1}.npz')}
    if not todo: return
    enc = QwenKimodoEncoder.from_pretrained('ubaada/kimodo-qwen3-0.6b-adapter', device=dev)
    model = load_model('Kimodo-SOMA-RP-v1.2', device=dev, text_encoder=enc)
    fwd = model.denoiser.forward
    def fast(*a, **k):
        with torch.autocast(dev, dtype=torch.bfloat16): return fwd(*a, **k).float()
    model.denoiser.forward = fast
    sk = getattr(model.skeleton, 'somaskel77', model.skeleton)
    names = list(sk.bone_order_names); parent = sk.joint_parents.cpu().numpy()
    I = torch.eye(3).repeat(1, len(names), 1, 1)
    R0, P0, _ = sk.fk(I, torch.zeros(1, 3))
    R0, P0 = R0[0].numpy(), P0[0].numpy()
    P0 = P0 - [0, P0[:, 1].min(), 0]
    for k, j in todo.items():
        t0 = time.time(); torch.manual_seed(j.get('seed', 1)); n = j.get('n', 2)
        kw = {'cfg_type': 'separated', 'cfg_weight': [j['cfg'], 2.0]} if 'cfg' in j else {}
        with torch.no_grad():
            o = model([j['prompt']] * n, [int(j.get('sec', 4) * model.fps)] * n, num_denoising_steps=j.get('steps', steps),
                      post_processing=False, return_numpy=True, progress_bar=lambda x: x, **kw)
        for i in range(n):
            np.savez(f'{OUT}/{k}_{i}.npz', names=np.array(names), parent=parent, R=o['global_rot_mats'][i].astype('f4'), P=o['posed_joints'][i].astype('f4'),
                     R0=R0.astype('f4'), P0=P0.astype('f4'), fps=float(model.fps), total=j.get('sec', 4), prompt=j['prompt'])
        print(k, f'{time.time() - t0:.1f}s', flush=True)


if __name__ == '__main__':
    main(json.load(open(sys.argv[1])), int(os.environ.get('STEPS', 50)), int(os.environ.get('THREADS', 0)))
