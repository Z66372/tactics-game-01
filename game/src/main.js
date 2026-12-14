// main.js — Emberfall Tactics entry point: screen flow, turn sequencing,
// movement/attack animation, and mouse + keyboard input. Rules are in
// combat.js, enemy plans in ai.js, drawing in render.js.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, CLASSES } from './config.js';
import { MAPS } from './maps.js';
import { createBattle, buildQueue, activeUnit, unitAt, unitById, addLog, loadSave, storeSave } from './state.js';
import { reachableTiles, attackTilesFrom, threatTiles, key } from './pathfinding.js';
import { forecastAttack, resolveAttack, resolveHeal, battleOutcome, abilityRange, setRng, seededRng } from './combat.js';
import { planEnemyTurn } from './ai.js';
import { draw, buttonsFor, VIEW_W, VIEW_H } from './render.js';
import { sfx, setMuted } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const save = loadSave();
setMuted(save.muted);
let state = { screen: 'title', save, help: false, paused: false, result: null, units: [], log: [] };
let timers = [];

const params = new URLSearchParams(location.search);
if (params.has('seed')) setRng(seededRng(Number(params.get('seed')) || 1));

function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
function clearTimers() { timers.forEach(clearTimeout); timers = []; }
function announce(text) { if (statusEl) statusEl.textContent = text; }

function startBattle(mapIndex) {
  clearTimers();
  state = createBattle(mapIndex);
  state.save = save;
  state.help = false;
  state.paused = false;
  state.queue = buildQueue(state);
  state.queuePos = -1;
  banner(`ROUND 1`);
  announce(`${state.map.title}. ${state.map.objective}`);
  later(advanceTurn, 650);
}

function banner(text) {
  state.banner = text;
  state.bannerUntil = performance.now() + 1250;
}

function refreshMoveOverlays(unit) {
  state.reachable = reachableTiles(state, unit);
  state.threat = threatTiles(state, unit, state.reachable);
  state.attackTiles = attackTilesFrom(state, unit, unit.x, unit.y);
}

function beginActivation(unit) {
  state.activeId = unit.id;
  unit.guarding = false;                       // stance ends as your turn begins
  unit.cooldown = Math.max(0, unit.cooldown - 1);
  unit.movedTiles = 0;
  state.movedFrom = null;
  state.pendingAbility = false;
  state.forecast = null;
  state.cursor = { x: unit.x, y: unit.y };
  if (state.grid[unit.y][unit.x] === 'F' && unit.hp < unit.maxHp) {
    const healed = Math.min(4, unit.maxHp - unit.hp);
    unit.hp += healed;
    addLog(state, `${unit.name} rests in the fort (+${healed} HP).`);
  }
  if (unit.side === 'player') {
    state.phase = 'move';
    refreshMoveOverlays(unit);
    sfx.turn();
    announce(`${unit.name}'s turn. Choose a tile to move.`);
  } else {
    state.phase = 'enemy';
    state.reachable = new Map();
    state.threat = new Set();
    state.attackTiles = new Set();
    later(() => runEnemy(unit), 520);
  }
}

function advanceTurn() {
  if (state.result) return;
  state.forecast = null;
  let next = null;
  while (state.queuePos + 1 < state.queue.length) {
    state.queuePos++;
    const candidate = unitById(state, state.queue[state.queuePos]);
    if (candidate && candidate.alive) { next = candidate; break; }
  }
  if (!next) {
    state.round++;
    state.queue = buildQueue(state);
    state.queuePos = -1;
    banner(`ROUND ${state.round}`);
    sfx.turn();
    later(advanceTurn, 700);
    return;
  }
  beginActivation(next);
}

function endActivation() {
  state.phase = 'anim';
  state.forecast = null;
  if (checkOutcome()) return;
  later(advanceTurn, 420);
}

function checkOutcome() {
  const outcome = battleOutcome(state);
  if (!outcome) return false;
  state.result = outcome;
  state.phase = 'over';
  clearTimers();
  if (outcome === 'victory') {
    const standing = state.units.filter((u) => u.alive && u.side === 'player').length;
    const par = [6, 7, 8][state.mapIndex];
    state.stars = 1 + (standing >= 4 ? 1 : 0) + (state.round <= par ? 1 : 0);
    save.unlocked = Math.max(save.unlocked, Math.min(MAPS.length, state.mapIndex + 2));
    save.stars[state.map.id] = Math.max(save.stars[state.map.id] || 0, state.stars);
    storeSave(save);
    sfx.victory();
    announce(`Victory on ${state.map.title} in ${state.round} rounds.`);
  } else {
    sfx.defeat();
    announce('Defeat. The Ember Company has fallen.');
  }
  return true;
}

// --- animation helpers -------------------------------------------------------

function animateMove(unit, path, done) {
  if (!path.length) { done(); return; }
  state.phase = 'anim';
  sfx.move();
  unit.movedTiles = path.length;
  let step = 0;
  const from = { x: unit.x, y: unit.y };
  const tickMove = () => {
    const target = path[step];
    const speed = 0.16;
    unit.px += Math.sign(target.x - unit.px) * Math.min(speed, Math.abs(target.x - unit.px));
    unit.py += Math.sign(target.y - unit.py) * Math.min(speed, Math.abs(target.y - unit.py));
    if (Math.abs(unit.px - target.x) < 0.02 && Math.abs(unit.py - target.y) < 0.02) {
      unit.px = target.x; unit.py = target.y;
      step++;
      if (step >= path.length) {
        unit.x = target.x; unit.y = target.y;
        unit.px = target.x; unit.py = target.y;
        done();
        return;
      }
    }
    requestAnimationFrame(tickMove);
  };
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  void from;
  requestAnimationFrame(tickMove);
}

function animateStrike(attacker, defender, useAbility, done) {
  state.phase = 'anim';
  const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
  const ranged = Math.abs(defender.x - attacker.x) + Math.abs(defender.y - attacker.y) > 1;
  if (useAbility && CLASSES[attacker.cls].ability.id === 'nova') sfx.nova(); else sfx.swing();
  attacker.lungeX = dx * (ranged ? 6 : 18);
  attacker.lungeY = dy * (ranged ? 6 : 18);
  later(() => {
    attacker.lungeX = 0; attacker.lungeY = 0;
    const before = defender.hp;
    const result = resolveAttack(state, attacker, defender, useAbility);
    if (!result.hit) sfx.miss();
    else if (result.crit) { sfx.crit(); sfx.hit(); }
    else sfx.hit();
    if (before > 0 && defender.hp <= 0) sfx.death();
    later(done, 560);
  }, 300);
}

// --- player actions ----------------------------------------------------------

function playerMoveTo(x, y) {
  const unit = activeUnit(state);
  const cell = state.reachable.get(key(x, y));
  if (!unit || !cell) return;
  state.movedFrom = { x: unit.x, y: unit.y };
  state.forecast = null;
  animateMove(unit, cell.path, () => {
    state.phase = 'action';
    state.attackTiles = attackTilesFrom(state, unit, unit.x, unit.y);
    state.cursor = { x: unit.x, y: unit.y };
    updateForecast();
    announce(`${unit.name} moved. Attack, use ${CLASSES[unit.cls].ability.name}, or Wait.`);
  });
}

function playerAttack(target, useAbility) {
  const unit = activeUnit(state);
  state.forecast = null;
  if (CLASSES[unit.cls].ability.id === 'mend' && useAbility) {
    sfx.heal();
    resolveHeal(state, unit, target);
    later(endActivation, 500);
    state.phase = 'anim';
    return;
  }
  animateStrike(unit, target, useAbility, endActivation);
}

function pressAbility() {
  const unit = activeUnit(state);
  if (!unit || unit.cooldown > 0) return;
  const ability = CLASSES[unit.cls].ability;
  sfx.select();
  if (ability.id === 'guard') {
    unit.guarding = true;
    unit.cooldown = ability.cooldown;
    addLog(state, `${unit.name} takes Guard Stance — adjacent allies are shielded.`);
    endActivation();
    return;
  }
  state.phase = 'ability';
  state.pendingAbility = true;
  state.attackTiles = attackTilesFrom(state, unit, unit.x, unit.y, abilityRange(unit));
  updateForecast();
  announce(ability.id === 'mend' ? 'Choose an ally to mend.' : `Choose a target for ${ability.name}.`);
}

function undoMove() {
  const unit = activeUnit(state);
  if (!unit || !state.movedFrom) return;
  unit.x = state.movedFrom.x; unit.y = state.movedFrom.y;
  unit.px = unit.x; unit.py = unit.y;
  unit.movedTiles = 0;
  state.movedFrom = null;
  state.phase = 'move';
  state.forecast = null;
  refreshMoveOverlays(unit);
  sfx.select();
}

function updateForecast() {
  const unit = activeUnit(state);
  state.forecast = null;
  if (!unit || unit.side !== 'player') return;
  if (!['action', 'ability'].includes(state.phase)) return;
  const tile = state.hover || state.cursor;
  const target = unitAt(state, tile.x, tile.y);
  if (!target || target.side === unit.side) return;
  if (!state.attackTiles.has(key(target.x, target.y))) return;
  const useAbility = state.phase === 'ability';
  if (useAbility && CLASSES[unit.cls].ability.id === 'mend') return;
  state.forecast = {
    ...forecastAttack(state, unit, target, useAbility),
    attacker: unit, defender: target,
    abilityName: useAbility ? CLASSES[unit.cls].ability.name : null,
  };
}

// --- enemy actions -----------------------------------------------------------

function runEnemy(unit) {
  if (state.result || !unit.alive) { advanceTurn(); return; }
  const plan = planEnemyTurn(state, unit);
  animateMove(unit, plan.path, () => {
    if (plan.healId) {
      const ally = unitById(state, plan.healId);
      if (ally && ally.alive) { sfx.heal(); resolveHeal(state, unit, ally); }
      later(endActivation, 520);
    } else if (plan.targetId) {
      const target = unitById(state, plan.targetId);
      if (target && target.alive) animateStrike(unit, target, plan.useAbility, endActivation);
      else endActivation();
    } else if (plan.guard) {
      unit.guarding = true;
      unit.cooldown = CLASSES[unit.cls].ability.cooldown;
      addLog(state, `${unit.name} braces in Guard Stance.`);
      later(endActivation, 420);
    } else {
      addLog(state, `${unit.name} holds position.`);
      later(endActivation, 360);
    }
  });
}

// --- input -------------------------------------------------------------------

function boardTileAt(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

function pressButton(id) {
  if (id.startsWith('map')) { sfx.select(); startBattle(Number(id.slice(3))); return; }
  if (id === 'help') { state.help = !state.help; return; }
  if (id === 'sound') {
    save.muted = !save.muted;
    setMuted(save.muted);
    storeSave(save);
    return;
  }
  if (id === 'ability') pressAbility();
  else if (id === 'wait') { addLog(state, `${activeUnit(state).name} waits.`); endActivation(); }
  else if (id === 'undo') undoMove();
  else if (id === 'next') startBattle(state.mapIndex + 1);
  else if (id === 'retry') startBattle(state.mapIndex);
  else if (id === 'title') {
    clearTimers();
    state = { screen: 'title', save, help: false, paused: false, result: null, units: [], log: [] };
  }
}

function clickTile(x, y) {
  if (state.screen !== 'battle' || state.result || state.help || state.paused) return;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'player') return;
  state.cursor = { x, y };
  state.hover = { x, y };
  if (state.phase === 'move') {
    if (state.reachable.has(key(x, y))) { sfx.select(); playerMoveTo(x, y); }
    return;
  }
  if (state.phase === 'action' || state.phase === 'ability') {
    const target = unitAt(state, x, y);
    const useAbility = state.phase === 'ability';
    const isMend = CLASSES[unit.cls].ability.id === 'mend';
    if (target && state.attackTiles.has(key(x, y))) {
      if (useAbility && isMend && target.side === 'player') { playerAttack(target, true); return; }
      if (target.side === 'enemy' && !(useAbility && isMend)) { playerAttack(target, useAbility); return; }
    }
    updateForecast();
  }
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW_W / rect.width),
    y: (event.clientY - rect.top) * (VIEW_H / rect.height),
  };
}

canvas.addEventListener('mousemove', (event) => {
  const pos = canvasPos(event);
  const tile = boardTileAt(pos.x, pos.y);
  if (state.screen === 'battle' && tile) {
    state.hover = tile;
    state.cursor = tile;
    updateForecast();
  }
});

canvas.addEventListener('click', (event) => {
  const pos = canvasPos(event);
  if (state.help) { state.help = false; return; }
  for (const b of buttonsFor(state)) {
    if (b.enabled && pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) {
      pressButton(b.id);
      return;
    }
  }
  const tile = boardTileAt(pos.x, pos.y);
  if (tile) clickTile(tile.x, tile.y);
});

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'h') { state.help = !state.help; return; }
  if (k === 'm') { pressButton('sound'); return; }
  if (state.help) { if (k === 'escape') state.help = false; return; }
  if (state.screen === 'title') {
    if (['1', '2', '3'].includes(k) && Number(k) <= save.unlocked) startBattle(Number(k) - 1);
    return;
  }
  if (k === 'p') { state.paused = !state.paused; return; }
  if (state.paused || state.result) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
                  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    event.preventDefault();
    state.cursor = {
      x: Math.max(0, Math.min(COLS - 1, state.cursor.x + moves[k][0])),
      y: Math.max(0, Math.min(ROWS - 1, state.cursor.y + moves[k][1])),
    };
    state.hover = { ...state.cursor };
    updateForecast();
  } else if (k === 'enter' || k === ' ') {
    event.preventDefault();
    clickTile(state.cursor.x, state.cursor.y);
  } else if (k === 'e') {
    const unit = activeUnit(state);
    if (unit && unit.side === 'player' && state.phase !== 'anim') {
      if (state.phase === 'move') playerMoveTo(unit.x, unit.y);
      else { addLog(state, `${unit.name} waits.`); endActivation(); }
    }
  } else if (k === 'q') {
    if (state.phase === 'action') pressAbility();
  } else if (k === 'escape') {
    if (state.phase === 'ability') {
      state.phase = 'action';
      const unit = activeUnit(state);
      state.attackTiles = attackTilesFrom(state, unit, unit.x, unit.y);
      updateForecast();
    } else if (state.phase === 'action') undoMove();
  }
});

function frame(now) {
  draw(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Screenshot staging (?shot=cover|forecast|map3|victory) uses the real game
// state and render path; normal play never takes this branch.
if (params.has('shot')) {
  const staged = stageShot(params.get('shot'), save);
  if (staged) state = staged;
}

// Small hook for automated play-testing in a headless browser.
window.EMBERFALL = {
  getState: () => state,
  startBattle,
  clickTile,
  pressButton,
};
