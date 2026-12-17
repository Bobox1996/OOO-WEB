# OOO Team

Open `OOO-Team.blend` in Blender 4.5 LTS. The starting view contains Chrissie in the studio jersey and oatmeal track pants. In the Outliner enable Studio, Body, one named head, one top and one bottom for rendering. Headwear is optional. The Python generator compresses the upper locks under the three hats before rendering. The headphones retain the full hairstyle.

The seven portraits in the site's public directory informed the face shapes, partings, bangs, frames, jewellery and stubble. The visual proportions are about 3.6 heads tall. The dolls share half-closed eyes, peach vinyl, apricot blush and sculpted hair. A softbox on camera right lights the warm white set. Ivory and oatmeal fabrics are paired with walnut, rose and olive accents. The page adds a leftward contact shadow for each doll.

## Rendering

Run from the repository root with Blender 4.5 LTS or the Python 3.11 `bpy==4.5.3` wheel. The script builds a new scene from an empty file. It writes to the ignored `build/team/` directory. Save manual edits separately before replacing the source file or web assets.

```sh
blender -b --factory-startup --python art/team/studio.py
node art/team/pack.cjs
node --test tests/team-room.test.mjs
```

The Python equivalent of the first command is `python art/team/studio.py`. Set `DEVICE=CPU` on machines without OptiX. Use `PASS=faces` or `PASS=clothes` for a partial render. Leave `SCALE` at 100 for web assets. To update the editable scene, copy `build/team/OOO-Team.blend` to this directory after checking the result.

The fixed orthographic camera frames a 600 × 1200 transparent image. The upper 56% is a portrait with either natural hair or one of four accessories. The lower 72% is a single render of the body and a pair of garments, including the shadow from the head. This keeps sleeve, hand, belt and fabric occlusion consistent. Both layers anchor to opposite ends of the same 1:2 frame. The browser moves each assembled figure around the projected circle.

## Integration

`src/components/team/roster.ts` associates stable Supabase IDs with the model indices in `NAMES` and the initial headwear, top and bottom. Zero means natural hair in the first slot. The two garment indices start at zero. A new record uses a temporary shared model until a custom portrait and ID mapping are added. Update the render counts and asset tests when extending the cast.

The full page is at `/team`. The console at `/works` loads `/team?console=1` and forwards controls to the same-origin frame. Left and right rotate the roster. Up opens the studio introduction. Down, the selected doll, the name and the profile link open a full-screen portrait and biography. The reader fills the window even without the browser Fullscreen API. Closing it restores the same roster, selection and language. A opens the wardrobe, then saves. Use up and down to select a category and left and right to change the item. B cancels the current panel or returns to the cartridge. Saved looks live in the visitor's browser under `ooo:look:<member ID>`.
