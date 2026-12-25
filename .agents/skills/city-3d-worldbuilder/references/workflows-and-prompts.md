# Reusable implementation workflows and task prompts

## 1. Improve a dull imported 3D campus

Audit current renderer, model, materials, lights, sky, color space and shadow casters. Preserve every building and POI. Add intentional sun+sky rig and ground shadows; tune exposure and materials to get readable roof/facade contrast without faded color. Compare before and after at the original initial camera. Provide one configuration object for sun azimuth, elevation, intensity, ambient, shadow map and exposure. Validate day/night UI.

## 2. Add facade windows and entry features to existing buildings

Inspect GLB node names and model bounds. Map facade direction and floors from source model or supplied geometry. If original `.blend` is accessible, add wall openings/details in Blender; otherwise attach aligned instanced window meshes or decals as a reversible overlay. Never scatter windows through the center or onto roofs. Add entrances and stairs only where building geometry allows. Check at 3 camera distances.

## 3. Generate a SimCity-like city from zero

Create a reproducible city data layer with grid/roads/blocks/zoning, modular building recipes, parks, vegetation, paths, object metadata, and edit controls. Create a clear miniature style: readable roads, friendly colors, distinct building silhouettes, strong daylight. Add placement preview, snapping and validation only if interactive city editing is actually requested. Use source control, scene modules, and performance checks.

## 4. Day-night cycle

Define sun/sky/exposure/emissive/streetlights per preset. If animated, interpolate stable parameters over normalized cycle time; do not animate actual georeferenced solar position unless time, location and required accuracy are defined. Maintain selected objects and current camera when toggling. Add a low-quality fallback for mobile.

## 5. Precisely match a screenshot camera view

Determine aspect ratio, apparent orthographic vs perspective projection, scene target, azimuth, elevation, zoom and content position. Iteratively match using captured screenshots at same viewport. Save initial camera state, then permit user orbit/pinch/scroll with reset control and no automatic jump on resize.

## 6. Build a campus services finder

Import authorized 3D campus GLB. Define a JSON POI list using verified cooler/service coordinates relative to a known model origin. Link POI IDs to side navigation, highlight markers, details and optionally routes. Do not assume a marker's placement from an image is geographically accurate. Preserve access on mobile, permit model orbit while pinning the UI independently. Keep map point ordering and location names grounded in supplied data.

## Test instructions for agent

Run the project's existing lint/build/tests. If you can launch a browser preview, inspect at least default view and one dragged view, day and night, mobile layout. Never mark a visual task done solely because the code compiled. If no browser/Blender execution is available, explicitly say so and give a repeatable manual verification list.
