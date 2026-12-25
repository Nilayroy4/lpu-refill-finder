// Illustrative deterministic neighborhood: geometry + roads + parks.
// Designed as an importable module, not a full game engine or geographic map.
import * as THREE from 'three';

function seededRandom(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export function createNeighborhood({ seed = 42, blocks = 6, blockSize = 22, roadWidth = 5 } = {}) {
  const group = new THREE.Group();
  group.name = 'procedural-neighborhood';
  const rand = seededRandom(seed);
  const extent = blocks * blockSize;
  const offset = extent / 2;
  const grass = new THREE.MeshStandardMaterial({ color: 0x83b17b, roughness: 1 });
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x55616b, roughness: 0.95 });
  const facade = [0xd6d3c8, 0xb2c4bd, 0xd6b9a7, 0xa9b9cb]
    .map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
  const parkMat = new THREE.MeshStandardMaterial({ color: 0x66a46b, roughness: 1 });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(extent + 30, extent + 30), grass);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.name = 'ground';
  group.add(ground);

  const roadGeometryH = new THREE.BoxGeometry(extent + roadWidth, 0.04, roadWidth);
  const roadGeometryV = new THREE.BoxGeometry(roadWidth, 0.04, extent + roadWidth);
  for (let i = 0; i <= blocks; i++) {
    const p = i * blockSize - offset;
    const horizontal = new THREE.Mesh(roadGeometryH, asphalt);
    horizontal.position.set(0, 0.02, p);
    horizontal.receiveShadow = true;
    const vertical = new THREE.Mesh(roadGeometryV, asphalt);
    vertical.position.set(p, 0.02, 0);
    vertical.receiveShadow = true;
    group.add(horizontal, vertical);
  }

  // One shared box geometry for repeated buildings; each instance varies in transform.
  const baseBox = new THREE.BoxGeometry(1, 1, 1);
  const lots = [[], [], [], []];
  const dummy = new THREE.Object3D();
  for (let x = 0; x < blocks; x++) for (let z = 0; z < blocks; z++) {
    const centerX = (x + 0.5) * blockSize - offset;
    const centerZ = (z + 0.5) * blockSize - offset;
    if ((x + z + seed) % 7 === 0) {
      const park = new THREE.Mesh(
        new THREE.BoxGeometry(blockSize - roadWidth - 1, 0.06, blockSize - roadWidth - 1), parkMat
      );
      park.position.set(centerX, 0.05, centerZ);
      park.receiveShadow = true;
      park.name = `park-${x}-${z}`;
      group.add(park);
      continue;
    }
    lots[Math.floor(rand() * facade.length)].push({
      id: `building-${x}-${z}`,
      x: centerX,
      z: centerZ,
      width: blockSize - roadWidth - 2 - rand() * 2,
      depth: blockSize - roadWidth - 2 - rand() * 2,
      height: 8 + rand() * 25,
    });
  }

  const buildingIndex = new Map();
  lots.forEach((data, styleIndex) => {
    if (!data.length) return;
    const mesh = new THREE.InstancedMesh(baseBox, facade[styleIndex], data.length);
    mesh.name = `building-style-${styleIndex}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    data.forEach((b, i) => {
      dummy.position.set(b.x, b.height / 2 + 0.04, b.z);
      dummy.scale.set(b.width, b.height, b.depth);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      buildingIndex.set(`${mesh.name}:${i}`, b.id);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  });
  group.userData.buildingIndex = buildingIndex; // picking: `${mesh.name}:${intersection.instanceId}`
  return group;
}
