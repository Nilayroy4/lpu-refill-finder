// Procedural low-poly pedestrian and vehicle meshes + smooth closed-loop animation.

function createBuilder() {
  const positions = [];
  const normals = [];
  const indices = [];

  function pushVertex(px, py, pz, nx, ny, nz) {
    const len = Math.hypot(nx, ny, nz) || 1;
    positions.push(px, py, pz);
    normals.push(nx / len, ny / len, nz / len);
    return positions.length / 3 - 1;
  }

  function addTri(a, b, c) {
    indices.push(a, b, c);
  }

  function addQuad(a, b, c, d) {
    indices.push(a, b, c, a, c, d);
  }

  // Tapered vertical cylinder / frustum along Y with flat or smoothed radial normals.
  function addLatheRing(rBottom, rTop, yBottom, yTop, segments = 8, capTop = false, capBottom = false) {
    const base = positions.length / 3;
    const slope = rBottom - rTop;
    const height = yTop - yBottom || 1;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      pushVertex(ca * rBottom, yBottom, sa * rBottom, ca * height, slope, sa * height);
      pushVertex(ca * rTop, yTop, sa * rTop, ca * height, slope, sa * height);
    }
    for (let i = 0; i < segments; i++) {
      const k = base + i * 2;
      addQuad(k, k + 2, k + 3, k + 1);
    }
    if (capTop && rTop > 0.001) {
      const center = pushVertex(0, yTop, 0, 0, 1, 0);
      for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        const v0 = pushVertex(Math.cos(a0) * rTop, yTop, Math.sin(a0) * rTop, 0, 1, 0);
        const v1 = pushVertex(Math.cos(a1) * rTop, yTop, Math.sin(a1) * rTop, 0, 1, 0);
        addTri(center, v1, v0);
      }
    }
    if (capBottom && rBottom > 0.001) {
      const center = pushVertex(0, yBottom, 0, 0, -1, 0);
      for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        const v0 = pushVertex(Math.cos(a0) * rBottom, yBottom, Math.sin(a0) * rBottom, 0, -1, 0);
        const v1 = pushVertex(Math.cos(a1) * rBottom, yBottom, Math.sin(a1) * rBottom, 0, -1, 0);
        addTri(center, v0, v1);
      }
    }
  }

  function addBox(cx, cy, cz, sx, sy, sz, slopeTopX = 0) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const x0 = cx - hx, x1 = cx + hx;
    const tx0 = x0 + slopeTopX, tx1 = x1 - slopeTopX;
    const y0 = cy - hy, y1 = cy + hy;
    const z0 = cz - hz, z1 = cz + hz;
    const faces = [
      // +Y top
      [[tx0, y1, z0], [tx0, y1, z1], [tx1, y1, z1], [tx1, y1, z0], [0, 1, 0]],
      // -Y bottom
      [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [0, -1, 0]],
      // +X front
      [[x1, y0, z1], [x1, y0, z0], [tx1, y1, z0], [tx1, y1, z1], [1, slopeTopX / (sy || 1), 0]],
      // -X rear
      [[x0, y0, z0], [x0, y0, z1], [tx0, y1, z1], [tx0, y1, z0], [-1, slopeTopX / (sy || 1), 0]],
      // +Z right
      [[x0, y0, z1], [x1, y0, z1], [tx1, y1, z1], [tx0, y1, z1], [0, 0, 1]],
      // -Z left
      [[x1, y0, z0], [x0, y0, z0], [tx0, y1, z0], [tx1, y1, z0], [0, 0, -1]]
    ];
    for (const [p0, p1, p2, p3, n] of faces) {
      const i0 = pushVertex(p0[0], p0[1], p0[2], n[0], n[1], n[2]);
      const i1 = pushVertex(p1[0], p1[1], p1[2], n[0], n[1], n[2]);
      const i2 = pushVertex(p2[0], p2[1], p2[2], n[0], n[1], n[2]);
      const i3 = pushVertex(p3[0], p3[1], p3[2], n[0], n[1], n[2]);
      addQuad(i0, i1, i2, i3);
    }
  }

  function addCylinderZ(cx, cy, cz, radius, width, segments = 8) {
    const hz = width * 0.5;
    const base = positions.length / 3;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      pushVertex(cx + ca * radius, cy + sa * radius, cz - hz, ca, sa, 0);
      pushVertex(cx + ca * radius, cy + sa * radius, cz + hz, ca, sa, 0);
    }
    for (let i = 0; i < segments; i++) {
      const k = base + i * 2;
      addQuad(k, k + 1, k + 3, k + 2);
    }
    for (const side of [-1, 1]) {
      const center = pushVertex(cx, cy, cz + side * hz, 0, 0, side);
      for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        const v0 = pushVertex(cx + Math.cos(a0) * radius, cy + Math.sin(a0) * radius, cz + side * hz, 0, 0, side);
        const v1 = pushVertex(cx + Math.cos(a1) * radius, cy + Math.sin(a1) * radius, cz + side * hz, 0, 0, side);
        addTri(center, side > 0 ? v0 : v1, side > 0 ? v1 : v0);
      }
    }
  }

  function addSphere(cx, cy, cz, radius, stacks = 5, slices = 8) {
    const base = positions.length / 3;
    for (let i = 0; i <= stacks; i++) {
      const phi = (i / stacks) * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let j = 0; j <= slices; j++) {
        const theta = (j / slices) * Math.PI * 2;
        const nx = sp * Math.cos(theta), ny = cp, nz = sp * Math.sin(theta);
        pushVertex(cx + nx * radius, cy + ny * radius, cz + nz * radius, nx, ny, nz);
      }
    }
    const stride = slices + 1;
    for (let i = 0; i < stacks; i++) {
      for (let j = 0; j < slices; j++) {
        const a = base + i * stride + j;
        const b = a + stride;
        addQuad(a, b, b + 1, a + 1);
      }
    }
  }

  function addDisc(cx, cy, cz, rx, rz, segments = 10) {
    const center = pushVertex(cx, cy, cz, 0, 1, 0);
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pushVertex(cx + Math.cos(a) * rx, cy, cz + Math.sin(a) * rz, 0, 1, 0);
    }
    for (let i = 0; i < segments; i++) {
      addTri(center, center + 1 + i + 1, center + 1 + i);
    }
  }

  return {
    addLatheRing,
    addBox,
    addCylinderZ,
    addSphere,
    addDisc,
    build() {
      return {
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        indices: new Uint16Array(indices)
      };
    }
  };
}

export const HELICOPTER_SCALE = 1.56;

export function buildTrafficGeometries(scale = 1) {
  // Stylized miniature human (~4.8 units tall at scale 1.45)
  const personBody = createBuilder();
  personBody.addLatheRing(0.42 * scale, 0.62 * scale, 0.14 * scale, 1.90 * scale, 8, false, true);
  personBody.addLatheRing(0.62 * scale, 0.30 * scale, 1.90 * scale, 2.32 * scale, 8, true, false);

  const personHead = createBuilder();
  personHead.addSphere(0, 2.86 * scale, 0, 0.54 * scale, 5, 8);

  const personShadow = createBuilder();
  personShadow.addDisc(0, 0.09, 0, 0.96 * scale, 0.96 * scale, 10);

  // Low-poly car aligned with front nose pointing along +X
  const carBody = createBuilder();
  carBody.addBox(0, 0.92, 0, 5.6, 1.08, 2.7, 0.25);

  const carCabin = createBuilder();
  carCabin.addBox(-0.22, 1.86, 0, 2.9, 0.88, 2.22, 0.42);

  const carWheels = createBuilder();
  for (const wx of [-1.64, 1.64]) {
    for (const wz of [-1.24, 1.24]) {
      carWheels.addCylinderZ(wx, 0.48, wz, 0.50, 0.36, 8);
    }
  }

  const carHeadlights = createBuilder();
  carHeadlights.addBox(2.74, 0.92, -0.84, 0.22, 0.34, 0.56, 0);
  carHeadlights.addBox(2.74, 0.92, 0.84, 0.22, 0.34, 0.56, 0);

  const carTaillights = createBuilder();
  carTaillights.addBox(-2.74, 0.94, -0.84, 0.22, 0.32, 0.56, 0);
  carTaillights.addBox(-2.74, 0.94, 0.84, 0.22, 0.32, 0.56, 0);

  const carShadow = createBuilder();
  carShadow.addDisc(0, 0.06, 0, 3.25, 1.72, 12);

  // Low-poly helicopter aligned with nose pointing along +X, skids grounded at Y = 0
  const heliBody = createBuilder();
  heliBody.addBox(0.3, 1.85, 0, 6.2, 1.75, 2.55, 0.45);       // Main fuselage hull
  heliBody.addBox(3.75, 1.38, 0, 1.3, 0.92, 1.95, 0.28);      // Tapered nose cone
  heliBody.addBox(-0.6, 2.98, 0, 3.4, 0.72, 1.65, 0.25);      // Top turbine cowling
  heliBody.addBox(-5.2, 2.38, 0, 5.4, 0.62, 0.62, 0.08);      // Tail boom
  heliBody.addBox(-7.85, 3.22, 0, 1.15, 1.75, 0.34, 0.35);    // Swept vertical tail fin
  heliBody.addBox(-6.6, 2.42, 0, 0.85, 0.16, 2.35, 0.04);     // Horizontal tail stabilizers

  const heliCabin = createBuilder();
  heliCabin.addBox(2.2, 2.12, 0, 2.65, 1.15, 2.24, 0.55);     // Front cockpit canopy
  heliCabin.addBox(0.25, 2.15, 0, 2.1, 0.72, 2.62, 0.08);     // Side cabin windows

  const heliSkids = createBuilder();
  for (const sz of [-1.28, 1.28]) {
    heliSkids.addBox(0.55, 0.14, sz, 6.6, 0.24, 0.24, 0.05);  // Left/right landing skids
    heliSkids.addBox(1.85, 0.62, sz * 0.88, 0.24, 0.92, 0.22, 0);
    heliSkids.addBox(-0.95, 0.62, sz * 0.88, 0.24, 0.92, 0.22, 0);
  }
  heliSkids.addCylinderZ(-0.35, 3.72, 0, 0.22, 0.44, 8);      // Mast collar base
  heliSkids.addBox(-0.35, 3.72, 0, 0.38, 0.92, 0.38, 0.05);   // Main rotor mast shaft
  heliSkids.addBox(-7.95, 3.35, 0.26, 0.18, 1.65, 0.14, 0);   // Static tail rotor blade A
  heliSkids.addBox(-7.95, 3.35, 0.26, 1.65, 0.18, 0.14, 0);   // Static tail rotor blade B

  const heliMainRotor = createBuilder();
  heliMainRotor.addBox(0, 0, 0, 12.6, 0.09, 0.36, 0);         // Main blades X-axis
  heliMainRotor.addBox(0, 0, 0, 0.36, 0.09, 12.6, 0);         // Main blades Z-axis
  heliMainRotor.addBox(0, 0.10, 0, 0.75, 0.22, 0.75, 0.15);   // Rotor hub cap

  const heliLights = createBuilder();
  heliLights.addBox(4.38, 1.25, 0, 0.22, 0.28, 0.54, 0);      // Nose landing searchlight

  const heliTailBeacon = createBuilder();
  heliTailBeacon.addBox(-7.95, 4.14, 0, 0.26, 0.24, 0.26, 0); // Top tail anti-collision beacon

  const heliShadow = createBuilder();
  heliShadow.addDisc(0, 0.03, 0, 4.4, 2.2, 14);

  function buildHelicopterPart(builder) {
    const geometry = builder.build();
    for (let i = 0; i < geometry.positions.length; i++) {
      geometry.positions[i] *= HELICOPTER_SCALE;
    }
    return geometry;
  }

  return {
    personBody: personBody.build(),
    personHead: personHead.build(),
    personShadow: personShadow.build(),
    carBody: carBody.build(),
    carCabin: carCabin.build(),
    carWheels: carWheels.build(),
    carHeadlights: carHeadlights.build(),
    carTaillights: carTaillights.build(),
    carShadow: carShadow.build(),
    heliBody: buildHelicopterPart(heliBody),
    heliCabin: buildHelicopterPart(heliCabin),
    heliSkids: buildHelicopterPart(heliSkids),
    heliMainRotor: buildHelicopterPart(heliMainRotor),
    heliLights: buildHelicopterPart(heliLights),
    heliTailBeacon: buildHelicopterPart(heliTailBeacon),
    heliShadow: buildHelicopterPart(heliShadow)
  };
}

// Bevels sharp corners in a closed waypoint loop so movement turns smoothly.
function buildFilletedLoop(rawPoints, filletRadius = 4.0) {
  const n = rawPoints.length;
  const nodes = [];
  for (let i = 0; i < n; i++) {
    const prev = rawPoints[(i - 1 + n) % n];
    const curr = rawPoints[i];
    const next = rawPoints[(i + 1) % n];
    const pause = curr[3] || 0;
    const reverse = !!curr[4];
    if (pause > 0 || filletRadius <= 0) {
      nodes.push({ x: curr[0], y: curr[1], z: curr[2], pause, reverse });
      continue;
    }
    const dx1 = prev[0] - curr[0], dz1 = prev[2] - curr[2];
    const dx2 = next[0] - curr[0], dz2 = next[2] - curr[2];
    const l1 = Math.hypot(dx1, dz1), l2 = Math.hypot(dx2, dz2);
    if (l1 < 0.5 || l2 < 0.5) {
      nodes.push({ x: curr[0], y: curr[1], z: curr[2], pause: 0, reverse });
      continue;
    }
    const dot = (dx1 * dx2 + dz1 * dz2) / (l1 * l2);
    if (dot < -0.98) {
      nodes.push({ x: curr[0], y: curr[1], z: curr[2], pause: 0, reverse });
      continue;
    }
    const cut = Math.min(filletRadius, l1 * 0.35, l2 * 0.35);
    const pIn = [curr[0] + (dx1 / l1) * cut, curr[1] + (prev[1] - curr[1]) * (cut / l1), curr[2] + (dz1 / l1) * cut];
    const pOut = [curr[0] + (dx2 / l2) * cut, curr[1] + (next[1] - curr[1]) * (cut / l2), curr[2] + (dz2 / l2) * cut];
    for (const t of [0, 0.5, 1]) {
      const omt = 1 - t;
      nodes.push({
        x: omt * omt * pIn[0] + 2 * omt * t * curr[0] + t * t * pOut[0],
        y: omt * omt * pIn[1] + 2 * omt * t * curr[1] + t * t * pOut[1],
        z: omt * omt * pIn[2] + 2 * omt * t * curr[2] + t * t * pOut[2],
        pause: 0,
        reverse
      });
    }
  }

  const segments = [];
  let totalLength = 0;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i], b = nodes[(i + 1) % nodes.length];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length < 0.01) continue;
    segments.push({
      ax: a.x, ay: a.y, az: a.z,
      bx: b.x, by: b.y, bz: b.z,
      length,
      yaw: Math.atan2(b.z - a.z, b.x - a.x),
      pauseAtEnd: b.pause,
      reverse: !!a.reverse
    });
    totalLength += length;
  }
  return { segments, totalLength };
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function createLoopFollower(loop, initialFraction, speed, lateralOffset = 0, reverseDir = false) {
  let segIndex = Math.floor(initialFraction * loop.segments.length) % loop.segments.length;
  let segDist = 0;
  let pauseRemaining = 0;
  let currentYaw = loop.segments[segIndex].yaw + (reverseDir ? Math.PI : 0);

  return {
    x: loop.segments[segIndex].ax,
    y: loop.segments[segIndex].ay,
    z: loop.segments[segIndex].az,
    yaw: currentYaw,
    cosYaw: Math.cos(currentYaw),
    sinYaw: Math.sin(currentYaw),
    step(dt, turnRate) {
      if (pauseRemaining > 0) {
        pauseRemaining -= dt;
        return;
      }
      let remaining = speed * dt;
      while (remaining > 0) {
        const seg = loop.segments[segIndex];
        if (!reverseDir) {
          const left = seg.length - segDist;
          if (remaining < left) {
            segDist += remaining;
            remaining = 0;
          } else {
            remaining -= left;
            segIndex = (segIndex + 1) % loop.segments.length;
            segDist = 0;
            if (seg.pauseAtEnd > 0) {
              pauseRemaining = seg.pauseAtEnd;
              remaining = 0;
            }
          }
        } else {
          if (remaining < segDist) {
            segDist -= remaining;
            remaining = 0;
          } else {
            remaining -= segDist;
            segIndex = (segIndex - 1 + loop.segments.length) % loop.segments.length;
            segDist = loop.segments[segIndex].length;
          }
        }
      }
      const seg = loop.segments[segIndex];
      const t = segDist / seg.length;
      const nx = -Math.sin(seg.yaw), nz = Math.cos(seg.yaw);
      this.x = seg.ax + (seg.bx - seg.ax) * t + nx * lateralOffset;
      this.y = seg.ay + (seg.by - seg.ay) * t;
      this.z = seg.az + (seg.bz - seg.az) * t + nz * lateralOffset;
      const targetYaw = seg.yaw + (reverseDir || seg.reverse ? Math.PI : 0);
      currentYaw = lerpAngle(currentYaw, targetYaw, 1 - Math.exp(-turnRate * dt));
      this.yaw = currentYaw;
      this.cosYaw = Math.cos(currentYaw);
      this.sinYaw = Math.sin(currentYaw);
    }
  };
}

// Deterministic pseudo-random generator so layout stays tidy and repeatable across reloads.
function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createTrafficSystem(config) {
  const rand = mulberry32(20261125);
  const personLoops = config.pedestrianPaths.map(path => ({
    weight: path.weight || 1,
    loop: buildFilletedLoop(path.points, 3.2)
  }));
  const totalWeight = personLoops.reduce((sum, item) => sum + item.weight, 0);

  const people = [];
  for (let i = 0; i < config.PEOPLE_COUNT; i++) {
    let pick = (i / Math.max(1, config.PEOPLE_COUNT)) * totalWeight;
    let chosen = personLoops[0];
    for (const item of personLoops) {
      if (pick <= item.weight) { chosen = item; break; }
      pick -= item.weight;
    }
    const [minSpeed, maxSpeed] = config.personSpeedRange;
    const speed = minSpeed + rand() * (maxSpeed - minSpeed);
    const reverse = rand() > 0.5;
    const lateral = (rand() - 0.5) * 1.8;
    const follower = createLoopFollower(chosen.loop, rand(), speed, lateral, reverse);
    follower.step(0.016, 12);
    people.push({
      follower,
      color: config.personColors[i % config.personColors.length],
      headColor: config.headColors[i % config.headColors.length],
      bobPhase: rand() * Math.PI * 2,
      bobSpeed: speed * 1.9
    });
  }

  const parkedCars = config.parkedCarBays.slice(0, config.PARKED_CAR_COUNT).map((bay, i) => ({
    x: bay.x,
    y: bay.y,
    z: bay.z,
    cosYaw: Math.cos(bay.yaw),
    sinYaw: Math.sin(bay.yaw),
    color: config.carColors[(i + 1) % config.carColors.length]
  }));

  const movingCars = [];
  for (let i = 0; i < config.MOVING_CAR_COUNT; i++) {
    const route = config.carRoutes[i % config.carRoutes.length];
    const loop = buildFilletedLoop(route.points, 5.5);
    const speed = config.carSpeed + (i % 2 === 0 ? 0.8 : -0.7);
    const follower = createLoopFollower(loop, (i * 0.31) % 1, speed, 0, false);
    follower.step(0.016, 10);
    movingCars.push({
      follower,
      color: config.carColors[(i * 2) % config.carColors.length]
    });
  }

  // Helicopter cyclic state machine:
  // Approach & land (4.5s) -> Stay on helipad (14.0s) -> Takeoff & fly away (5.0s) -> Away gap (7.0s)
  const HELI_PAD_X = -154.985;
  const HELI_PAD_Y = 7.48;
  const HELI_PAD_Z = -188.665;
  const HELI_PARK_YAW = -0.35;
  const T_APPROACH = 4.5;
  const T_STAY = 14.0;
  const T_DEPART = 5.0;
  const T_GAP = 7.0;
  const HELI_CYCLE = T_APPROACH + T_STAY + T_DEPART + T_GAP; // 30.5s total cycle

  let heliClock = 1.6; // Start near final landing approach on load
  let heliRotorAngle = 0;

  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInCubic = (t) => t * t * t;

  const helicopter = {
    visible: true,
    state: "landing",
    x: HELI_PAD_X,
    y: HELI_PAD_Y + 35,
    z: HELI_PAD_Z,
    yaw: HELI_PARK_YAW,
    cosYaw: Math.cos(HELI_PARK_YAW),
    sinYaw: Math.sin(HELI_PARK_YAW),
    rotorAngle: 0,
    rotorCos: 1,
    rotorSin: 0,
    rotorSpeed: 18,
    padX: HELI_PAD_X,
    padY: HELI_PAD_Y,
    padZ: HELI_PAD_Z,
    cyclePos: heliClock
  };

  function updateHelicopter(dt) {
    heliClock = (heliClock + dt) % HELI_CYCLE;
    helicopter.cyclePos = heliClock;
    const stayEnd = T_APPROACH + T_STAY;
    const departEnd = stayEnd + T_DEPART;

    if (heliClock < T_APPROACH) {
      // Phase 1: Fly in from WNW sky & settle gently onto helipad
      const u = heliClock / T_APPROACH;
      const moveT = easeOutCubic(Math.min(1, u / 0.82));
      const flareT = u < 0.72 ? 0 : easeInOutCubic((u - 0.72) / 0.28);
      const startX = -620, startZ = -560, startY = 135;
      helicopter.visible = true;
      helicopter.state = "landing";
      helicopter.x = startX + (HELI_PAD_X - startX) * moveT;
      helicopter.z = startZ + (HELI_PAD_Z - startZ) * moveT;
      const cruiseAlt = startY + (HELI_PAD_Y + 11.5 - startY) * moveT;
      helicopter.y = cruiseAlt + (HELI_PAD_Y - cruiseAlt) * flareT;
      const approachYaw = Math.atan2(HELI_PAD_Z - startZ, HELI_PAD_X - startX);
      helicopter.yaw = lerpAngle(approachYaw, HELI_PARK_YAW, flareT);
      helicopter.rotorSpeed = 19.0 - 4.0 * flareT;
    } else if (heliClock < stayEnd) {
      // Phase 2: Stay parked on the helipad for ~7 seconds
      const localT = heliClock - T_APPROACH;
      helicopter.visible = true;
      helicopter.state = "landed";
      helicopter.x = HELI_PAD_X;
      helicopter.y = HELI_PAD_Y;
      helicopter.z = HELI_PAD_Z;
      helicopter.yaw = HELI_PARK_YAW;
      if (localT < 1.6) {
        // Spool down after landing
        helicopter.rotorSpeed = 15.0 * (1 - easeOutCubic(localT / 1.6));
      } else if (localT > T_STAY - 1.6) {
        // Spool up right before takeoff
        helicopter.rotorSpeed = 17.5 * easeInCubic((localT - (T_STAY - 1.6)) / 1.6);
      } else {
        helicopter.rotorSpeed = 0;
      }
    } else if (heliClock < departEnd) {
      // Phase 3: Lift off smoothly & fly away off-campus
      const u = (heliClock - stayEnd) / T_DEPART;
      const climbT = Math.min(1, u / 0.28);
      const climbEase = easeOutCubic(climbT);
      const flyT = u < 0.20 ? 0 : easeInCubic((u - 0.20) / 0.80);
      const endX = 480, endZ = -540, endY = 145;
      helicopter.visible = true;
      helicopter.state = "departing";
      helicopter.x = HELI_PAD_X + (endX - HELI_PAD_X) * flyT;
      helicopter.z = HELI_PAD_Z + (endZ - HELI_PAD_Z) * flyT;
      const hoverY = HELI_PAD_Y + 14.0 * climbEase;
      helicopter.y = hoverY + (endY - hoverY) * flyT;
      const departYaw = Math.atan2(endZ - HELI_PAD_Z, endX - HELI_PAD_X);
      helicopter.yaw = lerpAngle(HELI_PARK_YAW, departYaw, Math.min(1, flyT * 2.2));
      helicopter.rotorSpeed = 18.0 + 3.0 * flyT;
    } else {
      // Phase 4: Absent for 7 seconds before returning
      helicopter.visible = false;
      helicopter.state = "away";
      helicopter.rotorSpeed = 0;
    }

    helicopter.cosYaw = Math.cos(helicopter.yaw);
    helicopter.sinYaw = Math.sin(helicopter.yaw);
    heliRotorAngle = (heliRotorAngle + helicopter.rotorSpeed * dt) % (Math.PI * 2);
    const totalRotorYaw = helicopter.yaw + heliRotorAngle;
    helicopter.rotorAngle = heliRotorAngle;
    helicopter.rotorCos = Math.cos(totalRotorYaw);
    helicopter.rotorSin = Math.sin(totalRotorYaw);
  }

  updateHelicopter(0);

  return {
    people,
    parkedCars,
    movingCars,
    helicopter,
    update(dt, options = {}) {
      const clamped = Math.min(dt, 0.08);
      if (!options.quietHours) {
        for (const person of people) {
          person.follower.step(clamped, 8.5);
          person.bobPhase += clamped * person.bobSpeed;
        }
        for (const car of movingCars) {
          car.follower.step(clamped, 6.2);
        }
      }
      if (options.heliQuiet) {
        helicopter.visible = false;
        helicopter.state = "quiet";
        helicopter.rotorSpeed = 0;
      } else {
        updateHelicopter(clamped);
      }
    },
    setHelicopterClock(seconds) {
      heliClock = ((seconds % HELI_CYCLE) + HELI_CYCLE) % HELI_CYCLE;
      updateHelicopter(0);
    }
  };
}
