"""Hears who is speaking, to choose among auditions: accent (Vox-Profile WavLM) and apparent age and sex.
Weights: tiantiaf/wavlm-large-narrow-accent in $STUDIO/m/accent, with microsoft/wavlm-large's config as wavlm.json."""
import json, os
import numpy as np

D = os.environ.get('STUDIO', '/tmp/studio') + '/m/accent'
LABELS = ['easia', 'brit', 'de', 'irish', 'us', 'nirish', 'oceania', 'other', 'romance', 'scot', 'semitic', 'slavic', 'safrica', 'seasia', 'sasia', 'welsh']
GROUP = {'es': ['romance'], 'fr': ['romance'], 'it': ['romance'], 'scot': ['scot'], 'brit': ['brit'], 'us': ['us'], 'de': ['de']}
_m = None
available = lambda: os.path.exists(f'{D}/model.safetensors')


def _load():
    global _m
    if _m: return _m
    import torch
    from torch import nn
    from safetensors.torch import load_file
    from transformers import WavLMConfig, WavLMModel
    torch.set_num_threads(os.cpu_count())
    c = json.load(open(f'{D}/config.json')); S = load_file(f'{D}/model.safetensors')
    cfg = WavLMConfig.from_dict(json.load(open(f'{D}/wavlm.json'))); cfg.apply_spec_augment = False; cfg.layerdrop = 0
    net = WavLMModel(cfg)
    B = {}
    for k, v in S.items():
        if not k.startswith('backbone_model.') or '.lora_' in k: continue
        a = k[:-7] + '.lora_A'
        if k.endswith('.weight') and a in S: v = v + (S[k[:-7] + '.lora_B'] @ S[a]) / c['lora_rank']
        B[k[15:]] = v
    own = net.state_dict()
    for k in list(B):
        if k not in own:
            alt = k.replace('parametrizations.weight.original0', 'weight_g').replace('parametrizations.weight.original1', 'weight_v')
            if alt in own: B[alt] = B.pop(k)
    r = net.load_state_dict(B, strict=False)
    assert not [k for k in r.missing_keys if 'masked' not in k], r.missing_keys
    h = c['hidden_dim']
    seq = nn.Sequential(nn.Conv1d(cfg.hidden_size, h, 1), nn.ReLU(), nn.Dropout(0.1), nn.Conv1d(h, h, 1), nn.ReLU(), nn.Dropout(0.1), nn.Conv1d(h, h, 1))
    out = nn.Sequential(nn.Linear(h, h), nn.ReLU(), nn.Linear(h, c['output_class_num']))
    seq.load_state_dict({k[10:]: v for k, v in S.items() if k.startswith('model_seq.')})
    out.load_state_dict({k[10:]: v for k, v in S.items() if k.startswith('out_layer.')})
    _m = (torch, net.eval(), seq.eval(), out.eval(), torch.softmax(S['weights'], -1))
    return _m


def accent(x):
    """x: 16 kHz samples. -> {label: probability}"""
    torch, net, seq, out, w = _load()
    x = np.asarray(x[:16000 * 12], np.float32)
    x = (x - x.mean()) / np.sqrt(x.var() + 1e-7)
    with torch.inference_mode():
        hs = torch.stack(net(torch.from_numpy(x)[None], output_hidden_states=True).hidden_states)
        f = (w[:, None, None, None] * hs).sum(0)
        p = torch.softmax(out(seq(f.transpose(1, 2)).mean(2)), -1)[0].numpy()
    return {l: round(float(v), 3) for l, v in zip(LABELS, p)}


def score(p, want):
    return sum(p.get(l, 0) for l in GROUP.get(want, []))


def top(p, n=3): return ' '.join(f'{k}{v:.2f}' for k, v in sorted(p.items(), key=lambda kv: -kv[1])[:n])


_a = None
def person(x):
    """Apparent age in years and the odds of a female, male or child's voice (audEERING wav2vec2)."""
    global _a
    if _a is None:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = os.cpu_count(); o.log_severity_level = 3
        _a = ort.InferenceSession(os.path.dirname(D) + '/age.onnx', o, providers=['CPUExecutionProvider'])
    x = np.asarray(x[:16000 * 12], np.float32); x = (x - x.mean()) / np.sqrt(x.var() + 1e-7)
    r = dict(zip([o.name for o in _a.get_outputs()], _a.run(None, {_a.get_inputs()[0].name: x[None]})))
    return round(float(np.ravel(r['age'])[0]) * 100), [round(float(v), 2) for v in np.ravel(r['gender'])]
