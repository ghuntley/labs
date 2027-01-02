# Builds the listener that judges how a take feels: VoiceCLAP (laion/voiceclap-commercial, CC BY 4.0) with its
# attribute, VoiceNet and genuineness heads, exported to one ONNX file, plus a caption embedding per mood.
#   python ears.py OUTDIR     (needs torch, transformers, onnx, safetensors, huggingface_hub; setup.sh runs it)
import glob, json, os, sys
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from huggingface_hub import snapshot_download
from transformers import AutoModel, AutoTokenizer
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from moods import M, HEAR

OUT = sys.argv[1]; SRC = OUT + '/clapsrc'; os.makedirs(SRC, exist_ok=True)
get = lambda r, v, *p: snapshot_download('laion/' + r, revision=v, local_dir=f'{SRC}/{r}', allow_patterns=list(p) or None)
enc = get('voiceclap-commercial', '4e0170bf9a7e29704dd3a26ca92855b3cdd8706c')
att = get('voiceclap-commercial-attribute-heads', '8441fbd4050fb670c34453d99b3fdae7e8513667', 'heads.pt')
gen = get('voiceclap-commercial-genuineness', '36526b2264d92c61b372248253de4270791f52ee', 'genuineness_head.pt')
net = get('voicenet-dimension-predictors-commercial', 'cdafe5170561eaadb09f012ed5ae48e4f82b7b91', 'regression/*')
model = AutoModel.from_pretrained(enc, trust_remote_code=True).eval()
core = getattr(np, '_core', None) or np.core
torch.serialization.add_safe_globals([(core.multiarray._reconstruct, 'numpy.core.multiarray._reconstruct'), (core.multiarray.scalar, 'numpy.core.multiarray.scalar'),
                                      np.ndarray, np.dtype, *[type(np.dtype(t)) for t in ('f4', 'f8', 'i8', 'i4')]])
load = lambda p: torch.load(p, map_location='cpu', weights_only=True)
vec = lambda a: torch.as_tensor(np.asarray(a), dtype=torch.float32).reshape(-1)

b = load(att + '/heads.pt'); H = [(k, b['emb_mu'].float(), b['emb_sd'].float(), s) for k, s in b['heads'].items()]
g = load(gen + '/genuineness_head.pt'); H.append(('genuine', vec(g['mu']), vec(g['sd']), g['state_dict']))
for p in sorted(glob.glob(net + '/regression/*.pt')):
    c = load(p); H.append((os.path.basename(p)[:-3], vec(c['mu']), vec(c['sd']), c['state_dict']))

class Ears(nn.Module):
    def __init__(s):
        super().__init__(); s.m = model
        s.register_buffer('mu', torch.stack([h[1] for h in H])); s.register_buffer('sd', torch.stack([h[2] for h in H]))
    def forward(s, mel):
        e = s.m.encode_audio(mel); x = (e[:, None] - s.mu) / s.sd; out = []
        for i, (*_, w) in enumerate(H):
            h = F.linear(x[:, i], w['f1.weight'], w['f1.bias'])
            if 'f3.weight' in w:
                h = F.gelu(F.layer_norm(h, h.shape[-1:], w['ln.weight'], w['ln.bias']))
                h = F.linear(F.gelu(F.linear(h, w['f2.weight'], w['f2.bias'])), w['f3.weight'], w['f3.bias'])
            else: h = F.linear(F.gelu(h), w['f2.weight'], w['f2.bias'])
            out.append(h)
        return e, torch.cat(out, 1)

tok = AutoTokenizer.from_pretrained(enc, trust_remote_code=True)
def text(ts):
    t = tok(ts, padding=True, truncation=True, max_length=128, return_tensors='pt')
    with torch.no_grad(): e = model.encode_text(t['input_ids'], attention_mask=t['attention_mask']).mean(0)
    return F.normalize(e, dim=-1).numpy()
moods = list(HEAR)
caps = np.stack([text([f'The speaker sounds {HEAR[k][0]}.'] + [f'The speaker sounds {d}.' for d in M[k]['say']]) for k in moods])
np.savez(OUT + '/clap.npz', mel=model.mel_filters.numpy(), caps=caps, names=np.array([h[0] for h in H]), moods=np.array(moods), hear=np.array([HEAR[k][1] for k in moods]))
with torch.no_grad():
    torch.onnx.export(Ears().eval(), (model.compute_log_mel(torch.zeros(1, 480000)),), OUT + '/clap.onnx', input_names=['mel'], output_names=['emb', 'attr'], opset_version=17, dynamo=False)
print('wrote', OUT + '/clap.onnx')
