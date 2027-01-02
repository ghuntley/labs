"""Quick software previews of built garments.   python preview.py out.jpg [name ...]"""
import sys, os, pickle
import numpy as np
from geo import *
import wardrobe, gnm
from garment import form

PAL = np.array([[.45, .40, .28], [.36, .33, .27], [.85, .82, .75], [.5, .15, .12], [.8, .65, .3], [.35, .2, .1], [.25, .3, .45], [.6, .2, .5]])


def meshes(n):
    r = pickle.load(open(f'{CACHE}/i_{n}.pkl', 'rb')); g = r['g']
    src, uv, T = split_uv(g.T, g.UV); N = g.N[src]; C = np.zeros((len(src), 3)); C[T.ravel()] = PAL[np.repeat(g.slot, 3) % 8]
    ao = g.va.get('ao', np.ones(len(g.V)))[src]
    tex = np.ones((4, 4, 3))
    if r['map']:
        im = load_img(f"{OUT}/{r['map']}"); w = im.shape[1]; sh = im[:w, :, 2] * 1.6
        tex = np.repeat(sh[..., None], 3, -1)
        if im.shape[0] > w: tex = tex * lerp(np.ones(3), np.array([1.6, 1.3, 0.6]), im[w:, :, :1])
    # bake colour per slot into a texture
    from scipy import ndimage
    if tex.shape[0] < 64: tex = np.ones((256, 256, 3))
    m = UVMap(uv, T, tex.shape[0]); col = m.img(C[T[m.tid, 0]])
    return [dict(V=g.V[src], T=T, N=N, uv=uv, tex=np.clip(col * tex, 0, 1), C=None)], r


def main(out, names):
    ims, lab = [], []
    for n in names:
        if not os.path.exists(f'{CACHE}/i_{n}.pkl'): continue
        ms, r = meshes(n)
        if r['kind'] == 'wear':
            F = form(r['body']); ms.append(dict(V=F.V, T=F.T, col=(.75, .6, .52)))
            ims += [render(ms, 0.35, 0.05, [0, 0.9, 0], 1.9, 400, 400), render(ms, 2.6, 0.05, [0, 0.9, 0], 1.9, 400, 400), render(ms, 0.3, 0.1, [0, F.y(1.25), 0], 0.75, 400, 400)]
            lab += [n, '', '']
        else:
            H = gnm.head(); ms.append(dict(V=H.V, T=H.T[H.faces(H.g('skin_exterior'))], col=(.75, .6, .52)))
            ims += [render(ms, 0.5, 0.1, [0, 0.32, 0.03], 0.42, 400, 400), render(ms, 1.6, 0.05, [0, 0.32, 0.03], 0.42, 400, 400)]; lab += [n, '']
    save_img(sheet(ims, 6, lab), out)


if __name__ == '__main__': main(sys.argv[1], sys.argv[2:] or list(wardrobe.ITEMS))
