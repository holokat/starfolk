#!/usr/bin/env python3
"""Builds dist/index.html: one self-contained page with every model and script inlined.

    python3 build.py

Open dist/index.html straight from disk, or serve the folder. No dependencies beyond Python 3.
"""
from pathlib import Path
import base64, gzip

root = Path(__file__).resolve().parent
src, assets = root / 'src', root / 'assets'


def packed(path):
    """Gzip and base64 a binary file so it can sit inside a <script> tag."""
    return base64.b64encode(gzip.compress(path.read_bytes(), compresslevel=9, mtime=0)).decode()


def main():
    app = src / 'app'
    wardrobe = '\n'.join((app / f).read_text() for f in ('wardrobe-cover.js', 'wardrobe-geometry.js', 'wardrobe-controls.js'))
    game = ((app / 'locomotion.js').read_text()
            .replace('GENERATOR_CODE', (app / 'generator.js').read_text())
            .replace('HAIR_CODE', (app / 'hair-controls.js').read_text() + '\n' + (app / 'face.js').read_text())
            .replace('WARDROBE_CODE', wardrobe)
            .replace('CONTACT_CODE', (app / 'contacts.js').read_text())
            .replace('QA_HOOK', ''))
    manifest = (assets / 'wardrobe' / 'catalog.json').read_text()
    data = base64.b64encode((assets / 'wardrobe' / 'wardrobe.bin').read_bytes()).decode()
    page = ((src / 'shell.html').read_text()
            .replace('VENDOR_HERE', (src / 'engine.js').read_text())
            # FEMALE_ASSET first: it contains the text MALE_ASSET.
            .replace('FEMALE_ASSET', packed(assets / 'bodies' / 'female.glb'))
            .replace('MALE_ASSET', packed(assets / 'bodies' / 'male.glb'))
            .replace('HAIR_ASSET', packed(assets / 'hair' / 'hair.glb'))
            .replace('WARDROBE_ASSETS', '<script type="application/json" id="wardrobe-manifest">' + manifest + '</script>'
                     '<script type="application/octet-stream" id="wardrobe-data">' + data + '</script>')
            .replace('LOOKS_JSON', (assets / 'looks.json').read_text())
            .replace('GAME_HERE', game))
    out = root / 'dist' / 'index.html'
    out.parent.mkdir(exist_ok=True)
    out.write_text(page)
    print(f'Wrote {out.relative_to(root)} ({out.stat().st_size / 1e6:.1f} MB)')


if __name__ == '__main__':
    main()
