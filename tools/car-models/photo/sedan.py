# The panels every car here is fitted with; a car says only where they lie.
def panels(hood=(1.6, 0.6), screen=(0.75, 0.4), roof=(-0.4, 0.7), back=(-1.4, 0.4), lid=(-1.9, 0.3), guess={}):
    G = dict(low=0.85, up=0.79, hood=1.0, screen=1.25, roof=1.5, back=1.3, lid=1.12, front=2.25, rear=-2.19, belt=1.04, floor=0.235)
    G.update(guess)
    return dict(
        low=dict(
            axis='z',
            out=1,
            norm=((0, 2), (0.65, 0.4)),
            pow=[(0, 0), (1, 0), (2, 0), (3, 0), (4, 0), (6, 0), (0, 1), (0, 2), (0, 3), (1, 1), (2, 1), (4, 1), (1, 2), (2, 2)],
            guess=[G['low']] + [0] * 13,
        ),
        up=dict(
            axis='z', out=1, norm=((0, 1.5), (1.05, 0.4)), pow=[(0, 0), (1, 0), (2, 0), (0, 1), (0, 2), (1, 1), (2, 1)], guess=[G['up'], 0, 0, -0.17, 0, 0, 0]
        ),
        hood=dict(
            axis='y', out=1, norm=(hood, (0, 0.8)), pow=[(0, 0), (1, 0), (2, 0), (0, 2), (0, 4), (1, 2)], guess=[G['hood'], -0.08, -0.02, -0.03, -0.03, 0]
        ),
        screen=dict(axis='y', out=1, norm=(screen, (0, 0.7)), pow=[(0, 0), (1, 0), (2, 0), (0, 2), (1, 2), (0, 4)], guess=[G['screen'], -0.2, 0, -0.03, 0, 0]),
        roof=dict(
            axis='y',
            out=1,
            norm=(roof, (0, 0.6)),
            pow=[(0, 0), (1, 0), (2, 0), (3, 0), (0, 2), (0, 4), (1, 2)],
            guess=[G['roof'], 0, -0.03, 0, -0.03, -0.03, 0],
        ),
        back=dict(axis='y', out=1, norm=(back, (0, 0.7)), pow=[(0, 0), (1, 0), (2, 0), (0, 2), (1, 2), (0, 4)], guess=[G['back'], 0.2, 0, -0.03, 0, 0]),
        lid=dict(axis='y', out=1, norm=(lid, (0, 0.7)), pow=[(0, 0), (1, 0), (2, 0), (0, 2), (1, 2), (0, 4)], guess=[G['lid'], 0.03, 0, -0.03, 0, 0]),
        front=dict(
            axis='x',
            out=1,
            norm=((0.6, 0.3), (0, 0.8)),
            pow=[(0, 0), (1, 0), (2, 0), (3, 0), (0, 2), (0, 4), (0, 6), (1, 2), (2, 2), (1, 4)],
            guess=[G['front'], 0, -0.03, 0, -0.1, -0.1, -0.2, 0, 0, 0],
        ),
        rear=dict(
            axis='x',
            out=-1,
            norm=((0.75, 0.35), (0, 0.8)),
            pow=[(0, 0), (1, 0), (2, 0), (3, 0), (0, 2), (0, 4), (0, 6), (1, 2), (2, 2), (1, 4)],
            guess=[G['rear'], 0, 0.03, 0, 0.05, 0.05, 0.15, 0, 0, 0],
        ),
        belt=dict(axis='y', out=1, norm=((0, 1.2), (0, 0.8)), pow=[(0, 0), (1, 0), (2, 0), (4, 0)], guess=[G['belt'], 0, 0.02, 0.05]),
        floor=dict(axis='y', out=-1, norm=((0, 2), (0, 0.8)), pow=[(0, 0), (1, 0), (2, 0), (4, 0)], guess=[G['floor'], 0, 0, 0.04], stiff=1),
    )


GROUPS = [['low', 'belt', 'hood', 'lid', 'front', 'rear', 'floor'], ['low', 'up', 'roof', 'screen', 'back', 'floor', 'front', 'rear']]


def fit(name, spec, use, files, skip, groups=GROUPS, n=260, zmax=1.05):
    import json, time, numpy as np
    from PIL import Image
    from panels import Panels, outline, fitted, solid, overlay

    sol = json.load(open(f'{name}-solved.json'))
    t = time.time()
    P = Panels(spec, groups)
    views = []
    for k in files:
        m = np.array(Image.open(f'cut/{k}.png'))[..., 3] > 127
        views.append((sol['cams'][k], m.shape[1], m.shape[0], outline(m, n, skip.get(k, ()))))
    c = fitted(P, sol['points'], use, views, rounds=7)
    np.save(f'{name}-c.npy', c)
    print('s', round(time.time() - t, 1))
    V, T = solid(P, c, ((-2.5, 2.5), (0.05, 1.8), (-zmax, zmax)))
    print(V.min(0).round(3), V.max(0).round(3), len(T))
    np.savez(f'{name}-mesh.npz', V=V, T=T)
    for k, f in files.items():
        overlay(f, V, T, sol['cams'][k], f'look-{k}.jpg')
    print('s', round(time.time() - t, 1))
