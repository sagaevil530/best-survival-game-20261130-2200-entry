// Every tuning number and colour for Glimmerhollow in one place. The world is a fixed
// 2600x1800 clearing; the renderer shows a 1280x720 window of it through a camera that follows
// the lantern-keeper, so no rule below depends on the screen size.
export const STEP = 1 / 60;

export const WORLD = { width: 2600, height: 1800 };
export const VIEW = { width: 1280, height: 720 };

/** One full day: daylight, dusk, night, then dawn. Times are seconds into the day. */
export const DAY = {
  length: 150,
  duskStart: 78,
  nightStart: 90,
  dawnStart: 138,
  /** Survive this many nights and the hollow lets you go home. */
  nightsToWin: 3,
};

export const PLAYER = {
  radius: 16,
  walkSpeed: 235,
  sprintSpeed: 330,
  /** Seconds between axe swings. */
  swingCooldown: 0.34,
  swingReach: 74,
  swingArc: 1.9,
  invulnerable: 1.2,
};

export const VITALS = {
  healthMax: 100,
  hungerMax: 100,
  /** Hunger lost per second while walking; sprinting and night cost more. */
  hungerWalk: 0.55,
  hungerSprint: 1.5,
  hungerNight: 0.25,
  /** Health lost per second while starving, or freezing in the dark at night. */
  starveDrain: 2.5,
  coldDrain: 1.6,
  wispHit: 12,
  berryFood: 12,
  mushroomFood: 15,
  mushroomHarm: 6,
  stewFood: 45,
};

/** What each swing against a node yields, and how many swings it takes. */
export const NODES = {
  tree: { swings: 3, yield: 'wood', amount: 1, count: 42 },
  rock: { swings: 3, yield: 'stone', amount: 1, count: 24 },
  bush: { swings: 2, yield: 'berry', amount: 1, count: 18 },
  shroom: { swings: 1, yield: 'mushroom', amount: 1, count: 20 },
};

export const CRAFT = {
  /** A campfire: warm light the wisps will not enter. */
  campfire: { wood: 5, stone: 3, berry: 0, mushroom: 0 },
  /** A spike trap: two wisp visits, then it breaks. */
  trap: { wood: 3, stone: 1, berry: 0, mushroom: 0 },
  /** A pot of stew: one berry and one mushroom, cooked safe over a fire. */
  stew: { wood: 0, stone: 0, berry: 1, mushroom: 1 },
};

export const LIGHT = {
  campfireRadius: 250,
  campfireWarm: 210,
  torchRadius: 175,
  wispKeepOut: 46,
};

export const WISP = {
  /** Wisps per night, plus this many per night already survived. */
  baseCount: 4,
  perNight: 2,
  maxCount: 12,
  speed: 118,
  speedRain: 138,
  touchRadius: 30,
  /** Chance a banished wisp leaves a glowcap mushroom behind. */
  dropChance: 0.35,
};

export const WEATHER = {
  /** Chance a day brings rain at all, rolled at dawn. */
  rainChance: 0.45,
  rainMin: 16,
  rainMax: 30,
};

export const SCORE = { night: 100, wisp: 15, gather: 2, craft: 5 };

export const PALETTE = {
  grassDay: '#5d8a4a',
  grassDusk: '#7a6a4e',
  grassNight: '#1d2f33',
  groundDay: '#6f9a55',
  groundNight: '#22383a',
  dirt: '#8a6b4a',
  dirtNight: '#3a3230',
  waterDay: '#5fa8c9',
  waterNight: '#1e3a4d',
  trunk: '#6b4a2f',
  trunkNight: '#2e2118',
  leafDay: '#3f7a34',
  leafDay2: '#57a047',
  leafNight: '#14261f',
  rock: '#8d8d94',
  rockNight: '#3c3f46',
  berry: '#d84a5a',
  shroomCap: '#c94f43',
  shroomNight: '#5e2f2e',
  playerCloak: '#7a5c9e',
  playerCloakNight: '#4a3560',
  playerHood: '#5d4480',
  lanternGlow: '#ffd98a',
  wisp: '#b78cff',
  wispCore: '#e6d4ff',
  flame: '#ff9a3c',
  flameCore: '#ffe08a',
  fireGlow: '#ff9a3c',
  hudPanel: 'rgba(24, 20, 16, 0.78)',
  hudEdge: '#c9a86a',
  hudText: '#f2e8d5',
  hudMuted: '#cbb98f',
  health: '#e05252',
  hunger: '#e0a13c',
  skyDayTop: '#8ec8e8',
  skyDayBottom: '#dcefb0',
  skyDuskTop: '#e88a5a',
  skyDuskBottom: '#f2c184',
  skyNightTop: '#0a1026',
  skyNightBottom: '#1c2a4a',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const BEST_KEY = 'glimmerhollow.best';
