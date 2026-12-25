// Tarnaka Isles — keyboard and mouse state.
// One tiny module owns every key: the game reads `keys` and `pressed` (edge
// triggers) instead of touching DOM events itself.
export const keys = Object.create(null);   // key code -> held
export const pressed = Object.create(null); // key code -> pressed this frame
export let mouseX = 0;
export let mouseY = 0;

const GAME_KEYS = [
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyF', 'KeyM', 'KeyL', 'Enter', 'Space', 'KeyP',
];

export function installInput(canvas) {
  addEventListener('keydown', (e) => {
    if (GAME_KEYS.includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed[e.code] = true;
    keys[e.code] = true;
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouseX = e.clientX - r.left;
    mouseY = e.clientY - r.top;
  });
  canvas.addEventListener('mousedown', () => { pressed.Mouse0 = true; });
}

/** True while any of the given codes is held down. */
export function held(...codes) {
  return codes.some((c) => keys[c]);
}

/** True only on the frame the key went down. Consumed by endFrame(). */
export function hit(...codes) {
  return codes.some((c) => pressed[c]);
}

/** Call once per frame, after the game has read `pressed`. */
export function endFrame() {
  for (const k in pressed) pressed[k] = false;
}
