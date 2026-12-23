#!/bin/sh
# The portrait of /men, from the seven photographs in raw/ (README.md). About ten minutes on an M2.
set -e
cd "$(dirname "$0")"
PY=${PY:-python3}      # requirements.txt
MP=${MP:-python3}      # mediapipe, which wants an environment of its own
if [ ! -f dl/ict/identity099.obj ]; then
  mkdir -p dl/ict dl/mp
  base=https://raw.githubusercontent.com/USC-ICT/ICT-FaceKit/HEAD/FaceXModel
  while read -r name; do curl -sfL "$base/$name" -o "dl/ict/$name"; done < dl.txt
  curl -sfL https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task -o dl/mp/face_landmarker.task
fi
cp dl.txt dl/list.txt
$PY upright.py
$PY load.py
$MP lm.py
$PY cut.py
for step in fit free bake atlas build; do echo "== $step"; $PY $step.py; done
