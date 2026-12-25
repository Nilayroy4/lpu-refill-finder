# SimCity-style city layout, procedural placement and world state

## Data-first world design

Keep the simulation world separate from rendering. Recommended minimal entities:

- `World`: coordinate system, terrain, version, generator seed, chunks.
- `RoadSegment`: ID, endpoints, width, class, connectivity, sidewalk spec.
- `Parcel`: ID, polygon/rect, zone, buildable footprint, access road.
- `Building`: ID, parcel ID, archetype, dimensions, floors, orientation, material style.
- `Prop`: ID, type, transform, collision/selection flags.
- `POI`: ID, location, label, category, metadata and permitted navigation action.

For a tile-based city, define grid resolution and whether roads run **between** cells or occupy whole cells. Consistently model road width, crossing, corners, sidewalks and building offsets. For freeform roads, use a graph with junction nodes and edges; build meshes from segments and ensure intersections are watertight/visually stitched.

## Recommended iterative layout workflow

1. Determine real-world vs fictional; choose orthographic plan, perspective miniature, or first-person scale as a scene target.
2. Generate/verify terrain and boundaries, slope limits, water bodies and protected landmarks.
3. Draw road network and intersections; ensure navigation graph connectivity.
4. Subdivide blocks into buildable parcels with setbacks, height zoning and adjacency constraints.
5. Place modular building archetypes by zone, respecting road access and collisions.
6. Place sidewalks, crossings, trees, lampposts and parks using rule-based spacing.
7. Attach semantic IDs to buildings and POIs for selection, tooltips and routes.
8. Bake/store a reproducible scene-data JSON with schema version and seed.
9. Render and optimize only after geometry placement checks.

## Generation rules

- Never put a tree on a road, car through a building, or stairs through a curb; use footprint/occupancy tests.
- Use seeded randomness; distinguish decoration randomness from simulation state so reloading does not shuffle buildings.
- Avoid all-identical architecture by choosing a small set of compatible building archetypes with controlled variation in roof, facade, height and palette.
- Chunk an extensive world to minimize draw calls and loader work. Resolve IDs across chunks and do not duplicate objects on chunk boundaries.
- For pathfinding, use a separate traversable graph or navigation mesh. Visual road meshes alone do not implement traffic, pedestrian routing or collision.
- For city-building gameplay, add placement preview, snapping, validity rules, resource/cost model, undo/redo, persistence and tests as **separate gameplay tasks**. A decorative city scene isn't a full city simulation.

## Local helper

Run `python scripts/generate_city_layout.py --help` from the skill folder for a deterministic, minimal JSON grid sample (roads, buildings, parks). It is a scaffold: it does not generate a ready-to-import GLB or implement a simulation. The example Three.js neighborhood renderer provides a visually inspectable starting point.

## City editor event flow

`pointer/touch -> raycast terrain -> candidate parcel -> collision + zoning validation -> preview mesh -> confirm placement -> update world state -> render changed chunk -> persist`.

Keep selected IDs in application state. Use undoable commands/events for create/move/delete/rezone operations and avoid mutating imported GLB mesh hierarchy as the only source of truth.
