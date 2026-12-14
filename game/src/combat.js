// combat.js — damage forecasts and resolution: hits, crits, counters, cover,
// class abilities, healing, and death. Rendering and turn flow live elsewhere.

import { CLASSES } from './config.js';
import { terrainAt, manhattan } from './pathfinding.js';
import { addFloater, addLog, unitAt } from './state.js';

let rng = Math.random;
export function setRng(fn) { rng = fn; }
export function seededRng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Effective defence: class DEF + terrain + guard stance + a guarding ally's aura.
export function effectiveDef(state, unit) {
  let def = unit.def + terrainAt(state, unit.x, unit.y).def + (unit.guarding ? 4 : 0);
  const shielded = state.units.some((u) => u.alive && u.guarding && u.side === unit.side &&
    u.id !== unit.id && manhattan(u.x, u.y, unit.x, unit.y) === 1);
  if (shielded) def += 3;
  return def;
}

export function abilityRange(unit) {
  const id = CLASSES[unit.cls].ability.id;
  if (id === 'volley') return [2, 4];
  if (id === 'nova' || id === 'mend') return [1, 2];
  return unit.range; // charge strikes like a normal attack
}

// What would happen if `attacker` struck `defender` now (optionally via ability)?
// Pure: the forecast panel and the AI both read this; resolveAttack rolls it.
export function forecastAttack(state, attacker, defender, useAbility = false) {
  const id = useAbility ? CLASSES[attacker.cls].ability.id : null;
  let atk = attacker.atk + terrainAt(state, attacker.x, attacker.y).atk;
  let hit = attacker.hit;
  if (id === 'charge') atk += Math.min(10, attacker.movedTiles * 2);
  if (id === 'volley') { atk += 4; hit -= 15; }
  const cover = terrainAt(state, defender.x, defender.y);
  hit = Math.max(5, Math.min(100, hit - cover.avoid));
  const damage = Math.max(1, atk - effectiveDef(state, defender));
  const critDamage = Math.max(1, Math.floor(damage * 1.6));
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const canCounter = defender.alive && defender.hp > damage &&
    dist >= defender.range[0] && dist <= defender.range[1] &&
    CLASSES[defender.cls].ability.id !== 'mend';
  let counter = null;
  if (canCounter) {
    const cAtk = defender.atk + terrainAt(state, defender.x, defender.y).atk;
    counter = {
      damage: Math.max(1, cAtk - effectiveDef(state, attacker)),
      hit: Math.max(5, Math.min(100, defender.hit - terrainAt(state, attacker.x, attacker.y).avoid)),
    };
  }
  return { damage, critDamage, hit, crit: attacker.crit, coverName: cover.name,
           coverAvoid: cover.avoid, kills: damage >= defender.hp, counter };
}

function applyDamage(state, target, amount, sourceName) {
  target.hp = Math.max(0, target.hp - amount);
  target.flash = performance.now();
  addFloater(state, target.x, target.y, '-' + amount, target.side === 'player' ? '#ff8a7a' : '#ffd166');
  burst(state, target.x, target.y, target.side === 'player' ? '#e4572e' : '#f2c14e');
  if (target.hp <= 0 && target.alive) {
    target.alive = false;
    if (target.side === 'enemy') state.kills++;
    addLog(state, `${target.name} falls${sourceName ? ' to ' + sourceName : ''}!`);
    addFloater(state, target.x, target.y, 'FALLEN', '#ffffff');
    burst(state, target.x, target.y, '#ffffff', 18);
  }
}

export function burst(state, x, y, color, count = 10) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2, v = 0.6 + rng() * 2.2;
    state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1,
                           color, born: performance.now(), life: 420 + rng() * 300 });
  }
}

// Roll one strike. Returns a short narration for the log / miss feedback.
export function resolveStrike(state, attacker, defender, useAbility = false) {
  const f = forecastAttack(state, attacker, defender, useAbility);
  const abilityName = useAbility ? CLASSES[attacker.cls].ability.name : null;
  const verb = abilityName ? `uses ${abilityName} on` : 'attacks';
  if (rng() * 100 >= f.hit) {
    addFloater(state, defender.x, defender.y, 'MISS', '#cfe3ff');
    const why = f.coverAvoid > 0 ? ` — ${f.coverName.toLowerCase()} cover (${f.coverAvoid}% avoid)` : '';
    addLog(state, `${attacker.name} ${verb} ${defender.name}: missed${why}.`);
    return { hit: false, damage: 0 };
  }
  const crit = rng() * 100 < f.crit;
  const damage = crit ? f.critDamage : f.damage;
  addLog(state, `${attacker.name} ${verb} ${defender.name} for ${damage}${crit ? ' — CRITICAL!' : ''}.`);
  if (crit) addFloater(state, defender.x, defender.y, 'CRIT!', '#ffe66d');
  applyDamage(state, defender, damage, attacker.name);
  return { hit: true, damage, crit };
}

// Full exchange: strike, splash for Ember Nova, then the defender's counter.
export function resolveAttack(state, attacker, defender, useAbility = false) {
  const id = useAbility ? CLASSES[attacker.cls].ability.id : null;
  if (useAbility) attacker.cooldown = CLASSES[attacker.cls].ability.cooldown;
  const result = resolveStrike(state, attacker, defender, useAbility);
  if (id === 'nova' && result.hit) {
    state.shake = performance.now();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const near = unitAt(state, defender.x + dx, defender.y + dy);
      if (near && near.side !== attacker.side) {
        const splash = Math.max(1, Math.floor(result.damage / 2));
        addLog(state, `Ember splash catches ${near.name} for ${splash}.`);
        applyDamage(state, near, splash, attacker.name);
      }
    }
  }
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (defender.alive && attacker.alive &&
      dist >= defender.range[0] && dist <= defender.range[1] &&
      CLASSES[defender.cls].ability.id !== 'mend') {
    addLog(state, `${defender.name} counters!`);
    resolveStrike(state, defender, attacker, false);
  }
  return result;
}

export function resolveHeal(state, healer, ally) {
  const amount = Math.min(12, ally.maxHp - ally.hp);
  ally.hp += amount;
  addFloater(state, ally.x, ally.y, '+' + amount, '#8dff9a');
  burst(state, ally.x, ally.y, '#8dff9a', 8);
  addLog(state, `${healer.name} mends ${ally.name} for ${amount} HP.`);
  return amount;
}

export function battleOutcome(state) {
  if (!state.units.some((u) => u.alive && u.side === 'enemy')) return 'victory';
  if (!state.units.some((u) => u.alive && u.side === 'player')) return 'defeat';
  return null;
}
