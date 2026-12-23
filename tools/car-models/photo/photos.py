# Fetches a car's photographs from Wikimedia Commons and cuts the car out of each: python photos.py <car>
# Only CC0 and CC BY ones. Whose they are is in src/content/carModels.ts; those marked * were only measured, and nothing of them is in a car.
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

PHOTOS = {
    'cobalt': {
        '007': '2016 Ravon R4 silver rear.jpg',
        '008': '2017 Ravon R4 rear.jpg',
        '014': 'Ravon R4 blue front.jpg',  # *
        '021': '2017 Ravon R4 front.jpg',
    },
    'gentra': {
        '023': 'Moscow, Chevrolet Lacetti sedan, Aug 2025 01.jpg',
        '049': '2014 Daewoo Gentra white front.jpg',  # *
        '056': 'Daewoo Gentra J200 beige rear.jpg',
        '060': 'Daewoo Gentra J200 white front.jpg',
    },
    'byd': {
        '130': 'BYD Seal U DM-i (2025) (54725601813).jpg',
        '136': 'BYD Seal U EV 155326.jpg',
        '139': 'BYD Seal U DM-i (2025) (54719728109).jpg',
    },
    'bus': {
        '202': 'Yutong ZK6126BEVG. Tashkent. Chimkent str. 02.jpg',
        '203': 'Yutong bus in Tashkent.jpg',
        '204': 'Yutong E12LF Reims.jpg',
    },
}
# The marks are in pixels, so a photograph has to come at the width it was marked at.
WIDTH = {'130': 3840}
API = 'https://commons.wikimedia.org/w/api.php?'


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'car-photographs/1.0'}), timeout=60).read()


def fetch(key, title):
    ask = dict(action='query', format='json', titles='File:' + title, prop='imageinfo', iiprop='url', iiurlwidth=WIDTH.get(key, 1920))
    page = next(iter(json.loads(get(API + urllib.parse.urlencode(ask)))['query']['pages'].values()))
    Path(f'photos/{key}.jpg').write_bytes(get(page['imageinfo'][0]['thumburl']))


def cut(key, session):
    """The one car, without the street: the largest piece of what rembg finds."""
    import numpy as np
    from PIL import Image
    from rembg import remove
    from scipy import ndimage as nd

    im = Image.open(f'photos/{key}.jpg').convert('RGB')
    m = np.array(remove(im, session=session, only_mask=True, post_process_mask=False)).astype(float) / 255
    lab, n = nd.label(m > 0.5)
    if n > 1:
        keep = lab == 1 + int(np.argmax(nd.sum(m > 0.5, lab, range(1, n + 1))))
        m *= nd.binary_dilation(keep, iterations=4)
    Image.fromarray(np.dstack([np.array(im), (m * 255).astype('uint8')])).save(f'cut/{key}.png')


if __name__ == '__main__':
    car = sys.argv[1]
    for folder in ('photos', 'cut'):
        Path(folder).mkdir(exist_ok=True)
    for key, title in PHOTOS[car].items():
        if not Path(f'photos/{key}.jpg').exists():
            fetch(key, title)
    if car != 'bus':  # its faces are flat, and are taken by their corners
        from rembg import new_session

        session = new_session('isnet-general-use')
        for key in PHOTOS[car]:
            cut(key, session)
