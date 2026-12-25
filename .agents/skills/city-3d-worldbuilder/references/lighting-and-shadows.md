# Lighting, shadows, color and environment — practical design reference

## Lighting model

Start with one controllable primary sun (directional light) plus restrained sky/hemisphere fill. For photorealism, use physically coherent materials and optional environment lighting; for stylized city-builder scenes, use intentional warm/cool contrast with readable architecture. Prefer a time-of-day rig over independently hardcoded lights in multiple components.

- **Sun**: directional light casts main shadows. Direction depends on `light.position` and `light.target`, NOT the light's Euler rotation. Set target, attach target to scene, frame shadow camera around visible region.
- **Sky fill**: hemisphere/ambient light gives shadow-side readability; too much fill flattens volume. Ambient light does not produce contact shadows.
- **Exposure and tone mapping**: ensure a consistent color pipeline (`renderer.outputColorSpace` and tone mapping supported by the installed engine version); change exposure with intention, do not compensate for broken materials by excessively increasing all lights.
- **Color**: late-afternoon sun warm, ambient sky cool; noon neutral. Keep road, trees and buildings distinct after tone mapping.
- **Atmosphere**: optional background sky, fog for scale, subtle environment/reflection map where supported. For city scenes, avoid heavy bloom, saturated glow or thick fog hiding important routes.

## Working Three.js recipe

1. Inspect existing scene and verify no duplicate light rigs.
2. `renderer.shadowMap.enabled = true`; choose a shadow type supported by installed Three.js version (`PCFShadowMap` is a conventional safe choice).
3. `sun.castShadow = true` and set `sun.shadow.mapSize.set(2048, 2048)` as a **starting point**, not a universal rule.
4. Fit the orthographic shadow frustum to the relevant visible/playable space: `left/right/top/bottom/near/far`. A huge frustum with a small map makes blurry, low-detail shadows. A too-tight frustum clips them.
5. Meshes that should cast shadows need `castShadow=true`; receiving ground/roofs need `receiveShadow=true`. A receiving plane alone cannot show a shadow if the caster, light or renderer shadow setting is missing.
6. Tune `sun.shadow.bias` and `sun.shadow.normalBias` carefully only after verifying normal orientation and shadow-camera clipping. Excessive bias causes floating/detached shadows.
7. If shadows look too sharp, adjust sun visual direction/time, soft-filter strategy, material, and ambient fill. True large-area softness is not automatically delivered by a standard directional shadow map. Avoid promising physically soft penumbras without an appropriate method.
8. Test model facing both directions, roofs, intersections and trees at day and dusk, including under an overhanging building.

## Preset specification

| Mood | Sun | Fill | Sky | Key visual |
| --- | --- | --- | --- | --- |
| Morning | low/mid elevation, warm | cool, moderate | pale blue | longer directional shadows |
| Noon | high elevation, neutral | moderate | clear blue | short shadows, crisp forms |
| Golden hour | low elevation, warm | cooler and darker | orange-to-blue | long dramatic shadows |
| Overcast | subdued direct sun | broad cool fill | grey-blue | restrained contrast; fake hard shadows discouraged |
| Night | sun off or near-zero | low sky/moon fill | deep blue | emissive windows + selective streetlamp lights |

Do not render thousands of real-time point lights for city windows. Use emissive materials for distant lights and a few actual lights near the active camera/important landmarks, ideally culled and budgeted. A day/night toggle changes sun, sky, exposure, emissive appearance, and optional fog coherently—not only the icon.

## Troubleshooting matrix

| Symptom | First checks |
| --- | --- |
| Scene looks faded/washed out | tone mapping + exposure; texture color space; too much ambient fill; material albedo too light; overbright sun |
| Everything is dull | no directional key light; shadows switched off; overly matte materials; incorrect view/lighting balance |
| No shadows | `renderer.shadowMap.enabled`; light casts shadow; mesh `castShadow`; ground `receiveShadow`; sun frustum |
| Jagged shadows | frustum too large; low map resolution; poor geometry edges; wrong filter for installed renderer |
| Black patches / acne | normals; coplanar geometry; shadow bias/normalBias; source mesh issues |
| Floating shadow / light leak | excessive bias; missing ground geometry; incorrect far/near; transparent surfaces |
| Night is too dark | minimal sky fill plus selective practical lights; retain selectable map routes |
| Mobile lags after enabling shadows | reduce resolution, limit casters, fewer lights, shadow frustum/chunk strategies, quality toggle |

For dynamic long-distance open-world maps consider cascaded/other scalable shadow methods only if compatible with your renderer and measured need. Otherwise fit the sun shadow camera around relevant visible space or use precomputed shadows for distant geometry.

API references:
- https://threejs.org/docs/pages/DirectionalLight.html
- https://threejs.org/docs/pages/WebGLRenderer
- https://threejs.org/docs/pages/InstancedMesh.html
