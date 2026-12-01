// The screenshot scenes behind ?shot=day|night|craft|dawn. Each one plays the real rules
// forward from a fresh world for a fixed stretch, steered by a small autopilot (walk to the
// nearest thing worth gathering, swing when close, build a fire before dark, stand in its light
// when the wisps come), so the frame is what a short game really looks like and the same seed
// always gives the same frame. Nothing here is a mock: the autopilot only presses the same
// buttons a player would.
import { STEP } from './config.js';
import { SCREEN_PLAY } from './render.js';

const DAY_SECONDS = 150;

/** Eat when hungry: a berry first, then a stew, so the autopilot does not starve on camera. */
function snackActions(state) {
  if (state.hunger >= 45) return 0;
  if (state.inventory.berry > 0) return 32;
  if (state.inventory.stew > 0) return 128;
  return 0;
}

/** Walk toward `target` and swing when it is in reach; the aim is the target itself. */
function gatherPilot(world, want) {
  const state = world.state;
  const p = state.player;
  let target = null;
  let bestDist = Infinity;
  for (const node of state.nodes) {
    if (want && !want.includes(node.kind)) continue;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < bestDist) {
      bestDist = d;
      target = node;
    }
  }
  if (!target) return { move: { x: 0, y: 0 }, sprint: false, aim: { x: p.x + 60, y: p.y }, actions: snackActions(state) };
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  const move = d > 34 ? { x: dx / d, y: dy / d } : { x: 0, y: 0 };
  return { move, sprint: d > 260, aim: { x: target.x, y: target.y }, actions: (d <= 78 ? 1 : 0) | snackActions(state) };
}

/** Stand by the fire and swing at anything that comes close. */
function guardPilot(world) {
  const state = world.state;
  const p = state.player;
  const fire = state.fires[0];
  let move = { x: 0, y: 0 };
  let aim = { x: p.x + 60, y: p.y };
  let actions = 0;
  if (fire) {
    const dx = fire.x - p.x;
    const dy = fire.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 70) move = { x: dx / d, y: dy / d };
  }
  let nearest = null;
  let bestDist = Infinity;
  for (const wisp of state.wisps) {
    const d = Math.hypot(wisp.x - p.x, wisp.y - p.y);
    if (d < bestDist) {
      bestDist = d;
      nearest = wisp;
    }
  }
  if (nearest && bestDist < 90) {
    aim = { x: nearest.x, y: nearest.y };
    actions = 1;
  }
  return { move, sprint: false, aim, actions: actions | snackActions(state) };
}

/** Walk back to the campfire and stand in its light. */
function returnToFire(world) {
  const state = world.state;
  const p = state.player;
  const fire = state.fires[0];
  if (!fire) return { move: { x: 0, y: 0 }, sprint: false, aim: { x: p.x + 60, y: p.y }, actions: 0 };
  const dx = fire.x - p.x;
  const dy = fire.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  const move = d > 70 ? { x: dx / d, y: dy / d } : { x: 0, y: 0 };
  return { move, sprint: d > 300, aim: { x: fire.x, y: fire.y }, actions: snackActions(state) };
}

/** Run the world forward `seconds`, one fixed step at a time, steered by `pilot`. */
function simulate(world, seconds, pilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const { move, sprint, aim, actions } = pilot(world);
    world.step(STEP, move, sprint, aim, actions);
    if (world.state.over || world.state.won) break;
  }
}

/** Gather until the inventory holds at least the wanted amounts. */
function gatherUntil(world, want, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const inv = world.state.inventory;
    const done = Object.entries(want).every(([k, v]) => inv[k] >= v);
    if (done) return true;
    const kinds = [];
    if (inv.wood < (want.wood ?? 0)) kinds.push('tree');
    if (inv.stone < (want.stone ?? 0)) kinds.push('rock');
    if (inv.berry < (want.berry ?? 0)) kinds.push('bush');
    if (inv.mushroom < (want.mushroom ?? 0)) kinds.push('shroom');
    const { move, sprint, aim, actions } = gatherPilot(world, kinds.length ? kinds : ['tree']);
    world.step(STEP, move, sprint, aim, actions);
    if (world.state.over || world.state.won) return false;
  }
  return false;
}

/** Press a button once: the actions ride the first step only, so a toggle is not toggled back. */
function press(world, actions, seconds) {
  let first = true;
  simulate(world, seconds, () => {
    const p = world.state.player;
    const a = first ? actions : 0;
    first = false;
    return { move: { x: 0, y: 0 }, sprint: false, aim: { x: p.x + 60, y: p.y }, actions: a };
  });
}

/** Stand still a moment so the floating words fade and the keeper is plain to see. */
function settle(world, seconds) {
  simulate(world, seconds, () => {
    const p = world.state.player;
    return { move: { x: 0, y: 0 }, sprint: false, aim: { x: p.x + 60, y: p.y }, actions: 0 };
  });
}

/**
 * Set `world` to the named scene (day, night, craft or dawn; any other name is day) and return
 * what the renderer needs over it: the screen, whether the field guide is open, and any toasts.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name === 'day') {
    gatherUntil(world, { wood: 4, stone: 2, berry: 2 }, 55);
    settle(world, 1.3);
    return { screen: SCREEN_PLAY, craftOpen: false, toasts: [] };
  }
  if (name === 'night') {
    gatherUntil(world, { wood: 12, stone: 4 }, 90);
    press(world, 4, 0.2); // Build the campfire.
    press(world, 8, 0.2); // Set a spike trap beside it.
    press(world, 2, 0.2); // Light the torch.
    const toNight = 92 - state.clock;
    if (toNight > 0) simulate(world, toNight, (w) => gatherPilot(w, ['tree', 'bush']));
    simulate(world, 16, guardPilot);
    return {
      screen: SCREEN_PLAY,
      craftOpen: false,
      toasts: [{ text: 'Night falls — the wisps wake', life: 3 }],
    };
  }
  if (name === 'craft') {
    gatherUntil(world, { wood: 6, stone: 4, berry: 2, mushroom: 2 }, 100);
    press(world, 4, 0.2); // Build the campfire.
    press(world, 16, 0.2); // Cook a stew over it.
    const toDusk = 74 - state.clock;
    if (toDusk > 0) simulate(world, toDusk, (w) => gatherPilot(w, ['tree', 'rock']));
    simulate(world, 6, returnToFire);
    settle(world, 1.3);
    return { screen: SCREEN_PLAY, craftOpen: true, toasts: [] };
  }
  if (name === 'dawn') {
    gatherUntil(world, { wood: 12, stone: 4 }, 90);
    press(world, 4, 0.2);
    press(world, 2, 0.2);
    const toNight = 92 - state.clock;
    if (toNight > 0) simulate(world, toNight, (w) => gatherPilot(w, ['tree', 'bush']));
    simulate(world, 46, guardPilot); // Through the night, in the firelight.
    simulate(world, 6, guardPilot); // Into the dawn.
    return {
      screen: SCREEN_PLAY,
      craftOpen: false,
      toasts: [{ text: 'Dawn breaks — night 1 survived!', life: 3 }],
    };
  }
  return { screen: SCREEN_PLAY, craftOpen: false, toasts: [] };
}

export { DAY_SECONDS };
