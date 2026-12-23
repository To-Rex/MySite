# The portrait of /men

How `src/assets/men/head.bin.gz` and `src/assets/men/skin.webp` are made, from
twenty-three photographs of one person. Like `tools/car-models/`, this folder is not
part of the site: nothing in `src/` imports it and the build does not run it.

**The photographs are not here, and must never be.** They show a room, and the
phone wrote into them where it was. `raw/`, `w/` and `dl/` are in `.gitignore`;
nothing here sends anything anywhere. What leaves is a shape, and the colour of
the skin without the light, the room or the metadata.

## Running it

```bash
# raw/1.jpg … raw/7.jpg: a selfie, two from the front, the back, the right side, two of the left
# raw/8.jpg … raw/23.jpg: from below, from above, every quarter turn, both ears from behind, the eyes and the nose close up
PY=.venv/bin/python MP=.venv-mp/bin/python sh make.sh
```

`make.sh` is the order of the steps. They were gone through by hand, each looked at before the next, and the
measuring was repeated until it stopped moving; the script has not been run from end to end in one go.

| Step | What it does |
| --- | --- |
| `upright.py` | Turns the photographs upright and drops their metadata |
| `load.py` | Reads the [ICT face model](https://github.com/USC-ICT/ICT-FaceKit) (MIT; notice in `public/men-licence.txt`) |
| `lm.py`, `lm2.py`, `cut.py` | Finds the face's points (MediaPipe) and cuts the person out (rembg), both locally |
| `fit.py`, `free.py` | A first head: a hundred shapes, a few expressions and seven cameras solved together, then bent on to curves and outlines traced by hand |
| `pose2.py`, `sift.py`, `chain.py` | The cameras of the later photographs, a step at a time from those already known |
| `pairs.py`, `flow_cv.py`, `tracks.py` | Lays one photograph on the head, looks at it from where another was taken, and measures how far each spot of skin is from where it should be: the same spots, found in photograph after photograph |
| `ba.py` | Bundle adjustment: every camera, both phones' lenses and 29 000 spots at once, to one or two pixels |
| `cmp.py`, `stereo.py` | The cloud of those spots, and the head bent on to it: anatomy first, then as a thin plate bends, so that no crease follows the mesh |
| `late.py`, `earcam.py`, `final.py` | The close-ups, and the two from behind the ears, placed on the finished head |
| `wing.py` | The wings of the nose, where the mesh had a ridge the points do not |
| `eyes.py` | The eyes of the first head set into this one: its lids, its eyeballs, its lashes, at the height and depth of the face round them. They were made once more from the photographs from the sides, by the millimetre, and looked less like the person. `w/eyes.npz` has them, out of the tools as they were in commit 942fa1d; without it they can be read back from that commit's `head.bin.gz` and `skin.webp` |
| `lips.py` | The lips closed: the line where they touch, found in the photograph from below, the underside of the upper one led back to it and the lower one pressed up into it |
| `bake.py` | Works out the light of each photograph from the skin it fell on |
| `align.py`, `atlas.py` | Lays each photograph to a pixel, takes its light away, and blends them: what is broad from all, what is fine from the one that sees it best. Sets the first head's skin back round the eyes. Takes the shade off the nose, and what the photographs disagree on round the ears |
| `build.py`, `pack.py` | Finer triangles where it bends, where every hair starts, bends and ends, the jumper; writes both files, small |

The first head, from outlines alone, looked right from where the photographs were taken and nowhere
else: an outline says nothing of what is inside it. Measured, its cheeks turned out 2 to 4 mm too full. Half of the points are now
within a third of a millimetre of the surface.

The points traced by hand (`CURVES` in `free.py`, `E5`, `E7`, `MIDDLE`, `CHEEK`, `SEAM` and `WING` in `fit.py`, the mole and the ear in `late.py`, the
sides of the collar in `build.py`) belong to these photographs. Other
photographs need their own.
