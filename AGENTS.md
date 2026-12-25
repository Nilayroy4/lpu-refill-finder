# Agent instructions — LPU Refill Finder

Read README.md and inspect existing code before changing anything.

## Scope and architecture
- Edit dist files directly. They are the actual source.
- Keep the custom renderer and existing architecture unless the user requests a migration.
- Preserve GLB campus positions, scale, roads, grounds, parking, cricket boundary stands and cooler coordinate alignment.
- Do not replace the actual campus with a fictional model.
- Preserve approved hero, theme texture, sidebar and mobile controls unless explicitly asked to change them.
- The initial camera is defined by `initial` in dist/map.js; auto-orbit starts disabled. Reset uses the same target.
- Distinguish confirmed locations from samples. Never claim direct-bearing guidance is road routing.

## Validation
Run node --check on changed JavaScript files. Serve dist over localhost for visual QA. Test desktop/mobile, light/dark theme, sidebar open/close and scrolling, search/filter, marker selection, zoom/drag/pinch/reset and loading errors. Never claim browser tests were run if they were not.

## Model editing
Use public/maps/LPU-Brick-Campus-lit.glb as the unpacked active model. Keep backups. The runtime loads dist/maps/LPU-Brick-Campus-lit.glb.gz. Recompress after model edits, keeping both files synchronized. The existing loader supports a limited GLB subset; inspect it before changing exporters or adding extensions.

## Known follow-ups
- Verify camera composition against the user's screenshot at the same viewport dimensions.
- Verify mobile hero crop and touch controls.
- Refresh the older 2D overview if requested.
- Profile fallback rendering and memory usage; avoid unnecessary geometry additions.
