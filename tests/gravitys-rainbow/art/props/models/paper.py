# A loose typed sheet, upright in the xy plane, origin at its centre.
from _common import *
def make():
    p = Prop('paper', 512, scale=0.4, cull=False, lods=(0.5, 0.25), edges=False); p.cls('body', kind='paper', trans=0.5)
    w, h = 0.23, 0.31; u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 13))
    x, y = (u - 0.5) * w, (v - 0.5) * h
    z = 0.02 * np.sin(v * PI * 1.5) + 0.012 * (np.abs(u - 0.5) * 2) ** 2 + 0.006 * np.abs(((v * 3) % 1) - 0.5) + 0.03 * ss(0.6, 1.0, u * v) 
    P = np.stack([x, y, z], -1); UV = np.stack([u, v], -1)
    doc = srgb2lin(document(512, 680, 12, 'LIEFERSCHEIN', 'GEHEIM', lines=24)[..., :3])
    p.add(PAP('#e4dcc6', 0.85, img=doc, stain=0.5, size=0.3), grid(P, UV), keepuv=True)
    back = grid(P - (0, 0, 0.0008), UV * (-1, 1) + (1, 0), flip=True)
    p.add(PAP('#d8d0b8', 0.85, img=(0.75 + 0.25 * cv2.GaussianBlur(doc, (0, 0), 3)).astype(np.float32), stain=0.5, size=0.3), back, keepuv=True, dens=0.5)
    return p
