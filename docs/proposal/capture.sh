#!/bin/sh
# Refresh the map figure from the running app (backend on 8000, web on 5173).
set -e
cd "$(dirname "$0")"
folder=$(mktemp -d)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu \
  --user-data-dir="$folder/chrome" --hide-scrollbars --window-size=1440,1000 \
  --force-device-scale-factor=2 --virtual-time-budget=20000 \
  --screenshot="$folder/shot.png" "http://localhost:5173/#room?hour=61" 2>/dev/null
../../.venv/bin/python -c "
import sys
from PIL import Image
shot = Image.open(sys.argv[1]).convert('RGB')
for side, x in (('left', 56), ('right', 1480)):
    shot.crop((x, 826, x + 1344, 1706)).save(f'map-{side}.png', optimize=True)" "$folder/shot.png"
