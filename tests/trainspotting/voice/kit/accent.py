"""Hears which accent a voice has. Used only to cast voices and to prefer takes that keep
their accent. Two listeners vote: CommonAccent XLSR (Jzuluaga, MIT) and Vox-Profile
WavLM narrow accent (tiantiaf, non-commercial). Nothing here ships."""
import json, os, warnings
os.environ.setdefault('TRANSFORMERS_VERBOSITY', 'error'); warnings.filterwarnings('ignore')
import numpy as np

EV = os.environ.get('STUDIO', '/tmp/dr') + '/ev'
COMMON = ['us', 'england', 'australia', 'indian', 'canada', 'bermuda', 'scotland', 'african', 'ireland', 'newzealand', 'wales',
          'malaysia', 'philippines', 'singapore', 'hongkong', 'southatlantic']
PROFILE = ['eastasia', 'english', 'germanic', 'irish', 'northamerica', 'northernirish', 'oceania', 'other', 'romance', 'scottish',
           'semitic', 'slavic', 'southafrican', 'southeastasia', 'southasia', 'welsh']
_c = {}


def _torch():
    import torch
    torch.set_num_threads(int(os.environ.get('STUDIO_THREADS', os.cpu_count() or 4)))
    return torch


def _load(model, sd):
    own = model.state_dict(); fix = {}
    for k, v in sd.items():
        if k not in own:
            k = k.replace('conv.weight_g', 'conv.parametrizations.weight.original0').replace('conv.weight_v', 'conv.parametrizations.weight.original1')
        fix[k] = v
    r = model.load_state_dict(fix, strict=False)
    assert not [k for k in r.missing_keys if 'masked' not in k], r.missing_keys
    return model.eval()


def _profile():
    if 'p' not in _c:
        t = _torch(); F = t.nn.functional
        from safetensors.torch import load_file
        from transformers import WavLMConfig, WavLMModel
        sd = load_file(f'{EV}/wavlm/model.safetensors')
        cfg = WavLMConfig(**json.load(open(f'{EV}/wavlm/backbone.json')))
        body = {k[15:]: v for k, v in sd.items() if k.startswith('backbone_model.') and 'lora' not in k}
        for k in sd:
            if k.endswith('lora_A'):
                b = k[15:-6]; body[b + 'weight'] = body[b + 'weight'] + sd[k[:-1] + 'B'] @ sd[k] / 16  # loralib: alpha 1 / r
        m = _load(WavLMModel(cfg), body)
        w = F.softmax(sd['weights'], -1)

        def run(x):
            x = (x - x.mean()) / np.sqrt(x.var() + 1e-7)
            with t.inference_mode():
                with t.autocast('cpu', dtype=t.bfloat16): h = m(t.from_numpy(x)[None], output_hidden_states=True).hidden_states
                f = sum(w[i] * h[i].float() for i in range(len(h))).transpose(1, 2)
                for i in (0, 3, 6):
                    f = F.conv1d(f, sd[f'model_seq.{i}.weight'], sd[f'model_seq.{i}.bias'])
                    if i < 6: f = F.relu(f)
                e = f.mean(2)
                o = F.linear(F.relu(F.linear(e, sd['out_layer.0.weight'], sd['out_layer.0.bias'])), sd['out_layer.2.weight'], sd['out_layer.2.bias'])
                return F.softmax(o, -1)[0].numpy(), e[0].numpy()
        _c['p'] = run
    return _c['p']


def _common():
    if 'c' not in _c:
        t = _torch(); F = t.nn.functional
        from transformers import Wav2Vec2Config, Wav2Vec2Model
        sd = t.load(f'{EV}/xlsr/wav2vec2.ckpt', map_location='cpu', weights_only=True)
        W = t.load(f'{EV}/xlsr/model.ckpt', map_location='cpu', weights_only=True)['0.w.weight']
        m = _load(Wav2Vec2Model(Wav2Vec2Config(**json.load(open(f'{EV}/xlsr-cfg/config.json')))), {k.split('model.', 1)[1]: v for k, v in sd.items()})

        def run(x):
            with t.inference_mode():
                with t.autocast('cpu', dtype=t.bfloat16): h = m(t.from_numpy(x)[None]).last_hidden_state.float()
                h = F.layer_norm(h, h.shape[1:]).mean(1)
                return F.softmax(h @ W.T, -1)[0].numpy()
        _c['c'] = run
    return _c['c']


def accent(x, both=True, lean=0.5):
    """-> {scot, eng, us, med, irish} each 0..1, and the likeliest label. `lean` is the weight of the second listener,
    which tends to call synthetic speech American."""
    x = np.ascontiguousarray(x[:16000 * 10], np.float32)
    p, _ = _profile()(x); P = dict(zip(PROFILE, map(float, p)))
    o = dict(scot=P['scottish'], eng=P['english'], us=P['northamerica'], irish=P['irish'] + P['northernirish'],
             med=P['romance'] + P['other'] + P['semitic'] + 0.5 * P['slavic'])
    top = max(P, key=P.get)
    if both and os.path.exists(f'{EV}/xlsr/model.ckpt'):
        C = dict(zip(COMMON, map(float, _common()(x))))
        for k, c in (('scot', C['scotland']), ('eng', C['england']), ('us', C['us'] + C['canada']), ('irish', C['ireland'])): o[k] = o[k] * (1 - lean) + c * lean
        top += '/' + max(C, key=C.get)
    return {k: round(v, 3) for k, v in o.items()} | {'top': top}


if __name__ == '__main__':
    import sys, glob
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import listen as L
    for f in sys.argv[1:]:
        for g in sorted(glob.glob(f)): print(os.path.basename(g), accent(L.load(g)), flush=True)
