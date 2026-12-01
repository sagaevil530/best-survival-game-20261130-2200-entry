// The game's rules and state, with no drawing and no browser in it: the lantern-keeper, the
// hollow's trees, rocks, bushes and mushrooms, the campfires and traps, the night wisps, the
// day-night clock and the rain. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react (sounds, toasts) without the world knowing about screens.
import { CRAFT, DAY, LIGHT, NODES, PLAYER, SCORE, VITALS, WEATHER, WISP, WORLD } from './config.js';

export const EVENT_PICKUP = 1;
export const EVENT_HIT = 2;
export const EVENT_BANISH = 4;
export const EVENT_OVER = 8;
export const EVENT_WIN = 16;
export const EVENT_CRAFT = 32;
export const EVENT_EAT = 64;
export const EVENT_DUSK = 128;
export const EVENT_DAWN = 256;
export const EVENT_RAIN = 512;
export const EVENT_TORCH_OUT = 1024;
export const EVENT_FIRE = 2048;

const KIND_TREE = 'tree';
const KIND_ROCK = 'rock';
const KIND_BUSH = 'bush';
const KIND_SHROOM = 'shroom';

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** 1 in full daylight, 0.15 in the deep night, ramping through dusk and dawn. */
export function lightLevel(clock) {
  if (clock < DAY.duskStart) return 1;
  if (clock < DAY.nightStart) return 1 - ((clock - DAY.duskStart) / (DAY.nightStart - DAY.duskStart)) * 0.85;
  if (clock < DAY.dawnStart) return 0.15;
  return 0.15 + ((clock - DAY.dawnStart) / (DAY.length - DAY.dawnStart)) * 0.85;
}

export function isNight(clock) {
  return clock >= DAY.nightStart && clock < DAY.dawnStart;
}

export function phaseName(clock) {
  if (clock < 30) return 'Morning';
  if (clock < DAY.duskStart) return 'Afternoon';
  if (clock < DAY.nightStart) return 'Dusk';
  if (clock < DAY.dawnStart) return 'Night';
  return 'Dawn';
}

export function createWorld(random) {
  const state = {
    player: {
      x: WORLD.width / 2,
      y: WORLD.height / 2,
      faceX: 1,
      faceY: 0,
      swingTimer: 0,
      swingAngle: 0,
      invulnerable: 0,
      torchLit: false,
      torchFuel: 0,
      torchBurn: 0,
    },
    inventory: { wood: 0, stone: 0, berry: 0, mushroom: 0, stew: 0 },
    health: VITALS.healthMax,
    hunger: VITALS.hungerMax,
    day: 1,
    clock: 8,
    nightsSurvived: 0,
    score: 0,
    over: false,
    won: false,
    cold: false,
    raining: false,
    rainTimer: 0,
    rainStart: 0,
    rainDuration: 0,
    wispTimer: 0,
    wispsSpawned: 0,
    nodes: [],
    wisps: [],
    fires: [],
    traps: [],
    particles: [],
    floaters: [],
    decor: [],
    pond: { x: 0, y: 0, rx: 0, ry: 0 },
    stats: { gathered: 0, wispsBanished: 0, crafted: 0, eaten: 0 },
    elapsed: 0,
  };

  function scatterNodes() {
    const defs = [
      [KIND_TREE, NODES.tree.count],
      [KIND_ROCK, NODES.rock.count],
      [KIND_BUSH, NODES.bush.count],
      [KIND_SHROOM, NODES.shroom.count],
    ];
    for (const [kind, count] of defs) {
      for (let i = 0; i < count; i += 1) {
        let x = 0;
        let y = 0;
        let ok = false;
        for (let tries = 0; tries < 24 && !ok; tries += 1) {
          x = random.range(90, WORLD.width - 90);
          y = random.range(90, WORLD.height - 90);
          ok = distance(x, y, state.player.x, state.player.y) > 130;
          if (ok) {
            for (const other of state.nodes) {
              if (distance(x, y, other.x, other.y) < 74) {
                ok = false;
                break;
              }
            }
          }
        }
        const spec = NODES[kind];
        state.nodes.push({
          kind,
          x,
          y,
          hp: spec.swings,
          maxHp: spec.swings,
          size: random.range(0.85, 1.2),
          phase: random.range(0, Math.PI * 2),
          shake: 0,
        });
      }
    }
  }

  function scatterDecor() {
    state.pond = {
      x: random.range(500, WORLD.width - 500),
      y: random.range(420, WORLD.height - 420),
      rx: random.range(150, 210),
      ry: random.range(95, 130),
    };
    for (let i = 0; i < 420; i += 1) {
      state.decor.push({
        x: random.range(40, WORLD.width - 40),
        y: random.range(40, WORLD.height - 40),
        kind: random.pick(['tuft', 'tuft', 'flower', 'pebble', 'tuft']),
        phase: random.range(0, Math.PI * 2),
      });
    }
  }

  function rollRain() {
    state.raining = false;
    state.rainTimer = 0;
    if (random.chance(WEATHER.rainChance)) {
      state.rainStart = random.range(12, 96);
      state.rainDuration = random.range(WEATHER.rainMin, WEATHER.rainMax);
    } else {
      state.rainStart = Infinity;
      state.rainDuration = 0;
    }
  }

  function reset() {
    state.player.x = WORLD.width / 2;
    state.player.y = WORLD.height / 2;
    state.player.faceX = 1;
    state.player.faceY = 0;
    state.player.swingTimer = 0;
    state.player.invulnerable = 0;
    state.player.torchLit = false;
    state.player.torchFuel = 0;
    state.player.torchBurn = 0;
    state.inventory = { wood: 0, stone: 0, berry: 0, mushroom: 0, stew: 0 };
    state.health = VITALS.healthMax;
    state.hunger = VITALS.hungerMax;
    state.day = 1;
    state.clock = 8;
    state.nightsSurvived = 0;
    state.score = 0;
    state.over = false;
    state.won = false;
    state.cold = false;
    state.wispTimer = 0;
    state.wispsSpawned = 0;
    state.nodes = [];
    state.wisps = [];
    state.fires = [];
    state.traps = [];
    state.particles = [];
    state.floaters = [];
    state.decor = [];
    state.stats = { gathered: 0, wispsBanished: 0, crafted: 0, eaten: 0 };
    state.elapsed = 0;
    scatterNodes();
    scatterDecor();
    rollRain();
  }

  function addFloater(x, y, text, color) {
    state.floaters.push({ x, y, text, color: color ?? '#f2e8d5', life: 1.1, maxLife: 1.1 });
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = random.range(0, Math.PI * 2);
      const v = random.range(speed * 0.4, speed);
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 30,
        life: random.range(0.4, 0.8),
        maxLife: 0.8,
        color,
        size: random.range(2, 5),
      });
    }
  }

  function nearWarmth(x, y) {
    for (const fire of state.fires) {
      if (distance(x, y, fire.x, fire.y) < LIGHT.campfireWarm) return true;
    }
    return false;
  }

  function litRadius() {
    return state.player.torchLit ? LIGHT.torchRadius : 0;
  }

  /** The cost of a craft, so the HUD can show it and grey out what you cannot afford. */
  function craftCost(kind) {
    return CRAFT[kind];
  }

  function canCraft(kind) {
    const cost = CRAFT[kind];
    const inv = state.inventory;
    if (inv.wood < cost.wood || inv.stone < cost.stone || inv.berry < cost.berry || inv.mushroom < cost.mushroom) return false;
    if (kind === 'campfire' && state.fires.length >= 4) return false;
    if (kind === 'trap' && state.traps.length >= 6) return false;
    if (kind === 'stew' && !nearWarmth(state.player.x, state.player.y) && !state.player.torchLit) return false;
    return true;
  }

  function pay(cost) {
    const inv = state.inventory;
    inv.wood -= cost.wood;
    inv.stone -= cost.stone;
    inv.berry -= cost.berry;
    inv.mushroom -= cost.mushroom;
  }

  function doCraft(kind) {
    if (!canCraft(kind)) return 0;
    const cost = CRAFT[kind];
    pay(cost);
    state.stats.crafted += 1;
    state.score += SCORE.craft;
    const p = state.player;
    if (kind === 'campfire') {
      const fx = p.x + p.faceX * 46;
      const fy = p.y + p.faceY * 46;
      state.fires.push({ x: fx, y: fy, phase: random.range(0, Math.PI * 2) });
      burst(fx, fy, '#ff9a3c', 14, 120);
      addFloater(fx, fy - 30, 'Campfire built', '#ffd98a');
      return EVENT_CRAFT | EVENT_FIRE;
    }
    if (kind === 'trap') {
      const tx = p.x + p.faceX * 52;
      const ty = p.y + p.faceY * 52;
      state.traps.push({ x: tx, y: ty, hits: 2 });
      addFloater(tx, ty - 24, 'Spike trap set', '#f2e8d5');
      return EVENT_CRAFT;
    }
    if (kind === 'stew') {
      state.inventory.stew += 1;
      addFloater(p.x, p.y - 34, '+1 Stew', '#e0a13c');
      return EVENT_CRAFT;
    }
    return EVENT_CRAFT;
  }

  function toggleTorch() {
    const p = state.player;
    if (p.torchLit) {
      p.torchLit = false;
      return 0;
    }
    if (state.inventory.wood < 1) {
      addFloater(p.x, p.y - 34, 'Need wood for a torch', '#e05252');
      return 0;
    }
    state.inventory.wood -= 1;
    p.torchLit = true;
    p.torchFuel = 25;
    p.torchBurn = 0;
    addFloater(p.x, p.y - 34, 'Torch lit', '#ffd98a');
    return EVENT_FIRE;
  }

  function eat(kind) {
    const inv = state.inventory;
    const p = state.player;
    if (kind === 'berry' && inv.berry > 0) {
      inv.berry -= 1;
      state.hunger = Math.min(VITALS.hungerMax, state.hunger + VITALS.berryFood);
      state.stats.eaten += 1;
      addFloater(p.x, p.y - 34, `+${VITALS.berryFood} food`, '#e0a13c');
      return EVENT_EAT;
    }
    if (kind === 'mushroom' && inv.mushroom > 0) {
      inv.mushroom -= 1;
      state.hunger = Math.min(VITALS.hungerMax, state.hunger + VITALS.mushroomFood);
      state.health = Math.max(1, state.health - VITALS.mushroomHarm);
      state.stats.eaten += 1;
      addFloater(p.x, p.y - 34, `+${VITALS.mushroomFood} food, -${VITALS.mushroomHarm} health`, '#c94f43');
      return EVENT_EAT;
    }
    if (kind === 'stew' && inv.stew > 0) {
      inv.stew -= 1;
      state.hunger = Math.min(VITALS.hungerMax, state.hunger + VITALS.stewFood);
      state.stats.eaten += 1;
      addFloater(p.x, p.y - 34, `+${VITALS.stewFood} food`, '#e0a13c');
      return EVENT_EAT;
    }
    return 0;
  }

  /** The nearest node or wisp the swing can reach, in the arc the keeper faces. */
  function swingTarget() {
    const p = state.player;
    const reach = PLAYER.swingReach;
    let best = null;
    let bestDist = Infinity;
    const aim = Math.atan2(p.faceY, p.faceX);
    function consider(x, y, ref) {
      const d = distance(p.x, p.y, x, y);
      if (d > reach + 20) return;
      let diff = Math.atan2(y - p.y, x - p.x) - aim;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > PLAYER.swingArc) return;
      if (d < bestDist) {
        bestDist = d;
        best = ref;
      }
    }
    for (const node of state.nodes) consider(node.x, node.y, { type: 'node', node });
    for (const wisp of state.wisps) consider(wisp.x, wisp.y, { type: 'wisp', wisp });
    return best;
  }

  function swing() {
    const p = state.player;
    if (p.swingTimer > 0) return 0;
    p.swingTimer = PLAYER.swingCooldown;
    p.swingAngle = Math.atan2(p.faceY, p.faceX);
    const target = swingTarget();
    if (!target) return 0;
    if (target.type === 'node') {
      const node = target.node;
      node.hp -= 1;
      node.shake = 0.25;
      burst(node.x, node.y - 10, node.kind === KIND_TREE ? '#57a047' : node.kind === KIND_ROCK ? '#9d9da4' : '#d84a5a', 8, 90);
      if (node.hp <= 0) {
        const spec = NODES[node.kind];
        state.inventory[spec.yield] += spec.amount;
        state.stats.gathered += spec.amount;
        state.score += SCORE.gather * spec.amount;
        const label = { wood: 'Wood', stone: 'Stone', berry: 'Berries', mushroom: 'Mushroom' }[spec.yield];
        addFloater(node.x, node.y - 30, `+${spec.amount} ${label}`, '#ffd98a');
        burst(node.x, node.y, '#ffd98a', 10, 110);
        state.nodes.splice(state.nodes.indexOf(node), 1);
        return EVENT_PICKUP;
      }
      return 0;
    }
    const wisp = target.wisp;
    banishWisp(wisp, true);
    return EVENT_BANISH;
  }

  function banishWisp(wisp, byHand) {
    const index = state.wisps.indexOf(wisp);
    if (index === -1) return;
    state.wisps.splice(index, 1);
    state.stats.wispsBanished += 1;
    state.score += SCORE.wisp;
    burst(wisp.x, wisp.y, '#b78cff', 16, 130);
    addFloater(wisp.x, wisp.y - 20, byHand ? 'Wisp banished!' : 'Wisp banished', '#b78cff');
    if (random.chance(WISP.dropChance)) {
      state.nodes.push({
        kind: KIND_SHROOM,
        x: wisp.x + random.range(-30, 30),
        y: wisp.y + random.range(-30, 30),
        hp: 1,
        maxHp: 1,
        size: 1,
        phase: random.range(0, Math.PI * 2),
        shake: 0,
      });
      addFloater(wisp.x, wisp.y + 14, 'A glowcap sprouts', '#c94f43');
    }
  }

  function spawnWisp() {
    const p = state.player;
    const angle = random.range(0, Math.PI * 2);
    const dist = random.range(620, 820);
    const x = Math.max(60, Math.min(WORLD.width - 60, p.x + Math.cos(angle) * dist));
    const y = Math.max(60, Math.min(WORLD.height - 60, p.y + Math.sin(angle) * dist));
    state.wisps.push({
      x,
      y,
      speed: random.range(0.85, 1.15),
      wobble: random.range(0, Math.PI * 2),
      wobbleSpeed: random.range(1.4, 2.4),
      size: random.range(0.85, 1.25),
    });
  }

  function stepWisps(dt) {
    const p = state.player;
    const rainSpeed = state.raining ? WISP.speedRain : WISP.speed;
    for (let i = state.wisps.length - 1; i >= 0; i -= 1) {
      const wisp = state.wisps[i];
      wisp.wobble += wisp.wobbleSpeed * dt;
      const dx = p.x - wisp.x;
      const dy = p.y - wisp.y;
      const dist = Math.hypot(dx, dy) || 1;
      let vx = dx / dist;
      let vy = dy / dist;
      // Light pushes them back: a wisp will not cross a campfire's glow or a lit torch.
      for (const fire of state.fires) {
        const fd = distance(wisp.x, wisp.y, fire.x, fire.y);
        if (fd < LIGHT.campfireRadius + LIGHT.wispKeepOut) {
          vx = (wisp.x - fire.x) / (fd || 1);
          vy = (wisp.y - fire.y) / (fd || 1);
        }
      }
      if (p.torchLit) {
        const td = distance(wisp.x, wisp.y, p.x, p.y);
        if (td < LIGHT.torchRadius + LIGHT.wispKeepOut) {
          vx = (wisp.x - p.x) / (td || 1);
          vy = (wisp.y - p.y) / (td || 1);
        }
      }
      const wob = Math.sin(wisp.wobble) * 0.5;
      const px = -vy * wob;
      const py = vx * wob;
      const speed = rainSpeed * wisp.speed;
      wisp.x += (vx + px) * speed * dt;
      wisp.y += (vy + py) * speed * dt;
      wisp.x = Math.max(30, Math.min(WORLD.width - 30, wisp.x));
      wisp.y = Math.max(30, Math.min(WORLD.height - 30, wisp.y));
      // A trap catches a wisp that blunders into it.
      for (let t = state.traps.length - 1; t >= 0; t -= 1) {
        const trap = state.traps[t];
        if (distance(wisp.x, wisp.y, trap.x, trap.y) < 34) {
          trap.hits -= 1;
          burst(trap.x, trap.y, '#b78cff', 14, 120);
          if (trap.hits <= 0) state.traps.splice(t, 1);
          banishWisp(wisp, false);
          break;
        }
      }
      if (!state.wisps.includes(wisp)) continue;
      if (dist < WISP.touchRadius + PLAYER.radius && p.invulnerable <= 0) {
        state.health -= VITALS.wispHit;
        p.invulnerable = PLAYER.invulnerable;
        const push = 30;
        p.x = Math.max(PLAYER.radius, Math.min(WORLD.width - PLAYER.radius, p.x + (dx / dist) * push));
        p.y = Math.max(PLAYER.radius, Math.min(WORLD.height - PLAYER.radius, p.y + (dy / dist) * push));
        burst(p.x, p.y, '#e05252', 12, 140);
        addFloater(p.x, p.y - 34, `-${VITALS.wispHit} health`, '#e05252');
        banishWisp(wisp, false);
      }
    }
  }

  function dawnRegrowth() {
    // The hollow regrows overnight: a few saplings and stones appear, so gathering never ends.
    const kinds = [KIND_TREE, KIND_TREE, KIND_ROCK, KIND_BUSH, KIND_SHROOM, KIND_SHROOM];
    for (const kind of kinds) {
      if (state.nodes.filter((n) => n.kind === kind).length >= NODES[kind].count) continue;
      const x = random.range(90, WORLD.width - 90);
      const y = random.range(90, WORLD.height - 90);
      if (distance(x, y, state.player.x, state.player.y) < 160) continue;
      const spec = NODES[kind];
      state.nodes.push({ kind, x, y, hp: spec.swings, maxHp: spec.swings, size: random.range(0.7, 0.9), phase: random.range(0, Math.PI * 2), shake: 0 });
    }
  }

  /**
   * Advance the world one fixed step. `move` is a unit vector, `aim` the mouse in world
   * coordinates, `actions` the input bit mask. Returns the event flags for this step.
   */
  function step(dt, move, sprint, aim, actions) {
    if (state.over || state.won) return 0;
    let events = 0;
    const p = state.player;
    state.elapsed += dt;

    // --- the clock, the rain and the turn of the day ---
    const wasNight = isNight(state.clock);
    const wasDawn = state.clock >= DAY.dawnStart;
    state.clock += dt;
    if (state.clock >= DAY.length) {
      state.clock -= DAY.length;
    }
    // Dawn breaks the night: the day turns, the wisps burn away, the hollow regrows.
    if (!wasDawn && state.clock >= DAY.dawnStart) {
      state.day += 1;
      state.nightsSurvived += 1;
      state.score += SCORE.night;
      state.wisps = [];
      state.wispsSpawned = 0;
      dawnRegrowth();
      rollRain();
      events |= EVENT_DAWN;
      if (state.nightsSurvived >= DAY.nightsToWin) {
        state.won = true;
        return events | EVENT_WIN;
      }
    }
    if (!wasNight && isNight(state.clock)) {
      events |= EVENT_DUSK;
      state.wispTimer = 1.2;
      state.wispsSpawned = 0;
    }
    if (!state.raining && state.clock >= state.rainStart && state.clock < state.rainStart + state.rainDuration) {
      state.raining = true;
      state.rainTimer = state.rainDuration;
      events |= EVENT_RAIN;
    }
    if (state.raining) {
      state.rainTimer -= dt;
      if (state.rainTimer <= 0) state.raining = false;
    }

    // --- wisps: they wake at night and keep coming until the night's share is out ---
    if (isNight(state.clock)) {
      const target = Math.min(WISP.maxCount, WISP.baseCount + WISP.perNight * (state.day - 1));
      state.wispTimer -= dt;
      if (state.wispTimer <= 0 && state.wispsSpawned < target) {
        spawnWisp();
        state.wispsSpawned += 1;
        state.wispTimer = 5.5;
      }
      stepWisps(dt);
    }

    // --- the keeper walks, and the cold and the hunger follow ---
    const speed = sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    p.x = Math.max(PLAYER.radius, Math.min(WORLD.width - PLAYER.radius, p.x + move.x * speed * dt));
    p.y = Math.max(PLAYER.radius, Math.min(WORLD.height - PLAYER.radius, p.y + move.y * speed * dt));
    if (move.x !== 0 || move.y !== 0) {
      p.faceX = move.x;
      p.faceY = move.y;
    }
    const aimDx = aim.x - p.x;
    const aimDy = aim.y - p.y;
    if (Math.hypot(aimDx, aimDy) > 40) {
      p.faceX = aimDx / Math.hypot(aimDx, aimDy);
      p.faceY = aimDy / Math.hypot(aimDx, aimDy);
    }
    // Solid trunks and boulders: step around them.
    for (const node of state.nodes) {
      if (node.kind !== KIND_TREE && node.kind !== KIND_ROCK) continue;
      const r = 26 * node.size + PLAYER.radius - 6;
      const d = distance(p.x, p.y, node.x, node.y);
      if (d < r && d > 0.01) {
        p.x = node.x + ((p.x - node.x) / d) * r;
        p.y = node.y + ((p.y - node.y) / d) * r;
      }
    }
    p.swingTimer = Math.max(0, p.swingTimer - dt);
    p.invulnerable = Math.max(0, p.invulnerable - dt);
    for (const node of state.nodes) node.shake = Math.max(0, node.shake - dt);

    const night = isNight(state.clock);
    state.hunger = Math.max(0, state.hunger - (VITALS.hungerWalk + (sprint ? VITALS.hungerSprint - VITALS.hungerWalk : 0) + (night ? VITALS.hungerNight : 0)) * dt);
    const warm = nearWarmth(p.x, p.y);
    state.cold = night && !warm && !p.torchLit;
    if (state.cold) state.health -= VITALS.coldDrain * dt;
    if (state.hunger <= 0) state.health -= VITALS.starveDrain * dt;

    // --- the torch burns wood, faster in the rain ---
    if (p.torchLit) {
      p.torchFuel -= dt;
      p.torchBurn += dt;
      if (p.torchFuel <= 0) {
        if (state.inventory.wood > 0) {
          state.inventory.wood -= 1;
          p.torchFuel = state.raining ? 12 : 25;
        } else {
          p.torchLit = false;
          addFloater(p.x, p.y - 34, 'Torch sputters out', '#e05252');
          events |= EVENT_TORCH_OUT;
        }
      }
    }

    // --- the keeper's actions ---
    if (actions & 1) events |= swing();
    if (actions & 2) events |= toggleTorch();
    if (actions & 4) events |= doCraft('campfire');
    if (actions & 8) events |= doCraft('trap');
    if (actions & 16) events |= doCraft('stew');
    if (actions & 32) events |= eat('berry');
    if (actions & 64) events |= eat('mushroom');
    if (actions & 128) events |= eat('stew');

    // --- particles and floating words fade ---
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const part = state.particles[i];
      part.life -= dt;
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      part.vy += 160 * dt;
      if (part.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
      const f = state.floaters[i];
      f.life -= dt;
      f.y -= 26 * dt;
      if (f.life <= 0) state.floaters.splice(i, 1);
    }

    if (state.health <= 0) {
      state.health = 0;
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  reset();

  return {
    state,
    reset,
    step,
    craftCost,
    canCraft,
    nearWarmth,
    litRadius,
    lightLevel: () => lightLevel(state.clock),
  };
}
