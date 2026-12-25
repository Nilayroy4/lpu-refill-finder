import { CAMPUS_LOCATION } from "./weather.js";

const OPEN = 7 * 3600;
const CLOSE = 22 * 3600;
const TAU = Math.PI * 2;
const jerseys = [
  [[.94, .28, .10], [.15, .60, .99]],
  [[.90, .69, .12], [.62, .28, .89]],
  [[.88, .92, .99], [.13, .67, .42]]
];
const skin = [[.72, .49, .34], [.91, .68, .49], [.54, .34, .23]];

// The dimensions follow the playable surfaces in the campus GLB, in world units.
// Court tuples are [sport, minX, maxX, minZ, maxZ, elevation, players, net axis?].
const grounds = [
  ["football", -566.5, -503.5, 86.5, 193.5, 3.24, 12],
  ["hockey", -656, -602, 102.5, 193.5, 3.24, 10],
  ["hockey", 437, 493, -239.5, -156.5, 3.34, 10],
  ...[[-304, -279.4], [-277.3, -252.7], [-250.6, -226]].map(([left, right]) =>
    ["basketball", left, right, 410, 479, 3.24, 6]),
  ...[[353, 375], [379, 401]].map(([left, right]) =>
    ["basketball", left, right, -330.5, -291.5, 3.34, 4]),
  ["volleyball", -294, -270, 500.5, 547.5, 6.24, 4, "z"],
  ["volleyball", -264, -240, 500.5, 547.5, 6.24, 4, "z"],
  ["volleyball", 363.5, 388.5, -270.5, -233.5, 3.34, 4, "z"],
  ["tennis", -288.5, -245.5, 329.5, 350.5, 3.52, 2, "x"],
  ["tennis", 362.5, 389.5, -386, -344, 3.34, 2, "z"],
  ...[[-45.6, -32], [-28.4, -14.8], [-11.2, 2.4]].map(([left, right]) =>
    ["tennis", left, right, -184.6, -156.5, 7.8, 2, "z"]),
  ["cricket", -480, -368, 513, 625, 8.02, 10],
  ["cricket", 432.5, 485.5, -382.5, -317.5, 3.24, 8],
  ["cricket", 161.5, 180.5, 423, 481, 3.43, 3],
  ["practice", 184, 226.5, 372.5, 471.5, 3.36, 5],
  ["practice", -300, -213, 558, 674, 6.22, 6],
  ["practice", 302, 345, -284, -230, 3.16, 5],
  ["track", 423, 495, -412, -288, 3.32, 6]
].map(([sport, left, right, near, far, y, count, net]) => ({
  sport, x: (left + right) / 2, z: (near + far) / 2,
  halfX: (right - left) / 2, halfZ: (far - near) / 2, y, count, net
}));

function campusSeconds(now) {
  return ((now / 1000 + CAMPUS_LOCATION.timezoneOffsetMinutes * 60) % 86400 + 86400) % 86400;
}

export function sportsAreOpen(now = Date.now()) {
  const seconds = campusSeconds(now);
  return seconds >= OPEN && seconds < CLOSE;
}

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const mix = (a, b, amount) => a + (b - a) * amount;

function trackPosition(seconds, lane) {
  const radius = 33 + lane * .85;
  const halfStraight = 26;
  const arc = Math.PI * radius;
  const straight = halfStraight * 2;
  const lap = 2 * (straight + arc);
  const distance = seconds * (5.8 - lane * .08) % lap;
  if (distance < straight) return [radius, distance - halfStraight];
  if (distance < straight + arc) {
    const angle = (distance - straight) / radius;
    return [radius * Math.cos(angle), halfStraight + radius * Math.sin(angle)];
  }
  if (distance < 2 * straight + arc) return [-radius, halfStraight - (distance - straight - arc)];
  const angle = (distance - 2 * straight - arc) / radius + Math.PI;
  return [radius * Math.cos(angle), -halfStraight + radius * Math.sin(angle)];
}

function playPosition(ground, slot, seconds) {
  const {sport, halfX, halfZ, net} = ground;
  const side = slot % 2 ? 1 : -1;
  const rank = Math.floor(slot / 2);
  const phase = seconds * .84 + slot * 1.37;
  if (sport === "track") return trackPosition(seconds + slot * 7, slot);
  if (net) {
    const depth = side * (.53 + .14 * Math.cos(phase * .57));
    const cross = .34 * Math.sin(phase) + (ground.count === 4 ? (rank - .5) * .56 : 0);
    return net === "x" ? [depth * halfX, cross * halfZ] : [cross * halfX, depth * halfZ];
  }
  if (sport === "cricket") {
    if (slot === 0) return [-.10 * halfX, -.29 * halfZ + .025 * halfZ * Math.sin(phase)];
    if (slot === 1) return [.02 * halfX, -.42 * halfZ];
    if (slot === 2) return [.05 * halfX, halfZ * (.27 + .34 * (1 + Math.cos(phase * .58)) / 2)];
    const angle = slot * 2.399;
    return [Math.cos(angle) * halfX * .73 + Math.sin(phase * .45) * 1.4,
      Math.sin(angle) * halfZ * .75 + Math.cos(phase * .5) * 1.7];
  }
  const lane = (rank % 3 - 1) * .48;
  const depth = side * (rank < 3 ? .32 : .64);
  return [halfX * (lane + .18 * Math.sin(phase)),
    halfZ * (depth + .19 * Math.cos(phase * .71 + slot))];
}

export function sportsPlayersAt(now = Date.now(), still = false) {
  if (!sportsAreOpen(now)) return [];
  const time = campusSeconds(now) - OPEN;
  const players = [];
  for (const [index, ground] of grounds.entries()) {
    const session = 108 + index % 5 * 13;
    const travel = Math.min(11, 4 + ground.halfZ * .12);
    for (let slot = 0; slot < ground.count; slot++) {
      const stagger = (index * 11 + slot * 7) % 68;
      const openingDelay = (slot * 1.1 + index) % 8;
      if (time < openingDelay) continue;
      const rotation = time + stagger;
      const generation = Math.floor(rotation / session);
      const age = rotation % session;
      const remaining = Math.min(session - age, CLOSE - OPEN - time);
      if (remaining < 1.4) continue;
      const elapsed = Math.min(age, time - openingDelay);
      const playTime = clamp(age - travel, 0, session - 2 * travel);
      const [px, pz] = playPosition(ground, slot, still ? 9 : playTime);
      const blend = still ? 1 : clamp(Math.min(elapsed, remaining - 1.4) / travel, 0, 1);
      const entrySide = slot % 2 ? 1 : -1;
      const entryX = ground.sport === "track"
        ? px + 2 * Math.sign(px) : entrySide * (ground.halfX - 1.4);
      const entryZ = ground.sport === "track" ? pz
        : ground.net ? pz : (slot % 4 - 1.5) * ground.halfZ * .43;
      const x = ground.x + mix(entryX, px, blend);
      const z = ground.z + mix(entryZ, pz, blend);
      const onCampusWicket = ground.sport === "cricket" && x >= -433.5 && x <= -415.2 && z >= 546.6 && z <= 591.2;
      const onHardaspurWicket = ground.sport === "cricket" && Math.abs(x - 459) <= 2.2 && Math.abs(z + 350) <= 10;
      const y = onCampusWicket ? 10.02 : onHardaspurWicket ? 3.34 : ground.y;
      const [nextX, nextZ] = playPosition(ground, slot, playTime + .1);
      const yaw = blend === 1 ? Math.atan2(nextZ - pz, nextX - px)
        : Math.atan2(pz - entryZ, px - entryX) + (remaining <= travel + 1.4 ? Math.PI : 0);
      players.push({
        follower: {x, y, z, cosYaw: Math.cos(yaw), sinYaw: Math.sin(yaw)},
        bobPhase: still ? 0 : age * (ground.sport === "volleyball" ? 5 : 9) + slot,
        color: jerseys[(generation + index) % jerseys.length][slot % 2],
        headColor: skin[(slot + generation) % skin.length],
        sport: ground.sport
      });
    }
  }
  return players;
}
