"""Glue test pictures into one sheet on a grass-green background: python3 art/contact.py out.png a.png b.png ..."""
import sys
from PIL import Image
ims = [Image.open(p).convert("RGBA") for p in sys.argv[2:]]
h = max(i.height for i in ims)
sheet = Image.new("RGBA", (sum(i.width for i in ims), h), (96, 150, 60, 255))
x = 0
for i in ims:
    sheet.alpha_composite(i, (x, h - i.height))
    x += i.width
sheet.convert("RGB").save(sys.argv[1])
