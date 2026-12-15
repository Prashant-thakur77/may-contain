#!/usr/bin/env python3
"""Tile rendered check frames into labelled sheets: python3 tools/grid.py <frames dir> <out prefix> [per sheet=12]"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw

files = sorted(Path(sys.argv[1]).glob("*.jp*g"))
per = int(sys.argv[3]) if len(sys.argv) > 3 else 12
for s in range(0, len(files), per):
    part = files[s:s + per]
    w, h, cols = 800, 450, 3
    sheet = Image.new("RGB", (cols * w, -(-len(part) // cols) * h))
    for i, f in enumerate(part):
        im = Image.open(f).convert("RGB").resize((w, h))
        n = int(re.findall(r"\d+", f.stem)[-1])
        ImageDraw.Draw(im).text((8, 8), f"{n / 30:.1f}s", fill=(255, 0, 0))
        sheet.paste(im, ((i % cols) * w, i // cols * h))
    sheet.save(f"{sys.argv[2]}_{s // per}.jpg", quality=85)
print(-(-len(files) // per), "sheets")
