// Pulau Rantau — keyboard and mouse. Reads the raw events and turns
// them into a small state object the main loop consumes each frame.
// Edge-triggered actions (attack, talk, map) are flags the loop clears.

export function createInput() {
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    attackPressed: false,
    interactPressed: false,
    mapPressed: false,
    usePressed: false,
    slotPressed: -1,
    clickX: 0,
    clickY: 0,
    clickPressed: false,
    gesture: false,
    keys: new Set(),
  };
  return input;
}

const KEYMAP = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
};

export function attachInput(input, canvas, onGesture) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    input.keys.add(e.code);
    const mapped = KEYMAP[e.code];
    if (mapped) input[mapped] = true;
    if (e.code === 'Space') input.attackPressed = true;
    if (e.code === 'KeyE') input.interactPressed = true;
    if (e.code === 'KeyM') input.mapPressed = true;
    if (e.code === 'KeyQ') input.usePressed = true;
    if (e.code.startsWith('Digit')) {
      const n = Number(e.code.slice(5));
      if (n >= 1 && n <= 5) input.slotPressed = n - 1;
    }
    input.gesture = true;
    if (onGesture) onGesture();
  });

  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
    const mapped = KEYMAP[e.code];
    if (mapped) input[mapped] = false;
  });

  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = input.sprint = false;
    input.keys.clear();
  });

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.clickX = ((e.clientX - rect.left) / rect.width) * 1280;
    input.clickY = ((e.clientY - rect.top) / rect.height) * 800;
    input.clickPressed = true;
    input.attackPressed = true;
    input.gesture = true;
    if (onGesture) onGesture();
  });
}

export function clearEdgeFlags(input) {
  input.attackPressed = false;
  input.interactPressed = false;
  input.mapPressed = false;
  input.usePressed = false;
  input.slotPressed = -1;
  input.clickPressed = false;
}
