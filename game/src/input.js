// Keyboard and mouse, read as a plain state the world steps from: which way the keeper walks,
// whether they are sprinting, where the mouse aims, and the one-shot actions (swing, craft keys,
// eat, pause) the loop takes each frame. Mouse clicks on HUD buttons are reported as clicks in
// logical view coordinates so the renderer and the loop agree on where a button is.
export const ACTION_SWING = 1;
export const ACTION_TORCH = 2;
export const ACTION_CRAFT_FIRE = 4;
export const ACTION_CRAFT_TRAP = 8;
export const ACTION_CRAFT_STEW = 16;
export const ACTION_EAT_BERRY = 32;
export const ACTION_EAT_MUSHROOM = 64;
export const ACTION_EAT_STEW = 128;
export const ACTION_CONFIRM = 256;
export const ACTION_PAUSE = 512;
export const ACTION_CRAFT_PANEL = 1024;
export const ACTION_RESTART = 2048;

const KEY_ACTIONS = {
  KeyE: ACTION_SWING,
  Space: ACTION_SWING,
  KeyT: ACTION_TORCH,
  Digit1: ACTION_CRAFT_FIRE,
  Digit2: ACTION_CRAFT_TRAP,
  Digit3: ACTION_CRAFT_STEW,
  Digit4: ACTION_EAT_BERRY,
  Digit5: ACTION_EAT_MUSHROOM,
  Digit6: ACTION_EAT_STEW,
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyC: ACTION_CRAFT_PANEL,
  KeyR: ACTION_RESTART,
};

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let mouse = { x: 0, y: 0, down: false, clicked: false };
  let clicked = null;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    pressed.add(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const p = toLogical(event);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toLogical(event);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
  });
  canvas.addEventListener('mouseup', () => {
    mouse.down = false;
  });
  canvas.addEventListener('click', (event) => {
    clicked = toLogical(event);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  /** The walk direction this frame, from WASD or the arrow keys. */
  function direction() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.sqrt(2);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  /** One-shot actions pressed since the last call, as a bit mask; clears them. */
  function takeActions() {
    let actions = 0;
    for (const code of pressed) actions |= KEY_ACTIONS[code] ?? 0;
    pressed.clear();
    return actions;
  }

  /** The mouse position in logical view coordinates. */
  function pointer() {
    return mouse;
  }

  /** A click in logical view coordinates since the last call, or null; clears it. */
  function takeClick() {
    const c = clicked;
    clicked = null;
    return c;
  }

  /** Whether the mouse button is currently held down. */
  function mouseDown() {
    return mouse.down;
  }

  function sprinting() {
    return keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  return { direction, takeActions, pointer, takeClick, sprinting };
}
