// Example for projects with the "three" npm package installed.
// Integrate once into an existing scene; do not attach multiple light rigs.
import * as THREE from 'three';

export function createCityLighting(scene, renderer, { worldHalfExtent = 120 } = {}) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const hemisphere = new THREE.HemisphereLight(0xcfe7ff, 0x7c7766, 1.1);
  const sun = new THREE.DirectionalLight(0xffe5c1, 2.4);
  sun.position.set(110, 70, 90);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -worldHalfExtent,
    right: worldHalfExtent,
    top: worldHalfExtent,
    bottom: -worldHalfExtent,
    near: 0.1,
    far: 500,
  });
  sun.shadow.normalBias = 0.02;
  sun.shadow.bias = -0.0001;
  sun.target.position.set(0, 0, 0);
  scene.add(hemisphere, sun, sun.target);

  const previousBackground = scene.background;
  const presets = {
    noon: { sun: 2.3, fill: 1.0, pos: [50, 220, 65], color: 0xfff5e8, sky: 0xaed8f7, exposure: 1.0 },
    morning: { sun: 2.0, fill: 0.9, pos: [-120, 80, 90], color: 0xffd6a1, sky: 0xa6cfee, exposure: 1.0 },
    'golden-hour': { sun: 2.4, fill: 1.1, pos: [110, 70, 90], color: 0xffe5c1, sky: 0xaecce5, exposure: 1.0 },
    evening: { sun: 1.3, fill: 0.65, pos: [-140, 35, 65], color: 0xffb47a, sky: 0x8599be, exposure: 0.95 },
    night: { sun: 0.05, fill: 0.22, pos: [0, 200, 0], color: 0x8caaff, sky: 0x111f3a, exposure: 0.95 },
  };

  function setPreset(name) {
    const p = presets[name];
    if (!p) throw new Error(`Unknown city lighting preset: ${name}`);
    sun.position.set(...p.pos);
    sun.color.setHex(p.color);
    sun.intensity = p.sun;
    sun.castShadow = name !== 'night';
    hemisphere.intensity = p.fill;
    scene.background = new THREE.Color(p.sky);
    renderer.toneMappingExposure = p.exposure;
    sun.shadow.camera.updateProjectionMatrix();
  }

  setPreset('golden-hour');
  return {
    sun, hemisphere, setPreset,
    dispose() {
      scene.remove(sun, sun.target, hemisphere);
      scene.background = previousBackground;
      sun.shadow.map?.dispose();
    },
  };
}
