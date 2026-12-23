# A car's body as smooth panels, fitted together to measured points and to the outline of the car in every photograph.
import numpy as np
from scipy import ndimage as nd
from scipy.optimize import least_squares
from skimage.measure import marching_cubes
from PIL import Image
from car import raster
from solve import project


def rays(q, W, H, px):
    """Eye and unit direction through each pixel."""
    from car import camera

    f = np.exp(q[4]) * W
    d = (np.asarray(px, float) - [W / 2 + q[8] * W, H / 2 + q[9] * W]) / f
    u = d.copy()
    for _ in range(8):
        u = d / (1 + q[7] * (u**2).sum(-1, keepdims=True))
    a, e, r = np.radians(q[:3])
    n = np.array([np.cos(e) * np.cos(a), np.sin(e), np.cos(e) * np.sin(a)])
    eye = np.array([q[5], q[6], 0]) + n * np.exp(q[3])
    right = np.cross(-n, [0, 1.0, 0])
    right /= np.linalg.norm(right)
    up = np.cross(right, -n)
    right, up = right * np.cos(r) + up * np.sin(r), up * np.cos(r) - right * np.sin(r)
    D = u[:, :1] * right - u[:, 1:] * up - n
    return eye, D / np.linalg.norm(D, axis=1, keepdims=True)


AX = {'z': (0, 1, 2), 'y': (0, 2, 1), 'x': (1, 2, 0)}


def term(p, t, U, V, u, v):
    """One term of a panel: a power of its two coordinates, or the swelling round a wheel (centre, radius, how far it fades)."""
    if len(t) == 2:
        return U ** t[0] * V ** t[1]
    cx, cy, r, w = t
    d = np.where(v > cy, np.hypot(u - cx, v - cy), np.abs(u - cx)) - r
    return np.where(d < 0, 1, np.exp(-((np.maximum(d, 0) / w) ** 2)))


class Panels:
    """Each panel: which axis it is a height along, which side of it is outside, the powers of its two coordinates, their centre and scale."""

    def __init__(s, spec, groups=None):
        s.groups = groups or [list(spec)]
        s.spec = spec
        s.at = {}
        n = 0
        for k, p in spec.items():
            s.at[k] = slice(n, n + len(p['pow']))
            n += len(p['pow'])
        s.n = n

    def value(s, c, k, X):
        p = s.spec[k]
        u, v, w = AX[p['axis']]
        (u0, su), (v0, sv) = p['norm']
        Z = np.abs(X[..., 2])
        U = ((X[..., u] if u != 2 else Z) - u0) / su
        V = ((X[..., v] if v != 2 else Z) - v0) / sv
        W_ = X[..., w] if w != 2 else Z
        a = c[s.at[k]]
        h = 0
        hu = 0
        hv = 0
        if 'free' in p:  # past here the panel lifts clear of the rest of the car
            e, sg = p['free']
            over = np.maximum(0, (X[..., u] - e) * sg)
            U = np.where(over > 0, (e - u0) / su, U)
            h = 0.6 * over
        for t, b in zip(p['pow'], a):
            if len(t) == 4:
                h = h + b * term(p, t, 0, 0, X[..., u], X[..., v])
                continue
            i, j = t
            pu = U**i
            pv = V**j
            h = h + b * pu * pv
            if i:
                hu = hu + b * i * U ** (i - 1) * pv / su
            if j:
                hv = hv + b * j * pu * V ** (j - 1) / sv
        return p['out'] * (W_ - h) / np.sqrt(1 + hu**2 + hv**2)

    def height(s, c, k, u, v):
        p = s.spec[k]
        (u0, su), (v0, sv) = p['norm']
        U = (u - u0) / su
        V = (v - v0) / sv
        return sum(b * term(p, t, U, V, u, v) for t, b in zip(p['pow'], c[s.at[k]]))

    def inside(s, c, X, r=0.0):
        """Below nought inside. The body is one volume or several run together: the lower body and the cabin on it."""
        F = {k: s.value(c, k, X) for k in s.spec}
        out = []
        for g in s.groups:
            f = np.stack([F[k] for k in g])
            m = f.max(0)
            out.append(m + r * np.log(np.exp((f - m) / r).sum(0)) if r > 0 else m)
        if len(out) == 1:
            return out[0]
        f = np.stack(out)
        m = f.min(0)
        q = r * 0.7
        return m - q * np.log(np.exp((m - f) / q).sum(0)) if r > 0 else m


def outline(mask, n=420, skip=()):
    m = nd.binary_fill_holes(mask)
    l, k = nd.label(m)
    m = l == 1 + np.argmax(nd.sum(m, l, range(1, k + 1)))
    g = nd.gaussian_filter(m.astype(float), 6)
    e = np.argwhere(m & ~nd.binary_erosion(m))
    gy, gx = np.gradient(g)
    N = -np.stack([gx[tuple(e.T)], gy[tuple(e.T)]], -1)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    H, W = mask.shape
    ok = (N[:, 1] < 0.35) & (e[:, 1] > 4) & (e[:, 1] < W - 5) & (e[:, 0] > 4) & (e[:, 0] < H - 5)
    for x0, y0, x1, y1 in skip:
        ok &= ~((e[:, 1] > x0) & (e[:, 1] < x1) & (e[:, 0] > y0) & (e[:, 0] < y1))
    e = e[ok][:, ::-1] + 0.5
    e = e[np.lexsort((e[:, 1], e[:, 0]))]
    return e[np.linspace(0, len(e) - 1, min(n, len(e))).astype(int)]


def fitted(panels, points, use, views, prior=0.03, edge=0.012, verbose=True, rounds=10):
    """points: name -> xyz; use: panel -> names or (u-independent) extra xyz; views: list of (camera, W, H, outline pixels)."""
    PT = {k: np.array([points[n] if isinstance(n, str) else n for n in v], float) for k, v in use.items()}
    c0 = np.zeros(panels.n)
    for k, p in panels.spec.items():
        u, v, w = AX[p['axis']]
        (u0, su), (v0, sv) = p['norm']
        X = PT.get(k, np.zeros((0, 3)))
        X = np.abs(X) * np.where(np.arange(3) == 2, 1, np.sign(X)) if len(X) else X
        A = np.stack([term(p, t, (X[:, u] - u0) / su, (X[:, v] - v0) / sv, X[:, u], X[:, v]) for t in p['pow']], -1) if len(X) else np.zeros((0, len(p['pow'])))
        g = np.array(p.get('guess', [0] * len(p['pow'])), float)
        L = np.array([0.02 if sum(t) == 0 or len(t) == 4 else 0.05 * (1 + sum(t)) for t in p['pow']])
        c0[panels.at[k]] = g + np.linalg.lstsq(np.concatenate([A, np.diag(L)]), np.concatenate([X[:, w] - A @ g, np.zeros(len(g))]), rcond=None)[0]
    R = []
    for q, W, H, px in views:
        eye, D = rays(np.array(q), W, H, px)
        d = np.linalg.norm(eye - [0, 0.7, 0])
        t = np.linspace(max(0.3, d - 2.7), d + 2.7, 150)
        R.append(eye + D[:, None] * t[None, :, None])
    X = np.concatenate(R) if R else None
    stiff = np.concatenate([[p.get('stiff', 1) * (0.3 if len(t) == 4 or sum(t) <= 1 else 1) for t in p['pow']] for p in panels.spec.values()])
    c = c0
    # Where each ray comes nearest the body is found anew each round; between rounds only that one place on it is followed.
    for _ in range(rounds):
        if X is not None:
            at = X[np.arange(len(X)), panels.inside(c, X, edge).argmin(1)]

        def res(c):
            r = [panels.value(c, k, x) / 0.006 for k, x in PT.items() if len(x)]
            if X is not None:
                r.append(np.arctan(panels.inside(c, at, edge) / 0.06) * 0.06 / 0.012 * 0.5)
            r.append((c - c0) * stiff / prior)
            return np.concatenate(r)

        s = least_squares(res, c, loss='soft_l1', f_scale=1.5, max_nfev=8)
        c = s.x
    if verbose:
        for k, x in PT.items():
            print(f'{k:9s} mm', np.round(panels.value(s.x, k, x) * 1000).astype(int).tolist())
        if X is not None:
            m = panels.inside(s.x, X, edge).min(1)
            i = 0
            for q, W, H, px in views:
                a = m[i : i + len(px)]
                i += len(px)
                print('outline mm: median', round(float(np.median(np.abs(a)) * 1000), 1), '90%', round(float(np.quantile(np.abs(a), 0.9) * 1000), 1))
    return s.x


G = 0.0125


def solid(panels, c, box, edge=0.012, step=G):
    """The body's surface as triangles. Only its right half is worked out; the left is its mirror."""
    (x0, x1), (y0, y1), (_, z1) = box
    gx = np.arange(x0, x1 + step / 2, step, np.float32)
    gy = np.arange(y0, y1 + step / 2, step, np.float32)
    gz = np.arange(0, z1 + step / 2, step, np.float32)
    f = np.concatenate([panels.inside(c.astype(np.float32), np.stack(np.meshgrid(a, gy, gz, indexing='ij'), -1), edge) for a in np.array_split(gx, 12)])
    f = np.concatenate([f[:, :, :0:-1], f], 2)
    v, t, n, _ = marching_cubes(np.clip(f, -0.1, 0.1), 0, spacing=(step,) * 3, gradient_direction='ascent')
    return v + [gx[0], gy[0], -gz[-1]], t.astype(np.int64)


def overlay(photo, V, T, q, file):
    im = np.array(Image.open(photo).convert('RGB')).astype(float)
    H, W = im.shape[:2]
    p, z = project(np.array(q), W, H, V)
    t, _, _, _ = raster(p, z, T, W, H)
    on = t >= 0
    n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    sh = 80 + 150 * np.abs(n @ np.array([0.4, 0.8, 0.45]))
    o = im.copy()
    o[on] = sh[t[on]][:, None] * [1, 0.85, 0.6]
    line = on ^ nd.binary_erosion(on, iterations=2)
    im[line] = [255, 0, 60]
    Image.fromarray(np.concatenate([im, o], 1).astype('uint8')).resize((1920, round(H / W * 960))).save(file, quality=88)
