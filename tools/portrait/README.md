# The portrait of /men

How `src/assets/men/head.bin.gz` and `src/assets/men/skin.webp` are made, from
seven photographs of one person. Like `tools/car-models/`, this folder is not
part of the site: nothing in `src/` imports it and the build does not run it.

**The photographs are not here, and must never be.** They show a room, and the
phone wrote into them where it was. `raw/`, `w/` and `dl/` are in `.gitignore`;
nothing here sends anything anywhere. What leaves is a shape, and the colour of
the skin without the light, the room or the metadata.

## Running it

```bash
# raw/1.jpg … raw/7.jpg: a selfie, two from the front, the back, the right side, two of the left
PY=.venv/bin/python MP=.venv-mp/bin/python sh make.sh
```

| Step | What it does |
| --- | --- |
| `upright.py` | Turns the photographs upright and drops their metadata |
| `load.py` | Reads the [ICT face model](https://github.com/USC-ICT/ICT-FaceKit) (MIT; notice in `public/men-licence.txt`) |
| `lm.py`, `cut.py` | Finds the face's points (MediaPipe) and cuts the person out (rembg), both locally |
| `fit.py` | A hundred shapes of head, a few expressions and seven cameras, solved together |
| `free.py` | Bends that head the last millimetres onto lids, lips, ears and outlines traced by hand |
| `bake.py` | Works out the light of each photograph from the skin it fell on |
| `atlas.py` | Takes it away, and blends what is left into the head's own layout |
| `build.py` | Eyes behind the lids, where every hair starts, bends and ends, the jumper; writes both files |

The points traced by hand (`CURVES` in `free.py`, `E5` and `E7` in `fit.py`, the
sides of the collar in `build.py`) belong to these photographs. Other
photographs need their own.
