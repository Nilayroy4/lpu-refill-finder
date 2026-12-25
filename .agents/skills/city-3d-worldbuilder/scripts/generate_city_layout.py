#!/usr/bin/env python3
"""Generate a seeded, illustrative rectangular mini-city JSON layout.

Example:
  python generate_city_layout.py --rows 8 --cols 8 --seed 42 --output city-layout.json

Units are meters. Roads are *centerlines* of horizontal and vertical grid roads.
Does not generate meshes, textures, accurate GIS, or traffic simulation.
"""

import argparse
import json
from pathlib import Path
import random


def generate(rows, cols, spacing, road_width, seed):
    rng = random.Random(seed)
    minx = -cols * spacing / 2
    minz = -rows * spacing / 2
    roads = []
    for r in range(rows + 1):
        z = minz + r * spacing
        roads.append({'id': f'road-h-{r}', 'from': [minx, z], 'to': [minx + cols * spacing, z], 'width': road_width})
    for c in range(cols + 1):
        x = minx + c * spacing
        roads.append({'id': f'road-v-{c}', 'from': [x, minz], 'to': [x, minz + rows * spacing], 'width': road_width})
    parcels, buildings, parks = [], [], []
    facade_colors = ['#d6d3c8', '#b2c4bd', '#d6b9a7', '#a9b9cb']
    footprint_limit = spacing - road_width - 2.0
    for r in range(rows):
        for c in range(cols):
            x, z = minx + (c + 0.5) * spacing, minz + (r + 0.5) * spacing
            pid = f'parcel-{r}-{c}'
            is_park = rng.random() < 0.16
            zone = 'park' if is_park else rng.choice(['residential', 'commercial', 'residential', 'civic'])
            parcels.append({'id': pid, 'center': [round(x, 2), round(z, 2)], 'zone': zone, 'size': [footprint_limit, footprint_limit]})
            if is_park:
                parks.append({'id': f'park-{r}-{c}', 'parcelId': pid, 'center': [round(x, 2), round(z, 2)], 'size': footprint_limit})
            else:
                width = round(footprint_limit * rng.uniform(0.75, 1.0), 2)
                depth = round(footprint_limit * rng.uniform(0.75, 1.0), 2)
                height = round(rng.uniform(8, 18 if zone == 'residential' else 36), 2)
                buildings.append({
                    'id': f'building-{r}-{c}', 'parcelId': pid, 'zone': zone,
                    'position': [round(x, 2), round(height / 2, 2), round(z, 2)],
                    'size': [width, height, depth], 'facadeColor': rng.choice(facade_colors)
                })
    return {
        'schemaVersion': '1.0', 'units': 'meters', 'upAxis': 'Y', 'seed': seed,
        'grid': {'rows': rows, 'cols': cols, 'spacing': spacing, 'roadWidth': road_width},
        'roads': roads, 'parcels': parcels, 'buildings': buildings, 'parks': parks,
        'metadata': {'purpose': 'Illustrative city layout; do not use as a real geospatial campus map.'}
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--rows', type=int, default=6)
    parser.add_argument('--cols', type=int, default=6)
    parser.add_argument('--spacing', type=float, default=22.0)
    parser.add_argument('--road-width', type=float, default=5.0)
    parser.add_argument('--seed', type=int, default=42)
    parser.add_argument('--output', type=Path, default=Path('city-layout.json'))
    args = parser.parse_args()
    if not 1 <= args.rows <= 200 or not 1 <= args.cols <= 200:
        parser.error('rows and cols must each be between 1 and 200')
    if args.spacing <= 0 or not 0 < args.road_width < args.spacing - 3:
        parser.error('spacing must be positive, road-width > 0 and road-width < spacing - 3')
    result = generate(args.rows, args.cols, args.spacing, args.road_width, args.seed)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')
    print(f"Wrote {args.output} | {len(result['roads'])} roads, {len(result['buildings'])} buildings, {len(result['parks'])} parks")


if __name__ == '__main__':
    main()
