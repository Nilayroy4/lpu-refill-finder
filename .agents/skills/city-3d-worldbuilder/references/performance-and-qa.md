# Performance, profiling, mobile quality and QA

## First profile, then optimize

Collect scene load duration, asset bytes, draw calls, triangle count, active lights/shadow casters, texture memory approximation, and frame time on test devices. `renderer.info` is helpful for Three.js stats, but interpret totals carefully (sharing, instancing and post-processing change meaning). Record hardware, window size and DPR with any FPS claim.

**Starting targets, not guarantees**: aim for usable interaction around 60 FPS desktop and 30–60 FPS on representative mobile devices; test and adapt to app requirements. 16.7 ms is a 60 FPS frame budget; 33.3 ms is 30 FPS. GPU costs depend strongly on shadows, resolution, materials and device.

## Highest-impact techniques

1. **Reuse geometries/materials**; use `InstancedMesh` for many trees, windows, repeated buildings/props. Instanced objects are individually transformed but share base geometry/material.
2. Cap device pixel ratio for mobile or provide adaptive quality settings; ultra-high DPR costs fill rate.
3. Limit dynamic shadow casters and shadow map size/frustum, use static baked light/shadow textures where suitable.
4. Cull off-screen chunks/districts. Use LOD/impostors for distant buildings, trees and decorations where compatible.
5. Avoid thousands of unique high-resolution textures. Use texture atlases/compression where compatible; preserve texture color space correctness.
6. Simplify transparent geometry, large overdraw, postprocessing/bloom passes, and complex glass shaders when needed.
7. Use GLB/gltf and mesh compression strategically; verify decoder setup and correct fallback on unsupported browsers.
8. On object removal, dispose geometries, materials, textures and event listeners only if no surviving object still shares them.
9. For static maps, consider on-demand rendering, but with auto-rotation, sun animation or damping ensure updates still request frames.

## Tiered quality presets

**High**: full sun shadows and detailed LOD near camera, selective reflections, high DPR cap if device handles it.
**Balanced**: mid shadow map, fewer shadow casters, reduced props, modest DPR cap.
**Low/Mobile**: limited dynamic shadows and distant props; lower texture/geometry complexity and capped DPR. Make selectable POIs/roads more visible rather than simply deleting critical navigational info.

## Validation matrix

- Geometry: grounding, collisions, z-fighting, no accidental inverted surfaces, deliberate building heights.
- Visual: day/evening/night, overcast if present, color contrast, consistent style, no vanished objects.
- Interaction: first camera frame, drag, wheel, pinch, selection, home, responsive overlays, menu focus.
- Engine: no console errors, missing model/texture requests, duplicate context creation, GPU resource leaks.
- Performance: actual desktop + low-end/mobile measurement; cold load, warm load, sustained interaction.
- Changes: protect original model/project files, preserve user-facing POIs/routes and labels.
- Provenance: only use licensed assets, preserve attribution and distinguish simulated geography from actual campus data.

## Debugging strategy

Reproduce at default angle → isolate one layer/light/material → use scene helpers (axes/grid/light-camera/shadow debug) → check bounds/normals/shadow flags → adjust only one variable at a time → compare before/after screenshots → benchmark after each expensive change.
