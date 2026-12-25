# Buildings, architecture, props, environmental structures

## Architecture generation pipeline

**Blockout**: create true footprint + building envelope first. Model at believable relative scale: doors and stairs align with paths, setbacks allow road clearances, roofs are not identical everywhere. Match reference footprints if this is a real campus map; generic procedural approximations are fine only when marked as illustrative.

**Modularity**: structure buildings as (base/plinth, structural floors, facade panels, windows, doors, roof caps, mechanical units, signs). Parameterize building width, depth, height, number of floors, style, facade material, roof type, orientation and entry side.

**Facade grammar**: define floor spacing and window bay spacing; avoid stretching an image or a single window mesh to fit arbitrary buildings. For distant buildings use window atlas textures, vertex colors or instancing; for close landmarks use geometry and correct depth. Keep material counts low and UV scaling coherent.

**Roofs**: parapets, slopes, overhead equipment, water tanks, skylights only when appropriate; avoid excess small geometry visible only at microscopic zoom. Create variations from explicit roof profiles.

**Collisions and navigation**: separate visual geometry from collision geometry where needed; make placement footprints accessible to the city editor and route system. Buildings should not protrude into road right-of-way without explicit overhang design.

## Common asset types

- Buildings: residential, academic, office, shops, industrial, landmarks, shelters, bridges, parking structures.
- Terrain: ground mesh, slopes, retaining walls, curbs, soil patches, rocks, water and water boundaries.
- Roads: lanes, intersections, medians, sidewalks, crossings, cycle paths, entrances, street markings.
- Vegetation: canopy trees, shrubs, planters, grass clumps. Vary scale and rotation with seeded randomness; avoid planting through concrete/buildings.
- Street furniture: benches, bollards, lights, bus stops, signboards, bins, lamp poles, fences.
- Small details: HVAC, stairs, ramps, doorways, boundary walls, traffic signals, vehicles, human-scale proxies.

Use instancing for many visually identical props; keep unique landmarks separate for selection/labels. Record meaningful object IDs and tags (e.g. `building/library-01`, `poi/water-cooler-08`).

## Real-map vs fictional-city behavior

A fictional SimCity-style city may use procedural parcel dimensions and design rules. A real campus should preserve supplied coordinates/landmark topology. If a supplied GLB is the source of truth, do not randomize buildings or shift them for prettier composition. When adding windows to a campus model, first inspect whether the source mesh is a single combined building or separate named facades. For a combined baked mesh, generate overlays only after checking surface/angle and collision; otherwise edit the `.blend` source.

## Visual consistency

Provide a palette of 4–8 base colors, consistent gloss/roughness ranges, a repeatable window language, and limited accent colors for landmarks and navigation. For clean miniature maps, prioritize readable roofs, carefully designed greenery, soft terrain transitions, and strong silhouettes over photogrammetric microtexture.

## QA

Inspect near, medium and far camera. Check backface normals, UV seams, holes, overlapping geometry, flickering coplanar surfaces, scale mismatch, roof clipping, windows detached from facades, and building-footprint overlap. Check label/icon anchoring to actual 3D objects and avoid using opaque overlays to cover problems.
