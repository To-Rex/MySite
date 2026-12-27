# The portrait of /men

How `src/assets/men/head.bin.gz`, `skin.webp`, `faces.bin.gz`, `speech.bin.gz`, `folds.webp` and `lids.webp` are made, from
forty-one photographs of one person. Like `tools/car-models/`, this folder is not
part of the site: nothing in `src/` imports it and the build does not run it.

**The photographs are not here, and must never be.** They show a room, and the
phone wrote into them where it was. `raw/`, `w/` and `dl/` are in `.gitignore`;
nothing here sends anything anywhere. What leaves is a shape, and the colour of
the skin without the light, the room or the metadata.

## Running it

```bash
# raw/1.jpg … raw/7.jpg: a selfie, two from the front, the back, the right side, two of the left
# raw/8.jpg … raw/23.jpg: from below, from above, every quarter turn, both ears from behind, the eyes and the nose close up
# raw/25.jpg … raw/35.jpg: the faces: teeth bared, mouth open, tongue out, a broad smile, a laugh, stern (there is no 24)
# raw/36.jpg … raw/42.jpg: the eyes shut: two by a lamp, then with the flash from the front, from above, from three quarters, from the side and from below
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
| `wear/get.py` | Fetches a grown man's shape and the garments used out of the MakeHuman community's packs (CC0 and CC BY, named in `public/men-licence.txt`) |
| `wear/body.py`, `wear/pose.py` | That shape, 175 cm tall as an ordinary build goes (nobody was measured), under this head and standing at ease. It is what cloth lies on: of the shape itself only the foot of the neck is ever seen: its hands are written too, and `arms/` puts better ones in their place |
| `wear/cloth.py`, `wear/sim.py`, `wear/dress.py` | Each garment made finer and let hang on it, by the lengths it was cut with; tailored ones keep their cut. Which outfit is what, and how much of the room each place sees |
| `wear/made_*.py` | What is made and not found: a hoodie and a down jacket out of a jumper, a chapan, an overcoat, collars, cuffs and buttons. `OUTFITS` in `dress.py` says which of them an outfit is given |
| `wear/arms.py` | How far along the arm each corner of an outfit is, and how much of the room it sees with the arms away from the body: an arm can be taken hold of on the page |
| `wear/export.py`, `skinpic.py` | The page's files. The marks of real makers come off the pictures, the track suit is dyed and gets its stripes; the foot of the neck goes on in the colour, the light and the direction the head's own skin has where it ends (`rim` in `pack.py`), or an open collar shows a seam |
| `arms/cut.py`, `arms/lines.py`, `arms/hang.py`, `arms/relaxed.py` | The arm of a sculpted man (Blender Studio's Human Base Meshes, CC0): cut off at the shoulder, the bones of its fingers found, and hung in Blender as the page's arms hang, a little differently on either side. The hand is 19 cm long, the wrist 16.6 round, the forearm 28.5 and the upper arm 31: an ordinary man's, for nobody measured this one |
| `arms/layout.py`, `arms/under.py`, `arms/paint.py` | Its skin. What the sculpt has finer than the page's mesh goes into the relief; the rest is painted by place on the arm, so that no seam shows: this person's own colour, darker knuckles, a lighter palm with its lines, veins, nails, a net of fine lines, hair |
| `arms/stance.py` | How the person stands. In the photographs the chest is under the chin, so all below the neck is moved there, by 2.5 cm. Shoulders, elbows and wrists go to the height they have on the men of 173.5 to 176.5 cm in ANSUR II: the shoulders up by as much as an outfit's cloth lies too low (`lie`), up to 1 cm, and the arms down by 1.8. The back is not brought forward: it gets the curve of the sculpt's, which no photograph shows of this person, and `lie` measures on each outfit how much of the furrow along the spine and of the hollow above the seat cloth would not follow. Seen from in front nothing gets larger |
| `arms/export.py`, `arms/check.py` | Writes `wear/arms.bin.gz` and its two pictures, and every outfit again: without the hands it came with, its sleeves let out where the arm wants the room, its stance put right, and `cuff`, where its sleeves end. Bits left of the coverall's buttons are put away (`scraps`). `check.py` says where an arm comes through its sleeve: the double-breasted suit and the dinner jacket are too tight for these, and there the page draws no arm (`TIGHT` in `menWear.ts`) |
| `expr.py`, `living.py` | The model's expression shapes carried over to this head. The lids are not: they go round these eyeballs. Shut, the edge of the upper one and the fold over it lie where the photographs have them (`SHUT`), and the skin from there to the brow, which stays, is drawn between the two. The mouth behind the lips, hung from them |
| `shut/points.py`, `shut/camera.py`, `shut/match.py` | Where the photographs with the eyes shut were taken from: by the points of the face, then by the spots of skin round the eyes that head and photograph share, to 0.2 to 0.4 mm |
| `shut/lines.py` | The edge of the lid and the fold in them, read off by hand, on a ball round the eye: what `SHUT` in `living.py` was set from, moved to the inner corners this head has |
| `shut/flat.py`, `shut/picture.py` | The skin of the shut lids, laid out flat. In an open eye most of it is folded away, and the head's own picture has a crease there, which came out as a smear when the lid came down. Writes `lids.webp` |
| `scores.py`, `fitface.py` | For each photograph of a face: its camera, how much of each shape it shows, how far the jaw is open (by the edges of the front teeth), and what is left between its lips and the photograph's, bent into the skin. The outlines of the lips end up within half a millimetre |
| `faces.py` | The faces the page offers, out of those; the one it makes when something gets near its eyes; the tongue led out over the lip; the light that reaches each place in each of them; how the lashes hang when the eyes are shut, and which skin shows `lids.webp` then; writes `faces.bin.gz` |
| `speech.py` | What the face does when it talks, put together from the model's shapes on this head, a little differently on either side, and the light in the mouth: nine things for the mouth (`src/lib/lips.ts`) and ten for what goes with the words (`src/lib/mien.ts`). Writes `speech.bin.gz` |
| `folds.py` | What the photograph of a face has that the skin at rest under the same flash would not: the folds. And the lines of a forehead with the brows up, which are not from a photograph but drawn. Writes `folds.webp` |

The first head, from outlines alone, looked right from where the photographs were taken and nowhere
else: an outline says nothing of what is inside it. Measured, its cheeks turned out 2 to 4 mm too full. Half of the points are now
within a third of a millimetre of the surface.

The points traced by hand (`READ` in `shut/lines.py`, `CURVES` in `free.py`, `E5`, `E7`, `MIDDLE`, `CHEEK`, `SEAM` and `WING` in `fit.py`, the mole and the ear in `late.py`, the
sides of the collar in `build.py`) belong to these photographs. Other
photographs need their own.
