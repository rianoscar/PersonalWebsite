// Studio layout: where every area stands, where Kuri can walk, and A* pathfinding on quarter units.
// x runs along the right wall, z along the left wall, y up.
export const ROOM = { w: 12, d: 11, h: 3.5 };
const MARGIN = .36, CELL = .25;
const COLS = Math.floor(ROOM.w / CELL) + 1, ROWS = Math.floor(ROOM.d / CELL) + 1;

// id: a category in projects.js. hit: [x, y, z, w, h, d]. at: where Kuri stands. lift: extra height for the label.
export const stations = [
  { id: 'training', hit: [9.1, 0, 3.2, 2.5, 2.3, 2.4], at: [8.5, 5.0], lift: .45 },
  { id: 'experience', hit: [4.6, 0, 8.1, 3.3, 1.75, 1.5], at: [3.95, 9.2], lift: .3 },
  { id: 'installation', hit: [7, .6, 0, 4, 2.5, .2], also: [[10.45, 0, 1.4, 1.1, 2, .6]], at: [9.2, 1.1] },
  { id: 'metaverse', hit: [.7, 0, 4.1, 2.4, 2.5, 2.4], at: [3.75, 5.6], lift: .1 },
  { id: 'filters', hit: [.75, 0, 8.1, .8, 2.45, 1.4], at: [2.4, 8.2], lift: .15 },
  { id: 'tour', hit: [9.3, 0, 7.5, 2, 1.7, 1.9], at: [8.8, 9.75], lift: .35 },
  { id: 'games', hit: [0, 0, 1.75, 1.15, 2.6, 1.2], at: [1.8, 2.5] },
  { id: 'automation', hit: [2.5, 0, 0, 3.8, 2.4, 1.35], at: [3.2, 1.95] },
];
// Furniture footprints: [x0, z0, x1, z1]
const footprints = [
  [9.8, 3.4, 11.4, 5.4], [8.95, 3.2, 9.4, 3.65], [4.6, 8.2, 7.9, 9.5], [7, 0, 11, .3], [10.45, 1.4, 11.55, 2], [.7, 4.1, 3.1, 6.5],
  [.7, 8.1, 1.6, 9.5], [9.3, 7.5, 11.3, 9.4], [0, 1.75, 1.15, 2.95], [2.5, 0, 6.3, 1.3], [4.1, 1.3, 4.8, 2], [.2, .2, .9, .9], [11.25, .2, 11.85, .8], [.3, 10.1, .9, 10.7],
];
export const free = (x, z) => x > MARGIN && z > MARGIN && x < ROOM.w - MARGIN && z < ROOM.d - MARGIN
  && !footprints.some(([x0, z0, x1, z1]) => x > x0 - MARGIN && x < x1 + MARGIN && z > z0 - MARGIN && z < z1 + MARGIN);

export function lineFree(a, b) {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .08);
  for (let i = 1; i <= steps; i++) if (!free(a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps)) return false;
  return true;
}
const cells = Array.from({ length: COLS * ROWS }, (_, n) => free(n % COLS * CELL, Math.floor(n / COLS) * CELL));
function nearestCell(x, z) {
  let best = -1, distance = Infinity;
  cells.forEach((open, n) => {
    const d = Math.hypot(n % COLS * CELL - x, Math.floor(n / COLS) * CELL - z);
    if (open && d < distance) { best = n; distance = d; }
  });
  return best;
}
export function findPath(from, to) {
  if (free(...to) && lineFree(from, to)) return [to];
  const start = nearestCell(...from), goal = nearestCell(...to);
  const gx = goal % COLS, gz = Math.floor(goal / COLS);
  const cost = new Map([[start, 0]]), parent = new Map(), open = new Set([start]), closed = new Set();
  const score = n => cost.get(n) + Math.hypot(n % COLS - gx, Math.floor(n / COLS) - gz);
  while (open.size) {
    let node, best = Infinity;
    for (const n of open) { const s = score(n); if (s < best) { best = s; node = n; } }
    if (node === goal) break;
    open.delete(node); closed.add(node);
    const cx = node % COLS, cz = Math.floor(node / COLS);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, z = cz + dz, next = z * COLS + x;
      if ((!dx && !dz) || x < 0 || z < 0 || x >= COLS || z >= ROWS || closed.has(next) || !cells[next]) continue;
      if (dx && dz && (!cells[cz * COLS + x] || !cells[z * COLS + cx])) continue;
      const total = cost.get(node) + Math.hypot(dx, dz);
      if (total < (cost.get(next) ?? Infinity)) { cost.set(next, total); parent.set(next, node); open.add(next); }
    }
  }
  if (goal !== start && !parent.has(goal)) return [];
  const route = [];
  for (let n = goal; n !== undefined; n = parent.get(n)) route.unshift([n % COLS * CELL, Math.floor(n / COLS) * CELL]);
  if (free(...to)) route.push(to);
  const path = [];
  let at = from, i = 0;
  while (i < route.length) {
    let far = i;
    for (let k = route.length - 1; k > i; k--) if (lineFree(at, route[k])) { far = k; break; }
    path.push(at = route[far]);
    i = far + 1;
  }
  return path;
}

// The area next to a position, or null.
export function nearest(x, z) {
  let closest = null, distance = 1;
  for (const station of stations) { const d = Math.hypot(station.at[0] - x, station.at[1] - z); if (d < distance) { closest = station; distance = d; } }
  return closest;
}
