"""Run inside Blender (requires bpy). Adds a demonstrative stylized building.

Usage in Blender's Scripting workspace: open this file and click Run Script.
OR: blender --background --python blender-modular-building.py

Does not clear any existing scene and does not export automatically.
"""

import bpy


BUILDING = {'width': 12.0, 'depth': 9.0, 'height': 15.0, 'floors': 5, 'windows_per_floor': 5}


def material(name, rgb, roughness=0.8, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1.0)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    if shader is not None:
        shader.inputs['Base Color'].default_value = (*rgb, 1.0)
        shader.inputs['Roughness'].default_value = roughness
        shader.inputs['Metallic'].default_value = metallic
    return mat


def box(name, loc, dims, mat, collection):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    # Primitive is created in current context collection; move into our collection.
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def build():
    spec = BUILDING
    col = bpy.data.collections.new('Demo_Modular_Building')
    bpy.context.scene.collection.children.link(col)
    facade = material('City_Demo_Facade', (0.75, 0.79, 0.77), roughness=0.88)
    glass = material('City_Demo_Window_Glass', (0.16, 0.30, 0.40), roughness=0.2)
    roof = material('City_Demo_Roof', (0.36, 0.43, 0.45))
    trim = material('City_Demo_Trim', (0.86, 0.83, 0.75))
    w, d, h = spec['width'], spec['depth'], spec['height']
    main = box('Demo_Building_Shell', (0, 0, h / 2), (w, d, h), facade, col)
    main['asset_type'] = 'building'
    main['semantic_id'] = 'demo-building-01'
    box('Demo_Roof_Parapet', (0, 0, h + 0.35), (w + 0.4, d + 0.4, 0.7), roof, col)
    floors, bays = spec['floors'], spec['windows_per_floor']
    for floor in range(floors):
        z = (floor + 0.55) * h / floors
        for bay in range(bays):
            x = (bay + 1) * w / (bays + 1) - w / 2
            box(f'Demo_Window_F{floor + 1:02d}_B{bay + 1:02d}',
                (x, -d / 2 - 0.09, z), (1.2, 0.14, 1.65), glass, col)
            box(f'Demo_Window_Sill_F{floor + 1:02d}_B{bay + 1:02d}',
                (x, -d / 2 - 0.17, z - 0.91), (1.34, 0.2, 0.18), trim, col)
    box('Demo_Entrance_Door', (0, -d / 2 - 0.12, 1.3), (2.0, 0.15, 2.6), glass, col)
    print(f'Created demo building in collection {col.name} with {len(col.objects)} objects.')
    print('Export this collection as GLB after checking appearance; this is facade geometry, not cut-through windows.')


if __name__ == '__main__':
    build()
