"""Converts a designer's FBX into the site's web model (GLB) and iOS AR Quick Look model (USDZ).

Run headless with Blender, once per product:

  Blender -b --factory-startup --python scripts/product/convert_fbx.py -- \
      --fbx ~/Downloads/koltuk.fbx --out public/sites/mechacorp/product --name armchair

The FBX should be in metres. Material names become the finish slots the site recolours
(scene.json → products[].finishes[].colors), so keep them short and stable: top, body, frame...
The GLB is Draco-compressed with JPEG textures; the USDZ keeps full geometry for AR.
"""

import argparse
import json
import os
import sys

import bpy
import mathutils


def args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--fbx", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--name", required=True)
    p.add_argument("--no-draco", action="store_true")
    return p.parse_args(argv)


def world_bounds(objs):
    mn = mathutils.Vector((1e9, 1e9, 1e9))
    mx = mathutils.Vector((-1e9, -1e9, -1e9))
    for o in objs:
        for c in o.bound_box:
            w = o.matrix_world @ mathutils.Vector(c)
            mn = mathutils.Vector(map(min, mn, w))
            mx = mathutils.Vector(map(max, mx, w))
    return mn, mx


def main():
    a = args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=os.path.expanduser(a.fbx))

    # Drop anything that is not geometry (cameras, lights, empties left by the modeller).
    for o in list(bpy.context.scene.objects):
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]

    # Bake transforms so both exporters see plain metres, then stand the model on the origin.
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    mn, mx = world_bounds(meshes)
    shift = mathutils.Vector((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z))
    for o in meshes:
        o.data.transform(mathutils.Matrix.Translation(shift))
    mn, mx = world_bounds(meshes)

    # Pack textures so the exporters can embed them even when the .fbm folder is gone.
    for img in bpy.data.images:
        if img.source == "FILE" and not img.packed_file and img.has_data:
            img.pack()

    os.makedirs(a.out, exist_ok=True)
    glb = os.path.join(a.out, f"{a.name}.glb")
    usdz = os.path.join(a.out, f"{a.name}.usdz")
    bpy.ops.export_scene.gltf(
        filepath=glb,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_image_format="JPEG",
        export_jpeg_quality=82,
        export_draco_mesh_compression_enable=not a.no_draco,
        export_draco_mesh_compression_level=7,
        export_draco_position_quantization=16,
        export_draco_normal_quantization=12,
        export_draco_texcoord_quantization=12,
    )
    bpy.ops.wm.usd_export(
        filepath=usdz,
        export_materials=True,
        convert_orientation=True,
        export_global_forward_selection="NEGATIVE_Z",
        export_global_up_selection="Y",
    )
    size = mx - mn
    report = {
        "name": a.name,
        "size_m": [round(size.x, 4), round(size.y, 4), round(size.z, 4)],
        "materials": sorted({s.material.name for o in meshes for s in o.material_slots if s.material}),
        "triangles": sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons),
        "glb_bytes": os.path.getsize(glb),
        "usdz_bytes": os.path.getsize(usdz),
    }
    print("REPORT " + json.dumps(report))


main()
