# Where each photograph was taken from and where each marked point is, solved together. Left and right mirror each other.
import json, sys
import numpy as np
from scipy.optimize import least_squares
from car import camera


def project(q, W, H, X):
    pr, _ = camera(q[:7], W, H)
    p, z = pr(X)
    c = np.array([W / 2, H / 2])
    f = np.exp(q[4]) * W
    d = (p - c) / f
    r2 = (d**2).sum(-1, keepdims=True)
    return c + d * (1 + q[7] * r2) * f + np.array([q[8], q[9]]) * W, z


def solve(car, verbose=True):
    ph = car['photos']
    names = sorted({n[:-2] if n[-2:] in ('_L', '_R') else n for p in ph.values() for n in p['marks']})
    keys = list(ph)
    fixed = car['fixed']
    free = [n for n in names if n not in fixed or None in fixed[n]]
    centre = set(car.get('centre', []))
    K = len(keys)
    # unknown coordinates of each point
    slots = [(n, k) for n in free for k in range(3) if not (n in fixed and fixed[n][k] is not None) and not (k == 2 and n in centre)]
    start = car['start']
    dflt = [0, 0.7, 0.6]
    x0 = np.array([v for k in keys for v in (list(ph[k]['q']) + [0, 0, 0])] + [start.get(n, dflt)[k] for n, k in slots], float)

    def points(x):
        P = {n: [0 if (k == 2 and n in centre) else (fixed.get(n, [None] * 3)[k]) for k in range(3)] for n in names}
        for (n, k), v in zip(slots, x[K * 10 :]):
            P[n][k] = v
        return {n: np.array(v, float) for n, v in P.items()}

    obs = []
    for i, k in enumerate(keys):
        for n, m in ph[k]['marks'].items():
            b, s = (n[:-2], -1 if n[-2:] == '_L' else 1) if n[-2:] in ('_L', '_R') else (n, -1)
            obs.append((i, b, 1 if b in centre else s, m[0], m[1], m[2] if len(m) > 2 else 1))
    sc = np.array([0.1, 0.1, 0.05, 0.05, 0.05, 0.05, 0.05, 0.02, 0.01, 0.01] * K + [0.05] * len(slots))

    def res(y, full=False):
        x = x0 + y * sc
        P = points(x)
        r = []
        e = []
        for i, k in enumerate(keys):
            q = x[i * 10 : i * 10 + 10]
            o = [a for a in obs if a[0] == i]
            X = np.array([P[a[1]] * [1, 1, a[2]] for a in o])
            p, z = project(q, ph[k]['W'], ph[k]['H'], X)
            d = (p - np.array([a[3:5] for a in o])) / ph[k]['W'] * 1920 / 3 * np.array([a[5] for a in o])[:, None]
            r.append(d.ravel())
            e += [(k, a[1], a[2], *np.round(d_ * 3, 1)) for a, d_ in zip(o, d)]
        r.append(np.concatenate([[x[i * 10 + 7] / 0.05, x[i * 10 + 8] / 0.02, x[i * 10 + 9] / 0.02] for i in range(K)]))
        for n, v, w in car.get('prior', []):
            r.append((P[n] - np.where([a is None for a in v], P[n], [a or 0 for a in v])) / w)
        for a, b, dv, w in car.get('apart', []):
            r.append((P[a] - P[b] - dv) / w)
        r = np.concatenate(r)
        return (r, e, P, x) if full else r

    y = np.zeros(len(x0))
    for loss in ('soft_l1', 'soft_l1'):
        s = least_squares(res, y, loss=loss, f_scale=1.5, max_nfev=400)
        y = s.x
    r, e, P, x = res(y, True)
    if verbose:
        print('cost', round(s.cost, 1), 'obs', len(obs))
        for i, k in enumerate(keys):
            print(
                k, np.round(x[i * 10 : i * 10 + 10], 3).tolist(), 'rms px', round(float(np.sqrt(np.mean([a[3] ** 2 + a[4] ** 2 for a in e if a[0] == k]))), 1)
            )
        for a in sorted(e, key=lambda a: -np.hypot(a[3], a[4]))[:18]:
            print('  ', a)
        for n in sorted(P, key=lambda n: -P[n][0]):
            print(f'   {n:12s}', np.round(P[n], 3).tolist())
    return {k: x[i * 10 : i * 10 + 10].tolist() for i, k in enumerate(keys)}, {n: v.tolist() for n, v in P.items()}
