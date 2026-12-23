# Bakes photographs onto a fitted body and cuts it into the walk's roles; writes a GLB for tools/car-models/process.mjs.
import json, struct, io
import numpy as np
from scipy import ndimage as nd
from PIL import Image, ImageDraw
import fast_simplification as fs
from solve import project
from car import raster


class Photo:
    def __init__(s, file, q, neutral=None):
        im = Image.open(file).convert('RGB')
        s.im = (np.array(im).astype(np.float32) / 255) ** 2.2
        s.H, s.W = s.im.shape[:2]
        s.q = np.array(q)
        s.poly = {}
        s.kept = {}
        if neutral is not None:  # a patch that ought to be grey
            x0, y0, x1, y1 = neutral
            m = np.median(s.im[y0:y1, x0:x1].reshape(-1, 3), 0)
            s.im *= m.mean() / m

    def px(s, X):
        return project(s.q, s.W, s.H, X)[0]

    def sample(s, X, sigma=0):
        p = s.px(X) - 0.5
        im = s.im if sigma <= 0 else np.stack([nd.gaussian_filter(s.im[..., i], sigma) for i in range(3)], -1)
        return np.stack([nd.map_coordinates(im[..., i], [p[:, 1], p[:, 0]], order=1, mode='nearest') for i in range(3)], -1)

    def mark(s, name, *polys):
        s.poly.setdefault(name, []).extend([np.array(p, float) for p in polys])

    def sdf(s, names):
        """Pixels from the outline of what is marked, below nought inside."""
        if names in s.kept:
            return s.kept[names]
        P = [p for n in names.split() for p in s.poly.get(n, [])]
        out = np.full((s.H, s.W), 160.0, np.float32)
        if P:  # worked out only round what is marked
            A = np.concatenate(P)
            x0, y0 = np.maximum(A.min(0) - 160, 0).astype(int)
            x1, y1 = np.minimum(A.max(0) + 160, [s.W, s.H]).astype(int)
            m = Image.new('L', (x1 - x0, y1 - y0))
            d = ImageDraw.Draw(m)
            for p in P:
                d.polygon([(x - x0, y - y0) for x, y in p], fill=255)
            a = np.array(m) > 127
            out[y0:y1, x0:x1] = np.minimum(nd.distance_transform_edt(~a) - nd.distance_transform_edt(a), 160)
        s.kept[names] = out
        return out

    def field(s, names, X):
        p = s.px(X) - 0.5
        return nd.map_coordinates(s.sdf(names), [p[:, 1], p[:, 0]], order=1, mode='nearest')


CH = {'left': (0, 1, 2, -1), 'side': (0, 1, 2, 1), 'top': (0, 2, 1, 1), 'front': (2, 1, 0, 1), 'rear': (2, 1, 0, -1)}


class Atlas:
    """Four charts, each the body seen straight on, and the wheel's; the left and the right of the car share them."""

    def __init__(s, V, T, rects, size=1024):
        s.size = size
        s.rects = rects
        s.X = np.full((size, size, 3), np.nan)
        s.chart = np.zeros((size, size), np.int8) - 1
        for k, (x, y, w, h, (a0, a1), (b0, b1)) in rects.items():
            if k not in CH:
                continue
            i = ['side', 'top', 'front', 'rear', 'left'].index(k)
            u, v, ax, sg = CH[k]
            P = np.stack([(V[:, u] - a0) / (a1 - a0) * w, (b1 - V[:, v]) / (b1 - b0) * h], -1)
            t, _, _, d = raster(P, -sg * V[:, ax], T, w, h)
            D = -sg * d.astype(float)
            D[t < 0] = np.nan
            miss = np.isnan(D)
            ix = nd.distance_transform_edt(miss, return_distances=False, return_indices=True)
            D = D[tuple(ix)]
            gx = a0 + (np.arange(w) + 0.5) / w * (a1 - a0)
            gy = b1 - (np.arange(h) + 0.5) / h * (b1 - b0)
            G = np.zeros((h, w, 3))
            G[..., u] = gx[None]
            G[..., v] = gy[:, None]
            G[..., ax] = D
            s.X[y : y + h, x : x + w] = G
            s.chart[y : y + h, x : x + w] = i

    def uv(s, k, P):
        x, y, w, h, (a0, a1), (b0, b1) = s.rects[k]
        u, v, _, _ = CH[k]
        A = np.abs(P[:, u]) if u == 2 else P[:, u]
        B = np.abs(P[:, v]) if v == 2 else P[:, v]
        return np.stack([(x + np.clip((A - a0) / (a1 - a0), 0, 1) * w) / s.size, (y + np.clip((b1 - B) / (b1 - b0), 0, 1) * h) / s.size], -1)


def cut(V, N, T, f):
    """Splits a mesh along f = 0. Gives the grown vertices, and the triangles outside and inside."""
    V = list(V)
    N = list(N)
    f = list(f)
    made = {}
    out = []
    ins = []

    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in made:
            t = f[a] / (f[a] - f[b])
            made[k] = len(V)
            V.append(V[a] + (V[b] - V[a]) * t)
            n = N[a] + (N[b] - N[a]) * t
            N.append(n / np.linalg.norm(n))
            f.append(0.0)
        return made[k]

    for tri in T:
        s = [f[i] > 0 for i in tri]
        n = sum(s)
        if n == 3:
            out.append(tri)
            continue
        if n == 0:
            ins.append(tri)
            continue
        lone = s.index(n == 1)
        a, b, c = tri[lone], tri[(lone + 1) % 3], tri[(lone + 2) % 3]
        p, q = mid(a, b), mid(a, c)
        one, two = (out, ins) if n == 1 else (ins, out)
        one.append([a, p, q])
        two += [[p, b, c], [p, c, q]]
    return np.array(V), np.array(N), np.array(out, np.int64).reshape(-1, 3), np.array(ins, np.int64).reshape(-1, 3)


def finer(V, N, T, near, longest, rounds=6):
    """Halves the long edges of the triangles that near(points) says are close to a cut, neighbours in step."""
    V = list(map(np.asarray, V))
    N = list(map(np.asarray, N))
    for _ in range(rounds):
        A = np.array(V)
        E = np.stack([T, np.roll(T, -1, 1)], -1)
        L = np.linalg.norm(A[E[..., 0]] - A[E[..., 1]], axis=-1)
        d = near(A)
        lim = np.maximum(longest, 3 * np.minimum(d[E[..., 0]], d[E[..., 1]]))
        m = L > lim
        m &= L >= L.max(1, keepdims=True) * 0.6
        if not m.any():
            break
        marked = {(min(a, b), max(a, b)) for a, b in E[m]}
        made = {}
        out = []

        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in made:
                made[k] = len(V)
                V.append((V[a] + V[b]) / 2)
                n = N[a] + N[b]
                N.append(n / (np.linalg.norm(n) + 1e-12))
            return made[k]

        for a, b, c in T:
            h = [(min(p, q), max(p, q)) in marked for p, q in ((a, b), (b, c), (c, a))]
            k = sum(h)
            if k == 0:
                out.append((a, b, c))
                continue
            if k == 3:
                x, y, z = mid(a, b), mid(b, c), mid(c, a)
                out += [(a, x, z), (x, b, y), (z, y, c), (x, y, z)]
                continue
            while not h[0] or (k == 2 and h[2]):
                a, b, c = b, c, a
                h = h[1:] + h[:1]
            x = mid(a, b)
            if k == 1:
                out += [(a, x, c), (x, b, c)]
            else:
                y = mid(b, c)
                out += [(a, x, c), (x, b, y), (x, y, c)]
        T = np.array(out, np.int64)
    return np.array(V), np.array(N), T


def slim(V, T, target, agg=3):
    v, t = fs.simplify(V.astype(np.float32), T.astype(np.int32), target_count=target, agg=agg)
    return v.astype(float), t.astype(np.int64)


def glb(path, meshes, images):
    """meshes: [(node, material, V, N, UV, T)], materials: name -> dict(color=image index, mask=image index, factor)."""
    buf = bytearray()
    views = []
    acc = []

    def view(b, target=None):
        while len(buf) % 4:
            buf.append(0)
        views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(b), **({'target': target} if target else {})})
        buf.extend(b)
        return len(views) - 1

    def ac(a, ty, ct, tg, mm=False):
        acc.append(
            {
                'bufferView': view(a.tobytes(), tg),
                'componentType': ct,
                'count': len(a),
                'type': ty,
                **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if mm else {}),
            }
        )
        return len(acc) - 1

    mats = []
    idx = {}
    nodes = []
    gm = []
    for node, mat, V, N, U, T in meshes:
        if mat['name'] not in idx:
            pb = {'baseColorFactor': mat.get('factor', [1, 1, 1, 1]), 'metallicFactor': 0, 'roughnessFactor': mat.get('rough', 0.6)}
            if 'color' in mat:
                pb['baseColorTexture'] = {'index': mat['color']}
            m = {'name': mat['name'], 'pbrMetallicRoughness': pb}
            if 'mask' in mat:
                m['emissiveTexture'] = {'index': mat['mask']}
            idx[mat['name']] = len(mats)
            mats.append(m)
        used, inv = np.unique(T, return_inverse=True)
        T = inv.reshape(-1, 3)
        gm.append(
            {
                'name': node,
                'primitives': [
                    {
                        'attributes': {
                            'POSITION': ac(V[used].astype(np.float32), 'VEC3', 5126, 34962, True),
                            'NORMAL': ac(N[used].astype(np.float32), 'VEC3', 5126, 34962),
                            'TEXCOORD_0': ac(U[used].astype(np.float32), 'VEC2', 5126, 34962),
                        },
                        'indices': ac(T.astype(np.uint32).ravel(), 'SCALAR', 5125, 34963),
                        'material': idx[mat['name']],
                    }
                ],
            }
        )
        nodes.append({'name': node, 'mesh': len(gm) - 1})
    ims = []
    for im in images:
        b = io.BytesIO()
        im.save(b, 'PNG')
        ims.append({'bufferView': view(b.getvalue()), 'mimeType': 'image/png'})
    while len(buf) % 4:
        buf.append(0)
    g = {
        'asset': {'version': '2.0'},
        'scene': 0,
        'scenes': [{'nodes': list(range(len(nodes)))}],
        'nodes': nodes,
        'meshes': gm,
        'materials': mats,
        'accessors': acc,
        'bufferViews': views,
        'buffers': [{'byteLength': len(buf)}],
        'images': ims,
        'textures': [{'source': i} for i in range(len(ims))],
    }
    j = json.dumps(g).encode()
    j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(
        struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(buf))
        + struct.pack('<I4s', len(j), b'JSON')
        + j
        + struct.pack('<I4s', len(buf), b'BIN\0')
        + bytes(buf)
    )
