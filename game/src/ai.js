// ai.js — enemy decision-making. For every reachable tile and every target it
// can strike from there, score the plan with the real forecast: kills first,
// then expected damage, minus counter risk, plus terrain and positioning.

import { CLASSES } from './config.js';
import { reachableTiles, attackTilesFrom, terrainAt, manhattan, key } from './pathfinding.js';
import { forecastAttack, abilityRange } from './combat.js';
import { unitAt } from './state.js';

// Returns { path, targetId, useAbility, healId, guard } for one enemy activation.
export function planEnemyTurn(state, unit) {
  const reach = reachableTiles(state, unit);
  const foes = state.units.filter((u) => u.alive && u.side !== unit.side);
  const allies = state.units.filter((u) => u.alive && u.side === unit.side);
  const ability = CLASSES[unit.cls].ability;
  const canAbility = unit.cooldown <= 0;
  let best = null;

  const consider = (score, plan) => {
    if (!best || score > best.score) best = { score, ...plan };
  };

  for (const [k, cell] of reach) {
    const [x, y] = k.split(',').map(Number);
    const terrain = terrainAt(state, x, y);
    const ground = terrain.def * 1.6 + terrain.avoid * 0.06 + terrain.atk * 1.2 + terrain.heal * 0.8;
    const ghost = { ...unit, x, y, movedTiles: cell.path.length };

    // Healing: a mend-class unit patches the most wounded ally in reach.
    if (ability.id === 'mend') {
      const tiles = attackTilesFrom(state, unit, x, y, [1, 2]);
      for (const ally of allies) {
        if (ally.hp >= ally.maxHp || !tiles.has(key(ally.x, ally.y))) continue;
        const missing = ally.maxHp - ally.hp;
        consider(40 + Math.min(12, missing) * 4 + ground,
                 { path: cell.path, healId: ally.id, useAbility: true });
      }
    }

    // Attacks, plain and (when ready) ability strikes.
    const modes = [{ useAbility: false, range: unit.range }];
    if (canAbility && ['charge', 'volley', 'nova'].includes(ability.id)) {
      modes.push({ useAbility: true, range: abilityRange(unit) });
    }
    for (const mode of modes) {
      if (mode.useAbility && ability.id === 'charge' && cell.path.length < 2) continue;
      const tiles = attackTilesFrom(state, unit, x, y, mode.range);
      for (const foe of foes) {
        if (!tiles.has(key(foe.x, foe.y))) continue;
        const f = forecastAttack(state, ghost, foe, mode.useAbility);
        let score = f.damage * (f.hit / 100) * 3 + ground;
        if (f.kills) score += 90;                       // finish them
        if (foe.hp <= f.damage + 4) score += 12;        // nearly a kill
        if (f.counter) score -= f.counter.damage * (f.counter.hit / 100) * 2.2;
        if (ability.id === 'nova' && mode.useAbility) { // value the splash
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const near = unitAt(state, foe.x + dx, foe.y + dy);
            if (near && near.side !== unit.side) score += 10;
          }
        }
        // Ranged units prefer to keep a gap; melee prefer to stand on cover.
        if (unit.range[1] > 1) score += Math.min(3, manhattan(x, y, foe.x, foe.y)) * 1.5;
        consider(score, { path: cell.path, targetId: foe.id, useAbility: mode.useAbility });
      }
    }

    // No strike from here: advance toward the nearest foe (healers trail allies),
    // favouring cover and staying out of the whole enemy team's reach.
    const anchor = ability.id === 'mend' && allies.length > 1
      ? allies.filter((a) => a.id !== unit.id)
      : foes;
    const nearest = Math.min(...anchor.map((u) => manhattan(x, y, u.x, u.y)));
    const exposure = foes.filter((foe) =>
      manhattan(x, y, foe.x, foe.y) <= foe.move + foe.range[1]).length;
    consider(ground - nearest * 2.4 - exposure * 2.5,
             { path: cell.path, guard: ability.id === 'guard' && exposure > 0 });
  }

  return best || { path: [], guard: false };
}
