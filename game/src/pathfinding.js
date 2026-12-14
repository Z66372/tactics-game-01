// pathfinding.js — movement ranges and paths over terrain costs (Dijkstra),
// plus attack-range tiles. Enemies block movement; allies can be passed through.

import { COLS, ROWS, TERRAIN } from './config.js';
import { unitAt } from './state.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainAt(state, x, y) {
  return TERRAIN[state.grid[y][x]];
}

// All tiles `unit` can end its move on, mapped to {cost, path} where path is
// the tile list from (excluding) the start to the destination.
export function reachableTiles(state, unit) {
  const best = new Map();
  const start = key(unit.x, unit.y);
  best.set(start, { cost: 0, path: [] });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0, path: [] }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > (best.get(key(cur.x, cur.y))?.cost ?? Infinity)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(state, nx, ny).moveCost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // foes block the way
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (cost < (best.get(k)?.cost ?? Infinity)) {
        const path = [...cur.path, { x: nx, y: ny }];
        best.set(k, { cost, path });
        frontier.push({ x: nx, y: ny, cost, path });
      }
    }
  }
  // Cannot stop on a tile another unit holds (own start tile is fine: staying put).
  for (const k of [...best.keys()]) {
    if (k === start) continue;
    const [x, y] = k.split(',').map(Number);
    if (unitAt(state, x, y)) best.delete(k);
  }
  return best;
}

// Tiles a unit standing at (x, y) could strike with range [min, max].
// Standing on a hill extends maximum range by 1 for ranged weapons.
export function attackTilesFrom(state, unit, x, y, range = unit.range) {
  const bonus = range[1] > 1 && state.grid[y][x] === 'h' ? 1 : 0;
  const tiles = new Set();
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d >= range[0] && d <= range[1] + bonus) tiles.add(key(tx, ty));
    }
  }
  return tiles;
}

// Union of attack tiles from every reachable tile: the red danger fringe
// shown while choosing where to move.
export function threatTiles(state, unit, reachable) {
  const tiles = new Set();
  for (const k of reachable.keys()) {
    const [x, y] = k.split(',').map(Number);
    for (const t of attackTilesFrom(state, unit, x, y)) {
      if (!reachable.has(t)) tiles.add(t);
    }
  }
  return tiles;
}
