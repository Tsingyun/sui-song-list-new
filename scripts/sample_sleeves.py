"""Optional artwork maintenance. Read thumbnail pixels, never rewrite source images.

Run python scripts/sample_sleeves.py after updating local cover art. Requires Pillow.
The standard-library site build consumes the compact cache when present.
"""
import colorsys
import json
from pathlib import Path
from PIL import Image
from sitegen.datalayer import load_artwork_map

ROOT = Path(__file__).resolve().parents[1]


def sample(path):
    # Group similar colours before averaging to avoid muddy complementary tones.
    bins = [0.0] * 12
    with Image.open(path) as image:
        pixels = image.convert('RGB')
        w,h = pixels.size
        for y in range(h//12,h-h//12,max(1,h//30)):
            for x in range(w//12,w-w//12,max(1,w//30)):
                hue, light, saturation = colorsys.rgb_to_hls(
                    *(channel/255 for channel in pixels.getpixel((x,y))))
                if .09 < light < .93:
                    bins[round(hue*12)%12] += saturation * (1-abs(.5-light))
    index = max(range(12),key=bins.__getitem__)
    if bins[index] < 7:
        return '32323a'
    rgb = colorsys.hls_to_rgb(index/12, .166, min(.56,.22+bins[index]/500))
    return ''.join(f'{round(c*255):02x}' for c in rgb)


if __name__ == '__main__':
    cache = {}
    for rel in sorted({rec['file'] for rec in load_artwork_map().values()}):
        path = ROOT / 'docs' / rel
        thumb = ROOT / 'docs' / rel.replace('assets/covers/', 'assets/wall/', 1)
        cache[rel] = sample(thumb if thumb.is_file() else path)
    (ROOT/'data/sleeve_colors.json').write_text(
        json.dumps(cache,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
    print(len(cache),'unique sleeves')
