// render.js — all drawing: terrain board, unit silhouettes, move/range
// overlays, turn-order bar, unit card, damage forecast, log, and screens.
// Pure presentation: it reads state and never changes the rules.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, CLASSES, TERRAIN } from './config.js';
import { MAPS } from './maps.js';
import { key, terrainAt } from './pathfinding.js';
import { activeUnit, unitAt, unitById } from './state.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const PANEL_X = 782;
const INK = '#f4ead8';
const DIM = '#b8ab90';
const GOLD = '#f2c14e';
const PLAYER = '#3fa7d6';
const ENEMY = '#e4572e';

const tileCx = (x) => BOARD_X + x * TILE + TILE / 2;
const tileCy = (y) => BOARD_Y + y * TILE + TILE / 2;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(24,20,32,0.92)') {
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,193,78,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size = 16, color = INK, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

// Buttons the player can click right now; input.js hit-tests the same list.
export function buttonsFor(state) {
  const buttons = [];
  if (state.screen === 'title') {
    MAPS.forEach((map, i) => {
      buttons.push({ id: 'map' + i, x: 240 + i * 280, y: 430, w: 250, h: 150,
                     label: map.title, enabled: i < state.save.unlocked });
    });
    buttons.push({ id: 'help', x: 540, y: 640, w: 200, h: 48, label: 'How to play (H)', enabled: true });
    return buttons;
  }
  const unit = activeUnit(state);
  const mine = unit && unit.side === 'player' && ['move', 'action', 'target', 'ability'].includes(state.phase);
  if (mine && state.phase !== 'move') {
    const ability = CLASSES[unit.cls].ability;
    buttons.push({ id: 'ability', x: PANEL_X + 18, y: 568, w: 216, h: 52,
                   label: unit.cooldown > 0 ? `${ability.name} (${unit.cooldown})` : ability.name,
                   enabled: unit.cooldown <= 0 });
    buttons.push({ id: 'wait', x: PANEL_X + 246, y: 568, w: 216, h: 52, label: 'Wait  (E)', enabled: true });
    if (state.movedFrom) {
      buttons.push({ id: 'undo', x: PANEL_X + 18, y: 624, w: 216, h: 38, label: 'Undo move', enabled: true });
    }
  }
  if (state.result) {
    if (state.result === 'victory' && state.mapIndex < MAPS.length - 1) {
      buttons.push({ id: 'next', x: 490, y: 520, w: 300, h: 56, label: 'Next map  →', enabled: true });
    }
    buttons.push({ id: 'retry', x: 490, y: state.result === 'victory' && state.mapIndex < MAPS.length - 1 ? 590 : 520,
                   w: 300, h: 52, label: state.result === 'victory' ? 'Replay map' : 'Try again', enabled: true });
    buttons.push({ id: 'title', x: 490, y: 660, w: 300, h: 48, label: 'Back to title', enabled: true });
  }
  buttons.push({ id: 'help', x: 1092, y: 14, w: 82, h: 40, label: 'Help', enabled: true });
  buttons.push({ id: 'sound', x: 1184, y: 14, w: 82, h: 40, label: state.save.muted ? 'Muted' : 'Sound', enabled: true });
  return buttons;
}

function drawTerrain(ctx, state, now) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
      const t = state.grid[y][x];
      const checker = (x + y) % 2 === 0;
      let base = checker ? '#4a6b3a' : '#425f34';
      if (t === 'w') base = '#2e5f7a';
      if (t === 'r' || t === 'b') base = '#8a7350';
      if (t === 'h') base = checker ? '#7a7a4a' : '#6f6f42';
      if (t === 'F') base = '#6b6f7a';
      if (t === '#') base = '#3c3f4a';
      ctx.fillStyle = base;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);

      if (t === 'f') { // pine trees
        for (const [ox, oy, s] of [[18, 34, 15], [40, 26, 19], [30, 46, 13]]) {
          ctx.fillStyle = '#5a4030';
          ctx.fillRect(px + ox - 2, py + oy, 4, 8);
          ctx.fillStyle = '#234d2a';
          ctx.beginPath();
          ctx.moveTo(px + ox, py + oy - s - 8);
          ctx.lineTo(px + ox - s * 0.62, py + oy + 2);
          ctx.lineTo(px + ox + s * 0.62, py + oy + 2);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#2e6336';
          ctx.beginPath();
          ctx.moveTo(px + ox, py + oy - s - 14);
          ctx.lineTo(px + ox - s * 0.45, py + oy - 4);
          ctx.lineTo(px + ox + s * 0.45, py + oy - 4);
          ctx.closePath(); ctx.fill();
        }
      } else if (t === 'h') { // hill mound + peak mark
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.beginPath(); ctx.ellipse(px + 31, py + 42, 24, 11, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#9a9a62';
        ctx.beginPath();
        ctx.moveTo(px + 31, py + 14); ctx.lineTo(px + 16, py + 42); ctx.lineTo(px + 46, py + 42);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e8e4c8';
        ctx.beginPath();
        ctx.moveTo(px + 31, py + 14); ctx.lineTo(px + 25, py + 25); ctx.lineTo(px + 37, py + 25);
        ctx.closePath(); ctx.fill();
      } else if (t === 'w') { // animated river waves
        ctx.strokeStyle = 'rgba(180,225,255,0.55)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const wy = py + 14 + i * 18 + Math.sin(now / 600 + x + i) * 2;
          ctx.beginPath();
          ctx.moveTo(px + 8, wy);
          ctx.quadraticCurveTo(px + 22, wy - 5, px + 36, wy);
          ctx.quadraticCurveTo(px + 48, wy + 5, px + 56, wy);
          ctx.stroke();
        }
      } else if (t === 'b') { // bridge planks
        ctx.fillStyle = '#a07c4e';
        ctx.fillRect(px + 3, py + 8, TILE - 6, TILE - 16);
        ctx.strokeStyle = 'rgba(60,40,20,0.6)';
        for (let i = 1; i < 5; i++) {
          ctx.beginPath(); ctx.moveTo(px + 3 + i * 11, py + 8); ctx.lineTo(px + 3 + i * 11, py + TILE - 8); ctx.stroke();
        }
        ctx.fillStyle = '#7a5c36';
        ctx.fillRect(px + 3, py + 5, TILE - 6, 5);
        ctx.fillRect(px + 3, py + TILE - 10, TILE - 6, 5);
      } else if (t === 'F') { // fort: stone pad + banner
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.strokeRect(px + 8.5, py + 8.5, TILE - 17, TILE - 17);
        ctx.fillStyle = '#565b68';
        ctx.fillRect(px + 12, py + 12, 10, 10); ctx.fillRect(px + TILE - 22, py + 12, 10, 10);
        ctx.fillRect(px + 12, py + TILE - 22, 10, 10); ctx.fillRect(px + TILE - 22, py + TILE - 22, 10, 10);
        text(ctx, '✚', px + TILE / 2, py + TILE / 2, 17, 'rgba(255,255,255,0.75)', 'center', '700');
      } else if (t === '#') { // wall bricks
        ctx.fillStyle = '#4c505e';
        ctx.fillRect(px + 4, py + 8, TILE - 8, TILE - 14);
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        for (let r = 0; r < 3; r++) {
          ctx.beginPath(); ctx.moveTo(px + 4, py + 22 + r * 13); ctx.lineTo(px + TILE - 4, py + 22 + r * 13); ctx.stroke();
        }
        ctx.fillStyle = '#5d6272';
        for (let i = 0; i < 4; i++) ctx.fillRect(px + 6 + i * 14, py + 2, 9, 9);
      } else if (t === 'r') {
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.beginPath(); ctx.ellipse(px + 20, py + 40, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(px + 44, py + 24, 6, 3, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

function drawHighlights(ctx, state, now) {
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'player') return;
  if (state.phase === 'move') {
    for (const k of state.threat || []) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(255,70,40,0.32)';
      ctx.fillRect(BOARD_X + x * TILE + 1, BOARD_Y + y * TILE + 1, TILE - 2, TILE - 2);
    }
    for (const k of state.reachable.keys()) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(80,170,255,0.30)';
      ctx.fillRect(BOARD_X + x * TILE + 1, BOARD_Y + y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(160,215,255,0.8)';
      ctx.strokeRect(BOARD_X + x * TILE + 1.5, BOARD_Y + y * TILE + 1.5, TILE - 3, TILE - 3);
    }
    // Path preview to the hovered / cursor tile.
    const target = state.hover || state.cursor;
    const cell = state.reachable.get(key(target.x, target.y));
    if (cell && cell.path.length) {
      ctx.fillStyle = '#ffffff';
      for (const step of cell.path) {
        ctx.beginPath(); ctx.arc(tileCx(step.x), tileCy(step.y), 5, 0, Math.PI * 2); ctx.fill();
      }
      text(ctx, String(cell.cost), tileCx(target.x), tileCy(target.y) - 22, 15, '#ffffff', 'center', '800');
    }
  }
  if (state.phase === 'target' || state.phase === 'ability' || state.phase === 'action') {
    for (const k of state.attackTiles) {
      const [x, y] = k.split(',').map(Number);
      const foe = unitAt(state, x, y);
      ctx.fillStyle = foe ? 'rgba(255,60,40,0.34)' : 'rgba(255,90,60,0.16)';
      ctx.fillRect(BOARD_X + x * TILE + 1, BOARD_Y + y * TILE + 1, TILE - 2, TILE - 2);
      if (foe) {
        ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = 2.5;
        ctx.strokeRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
      }
    }
  }
  // Pulsing ring on the active unit + cursor frame.
  const pulse = 3 + Math.sin(now / 220) * 1.6;
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(tileCx(unit.x), tileCy(unit.y) + 14, 24 + pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
  ctx.strokeRect(BOARD_X + state.cursor.x * TILE + 3, BOARD_Y + state.cursor.y * TILE + 3, TILE - 6, TILE - 6);
}

// Distinct silhouette per class, drawn with shapes (no image assets).
function drawUnitFigure(ctx, unit, cx, cy, scale = 1) {
  const side = unit.side === 'player' ? PLAYER : ENEMY;
  const dark = unit.side === 'player' ? '#1d5a7a' : '#8c2f16';
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  // shadow + side ring
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 20, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = side; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 19, 20, 7, 0, 0, Math.PI * 2); ctx.stroke();
  // body cloak
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-13, 19); ctx.quadraticCurveTo(-15, -6, -7, -14);
  ctx.lineTo(7, -14); ctx.quadraticCurveTo(15, -6, 13, 19);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = side;
  ctx.beginPath();
  ctx.moveTo(-9, 19); ctx.quadraticCurveTo(-10, -4, -5, -12);
  ctx.lineTo(5, -12); ctx.quadraticCurveTo(10, -4, 9, 19);
  ctx.closePath(); ctx.fill();
  // head
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath(); ctx.arc(0, -19, 8.5, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = '#e8e8f0'; ctx.fillStyle = '#e8e8f0'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  const cls = unit.cls;
  if (cls === 'knight' || cls === 'brute' || cls === 'warden') {
    // helm + shield + sword (warden gets horns and a bigger blade)
    ctx.fillStyle = cls === 'warden' ? '#2b2b33' : '#c9ced8';
    ctx.beginPath(); ctx.arc(0, -20, 9.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(-9.5, -21, 19, 4);
    if (cls === 'warden') {
      ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(-8, -26); ctx.quadraticCurveTo(-17, -30, -16, -38); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, -26); ctx.quadraticCurveTo(17, -30, 16, -38); ctx.stroke();
    } else {
      ctx.fillStyle = GOLD; ctx.fillRect(-2, -34, 4, 9); // plume
    }
    ctx.fillStyle = side; // shield
    ctx.beginPath();
    ctx.moveTo(-20, -8); ctx.lineTo(-9, -8); ctx.lineTo(-9, 6);
    ctx.quadraticCurveTo(-14.5, 13, -20, 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.strokeStyle = '#e8e8f0'; ctx.lineWidth = 3.5; // sword
    ctx.beginPath(); ctx.moveTo(11, 4); ctx.lineTo(21, -16); ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(14, 6); ctx.stroke();
  } else if (cls === 'lancer' || cls === 'raider') {
    ctx.fillStyle = GOLD; // circlet
    ctx.fillRect(-8.5, -25, 17, 4);
    ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3.5; // long lance
    ctx.beginPath(); ctx.moveTo(-14, 16); ctx.lineTo(16, -30); ctx.stroke();
    ctx.fillStyle = '#e8e8f0';
    ctx.beginPath(); ctx.moveTo(16, -38); ctx.lineTo(11, -26); ctx.lineTo(20, -25); ctx.closePath(); ctx.fill();
    ctx.fillStyle = side; // pennant
    ctx.beginPath(); ctx.moveTo(13, -27); ctx.lineTo(2, -22); ctx.lineTo(12, -18); ctx.closePath(); ctx.fill();
  } else if (cls === 'archer' || cls === 'stinger') {
    ctx.fillStyle = '#2e6336'; // hood
    ctx.beginPath(); ctx.arc(0, -19, 10, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-10, -19); ctx.lineTo(0, -34); ctx.lineTo(10, -19); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3.5; // bow
    ctx.beginPath(); ctx.arc(13, -4, 16, -Math.PI * 0.45, Math.PI * 0.45); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
    const bx = 13 + 16 * Math.cos(Math.PI * 0.45), by = 16 * Math.sin(Math.PI * 0.45);
    ctx.beginPath(); ctx.moveTo(bx, -4 - by); ctx.lineTo(bx, -4 + by); ctx.stroke();
    ctx.strokeStyle = '#e8e8f0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(26, -4); ctx.stroke();
  } else if (cls === 'mage' || cls === 'hexer') {
    ctx.fillStyle = unit.side === 'player' ? '#5b3a8c' : '#6e2434'; // pointed hat
    ctx.beginPath(); ctx.moveTo(-13, -23); ctx.lineTo(3, -44); ctx.lineTo(13, -23); ctx.closePath(); ctx.fill();
    ctx.fillRect(-15, -25, 30, 4.5);
    ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3.5; // staff
    ctx.beginPath(); ctx.moveTo(14, 18); ctx.lineTo(17, -22); ctx.stroke();
    ctx.fillStyle = '#ffb347'; // ember orb
    ctx.beginPath(); ctx.arc(17.5, -27, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(17.5, -27, 2.6, 0, Math.PI * 2); ctx.fill();
  } else { // cleric / shaman: circlet + mace / totem with cross
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -27, 6, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(13, 16); ctx.lineTo(15, -14); ctx.stroke();
    ctx.strokeStyle = '#8dff9a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(15, -24); ctx.lineTo(15, -10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(9, -19); ctx.lineTo(21, -19); ctx.stroke();
  }
  ctx.restore();
}

function drawUnits(ctx, state, now) {
  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.py - b.py);
  for (const unit of sorted) {
    const cx = BOARD_X + unit.px * TILE + TILE / 2 + unit.lungeX;
    const cy = BOARD_Y + unit.py * TILE + TILE / 2 + 4 + unit.lungeY;
    const acted = state.queue.indexOf(unit.id) < state.queuePos && unit.id !== state.activeId;
    ctx.save();
    if (acted && state.screen === 'battle' && !state.result) ctx.globalAlpha = 0.55;
    drawUnitFigure(ctx, unit, cx, cy);
    ctx.restore();
    if (now - unit.flash < 180) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(cx, cy - 6, 24, 0, Math.PI * 2); ctx.fill();
    }
    // class glyph badge
    ctx.fillStyle = unit.side === 'player' ? PLAYER : ENEMY;
    ctx.beginPath(); ctx.arc(cx - 21, cy - 26, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, CLASSES[unit.cls].glyph, cx - 21, cy - 25, 13, '#ffffff', 'center', '800');
    if (unit.guarding) text(ctx, '🛡', cx + 22, cy - 26, 15, GOLD, 'center');
    // HP bar with numbers
    const w = 50, frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    roundRect(ctx, cx - w / 2 - 1, cy + 24, w + 2, 13, 4); ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#57c84e' : frac > 0.25 ? '#f2c14e' : '#e4572e';
    if (frac > 0) { roundRect(ctx, cx - w / 2, cy + 25, w * frac, 11, 3); ctx.fill(); }
    text(ctx, `${unit.hp}`, cx, cy + 30.5, 11, '#ffffff', 'center', '800');
  }
}

function drawTurnOrder(ctx, state) {
  panel(ctx, 14, 10, 1058, 64);
  text(ctx, `ROUND ${state.round}`, 30, 32, 17, GOLD, 'left', '800');
  text(ctx, state.map.title, 30, 55, 13, DIM);
  let x = 196;
  const order = state.queue.map((id) => unitById(state, id)).filter(Boolean);
  order.forEach((unit, i) => {
    const active = unit.id === state.activeId;
    const done = i < state.queuePos;
    ctx.save();
    if (done) ctx.globalAlpha = 0.38;
    roundRect(ctx, x, 16, 74, 52, 9);
    ctx.fillStyle = active ? 'rgba(242,193,78,0.28)' : 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = active ? GOLD : unit.side === 'player' ? PLAYER : ENEMY;
    ctx.lineWidth = active ? 3 : 1.6;
    ctx.stroke();
    drawUnitFigure(ctx, unit, x + 20, 40, 0.52);
    text(ctx, unit.name, x + 38, 30, unit.name.length > 7 ? 10.5 : 12.5, INK, 'left', '700');
    text(ctx, `${unit.hp}/${unit.maxHp}`, x + 38, 49, 11.5, DIM);
    if (active) text(ctx, '▶', x + 37, 10, 13, GOLD, 'center', '800');
    ctx.restore();
    x += 80;
  });
  const unit = activeUnit(state);
  const phaseText = state.result ? '' :
    !unit ? '' :
    unit.side === 'enemy' ? `${unit.name} (enemy) is acting…` :
    state.phase === 'move' ? `${unit.name}: choose a blue tile to move` :
    state.phase === 'target' ? `${unit.name}: click a red foe to attack` :
    state.phase === 'ability' ? `${unit.name}: pick the ability target` :
    `${unit.name}: attack, use ability, or Wait`;
  if (phaseText) text(ctx, phaseText, 196, 80 - 6, 0, INK); // (drawn in panel instead)
  state._phaseText = phaseText;
}

function drawUnitCard(ctx, state, unit, y) {
  if (!unit) return;
  const cls = CLASSES[unit.cls];
  drawUnitFigure(ctx, unit, PANEL_X + 44, y + 42, 1.05);
  text(ctx, unit.name, PANEL_X + 84, y + 20, 24, INK, 'left', '800');
  text(ctx, `${cls.label} · ${unit.side === 'player' ? 'Ember Company' : 'Enemy'}`, PANEL_X + 84, y + 46, 15,
       unit.side === 'player' ? PLAYER : ENEMY, 'left', '700');
  const terrain = terrainAt(state, unit.x, unit.y);
  text(ctx, `On ${terrain.name}${terrain.def ? ` (+${terrain.def} DEF` : ''}${terrain.avoid ? `, ${terrain.avoid}% avoid` : ''}${terrain.def || terrain.avoid ? ')' : ''}`,
       PANEL_X + 84, y + 68, 13.5, DIM);
  const rows = [
    ['HP', `${unit.hp} / ${unit.maxHp}`], ['ATK', unit.atk], ['DEF', unit.def],
    ['MOVE', unit.move], ['RANGE', unit.range[0] === unit.range[1] ? unit.range[0] : `${unit.range[0]}-${unit.range[1]}`],
    ['SPEED', unit.speed],
  ];
  rows.forEach(([label, value], i) => {
    const rx = PANEL_X + 20 + (i % 3) * 152, ry = y + 84 + Math.floor(i / 3) * 32;
    roundRect(ctx, rx, ry, 140, 28, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fill();
    text(ctx, label, rx + 10, ry + 14, 12, DIM, 'left', '700');
    text(ctx, String(value), rx + 130, ry + 14, 16, INK, 'right', '800');
  });
  text(ctx, `★ ${cls.ability.name}${unit.cooldown > 0 ? ` — ready in ${unit.cooldown}` : ''}`,
       PANEL_X + 20, y + 158, 15, GOLD, 'left', '700');
  wrapText(ctx, cls.ability.text, PANEL_X + 20, y + 180, 442, 13.5, DIM);
}

function wrapText(ctx, str, x, y, maxWidth, size, color) {
  ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = str.split(' ');
  let line = '', ly = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, ly, size, color);
      line = word; ly += size + 5;
    } else line = trial;
  }
  if (line) text(ctx, line, x, ly, size, color);
  return ly;
}

function drawForecast(ctx, state) {
  const f = state.forecast;
  if (!f) return;
  const y = 424;
  panel(ctx, PANEL_X + 14, y, 454, 136, 'rgba(46,26,24,0.95)');
  text(ctx, '⚔ DAMAGE FORECAST', PANEL_X + 32, y + 20, 16, GOLD, 'left', '800');
  const atk = f.attacker, def = f.defender;
  text(ctx, `${atk.name} → ${def.name}${f.abilityName ? ' · ' + f.abilityName : ''}`, PANEL_X + 32, y + 42, 17, INK, 'left', '700');
  const lines = [
    `Damage ${f.damage}${f.kills ? '  —  LETHAL!' : ''}    Hit ${f.hit}%    Crit ${f.crit}% (×1.6)`,
    f.coverAvoid > 0 ? `${def.name} stands in ${f.coverName}: ${f.coverAvoid}% avoid, cover already counted.`
                     : `${def.name} has no cover.`,
    f.counter ? `Counter: ${def.name} strikes back for ${f.counter.damage} at ${f.counter.hit}% hit.`
              : 'No counterattack — safe strike.',
    `HP after: ${def.name} ${Math.max(0, def.hp - f.damage)}/${def.maxHp}` +
      (f.counter ? ` · ${atk.name} ${Math.max(0, atk.hp - f.counter.damage)}/${atk.maxHp}` : ''),
  ];
  lines.forEach((line, i) => text(ctx, line, PANEL_X + 32, y + 66 + i * 19, 14.5, i === 0 ? '#ffd166' : INK));
}

function drawPanel(ctx, state) {
  panel(ctx, PANEL_X, 86, 484, 696);
  text(ctx, 'OBJECTIVE', PANEL_X + 20, 106, 13, GOLD, 'left', '800');
  const objEnd = wrapText(ctx, state.map.objective, PANEL_X + 20, 126, 444, 15, INK);
  const foesLeft = state.units.filter((u) => u.alive && u.side === 'enemy').length;
  const heroesLeft = state.units.filter((u) => u.alive && u.side === 'player').length;
  text(ctx, `Enemies left: ${foesLeft}    Heroes standing: ${heroesLeft}/5`, PANEL_X + 20, objEnd + 24, 14, DIM);
  if (state._phaseText) text(ctx, state._phaseText, PANEL_X + 20, objEnd + 48, 15.5, GOLD, 'left', '700');

  const hovered = state.hover ? unitAt(state, state.hover.x, state.hover.y) : null;
  const shown = state.forecast ? state.forecast.defender : (hovered || activeUnit(state));
  drawUnitCard(ctx, state, shown, 216);
  if (state.forecast) {
    drawForecast(ctx, state);
  } else {
    // Terrain legend fills the forecast slot until a target is hovered.
    panel(ctx, PANEL_X + 14, 424, 454, 136, 'rgba(255,255,255,0.04)');
    text(ctx, 'TERRAIN', PANEL_X + 32, 446, 14, GOLD, 'left', '800');
    const legend = [
      '🌲 Forest  +2 DEF · 20% avoid · costs 2 to enter',
      '⛰ Hill  +1 DEF · +2 ATK · +1 range for bows',
      '✚ Fort  +3 DEF · 15% avoid · heals 4 each turn',
      '🌊 River & walls block movement — hold the bridges',
    ];
    legend.forEach((line, i) => text(ctx, line, PANEL_X + 32, 474 + i * 22, 14, INK));
  }

  const logY = 676;
  text(ctx, 'BATTLE LOG', PANEL_X + 20, logY, 13, GOLD, 'left', '800');
  state.log.slice(-3).forEach((line, i) => {
    const shownLine = line.length > 62 ? line.slice(0, 61) + '…' : line;
    text(ctx, shownLine, PANEL_X + 20, logY + 22 + i * 20, 13.5, i === 2 ? INK : DIM);
  });
  text(ctx, 'Mouse / WASD+Enter · E wait · Q ability · Esc back · H help', PANEL_X + 20, 770, 12.5, DIM);
}

function drawButtons(ctx, state) {
  for (const b of buttonsFor(state)) {
    if (state.screen === 'title' && b.id.startsWith('map')) continue; // drawn as cards
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fillStyle = b.enabled ? 'rgba(242,193,78,0.18)' : 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = b.enabled ? GOLD : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, b.h > 46 ? 18 : 15,
         b.enabled ? INK : DIM, 'center', '700');
  }
}

function drawEffects(ctx, state, now) {
  state.particles = state.particles.filter((p) => now - p.born < p.life);
  for (const p of state.particles) {
    const t = (now - p.born) / 1000;
    ctx.globalAlpha = 1 - (now - p.born) / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(tileCx(p.x) + p.vx * t * 60, tileCy(p.y) + p.vy * t * 60 + 90 * t * t, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  state.floaters = state.floaters.filter((f) => now - f.born < 1150);
  for (const f of state.floaters) {
    const t = (now - f.born) / 1150;
    ctx.globalAlpha = 1 - t * t;
    text(ctx, f.text, tileCx(f.x), tileCy(f.y) - 34 - t * 42, 24, f.color, 'center', '800');
  }
  ctx.globalAlpha = 1;
  if (state.banner && now < state.bannerUntil) {
    ctx.fillStyle = 'rgba(16,12,24,0.72)';
    ctx.fillRect(0, 330, VIEW_W, 92);
    text(ctx, state.banner, VIEW_W / 2, 376, 44, GOLD, 'center', '800');
  }
}

function drawTitle(ctx, state, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#1c1626');
  grad.addColorStop(0.6, '#33202a');
  grad.addColorStop(1, '#17131f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // drifting embers
  for (let i = 0; i < 46; i++) {
    const ex = (i * 173 + now / 28) % VIEW_W;
    const ey = VIEW_H - ((i * 97 + now / 16) % VIEW_H);
    ctx.fillStyle = `rgba(255,${150 + (i % 5) * 18},70,${0.35 + (i % 4) * 0.14})`;
    ctx.beginPath(); ctx.arc(ex, ey, 1.6 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
  text(ctx, '🔥', VIEW_W / 2, 118, 52, GOLD, 'center');
  text(ctx, 'EMBERFALL TACTICS', VIEW_W / 2, 188, 62, INK, 'center', '800');
  text(ctx, 'Five heroes. Three battlefields. Every tile is a decision.', VIEW_W / 2, 238, 20, DIM, 'center');
  text(ctx, 'Turn order by speed · forest & hill cover · damage forecasts · abilities that combine',
       VIEW_W / 2, 272, 16, DIM, 'center');
  // hero roster strip
  const roster = [['knight', 'Bram'], ['lancer', 'Sera'], ['archer', 'Wren'], ['mage', 'Ilya'], ['cleric', 'Noor']];
  roster.forEach(([cls, name], i) => {
    const x = 340 + i * 150;
    drawUnitFigure(ctx, { cls, side: 'player' }, x, 348, 0.95);
    text(ctx, name, x, 392, 15, INK, 'center', '700');
    text(ctx, CLASSES[cls].label, x, 412, 12.5, DIM, 'center');
  });
  MAPS.forEach((map, i) => {
    const b = buttonsFor(state).find((btn) => btn.id === 'map' + i);
    panel(ctx, b.x, b.y, b.w, b.h, b.enabled ? 'rgba(36,30,48,0.95)' : 'rgba(24,22,30,0.9)');
    text(ctx, map.title, b.x + b.w / 2, b.y + 34, 19, b.enabled ? INK : DIM, 'center', '800');
    const stars = state.save.stars[map.id] || 0;
    text(ctx, b.enabled ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '🔒 Locked',
         b.x + b.w / 2, b.y + 66, 20, GOLD, 'center');
    wrapText(ctx, map.objective, b.x + 18, b.y + 96, b.w - 36, 13.5, DIM);
  });
  drawButtons(ctx, state);
  text(ctx, 'Click a map to begin · progress saves in your browser', VIEW_W / 2, 724, 14, DIM, 'center');
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(10,8,16,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 290, 90, 700, 620);
  text(ctx, 'HOW TO PLAY', VIEW_W / 2, 136, 32, GOLD, 'center', '800');
  const lines = [
    'Units act in SPEED order — watch the turn bar at the top.',
    'On your unit\'s turn: click a blue tile to move (red fringe = tiles',
    'you could strike), then attack a red foe, use the class ability,',
    'or Wait. Hover a foe first: the forecast shows damage, hit %',
    'and whether they counter. Esc undoes a move before you commit.',
    '',
    'TERRAIN   Forest +2 DEF, 20% avoid, slow · Hill +1 DEF, +2 ATK,',
    '+1 range for bows · Fort +3 DEF and heals 4 · River & walls block.',
    '',
    'CLASSES   Knight guards allies · Lancer charges (+2 dmg per tile)',
    'Archer shoots range 2-3, volley to 4 · Mage splashes neighbours',
    'Cleric heals 12. Abilities have cooldowns shown on the button.',
    '',
    'Win by defeating every enemy. Stars reward fast, clean wins.',
    'Keys: WASD/arrows + Enter, E wait, H help, P pause, M mute.',
  ];
  lines.forEach((line, i) => text(ctx, line, 340, 188 + i * 30, 17, INK));
  text(ctx, 'Click anywhere or press H / Esc to close', VIEW_W / 2, 668, 15, DIM, 'center');
}

function drawResult(ctx, state) {
  ctx.fillStyle = 'rgba(10,8,16,0.68)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const win = state.result === 'victory';
  panel(ctx, 390, 190, 500, 540);
  text(ctx, win ? '🏆 VICTORY!' : '💀 DEFEAT', VIEW_W / 2, 262, 52, win ? GOLD : ENEMY, 'center', '800');
  if (win) {
    text(ctx, '★'.repeat(state.stars) + '☆'.repeat(3 - state.stars), VIEW_W / 2, 322, 44, GOLD, 'center');
    text(ctx, `${state.map.title} cleared in ${state.round} rounds`, VIEW_W / 2, 374, 19, INK, 'center');
    const standing = state.units.filter((u) => u.alive && u.side === 'player').length;
    text(ctx, `${standing}/5 heroes standing · ${state.kills} enemies defeated`, VIEW_W / 2, 406, 16, DIM, 'center');
    text(ctx, state.mapIndex < MAPS.length - 1 ? 'The next battlefield is unlocked.' : 'The Ash Warden has fallen. The ford is free!',
         VIEW_W / 2, 444, 16, DIM, 'center');
  } else {
    text(ctx, 'The Ember Company has fallen…', VIEW_W / 2, 340, 19, INK, 'center');
    text(ctx, 'Tip: hold forest and forts, focus the healer first,', VIEW_W / 2, 384, 16, DIM, 'center');
    text(ctx, 'and check the forecast before trading blows.', VIEW_W / 2, 410, 16, DIM, 'center');
  }
  drawButtons(ctx, state);
}

export function draw(ctx, state, now) {
  ctx.fillStyle = '#17131f';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (state.screen === 'title') {
    drawTitle(ctx, state, now);
  } else {
    const shake = now - state.shake < 260 ? (Math.random() - 0.5) * 7 : 0;
    ctx.save();
    ctx.translate(shake, shake * 0.6);
    drawTurnOrder(ctx, state);
    drawTerrain(ctx, state, now);
    drawHighlights(ctx, state, now);
    drawUnits(ctx, state, now);
    ctx.restore();
    drawPanel(ctx, state);
    drawButtons(ctx, state);
    drawEffects(ctx, state, now);
    if (state.result) drawResult(ctx, state);
    if (state.paused && !state.result) {
      ctx.fillStyle = 'rgba(10,8,16,0.7)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      text(ctx, '⏸ PAUSED', VIEW_W / 2, 380, 48, INK, 'center', '800');
      text(ctx, 'Press P to resume', VIEW_W / 2, 432, 18, DIM, 'center');
    }
  }
  if (state.help) drawHelp(ctx);
}
