// Procedural dungeon generation: scattered rooms joined by L-corridors,
// decorated per depth theme, stairs in the room farthest from the entrance.
export const MAP_W = 46;
export const MAP_H = 34;
export const WALL = 1;
export const FLOOR = 0;

export function generateDungeon(rng, depthIndex) {
  const grid = Array.from({ length: MAP_H }, () => new Array(MAP_W).fill(WALL));
  const rooms = [];
  const targetRooms = 11 + depthIndex;
  let attempts = 0;
  while (rooms.length < targetRooms && attempts < 400) {
    attempts++;
    const w = rng.int(5, 9);
    const h = rng.int(4, 7);
    const x = rng.int(1, MAP_W - w - 2);
    const y = rng.int(1, MAP_H - h - 2);
    const room = { x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) };
    if (rooms.some((r) => x < r.x + r.w + 1 && x + w + 1 > r.x && y < r.y + r.h + 1 && y + h + 1 > r.y)) continue;
    rooms.push(room);
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) grid[yy][xx] = FLOOR;
  }
  // Connect rooms in a chain (plus a couple of loops so fleeing is possible).
  const carveH = (x1, x2, y) => { for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) grid[y][x] = FLOOR; };
  const carveV = (y1, y2, x) => { for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) grid[y][x] = FLOOR; };
  const connect = (a, b) => {
    if (rng.chance(0.5)) { carveH(a.cx, b.cx, a.cy); carveV(a.cy, b.cy, b.cx); }
    else { carveV(a.cy, b.cy, a.cx); carveH(a.cx, b.cx, b.cy); }
  };
  const order = rng.shuffle(rooms);
  for (let i = 1; i < order.length; i++) connect(order[i - 1], order[i]);
  for (let i = 0; i < 3; i++) connect(rng.pick(rooms), rng.pick(rooms));

  const startRoom = rooms.reduce((a, b) => (a.cx + a.cy < b.cx + b.cy ? a : b));
  const farRoom = rooms.reduce((a, b) => {
    const da = Math.abs(a.cx - startRoom.cx) + Math.abs(a.cy - startRoom.cy);
    const db = Math.abs(b.cx - startRoom.cx) + Math.abs(b.cy - startRoom.cy);
    return db > da ? b : a;
  });

  // Decoration: themed floor features, wall torches, pillars, rugs.
  const decor = new Map(); // "x,y" -> kind
  for (const r of rooms) {
    if (r.w >= 7 && r.h >= 5 && rng.chance(0.7)) {
      for (let yy = r.y + 1; yy < r.y + r.h - 1; yy++)
        for (let xx = r.x + 1; xx < r.x + r.w - 1; xx++) decor.set(`${xx},${yy}`, 'rug');
    }
    const features = rng.int(1, 4);
    for (let i = 0; i < features; i++) {
      const x = rng.int(r.x, r.x + r.w - 1);
      const y = rng.int(r.y, r.y + r.h - 1);
      if (!decor.has(`${x},${y}`)) decor.set(`${x},${y}`, 'feature');
    }
  }
  for (let y = 1; y < MAP_H - 1; y++) {
    for (let x = 1; x < MAP_W - 1; x++) {
      if (grid[y][x] === WALL && grid[y + 1][x] === FLOOR && rng.chance(0.07)) decor.set(`${x},${y}`, 'torch');
    }
  }
  return {
    grid, rooms, decor,
    start: { x: startRoom.cx, y: startRoom.cy },
    stairs: { x: farRoom.cx, y: farRoom.cy },
    bossRoom: farRoom,
  };
}

export function isFloor(d, x, y) {
  return x >= 0 && y >= 0 && x < MAP_W && y < MAP_H && d.grid[y][x] === FLOOR;
}

// Bresenham line-of-sight: walls block, endpoints don't.
export function hasLos(d, x1, y1, x2, y2) {
  let dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
  const sx = x1 < x2 ? 1 : -1, sy = y1 < y2 ? 1 : -1;
  let err = dx - dy, x = x1, y = y1;
  for (let guard = 0; guard < 200; guard++) {
    if (x === x2 && y === y2) return true;
    if (!(x === x1 && y === y1) && d.grid[y][x] === WALL) return false;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return false;
}

// BFS path over floor tiles; `blocked(x,y)` marks tiles that cannot be entered
// (the destination itself is always allowed so callers can path to a foe).
export function findPath(d, sx, sy, tx, ty, blocked) {
  if (sx === tx && sy === ty) return [];
  const key = (x, y) => y * MAP_W + x;
  const prev = new Map([[key(sx, sy), null]]);
  const queue = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!isFloor(d, nx, ny) || prev.has(key(nx, ny))) continue;
      if (blocked && blocked(nx, ny) && !(nx === tx && ny === ty)) continue;
      prev.set(key(nx, ny), [x, y]);
      if (nx === tx && ny === ty) {
        const path = [];
        let cur = [nx, ny];
        while (cur && !(cur[0] === sx && cur[1] === sy)) { path.unshift(cur); cur = prev.get(key(cur[0], cur[1])); }
        return path;
      }
      queue.push([nx, ny]);
    }
  }
  return null;
}
