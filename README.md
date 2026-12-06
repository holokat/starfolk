# Starfolk

A low-poly space character generator that runs in the browser. Press **Generate** for a new crew member: a body, skin, hair and a full outfit of suits, jackets, helmets, visors, boots and packs. Every piece is fitted to six bodies, so any combination wears cleanly.

![The Starfolk generator](docs/screenshots/generator.jpg)

![Eight generated characters](docs/screenshots/lineup.jpg)

## Try it

Open the [live demo](https://holokat.github.io/starfolk/), or build it yourself:

```bash
git clone https://github.com/holokat/starfolk.git
cd starfolk
python3 build.py
open dist/index.html
```

The build needs only Python 3. It writes one self-contained page with every model inlined, so it opens straight from disk with no server.

## What you can do

- **Generate** a whole character from a seed. The same seed always gives the same person, and the seed is kept in the address bar so you can share it.
- **Lock** any part you like, such as the body, hair or a jacket, and keep generating around it.
- **Pick a look**, such as Racer, Colonist or Vanguard, to generate within one style.
- **Change anything by hand.** There are 125 items in 11 slots, and every colour on every item can be changed.
- **Compare builds.** Show the slender, medium and broad bodies side by side in one outfit.
- **Move them around.** Walk with WASD, run with Shift, jump with Space and crouch with C, or play Idle, Walk, Run, Dance, Sit and 38 more motions.
- **Go back.** Back (or Z) restores the previous character exactly, colour changes included.

![One outfit on all three male builds](docs/screenshots/builds.jpg)

<img src="docs/screenshots/phone.jpg" width="270" alt="Starfolk on a phone">

It works on phones too: the view stays on top, and the character and outfit panels sit in tabs below it.

## Keys

| Key | Action |
| --- | --- |
| G | Generate |
| Z | Back |
| W A S D | Move |
| Shift | Run |
| Space | Jump |
| C | Crouch |

## How it works

Each character is one of six rigged bodies: slender, medium and broad, in a male and a female set. Clothing is stored once and fitted ahead of time to each body, then skinned to the same skeleton, so it moves with every animation. When an outfit changes, the body under the clothes is hidden by testing each point of the body against the real garment surface. Where a seam leaves a gap, the body there is painted in the garment's colour, so no skin shows through.

The project has no framework and no package manager:

| Path | Contents |
| --- | --- |
| `src/shell.html` | Page layout and styles |
| `src/app/` | The generator, controls, clothing fit and motion |
| `src/engine.js` | The parts of three.js the page uses |
| `assets/` | Bodies, hair, clothing and the authored looks |
| `build.py` | Inlines everything into `dist/index.html` |

## Credits

Animations come from the [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) by Quaternius (CC0). Rendering uses [three.js](https://threejs.org) (MIT). See [THIRD_PARTY.md](THIRD_PARTY.md).

## Licence

MIT. See [LICENSE](LICENSE).
