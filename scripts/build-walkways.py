"""Generate the outdoor walking grid from the campus GLB (NumPy and Pillow)."""
import gzip
import json
from collections import deque
from pathlib import Path
from struct import unpack_from

import numpy as np
from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
ORIGIN = (-778, -878)
STEP = 2
WIDTH, HEIGHT = 700, 880
NEIGHBORS = ((1, 0), (-1, 0), (0, 1), (0, -1))

PAVED = {
    "Warm limestone paths", "Park paving", "Garden path stone", "Campus concrete plain",
    "Memorial garden path", "Sunken park paving", "Main gate path", "Main gate courtyard stone",
    "Main gate courtyard path", "BH-6 walk", "Southern recreation walk", "Robo Park path",
    "Helipad west parking walk", "Sports Centre west paving", "Southern mess paving",
    "BH-9 path", "BH-9 paving", "Food court paving", "XL Arena grounds paving",
    "XL Arena plaza concrete", "XL Arena plaza walk", "BH-1 food stalls plaza", "BH-1 food stalls aisle",
    "Auditorium precinct paving", "Auditorium precinct aisle", "Mess pavilion paving",
    "Hospital and Architecture precinct paving", "Hospital and Architecture precinct walk",
    "Agriculture field path",
}
EXCLUDED = (
    "Cricket boundary stand", "Cricket pitch", "Cricket stadium four", "Hardaspur cricket infield",
    "Hardaspur lawn tennis", "IT Tech solar roof corner", "Robo Park statue", "Tower",
    "Uni Mall and IT Tech precinct concrete infill",
    "East parking and building concrete infill",
    "Southern hostel and agriculture block concrete infill",
)
OBSTACLES = {
    "Reference orange running-bond brick", "Slate charcoal roofs", "Robot monument navy",
    "Robot monument gold", "Memorial garden hedge", "Sunken park hedge", "Main gate pavilion",
    "Main gate courtyard stone", "Main gate courtyard curb", "BH-6 walls", "BH-6 roof light",
    "Southern recreation tree", "Southern recreation stone", "Robo Park rim", "Robo Park green",
    "Robo Park green light", "Robo Park green shade", "Southern mess wall", "Southern mess roof",
    "BH-9 wall", "BH-9 roof", "Food court wall", "Food court shade", "XL Arena grounds wall",
    "XL Arena grounds roof", "XL Arena plaza stone", "XL Arena plaza stone cap", "BH-1 food stalls wall",
    "BH-1 food stalls roof", "Auditorium precinct lower roof", "Auditorium precinct auditorium roof",
    "Auditorium precinct silver", "Auditorium precinct wall", "Auditorium precinct opening",
    "Mess pavilion stone", "Mess pavilion stall", "Mess pavilion service",
    "Hospital and Architecture precinct wall", "Hospital and Architecture precinct roof blue",
    "Hospital and Architecture precinct utility", "Hospital and Architecture precinct roof pale",
    "Campus lamp graphite", "Agriculture shed wall", "Agriculture roof zinc",
    "Agriculture roof pale zinc", "Campus landscape Bark", "Campus landscape Bark light",
}


def load_model():
    source = ROOT / "public/maps/LPU-Brick-Campus-lit.glb"
    runtime = ROOT / "dist/maps/LPU-Brick-Campus-lit.glb.gz"
    raw = source.read_bytes()
    if raw != gzip.decompress(runtime.read_bytes()):
        raise ValueError("Synchronize the editable and served campus GLB before building routes.")
    size = unpack_from("<I", raw, 12)[0]
    return json.loads(raw[20:20 + size]), raw[28 + size:]


def triangles(model, buffer, node, primitive):
    def read(index, columns):
        accessor = model["accessors"][index]
        view = model["bufferViews"][accessor["bufferView"]]
        dtype = np.dtype({5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}[accessor["componentType"]])
        offset = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        stride = view.get("byteStride", dtype.itemsize * columns)
        return np.ndarray((accessor["count"], columns), dtype=dtype, buffer=buffer,
                          offset=offset, strides=(stride, dtype.itemsize))

    points = read(primitive["attributes"]["POSITION"], 3).astype(float) * node.get("scale", [1, 1, 1])
    if "rotation" in node:
        *axis, w = node["rotation"]
        tangent = 2 * np.cross(axis, points)
        points += w * tangent + np.cross(axis, tangent)
    points += node.get("translation", [0, 0, 0])
    return points[read(primitive["indices"], 1).reshape(-1, 3)]


def paint(pen, tri):
    for points in np.rint((tri[:, :, [0, 2]] - ORIGIN) / STEP).astype(int).tolist():
        pen.polygon([tuple(point) for point in points], fill=255)


def build_mask(model, buffer):
    walk = Image.new("L", (WIDTH, HEIGHT))
    blocked = Image.new("L", (WIDTH, HEIGHT))
    walk_pen, blocked_pen = ImageDraw.Draw(walk), ImageDraw.Draw(blocked)
    for node in model["nodes"]:
        if "mesh" not in node:
            continue
        name = node.get("name", "")
        for surface in model["meshes"][node["mesh"]]["primitives"]:
            material = model["materials"][surface["material"]].get("name", "")
            route = material in PAVED and not name.startswith(EXCLUDED)
            obstacle = (material in OBSTACLES or "trunk" in material.lower() or name.startswith("Tree trunk")
                        or material.startswith("Agriculture greenhouse"))
            if not route and not obstacle:
                continue
            tri = triangles(model, buffer, node, surface)
            high, low = tri[:, :, 1].max(1), tri[:, :, 1].min(1)
            if route:
                normal = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
                upward = np.abs(normal[:, 1])
                horizontal = upward > np.hypot(normal[:, 0], normal[:, 2]) * 1.2
                paint(walk_pen, tri[horizontal & (upward > .03) & (low >= 2.9) & (high < 11)])
            if obstacle:
                selected = high > 4.1
                if material == "Campus lamp graphite":
                    selected &= low < 6
                paint(blocked_pen, tri[selected])
    return (np.asarray(walk) > 0) & (np.asarray(blocked) == 0)


def connected_network(mask):
    labels = np.zeros(mask.shape, np.int32)
    largest_id, largest_size, next_id = 0, 0, 0
    for z, x in np.argwhere(mask):
        if labels[z, x]:
            continue
        next_id += 1
        labels[z, x] = next_id
        queue = deque([(int(x), int(z))])
        size = 0
        while queue:
            a, b = queue.popleft()
            size += 1
            for dx, dz in NEIGHBORS:
                u, v = a + dx, b + dz
                if 0 <= u < WIDTH and 0 <= v < HEIGHT and mask[v, u] and not labels[v, u]:
                    labels[v, u] = next_id
                    queue.append((u, v))
        if size > largest_size:
            largest_id, largest_size = next_id, size
    if largest_size < 10_000:
        raise ValueError("The model did not yield a connected campus walkway network.")
    return labels == largest_id


def main():
    network = connected_network(build_mask(*load_model()))
    rows = [np.flatnonzero(np.diff(np.r_[False, row, False])).tolist() for row in network]
    data = dict(origin=ORIGIN, step=STEP, width=WIDTH, rows=rows)
    (ROOT / "dist/walkways.json").write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Saved {int(network.sum()):,} connected walkway cells.")


if __name__ == "__main__":
    main()
