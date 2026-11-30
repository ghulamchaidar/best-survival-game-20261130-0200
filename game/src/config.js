// Cinder Atoll — tuning numbers for the whole game. One place, one job:
// every speed, cost, duration and damage lives here so balance can be
// tuned without touching the simulation or the renderer.
export const VIEW_W = 1280;
export const VIEW_H = 800;

// The island world, in world pixels. The island is a sand disc in a teal sea.
export const WORLD_W = 2200;
export const WORLD_H = 2200;
export const ISLAND_CX = 1100;
export const ISLAND_CY = 1100;
export const ISLAND_R = 820;
export const SPAWN_X = 1100;
export const SPAWN_Y = 1100;

// A full day: 90 seconds of daylight, then 45 seconds of night.
export const DAY_SECONDS = 90;
export const NIGHT_SECONDS = 45;
export const CYCLE_SECONDS = DAY_SECONDS + NIGHT_SECONDS;
// Dawn and dusk ramps, in seconds at each edge of the night.
export const TWILIGHT_SECONDS = 10;

// The player: Wren, the stranded cartographer.
export const PLAYER_SPEED = 178;
export const PLAYER_RADIUS = 16;
export const PLAYER_MAX_HP = 100;
export const PLAYER_MAX_HUNGER = 100;
export const HARVEST_RANGE = 96;
export const ATTACK_RANGE = 84;
export const ATTACK_COOLDOWN = 0.35;
export const HAND_DAMAGE = 5;
export const SPEAR_DAMAGE = 16;
export const SPEAR_RANGE_BONUS = 26;
// Hunger empties over five minutes of play; at zero, health ticks down.
export const HUNGER_DRAIN_PER_SECOND = PLAYER_MAX_HUNGER / 300;
export const STARVE_DAMAGE_PER_SECOND = 2;
export const BERRY_HUNGER = 14;
export const COOKED_HUNGER = 42;

// Gloomhounds: the night's threat. They only spawn after dark.
export const HOUND_HP = 30;
export const HOUND_HP_PER_DAY = 4;
export const HOUND_SPEED = 132;
export const HOUND_SPEED_PER_DAY = 3;
export const HOUND_MAX_SPEED = 155;
export const HOUND_DAMAGE = 8;
export const HOUND_ATTACK_COOLDOWN = 0.9;
export const HOUND_RADIUS = 15;
export const HOUND_SPAWN_INTERVAL = 8;
export const HOUND_FIRST_SPAWN_DELAY = 2;
export const HOUND_TRAP_DAMAGE = 25;

// Light pushes the dark back: hounds will not step inside a lit circle.
export const CAMPFIRE_LIGHT_RADIUS = 175;
export const TORCH_LIGHT_RADIUS = 125;
export const PLAYER_LIGHT_RADIUS = 95;
export const WALL_MAX_HP = 40;
export const TRAP_MAX_HP = 1;

// World population, rolled from the seed at world creation.
export const TREE_COUNT = 26;
export const ROCK_COUNT = 14;
export const BUSH_COUNT = 12;
export const TREE_HITS = 3;
export const ROCK_HITS = 3;
export const BUSH_HITS = 2;
export const TREE_WOOD = 3;
export const ROCK_STONE = 3;
export const BUSH_FIBER = 1;
export const BUSH_BERRIES = 2;

// The island's own palette: teal sea, warm sand, ember orange fire.
export const PALETTE = {
  seaDeep: '#0d5f6b',
  sea: '#12808d',
  seaLight: '#1b9aa0',
  sand: '#e8cf9a',
  sandDark: '#d9b978',
  sandLight: '#f2e0b6',
  grass: '#7fae5a',
  grassDark: '#5d8f43',
  treeTrunk: '#7a5230',
  treeLeaf: '#3f7d44',
  treeLeafLight: '#5da24f',
  rock: '#8d8d94',
  rockDark: '#6b6b72',
  berry: '#d6455a',
  fireCore: '#ffd23e',
  fireMid: '#ff8c2e',
  fireOuter: '#e8542a',
  night: '#060a28',
  hudPanel: 'rgba(12, 20, 36, 0.78)',
  hudBorder: '#e8cf9a',
  hudText: '#f7efdc',
  hudDanger: '#ff6b5e',
  hudGood: '#8fe388',
};
