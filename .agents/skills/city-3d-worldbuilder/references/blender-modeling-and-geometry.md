# Blender geometry authoring, procedural modelling and structural edits

## What Blender can do that a runtime GLB viewer generally cannot

Editable mesh topology, actual window/door openings, bevels, boolean cuts, UV mapping, object hierarchy, generated roof geometry, mesh modifiers, Geometry Nodes, sculpted terrain, mesh cleanup, baking and LOD authoring belong in the source asset/DCC pipeline. The website renderer is best for light, scene composition, interaction, materials and data-driven overlays.

## Recommended modeling operations by task

| Task | Blender approach | Runtime approach |
| --- | --- | --- |
| Building blockout | footprint cubes, extrusions, measurements, hierarchy | boxes / procedural mesh |
| Windows as surface details | repeat/Array + facade panels | instanced meshes or material atlases |
| Actual window cavities | inset/extrude or Boolean then cleanup | must modify source or regenerate mesh |
| Roofs | mesh editing / bevels / custom profile | procedural primitives for stylized roofs |
| Sidewalks & roads | curves with bevel or custom mesh strips | road graph meshes / segment builders |
| Trees | authored low-poly tree species/Geometry Nodes | instanced tree GLBs, LOD |
| Terrain | subdivided mesh, displacement or heightfield | heightmap geometry/chunked terrain |
| Repeated details | Array, Geometry Nodes | InstancedMesh |
| Textures | UV unwrap, bake, PBR textures | GLTF materials and texture pipeline |

## Blender automation rules

1. Always check whether Blender and Python `bpy` are available. Do not claim scripts ran if they were not executed.
2. If an existing `.blend` contains authored work, **never start by clearing the entire scene**. Save/duplicate the original or create new objects in a dedicated collection. Use stable names and preserve original collections.
3. Respect the model's units (commonly meters) and Z-up authoring axis. Verify export Y-up conversion and how it lines up in the website scene.
4. Prefer linked duplicates/instances and modifier workflows for repetition; don't blindly create tens of thousands of independent window objects.
5. Create reusable material slots and parameterize building size, floor height, facade style, windows and roof features.
6. Apply modifiers/transforms when required for correct export but avoid destructive operations on original assets.
7. Verify face normals, overlaps, mesh manifoldness where needed, UVs, selected export scope, and post-export appearance in the target renderer.

## Source editing procedure for a real building

Inspect building mesh and scale → label target facades → measure floor/bay rhythm → create a non-destructive duplicate or backup → add geometry/details → check windows not on walls with no room or behind structural obstacles → bake unsupported materials → export revised GLB → verify scene-space anchor and dimensions against original GLB → update the website reference only after QA.

## Headless or scripted creation

`examples/blender-modular-building.py` creates a demonstration building and window facade in a dedicated collection without deleting other Blender objects. It requires Blender's own Python (`bpy`); ordinary CPython won't run it. It does NOT export a GLB automatically. In Blender, export only the intended objects via File > Export > glTF 2.0 (.glb), or add an explicit controlled export step appropriate to the installed Blender version.

## Advanced modeling concepts worth considering

- Procedural roofs/extrusions from footprint polygons, normals and spline frames.
- Weighted normals and bevels to improve highlights on stylized hard surfaces.
- Efficient UV atlases and trim sheets for modular facade kits.
- LOD0/LOD1/LOD2, billboards and collision-proxy meshes.
- Hierarchical naming and custom properties containing building zone, ID, POI and ownership.
- Chunked terrain meshes with matching seams and carefully authored water edges.

Do not interpret a 2D screenshot as evidence of hidden facade details. If exact geometry is not available, communicate which parts are illustrative.
