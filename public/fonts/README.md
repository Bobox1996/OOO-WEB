# Interface fonts

The display face is the existing [Bitcount](../console/fonts/bitcount-LICENSE.txt) from WORKS. The body and CJK faces are unmodified WOFF2 files licensed under the SIL Open Font License 1.1.

- [Departure Mono](https://github.com/rektdeckard/departure-mono) 1.500 by Helena Zhang for UI text and controls. [License](departure-mono/LICENSE)
- [Fusion Pixel](https://github.com/TakWolf/fusion-pixel-font/releases/tag/2026.11.10) 12px proportional Simplified Chinese by TakWolf for CJK text. [License](fusion-pixel/OFL.txt) and [upstream notices](fusion-pixel/LICENSES)

The CSS stacks live in `src/app/globals.css`. The WORKS cartridge renderer reads the resolved stacks before painting its labels.
