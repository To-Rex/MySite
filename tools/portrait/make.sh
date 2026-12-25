#!/bin/sh
# The portrait of /men, from the thirty-four photographs in raw/ (README.md).
# This is the order the steps go in. It was gone through by hand, looking at each before the next.
set -e
cd "$(dirname "$0")"
PY=${PY:-python3}      # requirements.txt
MP=${MP:-python3}      # mediapipe and OpenCV, which want an environment of their own
export MP
if [ ! -f dl/ict/identity099.obj ]; then
  mkdir -p dl/ict dl/mp
  base=https://raw.githubusercontent.com/USC-ICT/ICT-FaceKit/HEAD/FaceXModel
  while read -r name; do curl -sfL "$base/$name" -o "dl/ict/$name"; done < dl.txt
  curl -sfL https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task -o dl/mp/face_landmarker.task
fi
# the rest of the expression shapes, which the first head was not fitted with
for name in cheekSquint eyeLookIn eyeLookOut mouthDimple mouthLowerDown mouthUpperUp; do
  for side in L R; do
    [ -f "dl/ict/${name}_$side.obj" ] || curl -sfL "https://raw.githubusercontent.com/USC-ICT/ICT-FaceKit/HEAD/FaceXModel/${name}_$side.obj" -o "dl/ict/${name}_$side.obj"
  done
done
cp dl.txt dl/list.txt
$PY upright.py
$PY load.py
$MP lm.py
$MP lm2.py
$PY cut.py

echo '== a first head, by the points and outlines of the first seven'
$PY fit.py
$PY free.py

echo '== measured: cameras, tracks, points in space, the head bent on to them, three times over'
$PY pose2.py
$MP sift.py
$PY chain.py
from=
for round in 1 2 3; do
  $PY tracks.py a 3,14 9000 18 $from &
  $PY tracks.py b 9,12,11,5,16 9000 18 $from &
  $PY tracks.py c 10,17,13,7,8,19 9000 18 $from &
  wait
  $PY ba.py abc $from
  $PY cmp.py abc $from
  $PY stereo.py ${from:-w/free.npz} 60 20
  from=w/stereo2.npz
done
$PY late.py
$PY earcam.py 20
$PY earcam.py 22
$PY final.py
$PY wing.py
$PY eyes.py
$PY lips.py

echo '== skin'
$PY bake.py
$PY align.py
$PY atlas.py face &
$PY atlas.py back &
wait
$PY atlas.py

echo '== hair, eyes, jumper, and both files; then WEIGHT in src/lib/menFiles.ts and npm run stills -- men choices'
$PY build.py

echo '== clothes: the shape they are cut for and the garments, fitted to this neck and let hang; the jumper goes into the first file too'
[ -d dl/mh/cl ] || python3 -I wear/get.py dl/mh
WORN='jumper tshirt polo shirt stripe hoodie rib cable jacket puffer coat suit double dinner chapan sport overalls coverall'
(cd wear && mkdir -p w see && $PY dress.py $WORN && $PY arms.py $WORN && $PY export.py $WORN)
$PY skinpic.py
$PY build.py

echo '== what moves: the shapes on this head, the faces of photographs 25 to 35, the folds they make'
$MP scores.py
$PY living.py
$PY fitface.py
$PY faces.py
$PY folds.py
