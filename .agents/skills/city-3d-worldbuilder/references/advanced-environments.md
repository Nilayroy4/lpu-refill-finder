# Advanced environments: terrain, water, skies, weather, simulation

## Terrain design

For fictional environments, start from readable shapes, slopes and view corridors. Options: plane with gentle noise, heightmaps, authored Blender terrain, splines and masks. For accurate campus/city work, use licensed GIS/elevation/building footprints when available and specify projection/origin explicitly. Do not pretend an artist-generated terrain is geographic truth.

Create a collision or picking surface separately when needed. Ensure roads conform to terrain or use bridges/tunnels with proper elevation. For extensive maps use tiled terrain chunks with seamless boundaries and cull unseen chunks.

## Water and landscape

Water can be a simple opaque/transparent stylized plane for low-end mobile, or a reflection/refraction shader for high fidelity. Avoid unnecessary full-scene reflection render passes. Give streams and ponds banks, not hard surface intersections. Keep tree trunks grounded, grass restricted to soil/parks, and prop density proportional to viewed scene area.

## Sky, fog, weather and day/night

Sky and atmospheric effects should enhance spatial depth while protecting map usability. Use scene-level configuration for sky color, sun, fill, fog, emissions and streetlights. Weather effects (rain, snow, mist) are optional features, not necessary for every map. Avoid large full-screen transparent particle systems on mobile without profiling.

## City systems beyond visual 3D

A genuine simulation requires a separate state model for population, zoning, resources, roads and connectivity, costs, demand and persistence. Add systems in small vertical slices, with testable deterministic rules. Rendering should visualize state rather than own it. Vehicles/pedestrians need route networks and update logic, not just decorative models.

## Quality gates

Run weather presets at near/far zoom, verify visibility and labels, check erosion/terrain seams and floating roads, benchmark particle count and reflectivity, verify pause/resume and day-night changes do not reset user camera or game state.
