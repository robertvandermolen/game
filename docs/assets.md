# Project artwork

The user explicitly authorized public use of all supplied photographs, sports
icons, and team logos for this project on **2026-12-19**. This records the user's
permission for this project; it does not assign a new license to the originals.

| Supplied source | Deployed copy | Use |
| --- | --- | --- |
| `SMWC-horse.jpg` | `site/assets/images/smwc-horse.jpg` | Shared page background. This is the exact supplied JPEG, not a WebP conversion. |
| `SM400-Assets/sports/svg/` | `site/assets/sports/svg/` | Six supplied sport icons. |
| `SM400-Assets/logos/svg/` | `site/assets/logos/svg/` | Twelve supplied team logos; deployed filenames use lowercase IDs. |

All eighteen deployed SVGs are byte-identical copies of their supplied originals.
The committed tests/fixtures/asset-checksums.json records original asset checksums so tests work without the local reference collection.

The deployed horse JPEG is also byte-identical to `SMWC-horse.jpg`. CSS controls
its background crop and navy overlays without changing the source image.

The catalog in [catalog.js](../site/assets/catalog.js) defines stable IDs, labels,
and project-relative paths for the six sports and twelve logos. The supplied
local manifest and README in the supplied SM400-Assets folder
remain the source references. Only `site/` is uploaded by the Pages workflow;
the unused `field.jpeg`, reference mockups in `mockups/`, source previews, and
alternate PNG exports are not part of the deployed site.

**Colors and rendering.** The deployed team palette maps the original navy
`#0D2C6C` to the selected **primary** color and original light blue `#61AEE1` to
the selected **secondary** color. White highlights are preserved. This follows
the team-creation mockup and jersey color controls. Recoloring happens in the
rendered SVG; the original SVG files stay unchanged. Sport icons use the supplied
`#85C4EE` palette and become white when selected.

[branding.js](../site/assets/branding.js) loads only local catalog paths,
validates colors, and permits only the SVG geometry and presentation attributes
used by the supplied files. It rejects scripts, event attributes, external
resources, and unsupported SVG features. Team names are escaped before they
enter generated markup.

The vector block lettering in [athletic-type.js](../site/assets/athletic-type.js)
and the garment templates and numerals in [jerseys.js](../site/assets/jerseys.js)
are original drawings created for this implementation. Jersey templates cover
all six sports and use the selected supplied crest. They are generated SVGs,
with system-font fallback for characters outside the block glyph set; they
require no external font downloads or paid artwork service. The mockups guide
their presentation.

**Extending the catalog.** Keep stored IDs stable when replacing or adding art.

1. Record authorization for a new source asset. Keep its original under the
   source assets directory and copy the selected SVG into the appropriate
   `site/assets/` directory. Current catalog filenames use lowercase letters.
2. Add its stable ID, label, and relative path to `catalog.js`. Use SVG features
   supported by the sanitizer; review any proposed sanitizer expansion rather
   than accepting arbitrary uploaded SVGs.
3. Extend the appropriate `SPORTS` or `LOGOS` allowlist in
   `backend/apps_script/Core.gs`, and the matching validators in
   `site/assets/api.js` and `tools/storage_client.py`. A new sport also needs an
   explicit jersey template. The server accepts approved IDs, never asset URLs
   or SVG content supplied by a student.
4. Update the catalog, byte-copy, recoloring, and validation tests. Deploy the
   coordinated backend update to the existing Apps Script deployment before
   offering new IDs in the frontend, then use the existing Pages workflow.
   Retest loading and persistence under `/game/`.
