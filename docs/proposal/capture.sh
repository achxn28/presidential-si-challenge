#!/bin/sh
# Refresh the map figures and the README screenshot from the running app (backend on 8000, web on 5173).
set -e
cd "$(dirname "$0")"
folder=$(mktemp -d)
shoot() {
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu \
    --user-data-dir="$folder/chrome" --hide-scrollbars --window-size="$2" \
    --force-device-scale-factor=2 --virtual-time-budget=20000 \
    --screenshot="$folder/$1.png" "http://localhost:5173/#room?hour=61" 2>/dev/null
}
shoot maps 1160,1000
shoot page 1280,800
# The two map boxes at a width of 1160, in CSS pixels. Remeasure them if the layout changes.
../../.venv/bin/python -c "
import sys
from PIL import Image
shot = Image.open(sys.argv[1]).convert('RGB')
for side, x in (('left', 24), ('right', 598)):
    shot.crop((2 * x, 2 * 286, 2 * (x + 538), 2 * 639)).save(f'map-{side}.png', optimize=True)
Image.open(sys.argv[2]).convert('RGB').save('../screenshot.png', optimize=True)" "$folder/maps.png" "$folder/page.png"
