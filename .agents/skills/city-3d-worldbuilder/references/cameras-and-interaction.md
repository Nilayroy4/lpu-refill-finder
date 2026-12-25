# Camera, navigation and interactive 3D maps

## Camera modes

- **Orthographic/isometric**: clean, map-like city-builder appearance; predictable scale; carefully set camera height/azimuth and `zoom`/projection bounds.
- **Perspective**: cinematic depth and landmarks; tune FOV and distance so user reference screenshot matches.
- **Top-down**: route finding / parcel editing; offers easier placement interactions, but less readable facade depth.
- **Orbit/360-degree**: revolve around meaningful scene center, with well-chosen polar/azimuth/distance bounds.

## Initial view requirement

If the user gives a screenshot of the intended starting camera, match its angle, target and framing **before** starting interactions. Store initial camera position, controls target and zoom as constants or settings. Resize the viewport without resetting user interaction to the initial camera. Include a reset/home button that restores initial state **only when invoked**.

Orbit controls checklist: enable damping, call update every active render tick as appropriate, tune min/max zoom, polar bounds (avoid flipping beneath terrain), optional panning limits, pointer drag mapping, mouse wheel, touch pinch, one-finger orbit, and avoid pointer interception by HTML navigation elements. Keep `autoRotate` optional and disable/pause it during intentional user input unless requested otherwise. Use viewport resize handler to update camera projection and renderer size.

## Map-specific interaction

- Use raycasting/picking for model taps/clicks and highlight selected mesh without mutating shared material on every instance.
- For `InstancedMesh`, handle `instanceId` and map it to a stable city entity ID.
- Derive tooltip labels, POI selection and route data from semantic world data, not approximate screen pixel positions.
- Add navigation controls for keyboard where feasible and a fallback for users who can't use 3D drag.
- For mobile, test pan vs page scroll conflict, passive touch behavior, touch-action on canvas, tap target size, pinch and orientation changes.
- Maintain scene controls across UI state changes, day/night toggles and filter updates.

## Visual acceptance

Compare screenshots of the initial angle and a user-orbited angle. Confirm terrain remains in view; route markers don't vanish or detach; labels avoid severe overlap; the scene neither jumps nor reorients when selecting a building. Test portrait mobile and desktop layouts separately.

Official API: https://threejs.org/docs/pages/OrbitControls.html
