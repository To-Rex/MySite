# Bakes the photographs onto a fitted body, cuts it into the walk's roles and writes the raw GLB.
import json, time
import numpy as np
from scipy import ndimage as nd
from PIL import Image
from bake import *
from panels import Panels

W = 1024
lum = lambda a: a @ [0.2126, 0.7152, 0.0722]


def ribbon(P, w):
    P = np.array(P, float)
    d = np.gradient(P, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
    n = d[:, ::-1] * [1, -1] * w / 2
    return np.concatenate([P + n, (P - n)[::-1]])


def oval(x, y, a, b, n=26):
    return [(x + a * np.cos(t), y + b * np.sin(t)) for t in np.linspace(0, 2 * np.pi, n)]


class Shot(Photo):
    """A photograph, and which side of the car it sees: everything is looked up on that side."""

    def __init__(s, car, key, file, side, **k):
        sol = json.load(open(f'{car}-solved.json'))
        super().__init__(file, sol['cams'][key], **k)
        s.side = side
        s.cover = nd.distance_transform_edt(np.array(Image.open(f'cut/{key}.png'))[..., 3] > 127).astype(np.float32)

    def on(s, P):
        return P * [1, 1, 0] + np.abs(P[:, 2:]) * [0, 0, s.side]

    def f(s, names, P):
        return s.field(names, s.on(P))

    def shade(s, nonpaint, blank='', sigma=26, keep=0.5, ease=10, lo=0.5, deep='', power=2.6):
        """The paint's shade over its own surroundings' shade: gaps, handles and folds stay, the sky's reflection goes."""
        g = lum(s.im) + 0.01
        ok = (s.sdf(nonpaint) > 3).astype(np.float32)
        m = nd.gaussian_filter(np.log(g) * ok, sigma) / np.maximum(nd.gaussian_filter(ok, sigma), 1e-3)
        r = nd.gaussian_filter(np.exp(np.log(g) - m), 1.0)
        t = np.clip((r - lo) / 0.25, 0, 1)
        r = (r * (1 - t) + (1 + np.sign(r - 1) * np.maximum(np.abs(r - 1) - 0.05, 0) * keep) * t).clip(0.12, 1.3)
        if deep:
            d = np.clip(0.5 - s.sdf(deep) / 12, 0, 1)
            r = np.where(r < 0.93, r * (1 - d) + (r / 0.93) ** power * d, r)
        if blank:
            r = 1 + (r - 1) * np.clip(s.sdf(blank) / ease, 0, 1)
        return 1 + (r - 1) * np.clip((s.cover - 3) / 6, 0, 1)

    def at(s, img, P):
        p = s.px(s.on(P)) - 0.5
        return nd.map_coordinates(img, [p[:, 1], p[:, 0]], order=1, mode='nearest')


class Bake:
    def __init__(s, car, spec, groups, arch, rect, target=2600):
        s.t0 = time.time()
        s.car = car
        s.arch = arch
        s.rect = rect
        s.PN = Panels(spec, groups)
        s.c = np.load(f'{car}-c.npy')
        z = np.load(f'{car}-mesh.npz')
        V, T = z['V'], z['T']
        s.V, s.T = V, T
        v, t = slim(V, T, target)
        n = s.normals(v)
        s.v, s.n = v, n
        s.t = t[:, [0, 2, 1]] if (np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]) * n[t].mean(1)).sum() < 0 else t
        s.parts = []
        s.A = Atlas(V, T, rect, W)
        X = s.A.X.reshape(-1, 3)
        s.on = np.isfinite(X).all(1)
        s.X = np.nan_to_num(X)
        s.ch = s.A.chart.ravel()
        s.x, s.y, s.z = s.X[:, 0], s.X[:, 1], np.abs(s.X[:, 2])

    def normals(s, P):
        e = 0.004
        g = np.stack([s.PN.inside(s.c, P + np.eye(3)[i] * e, 0.02) - s.PN.inside(s.c, P - np.eye(3)[i] * e, 0.02) for i in range(3)], -1)
        return g / np.linalg.norm(g, axis=1, keepdims=True)

    def archf(s, P):
        d = np.min([np.where(P[:, 1] > cy, np.hypot(P[:, 0] - cx, P[:, 1] - cy), np.abs(P[:, 0] - cx)) - r for cx, cy, r in s.arch], 0)
        return np.where(np.abs(P[:, 2]) > 0.45, d, 1)

    def smooth(s, k, P):
        """The same place on one smooth panel, so that an edge looked up there does not follow the mesh's steps."""
        Q = P.copy()
        z = np.abs(P[:, 2])
        if s.PN.spec[k]['axis'] == 'z':
            Q[:, 2] = np.maximum(0.2, s.PN.height(s.c, k, P[:, 0], P[:, 1]))
        else:
            Q[:, 1] = s.PN.height(s.c, k, P[:, 0], z)
        return Q

    def cuts(s, near, takes, longest=0.115):
        """near(P): metres to the nearest cut; takes: (role, signed field, where it may be cut)."""
        s.v, s.n, s.t = finer(s.v, s.n, s.t, lambda P: np.minimum(np.abs(s.archf(P)), near(P, s.normals(P))), longest)
        s.v, s.n, s.t, _ = cut(s.v, s.n, s.t, s.archf(s.v))
        for role, f, where in takes:
            s.v, s.n, s.t, i = cut(s.v, s.n, s.t, f(s.v) + np.where(where(s.v, s.n), 0, 1e3))
            s.parts.append((role, i))
        s.parts.append(('skin', s.t))
        print({k: len(x) for k, x in s.parts}, round(time.time() - s.t0, 1))

    def paint(s, tone, base=0.80):
        tone = 1 + (tone - 1) * np.clip((s.archf(s.X) - 0.015) / 0.03, 0, 1)
        shade = 1 - 0.22 * np.clip((0.42 - s.y) / 0.2, 0, 1)
        s.base = base
        s.col = np.repeat((base * tone * shade)[:, None], 3, 1)
        s.mask = np.ones(len(s.X), np.float32)

    def lay(s, ph, names, where, rgb=None, gain=1.0, soft=0.8, P=None, grey=0, on=None, tint=(1, 1, 1)):
        f = nd.map_coordinates(ph.sdf(names), (ph.px(ph.on(s.X if on is None else s.smooth(on, s.X))) - 0.5).T[::-1], order=1, mode='nearest')
        a = np.clip(0.5 - f / soft / 1.6, 0, 1) * where * s.on
        src = np.broadcast_to(np.array(rgb, float), (len(s.X), 3)) if rgb is not None else ph.sample(ph.on(s.X if P is None else P)) * gain * np.array(tint)
        if grey:
            src = src * (1 - grey) + lum(src)[:, None] * grey
        s.over(src, a)

    def over(s, src, a):
        s.col = s.col * (1 - a[:, None]) + src * a[:, None]
        s.mask = s.mask * (1 - a)

    def done(s, ph, hub, R, gain=1.8):
        """The wheel, straightened out of a photograph, then everything written down."""
        col = np.clip(s.col, 0, 1).reshape(W, W, 3)
        mask = (s.mask * s.on).reshape(W, W)
        x0, y0, w, h = s.rect['wheel'][:4]
        u, vv = np.meshgrid((np.arange(w) + 0.5) / w * 2 - 1, 1 - (np.arange(h) + 0.5) / h * 2)
        c = np.array(hub[0]) * [1, 1, ph.side]
        off = np.array(hub[1]) - ph.px(c[None])[0]
        P = np.stack([c[0] + u.ravel() * R, c[1] + vv.ravel() * R, np.full(u.size, c[2])], -1)
        p = ph.px(P) + off - 0.5
        g = lum(np.stack([nd.map_coordinates(ph.im[..., i], [p[:, 1], p[:, 0]], order=1, mode='nearest') for i in range(3)], -1)).reshape(h, w)
        col[y0 : y0 + h, x0 : x0 + w] = np.clip(g * gain, 0, 1)[..., None]
        for k, val in (('plain', s.base), ('dark', 0.012), ('steel', 0.42)):
            if k not in s.rect:
                continue
            x0, y0, w, h = s.rect[k][:4]
            col[y0 - 2 : y0 + h + 2, x0 - 2 : x0 + w + 2] = val
            mask[y0 - 2 : y0 + h + 2, x0 - 2 : x0 + w + 2] = float(k == 'plain')
        img = Image.fromarray((col ** (1 / 2.2) * 255).round().astype('uint8'))
        img.save(f'{s.car}-skin.png')
        mk = Image.fromarray((mask * 255).round().astype('uint8')).convert('RGB')
        mk.save(f'{s.car}-mask.png')
        np.savez(f'{s.car}-parts.npz', v=s.v, n=s.n, **{f'{i}_{k}': x for i, (k, x) in enumerate(s.parts)})
        json.dump(s.rect, open(f'{s.car}-rect.json', 'w'))
        print('s', round(time.time() - s.t0, 1))
        from export import export

        export(s.car, [img, mk])
