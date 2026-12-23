#!/bin/sh
# sh make.sh <cobalt|gentra|byd|bus>: from the photographs to raw/<car>.glb. README → Cars made from photographs.
set -e
here=$(cd "$(dirname "$0")" && pwd)
export PYTHONPATH="$here"
mkdir -p "$here/work" "$here/../raw"
cd "$here/work"
python3 "$here/photos.py" "$1"
if [ "$1" != bus ]; then
  python3 "$here/${1}_marks.py"
  python3 "$here/${1}_fit.py"
fi
python3 "$here/${1}_bake.py"
