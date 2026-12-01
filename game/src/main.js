// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, play, paused, game over and survived. A click on a HUD
// button eats or crafts; a click anywhere else swings the axe toward the mouse.
//
// ?seed=N fixes the hollow's layout. ?shot=day|night|craft|dawn (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_BANISH, EVENT_CRAFT, EVENT_DAWN, EVENT_DUSK, EVENT_EAT, EVENT_FIRE, EVENT_HIT, EVENT_OVER, EVENT_PICKUP, EVENT_RAIN, EVENT_TORCH_OUT, EVENT_WIN, isNight } from './world.js';
import {
  ACTION_CONFIRM,
  ACTION_CRAFT_FIRE,
  ACTION_CRAFT_PANEL,
  ACTION_CRAFT_STEW,
  ACTION_CRAFT_TRAP,
  ACTION_EAT_BERRY,
  ACTION_EAT_MUSHROOM,
  ACTION_EAT_STEW,
  ACTION_PAUSE,
  ACTION_RESTART,
  ACTION_SWING,
  ACTION_TORCH,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
let soundUnlocked = false;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  try {
    const scene = stageShot(name, world);
    const ui = {
      screen: scene.screen,
      best: 0,
      toasts: scene.toasts,
      craftOpen: scene.craftOpen,
      flash: 0,
      canCraft: (kind) => world.canCraft(kind),
    };
    let painted = 0;
    function paint() {
      renderer.draw(world.state, ui, performance.now() / 1000);
      painted += 1;
      if (painted < 2) requestAnimationFrame(paint);
      else window.__shotReady = true;
    }
    requestAnimationFrame(paint);
  } catch (err) {
    window.__shotError = String(err && err.message ? err.message : err);
  }
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let toasts = [];
  let craftOpen = false;
  let flash = 0;
  let pendingSwing = false;
  let pendingStepActions = 0;

  function announce(message) {
    status.textContent = message;
  }

  function toast(text) {
    toasts.push({ text, life: 3.2 });
    if (toasts.length > 3) toasts.shift();
  }

  function unlockSound() {
    if (!soundUnlocked) {
      audio.unlock();
      soundUnlocked = true;
    }
  }

  function startGame() {
    unlockSound();
    world.reset();
    toasts = [];
    craftOpen = false;
    flash = 0;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood and stone before dark.');
    toast('Gather wood and stone — night is coming');
  }

  function endGame(won) {
    screen = won ? SCREEN_WON : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(won ? `You survived. Score ${world.state.score}.` : `Game over. Score ${world.state.score}. Best ${best}.`);
  }

  /** A click's meaning: a HUD button eats or crafts, anywhere else swings the axe. */
  function handleClick(point) {
    if (screen !== SCREEN_PLAY) return;
    const layout = renderer.layout;
    for (const slot of layout.eat) {
      if (point.x >= slot.x && point.x <= slot.x + slot.w && point.y >= slot.y && point.y <= slot.y + slot.h) {
        const action = slot.id === 'berry' ? ACTION_EAT_BERRY : slot.id === 'mushroom' ? ACTION_EAT_MUSHROOM : ACTION_EAT_STEW;
        queueAction(action);
        return;
      }
    }
    for (const button of layout.craft) {
      if (point.x >= button.x && point.x <= button.x + button.w && point.y >= button.y && point.y <= button.y + button.h) {
        const action = button.id === 'campfire' ? ACTION_CRAFT_FIRE : button.id === 'trap' ? ACTION_CRAFT_TRAP : ACTION_CRAFT_STEW;
        queueAction(action);
        return;
      }
    }
    pendingSwing = true;
  }

  // Actions queued by a click, so they run through the same fixed step as the keys.
  let queued = 0;
  function queueAction(action) {
    queued |= action;
  }

  function handleEvents(events) {
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_FIRE) audio.fire();
    if (events & EVENT_BANISH) audio.banish();
    if (events & EVENT_HIT) {
      audio.hurt();
      flash = 1;
    }
    if (events & EVENT_DUSK) {
      toast('Night falls — the wisps wake');
      announce('Night falls. Stay in the light.');
    }
    if (events & EVENT_DAWN) {
      audio.dawn();
      toast(`Dawn breaks — night ${world.state.nightsSurvived} survived!`);
    }
    if (events & EVENT_RAIN) toast('Rain begins — the torch burns faster');
    if (events & EVENT_TORCH_OUT) toast('The torch sputters out');
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WIN) endGame(true);
  }

  function handleActions() {
    const click = input.takeClick();
    if (click) {
      unlockSound();
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_OVER || screen === SCREEN_WON) startGame();
      else handleClick(click);
    }
    let actions = input.takeActions() | queued;
    queued = 0;
    if (pendingSwing) {
      actions |= ACTION_SWING;
      pendingSwing = false;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WON)) {
      startGame();
      return;
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_WON)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    if (screen === SCREEN_PLAY && (actions & ACTION_CRAFT_PANEL)) craftOpen = !craftOpen;
    if (screen === SCREEN_PLAY) {
      pendingStepActions = actions & (ACTION_SWING | ACTION_TORCH | ACTION_CRAFT_FIRE | ACTION_CRAFT_TRAP | ACTION_CRAFT_STEW | ACTION_EAT_BERRY | ACTION_EAT_MUSHROOM | ACTION_EAT_STEW);
    }
  }

  /** One fixed step of the running game; the frame's one-shot actions ride the first step. */
  function stepGame() {
    const pointer = input.pointer();
    const aim = renderer.screenToWorld(world.state, pointer.x, pointer.y);
    const actions = pendingStepActions;
    pendingStepActions = 0;
    const events = world.step(STEP, input.direction(), input.sprinting(), aim, actions);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    flash = Math.max(0, flash - dt * 2.2);
    for (let i = toasts.length - 1; i >= 0; i -= 1) {
      toasts[i].life -= dt;
      if (toasts[i].life <= 0) toasts.splice(i, 1);
    }
    handleActions();
    if (screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        stepGame();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    if (soundUnlocked) audio.setNight(isNight(world.state.clock) && screen === SCREEN_PLAY ? 1 : 0);
    renderer.draw(world.state, {
      screen,
      best,
      toasts,
      craftOpen,
      flash,
      canCraft: (kind) => world.canCraft(kind),
    }, now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting the night pass unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM') {
      const muted = audio.toggleMute();
      toast(muted ? 'Sound off' : 'Sound on');
    }
  });

  announce('Glimmerhollow. Press Enter or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
