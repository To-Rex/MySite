# Puts a baked car together: every part with its place in the atlas, the wheels on their axles, the arches lined.
import json, numpy as np
from bake import CH


def wheel(S, rect, R=0.317, w=0.19, seg=40):
    """The wheel: a tread, a shoulder and a face a little dished, all of the photograph's."""
    prof = [
        (R * 0.93, -w / 2, 0.93),
        (R, -w / 2 + 0.02, 0.99),
        (R, w / 2 - 0.03, 0.99),
        (R * 0.965, w / 2 - 0.004, 0.955),
        (R * 0.86, w / 2 + 0.004, 0.86),
        (R * 0.70, w / 2, 0.70),
        (R * 0.655, w / 2 - 0.012, 0.655),
        (R * 0.60, w / 2 - 0.03, 0.6),
        (R * 0.2, w / 2 - 0.02, 0.2),
        (0.0001, w / 2 - 0.018, 0),
    ]
    x, y, ww, h = rect[:4]
    V = []
    U = []
    for r, z, tr in prof:
        for a in np.arange(seg + 1) / seg * 2 * np.pi:
            V.append((r * np.cos(a), r * np.sin(a), z))
            q = tr * 0.317 / 0.325
            U.append(((x + (0.5 + q * np.cos(a) * 0.5) * ww) / S, (y + (0.5 - q * np.sin(a) * 0.5) * h) / S))
    T = []
    for i in range(len(prof) - 1):
        for j in range(seg):
            a = i * (seg + 1) + j
            b = a + seg + 1
            T += [[a, b, a + 1], [a + 1, b, b + 1]]
    V = np.array(V)
    T = np.array(T, np.int64)
    N = np.zeros_like(V)
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    if f[seg * 6 :, 2].mean() < 0:
        T = T[:, [0, 2, 1]]
        f = -f
    for k in range(3):
        np.add.at(N, T[:, k], f)
    rr = np.arange(len(prof)) * (seg + 1)
    for i in rr:
        m = N[i] + N[i + seg]
        N[i] = N[i + seg] = m
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    return V, N, np.array(U), T


def uvof(rects, k, P, S=1024):
    x, y, w, h, (a0, a1), (b0, b1) = rects[k]
    u, v, _, _ = CH[k]
    A = np.abs(P[:, u]) if u == 2 else P[:, u]
    B = np.abs(P[:, v]) if v == 2 else P[:, v]
    return np.stack([(x + np.clip((A - a0) / (a1 - a0) * w, 0.5, w - 0.5)) / S, (y + np.clip((b1 - B) / (b1 - b0) * h, 0.5, h - 0.5)) / S], -1)


def spread(V, N, T, rects, floor, S=1024):
    """Gives each triangle the chart that sees it best; corners shared between charts are doubled."""
    n = N[T].mean(1)
    c = V[T].mean(1)
    a = np.abs(n)
    k = np.where((a[:, 2] >= a[:, 1] * 0.9) & (a[:, 2] >= a[:, 0] * 0.75), 0, np.where(a[:, 1] > a[:, 0] * 1.15, 1, np.where(n[:, 0] > 0, 2, 3)))
    k = np.where((k > 1) & (np.abs(c[:, 0]) < 1.75) & (np.abs(c[:, 2]) > 0.6), 0, k)  # a swelling round a wheel is the side's
    k = np.where((k == 1) & (n[:, 1] < 0), 9, k)
    k = np.where((k == 0) & (c[:, 2] < 0), 4, k) if 'left' in rects else k
    VV = []
    NN = []
    UU = []
    TT = []
    o = 0
    for i, name in enumerate(('side', 'top', 'front', 'rear', 'left')):
        t = T[k == i]
        if len(t):
            used, inv = np.unique(t, return_inverse=True)
            VV.append(V[used])
            NN.append(N[used])
            UU.append(uvof(rects, name, V[used], S))
            TT.append(inv.reshape(-1, 3) + o)
            o += len(used)
    return np.concatenate(VV), np.concatenate(NN), np.concatenate(UU), np.concatenate(TT), T[k == 9]


def liners(arch, reach, low, zin=0.42, seg=20):
    V = []
    N = []
    T = []
    for cx, cy, r in arch:
        r = r + 0.004
        e = np.arcsin(min(0.9, (cy - low) / r))
        A = np.linspace(-e, np.pi + e, seg + 1)
        for s in (-1, 1):
            o = len(V)
            P = [(cx + r * np.cos(a), cy + r * np.sin(a)) for a in A]
            for z in (0, zin):
                for x, y in P:
                    V.append((x, y, s * (z if z else reach(x, y) - 0.012)))
                    N.append((-(x - cx) / r, -(y - cy) / r, 0))
            n = seg + 1
            for j in range(seg):
                a, b, c, d = o + j, o + j + 1, o + n + j, o + n + j + 1
                T += [[a, b, c], [b, d, c]] if s < 0 else [[a, c, b], [b, c, d]]
            q = len(V)
            V.append((cx, cy, s * zin))
            N.append((0, 0, s))
            for x, y in P:
                V.append((x, y, s * zin))
                N.append((0, 0, s))
            for j in range(seg):
                T.append([q, q + 1 + j, q + 2 + j] if s > 0 else [q, q + 2 + j, q + 1 + j])
    return np.array(V, float), np.array(N, float), np.array(T, np.int64)


def box(x0, x1, y0, y1, z):
    V = []
    N = []
    T = []
    for n, q in (
        ((1, 0, 0), [(x1, y0, -z), (x1, y1, -z), (x1, y1, z), (x1, y0, z)]),
        ((-1, 0, 0), [(x0, y0, z), (x0, y1, z), (x0, y1, -z), (x0, y0, -z)]),
        ((0, 1, 0), [(x0, y1, -z), (x0, y1, z), (x1, y1, z), (x1, y1, -z)]),
        ((0, 0, 1), [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]),
        ((0, 0, -1), [(x1, y0, -z), (x0, y0, -z), (x0, y1, -z), (x1, y1, -z)]),
    ):
        b = len(V)
        V += q
        N += [n] * 4
        T += [[b, b + 1, b + 2], [b, b + 2, b + 3]]
    return np.array(V, float), np.array(N, float), np.array(T, np.int64)


def assemble(car):
    mod = __import__(f'{car}_setup')
    R = json.load(open(f'{car}-rect.json'))
    z = np.load(f'{car}-parts.npz')
    v, n = z['v'], z['n']
    out = []
    S = getattr(mod, 'SIZE', 1024)
    dark = np.array([[(R['dark'][0] + 20) / S, (R['dark'][1] + 20) / S]])
    plain = np.array([[(R['plain'][0] + 20) / S, (R['plain'][1] + 20) / S]])
    for k in z.files:
        if k in 'vn':
            continue
        role = k.split('_', 1)[1]
        t = z[k]
        if not len(t):
            continue
        V, N, U, T, under = spread(v, n, t, R, mod.FLOOR, S)
        out.append((role, V, N, U, T))
        under = under[~((n[under].mean(1)[:, 1] < -0.75) & (v[under].mean(1)[:, 1] < 0.36))]
        if len(under):
            out.append(('trim', v, n, np.repeat(dark, len(v), 0), under))
    LV, LN, LT = liners(mod.ARCH, mod.reach, mod.FLOOR + 0.035)
    out.append(('trim', LV, LN, np.repeat(dark, len(LV), 0), LT))
    BV, BN, BT = box(*mod.CABIN)
    out.append(('cabin', BV, BN, np.repeat(dark, len(BV), 0), BT))
    BV, BN, BT = box(*mod.PAN)
    out.append(('trim', BV, BN, np.repeat(dark, len(BV), 0), BT))
    for role, V, N, U, T in mod.extras(plain, dark):
        out.append((role, V, N, U, T))
    WV, WN, WU, WT = wheel(S, R['wheel'], *mod.WHEEL, 28)
    rubber = np.hypot(WV[WT][..., 0], WV[WT][..., 1]).mean(1) > mod.WHEEL[0] * mod.RIM
    wheels = []
    for x in mod.AXLES:
        for s in (1, -1):
            r = np.array([s, 1, s])
            P = WV * r + [x, mod.WHEEL[0] - 0.012, s * mod.TRACK / 2]
            wheels += [('tyre', P, WN * r, WU, WT[rubber]), ('rim', P, WN * r, WU, WT[~rubber])]

    def facing(V, N, T):
        return np.where(((np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]) * N[T].mean(1)).sum(1) < 0)[:, None], T[:, [0, 2, 1]], T)

    out, wheels = [[(r, V, N, U, facing(V, N, T)) for r, V, N, U, T in q] for q in (out, wheels)]
    return out + wheels, out


def ball(c, r, p=0.75, nu=10, nv=6):
    """A rounded box: a mirror's shell."""
    V = []
    T = []
    f = lambda a: np.sign(a) * np.abs(a) ** p
    for i in range(nv + 1):
        b = -np.pi / 2 + np.pi * i / nv
        for j in range(nu + 1):
            a = 2 * np.pi * j / nu
            V.append((c[0] + r[0] * f(np.cos(b)) * f(np.cos(a)), c[1] + r[1] * f(np.sin(b)), c[2] + r[2] * f(np.cos(b)) * f(np.sin(a))))
    for i in range(nv):
        for j in range(nu):
            a = i * (nu + 1) + j
            b = a + nu + 1
            T += [[a, b, a + 1], [a + 1, b, b + 1]]
    V = np.array(V)
    N = (V - c) / np.array(r) ** 2
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    return V, N, np.array(T, np.int64)
