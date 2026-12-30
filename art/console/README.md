# OOO-01

Open `OOO-01.blend` to edit the assembled console. The Cartridge object sits in the upper right slot. The X axis of Crank passes through the spindle. Grip rotates independently about its own X axis.

To regenerate both the editable file and the web assets, run the following from the repository root using Blender 4.5 LTS. Save manual changes elsewhere first. The script replaces all three generated files.

```sh
blender -b --factory-startup --python art/console/build_console.py
node --test tests/console-model.test.mjs
```

The script also runs with Python 3.11 and the `bpy==4.5.3` wheel. Coordinates in the script and Three.js use +X to the right, +Y up and +Z towards the viewer. The export centres the cartridge at its origin. Web assets live in `public/console/models`.

## Adjustments

- `src/app/demo/console/settings.ts` sets the camera, studio light, finish colours, screen and slot registration, timing, viewport spacing and pixel ratio. Keep physical dimensions in sync with the Blender script.
- `surfaces.ts` creates the studio environment, aluminium texture, contact shadows and project labels. The label artwork, brand mark and display content are assigned at runtime.
- `scene.ts` animates the crank, buttons and cartridge and projects the HTML controls onto the model. The rail uses shared geometry. The screen only commits the latest selection at insertion.
- `page.tsx` uses the public Supabase catalog. Team, App and project detail pages run in the embedded screen with their usual access controls.

## Controls

All screen sizes load the same 3D console and cartridges. The rack sits below the console in portrait and to its right in landscape. Swipe the preview horizontally to change photos or vertically to change projects. If the model fails to load, visitors can retry or choose the 2D view.

Scroll, tap a cartridge or swipe the rack to change projects. Up and down select projects. Left and right change photos, or select projects while the rack has keyboard focus. A, the cover, the title and a second tap on the selected cartridge open the project in a dialog at its own /project/[id] URL. Copy link shares the standalone page. The photo counter advances the preview. B or Escape returns to the same cartridge and photo. Team hides the cartridges and brings the console forward. App opens the embedded app. The small audio switch remembers its setting.
