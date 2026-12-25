const STRAIGHT = 1;
const DIAGONAL = Math.SQRT2;
const neighbors = [
  [1, 0, STRAIGHT], [-1, 0, STRAIGHT], [0, 1, STRAIGHT], [0, -1, STRAIGHT],
  [1, 1, DIAGONAL], [-1, 1, DIAGONAL], [1, -1, DIAGONAL], [-1, -1, DIAGONAL]
];

export const routeLandmarks = [
  {name: "Robo Park entrance", x: -156, z: -120},
  {name: "Central courtyard", x: -94, z: 38},
  {name: "West avenue walkway", x: -352, z: 94},
  {name: "North campus road", x: 78, z: -396},
  {name: "South campus road", x: -180, z: 406},
  {name: "Cricket ground walkway", x: -430, z: 462}
];

const blockApproaches = {
  25: [-200, -22], 26: [-162, -22], 27: [-122, -22], 28: [-84, -22],
  33: [-12, 98], 34: [-12, 132], 38: [-116, 44]
};

// Approximate alignment of the stylized map with campus landmarks.
// A user can correct this estimate by tapping their actual position.
export function campusPosition(latitude, longitude) {
  const east = (longitude - 75.704) * 95180;
  const south = (31.253 - latitude) * 110860;
  return {
    x: .94336 * east - .13027 * south - 46.47,
    z: -.01153 * east + .89098 * south - 7.38
  };
}

export function routeDistance(meters) {
  if (meters < 10) return "under 10 m";
  return meters >= 1000 ? `about ${(meters / 1000).toFixed(1)} km` : `about ${Math.round(meters / 10) * 10} m`;
}

class MinQueue {
  items = [];

  push(value) {
    const items = this.items;
    let i = items.length;
    items.push(value);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent][0] <= value[0]) break;
      items[i] = items[parent];
      i = parent;
    }
    items[i] = value;
  }

  pop() {
    const items = this.items;
    const [first] = items;
    const last = items.pop();
    if (!items.length) return first;
    let i = 0;
    while (i * 2 + 1 < items.length) {
      let child = i * 2 + 1;
      if (child + 1 < items.length && items[child + 1][0] < items[child][0]) child++;
      if (last[0] <= items[child][0]) break;
      items[i] = items[child];
      i = child;
    }
    items[i] = last;
    return first;
  }
}

export function createWalkwayNetwork({origin, step, width, rows}) {
  const height = rows.length;
  const walkable = new Uint8Array(width * height);
  for (let z = 0; z < height; z++) {
    const spans = rows[z];
    for (let i = 0; i < spans.length; i += 2) {
      walkable.fill(1, z * width + spans[i], z * width + spans[i + 1]);
    }
  }
  const at = (x, z) => x >= 0 && x < width && z >= 0 && z < height && walkable[z * width + x];
  const cellX = (id) => id % width;
  const cellZ = (id) => Math.floor(id / width);
  const world = (id) => ({x: origin[0] + cellX(id) * step, z: origin[1] + cellZ(id) * step});

  function snap(point, limit) {
    const x = (point.x - origin[0]) / step;
    const z = (point.z - origin[1]) / step;
    let best = (limit / step) ** 2;
    let id = -1;
    for (let row = Math.max(0, Math.ceil(z - limit / step)); row < height && row <= z + limit / step; row++) {
      const spans = rows[row];
      for (let i = 0; i < spans.length; i += 2) {
        const col = Math.max(spans[i], Math.min(spans[i + 1] - 1, Math.round(x)));
        const distance = (col - x) ** 2 + (row - z) ** 2;
        if (distance > best) continue;
        best = distance;
        id = row * width + col;
      }
    }
    return id;
  }

  function destination(location) {
    const match = /^block-(\d+)-f\d+$/.exec(location.id);
    const approach = location.verified && location.area === "Academic" && match && blockApproaches[match[1]];
    // Edited/imported entries only use the default approach if their pin still belongs to that area.
    if (approach && Math.hypot(location.x - approach[0], location.z - approach[1]) <= 56) {
      return snap({x: approach[0], z: approach[1]}, 5);
    }
    return snap(location, 22);
  }

  function route(originPoint, locations) {
    const start = snap(originPoint, 24);
    if (start < 0) return {error: "Choose a starting point on a mapped campus walkway."};
    const targets = new Map();
    for (const location of locations) {
      const id = destination(location);
      if (id >= 0 && !targets.has(id)) targets.set(id, location);
    }
    if (!targets.size) return {error: "There’s no mapped outdoor approach for this destination."};
    const distance = new Float64Array(walkable.length).fill(Infinity);
    const previous = new Int32Array(walkable.length).fill(-1);
    const queue = new MinQueue();
    distance[start] = 0;
    queue.push([0, start]);
    while (queue.items.length) {
      const [cost, id] = queue.pop();
      if (cost !== distance[id]) continue;
      if (targets.has(id)) {
        const points = [];
        for (let current = id; current >= 0; current = previous[current]) points.push(world(current));
        points.reverse();
        // Remove collinear grid points only. The displayed route follows the exact searched cells.
        const compact = points.filter((point, i) => {
          if (!i || i === points.length - 1) return true;
          const before = points[i - 1], after = points[i + 1];
          return point.x - before.x !== after.x - point.x || point.z - before.z !== after.z - point.z;
        });
        return {points: compact, location: targets.get(id), meters: cost * step / .92, startCell: start};
      }
      const x = cellX(id), z = cellZ(id);
      for (const [dx, dz, weight] of neighbors) {
        const nx = x + dx, nz = z + dz;
        if (!at(nx, nz) || (dx && dz && (!at(nx, z) || !at(x, nz)))) continue;
        const next = nz * width + nx, total = cost + weight;
        if (total >= distance[next]) continue;
        distance[next] = total;
        previous[next] = id;
        queue.push([total, next]);
      }
    }
    return {error: "No connected walkway route is mapped from your starting point."};
  }

  return {route, snap};
}
