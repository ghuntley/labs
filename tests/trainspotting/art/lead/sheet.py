"""Layout of the lead's texture atlases. Plain Python, so that Blender can read it."""


class Atlas:
    """A packed sheet. sizes: {name: (w, h)} in pixels. Keep the order fixed or rebuild what uses it."""
    def __init__(s, name, W, H, sizes, pad=4):
        s.name, s.W, s.H, s.sizes, s.box = name, W, H, dict(sizes), {}
        free = [(0, 0, W + pad, H + pad)]; s.used = 0
        for k, (w, h) in sorted(s.sizes.items(), key=lambda e: (-max(e[1]), -e[1][0] * e[1][1], e[0])):
            pw, ph = w + pad, h + pad
            fit = [(fy, fx) for fx, fy, fw, fh in free if fw >= pw and fh >= ph]
            assert fit, f'{name} is full at {k}'
            y, x = min(fit); s.box[k] = (x, y, w, h); s.used = max(s.used, y + h); out = []
            for fx, fy, fw, fh in free:
                if x >= fx + fw or x + pw <= fx or y >= fy + fh or y + ph <= fy: out.append((fx, fy, fw, fh)); continue
                if x > fx: out.append((fx, fy, x - fx, fh))
                if x + pw < fx + fw: out.append((x + pw, fy, fx + fw - x - pw, fh))
                if y > fy: out.append((fx, fy, fw, y - fy))
                if y + ph < fy + fh: out.append((fx, y + ph, fw, fy + fh - y - ph))
            out = list(dict.fromkeys(out))
            free = [a for a in out if not any(a != b and b[0] <= a[0] and b[1] <= a[1] and b[0] + b[2] >= a[0] + a[2] and b[1] + b[3] >= a[1] + a[3] for b in out)]

    def rect(s, k, a=0, b=0, c=1, d=1, e=2.):
        """(u0, v0, u1, v1), or a part of it given in 0..1 from the lower left."""
        x, y, w, h = s.box[k]
        u0, u1, v0, v1 = (x + e) / s.W, (x + w - e) / s.W, 1 - (y + h - e) / s.H, 1 - (y + e) / s.H
        return (u0 + (u1 - u0) * a, v0 + (v1 - v0) * b, u0 + (u1 - u0) * c, v0 + (v1 - v0) * d)

    def aspect(s, k): w, h = s.sizes[k]; return w / h



PLATES = ['G682 XFS', 'L417 GSC', 'E309 KSG', 'H554 OWS', 'J128 RMS', 'F771 BFS', 'K240 NGE', 'D93 WSC']
CAR = Atlas('l_car', 1024, 1024, {
    **{f'pf{i}': (320, 68) for i in range(len(PLATES))}, **{f'pr{i}': (320, 68) for i in range(len(PLATES))},
    'head': (384, 160), 'head2': (384, 160), 'round': (256, 256), 'tail': (384, 160), 'tail2': (128, 320), 'amber': (128, 128), 'red': (128, 128),
    'disc': (64, 64), 'sticker': (128, 64),
    **{k: (48, 48) for k in ('plastic', 'rubber', 'matte', 'chrome', 'metal', 'lens', 'cloth')},
})
# plain finishes folded into the atlas: roughness, metalness
SWATCH = {'plastic': (.5, 0), 'rubber': (.75, 0), 'matte': (.85, 0), 'chrome': (.12, 1), 'metal': (.38, .8), 'lens': (.1, 0), 'cloth': (.95, 0)}
