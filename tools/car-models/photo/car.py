# What the photograph tools share: a rasterizer, a camera, points in the walk's frame (+x forward, +y up, +z the car's right).
import numpy as np
from numba import njit


@njit(cache=True)
def raster(P, Z, T, W, H):
    """Nearest triangle at each pixel: its index, two barycentrics, its depth. P in pixels; Z grows away."""
    tri = np.full((H, W), -1, np.int32)
    dep = np.full((H, W), np.inf, np.float32)
    b1 = np.zeros((H, W), np.float32)
    b2 = np.zeros((H, W), np.float32)
    for t in range(len(T)):
        a, b, c = T[t]
        x0, y0 = P[a]
        x1, y1 = P[b]
        x2, y2 = P[c]
        if not (np.isfinite(x0 + x1 + x2 + y0 + y1 + y2)):
            continue
        d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(d) < 1e-12:
            continue
        lo, hi = max(0, int(np.floor(min(x0, x1, x2)))), min(W - 1, int(np.ceil(max(x0, x1, x2))))
        lo2, hi2 = max(0, int(np.floor(min(y0, y1, y2)))), min(H - 1, int(np.ceil(max(y0, y1, y2))))
        for y in range(lo2, hi2 + 1):
            for x in range(lo, hi + 1):
                px, py = x + 0.5 - x0, y + 0.5 - y0
                u = (px * (y2 - y0) - (x2 - x0) * py) / d
                v = ((x1 - x0) * py - px * (y1 - y0)) / d
                if u < -1e-4 or v < -1e-4 or u + v > 1.0001:
                    continue
                z = Z[a] * (1 - u - v) + Z[b] * u + Z[c] * v
                if z < dep[y, x]:
                    dep[y, x] = z
                    tri[y, x] = t
                    b1[y, x] = u
                    b2[y, x] = v
    return tri, b1, b2, dep


def camera(q, W, H):
    """q: azimuth and height of the eye (degrees), roll, log distance, log focal over width, what it looks at (x, y). Returns project(points) -> pixels, depth; and the eye."""
    az, el, roll, ld, lf, tx, ty = q
    a, e, r = np.radians([az, el, roll])
    d = np.exp(ld)
    f = np.exp(lf) * W
    n = np.array([np.cos(e) * np.cos(a), np.sin(e), np.cos(e) * np.sin(a)])  # from the car to the eye; az 0 is dead ahead, 90 the car's right
    at = np.array([tx, ty, 0.0])
    eye = at + n * d
    right = np.cross(-n, [0, 1.0, 0])
    right /= np.linalg.norm(right)
    up = np.cross(right, -n)
    right, up = right * np.cos(r) + up * np.sin(r), up * np.cos(r) - right * np.sin(r)

    def project(X):
        v = X - eye
        z = v @ (-n)
        return np.stack([W / 2 + f * (v @ right) / z, H / 2 - f * (v @ up) / z], -1), z

    return project, eye
