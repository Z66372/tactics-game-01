// config.js — Emberfall Tactics: unit classes, terrain rules, and tuning constants.
// Every number the battle rules use lives here so combat, AI, and rendering agree.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 62;
export const BOARD_X = 18;
export const BOARD_Y = 86;

// Terrain: moveCost Infinity = impassable. def subtracts from damage taken,
// avoid subtracts from an attacker's hit chance, atk adds to damage dealt.
export const TERRAIN = {
  '.': { name: 'Plain',   moveCost: 1,        def: 0, avoid: 0,  atk: 0, heal: 0 },
  'r': { name: 'Road',    moveCost: 1,        def: 0, avoid: 0,  atk: 0, heal: 0 },
  'f': { name: 'Forest',  moveCost: 2,        def: 2, avoid: 20, atk: 0, heal: 0 },
  'h': { name: 'Hill',    moveCost: 2,        def: 1, avoid: 10, atk: 2, heal: 0 },
  'w': { name: 'River',   moveCost: Infinity, def: 0, avoid: 0,  atk: 0, heal: 0 },
  'b': { name: 'Bridge',  moveCost: 1,        def: 0, avoid: 0,  atk: 0, heal: 0 },
  'F': { name: 'Fort',    moveCost: 2,        def: 3, avoid: 15, atk: 0, heal: 4 },
  '#': { name: 'Wall',    moveCost: Infinity, def: 0, avoid: 0,  atk: 0, heal: 0 },
};

// Unit classes. range is [min, max] Manhattan distance. speed sets turn order
// (higher acts earlier each round). ability is the class skill, with cooldown.
export const CLASSES = {
  knight: { label: 'Knight', glyph: 'K', hp: 30, atk: 9,  def: 5, move: 4, range: [1, 1], speed: 5, hit: 90, crit: 5,
            ability: { id: 'guard', name: 'Guard Stance', cooldown: 3,
                       text: 'End turn braced: +4 DEF and adjacent allies take 3 less damage until your next turn.' } },
  lancer: { label: 'Lancer', glyph: 'L', hp: 24, atk: 10, def: 3, move: 6, range: [1, 1], speed: 8, hit: 88, crit: 10,
            ability: { id: 'charge', name: 'Ember Charge', cooldown: 2,
                       text: 'Attack dealing +2 damage per tile moved this turn (max +10).' } },
  archer: { label: 'Archer', glyph: 'A', hp: 20, atk: 9,  def: 2, move: 4, range: [2, 3], speed: 7, hit: 92, crit: 15,
            ability: { id: 'volley', name: 'Long Volley', cooldown: 2,
                       text: 'Shoot at range 2-4 with +4 damage but -15 hit. Hills extend it further.' } },
  mage:   { label: 'Mage',   glyph: 'M', hp: 18, atk: 12, def: 1, move: 3, range: [1, 2], speed: 6, hit: 85, crit: 10,
            ability: { id: 'nova', name: 'Ember Nova', cooldown: 3,
                       text: 'Blast a tile at range 1-2: full damage to the target, half to its neighbours.' } },
  cleric: { label: 'Cleric', glyph: 'C', hp: 21, atk: 6,  def: 2, move: 4, range: [1, 2], speed: 6, hit: 90, crit: 0,
            ability: { id: 'mend', name: 'Mend', cooldown: 0,
                       text: 'Heal an ally at range 1-2 for 12 HP instead of attacking.' } },
  brute:  { label: 'Brute',  glyph: 'B', hp: 32, atk: 9, def: 4, move: 4, range: [1, 1], speed: 4, hit: 85, crit: 5,
            ability: { id: 'guard', name: 'Guard Stance', cooldown: 3, text: 'Braces for +4 DEF.' } },
  raider: { label: 'Raider', glyph: 'R', hp: 23, atk: 9, def: 2, move: 6, range: [1, 1], speed: 8, hit: 88, crit: 12,
            ability: { id: 'charge', name: 'Ember Charge', cooldown: 2, text: '+2 damage per tile moved.' } },
  stinger:{ label: 'Stinger',glyph: 'S', hp: 19, atk: 8,  def: 1, move: 4, range: [2, 3], speed: 7, hit: 90, crit: 15,
            ability: { id: 'volley', name: 'Long Volley', cooldown: 2, text: 'Range 2-4, +4 damage, -15 hit.' } },
  hexer:  { label: 'Hexer',  glyph: 'H', hp: 18, atk: 11, def: 1, move: 3, range: [1, 2], speed: 6, hit: 85, crit: 10,
            ability: { id: 'nova', name: 'Ember Nova', cooldown: 3, text: 'Splash blast at range 1-2.' } },
  shaman: { label: 'Shaman', glyph: 'Y', hp: 20, atk: 6,  def: 2, move: 4, range: [1, 2], speed: 5, hit: 90, crit: 0,
            ability: { id: 'mend', name: 'Mend', cooldown: 0, text: 'Heals an ally for 12 HP.' } },
  warden: { label: 'Ash Warden', glyph: 'W', hp: 46, atk: 12, def: 6, move: 4, range: [1, 2], speed: 6, hit: 90, crit: 10,
            ability: { id: 'nova', name: 'Ember Nova', cooldown: 2, text: 'Splash blast at range 1-2.' } },
};

// The five heroes of the Ember Company, in roster order.
export const HEROES = [
  { cls: 'knight', name: 'Bram' },
  { cls: 'lancer', name: 'Sera' },
  { cls: 'archer', name: 'Wren' },
  { cls: 'mage',   name: 'Ilya' },
  { cls: 'cleric', name: 'Noor' },
];

export const SAVE_KEY = 'emberfall-tactics-save-v1';
