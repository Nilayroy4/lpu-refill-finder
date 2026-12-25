#!/usr/bin/env python3
"""Inspect basic glTF 2.0 / GLB metadata without external Python packages.

Usage:
  python audit_glb.py /path/to/model.glb
  python audit_glb.py /path/to/model.gltf --json

This is a structural diagnostic, NOT a validation of renderer appearance.
"""

import argparse
import json
from pathlib import Path
import struct
import sys


def read_gltf(path: Path):
    if path.suffix.lower() == '.gltf':
        return json.loads(path.read_text(encoding='utf-8')), []
    if path.suffix.lower() != '.glb':
        raise ValueError('Supported files: .glb or .gltf')
    warnings = []
    with path.open('rb') as f:
        header = f.read(12)
        if len(header) != 12:
            raise ValueError('Incomplete GLB header')
        magic, version, length = struct.unpack('<4sII', header)
        if magic != b'glTF' or version != 2:
            raise ValueError('Not a GLB 2.0 file')
        actual = path.stat().st_size
        if actual != length:
            warnings.append(f'File length mismatch: header={length}, actual={actual}')
        if length > actual:
            raise ValueError('Truncated GLB file')
        gltf = None
        while f.tell() + 8 <= length:
            chunk_header = f.read(8)
            chunk_length, kind = struct.unpack('<I4s', chunk_header)
            if chunk_length > length - f.tell():
                raise ValueError('Chunk extends past GLB end')
            if kind == b'JSON':
                data = f.read(chunk_length)
                if gltf is not None:
                    warnings.append('More than one JSON chunk found')
                gltf = json.loads(data.rstrip(b' \t\r\n\x00').decode('utf-8'))
            else:
                f.seek(chunk_length, 1)
        if gltf is None:
            raise ValueError('GLB missing JSON chunk')
    return gltf, warnings


def audit(path: Path):
    obj, warnings = read_gltf(path)
    accessors = obj.get('accessors', [])
    mesh_primitives = 0
    triangles = 0
    non_triangle_primitives = 0
    for mesh in obj.get('meshes', []):
        for prim in mesh.get('primitives', []):
            mesh_primitives += 1
            idx = prim.get('indices')
            a = idx if idx is not None else prim.get('attributes', {}).get('POSITION')
            count = 0
            if isinstance(a, int) and 0 <= a < len(accessors):
                count = accessors[a].get('count', 0)
            if prim.get('mode', 4) == 4:
                triangles += count // 3
            else:
                non_triangle_primitives += 1
    nodes = obj.get('nodes', [])
    names = [n['name'] for n in nodes if n.get('name')]
    duplicate_names = sorted({n for n in names if names.count(n) > 1})
    if duplicate_names:
        warnings.append('Duplicate node names can make runtime lookups ambiguous: ' + ', '.join(duplicate_names[:10]))
    if not names:
        warnings.append('No named nodes; selection and targeted editing may be difficult')
    if not obj.get('materials'):
        warnings.append('No declared materials; check imported model appearance')
    if non_triangle_primitives:
        warnings.append(f'{non_triangle_primitives} non-triangle primitive(s): triangle estimate excludes these')
    for category in ('images', 'buffers'):
        for record in obj.get(category, []):
            uri = record.get('uri')
            if uri and not uri.startswith('data:') and not uri.startswith('http') and not (path.parent / uri).exists():
                warnings.append(f'Missing external {category[:-1]} path: {uri}')

    return {
        'file': str(path),
        'bytes': path.stat().st_size,
        'assetVersion': obj.get('asset', {}).get('version'),
        'scenes': len(obj.get('scenes', [])),
        'nodes': len(nodes),
        'namedNodes': len(names),
        'meshObjects': len(obj.get('meshes', [])),
        'meshPrimitives': mesh_primitives,
        'estimatedTriangles': triangles,
        'materials': len(obj.get('materials', [])),
        'textures': len(obj.get('textures', [])),
        'images': len(obj.get('images', [])),
        'animations': len(obj.get('animations', [])),
        'topLevelNodeNamesSample': names[:24],
        'warnings': warnings,
        'note': 'Counts use glTF accessors. This does not check appearance, UV quality, actual GPU costs or physical scale.',
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model', type=Path, help='Path to GLB or glTF model')
    parser.add_argument('--json', action='store_true', help='Machine-readable JSON output')
    args = parser.parse_args()
    try:
        report = audit(args.model)
    except (ValueError, OSError, json.JSONDecodeError) as exc:
        print(f'ERROR: {exc}', file=sys.stderr)
        return 1
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print('GLB/glTF audit: ' + report['file'])
        for key, value in report.items():
            if key in {'file', 'warnings', 'note', 'topLevelNodeNamesSample'}:
                continue
            print(f'  {key:20} {value}')
        print('  node name sample: ' + ', '.join(report['topLevelNodeNamesSample']))
        for msg in report['warnings']:
            print('  WARNING: ' + msg)
        print('\nNote: ' + report['note'])
    return 0


if __name__ == '__main__':
    sys.exit(main())
