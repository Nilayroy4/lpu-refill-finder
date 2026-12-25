# Blender, GLB/glTF, PBR materials and reliable web export

## Source-of-truth assets

Prefer keeping `.blend` as an editable source and `.glb` as a runtime artifact. A GLB preserves mesh/material and some scene data but often lacks original parametric modifiers, modelling history or Blender-specific shader functionality. Do not promise nondestructive arbitrary hole-cutting on a baked GLB in a browser.

## Asset intake checklist

1. Inventory `.blend`, `.glb`, `.gltf`, `.bin`, images, extra textures. Record licensing/rights.
2. Inspect scale, axes, center/pivot, mesh hierarchy, unique node names, normals, material count, UVs, texture paths, triangle counts and file size.
3. Check Blender axis conversions (Blender Z-up; glTF and Three.js Y-up convention), transforms, applied scale, pivots and negative scales.
4. Preserve buildings and POI metadata by stable IDs or `extras`/custom properties where supported. Do not rely on generic Blender-generated `.001` names.
5. For untextured/unlit/faded models check actual material/export settings before adding more scene lights.

Run `python scripts/audit_glb.py /path/to/model.glb` for a dependency-free metadata check. It is not a substitute for viewing/export validation.

## PBR art direction

Use physically based materials with base color, metallic, roughness, normal, occlusion and emissive maps as available. Concrete/brick/paint are mostly dielectric (near-zero metalness); glass has special transparency/refraction concerns. Do not apply metallic to every surface just to make it shiny. Use reasonable roughness separation: walls matte, roads relatively matte, metal details smoother, glass selectively reflective. Test lighting from several angles.

Ensure color textures use the renderer's intended sRGB handling; non-color textures (normal/roughness/metal/occlusion) must not be treated as sRGB color. Configure GLBLoader/renderer per installed library version rather than manual duplicate gamma correction.

## Blender-to-WebGL pipeline

- Organize by collections and meaningful object names.
- Apply/verify transforms before export; inspect export axis handling.
- Convert unsupported procedural shader nodes to supported image textures or material values where needed.
- UV unwrap or use consistent material methods; bake high-frequency details when justified.
- Export as **glTF 2.0 binary (.glb)** with needed meshes, transforms, UVs, normals, materials, and textures.
- Verify modifiers, instancing, custom properties and selected-object settings intentionally. Export a test GLB and compare in a separate viewer and in the target app.
- Consider glTF mesh and texture compression only with compatible runtime decoders and measured load benefit. Don't enable a codec without including the loader counterpart.
- Keep original file and write a new version when modifying source content; preserve route/POI anchors and validate orientation/scale.

## Imported-model edits

- **Global light/color changes**: modify scene light/environment/renderer first; runtime effect applies to existing GLB.
- **Recolor named parts**: traverse meshes by stable IDs and clone shared materials when a change must affect only one object.
- **Hide/show or offset a named object**: target mesh by stable ID; avoid changing shared parent transforms unexpectedly.
- **New windows**: edit source geometry in Blender for real openings; for visual-only upgrades add instanced facade overlays aligned with actual surfaces.
- **Rebuild architecture**: document which asset is newly generated and which is sourced; preserve geospatial alignment if relevant.

Upstream references:
https://threejs.org/manual/pages/loading-3d-models.html
https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html
