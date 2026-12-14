// shots.js — deterministic mid-battle states for screenshots (?shot=cover,
// forecast, map3, victory). Each stages real units on a real map through the
// same state, overlays, and forecast code as normal play, then freezes input.

import { createBattle, buildQueue, addLog } from './state.js';
import { reachableTiles, attackTilesFrom, threatTiles } from './pathfinding.js';
import { forecastAttack } from './combat.js';

function place(state, name, x, y, hp) {
  const unit = state.units.find((u) => u.name === name);
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp !== undefined) unit.hp = hp;
  return unit;
}

function activate(state, unit, phase) {
  state.queue = buildQueue(state);
  state.queuePos = state.queue.indexOf(unit.id);
  state.activeId = unit.id;
  state.phase = phase;
  state.cursor = { x: unit.x, y: unit.y };
  state.hover = { x: unit.x, y: unit.y };
  if (phase === 'move') {
    state.reachable = reachableTiles(state, unit);
    state.threat = threatTiles(state, unit, state.reachable);
    state.attackTiles = attackTilesFrom(state, unit, unit.x, unit.y);
  } else {
    state.reachable = new Map();
    state.threat = new Set();
    state.attackTiles = attackTilesFrom(state, unit, unit.x, unit.y);
  }
}

function finish(state, save, logLines) {
  state.save = save;
  state.help = false;
  state.paused = false;
  state.banner = '';
  state.bannerUntil = 0;
  state.log = [];
  logLines.forEach((line) => addLog(state, line));
  return state;
}

export function stageShot(name, save) {
  if (name === 'cover') {
    const state = createBattle(0);
    state.round = 2;
    place(state, 'Bram', 4, 4, 24);
    place(state, 'Sera', 5, 3, 19);
    const wren = place(state, 'Wren', 3, 2, 20);
    place(state, 'Ilya', 2, 6, 18);
    place(state, 'Noor', 3, 5, 21);
    place(state, 'Ghor', 8, 4, 21);
    place(state, 'Vex', 7, 3, 23);
    place(state, 'Pell', 9, 5, 14);
    place(state, 'Mora', 9, 2, 18);
    place(state, 'Dain', 8, 6, 23);
    activate(state, wren, 'move');
    state.hover = { x: 5, y: 2 };   // the hill: +2 ATK and +1 bow range
    state.cursor = { x: 5, y: 2 };
    return finish(state, save, [
      'Sera charges Vex for 9 — CRITICAL!',
      'Ghor attacks Bram for 6.',
      "Wren's turn: blue = move, red fringe = bow range.",
    ]);
  }
  if (name === 'forecast') {
    const state = createBattle(0);
    state.round = 3;
    const bram = place(state, 'Bram', 7, 4, 18);
    place(state, 'Sera', 6, 3, 15);
    place(state, 'Wren', 5, 2, 20);
    place(state, 'Ilya', 4, 6, 12);
    place(state, 'Noor', 5, 5, 21);
    const ghor = place(state, 'Ghor', 8, 4, 13);
    place(state, 'Vex', 9, 3, 23);
    place(state, 'Pell', 10, 5, 14);
    place(state, 'Mora', 10, 2, 18);
    place(state, 'Dain', 9, 6, 23);
    activate(state, bram, 'action');
    state.movedFrom = { x: 6, y: 4 };
    state.hover = { x: ghor.x, y: ghor.y };
    state.cursor = { x: ghor.x, y: ghor.y };
    state.forecast = { ...forecastAttack(state, bram, ghor, false),
                       attacker: bram, defender: ghor, abilityName: null };
    return finish(state, save, [
      'Mora uses Ember Nova on Ilya for 7.',
      'Noor mends Sera for 8 HP.',
      'Bram steps onto the bridge — check the forecast.',
    ]);
  }
  if (name === 'map3') {
    const state = createBattle(2);
    state.round = 4;
    place(state, 'Bram', 4, 3, 22);
    place(state, 'Sera', 4, 6, 17);
    place(state, 'Wren', 2, 2, 16);
    const ilya = place(state, 'Ilya', 3, 4, 14);
    place(state, 'Noor', 3, 5, 19);
    place(state, 'Ash Warden', 9, 4, 38);
    place(state, 'Ghor', 7, 3, 26);
    place(state, 'Ulf', 7, 6, 32);
    place(state, 'Pell', 10, 2, 19);
    place(state, 'Mora', 10, 6, 18);
    place(state, 'Ysol', 11, 4, 20);
    activate(state, ilya, 'move');
    state.hover = { x: 4, y: 4 };
    state.cursor = { x: 4, y: 4 };
    return finish(state, save, [
      'Pell attacks Wren for 4.',
      'Sera charges Ulf for 11.',
      "Ilya's turn: nova the gate guards, mind the splash.",
    ]);
  }
  if (name === 'victory') {
    const state = createBattle(1);
    state.round = 5;
    place(state, 'Bram', 7, 4, 19);
    place(state, 'Sera', 8, 3, 14);
    place(state, 'Wren', 6, 2, 20);
    place(state, 'Ilya', 6, 6, 11);
    place(state, 'Noor', 7, 5, 21);
    for (const foe of state.units.filter((u) => u.side === 'enemy')) {
      foe.alive = false;
      foe.hp = 0;
    }
    state.kills = 6;
    state.result = 'victory';
    state.stars = 3;
    state.phase = 'over';
    state.queue = buildQueue(state);
    state.queuePos = state.queue.length - 1;
    state.activeId = null;
    state.reachable = new Map();
    state.threat = new Set();
    state.attackTiles = new Set();
    return finish(state, save, [
      'Ilya uses Ember Nova on Mora for 12 — CRITICAL!',
      'Mora falls to Ilya!',
      'Every enemy defeated. The grove is quiet again.',
    ]);
  }
  return null;
}
