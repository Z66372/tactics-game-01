// state.js — battle state: units, turn order, rounds, save data, event log.
// The single mutable object every other module reads; rules live in combat.js.

import { CLASSES, HEROES, SAVE_KEY } from './config.js';
import { MAPS } from './maps.js';

let nextId = 1;

export function makeUnit(cls, name, side, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name, side, x, y,
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, move: c.move,
    range: c.range, speed: c.speed, hit: c.hit, crit: c.crit,
    cooldown: 0, guarding: false, movedTiles: 0, alive: true,
    px: x, py: y, flash: 0, lungeX: 0, lungeY: 0,
  };
}

export function createBattle(mapIndex) {
  const map = MAPS[mapIndex];
  const units = [];
  HEROES.forEach((h, i) => units.push(makeUnit(h.cls, h.name, 'player', map.heroes[i][0], map.heroes[i][1])));
  map.foes.forEach((f) => units.push(makeUnit(f.cls, f.name, 'enemy', f.x, f.y)));
  return {
    screen: 'battle',
    mapIndex, map,
    grid: map.grid.map((row) => row.split('')),
    units,
    round: 1,
    queue: [],          // unit ids in acting order for this round
    queuePos: 0,
    activeId: null,
    phase: 'idle',      // idle | move | action | target | ability | anim | enemy | over
    cursor: { x: map.heroes[0][0], y: map.heroes[0][1] },
    hover: null,
    reachable: new Map(),
    attackTiles: new Set(),
    forecast: null,
    pendingAbility: false,
    movedFrom: null,
    log: [map.intro],
    banner: '',
    bannerUntil: 0,
    floaters: [],
    particles: [],
    shake: 0,
    result: null,       // 'victory' | 'defeat'
    stars: 0,
    startedAt: Date.now(),
    kills: 0,
  };
}

// Turn order: fastest first; ties go to the player, then roster order.
export function buildQueue(state) {
  return state.units
    .filter((u) => u.alive)
    .sort((a, b) => b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
    .map((u) => u.id);
}

export function unitById(state, id) {
  return state.units.find((u) => u.id === id) || null;
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function activeUnit(state) {
  return unitById(state, state.activeId);
}

export function addLog(state, text) {
  state.log.push(text);
  if (state.log.length > 30) state.log.splice(0, state.log.length - 30);
}

export function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color, born: performance.now() });
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return { unlocked: 1, stars: {}, muted: false, ...JSON.parse(raw) };
  } catch { /* private mode: play without saving */ }
  return { unlocked: 1, stars: {}, muted: false };
}

export function storeSave(save) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* ignore */ }
}
