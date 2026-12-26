#!/bin/sh
# The arms of /men, and how the person stands: after wear/export.py, whose outfits have MakeHuman's hands on them still.
set -e
cd "$(dirname "$0")"
PY=${PY:-python3}      # numpy, scipy, pillow
BPY=${BPY:-python3}    # one that has `pip install bpy scipy`: Blender without its windows, which wants a Python of its own
HBM=../dl/hbm
if [ ! -d $HBM ]; then
  mkdir -p $HBM
  curl -sfL https://download.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip -o $HBM.zip
  unzip -q $HBM.zip -d $HBM && rm $HBM.zip
fi
mkdir -p w && cd w
$BPY ../cut.py
$PY ../lines.py
$BPY ../hang.py -- left
$BPY ../hang.py -- right
$PY ../under.py
$PY ../paint.py
$PY ../export.py
$PY ../check.py
